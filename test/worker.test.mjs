import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import worker from '../workers/site.mjs';

// Exercise the hosted SQL directly against SQLite, without a Cloudflare account.
async function fixture(env = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  sqlite.exec(await readFile(new URL('../drizzle/0000_banka.sql', import.meta.url), 'utf8'));
  function prepared(sql, bindings = []) {
    const statement = sqlite.prepare(sql);
    return {
      bind: (...values) => prepared(sql, values),
      first: () => statement.get(...bindings) || null,
      run: () => {
        const results = statement.all(...bindings);
        const { n } = sqlite.prepare('SELECT changes() AS n').get();
        return { results, meta: { changes: n } };
      },
    };
  }
  const DB = {
    prepare: prepared,
    batch: async (statements) => {
      sqlite.exec('BEGIN');
      try {
        const records = statements.map((s) => s.run());
        sqlite.exec('COMMIT');
        return records;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  function client() {
    let cookie = '';
    return async (path, method = 'GET', data) => {
      const headers = { origin: 'https://demo.example', 'cf-connecting-ip': '127.0.0.1', cookie };
      if (data) headers['content-type'] = 'application/json';
      const response = await worker.fetch(
        new Request('https://demo.example' + path, {
          method,
          headers,
          body: data ? JSON.stringify(data) : undefined,
        }),
        { DB, ...env },
      );
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
      return { status: response.status, body: await response.json() };
    };
  }
  return { sqlite, client };
}

test('D1 session persists preferences, demo shelf, chat history and payment events', async (t) => {
  const { client, sqlite } = await fixture();
  t.after(() => sqlite.close());
  const call = client();
  const bootstrap = await call('/api/bootstrap');
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.body.user.isDemo, false);
  const login = await call('/api/login', 'POST', { username: 'admin', password: 'admin' });
  assert.equal(login.status, 200);
  assert.equal(login.body.favorites.length, 7);
  assert.equal(
    (await call('/api/profile', 'PATCH', { platform: 'PC', budget: 1500 })).body.profile.budget,
    1500,
  );
  assert.equal((await call('/api/profile', 'PATCH', { budget: null })).body.profile.budget, null);
  assert.ok(
    !(await call('/api/favorites', 'PUT', { gameId: 'hades', saved: false })).body.favorites.includes(
      'hades',
    ),
  );
  await call('/api/favorites', 'PUT', { gameId: 'hades', saved: true });
  await call('/api/favorites', 'PUT', { gameId: 'hades', saved: true });
  assert.equal(sqlite.prepare("SELECT sum(n) AS n FROM events WHERE type='favorite_add'").get().n, 1);
  const chat = await call('/api/chat', 'POST', { message: 'Во что поиграть с другом?' });
  assert.equal(chat.status, 200);
  assert.ok(chat.body.reply.gameIds.length > 0);
  const more = await call('/api/chat', 'POST', { message: 'А до 1500 рублей?' });
  assert.equal(more.body.history.length, 4);
  const again = await call('/api/bootstrap');
  assert.equal(again.body.history.length, 4);
  assert.equal(again.body.profile.platform, 'PC');
  const other = await client()('/api/bootstrap');
  assert.equal(other.body.history.length, 0);
  assert.equal(other.body.user.isDemo, false);
  assert.equal((await call('/api/events', 'POST', { type: 'pay_click', gameId: 'hades' })).status, 200);
  assert.equal(sqlite.prepare("SELECT sum(n) AS n FROM events WHERE type='pay_click'").get().n, 1);
  assert.equal((await call('/api/chat', 'DELETE')).body.history.length, 0);
  assert.equal((await call('/api/logout', 'POST')).body.favorites.length, 0);
});

test('D1 records first visits once and accepts only event names for onboarding, return and sharing', async t => {
  const {client, sqlite} = await fixture();
  t.after(() => sqlite.close());
  const call = client();
  await call('/api/bootstrap');
  await call('/api/bootstrap');
  await call('/api/login','POST',{username:'admin',password:'admin'});
  await call('/api/bootstrap');
  for (const type of ['welcome_view','welcome_start','welcome_dismiss','resume_view','resume_click','collection_share','collection_open']) {
    assert.equal((await call('/api/events','POST',{type})).status,200);
  }
  assert.equal((await call('/api/events','POST',{type:'collection_share',gameId:'hades'})).status,400);
  assert.equal((await call('/api/events','POST',{type:'first_visit'})).status,400);
  assert.equal(sqlite.prepare("SELECT n FROM events WHERE type='first_visit'").get().n,1);
  assert.equal(sqlite.prepare("SELECT n FROM events WHERE type='visit'").get().n,3);
  assert.deepEqual({...sqlite.prepare("SELECT game,n FROM events WHERE type='collection_share'").get()},{game:'',n:1});
  const guide = await call('/api/chat','POST',{message:'Как победить Маргита в Elden Ring?'});
  assert.equal(guide.status,200);
  assert.equal(sqlite.prepare("SELECT game FROM events WHERE type='guide_topic'").get().game,'elden-ring');
});

test('avatar survives preference edits and account switches, stays private and can be removed', async (t) => {
  const { client, sqlite } = await fixture();
  t.after(() => sqlite.close());
  const call = client();
  const avatar = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AH//Z';
  assert.equal((await call('/api/profile', 'PATCH', { avatar })).body.profile.avatar, avatar);
  assert.equal((await call('/api/profile', 'PATCH', { platform: 'PC' })).body.profile.avatar, avatar);
  for (const invalid of ['https://other.invalid/image.jpg', 'data:image/jpeg;base64,/9j/AA==', avatar + 'A'.repeat(12000)]) {
    assert.equal((await call('/api/profile', 'PATCH', { avatar: invalid })).status, 400);
  }
  assert.equal((await call('/api/bootstrap')).body.profile.avatar, avatar);
  assert.equal((await client()('/api/bootstrap')).body.profile.avatar, '');
  assert.equal((await call('/api/login', 'POST', { username:'admin', password:'admin' })).body.profile.avatar, '');
  assert.equal((await call('/api/logout', 'POST')).body.profile.avatar, avatar);
  assert.equal((await call('/api/profile', 'PATCH', { avatar: '' })).body.profile.avatar, '');
});

test('D1 never reserves model calls beyond the daily budget', async (t) => {
  const { client, sqlite } = await fixture({
    COMETAPI_KEY: 'local-test-placeholder',
    COMETAPI_MODEL: 'gpt-4o-mini',
    AI_DAILY_USD: '0.001380',
  });
  t.after(() => sqlite.close());
  const front = client(),
    other = client();
  await Promise.all([front('/api/bootstrap'), other('/api/bootstrap')]);
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('unavailable', { status: 503 });
  t.after(() => {
    globalThis.fetch = original;
  });
  const replies = await Promise.all(
    [front, other].map((send) => send('/api/chat', 'POST', { message: 'Подбери кооператив на выходные' })),
  );
  assert.deepEqual(
    replies.map((r) => r.status),
    [200, 200],
  );
  assert.ok(replies.some((r) => r.body.reply.fallbackReason === 'daily_budget'));
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM calls').get().n, 1);
  assert.equal(sqlite.prepare('SELECT sum(micros) AS n FROM calls').get().n, 1380);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM spaces WHERE lock_key IS NOT NULL').get().n, 0);
});

test('D1 clears a legacy conversation filter and replays a completed request once', async t => {
  const {client, sqlite} = await fixture();
  t.after(() => sqlite.close());
  const call = client();
  await call('/api/profile','PATCH',{platform:'PC',hardware:'legacy'});
  sqlite.prepare("UPDATE spaces SET context=json_set(context,'$.criteria.platform','Android')").run();
  const boot = await call('/api/bootstrap');
  assert.equal(boot.body.profile.platform,'PC');
  assert.equal(JSON.parse(sqlite.prepare('SELECT context FROM spaces').get().context).criteria.platform,null);
  sqlite.prepare("UPDATE spaces SET profile=json_set(profile,'$.platform','iOS')").run();
  assert.equal((await call('/api/bootstrap')).body.profile.platform,'');
  assert.equal((await call('/api/profile','PATCH',{platform:'Android'})).body.profile.hardware,'legacy');
  const input = {message:'Посоветуй игру для дво\u200bих',requestId:'retry-d1-123'};
  const first = await call('/api/chat','POST',input);
  assert.equal(first.status,200);
  assert.equal(first.body.history[0].text,'Посоветуй игру для двоих');
  assert.deepEqual(await call('/api/chat','POST',input),first);
  assert.equal((await call('/api/chat','POST',{...input,message:'Другой запрос'})).status,409);
  assert.equal(sqlite.prepare("SELECT sum(n) AS n FROM events WHERE type='request'").get().n,1);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM spaces WHERE lock_key IS NOT NULL').get().n,0);
});

test('chat API persists model replies for uncatalogued games and a visible fallback when the model fails', async t => {
  const {client, sqlite} = await fixture({COMETAPI_KEY:'test-only', AI_DAILY_USD:'1'});
  t.after(() => sqlite.close());
  const call = client();
  await call('/api/bootstrap');
  const original = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (_url, request) => {
    requests.push(JSON.parse(JSON.parse(request.body).messages[1].content));
    if (requests.length === 3) return new Response(null, {status:503});
    const content = JSON.stringify({intent:'answer', gameTitle:'Tunic', text:requests.length === 1 ? 'Ищи меч в Восточном лесу.' : 'Иди к Могиле героя.'});
    return Response.json({choices:[{message:{content},finish_reason:'stop'}],usage:{prompt_tokens:120,completion_tokens:20}});
  };
  t.after(() => { globalThis.fetch = original; });
  const first = await call('/api/chat','POST',{message:'Где найти меч в Tunic?',requestId:'tunic-test-001'});
  assert.equal(first.status,200);
  assert.equal(first.body.reply.kind,'ai');
  assert.equal(first.body.history[0].requestId,'tunic-test-001');
  const next = await call('/api/chat','POST',{message:'Куда идти дальше?',requestId:'tunic-test-002'});
  assert.equal(next.body.reply.kind,'ai');
  assert.equal(requests[1].conversationGame,'Tunic');
  assert.ok(requests[1].previous.includes('assistant: Ищи меч в Восточном лесу.'));
  const fallback = await call('/api/chat','POST',{message:'Как победить Маргита в Elden Ring?',requestId:'tunic-test-003'});
  assert.equal(fallback.status,200);
  assert.equal(fallback.body.history.length,6);
  assert.ok(fallback.body.reply.text.trim());
  assert.equal(fallback.body.reply.kind,'verified');
  assert.equal(fallback.body.reply.fallbackReason,'provider_error');
  assert.equal(requests.length,3);
});
