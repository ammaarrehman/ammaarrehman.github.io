import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
const base = process.env.BASE || "http://127.0.0.1:8142";
for (const engine of [chromium, webkit]) {
  const b = await engine.launch();
  try {
    for (const path of ["/","/terminal"]) {
      const p = await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
      await p.goto(base+path+"?scene=still&debug=1&seed=3&islandhour=11#island");
      await p.waitForSelector("#world.show");
      await p.locator(".w-card-go [data-a=play]").tap();
      for (const x of [54,51]) {
        await p.evaluate(x=>window.__island.teleport(x*16+8,64*16+10),x);
        await p.waitForTimeout(700);
        const point = await p.evaluate(()=>{
          const s = window.__island.preview(), e = s.ui.scale*s.zoom;
          return [(54*16+8-s.camera[0])*e,(63*16+4-s.camera[1])*e];
        });
        await p.touchscreen.tap(...point);
        await p.waitForSelector(".w-dialog:visible",{timeout:5000});
        assert.match(await p.textContent("#w-name"), /mailbox/);
        await p.keyboard.press("Escape");
      }
      for (const cmd of ["drive","fly"]) {
        await p.evaluate(cmd=>{ window.__island.terminal(true); window.__island.term(cmd); },cmd);
        await p.waitForFunction(()=>!window.__island.preview().term);
        await p.focus(".w-cv"); await p.keyboard.press("e");
        if (cmd==="drive") {
          await p.keyboard.press("Space");
          assert(await p.evaluate(()=>window.__island.getSave().secrets.includes("honk")));
          await p.keyboard.press("e");
        } else assert(await p.evaluate(()=>window.__island.getState().heli.state!=="parked"));
      }
      console.log("ok",engine.name(),path,"adjacent and approach mailbox taps, drive and fly boarding");
      await p.close();
    }
  } finally { await b.close(); }
}
