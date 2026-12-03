import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';

const offline = (message, options = {}) => answer({ message, games, allowAI: false, ...options });
const ids = (result) => result.recommendations.map((rec) => rec.id);
const lookup = (id) => games.find((game) => game.id === id);

function assertSelection(reply, matches, request = reply.text) {
  assert.equal(reply.type, 'recommendations', reply.text);
  const picks = ids(reply);
  assert.ok(picks.length >= 2 && picks.length <= 3, `${request} — ожидалось 2–3 игры, получено: ${picks.join(', ')}`);
  assert.equal(new Set(picks).size, picks.length);
  for (const { id, reason } of reply.recommendations) {
    const game = lookup(id);
    assert.equal(game?.status, 'available', id);
    assert.ok(matches(game), `${request} → ${id}`);
    assert.ok(reason?.trim(), id);
  }
}

test('co-op, price, duration and a clarification compose across turns', async () => {
  const weekend = await offline('Во что поиграть с другом на выходных?');
  assert.ok(ids(weekend).includes('it-takes-two'));
  assert.ok(ids(weekend).every((id) => lookup(id).players.coop));
  const budget = await offline('А до 1 500 рублей?', { context: weekend.context });
  assert.equal(budget.context.criteria.players, 2);
  assert.ok(ids(budget).every((id) => lookup(id).priceRub <= 1500));
  const short = await offline('А чтобы за 6 часов?', { context: budget.context });
  assertSelection(short, g => {
    const hours = g.coopHours ?? g.hours;
    return g.players.coop && Number.isFinite(hours) && hours <= 6 &&
      Number.isFinite(g.priceRub) && g.priceRub <= 1500;
  });
  assert.match(short.recommendations[0].reason, /кооператив/);
});

test('story games over two evenings use a stated assumption', async () => {
  const r = await offline('Хочу сюжетную игру, которую можно пройти за два вечера');
  assertSelection(r, g => g.tags.includes('сюжет') && Number.isFinite(g.hours) && g.hours <= 9);
  assert.match(r.text, /9 ч/);
  assert.equal(r.context.criteria.budget, null);
});

test('strict platform and genre constraints never leak unsuitable results', async () => {
  const r = await offline('Подбери сюжетный хоррор до 500 ₽ для телефона');
  assert.deepEqual(ids(r), []);
  assert.match(r.text, /пока нет/);
  const strict = await offline('Посоветуй платный сюжетный хоррор на ПК');
  assertSelection(strict, g => {
    const traits = [...g.genres, ...g.tags].join(' ');
    return /сюжет/iu.test(traits) && /хоррор|ужас/iu.test(traits) &&
      g.priceRub > 0 && g.platforms.includes('PC');
  });
});

test('a budget starter includes a paid game, explicit free and paid constraints survive refinements', async () => {
  const starter = await offline('Подбери игру до 1 500 рублей');
  assertSelection(starter, g => Number.isFinite(g.priceRub) && g.priceRub <= 1500);
  assert.ok(ids(starter).some(id => lookup(id).priceRub > 0 && lookup(id).steamAppId));

  const paid = await offline('А только платные?', { context: starter.context });
  assertSelection(paid, g => g.priceRub > 0 && g.priceRub <= 1500);
  const tooCheap = await offline('А до 1 рубля?', { context: paid.context });
  assert.deepEqual(ids(tooCheap), []);
  assert.match(tooCheap.text, /пока нет/iu);
  const free = await offline('А бесплатные есть?', { context: tooCheap.context });
  assertSelection(free, g => g.priceRub === 0);

  const limitedCatalog = ['gta-vi', 'counter-strike-2', 'portal-2'].map(lookup);
  const onlyMatch = await offline('Покажи только платные игры', { games: limitedCatalog });
  assert.deepEqual(ids(onlyMatch), ['portal-2']);
});

test('paid genre requests have multiple matching Steam releases', async () => {
  for (const [message, genre] of [
    ['Подбери платные гонки на ПК', 'Гонки'],
    ['Подбери платные карточные игры на ПК', 'Карточная игра'],
    ['Посоветуй платную метроидванию на ПК', 'Метроидвания'],
  ]) {
    const reply = await offline(message);
    assertSelection(reply, g => [...g.genres, ...g.tags].some(t => t.toLowerCase() === genre.toLowerCase()) &&
      g.priceRub > 0 && g.platforms.includes('PC') && g.steamAppId);
  }
});

test('cozy co-op on an entry-level PC has multiple matching games', async () => {
  const cozy = await offline('Подбери уютный кооператив на слабый ПК');
  assertSelection(cozy, g => {
    const specs = g.requirements;
    return /уют|расслаб|спокойн|cozy/iu.test([...g.genres, ...g.tags].join(' ')) &&
      g.platforms.includes('PC') && g.players.coop && g.players.max >= 2 &&
      specs?.ramGB > 0 && specs.ramGB <= 4 && specs.gpuTier === 1;
  });
});

test('кнопка «Найти похожие» у каждой вышедшей игры открывает две или три другие игры', async () => {
  for (const seed of games.filter(g => g.status === 'available')) {
    const reply = await offline('Подбери игры, похожие на ' + seed.title, { mode: 'recommend' });
    assert.equal(reply.context.criteria.similar, seed.id, seed.title);
    assertSelection(reply, g => g.id !== seed.id, seed.title);
  }
});

test('похожие игры для узких жанров сохраняют основную механику', async () => {
  const airCombat = game => game.tags.includes('авиация') && game.tags.includes('воздушные бои');
  for (const [seedId, fits] of [
    ['dota-2', g => g.genres.includes('MOBA') && g.tags.includes('линии')],
    ['war-thunder', airCombat],
    ['ace-combat-8', airCombat],
    ['street-fighter-6', g => g.genres.includes('Файтинг') && g.tags.includes('дуэли')],
    ['bloons-td-6', g => g.tags.includes('защита башнями') && g.tags.includes('волны врагов')],
    ['hearts-of-iron-iv', g => g.tags.includes('глобальная стратегия') && g.tags.includes('управление государством')],
    ['civilization-vi', g => g.tags.includes('пошаговая стратегия') && g.tags.includes('4X')],
    ['ea-sports-fc-27', g => g.tags.includes('командный спорт') && g.tags.includes('передачи и удары по воротам')],
  ]) {
    const seed = lookup(seedId);
    const reply = await offline('Подбери игры, похожие на ' + seed.title, { mode: 'recommend' });
    assertSelection(reply, fits, seed.title);
    if (seedId === 'ea-sports-fc-27') {
      for (const { id, reason } of reply.recommendations) {
        if (lookup(id).tags.includes('хоккей')) assert.match(reason, /хоккей/iu, id);
      }
    }
  }
});

test('completed titles, the seed title, and disliked genres are excluded', async () => {
  const reference = lookup('cyberpunk-2077');
  const validNeighbour = {
    ...reference,
    id: 'test-neighbour',
    title: 'Пример близкой игры',
    aliases: [],
    tags: [...reference.tags, 'исследование'],
  };
  const r = await offline('Хочу игру, похожую на Cyberpunk, без стелса', {
    games: [...games, validNeighbour],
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

test('specific shared mechanics beat generic genre tags even if Comet ranks the decoy first', async () => {
  const seed = { ...lookup('hades'), tags: ['сюжет', 'инди', 'рогалайт', 'короткие забеги', 'мифология'] };
  const real = {
    ...seed,
    id: 'deck-rogue',
    title: 'Карточный побег',
    aliases: [],
    tags: ['рогалик', 'повторные забеги', 'построение колоды'],
  };
  const decoy = {
    ...seed,
    id: 'decoy',
    title: 'Город',
    aliases: [],
    genres: ['Экшен', 'Приключение'],
    tags: ['сюжет', 'инди', 'атмосфера', 'мифология'],
  };
  const r = await answer({
    message: 'Дай что-нибудь в духе Hades',
    games: [seed, decoy, real],
    apiKey: 'testing',
    fetchImpl: async () =>
      Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'recommend',
                similarId: 'hades',
                ranked: ['decoy', 'deck-rogue'],
              }),
            },
          },
        ],
      }),
  });
  assert.deepEqual(ids(r), ['deck-rogue']);
  assert.match(r.recommendations[0].reason, /повторные забеги/);
  assert.match(r.recommendations[0].reason, /построение колоды/);
});

test('trailing catalogue entries and their sourced guide are retained in a bounded retrieval prompt', async () => {
  const sample = lookup('dishonored-2');
  const big = Array.from({ length: 65 }, (_, i) => ({
    ...sample,
    id: `filler-${i}`,
    title: `Игра номер ${i}`,
    aliases: [],
    guides: [],
    genres: ['Шутер'],
    tags: ['стрельба'],
  }));
  big.push(sample);
  let data;
  const r = await answer({
    message: 'Как пройти Механический особняк в Dishonored 2?',
    games: big,
    apiKey: 'testing',
    fetchImpl: async (_url, req) => {
      const body = JSON.parse(req.body);
      assert.ok(body.messages.reduce((n, m) => n + Buffer.byteLength(m.content), 0) <= 8000);
      data = JSON.parse(body.messages[1].content);
      return Response.json({
        choices: [
          { message: { content: '{"intent":"guide","gameId":"dishonored-2","guide":"dishonored-2:0"}' } },
        ],
      });
    },
  });
  assert.match(data.games[0], /^dishonored-2\|/);
  assert.ok(data.topics.some((x) => x.startsWith('dishonored-2:0 ')));
  assert.match(r.text, /Оптика/);
});

test('guide progress persists per game, supports stepwise continuation and restores the player’s checkpoint', async () => {
  const guide = lookup('dishonored-2').guides[0];
  const game = {
    ...lookup('dishonored-2'),
    guides: [
      {
        ...guide,
        steps: [
          'Оглуши Джиндоша и посади его в кресло.',
          'Выбери «Оптика» и «Анатомия».',
          'Потяни рычаг у кресла.',
        ],
      },
    ],
  };
  const run = (message, context = {}) => offline(message, { games: [game, lookup('elden-ring')], context });
  let r = await run('Играю в Dishonored 2');
  r = await run('Как пройти Механический особняк?', r.context);
  assert.match(r.text, /Оптика/);
  r = await run('Начать по шагам', r.context);
  assert.match(r.text, /Шаг 1 из 3/);
  r = await run('Я уже посадил его в кресло, а как дальше?', r.context);
  assert.match(r.text, /Шаг 2 из 3/);
  assert.equal(r.context.progress[game.id].stage, 'Я уже посадил его в кресло');
  r = await run('Готово', r.context);
  assert.match(r.text, /Шаг 3 из 3/);
  assert.equal(r.sources[0].url, guide.sourceUrl);
  r = await run('Играю в Elden Ring', r.context);
  assert.equal(r.context.activeGameId, 'elden-ring');
  r = await run('Как победить Маргита?', r.context);
  assert.match(r.text, /молот/);
  r = await run('А когда он с молотом?', r.context);
  assert.match(r.text, /дистанцию/);
  r = await run('Я уже победил Маргита, куда дальше?', r.context);
  assert.doesNotMatch(r.text, /Вымани прыжок/);
  r = await run('Напомни, где я остановился в Dishonored 2?', r.context);
  assert.match(r.text, /посадил его в кресло/);
  assert.equal(r.context.activeGameId, 'dishonored-2');
});

test('guide context from older versions migrates without losing the game and suggestions refer to actual guides', async () => {
  const r = await offline('Как поставить Optics и Anatomy у Джиндоша?', {
    context: { gameId: 'dishonored-2', type: 'guide', previousIds: [] },
  });
  assert.equal(r.context.activeGameId, 'dishonored-2');
  assert.match(r.text, /Анатомия/);
  assert.ok(r.suggestions?.length);
});

test('current game from the profile supplies guide context to an empty conversation', async () => {
  const r = await offline('Помоги пройти', { profile: { playing: 'hades' } });
  assert.equal(r.context.activeGameId, 'hades');
  assert.match(r.text, /Помогу с Hades/);
  assert.ok(r.suggestions?.length);
  const active = await offline('Помоги пройти', {
    profile: { playing: 'hades' },
    context: { type: 'guide', activeGameId: 'elden-ring' },
  });
  assert.equal(active.context.activeGameId, 'elden-ring');
});
test('every published game guide is reachable from its own topic and cites its own evidence', async () => {
  for (const game of games)
    for (const guide of game.guides) {
      const r = await offline(guide.topic, { gameId: game.id, mode: 'guide' });
      assert.ok(
        r.sources.some((s) => s.url === guide.sourceUrl),
        `${game.id}: ${guide.topic}`,
      );
      assert.ok(r.text.includes(guide.answer.slice(0, 30)), `${game.id}: ${guide.topic}`);
    }
});
test('nearby titles preserve the signature loop or setting, and special multiplayer cases use platform limits', async () => {
  const rogue = await offline('Подбери игру в духе Hades');
  assert.ok(ids(rogue).includes('binding-of-isaac-rebirth'));
  assert.ok(ids(rogue).every((id) => lookup(id).genres.includes('Рогалик')));
  const crime = await offline('Хочу похожую игру на GTA 6');
  assert.ok(ids(crime).includes('gta-v-enhanced'));
  assert.ok(ids(crime).includes('red-dead-redemption-2'));
  assert.ok(!ids(crime).includes('euro-truck-simulator-2'));
  const pvp = await offline('Подбери PvP для 5 игроков', {
    games: [lookup('counter-strike-2'), lookup('it-takes-two')],
  });
  assert.deepEqual(ids(pvp), ['counter-strike-2']);
  const local = await offline('На одном ПК вдвоём', { games: [lookup('diablo-iv'), lookup('portal-2')] });
  assert.deepEqual(ids(local), ['portal-2']);
});

test('broad city RPG requests cover different play styles and dialogue or build follow-ups stay focused', async () => {
  const broad = await offline('Подбери игру, похожую на Cyberpunk 2077');
  assert.equal(ids(broad)[0], 'gta-v-enhanced');
  assert.ok(['kingdom-come-deliverance-ii', 'skyrim-special-edition'].includes(ids(broad)[1]));
  assert.notEqual(ids(broad)[2], 'gta-vi');
  assert.match(broad.text, /Что тебе важнее/);
  assert.ok(
    broad.recommendations.every((r) => r.reason.includes('Общее') && r.reason.includes('Особенность')),
  );
  const dialogue = await offline('В первую очередь интересуют диалоги', { context: broad.context });
  assert.equal(dialogue.type, 'recommendations');
  assert.ok(ids(dialogue).length > 0);
  assert.ok(ids(dialogue).every((id) => lookup(id).tags.includes('диалоги')));
  const builds = await offline('С упором на прокачку', { context: broad.context });
  assert.equal(builds.type, 'recommendations');
  assert.ok(ids(builds).length > 0);
  const hades = await offline('Мне зашёл Hades, подбери похожую игру');
  assertSelection(hades, g => g.id !== 'hades' && g.genres.includes('Рогалик'));
  assert.match(hades.recommendations[0].reason, /повторные забеги/iu);
});

test('correction outranks a stale game page, old profile and conflicting model plan, and answers the whole new question', async () => {
  const initial = await offline('Как открыть дверь с Золотым когтем в Скайриме?');
  const message = 'Нет, я не про Скайрим, а про Dishonored 2. Что поставить на панелях у кресла Джиндоша?';
  for (const online of [false, true]) {
    const r = await answer({
      message,
      games,
      context: initial.context,
      gameId: 'skyrim-special-edition',
      mode: 'guide',
      profile: { playing: 'hades' },
      allowAI: online,
      apiKey: 'test',
      fetchImpl: async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  intent: 'guide',
                  gameId: 'skyrim-special-edition',
                  guide: 'skyrim-special-edition:0',
                }),
              },
            },
          ],
        }),
    });
    assert.equal(r.type, 'guide');
    assert.equal(r.context.activeGameId, 'dishonored-2');
    assert.match(r.text, /Оптика/);
    assert.match(r.text, /Анатомия/);
    assert.ok(r.sources.some((s) => s.url === lookup('dishonored-2').guides[0].sourceUrl));
  }
  const correction = await offline('откуда из Скайрима? я про Хадес', { context: initial.context });
  assert.equal(correction.context.activeGameId, 'hades');
  assert.equal(correction.type, 'guide');
  const mixed = await offline(
    'Раньше прошёл Skyrim, а сейчас играю в Cyberpunk 2077. Как собрать билд нетраннера?',
    { context: initial.context },
  );
  assert.equal(mixed.context.activeGameId, 'cyberpunk-2077');
  assert.match(mixed.text, /Overclock/);
});
test('unnamed switch clears focus, suppresses old hints and waits until the player names a game', async () => {
  let r = await offline('Как победить Маргита?');
  r = await offline('Теперь у меня другая игра', { context: r.context });
  assert.equal(r.context.awaitingGame, true);
  assert.equal(r.context.activeGameId, null);
  for (const q of ['А как дальше?', 'Я на втором этапе']) {
    r = await offline(q, {
      context: r.context,
      gameId: 'elden-ring',
      profile: { playing: 'elden-ring' },
      mode: 'guide',
    });
    assert.equal(r.type, 'clarification');
    assert.equal(r.context.activeGameId, null);
    assert.equal(r.context.awaitingGame, true);
  }
  r = await offline('Теперь в Хадесе', { context: r.context, gameId: 'elden-ring', mode: 'guide' });
  assert.equal(r.context.awaitingGame, false);
  assert.equal(r.context.activeGameId, 'hades');
  r = await offline('Как победить босса в Neon Whale 77?', { context: r.context });
  assert.equal(r.context.activeGameId, null);
  assert.match(r.text, /Neon Whale 77/);
  assert.match(r.text, /нет проверенной/);
});
test('ambiguous gameplay asks for the title, remembers the choices and resumes the original question', async () => {
  let r = await offline('Это Skyrim или Dishonored 2: как пройти Механический особняк?', {
    gameId: 'hades',
    profile: { playing: 'hades' },
  });
  assert.equal(r.type, 'clarification');
  assert.deepEqual(r.context.gameChoices, ['skyrim-special-edition', 'dishonored-2']);
  assert.equal(r.context.activeGameId, null);
  r = await offline('Во второй', { context: r.context });
  assert.equal(r.type, 'guide');
  assert.equal(r.context.activeGameId, 'dishonored-2');
  assert.match(r.text, /Анатомия/);
  const family = await offline('Помоги пройти ГТА');
  assert.equal(family.type, 'clarification');
  assert.deepEqual(new Set(family.context.gameChoices), new Set(['gta-vi', 'gta-v-enhanced']));
});
test('search and comparison preserve the guide subject, while a named new subject or selected result changes it', async () => {
  const guide = await offline('Что прокачать для первого побега в Хадесе?');
  const similar = await offline('Подбери игру, похожую на Cyberpunk 2077', {
    context: guide.context,
    gameId: 'hades',
    mode: 'guide',
  });
  assert.equal(similar.type, 'recommendations');
  assert.equal(similar.context.activeGameId, 'hades');
  const comparison = await offline('Сравни Skyrim и Cyberpunk', { context: similar.context });
  assert.equal(comparison.type, 'recommendations');
  assert.equal(comparison.context.activeGameId, 'hades');
  assert.deepEqual(new Set(ids(comparison)), new Set(['skyrim-special-edition', 'cyberpunk-2077']));
  const narrower = await offline('Хочу похожую именно городом, до 2000', { context: similar.context });
  assert.equal(narrower.type, 'recommendations');
  assert.equal(narrower.context.criteria.similar, 'cyberpunk-2077');
  const selected = await offline('Как в первой начать карьеру?', { context: narrower.context });
  assert.equal(selected.context.activeGameId, 'gta-v-enhanced');
  assert.match(selected.text, /Career Builder/);
  const topic = await offline('Теперь помоги с Золотым когтем', { context: guide.context });
  assert.equal(topic.context.activeGameId, 'skyrim-special-edition');
  assert.match(topic.text, /ладон/);
});
test('unclear initial questions ask for the game, partial aliases inside other words do not claim a subject', async () => {
  const unclear = await offline('Помоги мне, я запутался');
  assert.equal(unclear.type, 'clarification');
  assert.match(unclear.text, /название/);
  for (const q of [
    'Нужно руководство по hyperrusting',
    'Помоги пройти испытание в макс2фон',
    'Подскажи как пройти парадотановую локацию',
  ]) {
    const r = await offline(q);
    assert.equal(r.context.activeGameId, null);
    assert.equal(r.context.awaitingGame, true);
  }
});
