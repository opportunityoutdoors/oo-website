// Giving Tuesday 2026 appeal. One-off send script, kept for the record of what went out.
//
//   npx tsx scripts/giving-tuesday-2026.tsx render              writes the HTML to .verify/
//   npx tsx scripts/giving-tuesday-2026.tsx test <email>        one email to one address
//   npx tsx scripts/giving-tuesday-2026.tsx broadcast           creates the broadcast, unsent
//   npx tsx scripts/giving-tuesday-2026.tsx send <broadcastId>  sends that broadcast
//
// Reads RESEND_API_KEY from .env.local, and refuses to run unless that key's account owns
// send.opportunityoutdoors.org, so it cannot reach another business's Resend account.

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { mkdirSync, writeFileSync } from "node:fs";
import { render } from "@react-email/render";
import * as React from "react";
import { Resend } from "resend";
import { GivingTuesday } from "../src/emails/templates/GivingTuesday";

const SITE = "https://opportunityoutdoors.org";
// The footer's site link reads NEXT_PUBLIC_SITE_URL, which .env.local sets to the Vercel
// preview address. The first test on 2026-12-01 went out with that link. Pin it here.
process.env.NEXT_PUBLIC_SITE_URL = SITE;
const DONATE_URL = `${SITE}/donate?campaign=giving-tuesday-2026`;
const MENTOR_URL = `${SITE}/signup?path=mentor`;
const SUBJECT = "Help us double the number of new hunters next year";
const FROM = process.env.MARKETING_FROM || "Opportunity Outdoors <hello@send.opportunityoutdoors.org>";
const REPLY_TO = process.env.REPLY_TO_EMAIL || "info@opportunityoutdoors.org";
const SEGMENT_ID = process.env.RESEND_SEGMENT_ID || "90f52db3-8069-4970-9fe2-e882727219e9";

async function html(firstName: string, unsubscribeUrl: string) {
  return render(
    React.createElement(GivingTuesday, { firstName, donateUrl: DONATE_URL, mentorUrl: MENTOR_URL, unsubscribeUrl }),
  );
}

async function client() {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await resend.domains.list();
  if (error) throw new Error(`Resend: ${error.message}`);
  const names = (data?.data ?? []).map((d) => d.name);
  if (!names.includes("send.opportunityoutdoors.org")) {
    throw new Error(`Wrong Resend account. Domains: ${names.join(", ") || "none"}`);
  }
  return resend;
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);

  if (cmd === "render") {
    mkdirSync(".verify/giving-tuesday", { recursive: true });
    writeFileSync(".verify/giving-tuesday/email.html", await html("John", "#unsubscribe"));
    console.log("wrote .verify/giving-tuesday/email.html");
    return;
  }

  const resend = await client();

  if (cmd === "test") {
    if (!arg?.includes("@")) throw new Error("usage: test <email>");
    // A plain send has no unsubscribe substitution, so the test footer links to the site.
    const { data, error } = await resend.emails.send({
      from: FROM,
      replyTo: REPLY_TO,
      to: arg,
      subject: `[TEST] ${SUBJECT}`,
      html: await html("John", SITE),
    });
    if (error) throw new Error(error.message);
    console.log("test sent", data?.id);
    return;
  }

  if (cmd === "broadcast") {
    const { data, error } = await resend.broadcasts.create({
      name: "Giving Tuesday 2026",
      segmentId: SEGMENT_ID,
      from: FROM,
      replyTo: REPLY_TO,
      subject: SUBJECT,
      html: await html("{{{FIRST_NAME|there}}}", "{{{RESEND_UNSUBSCRIBE_URL}}}"),
    });
    if (error) throw new Error(error.message);
    console.log("broadcast created, not sent", data?.id);
    return;
  }

  if (cmd === "send") {
    if (!arg) throw new Error("usage: send <broadcastId>");
    const { data, error } = await resend.broadcasts.send(arg);
    if (error) throw new Error(error.message);
    console.log("broadcast sent", data?.id);
    return;
  }

  throw new Error("usage: render | test <email> | broadcast | send <broadcastId>");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
