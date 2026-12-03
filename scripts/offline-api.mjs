import { games } from '../catalog.mjs';
import { answer } from '../engine.mjs';
import { defaultProfile, demoGames, editProfile, boundedText, fail, userInfo, publicReply, appendExchange } from '../shared.mjs';

// Adapter for the double-click HTML demo. The hosted app uses its separate server.
const key = 'banka-ai:portable:v1';
const newSpace = demo => ({
  profile: defaultProfile(), favorites: demo ? [...demoGames] : [], history: [], context: {}
});
const fresh = () => ({demo: false, guest: newSpace(false), admin: newSpace(true), counts: {}});
const copy = data => new Response(JSON.stringify(data), {headers:{'Content-Type':'application/json'}});

export function installOfflineApi(assets) {
  let state = fresh();
  let persist = true;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && saved.guest && saved.admin && saved.counts && typeof saved.demo === 'boolean') state = saved;
    localStorage.setItem(key, JSON.stringify(state));
  } catch { persist = false; }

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
  const offlineGames = games.map(game => ({
    ...game, image: assets[game.image]
  }));
  function known(id) {
    if (!games.some(g => g.id === id)) fail(400, 'Неизвестная игра.');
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
    if (method === 'GET' && path === '/api/bootstrap') { count('visit'); return bootstrap(); }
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
      if (input.saved) set.add(id); else set.delete(id);
      space.favorites = [...set];
      return {favorites:space.favorites};
    }
    if (method === 'DELETE' && path === '/api/chat') {
      space.context = {}; space.history = [];
      return {history:[]};
    }
    if (method === 'POST' && path === '/api/chat') {
      const message = boundedText(input.message, 1200);
      if (!message) fail(400, 'Введите запрос.');
      if (input.gameId) known(input.gameId);
      const result = await answer({
        message, gameId:input.gameId, mode:input.mode, filters:input.filters ? editProfile({},input.filters) : {},
        games, profile:space.profile, history:space.history, context:space.context, allowAI:false, apiKey:''
      });
      const reply = publicReply(result, 'offline');
      space.context = result.context || {};
      space.history = appendExchange(space.history, message, reply);
      count('request');
      if (reply.recommendations.length) count('recommendations');
      return {reply,history:space.history};
    }
    if (method === 'POST' && path === '/api/events') {
      if (!['pay_click','game_open','pay_demo'].includes(input.type)) fail(400, 'Неизвестное событие.');
      if (input.gameId) known(input.gameId);
      count(input.type);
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
