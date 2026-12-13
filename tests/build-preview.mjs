// Static, disposable demo. Never loads the Supabase SDK or the production service worker.
// Run from the repository root with node tests/build-preview.mjs.
import {readFile,writeFile,mkdir,copyFile,cp} from 'node:fs/promises';

const dist='test-results/previa/dist/';
await mkdir(dist,{recursive:true});
for(const file of ['core.mjs','cards.mjs','admin.mjs','evolution.mjs','pace.mjs','pace-ui.mjs','strava-suggest.mjs','styles.css','icon.svg','icon-512.png']){
  await copyFile(file,dist+file);
}
await cp('assets',dist+'assets',{recursive:true});
const read=async file=>(await readFile(file,'utf8')).replaceAll('\r\n','\n');
const html=(await read('index.html'))
  .replace('<link rel="manifest" href="./manifest.webmanifest">','<meta name="robots" content="noindex,nofollow">')
  .replace('<title>Treinos | Agenda compartilhada</title>',`<title>Treinos · Prévia</title>
<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'; script-src 'self'">`)
  .replace(/<script src="https:.*<\/script>/,'<script src="./mock.js"></script><script src="./demo.js"></script>')
  .replace('</header>','<button id="demoToggle">Prévia</button></header>')
  .replace('<form id="authForm">','<form id="authForm" inert>')
  .replace('Use o e-mail autorizado pelo seu treinador.','Demonstração sem login. Toque em Prévia no topo para trocar o perfil.')
  .replace('O aluno cria a conta com este mesmo e-mail e confirma pelo link recebido. Depois disso, vê somente a própria planilha.','Nesta prévia, use apenas nomes e endereços fictícios. Nenhum e-mail será enviado.')
  .replace('Agenda sincronizada com Supabase. Sem internet, as alterações ficam pendentes neste aparelho até o envio. Versão 2.14.0.','Prévia com dados fictícios. Recarregue para reiniciar.');
const app=(await read('app.js'))
  .replace(/const URL_API=.*\nconst PUBLIC_KEY=.*\n/,"const URL_API='',PUBLIC_KEY='';\n")
  .replace(/const STRAVA_ORIGINS=.*\nconst stravaAvailable=.*\n/,"const stravaAvailable=true;\n")
  .replace(/^if\('serviceWorker'.*$/m,'');
const mock=(await read('tests/mock-supabase.js'))
  .replace("window.confirm=()=>true;","")
  .replace("history.replaceState(null,'',location.pathname);","")
  .replace("['Ezequiel','Bruna','Renato Cirino']","['Marina Alves','Lucas Pereira','Daniel Costa']")
  .replace("display_name:'Aluno A'","display_name:'Marina Alves'")
  .replace("const tables=",`if(location.hash!=='#login'){
    state.admin=location.hash==='#admin';
    state.user=users[state.admin?2:0];
    if(!state.admin)members.splice(1);
  }
  const tables=`);
const strava=(await read('strava-client.mjs'))
  .replace(/<a href="https:\/\/www.strava.com\/activities\/.*?<\/a>/,'')
  .replace("const data=await invoke('start');","throw Error('Conexão externa desativada na prévia.');");
for(const [file,content] of Object.entries({'index.html':html,'app.js':app,'mock.js':mock,'strava-client.mjs':strava,'demo.js':await read('tests/preview-fixture.js')})){
  if(/supabase\.co|sb_publishable_|cdn\.jsdelivr|treinos\.paceplus\.app/.test(content))throw Error('Unexpected production reference '+file);
  await writeFile(dist+file,content);
}
await writeFile(dist+'styles.css',await read('styles.css')+`
#demoToggle {font-size:.8125rem;padding:6px 10px;min-height:44px;background:var(--soft);color:var(--accent)}
#demoToggle::after {content:"⇄";font-size:1.125rem}
@media(max-width:1140px){.app-header .sync.ok {display:none}}
@media(max-width:365px){#demoToggle {font-size:.75rem;gap:4px;padding-inline:6px}.app-header{gap:6px}}
@media(min-width:900px){.app-header {grid-template-columns:1fr auto 1fr auto auto}#demoToggle{grid-column:5;grid-row:1}}
@media(min-width:900px) and (max-width:1040px){#profile{display:none}}
#authPanel form,#authPanel .actions {pointer-events:none;opacity:.6}
`);
