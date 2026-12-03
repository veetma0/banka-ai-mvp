// Base editions. Positive RUB amounts are fixtures for the demo budget filter.
const solo = { min: 1, max: 1, localMax: 1, coop: false };
const desktop = ['PC', 'macOS', 'Linux'];
const consoles = ['PS4', 'PS5', 'Xbox One', 'Xbox Series', 'Switch'];

function minimum(cpu, gpu, ramGB, diskGB, cpuTier, gpuTier) {
  return { cpu, gpu, ramGB, diskGB, cpuTier, gpuTier };
}

function tip(topic, keywords, answer, sourceTitle, sourceUrl) {
  return { topic, keywords, answer, sourceTitle, sourceUrl, beginner: true };
}

export const specialtyGames = [
  {
    id: 'hollow-knight', steamAppId: 367520, title: 'Hollow Knight',
    aliases: ['Холлоу Найт', 'Холлоу Кнайт', 'Холоу Найт', 'Полый Рыцарь'],
    genres: ['Метроидвания', 'Платформер', 'Экшен'],
    tags: ['инди', '2D', 'soulslike', 'фэнтези', 'исследование', 'сложная', 'боссы', 'платформинг', 'история через окружение'],
    summary: 'Под городком Грязьмут лежит королевство насекомых. Рыцарь с гвоздём в руках спускается в его пещеры, находит картографа и открывает короткие пути между скамейками.',
    platforms: [...desktop, ...consoles, 'Switch 2'], platformSourceUrl: 'https://www.teamcherry.com.au/blog/hollowknightupgraded',
    players: solo, hours: 27, priceRub: 449, releaseYear: 2017,
    requirements: minimum('Core i3-3240 / FX-4300', 'GTX 560 Ti / Radeon HD 7750, 1 ГБ', 4, 9, 2, 2),
    guides: [tip('Почему на карте не появляются новые комнаты?', ['карта', 'карте', 'комнаты', 'перо', 'Корнифер', 'Изельда', 'скамейка'],
      'Купи у Корнифера карту той области, которую исследуешь. В лавке Изельды в Грязьмуте возьми перо. Пройди по незнакомому коридору и отдохни на скамейке: теперь посещённые комнаты появятся на карте.',
      'Hollow Knight Wiki · карта и перо', 'https://hollowknight.wiki/w/Map_and_Quill_(Hollow_Knight)')]
  },
  {
    id: 'salt-and-sanctuary', steamAppId: 283640, title: 'Salt and Sanctuary',
    aliases: ['Солт энд Санктуари', 'Солт энд Сэнкчуари', 'Соль и святилище'],
    genres: ['RPG', 'Метроидвания', 'Платформер'],
    tags: ['инди', '2D', 'soulslike', 'боссы', 'сложная', 'фэнтези', 'исследование', 'сборка билда', 'кооператив', 'локальный кооператив'],
    summary: 'Выживший после кораблекрушения проходит через святилища проклятого острова. Соль идёт на развитие героя, а снаряжение и заклинания позволяют сменить стиль боя.',
    platforms: [...desktop, ...consoles], platformSourceUrl: 'https://ska-studios.com/games/salt-and-sanctuary/',
    players: { min: 1, max: 2, localMax: 2, onlineMax: 1, coop: true, note: 'Два игрока на одном экране. На ПК можно передать экран через Steam Remote Play Together.' },
    hours: 16.5, priceRub: 349, releaseYear: 2016,
    requirements: minimum('Core 2 Duo 2,8 ГГц или аналог', 'DirectX 10, Shader Model 3.0', 1, 2, 1, 1),
    guides: [tip('Как позвать второго игрока в святилище?', ['святилище', 'второй игрок', 'второго игрока', 'наёмник', 'кооператив', 'статуэтка', 'вдвоём'],
      'На компьютере хозяина заранее создай персонажа для второго игрока. В дружественном святилище поднеси алтарю фигурку Stone Sellsword. Поговори с появившимся наёмником и выбери персонажа напарника из местных сохранений.',
      'Ska Studios · кооператив через наёмника', 'https://steamcommunity.com/app/283640/discussions/1/5562542501391396698/')]
  },
  {
    id: 'blasphemous', steamAppId: 774361, title: 'Blasphemous',
    aliases: ['Бласфемус', 'Бласпемус', 'Бласфимус'],
    genres: ['Метроидвания', 'Платформер', 'Экшен'],
    tags: ['инди', 'soulslike', 'сложная', 'боссы', 'фэнтези', 'платформинг', 'исследование', '2D', 'пиксельная'],
    summary: 'Кающийся с мечом Mea Culpa странствует по Кастодии. Между дуэлями с боссами он находит реликвии и открывает новые проходы в знакомых местах.',
    platforms: [...desktop, ...consoles], platformSourceUrl: 'https://www.team17.com/games/blasphemous',
    players: solo, hours: 14, priceRub: 499, releaseYear: 2019,
    requirements: minimum('Core 2 Duo E8400 / Phenom II X2 550', 'GTX 260 / Radeon HD 4850', 4, 4, 1, 1),
    guides: [tip('Где пополнить фляги перед боссом?', ['фляга', 'фляги', 'фляг', 'алтарь', 'Prie Dieu', 'здоровье'],
      'Найди алтарь Prie Dieu и преклони перед ним колени. Здоровье восстановится и фляги заполнятся. Пройденные обычные враги тоже вернутся, поэтому на обратном пути к боссу снова проверь опасные участки.',
      'Blasphemous Wiki · алтари Кастодии', 'https://blasphemous.wiki.gg/wiki/Cvstodia')]
  },
  {
    id: 'slay-the-spire', steamAppId: 646570, title: 'Slay the Spire',
    aliases: ['Слей зе Спайр', 'Слэй зе Спайр', 'Slay the Spire 1', 'STS 1'],
    genres: ['Карточная игра', 'Рогалик', 'Стратегия'],
    tags: ['инди', 'построение колоды', 'реликвии', 'тактика', 'пошаговая тактика', 'выбор маршрута', 'повторные забеги'],
    summary: 'На пути к вершине шпиля выбирай развилки, карты и реликвии. Намерение противника видно до конца хода, поэтому можно заранее распределить энергию между ударом и блоком.',
    platforms: [...desktop, ...consoles], platformSourceUrl: 'https://www.megacrit.com/faq/',
    players: solo, hours: null, priceRub: 499, releaseYear: 2019,
    requirements: minimum('2 ГГц', '1 ГБ видеопамяти, OpenGL 3.0 либо 2.1 с ARB-расширениями', 2, 1, 1, 1),
    guides: [tip('Как понять, сколько блока нужно на ход?', ['блок', 'блока', 'намерение', 'намерения', 'защита', 'щит', 'энергия'],
      'Перед розыгрышем карт посмотри на значки над врагами. Число у значка атаки показывает урон, а запись «3 × 2» означает два удара по три. Чтобы принять оба без потери здоровья, нужно шесть блока. Если противника можно добить сейчас, он пропустит свой удар.',
      'Slay the Spire · намерения и блок', 'https://teemo.dev/game-design/slay-the-spire/systems/combat-energy-block-and-enemy/')]
  },
  {
    id: 'monster-train', steamAppId: 1102190, title: 'Monster Train',
    aliases: ['Монстр Трейн', 'Монстер Трейн', 'Монстер Трэйн'],
    genres: ['Карточная игра', 'Рогалик', 'Стратегия'],
    tags: ['инди', 'построение колоды', 'пошаговая тактика', 'защита от волн', 'оборона', 'повторные забеги', 'выбор маршрута'],
    summary: 'Поезд везёт последний огонь ада. На трёх этажах игрок расставляет существ из двух кланов и разыгрывает заклинания, пока волны врагов поднимаются к пламени.',
    platforms: ['PC', 'PS5', 'Xbox One', 'Xbox Series', 'Switch'], platformSourceUrl: 'https://shinyshoe.com/games/monster-train/',
    players: { min: 1, max: 8, localMax: 1, coop: false, note: 'Основной забег одиночный. Отдельный сетевой режим Hell Rush на ПК сравнивает результаты до восьми участников.' },
    hours: null, priceRub: 449, releaseYear: 2020,
    requirements: minimum('Core i3, поколение не указано', 'Встроенная графика, DirectX 11', 4, 2, null, 1),
    guides: [tip('Как расставить бойцов, чтобы защитить пламя?', ['бойцов', 'этаж', 'этажах', 'пламя', 'горнило', 'расставить', 'строй'],
      'На выбранном этаже поставь впереди живучего бойца, а за ним — того, кто наносит больше урона. Проверь прогноз боя. Если враг выживает, добей его заклинанием или перехвати этажом выше до того, как он дойдёт до пламени.',
      'Rogue by Rogue · этажи и построение в Monster Train', 'https://roguebyrogue.com/en/guides/monster-train-beginner-guide')]
  },
  {
    id: 'inscryption', steamAppId: 1092790, title: 'Inscryption',
    aliases: ['Инскрипшен', 'Инскрипшн', 'Инскрипшэн'],
    genres: ['Карточная игра', 'Хоррор', 'Головоломка'],
    tags: ['инди', 'построение колоды', 'рогалик', 'сюжет', 'психологический хоррор', 'тайна', 'головоломки', 'атмосфера'],
    summary: 'В тёмной хижине незнакомец предлагает карточную игру. Для розыгрыша зверей нужны жертвы, а когда удаётся встать из-за стола, загадки самой хижины становятся частью истории.',
    platforms: [...desktop, ...consoles], platformSourceUrl: 'https://www.devolverdigital.com/games/inscryption',
    players: solo, hours: 13, priceRub: 599, releaseYear: 2021,
    requirements: minimum('Core i5-760 / Athlon II X4 645', 'GTX 550 Ti / Radeon HD 6850', 4, 3, 2, 2),
    guides: [tip('Зачем брать белку в первом акте?', ['белка', 'белку', 'жертва', 'жертву', 'кровь', 'первый акт'],
      'Если в руке зверь с одной каплей крови в стоимости, а поле пусто, возьми белку из боковой колоды и выставь её бесплатно. Выбери карту зверя и укажи белку как жертву. Теперь можешь поставить зверя в свободную ячейку.',
      'Inscryption Wiki · белка и жертвоприношение', 'https://inscryption.fandom.com/wiki/Squirrel')]
  },
  {
    id: 'the-forest', steamAppId: 242760, title: 'The Forest',
    aliases: ['Зе Форест', 'Форест', 'Зе Форэст'],
    genres: ['Хоррор', 'Выживание', 'Приключение'],
    tags: ['сюжет', 'кооператив', 'открытый мир', 'строительство', 'крафт', 'выживание', 'исследование', 'от первого лица'],
    summary: 'После авиакатастрофы нужно обустроить лагерь и обследовать пещеры полуострова. Пока один игрок добывает материалы для укрытия, другой может разведать путь к следующей сюжетной находке.',
    platforms: ['PC', 'PS4', 'PS5'], platformSourceUrl: 'https://www.playstation.com/en-gb/games/the-forest/',
    players: { min: 1, max: 8, localMax: 1, coop: true, platformMax: { PC: 8, PS4: 4, PS5: 4 }, note: 'По сети до восьми игроков на ПК. В версии PlayStation — до четырёх.' },
    hours: 16, priceRub: 399, releaseYear: 2018,
    requirements: minimum('Два ядра, 2,4 ГГц', 'GeForce 8800 GT', 4, 5, 1, 1),
    guides: [tip('Как сохранить игру в первом лагере?', ['сохранить', 'сохранение', 'лагерь', 'лагере', 'укрытие', 'ночлег'],
      'Открой книгу выживания, выбери временное укрытие и дострой его из веток и листьев. Подойди к нему и выбери сохранение до того, как ляжешь спать. После ночёвки это укрытие развалится, а сохранение останется.',
      'The Forest Wiki · временное укрытие', 'https://theforest.fandom.com/wiki/Temporary_Shelter')]
  },
  {
    id: 'phasmophobia', steamAppId: 739630, title: 'Phasmophobia',
    aliases: ['Фазмофобия', 'Фазма', 'Фазмофобию', 'Phasmo'],
    genres: ['Хоррор', 'Симулятор'],
    tags: ['кооператив', 'расследование', 'улики', 'мистика', 'от первого лица', 'исследование', 'инди'],
    summary: 'Группа приезжает в дом с привидением и выясняет, кто там обитает. Один игрок следит за камерами из фургона, другие собирают улики и отмечают их в журнале.',
    platforms: ['PC', 'PS5', 'Xbox Series'], platformSourceUrl: 'https://kineticgames.zendesk.com/hc/en-gb/articles/4803235899935-Which-platforms-is-Phasmophobia-available-on',
    players: { min: 1, max: 4, localMax: 1, coop: true, note: 'Расследование в одиночку или по сети командой до четырёх человек.' },
    hours: null, priceRub: 599, releaseYear: 2020,
    requirements: minimum('Core i5-4590 / Ryzen 5 2600', 'GTX 970 / Radeon R9 390', 8, 21, 3, 3),
    guides: [tip('Как собирать улики для журнала?', ['улики', 'улика', 'журнал', 'эмп', 'термометр', 'призрак', 'температура'],
      'После взаимодействия призрака проверь место детектором ЭМП: для улики нужен пятый уровень. Для минусовой температуры посмотри на термометр и дождись показания ниже нуля по Цельсию. Отметь подтверждённые улики в журнале, чтобы сузить список призраков.',
      'Phasmophobia Wiki · улики и условия проверки', 'https://phasmophobia.wattle.wiki/wiki/Evidence')]
  },
  {
    id: 'lethal-company', steamAppId: 1966720, title: 'Lethal Company',
    aliases: ['Летал Компани', 'Литал Компани', 'Летал Кампани'],
    genres: ['Хоррор', 'Выживание'],
    tags: ['инди', 'кооператив', 'от первого лица', 'поиск снаряжения', 'исследование', 'научная фантастика', 'эвакуация с добычей'],
    summary: 'Бригада высаживается на заброшенных лунах в поисках металлолома. Добычу надо вынести на корабль и сдать в счёт квоты, пока ночные обитатели не отрезали дорогу домой.',
    platforms: ['PC'], players: { min: 1, max: 4, localMax: 1, coop: true, note: 'До четырёх игроков в одной бригаде в базовой версии.' },
    hours: null, priceRub: 399, releaseYear: 2023,
    requirements: null, // Steam gives CPU and GPU but no minimum RAM. The demo requires a complete specification to assess a PC.
    releaseNote: 'Steam указывает Core i5-7400, GTX 1050 и 4 ГБ на диске. Минимальный объём ОЗУ не опубликован.',
    guides: [tip('Как с корабля открыть дверь напарнику?', ['открыть дверь', 'корабля', 'терминал', 'монитор', 'радар', 'код двери'],
      'На корабле введи в терминале VIEW MONITOR. Командой SWITCH с именем напарника выведи его на радар. Найди код гермодвери рядом с игроком и введи его в терминал. Повторный ввод того же кода переключит дверь обратно.',
      'Lethal Company Wiki · терминал корабля', 'https://lethal-company.fandom.com/wiki/Terminal')]
  },
  {
    id: 'no-mans-sky', steamAppId: 275850, title: "No Man’s Sky",
    aliases: ["No Man's Sky", 'NMS', 'Ноу Мэнс Скай', 'Но Манс Скай', 'Ноу Менс Скай'],
    genres: ['Приключение', 'Выживание', 'Симулятор'],
    tags: ['космос', 'научная фантастика', 'космические полёты', 'открытый мир', 'кооператив', 'строительство', 'строительство базы', 'крафт', 'исследование', 'песочница'],
    summary: 'Сканируй незнакомые планеты, добывай ресурсы для звездолёта и ставь базы там, куда хочется вернуться. Можно лететь своим маршрутом или собираться в группу для экспедиций.',
    platforms: ['PC', 'macOS', ...consoles, 'Switch 2'], platformSourceUrl: 'https://www.nomanssky.com/beacon-update/',
    players: { min: 1, max: 4, localMax: 1, coop: true, platformMax: { Switch: 1 }, note: 'Группа для заданий — до четырёх. На первом Switch доступна одиночная игра, на Switch 2 есть сетевой режим.' },
    hours: null, priceRub: 1390, releaseYear: 2016,
    requirements: minimum('Core i3, поколение не указано', 'GTX 1060 3 ГБ / RX 470 4 ГБ / Intel UHD 630', 8, 15, null, 2),
    guides: [tip('Чем заправить расщепитель мультитула?', ['расщепитель', 'луч', 'мультитул', 'углерод', 'заправить', 'заряд'],
      'Добывай углерод из растений. Если расщепитель уже разрядился, разбей небольшое растение ударом ближнего боя. В мультитуле выбери Mining Beam и используй добытый углерод для зарядки. Оставь немного топлива перед вылазкой за минералами.',
      'No Man’s Sky Resources · зарядка мультитула', 'https://www.nomansskyresources.com/the-multi-tool')]
  },
  {
    id: 'astroneer', steamAppId: 361420, title: 'ASTRONEER',
    aliases: ['Астронир', 'Астронер'],
    genres: ['Песочница', 'Приключение', 'Симулятор'],
    tags: ['космос', 'научная фантастика', 'терраформирование', 'исследование', 'строительство', 'строительство базы', 'крафт', 'кооператив', 'космические полёты', 'выживание'],
    summary: 'Астронавты меняют рельеф, добывают сырьё и собирают из модулей базу. Сначала кислородная линия тянется до ближайшей пещеры, позже ракета везёт оборудование на другую планету.',
    platforms: ['PC', ...consoles], platformSourceUrl: 'https://astroneer.space/presskit/sheet.php?p=astroneer',
    players: { min: 1, max: 4, localMax: 1, coop: true, note: 'До четырёх игроков в обычной сетевой игре. У каждого собственный экран.' },
    hours: null, priceRub: 549, releaseYear: 2019,
    requirements: minimum('Два ядра x64, от 2 ГГц', 'Дискретная настольная видеокарта, 1 ГБ', 4, 2, 1, 2),
    guides: [tip('Как провести кислород от базы в пещеру?', ['кислород', 'кислородная линия', 'тросы', 'привязи', 'пещеру', 'кислородатор'],
      'Подключи кислородатор к стартовому укрытию. В принтере рюкзака изготовь из компаунда набор привязей. Ставь их от базы вдоль пути, пока между соседними точками появляется линия. Если линия оборвалась, переставь последнюю привязь ближе.',
      'Astroneer Wiki · кислородные привязи', 'https://astroneer.wiki.gg/wiki/Tethers')]
  },
  {
    id: 'space-engineers', steamAppId: 244850, title: 'Space Engineers',
    aliases: ['Спейс Инженерс', 'Спейс Энжинирс', 'Космические инженеры', 'Space Engineers 1'],
    genres: ['Симулятор', 'Песочница', 'Выживание'],
    tags: ['космос', 'научная фантастика', 'строительство', 'строительство базы', 'крафт', 'физика', 'кооператив', 'исследование', 'космические полёты', 'проектирование кораблей'],
    summary: 'Собственный корабль начинается с каркаса. Добавь источник питания, двигатели и шасси, проверь конструкцию в полёте, а затем пристыкуй её к станции, которую можно строить вместе с друзьями.',
    platforms: ['PC', 'PS4', 'PS5', 'Xbox One', 'Xbox Series'], platformSourceUrl: 'https://www.spaceengineersgame.com/space-engineers-released-on-playstation/',
    players: { min: 1, max: 16, localMax: 1, coop: true, note: 'Для обычных сетевых сценариев разработчик рекомендует 16 мест. Фактический лимит зависит от сервера и настроек хоста.' },
    modeSourceUrl: 'https://www.spaceengineersgame.com/faq/',
    hours: null, priceRub: 599, releaseYear: 2019,
    requirements: minimum('Core i5 от 3 ГГц или аналог AMD', 'GeForce GTX 750 / Radeon R9 270X', 8, 35, null, 2),
    guides: [tip('Как зафиксировать шасси при посадке?', ['шасси', 'посадка', 'посадке', 'опоры', 'фиксатор', 'автоблокировка'],
      'Медленно приблизь посадочные опоры к площадке. Жёлтый индикатор означает, что шасси в зоне захвата. Дай команду Lock на панели управления шасси: зелёный цвет подтвердит фиксацию. Перед взлётом дай команду Unlock.',
      'Space Engineers Wiki · посадочные опоры', 'https://spaceengineers.wiki.gg/wiki/Landing_Gear')]
  },
  {
    id: 'enter-the-gungeon', steamAppId: 311690, title: 'Enter the Gungeon',
    aliases: ['Энтер зе Ганджен', 'Энтер зе Ганжен', 'Ганджен', 'ETG'],
    genres: ['Шутер', 'Рогалик', 'Экшен'],
    tags: ['инди', 'стрельба', 'вид сверху', 'bullet hell', 'боссы', 'перекат', 'пиксельная', 'локальный кооператив', 'кооператив', 'повторные забеги'],
    summary: 'Уворачивайся от узоров из пуль и ищи оружие в камерах Оружелья. Для совместного забега второй игрок берёт Культиста и сражается рядом с первым на общем экране.',
    platforms: [...desktop, ...consoles], platformSourceUrl: 'https://www.devolverdigital.com/games/enter-the-gungeon',
    players: { min: 1, max: 2, localMax: 2, onlineMax: 1, coop: true, note: 'Два игрока на общем экране. На ПК для удалённой игры есть Steam Remote Play Together.' },
    hours: null, priceRub: 399, releaseYear: 2016,
    requirements: minimum('Core 2 Duo E6320 или аналог', 'GeForce 7600 GS 512 МБ или аналог', 2, 2, 1, 1),
    guides: [tip('Как начать забег за Культиста вдвоём?', ['культист', 'культиста', 'вдвоём', 'геймпад', 'кооператив'],
      'Подключи геймпад до входа в Оружелье. В стартовом зале первый игрок выбирает героя и говорит с Культистом в фиолетовом капюшоне. Согласись взять его с собой: управление Культистом перейдёт второму игроку.',
      'Enter the Gungeon Wiki · запуск кооператива', 'https://enterthegungeon.wiki.gg/wiki/Co-op')]
  },
  {
    id: 'helldivers', steamAppId: 394510, title: 'HELLDIVERS Dive Harder Edition',
    aliases: ['HELLDIVERS', 'Helldivers 1', 'Хеллдайверс 1', 'Хеллдайверы 1', 'Хэллдайверс 1', 'Хеллдайверс Дайв Хардер'],
    genres: ['Шутер', 'Тактика', 'Экшен'],
    tags: ['стрельба', 'вид сверху', 'научная фантастика', 'кооператив', 'локальный кооператив', 'дружественный огонь', 'эвакуация', 'стратагемы'],
    summary: 'В первой HELLDIVERS камера смотрит сверху на весь отряд. Пока один боец вводит команду стратагемы, остальные прикрывают его и оставляют свободным место для посадки капсулы.',
    platforms: ['PC', 'PS4', 'PS5'], platformSourceUrl: 'https://www.playstation.com/de-de/games/helldivers/',
    players: { min: 1, max: 4, localMax: 4, onlineMax: 4, coop: true, note: 'До четырёх игроков на одном экране или по сети.' },
    hours: null, priceRub: 499, releaseYear: 2015,
    requirements: minimum('Два ядра, 2,4 ГГц', 'GeForce 9800 / Radeon HD 2600 XT, 512 МБ', 4, 7, 1, 1),
    guides: [tip('Как вернуть погибшего бойца в отряд?', ['погибшего', 'подкрепление', 'вернуть бойца', 'маяк', 'reinforce', 'возрождение'],
      'Выжившим бойцом открой список стратагем и набери комбинацию Reinforce. Брось маяк на свободное место рядом с отрядом. Дождись посадки капсулы в стороне от маяка, чтобы напарник мог вернуться в бой.',
      'Helldivers Wiki · подкрепление в первой игре', 'https://helldivers.wiki.gg/wiki/Helldivers_1:Reinforce')]
  },
  {
    id: 'predecessor', steamAppId: 961200, title: 'Predecessor',
    aliases: ['Предессор', 'Предесессор', 'Предесесор', 'Предецессор'],
    genres: ['MOBA', 'Стратегия'],
    tags: ['командный PvP', 'линии', 'фарм', 'герои', 'сборка билда', 'соревновательная', 'от третьего лица'],
    summary: 'В матче пять на пять у каждого своя роль. Пока бойцы на линиях получают опыт и золото с миньонов, лесник может прийти на помощь и вместе с ними открыть дорогу к чужому ядру.',
    platforms: ['PC', 'PS5', 'Xbox Series'], players: { min: 1, max: 5, squadMax: 5, localMax: 1, coop: false, note: 'До пяти человек в команде стандартного матча PvP.' },
    hours: null, priceRub: 0, releaseYear: 2024,
    requirements: minimum('Core i5-4590 или аналог', 'GeForce GT 1030 2 ГБ / Radeon RX 550', 8, 14, 3, 2),
    guides: [tip('Что делать с миньонами на линии?', ['миньоны', 'миньонами', 'линия', 'линии', 'золото', 'опыт', 'предметы'],
      'Выбери линейную роль, например Midlane, и иди на свою линию. Добивай вражеских миньонов, чтобы получать золото. На базе потрать его на предметы, а при повышении уровня вложи очко в способность. С союзниками продвигай волну к следующей башне.',
      'Omeda Studios · роли, золото и цель матча', 'https://www.predecessorgame.com/en-US/how-to-play')]
  },
  {
    id: 'smite-2', steamAppId: 2437170, title: 'SMITE 2',
    aliases: ['Смайт 2', 'Смайт два', 'SMITE II'],
    genres: ['MOBA', 'Стратегия'],
    tags: ['командный PvP', 'линии', 'фарм', 'герои', 'сборка билда', 'соревновательная', 'от третьего лица', 'мифология'],
    summary: 'Игрок выбирает божество и видит поле боя из-за его плеча. В Conquest команды продвигают волны миньонов по трём линиям и сражаются за проход к вражескому Титану.',
    platforms: ['PC', 'PS5', 'Xbox Series'], players: { min: 1, max: 5, squadMax: 5, localMax: 1, coop: false, note: 'В Conquest две команды по пять игроков.' },
    hours: null, priceRub: 0, releaseYear: 2024,
    requirements: minimum('Core i5-9400F / Ryzen 4500U', 'GTX 1630 / Radeon RX 6400 / Arc A380', 8, 30, 4, 3),
    guides: [tip('Как выиграть матч в режиме Conquest?', ['conquest', 'завоевание', 'завоевании', 'титан', 'феникс', 'башни'],
      'Продвиньтесь командой по одной из трёх линий. Доведите волну союзных миньонов до башен, а затем до Феникса, который охраняет вход на базу. Для победы нужно уничтожить вражеского Титана.',
      'SMITE 2 Wiki · правила Conquest', 'https://wiki.smite2.com/w/Game_Modes')]
  },
  {
    id: 'il-2-sturmovik-battle-of-stalingrad', steamAppId: 307960, title: 'IL-2 Sturmovik: Battle of Stalingrad',
    aliases: ['Ил-2 Штурмовик', 'Ил-2 Штурмовик Битва за Сталинград', 'Битва за Сталинград', 'IL-2 Sturmovik'],
    genres: ['Симулятор', 'Экшен'],
    tags: ['авиация', 'воздушные бои', 'полёты', 'техника', 'историческая', 'пилотирование', 'Вторая мировая', 'кооператив', 'командный PvP'],
    summary: 'Исторический авиасимулятор даёт выбрать самолёт и местность для быстрого вылета или начать карьеру пилота в эскадрилье. Для совместных полётов доступны сетевые сценарии.',
    platforms: ['PC'], players: { min: 1, max: 2, localMax: 1, coop: true, pveMax: 2, note: 'Для подбора указан совместный вылет пары. На выделенных серверах бывает значительно больше участников, число мест зависит от сценария.' },
    modeSourceUrl: 'https://steamcommunity.com/app/307960/announcements/',
    hours: null, priceRub: 899, releaseYear: 2014,
    requirements: minimum('Core i5 / i7 от 3 ГГц', '4 ГБ видеопамяти, конкретная модель не указана', 16, 95, null, null),
    guides: [tip('С какого режима начать первый вылет?', ['первый вылет', 'первого вылета', 'быстрый вылет', 'быстрая миссия', 'карьера', 'Quick Mission'],
      'В главном меню открой Quick Mission и выбери самолёт для одиночного вылета. Этот режим позволяет самому задать сценарий и освоиться с управлением. Когда захочешь последовательных заданий за одну эскадрилью, начни Pilot Career.',
      'Разработчики IL-2 · быстрый вылет и карьера', 'https://steamcommunity.com/app/307960/announcements/')]
  },
  {
    id: 'ace-combat-7-skies-unknown', steamAppId: 502500, title: 'ACE COMBAT 7: SKIES UNKNOWN',
    aliases: ['Ace Combat 7', 'Эйс Комбат 7', 'Эйс Комбат семь', 'AC7'],
    genres: ['Экшен', 'Симулятор'],
    tags: ['авиация', 'воздушные бои', 'полёты', 'техника', 'сюжет', 'пилотирование', 'командный PvP'],
    summary: 'В сюжетной кампании пилот с позывным Триггер летает над вымышленным континентом Юзея. Для встреч с друзьями есть отдельные сетевые матчи, где результат зависит от набранных очков.',
    platforms: ['PC', ...consoles], platformSourceUrl: 'https://www.bandainamcoent.com/games/ace-combat-7',
    players: { min: 1, max: 4, squadMax: 4, localMax: 1, coop: false, soloStory: true, note: 'Кампания одиночная. В сетевом Team Deathmatch до четырёх пилотов в команде, до восьми в матче.' },
    modeSourceUrl: 'https://en.bandainamcoent.eu/ace-combat/news/ace-combat-7-skies-unknown-multiplayer-details-unveiled-new-trailer',
    hours: 12, priceRub: 749, releaseYear: 2019,
    requirements: minimum('Core i3-7100', 'GeForce GTX 750 Ti 2 ГБ', 4, 50, 2, 2),
    guides: [tip('В какой режим зайти своей командой пилотов?', ['командой пилотов', 'сетевой режим', 'Team Deathmatch', 'battle royal', 'сетевой матч'],
      'В мультиплеере выберите Team Deathmatch. Здесь результат считается для команды, и в одном матче участвуют до восьми пилотов. Если каждый хочет летать за себя, выберите Battle Royal. Сюжетная кампания проходится в одиночку.',
      'Bandai Namco · сетевые режимы ACE COMBAT 7', 'https://en.bandainamcoent.eu/ace-combat/news/ace-combat-7-skies-unknown-multiplayer-details-unveiled-new-trailer')]
  },
  {
    id: 'project-wingman', steamAppId: 895870, title: 'Project Wingman',
    aliases: ['Проджект Вингман', 'Проджект Вингмэн', 'Проект Вингман'],
    genres: ['Экшен', 'Симулятор'],
    tags: ['авиация', 'воздушные бои', 'полёты', 'техника', 'сюжет', 'пилотирование', 'одиночная кампания'],
    summary: 'Пилот-наёмник проходит одиночную кампанию над альтернативной Землёй. В отдельном режиме Conquest игрок выбирает территории и зарабатывает ресурс для расширения своего ангара.',
    platforms: ['PC', 'PS5', 'Xbox One', 'Xbox Series'], platformSourceUrl: 'https://www.xbox.com/en-us/games/store/project-wingman/9NQ73XB1Q5ZG',
    players: solo, hours: 11.5, priceRub: 549, releaseYear: 2020,
    requirements: minimum('Core i5-2300 / FX-6350', 'GTX 660 Ti / Radeon R9 270', 4, 20, 2, 2),
    guides: [tip('Почему самолёт из кампании недоступен в Conquest?', ['самолёт из кампании', 'conquest', 'ангар', 'престиж', 'купить самолёт'],
      'Открой ангар внутри Conquest: здесь отдельная коллекция самолётов. Для покупки машины нужен Prestige, который зарабатывается в этом режиме. Открытые самолёты и неистраченный престиж сохраняются между забегами Conquest.',
      'Project Wingman Wiki · покупка и сохранение самолётов', 'https://projectwingman.wiki.gg/wiki/Aircraft')]
  }
];
