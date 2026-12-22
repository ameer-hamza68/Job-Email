import { readFile, writeFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import { matches, extractJobs, findNew, updateState, buildEmail } from "./lib.js";

const dry = process.argv.includes("--dry");
const config = JSON.parse(await readFile("config.json", "utf8"));

async function get(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (job-alert; personal use)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const jobs = [];
const problems = [];
const sources = []; // the ones that were fetched successfully this run

if (config.feedUrl) {
  try {
    const feed = JSON.parse(await get(config.feedUrl));
    jobs.push(...feed
      .filter((j) => j.title && j.company && /^https?:/.test(j.apply_link))
      .map((j) => ({ ...j, source: "feed" })));
    sources.push("feed");
    const newest = feed.map((j) => j.date_scraped).sort().at(-1);
    if (Date.now() - Date.parse(newest) > 3 * 864e5) problems.push(`Feed is stale (last update ${newest})`);
  } catch (e) {
    problems.push(`Feed: ${e.message}`);
  }
}

for (const site of config.customSites) {
  try {
    const found = extractJobs(await get(site.url), site);
    if (!found.length) problems.push(`${site.company}: no job links found (check url / linkPattern)`);
    jobs.push(...found);
    sources.push(site.url);
  } catch (e) {
    problems.push(`${site.company}: ${e.message}`);
  }
}

problems.forEach((p) => console.warn("WARNING", p));
if (!sources.length) throw new Error("No source could be fetched");

let state;
try {
  state = JSON.parse(await readFile("state.json", "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  state = { sources: [], seen: {} };
}

const firstRun = state.sources.length === 0;
const fresh = findNew(jobs, state).filter((j) => matches(j, config.filters));
console.log(`Fetched ${jobs.length} jobs, ${fresh.length} new match your filters.`);

if (dry) {
  const sample = jobs.filter((j) => matches(j, config.filters));
  console.log(`${sample.length} open jobs match your filters right now. First 10:`);
  sample.slice(0, 10).forEach((j) => console.log(`- ${j.company}: ${j.title} (${j.location || "?"})`));
  process.exit(0);
}

const { GMAIL_USER, GMAIL_APP_PASSWORD, ALERT_TO } = process.env;
if (!GMAIL_USER || !GMAIL_APP_PASSWORD) throw new Error("Set GMAIL_USER and GMAIL_APP_PASSWORD");

let mail = null;
if (firstRun) {
  const open = jobs.filter((j) => matches(j, config.filters)).length;
  mail = {
    subject: "Job alert is running",
    html: `<p>Watching ${new Set(jobs.map((j) => j.company)).size} companies. ${open} open jobs match your filters right now. From now on you'll only get new ones.</p>`,
  };
} else if (fresh.length) {
  mail = buildEmail(fresh);
} else {
  const warnings = problems.length ? ` Warnings: ${problems.join("; ")}` : "";
  mail = { subject: "No new jobs", text: `No new jobs matching your filters since the last check.${warnings}` };
}

const transport = nodemailer.createTransport({
  service: "gmail",
  auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
});
await transport.sendMail({ from: `Job Alert <${GMAIL_USER}>`, to: ALERT_TO || GMAIL_USER, ...mail });
console.log("Email sent:", mail.subject);

// Saved only after the email succeeds, so a failed send is retried next run.
const today = new Date().toISOString().slice(0, 10);
await writeFile("state.json", JSON.stringify(updateState(jobs, sources, state, today), null, 1));
