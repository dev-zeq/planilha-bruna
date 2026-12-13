import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeAthlete} from '../evolution.mjs';
const sessions=[
 {id:'a',training_date:'2026-12-01',title:'Leve',target_user_ids:['u1']},
 {id:'b',training_date:'2026-12-02',title:'Ritmo',target_user_ids:[]},
 {id:'c',training_date:'2026-12-20',title:'Futuro',target_user_ids:['u1']},
 {id:'d',training_date:'2026-12-03',title:'Outro aluno',target_user_ids:['u2']}];
const results=[
 {session_id:'a',user_id:'u1',status:'done',actual_km:10,duration_seconds:3000,source:'manual'},
 {session_id:'b',user_id:'u1',status:'done',actual_km:5,duration_seconds:1200,source:'strava'},
 {session_id:'d',user_id:'u2',status:'done',actual_km:20,duration_seconds:6000,source:'manual'}];
const run=(viewerId,overrides={})=>summarizeAthlete({sessions,results,athleteId:'u1',viewerId,from:'2026-12-01',to:'2026-12-31',today:'2026-12-10',...overrides});
test('individual: results, paired pace and recent history',()=>{const x=run('u1');assert.equal(x.total,3);assert.equal(x.done,2);assert.equal(x.distance,15);assert.equal(x.paceKm,15);assert.equal(x.paceSeconds,4200);assert.deepEqual(x.latest.map(y=>y.session.id),['b','a']);assert.equal(x.noVisibleResult,0)});
test('admin does not aggregate another athlete’s Strava result',()=>{const x=run('admin');assert.equal(x.done,1);assert.equal(x.distance,10);assert.equal(x.noVisibleResult,1);assert.deepEqual(x.latest.map(y=>y.session.id),['a'])});
test('date bounds and missing paired pace data',()=>{const x=run('u1',{to:'2026-12-01',results:[{...results[0],duration_seconds:null}]});assert.equal(x.total,1);assert.equal(x.distance,10);assert.equal(x.paceKm,0);assert.equal(x.paceSeconds,0)});
test('future sessions do not count as missing results',()=>{const x=run('u1',{results:[]});assert.equal(x.noVisibleResult,2);assert.equal(x.done,0)});
