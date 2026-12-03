import {
  homeMarkup,
  hubState,
  resetHub,
  shelfContents,
  poster,
  discoveryMarkup,
  stepQueue,
  invalidateDiscovery,
  trendOrder,
} from './hub.js';
import { offerMarkup } from './offers.js';
import { gameWallets, preferredWallet, walletUrl } from './wallets.js';
import { ic } from './icons.js';
import { bindPromptForm, fitMessageField, renderChat } from './chat.js';
import { avatarMarkup, showProfile } from './profile.js';

const $ = (selector) => document.querySelector(selector);
const root = $('#content');
const modal = $('#modal');
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' ? esc(u.href) : '#';
  } catch {
    return '#';
  }
};
const hours = (n) => '≈ ' + String(n).replace('.', ',') + ' ч';
const state = { games: [], favorites: [], history: [], profile: {}, user: {}, limits: {}, ready: false };
let view = 'home',
  detailId = null,
  pending = null,
  chatError = '',
  failedRequest = null,
  noticeTimer,
  formBusy = false;
const filters = { search: '', genre: '', platform: '', sort: '' };
const dirtyFavorites = new Set();
const getGame = (id) => state.games.find((g) => g.id === id);
const links = [
  ['home', 'home', 'Главная'],
  ['catalog', 'grid', 'Каталог'],
  ['chat', 'chat', 'Напарник'],
  ['favorites', 'bookmark', 'Избранное'],
];
const api = async (path, method = 'GET', payload, keepalive = false) => {
  const deadline = path === 'chat' && method === 'POST' ? globalThis.AbortSignal?.timeout?.(45000) : undefined;
  let response;
  try {
    response = await fetch('/api/' + path, {
      method,
      headers: payload ? { 'Content-Type': 'application/json' } : {},
      credentials: 'same-origin',
      body: payload ? JSON.stringify(payload) : undefined,
      keepalive,
      signal: deadline,
    });
  } catch (error) {
    if (deadline?.aborted) throw new Error('Сервер долго отвечает. Попробуй повторить запрос.');
    if (error instanceof TypeError) throw new Error('Не удалось связаться с сервером. Проверь подключение.');
    throw error;
  }
  let data;
  try {
    data = await response.json();
  } catch {
    if (deadline?.aborted) throw new Error('Сервер долго отвечает. Попробуй повторить запрос.');
    throw new Error('Сервер временно недоступен. Попробуй ещё раз.');
  }
  if (!response.ok)
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Не удалось выполнить действие. Попробуй ещё раз.',
    );
  return data;
};
function track(type, gameId) {
  void api('events', 'POST', { type, gameId }, true).catch(() => {});
}
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => el.classList.remove('show'), 2300);
}
function profileButton() {
  $('#profile-button').innerHTML =
    `<span class="avatar">${avatarMarkup(state.profile, esc)}</span><span class="profile-label">${state.user?.isDemo ? 'admin' : 'Профиль'}</span>${ic('chevron', 13)}`;
}
function drawNav() {
  $('#nav').innerHTML = links
    .map(
      ([id, icon, label]) =>
        `<a href="#${id}" class="navlink ${view === id ? 'on' : ''}" ${view === id ? 'aria-current="page"' : ''}>${ic(icon, 17)}${label}${id === 'favorites' && state.favorites.length ? `<span class="count">${state.favorites.length}</span>` : ''}</a>`,
    )
    .join('');
  profileButton();
}
function form(id, placeholder, value = '', gameId = '') {
  const locked = pending ? 'disabled' : '';
  const label = gameId ? 'Свой вопрос по игре' : 'Сообщение игровому напарнику';
  const hint = esc(pending ? 'Напарник отвечает…' : placeholder);
  const control = gameId
    ? `<input type="text" name="message" aria-label="${label}" placeholder="${hint}" required maxlength="700" autocomplete="off" value="${esc(value)}" ${locked}>`
    : `<textarea name="message" aria-label="${label}" placeholder="${hint}" rows="1" required maxlength="700" autocomplete="off" ${locked}>${esc(value)}</textarea>`;
  const send = `<button type="submit" class="station-send" aria-label="Отправить запрос" ${locked}><span>${gameId ? 'Спросить' : 'Отправить'}</span>${ic('send',17)}</button>`;
  const tools = gameId ? send : `<div class="thread-tools"><small class="thread-line-hint"><kbd>Shift</kbd> + <kbd>Enter</kbd> для новой строки</small>${send}</div>`;
  return `<form class="thread-form" data-prompt="${id}" ${gameId ? `data-game="${esc(gameId)}"` : ''}>${control}${tools}</form>`;
}
function card(g, ranked = false) {
  const id = esc(g.id);
  const title = esc(g.title);
  const saved = state.favorites.includes(g.id);
  const platform = g.platforms.includes('PC') ? 'ПК' : g.platforms[0];
  const mode = g.hours ? hours(g.hours) : g.players.coop ? 'Кооператив' : g.players.max > 1 ? 'По сети' : 'Соло';
  return `<article class="game-card" data-card="${id}">
    <div class="cover">${poster(g, esc, { rank: ranked === true })}</div>
    <div class="game-info">
      <span class="game-genre">${esc(g.genres[0])}</span>
      <h3><a href="#game/${id}">${title}</a></h3>
      <div class="game-meta"><span>${ic(g.platforms.includes('PC') ? 'pc' : 'game', 15)}${esc(platform)}</span><span>${ic(g.hours ? 'clock' : g.players.max > 1 ? 'users' : 'user', 15)}${esc(mode)}</span></div>
      <div class="game-card-foot">${offerMarkup(g, { compact: true })}
        <button type="button" class="save ${saved ? 'saved' : ''}" data-save="${id}" aria-label="${saved ? 'Убрать из избранного' : 'В избранное'}: ${title}" aria-pressed="${saved}">${ic('bookmark', 17)}</button>
      </div>
    </div>
  </article>`;
}
const grid = (games) => `<div class="card-grid">${games.map((game) => card(game)).join('')}</div>`;
const empty = (icon, title, sub, action = '') =>
  `<div class="empty">${ic(icon, 30)}<h2>${esc(title)}</h2><p>${esc(sub)}</p>${action}</div>`;
function home() {
  root.innerHTML = homeMarkup(state, esc, card);
  bindPromptForm(root.querySelector('form[data-prompt="hub"]'));
}
const opts = (values, selected, all) =>
  `<option value="">${esc(all)}</option>` +
  values.map((v) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
const listValues = (key) =>
  [...new Set(state.games.flatMap((g) => g[key]))].sort((a, b) => a.localeCompare(b, 'ru'));
const filterSections = [
  ['genre', 'Жанр', () => opts(listValues('genres'), filters.genre, 'Все жанры')],
  ['platform', 'Платформа', () => opts(listValues('platforms'), filters.platform, 'Все платформы')],
  ['sort', 'Порядок', () => [
    ['', 'По популярности'], ['price', 'Сначала дешевле'], ['hours', 'Сначала короче'],
  ].map(([value, label]) => `<option value="${value}" ${filters.sort === value ? 'selected' : ''}>${label}</option>`).join('')],
];
const gameWord = new Intl.PluralRules('ru');
function gameCount(count) {
  const word = { one: 'игра', few: 'игры', many: 'игр' }[gameWord.select(count)] || 'игр';
  return count + ' ' + word;
}
function catalogFilters() {
  const active = filterSections.filter(([name]) => filters[name]).length;
  return `<div class="filters library-controls">
    <label class="catalog-search field">${ic('search', 20)}<input type="search" id="search" aria-label="Поиск по названию" placeholder="Поиск по названию" value="${esc(filters.search)}"></label>
    <button class="filter-toggle" type="button" aria-expanded="${Boolean(active)}" aria-controls="catalog-options">${ic('sliders', 18)} Фильтры<span class="filter-tally">${active || ''}</span></button>
    <div id="catalog-options">${filterSections.map(([id, label, options]) =>
      `<label class="catalog-option"><span>${label}</span><select id="${id}" class="select">${options()}</select></label>`
    ).join('')}</div>
  </div>`;
}
function listPage(fav = false) {
  root.innerHTML = `<div class="page-head library-head"><div><h1>${fav ? 'Избранное' : 'Каталог игр'}</h1>
    ${fav ? '' : '<p>Поиск по жанру, платформе и времени прохождения.</p>'}</div>
    <span class="library-total" aria-live="polite"></span></div>
    ${fav ? '' : catalogFilters()}<div id="results"></div>`;
  drawResults(fav);
}
function drawResults(fav = false) {
  let games = fav
    ? state.games.filter((g) => state.favorites.includes(g.id))
    : state.games.filter(
        (g) =>
          (!filters.platform || g.platforms.includes(filters.platform)) &&
          (!filters.genre || g.genres.includes(filters.genre)) &&
          [g.title, ...g.aliases].join(' ').toLocaleLowerCase().includes(filters.search.toLocaleLowerCase().trim()),
      );
  if (!fav && !filters.sort) games.sort(trendOrder);
  if (!fav && filters.sort) {
    const key = filters.sort === 'price' ? 'priceRub' : 'hours';
    games.sort((a, b) => (a[key] ?? Infinity) - (b[key] ?? Infinity));
  }
  $('.library-total').textContent = gameCount(games.length);
  const tally = $('.filter-tally');
  if (tally) tally.textContent = filterSections.filter(([name]) => filters[name]).length || '';
  $('#results').innerHTML = games.length
    ? fav || filters.search || filters.genre || filters.platform || filters.sort
      ? grid(games)
      : grid(games.filter((g) => g.trend).sort(trendOrder)) +
        '<h2 class="archive-title">Архив прохождений</h2>' +
        grid(games.filter((g) => !g.trend))
    : fav
      ? empty(
          'bookmark',
          'Пока ничего не сохранено',
          'Нажми на закладку в карточке игры, чтобы добавить её сюда.',
          '<a class="primary" href="#catalog">Открыть каталог</a>',
        )
      : empty(
          'search',
          'Совпадений нет',
          'Попробуй другое название, платформу или жанр.',
          '<button class="secondary" data-action="reset-filters">Сбросить фильтры</button>',
        );
}
function source(s) {
  return `<a class="source-row" href="${safeUrl(s.url)}" rel="noreferrer" target="_blank">${ic('external', 13)}${esc(s.title)}</a>`;
}
function openDialog(body, label) {
  $('#modal-body').innerHTML =
    `<button class="dialog-close" aria-label="Закрыть" data-action="close">${ic('x', 17)}</button>${body}`;
  modal.setAttribute('aria-label', label);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function closeModal() {
  if (!modal.open) return;
  modal.close();
}
function systemSpecs(req) {
  if (!req) return '';
  const size = value => value == null ? 'Не указано' : value.toLocaleString('ru-RU') + ' ГБ';
  const specs = [
    ['Процессор', req.cpu],
    ['Видеокарта', req.gpu],
    ['Оперативная память', size(req.ramGB)],
    ['Место на диске', size(req.diskGB) + (req.ssd ? ' · SSD' : '')],
  ];
  return `<section class="rig-panel" aria-labelledby="rig-title">
    <div class="rig-plate">
      <div class="rig-head"><span>Минимум для Windows</span><h3 id="rig-title">Системные требования</h3></div>
      <img src="/assets/system-rig.webp" alt="" loading="lazy" decoding="async">
    </div>
    <dl class="rig-specs">${specs.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
  </section>`;
}
function gamePage(id) {
  const g = getGame(id);
  if (!g) {
    toast('Игра не найдена');
    go('catalog');
    return;
  }
  const first = detailId !== id;
  detailId = id;
  if (first) track('game_open', id);
  const saved = state.favorites.includes(id);
  const gameId = esc(id);
  const count = g.players.min === g.players.max ? g.players.max : g.players.min + '–' + g.players.max;
  const wallets = gameWallets(g);
  const wallet = preferredWallet(wallets, state.profile.platform);
  const upcoming = g.status === 'upcoming';
  const release = g.releaseDate ? new Intl.DateTimeFormat('ru', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'}).format(new Date(g.releaseDate + 'T12:00:00Z')) : g.releaseYear;
  openDialog(`
    <article class="game-sheet">
      <header class="sheet-hero">
        <div class="sheet-cover"><img src="${esc(g.image)}" alt="" decoding="async"></div>
        <div class="sheet-intro">
          <span class="game-genre">${esc(g.genres.join(' · '))}</span>
          <h2 class="sheet-title">${esc(g.title)}</h2>
          <p>${esc(g.summary)}</p>
          <div class="sheet-price">${offerMarkup(g)}</div>
          <div class="sheet-purchase">
            ${wallet ? `<a class="primary wallet-primary" data-handoff="${gameId}" href="${esc(walletUrl(wallet,id))}" target="_blank" rel="noreferrer">${ic('wallet',18)}<span>${wallet.action}</span></a>
              ${wallets.length > 1 ? `<select class="wallet-choice" data-wallet-for="${gameId}" aria-label="Магазин для пополнения">${wallets.map(w=>`<option value="${w.id}" ${w.id === wallet.id ? 'selected' : ''}>${w.name}</option>`).join('')}</select>` : ''}`
              : upcoming ? `<button class="primary" data-save="${gameId}" aria-pressed="${saved}">${ic(saved?'check':'bookmark',17)} ${saved ? 'В избранном' : 'Добавить в избранное'}</button>`
                : `<a class="primary" href="${safeUrl(g.storeUrl || g.sourceUrl)}" target="_blank" rel="noreferrer">${ic('game',17)} Открыть в магазине</a>`}
          </div>
          ${wallet ? `<small class="wallet-note">${g.priceRub > 0 ? 'Демо-цена. ' : ''}Регион и условия — на BANKA PAY.</small>` : ''}
        </div>
      </header>
      <div class="sheet-body">
        <div class="sheet-glance">
          <span>${ic('game',15)}${esc(g.platforms.map(p => p === 'PC' ? 'ПК' : p).join(' · '))}</span>
          ${upcoming ? (release ? `<span>${ic('clock',15)}Ожидается ${esc(release)}</span>` : '') : `<span>${ic('users',15)}${g.players.max === 1 ? 'Для одного' : count + (g.players.coop ? ' · кооператив' : ' · по сети')}</span>`}
          ${g.hours ? `<span>${ic('clock',15)}${hours(g.hours)} на сюжет</span>` : ''}
        </div>
        <div class="sheet-shortcuts">
          ${upcoming ? '' : `<button type="button" class="secondary" data-chat-guide="${gameId}">${ic('chat',16)} Спросить напарника</button>`}
          <button type="button" class="sheet-link" data-similar="${gameId}">${ic('layers',16)} Похожие игры</button>
          ${upcoming ? '' : `<button type="button" class="sheet-link" data-save="${gameId}" aria-pressed="${saved}">${ic('bookmark',16)} ${saved ? 'В избранном' : 'В избранное'}</button>`}
          ${upcoming ? '' : `<button type="button" class="sheet-link" data-play-game="${gameId}" aria-pressed="${state.profile.playing === id}">${ic('game',16)} Сейчас играю</button>`}
        </div>
        ${g.requirements ? `<details class="rig-fold"><summary>${ic('pc',16)} Требования к ПК ${ic('chevron',14)}</summary>${systemSpecs(g.requirements)}</details>` : ''}
      </div>
    </article>`, g.title);
}
document.addEventListener('change', event => {
  const picker = event.target.closest('[data-wallet-for]');
  if (!picker) return;
  const game = getGame(picker.dataset.walletFor);
  const wallet = game && gameWallets(game).find(item => item.id === picker.value);
  if (!wallet) return;
  const link = picker.parentElement.querySelector('[data-handoff]');
  link.href = walletUrl(wallet, game.id);
  link.querySelector('span').textContent = wallet.action;
});
function chatPage() {
  renderChat({ root, state, pending, chatError, failedRequest, ic, esc, form, getGame, source });
}
function redraw() {
  drawNav();
  if (view === 'home') home();
  else if (view === 'chat') chatPage();
  else if (view === 'discovery') root.innerHTML = discoveryMarkup(state, esc);
  else if (view === 'offers') {
    root.innerHTML = `<a class="back" href="#home">${ic('back', 15)} Главная</a><div class="page-head library-head"><div><h1>Витрина скидок</h1><p>Демонстрационные предложения. Актуальная цена зависит от региона Steam.</p></div></div>${grid(state.games.filter((g) => g.trend && g.priceRub > 0).sort(trendOrder))}`;
  } else listPage(view === 'favorites');
}
function go(id) {
  if (location.hash === '#' + id) route();
  else location.hash = id;
}
let lastPageScroll = 0;
function route() {
  if (!state.ready) return;
  const dest = location.hash.slice(1) || 'home';
  if (dest.startsWith('game/')) {
    if (!root.querySelector('section,.chat-shell,.page-head')) {
      view = 'catalog';
      redraw();
    }
    if (!detailId) lastPageScroll = window.scrollY || 0;
    gamePage(dest.slice(5));
    return;
  }
  const hadDetail = Boolean(detailId);
  detailId = null;
  if (modal.open) closeModal();
  view = ['home', 'catalog', 'favorites', 'chat', 'discovery', 'offers'].includes(dest) ? dest : 'home';
  redraw();
  window.scrollTo(0, hadDetail ? lastPageScroll : 0);
}
function setRoute(id, replace = false) {
  if (location.hash === '#' + id) return;
  if (location.protocol === 'file:') {
    location.hash = id;
    return;
  }
  if (replace) history.replaceState(null, '', '#' + id);
  else history.pushState(null, '', '#' + id);
}
function leaveGame() {
  if (!detailId) return;
  detailId = null;
  setRoute(view, true);
  redraw();
  window.scrollTo(0, lastPageScroll);
}
modal.addEventListener('close', () => {
  if (!modal.open && detailId && location.hash.startsWith('#game/')) leaveGame();
});
modal.addEventListener('click', (e) => {
  if (e.target === modal) {
    const box = modal.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      closeModal();
  }
});
window.addEventListener('hashchange', route);
window.addEventListener('resize', () => fitMessageField(root.querySelector('form[data-prompt] textarea')));
function chatScroll() {
  if (view !== 'chat') return;
  requestAnimationFrame(() => {
    const last = root.querySelector('.messages')?.lastElementChild;
    if (last) last.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}
async function submitChat(query, extra = {}) {
  const message = String(query || '').trim();
  if (!message) return;
  if (pending) {
    toast('Помощник уже отвечает');
    return;
  }
  pending = { message, requestId: globalThis.crypto?.randomUUID?.(), ...extra };
  const request = pending;
  chatError = '';
  failedRequest = null;
  hubState[hubState.mode] = '';
  hubState.game = '';
  detailId = null;
  if (modal.open) closeModal();
  setRoute('chat');
  view = 'chat';
  redraw();
  chatScroll();
  try {
    const data = await api('chat', 'POST', request);
    state.history = data.history;
  } catch (error) {
    chatError = error.message;
    failedRequest = request;
  } finally {
    pending = null;
    if (view === 'chat') {
      chatPage();
      chatScroll();
    }
  }
}
function profilePanel() {
  if (!state.ready) return;
  if (pending) {
    toast('Дождись ответа помощника');
    return;
  }
  const wasDemo = state.user.isDemo;
  const preferenceSignature = ({ avatar, ...preferences }) => JSON.stringify(preferences);
  const prevProfile = preferenceSignature(state.profile);
  showProfile({
    state,
    api,
    openDialog,
    closeModal,
    refreshAvatar: profileButton,
    refresh: () => {
      if (wasDemo !== state.user.isDemo) resetHub();
      else if (preferenceSignature(state.profile) !== prevProfile) {
        invalidateDiscovery(state);
        hubState.game = '';
      }
      chatError = '';
      failedRequest = null;
      redraw();
    },
    toast,
    esc,
    ic,
  });
}
$('#profile-button').addEventListener('click', profilePanel);
async function toggleSave(id) {
  if (dirtyFavorites.has(id)) return;
  const g = getGame(id);
  if (!g) return;
  dirtyFavorites.add(id);
  const saved = !state.favorites.includes(id);
  try {
    const data = await api('favorites', 'PUT', { gameId: id, saved });
    state.favorites = data.favorites;
    drawNav();
    if (detailId === id && modal.open) gamePage(id);
    else if (view === 'catalog' || view === 'favorites') drawResults(view === 'favorites');
    else if (['home', 'offers', 'chat'].includes(view)) redraw();
    toast(saved ? 'Игра в избранном' : 'Игра удалена из избранного');
    return true;
  } catch (error) {
    toast(error.message);
  } finally {
    dirtyFavorites.delete(id);
  }
}
function confirmClear() {
  if (pending) return;
  openDialog(
    `<div class="modal-pad"><h2 class="modal-title">Начать новый диалог?</h2><p class="muted">Текущая переписка будет удалена. Твои предпочтения и избранное сохранятся.</p><div class="actions"><button class="primary" data-action="confirm-clear">Начать заново</button><button class="secondary" data-action="close">Отмена</button></div></div>`,
    'Начать новый диалог',
  );
}
async function clearChat() {
  if (formBusy) return;
  formBusy = true;
  try {
    const data = await api('chat', 'DELETE');
    state.history = data.history;
    chatError = '';
    failedRequest = null;
    closeModal();
    redraw();
    toast('Новый диалог');
  } catch (error) {
    toast(error.message);
  } finally {
    formBusy = false;
  }
}
function showWorkbench(mode, gameId = '') {
  hubState.game = gameId && getGame(gameId) ? gameId : '';
  hubState.mode = mode;
  detailId = null;
  closeModal();
  setRoute('home');
  view = 'home';
  redraw();
  requestAnimationFrame(() => {
    $('#hub-question')?.focus({ preventScroll: true });
    root.scrollIntoView({ block: 'start' });
  });
}
async function pinGame(id) {
  if (!getGame(id) || formBusy) return;
  if (state.profile.playing !== id) {
    formBusy = true;
    try {
      const data = await api('profile', 'PATCH', { playing: id });
      state.profile = data.profile;
      invalidateDiscovery(state);
    } catch (e) {
      toast(e.message);
      return;
    } finally {
      formBusy = false;
    }
  }
  hubState.guide = '';
  showWorkbench('guide', id);
}
document.addEventListener('click', (event) => {
  const t = event.target.closest('button,a');
  if (!t) return;
  const { save, guide, game, handoff, suggest, action } = t.dataset;
  if (save !== undefined) {
    void toggleSave(save);
    return;
  }
  if (t.matches('.filter-toggle')) {
    t.setAttribute('aria-expanded', String(t.getAttribute('aria-expanded') !== 'true'));
    return;
  }
  if (t.dataset.hubMode) {
    showWorkbench(t.dataset.hubMode);
    return;
  }
  if (t.dataset.example) {
    hubState[hubState.mode] = t.dataset.example;
    const field = $('#hub-question');
    field.value = t.dataset.example;
    fitMessageField(field);
    field.focus();
    return;
  }
  if (t.dataset.shelf) {
    hubState.shelf = t.dataset.shelf;
    $('#trend-shelf').innerHTML = shelfContents(state, card);
    $('#trend-shelf [aria-pressed=true]')?.focus({ preventScroll: true });
    return;
  }
  if (t.hasAttribute('data-playing-entry')) {
    const last = state.history.findLast((turn) => turn.role === 'assistant')?.reply;
    if (last?.type === 'guide' && last.activeGameId && !last.awaitingGame) go('chat');
    else showWorkbench('guide');
    return;
  }
  if (t.dataset.chatGuide) {
    showWorkbench('guide', t.dataset.chatGuide);
    return;
  }
  if (t.dataset.playGame) {
    void pinGame(t.dataset.playGame);
    return;
  }
  if (t.dataset.similar) {
    const g = getGame(t.dataset.similar);
    if (g) void submitChat('Подбери игры, похожие на ' + g.title, { mode: 'recommend' });
    return;
  }
  if (t.dataset.queueNext) {
    stepQueue(state, t.dataset.queueNext);
    redraw();
    return;
  }
  if (t.dataset.queueSave) {
    const id = t.dataset.queueSave;
    t.disabled = true;
    void (async () => {
      if (state.favorites.includes(id) || (await toggleSave(id))) stepQueue(state, id);
      if (view === 'discovery') redraw();
    })();
    return;
  }
  if (guide !== undefined) {
    const q = getGame(game)?.guides[Number(guide)]?.topic;
    if (q) void submitChat(q, { gameId: game, mode: 'guide' });
    return;
  }
  if (handoff) {
    track('pay_click', handoff);
    return;
  }
  if (suggest) {
    void submitChat(suggest, t.dataset.gameId ? { gameId: t.dataset.gameId } : {});
    return;
  }
  switch (action) {
    case 'close':
      closeModal();
      break;
    case 'reset-filters':
      Object.assign(filters, { search: '', genre: '', platform: '', sort: '' });
      listPage();
      break;
    case 'clear-chat':
      confirmClear();
      break;
    case 'confirm-clear':
      void clearChat();
      break;
    case 'retry-chat':
      if (failedRequest) {
        const { message, ...rest } = failedRequest;
        void submitChat(message, rest);
      }
      break;
    case 'reload':
      void boot();
      break;
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'search') {
    filters.search = el.value;
    drawResults();
  } else if (el.id === 'hub-question') hubState[hubState.mode] = el.value;
});
document.addEventListener('change', (e) => {
  if (['genre', 'platform', 'sort'].includes(e.target.id) && e.target.closest('.filters')) {
    filters[e.target.id] = e.target.value;
    drawResults();
  }
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!f.matches('[data-prompt]')) return;
  e.preventDefault();
  const input = f.elements.message;
  if (!input.value.trim()) {
    input.setCustomValidity('Напиши вопрос или опиши игру.');
    input.reportValidity();
    input.setCustomValidity('');
    return;
  }
  // The selected tab is a UI affordance. A new free-text question can switch
  // from a game guide to shopping (or vice versa) in the very same conversation.
  const sourceGame = f.dataset.prompt === 'hub' && hubState.mode === 'guide' ? hubState.game : f.dataset.game;
  void submitChat(input.value,sourceGame ? {gameId:sourceGame} : {});

});
async function boot() {
  try {
    Object.assign(state, await api('bootstrap'), { ready: true });
    route();
  } catch {
    root.innerHTML = empty(
      'game',
      'Не удалось открыть хаб',
      'Проверь подключение и попробуй загрузить данные снова.',
      '<button class="primary" data-action="reload">Повторить</button>',
    );
  }
}
drawNav();
void boot();
