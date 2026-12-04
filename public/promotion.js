import { trendOrder } from './hub.js';
import { gameOffer, offerMarkup } from './offers.js';

const key = 'banka.offer-banner.v1';
const day = 24 * 60 * 60 * 1000;
let scheduled = false;

export function featuredOffer(games, favorites = []) {
  return games.filter(game => game.status === 'available' && gameOffer(game))
    .sort((a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)) || trendOrder(a, b))[0];
}

export function offerDue(lastShown, now = Date.now()) {
  const previous = Number(lastShown);
  return !previous || now - previous >= day;
}

export function scheduleOffer({state, esc, ic, canShow}) {
  if (scheduled) return;
  scheduled = true;
  const deadline = Date.now() + 90_000;
  const show = () => {
    if (Date.now() > deadline) return;
    if (document.hidden || !canShow() || document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) {
      setTimeout(show, 4000);
      return;
    }
    const game = featuredOffer(state.games, state.favorites);
    const offer = game && gameOffer(game);
    if (!offer) return;
    try {
      if (!offerDue(localStorage.getItem(key))) return;
      localStorage.setItem(key, String(Date.now()));
    } catch { return; }
    const banner = document.createElement('aside');
    banner.className = 'promo-popover';
    banner.setAttribute('aria-label', 'Предложение BANKA AI');
    banner.innerHTML = `<div class="promo-art" aria-hidden="true"><img src="${esc(game.image)}" alt=""><span>−${offer.percent}%</span></div>
      <div class="promo-copy"><p class="promo-kicker">${ic('tag',14)} ВИТРИНА BANKA</p>
        <h2>${esc(game.title)}</h2>${offerMarkup(game,{compact:true})}
        <p class="promo-note">Демоцену показываем для примера. Актуальные цены — в магазине.</p>
        <div class="promo-actions"><a class="primary" href="#game/${esc(encodeURIComponent(game.id))}">Об игре ${ic('arrow',14)}</a>
          <a class="text-link" href="#offers">Все предложения</a></div>
      </div><button class="promo-close" type="button" aria-label="Закрыть предложение">${ic('x',18)}</button>`;
    function dismiss(restoreFocus = false) {
      const focused = banner.contains(document.activeElement);
      banner.remove();
      window.removeEventListener('hashchange', onRoute);
      if (restoreFocus && focused) document.querySelector('#content')?.focus({preventScroll:true});
    }
    const onRoute = () => dismiss();
    banner.querySelector('button').addEventListener('click', () => dismiss(true));
    banner.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(true); });
    banner.querySelectorAll('a').forEach(link => link.addEventListener('click', () => dismiss(true)));
    window.addEventListener('hashchange', onRoute);
    document.body.append(banner);
  };
  setTimeout(show, 8500);
}
