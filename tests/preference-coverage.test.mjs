import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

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

// The update-isolation regression shares this existing CI persistence gate.
// Execute the actual worker source in an in-memory service-worker environment;
// no real user's origin/cache/state is touched.
const isolationWorker=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const isolateVersion=isolationWorker.match(/const CACHE='(helioclock-chatgpt-v\d+)'/)[1];
const stampedWorker=isolationWorker.replace("const CACHE='"+isolateVersion+"';","const CACHE='"+isolateVersion+"-123456789abc';");
function workerHarness(scope,{updating=true,tabUrls=[]}={}){
 const handlers=new Map(),storage=new Map(),navigated=[],deleted=[],network=[],claimed=[];
 const response=body=>({ok:true,body,clone:()=>response(body)});
 let disconnected=false;
 const cachePrefix=path=>'helioclock-chatgpt-scope:'+encodeURIComponent(path)+':';
 const active=cachePrefix(new URL(scope).pathname)+isolateVersion+'-123456789abc';
 const putCache=(key,urls)=>storage.set(key,new Map(urls.map(url=>[url,response(key+':'+url)])));
 const caches={
  keys:async()=>[...storage.keys()],
  delete:async key=>{deleted.push(key);return storage.delete(key)},
  open:async key=>{
   if(!storage.has(key))putCache(key,[]);
   const cache=storage.get(key),urlOf=request=>typeof request==='string'?request:request.url;
   return {
    keys:async()=>[...cache.keys()].map(url=>({url})),
    addAll:async urls=>{for(const url of urls)cache.set(url,response('precache:'+url))},
    match:async request=>cache.get(urlOf(request)),
    put:async(request,value)=>{cache.set(urlOf(request),value)}
   };
  },
  match:()=>{throw Error('Origin-wide cache lookup is prohibited')}
 };
 const self={
  registration:{scope,active:updating?{}:null},
  location:new URL('sw.js',scope),
  addEventListener:(type,fn)=>handlers.set(type,fn),
  skipWaiting:async()=>undefined,
  clients:{
   claim:async()=>{claimed.push(true)},
   matchAll:async options=>{
    assert.equal(options.type,'window');
    assert.equal(options.includeUncontrolled,undefined,'Never enumerate uncontrolled windows on the origin');
    return tabUrls.map(url=>({url,navigate:async to=>{navigated.push(to)}}));
   }
  }
 };
 vm.runInNewContext(stampedWorker,{self,caches,URL,fetch:async(request,options)=>{
  network.push({url:request.url,cache:options?.cache});
  if(disconnected)throw Error('offline');
  return response('network:'+request.url);
 }});
 async function event(type,request){
  const pending=[];let outcome;
  handlers.get(type)({request,waitUntil:p=>pending.push(p),respondWith:p=>{outcome=p}});
  const result=outcome?await outcome:undefined;
  await Promise.all(pending);
  return {intercepted:outcome!==undefined,result};
 }
 return {storage,putCache,navigated,deleted,network,claimed,active,cachePrefix,event,offline:()=>{disconnected=true}};
}
test('HelioClock activation deletes only its own verified caches and reloads only controlled app pages',async()=>{
 for(const scope of ['https://darethehair.github.io/HelioClock-ChatGPT/','https://helioclock-chatgpt.pages.dev/']){
  const ownIndex=new URL('index.html',scope).href;
  const sibling=new URL('/DirectBible/',scope).href,foreignOrigin='https://elsewhere.invalid/';
  const h=workerHarness(scope,{tabUrls:[scope,ownIndex+'?view=sky#moon',sibling,foreignOrigin]});
  const oldOwn=h.cachePrefix(new URL(scope).pathname)+'helioclock-chatgpt-v137-0123456789ab';
  const oldSibling=h.cachePrefix('/OtherHelio/')+'helioclock-chatgpt-v137-0123456789ab';
  const legacyOwn='helioclock-chatgpt-v137-aaaaaaaaaaaa';
  const legacyMixed='helioclock-chatgpt-v137-bbbbbbbbbbbb';
  const foreign='directbible-root-v0.3.80';
  h.putCache(oldOwn,[scope]);
  h.putCache(oldSibling,[sibling]);
  h.putCache(legacyOwn,[scope,ownIndex]);
  h.putCache(legacyMixed,[scope,ownIndex,sibling]);
  h.putCache(foreign,[sibling]);
  await h.event('install');
  await h.event('activate');
  assert.deepEqual(h.deleted.sort(),[oldOwn,legacyOwn].sort());
  for(const key of [oldSibling,legacyMixed,foreign,h.active])assert.ok(h.storage.has(key),key);
  assert.ok(h.storage.get(h.active).has(scope),'offline app entry');
  assert.ok(h.storage.get(h.active).has(ownIndex),'offline index');
  assert.ok(h.storage.get(h.active).has(new URL('sky-stars.json',scope).href),'offline catalogue');
  assert.deepEqual(h.claimed,[true]);
  assert.deepEqual(h.navigated,[scope,ownIndex+'?view=sky#moon']);
 }
});
test('HelioClock only intercepts known local app requests, uses its own cache offline, and never reloads on first install',async()=>{
 for(const scope of ['https://darethehair.github.io/HelioClock-ChatGPT/','https://helioclock-chatgpt.pages.dev/']){
  const foreignURL=new URL('/DirectBible/index.html',scope).href;
  const h=workerHarness(scope,{updating:false,tabUrls:[scope,foreignURL]});
  const asset=new URL('sky-stars.json',scope).href,info=new URL('build-info.json',scope).href;
  h.putCache('directbible-root-test',[foreignURL,scope,asset]);
  await h.event('install');
  await h.event('activate');
  assert.deepEqual(h.navigated,[]);
  const fetchEvent=(url,mode='same-origin',method='GET')=>h.event('fetch',{url,mode,method});
  for(const request of [[foreignURL,'navigate'],[foreignURL,'same-origin'],['https://third.invalid/star.png','same-origin'],[scope,'navigate','POST']])
   assert.equal((await fetchEvent(...request)).intercepted,false,'ignored '+request.join(' '));
  assert.equal((await fetchEvent(asset)).result.body,'precache:'+asset);
  assert.equal((await fetchEvent(scope,'navigate')).result.body,'network:'+scope);
  assert.equal((await fetchEvent(info)).result.body,'network:'+info);
  assert.deepEqual(h.network.map(x=>[x.url,x.cache]),[[scope,'no-store'],[info,'no-store']]);
  h.offline();
  assert.equal((await fetchEvent(scope,'navigate')).result.body,'network:'+scope);
  assert.equal((await fetchEvent(asset)).result.body,'precache:'+asset);
  h.storage.get(h.active).delete(scope);
  assert.equal((await fetchEvent(scope,'navigate')).result,undefined,'must not recover from a sibling cache');
  assert.ok(h.storage.has('directbible-root-test'));
 }
});
