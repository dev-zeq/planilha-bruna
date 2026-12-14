import {summarizeAthlete} from './evolution.mjs';
import {setupStrava,takeStravaReturn} from './strava-client.mjs';
import {setupPace} from './pace-ui.mjs';
import {makeAdminService} from './admin.mjs';
import {LEGACY_KEY, PERIODS, escapeHTML as esc, isoLocal, monday, durationSeconds, durationText, paceText, numberOrNull, validateLegacy, legacyOperations, legacyUUID, projectSnapshot, lockWithTakeover, sessionState, SESSION_STATES, parsePlan, planOperations} from './core.mjs';

const stravaReturn=takeStravaReturn();
const $=id=>document.getElementById(id);
const URL_API='https://hzcqlygvzxxnvpywzppp.supabase.co';
const PUBLIC_KEY='sb_publishable_CVtGBZ41EnVTtVsD4yu-Ug_AdiK2J-l';
const STRAVA_ORIGINS=['https://treinos.paceplus.app'];
const stravaAvailable=STRAVA_ORIGINS.includes(location.origin)||['127.0.0.1','localhost'].includes(location.hostname);
let goals=[],goalsAvailable=false,goalVersion=0,goalUser=null,studentQuery='';
let isAdmin=false;let stravaUI=null;let client,user=null,group=null,members=[],base={sessions:[],results:[]},week=monday(),viewing=null,tab='week',rankRange='week',syncing=false,refreshAgain=false,generation=0,refreshPromise=null,authMode='login',formVersion=0,resultVersion=0;
const snapshotKey=uid=>`treinos:cloud:v2:${uid}`;
const queueKey=uid=>`treinos:queue:v2:${uid}`;
const read=(key,fallback)=>{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);};
const queue=uid=>read(queueKey(uid),[]);
function write(key,value){localStorage.setItem(key,JSON.stringify(value));}
// Routine confirmations stay available to screen readers; the header pill shows the state.
function message(text,error=false,quiet=false){const el=$('statusMessage');el.textContent=text;el.classList.toggle('error',error);el.classList.toggle('quiet',quiet&&!error);updateSync();}
function errorText(error){
 const m=error?.message||String(error);
 if(/Invalid login credentials/i.test(m))return 'E-mail ou senha incorretos.';
 if(/Email not confirmed/i.test(m))return 'Confirme seu e-mail antes de entrar.';
 if(/email address not authorized|email_provider_disabled|sending confirmation email/i.test(m))return 'O envio de confirmação ainda precisa ser configurado pelo responsável do aplicativo. Seus dados antigos continuam preservados.';
 if(/rate limit/i.test(m))return 'Limite de tentativas atingido. Aguarde alguns minutos.';
 if(/CONFLICT/.test(m))return 'Há uma alteração mais recente. Exporte as pendências, descarte a operação em conflito e refaça a edição com os dados atuais.';
 if(/Lock broken|steal/i.test(m))return 'Outra janela do aplicativo assumiu a sincronização. Toque em Atualizar agenda se os dados não aparecerem.';
 if(/fetch|network|offline/i.test(m))return 'Sem conexão com o servidor. Seus dados locais e pendências foram preservados.';
 return m;
}
async function guarded(fn,button){
 if(button)button.disabled=true;
 try{await fn();}catch(e){message(errorText(e),true);}finally{if(button)button.disabled=false;}
}
// A full sync may legitimately hold its lock across several slow requests; queue edits are instant.
function lock(name,fn){return lockWithTakeover(name,fn,name.startsWith('treinos-sync-')?90000:8000);}
async function editQueue(uid,fn){return lock('treinos-queue-'+uid,()=>{const q=queue(uid);const next=fn(q)||q;write(queueKey(uid),next);return next;});}
function view(){return projectSnapshot(base,user?queue(user.id):[],user?.id);}
function download(data,name){const url=window.URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>window.URL.revokeObjectURL(url),2000);}
const weekdayLong=new Intl.DateTimeFormat('pt-BR',{weekday:'long'});
const weekdayShort=new Intl.DateTimeFormat('pt-BR',{weekday:'short'});
const monthLong=new Intl.DateTimeFormat('pt-BR',{month:'long'});
const monthShort=new Intl.DateTimeFormat('pt-BR',{month:'short'});
const searchKey=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
const cap=text=>text.charAt(0).toUpperCase()+text.slice(1);
const addDays=(date,n)=>{const d=new Date(date);d.setDate(d.getDate()+n);return d;};
const fmtKm=value=>(Number(value)||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
const periodOrder=p=>{const i=PERIODS.indexOf(p);return i<0?PERIODS.length:i;};
const initials=name=>{const parts=String(name||'').trim().split(/\s+/).filter(Boolean);if(!parts.length)return '?';return (parts.length>1?parts[0][0]+parts[parts.length-1][0]:parts[0].slice(0,2)).toUpperCase();};
const toneOf=uid=>Math.max(0,members.findIndex(x=>x.user_id===uid))%4;
function countdownData(iso,todayISO){
 if(!iso)return null;
 const a=new Date(todayISO+'T12:00:00'),b=new Date(iso+'T12:00:00');
 const diff=Math.round((b-a)/86400000);
 if(diff>1)return {num:String(diff),unit:'dias',label:`Faltam ${diff} dias`,soon:diff<=21};
 if(diff===1)return {num:'1',unit:'dia',label:'É amanhã',soon:true};
 if(diff===0)return {num:'0',unit:'hoje',label:'Dia da prova',soon:true};
 return {num:'✓',unit:'passou',label:'Data passada',soon:false};
}
// Skip DOM writes when nothing changed, so the 20 s poll never closes an open menu.
const htmlCache=new WeakMap();
function setHTML(el,html){if(htmlCache.get(el)!==html){el.innerHTML=html;htmlCache.set(el,html);}}
function weekLabel(start,end){
 const year=end.getFullYear()!==new Date().getFullYear()?' de '+end.getFullYear():'';
 if(start.getMonth()===end.getMonth())return `${start.getDate()} a ${end.getDate()} de ${monthLong.format(end)}${year}`;
 return `${start.getDate()} de ${monthShort.format(start).replace('.','')} a ${end.getDate()} de ${monthShort.format(end).replace('.','')}${year}`;
}
function updateSync(){
 const el=$('syncState');
 if(!user||!group){el.hidden=true;return;}
 const q=queue(user.id);
 const [text,kind]=!navigator.onLine?['Sem internet','warn']
  :q.some(o=>o.error)?['Revisar pendências','bad']
  :q.length?[`${q.length} pendente${q.length>1?'s':''}`,'warn']
  :syncing?['Sincronizando…','']
  :['Em dia','ok'];
 el.hidden=false;el.textContent=text;el.className='sync '+kind;
}
function workoutDirections(description){
 const text=String(description||'').trim();
 if(!text)return '';
 const chars=Array.from(text);
 if(chars.length<=180&&text.split('\n').length<=3)return `<p class="desc">${esc(text)}</p>`;
 const teaser=chars.slice(0,160).join('').split('\n').slice(0,2).join(' ').trim();
 return `<details class="workout-directions">
  <summary><span class="directions-preview">${esc(teaser)}…</span><span class="directions-open">Ver orientação completa</span><span class="directions-close">Recolher orientação</span></summary>
  <p class="desc">${esc(text)}</p>
 </details>`;
}

function weeklyDistance(v, athleteId, now){
 const current=monday(now);
 const first=addDays(current,-49);
 const today=isoLocal(now);
 const buckets=Array.from({length:8},(_,i)=>({start:isoLocal(addDays(first,i*7)),km:0}));
 const {latest}=summarizeAthlete({sessions:v.sessions,results:v.results,athleteId,viewerId:user.id,from:buckets[0].start,to:today,today});
 for(const {session,result} of latest){
  const km=Number(result.actual_km);
  if(Number.isFinite(km)&&km>0)buckets.findLast(b=>b.start<=session.training_date).km+=km;
 }
 const max=Math.max(1,...buckets.map(b=>b.km));
 const label=b=>b.start.slice(8,10)+'/'+b.start.slice(5,7);
 const chartLabel=buckets.map(b=>label(b)+': '+fmtKm(b.km)+' km').join(', ');
 return `<section class="volume-chart">
  <h3>Volume de corrida</h3>
  <p>Quilômetros registrados nas últimas 8 semanas</p>
  <div class="volume-plot" role="img" aria-label="${esc(chartLabel)}">
   ${buckets.map((b,i)=>`<div class="volume-week${i===7?' current':''}" aria-hidden="true">
    <span class="volume-value">${esc(fmtKm(Math.round(b.km)))}</span>
    <div class="volume-track"><i style="height:${Math.round(b.km/max*100)}%"></i></div>
    <span>${i===7?'Atual':esc(label(b))}</span>
   </div>`).join('')}
  </div>
 </section>`;
}

function sessionCard(s,result,own,stravaPrivate,todayISO){
 const done=result?.status==='done',state=sessionState(s,result,todayISO);
 const tag=s.pending?'Aguardando envio':SESSION_STATES[state];
 const periodTone=s.period==='Manhã'?'morning':s.period==='Tarde'?'afternoon':s.period==='Noite'?'night':'';
 const chips=[s.period!=='Não definido'?`<span class="chip ${periodTone}"><i class="chip-dot" aria-hidden="true"></i>${esc(s.period)}</span>`:'',s.planned_km!=null?`<span class="chip km-plan">${esc(fmtKm(s.planned_km)+' km planejados')}</span>`:''].filter(Boolean).join('');
 let outcome='';
 if(done){
  const metrics=[];
  if(result.actual_km!=null)metrics.push(['Distância',fmtKm(result.actual_km)+' km','km']);
  if(result.duration_seconds!=null){
   metrics.push(['Tempo',durationText(result.duration_seconds),'time']);
   const pace=paceText(result.actual_km,result.duration_seconds);
   if(pace!=='—')metrics.push(['Pace',pace,'pace']);
  }
  const meta=[];
  if(result.source==='strava')meta.push(['res-strava',stravaPrivate?'Strava (privado)':'Strava']);
  // Credit the recording device, as the Strava API policy requires for Garmin data.
  if(result.source_device)meta.push(['res-device',result.source_device]);
  if(result.pending)meta.push(['res-pending','envio pendente']);
  const metricsHtml=metrics.length
   ?`<div class="res-metrics">${metrics.map(([lbl,val,tone])=>`<div class="res-metric ${tone}"><span>${esc(lbl)}</span><strong>${esc(val)}</strong></div>`).join('')}</div>`
   :'<div class="res-simple"><span class="res-pill res-done">✓ Treino concluído</span></div>';
  const metaHtml=meta.length?`<div class="res-meta">${meta.map(([cls,txt])=>`<span class="res-pill ${cls}">${esc(txt)}</span>`).join('')}</div>`:'';
  outcome=`<div class="result ok">${metricsHtml}${metaHtml}</div>`;
 }else if(result?.status==='skipped')outcome=`<p class="result skip">Não realizado${result.pending?' · envio pendente':''}</p>`;
 else if(!own)outcome='<p class="result none">Sem registro visível</p>';
 if(result?.notes)outcome+=`<p class="notes">${esc(result.notes)}</p>`;
 const ctaSecondary=(result&&result.status!=='planned')||state==='planned'||state==='open'||state==='late';
 return `<article class="entry ${state}"><div class="head"><strong class="entry-title">${esc(s.title)}</strong>${tag?`<span class="tag${s.pending?' pending':' '+state}">${esc(tag)}</span>`:''}<details class="menu"><summary aria-label="Mais ações">⋯</summary><div><button class="secondary" data-edit="${s.id}">Editar</button><button class="danger" data-delete="${s.id}">Excluir</button></div></details></div>${chips?`<div class="meta">${chips}</div>`:''}${workoutDirections(s.description)}${outcome}${own?`<button class="full${ctaSecondary?' secondary':''}" data-result="${s.id}">${done?'Meu resultado':'Concluir treino'}</button>`:''}</article>`;
}
function render(){
 if(!user||!group)return;
 // Each account opens on its own schedule; another athlete is shown only on request.
 if(!members.some(m=>m.user_id===viewing))viewing=user.id;
 const own=viewing===user.id,q=queue(user.id),v=view(),end=addDays(week,6),from=isoLocal(week),to=isoLocal(end),todayISO=isoLocal(new Date());
 const meName=members.find(m=>m.user_id===user.id)?.display_name||user.email;
 $('accountName').textContent=meName;
 if($('accountAvatar')){$('accountAvatar').textContent=initials(meName);$('accountAvatar').dataset.tone=String(toneOf(user.id));}
 const viewName=members.find(m=>m.user_id===viewing)?.display_name||'aluno';
 $('viewingStudent').hidden=own;
 $('viewingStudentName').textContent=own?'':'Planilha de '+viewName;
 if($('viewingStudentAvatar')){$('viewingStudentAvatar').textContent=own?'':initials(viewName);$('viewingStudentAvatar').dataset.tone=String(toneOf(viewing));}
 const people=[...members].sort((a,b)=>(b.user_id===user.id)-(a.user_id===user.id));
 setHTML($('filters'),people.map(m=>{const tone=Math.max(0,members.findIndex(x=>x.user_id===m.user_id))%4;return `<button data-filter="${esc(m.user_id)}" data-tone="${tone}" class="${viewing===m.user_id?'active':''}" aria-pressed="${viewing===m.user_id}"><span class="dot" aria-hidden="true"></span>${esc(m.display_name)}</button>`;}).join(''));
 $('period').textContent=weekLabel(week,end);
 $('today').hidden=isoLocal(monday())===from;
 const sessions=v.sessions.filter(s=>s.training_date>=from&&s.training_date<=to&&(!s.target_user_ids.length||s.target_user_ids.includes(viewing)));
 const resultOf=s=>v.results.find(r=>r.session_id===s.id&&r.user_id===viewing);
 const stravaPrivate=!members.find(m=>m.user_id===viewing)?.strava_shared_at;
 const done=sessions.filter(s=>resultOf(s)?.status==='done');
 const plannedTotal=sessions.reduce((sum,s)=>sum+(Number(s.planned_km)||0),0);
 const nextRace=own&&goalsAvailable?goals.find(g=>g.user_id===user.id):null;
 const race=nextRace?.race_date>=todayISO?countdownData(nextRace.race_date,todayISO):null;
 $('weekRace').hidden=!race||!nextRace?.race_name;
 $('weekRaceName').textContent=race?nextRace.race_name:'';
 $('weekRaceTime').textContent=race?race.label:'';
 const pct=sessions.length?Math.round(done.length/sessions.length*100):0;
 $('summaryDone').textContent=sessions.length?`${done.length} de ${sessions.length} ${sessions.length===1?'feito':'feitos'}`:'Nenhum treino nesta semana';
 $('summaryKm').textContent=fmtKm(done.reduce((sum,s)=>sum+(Number(resultOf(s).actual_km)||0),0))+' km';
 if($('summarySub'))$('summarySub').textContent=plannedTotal>0?`${fmtKm(plannedTotal)} km planejados`:(sessions.length?`${pct}% da semana`:'');
 $('summaryBar').style.width=pct+'%';
 const days=Array.from({length:7},(_,i)=>{
  const date=addDays(week,i),iso=isoLocal(date);
  const rows=sessions.filter(s=>s.training_date===iso).sort((a,b)=>periodOrder(a.period)-periodOrder(b.period)||a.id.localeCompare(b.id));
  return {date,iso,rows,name:weekdayLong.format(date).replace('-feira','')};
 });
 setHTML($('strip'),days.map(d=>{
  const states=d.rows.map(s=>sessionState(s,resultOf(s),todayISO));
  const state=!states.length?'':states.includes('late')?'late':states.every(x=>x==='done'||x==='skipped')?'ok':'todo';
  const label=`${d.name} ${d.date.getDate()}: ${d.rows.length?d.rows.length+' treino(s)':'sem treino, tocar para planejar'}`;
  return `<button data-day="${d.iso}" class="${state}${d.iso===todayISO?' today':''}" aria-label="${esc(label)}">${esc(weekdayShort.format(d.date).replace('.',''))}<b>${d.date.getDate()}</b><i></i></button>`;
 }).join(''));
 const empty=days.filter(d=>!d.rows.length).map(d=>d.name);
 const emptyText=empty.length===7?'Nenhum treino nesta semana. Toque em um dia ou em Novo treino para planejar.'
  :empty.length?cap(empty.length>1?empty.slice(0,-1).join(', ')+' e '+empty.at(-1):empty[0])+' sem treino'
  :'';
 const scheduled=days.filter(d=>d.rows.length);
 const isCurrentWeek=from<=todayISO&&todayISO<=to;
 const upcoming=isCurrentWeek?scheduled.filter(d=>d.iso>=todayISO):scheduled;
 const past=isCurrentWeek?scheduled.filter(d=>d.iso<todayISO):[];
 const renderDay=d=>`<section class="day${d.iso===todayISO?' is-today':''}" id="day-${d.iso}"><h2><span class="day-num">${String(d.date.getDate()).padStart(2,'0')}</span>${d.iso===todayISO?'<span class="day-today">Hoje</span>':''}<span class="day-name">${esc(cap(d.name))}</span><span class="day-count">${d.rows.length} ${d.rows.length===1?'treino':'treinos'}</span></h2>${d.rows.map(s=>sessionCard(s,resultOf(s),own,stravaPrivate,todayISO)).join('')}</section>`;
 setHTML($('days'),upcoming.map(renderDay).join('')+
  (past.length?`<h2 class="past-days-title">Dias anteriores</h2>${past.map(renderDay).join('')}`:'')+
  (emptyText?`<p class="empty-days">${esc(emptyText)}</p>`:''));
 $('queuePanel').hidden=!q.length;
 setHTML($('queuePanel'),`<strong>${q.length} operação(ões) pendente(s) neste aparelho</strong><p>Os dados abaixo ainda precisam ser confirmados pelo servidor.</p>${q.some(o=>o.error)?'<p>Uma operação parou a fila. Exporte as pendências antes de descartá-la. Depois revise o treino atualizado.</p>':''}<ul>${q.filter(o=>o.error).map(o=>`<li>${esc(o.body.data.title||o.body.kind)}: ${esc(o.error)} <button class="danger small" data-discard="${o.id}">Descartar esta operação</button></li>`).join('')}</ul><div class="actions"><button id="sendPending">Tentar enviar</button><button class="secondary" id="backupPending">Exportar pendências</button></div>`);
 if(tab==='rank')renderRank();
 updateSync();
}
function renderRank(){
 if(!user||!group)return;
 const v=view(),now=new Date(),year=now.getFullYear(),todayISO=isoLocal(now);let from,to,label;
 if(rankRange==='week'){const start=monday();from=isoLocal(start);to=isoLocal(addDays(start,6));label='Semana de '+weekLabel(start,addDays(start,6));}
 else if(rankRange==='month'){from=isoLocal(new Date(year,now.getMonth(),1));to=isoLocal(new Date(year,now.getMonth()+1,0));label=cap(monthLong.format(now))+' de '+year;}
 else{from=year+'-01-01';to=year+'-12-31';label='Ano de '+year;}
 for(const b of $('rankPeriod').querySelectorAll('button')){b.classList.toggle('active',b.dataset.rank===rankRange);b.setAttribute('aria-pressed',b.dataset.rank===rankRange);}
 $('rankLabel').textContent=label;
 const searchWrap=$('studentSearchWrap');
 if(searchWrap)searchWrap.hidden=!isAdmin||members.length<=1;
 const query=isAdmin?searchKey(studentQuery.trim()):'';
 const dateLabel=iso=>iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4);
 $('manageAthletes').hidden=!isAdmin;
 const allRows=(isAdmin?members:members.filter(m=>m.user_id===user.id)).map(m=>({
  m,...summarizeAthlete({sessions:v.sessions,results:v.results,athleteId:m.user_id,viewerId:user.id,from,to,today:todayISO})
 })).sort((a,b)=>a.m.display_name.localeCompare(b.m.display_name));
 const rows=query?allRows.filter(x=>searchKey(x.m.display_name).includes(query)):allRows;
 if($('rankCount')){$('rankCount').hidden=!isAdmin;$('rankCount').textContent=isAdmin?`${rows.length} de ${allRows.length} ${allRows.length===1?'aluno':'alunos'}`:'';}
 $('rankList').classList.toggle('is-admin',isAdmin);
 if(!rows.length){
  setHTML($('rankList'),'<li class="note evo-empty"><p class="hint">Nenhum aluno encontrado para “'+esc(studentQuery.trim())+'”.</p></li>');
 }else{
  setHTML($('rankList'),rows.map(({m,total,done,distance,paceKm,paceSeconds,noVisibleResult,latest})=>{
   const own=m.user_id===user.id;
   const pct=total?Math.round(done/total*100):0;
   const last=latest.length?dateLabel(latest[0].session.training_date):'sem registro no período';
   const goal=goals.find(g=>g.user_id===m.user_id);
   const countdown=goal?.race_date?countdownData(goal.race_date,todayISO):null;
   const head=`<div class="evo-head"><div class="evo-identity"><span class="avatar md" data-tone="${toneOf(m.user_id)}" aria-hidden="true">${esc(initials(m.display_name))}</span><div class="evo-title-wrap"><div class="evo-title-row"><strong>${esc(isAdmin?m.display_name:'Minha evolução')}</strong>${isAdmin&&own?'<span class="me-tag">Você</span>':''}</div>${isAdmin?`<span class="evo-sub">Último registro: ${esc(last)}</span>`:`<span class="evo-sub">${esc(m.display_name)}</span>`}</div></div>${total?`<span class="evo-pct">${pct}%</span>`:''}</div>`;
   const kpis=`<div class="evo-kpis"><div class="evo-kpi accent"><span class="evo-kpi-label">Distância</span><strong class="evo-kpi-val">${esc(fmtKm(distance))}<small> km</small></strong><span class="evo-kpi-sub">com distância registrada</span></div><div class="evo-kpi"><span class="evo-kpi-label">Concluídos</span><strong class="evo-kpi-val">${done}<small> / ${total}</small></strong><span class="evo-kpi-sub">treinos com conclusão visível</span></div>${own&&paceKm>0?`<div class="evo-kpi pace-tile"><span class="evo-kpi-label">Pace médio</span><strong class="evo-kpi-val">${esc(paceText(paceKm,paceSeconds))}</strong><span class="evo-kpi-sub">registros com distância e tempo</span></div>`:''}${isAdmin?`<div class="evo-kpi muted"><span class="evo-kpi-label">Até hoje</span><strong class="evo-kpi-val">${noVisibleResult}</strong><span class="evo-kpi-sub">sem resultado visível</span></div>`:''}</div>`;
   const bar=total?`<div class="evo-progress"><div class="progress"><div style="width:${pct}%"></div></div></div>`:'';
   const goalBox=goalsAvailable
    ?`<div class="evo-goal${countdown?.soon?' is-soon':''}"><div class="evo-goal-head"><span class="evo-kicker">Objetivo e próxima prova</span>${countdown?`<span class="countdown-pill${countdown.soon?' soon':''}">${esc(countdown.label)}</span>`:''}</div><div class="evo-goal-body"><div class="evo-goal-grid"><div class="evo-goal-item"><span class="evo-field-label">Objetivo</span><p class="evo-field-value${goal?.goal?'':' empty'}">${esc(goal?.goal||'Não cadastrado')}</p></div><div class="evo-goal-item"><span class="evo-field-label">Próxima prova</span><p class="evo-field-value${goal?.race_name?'':' empty'}">${esc(goal?.race_name||'Não cadastrada')}${goal?.race_date?` <span class="evo-race-date">· ${esc(dateLabel(goal.race_date))}</span>`:''}</p></div></div>${countdown?`<div class="race-ticket" aria-hidden="true"><strong>${esc(countdown.num)}</strong><span>${esc(countdown.unit)}</span></div>`:''}</div></div>`
    :`<div class="evo-goal unavailable"><p class="hint">Objetivo e prova indisponíveis. Atualize quando estiver conectado.</p></div>`;
   const actions=(isAdmin||goalsAvailable)?`<div class="evo-actions">${isAdmin?`<button type="button" class="evo-open-btn" data-evo-user="${esc(m.user_id)}">Ver planilha</button>`:''}${goalsAvailable?`<button type="button" class="secondary" data-goal-user="${esc(m.user_id)}">Editar objetivo e prova</button>`:''}</div>`:'';
   const history=own?`<div class="evo-history"><div class="evo-history-head"><strong>Histórico no período</strong>${latest.length?`<span class="evo-history-count">${Math.min(latest.length,8)}${latest.length>8?' recentes':''}</span>`:''}</div>${latest.length?`<div class="evo-history-list">${latest.slice(0,8).map(({session,result})=>{
    const nums=[];
    if(result.actual_km!=null)nums.push(fmtKm(result.actual_km)+' km');
    if(result.actual_km>0&&result.duration_seconds>0)nums.push(paceText(result.actual_km,result.duration_seconds));
    const tags=[];
    if(result.source==='strava')tags.push('Strava');
    if(result.source_device)tags.push(result.source_device);
    if(result.pending)tags.push('envio pendente');
    return `<div class="evo-history-row"><span class="evo-history-date">${esc(dateLabel(session.training_date).slice(0,5))}</span><div class="evo-history-main"><span class="evo-history-title">${esc(session.title)}</span>${tags.length?`<small>${esc(tags.join(' · '))}</small>`:''}</div>${nums.length?`<span class="evo-history-metrics">${esc(nums.join(' · '))}</span>`:''}</div>`;
   }).join('')}</div>`:'<p class="hint evo-history-empty">Nenhum treino concluído com resultado disponível neste período.</p>'}</div>`:'';
   const chart=weeklyDistance(v,m.user_id,now);
   if(!isAdmin)return `<li class="note evo-card">${head}${kpis}${bar}${chart}${goalBox}${actions}${history}</li>`;
   const compact=`<dl class="athlete-stats">
    <div><dt>Concluídos</dt><dd>${done}/${total}</dd></div>
    <div><dt>Distância</dt><dd>${esc(fmtKm(distance))} km</dd></div>
    <div><dt>Sem resultado visível</dt><dd>${noVisibleResult}</dd></div>
   </dl>`;
   const raceLine=goal?.race_name?`<p class="athlete-race">${esc(goal.race_name)}${countdown?` <span>· ${esc(countdown.label)}</span>`:''}</p>`:'';
   const openPlan=`<button type="button" class="evo-open-btn" data-evo-user="${esc(m.user_id)}">${own?'Minha planilha':'Ver planilha'}</button>`;
   const editGoal=goalsAvailable?`<button type="button" class="secondary" data-goal-user="${esc(m.user_id)}">Editar objetivo e prova</button>`:'';
   return `<li class="note evo-card athlete-card">${head}${compact}${raceLine}${openPlan}
    <details class="athlete-details"><summary>Acompanhamento e objetivo</summary>
     ${chart}${goalBox}${editGoal}${history}
    </details>
   </li>`;
  }).join(''));
 }
 $('evolutionHint').textContent=isAdmin?'Treinos sem resultado visível não são necessariamente treinos perdidos. Resultados do Strava de outros alunos não entram neste resumo.':'O histórico mostra até oito treinos concluídos no período. O pace médio usa apenas os registros com tempo e distância.';
}
function setTab(name){
 tab=name;
 for(const [id,key] of [['tabWeek','week'],['tabRank','rank'],['tabPace','pace'],['tabStrava','strava'],['tabAccount','account']])$(id).hidden=key!==name;
 for(const b of $('tabs').querySelectorAll('button')){const on=b.dataset.tab===name;b.classList.toggle('active',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
 if(name==='rank')renderRank();
 if(name==='strava')stravaUI?.show();
 window.scrollTo(0,0);
}
async function enqueueMany(bodies){
 if(!user||!group)throw Error('Entre no grupo antes de salvar.');
 const uid=user.id;
 const ops=await Promise.all(bodies.map(async body=>({id:body.kind==='import'||body.legacy?await legacyUUID(group,body.kind+':'+(body.data.id||body.data.session_id)+':'+uid):crypto.randomUUID(),body})));
 await editQueue(uid,q=>q.concat(ops.filter(op=>!q.some(existing=>existing.id===op.id))));
 if(user?.id!==uid)return;
 render();message('Alteração guardada neste aparelho. Aguardando confirmação do servidor.');
 // A sync already past its send loop would leave this operation waiting for the next poll.
 if(refreshPromise)refreshAgain=true;
 void guarded(()=>refresh(true));
}
// Creates a workout and waits until the server has it, so a result can be linked right after.
async function createSessionConfirmed(fields){
 if(!user||!group)throw Error('Entre no grupo antes de salvar.');
 const uid=user.id,id=crypto.randomUUID();
 await enqueueMany([{kind:'create',version:0,data:{id,group_id:group,...fields,state:'planned'}}]);
 for(let i=0;i<4;i++){
  await refresh(true);
  const op=queue(uid).find(o=>o.body.data?.id===id);
  if(!op)return id;
  if(op.error)throw Error(op.error);
 }
 throw Error('Não foi possível enviar o novo treino agora. Ele ficou pendente neste aparelho; vincule de novo quando houver conexão.');
}
function check(result){if(result.error)throw result.error;return result.data;}
async function paged(table,setup){
 const rows=[];for(let start=0;;start+=500){const data=check(await setup(client.from(table).select('*')).range(start,start+499));rows.push(...data);if(data.length<500)return rows;}
}
async function refresh(send=true){
 if(refreshPromise)return refreshPromise;
 const uid=user?.id,gid=group,gen=generation;
 if(!uid||!gid)return;
 refreshPromise=lock('treinos-sync-'+uid,async()=>{
  if(!navigator.onLine){goals=[];goalsAvailable=false;message('Sem internet — exibindo a última cópia deste aparelho. Alterações ficam pendentes.');render();return;}
  syncing=true;message('Sincronizando agenda…',false,true);
  const current=()=>user?.id===uid&&generation===gen;
  if(send){
   while(current()){
    const op=queue(uid)[0];if(!op)break;
    if(op.error)break;
    const {error,status}=await client.rpc('apply_training_operation',{op_id:op.id,body:op.body});
    if(!current())return;
    if(error){
     const transient=/fetch|network|timeout|JWT|session/i.test(error.message)||!navigator.onLine||Number(status)>=500||Number(status)===429;
     if(!transient)await editQueue(uid,q=>q.map(o=>o.id===op.id?{...o,error:errorText(error)}:o));
     message(errorText(error),true);break;
    }
    await editQueue(uid,q=>q.filter(o=>o.id!==op.id));
   }
  }
  const ms=check(await client.from('training_members').select('*').eq('group_id',gid).order('display_name'));
  if(!current())return;
  if(!ms.some(m=>m.user_id===uid)){
   localStorage.removeItem(snapshotKey(uid));base={sessions:[],results:[]};group=null;members=[];showPanel('access');throw Error('Seu acesso ao grupo foi removido.');
  }
  const sessions=await paged('training_sessions',q=>q.eq('group_id',gid).is('deleted_at',null).order('id'));
  // Results are filtered by the joined group, rather than fetching other groups.
  const results=[];
  for(let i=0;i<sessions.length;i+=100){
   results.push(...await paged('training_results',q=>q.in('session_id',sessions.slice(i,i+100).map(s=>s.id)).order('session_id').order('user_id')));
  }
  if(!current())return;
  const goalResult=await client.from('training_athlete_goals').select('*').eq('group_id',gid);
  if(!current())return;
  goalsAvailable=!goalResult.error;goals=goalResult.error?[]:goalResult.data;
  members=ms;base={sessions,results};write(snapshotKey(uid),{group:gid,members,base,savedAt:new Date().toISOString()});
  render();const pending=queue(uid);
  message(pending.length?`${pending.length} operação(ões) aguardando envio ou revisão.`:'Agenda atualizada. Todas as alterações foram confirmadas.',pending.some(o=>o.error),!pending.length);
 }).finally(()=>{
  refreshPromise=null;syncing=false;updateSync();
  if(refreshAgain){refreshAgain=false;if(user?.id===uid&&navigator.onLine)void guarded(()=>refresh(true));}
 });
 return refreshPromise;
}
function showPanel(name){for(const id of ['auth','access','app'])$(id+'Panel').hidden=id!==name;for(const id of ['exportCloud','migrate','importBtn'])$(id).hidden=name!=='app';}
async function handleSession(session){
 const uid=session?.user?.id;
 if(uid===user?.id&&group)return;
 $('adminPanel').hidden=true;$('adminStudents').replaceChildren();
 generation++;goals=[];goalsAvailable=false;goalUser=null;stravaUI?.reset();applyRole(false);const previousRefresh=refreshPromise;user=session?.user||null;group=null;members=[];base={sessions:[],results:[]};viewing=null;setTab('week');
 setHTML($('days'),'');setHTML($('queuePanel'),'');updateSync();$('email').value='';$('password').value='';
 if(!user){showPanel('auth');message('Entre para acessar a agenda compartilhada.');return;}
 const gen=generation;
 if(!navigator.onLine){
  const saved=read(snapshotKey(uid),null);
  if(saved){group=saved.group;members=saved.members;base=saved.base;showPanel('app');render();message('Sem internet — última cópia neste aparelho. O acesso será revalidado ao conectar.');return;}
  showPanel('access');message('Conecte-se à internet para verificar seu acesso.',true);return;
 }
 message('Verificando seu acesso ao grupo…');
 check(await client.rpc('claim_training_invitation'));
 const membership=check(await client.from('training_members').select('*').eq('user_id',uid).order('created_at').limit(1));
 if(gen!==generation)return;
 if(!membership.length){localStorage.removeItem(snapshotKey(uid));showPanel('access');message('E-mail sem autorização para o grupo ou confirmação pendente.');return;}
 if(previousRefresh)await previousRefresh.catch(()=>{});if(gen!==generation)return;group=membership[0].group_id;showPanel('app');await refresh(true);await loadAdminPanel(gen);await stravaUI?.load();
}
function applyRole(admin){
 isAdmin=admin;
 $('rankTabLabel').textContent=admin?'Alunos':'Evolução';
 $('evolutionHeading').textContent=admin?'Alunos':'Minha evolução';
 $('backupNote').hidden=!admin;
 if($('accountRoleBadge')){$('accountRoleBadge').textContent=admin?'Administrador':'Atleta';$('accountRoleBadge').classList.toggle('is-admin',admin);}
 if(!admin&&$('studentSearch')){$('studentSearch').value='';studentQuery='';}
}
async function loadAdminPanel(gen){
 const panel=$('adminPanel');panel.hidden=true;$('adminStudents').replaceChildren();applyRole(false);
 if(!client||!user||!group)return;
 try{
  const service=makeAdminService(client);
  const admin=await service.isAdmin();if(gen!==generation)return;
  applyRole(admin);if(!admin)return;
  const students=await service.students();if(gen!==generation)return;
  const container=$('adminStudents');
  for(const student of students){
   const pending=student.status==='pendente';
   const row=document.createElement('div');row.className='admin-student-row'+(pending?' is-pending':'');
   const info=document.createElement('div');info.className='admin-student-info';
   const av=document.createElement('span');av.className='avatar sm';av.setAttribute('aria-hidden','true');
   av.textContent=initials(student.display_name);
   if(student.user_id)av.dataset.tone=String(toneOf(student.user_id));
   const textWrap=document.createElement('div');textWrap.className='admin-student-text';
   const label=document.createElement('span');label.className='admin-student-name';
   label.textContent=student.display_name+(pending?' — aguardando cadastro':'');
   const badge=document.createElement('span');badge.className='student-status '+(pending?'pending':'active');
   badge.textContent=pending?'Pendente':'Ativo';
   textWrap.append(label,badge);
   info.append(av,textWrap);
   row.append(info);
   if(student.user_id&&members.some(m=>m.user_id===student.user_id)){
    const button=document.createElement('button');button.type='button';button.className='secondary small';
    button.textContent='Ver planilha';
    button.addEventListener('click',()=>{viewing=student.user_id;setTab('week');render();});
    row.append(button);
   }
   container.append(row);
  }
  panel.hidden=false;
 }catch(error){if(gen===generation)message('Não foi possível carregar a administração: '+errorText(error),true);}
}
$('studentForm').onsubmit=e=>{e.preventDefault();void guarded(async()=>{
 if(!client||!isAdmin)throw Error('Acesso restrito a administradores.');
 const name=$('studentName').value.trim();
 await makeAdminService(client).authorizeStudent(name,$('studentEmail').value);
 $('studentForm').reset();
 message('Acesso autorizado. Peça para '+name+' criar a conta com o e-mail informado e confirmar pelo link recebido.');
 await loadAdminPanel(generation);
},$('studentSubmit'));};
function setAuthMode(mode){authMode=mode;$('authTitle').textContent=({login:'Sua agenda de treinos',signup:'Criar minha conta',recover:'Recuperar senha',password:'Definir nova senha'})[mode];$('authSubmit').textContent=({login:'Entrar',signup:'Cadastrar',recover:'Enviar link de recuperação',password:'Salvar nova senha'})[mode];$('passwordLabel').hidden=mode==='recover';$('password').required=mode!=='recover';$('password').autocomplete=mode==='login'?'current-password':'new-password';$('email').parentElement.hidden=mode==='password';$('email').required=mode!=='password';$('signup').hidden=mode!=='login';$('recover').hidden=mode!=='login';$('backLogin').hidden=mode==='login'||mode==='password';$('authMessage').textContent='';}
function openSession(id,date){
 const s=view().sessions.find(s=>s.id===id);formVersion=s?.version||0;$('sessionForm').reset();$('sessionTitle').textContent=s?'Editar treino':'Novo treino';$('sessionId').value=s?.id||'';const today=isoLocal(new Date()),inWeek=today>=isoLocal(week)&&today<=isoLocal(addDays(week,6));$('trainingDate').value=s?.training_date||date||(inWeek?today:isoLocal(week));$('periodInput').value=s?.period||'Não definido';$('titleInput').value=s?.title||'';$('descriptionInput').value=s?.description||'';$('plannedInput').value=s?.planned_km??'';$('stateInput').value=s?.state||'planned';$('targets').innerHTML=members.map(m=>`<label><input type="checkbox" value="${m.user_id}" ${(s?s.target_user_ids.includes(m.user_id):m.user_id===viewing)?'checked':''}>${esc(m.display_name)}</label>`).join('');$('sessionDialog').showModal();
}
function openResult(id){const v=view(),s=v.sessions.find(s=>s.id===id),r=v.results.find(r=>r.session_id===id&&r.user_id===user.id);if(!s)return;resultVersion=r?.version||0;$('resultForm').reset();$('resultSession').value=id;$('resultTitle').textContent=s.title;$('resultStatus').value=r?.status||'done';$('actualInput').value=r?.actual_km??'';$('durationInput').value=durationText(r?.duration_seconds);$('notesInput').value=r?.notes||'';previewPace();$('resultDialog').showModal();}
function previewPace(){try{$('pacePreview').textContent='Pace: '+paceText(numberOrNull($('actualInput').value),durationSeconds($('durationInput').value));}catch{$('pacePreview').textContent='Pace: informe o tempo como 00:45:30.';}}
function exportCloud(){if(!user)return;download({version:2,exportedAt:new Date().toISOString(),group,user_id:user.id,members,...base,pending:queue(user.id)},'backup-agenda-'+isoLocal(new Date())+'.json');}
function exportLegacy(){const data=read(LEGACY_KEY,null);if(!data)throw Error('Não há treinos antigos guardados neste navegador. Use o aparelho onde registrou os treinos.');download({version:1,items:data},'backup-local-treinos-'+isoLocal(new Date())+'.json');}
async function importLegacy(data){
 if(!user||!group)throw Error('Entre no grupo para importar.');
 const items=validateLegacy(data);if(!items.length)throw Error('Este backup está vazio.');
 const bodies=await legacyOperations(items,group,members,user.id),v=view();
 const newSessions=bodies.filter(b=>b.kind==='import'&&!v.sessions.some(s=>s.id===b.data.id));
 const results=bodies.filter(b=>b.kind==='result'&&!v.results.some(r=>r.session_id===b.data.session_id&&r.user_id===user.id));
 if(!newSessions.length&&!results.length){message('Este backup já consta na agenda. Nenhuma duplicação foi criada.');return;}
 if(!confirm(`Importar ${newSessions.length} treino(s) e ${results.length} resultado(s) somente para você?\n\n“Ambos” significa Ezequiel e Bruna. A conclusão não será atribuída ao outro atleta. Os dados locais continuarão intactos. Exporte o backup antes de continuar.`))return;
 // Keep source order: create each session before its own result.
 const needed=bodies.filter(b=>newSessions.includes(b)||results.includes(b));await enqueueMany(needed);
}

$('signup').onclick=()=>setAuthMode('signup');$('recover').onclick=()=>setAuthMode('recover');$('backLogin').onclick=()=>setAuthMode('login');
$('authForm').onsubmit=e=>{e.preventDefault();void guarded(async()=>{
 if(!client)throw Error('Não foi possível carregar o serviço de login. Conecte-se à internet e recarregue.');
 const email=$('email').value.trim(),password=$('password').value,redirectTo=location.origin+location.pathname;
 if(authMode==='recover'){check(await client.auth.resetPasswordForEmail(email,{redirectTo}));$('authMessage').textContent='Se o e-mail estiver cadastrado, você receberá um link para recuperar a senha.';}
 else if(authMode==='password'){check(await client.auth.updateUser({password}));setAuthMode('login');await handleSession((await client.auth.getSession()).data.session);message('Senha atualizada.');}
 else if(authMode==='signup'){const data=check(await client.auth.signUp({email,password,options:{emailRedirectTo:redirectTo}}));$('authMessage').textContent='Cadastro solicitado. Verifique seu e-mail e confirme a conta. O grupo exige autorização.';if(data.session)await handleSession(data.session);}
 else {const data=check(await client.auth.signInWithPassword({email,password}));await handleSession(data.session);}
 $('password').value='';
},$('authSubmit'));};
async function logout(){
 if(user&&queue(user.id).length&&!confirm('Há alterações pendentes neste aparelho. Elas serão preservadas para esta conta. Deseja sair?'))return;
 const uid=user?.id;check(await client.auth.signOut({scope:'local'}));if(uid)localStorage.removeItem(snapshotKey(uid));await handleSession(null);for(const d of document.querySelectorAll('dialog[open]'))d.close();setAuthMode('login');
}
$('logout').onclick=$('accessLogout').onclick=()=>guarded(logout);
$('checkAccess').onclick=()=>guarded(async()=>{group=null;await handleSession((await client.auth.getSession()).data.session);},$('checkAccess'));
$('refresh').onclick=()=>guarded(()=>refresh(true),$('refresh'));
$('new').onclick=()=>openSession();
let planItems=[];
const planShow=step=>{$('planStep1').hidden=step!==1;$('planStep2').hidden=step!==2;};
$('pastePlan').onclick=()=>{$('planText').value='';$('planError').textContent='';planItems=[];planShow(1);$('planDialog').showModal();};
$('planReview').onclick=()=>{try{
 const {items,skipped}=parsePlan($('planText').value,view().sessions);
 if(!items.length)throw Error('Todos os treinos do plano já constam na agenda. Nada a criar.');
 planItems=items;$('planError').textContent='';
 $('planSummary').textContent=`${items.length} treino(s) a criar${skipped.length?` · ${skipped.length} já existente(s) na agenda, ignorado(s)`:''}.`;
 $('planList').innerHTML=items.map(x=>`<li><strong>${esc(x.title)}</strong><small>${esc(x.training_date.split('-').reverse().join('/'))} · ${esc(x.period)}${x.planned_km==null?'':' · '+esc(fmtKm(x.planned_km))+' km'}</small>${x.description?`<small>${esc(x.description)}</small>`:''}</li>`).join('');
 $('planTargets').innerHTML=members.map(m=>`<label><input type="checkbox" value="${esc(m.user_id)}" ${m.user_id===viewing?'checked':''}>${esc(m.display_name)}</label>`).join('');
 planShow(2);
}catch(e){$('planError').textContent=errorText(e);}};
$('planBack').onclick=()=>planShow(1);
$('planForm').onsubmit=e=>{e.preventDefault();void guarded(async()=>{
 const targets=Array.from($('planTargets').querySelectorAll('input:checked'),x=>x.value);
 await enqueueMany(planOperations(planItems,group,targets,()=>crypto.randomUUID()));
 planItems=[];$('planDialog').close();
},e.submitter);};$('prev').onclick=()=>{week.setDate(week.getDate()-7);render();};$('next').onclick=()=>{week.setDate(week.getDate()+7);render();};$('today').onclick=()=>{week=monday();render();};
$('returnOwn').onclick=()=>{viewing=user.id;render();};
$('filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){viewing=b.dataset.filter;render();}};
setupPace();
$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);};
$('rankList').onclick=e=>{
 const edit=e.target.closest('[data-goal-user]');
 if(edit){
  const id=edit.dataset.goalUser;
  if(!goalsAvailable||!members.some(m=>m.user_id===id)||(!isAdmin&&id!==user.id))return;
  const current=goals.find(g=>g.user_id===id);
  goalUser=id;goalVersion=current?.version||0;
  $('goalDialogTitle').textContent=id===user.id?'Meu objetivo e próxima prova':'Objetivo e prova — '+members.find(m=>m.user_id===id).display_name;
  $('goalInput').value=current?.goal||'';$('raceInput').value=current?.race_name||'';$('raceDateInput').value=current?.race_date||'';
  $('goalError').textContent='';$('goalDialog').showModal();return;
 }
 const b=e.target.closest('[data-evo-user]');if(isAdmin&&b&&members.some(m=>m.user_id===b.dataset.evoUser)){viewing=b.dataset.evoUser;setTab('week');render();}
};
$('goalForm').onsubmit=async e=>{
 e.preventDefault();
 const button=e.submitter,uid=user?.id,gid=group,gen=generation,target=goalUser;
 if(button)button.disabled=true;
 try{
  if(!uid||!gid||!target||!goalsAvailable||(!isAdmin&&target!==uid))throw Error('Atualize a página e tente novamente.');
  if(!navigator.onLine)throw Error('Conecte-se à internet para salvar o objetivo e a prova.');
  const goal=$('goalInput').value.trim(),race=$('raceInput').value.trim(),date=$('raceDateInput').value||null;
  if(date&&!race)throw Error('Informe o nome da prova para registrar a data.');
  const result=await client.rpc('save_training_athlete_goal',{p_group:gid,p_user:target,p_goal:goal,p_race_name:race,p_race_date:date,p_version:goalVersion});
  if(gen!==generation||user?.id!==uid)return;
  if(result.error){
   if(/CONFLICT/i.test(result.error.message||''))throw Error('Este objetivo foi alterado em outra sessão. Copie sua alteração, feche a janela e atualize antes de salvar novamente.');
   throw result.error;
  }
  goals=goals.filter(g=>g.user_id!==target);goals.push({group_id:gid,user_id:target,goal,race_name:race,race_date:date,version:result.data});
  $('goalDialog').close();renderRank();message('Objetivo e prova salvos.');
  if(refreshPromise)refreshAgain=true;else void guarded(()=>refresh(false));
 }catch(error){if(gen===generation)$('goalError').textContent=errorText(error);}
 finally{if(button)button.disabled=false;}
};
$('manageAthletes').onclick=()=>{
 if(!isAdmin)return;
 setTab('account');
 $('adminPanel').scrollIntoView({block:'start'});
};
$('weekRace').onclick=()=>setTab('rank');
$('rankPeriod').onclick=e=>{const b=e.target.closest('[data-rank]');if(b){rankRange=b.dataset.rank;renderRank();}};
if($('studentSearch'))$('studentSearch').oninput=e=>{studentQuery=e.target.value;renderRank();};
// A day with workouts scrolls into view; an empty day starts a new workout on that date.
$('strip').onclick=e=>{const b=e.target.closest('[data-day]');if(!b)return;const el=document.getElementById('day-'+b.dataset.day);if(el)el.scrollIntoView({block:'start',behavior:'smooth'});else openSession(null,b.dataset.day);};
document.addEventListener('click',e=>{for(const menu of document.querySelectorAll('.menu[open]'))if(!menu.contains(e.target)||e.target.closest('.menu button'))menu.open=false;});
$('days').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.edit)openSession(b.dataset.edit);if(b.dataset.result)openResult(b.dataset.result);if(b.dataset.delete)void guarded(async()=>{const s=view().sessions.find(s=>s.id===b.dataset.delete);if(s&&confirm('Excluir este treino da agenda de todos? Os resultados também deixarão de aparecer na agenda.'))await enqueueMany([{kind:'delete',version:s.version,data:{id:s.id}}]);});};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('sessionForm').onsubmit=e=>{e.preventDefault();void guarded(async()=>{const id=$('sessionId').value||crypto.randomUUID();const data={id,group_id:group,training_date:$('trainingDate').value,period:$('periodInput').value,title:$('titleInput').value.trim(),description:$('descriptionInput').value.trim(),planned_km:numberOrNull($('plannedInput').value),state:$('stateInput').value,target_user_ids:Array.from($('targets').querySelectorAll('input:checked'),x=>x.value)};if(!data.target_user_ids.length)throw Error("Selecione pelo menos uma pessoa para o treino.");if(!data.title)throw Error('Informe o nome do treino.');await enqueueMany([{kind:formVersion?'update':'create',version:formVersion,data}]);$('sessionDialog').close();},e.submitter);};
$('actualInput').oninput=$('durationInput').oninput=previewPace;
$('resultForm').onsubmit=e=>{e.preventDefault();void guarded(async()=>{const data={session_id:$('resultSession').value,status:$('resultStatus').value,actual_km:numberOrNull($('actualInput').value),duration_seconds:durationSeconds($('durationInput').value),notes:$('notesInput').value.trim()};await enqueueMany([{kind:'result',version:resultVersion,data}]);$('resultDialog').close();},e.submitter);};
$('queuePanel').onclick=e=>{
 if(e.target.closest('#sendPending')){void guarded(async()=>{await editQueue(user.id,q=>q.map(({error,...op})=>op));await refresh(true);},$('sendPending'));return;}
 if(e.target.closest('#backupPending')){exportCloud();return;}
 const id=e.target.closest('[data-discard]')?.dataset.discard;if(id)void guarded(async()=>{if(!confirm('Descartar esta operação pendente? Exporte primeiro se quiser preservar o conteúdo. Operações posteriores dependentes poderão precisar de revisão.'))return;await editQueue(user.id,q=>q.filter(o=>o.id!==id));await refresh(true);render();});};
$('exportLegacy').onclick=()=>guarded(exportLegacy);$('exportCloud').onclick=()=>guarded(exportCloud);$('migrate').onclick=()=>guarded(()=>importLegacy(read(LEGACY_KEY,null)),$('migrate'));$('importBtn').onclick=()=>$('importFile').click();$('importFile').onchange=e=>guarded(async()=>{const file=e.target.files[0];try{if(!file)return;if(file.size>2*1024*1024)throw Error('Arquivo maior que 2 MB.');await importLegacy(JSON.parse(await file.text()));}finally{e.target.value='';}});
window.addEventListener('online',()=>guarded(async()=>{if(user&&!group)await handleSession((await client.auth.getSession()).data.session);else await refresh(true);}));window.addEventListener('offline',()=>{message('Sem internet — alterações ficam pendentes neste aparelho.');render();});
window.addEventListener('storage',e=>{if(user&&e.key===queueKey(user.id)){render();void guarded(()=>refresh(true));}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void guarded(async()=>{await refresh(true);await stravaUI?.refreshAuto();});});setInterval(()=>{if(!document.hidden&&navigator.onLine)void guarded(async()=>{await refresh(true);await stravaUI?.refreshAuto();});},20000);

// Keep shell versions coherent: an installed worker activates only after a user action.
if('serviceWorker' in navigator){const controlledAtLoad=Boolean(navigator.serviceWorker.controller);navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{const offer=()=>{if(reg.waiting&&navigator.serviceWorker.controller){$('updateApp').hidden=false;$('updateApp').onclick=()=>{if(user&&queue(user.id).length&&!confirm('Atualizar agora? Suas pendências serão preservadas.'))return;reg.waiting.postMessage({type:'ACTIVATE'});};}};offer();reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',offer));navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlledAtLoad&&authMode!=='password')location.reload();});}).catch(()=>{$('pwaMessage').textContent='Não foi possível preparar o uso offline. A agenda continua disponível com internet.';});}
let installPrompt=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('installBtn').hidden=false;});$('installBtn').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;$('installBtn').hidden=true;}};

try{
 if(!window.supabase)throw Error('Não foi possível carregar o serviço de login. Verifique a internet e recarregue.');
 const incoming=new URLSearchParams(location.hash.slice(1));
 const needsPassword=['recovery','invite'].includes(incoming.get('type'));
 if(needsPassword)setAuthMode('password');
 // The SDK's default session lock waits without limit, so a frozen window could block every request.
 client=window.supabase.createClient(URL_API,PUBLIC_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,lock:(name,_acquireTimeout,fn)=>lockWithTakeover(name,fn)},global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal||AbortSignal.timeout(15000)})}});
 if(!stravaAvailable)$('tabs').querySelector('[data-tab="strava"]').hidden=true;
 if(stravaAvailable)stravaUI=setupStrava({isVisible:()=>tab==='strava',getSharing:()=>Boolean(members.find(m=>m.user_id===user?.id)?.strava_shared_at),setSharing:async share=>{check(await client.rpc('set_strava_sharing',{p_share:share}));await refresh(true);},client,getUser:()=>user,getSnapshot:view,refresh:()=>refresh(true),getMembers:()=>members,createSession:createSessionConfirmed,oauthReturn:stravaReturn});
 client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{if(event==='PASSWORD_RECOVERY'){generation++;user=session.user;group=null;showPanel('auth');setAuthMode('password');message('Defina sua nova senha.');}else if(authMode!=='password')void guarded(()=>handleSession(session));},0);});
 const {data,error}=await client.auth.getSession();if(error)throw error;
 if(needsPassword&&data.session){user=data.session.user;showPanel('auth');setAuthMode('password');message('Defina sua nova senha.');}else {setAuthMode('login');await handleSession(data.session);if(incoming.get('error'))message('Este link de acesso expirou ou já foi utilizado. Solicite um novo link em Esqueci a senha.',true);}
}catch(e){setAuthMode('login');message(errorText(e),true);}


