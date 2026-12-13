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
// The design preview (preview.html) runs on fictional in-memory data only.
const demo=window.TREINOS_DEMO===true;
const stravaAvailable=STRAVA_ORIGINS.includes(location.origin)||['127.0.0.1','localhost'].includes(location.hostname)||demo;
let goals=[],goalsAvailable=false,goalVersion=0,goalUser=null;
let isAdmin=false;let stravaUI=null;let hasData=false;const expanded=new Set();let toastTimer=0;let client,user=null,group=null,members=[],base={sessions:[],results:[]},week=monday(),viewing=null,tab='week',rankRange='week',scrollToToday=false,syncing=false,refreshAgain=false,generation=0,refreshPromise=null,authMode='login',formVersion=0,resultVersion=0;
const snapshotKey=uid=>`treinos:cloud:v2:${uid}`;
const queueKey=uid=>`treinos:queue:v2:${uid}`;
const read=(key,fallback)=>{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);};
const queue=uid=>read(queueKey(uid),[]);
function write(key,value){localStorage.setItem(key,JSON.stringify(value));}
// Routine confirmations stay available to screen readers; the header pill shows the state.
// Information fades from view after a few seconds (it stays readable to screen readers); errors stay until tapped.
function message(text,error=false,quiet=false){const el=$('statusMessage');el.textContent=text;el.classList.toggle('error',error);el.classList.toggle('quiet',quiet&&!error);el.classList.remove('faded');clearTimeout(toastTimer);if(!error&&!quiet)toastTimer=setTimeout(()=>el.classList.add('faded'),4500);updateSync();}
$('statusMessage').onclick=()=>$('statusMessage').classList.add('faded');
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
const cap=text=>text.charAt(0).toUpperCase()+text.slice(1);
const addDays=(date,n)=>{const d=new Date(date);d.setDate(d.getDate()+n);return d;};
const fmtKm=value=>(Number(value)||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
const periodOrder=p=>{const i=PERIODS.indexOf(p);return i<0?PERIODS.length:i;};
// Skip DOM writes when nothing changed, so the 20 s poll never closes an open menu.
const htmlCache=new WeakMap();
function setHTML(el,html){if(htmlCache.get(el)!==html){el.innerHTML=html;htmlCache.set(el,html);}}
function weekLabel(start,end){
 const year=end.getFullYear()!==new Date().getFullYear()?' de '+end.getFullYear():'';
 if(start.getMonth()===end.getMonth())return `${start.getDate()} a ${end.getDate()} de ${monthLong.format(end)}${year}`;
 return `${start.getDate()} de ${monthShort.format(start).replace('.','')} a ${end.getDate()} de ${monthShort.format(end).replace('.','')}${year}`;
}
const ico=name=>`<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const PERIOD_ICON={'Manhã':['sun','morning'],'Tarde':['sunset','afternoon'],'Noite':['moon','night']};
const DAY_MS=86400000;
const noon=iso=>new Date(iso+'T12:00:00');
const daysUntil=iso=>Math.round((noon(iso)-noon(isoLocal(new Date())))/DAY_MS);
const dateBR=iso=>iso.slice(8,10)+'/'+iso.slice(5,7)+'/'+iso.slice(0,4);
const dayMonth=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'short'});
const memberName=id=>members.find(m=>m.user_id===id)?.display_name||'';
const initials=name=>{const parts=String(name||'?').trim().split(/\s+/).filter(Boolean);return ((parts[0]?.[0]||'?')+(parts.length>1?parts.at(-1)[0]:'')).toUpperCase();};
const tone=id=>Math.max(0,members.findIndex(m=>m.user_id===id))%5;
const fold=text=>String(text||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
// "45:30" below one hour, "1:05:10" above it: easier to read than "00:45:30".
function shortDuration(seconds){if(seconds==null)return '';const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(s).padStart(2,'0');}
function paceValue(km,seconds){const p=paceText(km,seconds);return p==='—'?'':p.replace('/km','');}
function countdownHTML(iso){
 if(!iso)return '';const n=daysUntil(iso);
 if(n<0)return '';
 if(n===0)return '<span class="countdown"><b>Hoje</b><small>é a prova</small></span>';
 return `<span class="countdown"><b>${n}</b><small>${n===1?'dia':'dias'}</small></span>`;
}
function raceWhen(goal){
 if(!goal?.race_date)return '';
 const n=daysUntil(goal.race_date);
 return dateBR(goal.race_date)+(n<0?' · prova realizada':n===0?' · é hoje':n===1?' · é amanhã':` · faltam ${n} dias`);
}
function updateSync(){
 const el=$('syncState');
 $('offlineBanner').hidden=!user||!group||navigator.onLine;
 if(!user||!group){el.hidden=true;return;}
 const q=queue(user.id);
 const [text,kind]=!navigator.onLine?['Sem internet','warn']
  :q.some(o=>o.error)?['Revisar pendências','bad']
  :q.length?[`${q.length} pendente${q.length>1?'s':''}`,'warn']
  :syncing?['Sincronizando…','']
  :['Em dia','ok'];
 el.hidden=false;el.textContent=text;el.className='sync '+kind;
}
function sessionCard(s,result,own,stravaPrivate,todayISO){
 const done=result?.status==='done',state=sessionState(s,result,todayISO);
 const label=s.pending?'Aguardando envio':SESSION_STATES[state];
 const [icon,periodTone]=PERIOD_ICON[s.period]||['',''];
 const when=icon?`<span class="entry-when ${periodTone}">${ico(icon)}${esc(s.period)}</span>`:'<span class="entry-when"></span>';
 const tag=label&&(s.pending||state!=='today')?`<span class="tag ${s.pending?'pending':state}">${state==='done'&&!s.pending?ico('check'):''}${esc(label)}</span>`:'';
 const chips=s.planned_km!=null?`<div class="meta"><span class="chip km-plan">${esc(fmtKm(s.planned_km))} km planejados</span></div>`:'';
 let desc='';
 if(s.description){
  const long=s.description.length>220||s.description.split('\n').length>4,open=expanded.has(s.id);
  desc=`<div class="desc-wrap"><p class="desc${long&&!open?' clamp':''}">${esc(s.description)}</p>${long?`<button type="button" class="link-btn" data-expand="${esc(s.id)}" aria-expanded="${open}">${open?'Mostrar menos':'Ver orientação completa'}</button>`:''}</div>`;
 }
 let outcome='';
 if(done){
  const km=result.actual_km,sec=result.duration_seconds,pace=paceValue(km,sec);
  if(km!=null||sec!=null)outcome=`<dl class="result-stats"><div><dt>Distância</dt><dd>${km!=null?`${esc(fmtKm(km))} <small>km</small>`:'—'}</dd></div><div><dt>Tempo</dt><dd>${sec!=null?esc(shortDuration(sec)):'—'}</dd></div><div><dt>Pace</dt><dd>${pace?`${esc(pace)} <small>/km</small>`:'—'}</dd></div></dl>`;
  else outcome='<p class="result-line">Concluído, sem distância ou tempo registrados</p>';
  const source=[];
  if(result.source==='strava')source.push(`<span class="src strava">${ico('pulse')}${stravaPrivate?'Strava (privado)':'Strava'}</span>`);
  // Credit the recording device, as the Strava API policy requires for Garmin data.
  if(result.source_device)source.push(`<span class="src">${esc(result.source_device)}</span>`);
  if(result.pending)source.push('<span class="src pending">envio pendente</span>');
  if(source.length)outcome+=`<div class="result-source">${source.join('')}</div>`;
 }else if(result?.status==='skipped')outcome=`<p class="result-line">Marcado como não realizado${result.pending?' · envio pendente':''}</p>`;
 else if(!own)outcome='<p class="result-line">Ainda não registrado</p>';
 if(result?.notes)outcome+=`<p class="notes">${esc(result.notes)}</p>`;
 const hasResult=result&&result.status!=='planned';
 const action=own?`<button class="full${hasResult||state==='planned'||state==='open'?' secondary':''}" data-result="${s.id}">${hasResult?'Editar resultado':'Registrar resultado'}</button>`:'';
 return `<article class="entry ${state}"><div class="entry-top">${when}${tag}<details class="menu"><summary aria-label="Mais ações">${ico('more')}</summary><div><button class="secondary" data-edit="${s.id}">${ico('edit')}Editar treino</button><button class="danger" data-delete="${s.id}">${ico('trash')}Excluir</button></div></details></div><h3 class="entry-title">${esc(s.title)}</h3>${chips}${desc}${outcome}${action}</article>`;
}
function weekEyebrow(start){
 const diff=Math.round((noon(isoLocal(start))-noon(isoLocal(monday())))/(7*DAY_MS));
 return diff===0?'Esta semana':diff===-1?'Semana passada':diff===1?'Próxima semana':diff<0?`Há ${-diff} semanas`:`Daqui a ${diff} semanas`;
}
function renderRaceBanner(){
 const el=$('raceBanner');
 const own=viewing===user.id,goal=goals.find(g=>g.user_id===viewing),canEdit=goalsAvailable&&(own||isAdmin);
 if(!goalsAvailable||(!goal?.race_name&&!goal?.goal&&!own)){el.hidden=true;setHTML(el,'');return;}
 let html;
 if(goal?.race_name)html=`<span class="card-icon">${ico('flag')}</span><span class="race-text"><small>Próxima prova</small><strong>${esc(goal.race_name)}</strong>${goal.race_date?`<small>${esc(raceWhen(goal))}</small>`:''}</span>${countdownHTML(goal.race_date)}`;
 else if(goal?.goal)html=`<span class="card-icon">${ico('target')}</span><span class="race-text"><small>Objetivo</small><strong>${esc(goal.goal)}</strong></span>`;
 else html=`<span class="card-icon">${ico('target')}</span><span class="race-text"><strong>Defina seu objetivo e próxima prova</strong><small>Ajuda você e o treinador a manter o foco</small></span>`;
 const tag=canEdit?'button':'div';
 const next=`<${tag} ${canEdit?`type="button" data-goal-user="${esc(viewing)}" aria-label="Objetivo e próxima prova: editar"`:''} class="race-inner">${html}</${tag}>`;
 el.hidden=false;setHTML(el,next);
}
function render(){
 if(!user||!group)return;
 // Each account opens on its own schedule; another athlete is shown only on request.
 if(!members.some(m=>m.user_id===viewing))viewing=user.id;
 const own=viewing===user.id,q=queue(user.id),v=view(),end=addDays(week,6),from=isoLocal(week),to=isoLocal(end),todayISO=isoLocal(new Date());
 const me=members.find(m=>m.user_id===user.id)?.display_name||user.email;
 $('accountName').textContent=me;$('accountEmail').textContent=user.email&&user.email!==me?user.email:'';$('accountAvatar').textContent=initials(me);$('accountAvatar').dataset.tone=tone(user.id);
 $('viewingStudent').hidden=own;
 $('viewingStudentName').textContent=own?'':'Planilha de '+(memberName(viewing)||'aluno');
 const people=[...members].sort((a,b)=>(b.user_id===user.id)-(a.user_id===user.id));
 setHTML($('filters'),people.map(m=>`<button data-filter="${esc(m.user_id)}" class="${viewing===m.user_id?'active':''}" aria-pressed="${viewing===m.user_id}">${esc(m.display_name)}</button>`).join(''));
 $('weekEyebrow').textContent=weekEyebrow(week);
 $('period').textContent=weekLabel(week,end);
 $('today').hidden=isoLocal(monday())===from;
 const sessions=v.sessions.filter(s=>s.training_date>=from&&s.training_date<=to&&(!s.target_user_ids.length||s.target_user_ids.includes(viewing)));
 const resultOf=s=>v.results.find(r=>r.session_id===s.id&&r.user_id===viewing);
 const stravaPrivate=!members.find(m=>m.user_id===viewing)?.strava_shared_at;
 const done=sessions.filter(s=>resultOf(s)?.status==='done');
 const plannedKm=sessions.reduce((sum,s)=>sum+(Number(s.planned_km)||0),0);
 $('summaryDone').textContent=sessions.length?`${done.length} de ${sessions.length} ${sessions.length===1?'treino concluído':'treinos concluídos'}`:'Nenhum treino nesta semana';
 $('summaryPlanned').textContent=plannedKm>0?`${fmtKm(plannedKm)} km planejados na semana`:'';
 $('summaryKm').textContent=fmtKm(done.reduce((sum,s)=>sum+(Number(resultOf(s).actual_km)||0),0))+' km';
 $('summaryBar').style.width=(sessions.length?Math.round(done.length/sessions.length*100):0)+'%';
 const days=Array.from({length:7},(_,i)=>{
  const date=addDays(week,i),iso=isoLocal(date);
  const rows=sessions.filter(s=>s.training_date===iso).sort((a,b)=>periodOrder(a.period)-periodOrder(b.period)||a.id.localeCompare(b.id));
  return {date,iso,rows,name:weekdayLong.format(date).replace('-feira','')};
 });
 setHTML($('strip'),days.map(d=>{
  const states=d.rows.map(s=>sessionState(s,resultOf(s),todayISO));
  const state=!states.length?'':states.every(x=>x==='done'||x==='skipped')?'ok':'todo';
  const label=`${d.name} ${d.date.getDate()}: ${d.rows.length?d.rows.length+' treino(s)':'sem treino, tocar para planejar'}`;
  return `<button data-day="${d.iso}" class="${state}${d.iso===todayISO?' today':''}" aria-label="${esc(label)}">${esc(weekdayShort.format(d.date).replace('.',''))}<b>${d.date.getDate()}</b><i></i></button>`;
 }).join(''));
 renderRaceBanner();
 let daysHTML;
 if(!hasData)daysHTML=[0,1].map(()=>'<div class="entry skeleton" aria-hidden="true"><div class="bar w40"></div><div class="bar w70"></div><div class="bar w90"></div></div>').join('');
 else if(!sessions.length)daysHTML=`<div class="empty-week"><span class="card-icon">${ico('calendar')}</span><strong>Semana livre</strong><p class="hint">${own?'Nenhum treino planejado nesta semana. Toque em um dia ou em Novo treino para planejar.':'Nenhum treino planejado para esta pessoa nesta semana.'}</p></div>`;
 else daysHTML=days.map(d=>{
  const isToday=d.iso===todayISO,title=`${cap(d.name)} <span class="day-num">${d.date.getDate()} ${esc(monthShort.format(d.date).replace('.',''))}</span>`;
  if(!d.rows.length)return `<button type="button" class="day-rest${isToday?' is-today':''}" data-new-day="${d.iso}" aria-label="${esc(cap(d.name)+' '+d.date.getDate()+': sem treino. Adicionar treino')}"><span class="day-rest-name">${isToday?'Hoje · ':''}${esc(cap(d.name))} <em>${d.date.getDate()}</em></span><span class="add">${ico('plus')}Adicionar</span></button>`;
  return `<section class="day${isToday?' is-today':''}" id="day-${d.iso}"><h2 class="day-head">${isToday?'<span class="day-today">Hoje</span>':''}<span>${title}</span></h2>${d.rows.map(s=>sessionCard(s,resultOf(s),own,stravaPrivate,todayISO)).join('')}</section>`;
 }).join('');
 setHTML($('days'),daysHTML);
 if(scrollToToday&&hasData){
  scrollToToday=false;
  const first=days.find(d=>d.rows.length);
  if(first&&first.iso!==todayISO)document.getElementById('day-'+todayISO)?.scrollIntoView({block:'start'});
 }
 $('queuePanel').hidden=!q.length;
 setHTML($('queuePanel'),`<strong>${q.length} ${q.length===1?'alteração aguardando':'alterações aguardando'} envio neste aparelho</strong><p>Os dados abaixo ainda precisam ser confirmados pelo servidor.</p>${q.some(o=>o.error)?'<p>Uma operação parou a fila. Exporte as pendências antes de descartá-la. Depois revise o treino atualizado.</p>':''}<ul>${q.filter(o=>o.error).map(o=>`<li>${esc(o.body.data.title||o.body.kind)}: ${esc(o.error)} <button class="danger small" data-discard="${o.id}">Descartar esta operação</button></li>`).join('')}</ul><div class="actions"><button id="sendPending">Tentar enviar</button><button class="secondary" id="backupPending">Exportar pendências</button></div>`);
 if(tab==='rank')renderRank();
 updateSync();
}
// Weekly distance of one athlete for the last eight weeks, from the results this account can see.
function weeklyKm(v,athleteId,todayISO){
 const start=monday();
 return Array.from({length:8},(_,i)=>{
  const from=addDays(start,(i-7)*7),to=addDays(from,6);
  const s=summarizeAthlete({sessions:v.sessions,results:v.results,athleteId,viewerId:user.id,from:isoLocal(from),to:isoLocal(to),today:todayISO});
  return {from,km:s.distance,current:i===7};
 });
}
function chartHTML(weeks){
 const max=Math.max(...weeks.map(w=>w.km),0);
 const total=weeks.reduce((n,w)=>n+w.km,0);
 const bars=weeks.map(w=>{const h=max>0?Math.max(4,Math.round(w.km/max*100)):4;return `<div class="${w.km>0?'has':''}${w.current?' current':''}">${w.km>0?`<em style="bottom:calc(${h}% + 3px)">${esc(fmtKm(Math.round(w.km)))}</em>`:''}<span class="b" style="height:${h}%"></span></div>`;}).join('');
 const labels=weeks.map(w=>`<span class="${w.current?'current':''}">${w.current?'esta':w.from.getDate()+'/'+(w.from.getMonth()+1)}</span>`).join('');
 return `<div class="chart" role="img" aria-label="${esc('Quilômetros por semana nas últimas 8 semanas: '+weeks.map(w=>fmtKm(w.km)).join(', '))}"><div class="chart-head"><strong>Km por semana</strong><small>${esc(fmtKm(total))} km em 8 semanas</small></div><div class="bars">${bars}</div><div class="bars-x">${labels}</div></div>`;
}
function goalHTML(m,goal,canEdit){
 if(!goalsAvailable)return '<p class="muted-line">'+ico('offline')+'<span>Objetivo e prova indisponíveis. Atualize quando estiver conectado.</span></p>';
 return `<div class="goal-box"><div class="goal-item">${ico('target')}<div><span class="stat-label">Objetivo</span><p class="${goal?.goal?'':'empty'}"><strong class="visually-hidden">Objetivo: </strong>${esc(goal?.goal||'não cadastrado')}</p></div></div><div class="goal-item">${ico('flag')}<div><span class="stat-label">Próxima prova</span><p class="${goal?.race_name?'':'empty'}"><strong class="visually-hidden">Próxima prova: </strong>${esc(goal?.race_name||'não cadastrada')}</p>${goal?.race_date?`<small class="hint">${esc(raceWhen(goal))}</small>`:''}</div>${goal?.race_name?countdownHTML(goal.race_date):''}</div>${canEdit?`<button type="button" class="secondary small" data-goal-user="${esc(m.user_id)}">${ico('edit')}Editar objetivo e prova</button>`:''}</div>`;
}
function renderRank(){
 if(!user||!group)return;
 const v=view(),now=new Date(),year=now.getFullYear(),todayISO=isoLocal(now);let from,to,label;
 if(rankRange==='week'){const start=monday();from=isoLocal(start);to=isoLocal(addDays(start,6));label='Semana de '+weekLabel(start,addDays(start,6));}
 else if(rankRange==='month'){from=isoLocal(new Date(year,now.getMonth(),1));to=isoLocal(new Date(year,now.getMonth()+1,0));label=cap(monthLong.format(now))+' de '+year;}
 else{from=year+'-01-01';to=year+'-12-31';label='Ano de '+year;}
 for(const b of $('rankPeriod').querySelectorAll('button')){b.classList.toggle('active',b.dataset.rank===rankRange);b.setAttribute('aria-pressed',b.dataset.rank===rankRange);}
 $('rankLabel').textContent=label;$('rankLabel').hidden=!isAdmin;
 const search=isAdmin&&members.length>6;$('studentSearchRow').hidden=!search;
 const query=search?fold($('studentSearch').value.trim()):'';
 // Alphabetical, own card first: this is individual follow-up, never a ranking.
 const rows=(isAdmin?members:members.filter(m=>m.user_id===user.id)).filter(m=>!query||fold(m.display_name).includes(query)).map(m=>({
  m,...summarizeAthlete({sessions:v.sessions,results:v.results,athleteId:m.user_id,viewerId:user.id,from,to,today:todayISO})
 })).sort((a,b)=>(b.m.user_id===user.id)-(a.m.user_id===user.id)||a.m.display_name.localeCompare(b.m.display_name));
 $('rankList').classList.toggle('multi',rows.length>1);
 const html=rows.map(({m,total,done,distance,paceKm,paceSeconds,noVisibleResult,latest})=>{
  const own=m.user_id===user.id,goal=goals.find(g=>g.user_id===m.user_id);
  const pace=paceKm>0?paceValue(paceKm,paceSeconds):'';
  const last=latest.length?dateBR(latest[0].session.training_date):'';
  const head=isAdmin
   ?`<div class="person-head"><span class="avatar" data-tone="${tone(m.user_id)}" aria-hidden="true">${esc(initials(m.display_name))}</span><div><strong>${esc(m.display_name)}${own?'<span class="me-tag">Você</span>':''}</strong><small>${last?'Último treino concluído: '+esc(last.slice(0,5)):'Nenhum resultado visível no período'}</small></div></div>`
   :`<div class="person-head"><span class="avatar" data-tone="${tone(m.user_id)}" aria-hidden="true">${esc(initials(m.display_name))}</span><div><strong>Minha evolução</strong><small>${esc(label)}</small></div></div>`;
  const stats=`<div class="stat-grid"><div class="stat"><span class="stat-label">Treinos</span><b>${done}<small> de ${total}</small></b><span class="stat-sub">${total===1?'treino':'treinos'} com resultado</span></div><div class="stat"><span class="stat-label">Distância</span><b>${esc(fmtKm(Math.round(distance*10)/10))} <small>km</small></b><span class="stat-sub">registrados</span></div><div class="stat"><span class="stat-label">Pace médio</span><b>${pace?`${esc(pace)} <small>/km</small>`:'—'}</b><span class="stat-sub">${pace?'com tempo e distância':'sem tempo registrado'}</span></div></div>`;
  const progress=total?`<div class="evo-bar"><div class="evo-bar-legend"><span>Treinos com resultado</span><span>${Math.round(done/total*100)}%</span></div><div class="progress" aria-hidden="true"><div style="width:${Math.round(done/total*100)}%"></div></div></div>`:'';
  const visibility=isAdmin?`<p class="muted-line">${ico('info')}<span>${noVisibleResult?`${noVisibleResult} ${noVisibleResult===1?'treino':'treinos'} até hoje sem resultado visível`:'Nenhum treino até hoje sem resultado visível'}</span></p>`:'';
  const chart=own?chartHTML(weeklyKm(v,m.user_id,todayISO)):'';
  const history=own?`<div class="history"><h3>Histórico no período</h3>${latest.length?'<div class="history-list" role="list">'+latest.slice(0,8).map(({session,result})=>{
   const d=noon(session.training_date),bits=[];
   if(result.duration_seconds>0)bits.push(shortDuration(result.duration_seconds));
   if(result.actual_km>0&&result.duration_seconds>0)bits.push(paceText(result.actual_km,result.duration_seconds));
   if(result.source==='strava')bits.push('Strava');
   if(result.source_device)bits.push(result.source_device);
   if(result.pending)bits.push('envio pendente');
   return `<div class="h-row" role="listitem"><span class="h-date"><b>${d.getDate()}</b><small>${esc(monthShort.format(d).replace('.',''))}</small></span><span class="h-main"><strong>${esc(session.title)}</strong><small>${esc(bits.join(' · ')||'Concluído')}</small></span><span class="h-km">${result.actual_km!=null?`${esc(fmtKm(result.actual_km))} <small>km</small>`:''}</span></div>`;
  }).join('')+'</div>':'<p class="empty">Nenhum treino concluído com resultado disponível neste período.</p>'}</div>`:'';
  const actions=isAdmin?`<div class="card-actions"><button type="button" data-evo-user="${esc(m.user_id)}">${ico('calendar')}${own?'Minha planilha':'Ver planilha'}</button></div>`:'';
  return `<li class="${own?'me':''}">${head}${stats}${progress}${visibility}${chart}${goalHTML(m,goal,isAdmin||own)}${actions}${history}</li>`;
 }).join('');
 setHTML($('rankList'),html||'<li class="empty-state">Nenhum aluno encontrado com esse nome.</li>');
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
  members=ms;base={sessions,results};hasData=true;write(snapshotKey(uid),{group:gid,members,base,savedAt:new Date().toISOString()});
  render();const pending=queue(uid);
  message(pending.length?`${pending.length} operação(ões) aguardando envio ou revisão.`:'Agenda atualizada. Todas as alterações foram confirmadas.',pending.some(o=>o.error),!pending.length);
 }).finally(()=>{
  refreshPromise=null;syncing=false;if(!hasData&&user?.id===uid){hasData=true;render();}updateSync();
  if(refreshAgain){refreshAgain=false;if(user?.id===uid&&navigator.onLine)void guarded(()=>refresh(true));}
 });
 return refreshPromise;
}
function showPanel(name){for(const id of ['auth','access','app'])$(id+'Panel').hidden=id!==name;for(const id of ['exportCloud','migrate','importBtn'])$(id).hidden=name!=='app';}
async function handleSession(session){
 const uid=session?.user?.id;
 if(uid===user?.id&&group)return;
 $('adminPanel').hidden=true;$('adminStudents').replaceChildren();
 generation++;goals=[];goalsAvailable=false;goalUser=null;stravaUI?.reset();applyRole(false);const previousRefresh=refreshPromise;user=session?.user||null;group=null;members=[];base={sessions:[],results:[]};viewing=null;scrollToToday=true;hasData=false;expanded.clear();setTab('week');
 setHTML($('days'),'');setHTML($('queuePanel'),'');updateSync();$('email').value='';$('password').value='';
 if(!user){showPanel('auth');message('Entre para acessar a agenda compartilhada.',false,true);return;}
 const gen=generation;
 if(!navigator.onLine){
  const saved=read(snapshotKey(uid),null);
  if(saved){group=saved.group;members=saved.members;base=saved.base;hasData=true;showPanel('app');render();message('Sem internet — última cópia neste aparelho. O acesso será revalidado ao conectar.');return;}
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
 $('rankTabIcon').setAttribute('href',admin?'#i-users':'#i-chart');
 $('rankEyebrow').textContent=admin?'Acompanhamento individual':'Seu progresso';
 $('rankTitle').textContent=admin?'Alunos':'Evolução';
 $('accountRole').hidden=!admin;
 $('backupNote').hidden=!admin;
}
async function loadAdminPanel(gen){
 const panel=$('adminPanel');panel.hidden=true;$('adminStudents').replaceChildren();applyRole(false);
 if(!client||!user||!group)return;
 try{
  const service=makeAdminService(client);
  const admin=await service.isAdmin();if(gen!==generation)return;
  applyRole(admin);if(!admin)return;
  const students=await service.students();if(gen!==generation)return;
  // Pending invitations first: those are the ones that still need someone to act.
  const sorted=[...students].sort((a,b)=>(b.status==='pendente')-(a.status==='pendente')||String(a.display_name).localeCompare(String(b.display_name)));
  $('adminStudents').innerHTML=sorted.length?'<p class="stat-label">Acessos autorizados</p>'+sorted.map(student=>{
   const pending=student.status==='pendente';
   return `<div class="access-row"><span class="name">${esc(student.display_name)}</span><span class="status-pill${pending?' pending':''}">${pending?'<span class="visually-hidden"> — </span>aguardando cadastro':'com acesso'}</span></div>`;
  }).join(''):'';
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
},e.submitter);};$('prev').onclick=()=>{week.setDate(week.getDate()-7);render();};$('next').onclick=()=>{week.setDate(week.getDate()+7);render();};$('today').onclick=()=>{week=monday();scrollToToday=true;render();};
$('returnOwn').onclick=()=>{viewing=user.id;render();};
$('filters').onclick=e=>{const b=e.target.closest('[data-filter]');if(b){viewing=b.dataset.filter;render();}};
setupPace();
$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);};
function openGoal(id){
 if(!goalsAvailable||!members.some(m=>m.user_id===id)||(!isAdmin&&id!==user.id))return;
 const current=goals.find(g=>g.user_id===id);
 goalUser=id;goalVersion=current?.version||0;
 $('goalDialogTitle').textContent=id===user.id?'Meu objetivo e próxima prova':'Objetivo e prova — '+members.find(m=>m.user_id===id).display_name;
 $('goalInput').value=current?.goal||'';$('raceInput').value=current?.race_name||'';$('raceDateInput').value=current?.race_date||'';
 $('goalError').textContent='';$('goalDialog').showModal();
}
$('rankList').onclick=e=>{
 const edit=e.target.closest('[data-goal-user]');
 if(edit){openGoal(edit.dataset.goalUser);return;}
 const b=e.target.closest('[data-evo-user]');if(isAdmin&&b&&members.some(m=>m.user_id===b.dataset.evoUser)){viewing=b.dataset.evoUser;setTab('week');render();}
};
$('raceBanner').onclick=e=>{const b=e.target.closest('[data-goal-user]');if(b)openGoal(b.dataset.goalUser);};
$('studentSearch').oninput=()=>renderRank();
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
  $('goalDialog').close();render();renderRank();message('Objetivo e prova salvos.');
  if(refreshPromise)refreshAgain=true;else void guarded(()=>refresh(false));
 }catch(error){if(gen===generation)$('goalError').textContent=errorText(error);}
 finally{if(button)button.disabled=false;}
};
$('rankPeriod').onclick=e=>{const b=e.target.closest('[data-rank]');if(b){rankRange=b.dataset.rank;renderRank();}};
// A day with workouts scrolls into view; an empty day starts a new workout on that date.
$('strip').onclick=e=>{const b=e.target.closest('[data-day]');if(!b)return;const el=document.getElementById('day-'+b.dataset.day);if(el)el.scrollIntoView({block:'start',behavior:'smooth'});else openSession(null,b.dataset.day);};
document.addEventListener('click',e=>{for(const menu of document.querySelectorAll('.menu[open]'))if(!menu.contains(e.target)||e.target.closest('.menu button'))menu.open=false;});
$('days').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.newDay){openSession(null,b.dataset.newDay);return;}if(b.dataset.expand){const id=b.dataset.expand;if(expanded.has(id))expanded.delete(id);else expanded.add(id);render();return;}if(b.dataset.edit)openSession(b.dataset.edit);if(b.dataset.result)openResult(b.dataset.result);if(b.dataset.delete)void guarded(async()=>{const s=view().sessions.find(s=>s.id===b.dataset.delete);if(s&&confirm('Excluir este treino da agenda de todos? Os resultados também deixarão de aparecer na agenda.'))await enqueueMany([{kind:'delete',version:s.version,data:{id:s.id}}]);});};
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
if('serviceWorker' in navigator&&!demo){const controlledAtLoad=Boolean(navigator.serviceWorker.controller);navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{const offer=()=>{if(reg.waiting&&navigator.serviceWorker.controller){$('updateApp').hidden=false;$('updateApp').onclick=()=>{if(user&&queue(user.id).length&&!confirm('Atualizar agora? Suas pendências serão preservadas.'))return;reg.waiting.postMessage({type:'ACTIVATE'});};}};offer();reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',offer));navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlledAtLoad&&authMode!=='password')location.reload();});}).catch(()=>{$('pwaMessage').textContent='Não foi possível preparar o uso offline. A agenda continua disponível com internet.';});}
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


