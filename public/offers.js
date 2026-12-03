const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });

export function gameOffer(game) {
  if (!Number.isFinite(game.priceRub) || game.priceRub <= 0) return null;
  const seed = [...game.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const percent = [15, 20, 25, 30, 35, 40][seed % 6];
  return { percent, previous: Math.round(game.priceRub / (1 - percent / 100)), current: game.priceRub };
}
export function offerMarkup(game, { compact = false } = {}) {
  if (game.status === 'upcoming') return '<span class="price-note">Скоро выйдет</span>';
  const offer = gameOffer(game);
  if (!offer)
    return '<span class="price-note">' + (game.priceRub === 0 ? 'Бесплатно' : 'Цена не подтверждена') + '</span>';
  return `<span class="deal ${compact ? 'compact' : ''}" aria-label="Демонстрационная скидка ${offer.percent} процентов"><span class="deal-tag">Демо −${offer.percent}%</span><s>${rubles.format(offer.previous)}</s><b>${rubles.format(offer.current)}</b></span>`;
}
