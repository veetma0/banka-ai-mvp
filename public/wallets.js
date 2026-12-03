const wallets = [
  { id: 'steam', name: 'Steam', action: 'Пополнить Steam', matches: game => Boolean(game.steamAppId) && game.platforms.includes('PC') },
  { id: 'playstation', name: 'PlayStation', action: 'Карта PlayStation Store', matches: game => game.platforms.some(p => /^PS[45]$/.test(p)) },
  { id: 'xbox', name: 'Xbox', action: 'Карта Xbox', matches: game => game.platforms.some(p => p === 'Xbox One' || p === 'Xbox Series') },
  { id: 'nintendo', name: 'Nintendo', action: 'Карта Nintendo eShop', matches: game => game.platforms.some(p => p.startsWith('Switch')) },
];

export function gameWallets(game) {
  if (game.status !== 'available' || game.priceRub === 0 || !Array.isArray(game.platforms)) return [];
  const sale = game.ownedOnlyPlatforms ? {...game, platforms:game.platforms.filter(p => !game.ownedOnlyPlatforms.includes(p))} : game;
  return wallets.filter(wallet => wallet.matches(sale));
}

export function preferredWallet(available, platform = '') {
  if (typeof platform !== 'string') return available[0];
  const id = /^(?:PS|PlayStation)/.test(platform) ? 'playstation' : platform.startsWith('Xbox') ? 'xbox' : platform.startsWith('Switch') ? 'nintendo' : 'steam';
  return available.find(item => item.id === id) || available[0];
}

export function purchaseOptions(game, requestedPlatform) {
  const platforms = game.platforms || [];
  const platform = platforms.find(item => item === requestedPlatform ||
    (requestedPlatform === 'PlayStation' && /^PS[45]$/.test(item)) ||
    (requestedPlatform === 'Xbox' && item.startsWith('Xbox'))) || platforms[0] || '';
  const ownedOnly = Boolean(game.ownedOnlyPlatforms?.includes(platform));
  const wallets = Number.isFinite(game.priceRub) && game.priceRub > 0 && !ownedOnly ? gameWallets(game) : [];
  return {platform, ownedOnly, wallets, wallet:preferredWallet(wallets, platform), freeStore:freeGameStore(game, platform)};
}

export function walletUrl(wallet, gameId) {
  const dest = new URL(wallet.id, 'https://bankapay.ru/catalog/');
  dest.search = new URLSearchParams({ utm_source: 'banka_ai', utm_medium: 'referral', utm_campaign: 'game_recommendation', utm_content: gameId });
  return dest.href;
}

// Each target is the base game for the console, including the native generation where
// the publisher lists separate products. US product pages identify the edition.
const ps = slug => 'https://www.playstation.com/en-us/games/' + slug + '/';
const psProduct = id => 'https://store.playstation.com/en-us/product/' + id + '/';
const xbox = path => 'https://www.xbox.com/en-US/games/store/' + path;
const nintendo = slug => 'https://www.nintendo.com/us/store/products/' + slug + '/';
const freeEditions = {
  predecessor: {PS5:'https://store.playstation.com/en-us/concept/10003763', xbox:xbox('predecessor/9NKVBTRRWH6V')},
  'smite-2': {PS5:'https://store.playstation.com/en-us/concept/10009245', xbox:'https://www.xbox.com/en-US/games/store/p/9NV8W1KJSQLL'},
  'pubg-battlegrounds': {playstation:psProduct('UP5082-PPSA27363_00-PUBGPS5000000000'), xbox:xbox('pubg-battlegrounds/C0MN5DN8KR3F')},
  'apex-legends': {playstation:ps('apex-legends'), xbox:xbox('-/BV9ML45J2Q5V'), 'Switch 2':nintendo('apex-legends-switch-2')},
  'delta-force': {playstation:ps('delta-force'), xbox:xbox('delta-force/9NRMZXGKP4NM')},
  'war-thunder': {PS4:psProduct('UP4432-CUSA00224_00-WARTHUNDER000000'), PS5:psProduct('UP4432-PPSA01950_00-2173548409910606'), xbox:xbox('war-thunder/BX1DTCBD1HXJ')},
  warframe: {playstation:ps('warframe'), xbox:xbox('warframe/BPS3XF74B9V1'), Switch:nintendo('warframe-switch'), 'Switch 2':'https://www.warframe.com/en/news/warframe-on-switch-2-available-now'},
  'rainbow-six-siege': {PS4:psProduct('UP0001-CUSA01800_00-R6SIEGEFREEACESS'), PS5:psProduct('UP0001-PPSA01396_00-R6SIEGEFREEACESS'), xbox:'https://www.xbox.com/en-us/games/store/p/9P4837D6TSFD'},
  'naraka-bladepoint': {playstation:ps('naraka-bladepoint'), xbox:xbox('naraka-bladepoint/9P8SQQJ5T94B')},
  'marvel-rivals': {playstation:ps('marvel-rivals'), xbox:xbox('marvel-rivals/9N8PMW7QMD3D')},
  overwatch: {playstation:ps('overwatch'), xbox:xbox('game/C1C4DZJPBC2V'), Switch:nintendo('overwatch-switch'), 'Switch 2':nintendo('overwatch-switch-2')},
  'path-of-exile': {PS4:psProduct('UP4781-CUSA11924_00-GGGPS4GAMEFULL01'), PS5:psProduct('UP4781-PPSA21416_00-GGGPS5GAMEFULL01'), xbox:xbox('path-of-exile/BWC95BZPFBS7')},
  'the-sims-4': {playstation:ps('the-sims-4'), xbox:xbox('the-sims-4/C08JXNK0VG5L'), macOS:'https://help.ea.com/en/articles/the-sims/the-sims-4/base-game-install/'}
};

export function freeGameStore(game, preferredPlatform = '') {
  if (game.status !== 'available' || game.priceRub !== 0) return null;
  const platforms = game.platforms || [];
  const platform = platforms.includes(preferredPlatform) ? preferredPlatform : platforms[0] || '';
  const targets = freeEditions[game.id] || {};
  const family = platform.startsWith('PS') ? 'playstation' : platform.startsWith('Xbox') ? 'xbox' : platform;
  const url = targets[platform] || targets[family];
  if (!url) {
    const steam = ['PC','macOS','Linux'].includes(platform) && game.steamAppId && game.storeUrl;
    return steam ? {url:game.storeUrl, label:'Открыть в Steam'} : null;
  }
  if (url.startsWith('https://www.warframe.com/')) return {url,label:'Версия для Switch 2'};
  if (platform === 'macOS') return {url,label:'Установка на Mac'};
  const store = {playstation:'PlayStation Store', xbox:'Xbox Store', Switch:'Nintendo eShop', 'Switch 2':'Nintendo eShop'}[family];
  return {url,label:'Открыть в ' + store};
}

export function paymentNote(game, wallet) {
  const edition = wallet.id === 'nintendo' && game.id === 'portal-2' ? 'На Switch игра входит в Portal: Companion Collection. ' :
    wallet.id === 'nintendo' && game.id === 'cyberpunk-2077' ? 'На Switch 2 продаётся Ultimate Edition. ' :
    ['playstation','xbox'].includes(wallet.id) && game.id === 'rust' ? 'На консолях продаётся Rust Console Edition. ' : '';
  return edition + 'Перед пополнением проверь игру и цену в магазине своего региона.';
}
