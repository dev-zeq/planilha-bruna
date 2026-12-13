// Summaries only use results already visible to the current account.
export function summarizeAthlete({sessions, results, athleteId, viewerId, from, to, today}) {
 const relevant=sessions.filter(s=>s.training_date>=from&&s.training_date<=to&&(!s.target_user_ids?.length||s.target_user_ids.includes(athleteId)));
 const bySession=new Map(results.filter(r=>r.user_id===athleteId&&(athleteId===viewerId||r.source!=='strava')).map(r=>[r.session_id,r]));
 const completed=relevant.map(s=>({session:s,result:bySession.get(s.id)})).filter(x=>x.result?.status==='done');
 const validNumber=n=>Number.isFinite(Number(n))&&Number(n)>0;
 const distance=completed.reduce((sum,x)=>sum+(validNumber(x.result.actual_km)?Number(x.result.actual_km):0),0);
 const paced=completed.filter(x=>validNumber(x.result.actual_km)&&validNumber(x.result.duration_seconds));
 const paceKm=paced.reduce((sum,x)=>sum+Number(x.result.actual_km),0);
 const paceSeconds=paced.reduce((sum,x)=>sum+Number(x.result.duration_seconds),0);
 const noVisibleResult=relevant.filter(s=>s.training_date<=today&&!bySession.has(s.id)).length;
 const latest=[...completed].sort((a,b)=>b.session.training_date.localeCompare(a.session.training_date)||String(b.session.id).localeCompare(String(a.session.id)));
 return {total:relevant.length,done:completed.length,distance,paceKm,paceSeconds,noVisibleResult,latest};
}
