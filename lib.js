import * as cheerio from "cheerio";

const has = (text, words) => words.some((w) => {
  const escaped = w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(text.toLowerCase());
});

export function matches(job, f) {
  if (f.titleIncludes?.length && !has(job.title, f.titleIncludes)) return false;
  if (f.titleExcludes?.length && has(job.title, f.titleExcludes)) return false;
  // Custom sites usually don't expose a location, so unknown location passes.
  if (f.locationIncludes?.length && job.location && !has(job.location, f.locationIncludes)) return false;
  return true;
}

export function extractJobs(html, site) {
  const $ = cheerio.load(html);
  const pattern = new RegExp(site.linkPattern, "i");
  const jobs = new Map();
  $("a[href]").each((_, a) => {
    let url;
    try { url = new URL($(a).attr("href"), site.url); } catch { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    url.hash = "";
    const title = $(a).text().replace(/\s+/g, " ").trim();
    if (!pattern.test(url.href) || title.length < 4) return;
    jobs.set(url.href, { source: site.url, company: site.company, title, location: "", apply_link: url.href });
  });
  return [...jobs.values()];
}

// A source (the feed, or one custom site) seen for the first time is only recorded,
// never emailed, so the first run doesn't send hundreds of jobs.
export function findNew(jobs, state) {
  const known = new Set(state.sources);
  return jobs.filter((j) => known.has(j.source) && !state.seen[j.apply_link]);
}

export function updateState(jobs, sources, state, today) {
  for (const j of jobs) {
    state.seen[j.apply_link] = today;
  }
  state.sources = [...new Set([...state.sources, ...sources])];
  // Forget links that have been gone for 90 days.
  const cutoff = new Date(Date.parse(today) - 90 * 864e5).toISOString().slice(0, 10);
  for (const [link, last] of Object.entries(state.seen)) {
    if (last < cutoff) delete state.seen[link];
  }
  return state;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function buildEmail(jobs) {
  const byCompany = Object.groupBy
    ? Object.groupBy(jobs, (j) => j.company)
    : jobs.reduce((m, j) => ((m[j.company] ||= []).push(j), m), {});
  const names = Object.keys(byCompany).sort();
  const subject = names.length === 1
    ? `${names[0]} posted ${jobs.length} new job${jobs.length > 1 ? "s" : ""}`
    : `${jobs.length} new jobs at ${names.length} software houses`;
  const html = names.map((c) => `<h3>${esc(c)}</h3><ul>` + byCompany[c].map((j) =>
    `<li><a href="${esc(j.apply_link)}">${esc(j.title)}</a>${j.location ? ` (${esc(j.location)})` : ""}</li>`
  ).join("") + "</ul>").join("");
  return { subject, html };
}
