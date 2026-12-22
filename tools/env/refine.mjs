// refine: regression checks for the December 2026 refinements, against a running local server (tools/serve.mjs).
//   BASE=http://127.0.0.1:8151 node tools/env/refine.mjs [chromium|firefox|webkit]
// An automatic 3D fallback stays in the session, a chosen Still is kept, the homepage has one main heading at every
// width, Contact's entrances don't touch, and no island label shows through the welcome card. Exits 1 on a failure.
import * as pw from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:8151";
const D = { viewport: { width: 1440, height: 900 } }, M = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ARGS = { chromium: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] }, webkit: {}, firefox: {} };
const NO_GL = () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; };
const scene = (p) => p.evaluate(() => ({ scene: document.documentElement.dataset.scene, saved: localStorage.getItem("env-scene"), notice: document.querySelector(".live-msg").classList.contains("on") }));
const press = async (p, v) => { if (await p.$eval("#room-sets", (e) => e.hidden)) await p.click(".set-btn"); await p.click(`[data-set=scene][data-val=${v}]`); };
const fellBack = (p) => p.waitForFunction(() => document.documentElement.dataset.scene === "still" && document.querySelector(".live-msg").classList.contains("on"), null, { timeout: 15000 });
let failed = 0;

async function engine(name) {
  const b = await pw[name].launch(ARGS[name]);
  const check = async (what, fn) => { let ok = false, d; try { [ok, d] = await fn(); } catch (e) { d = String(e.message).split("\n")[0]; } if (!ok) failed++; console.log(ok ? "pass" : "FAIL", name, what, "\n     ", JSON.stringify(d)); };
  const tab = async (opts, init) => { if (name === "firefox") opts = { ...opts, isMobile: undefined }; // Firefox has no mobile emulation
    const ctx = await b.newContext(opts); if (init) await ctx.addInitScript(init); return { ctx, p: await ctx.newPage() }; };

  await Promise.all([
    check("no WebGL: Still for the session, nothing saved, one notice, and 3D returns in a new session", async () => {
      const { ctx, p } = await tab(D, NO_GL);
      await p.goto(BASE + "/"); await fellBack(p); const first = await scene(p);
      await p.reload(); await p.waitForTimeout(2500); const again = await scene(p);
      const state = await ctx.storageState(); await ctx.close();
      const n = await tab({ ...D, storageState: state }); await n.p.goto(BASE + "/"); const next = await scene(n.p); await n.ctx.close();
      return [first.scene === "still" && !first.saved && again.scene === "still" && !again.notice && next.scene === "live", { first, again, next }];
    }),
    check("room fails to load: not saved; choosing 3D retries and brings the room back", async () => {
      const { ctx, p } = await tab(D);
      await p.route(/\/js\/env\/room\.js/, (r) => r.abort()); await p.goto(BASE + "/"); await fellBack(p); const first = await scene(p);
      await p.unroute(/\/js\/env\/room\.js/); await press(p, "live"); await p.waitForSelector(".env.is-live", { timeout: 25000 }); const after = await scene(p);
      const flag = await p.evaluate(() => sessionStorage.getItem("env-scene-fallback")); await ctx.close();
      return [!first.saved && after.scene === "live" && after.saved === "live" && flag === null, { first, after, flag }];
    }),
    check("choosing Still is kept, on reload and in a new session, also when it already shows after a fallback", async () => {
      const out = [];
      for (const init of [undefined, NO_GL]) {
        const { ctx, p } = await tab(D, init); await p.goto(BASE + "/"); if (init) await fellBack(p); else await p.waitForSelector(".settings:not([hidden])");
        await press(p, "still"); await p.reload(); const reload = await scene(p);
        const state = await ctx.storageState(); await ctx.close();
        const n = await tab({ ...D, storageState: state }); await n.p.goto(BASE + "/"); out.push(reload, await scene(n.p)); await n.ctx.close();
      }
      return [out.every((s) => s.scene === "still" && s.saved === "still"), out];
    }),
    check("one main heading, exposed at 390 and 1440, and Contact's entrances apart", async () => {
      const out = [];
      for (const v of [D, M]) {
        const { ctx, p } = await tab(v); await p.goto(BASE + "/?scene=still");
        const heads = await p.getByRole("heading", { level: 1 }).allTextContents();
        const [a, c] = await p.$$eval("#contact dd.col a", (l) => l.map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left }; }));
        const wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
        out.push({ heads, gap: Math.round(c.top - a.bottom), aligned: a.left === c.left, wide }); await ctx.close();
      }
      return [out.every((o) => o.heads.length === 1 && o.gap >= 0 && o.aligned && o.wide), out];
    }),
    check("phone island: no label behind the welcome card, labels back after it, and an existing save survives", async () => {
      const { ctx, p } = await tab(M, () => {
        window.__tags = { under: [], after: [] }; const f = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { const c = document.querySelector(".w-card"); if (this.canvas.matches && this.canvas.matches(".w-cv") && c) { const k = !c.hidden && c.classList.contains("w-card-stay") ? "under" : c.hidden ? "after" : null; if (k && !window.__tags[k].includes(t)) window.__tags[k].push(t); } return f.call(this, t, ...a); };
      });
      await p.goto(BASE + "/?debug=1&scene=still#island"); await p.waitForSelector(".w-card-go:not([hidden])", { timeout: 20000 }); await p.waitForTimeout(4500);
      await p.tap('.w-card-go [data-a="play"]'); await p.waitForTimeout(2500); const tags = await p.evaluate(() => window.__tags); await ctx.close();
      // a real save: find the tablet, leave, come back in a new session
      const s = await tab(D); await s.p.goto(BASE + "/?debug=1&scene=still#island/tablet"); await s.p.waitForFunction(() => window.__island && window.__island.getState().found.length > 0, null, { timeout: 25000 });
      const before = await s.p.evaluate(() => ({ found: window.__island.getState().found, raw: JSON.parse(localStorage.getItem("island-save")) })); const state = await s.ctx.storageState(); await s.ctx.close();
      const n = await tab({ ...D, storageState: state }); await n.p.goto(BASE + "/?debug=1&scene=still#island"); await n.p.waitForFunction(() => window.__island && window.__island.getState().open, null, { timeout: 25000 });
      const after = await n.p.evaluate(() => ({ found: window.__island.getState().found, v: JSON.parse(localStorage.getItem("island-save")).v })); await n.ctx.close();
      return [!tags.under.length && tags.after.length > 0 && before.found.length > 0 && before.found.join() === after.found.join() && after.v === before.raw.v, { tags, found: before.found, after }];
    })
  ]);
  await b.close();
}
for (const n of process.argv[2] ? [process.argv[2]] : ["chromium", "webkit"]) await engine(n);
process.exit(failed ? 1 : 0);
