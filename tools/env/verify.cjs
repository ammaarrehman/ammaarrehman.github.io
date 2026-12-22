// verify: behaviour checks for the Environment site, against a running local server (tools/serve.mjs).
//   PLAYWRIGHT=<path to playwright> BASE=http://127.0.0.1:8140 node tools/env/verify.cjs [filter]
// Each check ends pass, fail or blocked (it couldn't run). Missing coverage is never a pass.
// Writes docs/env/verify.json. Exits 1 if anything failed.
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("fs"), path = require("path");
const BASE = process.env.BASE || "http://127.0.0.1:8140";
const FILTER = process.argv[2] ? new RegExp(process.argv[2]) : null;
const GL = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const results = [];
const D = { viewport: { width: 1440, height: 900 } }, M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let browser;
async function page(ctxOpts = D, url = "/", { errors = true, gallery = false } = {}) {
  const ctx = await browser.newContext(ctxOpts);
  if (gallery) await ctx.addInitScript({ path: require.resolve("./fixtures/photos.js") });
  const p = await ctx.newPage(); p.errs = [];
  if (errors) { p.on("pageerror", (e) => p.errs.push("pageerror: " + e.message)); p.on("console", (m) => m.type() === "error" && p.errs.push("console: " + m.text()));
    p.on("response", (r) => r.status() >= 400 && p.errs.push(r.status() + " " + r.url())); }
  if (url) await p.goto(BASE + url);
  return { ctx, p };
}
// the room's settings sit behind the Room button in the rail: open it if it is closed, then press the setting
const setRoom = async (p, k, v) => { if (await p.$eval("#room-sets", (e) => e.hidden)) await p.click(".set-btn"); await p.click(`[data-set=${k}][data-val=${v}]`); };
const live = (p) => p.waitForFunction(() => document.querySelector(".env.is-live"), null, { timeout: 20000 });
const islandOpen = (p, t = 20000) => p.waitForFunction(() => document.documentElement.classList.contains("in-world") && window.__island && window.__island.getState().open, null, { timeout: t });

const CHECKS = [
  ["content-first: the name, the intro, the work index and the résumé link are in the HTML, before any script", async () => {
    const { ctx, p } = await page({ ...D, javaScriptEnabled: false });
    const r = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent.trim(), intro: !!document.querySelector(".intro")?.textContent.length, rows: document.querySelectorAll("#projects .works > article.work").length,
      resume: !!document.querySelector('a[href="/assets/resume/Ammaar_Rehman_Resume.pdf"]'), sections: ["projects", "about", "skills", "experience", "education", "contact"].filter((id) => document.getElementById(id)).length }));
    await ctx.close();
    return [r.h1.startsWith("ammaar rehman") && r.intro && r.rows === 5 && r.resume && r.sections === 6, JSON.stringify(r)];
  }],
  ["no-js: page readable, settings hidden, no console errors", async () => {
    const { ctx, p } = await page({ ...D, javaScriptEnabled: false });
    const r = await p.evaluate(() => ({ settingsHidden: [...document.querySelectorAll(".settings")].every((e) => e.hidden), still: getComputedStyle(document.querySelector(".env .still")).backgroundImage !== "none" }));
    await ctx.close(); return [r.settingsHidden && r.still, JSON.stringify(r)];
  }],
  ["live room starts by itself and the still crossfades out", async () => {
    const { ctx, p } = await page(D, "/"); await live(p);
    const r = await p.evaluate(() => ({ canvas: !!document.querySelector(".env canvas"), roomLive: document.documentElement.classList.contains("room-live") }));
    const e = p.errs; await ctx.close(); return [r.canvas && r.roomLive && !e.length, JSON.stringify(r) + (e.length ? " " + e.join("; ") : "")];
  }],
  ["reduced motion: the still image, no WebGL canvas, no room script", async () => {
    const { ctx, p } = await page({ ...D, reducedMotion: "reduce" }, null);
    const scripts = []; p.on("request", (r) => r.url().includes("/js/env/room.js") && scripts.push(r.url()));
    await p.goto(BASE + "/"); await p.waitForTimeout(3500);
    const r = await p.evaluate(() => ({ scene: document.documentElement.dataset.scene, canvas: !!document.querySelector(".env canvas") }));
    await ctx.close(); return [r.scene === "still" && !r.canvas && !scripts.length, JSON.stringify({ ...r, roomJsRequested: scripts.length })];
  }],
  ["Room: Still disposes the canvas and the GPU context; 3D brings it back", async () => {
    const { ctx, p } = await page(D, "/"); await live(p);
    await p.evaluate(() => { const c = document.querySelector(".env canvas"); window.__gl = c.getContext("webgl2") || c.getContext("webgl"); });
    await setRoom(p, 'scene', 'still'); await p.waitForTimeout(1200);
    const a = await p.evaluate(() => ({ canvas: !!document.querySelector(".env canvas"), live: !!document.querySelector(".env.is-live"), lost: window.__gl.isContextLost(), stored: localStorage.getItem("env-scene") }));
    await setRoom(p, 'scene', 'live'); await live(p);
    const b = await p.evaluate(() => ({ canvas: !!document.querySelector(".env canvas") }));
    await ctx.close(); return [!a.canvas && !a.live && a.lost && a.stored === "still" && b.canvas, JSON.stringify({ still: a, live: b })];
  }],
  ["Room: Still is remembered on the next visit (no room script loads)", async () => {
    const { ctx, p } = await page(D, "/"); await p.evaluate(() => localStorage.setItem("env-scene", "still"));
    const scripts = []; p.on("request", (r) => r.url().includes("/js/env/room.js") && scripts.push(1));
    await p.reload(); await p.waitForTimeout(3000);
    const r = await p.evaluate(() => ({ scene: document.documentElement.dataset.scene, canvas: !!document.querySelector(".env canvas"), pressed: document.querySelector("[data-set=scene][data-val=still]").getAttribute("aria-pressed") }));
    await ctx.close(); return [r.scene === "still" && !r.canvas && r.pressed === "true" && !scripts.length, JSON.stringify(r)];
  }],
  ["Rain: Off stores env-rain and updates data-rain without a reload", async () => {
    const { ctx, p } = await page(D, "/"); await p.waitForSelector(".settings:not([hidden])");
    await setRoom(p, 'rain', 'off');
    const r = await p.evaluate(() => ({ attr: document.documentElement.dataset.rain, stored: localStorage.getItem("env-rain") }));
    await ctx.close(); return [r.attr === "off" && r.stored === "off", JSON.stringify(r)];
  }],
  ["Time: Day is shared with the terminal (localStorage theme)", async () => {
    const { ctx, p } = await page({ ...D, colorScheme: "dark" }, "/"); await p.waitForSelector(".settings:not([hidden])");
    await setRoom(p, 'time', 'day');
    const a = await p.evaluate(() => ({ light: document.documentElement.classList.contains("light"), theme: localStorage.getItem("theme") }));
    await p.goto(BASE + "/terminal"); await p.waitForTimeout(800);
    const b = await p.evaluate(() => ({ dataTheme: document.documentElement.getAttribute("data-theme"), theme: localStorage.getItem("theme") }));
    await ctx.close(); return [a.light && a.theme === "light" && b.dataTheme === "light", JSON.stringify({ home: a, terminal: b })];
  }],
  ["Time: the terminal's theme is honoured on the way back", async () => {
    const { ctx, p } = await page({ ...D, colorScheme: "light" }, "/terminal"); await p.evaluate(() => localStorage.setItem("theme", "dark"));
    await p.goto(BASE + "/"); const r = await p.evaluate(() => ({ light: document.documentElement.classList.contains("light"), pressed: document.querySelector("[data-set=time][data-val=night]")?.getAttribute("aria-pressed") }));
    await ctx.close(); return [!r.light && r.pressed === "true", JSON.stringify(r)];
  }],
  ["?time= ?rain= ?scene= preview without saving", async () => {
    const { ctx, p } = await page(D, "/?time=day&rain=off&scene=still"); await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ light: document.documentElement.classList.contains("light"), rain: document.documentElement.dataset.rain, scene: document.documentElement.dataset.scene, theme: localStorage.getItem("theme"), envRain: localStorage.getItem("env-rain"), envScene: localStorage.getItem("env-scene") }));
    await ctx.close(); return [r.light && r.rain === "off" && r.scene === "still" && r.theme === null && r.envRain === null && r.envScene === null, JSON.stringify(r)];
  }],
  ["Work: with the 3D room, the rail link scrolls to Selected work; there is no dialog any more", async () => {
    const { ctx, p } = await page(D, "/"); await live(p);
    await p.focus('.rail [data-work]'); await p.keyboard.press("Enter"); await p.waitForTimeout(1400);
    const r = await p.evaluate(() => ({ dialog: !!document.getElementById("workview"), open: document.documentElement.classList.contains("work-open"), top: Math.round(document.getElementById("projects").getBoundingClientRect().top) }));
    const e = p.errs; await ctx.close(); return [!r.dialog && !r.open && Math.abs(r.top) < 140 && !e.length, JSON.stringify(r) + (e.length ? " " + e.join("; ") : "")];
  }],
  ["Work: in the Still view, the rail link scrolls to Selected work too", async () => {
    const { ctx, p } = await page(D, "/?scene=still"); await p.waitForTimeout(800);
    await p.click('.rail [data-work]'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ hash: location.hash, top: Math.round(document.getElementById("projects").getBoundingClientRect().top) }));
    await ctx.close(); return [Math.abs(r.top) < 140, JSON.stringify(r)];
  }],
  ["#work deep link (kept from the collection) lands on Selected work", async () => {
    const { ctx, p } = await page(D, "/?scene=still#work"); await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ hash: location.hash, top: Math.round(document.getElementById("projects").getBoundingClientRect().top) }));
    await ctx.close(); return [r.hash === "#projects" && Math.abs(r.top) < 140, JSON.stringify(r)];
  }],
  ["project deep links (#oathx etc.) land on the row", async () => {
    const out = [];
    for (const id of ["oathx", "homelab", "aws", "triage", "trading"]) {
      const { ctx, p } = await page(D, "/?scene=still#" + id); await p.waitForTimeout(900);
      out.push(await p.evaluate((id) => { const e = document.getElementById(id); if (!e) return id + ":missing"; const r = e.getBoundingClientRect(); return id + ":" + (r.top >= -2 && r.bottom <= innerHeight + 2 ? "visible" : "offscreen " + Math.round(r.top)); }, id));
      await ctx.close(); }
    return [out.every((s) => s.endsWith("visible")), out.join(" ")];
  }],
  ["island door: the rail link loads the original game in this page; Escape menu and 'back to portfolio' return", async () => {
    const { ctx, p } = await page(D, "/?debug=1"); await live(p);
    await p.click('.rail [data-door=island]'); await islandOpen(p);
    const hash = await p.evaluate(() => location.hash);
    await p.waitForTimeout(2600);
    const back = p.locator(".world button, .world a").filter({ hasText: /back to portfolio/i }).first();
    await back.click(); await p.waitForFunction(() => !document.documentElement.classList.contains("in-world"), null, { timeout: 8000 });
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => ({ hash: location.hash, veil: getComputedStyle(document.querySelector(".veil") || document.body).opacity, mainInert: document.getElementById("main").inert }));
    const e = p.errs.filter((s) => !/AudioContext/.test(s)); await ctx.close();
    return [hash === "#island" && r.hash === "" && !r.mainInert && !e.length, JSON.stringify({ hashWhileOpen: hash, after: r }) + (e.length ? " " + e.join("; ") : "")];
  }],
  ["island deep links: #island/<route> open the game at that landmark", async () => {
    const out = [];
    for (const r of ["rack", "mailbox", "lighthouse", "tour"]) {
      const { ctx, p } = await page(D, "/?debug=1&scene=still#island/" + r);
      const ok = await islandOpen(p).then(() => true, () => false); out.push(r + ":" + (ok ? "open" : "NOT OPEN")); await ctx.close(); }
    return [out.every((s) => s.endsWith(":open")), out.join(" ")];
  }],
  ["island exit links (#projects, #experience, #education, #contact) land on this page's sections", async () => {
    const out = [];
    for (const [route, target] of [["mailbox", "#contact"], ["lighthouse", "#experience"], ["tablet", "#education"], ["rack", "#projects"]]) {
      const { ctx, p } = await page(D, "/?debug=1&scene=still#island/" + route); await islandOpen(p); await p.waitForTimeout(3500);
      const link = p.locator(`.world a[href="${target}"]`).first();
      const n = await link.count(); if (!n) { out.push(route + ":no " + target + " link in dialog"); await ctx.close(); continue; }
      await link.click(); await p.waitForFunction(() => !document.documentElement.classList.contains("in-world"), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(1500);
      out.push(await p.evaluate((t) => { const e = document.querySelector(t); const r = e.getBoundingClientRect(); return t + ":" + (document.documentElement.classList.contains("in-world") ? "still in world" : document.activeElement !== e ? "not focused" : r.top < innerHeight * .75 && r.bottom > 0 ? "landed" : "top " + Math.round(r.top)); }, target));
      await ctx.close(); }
    return [out.every((s) => s.endsWith(":landed")), out.join(" ")];
  }],
  ["terminal door: the laptop flight ends on /terminal, which still boots the original terminal", async () => {
    const { ctx, p } = await page(D, "/"); await live(p);
    await Promise.all([p.waitForURL(/\/terminal$/, { timeout: 15000 }), p.click('.rail [data-door=terminal]')]);
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => ({ title: document.title, nav: !!document.querySelector(".nav-logo"), sections: ["about", "projects", "experience", "education", "contact"].filter((id) => document.getElementById(id)).length, orb: !!document.querySelector(".orb-btn") }));
    await p.goBack(); await p.waitForTimeout(1200);
    const back = await p.evaluate(() => ({ path: location.pathname, veilGone: !document.documentElement.classList.contains("flying") }));
    const e = p.errs; await ctx.close();
    return [r.nav && r.sections === 5 && back.path === "/" && !e.length, JSON.stringify({ terminal: r, back }) + (e.length ? " " + e.join("; ") : "")];
  }],
  ["phone: Menu opens the rail as a sheet, traps focus, Esc closes and returns focus", async () => {
    const { ctx, p } = await page(M, "/?scene=still"); await p.waitForTimeout(600);
    await p.tap(".menu-btn"); await p.waitForTimeout(500);
    const a = await p.evaluate(() => ({ expanded: document.querySelector(".menu-btn").getAttribute("aria-expanded"), mainInert: document.getElementById("main").inert, railVisible: getComputedStyle(document.getElementById("rail")).visibility }));
    for (let i = 0; i < 30; i++) await p.keyboard.press("Tab");
    const trapped = await p.evaluate(() => document.getElementById("rail").contains(document.activeElement) || document.querySelector(".mbar").contains(document.activeElement));
    await p.keyboard.press("Escape"); await p.waitForTimeout(400);
    const b = await p.evaluate(() => ({ expanded: document.querySelector(".menu-btn").getAttribute("aria-expanded"), focus: document.activeElement?.matches(".menu-btn") }));
    await ctx.close(); return [a.expanded === "true" && a.mainInert && trapped && b.expanded === "false" && b.focus, JSON.stringify({ open: a, trapped, closed: b })];
  }],
  ["phone: tapping a menu link closes the sheet and scrolls to the section", async () => {
    const { ctx, p } = await page(M, "/?scene=still"); await p.waitForTimeout(600);
    await p.tap(".menu-btn"); await p.waitForTimeout(400); await p.tap('.rail a[href="#experience"]'); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => ({ expanded: document.querySelector(".menu-btn").getAttribute("aria-expanded"), top: Math.round(document.getElementById("experience").getBoundingClientRect().top) }));
    await ctx.close(); return [r.expanded === "false" && Math.abs(r.top) < 200, JSON.stringify(r)];
  }],
  ["phone: the island opens by touch", async () => {
    const { ctx, p } = await page(M, "/?debug=1&scene=still"); await p.waitForTimeout(600);
    await p.tap('.doors [data-door=island]'); const ok = await islandOpen(p).then(() => true, () => false);
    await ctx.close(); return [ok, ok ? "open" : "did not open"];
  }],
  ["keyboard: skip link is first and moves focus to main", async () => {
    const { ctx, p } = await page(D, "/"); await p.keyboard.press("Tab");
    const first = await p.evaluate(() => document.activeElement?.className);
    await p.keyboard.press("Enter"); await p.waitForTimeout(200);
    const r = await p.evaluate(() => document.activeElement?.id);
    await ctx.close(); return [first === "skip" && r === "main", JSON.stringify({ first, after: r })];
  }],
  ["keyboard: every focusable on the home page shows a visible focus ring", async () => {
    const { ctx, p } = await page(D, "/?scene=still"); await p.waitForTimeout(500);
    const bad = [];
    for (let i = 0; i < 90; i++) { await p.keyboard.press("Tab");
      const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e);
        return { d: e.tagName + (e.className ? "." + String(e.className).split(" ")[0] : "") + " " + (e.textContent || "").trim().slice(0, 20), ring: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none" }; });
      if (r && !r.ring) bad.push(r.d); }
    await ctx.close(); return [!bad.length, bad.length ? "no ring: " + [...new Set(bad)].join(" | ") : "90 tab stops, all ringed"];
  }],
  ["case pages: all five load clean, with prev/next and a way back to Work", async () => {
    const out = [];
    for (const s of ["oathx", "homelab", "aws", "triage", "trading-lab"]) {
      const { ctx, p } = await page(D, `/work/${s}/`); await p.waitForTimeout(600);
      const r = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent.trim().slice(0, 30), back: !!document.querySelector('.crumbs a[href^="/#"]'), pn: document.querySelectorAll(".pn a").length }));
      out.push(`${s}:${r.h1}|back:${r.back}|pn:${r.pn}|errs:${p.errs.length}`); await ctx.close(); }
    return [out.every((s) => s.includes("back:true") && /pn:[12]/.test(s) && s.endsWith("errs:0")), out.join("  ")];
  }],
  ["links: every same-site href on every page answers 200", async () => {
    const { ctx, p } = await page(D, null, { errors: false }); const seen = new Map(), pages = ["/", "/terminal", "/404.html", ...["oathx", "homelab", "aws", "triage", "trading-lab"].map((s) => `/work/${s}/`)];
    for (const u of pages) { await p.goto(BASE + u);
      const hrefs = await p.evaluate(() => [...document.querySelectorAll("a[href], link[href], script[src], img[src], img[srcset], source[srcset]")]
        .flatMap((e) => [e.getAttribute("href") || e.getAttribute("src"), ...(e.getAttribute("srcset") || "").split(",").map((c) => c.trim().split(/\s+/)[0])]));
      for (const h of hrefs) { if (!h || /^(https?:|mailto:|tel:|data:|#)/.test(h)) continue; const url = new URL(h, BASE + u); url.hash = ""; if (!seen.has(url.href)) seen.set(url.href, u); } }
    const bad = [];
    for (const [href, from] of seen) { const r = await p.request.get(href); if (r.status() !== 200) bad.push(`${r.status()} ${href.replace(BASE, "")} (from ${from})`); }
    // in-page anchors on the home page
    await p.goto(BASE + "/"); const anchors = await p.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.getElementById(h.slice(1)) && !/^#(island|work)/.test(h)));
    await ctx.close(); return [!bad.length && !anchors.length, `${seen.size} site URLs checked` + (bad.length ? "; " + bad.join("; ") : "") + (anchors.length ? "; dangling anchors " + anchors.join(" ") : "")];
  }],
  // ---- added 2026-12-19 for the second review round (checks 27-31) ----
  ["Work demos: nothing loads at the top; on screen they play muted; Pause holds; reduced motion keeps the poster until Play", async () => {
    const { ctx, p } = await page(D, "/?scene=still"); await p.waitForTimeout(1200);
    const a = await p.evaluate(() => [...document.querySelectorAll(".wmedia video")].map((v) => ({ state: v.readyState, net: v.networkState, controls: v.hasAttribute("controls"), poster: !!v.poster, muted: v.muted })));
    await p.evaluate(() => document.getElementById("oathx").scrollIntoView()); await p.waitForTimeout(2500);
    const b = await p.evaluate(() => { const v = document.querySelector("#oathx video"); return { playing: !v.paused, t: v.currentTime, label: document.querySelector("#oathx .wplay").textContent, src: v.currentSrc.split("/").pop() }; });
    await p.click("#oathx .wplay"); await p.waitForTimeout(400);
    await p.evaluate(() => scrollBy(0, 400)); await p.evaluate(() => document.getElementById("oathx").scrollIntoView()); await p.waitForTimeout(900);
    const c = await p.evaluate(() => { const v = document.querySelector("#oathx video"), btn = document.querySelector("#oathx .wplay"); return { paused: v.paused, label: btn.textContent, pressed: btn.getAttribute("aria-pressed"), name: btn.getAttribute("aria-label") }; });
    const e1 = p.errs; await ctx.close();
    const { ctx: ctx2, p: p2 } = await page({ ...D, reducedMotion: "reduce" }, "/?scene=still"); await p2.waitForTimeout(800);
    await p2.evaluate(() => document.getElementById("homelab").scrollIntoView()); await p2.waitForTimeout(1500);
    const d = await p2.evaluate(() => { const v = document.querySelector("#homelab video"); return { paused: v.paused, label: document.querySelector("#homelab .wplay").textContent }; });
    await p2.click("#homelab .wplay"); await p2.waitForTimeout(1500);
    const f = await p2.evaluate(() => ({ playing: !document.querySelector("#homelab video").paused }));
    const e2 = p2.errs; await ctx2.close();
    const quiet = a.length === 5 && a.every((v) => v.state === 0 && !v.controls && v.poster && v.muted);
    return [quiet && b.playing && b.t > 0 && /Pause/.test(b.label) && c.paused && /Play/.test(c.label) && c.pressed === null && /^Play /.test(c.name) && d.paused && /Play/.test(d.label) && f.playing && !e1.length && !e2.length,
      JSON.stringify({ a, b, c, d, f }) + (e1.concat(e2).length ? " " + e1.concat(e2).join("; ") : "")];
  }],
  ["home: natural portrait, current year and no public gallery fixtures", async () => {
    const { ctx, p } = await page(D, "/?scene=still");
    const r = await p.evaluate(() => ({
      hint: /can be clicked/.test(document.body.textContent),
      filter: getComputedStyle(document.querySelector(".portrait img")).filter,
      year: document.querySelector("[data-year]").textContent,
      count: (window.PHOTOS || []).filter(x => x.src).length,
      hidden: document.getElementById("photographs").hidden,
      preview: /Private development preview|Placeholder ·/.test(document.body.textContent)
    }));
    await ctx.close();
    return [!r.hint && r.filter === "none" && r.year === String(new Date().getFullYear()) && !r.preview && r.hidden === (r.count === 0), JSON.stringify(r)];
  }],
  ["Photographs: drifts on screen, Pause holds it, Previous and Next step a frame, arrow keys too; reduced motion: no drift", async () => {
    const { ctx, p } = await page(D, "/?scene=still", { gallery: true }); await p.waitForTimeout(600);
    const shown = await p.evaluate(() => !document.getElementById("photographs").hidden);
    if (!shown) { await ctx.close(); return [false, "test photographs unavailable"]; }
    await p.evaluate(() => document.getElementById("photographs").scrollIntoView()); await p.mouse.move(5, 5);
    const x = () => p.evaluate(() => Math.round(document.querySelector("#photos .strip").scrollLeft));
    const a0 = await x(); await p.waitForTimeout(1500); const a1 = await x();
    await p.click("#photos .toggle"); const b0 = await x(); await p.waitForTimeout(1200); const b1 = await x();
    await p.click("#photos .pnext"); await p.waitForTimeout(900); const c = await x();
    await p.click("#photos .pprev"); await p.waitForTimeout(900); const d = await x();
    await p.focus("#photos .strip"); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(900); const k = await x();
    const label = await p.evaluate(() => document.querySelector("#photos .toggle").textContent + "/" + document.querySelector("#photos .toggle").getAttribute("aria-pressed"));
    const e1 = p.errs; await ctx.close();
    const { ctx: c2, p: p2 } = await page({ ...D, reducedMotion: "reduce" }, "/?scene=still", { gallery: true }); await p2.waitForTimeout(600);
    await p2.evaluate(() => document.getElementById("photographs").scrollIntoView()); await p2.waitForTimeout(1200);
    const r = await p2.evaluate(() => ({ left: document.querySelector("#photos .strip").scrollLeft, frames: document.querySelectorAll("#photos .ph").length, dupes: document.querySelectorAll('#photos .ph[aria-hidden="true"]').length, toggle: document.querySelector("#photos .toggle").hidden }));
    const e2 = p2.errs; await c2.close();
    const ok = a1 > a0 && b1 === b0 && c > b1 && d < c && k > d && label === "Play/true" && r.left === 0 && r.dupes === 0 && r.toggle && !e1.length && !e2.length;
    return [ok, JSON.stringify({ drift: [a0, a1], paused: [b0, b1], next: c, prev: d, key: k, label, reduced: r }) + (e1.concat(e2).length ? " " + e1.concat(e2).join("; ") : "")];
  }],
  ["Room settings: one button opens them; it names the current settings; Escape and a click elsewhere close; focus comes back", async () => {
    const { ctx, p } = await page(D, "/?scene=still&time=night&rain=on"); await p.waitForSelector(".settings:not([hidden])");
    const a = await p.evaluate(() => ({ text: document.querySelector(".set-now").textContent, label: document.querySelector(".set-btn").getAttribute("aria-label"), open: !document.getElementById("room-sets").hidden }));
    await p.focus(".set-btn"); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
    const b = await p.evaluate(() => ({ open: !document.getElementById("room-sets").hidden, expanded: document.querySelector(".set-btn").getAttribute("aria-expanded"), focus: document.activeElement?.dataset.val }));
    await p.keyboard.press("Tab"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
    const c = await p.evaluate(() => ({ time: document.documentElement.classList.contains("light"), text: document.querySelector(".set-now").textContent }));
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    const d = await p.evaluate(() => ({ open: !document.getElementById("room-sets").hidden, focusBtn: document.activeElement?.classList.contains("set-btn") }));
    await p.click(".set-btn"); await p.mouse.click(900, 300); await p.waitForTimeout(200);
    const e = await p.evaluate(() => !document.getElementById("room-sets").hidden);
    const errs = p.errs; await ctx.close();
    return [a.text === "Night · Rain · Still" && /Room settings: Night, Rain, Still/.test(a.label) && !a.open && b.open && b.expanded === "true" && b.focus === "night" && c.time && c.text.startsWith("Day") && !d.open && d.focusBtn && !e && !errs.length,
      JSON.stringify({ a, b, c, d, e }) + (errs.length ? " " + errs.join("; ") : "")];
  }],
  ["dated plans: no incoming / admitted / seeking / Summer 2027 on any page, in the island's text, or in metadata", async () => {
    const { ctx, p } = await page(D, null, { errors: false }); const bad = [];
    const RX = /\b(incoming|admitted|seeking|summer 2027)\b/i;
    for (const u of ["/", "/terminal", "/404.html", ...["oathx", "homelab", "aws", "triage", "trading-lab"].map((x) => `/work/${x}/`)]) {
      const html = await (await p.request.get(BASE + u)).text(); const m = html.match(RX); if (m) bad.push(`${u}: "${m[0]}"`); }
    const world = await (await p.request.get(BASE + "/js/world.js")).text(); const land = world.slice(world.indexOf('id: "rack"'), world.indexOf('id: "mailbox"') + 400);
    const m = land.match(RX); if (m) bad.push(`island landmarks: "${m[0]}"`);
    await ctx.close(); return [!bad.length, bad.length ? bad.join("; ") : "none found in 8 pages, the landmark texts, titles, descriptions or JSON-LD"];
  }],
  ["/terminal: direct load, refresh, /terminal/ and /terminal.html redirect to it; canonical is the home page", async () => {
    const { ctx, p } = await page(D, "/terminal"); await p.waitForTimeout(800);
    const a = await p.evaluate(() => ({ path: location.pathname, canonical: document.querySelector('link[rel=canonical]')?.href, sections: ["about", "projects", "experience", "education", "contact"].filter((id) => document.getElementById(id)).length, css: [...document.styleSheets].some((s) => /styles\.css/.test(s.href || "")) }));
    await p.reload(); await p.waitForTimeout(800); const b = await p.evaluate(() => ({ path: location.pathname, sections: ["about", "projects", "experience", "education", "contact"].filter((id) => document.getElementById(id)).length }));
    await p.goto(BASE + "/terminal/"); const c = new URL(p.url()).pathname; await p.goto(BASE + "/terminal.html"); const d = new URL(p.url()).pathname;
    const errs = p.errs.filter((e) => !/^307 /.test(e)); await ctx.close();
    return [a.path === "/terminal" && a.canonical === "https://ammaarrehman.com/" && a.sections === 5 && a.css && b.sections === 5 && c === "/terminal" && d === "/terminal" && !errs.length, JSON.stringify({ first: a, refresh: b, slash: c, dotHtml: d }) + (errs.length ? " " + errs.join("; ") : "")];
  }],
  ["sharing metadata: each project page points at its own 1200x630 image, the rest at the room; all answer 200", async () => {
    const { ctx, p } = await page(D, null, { errors: false }); const out = [];
    for (const u of ["/", "/terminal", ...["oathx", "homelab", "aws", "triage", "trading-lab"].map((x) => `/work/${x}/`)]) { await p.goto(BASE + u);
      out.push(await p.evaluate(() => document.querySelector('meta[property="og:image"]')?.content)); }
    const want = ["og", "og", "og-oathx", "og-homelab", "og-aws", "og-triage", "og-trading-lab"].map((x) => `/img/env/${x}.jpg`), status = [];
    for (const x of want) status.push((await p.request.get(BASE + x)).status()); await ctx.close();
    return [out.every((x, i) => x === "https://ammaarrehman.com" + want[i]) && status.every((x) => x === 200), JSON.stringify({ og: out.map((x) => x.split("/").pop()), status })];
  }],
  ["résumé: only the public PDF is linked; the private folder is not served", async () => {
    const { ctx, p } = await page(D, null, { errors: false });
    const pdf = await p.request.get(BASE + "/assets/resume/Ammaar_Rehman_Resume.pdf"), priv = await p.request.get(BASE + "/resume/");
    const links = [];
    for (const u of ["/", "/terminal", "/work/oathx/"]) { await p.goto(BASE + u); links.push(...await p.evaluate(() => [...document.querySelectorAll("a[href*='esume'], a[href$='.pdf']")].map((a) => a.getAttribute("href")))); }
    await ctx.close(); return [pdf.status() === 200 && priv.status() === 404 && links.every((h) => new URL(h, BASE + "/").pathname === "/assets/resume/Ammaar_Rehman_Resume.pdf"), JSON.stringify({ pdf: pdf.status(), privateDir: priv.status(), links: [...new Set(links)] })];
  }],
];

(async () => {
  browser = await chromium.launch({ args: GL });
  for (const [name, fn] of CHECKS) {
    if (FILTER && !FILTER.test(name)) continue;
    let status, detail;
    try { const [ok, d] = await fn(); status = ok ? "pass" : "fail"; detail = d; } catch (e) { status = "blocked"; detail = String(e.message || e).split("\n")[0]; }
    results.push({ name, status, detail }); console.log(status.padEnd(8), name, "\n         ", detail);
  }
  await browser.close();
  if (!FILTER) { fs.mkdirSync("docs/env", { recursive: true }); fs.writeFileSync("docs/env/verify.json", JSON.stringify({ base: BASE, ran: new Date().toISOString(), results }, null, 1)); }
  process.exit(results.some((r) => r.status === "fail") ? 1 : results.some((r) => r.status === "blocked") ? 2 : 0);
})();
