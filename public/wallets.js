const wallets = [
  { id: 'steam', name: 'Steam', action: 'Пополнить Steam', matches: game => Boolean(game.steamAppId) && game.platforms.includes('PC') },
  { id: 'playstation', name: 'PlayStation', action: 'Карта PlayStation Store', matches: game => game.platforms.some(p => /^PS[45]$/.test(p)) },
  { id: 'xbox', name: 'Xbox', action: 'Карта Xbox', matches: game => game.platforms.some(p => p.startsWith('Xbox')) },
  { id: 'nintendo', name: 'Nintendo', action: 'Карта Nintendo eShop', matches: game => game.platforms.some(p => p.startsWith('Switch')) },
];

export function gameWallets(game) {
  if (game.status !== 'available' || game.priceRub === 0) return [];
  return wallets.filter(wallet => wallet.matches(game));
}

export function preferredWallet(available, platform = '') {
  if (typeof platform !== 'string') return available[0];
  const id = /^PS/.test(platform) ? 'playstation' : platform.startsWith('Xbox') ? 'xbox' : platform.startsWith('Switch') ? 'nintendo' : 'steam';
  return available.find(item => item.id === id) || available[0];
}

export function walletUrl(wallet, gameId) {
  const dest = new URL(wallet.id, 'https://bankapay.ru/catalog/');
  dest.search = new URLSearchParams({ utm_source: 'banka_ai', utm_medium: 'referral', utm_campaign: 'game_recommendation', utm_content: gameId });
  return dest.href;
}
