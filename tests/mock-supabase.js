// Test only: fixture users and backend. Never included by production index.html.
(() => {
 const users=[{id:'a',email:'a@example.invalid'},{id:'b',email:'b@example.invalid'},{id:'c',email:'c@example.invalid'}];
 const members=users.map((u,i)=>({user_id:u.id,group_id:'g',display_name:['Ezequiel','Bruna','Renato Cirino'][i]}));
 const state={sessions:[],results:[],goals:[],operations:new Set(),authorized:[],admin:false,user:null,callback:()=>{},offline:false};
 state.invitation=new URLSearchParams(location.hash.slice(1)).get('type')==='invite';if(state.invitation)state.user=users[0];
 state.stravaConfigured=true;state.stravaConnections={a:{athlete_id:123,athlete_name:'Atleta A privado'}};state.stravaActivities=[{user_id:'a',activity_id:456,name:'Corrida privada A',device_name:'Garmin Forerunner 255',local_date:'2026-11-11',distance_m:10000,moving_seconds:2400,start_date:'2026-11-11T09:00:00Z'}];state.stravaCalls=[];state.stravaLinks=[];state.stravaActivities.push(...[457,458].map((id,i)=>({user_id:'a',activity_id:id,name:['Warmup A','Cooldown A'][i],local_date:'2026-11-11',distance_m:3000,moving_seconds:[1080,990][i],start_date:'2026-11-11T09:00:00Z'})));
 const tables={training_strava_activities:state.stravaActivities,training_strava_result_activities:state.stravaLinks,training_members:members,training_sessions:state.sessions,training_results:state.results,training_athlete_goals:state.goals};
 state.members=members;window.testBackend=state;window.confirm=()=>true;
 const query=table=>{
  let filters=[],start=0,end=Infinity,limit=Infinity;
  const q={select(){return q;},eq(k,v){filters.push(r=>r[k]===v);return q;},is(k,v){filters.push(r=>(r[k]??null)===v);return q;},in(k,v){filters.push(r=>v.includes(r[k]));return q;},order(){return q;},limit(n){limit=n;return q;},range(a,b){start=a;end=b;return q;},then(resolve){resolve({data:structuredClone(tables[table].filter(r=>(table==='training_athlete_goals'?(state.admin||r.user_id===state.user?.id):(table!=='training_results'||r.source!=='strava'||r.user_id===state.user?.id||members.find(m=>m.user_id===r.user_id)?.strava_shared_at))&&filters.every(f=>f(r))).slice(start,Math.min(end+1,limit))),error:null});}};return q;
 };
 const client={functions:{invoke:async(name,{body})=>{state.stravaCalls.push({uid:state.user.id,...body});if(body.action==='status')return {data:{configured:state.stravaConfigured,connection:state.stravaConnections[state.user.id]||null}};if(body.action==='sync')return {data:{imported:1}};if(body.action==='link'){const existing=state.results.find(r=>r.session_id===body.session_id&&r.user_id===state.user.id);if((existing?.version??0)!==body.version)return {data:{error:'O resultado mudou.'}};const ids=body.activity_ids||[body.activity_id],selected=state.stravaActivities.filter(a=>a.user_id===state.user.id&&ids.includes(a.activity_id));const patch={actual_km:Math.round(selected.reduce((n,a)=>n+a.distance_m,0)/10)/100,duration_seconds:selected.reduce((n,a)=>n+a.moving_seconds,0),source:'strava',source_device:[...new Set(selected.map(a=>a.device_name).filter(Boolean))].join(', ')||null,strava_activity_id:body.activity_ids?.[0]||body.activity_id};if(existing)Object.assign(existing,patch,{version:existing.version+1});else state.results.push({session_id:body.session_id,user_id:state.user.id,status:'done',notes:'',version:1,...patch});for(let i=state.stravaLinks.length-1;i>=0;i--)if(state.stravaLinks[i].session_id===body.session_id&&state.stravaLinks[i].user_id===state.user.id)state.stravaLinks.splice(i,1);for(const a of selected)state.stravaLinks.push({session_id:body.session_id,user_id:state.user.id,activity_id:a.activity_id,distance_m:a.distance_m,moving_seconds:a.moving_seconds});return {data:{linked:true}};}return {data:{}};}},from:query,async rpc(name,args={}){
  const {op_id,body}=args;
  if(state.offline)return {error:{message:'Failed to fetch'}};
  if(name==='save_training_athlete_goal'){
   if(!state.admin&&args.p_user!==state.user?.id)return {error:{message:'permission denied'}};
   let item=state.goals.find(g=>g.group_id===args.p_group&&g.user_id===args.p_user);
   if((item?.version||0)!==args.p_version)return {error:{message:'CONFLICT: stale goal'}};
   if(!item){item={group_id:args.p_group,user_id:args.p_user,version:0};state.goals.push(item);}
   Object.assign(item,{goal:args.p_goal,race_name:args.p_race_name,race_date:args.p_race_date,version:item.version+1});
   return {data:item.version};
  }
  if(name==='set_strava_sharing'){members.find(m=>m.user_id===state.user.id).strava_shared_at=args.p_share?new Date().toISOString():null;return {data:null};}
  if(name==='claim_training_invitation')return {data:'g'};
  if(name==='training_is_admin')return {data:Boolean(state.admin)};
  if(name==='training_admin_students')return {data:[{display_name:'Aluno A',user_id:'a',status:'ativo'},...state.authorized.map(x=>({display_name:x.p_name,user_id:null,status:'pendente'}))]};
  if(name==='training_admin_authorize_student'){state.authorized.push(args);return {data:true};}
  if(state.operations.has(op_id))return {data:null};
  const d=body.data;
  if(body.kind==='create'||body.kind==='import'){if(!state.sessions.some(s=>s.id===d.id))state.sessions.push({...d,version:1,deleted_at:null});}
  else if(body.kind==='update'||body.kind==='delete'){
   const s=state.sessions.find(s=>s.id===d.id);if(!s||s.version!==body.version)return {error:{message:'CONFLICT: stale'}};
   Object.assign(s,body.kind==='delete'?{deleted_at:'now'}:d,{version:s.version+1});
  }else if(body.kind==='result'){
   let r=state.results.find(r=>r.session_id===d.session_id&&r.user_id===state.user.id);
   if((r?.version||0)!==body.version)return {error:{message:'CONFLICT: result'}};
   if(!r){r={user_id:state.user.id,version:0};state.results.push(r);}Object.assign(r,d,{version:r.version+1});
  }
  state.operations.add(op_id);return {data:null};
 },auth:{
  async getSession(){return {data:{session:state.user?{user:state.user}:null}};},
  onAuthStateChange(callback){state.callback=callback;},
  async signInWithPassword({email}){state.user=users.find(u=>u.email===email);return {data:{session:{user:state.user}}};},
  async signOut(){state.user=null;state.callback('SIGNED_OUT',null);return {};},
  async resetPasswordForEmail(){return {};},async signUp(){return {data:{session:null}};},async updateUser(){state.passwordSet=true;return {};}
 }};
 window.supabase={createClient:()=>{history.replaceState(null,'',location.pathname);return client;}};
})();


