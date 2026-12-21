// a11y: axe (WCAG 2.0/2.1/2.2 A and AA) on every Environment page and its open states, night and day.
//   PLAYWRIGHT=<path to playwright> AXE=<path to @axe-core/playwright> BASE=http://127.0.0.1:8140 node tools/env/a11y.cjs
// Writes docs/env/a11y.json. "incomplete" items are the ones axe could not decide (usually contrast over an image);
// they are listed, not counted as passes.
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const { AxeBuilder } = require(process.env.AXE || "@axe-core/playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://127.0.0.1:8140";
const D = { viewport: { width: 1440, height: 900 } }, M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const T = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const JOBS = [];
for (const time of ["night", "day"]) {
  JOBS.push([`home ${time}`, D, `/?time=${time}`], [`home still ${time}`, D, `/?time=${time}&scene=still`], [`home phone ${time}`, M, `/?time=${time}&scene=still`],
    [`menu open ${time}`, M, `/?time=${time}&scene=still`, async (p) => { await p.tap(".menu-btn"); await p.waitForTimeout(500); }],
    [`settings open ${time}`, D, `/?time=${time}&scene=still`, p => p.click(".set-btn")],
    [`Selected work ${time}`, D, `/?time=${time}`, async (p) => { await p.waitForFunction(() => document.querySelector(".env.is-live"), null, { timeout: 20000 }); await p.click(".rail [data-work]"); await p.waitForTimeout(2500); }],
    [`404 ${time}`, D, `/no-such-page?time=${time}`]);
  for (const s of ["oathx", "homelab", "aws", "triage", "trading-lab"]) JOBS.push([`case ${s} ${time}`, D, `/work/${s}/?time=${time}`]);
}
JOBS.push(["island open", D, "/?scene=still#island", async (p) => { await p.waitForFunction(() => document.documentElement.classList.contains("in-world"), null, { timeout: 20000 }); await p.waitForTimeout(3000); }]);
JOBS.push(["terminal (release page, for comparison)", D, "/terminal"]);

(async () => {
  const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const out = [];
  for (const [name, ctxo, url, act] of JOBS) {
    const ctx = await b.newContext(ctxo); await ctx.addInitScript(() => { try { sessionStorage.setItem("booted", "1"); } catch (e) {} });
    const p = await ctx.newPage(); await p.goto(BASE + url); await p.waitForTimeout(1200);
    if (act) await act(p);
    const r = await new AxeBuilder({ page: p }).withTags(T).analyze();
    const v = r.violations.map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, nodes: x.nodes.slice(0, 4).map((n) => n.target.join(" ") + " :: " + (n.failureSummary || "").split("\n").slice(1, 2).join("").trim()) }));
    const inc = r.incomplete.map((x) => ({ id: x.id, n: x.nodes.length }));
    out.push({ name, url, violations: v, incomplete: inc });
    console.log((v.length ? "FAIL " : "ok   ") + name.padEnd(34) + (v.length ? v.map((x) => `${x.id}(${x.impact},${x.n})`).join(" ") : "") + (inc.length ? "   [undecided: " + inc.map((x) => x.id + "×" + x.n).join(" ") + "]" : ""));
    await ctx.close();
  }
  await b.close();
  if (out.some(r => r.violations.length)) process.exitCode = 1;
  fs.mkdirSync("docs/env", { recursive: true }); fs.writeFileSync("docs/env/a11y.json", JSON.stringify({ base: BASE, tags: T, ran: new Date().toISOString(), pages: out }, null, 1));
})();
