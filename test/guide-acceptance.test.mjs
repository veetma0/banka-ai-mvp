import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';

function dialogue() {
  let context;
  return async message => {
    const reply = await answer({ games, message, context, allowAI: false });
    context = reply.context;
    return reply;
  };
}

function assertGuide(reply, gameId, facts) {
  const game = games.find(item => item.id === gameId);
  const progress = reply.context.progress[gameId];
  assert.equal(reply.type, 'guide');
  assert.equal(reply.context.activeGameId, gameId);
  assert.equal(progress.unverified, false);
  const guide = game.guides.find(item => item.topic === progress.topic);
  assert.ok(guide && reply.sources.some(source => source.url === guide.sourceUrl));
  for (const fact of facts) assert.match(reply.text, fact);
}

test('игрок получает конкретные действия и источник по каждому из шести направлений помощи', async () => {
  const cases = [
    ['Как открыть дверь с Золотым когтем в Skyrim?', 'skyrim-special-edition', [/медведя, мотылька и сову/iu, /скважину/iu]],
    ['Как победить Маргита в Elden Ring по шагам?', 'elden-ring', [/Шаг 1/iu, /посоха/iu]],
    ['В Elden Ring играю магом, как запомнить заклинание?', 'elden-ring', [/ячейку памяти/iu, /посох/iu, /печать/iu]],
    ['Как прокачать рыбалку в Stardew Valley, если рыба срывается?', 'stardew-valley', [/Вилли/iu, /тренировочную удочку/iu]],
    ['В Apex Legends низкий FPS, что в настройках снизить?', 'apex-legends', [/детализацию теней/iu, /сравни частоту кадров/iu]],
    ['В Stardew Valley новичок. Как провести первый день на ферме?', 'stardew-valley', [/семян пастернака/iu, /полей/iu]],
  ];
  for (const [message, gameId, facts] of cases) assertGuide(await dialogue()(message), gameId, facts);
});

test('короткое уточнение без названия игры получает нужную часть прошлого гайда', async () => {
  const ask = dialogue();
  await ask('В Хадесе как убить Мегеру?');
  assertGuide(await ask('Как уворачиваться от кругов?'), 'hades', [/двигаться до последней вспышки/iu]);
  await ask('Как открыть дверь с Золотым когтем в Skyrim?');
  assertGuide(await ask('Какая комбинация?'), 'skyrim-special-edition', [/медведя, мотылька и сову/iu]);
});

test('призыв, тактика боя и уточнение сложности для одного босса используют соответствующие сведения', async () => {
  const ask = dialogue();
  const summon = await ask('Как в Террарии призвать босса Глаз Ктулху?');
  assertGuide(summon, 'terraria', [/19:30/u, /предмет/iu]);
  const fight = await ask('А как его убить?');
  assertGuide(fight, 'terraria', [/уклоня[йт]/iu, /тр[её]х рывков/iu]);
  assert.notEqual(fight.sources[0].url, summon.sources[0].url);
  assertGuide(await ask('А если я в Эксперте?'), 'terraria', [/быстрые выпады/iu, /дистанцию/iu]);
  assertGuide(await ask('Как вызвать его?'), 'terraria', [/19:30/u, /предмет/iu]);
});

test('случайное совпадение оружия, механики или части названия предмета не подменяет запрос', async () => {
  for (const [message, gameId] of [
    ['Как убить босса Синий Пончик в Elden Ring с посохом?', 'elden-ring'],
    ['Как победить босса «Синий Пончик» с кнутом в Hades?', 'hades'],
    ['Как пройти квест Лунный Камень в Skyrim? Там головоломка.', 'skyrim-special-edition'],
  ]) {
    const reply = await dialogue()(message);
    assert.equal(reply.context.progress[gameId].unverified, true);
    assert.match(reply.text, /нет подтверждённого ответа/iu);
    assert.deepEqual(reply.recommendations, []);
  }
  const ask = dialogue();
  await ask('Как открыть дверь с Золотым когтем в Skyrim?');
  const differentItem = await ask('А серебряный коготь как использовать?');
  assert.equal(differentItem.context.progress['skyrim-special-edition'].unverified, true);
  const next = await ask('Начать по шагам');
  assert.doesNotMatch(next.text, /Шаг 1|золотой коготь/iu);
});
