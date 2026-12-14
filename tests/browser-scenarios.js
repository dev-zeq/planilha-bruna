const $=id=>document.getElementById(id),state=window.testBackend;
const wait=async predicate=>{for(let i=0;i<500;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}throw Error('Timeout waiting for UI');};
const assert=(value,text)=>{if(!value)throw Error(text);};
const submit=id=>$(id).dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
const login=async email=>{$('email').value=email;$('password').value='test-only-password';submit('authForm');await wait(()=>!$('appPanel').hidden);await wait(()=>document.querySelectorAll('[data-filter]').length===3);};
const statusSynced=()=>$('statusMessage').textContent.includes('Todas as alterações');
// The evolution cards must remain readable at the mobile test viewport.
const checkEvolutionLayout=()=>{
 for(const card of $('rankList').querySelectorAll('li')){
  const box=card.getBoundingClientRect();
  const items=[...card.children].filter(el=>getComputedStyle(el).display!=='none');
  let previousBottom=box.top;
  for(const item of items){
   const rect=item.getBoundingClientRect();
   assert(rect.left>=box.left-1&&rect.right<=box.right+1,'evolution item exceeds its card');
   assert(rect.top>=previousBottom-1,'evolution card items overlap');
   previousBottom=rect.bottom;
  }
 }
};
try{
 if(state.invitation){await wait(()=>$('authTitle').textContent==='Definir nova senha');assert($('appPanel').hidden,'invite waits for password');$('password').value='test-only-new-password';submit('authForm');await wait(()=>!$('appPanel').hidden);assert(state.passwordSet,'invitation password saved');await wait(()=>document.querySelectorAll('[data-filter]').length===3);$('logout').click();await wait(()=>!$('authPanel').hidden);}
 await wait(()=>$('statusMessage').textContent.includes('Entre para'));
 await login('a@example.invalid');await wait(statusSynced);
 // The status pill draws its dot in CSS, without text glyphs that could be mis-encoded.
 assert(!/â/.test(getComputedStyle($('syncState'),'::before').content)&&$('syncState').textContent==='Em dia','sync pill readable');
 $('new').click();assert($('sessionDialog').open,'new dialog');$('titleInput').value='<img src=x onerror=alert(1)>';$('trainingDate').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);$('plannedInput').value='10';for(const target of $('targets').querySelectorAll('input'))target.checked=true;submit('sessionForm');
 await wait(()=>state.sessions.length===1);await wait(statusSynced);
 assert(!document.querySelector('#days img'),'XSS title escaped');
 assert(!document.body.textContent.includes('Atrasado'),'a workout without a result is never called late');
 document.querySelector('[data-result]').click();$('actualInput').value='10';$('durationInput').value='00:40:00';submit('resultForm');await wait(()=>state.results.length===1);await wait(statusSynced);
 assert(state.results[0].user_id==='a','result identity A');
 // Private Strava panel and explicit result link use the current athlete and version.
 document.querySelector('[data-tab="strava"]').click();assert(!$('tabStrava').hidden&&$('tabWeek').hidden,'Strava tab shown');await wait(()=>$('stravaActivities').textContent.includes('Corrida privada A'));assert($('stravaActivities').textContent.includes('Gravado com Garmin Forerunner 255'),'activity credits its recording device');
 $('stravaSync').click();await wait(()=>$('stravaMessage').textContent.includes('verificada'));assert(state.stravaCalls.some(x=>x.action==='sync'&&x.uid==='a'),'sync tied to A');
 document.querySelector('[data-strava-link]').click();await wait(()=>$('stravaLinkDialog').open);$('stravaSession').value=state.sessions[0].id;submit('stravaLinkForm');await wait(()=>!$('stravaLinkDialog').open);await wait(()=>state.results[0].source==='strava');assert(state.stravaCalls.some(x=>x.action==='link'&&x.version===1&&x.uid==='a'),'explicit link uses own result CAS');
 // Warmup/main/cooldown sum to one result; a second athlete remains independent.
 // The link action is still finishing; selections are ignored until the panel is idle again.
 await wait(()=>!$('stravaSync').disabled);
 for(const input of document.querySelectorAll('[data-strava-select]'))input.click();
 assert($('stravaSelected').textContent.includes('3 atividade(s)'),'three activities selected');assert($('stravaSelected').textContent.includes('16 km'),'combined distance preview');
 $('stravaGroup').click();await wait(()=>$('stravaLinkDialog').open);$('stravaSession').value=state.sessions[0].id;submit('stravaLinkForm');await wait(()=>!$('stravaLinkDialog').open);assert(state.results.length===1,'grouping does not duplicate results');assert(state.results[0].actual_km===16&&state.results[0].duration_seconds===4470,'aggregate metrics from three source activities');assert(state.stravaCalls.some(x=>x.action==='link'&&x.activity_ids?.length===3&&x.version===2),'group link uses version and activity list');
 // Sharing is opt-in: only after A confirms does the group see A's Strava result.
 assert(!$('stravaShare').checked,'sharing starts off');$('stravaShare').click();await wait(()=>$('stravaConfirm').open);$('stravaConfirmYes').click();await wait(()=>Boolean(state.members[0].strava_shared_at));await wait(()=>$('stravaShare').checked&&!$('stravaShare').disabled);
 document.querySelector('[data-tab="week"]').click();
 $('logout').click();await wait(()=>!$('authPanel').hidden);await login('b@example.invalid');await wait(statusSynced);
 await wait(()=>$('stravaConnection').textContent.includes('Nenhuma conta'));assert(!$('stravaActivities').textContent.includes('Corrida privada A'),'B cannot see A private panel after account change');assert(!$('stravaConnect').disabled,'B can connect own Strava');assert(document.querySelectorAll('.entry').length===1,'B sees shared session');assert(state.results.length===1,'B not automatically complete');assert(document.querySelector('[data-result]').textContent==='Registrar resultado','B owns independent action');
 document.querySelector('[data-filter="a"]').click();assert($('days').textContent.includes('16 km'),'B sees the Strava result A chose to share');assert($('days').textContent.includes('Garmin Forerunner 255'),'shared result credits the recording device');assert(!document.querySelector('[data-result]'),'B cannot complete for A');document.querySelector('[data-filter="b"]').click();
 document.querySelector('[data-edit]').click();$('titleInput').value='B updated';submit('sessionForm');await wait(()=>state.sessions[0].title==='B updated');await wait(statusSynced);
 $('logout').click();await wait(()=>!$('authPanel').hidden);await login('c@example.invalid');await wait(statusSynced);assert($('days').textContent.includes('B updated'),'C sees edit');assert(state.results.length===1,'C independent');
 // Simulated network failure: persist operation and send on retry.
 state.offline=true;$('new').click();$('titleInput').value='Offline pending';$('trainingDate').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);submit('sessionForm');await wait(()=>!$('queuePanel').hidden);assert(state.sessions.length===1,'offline not falsely confirmed');
 state.offline=false;$('refresh').click();await wait(()=>state.sessions.length===2);await wait(statusSynced);
 // Concurrent edit: stale version must stop queue without overwriting.
 document.querySelector('[data-edit="'+state.sessions[0].id+'"]').click();state.sessions[0].version++;$('titleInput').value='Stale edit';submit('sessionForm');await wait(()=>Boolean(document.querySelector('[data-discard]')));assert(state.sessions[0].title==='B updated','conflict preserves remote edit');
 document.querySelector('[data-discard]').click();await wait(()=>$('queuePanel').hidden);await wait(statusSynced);
 document.querySelector('[data-delete="'+state.sessions[0].id+'"]').click();await wait(()=>state.sessions[0].deleted_at);await wait(statusSynced);assert(document.querySelectorAll('.entry').length===1,'deleted session hidden');
 // Pasted plan: preview first, nothing saved until confirmed, only the chosen athlete, repeat is ignored.
 {const before=state.sessions.length,plan='[{"data":"2030-01-02","titulo":"Plano A <b>x</b>","descricao":"solto","km":8},{"data":"2030-01-03","titulo":"Plano B"}]';
 $('pastePlan').click();assert($('planDialog').open,'plan dialog');$('planText').value='nao json';$('planReview').click();assert($('planError').textContent.includes('JSON'),'bad plan explained');assert(state.sessions.length===before,'bad plan saves nothing');
 $('planText').value=plan;$('planReview').click();assert(!$('planStep2').hidden&&$('planList').children.length===2,'preview lists both');assert(!$('planList').querySelector('b'),'plan text escaped');assert(state.sessions.length===before,'preview saves nothing');
 const boxes=[...$('planTargets').querySelectorAll('input')];assert(boxes.filter(b=>b.checked).length===1,'only viewed athlete preselected');
 submit('planForm');await wait(()=>state.sessions.length===before+2);await wait(statusSynced);
 const made=state.sessions.slice(before);assert(made.every(x=>x.target_user_ids.length===1&&x.version===1&&x.state==='planned'),'created for one athlete via normal create');
 $('pastePlan').click();$('planText').value=plan;$('planReview').click();assert($('planError').textContent.includes('já constam'),'repeat ignored');assert(state.sessions.length===before+2,'no duplicates');$('planDialog').close();}
 // Pace tab: calculators and tables work, errors are explained, and the page never scrolls sideways on mobile.
 {document.querySelector('[data-tab="pace"]').click();assert(!$('tabPace').hidden&&$('tabWeek').hidden,'Pace tab shown');
 const type=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('input',{bubbles:true}));$(id).dispatchEvent(new Event('change',{bubbles:true}));};
 const pick=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}));};
 const view=name=>document.querySelector(`[data-pace-view="${name}"]`).click();
 const fits=where=>assert(document.documentElement.scrollWidth<=innerWidth+1,'no horizontal overflow in '+where);
 type('paceInput','132');assert($('paceInput').value==='1:32','digits 132 become 1:32 by themselves');let text=$('paceResult').textContent;
 assert(['3:50','6:10','15,65','19:10','38:20','1:32.0'].every(x=>text.includes(x)),'lap 1:32 gives pace, mile pace, speed and race times: '+text.slice(0,200));fits('Ritmo');assert(getComputedStyle($('paceResult').querySelector('.pace-grid')).display==='grid'&&getComputedStyle($('paceResult').querySelector('.table-wrap')).overflowX==='auto','pace results are laid out');
 type('paceInput','1:92');assert($('paceError').textContent.includes('segundos')&&$('paceResult').textContent==='','invalid time is explained and clears the result');
 pick('paceMode','kmh');type('paceInput','18');assert($('paceResult').textContent.includes('3:20'),'18 km/h is 3:20/km');
 view('laps');assert(!$('paceView-laps').hidden&&$('paceView-calc').hidden,'laps view shown');type('lapsInput','1');pick('lapsUnit','mile');
 assert($('lapsResult').textContent.includes('4 voltas + 9,3 m'),'one mile is 4 laps + 9,3 m: '+$('lapsResult').textContent);fits('Voltas');
 view('table');assert($('tblResult').querySelectorAll('tbody tr').length===37,'default pace table has 37 rows');fits('Tabela');
 document.querySelector('[data-pace-km="230"]').click();assert(!$('paceView-calc').hidden&&$('paceMode').value==='km'&&$('paceInput').value==='3:50','tapping a table row fills the calculator');
 assert($('paceResult').textContent.includes('1:32.0'),'row 3:50/km gives a 1:32.0 lap');
 view('splits');type('spDist','10');type('spTime','3820');assert($('spTime').value==='38:20','digits 3820 become 38:20 by themselves');pick('spEvery','400');
 assert($('spResult').querySelectorAll('tbody tr').length===25&&$('spResult').querySelector('tbody tr:last-child').textContent.includes('38:20.0'),'10 km in 38:20 every 400 m: 25 rows ending on 38:20.0');fits('Parciais 400 m');
 pick('spEvery','1000');assert($('spResult').querySelectorAll('tbody tr').length===10,'10 km every 1 km: 10 rows');fits('Parciais 1 km');
 document.querySelector('[data-tab="week"]').click();assert(!$('tabWeek').hidden&&$('tabPace').hidden,'back to the week tab');}
 // A run without a workout: the orange card offers to create the workout and link the run in one step.
 {$('logout').click();await wait(()=>!$('authPanel').hidden);await login('a@example.invalid');await wait(statusSynced);
 state.stravaActivities.push({user_id:'a',activity_id:900,name:'Corrida da tarde',device_name:'Garmin Forerunner 255',local_date:'2026-12-05',distance_m:10009,moving_seconds:2610,start_date:'2026-12-05T16:20:00Z'},{user_id:'a',activity_id:901,name:'Teste do relogio',local_date:'2026-12-05',distance_m:17,moving_seconds:9,start_date:'2026-12-05T16:14:00Z'});
 document.querySelector('[data-tab="strava"]').click();$('stravaSync').click();await wait(()=>$('stravaMessage').textContent.includes('verificada'));
 await wait(()=>!$('stravaSuggestionCreate').hidden);assert($('stravaSuggestionDetail').textContent.includes('05/12/2026')&&$('stravaSuggestionDetail').textContent.includes('1 atividade'),'card names the run without a workout and ignores the 17 m recording: '+$('stravaSuggestionDetail').textContent);
 assert($('stravaSuggestionReview').hidden,'no existing workout to review');
 const before=state.sessions.length;$('stravaSuggestionCreate').click();await wait(()=>$('stravaLinkDialog').open);
 assert(!$('stravaLinkNew').hidden&&$('stravaLinkExisting').hidden,'dialog opens in create mode');assert($('stravaNewTitle').value==='Corrida da tarde','title comes from Strava');assert($('stravaNewPeriod').value==='Tarde','period comes from the start hour');
 const others=[...$('stravaNewTargets').querySelectorAll('input')];assert(others.length===2&&others.every(x=>!x.checked&&x.value!=='a'),'only the other athletes are offered, unchecked');
 $('stravaLinkMode').click();assert($('stravaLinkNew').hidden&&!$('stravaLinkExisting').hidden,'can go back to picking an existing workout');$('stravaLinkMode').click();
 $('stravaNewTitle').value='Rodagem 10 km';others.find(x=>x.value==='b').checked=true;submit('stravaLinkForm');
 await wait(()=>!$('stravaLinkDialog').open);await wait(()=>state.sessions.length===before+1);await wait(()=>state.results.some(r=>r.source==='strava'&&r.actual_km===10.01&&r.user_id==='a'&&state.sessions.some(s=>s.id===r.session_id&&s.title==='Rodagem 10 km')));
 const made=state.sessions.find(s=>s.title==='Rodagem 10 km');assert(made.training_date==='2026-12-05'&&made.period==='Tarde'&&made.version===1&&made.state==='planned','workout created on the day of the run');
 assert(JSON.stringify([...made.target_user_ids].sort())===JSON.stringify(['a','b']),'created for me and the athlete I ticked, not for everyone');
 assert(state.stravaCalls.some(x=>x.action==='link'&&x.session_id===made.id&&x.version===0&&x.activity_ids.length===1&&x.activity_ids[0]===900),'run linked to the new workout');
 assert(!state.stravaLinks.some(l=>l.activity_id===901),'the 17 m recording was not linked');
 await wait(()=>$('stravaSuggestionCreate').hidden);assert($('stravaMessage').textContent.includes('Treino criado'),'user is told what happened');
 assert(state.sessions.length===before+1,'exactly one workout was created');}
 // Administrators get the student tools; ordinary accounts get none of them.
 {$('logout').click();await wait(()=>!$('authPanel').hidden);state.admin=true;await login('a@example.invalid');await wait(statusSynced);
 document.querySelector('[data-tab="account"]').click();await wait(()=>!$('adminPanel').hidden);assert(!document.querySelector('[data-tab="rank"]').hidden&&$('rankTabLabel').textContent==='Alunos'&&!$('backupNote').hidden,'admin sees students and backups');document.querySelector('[data-tab="rank"]').click();assert($('rankList').textContent.includes('Bruna')&&$('rankList').querySelector('[data-evo-user]'),'admin sees student list and controls');
 assert($('rankList').textContent.includes('sem resultado visível')&&$('evolutionHint').textContent.includes('não são necessariamente'),'admin sees correctly qualified missing results');checkEvolutionLayout();
 document.querySelector('[data-goal-user="b"]').click();$('goalInput').value='Correr meia maratona';$('raceInput').value='Prova & Sol';$('raceDateInput').value='2027-03-21';submit('goalForm');await wait(()=>!$('goalDialog').open);
 assert(state.goals.some(g=>g.user_id==='b'&&g.goal==='Correr meia maratona'&&g.race_name==='Prova & Sol'),'admin saves student goal');
 assert($('rankList').textContent.includes('Correr meia maratona')&&$('rankList').textContent.includes('Prova & Sol'),'admin sees goal and race');
 $('studentName').value='Aluna Teste';$('studentEmail').value='Aluna.Teste@Example.invalid';submit('studentForm');await wait(()=>state.authorized.length===1);assert(state.authorized[0].p_email==='aluna.teste@example.invalid'&&state.authorized[0].p_name==='Aluna Teste','student authorization is normalised');await wait(()=>$('adminStudents').textContent.includes('Aluna Teste — aguardando cadastro'));
 $('logout').click();await wait(()=>!$('authPanel').hidden);state.admin=false;await login('b@example.invalid');await wait(statusSynced);assert($('adminPanel').hidden&&!document.querySelector('[data-tab="rank"]').hidden&&$('rankTabLabel').textContent==='Evolução'&&$('backupNote').hidden,'ordinary account has individual evolution without admin tools');document.querySelector('[data-tab="rank"]').click();assert($('rankList').textContent.includes('Minha evolução')&&!$('rankList').querySelector('[data-evo-user]'),'student sees only own evolution');
 assert($('rankList').textContent.includes('Histórico no período')&&$('rankList').querySelectorAll('li').length===1,'student sees individual history only');checkEvolutionLayout();
 assert($('rankList').textContent.includes('Correr meia maratona')&&$('rankList').textContent.includes('Prova & Sol'),'student sees own goal');
 document.querySelector('[data-goal-user="b"]').click();$('goalInput').value='Minha primeira meia';submit('goalForm');await wait(()=>!$('goalDialog').open);
 assert(state.goals.find(g=>g.user_id==='b').goal==='Minha primeira meia','student edits own goal');
 document.querySelector('[data-goal-user="b"]').click();state.goals.find(g=>g.user_id==='b').version++;$('goalInput').value='Rascunho';submit('goalForm');await wait(()=>$('goalError').textContent.includes('outra sessão'));
 assert($('goalDialog').open&&$('goalInput').value==='Rascunho','conflict preserves unsaved edit');$('goalDialog').close();assert(!document.querySelector('[data-tab="strava"]').hidden,'Strava stays available on the official origin and local tests');}
 await wait(()=>!document.getElementById('intro'));assert(!document.documentElement.classList.contains('intro-on'),'intro never blocks the app');
 const result=document.createElement('pre');result.id='smoke-result';result.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';result.textContent='PASS: administrator student authorization and role-based tabs, invite password setup, login A/B/C, shared create/edit/delete, own completion, grouped warmup/main/cooldown, private Strava panel reset, manual sync and explicit CAS link, escaped HTML, persisted network failure, retry and CAS conflict';document.body.append(result);
}catch(error){const result=document.createElement('pre');result.id='smoke-result';result.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';result.textContent='FAIL: '+error.stack+'; STATUS: '+$('statusMessage').textContent;document.body.append(result);}


