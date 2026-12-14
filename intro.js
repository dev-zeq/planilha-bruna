// Abertura em vídeo: toca só a parte animada (~3 s) uma vez por sessão e some.
// Nunca bloqueia o app: se o vídeo não carregar, não tocar ou o usuário preferir menos movimento, sai na hora.
(()=>{
 const intro=document.getElementById('intro');if(!intro)return;
 const video=intro.querySelector('video');
 const KEY='treinos-intro-visto',END=2.9,STALL=1600,MAX=5000;
 let closed=false,timers=[];
 const remove=()=>{intro.remove();document.documentElement.classList.remove('intro-on');};
 const close=(fade=true)=>{
  if(closed)return;closed=true;timers.forEach(clearTimeout);
  try{sessionStorage.setItem(KEY,'1');}catch{}
  if(!fade){remove();return;}
  intro.classList.add('leaving');setTimeout(remove,480);
 };
 let skip=false;
 try{skip=sessionStorage.getItem(KEY)==='1';}catch{}
 const params=new URLSearchParams(location.search);
 if(params.get('intro')==='0')skip=true;
 if(params.get('intro')==='1')skip=false;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData)skip=true;
 if(skip){remove();return;}
 document.documentElement.classList.add('intro-on');
 video.src=video.dataset.src;
 video.addEventListener('timeupdate',()=>{if(video.currentTime>=END)close();});
 video.addEventListener('ended',()=>close());
 video.addEventListener('error',()=>close(false));
 video.addEventListener('playing',()=>{clearTimeout(timers[0]);intro.classList.add('playing');},{once:true});
 intro.addEventListener('click',()=>close());
 addEventListener('keydown',event=>{if(!closed&&(event.key==='Escape'||event.key==='Enter'||event.key===' '))close();});
 timers.push(setTimeout(()=>close(false),STALL),setTimeout(()=>close(),MAX));
 const started=video.play();
 if(started?.catch)started.catch(()=>close(false));
})();
