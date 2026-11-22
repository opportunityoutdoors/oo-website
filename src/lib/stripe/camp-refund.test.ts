import { describe, expect, it } from "vitest";
import {
  REFUND_EXIT_REASONS,
  refundRefusal,
  suggestedRefundCents,
  withheldCents,
} from "./camp-refund";

describe("suggestedRefundCents", () => {
  // The Deer Camp mentee case John asked about on 2026-11-22.
  it("returns $96.65 on a $105 mentee payment with a check ordered", () => {
    expect(withheldCents(10500, true)).toEqual({ stripeFee: 335, check: 500, total: 835 });
    expect(suggestedRefundCents(10500, true)).toBe(9665);
  });

  it("keeps only the Stripe fee when no check was ordered", () => {
    expect(suggestedRefundCents(10500, false)).toBe(10165);
  });

  it("never goes below zero", () => {
    expect(suggestedRefundCents(500, true)).toBe(0);
  });
});

describe("refundRefusal", () => {
  const facts = { refundableCents: 10500 };
  const ok = { amountCents: 9665, exitReason: "cannot_make_it" };

  it("lets a complete request through", () => {
    expect(refundRefusal(ok, facts)).toBeNull();
  });

  it("refuses a zero, negative, fractional, or text amount", () => {
    for (const amountCents of [0, -100, 96.65, "9665", null]) {
      expect(refundRefusal({ ...ok, amountCents }, facts)).toMatch(/amount/);
    }
  });

  it("refuses more than Stripe still holds", () => {
    expect(refundRefusal({ ...ok, amountCents: 10501 }, facts)).toMatch(/\$105\.00/);
  });

  it("refuses when the payment is already fully refunded", () => {
    expect(refundRefusal(ok, { ...facts, refundableCents: 0 })).toMatch(/holds nothing/);
  });

  it("refuses a turned-away reason, which has its own rules", () => {
    expect(refundRefusal({ ...ok, exitReason: "removed_for_conduct" }, facts)).toMatch(/why/);
    expect(refundRefusal({ ...ok, exitReason: "screening_declined" }, facts)).toMatch(/why/);
  });
});

describe("REFUND_EXIT_REASONS", () => {
  it("are all dropped-out reasons", () => {
    expect(REFUND_EXIT_REASONS.map((r) => r.value)).toEqual([
      "cannot_make_it",
      "withdrew_after_paying",
      "no_show",
    ]);
    expect(REFUND_EXIT_REASONS.every((r) => r.position === "dropped_out")).toBe(true);
  });
});
