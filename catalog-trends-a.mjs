// Fields describe the main PC release, with console differences noted where relevant.
// players.max is the supported party size in the stated activity, not the server population.
const pc = ['PC'];
const modern = ['PC', 'PS5', 'Xbox Series'];
const consoles = ['PC', 'PS4', 'PS5', 'Xbox One', 'Xbox Series'];

function minimum(cpu, gpu, ramGB, diskGB, cpuTier, gpuTier, ssd = false) {
  return { cpu, gpu, ramGB, diskGB, cpuTier, gpuTier, ssd };
}

function party(max, coop, note, extra = {}) {
  return { min: 1, max, coop, localMax: 1, note, ...extra };
}

export const trendA = [
  {
    id: 'dota-2', steamAppId: 570, chartRank: 1, title: 'Dota 2',
    aliases: ['Дота', 'Дота 2', 'Дотка', 'Dota', 'Dota2'],
    genres: ['MOBA', 'Стратегия'],
    tags: ['командный PvP', 'линии', 'фарм', 'сборка билда', 'герои', 'изометрия', 'соревновательная'],
    summary: 'Две команды по пять героев защищают свои линии и пытаются разрушить базу противника. Золото с крипов превращается в предметы, на которых строится роль героя.',
    platforms: pc, players: party(5, false, 'Команда из пяти героев в обычном матче.', { squadMax: 5 }),
    priceRub: 0, hours: null, requirements: minimum('Два ядра, 2,8 ГГц', 'GeForce 8600/9600GT или Radeon HD 2600/3600', 4, 60, 1, 1),
    modeSourceUrl: 'https://www.dota2.com/home'
  },
  {
    id: 'counter-strike-2', steamAppId: 730, chartRank: 2, title: 'Counter-Strike 2',
    aliases: ['CS2', 'CS 2', 'КС2', 'КС 2', 'контр страйк', 'контр-страйк', 'кс го'],
    genres: ['Шутер', 'Тактика'],
    tags: ['командный PvP', 'тактический шутер', 'от первого лица', 'стрельба', 'экономика раундов', 'обезвреживание бомбы', 'соревновательная'],
    summary: 'Перед раундом команда решает, сколько потратить на экипировку. Для победы важны короткие выходы с напарником, контроль участка карты и выполнение цели раунда.',
    platforms: pc, players: party(5, false, 'Пять человек в команде Premier, два в режиме «Напарники».', { squadMax: 5 }),
    priceRub: 0, hours: null, requirements: minimum('Core i5-750 или аналог, 4 аппаратных потока', '1 ГБ видеопамяти, DirectX 11 и Shader Model 5.0', 8, 85, 2, 1),
    modeSourceUrl: 'https://www.counter-strike.net/cs2'
  },
  {
    id: 'pubg-battlegrounds', steamAppId: 578080, chartRank: 3, title: 'PUBG: BATTLEGROUNDS',
    aliases: ['PUBG', 'Пабг', 'Пубг', 'PlayerUnknown’s Battlegrounds'],
    genres: ['Шутер', 'Королевская битва'],
    tags: ['королевская битва', 'командный PvP', 'стрельба', 'поиск снаряжения', 'сужающаяся зона', 'транспорт'],
    summary: 'После высадки ищи снаряжение и выбирай момент для переезда в безопасную зону. Побеждает последний оставшийся игрок или отряд.',
    platforms: modern, players: party(4, false, 'Соло, дуэт или сквад до четырёх, состав очередей зависит от региона.', { squadMax: 4 }),
    priceRub: 0, hours: null, requirements: minimum('Core i5-4430 / FX-6300', 'GTX 960 2 ГБ / Radeon R7 370 2 ГБ', 8, 40, 3, 2),
    platformSourceUrl: 'https://pubg.com/en/news/9005'
  },
  {
    id: 'team-fortress-2', steamAppId: 440, chartRank: 6, title: 'Team Fortress 2',
    aliases: ['TF2', 'ТФ2', 'Тим Фортресс 2', 'Тим Фортрес 2'],
    genres: ['Шутер', 'Экшен'],
    tags: ['классы', 'командный PvP', 'защита от волн', 'кооператив', 'от первого лица', 'стрельба', 'оборона'],
    summary: 'Девять классов играют разные роли при захвате точки и сопровождении вагонетки. В Mann vs. Machine шестеро игроков защищают карту от волн роботов.',
    platforms: pc, players: party(6, true, 'Шесть мест в кооперативном Mann vs. Machine. В PvP размер команды зависит от режима.', { pveMax: 6 }),
    priceRub: 0, hours: null, requirements: minimum('Процессор 1,7 ГГц', 'Совместимость с DirectX 8.1 по спецификации Steam', 0.5, 15, 1, 1),
    modeSourceUrl: 'https://www.teamfortress.com/tobor/'
  },
  {
    id: 'apex-legends', steamAppId: 1172470, chartRank: 8, title: 'Apex Legends',
    aliases: ['Apex', 'Апекс', 'Апекс Легендс', 'Апекс Леджендс'],
    genres: ['Шутер', 'Королевская битва'],
    tags: ['королевская битва', 'командный PvP', 'герои', 'от первого лица', 'стрельба', 'сужающаяся зона', 'мобильность'],
    summary: 'В «Трио» три легенды комбинируют способности, отмечают снаряжение и меняют позицию до закрытия кольца. У каждой легенды есть своя роль в отряде.',
    platforms: [...consoles, 'Switch 2'], players: party(3, false, 'Три человека в стандартном режиме «Трио».', { squadMax: 3 }),
    priceRub: 0, hours: null, requirements: minimum('Core i3-6300 / FX-4350', 'GTX 950 / Radeon HD 7790 2 ГБ', 6, 75, 2, 2),
    platformSourceUrl: 'https://www.ea.com/games/apex-legends/apex-legends/news/update-on-nintendo-switch-support'
  },
  {
    id: 'limbus-company', steamAppId: 1973530, chartRank: 12, title: 'Limbus Company',
    aliases: ['Лимбус', 'Лимбус Компани', 'Limbus'],
    genres: ['RPG', 'Стратегия'],
    tags: ['пошаговая тактика', 'сборка отряда', 'сюжет', 'мрачная фантастика', 'комбинации способностей', 'аниме'],
    summary: 'Управляй двенадцатью Грешниками. Перед столкновением подбирай личности бойцов и соединяй навыки по цветам, чтобы команда получила нужные ресурсы.',
    platforms: ['PC'], players: party(1, false, 'Одиночная сюжетная RPG.'),
    priceRub: 0, hours: null, requirements: minimum('Intel Core i5, поколение не уточнено', 'GeForce GT 1030', 8, 10, null, 2)
  },
  {
    id: 'gta-v-enhanced', steamAppId: 3240220, chartRank: 13, title: 'Grand Theft Auto V Enhanced',
    aliases: ['GTA V', 'GTA 5', 'GTA5', 'ГТА 5', 'гта5', 'гта в', 'Grand Theft Auto 5', 'GTA Online'],
    genres: ['Экшен', 'Приключение'],
    tags: ['сюжет', 'открытый мир', 'криминал', 'город', 'вождение', 'ограбления', 'стрельба', 'от третьего лица'],
    summary: 'В сюжетной кампании переключайся между тремя героями Лос-Сантоса. В GTA Online есть отдельные кооперативные ограбления с подготовкой и распределением ролей.',
    platforms: modern, players: party(4, true, 'Сюжет на одного. Классические ограбления в GTA Online рассчитаны на отдельную команду до четырёх.', { soloStory: true }),
    priceRub: 1790, hours: 32, hoursSourceUrl: 'https://www.dekudeals.com/items/grand-theft-auto-v',
    requirements: minimum('Core i7-4770 / FX-9590', 'GTX 1630 4 ГБ / RX 6400 4 ГБ', 8, 105, 3, 3, true),
    modeSourceUrl: 'https://www.rockstargames.com/newswire/article/ak14o883847k5o/gta-online-heists-now-available'
  },
  {
    id: 'slay-the-spire-2', steamAppId: 2868840, chartRank: 14, title: 'Slay the Spire 2',
    aliases: ['StS2', 'STS 2', 'Слей зе Спайр 2', 'Слэй зе Спайр 2', 'Слей зе Спайр'],
    genres: ['Рогалик', 'Карточная игра'],
    tags: ['построение колоды', 'повторные забеги', 'пошаговая тактика', 'реликвии', 'выбор маршрута', 'кооператив', 'сборка билда'],
    summary: 'Выбирай путь через комнаты шпиля и меняй колоду после боёв. В совместном забеге игроки подбирают карты и реликвии с учётом возможностей союзников.',
    platforms: pc, players: party(4, true, 'Одиночные и сетевые забеги до четырёх игроков.'),
    priceRub: 1290, hours: null, requirements: minimum('Два ядра, 2 ГГц', '1 ГБ видеопамяти, DirectX 12 или Vulkan', 4, 4, 1, 1)
  },
  {
    id: 'delta-force', steamAppId: 2507950, chartRank: 18, title: 'Delta Force',
    aliases: ['Дельта Форс', 'Делта Форс', 'Delta Force Hawk Ops'],
    genres: ['Шутер', 'Тактика'],
    tags: ['тактический шутер', 'эвакуация с добычей', 'от первого лица', 'стрельба', 'поиск снаряжения', 'кооператив', 'командный PvP'],
    summary: 'В Operations отряд ищет добычу и пытается эвакуироваться с карты. Для тех, кто хочет совместную миссию без соревновательного матча, есть отдельная кампания Black Hawk Down.',
    platforms: modern, players: party(4, true, 'В Operations отряд до трёх; в отдельной кампании Black Hawk Down — до четырёх.', { pveMax: 4 }),
    priceRub: 0, hours: null, requirements: minimum('Core i3-4150 / FX-6300', 'GTX 660 / Radeon HD 7870 / Arc A380', 8, 88, 2, 2),
    modeSourceUrl: 'https://deltaforce.garena.com/en/news/announcement/E6CN8A'
  },
  {
    id: 'red-dead-redemption-2', steamAppId: 1174180, chartRank: 19, title: 'Red Dead Redemption 2',
    aliases: ['RDR2', 'RDR 2', 'РДР2', 'РДР 2', 'Ред Дед Редемпшен 2', 'Рэд Дэд'],
    genres: ['Приключение', 'Экшен'],
    tags: ['сюжет', 'открытый мир', 'криминал', 'вестерн', 'охота', 'лошади', 'стрельба', 'от третьего лица'],
    summary: 'В роли Артура Моргана путешествуй верхом между лагерем банды и городами фронтира. С друзьями можно собрать отряд в отдельном режиме Red Dead Online.',
    platforms: consoles, players: party(7, true, 'Основной сюжет на одного. В Red Dead Online временный отряд вмещает четырёх, постоянный — до семи.', { soloStory: true }),
    priceRub: 1990, hours: 50.5, hoursSourceUrl: 'https://www.dekudeals.com/items/red-dead-redemption-2',
    requirements: minimum('Core i5-2500K / FX-6300', 'GTX 770 2 ГБ / Radeon R9 280 3 ГБ', 8, 150, 2, 3),
    modeSourceUrl: 'https://www.rockstargames.com/newswire/article/51974aa3a8o2k1/Game-Tips-Posse-Up'
  },
  {
    id: 'rust', steamAppId: 252490, chartRank: 22, title: 'Rust',
    aliases: ['Раст', 'Руст'],
    genres: ['Выживание', 'Песочница'],
    tags: ['выживание', 'крафт', 'строительство базы', 'добыча ресурсов', 'открытый мир', 'командный PvP', 'рейды', 'от первого лица'],
    summary: 'Начни без снаряжения, найди ресурсы и построй укрытие. За дверями базы придётся договариваться с соседями или защищать добытое до следующего рейда.',
    platforms: modern, players: party(8, true, 'Стандартная команда PC-сервера вмещает восемь человек; администратор может изменить правила.'),
    priceRub: 1590, hours: null, requirements: minimum('Core i5-6600 / Ryzen 5 1400', 'GeForce GTX 1060 / Radeon RX 470', 12, 45, 3, 3),
    modeSourceUrl: 'https://rust.facepunch.com/news/the-team-update',
    platformSourceUrl: 'https://rust.double11.com/faq'
  },
  {
    id: 'war-thunder', steamAppId: 236390, chartRank: 23, title: 'War Thunder',
    aliases: ['Вар Тандер', 'Вартандер', 'Тундра', 'Вар тандёр'],
    genres: ['Симулятор', 'Экшен'],
    tags: ['техника', 'танки', 'авиация', 'воздушные бои', 'командный PvP', 'архив военной техники', 'прокачка техники'],
    summary: 'Подбирай технику одной нации и выезжай в наземные бои или воздушные сражения. Аркадный и реалистичный режимы по-разному моделируют управление и поиск целей.',
    platforms: consoles, players: party(4, false, 'Звено из четырёх человек может вместе входить в бои.', { squadMax: 4 }),
    priceRub: 0, hours: null, requirements: minimum('Два ядра, 2,2 ГГц', 'GTX 660 / Radeon серии HD 7700', 4, 70, 1, 2),
    modeSourceUrl: 'https://warthunder.com/en/game/faq/controlsanddifficulty/'
  },
  {
    id: 'warframe', steamAppId: 230410, chartRank: 24, title: 'Warframe',
    aliases: ['Варфрейм', 'Ворфрейм', 'Варфрэйм'],
    genres: ['Экшен', 'Шутер'],
    tags: ['лутер-шутер', 'кооператив', 'миссии', 'сборка билда', 'модификаторы оружия', 'движение', 'космос', 'от третьего лица'],
    summary: 'Переключайся между варфреймами с разными способностями, собирай моды и проходи миссии с отрядом. В прокачке важны сочетания модов на оружии и самом варфрейме.',
    platforms: [...consoles, 'Switch', 'Switch 2'], players: party(4, true, 'До четырёх участников в обычной миссии.'),
    priceRub: 0, hours: null, requirements: minimum('Core i7-860 / i5-750 / FX-4100, SSE 4.2', 'Видеокарта с DirectX 11+', 4, 75, 2, 1),
    modeSourceUrl: 'https://wiki.warframe.com/w/Squad',
    platformSourceUrl: 'https://www.warframe.com/en/crossprogression'
  },
  {
    id: 'rainbow-six-siege', steamAppId: 359550, chartRank: 29, title: "Tom Clancy's Rainbow Six Siege",
    aliases: ['Rainbow Six Siege', 'Siege X', 'R6', 'R6S', 'Радуга 6', 'Рейнбоу Сикс Сидж', 'Рейнбоу Сикс'],
    genres: ['Шутер', 'Тактика'],
    tags: ['тактический шутер', 'командный PvP', 'от первого лица', 'разрушаемость', 'разведка дроном', 'оперативники', 'стрельба'],
    summary: 'В классическом формате пять атакующих штурмуют защитников. Дроны, укрепления и разрушаемые перекрытия позволяют подготовить маршрут ещё до столкновения.',
    platforms: consoles, players: party(5, false, 'Стандартный тактический режим 5 на 5. Бесплатный доступ охватывает часть режимов.', { squadMax: 5 }),
    priceRub: 0, hours: null, requirements: minimum('Core i3-8100 / Ryzen 3 3100', 'GTX 1650 4 ГБ / RX 5500 XT 4 ГБ / Arc A380 6 ГБ', 8, 65, 3, 3),
    modeSourceUrl: 'https://www.ubisoft.com/en-us/game/rainbow-six/siege/game-info/discover'
  },
  {
    id: 'naraka-bladepoint', steamAppId: 1203220, chartRank: 31, title: 'NARAKA: BLADEPOINT',
    aliases: ['Нарака', 'Нарака Блейдпоинт', 'Naraka'],
    genres: ['Королевская битва', 'Экшен'],
    tags: ['королевская битва', 'ближний бой', 'парирование', 'крюк-кошка', 'герои', 'кооператив', 'командный PvP'],
    summary: 'В матчах оружие ближнего боя, парирование и крюк определяют дистанцию дуэли. Отдельный кооперативный режим Showdown отправляет команду сражаться с игровыми противниками.',
    platforms: modern, players: party(3, true, 'Обычные отряды до трёх, кооперативные задания доступны в Showdown.'),
    priceRub: 0, hours: null, requirements: minimum('Core i5 4-го поколения / FX-6300', 'GTX 750 Ti / Arc A380 / Radeon HD 6950', 8, 90, 2, 2),
    modeSourceUrl: 'https://news.xbox.com/en-us/2022/08/04/naraka-bladepoint-new-campaign-mode-arrives-august-5/'
  },
  {
    id: 'dont-starve-together', steamAppId: 322330, chartRank: 32, title: "Don't Starve Together",
    aliases: ['Dont Starve Together', 'DST', 'Донт Старв', 'Донт Старв Тугезер', 'Не голодай вместе'],
    genres: ['Выживание', 'Песочница'],
    tags: ['выживание', 'кооператив', 'крафт', 'строительство базы', 'добыча ресурсов', 'голод', 'смена сезонов', 'исследование'],
    summary: 'Разделите обязанности в диком мире: один исследует карту, второй собирает припасы и готовит лагерь к смене сезона. Голод и ночная темнота требуют постоянного планирования.',
    platforms: [...consoles, 'Switch'], players: party(6, true, 'Стандартная группа на PC — до шести. На Switch до четырёх по сети и до двух за одной консолью.', { localMax: 2, localPlatformMax: { PC: 1 }, platformMax: { Switch: 4 } }),
    priceRub: 599, hours: null, requirements: minimum('Процессор 1,7 ГГц', 'Radeon HD 5450, 256 МБ', 1, 3, 1, 1),
    modeSourceUrl: 'https://www.nintendo.com/en-gb/Games/Nintendo-Switch-download-software/Don-t-Starve-Together-2090479.html'
  }
];
