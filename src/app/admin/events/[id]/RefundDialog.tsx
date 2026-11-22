"use client";

import { useEffect, useRef, useState } from "react";
import { REFUND_EXIT_REASONS } from "@/lib/stripe/camp-refund";

// Refund someone who paid and cannot come. Admins only: the button that opens this shows
// for admins, and the route refuses everyone else. Added 2026-11-22.
//
// Simplified the same day at John's request. It asked for a required note and the typed
// name, which was more than two admins need. Now: the numbers from Stripe, an amount, a
// reason, an optional note, and one confirm click that names the person and the amount.
// The server checks the amount and the reason again.

interface Quote {
  name: string;
  paidCents: number;
  stripeFeeCents: number;
  checkCents: number;
  suggestedCents: number;
  alreadyRefundedCents: number;
  refundableCents: number;
  minors: string[];
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export default function RefundDialog({
  registrationId,
  onCancel,
  onDone,
}: {
  registrationId: string;
  onCancel: () => void;
  onDone: () => void | Promise<unknown>;
}) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  // The second click. The first shows who and how much, the second sends it.
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/admin/registrations/${registrationId}/refund`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (!live) return;
        if (!res.ok) {
          setLoadError(json.error || "Could not load the payment.");
          return;
        }
        setQuote(json);
        setAmount((json.suggestedCents / 100).toFixed(2));
      })
      .catch(() => live && setLoadError("Could not load the payment."));
    return () => {
      live = false;
    };
  }, [registrationId]);

  // Dollars typed as text, read as whole cents. "96.65" is 9665, never a float.
  const amountCents = /^\d+(\.\d{1,2})?$/.test(amount.trim())
    ? Math.round(Number(amount.trim()) * 100)
    : NaN;

  // What still stops the button, said out loud. A grey button with no reason left John
  // guessing on 2026-11-22.
  const missing: string[] = [];
  if (quote) {
    if (!(Number.isInteger(amountCents) && amountCents > 0)) missing.push("an amount above $0.00");
    else if (amountCents > quote.refundableCents) missing.push(`an amount no more than ${money(quote.refundableCents)}`);
    if (!reason) missing.push("a reason");
  }
  const ready = Boolean(quote) && missing.length === 0;

  async function submit() {
    if (inFlight.current || !ready) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/registrations/${registrationId}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountCents, exitReason: reason, note }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "The refund did not go through.");
        return;
      }
      setDone(
        `Refunded ${money(json.amountCents)} to ${quote!.name} and moved to Dropped out.` +
          (json.minorsWithdrawn ? ` ${json.minorsWithdrawn} linked minor withdrawn too.` : "") +
          " Stripe takes 5 to 10 days to put it back on their card.",
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-near-black/40 p-4" onClick={done ? undefined : onCancel}>
      <div onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-5 shadow-xl">
        <h3 className="text-base font-semibold text-near-black">Refund and mark as dropped out</h3>

        {loadError && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}
        {!quote && !loadError && <p className="mt-3 text-sm text-near-black/50">Reading the payment from Stripe…</p>}

        {done && (
          <>
            <p className="mt-3 rounded bg-dark-green/10 px-3 py-2 text-sm text-dark-green">{done}</p>
            <button
              onClick={() => onDone()}
              className="mt-4 rounded bg-dark-green px-4 py-2 text-sm font-semibold text-white hover:bg-dark-green/90"
            >
              Close
            </button>
          </>
        )}

        {quote && !done && (
          <>
            <p className="mt-1 text-sm text-near-black/60">{quote.name}</p>

            <dl className="mt-4 space-y-1 rounded bg-cream/60 px-3 py-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-near-black/60">They paid</dt>
                <dd>{money(quote.paidCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-near-black/60">Stripe fee, not returned by Stripe</dt>
                <dd>−{money(quote.stripeFeeCents)}</dd>
              </div>
              {quote.checkCents > 0 && (
                <div className="flex justify-between">
                  <dt className="text-near-black/60">Background check, already run</dt>
                  <dd>−{money(quote.checkCents)}</dd>
                </div>
              )}
              {quote.alreadyRefundedCents > 0 && (
                <div className="flex justify-between text-[#b00]">
                  <dt>Already refunded in Stripe</dt>
                  <dd>−{money(quote.alreadyRefundedCents)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-near-black/10 pt-1 font-semibold">
                <dt>Suggested refund</dt>
                <dd>{money(quote.suggestedCents)}</dd>
              </div>
            </dl>

            <label className="mt-4 block text-sm font-medium text-near-black">
              Refund amount
              <div className="mt-1 flex items-center gap-1">
                <span className="text-near-black/60">$</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-32 rounded border border-near-black/20 px-2 py-1.5 text-sm"
                />
                <span className="text-xs text-near-black/50">up to {money(quote.refundableCents)}</span>
              </div>
            </label>

            <div className="mt-4 space-y-1.5">
              <p className="text-sm font-medium text-near-black">Why they are not coming</p>
              {REFUND_EXIT_REASONS.map((o) => (
                <label
                  key={o.value}
                  className={`flex cursor-pointer gap-2 rounded border p-2.5 ${
                    reason === o.value ? "border-dark-green bg-dark-green/5" : "border-near-black/15 hover:border-near-black/30"
                  }`}
                >
                  <input
                    type="radio"
                    name="refund-reason"
                    checked={reason === o.value}
                    onChange={() => setReason(o.value)}
                    className="mt-0.5 accent-dark-green"
                  />
                  <span className="text-sm text-near-black">{o.label}</span>
                </label>
              ))}
            </div>

            <label className="mt-4 block text-sm font-medium text-near-black">
              Note <span className="font-normal text-near-black/50">(optional)</span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Why this refund was given, and who agreed to it"
                className="mt-1 w-full rounded border border-near-black/20 px-2 py-1.5 text-sm"
              />
            </label>

            {quote.minors.length > 0 && (
              <p className="mt-3 rounded bg-gold/15 px-3 py-2 text-xs text-[#8B6914]">
                {quote.minors.join(", ")} {quote.minors.length === 1 ? "is" : "are"} on this payment and will be
                marked as dropped out too.
              </p>
            )}

            <p className="mt-3 text-xs text-near-black/50">
              The money goes back to their card at once and cannot be called back. Their survey answers stop counting
              in the camp numbers.
            </p>

            {missing.length > 0 && (
              <p className="mt-3 text-xs text-near-black/60">Still needed: {missing.join(", ")}.</p>
            )}

            {error && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            {confirming && ready ? (
              <div className="mt-5 rounded border border-[#b00]/30 bg-[#b00]/5 p-3">
                <p className="text-sm font-semibold text-near-black">
                  Refund {money(amountCents)} to {quote.name}?
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={submit}
                    disabled={submitting}
                    className="rounded bg-[#b00] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b00]/90 disabled:opacity-40"
                  >
                    {submitting ? "Refunding…" : "Yes, refund"}
                  </button>
                  <button
                    onClick={() => setConfirming(false)}
                    disabled={submitting}
                    className="rounded px-4 py-2 text-sm font-semibold text-near-black/60 hover:bg-near-black/5"
                  >
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex gap-2">
                <button
                  onClick={() => setConfirming(true)}
                  disabled={!ready}
                  className="rounded bg-[#b00] px-4 py-2 text-sm font-semibold text-white hover:bg-[#b00]/90 disabled:opacity-40"
                >
                  {`Refund ${Number.isInteger(amountCents) && amountCents > 0 ? money(amountCents) : ""}`}
                </button>
                <button onClick={onCancel} className="rounded px-4 py-2 text-sm font-semibold text-near-black/60 hover:bg-near-black/5">
                  Cancel
                </button>
              </div>
            )}
          </>
        )}

        {loadError && (
          <button onClick={onCancel} className="mt-4 rounded px-4 py-2 text-sm font-semibold text-near-black/60 hover:bg-near-black/5">
            Close
          </button>
        )}
      </div>
    </div>
  );
}
