import test from 'node:test';
import assert from 'node:assert/strict';
import { installOfflineApi } from '../scripts/offline-api.mjs';
import { defaultProfile } from '../shared.mjs';

test('portable chat migrates both profiles and repeats a request without a second exchange', async t => {
  const space = platform => ({
    profile:{...defaultProfile(),platform}, favorites:['portal-2'], history:[], context:{criteria:{platform:'Android'}}
  });
  let saved = JSON.stringify({demo:false, guest:space('PC'), admin:space('iOS'), counts:{}});
  const overrides = {
    fetch:globalThis.fetch,
    document:{querySelector:() => ({})},
    location:new URL('https://demo.test/'),
    localStorage:{getItem:() => saved,setItem:(key,value) => { saved=value; }}
  };
  for (const [k,v] of Object.entries(overrides)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
    t.after(() => { if (original) Object.defineProperty(globalThis,k,original); else delete globalThis[k]; });
  }
  installOfflineApi({});
  const fixture = JSON.parse(saved);
  assert.equal(fixture.guest.profile.platform,'PC');
  assert.equal(fixture.guest.context.criteria.platform,null);
  assert.equal(fixture.admin.profile.platform,'');
  assert.deepEqual(fixture.admin.favorites,['portal-2']);
  const ask = data => fetch('/api/chat',{method:'POST',body:JSON.stringify(data)});
  const input = {message:'Посоветуй игру для дво\u200bих', requestId:'retry-portable-1'};
  const first = await (await ask(input)).json();
  assert.equal(first.reply.mode,'catalog');
  assert.equal(first.history[0].text,'Посоветуй игру для двоих');
  assert.deepEqual(await (await ask(input)).json(),first);
  assert.equal((await ask({...input,message:'Другой запрос'})).status,409);
  assert.equal(JSON.parse(saved).counts.request,1);
  const action = data => fetch('/api/events',{method:'POST',body:JSON.stringify(data)});
  assert.equal((await action({type:'collection_share'})).status,200);
  assert.equal((await action({type:'resume_click'})).status,200);
  assert.equal((await action({type:'collection_share',url:'https://demo.test/'})).status,400);
  assert.equal(JSON.parse(saved).counts.collection_share,1);
});
