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
const staticFiles = {
  '/assets/action-discover.webp': 'image/webp',
  '/assets/action-play.webp': 'image/webp',
  '/assets/action-deals.webp': 'image/webp',
  '/assets/hero.webp': 'image/webp',
  '/assets/player-banner.webp': 'image/webp',
  '/assets/system-rig.webp': 'image/webp',
  '/assets/mark.svg': 'image/svg+xml',
  '/assets/type/unbounded-bold.woff': 'font/woff',
};
const staticAssets = Object.fromEntries(await Promise.all(
  Object.entries(staticFiles).map(async ([url,mime]) => [url,await readAsset(url,mime)])
));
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
let html = inlineAssets(await read('public/index.html'));
const replace = (needle, value) => {
  if (!html.includes(needle)) throw new Error('HTML entry no longer includes ' + needle);
  html = html.replace(needle, () => value);
};
const fontLicense = await read('public/assets/type/OFL.txt');
const styleLinks = [...html.matchAll(/<link rel="stylesheet" href="\/(\w+)\.css">/g)];
for (const [link, name] of styleLinks) {
  const license = name === 'interface' ? '/* ' + fontLicense + ' */\n' : '';
  replace(link, '<style>' + license + inlineAssets(await read('public/' + name + '.css')) + '</style>');
}
replace('<script type="module" src="/app.js"></script>', '');
replace('<body>', '<body><div id="offline-note">Автономный каталог · без подключения к AI</div>');
replace('BANKA PAY <span aria-hidden="true">↗</span>', 'BANKA PAY (онлайн) <span aria-hidden="true">↗</span>');
replace('</body>', '<script type="module">' + script + '</script></body>');
replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">');
await mkdir(path.dirname(dest), {recursive:true});
await writeFile(dest, html);
console.log(dest + ' · ' + (Buffer.byteLength(html) / (1024*1024)).toFixed(2) + ' MiB');
