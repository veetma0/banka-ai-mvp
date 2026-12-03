import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { defaultProfile, editProfile, publicReply } from '../shared.mjs';
import { gameOffer, offerMarkup } from '../public/offers.js';
import { discoveryMarkup, stepQueue, invalidateDiscovery } from '../public/hub.js';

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
    assert.ok(game.trend && game.priceRub === 0 && game.platforms.includes('PC') && !seen.has(id));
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
