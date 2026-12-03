import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';
import { publicReply } from '../shared.mjs';
import { postChat } from '../test-support/post-chat.mjs';

const byId = new Map(games.map(game => [game.id, game]));
const plan = '{"intent":"recommend","ranked":["portal-2"]}';
function completion(content = plan, finish_reason = 'stop', refusal = null) {
  return Response.json({
    choices: [{message: {content, refusal}, finish_reason}],
    usage: {prompt_tokens: 350, completion_tokens: 30},
  });
}
const outages = [
  ['нет связи', 'provider_error', () => { throw new TypeError('fetch failed'); }],
  ['HTTP 503', 'provider_error', () => new Response(null, {status: 503})],
  ['HTTP 429', 'provider_limit', () => new Response(null, {status: 429})],
  ['HTTP 504', 'timeout', () => new Response(null, {status: 504})],
  ['истёк дедлайн', 'timeout', () => { throw new DOMException('deadline', 'TimeoutError'); }],
  ['нет тела ответа', 'invalid_response', () => new Response(null)],
  ['JSON null', 'invalid_response', () => Response.json(null)],
  ['пустой choices', 'invalid_response', () => Response.json({choices: []})],
  ['пустой текст', 'invalid_response', () => completion(' ')],
  ['оборванный JSON', 'invalid_response', () => completion('{"intent":')],
  ['лимит токенов', 'invalid_response', () => completion(plan, 'length')],
  ['отказ модели', 'invalid_response', () => completion(plan, 'stop', 'refused')],
  ['отфильтрованный ответ', 'invalid_response', () => completion(plan, 'content_filter')],
  ['повреждённое поле плана', 'invalid_response', () => completion('{"intent":"recommend","interests":[{"toString":1}]}')],
];

function assertSelection(reply, limit) {
  assert.equal(reply.type, 'recommendations');
  assert.ok(reply.gameIds.length >= 2 && reply.gameIds.length <= 3, reply.text);
  assert.equal(new Set(reply.gameIds).size, reply.gameIds.length);
  for (const id of reply.gameIds) {
    const game = byId.get(id);
    assert.equal(game?.status, 'available', id);
    assert.ok(game?.platforms.includes('PC') && game.players.coop && game.players.min <= 2 && game.players.max >= 2, id);
    assert.ok(Number.isFinite(game.priceRub) && game.priceRub <= limit, id);
  }
}

test('диалог через /api/chat переживает сбой CometAPI и возвращается к AI после восстановления', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'banka-provider-'));
  // Windows may still hold the SQLite WAL/SHM files open; a leftover temp folder is harmless.
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 5, retryDelay: 100}).catch(() => {}));
  const config = {
    COMETAPI_KEY: 'test-only', COMETAPI_MODEL: 'gpt-4o-mini', DATA_DIR: dir,
    AI_DAILY_USD: '1', AI_USER_DAILY_LIMIT: '12', AI_IP_DAILY_LIMIT: '60',
  };
  for (const [key, value] of Object.entries(config)) {
    const original = process.env[key];
    process.env[key] = value;
    t.after(() => { if (original === undefined) delete process.env[key]; else process.env[key] = original; });
  }
  const {createAppServer} = await import('../server.mjs');
  const server = createAppServer();
  let upstream;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.cometapi.com/v1/chat/completions');
    const prompt = JSON.parse(options.body);
    calls.push(JSON.parse(prompt.messages[1].content));
    return upstream();
  });
  for (const [name, reason, fail] of outages) await t.test(name, async () => {
    upstream = () => completion();
    const first = await postChat(server, {message: 'Подбери кооператив на PC для двоих до 1500 рублей'});
    assert.equal(first.status, 200);
    assert.equal(first.data.reply.provider, 'cometapi');
    assertSelection(first.data.reply, 1500);

    upstream = fail;
    const refined = {message: 'А до 600 рублей?', requestId: 'refinement-001'};
    const count = calls.length;
    const fallback = await postChat(server, refined, first.cookie);
    assert.equal(fallback.status, 200);
    assert.equal(fallback.data.reply.mode, 'catalog');
    assert.equal(fallback.data.reply.fallbackReason, reason);
    assert.deepEqual(fallback.data.history.slice(0, 2), first.data.history);
    assertSelection(fallback.data.reply, 600);
    assert.deepEqual((await postChat(server, refined, first.cookie)).data, fallback.data);
    assert.equal(calls.length, count + 1);

    upstream = () => completion();
    const recovered = await postChat(server, {message: 'А до 500 рублей?'}, first.cookie);
    assert.equal(recovered.status, 200);
    assert.equal(recovered.data.reply.provider, 'cometapi');
    assertSelection(recovered.data.reply, 500);
    assert.equal(recovered.data.history.length, 6);
    assert.deepEqual(recovered.data.history.slice(0, 4), fallback.data.history);
    assert.equal(calls.at(-1).previousCriteria.budget, 600);
    assert.equal(calls.at(-1).previousCriteria.players, 2);
  });
});

test('пустой каталог сообщает причину даже без API-ключа и не вызывает провайдера', async () => {
  const result = await answer({
    message: 'Подбери игру вдвоём', games: [], allowAI: false, apiKey: '',
    fetchImpl: () => assert.fail('Unexpected provider request'),
  });
  for (const booking of ['no_key', 'offline', 'daily_limit', undefined]) {
    const reply = publicReply(result, booking);
    assert.equal(reply.type, 'clarification');
    assert.equal(reply.fallbackReason, 'catalog_unavailable');
    assert.match(reply.text, /каталог сейчас недоступен/iu);
    assert.deepEqual(reply.gameIds, []);
  }
});
