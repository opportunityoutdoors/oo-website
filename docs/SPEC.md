# Opportunity Outdoors — Spec

The roadmap. Phases are areas of work, not a strict order; several run in parallel.

Sources this was assembled from, which stay as the detailed reference:
- [OO-PreCamp-Workflow-Spec.md](OO-PreCamp-Workflow-Spec.md) — the camp workflow, v1.1, 2026-04-03
- [../SPEC-admin-flow.md](../SPEC-admin-flow.md) — the camp board rework, 2026-08-09
- [NC-Sales-Tax-Findings.md](NC-Sales-Tax-Findings.md) — sales tax research
- [OO-Background-Screening-Policy.md](OO-Background-Screening-Policy.md) — screening policy, adopted (gitignored)

## Phase 1 — Event setup

- [x] Sanity `event` schema: dates, fees, spots, meeting slots, camp locations, custom fields
- [x] Sanity → Supabase sync on publish via the `/api/revalidate` webhook
- [x] Google Calendar service account with domain-wide delegation
- [x] Create a Calendar event with a Meet link per meeting slot, storing `calendarEventId` back to Sanity
- [x] Update the Calendar event when a slot date changes in Sanity
- [x] Admin can delete an event, clearing the Supabase mirror row

## Phase 2 — Waitlist

- [ ] Meeting emails carry no Meet link. Found 2026-10-13. Google side proven 2026-10-14: a
      ZZ TEST Calendar event created with `createMeet` returned a `meet.google.com` link,
      and a re-read returned the same link. The step where `revalidate/route.ts` stores the
      link on the slot is unproven until the next Sanity publish of a camp.
      Measured 2026-10-20: open for the next camp only. 2026 Deer Camp needs nothing: John
      added its Meet links to the invites by hand, and its meetings are over. A second path
      also writes slots: `GET /api/admin/events` (`admin/events/route.ts:68-80`) upserts
      every Sanity event and creates Calendar events with no `createMeet`. A slot that this
      path creates first never gets a Meet. Fix that path, then prove both paths on ZZ TEST.
- [ ] Re-send the confirmation email after a meeting change (Calendar notifies, we do not).
      Measured 2026-10-20: still open, same shape. `waitlist/change-meeting/route.ts`
      (99 lines) moves the Calendar attendee at lines 67-95 and sends nothing. The sender
      `sendWaitlistConfirmation` is still private at `submit-form/route.ts:787` and must
      move to a shared file first. Not needed for 2026 Deer Camp, because its meetings are
      over. Kept for the next camp.
- [x] Waitlist form on the event page, gated by `waitlistOpens` / `waitlistCloses`
- [x] Submission upserts the contact and creates a `waitlist` registration
- [x] Add the participant as an attendee on the selected meeting's Calendar event
- [x] Waitlist confirmation email with meeting date, Meet link, and a change link
- [x] Tokenized meeting-change page that moves the Calendar attendee
- [x] Waitlist-close reminder email, sent by the daily `waitlist-reminder` cron
- [x] Meeting emails print the meeting in Eastern time. Fixed 2026-10-14 with
      `formatMeetingTime()` in `src/lib/format-event-date.ts`. The delivered Deer Camp email
      of 2026-10-09 said "Friday, October 16, 2026 at 12:00 AM". The fixture email now says
      "Tuesday, October 13, 2026 at 8:00 PM ET".
- [x] Minors cannot sign up as the adult. Done 2026-10-14 in `src/lib/minor-guard.ts`. The
      waitlist refuses an adult under 18, a minor of 18 or more, and a minor with the adult's
      name. It also refuses an email or name and phone on file for someone under 18. The
      registration form refuses an under-18 token holder and no longer overwrites a birth
      date on file. Proven against the fixture camp: 5 refusals, 1 valid signup.
- [x] Contact lookup ignores letter case. Done 2026-10-14 in `src/lib/contacts/find.ts`. The 4
      case-only pairs were merged (623 to 619 contacts), and migration 037 makes a case
      variant fail loudly. Admins see name-and-phone pairs at `/admin/contacts/duplicates`,
      with a merge that runs as one transaction (migration 036). 2 pairs are left there.
- [x] Email confirmed before approval. Done 2026-10-14. The waitlist email carries a confirm
      link, the board badges unconfirmed people, and both approval paths refuse them. A
      "Send confirm links" button on the event page re-sends the link. Applies only to signups
      from 2026-10-14 on (`EMAIL_CONFIRMATION_STARTS`), so 0 of the 23 Deer Camp registrations
      are blocked. Proven against the fixture camp, end to end.

## Phase 3 — Meetings and approval

- [x] Meeting attendance recorded by moving a person to `meeting_rsvp`
- [x] Rolling approval generates a token and sends the registration invite email
- [x] Denial email
- [x] Show mentor/mentee counts and remaining mentee slots in the admin, at the 3:1 ratio.
      Measured 2026-10-13: already built in commit 7448c2b, at
      `admin/events/[id]/EventPipeline.tsx:323-347`. Slots count registered mentors only.
- [x] Approval invites are awaited, batched, and reported. Found and fixed 2026-10-20, before
      the Deer Camp approvals. The bulk Approve no longer starts the emails and returns, and
      a drag into Invited now approves fully: a token, linked minors, and the invite. Both
      use `approveRegistrations` in `lib/email/approval.ts`, which sends one Resend batch
      and returns who failed, and the admin shows that list. Proven on the fixture camp: a
      drag and a bulk Approve each delivered an invite carrying the new token. A real send
      failure has not been seen. Links no longer carry the "//" from production's site URL.
- [x] Mentor invites no longer quote the registration fee. Found 2026-10-20 after the first
      two Deer Camp mentors were told "paying the registration fee ($100)", which mentors never
      pay. `Approval.tsx` now says "Mentors pay no registration fee." Proven on the fixture
      with a $100 fee: a mentor's invite carries the new line, step 4 shows Free plus a $5
      background check, and Stripe asks for $5. Earlier checks missed it because every
      fixture run used a mentee on a camp with no `cost`.
- [x] Turn Away as "Denied at review" sends the denial email. Done 2026-10-22, before Grayson
      Millikan and Markus Howell were turned away. Both Turn Away and the older bulk status
      change use `sendDenialEmails` in `lib/email/denial.ts`: awaited, one Resend batch, and
      the admin is told who was emailed and who was not. "Declined after a background check"
      and "Removed for conduct" send nothing, by design. A linked minor with no email is
      skipped, because the guardian's card carries it. Proven on the fixture: Hana got the
      email and the admin said "Denial email sent to 1."; Ivy, removed for conduct, got none.
- [x] A repeat move does nothing. Done 2026-10-22, after a double-click sent Grayson Millikan,
      Markus Howell and Ali Hamed the denial email twice. The move route and the bulk status
      change both skip anyone already in that status (and, for an exit, with that reason), so
      no second log, email or token. The denial email goes only on the way into Turned away.
      `ExitDialog.tsx` disables Move and shows "Moving…" until it finishes. Proven on the
      fixture: a double-click sent one email and wrote one timeline row; a repeat approve and
      a repeat drag to Invited left the token unchanged and sent nothing.

## Phase 4 — Registration, payment, screening

- [x] Tokenized four-step registration form
- [x] Waiver with full audit trail (text, typed signature, timestamp, IP) and PDF confirmation
- [x] Minor and guardian handling, including nullable email for minors
- [x] Stripe Checkout for mentee fees, confirmed by the Stripe webhook
- [x] VolunteerBadge background checks: order, webhook, and a nightly poll that does not trust it
- [x] Screening adjudication: review modal, three-officer panel, irreversible decline
- [x] Automatic refund on an adverse action, less processing and check fees
- [x] Registration fee copy states who gets a refund and who does not
- [x] Camp details withheld from anyone not cleared to attend
- [x] Code of conduct in the camp waiver. Built 2026-10-20, pushed to main the same day. The six rules
      and the no-refund removal line are section 13 of `WAIVER_TEXT` in
      `register/RegisterForm.tsx`, and "Entire Agreement" is now section 14. Proven on the
      fixture camp: the waiver step shows section 13, and the submitted registration stored
      all 6322 characters in `registrations.waiver_text`. Earlier signers keep their text.
      Board members at a camp sign no waiver, by decision of 2026-10-16.
- [x] Step 3 "Continue" no longer submits the registration. Found and fixed 2026-10-20. The
      Continue and Complete Registration buttons shared one DOM node, so the click that moved
      to step 4 became a form submit and skipped Review and pay. Each button now has its own
      `key`. Proven on the fixture camp: Continue on step 3 stops at Review and pay with no
      `POST /api/register` and no database change, and Complete Registration then submits.
- [x] A mentor's optional gift at registration is recorded as a donation. Done 2026-10-20.
      The webhook writes a `donations` row for the gift alone, campaign `camp: <title>`, and
      sends the standard receipt. A camp refund counts against the gift only up to its
      amount. The donation box now says "Every mentor gets a shirt either way." Proven with
      a paid $30 test checkout on the fixture: a $25 donation row, receipted, and a $25
      receipt delivered. The refund cap is not proven; a test refund call to Stripe hung.
- [x] Registrants are told a separate background check email is coming. Done 2026-10-21,
      after Konnor Spencer's confirmation said nothing about it. Review and pay, the
      confirmation email, and the after-payment page each name VolunteerBadge as the sender.
      The after-payment page now shows its check box whenever a check is owed, not only once
      the order exists, which the webhook places about 3.6 seconds after payment. Proven on
      the fixture: the form line and the email notice. The after-payment page is not proven,
      because it needs a paid checkout.
- [x] Reminders to finish a background check, inside the 7-day link. Done 2026-10-21.
      The daily background check cron now emails a paid registrant whose check is still
      `invited`: once from day 3, and once in the link's last 30 hours, each with the
      direct link and the search help. An expired link sends nothing and alerts staff once,
      whatever the camp date. Migration 039 adds the reminder count and the
      `check_reminder` timeline kind. Every search instruction now matches the real invite:
      "Opportunity Outdoors via VolunteerBadge", subject "Volunteer Application". Proven on
      the fixture by running the reminder and alert steps at day 3, 6 and 7.5: one first
      reminder, one final, one staff alert, no repeats. Not run through the full cron
      locally, because the local test key would poll Konnor's live check.
- [x] One shared, all-day camp calendar event. Done 2026-10-22, after a camper got Deer Camp
      as Thu to Sat. Registration now adds the registrant as a guest to the camp's one event
      (`lib/camp-calendar.ts`, id on `events.camp_calendar_event_id`, migration 040): all-day
      across the camp dates, guest list hidden, no location. A Sanity publish moves it with
      the camp's dates. Guest adds retry on an edit clash and on Google's rate limit. Proven
      against Google with the fixture: five simultaneous adds and a repeat gave one event
      with five guests; Ivy's real registration joined the same event. The Sanity sync is
      not proven live.
- [x] The 4 earlier Deer Camp registrants are on the shared camp event. Done 2026-10-22:
      Konnor Spencer, Sebastian Blanco, Abdullah Saleh and Steve Cook added to the all-day
      Deer Camp event, which Google invited them to. John deletes their 4 old Thu to Sat
      events by hand, choosing not to notify.
- [x] Board members join and leave the camp event with their Board panel status. Done
      2026-10-22. Mentor or Staff adds them, Not going removes them, and switching between
      Mentor and Staff leaves them on. Adding and removing guests share one helper that
      retries on an edit clash and on Google's rate limit. Proven through the real Board panel
      on the fixture with John's own row: Mentor added him, Staff kept him, Not going removed
      him and deleted the registration.
- [x] A camper comes off the camp calendar event when they leave. Done 2026-10-22. Turned
      away or Dropped out on the board removes them from the shared event, and Google sends
      a cancellation; dragged back to Registered adds them again. Never fatal to the move.
      Proven on the fixture: Ada, turned away, was removed; dragged back, she was re-added.
- [x] Background check results reach the site. Done 2026-10-22. The webhook keeps
      VolunteerBadge's volunteer id from `application.submitted` (by our application id) or
      `volunteer.created` (by email), and the check id from the first result, and matches
      `check.complete`, `check.adjudicated` and `check.error` on those (migration 041). The
      outcome comes from `result`, never `status` alone: "complete" used to map to clear,
      which would have cleared a records-found check. An open review stays pending. The poll
      asks by check id, or lists the volunteer's checks, never by application id. Slow work
      runs after the response. Their sandbox delivery to production passed the signature
      check, so the header was not the cause; why Konnor's two live deliveries got a 400 is
      still unknown. Proven locally with signed events in their shapes, and the poll against
      a real sandbox check. Reminders stay paused until Sebastian Blanco, Abdullah Saleh and
      Steve Cook, whose results predate this, are marked by hand. Done the same night:
      all three marked clear from John's list, and reminders turned back on.
- [x] We send the background check invite ourselves. Done 2026-10-22. The check is ordered
      link-only (`deliveryMethod: "link"`, no email), so VolunteerBadge sends nothing, and
      `send-invite.ts` emails "Complete your background check for <camp>" from Opportunity
      Outdoors with the link and its expiry. Every search instruction now describes our email.
      Proven: a link-only sandbox order sent nothing and returned the link, and the fixture
      order delivered our invite. VolunteerBadge's form page still shows the template name,
      which John can rename in their dashboard.
- [x] One confirmation email, after payment, with the background check link. Done 2026-10-22,
      asked for by John. The Stripe webhook orders the check without its own invite, then
      sends the confirmation (`lib/email/registration-confirmation.ts`): the waiver, and when a
      check was ordered, its button, with "complete your background check" in the subject. A
      registration with nothing to pay gets it at submit. An admin re-order still sends the
      separate invite. Proven on the fixture: Ivy got nothing at submit and one combined email
      after a signed test payment; Hana, a free mentor with a clear check, got the plain
      confirmation at submit.
- [x] Background check link on our own domain. Done 2026-10-26, asked for by John after Resend
      warned that the VolunteerBadge link did not match the sending domain. The confirmation,
      the separate invite, and the reminders link to `/background-check?token=` with the
      registration token. Open checks forward to VolunteerBadge. A finished, expired, or
      unknown link gets a plain message. Proven on the fixture: the emailed link forwarded to
      Ivy's sandbox page, and the clear, expired, and bad-token cases showed their messages.
      The Stripe webhook's already-paid guard now also matches a NULL payment status.
- [x] Automatic reminder to register, with "I Can't Make It". Done 2026-10-29, asked for by
      John: nothing reminded someone approved who had not registered, and 7 Deer Camp invitees
      were in that state. A daily cron emails them 7 days and 2 days before registration
      closes, with their own link. The close date is mirrored from Sanity (migration 042);
      blank means two weeks before camp, which is November 6 for Deer Camp. "I Can't Make It"
      opens a page with a confirm button, which moves them to Dropped out with "Told us they
      cannot make it", logs their note, and emails info@. Proven on the fixture: one reminder
      per run, then nothing; the page changed nothing until the button was pressed; a second
      press logged nothing new.
- [x] All day logic in Eastern. Done 2026-10-29, asked for by John: "today" is the Eastern
      day everywhere (open and close dates, past camps, birthdays, check reminders), date-only
      values are read as written, and every timestamp prints in Eastern. Proven by tests run
      under UTC and Pacific clocks.

## Phase 5 — Matching and welcome

- [ ] Make camp private details private in Sanity. Found 2026-11-10: dataset "production" is
      public, so anyone can read Camp Locations and Mentee Perk Codes, and their history,
      through the API with no login. Private datasets need a paid plan. A separate private
      document fixed it on 2026-11-10, then was reverted the same day: two places to edit one
      camp was worse. John will look at upgrading Sanity. Then: switch the dataset to
      Private and make sure anonymous reads fail. The site already reads with a token.
- [x] Auto-match on interest overlap, max 3 mentees per mentor, guardian pairs kept together
- [x] Manual match and unmatch in the admin
- [x] Role-specific welcome packet email with camp locations and perks, gated on screening
- [x] Mentors are asked about a shirt rather than charged for one
- [x] Unique OnX promo code for each mentee in the welcome packet. Done 2026-11-10, asked for
      the same day: OnX gave Deer Camp single-use codes, one per mentee. An admin pastes the
      batch on the camp page, each adult mentee claims one at packet send and keeps it on a
      re-send, and the send refuses while a pool is short. Migration 043. Proven on the
      fixture: a short pool refused the send with 0 packets out, then Ada's packet carried
      her code and Bo's carried none.
- [x] A note from the camp at the top of every welcome packet, written in Sanity (Welcome
      Packet Note, Camp tab). Done 2026-11-10, asked for the same day. Migration 044 mirrors
      it to Supabase. Proven on the fixture: blank lines split paragraphs in the sent mail.
      The Sanity to Supabase mirror is first seen live when the Deer Camp note is published.
- [x] Mentors must give a phone, because mentees see it in the packet. Done 2026-11-10,
      asked for the same day. The public forms already required one. The admin Add
      Participant form and the register form, for a mentor with none on file, now do too.
      The admin form no longer blanks a phone on file when its box is left empty. Proven on
      the fixture: both refusals fired, and the register form showed the phone field.
- [x] Mentee perk codes are entered in Sanity (Camp tab, Mentee Perk Codes), not on the admin
      page. Done 2026-11-10, asked for the same day. Synced to Supabase on publish, on the
      admin event list, on the admin code bar, and at packet send. A code removed in Sanity
      goes only while nobody holds it. Proven on the fixture by script: add 3, claim 1,
      remove 2 in Sanity, and the held code stayed. The admin bar is read-only.
- [x] Redeem steps under each code in the welcome packet. Done 2026-11-10, asked for the same
      day with OnX's wording. Entered in Sanity next to the codes (How to Redeem), prefilled
      for OnX, with {code} replaced by the mentee's code. Migration 045. Proven on the fixture:
      the sent packet showed the code, 3 numbered steps, and a working redeem link.
- [x] Condense the welcome packet so a long camp note reads well. Done 2026-11-10, asked for
      the same day. The note comes first, then two boxes: Camp Details (when, where, campsite
      with map links, the match) and Your Perks (perk, code, redeem steps). Phones never wrap.
      Perks now refresh from Sanity before each send too. Proven on the fixture for a mentee
      and a mentor packet.

## Phase 6 — Camp admin board

- [x] `position()` in `camp-pipeline.ts`: one person, one column, always
- [x] Seven-column board with drag and drop, requirement badges on cards
- [x] Attendance settable per person by dragging into Attended
- [x] Categorised exit: turned away and dropped out, each with a required reason
- [x] Table view with its own sorting, filtering, and bulk actions
- [x] Every transition written to a timeline, with the historical ones reconstructed
- [x] Per-person history on the contact profile
- [x] Requirement badges hidden on past camps, which predate the requirements
- [x] Summary header stops being the navigation
- [x] T-shirt count on the camp page. Done 2026-10-14: sizes for people registered and paid,
      with a progress bar of how many of everyone approved have got there. Older word sizes
      ("Large", "XXL") map to S to 3XL. Proven on the fixture camp.
- [x] Board members on a camp as Mentor or Staff. Done 2026-10-14, revised 2026-10-16: a
      Board panel on the camp page lists the 6 board members from Sanity, with a shirt size
      for each. Both roles are pre-registered with no email, owe nothing, land in Ready, get
      no welcome packet, and count for shirts. Proven on the fixture camp: no email sent.
- [x] Ready means signed, paid, and cleared, and board mentors get a welcome packet. Done
      2026-10-26, asked for by John: matching starts only once everyone is Ready, so the match
      cannot be part of Ready. A mentee in Ready keeps a "no mentor" badge, and the packet still
      waits for the match. Board members going as mentors now get the packet with their mentee
      assignments; Staff still get none. Proven on the fixture: an unmatched cleared mentee
      showed in Ready with "no mentor", and the packet button counted only the matched people.
- [x] Board members going as Staff get a welcome packet too. Done 2026-10-26, asked for by
      John: the same packet with no mentor or mentee section, and the mentor perks. Proven by
      rendering it: no match section, location and perks present, while a mentor's packet
      still lists the mentees.
- [x] Refund someone who paid and cannot come, from the camp page. Done 2026-11-22, asked
      for by John. Admins only (John and Evan Trebilcock): a Refund button in the table's
      Actions column. One step refunds in Stripe, marks the row refunded, moves it to Dropped
      out with a reason, logs both, and takes a linked minor with it. Checks: the amount Stripe
      still holds, a required note, the typed name, and one refund per registration. Survey
      answers from withdrawn or turned-away people no longer count in the impact numbers.
      Proven on the fixture in Stripe test mode: $96.65 of $105 refunded, a second try refused.
- [x] Refund form simplified. Done 2026-11-22, asked for by John after his own test: the
      note is optional and the typed name is gone. One confirm click names the person and the
      amount. Proven on the fixture: Bo Mentor refunded $96.65 with no note.

## Phase 7 — Email platform on Resend

- [x] Phase 0: shared React Email layout, all transactional email migrated onto it
- [x] Phase 1: Direct Mail removed, contacts imported, live signup sync enabled
- [x] Phase 2: event campaigns as Broadcasts
- [x] Phase 4: pre and post camp surveys on their own cron
- [x] Phase 5: mentee nurture sequence
- [x] Direct Mail teardown. Closed 2026-10-20 by John Trice: Direct Mail is no longer in use.
      `src/` has 0 references to `DIRECT_MAIL_*` or `GOOGLE_SHEETS_*`. The dead
      `scripts/setup-sheets.mjs` is still in the repo. Phase 3, the newsletter, moved to
      BACKLOG.md until there is an email strategy.

## Phase 8 — Fundraising and store

- [x] Stripe donations, one-off and recurring, with receipts and a manage page
- [x] Donor "cover the fees" top-up
- [ ] Merchandise store
- [ ] Register with NCDOR before the store opens
- [ ] Claim the E-585 sales tax refund on tax already paid (three-year bar, some is expiring)

## Phase 9 — Governance and compliance

- [ ] Decide the NC sales tax items above at the same meeting
- [x] Admin auth, role-based invites, last-admin guard, RLS on admin tables
- [x] Screening decisions recorded in writing, as the policy requires
- [x] Board adopts the background screening policy. Approval of draft v0.4 reported by John
      Trice on 2026-10-20. The vendor retention period in section 11.2 is still open.

## Verification

- [x] `verify-oo` skill at `.claude/skills/verify-oo/`: launches the app, signs into the
      admin without a password, drives a feature, and captures evidence to `.verify/`
- [x] Feature map at `.claude/skills/verify-oo/features/`, covering the camp board,
      registration, screening, the welcome packet, and the waitlist
