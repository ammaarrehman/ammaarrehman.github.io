// framing: the rack, monitor and MacBook are whole and clear of the menu at every window shape, in 3D and Still, and the
// right still picture is asked for once, and before any 3D code.
//   BASE=http://127.0.0.1:8143 node tools/env/framing.mjs   (macOS: outside the sandbox, for the GPU)
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
const base = process.env.BASE || "http://127.0.0.1:8143";
const SIZES = [[360, 800, "tall"], [390, 844, "tall"], [820, 1180, "tall"], [900, 880, "mid"], [900, 1000, "tall"], [901, 700, "mid"], [901, 1200, "mid"], [945, 1007, "mid"],
  [1024, 768, "mid"], [1024, 1366, "mid"], [1100, 900, "mid"], [1280, 1024, "mid"], [1180, 820, "wide"], [1280, 800, "wide"], [1440, 900, "wide"], [1920, 1080, "wide"]];
const whole = (name, s, w, left) => Object.entries(s).forEach(([k, [x0, , x1]]) => assert(x0 >= left && x1 <= w, `${name} ${k} ${Math.round(x0)} to ${Math.round(x1)} of ${left} to ${w}`));
for (const engine of [chromium, webkit]) {
  const b = await engine.launch(engine === chromium ? { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } : {});
  try {
    for (const [w, h, shape] of SIZES) {
      const name = `${engine.name()} ${w}x${h}`, p = await b.newPage({ viewport: { width: w, height: h } }), order = [];
      p.on("request", (r) => order.push(new URL(r.url()).pathname));
      // the words in the rail end here; the rack has to start after them
      const words = () => p.evaluate(() => innerWidth <= 900 ? 0 : Math.max(...[...document.querySelectorAll(".rail .nav a, .rail .nm, .rail .rl")].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right; })));
      const spots = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".spot")].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.spot, [r.left, r.top, r.right, r.bottom]]; })));
      await p.goto(base + "/?time=night&rain=on&scene=still"); await p.waitForTimeout(250);
      assert.equal(await p.evaluate(() => window.ENV_SHAPE()), shape, name);
      const still = await spots(), left = await words(); whole(name + " still", still, w, left);
      const pics = order.filter((u) => /\/(night|day)-/.test(u)); assert(pics.length === 1 && pics[0].includes(`-${shape}`), name + " pictures " + pics);
      if (engine === chromium) {
        order.length = 0; await p.goto(base + "/?time=night&rain=on&scene=live&freeze"); await p.waitForFunction(() => window.__envReady, null, { timeout: 30000 });
        assert(order.findIndex((u) => /night-rain/.test(u)) < order.findIndex((u) => /env\/room\.js/.test(u)), name + " order");
        const live = await p.evaluate(() => Object.fromEntries(Object.entries(window.__room.spots()).map(([k, r]) => [k, r.map((v, i) => v * (i % 2 ? innerHeight : innerWidth))])));
        whole(name + " 3D", live, w, left);
        for (const k in live) live[k].forEach((v, i) => assert(Math.abs(v - still[k][i]) < 6, `${name} ${k}: 3D ${live[k].map(Math.round)} still ${still[k].map(Math.round)}`));
      }
      await p.close();
    }
    console.log(engine.name(), SIZES.length, "sizes whole, clear of the menu, one picture each");
    if (engine === chromium) { // turning and resizing across every shape, then a picture that never comes
      const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); await p.goto(base + "/?time=night&scene=live&freeze"); await p.waitForFunction(() => window.__envReady);
      for (const [w, h] of [[945, 1007], [390, 844], [1024, 768], [1440, 900], [1280, 1024]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300);
        const s = await p.evaluate(() => Object.fromEntries(Object.entries(window.__room.spots()).map(([k, r]) => [k, r.map((v, i) => v * (i % 2 ? innerHeight : innerWidth))]))); whole(`resized to ${w}x${h}`, s, w, 0); }
      await p.close();
      for (const how of ["abort", "hang"]) { const q = await b.newPage(); await q.route(/env\/night-/, (r) => how === "abort" ? r.abort() : undefined); await q.goto(base + "/?time=night&scene=live", { waitUntil: "commit" }); await q.waitForFunction(() => window.__envReady, null, { timeout: 20000 }); await q.close(); }
      console.log("resizing between shapes, and 3D without the picture: ok");
    }
  } finally { await b.close(); }
}
