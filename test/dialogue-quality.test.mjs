import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';

const catalogue = new Map(games.map((game) => [game.id, game]));
const cardGames = (reply) => reply.recommendations.map(({ id }) => catalogue.get(id));

function dialogue() {
  let context = {};
  const history = [];
  return async (message) => {
    const reply = await answer({ message, games, history, context, allowAI: false });
    history.push({ role: 'user', text: message }, { role: 'assistant', text: reply.text });
    context = reply.context;
    return reply;
  };
}

test('короткое «что как контра» начинает новый подбор, уточнение PS5 сохраняет исходную игру', async () => {
  const say = dialogue();
  await say('Играю в Skyrim');
  assert.match((await say('Как открыть дверь с золотым когтем?')).text, /ладон/iu);
  const rec = await say('А что как контра?');
  assert.equal(rec.type, 'recommendations');
  assert.equal(rec.context.activeGameId, 'skyrim-special-edition');
  assert.equal(rec.recommendations[0].id, 'rainbow-six-siege');
  const consoleOnly = await say('А на пс5?');
  assert.equal(consoleOnly.context.criteria.similar, 'counter-strike-2');
  assert.ok(cardGames(consoleOnly).every((g) => g.platforms.includes('PS5')));
  assert.equal(
    (await dialogue()('Посоветуй шутан как кантер страйк')).context.criteria.similar,
    'counter-strike-2',
  );
});

test('«если люблю» различает конкретную игру и любимые жанры даже после предыдущего гайда', async () => {
  const say = dialogue();
  await say('Играю в Path of Exile');
  const genre = await say('Во что поиграть, если люблю сюжетные RPG?');
  assert.equal(genre.type, 'recommendations');
  assert.equal(genre.context.criteria.similar, null);
  assert.deepEqual(new Set(genre.context.criteria.genres), new Set(['сюжет', 'rpg']));
  assert.ok(genre.recommendations.length);
  const title = await say('Во что поиграть, если люблю Hades?');
  assert.equal(title.context.criteria.similar, 'hades');
  const [closest] = cardGames(title);
  assert.notEqual(closest.id, 'hades');
  assert.ok(closest.genres.includes('Рогалик') && closest.genres.includes('Экшен'), closest.id);
});

test('исключение механики сохраняет подбор и убирает противоречащие ему подсказки', async () => {
  const say = dialogue();
  const original = await say('Во что поиграть если люблю террарию?');
  assert.equal(original.context.criteria.similar, 'terraria');
  assert.ok(!cardGames(original).some((g) => g.id === 'binding-of-isaac-rebirth'));
  const refined = await say('А есть что такое же без крафта?');
  assert.equal(refined.type, 'recommendations');
  assert.equal(refined.context.criteria.similar, 'terraria');
  assert.ok(refined.context.criteria.avoid.includes('крафт'));
  assert.ok(cardGames(refined).every((g) => !g.tags.some((tag) => /крафт/iu.test(tag))));
  assert.doesNotMatch([refined.text, ...(refined.suggestions || [])].join(' '), /важнее.{0,30}крафт/iu);
});

test('«не про ферму» исключает механику, «вместо Stardew Valley» просит другую игру', async () => {
  const rec = await dialogue()('Хочу спокойную игру на вечер, но не про ферму');
  assert.equal(rec.type, 'recommendations');
  assert.ok(rec.recommendations.length);
  assert.ok(rec.context.criteria.avoid.includes('ферма'));
  assert.match(rec.text, /без ферм/iu);
  assert.doesNotMatch(rec.text, /элемента|босс/iu);
  const replace = await dialogue()('Что-то новое вместо Stardew Valley');
  assert.equal(replace.type, 'recommendations');
  assert.equal(replace.context.criteria.similar, 'stardew-valley');
});

test('рубли со слитным сокращением и обратным порядком перестраивают цену', async () => {
  const say = dialogue();
  const first = await say('У меня 800р, что взять с другом?');
  assert.equal(first.context.criteria.budget, 800);
  assert.equal(first.context.criteria.players, 2);
  assert.ok(cardGames(first).every((g) => g.priceRub <= 800));
  const less = await say('Есть подешевле, рублей за 500?');
  assert.equal(less.context.criteria.budget, 500);
  assert.ok(cardGames(less).every((g) => Number.isFinite(g.priceRub) && g.priceRub <= 500));
});

test('сравнить цену внутри списка и искать дешевле всей подборки — разные операции', async () => {
  const say = dialogue();
  const first = await say('Какие самые дешёвые игры до 1000?');
  const within = await say('А какая дешевле из них?');
  assert.ok(within.recommendations.length);
  assert.deepEqual(
    cardGames(within).map((g) => g.id),
    cardGames(first).map((g) => g.id),
  );
  assert.match(within.text, /бесплатный вход/iu);
  const outside = await say('А ещё дешевле есть?');
  assert.equal(outside.recommendations.length, 0);
  assert.match(outside.text, /0 ₽/u);
});

test('единственная опечатка в названии после явного указания игры сохраняет тему; номера частей различаются', async () => {
  const say = dialogue();
  const portal = await say('Играю в портл 2');
  assert.equal(portal.context.activeGameId, 'portal-2');
  assert.match(portal.text, /С чего начнём/iu);
  const first = await say('С чего начать?');
  assert.equal(first.type, 'guide');
  assert.match(first.text, /портал|проходы в стенах/iu);
  assert.doesNotMatch(first.text, /нет подтверждённого ответа/iu);
  assert.equal((await say('Как начать в Warfrme?')).context.activeGameId, 'warframe');
  const sequel = await say('Как начать в Portal 9?');
  assert.equal(sequel.type, 'clarification');
  assert.equal(sequel.context.activeGameId, null);
});

test('неизвестный босс не получает совет для другого противника, знакомый Маргит получает подтверждённую тактику', async () => {
  const say = dialogue();
  await say('Играю в Элден Ринг');
  const unknown = await say('Как завалить босса Флоркса?');
  assert.match(unknown.text, /нет подтверждённого ответа/iu);
  const known = await say('А как пройти Маргита?');
  assert.match(known.text, /посох|перекат/iu);
  assert.ok(known.sources.length);
});

test('другие варианты исчерпывают подборку без повторов и сохраняют последнюю страницу для ссылок', async () => {
  const fixtures = games
    .filter((g) => g.status === 'available' && g.platforms.includes('PC') && g.priceRub === 0)
    .slice(0, 7);
  assert.equal(fixtures.length, 7);
  let context = {};
  async function say(message) {
    const reply = await answer({ message, games: fixtures, context, allowAI: false });
    context = reply.context;
    return reply;
  }
  const first = await say('Подбери бесплатную игру на ПК');
  const second = await say('Другие варианты');
  const third = await say('Покажи ещё');
  const ids = (reply) => reply.recommendations.map((g) => g.id);
  assert.deepEqual(
    [first, second, third].map((r) => ids(r).length),
    [3, 3, 1],
  );
  assert.equal(new Set([...ids(first), ...ids(second), ...ids(third)]).size, 7);
  for (const prompt of ['Другие варианты', 'Следующие игры']) {
    const exhausted = await say(prompt);
    assert.deepEqual(ids(exhausted), []);
    assert.deepEqual(context.previousIds, ids(third));
    assert.match(exhausted.text, /все подходящие игры/iu);
  }
  const within = await say('Какая из них дешевле?');
  assert.deepEqual(ids(within), ids(third));
  const missing = await say('А вторая?');
  assert.equal(missing.type, 'clarification');
  assert.deepEqual(missing.context.previousIds, ids(third));
  const selected = await say('Первая');
  assert.equal(selected.context.activeGameId, ids(third)[0]);
  assert.ok(selected.text.includes(catalogue.get(ids(third)[0]).title));
  const restart = await say('Новый подбор');
  assert.equal(ids(restart).length, 3);
  assert.deepEqual(context.shownIds, ids(restart));
});

test('новая платформа заново отбирает игры и открывает отдельную историю страниц', async () => {
  const say = dialogue();
  const first = await say('Подбери бесплатную игру на ПК');
  const second = await say('Другие варианты');
  assert.equal(second.context.shownIds.length, first.recommendations.length + second.recommendations.length);
  const updated = await say('А на PS5?');
  assert.ok(updated.recommendations.length);
  assert.ok(cardGames(updated).every((g) => g.platforms.includes('PS5')));
  assert.deepEqual(
    updated.context.shownIds,
    updated.recommendations.map((g) => g.id),
  );
  const lower = await say('А подешевле?');
  assert.ok(lower.suggestions.includes('Другие бесплатные варианты'));
  assert.doesNotMatch(lower.text, /не бывает/i);
});

test('вводный вопрос во всех карточках использует выбранную игру и опубликованный источник', async () => {
  for (const game of games) {
    const reply = await answer({
      message: `С чего начать в игре ${game.title}?`,
      games,
      gameId: game.id,
      mode: 'guide',
      allowAI: false,
    });
    assert.equal(reply.type, 'guide', game.title);
    assert.equal(reply.context.activeGameId, game.id, game.title);
    assert.ok(reply.sources.length, game.title);
  }
  const sequel = await dialogue()('С чего начать в игре Mount & Blade II: Bannerlord 9?');
  assert.equal(sequel.type, 'clarification');
  assert.equal(sequel.context.activeGameId, null);
});

test('общая просьба о старте и просьба о FPS или билде ведут к разным источникам даже при ошибке модели', async () => {
  const cyber = catalogue.get('cyberpunk-2077');
  const graphics = cyber.guides.find((g) => /fps/i.test(g.topic));
  const training = cyber.guides.find((g) => g.beginner);
  const build = cyber.guides.find((g) => /нетраннера/i.test(g.topic));
  for (const [question, intended, wrong] of [
    ['С чего начать в игре Cyberpunk 2077?', training, graphics],
    ['С чего начать, если проседает FPS?', graphics, training],
    ['С чего начать, если в игре фризы?', graphics, training],
    ['С чего начать сборку нетраннера?', build, training],
  ]) {
    const reply = await answer({
      message: question,
      games,
      gameId: cyber.id,
      mode: 'guide',
      apiKey: 'fixture-only',
      fetchImpl: async () =>
        Response.json({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  intent: 'guide',
                  gameId: cyber.id,
                  guide: cyber.id + ':' + cyber.guides.indexOf(wrong),
                }),
              },
            },
          ],
        }),
    });
    assert.equal(reply.text, intended.answer, question);
    assert.ok(reply.sources.some((s) => s.url === intended.sourceUrl));
  }
  const say = dialogue();
  await say('Играю в Path of Exile');
  assert.match((await say('С чего лучше начать?')).text, /Хиллок/iu);
});

test('при отсутствии вводного гайда новичок получает основные механики и только настоящие темы', async () => {
  const say = dialogue();
  await say('Играю в Warframe');
  const reply = await say('Что посоветуешь новичку?');
  const game = catalogue.get('warframe');
  assert.ok(reply.text.includes(game.summary));
  assert.ok(
    reply.suggestions.length &&
      reply.suggestions.every((topic) => game.guides.some((g) => g.topic === topic)),
  );
  assert.doesNotMatch(reply.text, /Fossa|Шакал|SSD/iu);
});
