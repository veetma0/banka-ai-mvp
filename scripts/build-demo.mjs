import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';
import { games } from '../catalog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dest = path.resolve(process.argv[2] || '/tmp/banka-package/BANKA-AI-Demo.html');
const read = file => readFile(path.join(root, file), 'utf8');
const readAsset = async (url, mime) => {
  const bytes = await readFile(path.join(root, 'public', url.slice(1)));
  return 'data:' + mime + ';base64,' + bytes.toString('base64');
};

const assets = Object.fromEntries(await Promise.all(games.map(async game => [
  game.image, await readAsset(game.image, 'image/webp')
])));
const actionArt = ['/assets/action-discover.webp','/assets/action-play.webp','/assets/action-deals.webp'];
const staticAssets = {
  ...Object.fromEntries(await Promise.all(actionArt.map(async path => [path,await readAsset(path,'image/webp')]))),
  '/assets/hero.webp':await readAsset('/assets/hero.webp','image/webp'),
  '/assets/mark.svg':await readAsset('/assets/mark.svg','image/svg+xml')
};
function inlineAssets(text) {
  for (const [file, data] of Object.entries(staticAssets)) text = text.replaceAll(file, data);
  return text;
}

// Bundle local modules into one inline script so file:// works without network
// requests, relative module fetching, or browser import-map support.
const {outputFiles} = await build({
  stdin: {
    contents: `import {installOfflineApi} from "./scripts/offline-api.mjs";
      installOfflineApi(${JSON.stringify(assets)});
      await import("./public/app.js");`,
    resolveDir:root,
    sourcefile:'banka-portable.mjs'
  },
  bundle:true,platform:'browser',format:'esm',target:'es2022',write:false,
  legalComments:'none',minify:false
});
const script = inlineAssets(outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
const css = inlineAssets(await read('public/style.css'));
let html = inlineAssets(await read('public/index.html'));
const replace = (needle, value) => {
  if (!html.includes(needle)) throw new Error('HTML entry no longer includes ' + needle);
  html = html.replace(needle, () => value);
};
replace('<link rel="stylesheet" href="/style.css">', '<style>' + css + '\n#offline-note{display:block;color:#a6a4ae;text-align:center;padding:5px 16px 7px;background:#151419;font-size:12px;line-height:1.35;letter-spacing:.01em}</style>');
for (const name of ['hub','companion']) replace('<link rel="stylesheet" href="/'+name+'.css">', '<style>'+inlineAssets(await read('public/'+name+'.css'))+'</style>');
replace('<script type="module" src="/app.js"></script>', '');
replace('<body>', '<body><div id="offline-note">Автономный каталог · без подключения к AI</div>');
replace('BANKA PAY <span aria-hidden="true">↗</span>', 'BANKA PAY (онлайн) <span aria-hidden="true">↗</span>');
replace('</body>', '<script type="module">' + script + '</script></body>');
replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">');
await mkdir(path.dirname(dest), {recursive:true});
await writeFile(dest, html);
console.log(dest + ' · ' + (Buffer.byteLength(html) / (1024*1024)).toFixed(2) + ' MiB');
