import { ic } from './icons.js';
import { offerMarkup } from './offers.js';
import { returnCardMarkup, profileMeter } from './retention.js';

const hints = [
  ['users', 'Вдвоём', 'Во что поиграть с другом на выходных?'],
  ['moon', 'На два вечера', 'Хочу сюжетную игру, которую можно пройти за два вечера'],
  ['coins', 'До 1 500 ₽', 'Подбери интересную игру до 1 500 рублей'],
];
const shelves = { all: 'Сейчас в топе', new: 'Новинки', coop: 'С друзьями', story: 'С сюжетом', free: 'Бесплатные' };
export const hubState = { mode: 'pick', game: '', pick: '', guide: '', shelf: 'all' };
export function resetHub() {
  Object.assign(hubState, { mode: 'pick', game: '', pick: '', guide: '', shelf: 'all' });
}
const searchLetters = text => String(text).normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
export function matchesGameName(game, query) {
  if (!query.trim()) return true;
  const term = searchLetters(query);
  return Boolean(term) && [game.title, ...(game.aliases || [])].some(name => searchLetters(name).includes(term));
}
export function trendOrder(a, b) {
  return (a.trend?.rank ?? 1000) - (b.trend?.rank ?? 1000) || a.title.localeCompare(b.title, 'ru');
}

export function poster(g, esc, { rank = false } = {}) {
  const position = rank && g.trend?.rank;
  return `<img src="${esc(g.image)}" alt="" loading="lazy" decoding="async">
    ${position && g.trend.kind?.startsWith('steam-') ? `<span class="poster-rank"><b>№ ${position}</b> ${g.trend.kind === 'steam-top-sellers' ? 'по продажам' : 'по онлайну'}</span>` : ''}`;
}
const dayWord = n => ({ one: 'день', few: 'дня', many: 'дней', other: 'дня' })[new Intl.PluralRules('ru').select(n)];
function meterButton(meter, esc) {
  if (meter.filled === meter.total)
    return `<span class="station-context">${ic('check',15)}С учётом твоего профиля</span>`;
  return `<button type="button" class="station-meter" data-profile-meter aria-label="Профиль подбора заполнен на ${meter.percent}%. Дополнить профиль">
    <span class="station-meter-ring" style="--p:${meter.percent}"><b>${meter.percent}%</b></span>
    <span><b>${meter.filled ? 'Профиль подбора' : 'Настрой профиль'}</b><small>${meter.filled ? 'Дополни — подборки станут точнее' : 'ПК, бюджет и жанры — для точных подборок'}</small></span></button>`;
}
function intro(guide) {
  return `<header class="station-intro">
    <h1>${guide ? 'Где <em>застрял?</em>' : 'Во что <em>поиграем?</em>'}</h1>
    <p>${guide ? 'Разберём сложный момент в игре шаг за шагом.' : 'Найдём следующую игру под твой ПК, компанию и бюджет.'}</p>
  </header>`;
}
function currentGuideGame(state) {
  const last = state.history.findLast((turn) => turn.role === 'assistant')?.reply;
  if (hubState.game) return state.games.find((g) => g.id === hubState.game);
  if (last?.awaitingGame) return null;
  const id = last && Object.hasOwn(last, 'activeGameId') ? last.activeGameId : state.profile.playing;
  return state.games.find((g) => g.id === id);
}
function assistant(state, esc, returnCard) {
  const guide = hubState.mode === 'guide';
  const game = currentGuideGame(state);
  const studyPrompts = game?.guides?.length
    ? game.guides.slice(0, 2).map((g) => ['book', g.topic, game.title + ' — ' + g.topic])
    : [
        ['book', 'Золотой коготь', 'Как открыть дверь с Золотым когтем в Skyrim?'],
        ['game', 'Первый босс', 'Как победить Маргита в Elden Ring?'],
      ];
  const buttons = guide ? studyPrompts : hints;
  const placeholder = guide
    ? (game ? 'Я уже у двери. Что делать дальше?' : 'Как открыть дверь с Золотым когтем в Skyrim?')
    : 'Например, кооператив на двоих до 1 500 ₽';
  const modes = [
    ['pick', 'game', 'Подбор игры'],
    ['guide', 'book', 'Прохождение'],
  ];
  return `<section class="play-station" aria-label="Игровой помощник">
    <div class="station-body">
      ${intro(guide)}
      <div class="station-nav">
        <div class="station-modes" role="group" aria-label="Задача помощника">${modes.map(([key, icon, title]) =>
          `<button type="button" data-hub-mode="${key}" aria-pressed="${hubState.mode === key}">${ic(icon,17)}${title}</button>`
        ).join('')}</div>
        <div class="station-side">
        ${state.streak?.days >= 2 ? `<span class="station-streak" title="Лучшая серия: ${state.streak.best} дн. Каждый день — новые «Открытия дня»">${ic('flame',15)}<b>${state.streak.days}</b> ${dayWord(state.streak.days)} подряд</span>` : ''}
        ${state.history.length && returnCard?.href !== '#chat' ? `<a href="#chat" class="station-history">${ic('history',15)}Мой диалог</a>` : ''}
        </div>
      </div>
      <form class="station-form" data-prompt="hub">
        <div class="station-greeting">
          <span class="station-avatar"><img src="/assets/mark.svg" alt="" width="30" height="30"><i aria-hidden="true"></i></span>
          <div><b>BANKA AI <small>онлайн</small></b>
          <p>${guide
            ? (game ? `Продолжим ${esc(game.title)}. Опиши, где застрял — разберу по шагам и дам источник.` : 'Назови игру и момент, где застрял — разберу по шагам и покажу источник.')
            : 'Расскажи, с кем играешь, на чём и какой бюджет — подберу 3 игры и объясню каждый выбор.'}</p></div>
        </div>
        <label class="station-hidden" for="hub-question">${guide ? 'На каком моменте нужна помощь?' : 'Во что хочется сыграть?'}</label>
        <textarea id="hub-question" name="message" rows="2" required maxlength="700" placeholder="${placeholder}" data-rotate="${guide ? 'guide' : 'pick'}">${esc(hubState[hubState.mode])}</textarea>
        <div class="station-bar">
          ${guide
            ? `<span class="station-context">${ic('focus',15)}${esc(game?.title || 'Определю игру по вопросу')}</span>`
            : meterButton(profileMeter(state.profile), esc)}
          <button type="submit" class="station-send">${guide ? 'Спросить' : 'Подобрать'}${ic('send',16)}</button>
        </div>
      </form>
      ${buttons.length ? `<div class="station-examples" role="group" aria-label="Примеры запросов">${buttons.map(([icon, title, q]) =>
        `<button type="button" data-example="${esc(q)}" title="${esc(q)}">${ic(icon,14)}${esc(title)}</button>`
      ).join('')}</div>` : ''}
    </div>
  </section>`;
}
const ranked = (state) => state.games.filter((g) => g.trend).sort(trendOrder);
function spotlightGames(rankedGames) {
  const available = rankedGames.filter(game => game.status === 'available');
  const paid = available.filter(game => game.priceRub > 0);
  const first = paid.find(game => game.releaseShelf) || paid[0];
  const featured = new Set([first, available.find(game => game.priceRub === 0)].filter(Boolean));
  for (const game of paid) {
    if (featured.size >= 4) break;
    if (![...featured].some(other => other.genres[0] === game.genres[0])) featured.add(game);
  }
  return [...new Set([...featured, ...paid, ...available])].slice(0,4);
}
export function shelfContents(state, card) {
  const key = hubState.shelf;
  const all = ranked(state);
  const items = key === 'all' ? spotlightGames(all) : key === 'new' ? state.games.filter(g => g.releaseShelf) : all.filter(
    (g) =>
      g.status === 'available' && ((key === 'coop' && (g.players.coop || g.players.squadMax >= 2)) ||
      (key === 'free' && g.priceRub === 0) ||
      (key === 'story' && g.tags.includes('сюжет'))),
  );
  return `<div class="shelf-tabs">${Object.entries(shelves)
    .map(([v, label]) => `<button data-shelf="${v}" aria-pressed="${v === key}">${label}</button>`)
    .join('')}</div><div class="card-grid hub-grid">${items
    .slice(0, key === 'new' ? items.length : 4)
    .map((game) => card(game, true))
    .join('')}</div>`;
}
const chartLink =
  '<a class="chart-credit" href="https://store.steampowered.com/charts/mostplayed" target="_blank" rel="noreferrer">Мировой чарт Steam ↗</a>';
function offerShelf(state, esc) {
  const spotlight = ['red-dead-redemption-2', 'cyberpunk-2077']
    .map((id) => state.games.find((g) => g.id === id))
    .filter((g) => g?.priceRub > 0 && g.trend);
  if (!spotlight.length) return '';
  return `<section class="offer-shelf"><div class="section-head"><h2 class="section-title">С демоскидкой</h2><a class="text-link" href="#offers">Все предложения ${ic('arrow', 15)}</a></div><div class="offer-pair">${spotlight.map((g) => `<article><a class="spotlight-art" href="#game/${esc(g.id)}" aria-label="Открыть ${esc(g.title)}"><img src="${esc(g.image)}" alt="" loading="lazy"></a><div class="spotlight-copy"><h3><a href="#game/${esc(g.id)}">${esc(g.title)}</a></h3>${offerMarkup(g)}<button class="text-link" data-similar="${esc(g.id)}">${ic('layers', 14)} Найти похожие</button></div></article>`).join('')}</div></section>`;
}
function actionTiles(playing, esc, returnKind) {
  const catalogTile = { href:'#catalog', title:'Каталог игр', caption:'Поиск по жанру и платформе' };
  const tiles = [
    {
      href: '#discovery',
      tone: 'discover',
      title: 'Открытия дня',
      caption: 'Пять игр на твой вкус',
      image: '/assets/action-discover.webp',
      ...(returnKind === 'discovery' ? catalogTile : {}),
    },
    {
      tone: 'play',
      title: 'Моё прохождение',
      caption: playing?.title || 'Помощь на твоём этапе',
      image: '/assets/action-play.webp',
      ...(returnKind === 'guide' || returnKind === 'playing' ? catalogTile : {}),
    },
    {
      href: '#offers',
      tone: 'deals',
      title: 'Витрина скидок',
      caption: 'Демо-предложения BANKA',
      image: '/assets/action-deals.webp',
    },
  ];
  return `<section class="moves" aria-label="Быстрые действия">${tiles
    .map((tile) => {
      const tag = tile.href ? 'a' : 'button';
      const target = tile.href ? `href="${tile.href}"` : 'type="button" data-playing-entry';
      return `<${tag} ${target} class="action-tile action-${tile.tone}"><span class="tile-figure"><img src="${tile.image}" alt="" decoding="async" width="100" height="100"></span><span class="tile-copy"><b>${tile.title}</b><small>${esc(tile.caption)}</small></span><span class="tile-arrow" aria-hidden="true">${ic('arrow', 15)}</span></${tag}>`;
    })
    .join('')}</section>`;
}
export function homeMarkup(state, esc, card, returnCard = null) {
  const playing = currentGuideGame(state);
  return (
    assistant(state, esc, returnCard) +
    returnCardMarkup(returnCard, esc) +
    actionTiles(playing, esc, returnCard?.kind) +
    `<section class="editorial"><div class="section-head"><div class="head-copy"><h2 class="section-title">В тренде у игроков</h2></div><a class="text-link" href="#catalog">Каталог ${ic('arrow', 16)}</a></div><div id="trend-shelf">${shelfContents(state, card)}</div><div class="chart-foot">Выбор редакции · ${chartLink}</div></section>` +
    offerShelf(state, esc)
  );
}

const hash = (s) => [...s].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
let queueMemory;
function queueKey(state) {
  const day = new Date();
  const stamp = [day.getFullYear(), day.getMonth() + 1, day.getDate()].join('-');
  return 'banka.discovery.v2.' + (state.user.isDemo ? 'admin' : 'guest') + '.' + stamp;
}
function persist(q) {
  queueMemory = q;
  try {
    localStorage.setItem(q.key, JSON.stringify(q));
  } catch {}
}
function dailyQueue(state) {
  const key = queueKey(state);
  let current = queueMemory?.key === key ? queueMemory : null;
  if (!current)
    try {
      current = JSON.parse(localStorage.getItem(key));
    } catch {}
  if (
    current?.key === key &&
    Array.isArray(current.ids) &&
    current.ids.every((id) => state.games.some((g) => g.id === id)) &&
    Number.isInteger(current.index)
  )
    return current;
  const p = state.profile,
    skip = new Set([...(p.played || []), ...state.favorites, p.playing]);
  const candidates = state.games.filter(
    (g) =>
      (g.trend || g.editorialPick) &&
      !skip.has(g.id) &&
      g.status === 'available' &&
      (!p.platform || g.platforms.includes(p.platform)) &&
      (p.budget == null || (g.priceRub != null && g.priceRub <= p.budget)) &&
      (!p.hours || (g.hours && g.hours <= p.hours)) &&
      (!p.players || (g.players.min <= p.players && g.players.max >= p.players)),
  );
  const score = (g) => g.genres.filter((x) => p.genres?.includes(x)).length * 2 + hash(key + g.id) / 0x100000000;
  candidates.sort((a, b) => score(b) - score(a));
  const q = { key, ids: candidates.slice(0, 5).map((g) => g.id), index: 0 };
  persist(q);
  return q;
}
export function nextDiscovery(state) {
  const q = dailyQueue(state);
  const game = state.games.find(g => g.id === q.ids[q.index]);
  return game ? { game, position:q.index + 1, total:q.ids.length } : null;
}
export function invalidateDiscovery(state) {
  const key = queueKey(state);
  queueMemory = null;
  try {
    localStorage.removeItem(key);
  } catch {}
}
export function stepQueue(state, id) {
  const q = dailyQueue(state);
  if (q.ids[q.index] === id) {
    q.index++;
    persist(q);
  }
}
export function discoveryMarkup(state, esc) {
  const q = dailyQueue(state),
    g = state.games.find((g) => g.id === q.ids[q.index]);
  return `<a class="back" href="#home">${ic('back', 15)} Главная</a><div class="page-head"><div><h1>Открытия дня</h1><p>Листай подборку. Сохраняй то, во что хочется сыграть.</p></div></div>${
    g
      ? `<article class="discover"><div class="discover-cover">${poster(g, esc)}</div><div class="discover-copy"><span class="mini-label">Игра ${q.index + 1} из ${q.ids.length}</span><div class="queue-progress">${q.ids.map((_, i) => `<i class="${i <= q.index ? 'done' : ''}"></i>`).join('')}</div><h2>${esc(g.title)}</h2><p>${esc(g.summary)}</p><div class="tags">${[
          ...g.genres,
          ...g.tags,
        ]
          .slice(0, 4)
          .map((t) => `<span>${esc(t)}</span>`)
          .join(
            '',
          )}</div>${offerMarkup(g)}<div class="actions"><button class="primary" data-queue-save="${esc(g.id)}">${ic('bookmark', 16)} В избранное</button><button class="secondary" data-queue-next="${esc(g.id)}">Пропустить ${ic('arrow', 15)}</button></div><a class="text-link" href="#game/${esc(g.id)}">Подробнее об игре ↗</a></div></article>`
      : `<div class="empty">${ic(q.ids.length ? 'check' : 'sliders', 32)}<h2>${q.ids.length ? 'Все открытия просмотрены' : 'Под эти условия игр пока нет'}</h2><p>${q.ids.length ? 'Следующая подборка появится завтра. Сохранённые игры уже в избранном.' : 'Измени бюджет, платформу или число игроков в своём профиле.'}</p><a class="primary" href="#${q.ids.length ? 'favorites' : 'catalog'}">${q.ids.length ? 'Открыть избранное' : 'В каталог'}</a></div>`
  }`;
}
