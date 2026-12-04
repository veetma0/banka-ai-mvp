import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { games } from './catalog.mjs';
import { collectionPreview } from './collection-preview.mjs';
import { answer } from './engine.mjs';
import { AI_MAX_INPUT, AI_MAX_OUTPUT, MODEL_PRICES, modelSettings } from './model-config.mjs';
import { defaultProfile, demoGames, ApiError, fail, clientEvent, replyEvents, chatInput, historyForModel, repeatedExchange, migrateStoredSpace, persistSpaceMigration, editProfile, userInfo, publicReply, appendExchange } from './shared.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

function setting(name, fallback, min, max) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error('Проверьте настройку ' + name);
  return value;
}

const cfg = {
  apiKey: process.env.COMETAPI_KEY || '',
  ...modelSettings(process.env),
  dailyUsd: setting('AI_DAILY_USD', 1, 0, 100000),
  userDaily: setting('AI_USER_DAILY_LIMIT', 12, 0, 100000),
  ipDaily: setting('AI_IP_DAILY_LIMIT', 40, 0, 100000),
  proxy: process.env.TRUST_PROXY === '1',
  origin: process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : null,
};
const publicDir = path.join(root, 'public');
const dataDir = path.resolve(root, process.env.DATA_DIR || '.data');
const cookieName = 'banka_session';
const sessionAge = 30 * 24 * 3600;
const day = () => new Date().toISOString().slice(0, 10);
const clock = () => Math.floor(Date.now() / 1000);
const gamesById = new Map(games.map(game => [game.id, game]));


mkdirSync(dataDir, {recursive: true, mode: 0o700});
const db = new DatabaseSync(path.join(dataDir, 'banka.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS visitors (
    id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, demo INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS spaces (
    visitor TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
    demo INTEGER NOT NULL, profile TEXT NOT NULL, favorites TEXT NOT NULL,
    history TEXT NOT NULL DEFAULT '[]', context TEXT NOT NULL DEFAULT '{}',
    PRIMARY KEY (visitor, demo)
  );
  CREATE TABLE IF NOT EXISTS events (
    day TEXT NOT NULL, visitor TEXT NOT NULL, type TEXT NOT NULL, game TEXT NOT NULL,
    n INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (day, visitor, type, game)
  );
  CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY, day TEXT NOT NULL, visitor TEXT NOT NULL, ip TEXT NOT NULL,
    micros INTEGER NOT NULL, input INTEGER, output INTEGER, status TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS calls_day ON calls(day);
  CREATE TABLE IF NOT EXISTS config (name TEXT PRIMARY KEY, value TEXT NOT NULL);
`);
db.prepare('INSERT OR IGNORE INTO config VALUES (?, ?)').run('ip_hmac', randomBytes(32).toString('hex'));
const ipSalt = db.prepare('SELECT value FROM config WHERE name = ?').get('ip_hmac').value;

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function cleanup() {
  db.prepare('DELETE FROM visitors WHERE seen < ?').run(clock() - sessionAge);
  db.exec("DELETE FROM calls WHERE day < date('now', '-90 days'); DELETE FROM events WHERE day < date('now', '-90 days')");
}
cleanup();

const analytic = db.prepare(`INSERT INTO events(day,visitor,type,game) VALUES (?,?,?,?)
  ON CONFLICT(day,visitor,type,game) DO UPDATE SET n = n+1`);
function record(visitor, type, game = '') {
  analytic.run(day(), visitor, type, game);
}
function report() {
  return {
    events: db.prepare(`SELECT day,type AS event,SUM(n) AS total,COUNT(DISTINCT visitor) AS browsers
      FROM events GROUP BY day,type ORDER BY day DESC,type`).all(),
    games: db.prepare(`SELECT day,game,type AS event,SUM(n) AS total FROM events
      WHERE game<>'' GROUP BY day,game,type ORDER BY day DESC,total DESC`).all(),
    retention: db.prepare(readFileSync(path.join(root, 'scripts/retention-cohorts.sql'), 'utf8')).all(),
    provider: db.prepare(`SELECT day,status,COUNT(*) AS calls,SUM(input) AS inputTokens,SUM(output) AS outputTokens,
      ROUND(SUM(micros)/1000000.0,6) AS estimatedUsd FROM calls GROUP BY day,status ORDER BY day DESC`).all()
  };
}
const hash = text => createHash('sha256').update(text).digest('hex');
function visitorIp(req) {
  const forwarded = cfg.proxy && req.headers['x-forwarded-for'];
  const address = forwarded ? String(forwarded).split(',').at(-1).trim() : req.socket.remoteAddress || '';
  // Rotate IP pseudonyms each UTC day. Raw addresses are never stored.
  return createHmac('sha256', ipSalt).update(day() + '/' + address).digest('hex');
}
function newCookie(req, res) {
  const token = randomBytes(32).toString('base64url');
  const secure = req.socket.encrypted || cfg.origin?.startsWith('https:') ||
    (cfg.proxy && String(req.headers['x-forwarded-proto'] || '').split(',').at(-1).trim() === 'https');
  res.setHeader('Set-Cookie', cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + sessionAge + (secure ? '; Secure' : ''));
  return hash(token);
}
function getSession(req, res) {
  const match = /(?:^|;\s*)banka_session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '');
  const existing = match && db.prepare('SELECT id,demo,seen FROM visitors WHERE token=?').get(hash(match[1]));
  if (existing && existing.seen > clock() - sessionAge) {
    if (clock() - existing.seen > 300) db.prepare('UPDATE visitors SET seen=? WHERE id=?').run(clock(), existing.id);
    return existing;
  }
  const id = randomUUID();
  db.prepare('INSERT INTO visitors(id, token, seen) VALUES (?,?,?)').run(id, newCookie(req, res), clock());
  return {id, demo: 0, isNew: true};
}
function ensureSpace(session) {
  const initialFavorites = session.demo ? demoGames.filter(id => gamesById.has(id)) : [];
  db.prepare('INSERT OR IGNORE INTO spaces(visitor,demo,profile,favorites) VALUES (?,?,?,?)')
    .run(session.id, session.demo, JSON.stringify(defaultProfile()), JSON.stringify(initialFavorites));
  const row = db.prepare('SELECT profile,favorites,history,context FROM spaces WHERE visitor=? AND demo=?').get(session.id, session.demo);
  const space = Object.fromEntries(Object.entries(row).map(([field, value]) => [field, JSON.parse(value)]));
  if (migrateStoredSpace(space)) {
    db.prepare(persistSpaceMigration).run(JSON.stringify(space.profile),JSON.stringify(space.context),session.id,session.demo,row.profile,row.context);
  }
  return space;
}
function changeSpace(req, res, session, demo) {
  db.prepare('UPDATE visitors SET token=?, demo=?, seen=? WHERE id=?').run(newCookie(req,res), demo, clock(), session.id);
  return {...session, demo};
}

const micros = (input, output) => Math.ceil(input * cfg.inputRate + output * cfg.outputRate);
const reservation = micros(AI_MAX_INPUT, AI_MAX_OUTPUT);
const callTotals = db.prepare(`SELECT COALESCE(SUM(micros),0) AS spent,
  COUNT(CASE WHEN visitor=? THEN 1 END) AS personal, COUNT(CASE WHEN ip=? THEN 1 END) AS network
  FROM calls WHERE day=?`);
function reserve(visitor, ip) {
  if (!cfg.apiKey) return {reason:'no_key'};
  return transaction(() => {
    const now = day();
    const counts = callTotals.get(visitor, ip, now);
    if (counts.spent + reservation > Math.floor(cfg.dailyUsd * 1000000)) return {reason:'daily_budget'};
    if (counts.personal >= cfg.userDaily || counts.network >= cfg.ipDaily) return {reason:'daily_limit'};
    const id = randomUUID();
    db.prepare('INSERT INTO calls(id,day,visitor,ip,micros,status) VALUES (?,?,?,?,?,?)')
      .run(id, now, visitor, ip, reservation, 'reserved');
    return {id};
  });
}
function settle(id, result) {
  if (!id) return;
  if (result?.attempted === false) {
    db.prepare('DELETE FROM calls WHERE id=?').run(id);
    return;
  }
  const {input, output} = result?.usage || {};
  if (Number.isSafeInteger(input) && input > 0 && Number.isSafeInteger(output) && output >= 0) {
    db.prepare('UPDATE calls SET micros=?, input=?, output=?, status=? WHERE id=?')
      .run(micros(input, output), input, output, result.mode === 'ai' ? 'reported' : 'fallback_with_usage', id);
  } else {
    db.prepare("UPDATE calls SET status='unconfirmed' WHERE id=?").run(id);
  }
}
function bootstrap(session) {
  const {profile, favorites, history} = ensureSpace(session);
  const used = db.prepare('SELECT COUNT(*) AS n FROM calls WHERE day=? AND visitor=?').get(day(), session.id).n;
  return {games, profile, favorites, history,
    user: userInfo(session.demo),
    limits: {daily: cfg.userDaily, remaining: Math.max(0,cfg.userDaily-used), aiConfigured: Boolean(cfg.apiKey)}};
}
const rateWindows = new Map();
function throttle(key, max, window = 60) {
  const now = clock();
  let bucket = rateWindows.get(key);
  if (!bucket || bucket.until <= now) {
    bucket = {count:0, until:now+window};
    rateWindows.set(key,bucket);
  }
  if (++bucket.count > max) fail(429,'Слишком много запросов. Попробуйте через минуту.');
}
const pendingChats = new Set();
const cleanupInterval = setInterval(() => {
  for (const [k,v] of rateWindows) if (v.until <= clock()) rateWindows.delete(k);
  cleanup();
}, 300000);
cleanupInterval.unref();

function json(res, value, status=200) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
function validateOrigin(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') fail(403,'Этот запрос нужно отправлять из приложения.');
  const origin = req.headers.origin;
  if (!origin || origin === cfg.origin) return;
  let url;
  try { url = new URL(origin); } catch { fail(403,'Неверный источник запроса.'); }
  if (!['https:','http:'].includes(url.protocol) || url.host !== req.headers.host) fail(403,'Неверный источник запроса.');
}
async function body(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) fail(415,'Ожидается JSON.');
  let size = 0;
  const parts = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) fail(413,'Запрос слишком длинный.');
    parts.push(chunk);
  }
  let value;
  try { value = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { fail(400,'Не удалось прочитать JSON.'); }
  if (!value || Array.isArray(value) || typeof value !== 'object') fail(400,'Ожидается объект JSON.');
  return value;
}
function gameId(id) {
  if (!gamesById.has(id)) fail(400,'Этой игры нет в каталоге.');
  return id;
}

async function chat(req, res, session, ip) {
  const input = chatInput(await body(req),gameId);
  const {message, filters} = input;
  const space = ensureSpace(session);
  const replay = repeatedExchange(space.history,input);
  if (replay) return json(res,replay);
  const key = session.id + '/' + session.demo;
  if (pendingChats.has(key)) fail(409,'Помощник ещё отвечает на предыдущий вопрос.');
  throttle('chat/' + session.id, 8);
  throttle('chat-network/' + ip, 60);
  const booking = input.mode === 'verified' ? {} : pendingChats.size >= 8 ? {reason:'busy'} : reserve(session.id, ip);
  pendingChats.add(key);
  let result;
  try {
    record(session.id,'request',input.gameId || '');
    result = await answer({
      message, gameId: input.gameId, mode: input.mode, filters, profile:space.profile, games,
      history:historyForModel(space.history),
      context:space.context, allowAI:Boolean(booking.id), apiKey:cfg.apiKey, model:cfg.model
    });
  } finally {
    pendingChats.delete(key);
    settle(booking.id,result);
  }
  const reply = publicReply(result, booking.reason);
  const history = appendExchange(space.history, message, reply, input);
  transaction(() => {
    db.prepare('UPDATE spaces SET history=?,context=? WHERE visitor=? AND demo=?')
      .run(JSON.stringify(history), JSON.stringify(result.context || {}),session.id,session.demo);
    for (const [type, game] of replyEvents(reply, gamesById)) record(session.id, type, game);
  });
  return json(res,{reply,history});
}

const trialStatuses = new Set([
  'ai', 'catalog', 'unrelated', 'quota', 'not_configured', 'context_limit', 'invalid_response',
  'timeout', 'provider_limit', 'provider_error', 'catalog_unavailable', 'skipped_timeout',
  'skipped_budget', 'skipped_unavailable'
]);
const trialCases = new Set(['party-and-budget','contextual-refinement','specific-game-guide','unverified-patch',
  'cs2-similar-shooter','cs2-relative-price','coop-no-puzzles',
  'help-quest','help-boss','help-build','help-leveling','help-graphics','help-beginner','help-unverified']);
const checkNames = ['intent','modelReference','reference','grounded','follows','price','constraints','modelPrice','modelExclusion','game','exactGuide','source','abstains'];
const trialFiles = new Map([
  ['/api/model-trial', 'model-trial-report.json'],
  ['/api/model-trial/gemini-v4', 'model-trial-gemini-v4-report.json'],
  ['/api/model-trial/guides-v5', 'model-trial-guides-v5-report.json'],
]);
function metricsOnly(source, fields) {
  return Object.fromEntries(fields.map(key => [key, Number.isFinite(source[key]) && source[key] >= 0 ? source[key] : null]));
}
async function modelTrialSummary(filename) {
  let file;
  try {
    file = await open(path.join(dataDir,filename),'r');
    const info = await file.stat();
    if (!info.isFile() || info.size > 65536) return {available:false};
    const report = JSON.parse(await file.readFile('utf8'));
    if (!Array.isArray(report?.rows) || !report.rows.length || !Number.isFinite(Date.parse(report.startedAt))) return {available:false};
    const rates = ['inputUsdPerM','outputUsdPerM'];
    const rows = report.rows.filter(row => row && Object.hasOwn(MODEL_PRICES,row.id)).map(row => ({
      id:row.id,
      ...metricsOnly(row,['score','totalCases','usableCases','medianMs','inputTokens','outputTokens','estimatedUsd',...rates]),
      cases:Array.isArray(row.cases) ? row.cases.filter(c => trialCases.has(c?.id)).map(c => ({
        id:c.id,status:trialStatuses.has(c.status)?c.status:'unavailable',pass:c.pass===true,...metricsOnly(c,['latencyMs','httpStatus']),
        ...(c.checks ? {checks:Object.fromEntries(checkNames.filter(k => typeof c.checks[k] === 'boolean').map(k => [k,c.checks[k]]))} : {})
      })) : []
    }));
    if (!rows.length) return {available:false};
    const winner = report.selected;
    const selected = rows.some(row => row.id === winner?.id) ? {id:winner.id,...metricsOnly(winner,rates)} : null;
    return {available:true,startedAt:new Date(report.startedAt).toISOString(),...metricsOnly(report,['elapsedMs','budgetUsd']),selected,rows};
  } catch {
    return {available:false};
  } finally { await file?.close(); }
}

const endpoints = new Map([
  ['/api/bootstrap','GET'],['/api/login','POST'],['/api/logout','POST'],['/api/profile','PATCH'],
  ['/api/favorites','PUT'],['/api/events','POST'],['/api/chat','POST,DELETE']
]);
async function api(req, res, url) {
  if (trialFiles.has(url)) {
    if (req.method !== 'GET') fail(405,'Метод не поддерживается.');
    return json(res,await modelTrialSummary(trialFiles.get(url)));
  }
  if (['/api/health','/api/status','/healthz'].includes(url)) {
    if (req.method !== 'GET' && req.method !== 'HEAD') fail(405,'Метод не поддерживается.');
    db.prepare('SELECT 1').get();
    return json(res,{ok:true,aiConfigured:Boolean(cfg.apiKey), model:cfg.model, storage:'sqlite'});
  }
  if (url === '/api/games' && req.method === 'GET') return json(res,{games});
  if (!endpoints.has(url)) fail(404,'Такого метода API нет.');
  if (!endpoints.get(url).split(',').includes(req.method)) fail(405,'Метод не поддерживается.');
  if (req.method !== 'GET') validateOrigin(req);
  const ip = visitorIp(req);
  throttle('api/'+ip,240);
  let session = getSession(req,res);
  if (url === '/api/bootstrap') {
    transaction(() => {
      if (session.isNew) record(session.id, 'first_visit');
      record(session.id, 'visit');
    });
    return json(res,bootstrap(session));
  }
  if (url === '/api/login' || url === '/api/logout') {
    if (url.endsWith('login')) {
      const credentials = await body(req);
      throttle('login/'+ip,30);
      if (credentials.username !== 'admin' || credentials.password !== 'admin') fail(401,'Проверьте демологин и пароль.');
    }
    const demo = Number(url.endsWith('login'));
    session = changeSpace(req,res,session,demo);
    if (demo) record(session.id,'demo_login');
    return json(res,bootstrap(session));
  }
  if (url === '/api/chat' && req.method === 'POST') return chat(req,res,session,ip);
  ensureSpace(session);
  if (url === '/api/chat') {
    if (pendingChats.has(session.id + '/' + session.demo)) fail(409,'Дождитесь ответа помощника.');
    db.prepare("UPDATE spaces SET history='[]',context='{}' WHERE visitor=? AND demo=?").run(session.id,session.demo);
    return json(res,{history:[]});
  }
  if (url === '/api/profile') {
    const changes = await body(req);
    if (changes.playing) gameId(changes.playing);
    const profile = editProfile(ensureSpace(session).profile,changes);
    db.prepare('UPDATE spaces SET profile=? WHERE visitor=? AND demo=?').run(JSON.stringify(profile),session.id,session.demo);
    record(session.id,'profile_saved');
    return json(res,{profile});
  }
  if (url === '/api/favorites') {
    const {gameId:id, saved} = await body(req);
    gameId(id);
    if (typeof saved !== 'boolean') fail(400,'Укажите, сохранить или удалить игру.');
    const favorites = transaction(() => {
      const items = new Set(ensureSpace(session).favorites);
      if (items.has(id) !== saved) {
        if (saved) items.add(id); else items.delete(id);
        db.prepare('UPDATE spaces SET favorites=? WHERE visitor=? AND demo=?').run(JSON.stringify([...items]),session.id,session.demo);
        record(session.id,saved?'favorite_add':'favorite_remove',id);
      }
      return [...items];
    });
    return json(res,{favorites});
  }
  const clientAction = clientEvent(await body(req), gameId);
  record(session.id, clientAction.type, clientAction.gameId);
  return json(res,{ok:true});
}

const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpeg':'image/jpeg','.jpg':'image/jpeg','.avif':'image/avif',
  '.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm','.txt':'text/plain; charset=utf-8'};
let collectionShell;
function staticFile(req,res,pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') fail(405,'Метод не поддерживается.');
  if (pathname === '/picks' || pathname.startsWith('/picks/')) {
    collectionShell ??= readFileSync(path.join(publicDir, 'index.html'), 'utf8');
    const preview = collectionPreview(collectionShell, pathname.slice('/picks/'.length), gamesById);
    res.writeHead(preview.status, {
      'Content-Type': types['.html'], 'Content-Length': Buffer.byteLength(preview.html),
      'Cache-Control': 'public, max-age=300',
    });
    return res.end(req.method === 'HEAD' ? undefined : preview.html);
  }
  if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').some(s=>s.startsWith('.'))) fail(404,'Страница не найдена.');
  let file = path.resolve(publicDir,'.'+pathname);
  if (file !== publicDir && !file.startsWith(publicDir+path.sep)) fail(404,'Страница не найдена.');
  if (pathname === '/' || (!existsSync(file) && !path.extname(pathname))) file = path.join(publicDir,'index.html');
  if (!existsSync(file)) fail(404,'Файл не найден.');
  file = realpathSync(file);
  if (!file.startsWith(realpathSync(publicDir)+path.sep) || !statSync(file).isFile()) fail(404,'Файл не найден.');
  const info = statSync(file);
  const etag = '"' + info.size.toString(16) + '-' + Math.floor(info.mtimeMs).toString(16) + '"';
  const headers = {'ETag':etag,'Cache-Control':'no-cache','Content-Type':types[path.extname(file)] || 'application/octet-stream'};
  if (req.headers['if-none-match'] === etag) { res.writeHead(304,headers); return res.end(); }
  res.writeHead(200,{...headers,'Content-Length':info.size});
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file);
  stream.on('error',() => res.destroy());
  res.on('close',() => stream.destroy());
  return stream.pipe(res);
}
export function createAppServer() {
  const server = http.createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    try {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { fail(400,'Неверный адрес.'); }
      if (pathname.startsWith('/api/') || pathname === '/healthz') await api(req,res,pathname);
      else staticFile(req,res,pathname);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error('[BANKA] Внутренняя ошибка при обработке запроса.');
      if (!res.headersSent) {
        if (error.status === 429) res.setHeader('Retry-After','60');
        json(res,{error:error instanceof ApiError ? error.message : 'Не удалось обработать запрос. Попробуйте ещё раз.'},error.status || 500);
      } else res.end();
    }
  });
  server.headersTimeout = 15000;
  server.requestTimeout = 20000;
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--metrics')) {
    console.log(JSON.stringify(report(),null,2));
    db.close();
  } else {
    const server = createAppServer();
    const port = setting('PORT',3000,0,65535);
    server.listen(port,process.env.HOST || '0.0.0.0',() => console.log('BANKA AI ready on port ' + server.address().port));
    for (const signal of ['SIGINT','SIGTERM']) process.once(signal,() => server.close(() => {db.close();process.exit(0);}));
  }
}
