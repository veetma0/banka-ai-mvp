import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { games } from '../catalog.mjs';
import { installOfflineApi } from '../scripts/offline-api.mjs';
import { chatRequestId, nearChatEnd, receivedChatHistory, renderChat } from '../public/chat.js';

function portable(t, saved = null) {
  const note = {};
  const overrides = {
    fetch:globalThis.fetch, document:{querySelector:() => note}, location:new URL('file:///demo.html'),
    localStorage:{ getItem:() => saved, setItem:(_, value) => { saved = value; } },
  };
  for (const [key, value] of Object.entries(overrides)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key]);
  }
  installOfflineApi({});
  return async (path, method, body) => {
    const response = await fetch('/api/' + path,{method,body:JSON.stringify(body)});
    assert.equal(response.status,200);
    return response.json();
  };
}

test('portable chat retries a lost reply once, retains the budget refinement and resets its context', async t => {
  const call = portable(t);
  const ask = (message, requestId = chatRequestId()) => call('chat','POST',{message, requestId});
  const first = await ask('Во что поиграть с другом на выходных?');
  assert.equal(receivedChatHistory(first).length,2);
  const insecureContext = {getRandomValues:webcrypto.getRandomValues.bind(webcrypto)};
  const id = chatRequestId(insecureContext);
  assert.match(id,/^[a-f0-9]{32}$/);
  const followup = 'А до 600 рублей?';
  const committed = await ask(followup,id);
  assert.equal(receivedChatHistory(committed,id).length,4);
  assert.throws(() => receivedChatHistory(committed,chatRequestId()), /неполный ответ/);
  for (const incomplete of [null, {}, {reply:committed.reply, history:[]}, {...committed,reply:{text:''}}]) {
    assert.throws(() => receivedChatHistory(incomplete), /повторить запрос/);
  }
  const retry = await ask(followup,id);
  assert.deepEqual(retry,committed);
  assert.equal(receivedChatHistory(retry).length,4);
  assert.match(retry.reply.text,/вдвоём/);
  assert.ok(retry.reply.gameIds.length);
  for (const id of retry.reply.gameIds) {
    const game = games.find(game => game.id === id);
    assert.ok(Number.isFinite(game.priceRub) && game.priceRub <= 600);
    assert.ok((game.players.coop || game.players.squadMax >= 2) && game.players.max >= 2);
  }
  const empty = await ask('Новый подбор. Кооператив для 200 человек на одном экране до 1 рубля');
  assert.deepEqual(empty.reply.gameIds,[]);
  assert.match(empty.reply.text,/200/);
  const guide = await ask('Как победить Маргита в Elden Ring?');
  assert.equal(guide.reply.activeGameId,'elden-ring');
  assert.ok(guide.reply.sources.length);
  const step = await ask('Давай по шагам');
  const next = await ask('А дальше?');
  assert.match(step.reply.text,/Шаг 1 из/);
  assert.match(next.reply.text,/Шаг 2 из/);
  await call('chat','DELETE');
  assert.deepEqual((await call('bootstrap')).history,[]);
  const restart = await ask('А подешевле?');
  assert.equal(restart.reply.type,'clarification');
  assert.equal(restart.reply.activeGameId,null);
  assert.equal(restart.history.length,2);
});

test('missing portable account data preserves the other account and broken JSON can be saved over', async t => {
  for (const [name, saved, favorites] of [
    ['broken JSON','{',[]],
    ['partial accounts',JSON.stringify({guest:{favorites:['portal-2'],history:null}}),['portal-2']],
  ]) await t.test(name, async t => {
    const call = portable(t,saved);
    const bootstrap = await call('bootstrap');
    assert.deepEqual(bootstrap.history,[]);
    assert.deepEqual(bootstrap.favorites,favorites);
    assert.equal((await call('status')).storage,'localStorage');
    assert.equal(receivedChatHistory(await call('chat','POST',{message:'Как победить Маргита в Elden Ring?'})).length,2);
  });
});

test('unavailable recommendation cards offer a catalog refresh and the provider timeout stays visible', () => {
  const root = {innerHTML:'',querySelector:() => null};
  const reply = {type:'recommendations',text:'Подборка',mode:'catalog',fallbackReason:'timeout',recommendations:[{id:'removed-game'}]};
  renderChat({root,state:{history:[{role:'user',text:'Что поиграть?'},{role:'assistant',reply}]},esc:String,ic:() => '',form:() => '',getGame:() => null});
  assert.match(root.innerHTML,/ИИ не успел ответить/);
  assert.match(root.innerHTML,/data-action="reload"/);
  assert.match(root.innerHTML,/data-action="retry-ai"/);
  assert.doesNotMatch(root.innerHTML,/class="companion-game"/);
});

test('compact recommendations retain actions and hide explanations until requested', () => {
  const root = {innerHTML:'',querySelector:() => null};
  const portal = games.find(game => game.id === 'portal-2');
  const reply = {kind:'catalog', type:'recommendations', text:'Подборка', recommendations:[{id:portal.id, reason:'Хорошо играть вдвоём'}]};
  const opts = {root, state:{history:[{role:'assistant',reply}],favorites:[portal.id]}, esc:String,
    ic:() => '', form:() => '', getGame:id => id === portal.id ? portal : null};
  renderChat({...opts, activity:'reply'});
  assert.match(root.innerHTML, /companion-response\s+is-entering/);
  assert.match(root.innerHTML, /Лучшее совпадение/);
  assert.match(root.innerHTML, /companion-cover[^>]*><img/);
  assert.match(root.innerHTML, /data-handoff="portal-2"/);
  assert.match(root.innerHTML, /aria-pressed="true" data-save="portal-2"/);
  assert.match(root.innerHTML, /<details class="companion-why" data-reason="0:portal-2"\s*>[\s\S]*Хорошо играть вдвоём/);
  renderChat(opts);
  assert.doesNotMatch(root.innerHTML, /is-entering/);
});

test('waiting animates only the submitted turn and provides a route back to the latest messages', () => {
  const root = {innerHTML:'',querySelector:() => null};
  renderChat({root, state:{history:[]}, pending:{message:'Что сыграть?'}, activity:'send', esc:String,
    ic:() => '', form:() => '', getGame:() => null});
  assert.match(root.innerHTML, /companion-mine is-entering/);
  assert.match(root.innerHTML, /Обдумываю твой вопрос/);
  assert.match(root.innerHTML, /data-action="chat-end" hidden/);
  assert.match(root.innerHTML, /companion-announcement" role="status"/);
});

test('reading older replies does not count as following the end of the chat', () => {
  const log = {scrollHeight:1200, clientHeight:450, scrollTop:200};
  assert.equal(nearChatEnd(log),false);
  assert.equal(nearChatEnd({...log,scrollTop:690}),true);
  assert.equal(nearChatEnd(null),true);
});
