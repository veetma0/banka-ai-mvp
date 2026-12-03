import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const pub = join(root, 'public');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
};

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collect(path)));
    else if (entry.isFile()) files.push(path);
    else throw new Error('Unsupported asset: ' + entry.name);
  }
  return files;
}
await stat(join(pub, 'index.html'));
const assets = {};
for (const path of (await collect(pub)).sort()) {
  const bytes = await readFile(path);
  const type = types[extname(path).toLowerCase()];
  if (!type) throw new Error('Unknown asset type: ' + path);
  const url = '/' + relative(pub, path).split(sep).join('/');
  const etag = '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 20) + '"';
  assets[url] = [type, etag, bytes.toString('base64')];
}
await rm(out, { recursive: true, force: true });
await Promise.all([
  mkdir(join(out, 'server'), { recursive: true }),
  mkdir(join(out, '.openai'), { recursive: true }),
]);
const outfile = join(out, 'server', 'index.js');
await build({
  entryPoints: [join(root, 'workers', 'site.mjs')],
  outfile,
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  legalComments: 'none',
  define: { BANKA_SITE_FILES: JSON.stringify(assets) },
});
await Promise.all([
  cp(pub, join(out, 'client'), {
    recursive: true,
    filter: (file) =>
      !relative(pub, file)
        .split(sep)
        .some((part) => part.startsWith('.')),
  }),
  cp(join(root, '.openai', 'hosting.json'), join(out, '.openai', 'hosting.json')),
  cp(join(root, 'drizzle'), join(out, '.openai', 'drizzle'), { recursive: true }),
]);
const compressed = gzipSync(await readFile(outfile)).byteLength;
console.log(
  'Built BANKA Worker, ' +
    Object.keys(assets).length +
    ' client assets, ' +
    (compressed / 1048576).toFixed(2) +
    ' MiB compressed.',
);
