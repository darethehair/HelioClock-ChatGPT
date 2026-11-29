import test from 'node:test';
import assert from 'node:assert/strict';
import {observingDay,observingChartSVG,civilClock} from '../observing-overview.js';

test('overview samples the full selected local day and reports bounded dark intervals',()=>{
 const chosen=new Date(2026,10,29,18,30);
 const day=observingDay(chosen,49.19,-98.10);
 assert.equal(day.start.getHours(),0);
 assert.equal(day.end.getHours(),0);
 assert.equal(day.end.getDate(),30);
 assert.ok(day.points.length>=90);
 assert.equal(day.points[0].ratio,0);
 assert.equal(day.points.at(-1).ratio,1);
 const hours=(day.end-day.start)/3600000;
 assert.ok(day.darkHours>=0&&day.darkHours<=hours);
 assert.ok(day.moonFreeHours>=0&&day.moonFreeHours<=day.darkHours);
 assert.equal(day.intervals.length,day.points.length-1);
 assert.ok(day.points.some(p=>p.sun>0));
 assert.ok(day.points.some(p=>p.sun<-18));
 const svg=observingChartSVG(day,chosen);
 assert.match(svg,/<svg/);
 assert.match(svg,/Sun altitude|Solar and lunar altitude/i);
 assert.match(svg,/stroke="#ffd27b"/);
 assert.match(svg,/stroke="#b9d6ff"/);
 assert.match(svg,/selected local day/i);
});
test('selected local clock uses 24-hour notation',()=>{
 assert.match(civilClock(new Date(2026,0,1,23,5)),/^23:05$/);
 assert.match(civilClock(new Date(2026,0,1,0,0)),/^00:00$/);
});
test('changing selected observer invalidates cached daily sky geometry',()=>{
 const d=new Date(2026,6,1,20);
 const first=observingDay(d,49.19,-98.1);
 const repeat=observingDay(d,49.19,-98.1);
 const elsewhere=observingDay(d,0,0);
 assert.equal(first,repeat);
 assert.notEqual(first,elsewhere);
});
