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
 await test('Work limits background rendering while keeping the room live',async p=>{
   await p.goto(BASE+'/?scene=live')
   await p.waitForSelector('.env.is-live')
   await p.click('.rail [data-work]')
   await p.waitForFunction(()=>document.querySelector('#oathx video').currentTime>.5)
   // Allow both the camera and the gradual return to idle to finish.
   await p.waitForTimeout(3500)
   const rate=await p.evaluate(async()=>{
     const r=__room.debug.R,render=r.render
     let frames=0
     r.render=function(...args){if(!r.getRenderTarget())frames++;return render.apply(this,args)}
     const start=performance.now()
     await new Promise(resolve=>setTimeout(resolve,1500))
     r.render=render
     return frames*1000/(performance.now()-start)
   })
   assert(rate>0 && rate<=11,'Work background frames per second: '+rate)
   // Even a single move must restore every available animation frame while
   // the camera catches up. Count final passes separately from page callbacks.
   await p.mouse.move(920,410)
   const active=await p.evaluate(async()=>{
     const {R,cam}=__room.debug,render=R.render,initial=cam.position.x
     let frames=0,ticks=0
     R.render=function(...args){if(!R.getRenderTarget())frames++;return render.apply(this,args)}
     try{
       const start=performance.now()
       await new Promise(resolve=>requestAnimationFrame(function tick(t){
         ticks++
         if(t-start<650)requestAnimationFrame(tick);else resolve()
       }))
       return {frames,ticks,change:Math.abs(cam.position.x-initial),
         playing:[...document.querySelectorAll('video')].filter(v=>!v.paused).length}
     }finally{R.render=render}
   })
   assert(active.ticks>2 && active.frames>=active.ticks-1,JSON.stringify(active))
   assert(active.change>.005,JSON.stringify(active))
   assert.equal(active.playing,1)
 })
 await test('hidden startup waits for visibility before importing the room',async(p,hidden)=>{
   const rooms=[]
   p.on('request',r=>{if(new URL(r.url()).pathname==='/js/env/room.js')rooms.push(r.url())})
   await p.addInitScript(()=>Object.defineProperty(document,'hidden',{configurable:true,value:true}))
   await p.goto(BASE+'/')
   await p.waitForTimeout(2000)
   assert.deepEqual(rooms,[])
   await hidden(false)
   await p.waitForSelector('.env.is-live')
   assert.equal(rooms.length,1)
 })
 await test('3D retries a transient WebGL refusal without reloading',async p=>{
   await p.addInitScript(()=>{
     localStorage.setItem('env-scene','live')
     const original=HTMLCanvasElement.prototype.getContext
     HTMLCanvasElement.prototype.getContext=function(type,...args){
       if(type==='webgl2'){
         HTMLCanvasElement.prototype.getContext=original
         return null
       }
       return original.call(this,type,...args)
     }
   })
   await p.goto(BASE+'/')
   await p.waitForSelector('html[data-scene=still]')
   assert.deepEqual(await p.evaluate(()=>[localStorage['env-scene'],sessionStorage['env-scene-fallback']]),['live','1'])
   await p.click('.set-btn')
   await p.click('[data-set=scene][data-val=live]')
   await p.waitForSelector('.env.is-live')
   assert.equal(await p.locator('#env canvas').count(),1)
   assert.equal(await p.evaluate(()=>sessionStorage.getItem('env-scene-fallback')),null)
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
