import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';
import { defaultProfile, demoGames, editProfile, chatInput, historyForModel, repeatedExchange, migrateStoredSpace, fail, userInfo, publicReply, appendExchange, clientEvent, replyEvents } from '../shared.mjs';

// Adapter for the double-click HTML demo. The hosted app uses its separate server.
const key = 'banka-ai:portable:v1';
const gamesById = new Map(games.map(game => [game.id, game]));
const newSpace = demo => ({
  profile: defaultProfile(), favorites: demo ? [...demoGames] : [], history: [], context: {}
});
const fresh = () => ({demo: false, guest: newSpace(false), admin: newSpace(true), counts: {}});
const copy = data => new Response(JSON.stringify(data), {headers:{'Content-Type':'application/json'}});
const record = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function restoreSpace(saved, demo) {
  const space = newSpace(demo);
  if (!record(saved)) return space;
  if (record(saved.profile)) {
    for (const [field, value] of Object.entries(saved.profile)) {
      try { space.profile = editProfile(space.profile, {[field]: value}); } catch {}
    }
  }
  if (Array.isArray(saved.favorites)) space.favorites = saved.favorites.filter(id => typeof id === 'string');
  if (Array.isArray(saved.history)) space.history = saved.history.filter(turn => ['user','assistant'].includes(turn?.role));
  if (record(saved.context)) space.context = saved.context;
  migrateStoredSpace(space);
  return space;
}

export function installOfflineApi(assets) {
  let state = fresh();
  const pending = new WeakSet();
  let persist = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (record(saved)) state = {
      demo: saved.demo === true, guest: restoreSpace(saved.guest, false),
      admin: restoreSpace(saved.admin, true), counts: record(saved.counts) ? saved.counts : {},
    };
  } catch (error) {
    if (!(error instanceof SyntaxError)) persist = false;
  }

  const title = document.querySelector('#offline-note');
  title.textContent = persist
    ? 'Автономный каталог · без подключения к AI'
    : 'Автономный каталог · память только до закрытия страницы';

  function save() {
    if (!persist) return;
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch {
      persist = false;
      title.textContent = 'Автономный каталог · память только до закрытия страницы';
    }
  }
  save();
  const offlineGames = games.map(game => ({
    ...game, image: assets[game.image]
  }));
  function known(id) {
    if (!gamesById.has(id)) fail(400, 'Неизвестная игра.');
    return id;
  }
  const active = () => state.demo ? state.admin : state.guest;
  const count = type => { state.counts[type] = (state.counts[type] || 0) + 1; };
  const bootstrap = () => {
    const {profile, favorites, history} = active();
    return {games:offlineGames, profile, favorites, history, user:userInfo(state.demo),
      limits:{daily:0,remaining:0,aiConfigured:false}};
  };
  async function route(path, method, input) {
    const space = active();
    if (method === 'GET' && path === '/api/bootstrap') {
      if (!state.counts.visit) count('first_visit');
      count('visit');
      return bootstrap();
    }
    if (method === 'GET' && path === '/api/games') return {games:offlineGames};
    if (method === 'POST' && (path === '/api/login' || path === '/api/logout')) {
      if (path === '/api/login' && (input.username !== 'admin' || input.password !== 'admin')) fail(401, 'Проверьте демологин и пароль.');
      state.demo = path === '/api/login';
      return bootstrap();
    }
    if (method === 'PATCH' && path === '/api/profile') {
      if (input.playing) known(input.playing);
      space.profile = editProfile(space.profile, input);
      count('profile_saved');
      return {profile:space.profile};
    }
    if (method === 'PUT' && path === '/api/favorites') {
      const id = known(input.gameId);
      if (typeof input.saved !== 'boolean') fail(400, 'Укажите новое состояние.');
      const set = new Set(space.favorites);
      if (set.has(id) !== input.saved) count(input.saved ? 'favorite_add' : 'favorite_remove');
      if (input.saved) set.add(id); else set.delete(id);
      space.favorites = [...set];
      return {favorites:space.favorites};
    }
    if (method === 'DELETE' && path === '/api/chat') {
      if (pending.has(space)) fail(409,'Дождитесь ответа помощника.');
      space.context = {}; space.history = [];
      return {history:[]};
    }
    if (method === 'POST' && path === '/api/chat') {
      const query = chatInput(input,known);
      const replay = repeatedExchange(space.history,query);
      if (replay) return replay;
      if (pending.has(space)) fail(409,'Помощник ещё отвечает на предыдущий вопрос.');
      pending.add(space);
      try {
        const result = await answer({
          ...query, games, profile:space.profile, history:historyForModel(space.history), context:space.context, allowAI:false, apiKey:''
        });
        const reply = publicReply(result, 'offline');
        space.context = result.context || {};
        space.history = appendExchange(space.history, query.message, reply, query);
        count('request');
        for (const [type] of replyEvents(reply, gamesById)) count(type);
        return {reply,history:space.history};
      } finally { pending.delete(space); }
    }
    if (method === 'POST' && path === '/api/events') {
      const {type} = clientEvent(input, known);
      count(type);
      return {ok:true};
    }
    if (method === 'GET' && ['/api/status','/api/health','/healthz'].includes(path)) {
      return {ok:true,aiConfigured:false,storage:persist ? 'localStorage' : 'memory'};
    }
    fail(404, 'Страница недоступна в автономной версии.');
  }
  globalThis.fetch = async (target, options = {}) => {
    try {
      const path = new URL(target instanceof Request ? target.url : target, location.href).pathname;
      const data = await route(path, (options.method || 'GET').toUpperCase(), JSON.parse(options.body || '{}'));
      save();
      return copy(data);
    } catch (error) {
      return new Response(JSON.stringify({error:error.message}), {status:error.status || 400,headers:{'Content-Type':'application/json'}});
    }
  };
}
