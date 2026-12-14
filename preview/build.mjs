// Gera preview.html a partir do index.html, trocando o Supabase real pelo backend fictício.
// Uso: npm run preview:build
import fs from 'node:fs';
const sdk = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.81.1/dist/umd/supabase.js" defer></script>';
let html = fs.readFileSync('index.html', 'utf8');
if (!html.includes(sdk)) throw Error('Script do Supabase não encontrado no index.html');
html = html
 .replace(sdk, '<script src="./preview/demo-backend.js"></script>')
 .replace('<link rel="manifest" href="./manifest.webmanifest">', '<meta name="robots" content="noindex">')
 .replace(/<title>[^<]*<\/title>/, '<title>Treinos | Prévia de design</title>')
 // O githack entrega .mp4 como application/octet-stream (o Safari pode recusar); o jsDelivr entrega video/mp4.
 .replace('data-src="./media/intro.mp4"', 'data-src="https://cdn.jsdelivr.net/gh/dev-zeq/planilha-bruna@design/claude-premium/media/intro.mp4"');
fs.writeFileSync('preview.html', html.replace('<!doctype html>', '<!doctype html>\n<!-- Gerado por preview/build.mjs. Não editar: altere o index.html. -->'));
console.log('preview.html atualizado');
