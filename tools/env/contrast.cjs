// contrast: text over the room and over the translucent panels, measured from pixels (axe can't judge text over
// an image, so it leaves these "incomplete"). For each text element: hide all text, screenshot, take the background
// pixel that is WORST for that text (5th percentile of the contrast over its box), and compare with WCAG AA.
//   PLAYWRIGHT=... BASE=http://127.0.0.1:8140 node tools/env/contrast.cjs
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs");
const BASE = process.env.BASE || "http://127.0.0.1:8140";
const HERO = [".rail .nm", ".rail .rl", ".rail .nav a", ".nav .ext", ".rfoot a", ".set-btn", ".intro", ".doors a", ".hint", ".mbar .nm", ".menu-btn"];
const PANEL = [".label", ".lnk", ".windex a", ".wplay", ".wgo", ".work h3 a", ".wmeta", ".wlede", ".wmedia figcaption span", ".arc a", ".arc .d", ".arc .g", ".arc .v", ".prose p", ".award-line", ".portrait figcaption", ".sk h3", ".sk li", ".when", ".what .role", ".what li", ".eb h3", ".eb dt", ".eb dd", ".contact h3", ".contact a", ".contact dt", ".foot", ".foot a",
  ".crumbs a", ".crumbs .path", ".kicker", ".case-head h1", ".lede", ".case-links a", ".shot figcaption", ".versions dt", ".versions dd", ".note", ".stack li", ".pn .lbl", ".pn .t", ".work-diagram text"];
const JOBS = [];
for (const time of ["night", "day"]) {
  JOBS.push({ time, rain: "on", scene: "still", vp: { width: 1440, height: 900 }, url: "/", settings: true, sel: [".sets button", ".set-now"] });
  for (const rain of ["on", "off"]) for (const scene of ["live", "still"]) JOBS.push({ time, rain, scene, vp: { width: 1440, height: 900 }, url: "/", sel: HERO });
  JOBS.push({ time, rain: "on", scene: "live", vp: { width: 390, height: 844 }, phone: true, url: "/", sel: HERO }, { time, rain: "on", scene: "live", vp: { width: 1024, height: 768 }, url: "/", sel: HERO });
  for (const id of ["projects", "archive", "about", "skills", "experience", "education", "contact"]) JOBS.push({ time, rain: "on", scene: "live", vp: { width: 1440, height: 900 }, url: "/", scroll: "#" + id, sel: PANEL });
  for (const s of ["oathx", "homelab", "aws", "triage", "trading-lab"]) for (const y of [0, 900, 1800]) JOBS.push({ time, rain: "on", scene: "still", vp: { width: 1440, height: 900 }, url: `/work/${s}/`, y, sel: PANEL });
  JOBS.push({ time, rain: "on", scene: "still", vp: { width: 390, height: 844 }, phone: true, url: "/work/oathx/", y: 0, sel: PANEL }, { time, rain: "on", scene: "still", vp: { width: 1440, height: 900 }, url: "/no-such-page", sel: PANEL });
}
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);

(async () => {
  const br = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const rows = [];
  for (const st of JOBS) {
    const ctx = await br.newContext({ viewport: st.vp, deviceScaleFactor: 1, isMobile: !!st.phone, hasTouch: !!st.phone });
    await ctx.addInitScript(() => { try { sessionStorage.setItem("booted", "1"); } catch (e) {} });
    const p = await ctx.newPage(); await p.goto(`${BASE}${st.url}?time=${st.time}&rain=${st.rain}&scene=${st.scene}&freeze`);
    if (st.scene === "live" && st.url === "/") await p.waitForFunction(() => document.querySelector(".env.is-live"), null, { timeout: 20000 });
    if (st.settings) await p.click(".set-btn");
    if (st.scroll) await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "start", behavior: "instant" }), st.scroll);
    if (st.y) await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), st.y);
    await p.waitForTimeout(st.scene === "live" && !st.scroll ? 4200 : 1800); // the hint fades in after 3.2 s; panels fade in on scroll
    const els = await p.evaluate((SEL) => { const out = [];
      // any CSS colour (rgb(), color(srgb ...) from color-mix(), ...) to [r, g, b, a] in 0-255, by painting one pixel
      const cv = document.createElement("canvas"); cv.width = cv.height = 1; const g = cv.getContext("2d", { willReadFrequently: true });
      const rgba = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = "#000"; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      SEL.forEach((s) => document.querySelectorAll(s).forEach((e, i) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        if (r.width < 2 || r.height < 2 || cs.visibility === "hidden" || r.top < 0 || r.bottom > innerHeight || r.right < 0 || r.left > innerWidth || !e.textContent.trim()) return;
        const col = e instanceof SVGElement && cs.fill && cs.fill !== "none" ? cs.fill : cs.color;
        const m = rgba(col); let op = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) op *= +getComputedStyle(n).opacity;
        if (op < .05) return; // not shown at all in this state
        out.push({ s: s + (i ? `[${i}]` : ""), text: e.textContent.trim().slice(0, 28), box: { x: r.x, y: r.y, width: Math.min(r.width, innerWidth - r.x), height: r.height }, rgb: m.slice(0, 3), a: (m[3] ?? 1) * op, px: parseFloat(cs.fontSize), wt: +cs.fontWeight }); })); return out; }, st.sel);
    await p.evaluate(() => { document.querySelectorAll("body *").forEach((e) => { e.style.setProperty("color", "transparent", "important"); e.style.setProperty("text-shadow", "none", "important"); if (e instanceof SVGTextElement) e.style.setProperty("fill", "transparent", "important"); });
      document.querySelectorAll(".ic, .doors svg, .nav svg").forEach((e) => e.style.setProperty("visibility", "hidden", "important")); });
    await p.waitForTimeout(300);
    const shot = (await p.screenshot()).toString("base64");
    const res = await p.evaluate(async ({ shot, els }) => { const img = new Image(); img.src = "data:image/png;base64," + shot; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      return els.map((e) => { const d = g.getImageData(Math.round(e.box.x), Math.round(e.box.y), Math.max(1, Math.round(e.box.width)), Math.max(1, Math.round(e.box.height))).data; const px = [];
        for (let i = 0; i < d.length; i += 16) px.push([d[i], d[i + 1], d[i + 2]]); return px; }); }, { shot, els });
    els.forEach((e, k) => {
      const L = res[k].map((b) => { const t = e.rgb.map((c, j) => c * e.a + b[j] * (1 - e.a)); return ratio(lum(t), lum(b)); }).sort((a, b) => a - b);
      const worst = L[Math.floor(L.length * .05)], med = L[Math.floor(L.length * .5)];
      const large = e.px >= 24 || (e.px >= 18.66 && e.wt >= 700), need = large ? 3 : 4.5;
      rows.push({ state: `${st.url}${st.scroll || ""}${st.y ? "@" + st.y : ""} ${st.time}/${st.rain}/${st.scene}/${st.vp.width}`, el: e.s, text: e.text, px: e.px, worst5: +worst.toFixed(2), median: +med.toFixed(2), need, pass: worst >= need });
    });
    await ctx.close();
  }
  await br.close();
  const bad = rows.filter((r) => !r.pass);
  console.log(`${rows.length} text boxes measured in ${JOBS.length} states, ${bad.length} below AA at their 5th-percentile background`);
  if (!rows.length || bad.length) process.exitCode = 1;
  const key = (r) => r.el.replace(/\[\d+\]$/, "") + " (" + r.state.split(" ")[1] + ")";
  const byEl = {}; bad.forEach((r) => (byEl[key(r)] = byEl[key(r)] || []).push(`${r.text.slice(0, 14)}@${r.state.split(" ")[0]}:${r.worst5}/${r.need}`));
  Object.entries(byEl).forEach(([k, v]) => console.log("  " + k.padEnd(40), v.length + "×", v.slice(0, 3).join("  ")));
  fs.mkdirSync("docs/env", { recursive: true }); fs.writeFileSync("docs/env/contrast.json", JSON.stringify({ base: BASE, method: "all text hidden, page screenshotted, 5th-percentile contrast of each text box's colour over its own pixels", rows }, null, 1));
})();
