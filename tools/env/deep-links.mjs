import assert from "node:assert/strict";
import * as pw from "playwright";
const base = process.env.BASE || "http://127.0.0.1:8142";
assert(["127.0.0.1","localhost"].includes(new URL(base).hostname));
const routes = {
  rack:["rack","homelab","dns"],desk:["desk","triage"],uplink:["uplink","aws","terraform"],
  tower:["tower","monitoring"],lighthouse:["lighthouse","experience"],macbook:["macbook","site"],
  tablet:["tablet","education"],mailbox:["mailbox","contact"],tour:["tour"]
};
for (const engine of (process.env.ENGINES || "chromium,firefox,webkit").split(",")) {
  const browser = await pw[engine].launch();
  try {
    for (const path of ["/","/terminal"]) {
      for (const [id,aliases] of Object.entries(routes)) for (const alias of aliases) {
        // A fresh storage partition ensures a previous visit can't satisfy the assertion.
        const p = await browser.newPage({reducedMotion:"reduce"});
        const errors=[];
        p.on("pageerror",e=>errors.push(e.message));
        await p.goto(base+path+"?scene=still&debug=1#island/"+alias);
        await p.waitForSelector("#world.show .w-dialog:visible");
        if (id==="tour") await p.waitForSelector('.w-tour[aria-pressed="true"]');
        else await p.waitForFunction(key=>window.__island.getState().found.includes(key),id);
        if (alias==="education") {
          // Entry consumes the destination. Reload the resulting island URL
          // and check that the tablet was restored before opening any card.
          assert.equal(new URL(p.url()).hash, "#island");
          assert.match(await p.locator("#w-name").textContent(), /stone tablet/i);
          await p.reload();
          await p.waitForSelector("#world.show");
          assert(await p.evaluate(()=>window.__island.getState().found.includes("tablet")));
          assert(await p.evaluate(()=>JSON.parse(localStorage.getItem("island-save")).logs.includes("tablet")));
          // Revisit the original deep link with the saved progress.
          await p.goto("about:blank");
          await p.goto(base+path+"?scene=still&debug=1#island/education");
          await p.waitForSelector("#world.show .w-dialog:visible");
          assert.match(await p.locator("#w-name").textContent(), /stone tablet/i);
        }
        assert.deepEqual(errors,[]);
        console.log("PASS",engine,path,alias,id);
        await p.close();
      }
    }
  } finally { await browser.close(); }
}
