import { chartById, chartCheckedAt } from './catalog-chart.mjs';
import { trendA } from './catalog-trends-a.mjs';
import { trendB } from './catalog-trends-b.mjs';
import { trendC } from './catalog-trends-c.mjs';
import { premieres } from './catalog-premieres.mjs';
import { discoveryGames } from './catalog-discovery.mjs';
import { specialtyGames } from './catalog-specialties.mjs';
import { arcadeGames } from './catalog-arcade.mjs';
import { guidesById } from './guide-library.mjs';

// Reviewed on the date below. Prices are fixtures denominated in RUB, never live quotes.
// Requirements describe the Windows minimum. Performance tiers and play-time summaries
// support discovery; neither predicts an individual frame rate or completion time.
export const catalogAsOf = chartCheckedAt;

const solo = { min: 1, max: 1, coop: false, localMax: 1 };
const desktopAndConsoles = ['PC', 'PS4', 'PS5', 'Xbox One', 'Xbox Series'];
const desktopConsolesSwitch = [...desktopAndConsoles, 'Switch'];

function guide(topic, keywords, answer, sourceTitle, sourceUrl, steps) {
  return { topic, keywords, answer, sourceTitle, sourceUrl, ...(steps && { steps }) };
}

function requirements(cpu, gpu, ramGB, cpuTier, gpuTier, diskGB, extra = {}) {
  return { cpu, gpu, ramGB, cpuTier, gpuTier, diskGB, ...extra };
}

function record(game) {
  const steamUrl = game.steamAppId ? 'https://store.steampowered.com/app/' + game.steamAppId + '/' : null;
  return {
    status: 'available',
    checkedAt: catalogAsOf,
    storeUrl: steamUrl,
    sourceUrl: steamUrl,
    sourceTitle: 'Steam · страница издателя',
    image: '/assets/games/' + game.id + '.webp',
    priceType: game.priceRub == null ? 'unknown' : game.priceRub === 0 ? 'free' : 'demo',
    hoursSourceUrl: game.hours ? 'https://www.dekudeals.com/items/' + game.id : null,
    ...game,
    trend: game.trend ?? chartById.get(game.id) ?? (game.id === 'gta-vi' ? gtaTrend : null),
    guides: [...(game.guides ?? []), ...(guidesById[game.id] ?? [])]
  };
}

const gtaTrend = {
  kind: 'backloggd-trending',
  rank: null,
  position: 2,
  checkedAt: catalogAsOf,
  sourceTitle: 'Backloggd · Recently trending',
  sourceUrl: 'https://backloggd.com/',
  historyUrl: 'https://backloggd.com/games/grand-theft-auto-vi/'
};
const gtaRelease = 'https://www.rockstargames.com/VI/out-now';
const dishonoredStealth = 'https://blog.playstation.com/?p=183138';
const eldenEarlyGame = 'https://en.bandainamcoent.eu/elden-ring/news/elden-ring-early-game-tips';
const hadesTips = 'https://www.playstation.com/en-gb/games/hades/tips-and-tricks-to-survive-your-first-hades-encounters/';

export const games = [
  record({
    id: 'gta-vi',
    title: 'Grand Theft Auto VI',
    aliases: ['GTA VI', 'GTA 6', 'GTA6', 'ГТА 6', 'гта6', 'гта ви', 'гта 6', 'Grand Theft Auto 6'],
    genres: ['Экшен', 'Приключение'],
    tags: ['открытый мир', 'сюжет', 'криминал', 'город', 'вождение'],
    platforms: ['PS5', 'Xbox Series'],
    players: solo,
    hours: null,
    priceRub: null,
    requirements: null,
    releaseDate: '2026-11-19',
    releaseYear: 2026,
    summary: 'Джейсон и Люсия втянуты в заговор на юге Леониды. Их история связывает тесные улицы Вайс-Сити и дороги штата.',
    storeUrl: 'https://www.playstation.com/en-us/games/grand-theft-auto-vi/',
    sourceUrl: gtaRelease,
    sourceTitle: 'Rockstar Games · релиз',
    guides: [
      guide('На каких платформах вышла GTA VI?', ['платформ', 'вышла', 'релиз', 'ПК', 'Steam', 'системные требования', 'Xbox', 'PS5'], 'Rockstar выпустила GTA VI 19 ноября 2026 года на PlayStation 5 и Xbox Series X|S. В подтверждённом списке релиза нет версии для PC. Требования к компьютеру и покупку через Steam пока подтвердить нельзя.', 'Rockstar Games · релиз GTA VI', gtaRelease)
    ]
  }),
  record({
    id: 'dishonored-2',
    steamAppId: 403640,
    title: 'Dishonored 2',
    aliases: ['Dishonored II', 'Dishonoured 2', 'Dishonerd 2', 'dishonerd2', 'Дизонорд 2', 'Дизоноред 2', 'Дисхоноред 2', 'дизонорд', 'дизоноред', 'Дисонорд'],
    genres: ['Стелс', 'Экшен'],
    tags: ['сюжет', 'стимпанк', 'от первого лица', 'иммерсивный сим', 'свобода выбора', 'атмосфера', 'альтернативные маршруты', 'стелс', 'сверхспособности', 'нелетальное прохождение'],
    platforms: desktopAndConsoles,
    players: solo,
    hours: 12.5,
    hoursSourceUrl: 'https://www.gog.com/en/game/dishonored_2',
    priceRub: 899,
    requirements: requirements('Core i5-2400 / FX-8320', 'GTX 660 2 ГБ / HD 7970 3 ГБ', 8, 2, 2, 60),
    releaseYear: 2016,
    summary: 'Выбери Эмили или Корво и проберись через Карнаку. В особняк можно проникнуть через окно, а главную цель устранить, никого не убив.',
    guides: [
      guide('Как пройти Механический особняк и оставить Джиндоша в живых?', ['особняк', 'Джиндош', 'Джиндоша', 'механическ', 'электрошок', 'Джиндо́ш', 'Джиндош без убийства'], 'В лаборатории оглуши Джиндоша и посади его в кресло электрошоковой машины. На пульте первого отсека выбери «Оптика» (Optics), на втором — «Анатомия» (Anatomy). Когда освободится питание, потяни рычаг у кресла. Это нелетальный вариант цели.', 'GameFAQs · миссия The Clockwork Mansion', 'https://gamefaqs.gamespot.com/ps4/168516-dishonored-2/faqs/74246?page=2', ['В лаборатории оглуши Джиндоша и посади его в кресло электрошоковой машины.', 'На пульте первого отсека выбери «Оптика» (Optics), на втором — «Анатомия» (Anatomy).', 'Когда освободится питание, потяни рычаг у кресла. Джиндош останется жив.']),
      guide('Как начать играть скрытно?', ['стелс', 'скрытность', 'скрытно', 'незаметно', 'новичку', 'для начинающих', 'низкий хаос'], 'Корво может обойти патруль с помощью «Переноса», а Эмили — проскользнуть мимо стражи с помощью «Лёгкой тени». Если мимо стражников трудно пройти, Эмили может связать их способностью «Домино» и усыпить одного дротиком: эффект передастся связанным целям.', 'PlayStation Blog · способности Корво и Эмили', dishonoredStealth)
    ]
  }),
  record({
    id: 'cyberpunk-2077',
    steamAppId: 1091500,
    title: 'Cyberpunk 2077',
    aliases: ['Cyberpunk', 'Киберпанк', 'Киберпанк 2077', 'киберпанке', 'сайберпанк'],
    genres: ['RPG', 'Экшен'],
    tags: ['сюжет', 'киберпанк', 'открытый мир', 'от первого лица', 'город', 'свобода выбора', 'научная фантастика', 'стрельба', 'сборка билда', 'диалоги', 'взлом'],
    platforms: [...desktopAndConsoles, 'Switch 2'],
    players: solo,
    hours: 26,
    priceRub: 2990,
    requirements: requirements('Core i7-6700 / Ryzen 5 1600', 'GTX 1060 6 ГБ / RX 580 8 ГБ / Arc A380', 12, 4, 3, 70, { ssd: true }),
    releaseYear: 2020,
    summary: 'Собери свою версию наёмника Ви и исследуй Найт-Сити. Нелегальные импланты, контракты и выбор союзников меняют путь через историю.',
    guides: [
      guide('С чего начать, если на ПК проседает FPS?', ['FPS', 'фпс', 'лаги', 'лагает', 'тормозит', 'фризы', 'графика', 'графики', 'производительност', 'оптимизац', 'настройки'], 'Сверь ПК с минимальными требованиями и проверь, что игра стоит на SSD. В «Настройки → Графика» запусти тест производительности и сохрани результат. Обнови видеодрайвер и повтори тот же тест. Если проблема появилась сразу после обновления драйвера, поддержка рекомендует вернуться к предыдущей версии.', 'CD PROJEKT RED · диагностика производительности', 'https://support.cdprojektred.com/en/cyberpunk/pc/sp-technical/issue/1775/performance-issues-3', ['Сверь ПК с минимальными требованиями и проверь, что игра стоит на SSD.', 'В «Настройки → Графика» запусти тест производительности и сохрани результат.', 'Обнови видеодрайвер и повтори тест. Если проблема появилась сразу после обновления, вернись к предыдущей версии драйвера.']),
      guide('Как собрать билд нетраннера и сбросить очки?', ['билд', 'билды', 'нетраннер', 'нетраннера', 'прокачка', 'прокачку', 'перки', 'атрибуты', 'очки характеристик'], 'Для нетраннера посмотри ветку интеллекта и способность «Разгон» (Overclock). Примерь распределение очков в официальном планировщике до прокачки. В системе версии 2.0+ очки отдельных способностей можно вернуть бесплатно, а сброс характеристик доступен один раз. Эта схема относится к современным версиям игры.', 'CD PROJEKT RED · изменения системы развития 2.0', 'https://www.cyberpunk.net/en/news/49060/update-2-0')
    ]
  }),
  record({
    id: 'it-takes-two',
    steamAppId: 1426210,
    title: 'It Takes Two',
    aliases: ['Ит тейкс ту', 'Ит тэйкс ту', 'it takes 2', 'ittakes2'],
    genres: ['Приключение', 'Платформер'],
    tags: ['кооператив', 'сюжет', 'головоломки', 'для двоих', 'разделённый экран', 'семейная', 'совместные головоломки', 'платформинг'],
    platforms: [...desktopConsolesSwitch, 'Switch 2'],
    players: { min: 2, max: 2, coop: true, localMax: 2 },
    hours: 13,
    coopHours: 13,
    priceRub: 1390,
    requirements: requirements('Core i3-2100T / FX-6100', 'GTX 660 / Radeon R7 260X', 8, 2, 2, 50),
    releaseYear: 2021,
    summary: 'Два игрока ведут Коди и Мэй через мир, где всё стало гигантским. В каждой главе у пары новые способности, которые работают только вместе.',
    guides: [
      guide('Как пригласить друга без второй копии игры?', ['пригласить', 'приглашение', 'друга', 'другом', 'двоих', 'две копии', 'вторую копию', 'без покупки', 'friend', 'пропуск', 'кооператив', 'вдвоём'], 'Если у тебя полная версия, попроси друга скачать бесплатный Friend’s Pass в магазине совместимой платформы. Затем открой главное меню и пригласи его в сетевую игру. Чтобы попробовать первую главу вдвоём, полная версия вообще не нужна. Для остальной кампании достаточно одной покупки на пару.', 'EA · официальный FAQ Friend’s Pass', 'https://www.ea.com/games/it-takes-two/it-takes-two/faq', ['Попроси друга установить Friend’s Pass в магазине совместимой платформы.', 'Запусти полную версию, открой сетевую игру и отправь другу приглашение.', 'Друг принимает приглашение со своей копией Friend’s Pass. Для продолжения после первой главы полной версией должен владеть хотя бы один из вас.'])
    ]
  }),
  record({
    id: 'hades',
    steamAppId: 1145360,
    title: 'Hades',
    aliases: ['Hades 1', 'Хадес', 'Хейдес', 'Хэйдес', 'Аид', 'Хадесе'],
    genres: ['Рогалик', 'Экшен'],
    tags: ['сюжет', 'мифология', 'рогалайт', 'короткие забеги', 'инди', 'изометрия', 'повторные забеги', 'сборка билда', 'бой с уклонениями'],
    platforms: desktopConsolesSwitch,
    players: solo,
    hours: 23.5,
    priceRub: 799,
    requirements: requirements('Два ядра, 2,4 ГГц', '1 ГБ видеопамяти, DirectX 10+', 4, 1, 1, 15),
    releaseYear: 2020,
    summary: 'Загрей снова пытается сбежать из царства Аида. Каждый забег приносит новый набор даров, а дома после поражения продолжаются разговоры и история.',
    guides: [
      guide('Что прокачать для первого побега?', ['прокачка', 'прокачать', 'билд', 'новичку', 'для начинающих', 'зеркало', 'сувенир', 'экипировка', 'как начать', 'с чего начать'], 'В Зеркале ночи возьми «Неповиновение смерти» (Death Defiance): он позволит пережить смертельный удар. Подари Церберу нектар и надень полученный ошейник перед следующим забегом, чтобы начать с большим запасом здоровья. Альтернатива — сувенир от Скелли, который воскрешает один раз за забег.', 'PlayStation · стартовые улучшения и сувениры', hadesTips),
      guide('Как облегчить сложные забеги?', ['режим бога', 'god mode', 'сложно', 'сложность', 'не получается', 'умираю'], 'В настройках включи «Режим бога». Загрей станет устойчивее к урону, а после каждой новой гибели при включённом режиме защита будет расти. Так можно продолжать сюжет и разучивать атаки противников.', 'Supergiant Games · FAQ Hades', 'https://www.supergiantgames.com/blog/hades-faq/')
    ]
  }),
  record({
    id: 'elden-ring',
    steamAppId: 1245620,
    title: 'Elden Ring',
    aliases: ['Элден Ринг', 'Эльден Ринг', 'Элденринг', 'Элден Ринге', 'Элден', 'Элдэн Ринг'],
    genres: ['RPG', 'Экшен'],
    tags: ['soulslike', 'фэнтези', 'открытый мир', 'боссы', 'сложная', 'кооператив', 'исследование', 'бой с уклонениями', 'сборка билда', 'ближний бой'],
    platforms: desktopAndConsoles,
    players: { min: 1, max: 3, coop: true, localMax: 1, note: 'Хозяин мира и до двух призванных союзников для отдельных участков.' },
    hours: 60,
    priceRub: 3490,
    requirements: requirements('Core i5-8400 / Ryzen 3 3300X', 'GTX 1060 3 ГБ / RX 580 4 ГБ', 12, 4, 3, 60),
    releaseYear: 2022,
    summary: 'В Междуземье можно уйти от неподдающегося босса, исследовать подземелье и вернуться с новым оружием. Для трудных участков можно призвать союзников.',
    guides: [
      guide('Как победить Маргита?', ['Маргит', 'Маргита', 'Margit', 'Падшее Знамение'], 'Не пытайся перехватить каждый взмах посоха: Маргит умеет задерживать удар и продолжать серию. Держи дистанцию, когда он достаёт светящийся молот. Вымани прыжок и перекатись ему навстречу прямо перед приземлением. После переката успеешь нанести одну-две атаки и сохранить выносливость для отхода.', 'PC Gamer · разбор атак Маргита', 'https://www.pcgamer.com/elden-ring-margit-the-fell-omen-guide/'),
      guide('Как пережить вторую фазу Малении?', ['Маления', 'Малении', 'Малению', 'Маленья', 'Malenia', 'алая эония'], 'Попадания мечом лечат Малению даже через поднятый щит. Уклоняйся от серий и отвечай после их окончания. Вторую фазу она начинает падением и раскрытием цветка: уйди от места приземления и выйди из тумана алой гнили. Вернись в ближний бой после рассеивания облака.', 'GamesRadar+ · бой с Маленией', 'https://www.gamesradar.com/elden-ring-malenia-boss-fight-how-to-beat-blade-miquella-goddess-rot/'),
      guide('Как усилить персонажа в начале игры?', ['прокачка', 'прокачать', 'билд', 'экипировка', 'оружие', 'новичку', 'начинающих', 'с чего начать', 'живучесть', 'кузнечные камни'], 'Если погибаешь за пару ударов, вложи руны в жизненную силу (Vigor) у места благодати. Для урона сначала улучши оружие: кузнечные камни встречаются в шахтах Замогилья. Обычное оружие на первых ступенях можно усилить на столе в храме Элле, затем — у кузнеца Хью в крепости Круглого стола.', 'Bandai Namco · советы для начала игры', eldenEarlyGame)
    ]
  }),
  record({
    id: 'portal-2',
    steamAppId: 620,
    title: 'Portal 2',
    aliases: ['Портал 2', 'Portal II', 'Портал два', 'Портале 2'],
    genres: ['Головоломка', 'Приключение'],
    tags: ['кооператив', 'сюжет', 'юмор', 'научная фантастика', 'для двоих', 'от первого лица', 'разделённый экран', 'совместные головоломки', 'головоломки', 'порталы'],
    platforms: ['PC', 'Xbox One', 'Xbox Series', 'Switch'],
    players: { min: 1, max: 2, coop: true, localMax: 2, note: 'Отдельные одиночная и кооперативная кампании.' },
    hours: 8.5,
    coopHours: 6,
    coopHoursSourceUrl: 'https://en.wikipedia.org/wiki/Portal_2',
    priceRub: 390,
    requirements: requirements('Pentium 4 3 ГГц / Dual Core 2 ГГц', 'Radeon X800 / GeForce 7600 / Intel HD 2000, 128 МБ', 2, 1, 1, 8),
    releaseYear: 2011,
    summary: 'Открывай проходы в стенах лаборатории Aperture и перенаправляй инерцию, лазеры и кубы. Для двух игроков есть отдельная кампания с четырьмя порталами.',
    guides: [
      guide('Как синхронизировать действия в кооперативе?', ['кооператив', 'напарник', 'другом', 'вдвоём', 'таймер', 'метка', 'метку', 'пинг', 'синхронно'], 'Укажи инструментом меток на поверхность, куда партнёру нужно поставить портал. Если оба должны нажать кнопку или прыгнуть одновременно, запусти через тот же инструмент общий обратный отсчёт. На экране обоих игроков появится один сигнал к действию.', 'Portal Wiki · Ping Tool', 'https://theportalwiki.com/wiki/Ping_Tool')
    ]
  }),
  record({
    id: 'deep-rock-galactic',
    steamAppId: 548430,
    title: 'Deep Rock Galactic',
    aliases: ['DRG', 'Дип Рок Галактик', 'Дипрок', 'Дип рок'],
    genres: ['Шутер', 'Экшен'],
    tags: ['кооператив', 'от первого лица', 'научная фантастика', 'командная', 'пещеры', 'короткие миссии', 'стрельба', 'добыча ресурсов', 'герои', 'классы'],
    platforms: desktopAndConsoles,
    players: { min: 1, max: 4, coop: true, localMax: 1 },
    hours: null,
    priceRub: 749,
    requirements: requirements('Core i5 3-го поколения или аналог', 'GTX 660 / Radeon HD 7870', 6, 2, 2, 3),
    releaseYear: 2020,
    summary: 'Команда космических шахтёров отправляется на вылазки в разрушаемые пещеры. Четыре класса делят разведку, добычу, оборону и прокладку пути.',
    guides: [
      guide('Какие классы взять вдвоём?', ['класс', 'классы', 'билд', 'напарник', 'напарника', 'вдвоём', 'новичку', 'двоих', 'разведчик', 'инженер'], 'Возьмите инженера и разведчика. Когда заметите жилу под потолком, инженер ставит платформу под залежью, а разведчик цепляется крюком и приземляется на платформу. Так один добывает руду наверху, пока второй прикрывает его турелью снизу.', 'Deep Rock Galactic Wiki · возможности инженера', 'https://deeprockgalactic.wiki.gg/wiki/Engineer')
    ]
  }),
  record({
    id: 'stardew-valley',
    steamAppId: 413150,
    title: 'Stardew Valley',
    aliases: ['Стардью', 'Stardew', 'Стардью Валли', 'Стардью Вэлли', 'Стардев Вэлли'],
    genres: ['Симулятор', 'RPG'],
    tags: ['кооператив', 'ферма', 'пиксельная', 'спокойная', 'песочница', 'инди', 'разделённый экран', 'выращивание культур', 'рыбалка', 'крафт'],
    platforms: [...desktopConsolesSwitch, 'Switch 2'],
    players: { min: 1, max: 8, coop: true, localMax: 4, localPlatformMax: { Switch: 2 }, platformMax: { PC: 8, 'PS4': 4, 'PS5': 4, 'Xbox One': 4, 'Xbox Series': 4, Switch: 4, 'Switch 2': 8 }, note: 'По сети до 8 на PC и Switch 2, на остальных перечисленных консолях — до 4.' },
    hours: null,
    priceRub: 549,
    requirements: requirements('2 ГГц', '256 МБ видеопамяти, Shader Model 3.0+', 2, 1, 1, 0.5),
    releaseYear: 2016,
    summary: 'Старая ферма превращается в общее хозяйство. Выбирай свой ритм: сажать урожай, рыбачить, ходить в шахту и знакомиться с соседями.',
    guides: [
      guide('Что посадить в первую весну?', ['новичку', 'начинающих', 'с чего начать', 'первый день', 'весна', 'весну', 'пастернак', 'урожай', 'семена', 'посадить'], 'На стандартной ферме забери в доме стартовые 15 семян пастернака. Вскопай рядом с домом 15 клеток, посей и поливай каждый сухой день. Урожай созреет через четыре дня роста. На ферме «Луга» стартовый набор отличается.', 'Stardew Valley Wiki · семена пастернака', 'https://stardewvalleywiki.com/Parsnip_Seeds'),
      guide('Сколько друзей можно пригласить на ферму?', ['сколько игроков', 'кооператив', 'мультиплеер', 'по сети', 'восьмером', 'друзей', 'друзьями'], 'По сети на PC и Switch 2 можно играть компанией до восьми человек. На Switch первого поколения, PS4 и Xbox One предел — четыре. Хозяину нужна свободная хижина на ферме для каждого нового помощника.', 'Stardew Valley Wiki · сетевой режим', 'https://stardewvalleywiki.com/Multiplayer')
    ]
  }),
  record({
    id: 'outer-wilds',
    steamAppId: 753640,
    title: 'Outer Wilds',
    aliases: ['Аутер Вайлдс', 'Оутер Вайлдс', 'Аутер Уайлдс', 'аутер вайлдз'],
    genres: ['Приключение', 'Головоломка'],
    tags: ['сюжет', 'космос', 'открытый мир', 'научная фантастика', 'тайна', 'исследование', 'временная петля', 'космические полёты', 'головоломки', 'история через окружение'],
    platforms: desktopConsolesSwitch,
    players: solo,
    hours: 17,
    priceRub: 1090,
    requirements: requirements('Core i5-2300 / FX-4350', 'GTX 660 2 ГБ / Radeon HD 7870 2 ГБ', 6, 2, 2, 8),
    releaseYear: 2019,
    summary: 'Маленькая звёздная система живёт во временной петле. Снаряжение уже на борту: продвижение зависит от того, какие связи ты заметишь между находками.',
    guides: [
      guide('Куда лететь дальше без спойлеров?', ['новичку', 'куда лететь', 'что дальше', 'что делать', 'застрял', 'без спойлеров', 'журнал', 'слухи', 'звёздочка'], 'Открой бортовой журнал и переключи его в режим слухов. Выбери знакомую запись и проследи связь с соседней: она подскажет следующий вопрос. Оранжевая звёздочка означает, что на месте осталось что-то исследовать. Это позволяет выбрать направление без сюжетных спойлеров.', 'Outer Wilds Wiki · журнал и метки', 'https://www.outer-wilds.wiki/guide/outer-wilds-beginner-tips')
    ]
  }),
  record({
    id: 'celeste',
    steamAppId: 504230,
    title: 'Celeste',
    aliases: ['Селеста', 'Селест', 'Селесте', 'Селести'],
    genres: ['Платформер', 'Приключение'],
    tags: ['сюжет', 'пиксельная', 'инди', 'сложная', 'короткая', '2D', 'точный платформинг', 'рывок', 'быстрый перезапуск'],
    platforms: desktopConsolesSwitch,
    players: solo,
    hours: 8.5,
    priceRub: 449,
    requirements: requirements('Core i3 M380', 'Intel HD 4000', 2, 1, 1, 1.2),
    releaseYear: 2018,
    summary: 'Мэдлин взбирается на гору через короткие платформенные испытания. Быстрые перезапуски помогают пробовать новый маршрут после каждого падения.',
    guides: [
      guide('Как упростить сложный участок?', ['сложно', 'сложность', 'не получается', 'сложный участок', 'прыжок', 'рывок', 'помощь', 'assist mode', 'новичку'], 'Включи Assist Mode для своего сохранения. Начни со снижения скорости игры: появится время увидеть траекторию и выбрать момент рывка. Если трудность именно в удержании стены, включи бесконечную выносливость. Эти опции настраиваются отдельно.', 'Game Accessibility Guidelines · настройки Celeste', 'https://gameaccessibilityguidelines.com/celeste-assist-mode/')
    ]
  }),
  record({
    id: 'control-ultimate-edition',
    steamAppId: 870780,
    title: 'Control Ultimate Edition',
    aliases: ['Control', 'Контрол', 'Контроль', 'Контроле', 'control ultimate'],
    genres: ['Экшен', 'Приключение'],
    tags: ['сюжет', 'мистика', 'атмосфера', 'научная фантастика', 'от третьего лица', 'шутер', 'исследование', 'стрельба', 'сверхспособности'],
    platforms: desktopAndConsoles,
    players: solo,
    hours: 12.5,
    hoursSourceUrl: 'https://www.gog.com/en/game/control_ultimate_edition',
    priceRub: 990,
    requirements: requirements('Core i5-4690 / FX-4350', 'GTX 780 / Radeon R9 280X', 8, 3, 3, 42),
    releaseYear: 2020,
    summary: 'Джесси исследует меняющуюся штаб-квартиру Федерального бюро контроля. В сражениях пригодятся и табельное оружие, и предметы, поднятые телекинезом.',
    guides: [
      guide('Как настроить сложность и прицеливание?', ['сложность', 'сложно', 'прицел', 'помощь', 'новичку', 'энергия', 'настройки', 'Assist Mode'], 'Открой параметры Assist Mode. Если часто кончается энергия для телекинеза, увеличь скорость её восстановления. Если сложно наводиться в движении, включи Aim Snap — при прицеливании камера захватит цель. Получаемый урон и перезарядку оружия можно настроить отдельно.', 'Remedy · настройки Assist Mode', 'https://legacy.controlgame.com/de/control-august-update-notes/')
    ]
  }),
  ...[...trendA, ...trendB, ...trendC, ...premieres].map(record),
  ...[...discoveryGames, ...specialtyGames, ...arcadeGames].map(game => record({ ...game, editorialPick: true }))
];
