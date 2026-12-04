import { gameOffer } from './offers.js';
import { poster } from './hub.js';
import { purchaseOptions, walletUrl } from './wallets.js';

const rubles = new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', maximumFractionDigits:0});

export function nearChatEnd(log, threshold = 96) {
  return !log || log.scrollHeight - log.clientHeight - log.scrollTop <= threshold;
}

const fallbackCopy = {
  no_key: 'ИИ не подключён. Доступны подборки и проверенные гайды.',
  not_configured: 'ИИ не подключён. Доступны подборки и проверенные гайды.',
  daily_budget: 'Дневной бюджет AI исчерпан. Доступен подбор по каталогу.',
  daily_limit: 'Дневной лимит AI исчерпан. Доступен подбор по каталогу.',
  busy: 'ИИ занят. Показываю то, что есть в каталоге.',
  provider_limit: 'Провайдер временно ограничил запросы. Ответ из каталога.',
  timeout: 'ИИ не успел ответить. Показываю то, что есть в каталоге.',
  context_limit: 'Диалог превысил лимит модели. Ответ подготовлен по каталогу.',
  invalid_response: 'ИИ не прислал читаемый ответ. Можно попробовать снова.',
  provider_error: 'ИИ временно недоступен. Показываю то, что есть в каталоге.',
  catalog_unavailable: 'Каталог временно недоступен.',
};
const retryableReplies = new Set(['busy', 'timeout', 'provider_limit', 'provider_error', 'invalid_response']);
const starterPrompts = [
  { icon: 'users', label: 'Поиграть вдвоём', query: 'Во что поиграть с другом на выходных?' },
  { icon: 'moon', label: 'Пройти за два вечера', query: 'Хочу сюжетную игру на два вечера' },
  { icon: 'coins', label: 'Найти игру до 1 500 ₽', query: 'Подбери игру до 1 500 рублей' },
];

const guideExamples = [
  ['skyrim-special-edition', 'Задание', 'Открыть дверь с когтем', 'Как в Skyrim открыть дверь с Золотым когтем?'],
  ['elden-ring', 'Босс', 'Пережить прыжок Маргита', 'Как в Elden Ring пережить прыжок Маргита с молотом?'],
  ['cyberpunk-2077', 'Билд', 'Собрать нетраннера', 'Как собрать билд нетраннера в Cyberpunk 2077?'],
  ['hades', 'Прокачка', 'Подготовиться к побегу', 'Что прокачать для первого побега в Hades?'],
  ['cyberpunk-2077', 'Графика', 'Разобраться с просадками FPS', 'Cyberpunk 2077 на ПК подтормаживает. Что проверить сначала?'],
  ['path-of-exile', 'Первые шаги', 'Добраться с берега в город', 'Впервые запустил Path of Exile. Что делать на берегу?'],
];
function guideExamplesMarkup(getGame, esc, ic) {
  const tiles = guideExamples.flatMap(([id, category, label, query]) => {
    const game = getGame(id);
    if (!game?.guides?.length) return [];
    return [`<button type="button" class="guide-example" data-suggest="${esc(query)}" data-game-id="${esc(id)}">
      <img src="${esc(game.image)}" alt="" width="58" height="46" loading="lazy">
      <span><small>${esc(category)} · ${esc(game.title)}</small><b>${esc(label)}</b></span>${ic('arrow', 15)}</button>`];
  });
  return tiles.length ? `<details class="guide-examples"><summary>${ic('book', 18)} Примеры вопросов по прохождению ${ic('chevron', 16)}</summary>
    <div class="guide-example-grid">${tiles.join('')}</div></details>` : '';
}

// Ratings live for the page session only; the server receives a counted event, never the text.
const ratedReplies = new Map();
export function rateReply(key, value) { ratedReplies.set(key, value); }
export function replyKey(reply) {
  const text = String(reply?.text || '');
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return (reply?.activeGameId || '') + ':' + (h >>> 0).toString(36);
}
const modeLabel = reply => reply.kind === 'ai' ? ['ai', 'AI-ответ'] :
  reply.kind === 'verified' || (!reply.kind && reply.type === 'guide' && reply.progress?.topic && !reply.progress.unverified) ? ['catalog', 'Проверенный гайд'] :
  reply.type === 'recommendations' ? ['catalog', 'Подбор по каталогу'] : ['catalog', 'Напарник'];

export function fitMessageField(field) {
  if (field?.tagName !== 'TEXTAREA') return;
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
}

export function chatRequestId(crypto = globalThis.crypto) {
  if (crypto?.randomUUID) return crypto.randomUUID();
  // randomUUID requires HTTPS, while getRandomValues also works on local-network HTTP.
  if (crypto?.getRandomValues) return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

export function receivedChatHistory(data, requestId) {
  const history = data?.history;
  const replyText = data?.reply?.text;
  if (!Array.isArray(history) || history.length < 2 || typeof replyText !== 'string' || !replyText.trim() ||
      history.at(-1)?.role !== 'assistant' ||
      !history.every(turn => turn?.role === 'assistant' || turn?.role === 'user') ||
      !history.some((turn, index) => turn.role === 'assistant' && turn.reply?.text === replyText &&
        (!requestId || (history[index - 1]?.role === 'user' && history[index - 1].requestId === requestId)))) {
    throw new Error('Сервер прислал неполный ответ. Попробуй повторить запрос.');
  }
  return history;
}

export function bindPromptForm(form) {
  const field = form?.elements?.message;
  if (field?.tagName !== 'TEXTAREA') return;
  const touchKeyboard = window.matchMedia?.('(pointer: coarse)').matches === true;
  field.enterKeyHint = touchKeyboard ? 'enter' : 'send';
  const update = () => {
    fitMessageField(field);
    const send = form.querySelector('button[type="submit"]');
    send.disabled = send.dataset.busy === 'true' || !field.value.trim();
  };
  update();
  field.addEventListener('input', update);
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    if (touchKeyboard && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    if (!field.disabled && !event.repeat && !form.querySelector('button[type="submit"]:disabled')) form.requestSubmit();
  });
}

export function renderChat({root, state, pending, chatError, failedRequest, draft = '', activity = '', unread = false, onRead = () => {}, ic, esc, form, getGame, source}) {
  const history = state.history || [];
  const previous = history.findLast(turn => turn.role === 'assistant')?.reply;
  const lastAssistant = history.findLastIndex(turn => turn.role === 'assistant');
  const needsGame = previous?.awaitingGame === true;
  const similar = previous?.type === 'recommendations';
  const visibleId = similar ? previous.referenceGameId : previous?.activeGameId;
  const active = !pending && !chatError && !needsGame && visibleId ? getGame(visibleId) : null;
  const hasConversation = Boolean(history.length || pending || failedRequest);
  const lock = pending ? 'disabled' : '';
  const gameUrl = (game, platform) => '#game/' + esc(encodeURIComponent(game.id)) +
    (platform ? '?platform=' + encodeURIComponent(platform) : '');
  const mark = '<img class="companion-mark" src="/assets/mark.svg" alt="" width="24" height="24">';
  const account = state.user?.isDemo ? 'demo' : 'guest';
  const previousLog = root.querySelector('.companion-thread');
  const scrollTop = previousLog?.dataset?.owner === account ? previousLog.scrollTop : 0;
  const previousShell = root.querySelector('.companion');
  const previousForm = previousShell?.querySelector('[data-prompt="chat"]');
  const openReasons = new Set(previousLog?.dataset?.owner === account
    ? Array.from(previousLog.querySelectorAll('.companion-why[open]'), el => el.dataset.reason) : []);

  function suggestion(item, game, verified = false) {
    const query = typeof item === 'string' ? item : item?.query;
    if (!query) return '';
    const gameId = getGame(item?.gameId)?.id || game?.id;
    const label = typeof item === 'object' && item.label ? item.label : query;
    return `<button type="button" class="companion-suggestion" data-suggest="${esc(query)}" ${gameId ? `data-game-id="${esc(gameId)}"` : ''} ${verified && gameId ? 'data-verified' : ''} ${lock}><span>${esc(label)}</span>${ic('arrow',15)}</button>`;
  }
  function mine(text, entering = false) {
    return `<article class="companion-mine${entering ? ' is-entering' : ''}" aria-label="Твой запрос"><p>${esc(text)}</p></article>`;
  }
  function recommendation(rec, requestedPlatform, index, turnIndex) {
    const game = getGame(rec.id);
    if (!game) return '';
    const id = esc(game.id);
    const saved = state.favorites?.includes(game.id) || false;
    const {platform, wallet, freeStore} = purchaseOptions(game, requestedPlatform);
    const details = gameUrl(game, platform);
    const store = wallet ? `<a class="companion-detail companion-store" href="${esc(walletUrl(wallet,game.id))}" data-handoff="${id}" target="_blank" rel="noreferrer" aria-label="${esc(wallet.action)} через BANKA PAY, ${esc(game.title)}">${ic('wallet',15)} ${esc(wallet.action)} ${ic('external',12)}</a>` :
      freeStore ? `<a class="companion-detail companion-store" href="${esc(freeStore.url)}" target="_blank" rel="noreferrer">${esc(freeStore.label)} ${ic('external',12)}</a>` : '';
    const offer = gameOffer(game);
    const price = offer ? `<span class="companion-price" title="Демонстрационная цена"><strong>${rubles.format(offer.current)}</strong> <small>Демо −${offer.percent}%</small></span>` :
      `<span class="companion-price">${game.priceRub === 0 ? 'Бесплатно' : game.status === 'upcoming' ? 'Скоро выйдет' : 'Цена не подтверждена'}</span>`;
    const reasonKey = turnIndex + ':' + id;
    return `<article class="companion-game">
      <a class="companion-cover" href="${details}" tabindex="-1" aria-hidden="true">${poster(game,esc)}</a>
      <div class="companion-game-body">
        ${index === 0 ? '<b class="best-match">Лучшее совпадение</b>' : ''}<h3><a href="${details}">${esc(game.title)}</a></h3>
        <div class="companion-game-meta"><span class="companion-genre">${esc(game.genres?.[0] || '')}</span>${price}</div>
      </div>
      <button type="button" class="save ${saved ? 'saved' : ''}" aria-label="${saved ? 'Убрать из избранного' : 'В избранное'}: ${esc(game.title)}" aria-pressed="${saved}" data-save="${id}">${ic('bookmark',16)}</button>
      <div class="companion-game-actions">${store || `<a class="companion-detail" href="${details}">Об игре ${ic('right',13)}</a>`}${game.guides?.length ? `<button type="button" class="companion-guide" data-open-guide="${id}" ${lock} aria-label="Гайд по ${esc(game.title)}">${ic('book',14)} Гайд</button>` : ''}</div>
      ${rec.reason ? `<details class="companion-why" data-reason="${reasonKey}" ${openReasons.has(reasonKey) ? 'open' : ''}><summary>Почему подойдёт ${ic('chevron',15)}</summary><p>${esc(rec.reason)}</p></details>` : ''}
      </article>`;
  }
  function guideText(text, reply) {
    // The engine emits this marker only when the editor's guide has a verified step sequence.
    const step = reply.type === 'guide' && text.match(/^(.*?)\nШаг (\d{1,2}) из (\d{1,2})\.\s*([\s\S]+)$/u);
    if (!step || Number(step[2]) < 1 || Number(step[2]) > Number(step[3])) return `<p class="companion-answer-text">${esc(text)}</p>`;
    const dots = Array.from({length:Number(step[3])}, (_, i) => `<i class="${i < Number(step[2]) ? 'done' : ''}${i === Number(step[2]) - 1 ? ' now' : ''}"></i>`).join('');
    return `<div class="companion-step"><div><strong>${esc(step[1])}</strong><span>Шаг ${step[2]} из ${step[3]}</span></div><progress value="${step[2]}" max="${step[3]}" aria-label="Показанный шаг гайда"></progress><div class="companion-step-dots" aria-hidden="true">${dots}</div><p class="companion-answer-text">${esc(step[4])}</p></div>`;
  }
  function inlineSources(reply) {
    if (reply.type !== 'guide') return '';
    const list = (Array.isArray(reply.sources) ? reply.sources : []).filter(item => {
      try { return typeof item?.title === 'string' && new URL(item.url).protocol === 'https:'; } catch { return false; }
    }).slice(0, 2);
    if (!list.length) return '';
    return `<div class="companion-sources" aria-label="Источники ответа"><span>${ic('book',13)} Источник</span>${list.map(item =>
      `<a href="${esc(item.url)}" target="_blank" rel="noreferrer">${esc(item.title)} ${ic('external',11)}</a>`).join('')}</div>`;
  }
  function feedback(reply) {
    const key = replyKey(reply);
    const rated = ratedReplies.get(key);
    const game = reply.activeGameId ? `data-feedback-game="${esc(reply.activeGameId)}"` : '';
    if (rated === 'up') return `<div class="companion-feedback is-rated" tabindex="-1" role="status">${ic('check',14)} Спасибо за оценку! Она помогает улучшать ответы напарника.</div>`;
    if (rated === 'down') return `<div class="companion-feedback is-rated" tabindex="-1" role="status">${ic('info',14)} Понял. ${!['guide','recommendations'].includes(reply.type) ? 'Попробуй уточнить вопрос.' : `<button type="button" class="companion-mini" data-suggest="${reply.type === 'guide' ? 'Давай по шагам' : 'Другие варианты'}" ${lock}>${reply.type === 'guide' ? 'Разобрать по шагам' : 'Показать другие'}</button>`}</div>`;
    return `<div class="companion-feedback"><span>Ответ помог?</span>
      <button type="button" data-feedback="up" data-feedback-key="${esc(key)}" ${game} aria-label="Ответ помог">${ic('thumbUp',15)}</button>
      <button type="button" data-feedback="down" data-feedback-key="${esc(key)}" ${game} aria-label="Ответ не помог">${ic('thumbDown',15)}</button></div>`;
  }
  function turn(message, index) {
    if (message.role === 'user') return mine(message.text);
    const reply = message.reply || {};
    const latest = index === lastAssistant && !pending;
    const suggested = Array.isArray(reply.recommendations) ? reply.recommendations : [];
    const knownRecs = suggested.filter(rec => rec && getGame(rec.id));
    const recs = knownRecs.map((rec, i) => recommendation(rec, reply.platform ?? state.profile?.platform, i, index)).join('');
    const share = recs && knownRecs.length <= 3 ? `<button type="button" class="companion-share" aria-label="Поделиться подборкой" data-share-picks="${esc(knownRecs.map(rec => rec.id).join(','))}">${ic('share',16)} <span>Поделиться подборкой</span></button>` : '';
    const missing = reply.progress?.unverified || reply.type === 'clarification' || (reply.type === 'recommendations' && !recs);
    const [modeKind, modeText] = modeLabel(reply);
    const fallback = reply.kind !== 'verified' && reply.mode === 'catalog' && fallbackCopy[reply.fallbackReason];
    const retry = latest && !chatError && fallback && retryableReplies.has(reply.fallbackReason) && history[index - 1]?.role === 'user'
      ? '<button type="button" class="companion-mini companion-retry-ai" data-action="retry-ai">Спросить ИИ ещё раз</button>' : '';
    const nudge = latest && recs && !(state.favorites || []).length &&
      !history.slice(0, index).some(turn => turn.reply?.recommendations?.length)
      ? `<p class="companion-nudge">${ic('bookmark',14)} Нажми на закладку у понравившейся игры, чтобы не потерять её.</p>` : '';
    return `<article class="companion-response ${missing ? 'companion-clarify' : ''}${latest && activity === 'reply' ? ' is-entering' : ''}" aria-label="Ответ BANKA AI" ${latest ? 'data-latest-reply' : ''}>
      <div class="companion-byline"><span class="companion-avatar">${mark}</span><strong>BANKA AI</strong><span class="companion-mode is-${modeKind}">${esc(modeText)}</span>${share}</div>
      <div class="companion-bubble">
        ${missing && reply.type !== 'recommendations' ? `<span class="companion-flag">${ic('info',13)} ${reply.progress?.unverified ? 'Нет подтверждённого гайда' : 'Нужны детали'}</span>` : ''}
        ${guideText(String(reply.text || message.text || ''),reply)}
        ${inlineSources(reply)}
        ${fallback ? `<p class="companion-fallback-note">${ic('info',14)} ${esc(fallback)}</p>${retry}` : ''}
      </div>
      ${recs ? `<section class="companion-picks" aria-label="Подходящие игры"><div class="companion-picks-label">${ic('spark',14)} Игры в подборке <span>${knownRecs.length}</span></div><div class="companion-games">${recs}</div></section>` : ''}
      ${suggested.length > knownRecs.length ? '<p class="companion-answer-text">В подборке есть игры, для которых не загрузились карточки. <button class="text-link" type="button" data-action="reload">Обновить каталог</button></p>' : ''}
      ${nudge}
      ${latest ? feedback(reply) : ''}
    </article>`;
  }
  const starter = `<div class="companion-welcome"><div>
    <h2>С чего <em>начнём?</em></h2>
    <p>Спроси про игру или расскажи, во что хочется сыграть.</p></div></div>
    <div class="companion-starters" role="group" aria-label="Начать подбор">${starterPrompts.map(s => `<button type="button" data-suggest="${esc(s.query)}"><span class="starter-symbol">${ic(s.icon,19)}</span><span>${esc(s.label)}</span>${ic('arrow',15)}</button>`).join('')}</div>
    ${!hasConversation ? guideExamplesMarkup(getGame, esc, ic) : ''}`;
  const previousGame = previous?.type === 'guide' && !needsGame ? active : null;
  let prompts = Array.isArray(previous?.suggestions) ? previous.suggestions : [];
  if (previous?.type === 'recommendations' && Array.isArray(previous.recommendations) && previous.recommendations.length) {
    const controls = ['Другие варианты'];
    if (previous.recommendations.some(rec => getGame(rec?.id)?.priceRub > 0)) controls.push('А подешевле?');
    const details = prompts.filter(item => {
      const query = typeof item === 'string' ? item : item?.query;
      return !/другие.*вариант|ещ[её] вариант|подешевле/i.test(query);
    });
    prompts = [...details.slice(0,4 - controls.length), ...controls];
  }
  const materials = (Array.isArray(previous?.sources) ? previous.sources : []).filter(item => {
    try { return typeof item?.title === 'string' && new URL(item.url).protocol === 'https:'; }
    catch { return false; }
  });
  const about = !pending && !chatError && materials.length > 0;
  const waiting = pending ? `${mine(pending.message, activity === 'send')}<article class="companion-response companion-wait"><span class="companion-avatar is-thinking">${mark}</span><div class="companion-wait-copy"><span>${pending.mode === 'verified' ? 'Открываю проверенный гайд' : 'Обдумываю твой вопрос'}</span><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></div></article>` : '';
  const error = chatError ? `<div class="error-box companion-delivery" role="alert"><strong>Ответ не получен</strong><p>${esc(chatError)}</p>${failedRequest ? '<div class="retry-area"><button type="button" class="secondary" data-action="retry-chat">Повторить запрос</button></div>' : ''}</div>` : '';

  const markup = `<section class="chat-shell companion${hasConversation ? ' has-history' : ''}">
    <header class="companion-header"><div class="companion-header-copy"><h1>Игровой напарник</h1>
      ${active ? `<a class="companion-focus" href="${gameUrl(active)}"><img src="${esc(active.image)}" alt="" width="40" height="25"><span>${similar ? 'Похожие на' : 'В диалоге'} <strong>${esc(active.title)}</strong></span></a>` : ''}</div>
      ${hasConversation ? `<div class="companion-header-actions">
        ${about ? `<button type="button" class="companion-about-button" data-about-reply aria-label="Об этом ответе" aria-haspopup="dialog" aria-controls="companion-answer-info">${ic('book',15)} <span>Об этом ответе</span></button>` : ''}
        <button type="button" class="secondary" data-action="clear-chat" aria-label="Новый диалог" ${lock}>${ic('chat',16)}<span>Новый диалог</span></button>
      </div>` : ''}</header>
    <div class="messages companion-thread" data-owner="${account}" role="log" aria-label="История диалога" tabindex="0" aria-live="off">${hasConversation ? '' : starter}${history.map((item, i) => turn(item, i)).join('')}${waiting}${!pending && chatError && failedRequest ? mine(failedRequest.message) : ''}${error}</div>
    ${!pending && !chatError && prompts.length ? `<div class="companion-follow" role="group" aria-label="Продолжить диалог">${prompts.slice(0,4).map(s => suggestion(s,previousGame,previous?.kind === 'verified' && (typeof s === 'string' && (
      /^(?:Следующий шаг|Начать по шагам|Продолжить)$/.test(s) || previousGame?.guides?.some(g => g.topic === s))))).join('')}</div>` : ''}
    <div class="companion-jump-slot"><button class="companion-jump" type="button" data-action="chat-end" hidden>${ic('chevron',16)} <span></span></button></div>
    <div class="chat-composer companion-composer">${form('chat', similar ? 'Уточни подборку или задай новый вопрос…' : active ? 'Продолжи про ' + active.title + ' или задай новый вопрос…' : 'Твоё сообщение…', draft)}</div>
    <div class="companion-announcement" role="status"></div>
    ${about ? `<dialog class="companion-info" id="companion-answer-info" aria-labelledby="companion-info-title">
      <div class="modal-pad"><button type="button" class="dialog-close" data-close-about aria-label="Закрыть">${ic('x',17)}</button>
      <h2 class="modal-title" id="companion-info-title">Об этом ответе</h2>
      <p class="companion-info-caption">${previous.progress?.unverified ? 'Подтверждённого гайда по этому вопросу пока нет. Ниже справочные материалы об игре.' : 'Материалы к последнему ответу напарника.'}</p>
      <div class="companion-info-links">${materials.map(source).join('')}</div>
      ${active && previous.progress?.stage ? `<p class="companion-info-stage"><strong>Твоя отметка</strong>${esc(previous.progress.stage)}</p>` : ''}</div>
    </dialog>` : ''}</section>`;

  // Keep the composer mounted while the conversation changes, so a draft, selection
  // and open software keyboard survive the arrival of a reply.
  const keepComposer = previousForm && previousLog?.dataset?.owner === account;
  if (keepComposer) {
    const template = root.ownerDocument.createElement('template');
    template.innerHTML = markup;
    const next = template.content.firstElementChild;
    const dock = previousForm.parentElement;
    const announcement = previousShell.querySelector('.companion-announcement');
    const nextDock = next.querySelector('.companion-composer');
    const nextForm = nextDock.firstElementChild;
    previousShell.className = next.className;
    for (const child of [...previousShell.children]) if (child !== dock && child !== announcement) child.remove();
    while (next.firstElementChild !== nextDock) dock.before(next.firstElementChild);
    const dialog = next.querySelector('.companion-info');
    if (dialog) previousShell.append(dialog);
    const field = previousForm.elements.message;
    field.placeholder = nextForm.elements.message.placeholder;
    if (field.value !== draft) field.value = draft;
    const send = previousForm.querySelector('button[type="submit"]');
    send.dataset.busy = String(Boolean(pending));
    send.disabled = Boolean(pending) || !field.value.trim();
    fitMessageField(field);
  } else {
    root.innerHTML = markup;
    bindPromptForm(root.querySelector('form[data-prompt="chat"]'));
  }
  const log = root.querySelector('.companion-thread');
  const jump = root.querySelector('.companion-jump');
  const announcement = root.querySelector('.companion-announcement');
  if (log) log.scrollTop = scrollTop;
  if (log && jump) {
    const syncJump = () => {
      if (unread && nearChatEnd(log)) { unread = false; onRead(); }
      jump.hidden = nearChatEnd(log, 160) && !unread;
      jump.dataset.unread = String(unread);
      jump.lastElementChild.textContent = unread ? 'Новый ответ' : 'К последним сообщениям';
    };
    jump.addEventListener('chat-read', () => { unread = false; syncJump(); });
    log.addEventListener('scroll', syncJump, {passive:true});
    syncJump();
  }
  if (announcement) {
    if (activity === 'send' && pending) announcement.textContent = pending.mode === 'verified' ? 'Открываю проверенный гайд' : 'Обдумываю твой вопрос';
    if (activity === 'reply') announcement.textContent = previous?.kind === 'ai' ? 'Ответ ИИ готов' : 'Ответ напарника готов';
    if (activity === 'send' && previousForm) previousForm.classList.add('just-sent');
    else previousForm?.classList.remove('just-sent');
    if (activity === 'error') announcement.textContent = '';
  }

  if (about) {
    const trigger = root.querySelector('[data-about-reply]');
    const dialog = root.querySelector('#companion-answer-info');
    trigger.addEventListener('click', () => dialog.showModal());
    dialog.querySelector('[data-close-about]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => trigger.focus({preventScroll:true}));
  }
}
