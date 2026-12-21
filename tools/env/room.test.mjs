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
