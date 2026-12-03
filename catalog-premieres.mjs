// Reviewed on the dated catalog snapshot. Sales ranks and community anticipation
// describe different lists. Upcoming platform ports are separate from playable ones.
const salesChart = 'https://store.steampowered.com/charts/topselling/global';
const backloggd = 'https://backloggd.com/';
const solo = { min: 1, max: 1, coop: false, localMax: 1 };
const modern = ['PC', 'PS5', 'Xbox Series'];
const minPC = (cpu, gpu, ramGB, diskGB, cpuTier, gpuTier, ssd = false) => ({ cpu, gpu, ramGB, diskGB, cpuTier, gpuTier, ssd });
const guide = (topic, keywords, answer, sourceTitle, sourceUrl) => ({ topic, keywords, answer, sourceTitle, sourceUrl });

function bestSeller(game, rank) {
  return {
    ...game,
    releaseShelf: true,
    trend: { kind: 'steam-top-sellers', rank, checkedAt: '2026-12-03', sourceUrl: salesChart, sourceTitle: 'Steam · мировой топ продаж', historyUrl: 'https://steamdb.info/app/' + game.steamAppId + '/charts/' }
  };
}
function anticipated(game, position) {
  return {
    ...game,
    releaseShelf: true, status: 'upcoming', priceRub: null, requirements: null, hours: null,
    trend: { kind: 'backloggd-anticipated', rank: null, position, checkedAt: '2026-12-03', sourceUrl: backloggd, sourceTitle: 'Backloggd · Recently anticipated', historyUrl: 'https://backloggd.com/games/' + game.id + '/' }
  };
}

export const premieres = [
  bestSeller({
    id: 'forza-horizon-6', title: 'Forza Horizon 6', steamAppId: 2483190,
    aliases: ['Forza 6', 'FH6', 'Форза Хорайзон 6', 'Форза 6'],
    genres: ['Гонки'], tags: ['открытый мир', 'вождение', 'тюнинг', 'гонки', 'дрифт', 'кооператив', 'Япония'],
    summary: 'Начни в Японии обычным туристом, пройди отбор на фестиваль Horizon и собери коллекцию машин. Между гонками можно кататься с друзьями или вместе строить трассы.',
    platforms: ['PC', 'Xbox Series'], platformReleases: { PS5: '2027-01-26' },
    platformSourceUrl: 'https://support.forza.net/hc/en-us/articles/56161269430675-Forza-Horizon-6-on-PlayStation-5-FAQ',
    releaseYear: 2026, releaseDate: '2026-05-19', releaseSourceUrl: 'https://forza.net/news/forza-horizon-6-now-available',
    players: { min: 1, max: 12, coop: true, localMax: 1, note: 'Совместное строительство в Horizon CoLab и встречи Drag Meet принимают до 12 игроков.' },
    modeSourceUrl: 'https://support.forza.net/hc/en-us/articles/48409181275539-Forza-Horizon-6-FAQ',
    priceRub: 4490, hours: 27.5, hoursSourceUrl: 'https://www.dekudeals.com/items/forza-horizon-6',
    requirements: minPC('Core i5-8400 / Ryzen 5 1600', 'GTX 1650 / RX 6500 XT / Arc A380', 16, 167, 3, 3, true),
    guides: [guide('Как заработать совместный навык LINK?', ['LINK', 'линк', 'дрифт', 'навык', 'вместе', 'вдвоём'], 'Встретьтесь с другом в открытом мире и одновременно завершите один и тот же навык, например дрифт. Система LINK засчитает совместное выполнение. Отдельная гонка для этого не нужна.', 'Forza Support · multiplayer и LINK', 'https://support.forza.net/hc/en-us/articles/48409181275539-Forza-Horizon-6-FAQ')]
  }, 23),
  bestSeller({
    id: 'phantom-blade-zero', title: 'Phantom Blade Zero', steamAppId: 4115450,
    aliases: ['Phantom Blade 0', 'Фантом Блейд Зеро', 'Фантом Блэйд Зеро', 'PBZ'],
    genres: ['Экшен', 'RPG'], tags: ['ближний бой', 'комбинации ударов', 'боссы', 'бой с уклонениями', 'парирование', 'исследование', 'боевые искусства'],
    summary: 'Мастер клинка Соул идёт по следам заговора в мире Улинь. Освоенное оружие поверженных боссов меняет привычные комбинации и помогает исследовать новые места.',
    platforms: ['PC', 'PS5'], players: solo, priceRub: 4290, hours: null, releaseYear: 2026, releaseDate: '2026-10-29',
    releaseSourceUrl: 'https://blog.playstation.com/2026/08/17/phantom-blade-zero-state-of-play-dives-deep-into-combat-and-the-wulin-world/',
    requirements: minPC('Core i7-8700K / Ryzen 5 3600', 'GTX 1660 6 ГБ / RX 5500 XT 8 ГБ', 16, 145, 4, 3, true),
    guides: [guide('Как увеличить максимальное здоровье Соула?', ['здоровье', 'цветы', 'памяти', 'максимум', 'прокачать здоровье'], 'Ищи синие цветы памяти во время исследования. Каждый открывает фрагмент прошлого. Собери все цветы, относящиеся к одной истории: завершение такого набора увеличивает здоровье Соула.', 'S-GAME в PlayStation Blog · исследование и цветы памяти', 'https://blog.playstation.com/2026/10/28/phantom-blade-zero-how-boss-weapons-transform-combat-and-exploration/')]
  }, 35),
  bestSeller({
    id: '007-first-light', title: '007 First Light', steamAppId: 3768760,
    aliases: ['007', 'First Light', 'Джеймс Бонд', 'Бонд 007', 'Фёрст Лайт'],
    genres: ['Стелс', 'Экшен', 'Приключение'], tags: ['стелс', 'альтернативные маршруты', 'диалоги', 'шпионский триллер', 'гаджеты', 'вождение', 'стрельба', 'сюжет'],
    summary: 'Молодой Джеймс Бонд проходит испытания MI6. Перед сложной встречей можно осмотреться, отвлечь охрану гаджетом, блефовать или перейти к прямому действию.',
    platforms: modern, platformReleases: { 'Switch 2': '2027-03-18' }, platformSourceUrl: 'https://ioi.dk/en-us/007firstlightgame/news/2026/007-first-light-switch-2-date-confirmed',
    releaseYear: 2026, releaseDate: '2026-05-27', releaseSourceUrl: 'https://ioi.dk/007firstlightgame/news/2026/launch-trailer-for-007-first-light-out-now',
    players: solo, priceRub: 3490, hours: 16, hoursSourceUrl: 'https://www.dekudeals.com/items/007-first-light',
    requirements: minPC('Core i5-9500 / Ryzen 5 3500', 'GTX 1660 / RX 5700 или аналог Intel', 16, 80, 4, 3, true),
    guides: [guide('Что попробовать до перестрелки?', ['стелс', 'тихо', 'скрытно', 'блеф', 'гаджеты', 'новичку'], 'Прежде чем привлекать внимание, осмотри помещение. Блеф помогает пройти социальную проверку, а шпионские гаджеты дают возможность отвлечь людей. Подход зависит от того, кто наблюдает за маршрутом.', 'IO Interactive · правила шпионажа', 'https://ioi.dk/007firstlightgame/news/2026/discover-the-rules-of-spycraft-in-007-first-light-s-brand-new-trailer')]
  }, 37),
  bestSeller({
    id: 'thief-dark-project-remastered', title: 'Thief: The Dark Project Remastered', steamAppId: 4200960,
    aliases: ['Thief Remastered', 'Thief Dark Project', 'Вор Тёмный проект', 'Вор ремастер', 'Тиф ремастер'],
    genres: ['Стелс', 'Приключение'], tags: ['стелс', 'иммерсивный сим', 'от первого лица', 'альтернативные маршруты', 'стимпанк', 'скрытность', 'ограбления'],
    summary: 'Гаррет пробирается мимо стражи по тёмным коридорам средневекового города. В этом ремастере сохранены системы света и звука, к исходной игре добавлена кампания The Tarnished Mirror.',
    status: 'upcoming', releaseYear: 2026, releaseDate: '2026-12-03', releaseNote: 'На момент проверки 3 декабря Steam ещё показывал предзаказ и отсчёт до разблокировки.',
    platforms: ['PC', 'PS4', 'PS5', 'Xbox Series', 'Switch', 'Switch 2'], platformSourceUrl: 'https://nightdivestudios.com/thief-the-dark-project-remastered/',
    players: solo, priceRub: null, hours: null, requirements: minPC('Два ядра Intel или AMD, 2 ГГц', 'Поддержка DirectX 11 или Vulkan 1.1', 2, 5, 1, 1),
    guides: [guide('Что входит в кампанию The Tarnished Mirror?', ['кампания', 'новые миссии', 'дополнение', 'tarnished mirror', 'что входит'], 'Издатель указывает четыре новые миссии после событий The Dark Project. Эту историю подготовили авторы The Black Parade. Подтверждённое описание не раскрывает маршрут по каждой миссии.', 'Nightdive и Atari · состав дополнения', 'https://store.steampowered.com/app/4200960/')]
  }, 90),
  bestSeller({
    id: 'ace-combat-8', title: 'ACE COMBAT 8: WINGS OF THEVE', steamAppId: 2288340,
    aliases: ['Ace Combat 8', 'Эйс Комбат 8', 'Эйс Комбат', 'Wings of Theve', 'AC8'],
    genres: ['Экшен', 'Симулятор'], tags: ['авиация', 'воздушные бои', 'полёты', 'сюжет', 'командные задачи', 'кооператив'],
    summary: 'Пилот с позывным «Крылья Теве» летает с борта авианосца и участвует в воздушных миссиях. Рядом с одиночной кампанией есть отдельный сетевой режим с кооперативными заданиями.',
    platforms: modern, releaseYear: 2026, releaseDate: '2026-10-02', releaseSourceUrl: 'https://www.bandainamcostudios.com/en/products/ace-combat-8-wings-of-theve.html',
    players: { min: 1, max: 4, coop: true, localMax: 1, note: 'В Co-Op Assault две команды по четыре пилота набирают очки. Специальный Emergency Sortie объединяет до восьми участников.' },
    modeSourceUrl: 'https://en.bandainamcoent.eu/ace-combat/ace-combat-8-wings-of-theve/ace-combat-8-multiplayer-co-op-and-pvp-faq',
    priceRub: 4690, hours: null, requirements: minPC('Core i7-10700K / Ryzen 5 3600X', 'RTX 2060 6 ГБ / RX 6600 XT 8 ГБ, аппаратная трассировка лучей', 16, 150, 4, 4, true),
    guides: [guide('В какой режим зайти с друзьями против ИИ?', ['кооператив', 'друзьями', 'против ии', 'pve', 'вчетвером', 'assault'], 'Выбирайте Co-Op Assault. Две четвёрки соревнуются по очкам за выполнение задач против компьютерных противников. Прогресс этой сетевой части сохраняется отдельно от сюжетной кампании.', 'Bandai Namco · FAQ сетевых режимов', 'https://en.bandainamcoent.eu/ace-combat/ace-combat-8-wings-of-theve/ace-combat-8-multiplayer-co-op-and-pvp-faq')]
  }, 73),
  bestSeller({
    id: 'subnautica-2', title: 'Subnautica 2', steamAppId: 1962700,
    aliases: ['Сабнавтика 2', 'Субнаутика 2', 'Сабнатика 2', 'Subnautica II'],
    genres: ['Выживание', 'Приключение'], tags: ['подводное исследование', 'строительство базы', 'крафт', 'добыча ресурсов', 'от первого лица', 'кооператив', 'инопланетный мир'],
    summary: 'Исследуй океан чужой планеты в одиночку или с друзьями, изучай организмы и строй подводную базу. Доступная версия находится в раннем доступе.',
    platforms: ['PC', 'Xbox Series'], platformSourceUrl: 'https://support.subnautica.com/hc/en-us/articles/57019932201369-What-platforms-will-the-game-be-available-on-Consoles-Handhelds',
    releaseYear: 2026, releaseDate: '2026-05-14', earlyAccess: true, releaseNote: 'В Steam доступна версия в раннем доступе.',
    players: { min: 1, max: 4, coop: true, localMax: 1, note: 'До четырёх игроков по сети. Есть кроссплей и передача сохранения.' },
    modeSourceUrl: 'https://support.subnautica.com/hc/en-us/articles/57019881423001-Does-it-support-multiplayer-or-co-op',
    priceRub: 1990, hours: null, requirements: minPC('Core i5-8400 / Ryzen 5 2600', 'GTX 1660 6 ГБ / RX 5500 XT 6 ГБ', 12, 50, 3, 3),
    guides: [guide('Как играть с другом на другой платформе?', ['кооператив', 'другом', 'пригласить', 'кроссплей', 'вдвоём', 'сохранение'], 'Отправь приглашение из самой игры: встроенная система соединяет участников на поддерживаемых платформах. В одном мире помещаются хозяин и ещё трое друзей. Если друг захочет продолжить отдельно, в игре можно передать сохранение.', 'Unknown Worlds · кроссплей, приглашения и сохранения', 'https://support.subnautica.com/hc/en-us/articles/57019881423001-Does-it-support-multiplayer-or-co-op')]
  }, 72),
  bestSeller({
    id: 'ea-sports-fc-27', title: 'EA SPORTS FC 27', steamAppId: 4080220,
    aliases: ['FC27', 'FC 27', 'ФИФА 27', 'ФК 27', 'ЕА Спортс ФК 27'],
    genres: ['Спорт', 'Симулятор'], tags: ['футбол', 'командный спорт', 'передачи и удары по воротам', 'командная игра', 'управление клубом', 'соревновательная', 'локальный мультиплеер', 'кооператив'],
    summary: 'Управляй командой на поле, веди карьеру или развивай своего футболиста вместе с клубом. The Grounds объединяет клубный футбол, Rush и турниры.',
    platforms: ['PC', 'PS4', 'PS5', 'Xbox One', 'Xbox Series', 'Switch', 'Switch 2'], platformSourceUrl: 'https://www.nintendo.com/us/store/products/ea-sports-fc-27-switch/',
    releaseYear: 2026, releaseDate: '2026-09-25', releaseSourceUrl: 'https://www.playstation.com/de-de/support/games/ea-sports-fc-support/',
    players: { min: 1, max: 11, coop: true, localMax: 4, note: 'До четырёх за одной консолью Xbox. Для клуба доступен формат 11 против 11; набор режимов зависит от поколения платформы.' },
    modeSourceUrl: 'https://www.xbox.com/de-DE/games/store/ea-sports-fc-27-standard-edition-xbox-one-xbox-series-x-s/9nnfx161jgrj',
    priceRub: 3990, hours: null, requirements: minPC('Core i5-6600K / Ryzen 5 1600', 'GTX 1050 Ti / RX 570', 8, 100, 3, 2),
    guides: [guide('Где искать матчи своего клуба?', ['клуб', 'clubs', 'rush', 'grounds', 'турнир', 'прокачка'], 'На PC, PS5, Xbox Series и Switch 2 открой The Grounds. Там доступны матчи лиги и плей-офф, Rush и клубные события. Активности в этом пространстве помогают развивать твоего Pro.', 'EA Sports · запуск FC 27 и The Grounds', 'https://www.ea.com/games/ea-sports-fc/fc-27/news/pitch-notes-fc27-launch-update')]
  }, 12),
  bestSeller({
    id: 'crimson-desert', title: 'Crimson Desert Enhanced', steamAppId: 3321460,
    aliases: ['Crimson Desert', 'Кримсон Дезерт', 'Кримсон Десерт', 'Багровая пустыня'],
    genres: ['Экшен', 'Приключение'], tags: ['открытый мир', 'исследование', 'ближний бой', 'верховая езда', 'боссы', 'фэнтези', 'сюжет'],
    summary: 'Клифф путешествует по континенту Пайвел в поисках товарищей из отряда Серогривых. Дороги ведут к поселениям, крепостям и большим сражениям в открытом мире.',
    platforms: [...modern, 'macOS'], platformSourceUrl: 'https://crimsondesert.pearlabyss.com/en-US/News/Notice/Detail?_boardNo=50',
    players: solo, priceRub: 4690, hours: 68, hoursSourceUrl: 'https://www.dekudeals.com/items/crimson-desert',
    releaseYear: 2026, releaseDate: '2026-03-19', releaseNote: 'Дата относится к исходному релизу. Enhanced — бесплатное обновление этой же игры.',
    requirements: minPC('Ryzen 5 2600X / Core i5-8500', 'RX 5500 XT / GTX 1060', 16, 180, 3, 3, true),
    guides: [guide('Нужно ли покупать Enhanced отдельно?', ['enhanced', 'обновление', 'покупать', 'версия', 'разница'], 'Если Crimson Desert уже в твоей библиотеке, обнови её до последней версии. Pearl Abyss включила новые сюжетные эпизоды, озвучку и прежние обновления в то же издание. Повторная покупка не требуется.', 'Pearl Abyss · обновление Enhanced', 'https://crimsondesert.pearlabyss.com/en-US/News/Notice/Detail?_boardNo=125')]
  }, 95),
  anticipated({
    id: 'persona-4-revival', title: 'Persona 4 Revival', steamAppId: 2963950,
    aliases: ['Персона 4 Ревайвал', 'Персона 4', 'P4R', 'Персона 4 ремейк'],
    genres: ['RPG', 'JRPG'], tags: ['пошаговые бои', 'социальные связи', 'распорядок дня', 'детектив', 'сюжет', 'Япония'],
    summary: 'Старшеклассники расследуют серию убийств в японском городке Инаба. Между вылазками в другой мир герой учится и развивает отношения с жителями.',
    platforms: [...modern, 'Switch 2'], platformReleases: { 'Switch 2': '2027-05-20' }, players: solo,
    releaseYear: 2027, releaseDate: '2027-02-18', releaseSourceUrl: 'https://asia.sega.com/p4r/en/product/',
    releaseNote: 'PC, PS5 и Xbox Series — 18 февраля. Версия Switch 2 объявлена на 20 мая 2027 года.',
    guides: [guide('Когда выйдет ремейк на моей платформе?', ['дата', 'платформа', 'выйдет', 'релиз', 'switch', 'когда'], 'SEGA указывает 18 февраля 2027 года для Steam, Windows, PS5 и Xbox Series. Версия для Switch 2 выйдет позже, 20 мая 2027 года. Подтверждённых рекомендаций по прохождению ремейка до релиза в каталоге нет.', 'SEGA · издания и даты по платформам', 'https://asia.sega.com/p4r/en/product/')]
  }, 3),
  anticipated({
    id: 'resident-evil-veronica', title: 'Resident Evil Veronica', steamAppId: 4824610,
    aliases: ['Resident Evil Code Veronica Remake', 'Code Veronica', 'Резидент Ивил Вероника', 'Код Вероника', 'RE Veronica'],
    genres: ['Хоррор', 'Приключение'], tags: ['survival horror', 'сюжет', 'побег', 'остров', 'исследование', 'выживание'],
    summary: 'После событий в Раккун-Сити Клэр Редфилд ищет брата и оказывается на острове Рокфорт. Capcom переосмысливает историю Code: Veronica в новом survival horror.',
    platforms: [...modern, 'Switch 2'], players: solo, releaseYear: 2027, releaseDate: null,
    releaseSourceUrl: 'https://www.capcom.co.jp/ir/english/news/pdf/e260608.pdf',
    releaseNote: 'Capcom подтвердила 2027 год. Точная дата и системные требования не опубликованы.',
    guides: [guide('Когда выйдет Veronica и что известно о версии для ПК?', ['дата', 'платформы', 'выйдет', 'релиз', 'требования', 'пк'], 'Capcom указала 2027 год для PC, PS5, Xbox Series и Switch 2. В Steam процессор и видеокарта пока отмечены TBD. Проверить совместимость конкретного ПК можно будет после публикации требований.', 'Capcom · страница Resident Evil Veronica в Steam', 'https://store.steampowered.com/app/4824610/')]
  }, 2)
];
