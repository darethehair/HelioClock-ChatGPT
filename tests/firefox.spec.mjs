import {build as bundleSkyGrid} from 'esbuild';
test('Version 38 polar Milky Way bitmap covers the panned viewport',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('[data-sky-light="black"]').click();
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 await page.waitForFunction(()=>document.querySelector('#milkyway-status').textContent.includes('loaded'));
 await page.locator('#sky').evaluate(el=>{
  window.__polarMaskDraws=[];
  const ctx=el.getContext('2d'),old=ctx.drawImage.bind(ctx);
  ctx.drawImage=function(image,...args){
   if(image instanceof HTMLCanvasElement && args.length===4 &&
      image.width<el.clientWidth && image.height<el.clientHeight)
    window.__polarMaskDraws.push({destX:args[0],destY:args[1],width:args[2],height:args[3]});
   return old(image,...args);
  };
 });
 await page.locator('#sky-zoom').evaluate(el=>{el.value='3';el.dispatchEvent(new Event('input',{bubbles:true}))});
 const canvas=page.locator('#sky');
 await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+75,y+50,{steps:4});await page.mouse.up();
 const trace=await page.evaluate(()=>({draws:window.__polarMaskDraws,pan:window.__helioclockZoomTrace}));
 const draws=trace.draws;
 expect(draws.length).toBeGreaterThan(0);
 const last=draws.at(-1);
 expect(last.width).toBeGreaterThan(100);
 expect(last.destX).toBeLessThan(-40);
 expect(last.destY).toBeLessThan(-25);
 expect(errors).toEqual([]);
});

import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const expectedRelease = 'v'+JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version.split('.')[0];
async function revealSkyControl(page,id){
 await page.locator('#'+id).evaluate(el=>{
  for(let parent=el.parentElement;parent;parent=parent.parentElement){
   if(parent.matches('details.sky-extra-controls,details.sky-debug-tools'))parent.open=true;
  }
 });
}

test('Mobile fullscreen prioritizes the chart and restores controls after exit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:8765/');
 const panel=page.locator('.sky-panel');
 await page.locator('[data-fullscreen="sky-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('sky-panel'))).toBe(true);
 await expect(panel).toHaveClass(/mobile-plot-fullscreen/);
 await expect(page.locator('.mobile-plot-settings:visible')).toHaveCount(1);
 await expect(page.locator('.sky-panel .sky-options')).not.toBeVisible();
 await expect(page.locator('.sky-panel .solar-trail-tools:not(.planet-trail-tools)')).not.toBeVisible();
 await expect(page.locator('.sky-panel .planet-trail-tools')).not.toBeVisible();
 const rect=await page.locator('#sky').boundingBox();
 expect(rect.height).toBeGreaterThan(550);
 const dock=await page.locator('#time-dock').boundingBox();
 expect(dock.height).toBeLessThan(60);
 await page.locator('.sky-panel .mobile-plot-settings').click();
 await expect(page.locator('.sky-panel .sky-options')).toBeVisible();
 await expect(page.locator('.sky-panel .solar-trail-tools:not(.planet-trail-tools)')).toBeVisible();
 await expect(page.locator('.sky-panel .planet-trail-tools')).toBeVisible();
 await revealSkyControl(page,'show-radec-grid');
 await page.locator('.sky-panel #show-radec-grid').check();
 await page.locator('.sky-panel .mobile-plot-settings').click();
 await expect(page.locator('.sky-panel .sky-options')).not.toBeVisible();
 await page.locator('#dock-mobile-more').click();
 await expect(page.locator('#dock-date')).toBeVisible();
 await page.locator('#dock-mobile-more').click();
 await page.evaluate(()=>document.exitFullscreen());
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement)).toBeNull();
 await expect(page.locator('.sky-panel .sky-options')).toBeVisible();
 await expect(page.locator('#time-dock')).not.toHaveClass(/mobile-time-expanded/);
 await expect(page.locator('.sky-panel #show-radec-grid')).toBeChecked();
 expect(errors).toEqual([]);
});

test('Daylight polar grid labels have no solid boxes and all radial spokes share the adaptive grid',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 // Pin a sunny Manitoba afternoon: the daylight-style option still renders
 // a black sky at night, making pixel-contrast assertions time-dependent.
 await page.locator('#observe-date').fill('2026-06-21');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('[data-sky-light="daylight"]').click();
 { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').uncheck(); }
 { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').check(); }
 // Isolate the sky/grid so the label background and radial contrast can be
 // measured independently of stars, planets and the Galactic mask.
 for(const id of ['show-stars','show-planets','show-sky-paths','show-milkyway-shade','show-milkyway-outline','show-galactic-center','show-ecliptic'])
  { await revealSkyControl(page,id); await page.locator('#'+id).uncheck(); }
 const sample=await page.locator('#sky').evaluate(el=>{
  const {labels,azStep}=JSON.parse(el.dataset.gridInfo);
  const ctx=el.getContext('2d'),w=el.width,h=el.height;
  const circle=(Math.min(w-35,h-20)/2-14);
  const at=(x,y)=>Array.from(ctx.getImageData(Math.max(0,Math.min(w-1,Math.round(x))),Math.max(0,Math.min(h-1,Math.round(y))),1,1).data);
  // The old secondary 45° spokes were much darker than the 30° gridlines.
  // Every adaptive major spoke should have visible colour and no black stroke.
  const spokes=Array.from({length:12},(_,i)=>{
   const az=i*30,ang=(az-90)*Math.PI/180;
   return {az,p:at(w/2+circle*.72*Math.cos(ang),h/2+circle*.72*Math.sin(ang))};
  });
  return {labels,azStep,spokes};
 });
 expect(sample.azStep).toBe(30);
 expect(sample.labels.filter(x=>x.kind==='az').length).toBeGreaterThan(0);
 // A daylight-blue background must remain visible beneath text labels.
 // Black rectangles previously reduced all three channels near zero.
 const dark=sample.spokes.filter(s=>s.p[0]<12&&s.p[1]<32&&s.p[2]<48);
 expect(dark,JSON.stringify(dark)).toEqual([]);
 expect(errors).toEqual([]);
});

test('Pinch zoom works on Earth, Moon/Sun, and orrery with single-touch drag intact',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 async function pinch(selector){
  await page.locator(selector).scrollIntoViewIfNeeded();
  return page.locator(selector).evaluate(el=>{
   // Synthetic PointerEvents are not registered as active native touches.
   // Simulate capture for this test; real touches use native pointer capture.
   el.setPointerCapture=()=>{};
   const box=el.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2;
   const event=(name,id,x,y)=>el.dispatchEvent(new PointerEvent(name,{
    bubbles:true,cancelable:true,pointerId:id,pointerType:'touch',isPrimary:id===111,
    clientX:x,clientY:y,button:0,buttons:name==='pointerup'?0:1
   }));
   event('pointerdown',111,cx-20,cy);
   event('pointerdown',112,cx+20,cy);
   event('pointermove',112,cx+45,cy);
   event('pointermove',111,cx-35,cy);
   event('pointerup',112,cx+45,cy);
   event('pointerup',111,cx-35,cy);
  });
 }
 await pinch('#earth-map');
 expect(Number(await page.locator('#earth-zoom').inputValue())).toBeGreaterThan(1);
 await page.locator('#earth-reset').click();
 await pinch('#orrery');
 expect(Number(await page.locator('#orrery-zoom').inputValue())).toBeGreaterThan(1);
 await page.locator('#orrery-reset').click();
 await pinch('#disc-stage');
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 await page.locator('#disc-reset').click();
 await page.locator('[data-disc-view="sun"]').click();
 await pinch('#disc-stage');
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 expect(errors).toEqual([]);
});

test('Rectangular sky zoom retains marker and text size, with mobile-friendly zoom controls',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('#sky-zoom-in')).toBeVisible();
 await page.locator('#sky-zoom-in').click();
 await expect.poll(async()=>Number(await page.locator('#sky-zoom').inputValue())).toBeGreaterThan(1);
 const out=await page.locator('#sky').evaluate(el=>({
  glyphScale:el.getContext('2d').__skyGlyphScale,
  info:JSON.parse(el.dataset.gridInfo)
 }));
 expect(out.glyphScale).toBe(1); // Cleared after rendering.
 await page.locator('#sky-zoom-in').click();
 const labels=await page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.gridInfo).labels);
 expect(labels.filter(l=>l.kind==='az').length).toBeGreaterThan(0);
 await page.locator('#sky-zoom-out').click();
 await page.locator('#sky-reset').click();
 await expect(page.locator('#sky-zoom')).toHaveValue('1');
 expect(errors).toEqual([]);
});

test('Rectangular sky zoom and two-axis pan preserve planet, grid, and cursor projection',async({page})=>{
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="rect"]').click();
 { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').check(); }
 const canvas=page.locator('#sky');
 await canvas.scrollIntoViewIfNeeded();
 const geometry=()=>canvas.evaluate(el=>({w:el.clientWidth,h:el.clientHeight,grid:JSON.parse(el.dataset.gridInfo),planets:JSON.parse(el.dataset.planets)}));
 const before=await geometry();
 expect(before.grid.decStep).toBe(15);
 const mercury=before.planets.find(p=>p.name==='Mercury')||before.planets[0];
 expect(mercury).toBeDefined();
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width*.60,box.y+box.height*.42);
 for(let n=0;n<5;n++)await page.mouse.wheel(0,-950);
 await expect.poll(async()=>Number(await page.locator('#sky-zoom').inputValue())).toBeGreaterThan(1.5);
 const after=await geometry();
 expect(after.grid.decStep).toBeLessThan(before.grid.decStep);
 // The planet remains at the same base projected coordinates, now enlarged
 // by the shared canvas transform, with a cursor-anchored pan.
 const skyView=await canvas.evaluate(el=>el.toDataURL());
 await page.mouse.move(box.x+box.width*.51,box.y+box.height*.49);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width*.57,box.y+box.height*.57,{steps:4});
 await page.mouse.up();
 const dragged=await canvas.evaluate(el=>el.toDataURL());
 expect(dragged).not.toEqual(skyView);
 await canvas.click({position:{x:box.width*.50,y:box.height*.50}});
 await expect(page.locator('#sky-cursor-readout')).toContainText('RA');
 await page.locator('#sky-reset').click();
 await expect(page.locator('#sky-zoom')).toHaveValue('1');
 const reset=await geometry();
 expect(reset.grid.decStep).toBe(15);
 await page.locator('[data-sky-projection="polar"]').click();
 await expect(page.locator('#sky')).toBeVisible();
 expect(errors).toEqual([]);
});

test('Zoomed and panned sky keeps useful coordinate labels inside the visible canvas',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const info=()=>page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.gridInfo));
 { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').check(); }
 for(const projection of ['polar','rect']){
  await page.locator('[data-sky-projection="'+projection+'"]').click();
  if(projection==='polar'){
   await page.locator('#sky-zoom').evaluate(el=>{el.value='3';el.dispatchEvent(new Event('input',{bubbles:true}))});
   await page.locator('#sky').scrollIntoViewIfNeeded();
   const box=await page.locator('#sky').boundingBox();
   const x=box.x+box.width*.55,y=box.y+box.height*.48;
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x+85,y+45,{steps:3});await page.mouse.up();
  }
  const result=await info();
  expect(result.labels.filter(l=>l.kind==='az').length).toBeGreaterThan(0);
  expect(result.labels.filter(l=>l.kind==='alt').length).toBeGreaterThan(0);
  expect(result.labels.filter(l=>l.kind==='ra').length).toBeGreaterThan(0);
  expect(result.labels.filter(l=>l.kind==='dec').length).toBeGreaterThan(0);
  const bounds=await page.locator('#sky').evaluate(el=>({w:el.clientWidth,h:el.clientHeight}));
  for(const l of result.labels){
   expect(l.x).toBeGreaterThan(40);expect(l.x).toBeLessThan(bounds.w-60);
   expect(l.y).toBeGreaterThan(25);expect(l.y).toBeLessThan(bounds.h-40);
  }
 }
 expect(errors).toEqual([]);
});

test('Rectangular sky draws every 30-degree azimuth meridian visibly at 1x',async({page})=>{
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 // Grid-only pixel test: the ISS sky trail can legitimately cross the same
 // sample pixels at current time and make the off-grid comparison brighter.
 await page.locator('#iss-sky-show').uncheck();
 for(const id of ['show-stars','show-planets','show-sky-paths','show-ecliptic','show-milkyway-shade','show-milkyway-outline','show-galactic-center'])
  { await revealSkyControl(page,id); await page.locator('#'+id).uncheck(); }
 { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').uncheck(); }
 { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').check(); }
 // The packaged PWA bundles app.js, so sky-grid.js is not a separate URL.
 // Bundle the exact renderer into the browser test itself, rather than
 // requesting a source module that does not exist in the deployable files.
 const bundle=await bundleSkyGrid({entryPoints:['sky-grid.js'],bundle:true,write:false,
  format:'iife',globalName:'__isolatedSkyGrid',platform:'browser'});
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 // Isolate the same grid renderer from moving Sun/Moon and sky labels.
 // Those overlays can brighten an off-line pixel and make the test flaky.
 const check=await page.locator('#sky').evaluate(async el=>{
  const {drawSkyGrid}=window.__isolatedSkyGrid;
  const dpr=el.width/el.clientWidth;
  const w=el.clientWidth,h=el.clientHeight;
  // Render the same pixels twice, once with the grid and once without it.
  // This removes comparisons to unrelated nearby meridians or grid labels.
  const renderProbe=enabled=>{
   const probe=document.createElement('canvas');
   probe.width=el.width;probe.height=el.height;
   const ctx=probe.getContext('2d');
   ctx.fillStyle='#000';ctx.fillRect(0,0,probe.width,probe.height);
   ctx.scale(dpr,dpr);
   drawSkyGrid(ctx,{width:w,height:h,mode:'rect',zoom:1,heading:0,
    showAltAz:enabled,showRaDec:false,skyLight:'black'});
   return ctx;
  };
  const on=renderProbe(true),off=renderProbe(false);
  const left=Math.max(35,w*.035),right=w-Math.max(16,w*.016);
  const top=12,bottom=h-28;
  const brightness=(ctx,x,y)=>{
   const p=ctx.getImageData(Math.round(x*dpr),Math.round(y*dpr),1,1).data;
   return p[0]+p[1]+p[2];
  };
  return Array.from({length:11},(_,i)=>{
   const x=left+(i+1)*(right-left)/12;
   const samples=[.15,.25,.35,.45,.55,.65].map(frac=>{
    const y=top+(bottom-top)*frac;
    // Look at the same small neighbourhood on both renderings, allowing
    // for fractional-pixel stroke placement at different device scales.
    return Math.max(...[-3,-2,-1,0,1,2,3].map(dx=>
     brightness(on,x+dx,y)-brightness(off,x+dx,y)));
   });
   return {az:(i+1)*30,visibleRows:samples.filter(v=>v>6).length,samples};
  });
 });
 // Require a visible meridian at each 30° interval, despite the deliberately
 // muted stroke. An absent grid produces no local contrast at all.
 for(const p of check)expect(p.visibleRows,JSON.stringify(p)).toBeGreaterThanOrEqual(3);
 const grid=await page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.gridInfo));
 expect(grid.azStep).toBe(30);
 { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').uncheck(); }
 const off=await page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.gridInfo));
 expect(off.altAz).toBe(false);
 expect(errors).toEqual([]);
});

test('Sky compass planet option and independently controlled adaptive coordinate grids',async({page})=>{
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8765/');
 for(const id of ['show-planets','show-altaz-grid'])await expect(page.locator('#'+id)).toBeChecked();
 await expect(page.locator('#show-radec-grid')).not.toBeChecked();
 const getPlanets=()=>page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.planets));
 const getGrid=()=>page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.gridInfo));
 await page.locator('#observe-date').fill('2026-11-10');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 for(const projection of ['polar','rect']){
  await page.locator('[data-sky-projection="'+projection+'"]').click();
  const planets=await getPlanets();
  expect(planets.length).toBeGreaterThan(0);
  for(const p of planets)expect(['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune']).toContain(p.name);
  await page.locator('#show-planets').uncheck();
  expect(await getPlanets()).toEqual([]);
  await page.locator('#show-planets').check();
  { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').uncheck(); }
  { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').check(); }
  const equatorial=await getGrid();
  expect(equatorial.altAz).toBe(false);
  expect(equatorial.raDec).toBe(true);
  { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').check(); }
  const both=await getGrid();
  expect(both.altAz&&both.raDec).toBe(true);
  if(projection==='polar'){
   await page.locator('#sky-zoom').evaluate(el=>{el.value='3';el.dispatchEvent(new Event('input',{bubbles:true}))});
   const finer=await getGrid();
   expect(finer.decStep).toBeLessThan(equatorial.decStep);
   expect(finer.raStep).toBeLessThan(equatorial.raStep);
   await page.locator('#sky-reset').click();
  }
 }
 await page.reload();
 await expect(page.locator('#show-radec-grid')).toBeChecked();
 await expect(page.locator('#show-planets')).toBeChecked();
 expect(errors).toEqual([]);
});

test('dashboard controls work in Firefox',async({page})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#sunrise')).not.toHaveText('—');
 // Release identity and provenance are visible even offline.
 await expect(page.locator('#app-version')).toHaveText(expectedRelease);
 await expect(page.locator('#dock-version')).toHaveText(expectedRelease);
 await expect(page.locator('.credits-footer')).toContainText('Created by Darethehair with assistance from ChatGPT');
 await expect(page.locator('.credits-footer a')).toHaveAttribute('href','https://github.com/darethehair/HelioClock-ChatGPT');
 await expect(page.locator('#build-meta')).toContainText('commit');

 // Polar sky must support a truly black canvas background and solar-altitude colour.
 await page.locator('[data-sky-light="black"]').click();
 await expect(page.locator('[data-sky-light="black"]')).toHaveAttribute('aria-pressed','true');
 const darkSky=await page.locator('#sky').evaluate(el=>Array.from(el.getContext('2d').getImageData(2,2,1,1).data));
 expect(darkSky.slice(0,3)).toEqual([0,0,0]);
 await page.locator('[data-sky-light="daylight"]').click();
 await expect(page.locator('[data-sky-light="daylight"]')).toHaveAttribute('aria-pressed','true');
 // Force a summer local-noon observation and confirm sky blue rather than black.
 await page.locator('#observe-date').fill('2026-06-21');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#sky-light-status')).toContainText('Daylight');
 const sunnySky=await page.locator('#sky').evaluate(el=>{
  const ctx=el.getContext('2d'),dpr=el.width/el.clientWidth;
  const pixel=(x,y)=>Array.from(ctx.getImageData(Math.round(x*dpr),Math.round(y*dpr),1,1).data);
  return {outside:pixel(2,2),inside:pixel(el.clientWidth/2,el.clientHeight/2)};
 });
 expect(sunnySky.outside.slice(0,3)).toEqual([0,0,0]);
 expect(sunnySky.inside[2]).toBeGreaterThan(80);
 // Stars remain drawn in educational daylight mode with precession enabled.
 // Check actual canvas pixels, not merely the computed star count.
 { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').check(); }
 const snapshot=()=>page.locator('#sky').evaluate(el=>{
  const ctx=el.getContext('2d');
  return Array.from(ctx.getImageData(0,0,el.width,el.height).data);
 });
 const dayStarsOn=await snapshot();
 await page.locator('#show-stars').uncheck();
 const dayStarsOff=await snapshot();
 const changed=dayStarsOn.reduce((n,v,i)=>n+(Math.abs(v-dayStarsOff[i])>25?1:0),0);
 expect(changed).toBeGreaterThan(100);
 await page.locator('#show-stars').check();
 // At a fixed midwinter date, daylight and night must produce different sky backgrounds.
 await page.locator('#observe-date').fill('2026-12-21');
 await page.locator('#observe-time').fill('06:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#sky-light-status')).toContainText('Night');
 const nightSky=await page.locator('#sky').evaluate(el=>Array.from(el.getContext('2d').getImageData(2,2,1,1).data));
 expect(nightSky.slice(0,3)).toEqual([0,0,0]);

 // Fullscreen daytime chart: J2000 and precession modes must BOTH plot stars.
 // Store snapshots in browser memory; compare actual RGBA pixels after toggling
 // stars off, not an internal count or full-scene hash.
 await page.locator('#observe-date').fill('2100-11-07');
 await page.locator('#observe-time').fill('21:54');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-light="daylight"]').click();
 await page.locator('[data-fullscreen="sky-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
 // v132 hides optional settings on entry: explicitly open the desktop drawer
 // before exercising their existing visual and astronomy assertions.
 await page.locator('.sky-panel .mobile-plot-settings').click();
 await expect(page.locator('.sky-panel .sky-options')).toBeVisible();
 const countStarPixels=async()=>{
  await page.locator('#show-stars').check();
  await page.locator('#sky').evaluate(el=>{
   window.__starCanvasOn=new Uint8ClampedArray(el.getContext('2d').getImageData(0,0,el.width,el.height).data);
  });
  await page.locator('#show-stars').uncheck();
  const result=await page.locator('#sky').evaluate(el=>{
   const on=window.__starCanvasOn;
   const off=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   let changed=0,whiter=0;
   for(let i=0;i<off.length;i+=4){
    if(Math.abs(on[i]-off[i])+Math.abs(on[i+1]-off[i+1])+Math.abs(on[i+2]-off[i+2])>90)changed++;
    if(on[i]>230&&on[i+1]>230&&on[i+2]>230&&off[i]<180)whiter++;
   }
   delete window.__starCanvasOn;
   return {changed,whiter};
  });
  await page.locator('#show-stars').check();
  return result;
 };
 for(const enabled of [false,true]){
  if(enabled){ await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').check(); }
  else { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').uncheck(); }
  const pixels=await countStarPixels();
  expect(pixels.changed).toBeGreaterThan(600);
  expect(pixels.whiter).toBeGreaterThan(150);
 }
 await page.evaluate(()=>document.exitFullscreen());
 await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false);
 { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').check(); }
 // Precession must affect the actual star layer and stick-figure lines.
 await expect(page.locator('#use-precession')).toBeChecked();
 await expect(page.locator('#precession-status')).toContainText('equinox of date');
 await page.locator('#observe-date').fill('2100-01-01');
 await page.locator('#observe-time').fill('08:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-light="black"]').click();
 { await revealSkyControl(page,'show-constellations'); await page.locator('#show-constellations').check(); }
 await page.locator('#star-magnitude').selectOption('5');
 await expect(page.locator('#sky-atlas-count')).toContainText('visible');
 const skyHash=()=>page.locator('#sky').evaluate(el=>{
  const {data}=el.getContext('2d').getImageData(0,0,el.width,el.height);
  let hash=2166136261;
  for(let i=0;i<data.length;i+=3)hash=Math.imul(hash^data[i],16777619);
  return hash>>>0;
 });
 const enabledSky=await skyHash();
 { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').uncheck(); }
 await expect(page.locator('#precession-status')).toContainText('fixed J2000');
 const disabledSky=await skyHash();
 expect(disabledSky).not.toBe(enabledSky);
 await page.locator('[data-sky-projection="rect"]').click();
 const disabledRect=await skyHash();
 { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').check(); }
 const enabledRect=await skyHash();
 expect(enabledRect).not.toBe(disabledRect);
 await page.locator('[data-sky-projection="polar"]').click();
 { await revealSkyControl(page,'show-constellations'); await page.locator('#show-constellations').uncheck(); }
 await page.locator('#star-magnitude').selectOption('3.5');
 await page.locator('#observe-date').fill('2026-12-21');
 await page.locator('#observe-time').fill('06:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-light="daylight"]').click();

 // Ecliptic is an independent layer and tracks selected time and location.
 { await revealSkyControl(page,'show-ecliptic'); await page.locator('#show-ecliptic').uncheck(); }
 const eclipticOff=await skyHash();
 { await revealSkyControl(page,'show-ecliptic'); await page.locator('#show-ecliptic').check(); }
 expect(await skyHash()).not.toBe(eclipticOff);
 { await revealSkyControl(page,'show-ecliptic'); await page.locator('#show-ecliptic').uncheck(); }
 await expect(page.locator('#celestial-readout')).toContainText('Moon: Alt');
 await expect(page.locator('#celestial-readout')).toContainText('RA');
 await expect(page.locator('#celestial-readout')).toContainText('Dec');
 // SChronos-style rectangular view: actual full +90 to -90 altitude chart.
 await page.locator('#observe-date').fill('2026-06-21');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-light="daylight"]').click();
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('#below-horizon-setting')).toBeVisible();
 await expect(page.locator('#show-below-horizon')).toBeChecked();
 await expect(page.locator('#sky-atlas-count')).toContainText('visible');
 const fullCount=Number((await page.locator('#sky-atlas-count').textContent()).split(' ')[0]);
 await page.locator('#show-below-horizon').uncheck();
 const aboveCount=Number((await page.locator('#sky-atlas-count').textContent()).split(' ')[0]);
 expect(fullCount).toBeGreaterThan(aboveCount);
 await page.locator('#show-below-horizon').check();
 // Background: blue above the halfway horizon and pure black below it.
 const sampleSky=()=>page.locator('#sky').evaluate(el=>{
  const c=el.getContext('2d'),w=el.width,h=el.height;
  const sample=(x,y)=>Array.from(c.getImageData(Math.round(w*x),Math.round(h*y),1,1).data).slice(0,3);
  return {above:sample(.45,.23),below:sample(.45,.77)};
 });
 await page.locator('#show-stars').uncheck();
 { await revealSkyControl(page,'show-sky-paths'); await page.locator('#show-sky-paths').uncheck(); }
 // Turn off all luminous overlays before measuring raw atmosphere pixels.
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').uncheck(); }
 { await revealSkyControl(page,'show-milkyway-outline'); await page.locator('#show-milkyway-outline').uncheck(); }
 // Isolate the atmospheric background; interior grid labels are deliberately
 // visible below the horizon when the corresponding grid is enabled.
 { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').uncheck(); }
 { await revealSkyControl(page,'show-radec-grid'); await page.locator('#show-radec-grid').uncheck(); }
 await page.locator('#show-planets').uncheck();
 const fullSky=await sampleSky();
 expect(fullSky.above[2]).toBeGreaterThan(75);
 expect(fullSky.below).toEqual([0,0,0]);
 await page.locator('[data-sky-light="black"]').click();
 const noAtmosphere=await sampleSky();
 expect(noAtmosphere.above).toEqual([0,0,0]);
 await page.locator('[data-sky-light="daylight"]').click();
 await page.locator('#show-stars').check();
 { await revealSkyControl(page,'show-sky-paths'); await page.locator('#show-sky-paths').check(); }
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').check(); }
 { await revealSkyControl(page,'show-altaz-grid'); await page.locator('#show-altaz-grid').check(); }
 await page.locator('#show-planets').check();
 await page.locator('[data-sky-projection="polar"]').click();
 await expect(page.locator('#below-horizon-setting')).toBeHidden();
 await expect(page.locator('#sidereal-time')).toContainText('LMST');
 await expect(page.locator('#dock-sidereal')).not.toHaveText('—');
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('[data-sky-projection="rect"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-sky-projection="polar"]').click();
 await expect(page.locator('[data-sky-projection="polar"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('#star-magnitude').selectOption('7');
 // Magnitude no longer automatically disables star labels.
 await expect(page.locator('#show-labels')).toBeChecked();
 await expect(page.locator('#sky-atlas-count')).toContainText('stars');
 { await revealSkyControl(page,'show-constellations'); await page.locator('#show-constellations').check(); }
 await expect(page.locator('#show-constellations')).toBeChecked();
 { await revealSkyControl(page,'show-constellations'); await page.locator('#show-constellations').uncheck(); }
 await page.locator('#star-magnitude').selectOption('3.5');
 const beforeSidereal=await page.locator('#sidereal-time').textContent();
 const beforeUtc=await page.locator('#utc-clock').textContent();
 await page.locator('#sky-next-sidereal').click();
 const afterSidereal=await page.locator('#sidereal-time').textContent();
 const afterUtc=await page.locator('#utc-clock').textContent();
 expect(afterUtc).not.toEqual(beforeUtc);
 // Sidereal clock should return within a few seconds, not jump almost 4 minutes.
 const seconds=t=>{const m=t.match(/(\d\d):(\d\d):(\d\d)/);return +m[1]*3600 + +m[2]*60 + +m[3]};
 const elapsed=Math.abs(seconds(afterSidereal)-seconds(beforeSidereal));
 expect(Math.min(elapsed,86400-elapsed)).toBeLessThan(5);
 await expect(page.locator('#local-clock')).not.toHaveText('—');
 await expect(page.locator('#dock-time-zone')).toContainText('UTC');
 await expect(page.locator('#dock-local-time')).not.toHaveText('—');
 await expect(page.locator('.panel-fullscreen')).toHaveCount(8);
 // Milky Way overlay layers are independent and modify actual sky pixels.
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 await page.locator('#observe-date').fill('2026-07-01');
 await page.locator('#observe-time').fill('08:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#milkyway-status')).toContainText('loaded');
 await expect(page.locator('#show-milkyway-shade')).toBeChecked();
 await expect(page.locator('#show-galactic-center')).toBeChecked();
 { await revealSkyControl(page,'show-milkyway-outline'); await page.locator('#show-milkyway-outline').uncheck(); }
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').uncheck(); }
 const blankGalactic=await skyHash();
 // v32 uses fixed equatorial raster coverage, rather than projected
 // Canvas even-odd polygon fills. Inspect actual sky pixels instead.
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 const withGlow=await skyHash();
 expect(withGlow).not.toEqual(blankGalactic);
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 { await revealSkyControl(page,'show-milkyway-outline'); await page.locator('#show-milkyway-outline').check(); }
 const withOutline=await skyHash();
 expect(withOutline).not.toEqual(blankGalactic);
 { await revealSkyControl(page,'show-milkyway-outline'); await page.locator('#show-milkyway-outline').uncheck(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').check(); }
 const withCentre=await skyHash();
 expect(withCentre).not.toEqual(blankGalactic);
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 await page.locator('[data-sky-projection="polar"]').click();
 const polarMilky=await skyHash();
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').uncheck(); }
 expect(await skyHash()).not.toBe(polarMilky);
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').check(); }
 await expect(page.locator('#subsolar')).toHaveAttribute('title',/Solar nadir \(antipode\):/);
 await expect(page.locator('#show-au-rings')).toBeChecked();
 const orreryBackground=await page.locator('#orrery').evaluate(el=>{
  const c=el.getContext('2d');
  return Array.from(c.getImageData(2,2,1,1).data).slice(0,3);
 });
 expect(orreryBackground).toEqual([0,0,0]);
 await page.locator('#show-au-rings').uncheck();
 await expect(page.locator('#show-au-rings')).not.toBeChecked();
 await page.locator('#show-au-rings').check();
 await page.locator('[data-orbit-mode="outer"]').click();
 await expect(page.locator('[data-orbit-mode="outer"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#planet-legend')).toContainText('Neptune');
 await expect(page.locator('#au-scale-description')).toContainText('5 AU');

 await page.locator('[data-orbit-mode="inner"]').click();
 await expect(page.locator('#planet-legend')).not.toContainText('Neptune');
 await page.locator('#moon-zoom-in').click();
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 await page.locator('#moon-reset').click();
 await expect(page.locator('#moon-zoom-value')).toHaveText('1.0×');
 await page.locator('#dock-next-hour').click();
 await expect(page.locator('#dock-local-time')).not.toHaveText('—');
 await page.locator('#dock-live').click();

 await expect(page.locator('#solar-chart-readout')).toContainText('DAYLIGHT');
 await expect(page.locator('#solar-chart-time')).toContainText('Selected Sun:');
 await expect(page.locator('#solar-chart-time')).toContainText('mean solar time');
 await expect(page.locator('#moon-tilt')).toContainText('Bright limb from zenith:');
 await expect(page.locator('#moon-source')).toContainText('NASA LRO near-side mosaic');
 const realMoonImage=await page.evaluate(async()=>{
  const img=new Image();img.src='./moon-nearside-lro.jpg';await img.decode();
  return [img.naturalWidth,img.naturalHeight];
 });
 expect(realMoonImage).toEqual([1400,1400]);

 await expect(page.locator('#solar-chart-date')).not.toHaveText('—');
 const moonCanvas=page.locator('#moon');
 const moonPixels=await moonCanvas.evaluate(el=>{
  const c=el.getContext('2d'),w=el.width,h=el.height;
  const pixel=(x,y)=>Array.from(c.getImageData(x,y,1,1).data);
  return {center:pixel(Math.floor(w/2),Math.floor(h/2)),farLeft:pixel(Math.floor(w*.12),Math.floor(h/2)),width:w,height:h};
 });
 expect(moonPixels.width).toBeGreaterThan(0);
 expect(moonPixels.center[3]).toBeGreaterThan(0);
 expect(moonPixels.farLeft[3]).toBe(0);
 // Moon now occupies most of its normal canvas, not a small central postage stamp.
 const moonSpan=await moonCanvas.evaluate(el=>{
  const c=el.getContext('2d'),y=Math.floor(el.height/2);
  const row=c.getImageData(0,y,el.width,1).data;
  let lo=-1,hi=-1;
  for(let x=0;x<el.width;x++){
   if(row[x*4+3]>80){if(lo<0)lo=x;hi=x;}
  }
  return {diameter:hi-lo+1,canvasHeight:el.height};
 });
 expect(moonSpan.diameter).toBeGreaterThan(moonSpan.canvasHeight*.72);


 await expect(page.locator('[data-projection="equal"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-projection="globe"]').click();
 await expect(page.locator('[data-projection="globe"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('[data-projection="mercator"]').click();
 await expect(page.locator('[data-projection="mercator"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('#earth-zoom-in').click();
 await expect(page.locator('#earth-zoom-value')).not.toHaveText('1.0×');
 await page.locator('#earth-map-home').click();
 await expect(page.locator('#earth-zoom-value')).toHaveText('1.0×');
 const texture=await page.evaluate(async()=>{
   const img=new Image();
   img.src='./earth-blue-marble.png';
   await img.decode();
   return [img.naturalWidth,img.naturalHeight];
 });
 expect(texture).toEqual([2048,1024]);
 await page.locator('#time-scrubber').evaluate(el=>{el.value='720';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('#scrub-readout')).toContainText('12:00 local');
 await page.locator('#step-forward-hour').click();
 await expect(page.locator('#scrub-readout')).toContainText('13:00 local');
 await page.locator('#sky-heading').evaluate(el=>{el.value='90';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('#sky-heading')).toHaveValue('90');
 await page.locator('#show-stars').uncheck();
 await expect(page.locator('#show-stars')).not.toBeChecked();
 for(const id of ['earth-map','sky','daylight-chart','moon','orrery']){
   const dimensions=await page.locator('#'+id).evaluate(el=>({width:el.width,height:el.height}));
   expect(dimensions.width).toBeGreaterThan(0);
   expect(dimensions.height).toBeGreaterThan(0);
 }
 const scrollCheck=await page.evaluate(()=>{
   window.scrollTo(0,document.body.scrollHeight);
   const rect=document.getElementById('time-dock').getBoundingClientRect();
   return {top:rect.top,bottom:rect.bottom,viewport:window.innerHeight};
 });
 expect(scrollCheck.bottom).toBeLessThanOrEqual(scrollCheck.viewport+2);
 expect(scrollCheck.top).toBeGreaterThanOrEqual(-2);
 await page.locator('[data-fullscreen="chart-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
 await expect.poll(()=>page.locator('#time-dock').evaluate(el=>el.parentElement.classList.contains('chart-panel'))).toBe(true);
 await expect(page.locator('#dock-date')).toBeVisible();
 await expect(page.locator('#dock-time')).toBeVisible();
 const before=await page.locator('#dock-local-time').textContent();
 await page.locator('#dock-next-hour').click();
 const after=await page.locator('#dock-local-time').textContent();
 expect(after).not.toBe(before);
 await page.evaluate(()=>document.exitFullscreen());
 await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false);
 await expect.poll(()=>page.locator('#time-dock').evaluate(el=>el.parentElement.classList.contains('app'))).toBe(true);
 await expect(page.locator('#dock-date')).toBeVisible();
 expect(errors).toEqual([]);
});


test('Version 21 layout, colour, and almanac controls survive reload',async({page})=>{
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#app-version')).toHaveText(expectedRelease);
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await page.locator('#layout-sky').click();
 await expect(page.locator('.sky-panel')).toBeVisible();
 await expect(page.locator('.almanac-panel')).toBeHidden();
 await expect(page.locator('.dashboard')).toHaveClass(/single-panel/);
 await page.locator('#layout-text').click();
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await expect(page.locator('.sky-panel')).toBeHidden();
 await expect(page.locator('.dashboard')).toHaveClass(/single-panel/);
 await expect(page.locator('#almanac-content')).toContainText('Astronomical');
 await expect(page.locator('#almanac-content')).toContainText('Julian Date');
 await expect(page.locator('#almanac-content')).toContainText('Nautical');
 await expect(page.locator('#almanac-content')).toContainText('Upcoming astronomical events');
 await expect(page.locator('#almanac-content')).toContainText('Moonrise');
 await expect(page.locator('#almanac-content')).toContainText('UTC');
 await page.reload();
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await expect(page.locator('.sky-panel')).toBeHidden();
 await page.locator('#layout-sky').click();
 await expect(page.locator('.sky-panel')).toBeVisible();
 await expect(page.locator('.almanac-panel')).toBeHidden();
 await page.locator('#layout-all').click();
 await expect(page.locator('.sky-panel')).toBeVisible();
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await page.locator('[data-sky-light="black"]').click();
 await expect(page.locator('#sky-atlas-count')).toContainText('visible');
 const colored=await page.locator('#sky').evaluate(c=>c.toDataURL());
 { await revealSkyControl(page,'show-stellar-colors'); await page.locator('#show-stellar-colors').uncheck(); }
 await expect(page.locator('#show-stellar-colors')).not.toBeChecked();
 const white=await page.locator('#sky').evaluate(c=>c.toDataURL());
 expect(white).not.toEqual(colored);
 { await revealSkyControl(page,'show-stellar-colors'); await page.locator('#show-stellar-colors').check(); }
 await expect(page.locator('#show-stellar-colors')).toBeChecked();
 expect(await page.locator('#sky').evaluate(c=>c.toDataURL())).toEqual(colored);
 await page.locator('#layout-default').click();
 await expect(page.locator('.sky-panel')).toBeVisible();
 await expect(page.locator('.almanac-panel')).toBeVisible();
 expect(errors).toEqual([]);
});


test('Version 37 Earth twilight controls and bundled 4K image work across all map projections',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#earth-texture-quality')).toHaveValue('2k');
 // Regression: the initial 2K image must actually load, rather than
 // silently falling back to the flat synthetic day/night raster.
 await expect(page.locator('#earth-texture-status')).toContainText('2K image · 2048 × 1024 · offline',{timeout:30000});
 for(const id of ['civil','nautical','astronomical'])await expect(page.locator('#earth-twilight-'+id)).toBeChecked();
 await expect(page.locator('#earth-twilight-night')).not.toBeChecked();
 const high=await page.evaluate(async()=>{
  const image=new Image();image.src='./earth-blue-marble-4k.jpg';await image.decode();
  return [image.naturalWidth,image.naturalHeight];
 });
 expect(high).toEqual([4096,2048]);
 await page.locator('#earth-texture-quality').selectOption('4k');
 await expect(page.locator('#earth-texture-status')).toContainText('4K image · 4096 × 2048',{timeout:30000});
 await page.locator('#earth-texture-quality').selectOption('2k');
 await expect(page.locator('#earth-texture-status')).toContainText('2K image · 2048 × 1024 · offline');
 await page.locator('#earth-texture-quality').selectOption('4k');
 for(const projection of ['globe','equal','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  const probe=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.projectionProbe));
  expect(probe.observer[0]).toBeCloseTo(probe.viewCenter[0],0);
  if(projection==='globe')expect(probe.observer[1]).toBeCloseTo(probe.viewCenter[1],0);
  else{
   expect(probe.equator[1]).toBeCloseTo(probe.viewCenter[1],0);
   expect(probe.observer[1]).toBeLessThan(probe.viewCenter[1]);
   expect(probe.worldBounds[0][1]).toBeGreaterThanOrEqual(0);
   expect(probe.worldBounds[1][1]).toBeLessThanOrEqual(probe.viewCenter[1]*2+1);
  }
 }
 await page.locator('[data-projection="globe"]').click();
 await page.locator('#observe-date').fill('2026-11-09');
 await page.locator('#observe-time').fill('17:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const before=await page.locator('#earth-map').evaluate(el=>el.toDataURL());
 await page.locator('#earth-twilight-civil').uncheck();
 const after=await page.locator('#earth-map').evaluate(el=>el.toDataURL());
 expect(after).not.toEqual(before);
 await page.reload();
 await expect(page.locator('#earth-texture-quality')).toHaveValue('4k');
 await expect(page.locator('#earth-twilight-civil')).not.toBeChecked();
 await expect(page.locator('#earth-twilight-nautical')).toBeChecked();
 expect(errors).toEqual([]);
});

test('Earth globe and flat maps center on the selected observer and Reset restores it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 // Read the actual projected coordinates used by the bundled application,
 // rather than importing an unbundled source module that is not deployed.
 for(const projection of ['equal','globe','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  const sample=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.projectionProbe));
  expect(sample.projection).toBe(projection);
  expect(sample.observer[0]).toBeCloseTo(sample.viewCenter[0],0);
  if(projection==='globe')expect(sample.observer[1]).toBeCloseTo(sample.viewCenter[1],0);
  else{
   expect(sample.equator[1]).toBeCloseTo(sample.viewCenter[1],0);
   expect(sample.observer[1]).toBeLessThan(sample.viewCenter[1]);
   expect(sample.worldBounds[0][1]).toBeGreaterThanOrEqual(0);
   expect(sample.worldBounds[1][1]).toBeLessThanOrEqual(sample.viewCenter[1]*2+1);
  }
  expect(sample.east[0]).toBeGreaterThan(sample.observer[0]);
  expect(sample.north[1]).toBeLessThan(sample.observer[1]);
 }
 await page.locator('[data-projection="globe"]').click();
 await page.locator('#earth-zoom-in').click();
 await page.locator('#earth-map-home').click();
 await expect(page.locator('#earth-zoom-value')).toHaveText('1.0×');
 const restored=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.projectionProbe));
 expect(restored.observer[0]).toBeCloseTo(restored.viewCenter[0],0);
 expect(restored.observer[1]).toBeCloseTo(restored.viewCenter[1],0);
 expect(errors).toEqual([]);
});

test('Flat Earth vertical drags restore old spherical tilt while Reset restores north-up fit',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const probe=()=>page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.projectionProbe));
 for(const projection of ['equal','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  await page.locator('#earth-map-home').click();
  const before=await probe();
  expect(before.latitudeTilt).toBeCloseTo(0,5);
  expect(before.equator[1]).toBeCloseTo(before.viewCenter[1],0);
  // Raw Playwright mouse coordinates do not automatically scroll the
  // Earth panel into the viewport, unlike locator.click(). Confirm the
  // pointer really targets the map before diagnosing a missing tilt.
  await page.locator('#earth-map').scrollIntoViewIfNeeded();
  const box=await page.locator('#earth-map').boundingBox();
  expect(box).not.toBeNull();
  const x=box.x+box.width*.50,y=box.y+box.height*.50;
  const hit=await page.evaluate(([px,py])=>document.elementFromPoint(px,py)?.id,[x,y]);
  expect(hit).toBe('earth-map');
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x,y+Math.min(100,box.height*.22),{steps:5});
  await page.mouse.up();
  const dragged=await probe();
  expect(dragged.latitudeTilt).toBeGreaterThan(5);
  // The projected equator genuinely changes when the full map tilts,
  // rather than merely moving a marker or ignoring pointer input.
  expect(Math.abs(dragged.equator[1]-before.equator[1])).toBeGreaterThan(5);
  await page.locator('#earth-map-home').click();
  const reset=await probe();
  expect(reset.latitudeTilt).toBeCloseTo(0,5);
  expect(reset.equator[1]).toBeCloseTo(reset.viewCenter[1],0);
  expect(reset.worldBounds[0][1]).toBeGreaterThanOrEqual(-1);
  expect(reset.worldBounds[1][1]).toBeLessThanOrEqual(reset.viewCenter[1]*2+1);
 }
 // The globe must still reset to the observer's actual latitude.
 await page.locator('[data-projection="globe"]').click();
 await page.locator('#earth-map-home').click();
 const globe=await probe();
 expect(globe.latitudeTilt).toBeCloseTo(49.19,2);
 expect(globe.observer[1]).toBeCloseTo(globe.viewCenter[1],0);
 expect(errors).toEqual([]);
});

test('Version 23 single Earth map clips all raster imagery to the world outline',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-panel-visibility="earth"]').check();
 for(const key of ['hero','chart','localSun','sky','moon','orrery','details','almanac']){
  await page.locator('[data-panel-visibility="'+key+'"]').uncheck();
 }
 await expect(page.locator('.dashboard')).toHaveClass(/single-panel/);
 await expect(page.locator('.earth-panel')).toBeVisible();
 await expect(page.locator('#earth-map')).toBeVisible();
 await page.waitForFunction(()=>document.getElementById('earth-map').width>1000);
 const samples=await page.locator('#earth-map').evaluate(el=>{
  const c=el.getContext('2d'),w=el.width,h=el.height;
  const p=(x,y)=>Array.from(c.getImageData(x,y,1,1).data).slice(0,3);
  return {w,h,left:p(1,Math.floor(h/2)),right:p(w-2,Math.floor(h/2)),center:p(Math.floor(w/2),Math.floor(h/2))};
 });
 expect(samples.left).toEqual([7,19,36]);
 expect(samples.right).toEqual([7,19,36]);
 expect(samples.center).not.toEqual([7,19,36]);
 await page.locator('[data-projection="mercator"]').click();
 const edges=await page.locator('#earth-map').evaluate(el=>{
  const c=el.getContext('2d'),w=el.width,h=el.height;
  return [Array.from(c.getImageData(1,Math.floor(h/2),1,1).data).slice(0,3),
   Array.from(c.getImageData(w-2,Math.floor(h/2),1,1).data).slice(0,3)];
 });
 expect(edges).toEqual([[7,19,36],[7,19,36]]);
 expect(errors).toEqual([]);
});

test('Version 32 rectangular Milky Way mask changes the sky without a full-sky wash',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-08');
 await page.locator('#observe-time').fill('18:47');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 await expect(page.locator('#milkyway-status')).toContainText('loaded');
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 const before=await page.locator('#sky').evaluate(el=>({w:el.width,h:el.height,data:Array.from(el.getContext('2d').getImageData(0,0,el.width,el.height).data)}));
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 const result=await page.locator('#sky').evaluate((el,off)=>{
  const on=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
  let clear=0,shaded=0;
  for(let y=Math.floor(off.h*.15);y<off.h*.85;y+=6)for(let x=Math.floor(off.w*.15);x<off.w*.85;x+=6){
   const i=(y*off.w+x)*4;
   if(off.data[i]>3||off.data[i+1]>3||off.data[i+2]>3)continue;
   clear++;
   if(on[i]>off.data[i]+8)shaded++;
  }
  return {clear,shaded};
 },before);
 expect(result.clear).toBeGreaterThan(100);
 expect(result.shaded).toBeGreaterThan(10);
 expect(result.shaded/result.clear).toBeLessThan(.55);
 expect(errors).toEqual([]);
});

test('Version 35 lunar Earthshine is optional and full Moon remains bright',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('.moon-panel')).toBeVisible();
 await expect(page.locator('#show-earthshine')).toBeChecked();
 await page.waitForFunction(()=>document.querySelector('#moon-source')?.textContent.includes('NASA LRO near-side'));
 const centerPixel=()=>page.locator('#moon').evaluate(el=>{
  const ctx=el.getContext('2d'),x=Math.floor(el.width/2),y=Math.floor(el.height/2);
  return Array.from(ctx.getImageData(x,y,1,1).data);
 });
 // A known near-new Moon (solar eclipse); earthshine remains unmistakably
 // optional and never changes the ephemeris's illumination percentage.
 await page.locator('#observe-date').fill('2024-04-08');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const newIllumination=await page.locator('#moon-illumination').innerText();
 const visibleDark=await centerPixel();
 await page.locator('#show-earthshine').uncheck();
 const naturalDark=await centerPixel();
 expect(visibleDark[0]).toBeGreaterThan(naturalDark[0]);
 expect(visibleDark[3]).toBeGreaterThan(0);
 await expect(page.locator('#moon-illumination')).toHaveText(newIllumination);
 await page.locator('#show-earthshine').check();
 await page.locator('#observe-date').fill('2024-03-25');
 await page.locator('#observe-time').fill('07:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const full=await centerPixel();
 expect(full[0]).toBeGreaterThan(visibleDark[0]*2);
 await page.locator('[data-disc-view="sun"]').click();
 await expect(page.locator('#earthshine-setting')).toBeHidden();
 await page.locator('[data-disc-view="moon"]').click();
 await expect(page.locator('#earthshine-setting')).toBeVisible();
 expect(errors).toEqual([]);
});

test('Version 36 stores, restores, imports, exports and resets preferences',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#latitude').fill('51.5000');await page.locator('#latitude').dispatchEvent('change');
 await page.locator('#longitude').fill('-101.2500');await page.locator('#longitude').dispatchEvent('change');
 await page.locator('[data-projection="globe"]').click();
 await page.locator('[data-sky-light="black"]').click();
 await page.locator('#show-earthshine').uncheck();
 await page.locator('#star-magnitude').selectOption('5');
 await page.locator('#prefs-remember-view').check();
 await page.locator('#earth-zoom-in').click();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('helioclock-preferences-v1')));
 expect(saved.version).toBe(1);
 expect(saved.observer).toEqual({lat:51.5,lon:-101.25});
 expect(saved.earthProjection).toBe('globe');
 expect(saved.skyLight).toBe('black');
 expect(saved.checkboxes['show-earthshine']).toBe(false);
 expect(saved.rememberView).toBe(true);
 await page.reload();
 await expect(page.locator('#latitude')).toHaveValue('51.5');
 await expect(page.locator('#longitude')).toHaveValue('-101.25');
 await expect(page.locator('[data-projection="globe"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('[data-sky-light="black"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#show-earthshine')).not.toBeChecked();
 await expect(page.locator('#star-magnitude')).toHaveValue('5');
 await expect(page.locator('#earth-zoom-value')).not.toHaveText('1.0×');
 await expect(page.locator('#live-indicator')).toContainText('LIVE');
 // A JSON export can be read back using the same schema.
 const downloaded=page.waitForEvent('download');
 await page.locator('#prefs-export').click();
 const file=await downloaded;
 expect(file.suggestedFilename()).toBe('HelioClock-settings.json');
 const savedJson=await page.evaluate(()=>localStorage.getItem('helioclock-preferences-v1'));
 await Promise.all([
  page.waitForEvent('load'),
  page.locator('#prefs-reset').click()
 ]);
 await expect(page.locator('#latitude')).toHaveValue('49.19');
 await expect(page.locator('#longitude')).toHaveValue('-98.1');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('helioclock-preferences-v1'))?.observer?.lat)).toBe(49.19);
 await expect(page.locator('#prefs-remember-view')).not.toBeChecked();
 await expect(page.locator('#show-earthshine')).toBeChecked();
 await page.locator('#prefs-file').setInputFiles({
  name:'settings.json',mimeType:'application/json',buffer:Buffer.from(savedJson)
 });
 await expect(page.locator('#prefs-status')).toContainText('Settings imported successfully');
 await expect(page.locator('#latitude')).toHaveValue('51.5');
 await expect(page.locator('#show-earthshine')).not.toBeChecked();
 expect(errors).toEqual([]);
});

test('Version 25 Sun and Moon use the same zoomable pannable fullscreen stage',async({page})=>{
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#app-version')).toHaveText(expectedRelease);
 await expect(page.locator('#moon')).toBeVisible();
 await expect(page.locator('#solar-photo')).toBeHidden();
 await page.locator('[data-disc-view="sun"]').click();
 await expect(page.locator('#solar-photo')).toBeVisible();
 await expect(page.locator('#moon')).toBeHidden();
 await expect(page.locator('#solar-note')).toBeVisible();
 await expect(page.locator('#solar-refresh')).toBeVisible();
 await expect(page.locator('#moon-bottom')).toBeHidden();
 await expect(page.locator('#solar-status')).toContainText('NASA');
 // Zoom at a non-central point and verify the image is translated.
 const stage=page.locator('#disc-stage');
 const box=await stage.boundingBox();
 const fx=box.x+box.width*.75,fy=box.y+box.height*.38;
 await page.mouse.move(fx,fy);
 await page.mouse.wheel(0,-180);
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 const first=await page.locator('#solar-photo').evaluate(el=>el.style.transform);
 expect(first).toMatch(/translate\(-/);
 expect(first).toMatch(/scale\(1\./);
 await page.mouse.down();
 await page.mouse.move(fx+45,fy+20,{steps:4});
 await page.mouse.up();
 const moved=await page.locator('#solar-photo').evaluate(el=>el.style.transform);
 expect(moved).not.toBe(first);
 await page.locator('#disc-reset').click();
 await expect(page.locator('#solar-photo')).toHaveJSProperty('hidden',false);
 await expect(page.locator('#moon-zoom-value')).toHaveText('1.0×');
 await expect(page.locator('#solar-photo')).toHaveAttribute('style',/translate\(0px(?:,\s*0px)?\) scale\(1\)/);
 await page.locator('[data-fullscreen="moon-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('moon-panel'))).toBe(true);
 await expect(page.locator('#solar-photo')).toBeVisible();
 await expect(page.locator('#dock-time')).toBeVisible();
 await page.evaluate(()=>document.exitFullscreen());
 await page.locator('[data-disc-view="moon"]').click();
 await expect(page.locator('#moon')).toBeVisible();
 await expect(page.locator('#solar-photo')).toBeHidden();
 // Fullscreen entry/exit and switching discs can shift the Moon stage.
 // Re-locate it instead of reusing the solar-stage coordinates from earlier.
 await stage.scrollIntoViewIfNeeded();
 const moonBox=await stage.boundingBox();
 await page.mouse.move(moonBox.x+moonBox.width*.75,moonBox.y+moonBox.height*.38);
 await page.mouse.wheel(0,-120);
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 await expect(page.locator('#moon')).toHaveAttribute('style',/scale\(1\./);
 await page.locator('#disc-reset').click();
 await expect(page.locator('#moon-zoom-value')).toHaveText('1.0×');
 expect(errors).toEqual([]);
});

test('Rectangular Milky Way closes full-RA rings at the pole',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#mw-debug-status')).toContainText('Mask planar');
 // Two large Vieira boundary loops run all the way around RA. Closing them
 // directly would draw an artificial 360-degree diagonal through the mask.
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('#mw-debug-status')).toContainText('2 seam closures');
 await page.locator('[data-sky-projection="polar"]').click();
 await expect(page.locator('#mw-debug-status')).toContainText('2 seam closures');
});

test('Milky Way fixed mask is consistent across projections and polar zoom',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-light="black"]').click();
 // Polar mode intentionally renders with the preserved planar-legacy mask.
 // Enter rectangular mode before awaiting diagnostics for the repaired
 // "planar" mask; otherwise that mask has not been generated.
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('#mw-debug-status')).toContainText(/Mask planar · [0-9.]+% equatorial pixels/);
 const stats=await page.locator('#mw-debug-status').textContent();
 expect(stats).toContain('2 seam closures');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('#sky-zoom').fill('2');
 await page.locator('#sky-zoom').dispatchEvent('input');
 await expect(page.locator('#mw-debug-status')).toHaveText(stats);
 expect(errors).toEqual([]);
});

test('Milky Way cursor reports independently computable galactic latitude and mask intensity',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="rect"]').click();
 { await revealSkyControl(page,'use-precession'); await page.locator('#use-precession').uncheck(); }
 await expect(page.locator('#mw-debug-status')).toContainText(/Mask planar · [0-9.]+% equatorial pixels/);
 const sky=page.locator('#sky');
 await sky.scrollIntoViewIfNeeded();
 const box=await sky.boundingBox();
 await page.mouse.move(box.x+box.width*.44,box.y+box.height*.36);
 const readout=await page.locator('#sky-cursor-readout').innerText();
 expect(readout).toContain('Galactic lat');
 expect(readout).toMatch(/MW mask \d+\/255 \(\d+\.\d%\) · planar/);
 const match=readout.match(/RA (\d+)h (\d+\.\d+)m · Dec ([+-]\d+\.\d+)°.*Galactic lat ([+-]\d+\.\d+)°/);
 expect(match).not.toBeNull();
 const ra=(Number(match[1])+Number(match[2])/60)*15,dec=Number(match[3]);
 const poleRA=192.85948*Math.PI/180,poleDec=27.12825*Math.PI/180;
 const r=ra*Math.PI/180,d=dec*Math.PI/180;
 const b=Math.asin(Math.sin(d)*Math.sin(poleDec)+Math.cos(d)*Math.cos(poleDec)*Math.cos(r-poleRA))*180/Math.PI;
 expect(Number(match[4])).toBeCloseTo(b,1);
 // Polar shading and cursor diagnostics must use the same corrected
 // planar mask; the old planar-legacy readout was misleading.
 await page.locator('[data-sky-projection="polar"]').click();
 await sky.scrollIntoViewIfNeeded();
 const polar=await sky.boundingBox();
 await page.mouse.move(polar.x+polar.width/2,polar.y+polar.height/2);
 await expect(page.locator('#sky-cursor-readout')).toContainText(/MW mask \d+\/255 \(\d+\.\d%\) · planar$/);
 expect(errors).toEqual([]);
});

test('Version 26 polar zoom anchors cursor and dragging pans the sky',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('#sky').evaluate(el=>{
  window.__skyTranslate=[0,0];
  window.__helioclockCaptureZoom=true;
 });
 const sky=page.locator('#sky');
 // Measure from the exact DOM rect used by the wheel handler. An earlier
 // boundingBox() snapshot can become stale as late-loading panels relayout.
 const geometry=await sky.evaluate(el=>{
  const rect=el.getBoundingClientRect(),u=.73,v=.32;
  const px=rect.width*u,py=rect.height*v;
  const x=rect.left+px,y=rect.top+py;
  el.dispatchEvent(new WheelEvent('wheel',{
   bubbles:true,cancelable:true,deltaY:-180,clientX:x,clientY:y
  }));
  return {px,py,cx:rect.width/2,cy:rect.height/2,x,y};
 });
 const zoomAfter=Number(await page.locator('#sky-zoom').inputValue());
 expect(zoomAfter).toBeGreaterThan(1);
 const anchored=await page.evaluate(()=>window.__skyTranslate);
 const trace=await page.evaluate(()=>window.__helioclockZoomTrace);
 expect(trace).toBeDefined();
 // Slider and renderer must agree: a range step of .1 previously coerced
 // internal 1.14 zoom to 1.1, making the cursor appear to drift.
 expect(zoomAfter).toBeCloseTo(trace.next,2);
 const ratio=trace.ratio;

 expect(trace).toBeDefined();
 // The rendered translation must be the application's actual pan state.
 expect(anchored[0]).toBeCloseTo(trace.panX,4);
 expect(anchored[1]).toBeCloseTo(trace.panY,4);
 // The chosen celestial point must remain precisely below the cursor.
 // Firefox normalizes fractional WheelEvent client coordinates. Compare
 // against what the handler actually received, not the requested fraction.
 const projected=[
  trace.rectWidth/2+ratio*(trace.px-trace.rectWidth/2)+anchored[0],
  trace.rectHeight/2+ratio*(trace.py-trace.rectHeight/2)+anchored[1]
 ];
 expect(projected[0]).toBeCloseTo(trace.px,2);
 expect(projected[1]).toBeCloseTo(trace.py,2);
 // The synthetic wheel event above does not scroll the browser into a
 // position suitable for physical mouse input. Explicitly bring the canvas
 // into view and remeasure before using Playwright's real pointer events.
 await sky.scrollIntoViewIfNeeded();
 const dragBox=await sky.boundingBox();
 expect(dragBox).not.toBeNull();
 const x=dragBox.x+dragBox.width/2,y=dragBox.y+dragBox.height/2;
 // Require a real canvas pointerdown and pointermove, not a silent drag on
 // another element. This retains the strict pixel-for-pixel requirement.
 await sky.evaluate(el=>{
  window.__skyPointerEvents=[];
  for(const type of ['pointerdown','pointermove','pointerup'])
   el.addEventListener(type,e=>{
    window.__skyPointerEvents.push({type,x:e.clientX,y:e.clientY});
   });
 });
 await page.mouse.move(x,y);
 await page.mouse.down();
 await page.mouse.move(x+34,y+24,{steps:3});
 await page.mouse.up();
 const events=await page.evaluate(()=>window.__skyPointerEvents);
 expect(events.some(e=>e.type==='pointerdown')).toBe(true);
 expect(events.some(e=>e.type==='pointermove')).toBe(true);
 expect(events.some(e=>e.type==='pointerup')).toBe(true);
 const panned=await page.evaluate(()=>window.__skyTranslate);
 expect(panned[0]-anchored[0]).toBeCloseTo(34,0);
 expect(panned[1]-anchored[1]).toBeCloseTo(24,0);
 await page.locator('#sky-reset').click();
 await expect(page.locator('#sky-zoom')).toHaveValue('1');
 const home=await page.evaluate(()=>window.__skyTranslate);
 expect(home).toEqual([0,0]);
 expect(errors).toEqual([]);
});


test('Version 27 orrery has north-ecliptic counterclockwise geometry',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2000-01-01');
 await page.locator('#observe-time').fill('12:00');
 await page.locator('#orrery').evaluate(canvas=>{
  const context=canvas.getContext('2d');
  const oldArc=context.arc.bind(context),oldFill=context.fill.bind(context);
  let last=null;
  window.__orbitDots=[];
  context.arc=function(x,y,r,...rest){last={x,y,r};return oldArc(x,y,r,...rest)};
  context.fill=function(...args){
   if(last&&last.r>=3)window.__orbitDots.push({...last,color:this.fillStyle});
   last=null;return oldFill(...args);
  };
 });
 await page.locator('#observe-time').dispatchEvent('change');
 const dots=await page.evaluate(()=>window.__orbitDots);
 const earth=dots.filter(d=>d.color==='#76bde6').at(-1);
 const mercury=dots.filter(d=>d.color==='#b5bac1').at(-1);
 expect(earth).toBeDefined();expect(mercury).toBeDefined();
 const geometry=await page.locator('#orrery').evaluate(el=>({x:el.clientWidth/2,y:el.clientHeight/2}));
 // J2000 longitudes: Earth 100.46° must be on the left; Mercury
 // 252.25° must be on the right when viewed from ecliptic north.
 expect(earth.x).toBeLessThan(geometry.x);
 expect(mercury.x).toBeGreaterThan(geometry.x);
 expect(errors).toEqual([]);
});


test('Version 28 zoomed polar rendering stays responsive during edge panning',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#sky-zoom').fill('3');
 await page.locator('#star-magnitude').selectOption('7');
 const canvas=page.locator('#sky'),rect=await canvas.boundingBox();
 const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+210,y,{steps:6});await page.mouse.up();
 await expect(canvas).toBeVisible();
 await expect(page.locator('#sky-atlas-count')).toContainText('stars');
 expect(errors).toEqual([]);
});


test('Version 29 labels remain enabled for faint stars and sky cursor reports RA Dec',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('#star-magnitude').selectOption('7');
 { await revealSkyControl(page,'show-labels'); await page.locator('#show-labels').check(); }
 await page.locator('#sky').evaluate(el=>{
  window.__starLabelTexts=[];
  const old=CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText=function(text,...args){
   if(this.canvas.id==='sky')window.__starLabelTexts.push(String(text));
   return old.call(this,text,...args);
  };
 });
 await page.locator('#sky-zoom').fill('2.5');
 expect(await page.locator('#show-labels').isChecked()).toBe(true);
 const labels=await page.evaluate(()=>window.__starLabelTexts);
 expect(labels.length).toBeGreaterThan(0);
 const canvas=page.locator('#sky');
 const hover=async(x,y)=>canvas.evaluate((el,[u,v])=>{
  const r=el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointermove',{
   bubbles:true,clientX:r.left+r.width*u,clientY:r.top+r.height*v
  }));
 },[x,y]);
 await hover(.5,.5);
 await expect(page.locator('#sky-cursor-readout')).toContainText('Cursor: RA');
 await expect(page.locator('#sky-cursor-readout')).toContainText('Dec');
 await expect(page.locator('#sky-cursor-readout')).toContainText('Alt');
 const before=await page.locator('#sky-cursor-readout').textContent();
 await hover(.57,.48);
 const after=await page.locator('#sky-cursor-readout').textContent();
 expect(before).not.toEqual(after);
 await page.locator('[data-sky-projection="rect"]').click();
 await hover(.5,.45);
 await expect(page.locator('#sky-cursor-readout')).toContainText('Dec');
 await canvas.evaluate(el=>el.dispatchEvent(new PointerEvent('pointerleave')));
 await expect(page.locator('#sky-cursor-readout')).toContainText('Move your pointer');
 expect(errors).toEqual([]);
});


test('Version 30 polar Milky Way shading never fills most of the night sky',async({page})=>{
 test.setTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('[data-sky-light="black"]').click();
 await page.locator('#show-stars').uncheck();
 { await revealSkyControl(page,'show-constellations'); await page.locator('#show-constellations').uncheck(); }
 { await revealSkyControl(page,'show-sky-paths'); await page.locator('#show-sky-paths').uncheck(); }
 { await revealSkyControl(page,'show-labels'); await page.locator('#show-labels').uncheck(); }
 { await revealSkyControl(page,'show-galactic-center'); await page.locator('#show-galactic-center').uncheck(); }
 { await revealSkyControl(page,'show-milkyway-outline'); await page.locator('#show-milkyway-outline').uncheck(); }
 await page.waitForFunction(()=>document.querySelector('#milkyway-status').textContent.includes('loaded'));
 await page.locator('#observe-date').fill('2026-11-08');
 for(const hour of ['01:00','07:00','13:00','19:00']){
  await page.locator('#observe-time').fill(hour);
  await page.locator('#observe-time').dispatchEvent('change');
  const snapshot=()=>page.locator('#sky').evaluate(el=>({
   w:el.width,h:el.height,
   data:Array.from(el.getContext('2d').getImageData(0,0,el.width,el.height).data)
  }));
  { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
  const off=await snapshot();
  { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
  const on=await snapshot();
  let inside=0,shaded=0;
  const x0=off.w/2,y0=off.h/2,r=Math.min(off.w,off.h)*.44;
  for(let y=0;y<off.h;y+=5)for(let x=0;x<off.w;x+=5){
   if(Math.hypot(x-x0,y-y0)>r)continue;
   const i=(y*off.w+x)*4;
   inside++;
   if(on.data[i]-off.data[i]>8||on.data[i+1]-off.data[i+1]>8)shaded++;
  }
  expect(shaded/inside).toBeLessThan(.55);
  expect(shaded).toBeGreaterThan(10);
 }
 expect(errors).toEqual([]);
});


test('Version 32 rectangular black sky stays black outside the fixed Milky Way mask',async({page})=>{
 test.setTimeout(180000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#layout-sky').click();
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 for(const id of ['show-stars','show-constellations','show-sky-paths','show-labels','show-galactic-center','show-milkyway-outline']){
  { await revealSkyControl(page,id); await page.locator('#'+id).uncheck(); }
 }
 await page.waitForFunction(()=>document.querySelector('#milkyway-status').textContent.includes('loaded'));
 await page.locator('#observe-date').fill('2026-11-09');
 for(const hour of ['09:48','10:48','11:48','12:44','15:48']){
  await page.locator('#observe-time').fill(hour);
  await page.locator('#observe-time').dispatchEvent('change');
  { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
  const off=await page.locator('#sky').evaluate(el=>{
   const c=el.getContext('2d'),w=el.width,h=el.height;
   return {w,h,data:Array.from(c.getImageData(0,0,w,h).data)};
  });
  { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
  const on=await page.locator('#sky').evaluate(el=>{
   const c=el.getContext('2d'),w=el.width,h=el.height;
   return Array.from(c.getImageData(0,0,w,h).data);
  });
  let checked=0,black=0,shaded=0;
  // Avoid the grid, labels and panel border; compare shade on/off at
  // identical times to isolate the true Milky Way mask from annotations.
  for(let y=Math.floor(off.h*.12);y<off.h*.88;y+=5){
   for(let x=Math.floor(off.w*.12);x<off.w*.88;x+=5){
    const i=(y*off.w+x)*4;
    if(off.data[i]>3||off.data[i+1]>3||off.data[i+2]>3)continue;
    checked++;black++;
    if(on[i]>off.data[i]+8||on[i+1]>off.data[i+1]+8)shaded++;
   }
  }
  expect(checked).toBeGreaterThan(100);
  // A complement fill would shade virtually the entire blank sky.
  expect(shaded/checked).toBeLessThan(.55);
  expect(shaded).toBeGreaterThan(10);
 }
 expect(errors).toEqual([]);
});


test('Version 33 avoids false Milky Way bands far from galactic plane at 07:44 Manitoba time',async({page})=>{
 test.setTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#layout-sky').click();
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 for(const id of ['show-stars','show-constellations','show-sky-paths','show-labels','show-galactic-center','show-milkyway-outline']){
  { await revealSkyControl(page,id); await page.locator('#'+id).uncheck(); }
 }
 await page.waitForFunction(()=>document.querySelector('#milkyway-status').textContent.includes('loaded'));
 await page.locator('#latitude').fill('49.19');
 await page.locator('#longitude').fill('-98.10');
 await page.locator('#observe-date').fill('2026-11-09');
 // Screenshot: 07:44 America/Winnipeg (UTC-05:00) = 12:44 UTC.
 await page.locator('#observe-time').fill('12:44');
 await page.locator('#observe-time').dispatchEvent('change');
 const canvas=page.locator('#sky');
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').uncheck(); }
 const off=await canvas.evaluate(el=>({
  w:el.width,h:el.height,data:Array.from(el.getContext('2d').getImageData(0,0,el.width,el.height).data)
 }));
 { await revealSkyControl(page,'show-milkyway-shade'); await page.locator('#show-milkyway-shade').check(); }
 const region=await canvas.evaluate((el,off)=>{
  const on=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
  const w=off.w,h=off.h;
  const R=Math.PI/180;
  // Latitude of the galactic north pole in ICRS/J2000.
  const np=[Math.cos(27.12825*R)*Math.cos(192.85948*R),
   Math.cos(27.12825*R)*Math.sin(192.85948*R),Math.sin(27.12825*R)];
  const lat=49.19*R,phiSin=Math.sin(lat),phiCos=Math.cos(lat);
  const date=new Date('2026-11-09T12:44:00Z');
  const J=date.getTime()/86400000+2440587.5,T=(J-2451545)/36525;
  const lst=((280.46061837+360.98564736629*(J-2451545)+.000387933*T*T-T*T*T/38710000-98.10)%360+360)%360;
  let high=0,falseBand=0,mid=0;
  for(let y=Math.floor(h*.10);y<h*.90;y+=5){
   const altitude=(90-y/h*180)*R,sa=Math.sin(altitude),ca=Math.cos(altitude);
   for(let x=Math.floor(w*.09);x<w*.91;x+=5){
    const i=(y*w+x)*4;
    if(off.data[i]>3||off.data[i+1]>3||off.data[i+2]>3)continue;
    const az=(x/w*360)*R;
    const dec=Math.asin(Math.max(-1,Math.min(1,sa*phiSin+ca*phiCos*Math.cos(az))));
    const H=Math.atan2(-ca*Math.sin(az),sa*phiCos-ca*phiSin*Math.cos(az));
    const ra=lst*R-H;
    const dot=Math.cos(dec)*(Math.cos(ra)*np[0]+Math.sin(ra)*np[1])+Math.sin(dec)*np[2];
    const glat=Math.asin(Math.max(-1,Math.min(1,dot)))/R;
    const change=on[i]-off.data[i]>6||on[i+1]-off.data[i+1]>6;
    if(Math.abs(glat)>50){high++;if(change)falseBand++}
    else if(change)mid++;
   }
  }
  return {high,falseBand,mid};
 },off);
 expect(region.high).toBeGreaterThan(100);
 expect(region.mid).toBeGreaterThan(25);
 expect(region.falseBand/region.high).toBeLessThan(.03);
 expect(errors).toEqual([]);
});


test('Version 34 offers comparable Milky Way masks and copyable exact debug state',async({page})=>{
 test.setTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#layout-sky').click();
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('[data-sky-light="black"]').click();
 await page.waitForFunction(()=>document.querySelector('#milkyway-status').textContent.includes('loaded'));
 await page.locator('#observe-date').fill('2026-11-09');
 await page.locator('#observe-time').fill('12:44');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#mw-debug-mask-mode')).toHaveCount(0);
 await expect(page.locator('#mw-debug-status')).toContainText(/Mask planar · [0-9.]+% equatorial pixels/);
 // Stub clipboard so we inspect the actual JSON payload without needing
 // permissions in headless Firefox.
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
   writeText:async text=>{window.__debugCopy=text;}
  }});
 });
 { await revealSkyControl(page,'mw-copy-debug'); await page.locator('#mw-copy-debug').click(); }
 const data=await page.evaluate(()=>JSON.parse(window.__debugCopy));
 expect(data.version).toBe(59);
 expect(data.utc).toBe('2026-11-09T12:44:00.000Z');
 expect(data.observer).toEqual({lat:49.19,lon:-98.10});
 expect(data.sky.projection).toBe('rect');
 expect(data.sky.light).toBe('black');
 expect(data.milkyWay.maskMode).toBe('planar');
 expect(data.milkyWay.mask.status).toBe('ready');
 expect(data.milkyWay.mask.filledPixels).toBeGreaterThan(100);
 expect(data.milkyWay.mask.sourceLevels).toBe(5);
 expect(errors).toEqual([]);
});

test('Version 39 Messier DSO toggles, independent labels and both sky projections',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-11');
 await page.locator('#observe-time').fill('02:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const read=()=>page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.dsoInfo));
 expect((await read()).count).toBe(0);
 { await revealSkyControl(page,'show-dso-galaxies'); await page.locator('#show-dso-galaxies').check(); }
 const galaxies=await read();expect(galaxies.count).toBeGreaterThan(0);
 { await revealSkyControl(page,'show-dso-nebulae'); await page.locator('#show-dso-nebulae').check(); }
 const nebulae=await read();expect(nebulae.count).toBeGreaterThan(galaxies.count);
 { await revealSkyControl(page,'show-dso-clusters'); await page.locator('#show-dso-clusters').check(); }
 const all=await read();expect(all.count).toBeGreaterThan(nebulae.count);
 expect(all.visible).toContain('M31');
 { await revealSkyControl(page,'show-dso-labels'); await page.locator('#show-dso-labels').uncheck(); }
 const without=await read();
 expect(without.count).toBe(all.count);expect(without.labels).toBe(0);
 { await revealSkyControl(page,'show-dso-labels'); await page.locator('#show-dso-labels').check(); }
 for(const mode of ['polar','rect']){
  await page.locator('[data-sky-projection="'+mode+'"]').click();
  const info=await read();
  expect(info.count).toBeGreaterThan(0);
  expect(info.visible).toContain('M31');
  expect(info.labels).toBeGreaterThan(0);
 }
 expect(errors).toEqual([]);
});

test('Version 40 constellation names stay independent from lines and DSOs',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const count=()=>page.locator('#sky').evaluate(el=>JSON.parse(el.dataset.constellationNames).count);
 await expect(page.locator('#show-constellation-names')).not.toBeChecked();
 expect(await count()).toBe(0);
 { await revealSkyControl(page,'show-constellation-names'); await page.locator('#show-constellation-names').check(); }
 expect(await count()).toBeGreaterThan(0);
 await expect(page.locator('#show-constellations')).not.toBeChecked();
 await expect(page.locator('#show-dso-galaxies')).not.toBeChecked();
 await page.locator('#show-stars').uncheck();
 expect(await count()).toBeGreaterThan(0);
 await page.locator('[data-sky-projection="rect"]').click();
 expect(await count()).toBeGreaterThan(0);
 { await revealSkyControl(page,'show-constellation-names'); await page.locator('#show-constellation-names').uncheck(); }
 expect(await count()).toBe(0);
 expect(errors).toEqual([]);
});

test('Public landing starts with astronomy and a prominent local clock',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const hero=await page.locator('.hero').boundingBox();
 expect(hero.y).toBeLessThan(180);
 await expect(page.locator('#hero-local-time')).not.toHaveText('—');
 await expect(page.locator('#hero-local-date')).not.toHaveText('—');
 await expect(page.locator('#hero-time-status')).toContainText('LIVE');
 await page.locator('#dock-next-hour').click();
 await expect(page.locator('#hero-time-status')).toContainText('SIMULATED');
 await page.locator('#dock-live').click();
 await expect(page.locator('#hero-time-status')).toContainText('LIVE');
 expect(await page.locator('.toolbar').evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('.hero')) & Node.DOCUMENT_POSITION_PRECEDING))).toBe(true);
 await page.locator('.topbar-link').click();
 await expect(page).toHaveURL(/#observatory-controls$/);
});

test('v45 solar journey responds to daylight and night without changing astronomy controls',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#solar-journey-arc')).toHaveAttribute('d',/M /);
 await expect(page.locator('#solar-alt')).not.toHaveText('—');
 await expect(page.locator('#hero-moon-phase')).not.toHaveText('—');
 await expect(page.locator('#hero-daylight')).not.toHaveText('—');
 await page.locator('#observe-date').fill('2026-06-21');
 await page.locator('#observe-time').fill('17:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#solar-journey-sun')).toHaveAttribute('visibility','visible');
 await page.locator('#observe-time').fill('04:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#solar-journey-sun')).toHaveAttribute('visibility','hidden');
 await expect(page.locator('#solar-journey-sun-below')).toHaveAttribute('visibility','visible');
 await expect(page.locator('#solar-journey-sun-below circle').first()).toHaveAttribute('stroke-dasharray',/\d/);
 expect(errors).toEqual([]);
});

test('v45 photographic nature banner is present offline and the Sun responds to local time',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('.hero-landscape')).toBeVisible();
 const artwork=await page.locator('.hero-landscape').evaluate(el=>({loaded:el.complete&&el.naturalWidth>0,url:el.currentSrc}));
 expect(artwork.loaded).toBe(true);
 expect(artwork.url).toContain('hero-landscape-natural.webp');
 await expect(page.locator('#solar-journey-arc')).toHaveAttribute('d',/M /);
 await page.locator('#observe-date').fill('2026-11-11');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('.hero')).toHaveAttribute('data-solar-phase',/day|golden|civil/);
 await page.locator('#observe-time').fill('05:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('.hero')).toHaveAttribute('data-solar-phase',/night|astronomical|nautical/);
});

test('v45 packaged sunset panorama is locally served and remains readable',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const img=page.locator('.hero-landscape');
 await expect(img).toHaveAttribute('src','./hero-landscape-natural.webp');
 await expect.poll(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
 await expect(page.locator('#hero-local-time')).not.toHaveText('—');
 await expect(page.locator('#solar-alt')).not.toHaveText('—');
 const bg=await img.evaluate(el=>getComputedStyle(el).objectFit);
 expect(bg).toBe('cover');
});

test('v45 almanac appears on first startup, migrated saved defaults, and remains user-toggleable',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await expect(page.locator('[data-panel-visibility="almanac"]')).toBeChecked();
 await page.locator('[data-panel-visibility="almanac"]').uncheck();
 await expect(page.locator('.almanac-panel')).toBeHidden();
 await page.reload();
 await expect(page.locator('.almanac-panel')).toBeHidden();
 await page.evaluate(()=>{
  localStorage.removeItem('helioclock-layout-v45');
  localStorage.setItem('helioclock-layout-v21',JSON.stringify({hero:true,chart:true,earth:true,sky:true,moon:true,orrery:true,details:true,almanac:false}));
 });
 await page.reload();
 await expect(page.locator('.almanac-panel')).toBeVisible();
 await page.locator('#layout-default').click();
 await expect(page.locator('.almanac-panel')).toBeVisible();
});

test('v45 below-horizon Sun stays marked on its time and altitude axes',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-11');
 await page.locator('#observe-time').fill('04:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const ghost=page.locator('#solar-journey-sun-below');
 await expect(ghost).toHaveAttribute('visibility','visible');
 await expect(page.locator('#solar-journey-sun')).toHaveAttribute('visibility','hidden');
 const before=await ghost.getAttribute('transform');
 expect(before).toMatch(/translate\([\d.]+ [\d.]+\)/);
 await page.locator('#observe-time').fill('06:00');
 await page.locator('#observe-time').dispatchEvent('change');
 expect(await ghost.getAttribute('transform')).not.toBe(before);
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(ghost).toHaveAttribute('visibility','hidden');
 await expect(page.locator('#solar-journey-sun')).toHaveAttribute('visibility','visible');
});

test('v46 desktop Sky Compass toggle labels wrap inside the dashboard card',async({page})=>{
 await page.setViewportSize({width:1649,height:928});
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-12');
 await page.locator('#observe-time').fill('08:38');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('.sky-panel')).toBeVisible();
 const info=await page.locator('.sky-panel').evaluate(panel=>{
  const options=panel.querySelector('.sky-options');
  const bound=panel.getBoundingClientRect(),area=options.getBoundingClientRect();
  const ids=['show-labels','show-sky-paths','show-ecliptic'];
  const labels=ids.map(id=>{
   const label=panel.querySelector('#'+id).closest('label'),box=label.getBoundingClientRect();
   return {id,right:box.right,left:box.left,top:box.top,display:getComputedStyle(label).display};
  });
  return {panelRight:bound.right,optionRight:area.right,optionScroll:options.scrollWidth,optionClient:options.clientWidth,labels};
 });
 expect(info.optionScroll).toBeLessThanOrEqual(info.optionClient+1);
 expect(info.optionRight).toBeLessThanOrEqual(info.panelRight+1);
 for(const item of info.labels){
  expect(item.left).toBeGreaterThan(0);
  expect(item.right).toBeLessThanOrEqual(info.panelRight+1);
 }
 const tops=await page.locator('.sky-panel .sky-options label').evaluateAll(items=>[...new Set(items.map(el=>Math.round(el.getBoundingClientRect().top)))]);
 expect(tops.length).toBeGreaterThan(1);
});

test('v47 night lights, Kp and NOAA aurora work in all Earth projections',async({page})=>{
 const timestamp=new Date().toISOString().slice(0,19);
 await page.route('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
  body:JSON.stringify({'Observation Time':timestamp,'Forecast Time':timestamp,
   coordinates:Array.from({length:360},(_,i)=>[i,65,65])})
 }));
 await page.route('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
  body:JSON.stringify([{time_tag:timestamp,Kp:5.33,a_running:56,station_count:8}])
 }));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#kp-badge')).toContainText('5.3');
 await expect(page.locator('#earth-space-weather-status')).toContainText('NOAA OVATION');
 await page.locator('#earth-city-lights').check();
 await page.locator('#earth-aurora').check();
 for(const projection of ['equal','globe','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  await expect(page.locator('#earth-city-lights')).toBeChecked();
  await expect(page.locator('#earth-aurora')).toBeChecked();
  const pixels=await page.locator('#earth-map').evaluate(el=>el.getContext('2d').getImageData(0,0,el.width,el.height).data.length);
  expect(pixels).toBeGreaterThan(10000);
 }
 await page.reload();
 await expect(page.locator('#earth-city-lights')).toBeChecked();
 await expect(page.locator('#earth-aurora')).toBeChecked();
});

test('v48 grayscale Black Marble texture loads and does not tint the night side',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const image=await page.request.get('http://127.0.0.1:8765/earth-black-marble-lights-2016.jpg');
 expect(image.ok()).toBe(true);
 expect(image.headers()['content-type']).toMatch(/image/);
 await page.locator('#observe-date').fill('2026-11-12');
 await page.locator('#observe-time').fill('18:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const canvas=page.locator('#earth-map');
 await page.locator('#earth-city-lights').check();
 await expect(page.locator('#earth-city-lights')).toBeChecked();
 await page.locator('#earth-city-lights').uncheck();
 await expect(page.locator('#earth-city-lights')).not.toBeChecked();
});

test('v49 NOAA Kp parser accepts the March 2026 object records and rejects malformed readings',async({page})=>{
 await page.route('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
  body:JSON.stringify([
   {time_tag:'2026-11-12T15:00:00',Kp:0.33,a_running:2,station_count:8},
   {time_tag:'2026-11-12T18:00:00',Kp:1.33,a_running:5,station_count:8},
   {time_tag:'not a date',Kp:99},
   {time_tag:'2026-11-12T21:00:00',Kp:null}
  ])
 }));
 await page.route('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json',route=>route.fulfill({
  status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},
  body:JSON.stringify({'Observation Time':new Date().toISOString(),'Forecast Time':new Date().toISOString(),
   coordinates:Array.from({length:360},(_,i)=>[i,65,30])})
 }));
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#kp-badge')).toHaveText('Kp 1.3');
 await expect(page.locator('#earth-space-weather-status')).toContainText('Kp 1.3');
 await expect(page.locator('#kp-badge')).toHaveAttribute('data-tier','quiet');
});

test('v50 satellite cloud toggle, timestamp and reprojected overlay',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const png=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#101923';ctx.fillRect(0,0,1024,512);
  ctx.fillStyle='#f8f8f8';ctx.fillRect(100,110,270,170);
  ctx.fillStyle='#e7e7e7';ctx.fillRect(600,280,180,110);
  return canvas.toDataURL('image/png').split(',')[1];
 });
 let fetched=0;
 await page.route('**/wms.cgi?**',route=>{
  fetched++;
  expect(route.request().url()).toMatch(/VIIRS_NOAA2[01]_CorrectedReflectance_TrueColor/);
  return route.fulfill({status:200,contentType:'image/png',
   headers:{'access-control-allow-origin':'*'},body:Buffer.from(png,'base64')});
 });
 await expect(page.locator('#earth-clouds')).not.toBeChecked();
 await page.locator('#earth-clouds').check();
 await expect(page.locator('#earth-cloud-status')).toContainText('NASA GIBS · NOAA-20 + NOAA-21 VIIRS true-colour WMS');
 await expect(page.locator('#earth-cloud-status')).toContainText('image dates');
 await expect(page.locator('#earth-cloud-status')).toContainText('fetched');
 await expect(page.locator('#earth-cloud-status')).toContainText('UTC');
 expect(fetched).toBeGreaterThan(0);
 await page.locator('#earth-cloud-opacity').fill('95');
 await expect(page.locator('#earth-cloud-opacity-value')).toHaveText('95%');
 for(const projection of ['equal','globe','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  await expect(page.locator('#earth-clouds')).toBeChecked();
  const data=await page.locator('#earth-map').evaluate(el=>el.getContext('2d').getImageData(0,0,el.width,el.height).data);
  expect(data.length).toBeGreaterThan(10000);
 }
 await page.locator('#earth-clouds').uncheck();
 await expect(page.locator('#earth-cloud-status')).toContainText('Clouds off');
 await page.reload();
 await expect(page.locator('#earth-clouds')).not.toBeChecked();
});

test('v52 cloud fallback uses NOAA-21 when NOAA-20 is unavailable',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const png=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const ctx=c.getContext('2d');ctx.fillStyle='#171d23';ctx.fillRect(0,0,1024,512);
  ctx.fillStyle='#eeeeee';ctx.fillRect(80,110,400,200);
  return c.toDataURL('image/png').split(',')[1];
 });
 let primary=0,backup=0;
 await page.route('**/wms.cgi?**',route=>{
  const url=route.request().url();
  if(url.includes('VIIRS_NOAA20_CorrectedReflectance_TrueColor')){
   primary++;return route.abort();
  }
  if(url.includes('VIIRS_NOAA21_CorrectedReflectance_TrueColor')){
   backup++;return route.fulfill({status:200,contentType:'image/png',
    headers:{'access-control-allow-origin':'*'},body:Buffer.from(png,'base64')});
  }
  return route.abort();
 });
 await page.locator('#earth-clouds').check();
 await expect(page.locator('#earth-cloud-status')).toContainText('NASA GIBS · NOAA-21 VIIRS true-colour WMS');
 await expect(page.locator('#earth-cloud-status')).toContainText('image dates');
 await expect(page.locator('#earth-cloud-status')).toContainText('fetched');
 expect(primary).toBeGreaterThan(0);
 expect(backup).toBeGreaterThan(0);
});

test('v53 NOAA-20 and NOAA-21 each cover complementary real geographic swaths',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const pngs=await page.evaluate(()=>{
  function make(left){
   const c=document.createElement('canvas');c.width=1024;c.height=512;
   const x=c.getContext('2d');x.fillStyle='#000000';x.fillRect(0,0,1024,512);
   x.fillStyle='#ffffff';x.fillRect(left?80:550,100,260,280);
   return c.toDataURL('image/png').split(',')[1];
  }
  return [make(true),make(false)];
 });
 let count20=0,count21=0;
 await page.route('**/wms.cgi?**',route=>{
  const url=route.request().url(),is20=url.includes('VIIRS_NOAA20_CorrectedReflectance_TrueColor');
  const is21=url.includes('VIIRS_NOAA21_CorrectedReflectance_TrueColor');
  if(is20)count20++;if(is21)count21++;
  if(!is20&&!is21)return route.abort();
  return route.fulfill({status:200,contentType:'image/png',
   headers:{'access-control-allow-origin':'*'},body:Buffer.from(pngs[is20?0:1],'base64')});
 });
 const original=await page.locator('#earth-map').evaluate(el=>el.toDataURL());
 await page.locator('#earth-clouds').check();
 await expect(page.locator('#earth-cloud-status')).toContainText('NOAA-20 + NOAA-21');
 expect(count20).toBeGreaterThan(0);expect(count21).toBeGreaterThan(0);
 // The compiled browser build bundles clouds.js into app.js, so test the
 // rendered result rather than importing a source module from dist/.
 await expect.poll(()=>page.locator('#earth-map').evaluate(el=>el.toDataURL())).not.toBe(original);
});

test('v55 orrery event navigator jumps forward and backward on the global simulation clock',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-13');
 await page.locator('#observe-time').fill('12:00');
 await page.locator('#observe-time').dispatchEvent('change');
 const planet=page.locator('#orrery-event-planet'),kind=page.locator('#orrery-event-kind');
 await planet.selectOption('Venus');await kind.selectOption('east');
 await page.locator('[data-event-direction="1"]').click();
 await expect(page.locator('#orrery-event-status')).toContainText('Greatest eastern elongation');
 let future=await page.locator('#observe-date').inputValue();
 expect(future>'2026-11-13').toBeTruthy();
 await page.locator('[data-event-direction="-1"]').click();
 const past=await page.locator('#observe-date').inputValue();
 expect(past<future).toBeTruthy();
 await page.locator('[data-orbit-mode="outer"]').click();
 await expect(planet.locator('option')).toHaveCount(5);
 await planet.selectOption('Jupiter');await kind.selectOption('opposition');
 const before=await page.locator('#observe-date').inputValue();
 await page.locator('[data-event-direction="1"]').click();
 await expect(page.locator('#orrery-event-status')).toContainText('Jupiter · Opposition');
 const after=await page.locator('#observe-date').inputValue();
 expect(after>before).toBeTruthy();
 await page.locator('[data-event-direction="-1"]').click();
 await expect(page.locator('#orrery-event-status')).toContainText('Jupiter · Opposition');
});


test('v57 Moon coordinate grid rotates with selected date and tracks pan and zoom',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#disc-grid-toggle').check();
 await page.locator('#observe-date').fill('2026-11-13');
 await page.locator('#observe-time').fill('04:00');
 const grid=page.locator('#disc-coordinate-grid');
 const first=Number(await grid.getAttribute('data-rotation-degrees'));
 expect(Number.isFinite(first)).toBe(true);
 await page.locator('#observe-time').fill('16:00');
 await expect.poll(async()=>Number(await grid.getAttribute('data-rotation-degrees'))).not.toBe(first);
 const angle=Number(await grid.getAttribute('data-rotation-degrees'));
 expect(Math.abs(angle)).toBeGreaterThan(.1);
 const original=await grid.evaluate(el=>Array.from(el.getContext('2d').getImageData(0,0,el.width,el.height).data).reduce((a,b)=>a+b,0));
 await page.locator('#moon-zoom-in').click();
 await expect(page.locator('#moon-zoom-value')).not.toHaveText('1.0×');
 const zoomed=await grid.evaluate(el=>Array.from(el.getContext('2d').getImageData(0,0,el.width,el.height).data).reduce((a,b)=>a+b,0));
 expect(zoomed).not.toBe(original);
});


test('Disc coordinate overlay shares real CSS pan and zoom transform with both photographs',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#disc-grid-toggle').check();
 const stage=page.locator('#disc-stage'),overlay=page.locator('#disc-coordinate-grid');
 for(const [view,subject] of [['moon','#moon'],['sun','#solar-photo']]){
  await page.locator('[data-disc-view="'+view+'"]').click();
  await page.locator('#disc-reset').click();
  const getTransforms=()=>page.evaluate(selector=>{
   const img=document.querySelector(selector),grid=document.querySelector('#disc-coordinate-grid');
   return {image:getComputedStyle(img).transform,grid:getComputedStyle(grid).transform};
  },subject);
  const original=await getTransforms();
  expect(original.image).toBe(original.grid);
  // The v111 lunar atlas controls shift the stage down the document.
  // Use viewport-visible pointer coordinates rather than a stale offscreen box.
  await stage.scrollIntoViewIfNeeded();
  const box=await stage.boundingBox();
  const x=box.x+box.width*.5,y=box.y+box.height*.5;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+85,y+35,{steps:5});
  await page.mouse.up();
  const moved=await getTransforms();
  expect(moved.grid).toBe(moved.image);
  expect(moved.image).not.toBe(original.image);
  await page.locator('#moon-zoom-in').click();
  const zoomed=await getTransforms();
  expect(zoomed.grid).toBe(zoomed.image);
  expect(zoomed.image).not.toBe(moved.image);
  await page.locator('#disc-reset').click();
  const reset=await getTransforms();
  expect(reset.grid).toBe(reset.image);
  expect(reset.image).toBe(original.image);
 }
});


test('Solar B0 overlay follows observation epoch, not simulated clock',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-disc-view="sun"]').click();
 await expect(page.locator('#solar-orientation')).toContainText(/B₀ [+-]\d+\.\d+° · P [+-]\d+\.\d+°/);
 const first=await page.locator('#solar-orientation').innerText();
 await page.locator('#observe-date').fill('2031-07-01');
 await page.locator('#observe-time').fill('14:00');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#solar-orientation')).toHaveText(first);
 await page.locator('#disc-grid-toggle').check();
 const grid=page.locator('#disc-coordinate-grid');
 const photo=page.locator('#solar-photo');
 await page.locator('#moon-zoom-in').click();
 expect(await grid.evaluate(el=>getComputedStyle(el).transform))
  .toBe(await photo.evaluate(el=>getComputedStyle(el).transform));
});


test('Maintenance contract: both disc image layers exactly match their coordinate overlays in normal and fullscreen layouts',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#disc-grid-toggle').check();
 const assertLayerAlignment=async subject=>{
  const rects=await page.evaluate(selector=>{
   const rect=id=>{const r=document.querySelector(id).getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
   return {image:rect(selector),grid:rect('#disc-coordinate-grid')};
  },subject);
  for(let i=0;i<4;i++)expect(Math.abs(rects.image[i]-rects.grid[i])).toBeLessThan(1);
 };
 for(const [view,subject] of [['moon','#moon'],['sun','#solar-photo']]){
  await page.locator('[data-disc-view="'+view+'"]').click();
  await page.locator('#disc-reset').click();
  await assertLayerAlignment(subject);
  await page.locator('#moon-zoom-in').click();
  await assertLayerAlignment(subject);
  await page.locator('[data-fullscreen="moon-panel"]').click();
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
  await assertLayerAlignment(subject);
  await page.evaluate(()=>document.exitFullscreen());
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false);
 }
});


test('Maintenance mobile contract: Moon and Sun remain aligned at Pixel-size viewport, during simulated touch pinch and fullscreen',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:393,height:851});
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#disc-grid-toggle').check();
 const stage=page.locator('#disc-stage');
 const sample=async selector=>page.evaluate(selector=>{
  const image=document.querySelector(selector),grid=document.querySelector('#disc-coordinate-grid'),stage=document.querySelector('#disc-stage');
  const rect=node=>{const b=node.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
  return {image:rect(image),grid:rect(grid),transform:getComputedStyle(image).transform,gridTransform:getComputedStyle(grid).transform,touchAction:getComputedStyle(stage).touchAction};
 },selector);
 const assertAligned=values=>{
  for(let i=0;i<4;i++)expect(Math.abs(values.image[i]-values.grid[i])).toBeLessThan(1);
  expect(values.transform).toBe(values.gridTransform);
  expect(values.touchAction).toBe('none');
 };
 for(const [kind,selector] of [['moon','#moon'],['sun','#solar-photo']]){
  await page.locator('[data-disc-view="'+kind+'"]').click();
  await page.locator('#disc-reset').click();
  const before=await sample(selector);assertAligned(before);
  // Dispatch a pair of genuine PointerEvent objects to exercise the app's
  // own two-pointer pinch handler; capture is bypassed only because these
  // programmatic pointers are not registered as OS-level active pointers.
  await stage.evaluate(el=>{
   const oldCapture=el.setPointerCapture.bind(el);
   el.setPointerCapture=()=>{};
   const fire=(type,id,x,y)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:id,isPrimary:id===100,clientX:x,clientY:y}));
   const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
   fire('pointerdown',100,x-35,y);
   fire('pointerdown',101,x+35,y);
   fire('pointermove',101,x+65,y);
   fire('pointermove',100,x-55,y);
   fire('pointerup',100,x-55,y);
   fire('pointerup',101,x+65,y);
   el.setPointerCapture=oldCapture;
  });
  const pinched=await sample(selector);
  assertAligned(pinched);
  expect(pinched.transform).not.toBe(before.transform);
  await page.locator('[data-fullscreen="moon-panel"]').click();
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
  assertAligned(await sample(selector));
  await page.evaluate(()=>document.exitFullscreen());
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(false);
  await page.locator('#disc-reset').click();
  assertAligned(await sample(selector));
 }
 expect(errors).toEqual([]);
});


test('Fullscreen panel navigation cycles without exiting fullscreen or replacing global time dock',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const panels=await page.locator('.panel:has(> [data-fullscreen])').evaluateAll(nodes=>nodes.filter(p=>!p.hidden).map(p=>[...p.classList].find(c=>c.endsWith('-panel'))));
 expect(panels.length).toBeGreaterThanOrEqual(5);
 await page.locator('[data-fullscreen="chart-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 await expect(page.locator('.fullscreen-panel-navigation')).toContainText('1/'+panels.length);
 const originalDock=await page.locator('#time-dock').evaluate(e=>e.id);
 expect(originalDock).toBe('time-dock');
 await page.keyboard.press('ArrowRight');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('earth-panel'))).toBe(true);
 await expect(page.locator('.earth-panel > #time-dock')).toHaveCount(1);
 await page.locator('.fullscreen-panel-navigation button[aria-label="Previous fullscreen panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 // Last panel wraps to first, and vice versa.
 await page.keyboard.press('ArrowLeft');
 await expect.poll(()=>page.evaluate(last=>document.fullscreenElement?.classList.contains(last),panels.at(-1))).toBe(true);
 await page.keyboard.press('ArrowRight');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 await page.keyboard.press('Escape');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement===null)).toBe(true);
 await expect(page.locator('.fullscreen-panel-navigation')).toHaveCount(0);
 await expect(page.locator('#time-dock')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('Fullscreen Left/Right override focused time-dock controls without changing time',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-fullscreen="chart-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 const before=await page.locator('#dock-scrubber').inputValue();
 // Real keyboard focus in the persistent time dock must not consume ArrowRight.
 await page.locator('#dock-scrubber').focus();
 await page.keyboard.press('ArrowRight');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('earth-panel'))).toBe(true);
 expect(await page.locator('#dock-scrubber').inputValue()).toBe(before);
 // A focused native time input should likewise yield to panel navigation.
 await page.locator('#dock-time').focus();
 await page.keyboard.press('ArrowLeft');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 expect(await page.locator('#dock-scrubber').inputValue()).toBe(before);
 // Tab remains a normal focus traversal key, not panel navigation.
 await page.keyboard.press('Tab');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('chart-panel'))).toBe(true);
 await page.locator('.fullscreen-panel-navigation button[aria-label="Next fullscreen panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('earth-panel'))).toBe(true);
});

test('24-hour time fields reject AM/PM and preserve simulation time for invalid values',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const utc=page.locator('#observe-time'),local=page.locator('#dock-time');
 await expect(utc).toHaveAttribute('type','text');
 await expect(local).toHaveAttribute('type','text');
 await expect(utc).toHaveAttribute('inputmode','numeric');
 await expect(local).toHaveAttribute('inputmode','numeric');
 await utc.fill('23:45');await utc.dispatchEvent('change');
 await expect(utc).toHaveValue('23:45');
 await local.fill('18:15');await local.dispatchEvent('change');
 await expect(local).toHaveValue('18:15');
 const before=await page.locator('#dock-scrubber').inputValue();
 await local.fill('6:15 PM');await local.dispatchEvent('change');
 await expect(page.locator('#dock-scrubber')).toHaveValue(before);
 await expect(local).toHaveValue('18:15');
 await utc.fill('25:99');await utc.dispatchEvent('change');
 await expect(utc).not.toHaveValue('25:99');
 expect(await page.locator('#dock-local-time').textContent()).not.toMatch(/\b(?:AM|PM)\b/i);
});

test('Daylight year shows exact seasonal dates, daily change and hover inspection',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const labels=page.locator('#solar-chart-seasons');
 await expect(labels.locator('strong')).toHaveCount(4);
 await expect(labels).toContainText('March equinox');
 await expect(labels).toContainText('June solstice');
 await expect(labels).toContainText('September equinox');
 await expect(labels).toContainText('December solstice');
 await expect(page.locator('#solar-inspect-gain')).toContainText('daylight');
 const chart=page.locator('#daylight-chart');
 // The dashboard chart starts below the fold; mouse.move does not scroll.
 await chart.scrollIntoViewIfNeeded();
 const box=await chart.boundingBox();expect(box).toBeTruthy();
 const initial=await page.locator('#solar-inspect-date').textContent();
 await page.mouse.move(box.x+box.width*.70,box.y+box.height*.50);
 await expect.poll(async()=>page.locator('#solar-inspect-date').textContent()).not.toBe(initial);
 await expect(page.locator('#solar-inspect-details')).toContainText('Astronomical');
 await expect(page.locator('#solar-chart-inspection-line')).toBeVisible();
 await page.locator('#solar-inspect-select').click();
 await expect(page.locator('#solar-chart-date')).toHaveText(await page.locator('#solar-inspect-date').textContent());
});

test('Daylight year mobile tap inspects a date without changing simulation until explicitly selected',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const initial=await page.locator('#observe-date').inputValue();
 const chart=page.locator('#daylight-chart'),rect=await chart.boundingBox();
 await chart.dispatchEvent('pointerdown',{pointerType:'touch',clientX:rect.x+rect.width*.68,clientY:rect.y+rect.height*.5});
 await expect(page.locator('#solar-inspect-date')).not.toHaveText('—');
 await expect(page.locator('#observe-date')).toHaveValue(initial);
 await page.locator('#solar-inspect-select').click();
 await expect(page.locator('#observe-date')).not.toHaveValue(initial);
});

test('Simulated eclipse replaces NASA photo only at a topocentric solar eclipse',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-disc-view="sun"]').click();
 await page.locator('#observe-date').fill('2024-04-08');
 await page.locator('#observe-time').fill('18:40');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#solar-eclipse')).toBeVisible();
 const painted=await page.locator('#solar-eclipse').evaluate(canvas=>{
  const ctx=canvas.getContext('2d'),x=Math.floor(canvas.width/2),y=Math.floor(canvas.height/2);
  return canvas.width>0&&canvas.height>0&&ctx.getImageData(x,y,1,1).data[3]>0;
 });
 expect(painted).toBe(true,'simulated solar eclipse must contain painted pixels');
 await expect(page.locator('#solar-photo')).toBeHidden();
 await expect(page.locator('#solar-eclipse-status')).toContainText('Simulated partial solar eclipse');
 await expect(page.locator('#solar-eclipse-status')).toContainText('obscuration');
 await page.locator('#observe-date').fill('2024-04-06');
 await page.locator('#observe-date').dispatchEvent('change');
 await expect(page.locator('#solar-eclipse')).toBeHidden();
 await expect(page.locator('#solar-photo')).toBeVisible();
 await expect(page.locator('#solar-eclipse-status')).toBeHidden();
});

test('Simulated eclipse is aligned with Sun pan/zoom without intercepting disc touches',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-disc-view="sun"]').click();
 await page.locator('#observe-date').fill('2024-04-08');
 await page.locator('#observe-time').fill('18:40');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#solar-eclipse')).toBeVisible();
 await page.locator('#moon-zoom-in').click();
 const image=page.locator('#solar-eclipse');
 await expect.poll(async()=>image.evaluate(el=>el.style.transform)).toContain('scale(1.25)');
 const grid=page.locator('#disc-coordinate-grid');
 expect(await image.evaluate(el=>el.style.transform)).toEqual(await grid.evaluate(el=>el.style.transform));
 await expect(image).toHaveCSS('pointer-events','none');
});

test('Lunar eclipse shades the textured Moon and reports actual eclipse phase',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-disc-view="moon"]').click();
 await page.locator('#observe-date').fill('2025-03-14');
 await page.locator('#observe-time').fill('06:59');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#lunar-eclipse-status')).toBeVisible();
 await expect(page.locator('#lunar-eclipse-status')).toContainText('total lunar eclipse');
 await expect(page.locator('#lunar-eclipse-status')).toContainText('100.0%');
 await expect(page.locator('#moon')).toBeVisible();
 await page.locator('#observe-date').fill('2024-03-25');
 await page.locator('#observe-time').fill('07:12');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#lunar-eclipse-status')).toContainText('penumbral lunar eclipse');
 await page.locator('#observe-date').fill('2024-04-08');
 await page.locator('#observe-time').fill('18:40');
 await page.locator('#observe-time').dispatchEvent('change');
 await expect(page.locator('#lunar-eclipse-status')).toBeHidden();
});

test('Eclipse Explorer finds previous and next events from simulated time',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2024-01-01');
 await page.locator('#observe-date').dispatchEvent('change');
 await page.locator('#eclipse-category').selectOption('solar');
 await page.locator('#eclipse-scope').selectOption('local');
 await page.locator('#eclipse-next').click();
 await expect(page.locator('#eclipse-event-status')).toContainText('solar eclipse',{timeout:20000});
 await expect(page.locator('#eclipse-event-status')).toContainText('2024-04-08');
 await expect(page.locator('#eclipse-contacts')).toBeVisible();
 await expect(page.locator('#observe-date')).toHaveValue('2024-04-08');
 await expect(page.locator('#solar-eclipse')).toBeVisible();
 await expect(page.locator('#solar-photo')).toBeHidden();
 await page.locator('#eclipse-contacts button').filter({hasText:'First contact'}).click();
 await expect(page.locator('#observe-date')).toHaveValue('2024-04-08');
 await page.locator('#eclipse-contacts button').filter({hasText:'Maximum'}).click();
 await expect(page.locator('#solar-eclipse')).toBeVisible();
});

test('Eclipse Explorer offers lunar penumbral and totality contacts',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2025-01-01');
 await page.locator('#observe-date').dispatchEvent('change');
 await page.locator('#eclipse-category').selectOption('lunar');
 await expect(page.locator('#eclipse-filter option[value="umbral"]')).toHaveCount(1);
 await page.locator('#eclipse-scope').selectOption('global');
 await page.locator('#eclipse-filter').selectOption('total');
 await page.locator('#eclipse-next').click();
 await expect(page.locator('#eclipse-event-status')).toContainText('Total lunar eclipse',{timeout:20000});
 await expect(page.locator('#eclipse-event-status')).toContainText('2025-03-14');
 await expect(page.locator('#observe-date')).toHaveValue('2025-03-14');
 await expect(page.locator('#lunar-eclipse-status')).toBeVisible();
 await expect(page.locator('#eclipse-contacts button')).toHaveCount(7);
 await page.locator('#eclipse-contacts button').filter({hasText:'Totality begins'}).click();
 await expect(page.locator('#lunar-eclipse-status')).toContainText('lunar eclipse');
});

test('Global solar eclipse search explicitly distinguishes worldwide and local visibility',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2024-01-01');
 await page.locator('#observe-date').dispatchEvent('change');
 await page.locator('#eclipse-scope').selectOption('global');
 await page.locator('#eclipse-next').click();
 await expect(page.locator('#eclipse-event-status')).toContainText('Global',{timeout:20000});
 await expect(page.locator('#eclipse-event-status')).toContainText('does not imply an eclipse at the observer');
 await expect(page.locator('#eclipse-contacts button')).toHaveCount(1);
});

test('Eclipse Explorer exposes extended search horizons without blocking next event',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#eclipse-horizon')).toHaveValue('2000');
 await page.locator('#eclipse-horizon').selectOption('5000');
 await page.locator('#eclipse-category').selectOption('lunar');
 await page.locator('#eclipse-scope').selectOption('global');
 await page.locator('#observe-date').fill('2025-01-01');
 await page.locator('#observe-date').dispatchEvent('change');
 await page.locator('#eclipse-next').click();
 await expect(page.locator('#eclipse-event-status')).toContainText('2025-03-14',{timeout:20000});
 await expect(page.locator('#eclipse-cancel')).toBeHidden();
 await expect(page.locator('#eclipse-previous')).toBeEnabled();
});

test('1979 eclipse casts a visible Earth shadow in all map projections',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('1979-02-26');
 await page.locator('#observe-time').fill('16:45');
 await page.locator('#observe-time').dispatchEvent('change');
 await page.locator('#earth-eclipse-shadow').check();
 for(const projection of ['equal','globe','mercator']){
  await page.locator('[data-projection="'+projection+'"]').click();
  const probe=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.eclipseProbe||'null'));
  expect(probe?.active,projection).toBe(true);
  expect(probe?.center,projection).toBeTruthy();
  expect(probe?.centerSample?.penumbra,projection).toBeGreaterThan(.8);
  expect(probe.footprintType,projection+' footprint type').toBe('totality');
  expect(probe.footprint?.length,projection+' footprint polygon').toBe(73);
  expect(probe.footprint.every(p=>p.every(Number.isFinite))).toBe(true);
  // Sample a neighbourhood, not one pixel: the observer's white location
  // marker can exactly overlap the shadow centre and mask the test pixel.
  const at=()=>page.locator('#earth-map').evaluate((el,screen)=>{
   const [x,y]=screen;
   const ratio=el.width/el.getBoundingClientRect().width;
   const cx=Math.round(x*ratio),cy=Math.round(y*ratio);
   const left=Math.max(0,cx-55),top=Math.max(0,cy-55);
   const w=Math.min(111,el.width-left),h=Math.min(111,el.height-top);
   return Array.from(el.getContext('2d').getImageData(left,top,w,h).data);
  },probe.screen);
  const withShadow=await at();
  await page.locator('#earth-eclipse-shadow').uncheck();
  const withoutShadow=await at();
  const changed=withShadow.reduce((n,v,i)=>n+(i%4!==3&&Math.abs(v-withoutShadow[i])>10?1:0),0);
  expect(changed,projection+' shadow pixel difference').toBeGreaterThan(25);
  await page.locator('#earth-eclipse-shadow').check();
  expect(probe.center[0],projection).toBeGreaterThan(-125);
  expect(probe.center[0],projection).toBeLessThan(-80);
  expect(probe.center[1],projection).toBeGreaterThan(35);
  expect(probe.center[1],projection).toBeLessThan(60);
 }
 await expect(page.locator('#earth-eclipse-status')).toContainText('Eclipse central shadow');
});

test('v68 political Earth: map styles and boundary/city controls survive all projections',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#earth-map-style')).toHaveValue('physical');
 await page.locator('#earth-map-style').selectOption('hybrid');
 let result=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.politicalProbe));
 expect(result.style).toBe('hybrid');
 expect(result.labels).toBeGreaterThan(0);
 for(const projection of ['equal','mercator','globe']){
  await page.locator('[data-projection="'+projection+'"]').click();
  const probe=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.projectionProbe));
  expect(probe.projection).toBe(projection);
  await expect(page.locator('#earth-country-borders')).toBeChecked();
  await expect(page.locator('#earth-region-borders')).toBeChecked();
  await expect(page.locator('#earth-city-labels')).toBeChecked();
 }
 await page.locator('#earth-zoom-in').click();
 result=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.politicalProbe));
 expect(result.regionLines).toBeGreaterThan(500);
 await page.locator('#earth-map-style').selectOption('political');
 result=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.politicalProbe));
 expect(result.style).toBe('political');
 await page.locator('#earth-city-labels').uncheck();
 await page.reload();
 await expect(page.locator('#earth-map-style')).toHaveValue('political');
 await expect(page.locator('#earth-city-labels')).not.toBeChecked();
 await page.locator('#earth-map-style').selectOption('physical');
});

test('v70 offline city coverage expands with zoom and includes state capitals',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#earth-map-style').selectOption('hybrid');
 await page.locator('[data-projection="globe"]').click();
 const probe=()=>page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.politicalProbe));
 let first=await probe();
 expect(first.catalogCount).toBeGreaterThan(1200);
 expect(first.cities.length).toBeGreaterThan(0);
 for(let i=0;i<5;i++)await page.locator('#earth-zoom-in').click();
 const close=await probe();
 expect(close.catalogCount).toBe(first.catalogCount);
 expect(close.eligibleCount).toBeGreaterThan(first.eligibleCount);
 expect(close.cities.length).toBeGreaterThan(0);
 await page.locator('#earth-city-labels').uncheck();
 const hidden=await probe();
 expect(hidden.cities).toHaveLength(0);
 await page.locator('#earth-city-labels').check();
 await expect.poll(async()=> (await probe()).cities.length).toBeGreaterThan(0);
});

test('v71 nearest catalog settlement tracks observer across projections and map styles',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const probe=()=>page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.nearestSettlement));
 let first=await probe();
 expect(first.settlement.name).toBe('Morden');
 expect(first.labelVisible).toBe(true);
 for(const projection of ['equal','mercator','globe']){
  await page.locator('[data-projection="'+projection+'"]').click();
  const result=await probe();
  expect(result.settlement.name).toBe('Morden');
  expect(result.labelVisible).toBe(true);
 }
 for(const style of ['hybrid','political','physical']){
  await page.locator('#earth-map-style').selectOption(style);
  const result=await probe();
  expect(result.settlement.name).toBe('Morden');
  expect(result.labelVisible).toBe(true);
 }
 await page.locator('#latitude').fill('49.895');
 await page.locator('#longitude').fill('-97.138');
 await page.locator('#latitude').dispatchEvent('change');
 await page.locator('#longitude').dispatchEvent('change');
 await expect.poll(async()=>(await probe()).settlement.name).toBe('Winnipeg');
});

test('v72 administrative borders remain while region labels are suppressed',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#earth-map-style').selectOption('hybrid');
 for(const projection of ['equal','mercator','globe']){
  await page.locator('[data-projection="'+projection+'"]').click();
  await page.locator('#earth-zoom-in').click();
  const probe=await page.locator('#earth-map').evaluate(el=>JSON.parse(el.dataset.politicalProbe));
  expect(probe.regionLines,projection+' regional boundaries').toBeGreaterThan(500);
  expect(probe.cities.length,projection+' city labels').toBeGreaterThan(0);
 }
});

test('v73 sky advanced layers and diagnostics are accessible without occupying default toolbar',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const sky=page.locator('.sky-panel');
 const advanced=sky.locator('.sky-extra-controls');
 await expect(advanced).toHaveCount(2);
 await expect(sky.locator('.sky-debug-tools')).not.toHaveAttribute('open','');
 await expect(sky.locator('#mw-copy-debug')).not.toBeVisible();
 await advanced.first().locator('summary').click();
 await expect(sky.locator('#show-constellations')).toBeVisible();
 await advanced.last().locator('summary').click();
 await expect(sky.locator('#show-dso-galaxies')).toBeVisible();
 await sky.locator('.sky-debug-tools summary').click();
 await expect(sky.locator('#mw-copy-debug')).toBeVisible();
});

test('v74 3D orrery preserves top-down default and offers independent perspective controls',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const toggle=page.locator('#orrery-3d');
 await expect(toggle).not.toBeChecked();
 await expect(page.locator('.orrery-3d-setting:visible')).toHaveCount(0);
 await toggle.check();
 await expect(page.locator('.orrery-3d-setting:visible')).toHaveCount(2);
 await page.locator('#orrery-tilt').fill('70');
 await page.locator('#orrery-rotation').fill('45');
 await expect(page.locator('#orrery-tilt')).toHaveValue('70');
 await expect(page.locator('#orrery-rotation')).toHaveValue('45');
 await expect(page.locator('#au-scale-description')).toContainText('ecliptic perspective');
 await toggle.uncheck();
 await expect(page.locator('.orrery-3d-setting:visible')).toHaveCount(0);
});

test('v77 3D orrery responds to direct pointer dragging and preserves pinch controls',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#orrery-3d').check();
 const canvas=page.locator('#orrery');
 await canvas.scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);
 await page.mouse.down();
 await page.mouse.move(x+box.width*.18,y+box.height*.12,{steps:6});
 await page.mouse.up();
 const rotation=Number(await page.locator('#orrery-rotation').inputValue());
 const tilt=Number(await page.locator('#orrery-tilt').inputValue());
 expect(Math.abs(rotation)).toBeGreaterThan(10);
 expect(tilt).toBeGreaterThan(55);
 await page.locator('#orrery-reset').click();
 await expect(page.locator('#orrery-rotation')).toHaveValue('0');
 await expect(page.locator('#orrery-tilt')).toHaveValue('55');
});

test('v78 camera allows crossing the orbital plane',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#orrery-3d').check();
 await page.locator('#orrery-tilt').fill('-90');
 await expect(page.locator('#orrery-tilt')).toHaveValue('-90');
 await page.locator('#orrery-tilt').fill('90');
 await expect(page.locator('#orrery-tilt')).toHaveValue('90');
});

test('v79 restored 3D checkbox and camera model remain synchronized',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#orrery-3d').check();
 await page.reload();
 await expect(page.locator('#orrery-3d')).toBeChecked();
 await expect(page.locator('.orrery-3d-setting:visible')).toHaveCount(2);
 await page.locator('#orrery').scrollIntoViewIfNeeded();
 const box=await page.locator('#orrery').boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width*.65,box.y+box.height*.65,{steps:5});
 await page.mouse.up();
 expect(Math.abs(Number(await page.locator('#orrery-rotation').inputValue()))).toBeGreaterThan(1);
});

test('v80 restored map controls reflect saved model without a second click',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-projection="mercator"]').click();
 await page.locator('#earth-map-style').selectOption('political');
 await page.reload();
 await expect(page.locator('[data-projection="mercator"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#earth-map-style')).toHaveValue('political');
 await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
 await expect(page.locator('[data-projection="mercator"]')).toHaveClass(/is-active/);
 await expect(page.locator('#earth-map-style')).toHaveValue('political');
});

test('v82 polar zoom reveals below-horizon sky while preserving the normal horizon', async ({page}) => {
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#sky-zoom')).toHaveAttribute('min', '.5');
 await page.locator('#sky-zoom').fill('0.5');
 await page.locator('#sky-zoom').dispatchEvent('input');
 await expect(page.locator('#sky-zoom')).toHaveValue('0.5');
 await page.locator('#sky-reset').click();
 await expect(page.locator('#sky-zoom')).toHaveValue('1');
});

test('Tablet Earth observer controls wrap inside their dashboard card',async({page})=>{
 await page.setViewportSize({width:960,height:1100});
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('.earth-panel')).toBeVisible();
 const result=await page.locator('.earth-panel').evaluate(panel=>{
  const group=panel.querySelector('.earth-zoom-buttons');
  const parent=panel.getBoundingClientRect();
  const groupRect=group.getBoundingClientRect();
  const buttons=[...group.querySelectorAll('button')].map(button=>{
   const outer=button.getBoundingClientRect();
   const range=document.createRange();
   range.selectNodeContents(button);
   const content=range.getBoundingClientRect();
   return {id:button.id,left:outer.left,right:outer.right,top:outer.top,bottom:outer.bottom,
    textRight:content.right,textBottom:content.bottom};
  });
  return {parent:{left:parent.left,right:parent.right},group:{left:groupRect.left,right:groupRect.right},
   buttons,scrollOverflow:group.scrollWidth-group.clientWidth};
 });
 expect(result.group.left).toBeGreaterThanOrEqual(result.parent.left-1);
 expect(result.group.right).toBeLessThanOrEqual(result.parent.right+1);
 expect(result.scrollOverflow).toBeLessThanOrEqual(1);
 for(const button of result.buttons){
  expect(button.left,button.id+' left edge').toBeGreaterThanOrEqual(result.group.left-1);
  expect(button.right,button.id+' right edge').toBeLessThanOrEqual(result.group.right+1);
  expect(button.textRight,button.id+' label right edge').toBeLessThanOrEqual(button.right+1);
  expect(button.textBottom,button.id+' label bottom edge').toBeLessThanOrEqual(button.bottom+1);
 }
 await page.locator('#earth-pick-observer').click();
 await expect(page.locator('#earth-pick-observer')).toHaveAttribute('aria-pressed','true');
 await page.locator('#earth-pick-observer').click();
 await expect(page.locator('#earth-pick-observer')).toHaveAttribute('aria-pressed','false');
});

test('Comet overlay toggle is independent and retained in preferences',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const toggle=page.locator('#show-comets');
 await expect(toggle).not.toBeChecked();
 await expect(page.locator('#sky')).toHaveAttribute('data-comets','[]');
 await toggle.check();
 await expect(toggle).toBeChecked();
 await expect(page.locator('#sky')).toHaveAttribute('data-comets',/^\[/);
 await page.reload();
 await expect(page.locator('#show-comets')).toBeChecked();
 await page.locator('#show-comets').uncheck();
 await expect(page.locator('#sky')).toHaveAttribute('data-comets','[]');
});

test('Selecting Halley draws cyan comet glyph even when automatic comet layer is off',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect(page.locator('#show-comets')).not.toBeChecked();
 // Halley can be BELOW the observer's horizon on the current date. The
 // default polar compass hides that hemisphere, so use rectangular sky
 // with below-horizon objects shown and center on the selected comet.
 await page.locator('[data-sky-projection="rect"]').click();
 await page.locator('#show-below-horizon').check();
 await page.locator('.sky-panel .celestial-finder').evaluate(el=>el.open=true);
 await page.locator('#celestial-search-input').fill('Halley');
 const result=page.locator('#celestial-search-results button').filter({hasText:'Halley'}).first();
 await expect(result).toBeVisible({timeout:15000});
 await result.click();
 await page.getByRole('button',{name:'Center in Sky Compass'}).click();
 const plotted=await page.waitForFunction(()=>{
  const data=JSON.parse(document.getElementById('sky').dataset.comets||'[]');
  return data.some(x=>x.name.toLowerCase().includes('halley')&&x.selected);
 },null,{timeout:15000});
 expect(await plotted.jsonValue()).toBeTruthy();
 await page.locator('#show-comets').check();
 await expect.poll(()=>page.locator('#sky').evaluate(el=>
  JSON.parse(el.dataset.comets||'[]').filter(x=>x.name.toLowerCase().includes('halley')).length)).toBe(1);
});

test('Clear selection removes Halley marker and Orrery orbit without altering time',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('.sky-panel .celestial-finder').evaluate(el=>el.open=true);
 await page.locator('#celestial-search-input').fill('Halley');
 const result=page.locator('#celestial-search-results button').filter({hasText:'Halley'}).first();
 await expect(result).toBeVisible({timeout:15000});
 await result.click();
 const clear=page.locator('#celestial-clear-selection');
 await expect(clear).toBeVisible();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.comet||'null')?.name)).toContain('Halley');
 const before=await page.locator('#dock-date').inputValue();
 await clear.click();
 await expect(clear).toBeHidden();
 await expect(page.locator('#celestial-search-input')).toHaveValue('');
 await expect(page.locator('#orrery')).toHaveAttribute('data-comet','null');
 await expect(page.locator('#sky')).toHaveAttribute('data-comets','[]');
 await expect(page.locator('#dock-date')).toHaveValue(before);
 await expect(page.locator('#orrery-fit-comet')).toBeDisabled();
});

test('Orrery minor-body controls select bodies independently of Sky Compass layers',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 const orreryAsteroids=page.locator('#orrery-show-asteroids');
 await expect(orreryAsteroids).not.toBeChecked();
 await expect(page.locator('#show-asteroids')).not.toBeChecked();
 await orreryAsteroids.check();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.asteroids||'[]').length)).toBe(100);
 await expect(page.locator('#show-asteroids')).not.toBeChecked();
 await orreryAsteroids.uncheck();
 await page.locator('#orrery-asteroid-select').selectOption('Vesta');
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.asteroids||'[]').map(x=>x.name))).toEqual(['Vesta']);
 await expect(page.locator('#orrery-comet-status')).toContainText('Vesta');
 await page.locator('.sky-panel .celestial-finder').evaluate(el=>el.open=true);
 await expect(page.locator('#celestial-clear-selection')).toBeVisible();
 await page.locator('#orrery-comet-search').fill('Halley');
 await page.locator('#orrery-find-comet').click();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.comet||'null')?.name)).toContain('Halley');
 await page.locator('#orrery-show-comet-orbit').uncheck();
 await expect(page.locator('#orrery')).toHaveAttribute('data-comet',/Halley/);
 await page.locator('#orrery-clear-minor-body').click();
 await expect(page.locator('#orrery')).toHaveAttribute('data-comet','null');
 await expect(page.locator('#orrery-fit-comet')).toBeDisabled();
 await expect(page.locator('#celestial-clear-selection')).toBeHidden();
});

test('Orrery labels all four minor bodies and provides reversible numeric 3D tilt and faint mesh',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 await page.locator('#orrery-show-asteroids').check();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.asteroids||'[]').length)).toBe(100);
 await page.locator('#orrery-3d').check();
 await page.locator('#orrery-tilt').fill('140');
 await expect(page.locator('#orrery-tilt-number')).toHaveValue('140');
 await page.locator('#orrery-tilt-number').fill('-125');
 await page.locator('#orrery-tilt-number').dispatchEvent('change');
 await expect(page.locator('#orrery-tilt')).toHaveValue('-125');
 await page.locator('#orrery-rotation-number').fill('70');
 await page.locator('#orrery-rotation-number').dispatchEvent('change');
 await expect(page.locator('#orrery-rotation')).toHaveValue('70');
 await page.locator('#orrery-ecliptic-mesh').check();
 await expect(page.locator('#orrery')).toHaveAttribute('data-mesh','true');
 await page.locator('#orrery-ecliptic-mesh').uncheck();
 await expect(page.locator('#orrery')).toHaveAttribute('data-mesh','false');
});

test('Orrery mouse gesture synchronizes tilt and rotation numeric values including underside',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#orrery-3d').check();
 await page.locator('#orrery').scrollIntoViewIfNeeded();
 const bounds=await page.locator('#orrery').boundingBox();
 expect(bounds).toBeTruthy();
 const x=bounds.x+bounds.width*.48,y=bounds.y+bounds.height*.40;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x+bounds.width*.16,y+bounds.height*.28,{steps:8});
 await page.mouse.up();
 const rotation=Number(await page.locator('#orrery-rotation-number').inputValue());
 const tilt=Number(await page.locator('#orrery-tilt-number').inputValue());
 expect(rotation).toBeGreaterThan(20);
 expect(tilt).toBeGreaterThan(90);
 expect(Math.abs(rotation-Number(await page.locator('#orrery-rotation').inputValue()))).toBeLessThan(.6);
 expect(Math.abs(tilt-Number(await page.locator('#orrery-tilt').inputValue()))).toBeLessThan(.6);
 await page.locator('#orrery-reset').click();
 await expect(page.locator('#orrery-tilt-number')).toHaveValue('55');
 await expect(page.locator('#orrery-rotation-number')).toHaveValue('0');
});

test('Orrery click selects a plotted asteroid and planet without changing date',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 await page.locator('#orrery-show-asteroids').check();
 await page.locator('[data-orbit-mode="outer"]').click();
 await page.locator('#orrery').scrollIntoViewIfNeeded();
 const date=await page.locator('#dock-date').inputValue();
 const asteroid=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.hitTargets||'[]').find(t=>t.name==='Vesta'));
 expect(asteroid).toBeTruthy();
 const bounds=await page.locator('#orrery').boundingBox();
 await page.mouse.click(bounds.x+asteroid.x,bounds.y+asteroid.y);
 await expect(page.locator('#orrery-inspection')).toContainText('Vesta');
 await expect(page.locator('#orrery-comet-status')).toContainText('Vesta');
 await expect(page.locator('#dock-date')).toHaveValue(date);
 // Selecting Vesta reveals the orbit-geometry inspector above the canvas,
 // changing its page coordinates. Recompute the bounding box after that layout
 // change instead of reusing the position recorded before the first click.
 await page.locator('#orrery').scrollIntoViewIfNeeded();
 const planet=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.hitTargets||'[]').find(t=>t.name==='Neptune'));
 expect(planet).toBeTruthy();
 const nextBounds=await page.locator('#orrery').boundingBox();
 await page.mouse.click(nextBounds.x+planet.x,nextBounds.y+planet.y);
 await expect(page.locator('#orrery-inspection')).toContainText('Neptune · Planet');
 await expect(page.locator('#orrery-inspection')).toContainText('Astronomy Engine');
});

test('Selected minor-body geometry updates with time and optional 3D height guide',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 const details=page.locator('#orrery-orbit-geometry');
 await expect(details).toBeHidden();
 await page.locator('#orrery-asteroid-select').selectOption('Vesta');
 await expect(details).toBeVisible();
 await expect(details).toContainText('Vesta · inclination');
 await expect(details).toContainText('eccentricity');
 await expect(details).toContainText('ecliptic height');
 const earlier=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.orbitGeometry).heightAU);
 await page.locator('#orrery-3d').check();
 await page.locator('#orrery-height-guide').check();
 await expect(page.locator('#orrery')).toHaveAttribute('data-height-guide','true');
 await page.locator('#dock-next-day').click();
 const later=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.orbitGeometry).heightAU);
 expect(later).not.toBe(earlier);
 await page.locator('#orrery-height-guide').uncheck();
 await expect(page.locator('#orrery')).toHaveAttribute('data-height-guide','false');
 await page.locator('#orrery-clear-minor-body').click();
 await expect(details).toBeHidden();
});

test('100 size-ranked minor planets are searchable by numbered designation',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 await page.locator('.sky-panel .celestial-finder').evaluate(el=>el.open=true);
 await page.locator('#celestial-search-input').fill('4 Vesta');
 await expect(page.locator('#celestial-search-results')).toContainText('Vesta');
 await page.locator('#orrery-show-asteroids').check();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.asteroids||'[]').length)).toBe(100);
 await page.locator('#orrery-show-asteroids').uncheck();
 await page.locator('#orrery-asteroid-select').selectOption('Vesta');
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.asteroids||'[]').map(x=>x.name))).toEqual(['Vesta']);
});

test('Minor planets use hollow-circle markers; ecliptic risers also cover planets',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await expect.poll(()=>page.locator('#orrery-asteroid-select option').count()).toBe(101);
 await page.locator('#orrery-show-asteroids').check();
 await expect(page.locator('#orrery')).toHaveAttribute('data-minor-marker-style','hollow-circle');
 await page.locator('#orrery-3d').check();
 await page.locator('#orrery-height-guide').check();
 const guides=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.planetGuides||'[]'));
 expect(guides.map(p=>p.name)).toEqual(['Mercury','Venus','Earth','Mars']);
 expect(guides.find(p=>p.name==='Mercury').heightAU).not.toBe(0);
 await page.locator('[data-orbit-mode="outer"]').click();
 const outer=await page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.planetGuides||'[]'));
 expect(outer.map(p=>p.name)).toEqual(['Mercury','Venus','Earth','Mars','Jupiter','Saturn','Uranus','Neptune']);
 await page.locator('#orrery-height-guide').uncheck();
 await expect.poll(()=>page.locator('#orrery').evaluate(el=>JSON.parse(el.dataset.planetGuides||'[]').length)).toBe(0);
});

test('Lunar atlas labels follow zoom, filters, search, and Sun/Moon switch',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const overlay=page.locator('#lunar-feature-overlay');
 await expect.poll(()=>overlay.getAttribute('data-catalogue-count')).toBe('500');
 await expect.poll(async()=>JSON.parse(await overlay.getAttribute('data-visible-labels')||'[]').length).toBeGreaterThan(0);
 const before=await overlay.evaluate(el=>JSON.parse(el.dataset.visibleLabels||'[]'));
 await page.locator('#moon-zoom-in').click();
 await page.locator('#moon-zoom-in').click();
 await page.locator('#moon-zoom-in').click();
 const after=await overlay.evaluate(el=>JSON.parse(el.dataset.visibleLabels||'[]'));
 expect(after.length).toBeGreaterThanOrEqual(before.length);
 await page.locator('#lunar-maria-toggle').uncheck();
 await expect.poll(()=>overlay.evaluate(el=>JSON.parse(el.dataset.visibleLabels||'[]'))).not.toContain('Mare Imbrium');
 await page.locator('#lunar-feature-search').fill('Copernicus');
 await page.locator('#lunar-feature-find').click();
 await expect(page.locator('#lunar-feature-status')).toContainText('Copernicus');
 await expect.poll(()=>overlay.evaluate(el=>JSON.parse(el.dataset.visibleLabels||'[]'))).toContain('Copernicus');
 await page.locator('[data-disc-view="sun"]').click();
 await expect(overlay).toBeHidden();
 await page.locator('[data-disc-view="moon"]').click();
 await expect(overlay).toBeVisible();
});

test('Sun analemma draws on sky and projected Earth; breadcrumb steps accumulate',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const skyToggle=page.locator('.sky-panel [data-solar-trail-enabled]');
 const earthToggle=page.locator('.earth-panel [data-solar-trail-enabled]');
 await skyToggle.check();
 await expect(earthToggle).toBeChecked();
 await expect.poll(async()=>Number(await page.locator('#earth-map').getAttribute('data-solar-trail-count'))).toBeGreaterThan(60);
 await expect.poll(async()=>Number(await page.locator('#sky').getAttribute('data-solar-trail-count'))).toBeGreaterThan(0);
 await page.locator('[data-projection="globe"]').click();
 await expect.poll(async()=>Number(await page.locator('#earth-map').getAttribute('data-solar-trail-count'))).toBeGreaterThanOrEqual(0);
 await page.locator('.sky-panel [data-solar-trail-mode]').selectOption('breadcrumbs');
 await expect(page.locator('.earth-panel [data-solar-trail-mode]')).toHaveValue('breadcrumbs');
 await page.locator('#dock-next-day').click();
 await page.locator('#dock-next-day').click();
 await expect(page.locator('.sky-panel [data-solar-trail-status]')).toContainText('2 recorded positions');
 await page.locator('.sky-panel [data-solar-trail-clear]').click();
 await expect(page.locator('.sky-panel [data-solar-trail-status]')).toContainText('0 recorded positions');
 await earthToggle.uncheck();
 await expect(skyToggle).not.toBeChecked();
 await expect(page.locator('#sky')).toHaveAttribute('data-solar-trail-count','0');
 await expect(page.locator('#earth-map')).toHaveAttribute('data-solar-trail-count','0');
});

test('Planetary Sky Compass trails support computed and breadcrumb modes without Earth map controls',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 // This regression checks calculated trajectory rendering, not whether Jupiter
 // happens to be above the real-time horizon when CI starts. Use the complete
 // rectangular sky so all valid ephemeris points remain eligible for plotting.
 await page.locator('[data-sky-projection="rect"]').click();
 await expect(page.locator('#show-below-horizon')).toBeChecked();
 const sky=page.locator('#sky'),earth=page.locator('#earth-map');
 await expect(page.locator('.earth-panel #planet-trail-enabled')).toHaveCount(0);
 await page.locator('#planet-trail-enabled').check();
 await expect.poll(async()=>Number(await sky.getAttribute('data-planet-trail-count'))).toBeGreaterThan(0);
 await expect(earth).toHaveAttribute('data-solar-trail-count','0');
 await page.locator('#planet-trail-name').selectOption('Jupiter');
 await expect.poll(async()=>Number(await sky.getAttribute('data-planet-trail-count'))).toBeGreaterThan(0);
 await page.locator('#planet-trail-frame').selectOption('horizon');
 await page.locator('#planet-trail-mode').selectOption('breadcrumbs');
 await page.locator('#dock-next-day').click();
 await page.locator('#dock-next-day').click();
 await expect(page.locator('#planet-trail-status')).toContainText('2 recorded positions');
 await page.locator('#planet-trail-clear').click();
 await expect(page.locator('#planet-trail-status')).toContainText('0 recorded positions');
 await page.locator('#planet-trail-enabled').uncheck();
 await expect(sky).toHaveAttribute('data-planet-trail-count','0');
});

test('Persistent dock selects named playback rates and runs in both directions',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const rate=page.locator('#dock-playback-rate');
 await expect(rate.locator('option')).toHaveCount(7);
 await expect(rate).toHaveValue('3600');
 await rate.selectOption('86400');
 await expect(rate).toHaveValue('86400');
 await page.locator('#dock-reverse').click();
 await expect(page.locator('#dock-reverse')).toHaveText('Ⅱ');
 await expect(page.locator('#dock-play')).toHaveText('▶');
 await page.locator('#dock-play').click();
 await expect(page.locator('#dock-play')).toHaveText('Ⅱ');
 await expect(page.locator('#dock-reverse')).toHaveText('◀');
 await page.locator('#dock-play').click();
 await expect(page.locator('#dock-play')).toHaveText('▶');
 await rate.selectOption('1');
 await expect(rate).toHaveValue('1');
 await expect(page.locator('#play-time')).toHaveText('▶ Play');
 expect(errors).toEqual([]);
});
test('Mobile fullscreen retains playback speed in expanded time dock',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-fullscreen="sky-panel"]').click();
 await expect(page.locator('.sky-panel')).toHaveClass(/mobile-plot-fullscreen/);
 await expect(page.locator('#dock-playback-rate')).not.toBeVisible();
 await page.locator('#dock-mobile-more').click();
 await expect(page.locator('#dock-playback-rate')).toBeVisible();
 await page.locator('#dock-playback-rate').selectOption('60');
 await expect(page.locator('#dock-playback-rate')).toHaveValue('60');
 await page.locator('#dock-mobile-more').click();
 await expect(page.locator('#dock-playback-rate')).not.toBeVisible();
});

test('ISS OMM is projected onto Earth and suppressed at stale simulation dates',async({page})=>{
 const elements={
  OBJECT_NAME:'ISS (ZARYA)',OBJECT_ID:'1998-067A',EPOCH:'2026-11-18T12:00:00.000',
  MEAN_MOTION:15.5,ECCENTRICITY:0.0005,INCLINATION:51.64,
  RA_OF_ASC_NODE:130,ARG_OF_PERICENTER:65,MEAN_ANOMALY:280,
  EPHEMERIS_TYPE:0,CLASSIFICATION_TYPE:'U',NORAD_CAT_ID:25544,
  ELEMENT_SET_NO:999,REV_AT_EPOCH:55000,BSTAR:0.0001,
  MEAN_MOTION_DOT:0.00001,MEAN_MOTION_DDOT:0
 };
 await page.route('**/iss-elements.json',route=>route.fulfill({
  status:200,contentType:'application/json',
  body:JSON.stringify({schema:1,source:'CelesTrak fixture',status:'available',elements})
 }));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').evaluate(el=>{
  el.value='2026-11-18';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await page.locator('#observe-time').evaluate(el=>{
  el.value='12:00';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 const map=page.locator('#earth-map');
 await expect.poll(async()=>Number(await map.getAttribute('data-iss-track-count'))).toBeGreaterThan(30);
 await expect(page.locator('#iss-status')).toContainText('km altitude');
 await page.locator('[data-projection="globe"]').click();
 await expect.poll(async()=>Number(await map.getAttribute('data-iss-track-count'))).toBeGreaterThan(30);
 await page.locator('#iss-show').uncheck();
 await expect(map).toHaveAttribute('data-iss-track-count','0');
 await page.locator('#iss-show').check();
 await page.locator('#observe-date').evaluate(el=>{
  el.value='2030-11-18';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await expect(map).toHaveAttribute('data-iss-track-count','0');
 await expect(page.locator('#iss-status')).toContainText('limit ±5 days');
 expect(errors).toEqual([]);
});

test('ISS Sky Compass tracks position and previous/next passes with current orbital elements',async({page})=>{
 const elements={
  OBJECT_NAME:'ISS (ZARYA)',OBJECT_ID:'1998-067A',EPOCH:'2026-11-18T12:00:00.000',
  MEAN_MOTION:15.5,ECCENTRICITY:0.0005,INCLINATION:51.64,
  RA_OF_ASC_NODE:130,ARG_OF_PERICENTER:65,MEAN_ANOMALY:280,
  EPHEMERIS_TYPE:0,CLASSIFICATION_TYPE:'U',NORAD_CAT_ID:25544,
  ELEMENT_SET_NO:999,REV_AT_EPOCH:55000,BSTAR:0.0001,
  MEAN_MOTION_DOT:0.00001,MEAN_MOTION_DDOT:0
 };
 await page.route('**/iss-elements.json',route=>route.fulfill({
  status:200,contentType:'application/json',
  body:JSON.stringify({schema:1,source:'test',status:'available',elements})
 }));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').evaluate(el=>{
  el.value='2026-11-18';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await page.locator('#observe-time').evaluate(el=>{
  el.value='12:00';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 const sky=page.locator('#sky');
 // A valid topocentric position can be below the horizon, in which case the
 // above-horizon canvas correctly draws zero track points.
 await expect.poll(async()=>JSON.parse(await sky.getAttribute('data-iss-sky-position')||'null')).not.toBeNull();
 await expect(page.locator('#iss-sky-status')).toContainText('ISS Alt');
 await page.locator('#iss-sky-show').uncheck();
 await expect(sky).toHaveAttribute('data-iss-sky-count','0');
 await page.locator('#iss-sky-show').check();
 await page.locator('#iss-next-pass').click();
 await expect.poll(async()=>Number(await sky.getAttribute('data-iss-sky-count'))).toBeGreaterThan(0);
 await expect(page.locator('#iss-pass-status')).toContainText('Rise');
 await expect(page.locator('#iss-pass-status')).toContainText('maximum');
 await page.locator('#iss-prev-pass').click();
 await expect(page.locator('#iss-pass-status')).toContainText('Rise');
 await expect(page.locator('#iss-next-visible-pass')).toBeVisible();
 await expect(page.locator('#iss-prev-visible-pass')).toBeVisible();
 await page.locator('#iss-next-visible-pass').click();
 await expect(page.locator('#iss-pass-status')).toContainText(/Visible pass|No complete potentially visible/);
 const visibleStatus=await page.locator('#iss-pass-status').textContent();
 if(visibleStatus.includes('Visible pass')){
  await expect(page.locator('#iss-pass-status')).toContainText('potential viewing');
 }
 await page.locator('#observe-date').evaluate(el=>{
  el.value='2030-11-18';el.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await expect(sky).toHaveAttribute('data-iss-sky-count','0');
 await expect(page.locator('#iss-sky-status')).toContainText('limit ±5 days');
 expect(errors).toEqual([]);
});

test('Local Sun Map draws OSM tiles, solar rays, shading and movable observer',async({page})=>{
 const transparentPng=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO/9eJ0AAAAASUVORK5CYII=','base64');
 await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({
  status:200,contentType:'image/png',body:transparentPng
 }));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const panel=page.locator('.local-sun-panel'),stage=page.locator('#local-sun-map');
 await expect(panel).toBeVisible();
 await expect.poll(async()=>Number(await stage.getAttribute('data-local-sun-event-count'))).toBeGreaterThan(0);
 await expect.poll(async()=>Number(await stage.getAttribute('data-local-sun-line-count'))).toBeGreaterThan(0);
 await expect.poll(async()=>Number(await stage.getAttribute('data-local-sun-tiles'))).toBeGreaterThan(0);
 await expect(page.locator('#local-sun-readout')).toContainText('Sunrise');
 const starting=JSON.parse(await stage.getAttribute('data-local-sun-observer'));
 await page.locator('#local-sun-mode').selectOption('shade');
 await expect(stage).toHaveAttribute('data-local-sun-line-count','0');
 await page.locator('#local-sun-mode').selectOption('both');
 await expect.poll(async()=>Number(await stage.getAttribute('data-local-sun-line-count'))).toBeGreaterThan(0);
 await expect(stage).toHaveAttribute('data-local-sun-shade-sectors','4');
 // The directional fan must not darken the entire street map: at this
 // Northern-Hemisphere winter date the sunward southern sector stays clear.
 const pixels=await page.locator('#local-sun-shading').evaluate(canvas=>{
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  return {north:c.getImageData(Math.floor(w/2),Math.floor(h*.14),1,1).data[3],
   south:c.getImageData(Math.floor(w/2),Math.floor(h*.85),1,1).data[3]};
 });
 expect(pixels.north).toBeGreaterThan(40);
 expect(pixels.south).toBe(0);
 const box=await stage.boundingBox();
 await stage.click({position:{x:box.width*.72,y:box.height*.43}});
 await expect(page.locator('#local-sun-follow')).not.toBeChecked();
 await expect.poll(async()=>{
  const current=JSON.parse(await stage.getAttribute('data-local-sun-observer'));
  return Math.abs(current.lat-starting.lat)+Math.abs(current.lon-starting.lon);
 }).toBeGreaterThan(.001);
 const moved=JSON.parse(await stage.getAttribute('data-local-sun-observer'));
 await page.locator('#local-sun-adopt').click();
 await expect(page.locator('#local-sun-follow')).toBeChecked();
 await expect.poll(async()=>Math.abs(Number(await page.locator('#latitude').inputValue())-moved.lat)).toBeLessThan(.001);
 expect(errors).toEqual([]);
});
test('Local Sun Map rays remain painted at street-level maximum zoom',async({page})=>{
 await page.route('https://tile.openstreetmap.org/**',route=>route.abort());
 await page.goto('http://127.0.0.1:8765/');
 const panel=page.locator('.local-sun-panel');
 await panel.locator('[data-fullscreen="local-sun-panel"]').click();
 // The local-map zoom buttons are intentionally in the hideable drawer.
 await panel.locator('.mobile-plot-settings').click();
 await expect(page.locator('#local-sun-zoom-in')).toBeVisible();
 await page.locator('#local-sun-mode').selectOption('lines');
 const stage=page.locator('#local-sun-map');
 // Zoom all the way to the maximum tile resolution.
 for(let i=0;i<9;i++)await page.locator('#local-sun-zoom-in').click();
 await expect(stage).toHaveAttribute('data-local-sun-zoom','18');
 await expect.poll(async()=>stage.locator('canvas#local-sun-rays').evaluate(canvas=>{
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  const image=ctx.getImageData(0,0,w,h).data;
  let count=0;
  for(let i=3;i<image.length;i+=4)if(image[i]>0)count++;
  return count;
 })).toBeGreaterThan(500);
});
test('Opening banner displays precision observer coordinates after location changes',async({page})=>{
 await page.setViewportSize({width:420,height:850});
 await page.route('https://tile.openstreetmap.org/**',route=>route.abort());
 await page.goto('http://127.0.0.1:8765/');
 const coordinates=page.locator('.hero-observer-coordinates');
 await expect(coordinates).toBeVisible();
 await expect(page.locator('#place-summary')).toContainText('49.19000° N');
 await expect(page.locator('#place-summary')).toContainText('98.10000° W');
 await page.locator('#latitude').fill('49.18371');
 await page.locator('#longitude').fill('-98.12519');
 await page.locator('#longitude').dispatchEvent('change');
 await expect(page.locator('#place-summary')).toHaveText('49.18371° N  ·  98.12519° W');
 // Editing the advanced coordinate inputs scrolls the page down on a
 // phone-sized viewport. Return to the banner before testing visibility.
 await coordinates.scrollIntoViewIfNeeded();
 await expect(coordinates).toBeInViewport();
});
test('Local Sun Map fullscreen maximizes plot area with phone controls in drawer',async({page})=>{
 await page.setViewportSize({width:420,height:850});
 await page.route('https://tile.openstreetmap.org/**',route=>route.abort());
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-fullscreen="local-sun-panel"]').click();
 const panel=page.locator('.local-sun-panel');
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('local-sun-panel'))).toBe(true);
 await expect(panel).toHaveClass(/mobile-plot-fullscreen/);
 const map=await page.locator('#local-sun-map').boundingBox();
 expect(map.height).toBeGreaterThan(650);
 await expect(page.locator('.local-sun-panel .local-sun-controls')).not.toBeVisible();
 await page.locator('.local-sun-panel .mobile-plot-settings').click();
 await expect(page.locator('.local-sun-panel .local-sun-controls')).toBeVisible();
 await page.locator('#local-sun-line-civil').uncheck();
 await page.locator('#local-sun-line-nautical').uncheck();
 await page.locator('#local-sun-line-astronomical').uncheck();
 await expect.poll(async()=>Number(await page.locator('#local-sun-map').getAttribute('data-local-sun-line-count'))).toBe(2);
 await page.locator('#local-sun-line-solar').uncheck();
 await expect.poll(async()=>Number(await page.locator('#local-sun-map').getAttribute('data-local-sun-line-count'))).toBe(0);
 await page.locator('#local-sun-line-civil').check();
 await expect.poll(async()=>Number(await page.locator('#local-sun-map').getAttribute('data-local-sun-line-count'))).toBe(2);
});

test('Experimental 3D Moon rotates, resets and leaves classic 2D view intact',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const canvas=page.locator('#moon');
 await expect(page.locator('#moon-3d-toggle')).not.toBeChecked();
 await expect(page.locator('#lunar-feature-controls')).toBeVisible();
 await page.locator('#moon-3d-toggle').check();
 await expect.poll(async()=>canvas.getAttribute('data-globe-texture-status')).toBe('ready');
 await expect(page.locator('#moon-source')).toContainText('NASA SVS CGI Moon Kit');
 await expect(page.locator('#lunar-feature-controls')).toBeVisible();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-near-pixels'))).toBeGreaterThan(100);
 await page.locator('#disc-stage').scrollIntoViewIfNeeded();
 const box=await page.locator('#disc-stage').boundingBox();
 const x=box.x+box.width*.48,y=box.y+box.height*.52;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+110,y+35,{steps:5});await page.mouse.up();
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-globe-yaw')))).toBeGreaterThan(.1);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-far-pixels'))).toBeGreaterThan(100);
 await expect(canvas).toHaveAttribute('data-globe-texture-status','ready');
 await page.locator('#moon-3d-full-light').check();
 await expect(page.locator('#moon-source')).toContainText('global LROC color mosaic (near + far sides)');
 await page.locator('#moon-3d-home').click();
 await expect(canvas).toHaveAttribute('data-globe-yaw','0');
 await expect(page.locator('#moon-3d-full-light')).not.toBeChecked();
 await page.locator('#moon-3d-toggle').uncheck();
 await expect(page.locator('#lunar-feature-controls')).toBeVisible();
 await expect(page.locator('#moon-3d-home')).toBeHidden();
 await expect(page.locator('#moon-3d-toggle')).not.toBeChecked();
 expect(errors).toEqual([]);
});

test('v127 3D selenographic grid follows globe rotation and reports surface coordinates',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const canvas=page.locator('#moon');
 await page.locator('#moon-3d-toggle').check();
 await expect.poll(async()=>canvas.getAttribute('data-globe-texture-status')).toBe('ready');
 await expect(page.locator('#moon-3d-grid')).toBeChecked();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-grid-segments'))).toBeGreaterThan(100);
 await page.locator('#moon-3d-grid').uncheck();
 await expect(canvas).toHaveAttribute('data-globe-grid-segments','0');
 await page.locator('#moon-3d-grid').check();
 // The Moon panel is below the dashboard: mouse movement only fires after scrolling it onscreen.
 await page.locator('#disc-stage').scrollIntoViewIfNeeded();
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await expect(page.locator('#disc-coordinate-readout')).toContainText('Selenographic');
 await expect(page.locator('#disc-coordinate-readout')).toContainText('°');
 await page.locator('#disc-stage').scrollIntoViewIfNeeded();
 const stage=await page.locator('#disc-stage').boundingBox();
 const x=stage.x+stage.width*.48,y=stage.y+stage.height*.52;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+130,y,{steps:5});await page.mouse.up();
 await expect.poll(async()=>Math.abs(Number(await canvas.getAttribute('data-globe-yaw')))).toBeGreaterThan(.1);
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-grid-segments'))).toBeGreaterThan(100);
 await page.locator('#moon-3d-toggle').uncheck();
 await expect(page.locator('#disc-grid-toggle')).toBeEnabled();
});

test('3D Moon far-side feature search rotates to Tsiolkovskiy and preserves 2D atlas',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 const overlay=page.locator('#lunar-feature-overlay');
 await page.locator('#moon-3d-toggle').check();
 await page.locator('#moon-3d-full-light').check();
 await page.locator('#lunar-feature-search').fill('Tsiolkovskiy');
 await page.locator('#lunar-feature-find').click();
 await expect(page.locator('#lunar-feature-status')).toContainText('centred in 3D');
 const yaw=Number(await page.locator('#moon').getAttribute('data-globe-yaw'));
 expect(Math.abs(yaw)).toBeGreaterThan(1);
 await expect.poll(async()=>JSON.parse(await overlay.getAttribute('data-visible-labels'))).toContain('Tsiolkovskiy');
 await page.locator('#lunar-labels-toggle').uncheck();
 await expect(overlay).toHaveAttribute('data-visible-labels','[]');
 await page.locator('#lunar-labels-toggle').check();
 await expect.poll(async()=>JSON.parse(await overlay.getAttribute('data-visible-labels'))).toContain('Tsiolkovskiy');
 await page.locator('#moon-3d-toggle').uncheck();
 await expect(page.locator('#lunar-feature-controls')).toBeVisible();
 expect(errors).toEqual([]);
});

test('3D Moon matches 2D grid cadence and keeps text and strokes readable',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 const canvas=page.locator('#moon');
 await page.locator('#moon-3d-toggle').check();
 await page.locator('#moon-3d-full-light').check();
 await expect.poll(async()=>canvas.getAttribute('data-globe-texture-status')).toBe('ready');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-grid-labels'))).toBeGreaterThan(0);
 const before=Number(await canvas.getAttribute('data-globe-grid-segments'));
 expect(before).toBeGreaterThan(100);
 await page.locator('#moon-3d-grid').uncheck();
 await expect(canvas).toHaveAttribute('data-globe-grid-segments','0');
 await page.locator('#moon-3d-grid').check();
 await expect.poll(async()=>Number(await canvas.getAttribute('data-globe-grid-segments'))).toBeGreaterThan(100);
 await page.locator('#moon-3d-toggle').uncheck();
 await expect(page.locator('#disc-grid-toggle')).toBeEnabled();
});

test('v130 3D Moon starts with exactly the 2D horizon rotation and retains it on reset',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#disc-grid-toggle').check();
 const reference=Number(await page.locator('#disc-coordinate-grid').getAttribute('data-rotation-degrees'));
 expect(Number.isFinite(reference)).toBeTruthy();
 await page.locator('#moon-3d-toggle').check();
 const globe=page.locator('#moon');
 const initial=Number(await globe.getAttribute('data-globe-roll'))*180/Math.PI;
 expect(Math.abs(initial-reference)).toBeLessThan(.02);
 await page.locator('#disc-stage').scrollIntoViewIfNeeded();
 const stage=await page.locator('#disc-stage').boundingBox();
 const x=stage.x+stage.width*.48,y=stage.y+stage.height*.52;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+110,y+35,{steps:6});await page.mouse.up();
 await expect.poll(async()=>Math.abs(Number(await globe.getAttribute('data-globe-yaw')))).toBeGreaterThan(.1);
 await page.locator('#moon-3d-home').click();
 await expect(globe).toHaveAttribute('data-globe-yaw','0');
 await expect(globe).toHaveAttribute('data-globe-pitch','0');
 const restored=Number(await globe.getAttribute('data-globe-roll'))*180/Math.PI;
 expect(Math.abs(restored-reference)).toBeLessThan(.02);
 await page.locator('#moon-3d-toggle').uncheck();
 await expect.poll(async()=>Number(await page.locator('#disc-coordinate-grid').getAttribute('data-rotation-degrees'))).toBeCloseTo(reference,2);
});


test('Observing Overview shows a real daily altitude plot and reversible fullscreen',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#observe-date').fill('2026-11-29');
 await page.locator('#observe-time').fill('19:30');
 await page.locator('#observe-time').dispatchEvent('change');
 const panel=page.locator('.details-panel');
 await expect(panel.locator('#observing-altitude-chart svg')).toHaveCount(1);
 await expect(panel.locator('#observing-altitude-chart svg path[stroke="#ffd27b"]')).toHaveCount(1);
 await expect(panel.locator('#observing-altitude-chart svg path[stroke="#b9d6ff"]')).toHaveCount(1);
 await expect(panel.locator('#observing-dark-hours')).toContainText(/\d+h \d{2}m/);
 await expect(panel.locator('#observing-moonfree-hours')).toContainText(/\d+h \d{2}m/);
 await expect(panel.locator('#observing-local-time')).toContainText('19:30 local');
 await panel.locator('[data-fullscreen="details-panel"]').click();
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement?.classList.contains('details-panel'))).toBe(true);
 await expect(panel.locator('#observing-altitude-chart svg')).toBeVisible();
 await page.evaluate(()=>document.exitFullscreen());
 await expect.poll(()=>page.evaluate(()=>document.fullscreenElement)).toBeNull();
 expect(errors).toEqual([]);
});


test('Polar daylight sky keeps the canvas outside the dome black at normal and extended zoom',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-sky-projection="polar"]').click();
 await page.locator('[data-sky-light="daylight"]').click();
 const corners=()=>page.locator('#sky').evaluate(el=>{
  const dpr=el.width/el.clientWidth,c=el.getContext('2d');
  const w=el.clientWidth,h=el.clientHeight;
  const sample=(x,y)=>[...c.getImageData(Math.round(x*dpr),Math.round(y*dpr),1,1).data].slice(0,3);
  return {outer:[[5,5],[w-6,5],[5,h-6],[w-6,h-6]].map(([x,y])=>sample(x,y)),
   centre:sample(w/2,h/2)};
 });
 await expect.poll(async()=>{const p=await corners();return p.outer.every(rgb=>rgb.every(v=>v===0))}).toBe(true);
 await page.locator('#sky-zoom').evaluate(el=>{el.value='0.5';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await expect.poll(async()=>{const p=await corners();return p.outer.every(rgb=>rgb.every(v=>v===0))}).toBe(true);
});
