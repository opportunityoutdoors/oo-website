# Status

**Last worked on:** 2026-11-22. Withdrawal refund pushed.
**Status:** Active

## Done recently

- 2026-11-22, pushed: a Refund button on the camp page, admins only. Refunds in Stripe,
  marks the row refunded, moves it to Dropped out, logs it. Withdrawn people's survey
  answers stop counting. John tested it in Stripe test mode.
- 2026-11-10: Deer Camp welcome packets sent to all 13, delivered. Each of the 8 mentees got
  a different OnX code with redeem steps. Board mentors got their mentee lists.
- 2026-11-10, pushed: a Welcome Packet Note field in Sanity, and mentors must give a phone.
  John's own contact has no phone, so mentees will not see one for him at Deer Camp.
- 2026-11-10, pushed: a unique OnX code for each mentee in the welcome packet. Paste the
  batch on the camp page before sending. Deer Camp needs 8. Registration reminders ran:
  7 first on Oct 30, 5 final on Nov 4.
- 2026-10-29, pushed: automatic registration reminders with "I Can't Make It". First Deer
  Camp send Oct 30, final Nov 4. All day logic in Eastern. Migration 042 applied.
- 2026-10-26, pushed: Ready means signed, paid, and cleared. Board members get a welcome
  packet, Staff with no match section. Background check emails link through our own domain.
- 2026-10-26, pushed: the register page shows Deer Camp as Nov 20 to 22, not Nov 19. All
  timestamps show in Eastern time.

## In progress

A Deer Camp registrant paid and cannot come. Next: John or Evan refunds them with the
Refund button in the camp table. Wael Saleh still has no welcome packet or OnX code.

## Next up

- Sanity is public on the free plan, so camp locations and OnX codes on the event can be
  read by anyone through the API. John will look at upgrading, then switch it to Private.
- For the next camp: Meet links on the admin sync path, and a re-send after a meeting change.

## Blocked

- NC sales tax: E-585 refund claim and NCDOR registration, same meeting. Some of the
  refundable tax is expiring against the three-year bar.
