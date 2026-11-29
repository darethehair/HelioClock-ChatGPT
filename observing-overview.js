import {sunHorizontal,moon} from './astronomy.js';

// All times are measured over the selected device-local civil day.
// The actual local-day length is used so DST transitions do not invent an hour.
const pad=n=>String(n).padStart(2,'0');
export const civilClock=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const fmtHours=h=>Math.floor(h)+'h '+pad(Math.round((h%1)*60))+'m';
let cacheKey='',cached=null;
export function observingDay(date,lat,lon){
 const start=new Date(date.getFullYear(),date.getMonth(),date.getDate());
 const end=new Date(date.getFullYear(),date.getMonth(),date.getDate()+1);
 const key=[start.getTime(),end.getTime(),lat,lon].join('|');
 if(key===cacheKey)return cached;
 const total=end-start,step=15*60000;
 const points=[];
 // Last interval may be shorter on DST transition days.
 for(let ms=start.getTime();ms<=end.getTime();ms=Math.min(ms+step,end.getTime())){
  const t=new Date(ms),s=sunHorizontal(t,lat,lon),m=moon(t,lat,lon);
  points.push({time:t,ratio:(ms-start.getTime())/total,sun:s.alt,moon:m.alt});
  if(ms===end.getTime())break;
 }
 let darkMs=0,moonFreeMs=0;
 const intervals=[];
 for(let i=0;i<points.length-1;i++){
  const a=points[i],b=points[i+1],ms=b.time-a.time;
  const sun=(a.sun+b.sun)/2,moonAlt=(a.moon+b.moon)/2;
  if(sun<-18)darkMs+=ms;
  if(sun<-18&&moonAlt<0)moonFreeMs+=ms;
  intervals.push({from:a.ratio,to:b.ratio,dark:sun<-18,moonFree:sun<-18&&moonAlt<0});
 }
 // Report first approximate threshold crossings within the selected civil day.
 const crossings=(threshold,field,direction)=>{
  const times=[];
  for(let i=0;i<points.length-1;i++){
   const a=points[i],b=points[i+1],x=a[field]-threshold,y=b[field]-threshold;
   if((direction==='down'&&x>=0&&y<0)||(direction==='up'&&x<=0&&y>0)){
    const fraction=x/(x-y);
    times.push(new Date(a.time.getTime()+fraction*(b.time-a.time)));
   }
  }
  return times;
 };
 cached={start,end,points,intervals,darkHours:darkMs/3600000,moonFreeHours:moonFreeMs/3600000,
  astronomicalDusk:crossings(-18,'sun','down'),
  astronomicalDawn:crossings(-18,'sun','up'),
  moonrise:crossings(0,'moon','up'),moonset:crossings(0,'moon','down')};
 cacheKey=key;
 return cached;
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function observingChartSVG(day,selected){
 const w=900,h=260,left=46,right=880,top=22,bottom=219;
 const x=f=>left+f*(right-left),y=alt=>Math.max(top,Math.min(bottom,top+(90-alt)/180*(bottom-top)));
 const path=field=>day.points.map((p,i)=>(i?'L':'M')+x(p.ratio).toFixed(1)+','+y(p[field]).toFixed(1)).join(' ');
 const bands=day.intervals.filter(p=>p.dark).map(p=>
  '<rect x="'+x(p.from).toFixed(1)+'" y="'+top+'" width="'+Math.max(0,x(p.to)-x(p.from)).toFixed(1)+'" height="'+(bottom-top)+'" fill="#172b56" opacity=".58"/>').join('');
 const moonFree=day.intervals.filter(p=>p.moonFree).map(p=>
  '<rect x="'+x(p.from).toFixed(1)+'" y="'+(bottom-8)+'" width="'+Math.max(0,x(p.to)-x(p.from)).toFixed(1)+'" height="8" fill="#4bb9a2"/>').join('');
 const ticks=[-60,-30,0,30,60].map(alt=>'<path d="M'+left+' '+y(alt)+'H'+right+'" stroke="#38506a" stroke-width=".7"/><text x="36" y="'+(y(alt)+4)+'" text-anchor="end" fill="#97abc5" font-size="12">'+alt+'°</text>').join('');
 const hours=[0,3,6,9,12,15,18,21,24].map(hour=>{
  const t=new Date(day.start.getFullYear(),day.start.getMonth(),day.start.getDate(),hour);
  const r=(t-day.start)/(day.end-day.start);
  return '<text x="'+x(r)+'" y="245" text-anchor="middle" fill="#a8bad3" font-size="12">'+pad(hour)+':00</text>';
 }).join('');
 const marker=Math.max(0,Math.min(1,(selected-day.start)/(day.end-day.start)));
 return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Solar and lunar altitude during the selected local day. Shaded background indicates astronomical darkness; green bars indicate astronomical darkness with Moon below the horizon.">'+
  '<rect x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'" rx="5" fill="#091827"/>'+
  bands+ticks+'<path d="M'+left+' '+y(0)+'H'+right+'" stroke="#9eb8ce" stroke-width="1.5"/>'+
  '<path d="'+path('sun')+'" fill="none" stroke="#ffd27b" stroke-width="2.7" stroke-linejoin="round"/>'+
  '<path d="'+path('moon')+'" fill="none" stroke="#b9d6ff" stroke-width="2.3" stroke-linejoin="round"/>'+
  moonFree+'<line x1="'+x(marker)+'" x2="'+x(marker)+'" y1="'+top+'" y2="'+bottom+'" stroke="#ffffff" stroke-width="1.4" stroke-dasharray="4 4"/>'+
  hours+'</svg>';
}
export function updateObservingOverview(node,date,lat,lon,sun,moonNow,daylightChange){
 if(!node)return;
 const day=observingDay(date,lat,lon);
 const set=(id,value)=>{const el=node.querySelector('#'+id);if(el)el.textContent=value};
 const eventText=events=>events.length?events.map(civilClock).join(' · '):'None on this local day';
 set('observing-date',date.toLocaleDateString('en-CA',{weekday:'long',year:'numeric',month:'long',day:'numeric'}));
 set('observing-dark-hours',fmtHours(day.darkHours));
 set('observing-moonfree-hours',fmtHours(day.moonFreeHours));
 set('observing-dusk',eventText(day.astronomicalDusk));
 set('observing-dawn',eventText(day.astronomicalDawn));
 set('observing-moonrise',eventText(day.moonrise));
 set('observing-moonset',eventText(day.moonset));
 set('observing-moon-phase',moonNow.name+' · '+Math.round(moonNow.illuminated*100)+'% lit');
 set('observing-moon-status',moonNow.alt>=0?'Above horizon · '+moonNow.alt.toFixed(1)+'°':'Below horizon · '+moonNow.alt.toFixed(1)+'°');
 set('observing-sky-state',sun.alt>=0?'Daylight':sun.alt>=-6?'Civil twilight':sun.alt>=-12?'Nautical twilight':sun.alt>=-18?'Astronomical twilight':'Astronomical darkness');
 set('observing-daylight-trend',(daylightChange>0?'+':'')+daylightChange+' min tomorrow');
 set('observing-local-time',civilClock(date)+' local');
 const plot=node.querySelector('#observing-altitude-chart');
 if(plot)plot.innerHTML=observingChartSVG(day,date);
 const summary=day.darkHours===0?'No astronomical darkness on the selected local date.':
  day.moonFreeHours===0?'Astronomical darkness occurs, but the Moon is above the horizon during the sampled dark intervals.':
  'Approximately '+fmtHours(day.moonFreeHours)+' of astronomical darkness with the Moon below the horizon.';
 set('observing-summary',summary);
}
