import {test,expect} from '@playwright/test';

test('ISS tracking and visual flags survive reload without resetting to checked defaults',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#moon-3d-toggle').check();
 for(const id of ['iss-show','iss-sky-show','earth-eclipse-shadow',
  'local-sun-line-solar','local-sun-line-civil','moon-3d-grid',
  'lunar-labels-toggle']){
  await page.locator('#'+id).uncheck();
 }
 await page.locator('#local-sun-mode').selectOption('lines');
 await page.locator('#local-sun-basemap').selectOption('satellite');
 await expect.poll(async()=>page.evaluate(()=>{
  const p=JSON.parse(localStorage.getItem('helioclock-preferences-v1')||'{}');
  return p.checkboxes?.['iss-show']===false && p.checkboxes?.['iss-sky-show']===false &&
   p.checkboxes?.['moon-3d-grid']===false && p.localSunMode==='lines' && p.localSunBasemap==='satellite';
 })).toBe(true);
 await page.reload();
 for(const id of ['iss-show','iss-sky-show','earth-eclipse-shadow',
  'local-sun-line-solar','local-sun-line-civil','moon-3d-grid',
  'lunar-labels-toggle'])await expect(page.locator('#'+id)).not.toBeChecked();
 await expect(page.locator('#local-sun-mode')).toHaveValue('lines');
 await expect(page.locator('#local-sun-basemap')).toHaveValue('satellite');
 await expect(page.locator('#local-sun-map')).toHaveAttribute('data-basemap','satellite');
 await expect(page.locator('#local-sun-satellite-credit')).toBeVisible();
 await expect(page.locator('#moon-3d-toggle')).toBeChecked();
 await expect(page.locator('#earth-map')).toHaveAttribute('data-iss-track-count','0');
});

test('separate solar and planetary trail settings persist across reload',async({page})=>{
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('[data-solar-trail-enabled]').first().check();
 await page.locator('[data-solar-trail-line]').first().uncheck();
 await page.locator('#planet-trail-enabled').check();
 await page.locator('#planet-trail-name').selectOption('Jupiter');
 await page.locator('#planet-trail-frame').selectOption('horizon');
 await expect.poll(async()=>page.evaluate(()=>{
  const p=JSON.parse(localStorage.getItem('helioclock-preferences-v1')||'{}');
  return p.solarTrail?.enabled===true && p.solarTrail?.line===false &&
   p.planetTrail?.enabled===true && p.planetTrail?.name==='Jupiter';
 })).toBe(true);
 await page.reload();
 await expect(page.locator('[data-solar-trail-enabled]').first()).toBeChecked();
 await expect(page.locator('[data-solar-trail-line]').first()).not.toBeChecked();
 await expect(page.locator('#planet-trail-enabled')).toBeChecked();
 await expect(page.locator('#planet-trail-name')).toHaveValue('Jupiter');
 await expect(page.locator('#planet-trail-frame')).toHaveValue('horizon');
});

test('switching Local Sun Map backgrounds preserves the map and observer with correct credits',async({page})=>{
 await page.route(/(?:tile\.openstreetmap\.org|server\.arcgisonline\.com)\//,route=>route.abort());
 await page.goto('http://127.0.0.1:8765/');
 const stage=page.locator('#local-sun-map');
 await expect(stage).toHaveAttribute('data-basemap','street');
 await expect(page.locator('#local-sun-street-credit')).toBeVisible();
 await expect(stage).toHaveAttribute('data-local-sun-observer',/lat/);
 const observer=await stage.getAttribute('data-local-sun-observer');
 await page.locator('#local-sun-basemap').selectOption('satellite');
 await expect(stage).toHaveAttribute('data-basemap','satellite');
 await expect(page.locator('#local-sun-satellite-credit')).toBeVisible();
 await expect(page.locator('#local-sun-street-credit')).toBeHidden();
 await expect(stage).toHaveAttribute('data-local-sun-observer',observer);
 const images=page.locator('#local-sun-tiles img');
 await expect(images.first()).toHaveAttribute('src',/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\//);
 await page.locator('#local-sun-basemap').selectOption('street');
 await expect(stage).toHaveAttribute('data-basemap','street');
 await expect(images.first()).toHaveAttribute('src',/tile\.openstreetmap\.org\//);
 await expect(page.locator('#local-sun-street-credit')).toBeVisible();
});
