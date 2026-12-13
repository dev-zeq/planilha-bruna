import {escapeHTML as esc, sessionState, SESSION_STATES, durationText, paceText} from './core.mjs';

const paths = {
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  run: '<circle cx="15" cy="4" r="2"/><path d="m5 11 2-4 5 1 4 5 4-1M12 8l-3 6 6 2 1 6M9 14l-3 5H2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  record: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  flag: '<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  route: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h9a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  more: '<path stroke-width="3.3" d="M5 12h.01M12 12h.01M19 12h.01"/>',
  edit: '<path d="M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/>'
};
export const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
export const fmtKm = value => (Number(value)||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
export const initials = name => name.trim().split(/\s+/).filter((_,i,a)=>i===0 || i===a.length-1).map(x=>Array.from(x)[0]).join('').toUpperCase();
const dateLabel = iso => esc(iso.split('-').reverse().join('/'));
const metric = (title,value) => `<div><dt>${title}</dt><dd>${esc(value)}</dd></div>`;

function sourceLabel(result, privateRun=false) {
  const info = [];
  if (result.source==='strava') info.push(privateRun?'Strava privado':'Strava');
  if (result.source_device) info.push('Gravado com '+result.source_device);
  if (result.pending) info.push('Envio pendente');
  return info.length ? `<p class="source">${esc(info.join(' · '))}</p>` : '';
}

export function sessionCard(s,result,own,stravaPrivate,todayISO) {
  const state=sessionState(s,result,todayISO), done=state==='done';
  const id=esc(s.id);
  const tag=s.pending?'Aguardando envio':state==='today'?'':SESSION_STATES[state];
  const metrics=[];
  if (done) {
    if (result.actual_km!=null) metrics.push(metric('Distância',fmtKm(result.actual_km)+' km'));
    if (result.duration_seconds!=null) metrics.push(metric('Tempo',durationText(result.duration_seconds)));
    if (result.actual_km>0 && result.duration_seconds>0) metrics.push(metric('Pace',paceText(result.actual_km,result.duration_seconds)));
  }
  const meta=[
    s.period!=='Não definido' && `<span>${icon('clock')}${esc(s.period)}</span>`,
    s.planned_km!=null && `<span>${icon('route')}${fmtKm(s.planned_km)} km planejados</span>`
  ].filter(Boolean).join('');
  return `<article class="entry ${state}">
    <div class="head">
      <span class="tile">${icon(done?'check':'run')}</span>
      <div><h3>${esc(s.title)}</h3>${tag?`<span class="tag">${tag}</span>`:''}</div>
      <details class="menu"><summary aria-label="Mais ações">${icon('more')}</summary>
        <div><button class="secondary" data-edit="${id}">Editar</button><button class="danger" data-delete="${id}">Excluir</button></div>
      </details>
    </div>
    ${meta?`<div class="meta">${meta}</div>`:''}
    ${s.description?`<p class="desc">${esc(s.description)}</p>`:''}
    ${metrics.length?`<dl class="metrics">${metrics.join('')}</dl>`:''}
    ${result?sourceLabel(result,stravaPrivate):''}
    ${result?.notes?`<p class="notes">${esc(result.notes)}</p>`:''}
    ${own?`<button class="full${state==='today'?'':' secondary'}" data-result="${id}">${icon(done||state==='skipped'?'edit':'record')}${done||state==='skipped'?'Meu resultado':state==='late'?'Registrar resultado':'Concluir treino'}</button>`:''}
  </article>`;
}

function goalPanel(id,goal,available) {
  if (!available) return '<p class="hint">Conecte-se e atualize a agenda para ver o objetivo e a prova.</p>';
  const date=goal?.race_date?dateLabel(goal.race_date):'';
  return `<div class="goals">
    <div>${icon('target')}<div><h4>Objetivo</h4>${esc(goal?.goal||'Sem objetivo definido')}</div></div>
    <div>${icon('flag')}<div><h4>Próxima prova</h4>${esc(goal?.race_name||'Nenhuma prova cadastrada')}${date?`<b>${esc(date)}</b>`:''}</div></div>
    <button class="secondary full" data-goal-user="${esc(id)}">${icon('edit')}Editar objetivo e prova</button>
  </div>`;
}

function personalStats({distance,done,total,paceKm,paceSeconds,latest}) {
  return `<section class="personal">
    <dl class="metrics">
      ${metric('Distância',fmtKm(distance)+' km')}
      ${metric('Concluídos',done+' de '+total)}
      ${metric('Pace médio',paceText(paceKm,paceSeconds))}
    </dl>
    ${latest.length?volumeChart(latest):''}
  </section>`;
}

// The plot describes individual runs, oldest to newest. The list has the exact values.
function volumeChart(latest) {
  const entries=latest.slice(0,8).reverse();
  const max=Math.max(...entries.map(x=>Number(x.result.actual_km)||0));
  if (!max || entries.length<2) return '';
  return `<div class="chart" aria-hidden="true"><h4>Distância por treino · km</h4><div>${entries.map(({session,result})=>
    `<div><b>${result.actual_km==null?'—':fmtKm(result.actual_km)}</b><i style="height:${Math.round(64*(Number(result.actual_km)||0)/max)}px"></i>${dateLabel(session.training_date).slice(0,5)}</div>`
  ).join('')}</div></div>`;
}

function historyPanel(latest) {
  return `<section class="history"><h3>Histórico no período</h3>${latest.length?latest.slice(0,8).map(({session,result})=>{
    const detail=[];
    if (result.actual_km!=null) detail.push(fmtKm(result.actual_km)+' km');
    if (result.duration_seconds!=null) detail.push(durationText(result.duration_seconds));
    if (result.actual_km>0 && result.duration_seconds>0) detail.push(paceText(result.actual_km,result.duration_seconds));
    return `<div><time>${dateLabel(session.training_date)}</time><strong>${esc(session.title)}</strong>${esc(detail.join(' · '))}${sourceLabel(result)}</div>`;
  }).join(''):'<p class="hint">Seus treinos concluídos aparecerão aqui. Registre um resultado na Semana ou escolha outro período.</p>'}</section>`;
}

export function athleteCard(row,own,admin,goal,available) {
  const {m,total,done,distance,noVisibleResult,latest}=row;
  const id=esc(m.user_id), goals=goalPanel(id,goal,available);
  const personal=own?personalStats(row)+goals+historyPanel(latest):'';
  if (!admin) return `<li>${personal}</li>`;
  const last=latest.length?dateLabel(latest[0].session.training_date):'—';
  return `<li class="athlete" data-member="${id}">
    <div class="identity"><span class="avatar">${esc(initials(m.display_name))}</span><h3>${esc(m.display_name)}${own?' <small>Você</small>':''}</h3></div>
    <dl class="metrics">${metric('Na agenda',total)}${metric('Concluídos',done)}${metric('Distância',fmtKm(distance)+' km')}</dl>
    <p class="hint">Última conclusão visível · ${last}<br>${noVisibleResult} ${noVisibleResult===1?'treino':'treinos'} até hoje sem resultado visível</p>
    ${goal?.race_name?`<p class="race">${icon('flag')}<span>${esc(goal.race_name)}${goal.race_date?' · '+dateLabel(goal.race_date):''}</span></p>`:''}
    <button class="full secondary" data-evo-user="${id}">${icon('calendar')}${own?'Minha planilha':'Ver planilha'}</button>
    <details><summary>${own?'Minha evolução e objetivo':'Objetivo e próxima prova'}</summary>${own?personal:goals}</details>
  </li>`;
}
