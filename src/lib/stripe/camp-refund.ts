import { EXIT_REASONS } from "@/lib/camp-pipeline";
import { BACKGROUND_CHECK_FEE_CENTS } from "@/lib/background-check/eligibility";
import { FEE_FIXED_CENTS, FEE_PERCENT } from "./giving";

// Pure rules for refunding a camp registration by hand: someone paid and then could not
// come. Added 2026-11-22. The route in api/admin/registrations/[id]/refund does the Stripe
// call and the writes. Everything that decides an amount or refuses a request is here, so
// it can be tested without Stripe.

/**
 * What the organisation has already spent on this payment and keeps by default.
 *
 * Same rule as the screening refund in lib/background-check/refund.ts. Stripe does not
 * return its fee on a refund, and a check that was ordered has been run and paid for. The
 * registration form says both are non-refundable before anyone pays.
 */
export function withheldCents(paidCents: number, checkOrdered: boolean) {
  const stripeFee = Math.round(paidCents * FEE_PERCENT) + FEE_FIXED_CENTS;
  const check = checkOrdered ? BACKGROUND_CHECK_FEE_CENTS : 0;
  return { stripeFee, check, total: stripeFee + check };
}

/** The default refund: what they paid less what is already spent. Never below zero. */
export function suggestedRefundCents(paidCents: number, checkOrdered: boolean): number {
  return Math.max(0, paidCents - withheldCents(paidCents, checkOrdered).total);
}

/**
 * The exits a refund can go with. All are "dropped out": they chose not to come, or could
 * not. Turned away is excluded. A screening decline refunds through its own flow, and the
 * waiver says a removal for conduct is not refunded.
 */
export const REFUND_EXIT_REASONS = EXIT_REASONS.filter((r) =>
  ["cannot_make_it", "withdrew_after_paying", "no_show"].includes(r.value),
);

export interface RefundRequest {
  amountCents: unknown;
  exitReason: unknown;
}

export interface RefundFacts {
  /** What Stripe still holds on this payment: received less any refunds already made. */
  refundableCents: number;
}

/**
 * Why a refund request must be refused, or null if it may go ahead.
 *
 * Each message is shown to the admin as written, so it says what to do. Simplified
 * 2026-11-22 at John's request: the note is optional and the typed name is gone. The
 * dialog asks for one confirm click instead, and the route is admins only.
 */
export function refundRefusal(req: RefundRequest, facts: RefundFacts): string | null {
  const amount = req.amountCents;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0) {
    return "Enter a refund amount above $0.00.";
  }
  if (facts.refundableCents <= 0) {
    return "Stripe holds nothing more on this payment. It may already be refunded in the Stripe dashboard.";
  }
  if (amount > facts.refundableCents) {
    return `That is more than Stripe holds on this payment. The most you can refund is $${(facts.refundableCents / 100).toFixed(2)}.`;
  }
  if (!REFUND_EXIT_REASONS.some((r) => r.value === req.exitReason)) {
    return "Choose why they are not coming.";
  }
  return null;
}
