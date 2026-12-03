import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionEntry, collectionGames, collectionMarkup, collectionUrl, shareLink } from '../public/collections.js';
import { games } from '../catalog.mjs';

const getGame = id => games.find(game => game.id === id);

test('публичная подборка пересылает только стабильные ID известных игр и сохраняет их порядок', () => {
  const selected = collectionGames('portal-2,hades,it-takes-two', getGame);
  const url = new URL(collectionUrl(selected));
  assert.equal(url.protocol, 'https:');
  assert.equal(url.pathname, '/picks/portal-2,hades,it-takes-two');
  assert.equal(url.search, '');
  assert.equal(url.hash, '');
  const entry = collectionEntry(url.pathname, getGame);
  assert.equal(entry, '/#picks/portal-2,hades,it-takes-two');
  assert.deepEqual(collectionGames(entry.slice('/#picks/'.length), getGame), selected);
  assert.equal(collectionEntry('/picks/hades,removed-title,hades', getGame), '/#picks/hades');
  assert.equal(collectionEntry('/picks', getGame), '/#picks/');
  assert.equal(collectionEntry('/picks/not%2520a%2520game', getGame), '/#picks/');
  assert.equal(collectionEntry('/catalog', getGame), null);
  assert.deepEqual(collectionGames('hades,removed-title,hades', getGame), [getGame('hades')]);
  assert.equal(collectionUrl([]), '');
});

test('неизвестная или повреждённая ссылка получает понятный выход в каталог', () => {
  for (const bad of [null,'','fake','hades,,portal-2','hades&query=private','#chat','/profile', 'hades,'.repeat(50),'<b>','portal-2,hades,it-takes-two,terraria']) {
    const items = collectionGames(bad, getGame);
    assert.deepEqual(items, []);
    assert.match(collectionMarkup(items, () => assert.fail('Unexpected card')), /Подборка недоступна/);
  }
  const html = collectionMarkup([getGame('hades')], game => '<article>' + game.title + '</article>');
  assert.match(html, /<article>Hades<\/article>/);
  assert.match(html, /Подобрать свои игры/);
});

test('системное меню и копирование подтверждаются отдельно, отмена сохраняет буфер получателя', async () => {
  const url = collectionUrl([getGame('hades')]);
  const device = {share: async data => assert.deepEqual(data, {title:'Подборка игр · BANKA AI',url})};
  assert.equal(await shareLink(url, device), 'shared');
  const copied = [];
  device.clipboard = {writeText: async value => copied.push(value)};
  device.share = async () => { throw new DOMException('Cancel', 'AbortError'); };
  assert.equal(await shareLink(url, device), 'cancelled');
  assert.deepEqual(copied, []);
  device.share = async () => { throw new DOMException('Blocked', 'NotAllowedError'); };
  assert.equal(await shareLink(url, device), 'copied');
  assert.deepEqual(copied, [url]);
  assert.equal(await shareLink(url, {}), 'manual');
  const denied = {clipboard: {writeText: async () => { throw new Error('Permission denied'); }}};
  assert.equal(await shareLink(url, denied), 'manual');
});
