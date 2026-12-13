import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionCard,athleteCard} from '../cards.mjs';

const session={id:'id',training_date:'2026-10-04',title:'Treino <forte>',period:'Manhã',planned_km:8};
const date='2026-10-08';

test('absence of a visible result has a neutral label and no proxy completion action',()=>{
  const card=sessionCard(session,null,false,true,date);
  assert.match(card,/Sem resultado visível/);
  assert.doesNotMatch(card,/Atrasado|Não realizado|data-result|<forte>/);
  assert.match(sessionCard(session,{status:'skipped'},true,true,date),/Não realizado/);
});

test('a result shows individual metrics and keeps source and device attribution',()=>{
  const card=sessionCard(session,{actual_km:8,duration_seconds:2400,status:'done',source:'strava',source_device:'Garmin <Watch>'},true,true,date);
  for(const text of ['8 km','00:40:00','5:00/km','Strava privado','Garmin &lt;Watch&gt;','Meu resultado'])assert.ok(card.includes(text));
});

test('student progress lists only eight latest results, with no student switcher',()=>{
  const latest=Array.from({length:10},(_,i)=>({session:{...session,title:'Corrida '+i},result:{actual_km:6}}));
  const row={m:{user_id:'a'},done:10,total:12,distance:60,latest};
  const card=athleteCard(row,true,false,{goal:'<b>Meta</b>'},true);
  assert.match(card,/Corrida 7/);
  assert.match(card,/&lt;b&gt;Meta/);
  assert.doesNotMatch(card,/Corrida 8|data-evo-user|<b>Meta/);
});
