// Prévia de design: backend fictício em memória. Nunca é carregado pelo index.html de produção.
// Nada é enviado ao Supabase nem ao Strava; recarregar a página volta aos dados iniciais.
(() => {
 // The local Wi-Fi preview runs over HTTP and may not have crypto.randomUUID.
 if (!crypto.randomUUID) {
  crypto.randomUUID = () => {
   const bytes = crypto.getRandomValues(new Uint8Array(16));
   bytes[6] = (bytes[6] & 0x0f) | 0x40;
   bytes[8] = (bytes[8] & 0x3f) | 0x80;
   const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
   return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  };
 }
 const DAY = 86400000;
 const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
 const today = new Date(); today.setHours(12, 0, 0, 0);
 const todayISO = iso(today);
 const addDays = (d, n) => new Date(d.getTime() + n * DAY);
 const monday = addDays(today, -((today.getDay() + 6) % 7));
 let seed = 7;
 const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

 const users = [
  {id: 'r', email: 'renato@exemplo.invalid', name: 'Renato Cirino', admin: true},
  {id: 'e', email: 'ezequiel@exemplo.invalid', name: 'Ezequiel', admin: true},
  {id: 'b', email: 'bruna@exemplo.invalid', name: 'Bruna', admin: true},
  {id: 's1', email: 'mariana@exemplo.invalid', name: 'Mariana Alves'},
  {id: 's2', email: 'carlos@exemplo.invalid', name: 'Carlos Eduardo Lima'},
  {id: 's3', email: 'ana@exemplo.invalid', name: 'Ana Beatriz Souza'},
  {id: 's4', email: 'joao@exemplo.invalid', name: 'João Pedro Martins de Albuquerque Figueiredo'},
  {id: 's5', email: 'lucia@exemplo.invalid', name: 'Lúcia Ferreira'},
  {id: 's6', email: 'tiago@exemplo.invalid', name: 'Tiago Nogueira'},
 ];
 const members = users.map(u => ({user_id: u.id, group_id: 'g', display_name: u.name, created_at: '2026-01-01', strava_shared_at: u.id === 's2' ? '2026-11-01' : null}));
 const sessions = [], results = [], goals = [], stravaActivities = [], stravaLinks = [], operations = new Set();
 const state = {user: null, callback: () => {}, authorized: []};

 // Each athlete has a plan with a different rhythm; the coach's own plan is lighter.
 const plans = {
  s1: {pace: 335, days: [1, 3, 5, 6]}, s2: {pace: 300, days: [0, 2, 4, 5]}, s3: {pace: 380, days: [1, 3, 5]},
  s4: {pace: 345, days: [2, 5]}, s5: {pace: 410, days: [1, 4]}, s6: {pace: 315, days: [0, 2, 3, 5]},
  r: {pace: 290, days: [1, 3, 5]}, e: {pace: 320, days: [1, 3, 5]}, b: {pace: 330, days: [2, 5]},
 };
 const workouts = [
  {title: 'Intervalado 6 × 800 m', km: 8, period: 'Manhã', description: 'Aquecimento: 2 km leve + 4 educativos.\nPrincipal: 6 × 800 m em ritmo de 5 km, com 2 min de trote entre os tiros.\nDesaquecimento: 1,5 km bem leve.'},
  {title: 'Rodagem leve', km: 7, period: 'Noite', description: 'Ritmo confortável, dá para conversar. Se o dia estiver quente, priorize a sensação e não o pace.'},
  {title: 'Longão progressivo', km: 14, period: 'Manhã', description: 'Comece bem solto nos primeiros 6 km. Do km 7 ao 11, acelere aos poucos até o ritmo de prova de meia maratona. Os últimos 3 km voltam ao ritmo confortável.\n\nHidratação a cada 25–30 minutos. Leve gel se passar de 1h20. Anote como se sentiu no final: cansaço, dores e sono da noite anterior ajudam a ajustar a próxima semana.'},
  {title: 'Regenerativo', km: 5, period: 'Tarde', description: 'Bem leve, só para soltar as pernas.'},
  {title: 'Fartlek 10 × 1 min', km: 8, period: 'Noite', description: '10 × 1 min forte / 1 min leve, depois 2 km leves.'},
 ];
 const devices = ['Garmin Forerunner 255', 'Amazfit Cheetah', 'Apple Watch'];
 let n = 0;
 for (const [uid, plan] of Object.entries(plans)) {
  for (let w = -7; w <= 1; w++) {
   for (const [k, dow] of plan.days.entries()) {
    const date = addDays(monday, w * 7 + dow), d = iso(date);
    const base = workouts[(k + (w & 1)) % workouts.length];
    const km = base.km + (base.km > 10 ? Math.max(0, w + 7) % 4 : 0);
    const id = `demo-${uid}-${++n}`;
    sessions.push({id, group_id: 'g', training_date: d, period: base.period, title: base.title + (base.km > 10 ? ` ${km} km` : ''), description: base.description, planned_km: km, state: w === 1 && k === plan.days.length - 1 ? 'open' : 'planned', target_user_ids: [uid], version: 1, deleted_at: null});
    if (d >= todayISO) continue;
    const roll = rand();
    if (roll < .1) continue; // Sem resultado visível: neutro, não significa treino perdido.
    if (roll < .15) { results.push({session_id: id, user_id: uid, status: 'skipped', actual_km: null, duration_seconds: null, notes: 'Gripe, descansei.', version: 1}); continue; }
    const actual = Math.round((km + (rand() - .4) * 1.2) * 100) / 100;
    const strava = rand() < .5;
    results.push({session_id: id, user_id: uid, status: 'done', actual_km: actual, duration_seconds: Math.round(actual * (plan.pace + (rand() - .5) * 30)), notes: rand() < .25 ? 'Me senti bem, terminei forte.' : '', source: strava ? 'strava' : 'manual', source_device: strava ? devices[Math.floor(rand() * devices.length)] : null, version: 1});
   }
  }
 }
 // Today always has a workout for the student and for the coach, to show the "Hoje" card.
 for (const uid of ['s1', 'r']) if (!sessions.some(s => s.training_date === todayISO && s.target_user_ids.includes(uid)))
  sessions.push({id: `demo-${uid}-today`, group_id: 'g', training_date: todayISO, period: 'Manhã', title: 'Rodagem leve 6 km', description: 'Ritmo confortável. Termine com 4 acelerações de 80 m.', planned_km: 6, state: 'planned', target_user_ids: [uid], version: 1, deleted_at: null});

 const inDays = n => iso(addDays(today, n));
 goals.push(
  {group_id: 'g', user_id: 's1', goal: 'Completar minha primeira meia maratona abaixo de 2h10', race_name: 'Meia Maratona do Rio', race_date: inDays(56), version: 1},
  {group_id: 'g', user_id: 's2', goal: 'Baixar os 10 km para menos de 50 minutos', race_name: 'Corrida de Fim de Ano 10 km', race_date: inDays(18), version: 1},
  {group_id: 'g', user_id: 's3', goal: 'Correr 5 km sem caminhar', race_name: '', race_date: null, version: 1},
  {group_id: 'g', user_id: 'r', goal: 'Manter a base aeróbica e voltar aos 21 km', race_name: 'Maratona de Porto Alegre', race_date: inDays(160), version: 1},
 );
 // Recent Strava runs: one matches a workout, another was a day without workout.
 for (const uid of ['s1', 'r']) {
  const mine = sessions.filter(s => s.target_user_ids.includes(uid)).map(s => s.training_date);
  for (let back = 1; back <= 6; back++) {
   const d = inDays(-back);
   if (mine.includes(d)) continue;
   stravaActivities.push({user_id: uid, activity_id: 9100 + back + (uid === 'r' ? 50 : 0), name: 'Corrida no parque', device_name: 'Garmin Forerunner 255', local_date: d, distance_m: 6420, moving_seconds: 2190, start_date: d + 'T10:15:00Z'});
   break;
  }
 }

 const me = () => users.find(u => u.id === state.user?.id);
 const isAdmin = () => Boolean(me()?.admin);
 const visible = (table, row) => {
  const u = me(); if (!u) return false;
  if (table === 'training_members') return u.admin || row.user_id === u.id;
  if (table === 'training_sessions') return u.admin || !row.target_user_ids.length || row.target_user_ids.includes(u.id);
  if (table === 'training_results') return row.user_id === u.id || (u.admin && (row.source !== 'strava' || members.find(m => m.user_id === row.user_id)?.strava_shared_at));
  if (table === 'training_athlete_goals') return u.admin || row.user_id === u.id;
  return row.user_id === u.id;
 };
 const tables = {training_members: members, training_sessions: sessions, training_results: results, training_athlete_goals: goals, training_strava_activities: stravaActivities, training_strava_result_activities: stravaLinks};
 const query = table => {
  const filters = []; let start = 0, end = Infinity, limit = Infinity;
  const q = {
   select() { return q; }, order() { return q; },
   eq(k, v) { filters.push(r => r[k] === v); return q; },
   is(k, v) { filters.push(r => (r[k] ?? null) === v); return q; },
   in(k, v) { filters.push(r => v.includes(r[k])); return q; },
   limit(x) { limit = x; return q; }, range(a, b) { start = a; end = b; return q; },
   then(resolve) { setTimeout(() => resolve({data: structuredClone(tables[table].filter(r => visible(table, r) && filters.every(f => f(r))).slice(start, Math.min(end + 1, limit))), error: null}), 60); },
  };
  return q;
 };
 const reply = data => new Promise(r => setTimeout(() => r(data), 120));
 const client = {
  from: query,
  functions: {async invoke(_name, {body}) {
   const uid = state.user.id;
   if (body.action === 'status') return reply({data: {configured: true, connection: ['s1', 'r'].includes(uid) ? {athlete_id: 1, athlete_name: me().name, last_synced_at: new Date(Date.now() - 3600e3).toISOString()} : null, automatic: {enabled: true}, can_enable_auto: false}});
   if (body.action === 'sync') return reply({data: {imported: stravaActivities.filter(a => a.user_id === uid).length}});
   if (body.action === 'link') {
    const existing = results.find(r => r.session_id === body.session_id && r.user_id === uid);
    if ((existing?.version ?? 0) !== body.version) return reply({data: {error: 'O resultado mudou.'}});
    const picked = stravaActivities.filter(a => a.user_id === uid && body.activity_ids.includes(a.activity_id));
    const patch = {status: 'done', actual_km: Math.round(picked.reduce((s, a) => s + a.distance_m, 0) / 10) / 100, duration_seconds: picked.reduce((s, a) => s + a.moving_seconds, 0), source: 'strava', source_device: picked[0]?.device_name || null};
    if (existing) Object.assign(existing, patch, {version: existing.version + 1}); else results.push({session_id: body.session_id, user_id: uid, notes: '', version: 1, ...patch});
    for (const a of picked) stravaLinks.push({session_id: body.session_id, user_id: uid, activity_id: a.activity_id});
    return reply({data: {linked: true}});
   }
   return reply({data: {error: 'Na prévia, a conexão real com o Strava fica desativada.'}});
  }},
  async rpc(name, args = {}) {
   await reply();
   if (name === 'claim_training_invitation') return {data: 'g'};
   if (name === 'training_is_admin') return {data: isAdmin()};
   if (name === 'training_admin_students') return {data: [...users.filter(u => !u.admin).map(u => ({display_name: u.name, user_id: u.id, status: 'ativo'})), {display_name: 'Paula Ramos', user_id: null, status: 'pendente'}, ...state.authorized.map(x => ({display_name: x.p_name, user_id: null, status: 'pendente'}))]};
   if (name === 'training_admin_authorize_student') { state.authorized.push(args); return {data: true}; }
   if (name === 'set_strava_sharing') { members.find(m => m.user_id === state.user.id).strava_shared_at = args.p_share ? new Date().toISOString() : null; return {data: null}; }
   if (name === 'save_training_athlete_goal') {
    if (!isAdmin() && args.p_user !== state.user.id) return {error: {message: 'permission denied'}};
    let g = goals.find(x => x.user_id === args.p_user);
    if ((g?.version || 0) !== args.p_version) return {error: {message: 'CONFLICT'}};
    if (!g) { g = {group_id: 'g', user_id: args.p_user, version: 0}; goals.push(g); }
    Object.assign(g, {goal: args.p_goal, race_name: args.p_race_name, race_date: args.p_race_date, version: g.version + 1});
    return {data: g.version};
   }
   if (name === 'apply_training_operation') {
    const {op_id, body} = args, d = body.data;
    if (operations.has(op_id)) return {data: null};
    if (body.kind === 'create' || body.kind === 'import') { if (!sessions.some(s => s.id === d.id)) sessions.push({...d, version: 1, deleted_at: null}); }
    else if (body.kind === 'update' || body.kind === 'delete') {
     const s = sessions.find(s => s.id === d.id); if (!s || s.version !== body.version) return {error: {message: 'CONFLICT: stale'}};
     Object.assign(s, body.kind === 'delete' ? {deleted_at: 'now'} : d, {version: s.version + 1});
    } else if (body.kind === 'result') {
     let r = results.find(r => r.session_id === d.session_id && r.user_id === state.user.id);
     if ((r?.version || 0) !== body.version) return {error: {message: 'CONFLICT: result'}};
     if (!r) { r = {user_id: state.user.id, version: 0}; results.push(r); }
     Object.assign(r, d, {source: r.source === 'strava' ? 'strava' : 'manual', version: r.version + 1});
    }
    operations.add(op_id); return {data: null};
   }
   return {data: null};
  },
  auth: {
   async getSession() { return {data: {session: state.user ? {user: state.user} : null}, error: null}; },
   onAuthStateChange(cb) { state.callback = cb; return {data: {subscription: {unsubscribe() {}}}}; },
   async signInWithPassword({email}) {
    const u = users.find(x => x.email === String(email).trim().toLowerCase());
    if (!u) return {data: {}, error: {message: 'Invalid login credentials'}};
    state.user = {id: u.id, email: u.email}; sessionStorage.setItem('treinos-demo-user', u.id);
    return {data: {session: {user: state.user}}, error: null};
   },
   async signOut() { state.user = null; sessionStorage.removeItem('treinos-demo-user'); state.callback('SIGNED_OUT', null); return {error: null}; },
   async resetPasswordForEmail() { return {error: null}; },
   async signUp() { return {data: {session: null}, error: null}; },
   async updateUser() { return {error: null}; },
  },
 };
 // ?perfil=aluno or ?perfil=admin opens directly with that account.
 const profile = new URLSearchParams(location.search).get('perfil');
 const startId = profile === 'admin' ? 'r' : profile === 'aluno' ? 's1' : sessionStorage.getItem('treinos-demo-user') || 's1';
 const startUser = users.find(u => u.id === startId);
 if (startUser) state.user = {id: startUser.id, email: startUser.email};
 window.supabase = {createClient: () => client};

 // The preview never touches the real accounts: each browser keeps its own fictional copy.
 for (const key of Object.keys(localStorage)) if (key.startsWith('treinos-preview:')) localStorage.removeItem(key);

 document.addEventListener('DOMContentLoaded', () => {
  const bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.innerHTML = '<span><b>Prévia</b> · dados fictícios, nada é salvo</span><span class="demo-switch"><button type="button" data-demo="aluno">Aluna</button><button type="button" data-demo="admin">Treinador</button></span>';
  document.body.prepend(bar);
  bar.addEventListener('click', e => {
   const b = e.target.closest('[data-demo]'); if (!b) return;
   sessionStorage.removeItem('treinos-demo-user');
   location.href = location.pathname + '?perfil=' + b.dataset.demo;
  });
  const style = document.createElement('style');
  style.textContent = `:root{--demo-h:calc(36px + env(safe-area-inset-top))}
  .demo-bar{position:sticky;top:0;z-index:22;box-sizing:border-box;height:var(--demo-h);display:flex;align-items:center;justify-content:space-between;gap:8px;padding:env(safe-area-inset-top) 12px 0;background:#2a2410;color:#ffe3a3;font:600 12.5px/1.3 system-ui,sans-serif;border-bottom:1px solid #f5b54433}
  .demo-bar + .app-header{top:var(--demo-h);padding-top:0;min-height:var(--header-h)}
  .viewing-student{top:calc(var(--header-h) + var(--demo-h) + 8px)}
  @media (min-width:960px){.tabs{top:calc(var(--header-h) + var(--demo-h))}}
  .demo-switch{display:flex;gap:4px}.demo-switch button{min-height:28px;padding:2px 10px;border-radius:999px;font-size:12px;background:#ffffff14;color:#ffe3a3;border:1px solid #f5b54455}`;
  document.head.append(style);
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.style.marginTop = '18px';
  hint.innerHTML = 'Prévia: use <b>mariana@exemplo.invalid</b> (aluna) ou <b>renato@exemplo.invalid</b> (treinador) com qualquer senha de 8 caracteres, ou os botões no topo.';
  document.getElementById('authPanel')?.append(hint);
 });
})();
