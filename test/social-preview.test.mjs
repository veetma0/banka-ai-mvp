import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { collectionPreview } from '../collection-preview.mjs';
import { games } from '../catalog.mjs';
import worker from '../workers/site.mjs';

const shell = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const byId = new Map(games.map(game => [game.id,game]));
test('у общей ссылки есть серверные метаданные с обложкой первой игры и только известными названиями', () => {
  const valid = collectionPreview(shell,'portal-2,removed,hades',byId);
  assert.equal(valid.status,200);
  assert.match(valid.html, /property="og:title" content="Portal 2 · Hades \| BANKA AI"/u);
  assert.match(valid.html, /property="og:image" content="https:\/\/[^"]+\/assets\/games\/portal-2.webp"/);
  assert.match(valid.html, /property="og:url" content="https:\/\/[^"]+\/picks\/portal-2,hades"/);
  assert.doesNotMatch(valid.html, /removed/);
  const unknown = collectionPreview(shell, 'bad<script>', byId);
  assert.equal(unknown.status,404);
  assert.doesNotMatch(unknown.html, /bad<script>|og:image/);
});
test('Worker отдаёт превью роботу без сессии, базы и выполнения JS', async () => {
  const env = {ASSETS:{fetch:() => new Response(shell)}};
  for (const method of ['GET','HEAD']) {
    const response = await worker.fetch(new Request('https://preview.example/picks/hades,portal-2?user=private',{method}),env);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('set-cookie'),null);
    const html = await response.text();
    if (method === 'HEAD') assert.equal(html,'');
    else {
      assert.match(html, /property="og:image" content="https:\/\/banka-ai-mvp-production.up.railway.app\/assets\/games\/hades.webp"/);
      assert.doesNotMatch(html, /preview.example|user=private/);
    }
  }
  assert.equal((await worker.fetch(new Request('https://preview.example/picks/absent'),env)).status,404);
});
