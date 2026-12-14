import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';

const output = 'test-results/previa/dist';
await mkdir(output+'/assets', {recursive:true});
const files = ['admin.mjs','core.mjs','evolution.mjs','icon.svg','icon-512.png','icon-192.png','icon-maskable-512.png','apple-touch-icon.png','favicon-48.png','pace.mjs','pace-ui.mjs',
 'strava-client.mjs','strava-suggest.mjs','styles.css','assets/serra.webp','assets/manrope.woff2'];
await mkdir(output+'/media', {recursive:true});
files.push('intro.js','media/intro.mp4');
for (const file of files) await copyFile(file, output+'/'+file);
await copyFile('preview/demo-backend.js', output+'/demo.js');

const html = (await readFile('index.html','utf8'))
 .replace(/<link rel="manifest"[^>]*>/, '<meta name="robots" content="noindex">')
 .replace(/^<link[^>]*fonts\.googleapis.*$/m,'')
 .replace('<head>', '<head>\n<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'none\'; form-action \'none\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:">')
 .replace(/<script src="https:[^>]+><\/script>/, '<script src="./demo.js"></script>')
 .replace(/<title>.*?<\/title>/, '<title>Treinos | Prévia do novo layout</title>');
const app = (await readFile('app.js','utf8'))
 .replace(/const URL_API=.*\r?\nconst PUBLIC_KEY=.*\r?\n/,"const URL_API='',PUBLIC_KEY='';\n")
 .replace(/const STRAVA_ORIGINS=.*\r?\nconst stravaAvailable=.*\r?\n/,"const stravaAvailable=true;\n")
 .replace(/^if\('serviceWorker'.*$/m,'')
 .replaceAll('treinos:', 'treinos-preview:');
if (html.includes('cdn.jsdelivr') || app.includes('supabase.co') || app.includes('serviceWorker.register')) {
 throw new Error('A prévia não pode carregar o backend nem o cache de produção.');
}
await writeFile(output+'/index.html',html);
await writeFile(output+'/app.js',app);

