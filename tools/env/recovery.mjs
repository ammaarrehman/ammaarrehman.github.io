import assert from "node:assert/strict";

// Keep the real 20s watchdog. Delay the first request, then deliver the late script
// before the retry to exercise cancellation even on engines that execute removed scripts.
export async function recovery(test, base) {
  for (const scene of ["live", "still", "terminal"]) {
    for (const failure of ["network", "timeout"]) {
      await test(scene + " island " + failure + " and retry", async p => {
        const terminal = scene === "terminal";
        const opener = p.locator(terminal ? ".orb-btn" : ".rail [data-door=island]");
        let release;
        const stall = new Promise(resolve => { release = resolve; });
        await p.route("**/js/world.js*", async route => {
          if (failure === "network") return route.abort();
          await stall;
          await route.continue();
        }, { times: 1 });
        try {
          await p.goto(base + (terminal ? "/terminal" : "/?scene=" + scene));
          if (scene === "live") await p.waitForSelector(".env.is-live", { timeout: 30000 });
          await p.waitForSelector("html:not(.booting)");
          await opener.press("Enter");
          await p.waitForFunction(() => {
            const msg = document.querySelector(".orb-hint") || document.querySelector(".live-msg");
            return /didn't load/i.test(msg?.textContent);
          }, null, { timeout: 26000 });
          assert(await opener.evaluate(el => el === document.activeElement && !el.closest("[inert],[aria-busy=true]")));
          assert.equal(await p.locator("main[inert],html.entering,#world.show,.veil.on").count(), 0);
        } finally { release(); }
        await p.waitForTimeout(500);
        assert.equal(await p.evaluate(() => typeof window.islandEnter), "undefined");
        await opener.press("Enter");
        await p.waitForSelector("#world.show");
        await p.click(".w-exit");
        await p.waitForSelector("html:not(.in-world)");
        assert.equal(await p.locator("main[inert]").count(), 0);
      });
    }
  }
}
