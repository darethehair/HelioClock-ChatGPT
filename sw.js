const CACHE='helioclock-chatgpt-v139';
const IS_UPDATE=!!self.registration.active;
const ASSETS=['./','./index.html','./styles.css','./app.js','./astronomy.js','./earth-blue-marble.png','./earth-blue-marble-4k.jpg','./moon-nearside-lro.jpg','./lroc-global-2k.jpg','./solar-fallback.jpg','./sky-stars.json','./hero-landscape-natural.webp','./earth-black-marble-lights-2016.jpg','./sky-constellations.json','./sky-milkyway.json','./icon.svg','./manifest.webmanifest','./build-info.json','./comets.json','./major-asteroids.json','./iss-elements.json'];
// CacheStorage and clients.matchAll are origin-wide, not service-worker-scope-wide.
// Namespace new caches by deployment path so sibling installable apps (and separate
// HelioClock installations on the same host) cannot evict or read one another.
const SCOPE=new URL(self.registration.scope);
const SCOPED_PREFIX='helioclock-chatgpt-scope:'+encodeURIComponent(SCOPE.pathname)+':';
const ACTIVE_CACHE=SCOPED_PREFIX+CACHE;
const LEGACY_CACHE=/^helioclock-chatgpt-v\d+(?:-[0-9a-f]{12})?$/;
const appAssets=ASSETS.map(path=>new URL(path,SCOPE).href);
const assetPaths=new Set(appAssets.map(url=>new URL(url).pathname));
function inScope(url){
 return url.origin===SCOPE.origin&&url.pathname.startsWith(SCOPE.pathname);
}
function appPage(url){
 return inScope(url)&&(url.pathname===SCOPE.pathname||url.pathname===new URL('index.html',SCOPE).pathname);
}
async function legacyOwned(key){
 // The older cache names did not identify their deployment path. Retire one
 // only when its actual entries prove this installation owns it. Leave mixed
 // or uncertain legacy caches untouched; the new worker never reads them.
 const keys=await caches.open(key).then(cache=>cache.keys()).catch(()=>null);
 if(!keys?.length)return false;
 const urls=keys.map(request=>new URL(request.url));
 return urls.some(url=>url.href===new URL('./',SCOPE).href)
  &&urls.some(url=>url.href===new URL('index.html',SCOPE).href)
  &&urls.every(url=>inScope(url)&&assetPaths.has(url.pathname));
}
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(ACTIVE_CACHE).then(cache=>cache.addAll(appAssets)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key!==ACTIVE_CACHE).map(async key=>{
   if(key.startsWith(SCOPED_PREFIX)||(LEGACY_CACHE.test(key)&&await legacyOwned(key))){
    await caches.delete(key);
   }
  }));
  await self.clients.claim();
  // Only this app's own controlled entry pages need to refresh on updates.
  // In particular, a root-scoped HelioClock instance must not navigate sibling apps.
  if(!IS_UPDATE)return;
  const tabs=await self.clients.matchAll({type:'window'});
  await Promise.all(tabs.filter(tab=>appPage(new URL(tab.url))).map(tab=>tab.navigate(tab.url).catch(()=>{})));
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 if(!inScope(url)||(request.mode==='navigate'?!appPage(url):!assetPaths.has(url.pathname)))return;
 // Fetches may originate from a controlled page even with a sibling-app URL.
 // Only this installation's cache is read and written, never caches.match().
 const ownCache=caches.open(ACTIVE_CACHE);
 const networkFirst=request.mode==='navigate'||url.pathname===new URL('build-info.json',SCOPE).pathname;
 const remember=response=>{
  if(response.ok){const copy=response.clone();event.waitUntil(ownCache.then(cache=>cache.put(request,copy)))}
  return response;
 };
 if(networkFirst){
  event.respondWith(fetch(request,{cache:'no-store'}).then(remember).catch(()=>ownCache.then(cache=>cache.match(request))));
 }else{
  event.respondWith(ownCache.then(cache=>cache.match(request)).then(cached=>cached||fetch(request).then(remember)));
 }
});
