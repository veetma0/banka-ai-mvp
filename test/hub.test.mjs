import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { renderChat } from '../public/chat.js';
import { ic } from '../public/icons.js';
import { defaultProfile, editProfile, publicReply } from '../shared.mjs';
import { gameOffer, offerMarkup } from '../public/offers.js';
import { discoveryMarkup, stepQueue, invalidateDiscovery, homeMarkup, hubState, resetHub } from '../public/hub.js';

test('демо-цена в рекомендациях, бюджете и карточке совпадает', () => {
  for (const game of games) {
    const offer = gameOffer(game);
    if (game.priceRub > 0) {
      assert.equal(offer.current, game.priceRub);
      assert.equal(Math.round((1 - offer.current / offer.previous) * 100), offer.percent);
      assert.match(offerMarkup(game), /Демо/);
    } else {
      assert.equal(offer, null);
      assert.doesNotMatch(offerMarkup(game), /Демо|−/);
    }
  }
});

test('открытия дня сохраняют порядок, бюджет и платформу пользователя', () => {
  const state = {
    games,
    favorites: [],
    profile: editProfile(defaultProfile(), { platform: 'PC', budget: 0 }),
    user: { isDemo: false },
  };
  invalidateDiscovery(state);
  const seen = new Set();
  while (true) {
    const page = discoveryMarkup(state, (s) => String(s));
    const id = page.match(/data-queue-next="([^"]+)"/)?.[1];
    if (!id) {
      assert.match(page, /просмотрены/);
      break;
    }
    assert.equal(discoveryMarkup(state, String), page);
    const game = games.find((g) => g.id === id);
    assert.ok(game.trend || game.editorialPick, id);
    assert.ok(game.status === 'available' && game.priceRub === 0 && game.platforms.includes('PC') && !seen.has(id));
    seen.add(id);
    stepQueue(state, id);
    assert.ok(seen.size <= 5);
  }
  assert.equal(seen.size, 5);
});

test('публичный ответ переносит продолжение и этап только активной игры', () => {
  const reply = publicReply({
    type: 'guide',
    mode: 'catalog',
    suggestions: ['Следующий шаг'],
    context: {
      activeGameId: 'elden-ring',
      progress: { 'elden-ring': { stage: 'у босса', step: 1 }, hades: { stage: 'другая игра' } },
    },
  });
  assert.equal(reply.activeGameId, 'elden-ring');
  assert.deepEqual(reply.progress, { stage: 'у босса', step: 1 });
  assert.deepEqual(reply.suggestions, ['Следующий шаг']);
  assert.equal(editProfile(defaultProfile(), { playing: 'elden-ring' }).playing, 'elden-ring');
});

test('прохождение с главной начинается одним вопросом и без выбора игры', () => {
  const state = { games, history: [], profile: defaultProfile() };
  try {
    hubState.mode = 'guide';
    const html = homeMarkup(state, String, () => '');
    assert.match(html, /На каком моменте нужна помощь/);
    assert.doesNotMatch(html, /<select|Выбери игру|Выбрать текущую игру/);
    for (const asset of ['discover', 'play', 'deals'])
      assert.ok(html.includes('/assets/action-' + asset + '.webp'));
    assert.match(html, /Определю игру по вопросу/);
    state.history.push({ role: 'assistant', reply: { activeGameId: 'hades' } });
    assert.match(
      homeMarkup(state, String, () => ''),
      /<small>Hades<\/small>/,
    );
  } finally {
    resetHub();
  }
});

test('уточнение сбрасывает предыдущую игру, а подбор сохраняет известный фокус', () => {
  const waiting = publicReply({
    type: 'clarification',
    text: 'Какую игру имеешь в виду?',
    context: { activeGameId: 'hades', awaitingGame: true },
  });
  assert.equal(waiting.activeGameId, null);
  assert.equal(waiting.awaitingGame, true);
  assert.equal(waiting.progress, undefined);
  const rec = publicReply({ type: 'recommendations', context: { activeGameId: 'hades' } });
  assert.equal(rec.activeGameId, 'hades');
  assert.equal(rec.awaitingGame, false);
});

test('название над подборкой берётся из текущего запроса, даже если игрок проходил другую игру', () => {
  const root = { innerHTML: '', querySelector: () => null };
  for (const similar of ['counter-strike-2', null]) {
    const reply = publicReply({ type: 'recommendations', text:'Готово', context: {activeGameId:'deep-rock-galactic',criteria:{similar}} });
    const state = {games,profile:defaultProfile(),history:[{role:'assistant',reply}]};
    renderChat({root,state,ic,esc:String,form:()=>'',getGame:id=>games.find(g=>g.id === id),source:()=>''});
    assert.doesNotMatch(root.innerHTML, /Deep Rock Galactic/);
    if (similar) assert.match(root.innerHTML, /Похожие на <strong>Counter-Strike 2/);
    else assert.doesNotMatch(root.innerHTML, /class="companion-focus"/);
  }
});

test('в сообщении гайда нет списка игр и внешней подписи, источник виден под ответом', () => {
  const mockElement = new EventTarget();
  mockElement.querySelector = () => mockElement;
  const root = { innerHTML: '', querySelector: selector => selector.includes('companion-answer-info') || selector === '[data-about-reply]' ? mockElement : null };
  const getGame = (id) => games.find((g) => g.id === id);
  const game = getGame('skyrim-special-edition');
  const reply = {
    type: 'guide',
    activeGameId: game.id,
    text: 'Осмотри коготь',
    provider: 'cometapi',
    mode: 'ai',
    sources: [{ url: 'https://example.com/guide', title: 'Материал к ответу' }],
  };
  const state = {
    games,
    history: [{ role: 'assistant', reply, text: reply.text }],
    favorites: [],
    profile: defaultProfile(),
  };
  renderChat({
    root,
    state,
    ic,
    esc: String,
    form: () => '',
    getGame,
    source: (s) => `<a href="${s.url}">${s.title}</a>`,
  });
  assert.doesNotMatch(root.innerHTML, /<select|AI · CometAPI/);
  const messages = root.innerHTML.split('aria-live="off">')[1].split('class="chat-composer')[0];
  assert.match(messages, /Осмотри коготь/);
  // The guide source is shown right under the answer as a compact chip, not as a list of games or a caption.
  assert.match(messages, /class="companion-sources"[\s\S]+example\.com/);
  assert.doesNotMatch(messages, /class="companion-games"|AI · CometAPI/);
  assert.match(root.innerHTML, /<dialog[^>]+companion-answer-info[\s\S]+example.com/);
});
