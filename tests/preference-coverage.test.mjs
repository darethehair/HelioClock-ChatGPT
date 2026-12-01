import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const section=app.match(/const PREF_CHECKBOXES=\[([\s\S]*?)\];/);
assert.ok(section,'PREF_CHECKBOXES list must exist');
const persistentIds=new Set([...section[1].matchAll(/'([^']+)'/g)].map(match=>match[1]));

// Controls managed by a separate, explicitly saved object, rather than
// PREF_CHECKBOXES. Every addition requires a review of capturePrefs/applyPrefs.
const modelBackedIds={
 'planet-trail-enabled':'persistent: planetTrail.enabled',
 'planet-trail-dots':'persistent: planetTrail.dots',
 'planet-trail-line':'persistent: planetTrail.line',
 'prefs-remember-view':'optional: rememberView and view'
};
const modelBackedData={
 'data-solar-trail-enabled':'persistent: solarTrail.enabled',
 'data-solar-trail-dots':'persistent: solarTrail.dots',
 'data-solar-trail-line':'persistent: solarTrail.line',
 'data-panel-visibility':'persistent: activeLayout (value identifies panel)'
};

const checkboxes=[...html.matchAll(/<input\b[^>]*\btype=["']checkbox["'][^>]*>/g)].map(m=>m[0]);

test('all HTML checkboxes have an explicit persistence classification',()=>{
 assert.ok(checkboxes.length>0,'checkbox inventory must not be empty');
 const seen=new Set(),unclassified=[];
 for(const tag of checkboxes){
  const id=tag.match(/\bid=["']([^"']+)["']/)?.[1];
  if(id){
   seen.add(id);
   if(!persistentIds.has(id)&&!(id in modelBackedIds))unclassified.push(id);
  }else{
   const attrs=[...tag.matchAll(/\b(data-[\w-]+)(?:=|(?=[\s>]))/g)].map(m=>m[1]);
   const matches=attrs.filter(name=>name in modelBackedData);
   if(matches.length!==1)unclassified.push(tag);
   else seen.add(matches[0]);
  }
 }
 assert.deepEqual(unclassified,[],
  'New checkboxes must be classified in PREF_CHECKBOXES or the reviewed inventory');
 for(const id of persistentIds)assert.ok(seen.has(id),'Stale PREF_CHECKBOXES entry: '+id);
 for(const id of Object.keys(modelBackedIds))assert.ok(seen.has(id),'Stale separate preference: '+id);
 for(const id of Object.keys(modelBackedData))assert.ok(seen.has(id),'Stale data-attribute preference: '+id);
});

test('nonstandard persistent controls have capture and restore handling',()=>{
 assert.match(app,/solarTrail:\{enabled:solarTrail.enabled/,'solar trail must be captured');
 assert.match(app,/saved\.solarTrail/,'solar trail must be restored');
 assert.match(app,/planetTrail:\{enabled:planetTrail.enabled/,'planet trail must be captured');
 assert.match(app,/saved\.planetTrail/,'planet trail must be restored');
 assert.match(app,/layout:\{\.\.\.activeLayout\}/,'panel visibility must be captured');
 assert.match(app,/saved\.layout/,'panel visibility must be restored');
 assert.match(app,/rememberView:\$\('prefs-remember-view'\)\.checked/,'optional view must be captured');
 assert.match(app,/saved\.rememberView/,'optional view must be restored');
});

test('ISS and other high-value toggles remain explicitly persisted',()=>{
 for(const id of ['iss-show','iss-sky-show','earth-eclipse-shadow',
   'local-sun-line-solar','local-sun-line-civil','local-sun-line-nautical',
   'local-sun-line-astronomical','moon-3d-toggle','lunar-labels-toggle'])
  assert.ok(persistentIds.has(id),id+' must remain persistent');
});
