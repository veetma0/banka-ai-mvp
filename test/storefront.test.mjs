import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { gameWallets, preferredWallet, walletUrl } from '../public/wallets.js';
import { shelfContents, hubState, resetHub } from '../public/hub.js';

test('витрина предлагает только кошельки для доступных версий игры', () => {
  const game = games.find(g => g.id === 'cyberpunk-2077');
  const available = gameWallets(game);
  assert.equal(preferredWallet(available).id, 'steam');
  assert.equal(preferredWallet(available, 'PS5').id, 'playstation');
  assert.equal(preferredWallet(available, 'Xbox Series').id, 'xbox');
  assert.equal(preferredWallet(available, 'Switch 2').id, 'nintendo');
  const url = new URL(walletUrl(preferredWallet(available), game.id));
  assert.equal(url.origin + url.pathname, 'https://bankapay.ru/catalog/steam');
  assert.equal(url.searchParams.get('utm_content'), game.id);
  assert.deepEqual(gameWallets({...game, priceRub:0}), []);
  assert.deepEqual(gameWallets({...game, status:'upcoming'}), []);
  assert.ok(!gameWallets(games.find(g => g.id === 'gta-vi')).some(w => w.id === 'steam'));
});

test('на первой полке есть платные и бесплатные игры, в фильтре бесплатных все игры бесплатны', () => {
  function shelf(key) {
    hubState.shelf = key;
    const shown = [];
    shelfContents({ games }, g => { shown.push(g); return ''; });
    return shown;
  }
  try {
    const top = shelf('all');
    assert.equal(new Set(top.map(g => g.id)).size,4);
    assert.ok(top.filter(g => g.priceRub > 0).length >= 2);
    assert.ok(top.some(g => g.priceRub === 0));
    assert.ok(shelf('free').every(g => g.priceRub === 0));
    assert.equal(shelf('new').length, 10);
  } finally { resetHub(); }
});
