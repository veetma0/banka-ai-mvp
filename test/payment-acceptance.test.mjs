import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';
import { publicReply } from '../shared.mjs';
import { renderChat } from '../public/chat.js';
import { purchaseOptions } from '../public/wallets.js';

const byId = new Map(games.map(game => [game.id, game]));
function renderRecommendation(reply, profile) {
  const element = new EventTarget();
  element.querySelector = () => element;
  const root = {innerHTML:'', querySelector: selector => ['[data-about-reply]', '#companion-answer-info'].includes(selector) ? element : null};
  renderChat({root, state:{history:[{role:'assistant',reply}], profile},
    getGame:id => byId.get(id), esc:value => String(value).replaceAll('&', '&amp;'),
    form:() => '', source:() => '', ic:() => ''});
  return root.innerHTML;
}

for (const [platform, profilePlatform, destination] of [
  ['ПК', 'PS5', 'steam'], ['Xbox', 'PC', 'xbox'], ['PlayStation', 'PC', 'playstation'],
]) {
  test(`из рекомендации для ${platform} открывается соответствующий кошелёк вопреки платформе профиля`, async () => {
    const profile = {platform:profilePlatform};
    const result = await answer({message:`Во что поиграть вдвоём на ${platform}?`,
      games:[byId.get('it-takes-two')], profile, allowAI:false});
    const reply = publicReply(result);
    assert.deepEqual(reply.gameIds, ['it-takes-two']);
    const html = renderRecommendation(reply, profile);
    const link = html.match(/<a [^>]+href="([^"]+)" data-handoff="it-takes-two"[^>]*>/);
    assert.ok(link, 'видимая ссылка на пополнение прямо в рекомендации');
    const url = new URL(link[1].replaceAll('&amp;', '&'));
    assert.equal(url.origin + url.pathname, 'https://bankapay.ru/catalog/' + destination);
    assert.equal(url.searchParams.get('utm_content'), 'it-takes-two');
    assert.match(link[0], /target="_blank" rel="noreferrer"/);
    const detail = html.match(/href="#game\/it-takes-two\?platform=([^"]+)"/);
    assert.ok(detail, 'карточка игры сохраняет ту же платформу при переходе из чата');
    assert.equal(purchaseOptions(byId.get('it-takes-two'), decodeURIComponent(detail[1])).wallet.id, destination);
    assert.match(html, /Демо −/);
  });
}

test('бесплатная игра ведёт в магазин, неизвестная цена, предрелиз и издание для владельцев обходятся без оплаты', () => {
  for (const [id, platform, expected] of [
    ['warframe','PC','Открыть в Steam'], ['apex-legends','PS5','Открыть в PlayStation Store'],
    ['gta-vi','Xbox Series','Цена не подтверждена'], ['persona-4-revival','PC','Скоро выйдет'],
    ['left-4-dead-2','Xbox','Об игре'],
  ]) {
    const reply = {type:'recommendations', text:'Игры', recommendations:[{id}], platform};
    const html = renderRecommendation(reply, {platform:'PC'});
    assert.ok(html.includes(expected), id);
    assert.doesNotMatch(html, /data-handoff=|bankapay\.ru\/catalog\//, id);
    assert.equal(purchaseOptions(byId.get(id), platform).wallet, undefined, id);
  }
});

test('сохранённая ранее рекомендация без платформы использует платформу профиля', () => {
  const reply = {type:'recommendations', text:'Игры', recommendations:[{id:'it-takes-two'}]};
  assert.match(renderRecommendation(reply,{platform:'Switch'}), /bankapay\.ru\/catalog\/nintendo\?/);
});
