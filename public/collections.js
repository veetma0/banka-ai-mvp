import { ic } from './icons.js';

const publicSite = 'https://banka-ai-mvp-production.up.railway.app/';
const maxGames = 3;
const validId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// The public URL and its in-app fragment use the same stable catalogue IDs.
export function collectionGames(key, getGame) {
  if (typeof key !== 'string' || key.length > 242) return [];
  const ids = key.split(',');
  if (ids.length > maxGames || !ids.every(id => id.length <= 80 && validId.test(id))) return [];
  return [...new Set(ids)].map(id => getGame(id)).filter(Boolean);
}

export function collectionUrl(games) {
  if (!games.length || games.length > maxGames || !games.every(g => typeof g?.id === 'string' && validId.test(g.id) && g.id.length <= 80)) return '';
  // Use the public app even when the sender is running a private preview or a local file.
  const url = new URL(publicSite);
  url.pathname = '/picks/' + games.map(g => g.id).join(',');
  return url.href;
}

export function collectionEntry(pathname, getGame) {
  if (pathname !== '/picks' && !pathname.startsWith('/picks/')) return null;
  const games = collectionGames(pathname.slice('/picks/'.length), getGame);
  return '/#picks/' + games.map(game => game.id).join(',');
}

export async function shareLink(url, device) {
  if (typeof device.share === 'function') {
    try {
      await device.share({title:'Подборка игр · BANKA AI', url});
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    if (device.clipboard?.writeText) {
      await device.clipboard.writeText(url);
      return 'copied';
    }
  } catch {
    // The browser may require the player to copy from a selected field.
  }
  return 'manual';
}

export function collectionMarkup(games, card) {
  if (!games.length) return `<section class="empty"><h1>Подборка недоступна</h1>
    <p>Проверь, что ссылка скопирована целиком, или выбери игру в каталоге.</p><a class="primary" href="#catalog">Открыть каталог</a></section>`;
  return `<section class="collection-view"><header class="page-head library-head">
    <div><h1>Подборка от друга</h1><p>Открой игру или сохрани её себе в избранное.</p></div>
    <a class="secondary" href="#home">${ic('game',17)} Подобрать свои игры</a></header>
    <div class="card-grid">${games.map(game => card(game)).join('')}</div></section>`;
}
