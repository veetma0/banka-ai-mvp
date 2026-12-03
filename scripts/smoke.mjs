import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { duplexPair } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const remote = process.env.BASE_URL;
const live = process.argv.includes('--live');
assert(!live || remote, '--live требует явного BASE_URL');
const dispose = [];
const checks = [];
const pass = name => { checks.push(name); console.log('✓ ' + name); };

function localAgent(server) {
  // Use the ordinary Node HTTP/1.1 client, parser and response streams when a sandbox cannot bind TCP.
  const agent = new http.Agent({ keepAlive: false });
  const sockets = new Set();
  agent.createConnection = () => {
    const [client, inbound] = duplexPair();
    for (const socket of [client, inbound]) {
      socket.setTimeout = () => socket;
      socket.setNoDelay = () => socket;
      socket.setKeepAlive = () => socket;
      sockets.add(socket);
      socket.once('close', () => sockets.delete(socket));
    }
    server.emit('connection', inbound);
    return client;
  };
  dispose.push(() => { agent.destroy(); for (const socket of sockets) socket.destroy(); });
  return agent;
}

async function startLocal() {
  const { createAppServer } = await import('../server.mjs');
  const server = createAppServer();
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    dispose.push(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
    console.log('Транспорт: HTTP на 127.0.0.1');
    return { base: 'http://127.0.0.1:' + server.address().port };
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    console.log('Транспорт: HTTP/1.1 через пару потоков; sandbox запретил TCP bind (' + error.code + ')');
    return { base: 'http://localhost', agent: localAgent(server) };
  }
}

function session({ base, agent }) {
  let cookie;
  return async (path, method = 'GET', body, expectedStatus = 200) => {
    const url = new URL(path, base);
    const headers = {};
    if (cookie) headers.cookie = cookie;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    if (payload !== undefined) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload);
    }
    const result = await new Promise((resolve, reject) => {
      const connection = url.protocol === 'https:' ? https : http;
      const request = connection.request(url, { agent, method, headers, signal: AbortSignal.timeout(18000) }, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () => resolve({
          status: response.statusCode,
          headers: response.headers,
          bytes: Buffer.concat(chunks)
        }));
      });
      request.once('error', reject);
      request.end(payload);
    });
    const set = result.headers['set-cookie']?.[0];
    if (set) cookie = set.split(';')[0];
    assert.equal(result.status, expectedStatus, method + ' ' + path + ' → ' + result.status);
    const type = result.headers['content-type'] || '';
    return type.startsWith('application/json') ? JSON.parse(result.bytes.toString()) : result.bytes;
  };
}

async function run() {
  let dataDir;
  if (!remote) {
    dataDir = await mkdtemp(join(tmpdir(), 'banka-smoke-'));
    dispose.push(() => rm(dataDir, { recursive: true, force: true }));
    Object.assign(process.env, { COMETAPI_KEY: '', DATA_DIR: dataDir, SITE_ORIGIN: '', TRUST_PROXY: '0' });
  }
  const transport = remote ? { base: remote } : await startLocal();
  const client = session(transport);
  const health = await client('/api/health');
  assert.equal(health.ok, true);
  assert(typeof health.aiConfigured === 'boolean');
  if (health.aiConfigured && !live) throw Error('На BASE_URL включена модель. Для проверки с расходом максимум на четыре запроса добавьте --live.');
  if (live) assert(health.aiConfigured, 'На указанном сервере нужен настроенный CometAPI');
  pass('Health и режим поставщика');
  const guest = await client('/api/bootstrap');
  const byId = new Map(guest.games.map(g => [g.id, g]));
  assert(byId.size >= 7 && byId.has('gta-vi') && byId.has('dishonored-2'));
  assert.equal(guest.user.isDemo, false);
  assert.equal(new Set(guest.favorites).size, 0);
  pass('Гостевая сессия и каталог');

  const html = (await client('/')).toString('utf8');
  assert.match(html, /name=["']viewport["']/i);
  const entry = html.match(/<script[^>]+src=["']([^"']+)["']/i);
  assert(entry, 'Не найден входной модуль приложения');
  const js = (await client(entry[1])).toString('utf8');
  assert(js.length > 200 && !js.trimStart().startsWith('<'));
  for (const game of byId.values()) {
    const cover = await client(game.image);
    assert(cover.length > 500 && cover.toString('ascii', 0, 4) === 'RIFF' && cover.toString('ascii', 8, 12) === 'WEBP', 'Обложка не загружена: ' + game.title);
  }
  pass('HTML, модуль приложения и WebP-обложки всего каталога');

  const ask = message => client('/api/chat', 'POST', { message });
  const first = (await ask('Во что поиграть с другом на выходных?')).reply;
  if (live) assert.equal(first.provider, 'cometapi', 'Первый live-запрос не получил ответ CometAPI: ' + (first.fallbackReason || ''));
  else assert.equal(first.mode, 'catalog');
  assert(first.recommendations.length && first.recommendations.every(r => r.reason && byId.get(r.id)?.players.max >= 2));
  pass('Рекомендации и причины для игры вдвоём');
  const next = await ask('А до 600 рублей?');
  assert(next.reply.gameIds.includes('portal-2'));
  assert(!next.reply.gameIds.includes('it-takes-two'));
  assert(next.reply.gameIds.every(id => byId.get(id).priceRub !== null && byId.get(id).priceRub <= 600 && byId.get(id).players.max >= 2));
  assert.equal(next.history.length, 4);
  pass('Уточнение бюджета сохраняет число игроков и историю');

  const guide = (await ask('Как победить Маргита в Elden Ring?')).reply;
  assert.equal(guide.type, 'guide');
  assert(!guide.text.includes('нет подтверждённого ответа'));
  assert(guide.text.length > 50 && guide.sources.some(source => new URL(source.url).protocol === 'https:'));
  pass('Гайд по конкретному боссу с проверяемым источником');
  const unknown = await client('/api/chat','POST',{gameId:'elden-ring',mode:'guide',message:'Как открыть сейф в выдуманной локации Лунный трамвай 8000?'});
  assert.match(unknown.reply.text,/нет подтвержд[её]нного|не (?:наш|могу подтвердить)|нет проверенн/i);
  pass('Неизвестный игровой факт помечен');
  await client('/api/chat','POST',{message:'   '},400);
  await client('/api/profile','PATCH',{players:-3},400);
  pass('Пустой вопрос и некорректный профиль обрабатываются');

  await client('/api/profile','PATCH',{platform:'PC',genres:['Платформер'],budget:600});
  await client('/api/favorites','PUT',{gameId:'portal-2',saved:true});
  await client('/api/favorites','PUT',{gameId:'portal-2',saved:true});
  const saved = await client('/api/bootstrap');
  assert.deepEqual(saved.favorites,['portal-2']);
  assert.equal(saved.profile.budget,600);
  assert.equal(saved.profile.platform,'PC');
  pass('Профиль и избранное остаются после обновления');
  const isolated = await session(transport)('/api/bootstrap');
  assert.deepEqual(isolated.favorites,[]);
  assert.deepEqual(isolated.history,[]);
  pass('Данные посетителей изолированы');

  await client('/api/login','POST',{username:'admin',password:'incorrect'},401);
  const demo = await client('/api/login','POST',{username:'admin',password:'admin'});
  assert(demo.user.isDemo && demo.favorites.length >= 7 && demo.favorites.includes('gta-vi') && demo.favorites.includes('dishonored-2'));
  const restored = await client('/api/logout','POST');
  assert.deepEqual(restored.favorites,['portal-2']);
  assert.equal(restored.history.length,8);
  pass('admin/admin открывает наполненное демо, выход возвращает гостя');
  for (const type of ['game_open','pay_demo','pay_click']) {
    assert.equal((await client('/api/events','POST',{type,gameId:'portal-2'})).ok,true);
  }
  for (const type of ['welcome_view','welcome_start','welcome_dismiss','resume_view','resume_click','collection_share','collection_open']) {
    assert.equal((await client('/api/events','POST',{type})).ok,true);
  }
  await client('/api/events','POST',{type:'collection_share',message:'черновик'},400);
  await client('/api/events','POST',{type:'first_visit'},400);
  await client('/api/chat','DELETE');
  assert.deepEqual((await client('/api/bootstrap')).history,[]);
  pass('Платёжные события и очистка диалога');

  if (dataDir) {
    const metrics = new DatabaseSync(join(dataDir,'banka.sqlite'));
    try {
      const count = type => metrics.prepare('SELECT COALESCE(SUM(n),0) AS n FROM events WHERE type=?').get(type).n;
      assert.equal(count('request'),4);
      assert.equal(count('recommendations'),2);
      assert.equal(count('pay_demo'),1);
      assert.equal(count('pay_click'),1);
      assert.equal(count('collection_open'),1);
      assert.equal(count('collection_share'),1);
      assert.equal(count('resume_click'),1);
      assert.equal(count('first_visit'),2);
      assert.equal(metrics.prepare('SELECT COUNT(*) AS n FROM calls').get().n,0);
      const legacy = session(transport);
      await legacy('/api/profile','PATCH',{platform:'PC',hardware:'legacy migration test'});
      const select = metrics.prepare("SELECT profile,context FROM spaces WHERE json_extract(profile,'$.hardware')=?");
      const marker = 'legacy migration test';
      metrics.prepare("UPDATE spaces SET context=json_set(context,'$.criteria.platform','Android') WHERE json_extract(profile,'$.hardware')=?").run(marker);
      assert.equal((await legacy('/api/bootstrap')).profile.platform,'PC');
      assert.equal(JSON.parse(select.get(marker).context).criteria.platform,null);
      metrics.prepare("UPDATE spaces SET profile=json_set(profile,'$.platform','iOS') WHERE json_extract(profile,'$.hardware')=?").run(marker);
      assert.equal((await legacy('/api/bootstrap')).profile.platform,'');
      assert.equal(JSON.parse(select.get(marker).profile).platform,'');
      assert.equal((await legacy('/api/profile','PATCH',{platform:'Android'})).profile.platform,'');
      pass('Старый мобильный профиль и отдельный фильтр чата исправляются в SQLite');
    } finally { metrics.close(); }
    pass('SQLite содержит воронку, внешних AI-запросов не было');

    // Both provider failure paths are simulated locally. The timeout uses the real provider deadline.
    process.env.COMETAPI_KEY = 'test-fixture';
    process.env.AI_DAILY_USD = '1';
    process.env.AI_USER_DAILY_LIMIT = '12';
    process.env.AI_IP_DAILY_LIMIT = '40';
    const originalFetch = globalThis.fetch;
    let attempts = 0;
    let stalled = false;
    globalThis.fetch = async (url, options) => {
      assert.equal(new URL(url).hostname,'api.cometapi.com');
      attempts++;
      if (stalled) {
        return new Promise((resolve,reject) => {
          // A real socket keeps Node alive until the provider deadline; duplexPair has no OS handle.
          const guard = setTimeout(() => reject(new Error('Provider deadline did not fire')),12000);
          options.signal.addEventListener('abort',() => {
            clearTimeout(guard);
            reject(options.signal.reason);
          },{once:true});
        });
      }
      return new Response(null,{status:503});
    };
    try {
      const { createAppServer } = await import('../server.mjs?smoke=provider-outage');
      const outage = session({base:'http://localhost',agent:localAgent(createAppServer())});
      const question = {message:'Посоветуй игру для дво\u200bих',requestId:'smoke-replay-1'};
      const result = await outage('/api/chat','POST',question);
      assert.equal(attempts,1);
      assert.equal(result.history[0].text,'Посоветуй игру для двоих');
      assert.equal(result.reply.mode,'catalog');
      assert.equal(result.reply.fallbackReason,'provider_error');
      assert(result.reply.recommendations.length);
      assert.deepEqual(await outage('/api/chat','POST',question),result);
      await outage('/api/chat','POST',{...question,message:'Сколько стоит игра?'},409);
      await outage('/api/chat','POST',{message:'\u200b\u2066'},400);
      assert.equal(attempts,1);
      pass('Повтор после потери ответа сохраняет одну запись и один вызов API');
      stalled = true;
      const delayed = await outage('/api/chat','POST',{message:'А только кооператив до 1500 рублей?',requestId:'smoke-timeout-1'});
      assert.equal(delayed.reply.fallbackReason,'timeout');
      assert.equal(delayed.reply.mode,'catalog');
      assert(delayed.reply.recommendations.length);
      assert.equal(attempts,2);
      pass('Зависший вызов модели прерывается по дедлайну и возвращает подборку');
    } finally { globalThis.fetch = originalFetch; }
    pass('Ответ поставщика HTTP 503 переводит запрос на рабочий каталог');
  }
  console.log('Пройдено проверок: ' + checks.length);
}
try { await run(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
finally {
  for (const stop of dispose.reverse()) await stop();
}
