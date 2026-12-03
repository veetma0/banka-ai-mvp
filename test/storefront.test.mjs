import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { freeGameStore, gameWallets, paymentNote, preferredWallet, walletUrl } from '../public/wallets.js';
import { shelfContents, hubState, resetHub } from '../public/hub.js';
import { renderChat } from '../public/chat.js';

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

test('каждое издание ведёт к доступному действию для каждой указанной платформы', () => {
  const stores = {
    steam:'store.steampowered.com', playstation:'www.playstation.com', psStore:'store.playstation.com',
    xbox:'www.xbox.com', nintendo:'www.nintendo.com', ea:'help.ea.com', warframe:'www.warframe.com'
  };
  const steamIds = new Set();
  for (const g of games) {
    if (g.steamAppId) {
      assert.equal(new URL(g.storeUrl).pathname,'/app/' + g.steamAppId + '/',g.id);
      assert(!steamIds.has(g.steamAppId),g.id);
      steamIds.add(g.steamAppId);
    }
    const wallets = gameWallets(g);
    for (const platform of g.platforms) {
      const store = freeGameStore(g,platform);
      if (g.status === 'upcoming') {
        assert.deepEqual(wallets,[],g.id);
        assert.equal(store,null,g.id);
        continue;
      }
      if (g.priceRub === 0) {
        assert.deepEqual(wallets,[],g.id);
        const host = new URL(store.url).hostname;
        const allowed = platform.startsWith('Xbox') ? [stores.xbox] :
          platform.startsWith('PS') ? [stores.playstation,stores.psStore] :
          platform.startsWith('Switch') ? [stores.nintendo,stores.warframe] :
          platform === 'macOS' && g.id === 'the-sims-4' ? [stores.ea] : [stores.steam];
        assert(allowed.includes(host),g.id + ' / ' + platform + ' → ' + host);
      } else {
        assert.equal(store,null,g.id);
        const wallet = preferredWallet(wallets,platform);
        assert.ok(wallet,g.id);
        const dest = new URL(walletUrl(wallet,g.id));
        assert.equal(dest.origin,'https://bankapay.ru');
        assert.equal(dest.searchParams.get('utm_content'),g.id);
      }
    }
  }
  const game = id => games.find(g => g.id === id);
  assert.deepEqual(gameWallets(game('left-4-dead-2')).map(w => w.id),['steam']);
  assert(game('left-4-dead-2').platforms.includes('Xbox Series'));
  assert.match(freeGameStore(game('rainbow-six-siege'),'Xbox Series').url,/9P4837D6TSFD$/);
  assert.match(paymentNote(game('portal-2'),{id:'nintendo'}),/Companion Collection/);
  assert.match(paymentNote(game('cyberpunk-2077'),{id:'nintendo'}),/Ultimate Edition/);
});

test('выданную подборку можно уточнить даже при наличии специальных подсказок', () => {
  const element = new EventTarget();
  element.querySelector = () => element;
  const root = {innerHTML:'',querySelector:() => element};
  for (const id of ['deep-rock-galactic','counter-strike-2']) {
    const reply = {type:'recommendations', text:'Готово', recommendations:[{id}],
      suggestions:['Важнее всего — стрельба','Другие варианты']};
    renderChat({root,state:{games,history:[{role:'assistant',reply}]},esc:String,ic:() => '',form:() => '',
      getGame:id => games.find(g => g.id === id),source:() => ''});
    assert.match(root.innerHTML,/data-suggest="Важнее всего — стрельба"/);
    assert.equal(root.innerHTML.split('data-suggest="Другие варианты"').length,2);
    assert.equal(root.innerHTML.includes('data-suggest="А подешевле?"'),id === 'deep-rock-galactic');
  }
});
