// Exercise the actual Climb, dialogue and reboot. Only the starting position and completed logs are seeded.
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://127.0.0.1:8142";
for (const name of (process.env.ENGINES || "chromium,webkit,firefox").split(",")) {
  const b = await ({ chromium, firefox, webkit })[name].launch();
  try {
    for (const path of ["/", "/terminal"]) {
      const p = await b.newPage();
      p.setDefaultTimeout(15000);
      const errors = [];
      p.on("pageerror", e => errors.push(e.message));
      const step = n => p.evaluate(n => window.__island.step(n), n);
      const press = key => p.keyboard.press(key);
      await p.goto(base + path + "?scene=still&debug=1&step=1&seed=6#island");
      await p.waitForSelector("#world.show");
      await p.waitForTimeout(500);
      await step(165);
      await p.evaluate(() => {
        const api = window.__island;
        api.setSave({ ...api.getSave(), seal: true, logs: api.preview().stations.filter(s => s.log).map(s => s.id).concat(["rack","desk"]) });
        const q = api.preview().stations.find(s => s.id === "shrine");
        api.teleport(q.x * 16 + 8, q.y * 16 + 26);
        api.step(2);
      });
      await p.focus(".w-cv");
      await press("e");
      await p.click('.w-links a[href="#descend"]');
      await p.waitForTimeout(400);
      await step(2);
      await p.waitForTimeout(400);
      await step(1);
      assert(await p.evaluate(() => window.__island.preview().side));
      await p.keyboard.down("ArrowRight");
      await press("Space");
      await step(1160);
      await p.keyboard.up("ArrowRight");
      await p.waitForSelector(".w-dialog:visible");
      for (let i = 0; i < 22 && await p.isVisible(".w-dialog"); i++) { await press("e"); await step(2); }
      await step(280);
      await p.waitForSelector("#world[hidden]", { state: "attached" });
      await p.waitForSelector("html:not(.booting)");
      assert(await p.evaluate(() => !document.querySelector("main").inert && document.activeElement !== document.body &&
        !document.activeElement.closest("[inert]") && JSON.parse(localStorage.getItem("island-save")).secrets.includes("deity")));
      await p.locator('a[href="#about"]:visible').first().click();
      await p.waitForURL(/#about$/);
      const opener = path === "/" ? ".rail [data-door=island]" : ".orb-btn";
      await p.locator(opener).first().press("Enter");
      await p.waitForSelector("#world.show");
      await p.click(".w-exit");
      await p.waitForFunction(() => !document.documentElement.classList.contains("in-world"));
      assert(await p.evaluate(() => !document.querySelector("main").inert && document.activeElement !== document.body));
      assert.deepEqual(errors, []);
      console.log("ok", name, path, "Climb, deity, exit, navigation, re-entry and normal exit");
      await p.close();
    }
  } finally { await b.close(); }
}
