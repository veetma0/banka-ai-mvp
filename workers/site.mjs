import { serveSiteAsset } from './assets.mjs';
import { games } from '../catalog.mjs';
import { collectionPreview } from '../collection-preview.mjs';
import { answer } from '../engine.mjs';
import { AI_MAX_INPUT, AI_MAX_OUTPUT, modelSettings } from '../model-config.mjs';
import {
  demoGames,
  defaultProfile,
  ApiError,
  fail,
  clientEvent,
  replyEvents,
  chatInput,
  historyForModel,
  repeatedExchange,
  migrateStoredSpace,
  persistSpaceMigration,
  editProfile,
  userInfo,
  publicReply,
  appendExchange,
} from '../shared.mjs';

const gamesById = new Map(games.map((game) => [game.id, game]));
const sessionAge = 30 * 86400;
const encoder = new TextEncoder();
const epoch = () => Math.floor(Date.now() / 1000);
const today = () => new Date().toISOString().slice(0, 10);
const eventSQL =
  'INSERT INTO events(day,visitor,type,game) VALUES(?,?,?,?) ON CONFLICT(day,visitor,type,game) DO UPDATE SET n=n+1';
const statement = (db, sql, ...values) => db.prepare(sql).bind(...values);
const event = (db, id, type, game = '') => statement(db, eventSQL, today(), id, type, game);
const routes = new Map([
  ['/api/bootstrap', ['GET']],
  ['/api/login', ['POST']],
  ['/api/logout', ['POST']],
  ['/api/profile', ['PATCH']],
  ['/api/favorites', ['PUT']],
  ['/api/events', ['POST']],
  ['/api/chat', ['POST', 'DELETE']],
]);

function config(env) {
  function setting(name, fallback) {
    const value = Number(env[name] ?? fallback);
    if (!Number.isFinite(value) || value < 0) throw new Error('Invalid runtime limit');
    return value;
  }
  return {
    apiKey: env.COMETAPI_KEY || '',
    ...modelSettings(env),
    dailyUsd: setting('AI_DAILY_USD', 1),
    userDaily: setting('AI_USER_DAILY_LIMIT', 12),
    ipDaily: setting('AI_IP_DAILY_LIMIT', 40),
  };
}

function hex(buffer) {
  return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
async function digest(text) {
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}
async function ipKey(db, request) {
  // D1 initializes one secret per deployment. Neither headers nor raw IPs enter analytics.
  const keyName = 'ip_hmac';
  let row = await statement(db, 'SELECT value FROM config WHERE name=?', keyName).first();
  if (!row) {
    await statement(db, 'INSERT OR IGNORE INTO config VALUES(?, lower(hex(randomblob(32))))', keyName).run();
    row = await statement(db, 'SELECT value FROM config WHERE name=?', keyName).first();
  }
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(row.value),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const ip = request.headers.get('CF-Connecting-IP') || '';
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(today() + '/' + ip)));
}

function cookie(headers) {
  const token = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  headers.set(
    'Set-Cookie',
    'banka_session=' +
      token +
      '; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=' +
      sessionAge,
  );
  return digest(token);
}
async function getSession(db, request, headers) {
  const match = /(?:^|;\s*)banka_session=([\w-]{43})(?:;|$)/.exec(request.headers.get('Cookie') || '');
  if (match) {
    const current = await statement(
      db,
      'SELECT id,demo,seen FROM visitors WHERE token=? AND seen>?',
      await digest(match[1]),
      epoch() - sessionAge,
    ).first();
    if (current) {
      if (epoch() - current.seen > 300)
        await statement(db, 'UPDATE visitors SET seen=? WHERE id=?', epoch(), current.id).run();
      return current;
    }
  }
  const session = { id: crypto.randomUUID(), demo: 0, isNew: true };
  await statement(
    db,
    'INSERT INTO visitors(id,token,seen) VALUES(?,?,?)',
    session.id,
    await cookie(headers),
    epoch(),
  ).run();
  return session;
}
async function readSpace(db, session) {
  const row = await statement(
    db,
    'SELECT profile,favorites,history,context FROM spaces WHERE visitor=? AND demo=?',
    session.id,
    session.demo,
  ).first();
  if (row) {
    const space = Object.fromEntries(Object.entries(row).map(([field, value]) => [field, JSON.parse(value)]));
    if (migrateStoredSpace(space)) {
      await statement(db,persistSpaceMigration,JSON.stringify(space.profile),JSON.stringify(space.context),session.id,session.demo,row.profile,row.context).run();
    }
    return space;
  }
  const profile = defaultProfile();
  const favorites = session.demo ? demoGames.filter((id) => gamesById.has(id)) : [];
  await statement(
    db,
    'INSERT OR IGNORE INTO spaces(visitor,demo,profile,favorites) VALUES(?,?,?,?)',
    session.id,
    session.demo,
    JSON.stringify(profile),
    JSON.stringify(favorites),
  ).run();
  return readSpace(db, session);
}
async function bootstrap(db, session, cfg) {
  const { profile, favorites, history } = await readSpace(db, session);
  const used = await statement(
    db,
    'SELECT count(*) AS n FROM calls WHERE day=? AND visitor=?',
    today(),
    session.id,
  ).first();
  return {
    games,
    profile,
    favorites,
    history,
    user: userInfo(session.demo),
    limits: {
      daily: cfg.userDaily,
      remaining: Math.max(0, cfg.userDaily - used.n),
      aiConfigured: Boolean(cfg.apiKey),
    },
  };
}
async function throttle(db, bucket, max) {
  const row = await statement(
    db,
    'INSERT INTO rate_windows(bucket,minute,n) VALUES(?,?,1) ON CONFLICT(bucket,minute) DO UPDATE SET n=n+1 WHERE n<? RETURNING n',
    bucket,
    Math.floor(epoch() / 60),
    max,
  ).first();
  if (!row) fail(429, 'Слишком много запросов. Попробуйте через минуту.');
}
async function reserve(db, session, ip, cfg) {
  if (!cfg.apiKey) return { reason: 'no_key' };
  const id = crypto.randomUUID();
  const day = today();
  const micros = Math.ceil(AI_MAX_INPUT * cfg.inputRate + AI_MAX_OUTPUT * cfg.outputRate);
  // One SQLite write makes all three checks and the reservation indivisible across isolates.
  const sql = `INSERT INTO calls(id,day,visitor,ip,micros,status)
    SELECT ?,?,?,?,?,'reserved' FROM (SELECT coalesce(sum(micros),0) AS spent,
      count(CASE WHEN visitor=? THEN 1 END) AS personal, count(CASE WHEN ip=? THEN 1 END) AS network
      FROM calls WHERE day=?)
    WHERE spent+?<=? AND personal<? AND network<? RETURNING id`;
  const booked = await statement(
    db,
    sql,
    id,
    day,
    session.id,
    ip,
    micros,
    session.id,
    ip,
    day,
    micros,
    Math.floor(cfg.dailyUsd * 1000000),
    cfg.userDaily,
    cfg.ipDaily,
  ).first();
  if (booked) return { id };
  const sums = await statement(
    db,
    'SELECT coalesce(sum(micros),0) AS spent FROM calls WHERE day=?',
    day,
  ).first();
  return {
    reason: sums.spent + micros > Math.floor(cfg.dailyUsd * 1000000) ? 'daily_budget' : 'daily_limit',
  };
}
function settlement(db, id, result, cfg) {
  if (!id) return [];
  if (result?.attempted === false) return [statement(db, 'DELETE FROM calls WHERE id=?', id)];
  const { input, output } = result?.usage || {};
  if (Number.isSafeInteger(input) && input > 0 && Number.isSafeInteger(output) && output >= 0) {
    return [
      statement(
        db,
        'UPDATE calls SET micros=?, input=?, output=?, status=? WHERE id=?',
        Math.ceil(input * cfg.inputRate + output * cfg.outputRate),
        input,
        output,
        result.mode === 'ai' ? 'reported' : 'fallback_with_usage',
        id,
      ),
    ];
  }
  return [statement(db, "UPDATE calls SET status='unconfirmed' WHERE id=?", id)];
}
function validateGame(id) {
  if (!gamesById.has(id)) fail(400, 'Этой игры нет в каталоге.');
}
async function body(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || ''))
    fail(415, 'Ожидается JSON.');
  if (Number(request.headers.get('content-length')) > 16384) fail(413, 'Запрос слишком длинный.');
  const reader = request.body?.getReader();
  if (!reader) fail(400, 'Введите данные.');
  let size = 0;
  let text = '';
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel();
      fail(413, 'Запрос слишком длинный.');
    }
    text += decoder.decode(value, { stream: true });
  }
  let parsed;
  try {
    parsed = JSON.parse(text + decoder.decode());
  } catch {
    fail(400, 'Не удалось прочитать JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail(400, 'Ожидается объект JSON.');
  return parsed;
}

async function chat(db, session, raw, ip, cfg) {
  const input = chatInput(raw,validateGame);
  const {message, filters} = input;
  // The token guards writes even after a crashed invocation's lease expires.
  const lease = crypto.randomUUID();
  const acquired = await statement(
    db,
    'UPDATE spaces SET lock_key=?,lock_until=? WHERE visitor=? AND demo=? AND lock_until<=? RETURNING history,context,profile',
    lease,
    epoch() + 120,
    session.id,
    session.demo,
    epoch(),
  ).first();
  if (!acquired) fail(409, 'Помощник ещё отвечает на предыдущий вопрос.');
  const unlock = statement(
    db,
    'UPDATE spaces SET lock_key=NULL,lock_until=0 WHERE visitor=? AND demo=? AND lock_key=?',
    session.id,
    session.demo,
    lease,
  );
  let booking = {};
  let result;
  try {
    const previous = JSON.parse(acquired.history);
    const replay = repeatedExchange(previous,input);
    if (replay) {
      await unlock.run();
      return replay;
    }
    await throttle(db, 'chat/' + session.id, 8);
    await throttle(db, 'chat-network/' + ip, 60);
    await event(db, session.id, 'request', input.gameId || '').run();
    if (input.mode !== 'verified') booking = await reserve(db, session, ip, cfg);
    result = await answer({
      message,
      gameId: input.gameId,
      mode: input.mode,
      filters,
      profile: JSON.parse(acquired.profile),
      games,
      history: historyForModel(previous),
      context: JSON.parse(acquired.context),
      allowAI: Boolean(booking.id),
      apiKey: cfg.apiKey,
      model: cfg.model,
    });
    const reply = publicReply(result, booking.reason);
    const history = appendExchange(previous, message, reply, input);
    const events = replyEvents(reply, gamesById).map(([type, game]) => event(db, session.id, type, game));
    const [update] = await db.batch([
      statement(
        db,
        'UPDATE spaces SET history=?,context=?,lock_key=NULL,lock_until=0 WHERE visitor=? AND demo=? AND lock_key=?',
        JSON.stringify(history),
        JSON.stringify(result.context || {}),
        session.id,
        session.demo,
        lease,
      ),
      ...settlement(db, booking.id, result, cfg),
      ...events,
    ]);
    if (update.meta.changes !== 1) fail(409, 'История изменилась. Откройте диалог ещё раз.');
    return { reply, history };
  } catch (error) {
    await db.batch([unlock, ...settlement(db, booking.id, result, cfg)]);
    throw error;
  }
}

async function api(request, env, pathname, headers, ctx) {
  const db = env.DB;
  const cfg = config(env);
  if (['/healthz', '/api/health', '/api/status'].includes(pathname)) {
    if (!['GET', 'HEAD'].includes(request.method)) fail(405, 'Метод не поддерживается.');
    await db.prepare('SELECT 1 FROM visitors LIMIT 1').first();
    return { ok: true, aiConfigured: Boolean(cfg.apiKey), model: cfg.model, storage: 'd1' };
  }
  if (pathname === '/api/games' && request.method === 'GET') return { games };
  const methods = routes.get(pathname);
  if (!methods) fail(404, 'Такого метода API нет.');
  if (!methods.includes(request.method)) fail(405, 'Метод не поддерживается.');
  if (request.method !== 'GET') {
    const origin = request.headers.get('origin');
    if (
      request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin && origin !== new URL(request.url).origin)
    )
      fail(403, 'Этот запрос нужно отправлять из приложения.');
  }
  const ip = await ipKey(db, request);
  await throttle(db, 'api/' + ip, 240);
  const session = await getSession(db, request, headers);
  if (pathname === '/api/bootstrap') {
    const visit = event(db, session.id, 'visit');
    if (session.isNew) await db.batch([event(db, session.id, 'first_visit'), visit]);
    else await visit.run();
    if (ctx?.waitUntil && Math.random() < 0.01) ctx.waitUntil(cleanup(db));
    return bootstrap(db, session, cfg);
  }
  if (pathname === '/api/login' || pathname === '/api/logout') {
    const demo = Number(pathname === '/api/login');
    if (demo) {
      await throttle(db, 'login/' + ip, 30);
      const credentials = await body(request);
      if (credentials.username !== 'admin' || credentials.password !== 'admin')
        fail(401, 'Проверьте демологин и пароль.');
    }
    await statement(
      db,
      'UPDATE visitors SET demo=?,token=?,seen=? WHERE id=?',
      demo,
      await cookie(headers),
      epoch(),
      session.id,
    ).run();
    session.demo = demo;
    if (demo) await event(db, session.id, 'demo_login').run();
    return bootstrap(db, session, cfg);
  }
  await readSpace(db, session);
  if (pathname === '/api/chat' && request.method === 'DELETE') {
    const row = await statement(
      db,
      "UPDATE spaces SET history='[]',context='{}',lock_key=NULL,lock_until=0 WHERE visitor=? AND demo=? AND lock_until<=? RETURNING visitor",
      session.id,
      session.demo,
      epoch(),
    ).first();
    if (!row) fail(409, 'Дождитесь ответа помощника.');
    return { history: [] };
  }
  const input = await body(request);
  if (pathname === '/api/chat') return chat(db, session, input, ip, cfg);
  if (pathname === '/api/profile') {
    const changes = editProfile({}, input);
    if (changes.playing) validateGame(changes.playing);
    const fields = Object.keys(changes);
    const sql =
      'UPDATE spaces SET profile=' +
      (fields.length ? 'json_set(profile,' + fields.map(() => '?,json(?)').join(',') + ')' : 'profile') +
      ' WHERE visitor=? AND demo=? RETURNING profile';
    const values = fields.flatMap((key) => ['$.' + key, JSON.stringify(changes[key])]);
    const [updated] = await db.batch([
      statement(db, sql, ...values, session.id, session.demo),
      event(db, session.id, 'profile_saved'),
    ]);
    return { profile: JSON.parse(updated.results[0].profile) };
  }
  if (pathname === '/api/favorites') {
    const { gameId: id, saved } = input;
    validateGame(id);
    if (typeof saved !== 'boolean') fail(400, 'Укажите, сохранить или удалить игру.');
    const location = '(SELECT fullkey FROM json_each(spaces.favorites) WHERE value=? LIMIT 1)';
    const sql = saved
      ? "UPDATE spaces SET favorites=json_insert(favorites,'$[#]',?) WHERE visitor=? AND demo=? AND " +
        location +
        ' IS NULL'
      : 'UPDATE spaces SET favorites=json_remove(favorites,' +
        location +
        ') WHERE visitor=? AND demo=? AND ' +
        location +
        ' IS NOT NULL';
    const record =
      'INSERT INTO events(day,visitor,type,game) SELECT ?,?,?,? WHERE changes()=1 ON CONFLICT(day,visitor,type,game) DO UPDATE SET n=n+1';
    const records = await db.batch([
      statement(db, sql, id, session.id, session.demo, id),
      statement(db, record, today(), session.id, saved ? 'favorite_add' : 'favorite_remove', id),
      statement(db, 'SELECT favorites FROM spaces WHERE visitor=? AND demo=?', session.id, session.demo),
    ]);
    return { favorites: JSON.parse(records[2].results[0].favorites) };
  }
  const clientAction = clientEvent(input, validateGame);
  await event(db, session.id, clientAction.type, clientAction.gameId).run();
  return { ok: true };
}
async function cleanup(db) {
  await db.batch([
    statement(db, 'DELETE FROM rate_windows WHERE minute<?', Math.floor(epoch() / 60) - 2),
    statement(db, 'DELETE FROM visitors WHERE seen<?', epoch() - sessionAge),
    db.prepare("DELETE FROM calls WHERE day<date('now','-90 days')"),
    db.prepare("DELETE FROM events WHERE day<date('now','-90 days')"),
  ]);
}

export default {
  async fetch(request, env, ctx) {
    const pathname = new URL(request.url).pathname;
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    });
    try {
      if (!pathname.startsWith('/api/') && pathname !== '/healthz') {
        if (!['GET', 'HEAD'].includes(request.method)) fail(405, 'Метод не поддерживается.');
        if (pathname === '/picks' || pathname.startsWith('/picks/')) {
          const shell = await serveSiteAsset(new Request(new URL('/index.html', request.url)), env);
          if (!shell.ok) return shell;
          const preview = collectionPreview(await shell.text(), pathname.slice('/picks/'.length), gamesById);
          headers.set('Content-Type', 'text/html; charset=utf-8');
          headers.set('Cache-Control', 'public, max-age=300');
          return new Response(request.method === 'HEAD' ? null : preview.html, {status:preview.status, headers});
        }
        // Filled at build time for runtimes without a static asset binding.
        return await serveSiteAsset(request, env);
      }
      const result = await api(request, env, pathname, headers, ctx);
      return new Response(request.method === 'HEAD' ? null : JSON.stringify(result), { headers });
    } catch (error) {
      const known = error instanceof ApiError;
      if (!known) console.error('[BANKA] Request failed', error?.name || 'Error');
      if (known && error.status === 429) headers.set('Retry-After', '60');
      return new Response(
        JSON.stringify({
          error: known ? error.message : 'Не удалось обработать запрос. Попробуйте ещё раз.',
        }),
        { status: known ? error.status : 500, headers },
      );
    }
  },
};
