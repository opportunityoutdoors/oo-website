import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { apiRequireAdmin } from "@/lib/admin/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe/client";
import {
  refundRefusal,
  suggestedRefundCents,
  withheldCents,
} from "@/lib/stripe/camp-refund";
import { logRegistrationEvent } from "@/lib/registration-log";

// Refund someone who paid for a camp and cannot come. Added 2026-11-22.
//
// ADMINS ONLY. Editors can move cards, but money leaves the account here, so the route uses
// apiRequireAdmin. On 2026-11-22 the two admins are John Trice and Evan Trebilcock.
//
// One request does all of it, so the records cannot drift from the money: the Stripe
// refund, the row marked refunded, the move to Dropped out with a reason, and the timeline.
// A refund made in the Stripe dashboard does none of that. The webhook updates donations
// only, so the person would still read "paid" and "registered" and count as coming.
//
// GET returns the numbers the dialog shows. POST makes the refund.

type Loaded = {
  reg: {
    id: string;
    status: string;
    payment_status: string | null;
    payment_amount: number | string | null;
    stripe_payment_id: string | null;
    guardian_registration_id: string | null;
    event_id: string;
  };
  name: string;
  email: string | null;
  checkOrdered: boolean;
};

async function load(id: string): Promise<{ loaded: Loaded } | { refusal: string; status: number }> {
  const supabase = createServiceClient();
  const { data: reg, error } = await supabase
    .from("registrations")
    .select(
      "id, status, payment_status, payment_amount, stripe_payment_id, guardian_registration_id, event_id, contacts(first_name, last_name, email, background_check_id, background_check_status)",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) return { refusal: `Could not read the registration: ${error.message}`, status: 500 };
  if (!reg) return { refusal: "Registration not found.", status: 404 };

  const c = Array.isArray(reg.contacts) ? reg.contacts[0] : reg.contacts;
  const name = [c?.first_name, c?.last_name].filter(Boolean).join(" ") || c?.email || "Unknown";

  if (c?.background_check_status === "declined") {
    return {
      refusal: "This person was declined after a background check. That refund is handled by the screening flow.",
      status: 400,
    };
  }
  if (reg.status === "attended") {
    return { refusal: "They are marked as attended. Move them out of Attended first if they did not come.", status: 400 };
  }
  if (reg.payment_status !== "paid") {
    return { refusal: "This registration is not paid, or it is already refunded.", status: 400 };
  }
  if (!reg.stripe_payment_id) {
    return {
      refusal: reg.guardian_registration_id
        ? "This person's payment is on their guardian's registration. Refund the guardian, and this registration comes with it."
        : "No Stripe payment is recorded on this registration, so there is nothing to refund here.",
      status: 400,
    };
  }

  return {
    loaded: {
      reg,
      name,
      email: c?.email ?? null,
      checkOrdered: Boolean(c?.background_check_id),
    },
  };
}

/** What Stripe itself says: the source of truth for how much can still go back. */
async function stripeFacts(paymentIntentId: string) {
  const pi = await getStripe().paymentIntents.retrieve(paymentIntentId, { expand: ["latest_charge"] });
  const charge = pi.latest_charge as Stripe.Charge | null;
  const received = pi.amount_received ?? 0;
  const alreadyRefunded = charge?.amount_refunded ?? 0;
  return { succeeded: pi.status === "succeeded", received, alreadyRefunded, refundable: received - alreadyRefunded };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { error: authError } = await apiRequireAdmin();
  if (authError) return authError;

  const { id } = await params;
  const result = await load(id);
  if ("refusal" in result) return NextResponse.json({ error: result.refusal }, { status: result.status });
  const { reg, name, checkOrdered } = result.loaded;

  let facts;
  try {
    facts = await stripeFacts(reg.stripe_payment_id!);
  } catch (err) {
    return NextResponse.json(
      { error: `Could not read the payment from Stripe: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }
  if (!facts.succeeded) {
    return NextResponse.json({ error: "Stripe does not show this payment as complete." }, { status: 400 });
  }

  const paidCents = Math.round(Number(reg.payment_amount ?? 0) * 100) || facts.received;
  const withheld = withheldCents(paidCents, checkOrdered);

  const supabase = createServiceClient();
  const { data: minors } = await supabase
    .from("registrations")
    .select("id, contacts(first_name, last_name)")
    .eq("guardian_registration_id", reg.id)
    .not("status", "in", '("withdrawn","denied")');

  return NextResponse.json({
    name,
    paidCents,
    stripeFeeCents: withheld.stripeFee,
    checkCents: withheld.check,
    suggestedCents: Math.min(suggestedRefundCents(paidCents, checkOrdered), facts.refundable),
    alreadyRefundedCents: facts.alreadyRefunded,
    refundableCents: facts.refundable,
    minors: (minors || []).map((m) => {
      const mc = Array.isArray(m.contacts) ? m.contacts[0] : m.contacts;
      return [mc?.first_name, mc?.last_name].filter(Boolean).join(" ") || "their minor";
    }),
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { member, error: authError } = await apiRequireAdmin();
  if (authError) return authError;

  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const result = await load(id);
  if ("refusal" in result) return NextResponse.json({ error: result.refusal }, { status: result.status });
  const { reg, email } = result.loaded;

  let facts;
  try {
    facts = await stripeFacts(reg.stripe_payment_id!);
  } catch (err) {
    return NextResponse.json(
      { error: `Could not read the payment from Stripe: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }
  if (!facts.succeeded) {
    return NextResponse.json({ error: "Stripe does not show this payment as complete." }, { status: 400 });
  }

  const refusal = refundRefusal(
    { amountCents: body.amountCents, exitReason: body.exitReason },
    { refundableCents: facts.refundable },
  );
  if (refusal) return NextResponse.json({ error: refusal }, { status: 400 });

  const amountCents = body.amountCents as number;
  const exitReason = body.exitReason as string;
  // Optional. Recorded on the timeline and in Stripe when given.
  const note = typeof body.note === "string" ? body.note.trim() : "";

  // One refund per registration. The idempotency key makes a double click, or two admins
  // at once, return the same refund instead of a second one. A second request with a
  // different amount fails at Stripe, which is the right answer: the row guard below stops
  // the rest once the first one is recorded.
  let refund: Stripe.Refund;
  try {
    refund = await getStripe().refunds.create(
      {
        payment_intent: reg.stripe_payment_id!,
        amount: amountCents,
        reason: "requested_by_customer",
        metadata: {
          kind: "withdrawal",
          registration_id: reg.id,
          by: member.email,
          ...(note ? { note: note.slice(0, 450) } : {}),
        },
      },
      { idempotencyKey: `withdrawal-refund-${reg.id}` },
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Stripe refused the refund. Nothing changed. ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 },
    );
  }

  const supabase = createServiceClient();
  const now = new Date().toISOString();
  const dollars = `$${(amountCents / 100).toFixed(2)}`;

  const { data: marked, error: markError } = await supabase
    .from("registrations")
    .update({
      payment_status: "refunded",
      refunded_at: now,
      refunded_amount: amountCents / 100,
      status: "withdrawn",
      exit_reason: exitReason,
      exited_at: now,
      exited_by: member.id,
    })
    .eq("id", reg.id)
    .eq("payment_status", "paid")
    .select("id");

  // The money has already gone back, so this cannot undo it. Say exactly what to fix.
  if (markError || !marked?.length) {
    console.error(
      `REFUNDED ${amountCents}c (${refund.id}) FOR REGISTRATION ${reg.id} BUT COULD NOT RECORD IT: ` +
        `${markError?.message ?? "row no longer read 'paid'"}`,
    );
    return NextResponse.json(
      {
        error:
          `Stripe refunded ${dollars} (${refund.id}), but the registration did not update. ` +
          "Reload. If it still shows paid, tell John before trying again.",
      },
      { status: 500 },
    );
  }

  await logRegistrationEvent({
    registrationId: reg.id,
    kind: "refunded",
    source: "admin",
    actorId: member.id,
    detail: `${dollars} of $${(facts.received / 100).toFixed(2)} (${refund.id})`,
    note: note || null,
  });
  await logRegistrationEvent({
    registrationId: reg.id,
    kind: "status_change",
    source: "admin",
    actorId: member.id,
    fromStatus: reg.status,
    toStatus: "withdrawn",
    exitReason,
    note: note || null,
  });

  // A linked minor is on the same payment and cannot come without the guardian.
  const { data: minors } = await supabase
    .from("registrations")
    .update({ status: "withdrawn", exit_reason: exitReason, exited_at: now, exited_by: member.id, payment_status: "refunded" })
    .eq("guardian_registration_id", reg.id)
    .not("status", "in", '("withdrawn","denied")')
    .select("id, status, contacts(email)");

  for (const m of minors || []) {
    await logRegistrationEvent({
      registrationId: m.id,
      kind: "status_change",
      source: "admin",
      actorId: member.id,
      toStatus: "withdrawn",
      exitReason,
      note: `With their guardian's refund.${note ? ` ${note}` : ""}`,
    });
  }

  // Off the camp's shared calendar, the same as a drag to Dropped out. Never fatal.
  if (process.env.GOOGLE_CALENDAR_ID) {
    const emails = [email, ...(minors || []).map((m) => {
      const mc = Array.isArray(m.contacts) ? m.contacts[0] : m.contacts;
      return mc?.email ?? null;
    })].filter((e): e is string => Boolean(e));
    try {
      const { removeFromCampCalendar } = await import("@/lib/camp-calendar");
      for (const e of emails) await removeFromCampCalendar(supabase, reg.event_id, e);
    } catch (err) {
      console.error(`Camp calendar removal failed after refund of ${reg.id}:`, err);
    }
  }

  console.log(`Withdrawal refund: registration ${reg.id}, ${dollars}, ${refund.id}, by ${member.email}`);

  return NextResponse.json({
    ok: true,
    refundId: refund.id,
    amountCents,
    refundStatus: refund.status,
    minorsWithdrawn: minors?.length ?? 0,
  });
}
