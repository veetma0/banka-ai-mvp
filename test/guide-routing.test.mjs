import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';

function conversation(wrongTopic) {
  let context = {};
  const history = [];
  return async message => {
    const reply = await answer({
      message, games, history, context, allowAI: Boolean(wrongTopic), apiKey: 'fixture-only',
      fetchImpl: async () => Response.json({
        choices: [{ message: { content: JSON.stringify({ intent: 'guide', guide: wrongTopic }) } }],
      }),
    });
    context = reply.context;
    history.push({ role: 'user', text: message }, { role: 'assistant', text: reply.text });
    return reply;
  };
}

const trials = [
  {
    label: 'задача', game: 'skyrim-special-edition',
    first: 'В Skyrim застрял в Ветреном пике. Как выставить кольца на двери с когтем?',
    next: 'А какой символ должен оказаться в центре?',
    firstFacts: /медведя.*мотылька.*сову/iu, nextFacts: /среднем кольце.*мотылька/iu,
  },
  {
    label: 'босс', game: 'elden-ring',
    first: 'В Elden Ring упёрся в Маргита. Как пережить прыжок с молотом?',
    next: 'А когда после прыжка можно ударить в ответ?',
    firstFacts: /молот/iu, nextFacts: /после переката.*одну-две атаки/iu,
  },
  {
    label: 'билд', game: 'cyberpunk-2077',
    first: 'Как собрать нетраннера в Cyberpunk 2077? Можно вернуть очки?',
    next: 'А если я хочу играть с катаной вместо взлома?',
    firstFacts: /нетраннера.*интеллекта/iu, nextFacts: /реакци.*Dash|реакци.*рывок/iu,
    newTopic: true,
  },
  {
    label: 'прокачка', game: 'hades',
    first: 'В Hades часто гибну до первого побега. Что вкачать в зеркале и какой сувенир взять?',
    next: 'А как получить этот ошейник?',
    firstFacts: /Зеркале ночи/iu, nextFacts: /подари Церберу нектар/iu,
  },
  {
    label: 'графика', game: 'cyberpunk-2077',
    first: 'Cyberpunk 2077 на ПК подтормаживает. Что проверить и как понять, помогло ли?',
    next: 'А сколько FPS я получу после этого?',
    firstFacts: /тест производительности/iu, nextFacts: /FPS.*не измерен.*тест производительности/iu,
  },
  {
    label: 'первые шаги', game: 'path-of-exile',
    first: 'Впервые запустил Path of Exile, стою на берегу. Что взять и куда идти?',
    next: 'Что сделать после Хиллока?',
    firstFacts: /оружие.*камень умения/iu, nextFacts: /войди.*заставу.*Таркли/iu,
  },
];

for (const trial of trials) {
  test('Помощь по игре и уточнение — ' + trial.label, async () => {
    const unrelatedIndex = games.find(g => g.id === trial.game).guides.findIndex(g => !trial.firstFacts.test(g.answer) && !trial.nextFacts.test(g.answer));
    for (const planner of [null, trial.game + ':' + unrelatedIndex]) {
      const say = conversation(planner);
      const first = await say(trial.first);
      const next = await say(trial.next);
      for (const reply of [first, next]) {
        assert.equal(reply.type, 'guide');
        assert.equal(reply.context.activeGameId, trial.game);
        assert.equal(reply.recommendations.length, 0);
        const known = games.find(g => g.id === trial.game).guides.map(g => g.sourceUrl);
        assert.ok(reply.sources.some(s => known.includes(s.url)), trial.label);
      }
      assert.match(first.text, trial.firstFacts);
      assert.match(next.text, trial.nextFacts);
      assert.equal(first.sources[0].url !== next.sources[0].url, Boolean(trial.newTopic));
    }
  });
}

test('Смена класса и вопрос без названного класса предлагают подходящие темы', async () => {
  const say = conversation(null);
  await say('Играю в Baldur’s Gate 3');
  const broad = await say('Подбери мне билд');
  assert.match(broad.text, /какой.*класс/iu);
  assert.ok(broad.suggestions.some(topic => /волшебни/iu.test(topic)));
  const wizard = await say('А для волшебника Гейла?');
  assert.equal(wizard.context.activeGameId, 'baldurs-gate-3');
  assert.match(wizard.text, /заклинан/iu);
  const unknown = await say('А для картофелеманта?');
  assert.match(unknown.text, /нет подтверждённого ответа/iu);
  assert.doesNotMatch(unknown.text, /Гейл|манёвры|магазин/i);
});

test('Запросы новой версии, точного шанса и отсутствующих настроек не получают старую тактику', async () => {
  const say = conversation(null);
  await say('В Warframe где взять Рино?');
  const chance = await say('А точный шанс выпадения какой?');
  assert.equal(chance.context.activeGameId, 'warframe');
  assert.match(chance.text, /(?:процента|шансе) выпадения/iu);
  assert.doesNotMatch(chance.text, /\d+\s*%/u);
  const patch = await say('Как победить босса Стальной Кабан в Hades после нерфа в патче 9.91?');
  assert.equal(patch.context.activeGameId, 'hades');
  assert.match(patch.text, /патчу 9\.91.*нет подтверждённого ответа/iu);
  assert.equal(patch.context.progress.hades.unverified, true);
  const graphics = await say('У меня в Hades статтеры и просадки, что подкрутить?');
  assert.match(graphics.text, /платформе|видеокарту/iu);
  assert.doesNotMatch(graphics.text, /имя противника|название босса/iu);
});

test('Явное игровое пожелание после гайда открывает новый подбор', async () => {
  const say = conversation(null);
  await say('Как собрать нетраннера в Cyberpunk 2077?');
  const find = await say('Подбери игру где можно играть за мага');
  assert.equal(find.type, 'recommendations');
});

test('Все опубликованные темы доступны из обычного чата с названием игры', async () => {
  for (const game of games) {
    for (const guide of game.guides) {
      const question = 'В ' + game.title + ' — ' + guide.topic;
      const reply = await answer({ message: question, games, allowAI: false });
      assert.equal(reply.type, 'guide', question);
      assert.equal(reply.context.activeGameId, game.id, question);
      assert.ok(reply.sources.some(s => s.url === guide.sourceUrl), question);
    }
  }
  const fresh = await answer({message: 'Во что поиграть вдвоём вместо Deep Rock Galactic?', games, allowAI: false});
  assert.equal(fresh.type, 'recommendations');
});

test('Смена платформы сохраняет игру и ограничивает применимость настроек', async () => {
  const say = conversation(null);
  await say('В Cyberpunk 2077 на ПК проседает FPS, как настроить?');
  for (const question of ['А я на PS5, где открыть этот тест?', 'Можно ли на Xbox включить встроенный тест производительности?']) {
    const reply = await say(question);
    assert.equal(reply.context.activeGameId, 'cyberpunk-2077');
    assert.match(reply.text, /относятся к ПК/iu);
    assert.match(reply.text, /PS5|Xbox/u);
    assert.doesNotMatch(reply.text, /обнови видеодрайвер|Grand Theft Auto/iu);
  }
});

test('Входные данные CometAPI включают ключ нужного гайда для каждой категории, включая уточнение', async () => {
  let payload;
  const inspect = async (message, context = {}) => answer({
    message, games, context, apiKey: 'fixture-only',
    fetchImpl: async (url, options) => {
      const body = JSON.parse(options.body);
      payload = JSON.parse(body.messages.find(entry => entry.role === 'user').content);
      return Response.json({ choices: [{message: {content:'{"intent":"guide","guide":null}'}}] });
    },
  });
  for (const trial of trials) {
    const first = await inspect(trial.first);
    const game = games.find(g => g.id === trial.game);
    const expected = game.guides.findIndex(g => trial.firstFacts.test(g.answer));
    assert.ok(payload.topics.some(line => line.startsWith(game.id + ':' + expected + ' ')), trial.label);
    assert.ok(payload.topics.every(line => line.startsWith(game.id + ':')), trial.label);
    assert.equal(payload.selected, game.id);
    await inspect(trial.next, first.context);
    assert.ok(payload.topics.some(line => line.startsWith(game.id + ':')), trial.label + ' (уточнение)');
  }
  await inspect('Подбери игру вдвоём до 1500 рублей');
  assert.deepEqual(payload.topics, []);
  await inspect('Как победить Маргита в Elden Ring в патче 9.91?');
  assert.deepEqual(payload.topics, []);
});
