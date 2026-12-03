// Prices in this editorial selection are illustrative final RUB amounts per base game.
const solo = { min: 1, max: 1, localMax: 1, coop: false };
const duel = { min: 1, max: 2, localMax: 2, onlineMax: 2, versusMax: 2, coop: false, soloStory: true,
  note: 'Два соперника на одном экране или по сети. Сюжетный режим рассчитан на одного.' };
const consoles = ['PS4', 'PS5', 'Xbox One', 'Xbox Series', 'Switch'];

export const arcadeGames = [
  {
    id: 'tekken-8', title: 'TEKKEN 8', steamAppId: 1778820, aliases: ['Теккен 8', 'Текен 8', 'Теккен восемь'],
    genres: ['Файтинг'], tags: ['дуэли', 'PvP', 'соревновательная', 'локальный мультиплеер', 'бои один на один', 'комбо', 'сюжет'],
    summary: 'Дзин и Кадзуя сходятся в финале семейной войны. После сюжетной кампании можно выбрать бойца и перенести поединок на диван или в сетевой рейтинг.',
    players: duel, platforms: ['PC', 'PS5', 'Xbox Series'], platformSourceUrl: 'https://www.bandainamcoent.com/games/tekken-8',
    priceRub: 2790, hours: null, releaseYear: 2024,
    requirements: { cpu: 'Core i5-6600K / Ryzen 5 1600', gpu: 'GTX 1050 Ti / Radeon R9 380X', ramGB: 8, diskGB: 100, cpuTier: 3, gpuTier: 3 },
    guides: [{ topic: 'Как найти пропущенную контратаку в повторе?', keywords: ['контратака', 'контратаку', 'повтор', 'повторе', 'наказание', 'replay'], beginner: true,
      answer: 'Открой проигранный бой в My Replays & Tips. Дойди до подсказки о гарантированном ответном ударе. Возьми управление на этом моменте и несколько раз попробуй удар сразу после блока. На одну попытку игра отводит десять секунд.',
      sourceTitle: 'Bandai Namco · My Replays & Tips', sourceUrl: 'https://tk8.tekken-official.jp/en/mode/replay.php' }]
  },
  {
    id: 'guilty-gear-strive', title: 'GUILTY GEAR -STRIVE-', steamAppId: 1384160, aliases: ['Guilty Gear Strive', 'Гилти Гир Страйв', 'Гилти Гир', 'Гилти Гир Страйф', 'GGST'],
    genres: ['Файтинг'], tags: ['дуэли', 'PvP', 'соревновательная', 'локальный мультиплеер', 'бои один на один', 'комбо', 'аниме'],
    summary: 'Сол, Кай и другие бойцы встречаются на двухмерной арене. Прижатого к краю соперника можно пробить сквозь стену и продолжить бой на новой площадке.',
    players: { ...duel, note: 'В обычном Versus играют один на один, локально или по сети. Для одного есть аркадный режим.' },
    platforms: ['PC', ...consoles], platformSourceUrl: 'https://www.guiltygear.com/ggst/en/',
    priceRub: 990, hours: null, releaseYear: 2021,
    requirements: { cpu: 'Core i5-3450 / FX-4350', gpu: 'GTX 650 Ti / Radeon HD 6870', ramGB: 4, diskGB: 26, cpuTier: 2, gpuTier: 2 },
    guides: [{ topic: 'Где разучить первое комбо?', keywords: ['комбо', 'связку', 'тренировка', 'тренировке', 'combo maker'], beginner: true,
      answer: 'Открой Combo Maker и найди связку для новичков за своего персонажа. Отработай её там, затем зайди в Training и попробуй повторить с другой стороны экрана. Если пока трудно даже начать атаку, сначала пройди начальные задания Mission.',
      sourceTitle: 'Arc System Works · тренировочные режимы', sourceUrl: 'https://www.guiltygear.com/ggst/en/howto/mode/' }]
  },
  {
    id: 'super-blood-hockey', title: 'Super Blood Hockey', steamAppId: 532190, aliases: ['Супер Блад Хоккей', 'Супер Блад Хокки'],
    genres: ['Спорт', 'Аркада'], tags: ['хоккей', 'командный спорт', 'передачи и удары по воротам', 'PvP', 'кооператив', 'локальный мультиплеер', 'пиксельная', 'короткие сессии'],
    summary: 'Аркадный хоккей с силовыми приёмами и пиксельными драками. Можно собрать четверых у одного экрана, а между матчами управлять составом в режиме Franchise.',
    players: { min: 1, max: 4, localMax: 4, onlineMax: 1, versusMax: 4, pveMax: 4, coop: true, note: 'До четырёх человек на одном экране. В Steam удалённая игра использует Remote Play Together.' },
    platforms: ['PC', 'Linux', ...consoles], priceRub: 299, hours: null, releaseYear: 2017,
    requirements: { cpu: 'Два ядра, 2 ГГц', gpu: 'GeForce 8800 или аналог', ramGB: 2, diskGB: 0.3, cpuTier: 1, gpuTier: 2 },
    guides: [{ topic: 'Где попробовать ручное управление вратарём?', keywords: ['вратарь', 'вратаря', 'вратарём', 'ручное управление', 'испытание'], beginner: true,
      answer: 'Открой Challenge Mode и выбери испытание с ручным управлением вратарём. Для следующей тренировки попробуй сценарий «четверо против восьмерых»: в меньшинстве легче заметить, какие линии передач ты оставляешь открытыми.',
      sourceTitle: 'Steam · испытания Super Blood Hockey', sourceUrl: 'https://store.steampowered.com/app/532190/' }]
  },
  {
    id: 'tape-to-tape', title: 'Tape to Tape', steamAppId: 1566200, aliases: ['Тейп ту Тейп', 'Тэйп ту Тэйп'],
    genres: ['Спорт', 'Рогалик'], tags: ['хоккей', 'командный спорт', 'передачи и удары по воротам', 'кооператив', 'PvP', 'повторные забеги', 'аркада', 'локальный мультиплеер'],
    summary: 'После каждого хоккейного матча выбираешь маршрут и усиление для команды. Один забег можно пройти вместе на диване, а для отдельного матча собрать соперников в Play Now.',
    players: { min: 1, max: 10, localMax: 10, onlineMax: 1, versusMax: 10, pveMax: 4, coop: true, platformMax: { PS5: 4, 'Xbox Series': 4, Switch: 4 }, note: 'Локальная кампания для компании до четырёх. В Play Now на ПК до десяти человек могут сыграть друг против друга. Для игры с разных ПК есть Steam Remote Play Together.' },
    platforms: ['PC', 'PS5', 'Xbox Series', 'Switch'], platformSourceUrl: 'https://tapetotapegame.com/press/', priceRub: 590, hours: null, releaseYear: 2026,
    requirements: { cpu: 'Intel, четыре ядра, 2,6 ГГц', gpu: 'GeForce GT 750M, 2 ГБ', ramGB: 2, diskGB: 6, cpuTier: 2, gpuTier: 2 },
    guides: [{ topic: 'Как сыграть с другом на разных компьютерах?', keywords: ['с другом', 'разных компьютерах', 'по сети', 'пригласить', 'remote play'], beginner: true,
      answer: 'Хозяин запускает игру в Steam, открывает оверлей и отправляет другу приглашение Remote Play Together. После подключения выбирайте кооперативную кампанию или матч Play Now. Хозяин передаёт изображение игры, поэтому качество соединения влияет на задержку.',
      sourceTitle: 'Excellent Rectangle · совместная игра в Tape to Tape', sourceUrl: 'https://store.steampowered.com/app/1566200/' }]
  },
  {
    id: 'return-of-the-obra-dinn', title: 'Return of the Obra Dinn', steamAppId: 653530, aliases: ['Obra Dinn', 'Обра Динн', 'Возвращение Обра Динн', 'Обра Дин'],
    genres: ['Детектив', 'Головоломка'], tags: ['расследование', 'сюжет', 'улики', 'от первого лица', 'исследование', 'логика'],
    summary: 'Торговый корабль вернулся без экипажа. С помощью часов и судовой книги страховой следователь восстанавливает имена и судьбы людей по последним мгновениям их жизни.',
    platforms: ['PC', 'macOS', ...consoles], platformSourceUrl: 'https://obradinn.com/', players: solo, priceRub: 590, hours: 8, releaseYear: 2018,
    requirements: { cpu: 'Intel Core i5, 2 ГГц', gpu: 'Дискретная видеокарта', ramGB: 4, diskGB: 2, cpuTier: 2, gpuTier: 2 },
    guides: [{ topic: 'Как найти человека из воспоминания на рисунке?', keywords: ['портрет', 'рисунок', 'рисунке', 'книге', 'найти человека', 'силуэт'], beginner: true,
      answer: 'В воспоминании приблизь лицо человека и дождись белого контура. Открой книгу, пока контур виден. Для ещё не заполненной записи появится рисунок, на котором нужный человек выделен. Сверь с ним одежду и соседей в других воспоминаниях.',
      sourceTitle: 'Obra Dinn Wiki · работа с книгой', sourceUrl: 'https://obradinn.fandom.com/wiki/General' }]
  },
  {
    id: 'the-case-of-the-golden-idol', title: 'The Case of the Golden Idol', steamAppId: 1677770, aliases: ['Golden Idol', 'Голден Айдол', 'Дело золотого идола', 'Дело о золотом идоле'],
    genres: ['Детектив', 'Головоломка'], tags: ['расследование', 'сюжет', 'улики', 'дедукция', 'логика', 'инди'],
    summary: 'На каждой картине застыл момент загадочной смерти. По письмам, предметам и показаниям предстоит установить, кто перед тобой и при чём тут золотой идол.',
    platforms: ['PC', 'macOS', 'Linux', ...consoles], platformSourceUrl: 'https://www.dekudeals.com/items/the-case-of-the-golden-idol', players: solo, priceRub: 490, hours: 6, releaseYear: 2022,
    requirements: { cpu: 'Два ядра, 1,7 ГГц', gpu: 'Intel HD Graphics 3000', ramGB: 4, diskGB: 2, cpuTier: 1, gpuTier: 1 },
    guides: [{ topic: 'Как начать заполнять пропуски в деле?', keywords: ['пропуски', 'пропуск', 'слова', 'имена', 'улики', 'заполнять'], beginner: true,
      answer: 'Осмотри предметы и реплики, чтобы собрать слова для ответа. Начни с одного проверяемого факта, например кому принадлежит подписанное письмо. Заполни связанное с ним имя и вернись к сцене: теперь проще установить, кто мог совершить нужное действие.',
      sourceTitle: 'Game Developer · интервью с авторами об уликах и дедукции', sourceUrl: 'https://www.gamedeveloper.com/design/case-of-the-golden-idol' }]
  }
];
