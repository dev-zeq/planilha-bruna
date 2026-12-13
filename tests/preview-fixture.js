// Loaded by the generated demo only. Session data lives in the in-memory mock.
(() => {
  const state=window.testBackend;
  const button=document.getElementById('demoToggle');
  button.textContent=state.admin?'Prévia · Admin':'Prévia · Aluno';
  button.setAttribute('aria-label',state.admin?'Ver prévia de aluno':'Ver prévia de administrador');
  button.onclick=()=>{location.hash=state.admin?'#aluno':'#admin';location.reload();};
  const day=offset=>{
    const d=new Date();
    d.setDate(d.getDate()+offset);
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const first=-((new Date().getDay()+6)%7);
  for(const [i,athlete] of state.members.entries()){
    const uid=athlete.user_id;
    const add=(offset,title,description,km,minutes,period='Manhã')=>{
      const id=uid+'-'+state.sessions.length;
      state.sessions.push({id,group_id:'g',target_user_ids:[uid],version:1,state:'planned',training_date:day(offset),title,description,period,planned_km:km});
      if(minutes)state.results.push({session_id:id,user_id:uid,version:1,status:'done',actual_km:km,duration_seconds:minutes*60});
    };
    add(0,i===1?'Corrida contínua':'Rodagem progressiva','Comece com 2 km leves, aumente o ritmo nos 4 km seguintes e termine com 2 km de trote.',8);
    for(const offset of [first,first+2,first+4,first+6]){
      if(offset===0)continue;
      const n=offset-first;
      const [name,km,minutes]=[['Rodagem leve',6,35],['Intervalado · 6 × 400 m',5.4,28],['Corrida em ritmo de prova',7,36],['Longão',14,78]][n/2];
      add(offset,name,'Mantenha o ritmo confortável e a respiração controlada.',km,offset<0&&i!==1?minutes:0,n===2?'Noite':'Manhã');
    }
    for(let k=1;k<=8;k++)add(first-2*k,k%2?'Rodagem leve':'Treino de ritmo','',5+k%5,26+(k%5)*5);
    if(i!==1)state.goals.push({user_id:uid,group_id:'g',version:1,goal:'Completar a meia maratona em menos de 2 horas.',race_name:'Meia Maratona da Serra',race_date:day(45)});
  }
  state.stravaConnections.a.athlete_name='Marina Alves';
  for(const [i,run] of state.stravaActivities.entries()){
    run.local_date=day(0);
    run.start_date=day(0)+'T0'+(7+i)+':00:00Z';
    run.name=['Corrida no parque','Aquecimento','Desaquecimento'][i];
  }
  document.getElementById('authForm').addEventListener('submit',event=>event.preventDefault());
})();
