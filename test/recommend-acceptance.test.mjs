import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';
import { chatInput, migrateStoredSpace } from '../shared.mjs';

const byId = new Map(games.map(game => [game.id, game]));

function dialogue(options = {}) {
  let context = {};
  const history = [];
  return async (message, extra = {}) => {
    const reply = await answer({ games, allowAI: false, ...options, ...extra, message, context, history });
    context = JSON.parse(JSON.stringify(reply.context));
    migrateStoredSpace({ context });
    history.push({ role: 'user', text: message }, { role: 'assistant', text: reply.text });
    return reply;
  };
}

function picks(reply, condition) {
  assert.equal(reply.type, 'recommendations', reply.text);
  assert.ok(reply.recommendations.length, reply.text);
  for (const card of reply.recommendations) {
    assert.ok(condition(byId.get(card.id)), card.id);
    assert.ok(card.reason.trim(), card.id);
  }
}

test('число участников от двух до десяти не теряется между кооперативом, ценой и экраном', async () => {
  const forms = [
    ['на двоих', 'нас двое', 'вдвоём'], ['на троих', 'нас трое', 'втроём'],
    ['на четверых', 'нас четверо', 'вчетвером'], ['на пятерых', 'нас пятеро', 'впятером'],
    ['на шестерых', 'нас шестеро', 'вшестером'], ['на семерых', 'нас семеро', 'всемером'],
    ['на восьмерых', 'нас восьмеро', 'ввосьмером'], ['на девятерых', 'нас девятеро', 'вдевятером'],
    ['на десятерых', 'нас десятеро', 'вдесятером'],
  ];
  for (const [index, variants] of forms.entries()) {
    for (const form of variants) {
      const message = 'Подбери бесплатную игру ' + form + ' на одном экране для ПК';
      const result = await dialogue()(message);
      assert.equal(result.type, 'recommendations', form);
      assert.equal(result.context.criteria.players, index + 2, form);
      assert.equal(result.context.criteria.platform, 'PC', form);
      assert.equal(result.context.criteria.budget, 0, form);
      assert.equal(result.context.criteria.local, true, form);
      for (const { id } of result.recommendations) {
        const game = byId.get(id);
        assert.ok((game.players.localPlatformMax?.PC ?? game.players.localMax) >= index + 2, form);
      }
    }
  }
});

test('RPG не совпадает с «королевская битва», а следующий запрос добавляет открытый мир', async () => {
  const say = dialogue();
  const rpg = game => game.genres.some(genre => /rpg/iu.test(genre));
  const first = await say('Подбери RPG на ПК');
  picks(first, game => rpg(game) && game.platforms.includes('PC'));
  const refined = await say('С открытым миром');
  picks(refined, game => rpg(game) && game.tags.includes('открытый мир') && game.platforms.includes('PC'));
  const free = await say('А только бесплатные?');
  assert.equal(free.context.criteria.budget, 0);
  assert.deepEqual(new Set(free.context.criteria.genres), new Set(['rpg', 'открытый мир']));
  for (const card of free.recommendations) assert.equal(byId.get(card.id).priceRub, 0);
});

test('условие «с открытым миром» уточняет обе ветки исходного «RPG или шутер»', async () => {
  const pool = ['stardew-valley', 'warframe', 'elden-ring', 'rust'].map(id => byId.get(id));
  const say = dialogue({ games: pool });
  const first = await say('Подбери RPG или шутер на ПК');
  assert.ok(first.recommendations.some(card => card.id === 'warframe'));
  const refined = await say('Хочу ещё и открытый мир');
  assert.deepEqual(refined.recommendations.map(card => card.id), ['elden-ring']);
});

test('четыре игрока сохраняются при уточнениях по цене, кооперативу, экрану и сети', async () => {
  const say = dialogue();
  await say('Подбери игру на ПК для 4 игроков до 1500 рублей');
  await say('А бесплатно?');
  const coop = await say('Только кооператив');
  const forFour = game => game.players.coop && game.players.max >= 4 &&
    game.platforms.includes('PC') && game.priceRub === 0;
  picks(coop, forFour);
  assert.equal(coop.context.criteria.players, 4);
  const couch = await say('А на одном экране?');
  assert.equal(couch.context.criteria.players, 4);
  for (const { id } of couch.recommendations) {
    const game = byId.get(id);
    assert.ok(forFour(game) && (game.players.localPlatformMax?.PC ?? game.players.localMax) >= 4);
  }
  const online = await say('По сети');
  assert.equal(online.context.criteria.local, false);
  picks(online, forFour);
  const pve = await say('А без PvP?');
  assert.equal(pve.context.criteria.partyStyle, 'pve');
  picks(pve, game => forFour(game) && (!game.tags.some(tag => /pvp/i.test(tag)) || game.players.pveMax >= 4));
});

test('пустая выдача сохраняет платформу и позволяет явно снять ограничения профиля', async () => {
  const say = dialogue({ profile: { platform: 'PC', hours: 2, budget: 50 } });
  await say('Подбери игру для телефона');
  const more = await say('А с другом?');
  assert.equal(more.context.criteria.platform, 'Mobile');
  assert.deepEqual(more.recommendations, []);
  await say('А на ПК?');
  const time = await say('Можно без лимита по времени?');
  assert.equal(time.context.criteria.hours, null);
  const budget = await say('Любой бюджет');
  assert.equal(budget.context.criteria.budget, null);
  assert.equal(budget.context.criteria.hours, null);
  assert.equal(budget.context.criteria.players, 2);
  const next = await say('Другие варианты');
  picks(next, game => game.players.coop && game.platforms.includes('PC'));
  assert.equal(next.context.criteria.budget, null);
  assert.equal(next.context.criteria.hours, null);
  const { filters } = chatInput({ message: 'Найди игру', filters: { platform: 'Android' } });
  assert.equal(filters.platform, 'Mobile');
});

test('большая группа и явный режим подбора из API не обходят фильтры', async () => {
  const say = dialogue();
  const input = chatInput({ message: 'Покажи варианты', mode: 'recommend', filters: { players: 200, hours: 2000, platform: 'PC' } });
  const result = await say(input.message, input);
  assert.equal(result.type, 'recommendations');
  assert.equal(result.context.criteria.players, 200);
  assert.equal(result.context.criteria.hours, 2000);
  assert.deepEqual(result.recommendations, []);
  const hundred = await say('Новый подбор для 100 игроков на ПК');
  picks(hundred, game => game.players.max >= 100);
  const impossible = await say('Новый подбор. Кооператив для 200 человек на одном экране до 1 рубля');
  assert.deepEqual(impossible.recommendations, []);
  assert.deepEqual(impossible.context.previousIds, []);
  const cheaper = await say('А подешевле?');
  assert.equal(cheaper.type, 'clarification');
  assert.deepEqual(cheaper.context.previousIds, []);
});

test('планировщик получает предыдущие жанры и исключения, явные условия важнее предложенных им игр', async () => {
  let payload;
  const say = dialogue({
    allowAI: true, apiKey: 'fixture-only',
    fetchImpl: async (_, request) => {
      payload = JSON.parse(JSON.parse(request.body).messages[1].content);
      return Response.json({ choices: [{ message: { content: JSON.stringify({
        intent: 'recommend', ranked: ['pubg-battlegrounds', 'dota-2'],
      }) } }] });
    },
  });
  await say('Подбери RPG на ПК без хорроров');
  const refined = await say('С открытым миром');
  assert.equal(refined.mode, 'ai');
  assert.ok(payload.previousCriteria.genres.includes('rpg'));
  assert.ok(payload.previousCriteria.avoid.includes('хоррор'));
  assert.equal(payload.previousCriteria.platform, 'PC');
  assert.ok(payload.previous.some(turn => turn.includes('без хорроров')));
  picks(refined, game => game.genres.includes('RPG') && game.tags.includes('открытый мир'));
});
