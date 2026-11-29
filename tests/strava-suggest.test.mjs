import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clusterRuns,periodForHour,defaultTitle,suggestNewSession} from '../strava-suggest.mjs';
const run=(id,date,time,meters,seconds,name='Corrida matinal')=>({activity_id:id,local_date:date,start_date:`${date}T${time}Z`,distance_m:meters,moving_seconds:seconds,name});
const day26=[run(1,'2026-11-26','13:21:11',2032,597),run(2,'2026-11-26','13:32:32',17,9),run(3,'2026-11-26','13:33:41',6690,1564,'Treino principal'),run(4,'2026-11-26','14:10:44',2021,662)];
const base={activities:day26,linkedIds:new Set(),sessions:[],results:[],uid:'u',hourOf:()=>10};

test('recordings close together are one run, a long gap splits morning from evening',()=>{
 assert.equal(clusterRuns(day26).length,1);
 const split=clusterRuns([run(1,'2026-11-26','07:00:00',5000,1800),run(2,'2026-11-26','19:00:00',5000,1800)]);
 assert.deepEqual(split.map(g=>g.map(a=>a.activity_id)),[[1],[2]]);
 assert.deepEqual(clusterRuns([]),[]);
});
test('period follows the start hour',()=>{
 for(const [h,p] of [[0,'Manhã'],[6,'Manhã'],[11,'Manhã'],[12,'Tarde'],[17,'Tarde'],[18,'Noite'],[23,'Noite']])assert.equal(periodForHour(h),p,String(h));
});
test('default title is the name of the longest recording, with a fallback',()=>{
 assert.equal(defaultTitle(day26),'Treino principal');
 assert.equal(defaultTitle([{distance_m:1,name:'  '}]),'Corrida');assert.equal(defaultTitle([]),'Corrida');
 assert.equal(defaultTitle([{distance_m:1,name:'x'.repeat(300)}]).length,160);
});
test('a day with runs and no workout gets a suggestion, ignoring an accidental 17 m recording',()=>{
 const s=suggestNewSession(base);
 assert.equal(s.date,'2026-11-26');assert.deepEqual(s.rows.map(a=>a.activity_id),[1,3,4]);assert.equal(s.title,'Treino principal');assert.equal(s.period,'Manhã');
});
test('nothing is suggested for linked runs, without a user, or without recordings',()=>{
 assert.equal(suggestNewSession({...base,linkedIds:new Set(['1','2','3','4'])}),null);
 assert.equal(suggestNewSession({...base,uid:null}),null);
 assert.equal(suggestNewSession({...base,activities:[]}),null);
 assert.equal(suggestNewSession({...base,activities:[day26[1]]}),null);
});
test('a workout still waiting for a result that day takes priority over creating a new one',()=>{
 const waiting=[{id:'s',training_date:'2026-11-26',target_user_ids:[]}];
 assert.equal(suggestNewSession({...base,sessions:waiting}),null);
 assert.equal(suggestNewSession({...base,sessions:[{id:'s',training_date:'2026-11-26',target_user_ids:['u']}]}),null);
});
test('a workout that already has a result, or belongs to someone else, does not block the suggestion',()=>{
 const s=[{id:'s',training_date:'2026-11-26',target_user_ids:['u']}];
 assert.ok(suggestNewSession({...base,sessions:s,results:[{session_id:'s',user_id:'u'}]}));
 assert.ok(suggestNewSession({...base,sessions:[{id:'o',training_date:'2026-11-26',target_user_ids:['x']}]}));
});
test('with a morning and an evening run it offers the latest run first, then the other once linked',()=>{
 const two=[run(1,'2026-11-26','07:00:00',5000,1800),run(2,'2026-11-26','19:00:00',8000,2400)];
 assert.deepEqual(suggestNewSession({...base,activities:two}).rows.map(a=>a.activity_id),[2]);
 assert.deepEqual(suggestNewSession({...base,activities:two,linkedIds:new Set(['2'])}).rows.map(a=>a.activity_id),[1]);
});
test('the latest day wins, and a day with a waiting workout is skipped for an older one',()=>{
 const acts=[run(1,'2026-11-24','08:00:00',10000,3000),run(2,'2026-11-26','08:00:00',10000,3000)];
 assert.equal(suggestNewSession({...base,activities:acts}).date,'2026-11-26');
 const waiting=[{id:'s',training_date:'2026-11-26',target_user_ids:[]}];
 assert.equal(suggestNewSession({...base,activities:acts,sessions:waiting}).date,'2026-11-24');
});
test('more than ten recordings in one run are never suggested',()=>{
 const many=Array.from({length:11},(_,i)=>({...run(i+1,'2026-11-26','08:00:00',1000,200),start_date:new Date(Date.UTC(2026,10,26,8,i*4)).toISOString()}));
 assert.equal(suggestNewSession({...base,activities:many}),null);
});
