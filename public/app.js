import { ic } from './icons.js';
import { renderChat } from './chat.js';
import { showProfile } from './profile.js';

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
const money = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
const hours = (n) => '≈ ' + String(n).replace('.', ',') + ' ч';
const state = { games: [], favorites: [], history: [], profile: {}, user: {}, limits: {}, ready: false };
let view = 'home',
  detailId = null,
  pending = null,
  chatError = '',
  failedRequest = null,
  noticeTimer,
  formBusy = false,
  guestDraft = '';
const filters = { search: '', genre: '', platform: '', sort: '' };
const dirtyFavorites = new Set();
const getGame = (id) => state.games.find((g) => g.id === id);
const featured = ['cyberpunk-2077', 'elden-ring', 'it-takes-two', 'dishonored-2'];
const quick = [
  {
    icon: 'users',
    tone: 'violet',
    title: 'Поиграть вдвоём',
    info: 'Кооператив с другом',
    query: 'Во что поиграть с другом на выходных?',
  },
  {
    icon: 'coins',
    tone: 'lime',
    title: 'До 1 500 ₽',
    info: 'Игры по бюджету',
    query: 'Подбери интересную игру до 1 500 рублей',
  },
  {
    icon: 'moon',
    tone: 'blue',
    title: 'На два вечера',
    info: 'Короткие сюжеты',
    query: 'Хочу сюжетную игру, которую можно пройти за два вечера',
  },
];
const links = [
  ['home', 'home', 'Главная'],
  ['catalog', 'grid', 'Каталог'],
  ['favorites', 'bookmark', 'Избранное'],
];
const api = async (path, method = 'GET', payload, keepalive = false) => {
  const response = await fetch('/api/' + path, {
    method,
    headers: payload ? { 'Content-Type': 'application/json' } : {},
    credentials: 'same-origin',
    body: payload ? JSON.stringify(payload) : undefined,
    keepalive,
  });
  let data;
  try {
    data = await response.json();
  } catch {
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
    `<span class="avatar">${ic('user', 17)}</span><span class="profile-label">${state.user?.isDemo ? 'admin' : 'Профиль'}</span>${ic('chevron', 13)}`;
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
function form(id, placeholder, value = '') {
  return `<form class="prompt-form" data-prompt="${id}"><span class="prompt-symbol">${ic('sparkles', 19)}</span><input aria-label="Запрос игровому помощнику" name="message" placeholder="${esc(placeholder)}" maxlength="700" required autocomplete="off" value="${esc(value)}"><button type="submit" class="send" aria-label="Отправить запрос" ${pending ? 'disabled' : ''}>${ic('send', 20)}</button></form>`;
}
function card(g) {
  const saved = state.favorites.includes(g.id);
  return `<article class="game-card" data-card="${esc(g.id)}"><a class="cover" href="#game/${esc(g.id)}" aria-label="Открыть ${esc(g.title)}"><img src="${esc(g.image)}" alt="" loading="lazy" decoding="async"></a><button type="button" class="save ${saved ? 'saved' : ''}" data-save="${esc(g.id)}" aria-label="${saved ? 'Убрать из избранного' : 'В избранное'}: ${esc(g.title)}" aria-pressed="${saved}">${ic('bookmark', 17)}</button><div class="game-info"><span class="game-genre">${esc(g.genres[0])}</span><h3><a href="#game/${esc(g.id)}">${esc(g.title)}</a></h3><div class="game-meta"><span>${ic(g.platforms.includes('PC') ? 'pc' : 'game')}${g.platforms.includes('PC') ? 'PC' : esc(g.platforms[0])}</span><span>${ic(g.hours ? 'clock' : 'game')}${g.hours ? hours(g.hours) : g.players.coop ? 'Кооператив' : 'Один игрок'}</span></div></div></article>`;
}
const grid = (games) => `<div class="card-grid">${games.map(card).join('')}</div>`;
const empty = (icon, title, sub, action = '') =>
  `<div class="empty">${ic(icon, 30)}<h2>${esc(title)}</h2><p>${esc(sub)}</p>${action}</div>`;
function home() {
  root.innerHTML = `<section class="hero"><div class="hero-art" role="img" aria-label="Фиолетовый робот BANKA в космосе"></div><div class="hero-copy"><span class="kicker"><i class="signal"></i> Игровой AI-помощник</span><h1>Твой игровой<br><em>напарник.</em></h1><p>Найду игру под твой ПК, бюджет и настроение.<br class="wide"> Подскажу, как пройти сложный момент.</p>${form('home', 'Спроси про игру или опиши, чего хочется', guestDraft)}</div></section><section aria-label="Быстрые запросы" class="quick-grid">${quick.map((q, i) => `<button class="quick" data-quick="${i}"><span class="tile-icon tone-${q.tone}">${ic(q.icon, 23)}</span><span><strong>${q.title}</strong><small>${q.info}</small></span>${ic('right', 16)}</button>`).join('')}</section><section class="editorial"><div class="section-head"><h2 class="section-title">Игры на радаре</h2><a class="text-link" href="#catalog">Весь каталог ${ic('right', 15)}</a></div>${grid(featured.map(getGame).filter(Boolean))}</section>${state.history.length ? `<div class="history-strip">${ic('history', 18)} Предыдущий диалог <a class="text-link" href="#chat">Продолжить ${ic('right', 15)}</a></div>` : ''}`;
}
const opts = (values, selected, all) =>
  `<option value="">${esc(all)}</option>` +
  values
    .map((v) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(v)}</option>`)
    .join('');
const listValues = (key) =>
  [...new Set(state.games.flatMap((g) => g[key]))].sort((a, b) => a.localeCompare(b, 'ru'));
function listPage(fav = false) {
  root.innerHTML = `<div class="page-head"><div><h1>${fav ? 'Избранное' : 'Каталог игр'}</h1><p>${fav ? 'Игры, к которым хочется вернуться.' : 'Выбирай игру и открывай гайды с проверенными источниками.'}</p></div></div>${fav ? '' : `<div class="filters"><label class="field">${ic('search', 18)}<input type="search" id="search" aria-label="Поиск игр" placeholder="Название игры" value="${esc(filters.search)}"></label><select class="select" id="genre" aria-label="Жанр">${opts(listValues('genres'), filters.genre, 'Все жанры')}</select><select class="select" id="platform" aria-label="Платформа">${opts(listValues('platforms'), filters.platform, 'Все платформы')}</select><select class="select" id="sort" aria-label="Сортировка"><option value="">По умолчанию</option><option value="price" ${filters.sort === 'price' ? 'selected' : ''}>Сначала дешевле</option><option value="hours" ${filters.sort === 'hours' ? 'selected' : ''}>Сначала короче</option></select></div>`}<div id="results" aria-live="polite"></div>`;
  drawResults(fav);
}
function drawResults(fav = false) {
  let games = fav
    ? state.games.filter((g) => state.favorites.includes(g.id))
    : state.games.filter(
        (g) =>
          (!filters.platform || g.platforms.includes(filters.platform)) &&
          (!filters.genre || g.genres.includes(filters.genre)) &&
          [g.title, ...g.aliases]
            .join(' ')
            .toLocaleLowerCase()
            .includes(filters.search.toLocaleLowerCase().trim()),
      );
  if (!fav && filters.sort) {
    const key = filters.sort === 'price' ? 'priceRub' : 'hours';
    games.sort((a, b) => (a[key] ?? Infinity) - (b[key] ?? Infinity));
  }
  $('#results').innerHTML = games.length
    ? grid(games)
    : fav
      ? empty(
          'bookmark',
          'Пока ничего не сохранено',
          'Нажми закладку на обложке игры, чтобы добавить её сюда.',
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
  const req = g.requirements;
  const saved = state.favorites.includes(id);
  openDialog(
    `<img class="modal-hero" src="${esc(g.image)}" alt=""><div class="modal-pad modal-detail"><span class="mini-label">${esc(g.genres.join(' / '))}</span><h2 class="modal-title">${esc(g.title)}</h2><p>${esc(g.summary)}</p><div class="actions"><a class="secondary" href="${safeUrl(g.storeUrl || g.sourceUrl)}" target="_blank" rel="noreferrer">Страница игры ${ic('external', 14)}</a><button class="pill ${saved ? 'active' : ''}" data-save="${esc(id)}" aria-pressed="${saved}">${ic('bookmark', 15)}${saved ? 'В избранном' : 'Сохранить'}</button></div><div class="fact-grid"><div><small>Платформы</small><strong>${esc(g.platforms.join(' · '))}</strong></div><div><small>Игроки</small><strong>${g.players.min === g.players.max ? g.players.max : g.players.min + '–' + g.players.max}${g.players.coop ? ' · кооператив' : ''}</strong></div><div><small>Основной сюжет</small><strong>${g.hours ? hours(g.hours) : 'Нет оценки'}</strong></div><div><small>Тестовая цена</small><strong>${g.priceRub == null ? 'Нет данных' : money(g.priceRub)}</strong></div></div>${req ? `<details><summary>Минимальные требования к ПК</summary><p class="detail-req">${esc(req.cpu)}<br>${esc(req.gpu)}<br>${req.ramGB} ГБ ОЗУ · ${req.diskGB} ГБ на диске${req.ssd ? ' · SSD' : ''}</p></details>` : ''}<h3>Спросить AI об игре</h3><div class="chat-chips">${g.guides
      .slice(0, 3)
      .map(
        (s, i) =>
          `<button class="pill" data-guide="${i}" data-game="${esc(id)}">${ic('book', 13)}${esc(s.topic)}</button>`,
      )
      .join(
        '',
      )}</div><form class="prompt-form guide-form" data-prompt="guide" data-game="${esc(id)}"><input name="message" required maxlength="700" placeholder="Свой вопрос по игре" aria-label="Свой вопрос по игре"><button type="submit" class="send" aria-label="Спросить об игре" ${pending ? 'disabled' : ''}>${ic('send', 18)}</button></form>${g.steamAppId ? `<div class="pay-panel"><div><b>${ic('wallet', 17)} Пополнить Steam</b><small>Через BANKA PAY</small></div><button class="primary" data-pay="${esc(id)}">К пополнению</button></div>` : ''}<div class="modal-part"><div class="dialog-source">Источники · проверено ${esc(g.checkedAt.split('-').reverse().join('.'))}</div>${source({ url: g.sourceUrl, title: g.sourceTitle })} ${g.hoursSourceUrl ? source({ url: g.hoursSourceUrl, title: 'Оценка длительности' }) : ''}</div></div>`,
    g.title,
  );
}
function payPage(id) {
  const g = getGame(id);
  if (!g?.steamAppId) return;
  openDialog(
    `<div class="modal-pad"><span class="mini-label">BANKA PAY / Steam</span><h2 class="modal-title">Пополнить кошелёк Steam</h2><p class="sub">Для покупки ${esc(g.title)}. ${g.priceRub != null ? 'Ориентир в демо — ' + money(g.priceRub) + '.' : ''}</p><p>На стороне BANKA PAY ты выберешь регион, введёшь логин Steam и увидишь сумму с комиссией до подтверждения.</p><div class="actions"><a class="primary" href="https://bankapay.ru/catalog/steam?utm_source=banka_ai&amp;utm_medium=referral&amp;utm_campaign=game_recommendation&amp;utm_content=${esc(id)}" data-handoff="${esc(id)}" target="_blank" rel="noreferrer">Открыть BANKA PAY ${ic('external', 15)}</a><button class="secondary" data-return-game="${esc(id)}">Назад к игре</button></div></div>`,
    'Пополнение Steam',
  );
}
function chatPage() {
  renderChat({ root, state, pending, chatError, failedRequest, ic, esc, form, getGame, source });
}
function redraw() {
  drawNav();
  if (view === 'home') home();
  else if (view === 'chat') chatPage();
  else listPage(view === 'favorites');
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
  view = ['home', 'catalog', 'favorites', 'chat'].includes(dest) ? dest : 'home';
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
  pending = { message, ...extra };
  const request = pending;
  chatError = '';
  failedRequest = null;
  guestDraft = '';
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
  showProfile({
    state,
    api,
    openDialog,
    closeModal,
    refresh: () => {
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
    else if (view === 'home') home();
    toast(saved ? 'Игра в избранном' : 'Игра удалена из избранного');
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
document.addEventListener('click', (event) => {
  const t = event.target.closest('button,a');
  if (!t) return;
  const { save, quick: quickIndex, guide, game, pay, returnGame, handoff, suggest, action } = t.dataset;
  if (save !== undefined) {
    void toggleSave(save);
    return;
  }
  if (quickIndex !== undefined) {
    void submitChat(quick[Number(quickIndex)].query);
    return;
  }
  if (guide !== undefined) {
    const q = getGame(game)?.guides[Number(guide)]?.topic;
    if (q) void submitChat(q, { gameId: game, mode: 'guide' });
    return;
  }
  if (pay) {
    track('pay_demo', pay);
    payPage(pay);
    return;
  }
  if (returnGame) {
    gamePage(returnGame);
    return;
  }
  if (handoff) {
    track('pay_click', handoff);
    return;
  }
  if (suggest) {
    void submitChat(suggest);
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
  } else if (el.matches('[data-prompt="home"] input')) guestDraft = el.value;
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
  void submitChat(
    input.value,
    f.dataset.prompt === 'guide' ? { gameId: f.dataset.game, mode: 'guide' } : {},
  );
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
