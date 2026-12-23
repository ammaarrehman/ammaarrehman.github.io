import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const room = readFileSync(new URL("../../js/env/room.js",import.meta.url),"utf8");
const slice = (a,b) => {
  const start = room.indexOf(a), end = room.indexOf(b,start);
  assert(start >= 0 && end > start);
  return room.slice(start,end);
};
const flags = new Set();
const c = { document:{ hidden:false }, signal:{ aborted:false }, html:{classList:{contains:k=>flags.has(k)}},
  CALM:true, st:{rain:1,day:0,lamp:1}, tgt:{rain:0,day:0,lamp:1}, dt:1/60 };
vm.runInNewContext(slice("const vis = ()","function wake()")+"this.visible=vis;"+slice("const ek = 1 - Math.exp(-dt * 1.6)","hoverK.island +="),c);
assert.equal(c.st.rain,0);
assert(c.visible());
for (const f of ["menu-open","in-world"]) {
  flags.add(f); assert(!c.visible()); flags.clear(); assert(c.visible());
}
c.document.hidden=true; assert(!c.visible());
c.document.hidden=false; c.signal.aborted=true; assert(!c.visible());
let removed=0, disposed=0, losses=0;
const host = { append(){},style:{},classList:{remove(){}} };
const context = { html:host, window:{}, AbortController, document:{
  fonts:{load:async()=>{}}, body:host,createElement(){return {setAttribute(){},remove(){removed++;}}}
}, THREE:{ WebGLRenderer:class {
  dispose(){disposed++} getContext(){return {isContextLost:()=>false}} forceContextLoss(){losses++}
}}, buildRoom(){throw Error("simulated construction failure")} };
vm.runInNewContext(slice("async function mount(","function buildRoom("),context);
assert.equal(await context.mount(host,()=>false),null);
assert.equal(removed,0);
await assert.rejects(context.mount(host),/construction failure/);
assert.equal(removed,2); assert.equal(disposed,1); assert.equal(losses,1);
console.log("PASS calm rain, suspension predicate, stale mount and failed renderer cleanup (simulated)");

// An idle demo must not hold the room at 10 fps during input or its easing tail.
const pacing = {
  CALM:false, fly:null, H:800, scrollY:0, demos:[{paused:true}], performance:{now:()=>1000},
  px:0, py:0, tx:0, ty:0, prog:0, tprog:0,
  st:{day:0, rain:1, lamp:1}, tgt:{day:0, rain:1, lamp:1}
};
vm.runInNewContext(slice("const demoInterval =", "// nothing to draw") +
  slice("const paceScroll =", 'addEventListener("wheel", paceScroll') +
  "this.interval=roomInterval; this.wheel=paceScroll; this.point=t=>{lastInput=t};", pacing);
const intervalAt = pacing.interval;
assert.equal(intervalAt(1000), 0);
pacing.wheel();
assert.equal(intervalAt(1000), 1000 / 60); // wheel momentum at the page boundary
pacing.scrollY = 1100;
pacing.demos[0].paused = false;
assert.equal(intervalAt(1100), 1000 / 30);
assert.equal(intervalAt(1340), 100);
pacing.point(1341);
assert.equal(intervalAt(1341), 0);
pacing.tx = .2;
assert.equal(intervalAt(1950), 0); // easing after the last pointer event
pacing.px = pacing.tx;
assert.equal(intervalAt(2325), 50);
assert.equal(intervalAt(2700), 100);
pacing.performance.now = ()=>3000;
pacing.wheel();
pacing.point(3001);
assert.equal(intervalAt(3010), 1000 / 60); // active scroll with parallax
assert.equal(intervalAt(3050), 0); // pointer interrupts the scroll tail
pacing.tprog = .5;
assert.equal(intervalAt(4000), 0);
pacing.prog = .5;
pacing.tgt.rain = 0;
assert.equal(intervalAt(5000), 0);
pacing.st.rain = 0;
assert.equal(intervalAt(6000), 100);
pacing.fly = {};
assert.equal(intervalAt(6001), 0);
pacing.fly = null;
pacing.CALM = true;
assert.equal(intervalAt(6002), 0);
pacing.CALM = false;
pacing.demos[0].paused = true;
assert.equal(intervalAt(6003), null);
pacing.ty = -.25;
assert.equal(intervalAt(6004), 0); // no every-third-frame skip during input
console.log("PASS live input, easing, scroll overlap, idle, motion settings and flights");
