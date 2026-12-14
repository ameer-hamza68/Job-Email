import test from "node:test";
import assert from "node:assert/strict";
import { matches, extractJobs, findNew, updateState, buildEmail } from "../lib.js";

const site = { company: "Acme", url: "https://acme.test/careers", linkPattern: "/careers/.+" };
const page = (...ids) => ids.map((i) => `<a href="/careers/${i}">React Developer ${i}</a>`).join("") + '<a href="/about">About us</a>';

test("extracts only job links", () => {
  assert.deepEqual(extractJobs(page(1, 2), site).map((j) => j.apply_link),
    ["https://acme.test/careers/1", "https://acme.test/careers/2"]);
});

test("first sighting is silent, later job alerts once", () => {
  const state = { sources: [], seen: {} };
  const first = extractJobs(page(1), site);
  assert.equal(findNew(first, state).length, 0);
  updateState(first, [site.url], state, "2026-12-13");
  const second = extractJobs(page(1, 2), site);
  assert.equal(findNew(second, state).length, 1);
  updateState(second, [site.url], state, "2026-12-14");
  assert.equal(findNew(second, state).length, 0);
});

test("filters match whole words", () => {
  const f = { titleIncludes: ["intern"], titleExcludes: ["sr."], locationIncludes: ["lahore"] };
  assert.ok(matches({ title: "AI Intern", location: "Lahore, Pakistan" }, f));
  assert.ok(!matches({ title: "Internal Auditor", location: "Lahore" }, f));
  assert.ok(!matches({ title: "Sr. Intern", location: "Lahore" }, f));
  assert.ok(!matches({ title: "AI Intern", location: "Karachi" }, f));
});

test("email names the company and escapes HTML", () => {
  const mail = buildEmail([{ company: "Acme", title: "<b>Dev</b>", location: "", apply_link: "https://acme.test/1" }]);
  assert.equal(mail.subject, "Acme posted 1 new job");
  assert.ok(mail.html.includes("&lt;b&gt;Dev"));
});

test("first opening at a site that had none still alerts", () => {
  const state = updateState([], [site.url], { sources: [], seen: {} }, "2026-12-13");
  assert.equal(findNew(extractJobs(page(1), site), state).length, 1);
});
