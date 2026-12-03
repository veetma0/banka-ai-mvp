import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';
import { appendExchange, historyForModel, publicReply } from '../shared.mjs';

const byId = new Map(games.map(game => [game.id, game]));
const local = (message, options = {}) => answer({ message, games, allowAI: false, ...options });
const ids = result => result.recommendations.map(rec => rec.id);

function openChat() {
  let context = {};
  let history = [];
  return async (message, options = {}) => {
    const result = await local(message, { ...options, context, history: historyForModel(history) });
    history = appendExchange(history, message, publicReply(result));
    context = result.context;
    return result;
  };
}

function assertTwoPlayerRecommendations(result) {
  assert.equal(result.type, 'recommendations');
  assert.equal(result.context.criteria.players, 2);
  assert.ok(result.recommendations.length, 'нужна хотя бы одна подходящая игра');
  for (const id of ids(result)) {
    const party = byId.get(id).players;
    assert.ok((party.coop && party.max >= 2) || party.squadMax >= 2, id);
  }
}

for (const mode of ['catalog', 'conflicting-model']) {
  test(`«хочу че нибудь типо кс 2» → «А подешевле?» меняет старое сравнение с Deep Rock Galactic (${mode})`, async () => {
    const chat = openChat();
    await chat('Как играть за инженера в Deep Rock Galactic?');
    const old = await chat('Хочу что-нибудь наподобие Deep Rock Galactic');
    assert.equal(old.context.activeGameId, 'deep-rock-galactic');
    assert.equal(old.context.criteria.similar, 'deep-rock-galactic');

    const wrongPlan = {
      intent: 'guide', gameId: 'deep-rock-galactic', similarId: 'deep-rock-galactic',
      ranked: ['deep-rock-galactic'], guide: 'deep-rock-galactic:0',
    };
    const run = message => chat(message, {
      allowAI: mode === 'conflicting-model', apiKey: 'fixture-only',
      fetchImpl: async () => Response.json({
        choices: [{ message: { content: JSON.stringify(wrongPlan) }, finish_reason: 'stop' }],
      }),
    });
    const first = await run('хочу че нибудь типо кс 2');
    assert.equal(first.type, 'recommendations');
    assert.equal(first.context.criteria.similar, 'counter-strike-2');
    assert.ok(ids(first).length);
    assert.ok(!ids(first).includes('counter-strike-2'));
    assert.match(first.text, /Counter-Strike 2/iu);
    assert.doesNotMatch(first.text, /Deep Rock Galactic/iu);
    const prices = ids(first).map(id => byId.get(id).priceRub);
    assert.ok(prices.every(Number.isFinite));
    const previousMax = Math.max(...prices);
    const next = await run('А подешевле?');
    assert.equal(next.type, 'recommendations');
    assert.equal(next.context.criteria.similar, 'counter-strike-2');
    for (const id of ids(next)) {
      const price = byId.get(id).priceRub;
      assert.ok(Number.isFinite(price) && price < previousMax, id);
    }
    if (previousMax === 0) {
      assert.deepEqual(ids(next), []);
      assert.match(next.text, /бесплат|нул|0\s*₽/iu);
    }
  });
}

for (const [seed, question] of [
  ['portal-2', 'Как синхронизировать действия в кооперативе Portal 2?'],
  ['it-takes-two', 'Как в It Takes Two пригласить друга без второй копии?'],
]) {
  test(`запрос про вечер с девушкой начинает подбор даже после гайда ${seed}`, async () => {
    const chat = openChat();
    const guide = await chat(question);
    assert.equal(guide.type, 'guide');
    assert.equal(guide.context.activeGameId, seed);
    const result = await chat('хочу с девушкой поиграть вечером');
    assertTwoPlayerRecommendations(result);
    assert.equal(result.context.criteria.similar, null);
    assert.doesNotMatch(result.text, /скачать бесплатный friend.s pass|инструментом меток/iu);
  });
}

test('нелюбимый жанр исключается и при следующей просьбе показать другие варианты', async () => {
  const chat = openChat();
  await chat('Как в It Takes Two пригласить друга без второй копии?');
  const first = await chat('хочу с девушкой поиграть вечером');
  assertTwoPlayerRecommendations(first);
  const second = await chat('а если не головоломки, девушка не любит');
  assertTwoPlayerRecommendations(second);
  const next = await chat('другие варианты');
  assertTwoPlayerRecommendations(next);
  for (const result of [second, next]) {
    for (const id of ids(result)) {
      const { genres, tags } = byId.get(id);
      assert.doesNotMatch([...genres, ...tags].join(' '), /головолом/iu, id);
    }
  }
  assert.ok(ids(next).every(id => !ids(second).includes(id)), 'не повторять только что показанные игры');
});

test('разговорный вопрос о механиках использует выбранную Path of Exile', async () => {
  const chat = openChat();
  await chat('Подбери игру в духе Path of Exile');
  const focus = await chat('Играю в Path of Exile');
  assert.equal(focus.context.activeGameId, 'path-of-exile');
  const help = await chat('чо как играть в это говно');
  assert.equal(help.type, 'guide');
  assert.equal(help.context.activeGameId, 'path-of-exile');
  assert.deepEqual(ids(help), []);
  assert.match(help.text, /камн|гн[её]зд|умени|квест|берег|класс|задан/iu);
  assert.doesNotMatch(help.text, /о какой игре|название игры|нет подтвержд[её]нного ответа/iu);
  assert.ok(help.sources.some(s => byId.get('path-of-exile').guides.some(g => g.sourceUrl === s.url)));
});

test('после выдачи кооперативных игр можно начать гайд по другой игре в том же разговоре', async () => {
  const chat = openChat();
  const first = await chat('Помоги настроить метки в Portal 2');
  assert.equal(first.context.activeGameId, 'portal-2');
  const selection = await chat('хочу с девушкой поиграть вечером');
  assertTwoPlayerRecommendations(selection);
  const guide = await chat('Теперь по Path of Exile: почему камень поддержки не усиливает умение?');
  assert.equal(guide.type, 'guide');
  assert.equal(guide.context.activeGameId, 'path-of-exile');
  assert.deepEqual(ids(guide), []);
  assert.match(guide.text, /гн[её]зд|камень/iu);
  assert.ok(guide.sources.some(s => byId.get('path-of-exile').guides.some(g => g.sourceUrl === s.url)));
});

test('просьба дать бесплатные игры отменяет прошлый бюджет, неизвестная цена не равна нулю', async () => {
  const paid = await local('Во что на ПК с другом зарубиться до 1,5к?');
  assert.equal(paid.context.criteria.budget, 1500);
  assertTwoPlayerRecommendations(paid);
  for (const phrase of ['а есть чё бесплатное?', 'бесплатные есть?']) {
    const free = await local(phrase, { context: paid.context });
    assert.equal(free.context.criteria.budget, 0, phrase);
    assertTwoPlayerRecommendations(free);
    assert.ok(ids(free).every(id => byId.get(id).priceRub === 0));
  }
});

test('«дешевле 390» исключает сам порог, «до 390» включает его', async () => {
  const selection = ['portal-2', 'warframe', 'hades'].map(id => byId.get(id));
  const inclusive = await local('Подбери игру до 390 рублей', { games: selection });
  assert.deepEqual(new Set(ids(inclusive)), new Set(['warframe', 'portal-2']));
  const strict = await local('Подбери игру дешевле 390 рублей', { games: selection });
  assert.deepEqual(ids(strict), ['warframe']);
});

test('относительное «подешевле» после одной игры не повторяет её по той же цене', async () => {
  const selection = ['portal-2', 'it-takes-two'].map(id => byId.get(id));
  const first = await local('Что поиграть вдвоём до 390 рублей?', { games: selection });
  assert.deepEqual(ids(first), ['portal-2']);
  const cheaper = await local('а можно подешевле?', { games: selection, context: first.context });
  assert.equal(cheaper.type, 'recommendations');
  assert.deepEqual(ids(cheaper), []);
  assert.match(cheaper.text, /нет|наш[её]л|дешевле|не наш|не получ/iu);
});

test('повторно снизить нулевую цену невозможно даже при наличии других бесплатных игр', async () => {
  const first = await local('Подбери бесплатную игру на ПК');
  assert.ok(ids(first).length);
  assert.ok(ids(first).every(id => byId.get(id).priceRub === 0));
  const cheaper = await local('а ещё дешевле есть?', { context: first.context });
  assert.equal(cheaper.type, 'recommendations');
  assert.deepEqual(ids(cheaper), []);
  assert.match(cheaper.text, /бесплат|нул|0\s*₽/iu);
});

test('ошибочный сигнал модели не превращает новый запрос о совместной игре в старый гайд', async () => {
  const first = await local('Как пригласить друга в It Takes Two?');
  const badPlan = {
    intent: 'guide', gameId: 'it-takes-two', guide: 'it-takes-two:0',
    players: 1, budget: 100000, ranked: ['hades'],
  };
  const result = await answer({
    message: 'хочу с девушкой поиграть вечером', games, context: first.context, profile: { budget: 600 },
    apiKey: 'fixture-only',
    fetchImpl: async () => Response.json({
      choices: [{ message: { content: JSON.stringify(badPlan) }, finish_reason: 'stop' }],
    }),
  });
  assertTwoPlayerRecommendations(result);
  assert.equal(result.context.criteria.budget, 600, 'игрок не менял бюджет из профиля');
  assert.ok(ids(result).every(id => byId.get(id).priceRub <= 600));
  assert.ok(!ids(result).includes('hades'));
  assert.doesNotMatch(result.text, /Friend.s Pass/iu);
});
