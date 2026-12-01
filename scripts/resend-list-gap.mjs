// Read-only. Compares Supabase contacts with the Resend "General" segment and the Resend
// account's contacts, and prints who is missing. Written 2026-12-01 before the Giving
// Tuesday send, because only website form signups sync to Resend.
//
//   node scripts/resend-list-gap.mjs            summary and the missing list
//   node scripts/resend-list-gap.mjs --json F   also writes the missing rows to F

import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const KEY = process.env.RESEND_API_KEY;
const SEGMENT = process.env.RESEND_SEGMENT_ID || "90f52db3-8069-4970-9fe2-e882727219e9";
const api = async (path) => {
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${KEY}` } });
    if (r.status === 429) { await new Promise((res) => setTimeout(res, 1100)); continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(`${path}: ${JSON.stringify(j)}`);
    return j;
  }
  throw new Error(`${path}: rate limited`);
};

async function all(base) {
  const out = [];
  let after = null;
  for (;;) {
    const sep = base.includes("?") ? "&" : "?";
    const j = await api(`${base}${sep}limit=100${after ? `&after=${after}` : ""}`);
    out.push(...j.data);
    if (!j.has_more) return out;
    after = j.data.at(-1).id;
    await new Promise((res) => setTimeout(res, 600));
  }
}

const domains = await api("/domains");
if (!domains.data.some((d) => d.name === "send.opportunityoutdoors.org")) throw new Error("wrong Resend account");

const account = await all("/contacts");
const inSegment = await all(`/contacts?segment_id=${SEGMENT}`);
const acctBy = new Map(account.map((c) => [c.email.toLowerCase(), c]));
const segSet = new Set(inSegment.map((c) => c.email.toLowerCase()));

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from("contacts").select("id, email, first_name, last_name, source, created_at").not("email", "is", null).range(from, from + 999);
  if (error) throw error;
  rows.push(...data);
  if (data.length < 1000) break;
}
const people = rows.filter((c) => !/\+zz\.|\+fixture@/i.test(c.email));

const missing = [];
const notInSegment = [];
for (const c of people) {
  const e = c.email.trim().toLowerCase();
  if (segSet.has(e)) continue;
  const a = acctBy.get(e);
  if (a) notInSegment.push({ ...c, unsubscribed: a.unsubscribed });
  else missing.push(c);
}

console.log(`Supabase contacts with email: ${people.length}`);
console.log(`Resend account contacts: ${account.length}, unsubscribed: ${account.filter((c) => c.unsubscribed).length}`);
console.log(`Resend General segment: ${inSegment.length}, unsubscribed: ${inSegment.filter((c) => c.unsubscribed).length}`);
console.log(`Missing from Resend entirely: ${missing.length}`);
console.log(`In the Resend account but not the segment: ${notInSegment.length} (${notInSegment.filter((c) => c.unsubscribed).length} unsubscribed)`);
const bySource = {};
for (const c of [...missing, ...notInSegment]) bySource[c.source ?? "none"] = (bySource[c.source ?? "none"] || 0) + 1;
console.log("By source:", bySource);
for (const c of [...missing, ...notInSegment].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
  console.log(`  ${c.created_at.slice(0, 10)}  ${(c.source ?? "").padEnd(22)} ${c.first_name ?? ""} ${c.last_name ?? ""}${"unsubscribed" in c ? `  [in account, unsub=${c.unsubscribed}]` : ""}`);
}
const i = process.argv.indexOf("--json");
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ missing, notInSegment }, null, 2));
