import {test,expect} from '@playwright/test';

test('Manitoba user-facing times are local first, with UTC supplemental',async({browser})=>{
 const context=await browser.newContext({timezoneId:'America/Winnipeg'});
 try{
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:8765/');
  await page.locator('#observe-date').fill('2026-06-21');
  await page.locator('#observe-time').fill('14:30');
  await page.locator('#observe-time').dispatchEvent('change');
  await expect(page.locator('#hero-local-time')).toHaveText('14:30');
  await expect(page.locator('#observe-date')).toHaveValue('2026-06-21');
  await expect(page.locator('#observe-time')).toHaveValue('14:30');
  await expect(page.locator('#utc-clock')).toContainText('UTC');
  await expect(page.locator('#scrub-readout')).toHaveText('14:30 local');
  await expect(page.locator('#sunrise')).not.toHaveText('—');
  const expected=await page.evaluate(()=>{
   const d=new Date(2026,5,21,14,30);
   return d.toISOString().slice(11,16)+' UTC';
  });
  await expect(page.locator('#utc-clock')).toContainText(expected.slice(0,5));
  await page.locator('#time-scrubber').evaluate(el=>{el.value='900';el.dispatchEvent(new Event('input',{bubbles:true}))});
  await expect(page.locator('#observe-time')).toHaveValue('15:00');
  await expect(page.locator('#scrub-readout')).toHaveText('15:00 local');
 }finally{await context.close()}
});

test('winter local date retains its own civil day and offset',async({browser})=>{
 const context=await browser.newContext({timezoneId:'America/Winnipeg'});
 try{
  const page=await context.newPage();
  await page.goto('http://127.0.0.1:8765/');
  await page.locator('#observe-date').fill('2026-12-31');
  await page.locator('#observe-time').fill('23:15');
  await page.locator('#observe-time').dispatchEvent('change');
  await expect(page.locator('#observe-date')).toHaveValue('2026-12-31');
  await expect(page.locator('#observe-time')).toHaveValue('23:15');
  await expect(page.locator('#hero-local-time')).toHaveText('23:15');
  await expect(page.locator('#hero-local-date')).toContainText('December 31, 2026');
  // Manitoba has observed permanent UTC−5 (MBT) since November 2026.
  // 23:15 on December 31 is 04:15 UTC on January 1.
  await expect(page.locator('#utc-clock')).toContainText('04:15');
 }finally{await context.close()}
});
