import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';

const offline = (message, options = {}) => answer({ message, games, allowAI: false, ...options });
const ids = (result) => result.recommendations.map((rec) => rec.id);
const lookup = (id) => games.find((game) => game.id === id);

test('co-op, price, duration and a clarification compose across turns', async () => {
  const weekend = await offline('Во что поиграть с другом на выходных?');
  assert.ok(ids(weekend).includes('it-takes-two'));
  assert.ok(ids(weekend).every((id) => lookup(id).players.coop));
  const budget = await offline('А до 1 500 рублей?', { context: weekend.context });
  assert.equal(budget.context.criteria.players, 2);
  assert.ok(ids(budget).every((id) => lookup(id).priceRub <= 1500));
  const short = await offline('А чтобы за 6 часов?', { context: budget.context });
  assert.deepEqual(ids(short), ['portal-2']);
  assert.match(short.recommendations[0].reason, /кооператив/);
});

test('story games over two evenings use a stated assumption', async () => {
  const r = await offline('Хочу сюжетную игру, которую можно пройти за два вечера');
  assert.deepEqual(new Set(ids(r)), new Set(['portal-2', 'celeste']));
  assert.match(r.text, /9 ч/);
  assert.equal(r.context.criteria.budget, null);
});

test('strict platform and genre constraints never leak unsuitable results', async () => {
  const r = await offline('Подбери сюжетный хоррор до 500 ₽ для телефона');
  assert.deepEqual(ids(r), []);
  assert.match(r.text, /пока нет/);
  const strict = await offline('Хочу сюжетный хоррор');
  assert.deepEqual(ids(strict), []);
});

test('completed titles, the seed title, and disliked genres are excluded', async () => {
  const r = await offline('Хочу игру, похожую на Cyberpunk, без стелса', {
    profile: { platform: 'PC', played: ['elden-ring'] },
  });
  assert.ok(ids(r).length > 0);
  assert.ok(ids(r).every((id) => !['cyberpunk-2077', 'elden-ring', 'dishonored-2', 'gta-vi'].includes(id)));
});

test('hardware answers require enough data and qualify an estimate', async () => {
  const missing = await offline('Какие игры пойдут на моём компьютере?');
  assert.equal(missing.type, 'clarification');
  const r = await offline('Что пойдёт на моём ПК?', {
    profile: { platform: 'PC', hardware: 'Intel HD, Core 2 Duo, 4 GB RAM' },
  });
  assert.ok(ids(r).length);
  assert.ok(ids(r).every((id) => lookup(id).requirements.ramGB <= 4));
  assert.match(r.text, /ориентировочн/);
});

test('a specific guide cites its supporting source and an unknown boss gets no invented tactics', async () => {
  const r = await offline('Как победить Маргита в Elden Ring?');
  assert.equal(r.type, 'guide');
  assert.match(r.text, /молот/);
  assert.match(r.sources[0].url, /margit/);
  const no = await offline('А как победить выдуманного босса Зубозавра?', { context: r.context });
  assert.match(no.text, /нет подтверждённого ответа/);
  assert.doesNotMatch(no.text, /вымани прыжок/i);
});

test('a game page pins guide context and returns its curated evidence', async () => {
  const r = await offline('Как пройти Механический особняк?', { gameId: 'dishonored-2', mode: 'guide' });
  assert.equal(r.type, 'guide');
  assert.match(r.text, /Оптика/);
  assert.match(r.sources[0].url, /gamefaqs/);
});

test('the provider gets one bounded OpenAI-compatible call and cannot inject unknown games or URLs', async () => {
  let calls = 0;
  const r = await answer({
    message: 'Во что поиграть вдвоём до 1500 руб?',
    games,
    apiKey: 'test-only',
    model: 'gpt-4o-mini',
    fetchImpl: async (url, request) => {
      calls++;
      assert.equal(url, 'https://api.cometapi.com/v1/chat/completions');
      assert.equal(request.headers.Authorization, 'Bearer test-only');
      const body = JSON.parse(request.body);
      assert.equal(body.model, 'gpt-4o-mini');
      assert.equal(body.max_tokens, 330);
      assert.ok(body.messages.reduce((total, m) => total + Buffer.byteLength(m.content), 0) <= 8000);
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'recommend',
                ranked: ['invented-id', 'cyberpunk-2077', 'portal-2'],
                sources: ['https://invalid.invalid'],
              }),
            },
            finish_reason: 'stop',
          },
        ],
        usage: { prompt_tokens: 800, completion_tokens: 73 },
      });
    },
  });
  assert.equal(calls, 1);
  assert.equal(r.mode, 'ai');
  assert.equal(r.attempted, true);
  assert.deepEqual(r.usage, { input: 800, output: 73 });
  assert.ok(ids(r).includes('portal-2'));
  assert.ok(ids(r).every((id) => lookup(id) && lookup(id).players.coop));
  assert.ok(r.sources.every((s) => !s.url.includes('invalid.invalid')));
});

test('quota, provider failures and malformed completions retain local functionality', async () => {
  const offlineReply = await offline('Подбери игру до 1000 рублей');
  assert.equal(offlineReply.attempted, false);
  for (const [code, fn] of [
    [
      'provider_error',
      async () => {
        throw new TypeError('network');
      },
    ],
    ['provider_limit', async () => new Response(null, { status: 429 })],
    ['invalid_response', async () => Response.json({ choices: [{ message: { content: '{broken JSON' } }] })],
  ]) {
    const r = await answer({
      message: 'Подбери игру до 1000 рублей',
      games,
      apiKey: 'test-only',
      fetchImpl: fn,
    });
    assert.equal(r.mode, 'catalog');
    assert.equal(r.attempted, true);
    assert.equal(r.fallbackReason, code);
    assert.deepEqual(ids(r), ids(offlineReply));
  }
});

test('a uniquely matched guide topic resolves the game and can lead back to discovery', async () => {
  const g = await offline('Как победить Маргита?');
  assert.equal(g.type, 'guide');
  assert.match(g.sources[0].url, /margit/);
  const r = await offline('А до 1500 рублей?', { context: g.context });
  assert.equal(r.type, 'recommendations');
  assert.ok(ids(r).length);
});

test('budget accepts Russian phrasing, decimal thousands and thin spaces; invalid amounts do not become one ruble', async () => {
  for (const phrase of ['полторы тыщи', 'до 1,5к ₽', 'до 1\u202f500 рублей']) {
    const r = await offline(`Подбери игру, ${phrase}`);
    assert.equal(r.context.criteria.budget, 1500, phrase);
  }
  for (const bad of ['до 1e+309 рублей', 'бюджет Infinity', 'до -200 ₽']) {
    const r = await offline(`Подбери игру, ${bad}`);
    assert.equal(r.type, 'clarification');
    assert.equal(r.attempted, false);
  }
});

test('an unverified patch cannot reuse a verified older tactic', async () => {
  const r = await offline('Как победить Маргита после вчерашнего патча?', {
    mode: 'guide',
    gameId: 'elden-ring',
  });
  assert.match(r.text, /нет подтверждённого ответа/);
  assert.doesNotMatch(r.text, /вымани прыжок/i);
});

test('untrusted plan types cannot synthesize a boolean budget or non-finite constraints', async () => {
  const r = await answer({
    message: 'Во что поиграть?',
    games,
    apiKey: 'test-only',
    fetchImpl: async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'recommend',
                budget: true,
                hours: 'Infinity',
                players: '3e+0',
              }),
            },
          },
        ],
      }),
  });
  for (const field of ['budget', 'hours', 'players']) assert.equal(r.context.criteria[field], null);
});

test('reasoning GPT uses the completion limit and no reasoning; lightweight Gemini uses the ordinary output cap', async () => {
  for (const model of ['gpt-6-luna', 'gemini-2.5-flash-lite']) {
    let body;
    await answer({
      message: 'Подбери игру',
      games,
      apiKey: 'test-only',
      model,
      fetchImpl: async (_url, request) => {
        body = JSON.parse(request.body);
        return Response.json({ choices: [{ message: { content: '{"intent":"recommend"}' } }] });
      },
    });
    if (model.startsWith('gpt')) {
      assert.equal(body.max_completion_tokens, 330);
      assert.equal(body.reasoning_effort, 'none');
      assert.equal(body.temperature, undefined);
    } else assert.equal(body.max_tokens, 330);
  }
});

test('short Cyrillic hour suffix cannot silently turn into rubles; decimal hours and seven-digit budgets persist', async () => {
  const short = await offline('Подбери игру до 8,5 ч');
  assert.equal(short.context.criteria.hours, 8.5);
  assert.equal(short.context.criteria.budget, null);
  const big = await offline('Подбери игру до 1 000 000 рублей');
  assert.equal(big.context.criteria.budget, 1000000);
  const casual = await offline(
    'Нас трое, все за компами. На каждого есть тысяча двести рублей. Во что вместе зарубиться?',
  );
  assert.equal(casual.context.criteria.players, 3);
  assert.equal(casual.context.criteria.platform, 'PC');
  assert.equal(casual.context.criteria.budget, 1200);
});
