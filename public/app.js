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
  matchesGameName,
  nextDiscovery,
} from './hub.js';
import { bindReturnCard, createPanelVisits, homeReturnCard, visitStreak } from './retention.js';
import { scheduleOffer } from './promotion.js';
import { offerMarkup } from './offers.js';
import { gameWallets, paymentNote, purchaseOptions, walletUrl } from './wallets.js';
import { ic } from './icons.js';
import { bindPromptForm, chatRequestId, fitMessageField, nearChatEnd, rateReply, receivedChatHistory, renderChat } from './chat.js';
import { avatarMarkup, showProfile } from './profile.js';
import { collectionEntry, collectionGames, collectionMarkup, collectionUrl, shareLink } from './collections.js';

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
let awaitingReturn = false;
const filters = { search: '', genre: '', platform: '', sort: '' };
const dirtyFavorites = new Set();
let sharedGames = [];
const openedCollections = new Set();
const chatDrafts = new Map();
let unreadChatReply = false;
const draftOwner = () => state.user?.isDemo ? 'demo' : 'guest';
const getGame = (id) => state.games.find((g) => g.id === id);
const links = [
  ['home', 'home', 'Главная'],
  ['catalog', 'grid', 'Каталог'],
  ['chat', 'chat', 'Напарник'],
  ['favorites', 'bookmark', 'Избранное'],
];
class RequestError extends Error {
  constructor(message, retryable = false) {
    super(message);
    this.retryable = retryable;
  }
}
const api = async (path, method = 'GET', payload, keepalive = false) => {
  const isChat = path === 'chat' && method === 'POST';
  const deadline = isChat ? globalThis.AbortSignal?.timeout?.(18000) : undefined;
  const timeout = () => new RequestError('Сервер долго отвечает. Попробуй повторить запрос.');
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
    if (deadline?.aborted) throw timeout();
    if (error instanceof TypeError) throw new RequestError('Не удалось связаться с сервером. Проверь подключение.', true);
    throw error;
  }
  const retryable = [502, 503, 504].includes(response.status) && !response.headers.has('Retry-After');
  let data;
  try {
    data = await response.json();
  } catch {
    if (deadline?.aborted) throw timeout();
    throw new RequestError('Сервер временно недоступен. Попробуй ещё раз.', retryable);
  }
  if (!response.ok)
    throw new RequestError(
      typeof data?.error === 'string' ? data.error : 'Не удалось выполнить действие. Попробуй ещё раз.', retryable,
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
  const pageName = { home:'Игровой помощник', catalog:'Каталог игр', favorites:'Избранное', chat:'Игровой напарник', discovery:'Открытия дня', offers:'Витрина скидок', collection:'Подборка игр' }[view];
  if (pageName && !awaitingReturn) document.title = pageName + ' · BANKA AI';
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
  const hint = esc(pending ? 'Можно написать следующее сообщение…' : placeholder);
  const control = gameId
    ? `<input type="text" name="message" aria-label="${label}" placeholder="${hint}" required maxlength="700" autocomplete="off" value="${esc(value)}" ${locked}>`
    : `<textarea name="message" aria-label="${label}" placeholder="${hint}" rows="1" required maxlength="700" autocomplete="off">${esc(value)}</textarea>`;
  const send = `<button type="submit" class="station-send" aria-label="Отправить запрос" data-busy="${Boolean(pending)}" ${locked}><span>${gameId ? 'Спросить' : 'Отправить'}</span>${ic('send',17)}</button>`;
  const tools = gameId ? send : `<div class="thread-tools"><small class="thread-line-hint"><kbd>Shift</kbd> + <kbd>Enter</kbd> для новой строки</small>${send}</div>`;
  return `<form class="thread-form" data-prompt="${id}" ${gameId ? `data-game="${esc(gameId)}"` : ''}>${control}${tools}</form>`;
}
function card(g, ranked = false) {
  const id = esc(g.id);
  const title = esc(g.title);
  const saved = state.favorites.includes(g.id);
  const platform = g.platforms.includes('PC') ? 'ПК' : g.platforms[0];
  const mode = g.status === 'upcoming' ? (g.releaseYear || 'Анонс') :
    g.hours ? hours(g.hours) : g.players.coop ? 'Кооператив' : g.players.max > 1 ? 'По сети' : 'Соло';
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
const panelVisits = createPanelVisits();
// The hero field cycles through real example requests while empty: it shows what the companion can do.
const rotatingExamples = {
  pick: ['Например, кооператив на двоих до 1 500 ₽', 'Что-то похожее на Cyberpunk 2077', 'Сюжетная игра на два вечера', 'i5-8400, GTX 1060, 16 ГБ — что пойдёт?', 'Хоррор на четверых по сети', 'Привет! Давай поговорим об играх'],
  guide: ['Как победить Маргита в Elden Ring?', 'Как собрать нетраннера в Cyberpunk 2077?', 'Что прокачать для первого побега в Hades?', 'Cyberpunk 2077 тормозит — что проверить?'],
};
let placeholderTimer;
function rotatePlaceholder(field) {
  clearInterval(placeholderTimer);
  if (!field || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const list = rotatingExamples[field.dataset.rotate];
  if (!list || (field.dataset.rotate === 'guide' && hubState.game)) return;
  let i = 0;
  placeholderTimer = setInterval(() => {
    if (!field.isConnected) return clearInterval(placeholderTimer);
    if (field.value || document.activeElement === field) return;
    i = (i + 1) % list.length;
    field.classList.add('is-swapping');
    setTimeout(() => { field.placeholder = list[i]; field.classList.remove('is-swapping'); }, 220);
  }, 3200);
}
function home() {
  const returnCard = pending ? null : homeReturnCard(state, panelVisits, () => nextDiscovery(state));
  root.innerHTML = homeMarkup(state, esc, card, returnCard);
  bindPromptForm(root.querySelector('form[data-prompt="hub"]'));
  rotatePlaceholder(root.querySelector('#hub-question'));
  bindReturnCard({
    root, card:returnCard, demo:state.user.isDemo, visits:panelVisits, track,
    openProfile:() => {
      $('#profile-button').focus({ preventScroll:true });
      profilePanel();
    },
    openPlaying:id => showWorkbench('guide', id),
  });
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
    ['', 'По популярности'], ['price', 'По цене (бесплатные внизу)'], ['hours', 'Сначала короче'],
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
  const returnToSearch = document.activeElement?.dataset.action === 'reset-filters';
  root.innerHTML = `<div class="page-head library-head"><div><h1>${fav ? 'Избранное' : 'Каталог игр'}</h1>
    </div><div class="library-actions">${fav ? '' : '<button type="button" class="library-reset" data-action="reset-filters" aria-label="Сбросить поиск и фильтры" hidden>Сбросить</button>'}
    <span class="library-total" aria-live="polite"></span></div></div>
    ${fav ? '' : catalogFilters()}<div id="results"></div>`;
  drawResults(fav);
  if (returnToSearch && !fav) $('#search').focus();
}
function drawResults(fav = false) {
  let games = fav
    ? [...state.favorites].reverse().map(getGame).filter(Boolean)
    : state.games.filter(
        (g) =>
          (!filters.platform || g.platforms.includes(filters.platform)) &&
          (!filters.genre || g.genres.includes(filters.genre)) &&
          matchesGameName(g, filters.search),
      );
  if (!fav && !filters.sort) games.sort(trendOrder);
  if (!fav && filters.sort) {
    const key = filters.sort === 'price' ? 'priceRub' : 'hours';
    games.sort((a, b) => (a[key] ?? Infinity) - (b[key] ?? Infinity));
  }
  if (!fav) games.sort((a,b) => Number(a.priceRub === 0) - Number(b.priceRub === 0));
  const paid = games.filter(g => g.priceRub !== 0);
  const free = games.filter(g => g.priceRub === 0);
  const hasFilters = Object.values(filters).some(value => value.trim());
  const reset = $('.library-reset');
  if (reset) reset.hidden = !hasFilters || games.length === 0;
  $('.library-total').textContent = gameCount(games.length);
  const tally = $('.filter-tally');
  if (tally) tally.textContent = filterSections.filter(([name]) => filters[name]).length || '';
  const editorial = paid.filter((g) => g.editorialPick && !g.trend);
  $('#results').innerHTML = games.length
    ? fav || hasFilters
      ? grid(games)
      : grid(paid.filter((g) => g.trend).sort(trendOrder)) +
        (editorial.length ? '<h2 class="archive-title">Выбор редакции</h2>' + grid(editorial) : '') +
        '<h2 class="archive-title">Другие игры</h2>' +
        grid(paid.filter((g) => !g.trend && !g.editorialPick)) +
        (free.length ? '<h2 class="archive-title">Бесплатные игры</h2>' + grid(free) : '')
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
function gamePage(id, platformHint) {
  const g = getGame(id);
  if (!g) {
    toast('Игра не найдена');
    go('catalog');
    return;
  }
  const first = detailId !== id;
  detailId = id;
  document.title = g.title + ' · BANKA AI';
  if (first) track('game_open', id);
  const saved = state.favorites.includes(id);
  const gameId = esc(id);
  const count = g.players.min === g.players.max ? g.players.max : g.players.min + '–' + g.players.max;
  const {platform, wallets, ownedOnly, wallet, freeStore} = purchaseOptions(g, platformHint ?? state.profile.platform);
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
                : `<a class="primary" href="${safeUrl(ownedOnly ? g.platformSourceUrl : freeStore?.url || g.sourceUrl || g.storeUrl)}" target="_blank" rel="noreferrer">${ic('game',17)} ${esc(ownedOnly ? 'Версия для ' + platform : freeStore?.label || 'Проверить у издателя')}</a>`}
          </div>
          ${wallet ? `<small class="wallet-note" data-wallet-note>${esc(paymentNote(g,wallet))}</small>` : freeStore ? '<small class="wallet-note">Условия доступа зависят от региона аккаунта.</small>' : ''}
        </div>
      </header>
      <div class="sheet-body">
        <div class="sheet-glance">
          <span>${ic('game',15)}${esc(g.platforms.map(p => p === 'PC' ? 'ПК' : p).join(' · '))}</span>
          ${upcoming ? (release ? `<span>${ic('clock',15)}Ожидается ${esc(release)}</span>` : '') : `<span>${ic('users',15)}${g.players.max === 1 ? 'Для одного' : g.players.note ? (g.players.coop ? 'Совместная игра' : 'Мультиплеер') : count + (g.players.coop ? ' · кооператив' : ' · по сети')}</span>`}
          ${g.hours ? `<span>${ic('clock',15)}${hours(g.hours)} на сюжет</span>` : ''}
        </div>
        ${!upcoming && g.players.max > 1 && g.players.note ? `<p class="wallet-note">${esc(g.players.note)}</p>` : ''}
        ${g.releaseNote ? `<p class="wallet-note">${esc(g.releaseNote)}</p>` : ''}
        <div class="sheet-shortcuts">
          ${upcoming ? '' : `<button type="button" class="secondary" data-chat-guide="${gameId}">${ic('chat',16)} Спросить напарника</button>`}
          <button type="button" class="sheet-link" data-similar="${gameId}">${ic('layers',16)} Похожие игры</button>
          ${upcoming ? '' : `<button type="button" class="sheet-link" data-save="${gameId}" aria-pressed="${saved}">${ic('bookmark',16)} ${saved ? 'В избранном' : 'В избранное'}</button>`}
          ${upcoming ? '' : `<button type="button" class="sheet-link" data-play-game="${gameId}" aria-pressed="${state.profile.playing === id}">${ic('game',16)} Сейчас играю</button>`}
        </div>
        ${g.guides?.length ? `<details class="rig-fold"><summary>${ic('book',16)} Проверенные гайды ${ic('chevron',14)}</summary>
          <div class="sheet-guide-list">${g.guides.map((item, index) => `<button type="button" class="secondary" data-guide="${index}" data-game="${gameId}">${esc(item.topic)}</button>`).join('')}</div></details>` : ''}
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
  const note = picker.closest('.sheet-intro')?.querySelector('[data-wallet-note]');
  if (note) note.textContent = paymentNote(game,wallet);
});
function chatPage(activity = '') {
  renderChat({ root, state, pending, chatError, failedRequest, activity, unread:unreadChatReply, onRead:() => { unreadChatReply = false; }, draft:chatDrafts.get(draftOwner()), ic, esc, form, getGame, source });
}
function redraw() {
  drawNav();
  if (view === 'home') home();
  else if (view === 'chat') chatPage();
  else if (view === 'collection') root.innerHTML = collectionMarkup(sharedGames, card);
  else if (view === 'discovery') root.innerHTML = discoveryMarkup(state, esc);
  else if (view === 'offers') {
    root.innerHTML = `<a class="back" href="#home">${ic('back', 15)} Главная</a><div class="page-head library-head"><div><h1>Витрина скидок</h1><p>Демонстрационные предложения. Актуальная цена зависит от региона магазина.</p></div></div>${grid(state.games.filter((g) => g.status === 'available' && g.priceRub > 0).sort(trendOrder))}`;
  } else listPage(view === 'favorites');
}
function go(id) {
  if (location.hash === '#' + id) route();
  else location.hash = id;
}
let lastPageScroll = 0;
let gameOpener = null;
function restoreGameFocus() {
  if (!gameOpener) return;
  const { href, index } = gameOpener;
  gameOpener = null;
  const matches = Array.from(root.querySelectorAll('a[href]')).filter(a => a.getAttribute('href') === href);
  (matches[index] || matches[0])?.focus({ preventScroll: true });
}
function route() {
  if (!state.ready) return;
  const dest = location.hash.slice(1) || 'home';
  if (dest.startsWith('game/')) {
    if (!root.querySelector('section,.chat-shell,.page-head')) {
      view = 'catalog';
      redraw();
    }
    if (!detailId) lastPageScroll = window.scrollY || 0;
    const [id, query] = dest.slice(5).split('?');
    gamePage(id, new URLSearchParams(query).get('platform'));
    return;
  }
  const hadDetail = Boolean(detailId);
  const previousView = view;
  const existingLog = root.querySelector('.companion-thread');
  detailId = null;
  if (modal.open) closeModal();
  if (dest.startsWith('picks/')) {
    view = 'collection';
    sharedGames = collectionGames(dest.slice(6), getGame);
    const key = sharedGames.map(game => game.id).join(',');
    if (key && !openedCollections.has(key)) {
      openedCollections.add(key);
      track('collection_open');
    }
  } else {
    view = ['home', 'catalog', 'favorites', 'chat', 'discovery', 'offers'].includes(dest) ? dest : 'home';
  }
  redraw();
  window.scrollTo(0, hadDetail ? lastPageScroll : 0);
  if (hadDetail && previousView === view) restoreGameFocus();
  if (!hadDetail && view === 'chat' && previousView !== view && chatDrafts.get(draftOwner()) &&
      window.matchMedia('(pointer: fine)').matches) {
    const field = root.querySelector('[data-prompt="chat"] textarea');
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(field.value.length, field.value.length);
  }
  if (view === 'chat' && !hadDetail && !existingLog && (state.history.length || pending || failedRequest)) chatScroll(pending ? 'end' : 'reply');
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
  const returnRoute = view === 'collection' ? 'picks/' + sharedGames.map(g => g.id).join(',') : view;
  if (location.protocol === 'file:' && location.hash !== '#' + returnRoute) {
    // The standalone demo navigates via hashchange, which restores the opener.
    setRoute(returnRoute, true);
    return;
  }
  detailId = null;
  setRoute(returnRoute, true);
  redraw();
  window.scrollTo(0, lastPageScroll);
  restoreGameFocus();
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
function chatScroll(target = 'end', focus = false) {
  if (view !== 'chat') return;
  unreadChatReply = false;
  requestAnimationFrame(() => {
    const log = root.querySelector('.companion-thread');
    if (!log) return;
    const last = log.querySelector('[data-latest-reply]');
    const jump = root.querySelector('.companion-jump');
    if (jump?.dataset.unread === 'true') jump.dispatchEvent(new Event('chat-read'));
    if (target === 'reply' && last && last.offsetHeight > log.clientHeight - 24) {
      log.scrollTop += last.getBoundingClientRect().top - log.getBoundingClientRect().top - 8;
    } else log.scrollTop = log.scrollHeight;
    if (focus) log.focus({preventScroll:true});
  });
}
function fitChatViewport() {
  const viewport = window.visualViewport;
  const body = document.body;
  const height = viewport?.scale === 1 ? Math.round(viewport.height) : 0;
  if (height) body.style.setProperty('--chat-viewport', height + 'px');
  else body.style.removeProperty('--chat-viewport');
  body.classList.toggle('chat-keyboard', height > 0 && window.innerHeight - height > 125);
}
window.visualViewport?.addEventListener('resize', fitChatViewport);
fitChatViewport();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !awaitingReturn) return;
  awaitingReturn = false;
  track('tab_return');
  if (detailId) document.title = getGame(detailId).title + ' · BANKA AI';
  else drawNav();
});
async function submitChat(query, extra = {}) {
  const message = String(query || '').trim();
  if (!message) return;
  if (pending) {
    toast('Помощник уже отвечает');
    return;
  }
  if (chatDrafts.get(draftOwner())?.trim() === message) chatDrafts.delete(draftOwner());
  pending = { ...extra, message, requestId: extra.requestId || chatRequestId() };
  const request = pending;
  chatError = '';
  failedRequest = null;
  hubState[hubState.mode] = '';
  hubState.game = '';
  detailId = null;
  if (modal.open) closeModal();
  setRoute('chat');
  view = 'chat';
  drawNav();
  chatPage('send');
  chatScroll();
  try {
    const data = await api('chat', 'POST', request).catch(async error => {
      if (!error.retryable || navigator.onLine === false) throw error;
      // The same request ID replays a committed answer instead of creating a second turn.
      await new Promise(resolve => setTimeout(resolve, 450));
      return api('chat', 'POST', request);
    });
    state.history = receivedChatHistory(data, request.requestId);
  } catch (error) {
    chatError = error.message;
    failedRequest = request;
  } finally {
    pending = null;
    if (document.hidden && !chatError) {
      document.title = '● Ответ готов · BANKA AI';
      awaitingReturn = true;
    }
    if (view === 'chat') {
      const log = root.querySelector('.companion-thread');
      const follow = nearChatEnd(log);
      unreadChatReply = !follow && !chatError;
      chatPage(chatError ? 'error' : 'reply');
      if (follow) chatScroll(chatError ? 'end' : 'reply');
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
      if (wasDemo !== state.user.isDemo) {
        resetHub();
        chatError = '';
        failedRequest = null;
      } else if (preferenceSignature(state.profile) !== prevProfile) {
        invalidateDiscovery(state);
        hubState.game = '';
      }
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
    if (detailId === id && modal.open) route();
    else if (view === 'catalog' || view === 'favorites') drawResults(view === 'favorites');
    else if (view === 'collection') {
      const restore = document.activeElement?.dataset.save === id;
      redraw();
      if (restore) root.querySelector(`[data-save="${id}"]`)?.focus({preventScroll:true});
    }
    else if (view === 'chat') {
      // Bookmark changes don't require rebuilding the timeline or moving focus.
      for (const button of root.querySelectorAll('[data-save]')) if (button.dataset.save === id) {
        button.classList.toggle('saved', saved);
        button.setAttribute('aria-pressed', String(saved));
        button.setAttribute('aria-label', (saved ? 'Убрать из избранного' : 'В избранное') + ': ' + getGame(id).title);
      }
    } else if (['home', 'offers'].includes(view)) redraw();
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
    if (!Array.isArray(data?.history) || data.history.length) throw new Error('Сервер не подтвердил очистку диалога. Попробуй ещё раз.');
    chatDrafts.delete(draftOwner());
    Object.assign(hubState, {game: '', pick: '', guide: ''});
    state.history = data.history;
    chatError = '';
    failedRequest = null;
    unreadChatReply = false;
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
  if (t.dataset.sharePicks) {
    void shareCollection(t);
    return;
  }
  if (t.matches('a[href^="#game/"]') && root.contains(t) && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    const href = t.getAttribute('href');
    const matches = Array.from(root.querySelectorAll('a[href]')).filter(a => a.getAttribute('href') === href);
    gameOpener = { href, index: matches.indexOf(t) };
  }
  const { save, guide, game, handoff, suggest, action } = t.dataset;
  if (t.dataset.feedback) {
    const helpful = t.dataset.feedback === 'up';
    rateReply(t.dataset.feedbackKey, helpful ? 'up' : 'down');
    track(helpful ? 'answer_helpful' : 'answer_unhelpful', getGame(t.dataset.feedbackGame)?.id);
    chatPage();
    root.querySelector('.companion-feedback')?.focus?.({ preventScroll: true });
    return;
  }
  if (t.hasAttribute('data-profile-meter')) {
    track('profile_meter_click');
    $('#profile-button').focus({ preventScroll: true });
    profilePanel();
    return;
  }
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
  if (t.dataset.openGuide) {
    const selected = getGame(t.dataset.openGuide);
    if (!selected?.guides?.length) return;
    const starter = selected.guides.find(item => item.beginner) || selected.guides[0];
    void submitChat(starter.topic, {gameId:selected.id,mode:'verified'});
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
    if (q) void submitChat(q, { gameId: game, mode: 'verified' });
    return;
  }
  if (handoff) {
    track('pay_click', handoff);
    return;
  }
  if (suggest) {
    void submitChat(suggest, { ...(t.dataset.gameId ? {gameId:t.dataset.gameId} : {}),
      ...(t.dataset.verified ? {mode:'verified'} : {}) });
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
    case 'chat-end':
      chatScroll(t.dataset.unread === 'true' ? 'reply' : 'end', true);
      break;
    case 'clear-chat':
      confirmClear();
      break;
    case 'confirm-clear':
      void clearChat();
      break;
    case 'retry-ai': {
      const last = state.history.at(-2);
      if (last?.role === 'user') void submitChat(last.text, { gameId: last.gameId, mode: last.mode, filters: last.filters });
      break;
    }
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
async function shareCollection(button) {
  const url = collectionUrl(collectionGames(button.dataset.sharePicks, getGame));
  if (!url || button.hasAttribute('aria-busy')) return;
  button.setAttribute('aria-busy', 'true');
  const result = await shareLink(url, navigator);
  button.removeAttribute('aria-busy');
  if (result === 'cancelled') return;
  if (result === 'manual') {
    if (!button.isConnected) return;
    openDialog(`<div class="modal-pad share-dialog"><h2 class="modal-title">Ссылка на подборку</h2>
      <label for="collection-link">Скопируй адрес и отправь другу</label>
      <input id="collection-link" type="url" readonly value="${esc(url)}">
      <p>Друг увидит только игры из этой подборки.</p></div>`, 'Ссылка на подборку');
    const field = $('#collection-link');
    field.focus();
    field.select();
    return;
  }
  track('collection_share');
  if (result === 'copied') toast('Ссылка на подборку скопирована');
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'search') {
    filters.search = el.value;
    drawResults();
  } else if (el.id === 'hub-question') hubState[hubState.mode] = el.value;
  else if (el.name === 'message' && el.closest('[data-prompt="chat"]')) chatDrafts.set(draftOwner(),el.value);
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
    try {
      state.streak = visitStreak();
      if (state.streak.fresh && state.streak.days >= 2) track('streak_view');
    } catch { state.streak = null; }
    if (location.protocol !== 'file:') {
      const entry = collectionEntry(location.pathname, getGame);
      if (entry !== null) history.replaceState(null, '', entry);
    }
    route();
    scheduleOffer({state, esc, ic, canShow:()=>view === 'home' && !pending && !modal.open});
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
