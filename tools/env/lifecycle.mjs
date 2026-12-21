import assert from "node:assert/strict";
export async function lifecycle(test, BASE) {
 await test('direct island entry defers the room until exit',async p=>{
   const rooms=[]
   p.on('request',r=>{if(new URL(r.url()).pathname==='/js/env/room.js')rooms.push(r.url())})
   await p.goto(BASE+'/?scene=live#island')
   await p.waitForSelector('#world.show')
   await p.waitForTimeout(1300)
   assert.deepEqual(rooms,[])
   await p.click('.w-exit')
   await p.waitForSelector('.env.is-live')
   assert.equal(rooms.length,1)
 })
 await test('failed direct island entry restores the live room',async p=>{
   await p.route('**/js/world.js?*',r=>r.abort(),{times:1})
   await p.goto(BASE+'/?scene=live#island')
   await p.waitForSelector('.env.is-live')
   assert.equal(await p.locator('#world.show').count(),0)
   await p.click('.rail [data-door=island]')
   await p.waitForSelector('#world.show')
 })
 await test('room GPU release and remount',async(p,hidden)=>{
 await p.goto(BASE+'/?scene=live');await p.waitForSelector('.env.is-live')
 await p.evaluate(()=>{window.drawN=0;window.glAudit=__room.debug.R.getContext();let r=__room.debug.R,fn=r.render;r.render=function(...args){drawN++;return fn.apply(this,args)}})
 async function sample(active){await p.waitForTimeout(350);const n=await p.evaluate(()=>drawN);await p.waitForTimeout(800);const draws=await p.evaluate(()=>drawN)-n;console.log({active,draws});assert(active ? draws>0 : draws===0)}
 await sample(true);await hidden(true);await sample(false);await hidden(false);await sample(true)
 await p.click('.rail [data-door=island]');await p.waitForSelector('#world.show');await sample(false)
 await p.click('.w-exit');await p.waitForSelector('html:not(.in-world)');await sample(true)
 await p.click('.rail [data-door=island]');await p.waitForSelector('#world.show');await sample(false)
 await p.click('.w-exit');await p.waitForSelector('html:not(.in-world)');await sample(true)
 await p.evaluate(()=>ENV_SET('scene','still'));await sample(false)
 assert(await p.evaluate(()=>glAudit.isContextLost()&&!window.__room&&!document.querySelector('#env canvas')))
 await p.evaluate(()=>ENV_SET('scene','live'));await p.waitForSelector('.env.is-live')
 assert(await p.evaluate(()=>document.querySelectorAll('#env canvas').length===1&&__room.debug.R.getContext()!==glAudit))
 })
 await test('WebGL context loss falls back and allows a fresh mount',async p=>{
   await p.goto(BASE+'/?scene=live')
   await p.waitForSelector('.env.is-live')
   await p.evaluate(()=>__room.debug.R.forceContextLoss())
   await p.waitForSelector('html[data-scene=still]')
   assert.equal(await p.locator('#env canvas,.envtip').count(),0)
   await p.evaluate(()=>ENV_SET('scene','live'))
   await p.waitForSelector('.env.is-live')
   assert.equal(await p.locator('#env canvas').count(),1)
 })
 await test('manual 3D under reduced motion updates settled rain',async p=>{
   await p.goto(BASE+'/?scene=still&rain=on')
   await p.evaluate(()=>ENV_SET('scene','live'))
   await p.waitForSelector('.env.is-live')
   for (const rain of ['off','on']) {
     await p.evaluate(x=>ENV_SET('rain',x),rain)
     await p.waitForFunction(x=>__room.debug.rain === x,rain==='on'?1:0)
   }
 },{reducedMotion:'reduce'})
}
