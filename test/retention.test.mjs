import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { defaultProfile } from '../shared.mjs';
import { createPanelVisits, homeReturnCard, returnCardMarkup } from '../public/retention.js';
import { nextDiscovery, stepQueue } from '../public/hub.js';

const player = () => ({ games, user:{isDemo:false}, profile:defaultProfile(), favorites:[], history:[] });
function memoryStorage() {
  const values = new Map();
  return { getItem:key => values.get(key) || null, setItem:(key, value) => values.set(key, value) };
}

test('предложение профиля остаётся в первом посещении и учитывает закрытие и разные аккаунты', () => {
  const storage = memoryStorage();
  const visits = createPanelVisits(() => storage);
  assert.equal(homeReturnCard(player(), visits).kind, 'welcome');
  assert.equal(visits.seen(false, 'welcome'), true);
  assert.equal(visits.seen(false, 'welcome'), false);
  assert.equal(visits.canWelcome(false), true);
  assert.equal(createPanelVisits(() => storage).canWelcome(false), false);
  visits.endWelcome(false);
  assert.equal(visits.canWelcome(false), false);
  assert.equal(visits.canWelcome(true), true);
});

test('повторные показы при перерисовке, обновлении страницы и смене даты', () => {
  const storage = memoryStorage();
  let day = new Date(2026, 11, 3, 21, 0);
  const open = () => createPanelVisits(() => storage, () => day);
  assert.equal(open().seen(false, 'guide'), true);
  assert.equal(open().seen(false, 'guide'), false);
  assert.equal(open().seen(true, 'guide'), true);
  assert.equal(open().seen(false, 'selection'), true);
  day = new Date(2026, 11, 4, 8, 0);
  assert.equal(open().seen(false, 'guide'), true);
  const unavailable = createPanelVisits(() => { throw Error('storage is disabled'); });
  unavailable.endWelcome(false);
  assert.equal(unavailable.canWelcome(false), false);
  assert.equal(unavailable.seen(false, 'selection'), true);
  assert.equal(unavailable.seen(false, 'selection'), false);
});

test('возврат к гайду показывает только проверенную тему и текущий шаг; подборка не подменяется прошлой игрой', () => {
  const state = player();
  const visits = createPanelVisits(() => memoryStorage());
  const game = games.find(g => g.id === 'dishonored-2');
  const topic = game.guides[0].topic;
  state.history.push({ role:'user',text:'частная заметка' }, { role:'assistant',reply:{ type:'guide',activeGameId:game.id,progress:{ topic,step:2,stage:'частная заметка' } } });
  const guide = homeReturnCard(state, visits);
  assert.equal(guide.href,'#chat');
  assert.equal(guide.detail,'Шаг 2 · ' + topic);
  assert.doesNotMatch(returnCardMarkup(guide,String), /частная заметка/);
  state.history.push({ role:'assistant',reply:{ type:'recommendations',activeGameId:game.id,recommendations:[{id:'portal-2'},{id:'missing'}] } });
  const picks = homeReturnCard(state, visits);
  assert.equal(picks.kind,'selection');
  assert.deepEqual(picks.games.map(g => g.id), ['portal-2']);
  state.history.push({ role:'assistant', reply:{ type:'guide',activeGameId:'missing',awaitingGame:true } });
  assert.equal(homeReturnCard(state, visits), null);
  state.favorites = ['hades','portal-2','missing'];
  assert.equal(homeReturnCard(state, visits).href,'#game/portal-2');
  state.profile.playing = 'hades';
  assert.equal(homeReturnCard(state, visits).kind,'playing');
});

test('профиль открывает следующую реальную игру из очереди, даже если бюджет нулевой', () => {
  const state = player();
  state.profile.budget = 0;
  const visits = createPanelVisits(() => memoryStorage());
  const card = () => homeReturnCard(state, visits, () => nextDiscovery(state));
  const first = card();
  assert.equal(first.kind,'discovery');
  assert.equal(first.games[0].priceRub,0);
  assert.match(first.detail,/1 из 5/);
  stepQueue(state, first.games[0].id);
  const second = card();
  assert.match(second.detail,/2 из 5/);
  assert.notEqual(first.games[0].id,second.games[0].id);
});
