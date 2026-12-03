import { collectionGames, collectionUrl } from './public/collections.js';

const escape = value => String(value).replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
})[ch]);

export function collectionPreview(shell, key, gamesById) {
  const games = collectionGames(key, id => gamesById.get(id));
  const canonical = collectionUrl(games);
  const title = games.length ? games.map(g => g.title).join(' · ') + ' | BANKA AI' : 'Подборка недоступна · BANKA AI';
  const description = 'Подборка от друга. Открой карточки игр, сохрани понравившиеся и попроси напарника подобрать ещё.';
  const tags = games.length ? [
    ['og:type','website'], ['og:site_name','BANKA AI'], ['og:title',title],
    ['og:description',description], ['og:image',new URL(games[0].image,canonical).href],
    ['og:image:alt','Обложка игры ' + games[0].title], ['og:url',canonical],
  ].map(([name,value]) => `<meta property="${name}" content="${escape(value)}">`).join('\n') : '';
  const meta = `<title>${escape(title)}</title>\n<meta name="robots" content="noindex,follow">\n${tags}` +
    (canonical ? `\n<meta name="twitter:card" content="summary_large_image">\n<link rel="canonical" href="${escape(canonical)}">` : '');
  const html = shell.replace(/<title>[^<]*<\/title>/u, () => meta)
    .replace(/<meta name="description" content="[^"]*">/u, () => `<meta name="description" content="${games.length ? description : 'Проверь ссылку или открой каталог BANKA AI.'}">`);
  return {html, status:games.length ? 200 : 404};
}
