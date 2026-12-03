import { ic } from './icons.js';

// Persist frequency only. The actual conversation and game titles come from the current account.
export function createPanelVisits(getStorage = () => window.localStorage, now = () => new Date()) {
  const memory = new Map();
  const memoryOnly = new Set();
  const welcoming = new Set();
  const key = (demo) => 'banka.home-return.v1.' + (demo ? 'demo' : 'guest');
  function read(demo) {
    if (memoryOnly.has(key(demo))) return memory.get(key(demo));
    try {
      const saved = JSON.parse(getStorage().getItem(key(demo)));
      if (saved && typeof saved === 'object') return saved;
    } catch {}
    return memory.get(key(demo)) || {};
  }
  function write(demo, next) {
    memory.set(key(demo), next);
    try { getStorage().setItem(key(demo), JSON.stringify(next)); }
    catch { memoryOnly.add(key(demo)); }
  }
  return {
    canWelcome(demo) {
      const prev = read(demo);
      return !prev.welcomeClosed && (!prev.welcomeSeen || welcoming.has(key(demo)));
    },
    seen(demo, kind) {
      const prev = read(demo);
      if (kind === 'welcome') {
        if (prev.welcomeSeen || prev.welcomeClosed) return false;
        welcoming.add(key(demo));
        write(demo, { ...prev, welcomeSeen: true });
      } else {
        const stamp = now().toLocaleDateString('sv-SE');
        const kinds = prev.day === stamp && Array.isArray(prev.kinds) ? prev.kinds : [];
        if (kinds.includes(kind)) return false;
        write(demo, { ...prev, day: stamp, kinds: [...kinds, kind] });
      }
      return true;
    },
    endWelcome(demo) {
      welcoming.delete(key(demo));
      write(demo, { ...read(demo), welcomeClosed: true });
    },
  };
}

export function homeReturnCard(state, visits, getNextDiscovery) {
  const gameById = id => state.games.find(g => g.id === id);
  const last = state.history.findLast(turn => turn.role === 'assistant')?.reply;
  const game = gameById(last?.activeGameId);
  if (last?.type === 'guide' && game && !last.awaitingGame && !last.progress?.unverified) {
    const topic = game.guides?.find(g => g.topic === last.progress?.topic)?.topic;
    const step = last.progress?.step;
    const detail = Number.isInteger(step) && step > 0 && topic ? 'Шаг ' + step + ' · ' + topic : topic;
    return { kind:'guide', label:'Твоё прохождение', title:game.title, detail:detail || 'Последний разговор с напарником', games:[game], href:'#chat', action:'К прохождению' };
  }
  if (last?.type === 'recommendations') {
    const games = (last.recommendations || []).map(rec => gameById(rec.id)).filter(Boolean).slice(0,3);
    if (games.length) return { kind:'selection', label:'Напарник подобрал', title:'Твоя последняя подборка', detail:games.map(g => g.title).join(' · '), games, href:'#chat', action:'К подборке' };
  }
  const playing = gameById(state.profile.playing);
  if (playing && playing.status === 'available') return { kind:'playing', label:'Сейчас играешь', title:playing.title, detail:'Задай вопрос о своём прохождении', games:[playing], action:'Спросить напарника' };
  const saved = (state.favorites || []).map(gameById).filter(Boolean).at(-1);
  if (saved) return { kind:'favorite', label:'В твоём избранном', title:saved.title, detail:'Последняя сохранённая игра', games:[saved], href:'#game/' + encodeURIComponent(saved.id), action:'Открыть игру' };
  const p = state.profile;
  if (p.platform || p.genres?.length || p.played?.length || p.hardware || p.budget != null || p.hours != null || p.players != null) {
    const next = getNextDiscovery?.();
    if (!next?.game) return null;
    return { kind:'discovery', label:'Твои открытия дня', title:next.game.title, detail:'Игра ' + next.position + ' из ' + next.total + ' в сегодняшней подборке', games:[next.game], href:'#discovery', action:'К открытиям' };
  }
  if (state.history.length) return null;
  if (!visits.canWelcome(Boolean(state.user?.isDemo))) return null;
  return { kind:'welcome', title:'На чём играешь?', detail:'Напарник запомнит твою платформу и бюджет для следующих подборок.', games:[], action:'Настроить подбор' };
}

export function returnCardMarkup(card, esc) {
  if (!card) return '';
  const { kind, label, title, detail, games, href, action } = card;
  const welcome = kind === 'welcome';
  const actionText = esc(action) + ic('arrow',16);
  return `<section class="home-return ${welcome ? 'return-welcome' : ''}" data-home-return="${kind}" aria-label="${esc(label || title)}">
    <div class="return-art" aria-hidden="true">${games.length ? `<img src="${esc(games[0].image)}" alt="" decoding="async">` : ic('sliders',26)}</div>
    <div class="return-copy">${label ? `<span>${esc(label)}</span>` : ''}<h2>${esc(title)}</h2><p>${esc(detail)}</p></div>
    ${href ? `<a class="return-action" href="${esc(href)}" data-return-open>${actionText}</a>` : `<button type="button" class="return-action" data-return-open>${actionText}</button>`}
    ${welcome ? `<button type="button" class="return-dismiss" aria-label="Скрыть предложение настроить подбор" data-return-dismiss>${ic('x',17)}</button>` : ''}</section>`;
}

let stopWatching;
export function bindReturnCard({ root, card, demo, visits, track, openProfile, openPlaying }) {
  stopWatching?.();
  stopWatching = null;
  const panel = root.querySelector('[data-home-return]');
  if (!panel || !card) return;
  const welcome = card.kind === 'welcome';
  const seen = () => {
    if (visits.seen(demo, card.kind)) track(welcome ? 'welcome_view' : 'resume_view');
  };
  const doc = panel.ownerDocument;
  let inView = false;
  const visible = () => {
    if (!inView || !panel.isConnected || doc.visibilityState === 'hidden') return;
    seen();
    stopWatching?.();
  };
  doc.addEventListener('visibilitychange', visible);
  if (typeof IntersectionObserver !== 'undefined') {
    const observer = new IntersectionObserver(entries => {
      inView = entries.at(-1)?.intersectionRatio >= 0.5;
      visible();
    }, { threshold: 0.5 });
    observer.observe(panel);
    stopWatching = () => {
      observer.disconnect();
      doc.removeEventListener('visibilitychange', visible);
    };
  } else {
    const check = () => {
      const box = panel.getBoundingClientRect();
      inView = box.height > 0 && Math.min(window.innerHeight, box.bottom) - Math.max(0, box.top) >= box.height / 2;
      visible();
    };
    window.addEventListener('scroll', check, { passive:true });
    stopWatching = () => {
      doc.removeEventListener('visibilitychange', visible);
      window.removeEventListener('scroll', check);
    };
    check();
  }
  panel.querySelector('[data-return-open]').addEventListener('click', () => {
    seen();
    track(welcome ? 'welcome_start' : 'resume_click');
    if (welcome) {
      visits.endWelcome(demo);
      openProfile();
      panel.remove();
    } else if (card.kind === 'playing') openPlaying(card.games[0].id);
  });
  panel.querySelector('[data-return-dismiss]')?.addEventListener('click', () => {
    seen();
    visits.endWelcome(demo);
    track('welcome_dismiss');
    panel.remove();
    root.querySelector('.moves a')?.focus({ preventScroll:true });
  });
}

// How much the companion knows about the player. Visible progress invites finishing the profile (better picks).
const meterFields = [
  ['platform', p => Boolean(p.platform)], ['genres', p => p.genres?.length > 0], ['played', p => p.played?.length > 0],
  ['budget', p => p.budget != null], ['players', p => p.players != null], ['hours', p => p.hours != null],
  ['hardware', p => Boolean(p.hardware)],
];
export function profileMeter(profile = {}) {
  const filled = meterFields.filter(([, has]) => has(profile)).length;
  return { filled, total: meterFields.length, percent: Math.round(filled / meterFields.length * 100) };
}

// Daily visit streak, kept on this device only. Opening the site on consecutive days extends it.
export function visitStreak(getStorage = () => window.localStorage, now = () => new Date()) {
  const key = 'banka.streak.v1';
  const today = now().toLocaleDateString('sv-SE');
  const yesterday = new Date(now().getTime() - 864e5).toLocaleDateString('sv-SE');
  let saved = {};
  try { saved = JSON.parse(getStorage().getItem(key)) || {}; } catch {}
  const days = saved.last === today ? Math.max(1, saved.days | 0) : saved.last === yesterday ? (saved.days | 0) + 1 : 1;
  const fresh = saved.last !== today;
  try { getStorage().setItem(key, JSON.stringify({ last: today, days, best: Math.max(days, saved.best | 0) })); } catch {}
  return { days, best: Math.max(days, saved.best | 0), fresh };
}
