import { offerMarkup } from './offers.js';
import { poster } from './hub.js';

const fallbackCopy = {
  no_key: 'Модель не подключена. Ответ из каталога.',
  not_configured: 'Модель не подключена. Ответ из каталога.',
  daily_budget: 'Дневной бюджет AI исчерпан. Доступен подбор по каталогу.',
  daily_limit: 'Дневной лимит AI исчерпан. Доступен подбор по каталогу.',
  busy: 'Модель занята. Ответ из каталога.',
  provider_limit: 'Провайдер временно ограничил запросы. Ответ из каталога.',
  timeout: 'Модель не успела ответить. Ответ из каталога.',
  invalid_response: 'Ответ модели не прошёл проверку. Использован каталог.',
  provider_error: 'AI-сервис временно недоступен. Ответ из каталога.',
  catalog_unavailable: 'Каталог временно недоступен.',
};
const starterPrompts = [
  { icon: 'users', label: 'Поиграть вдвоём', query: 'Во что поиграть с другом на выходных?' },
  { icon: 'moon', label: 'Пройти за два вечера', query: 'Хочу сюжетную игру на два вечера' },
  { icon: 'coins', label: 'Найти игру до 1 500 ₽', query: 'Подбери игру до 1 500 рублей' },
];

export function fitMessageField(field) {
  if (field?.tagName !== 'TEXTAREA') return;
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
}

export function bindPromptForm(form) {
  const field = form?.elements?.message;
  if (field?.tagName !== 'TEXTAREA') return;
  const touchKeyboard = window.matchMedia?.('(pointer: coarse)').matches === true;
  field.enterKeyHint = touchKeyboard ? 'enter' : 'send';
  fitMessageField(field);
  field.addEventListener('input', () => fitMessageField(field));
  field.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    if (touchKeyboard && !event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    if (!field.disabled && !event.repeat && !form.querySelector('button[type="submit"]:disabled')) form.requestSubmit();
  });
}

export function renderChat({root, state, pending, chatError, failedRequest, draft = '', ic, esc, form, getGame, source}) {
  const history = state.history || [];
  const previous = history.findLast(turn => turn.role === 'assistant')?.reply;
  const needsGame = previous?.awaitingGame === true;
  const similar = previous?.type === 'recommendations';
  const visibleId = similar ? previous.referenceGameId : previous?.activeGameId;
  const active = !pending && !chatError && !needsGame && visibleId ? getGame(visibleId) : null;
  const hasConversation = Boolean(history.length || pending || failedRequest);
  const lock = pending ? 'disabled' : '';
  const gameUrl = game => '#game/' + esc(encodeURIComponent(game.id));
  const mark = '<img class="companion-mark" src="/assets/mark.svg" alt="" width="24" height="24">';
  const account = state.user?.isDemo ? 'demo' : 'guest';
  const previousLog = root.querySelector('.companion-thread');
  const scrollTop = previousLog?.dataset?.owner === account ? previousLog.scrollTop : 0;
  const previousField = root.querySelector('[data-prompt="chat"]')?.elements?.message;
  const selection = previousField && previousField === previousField.ownerDocument.activeElement
    ? [previousField.selectionStart, previousField.selectionEnd] : null;

  function suggestion(item, game) {
    const query = typeof item === 'string' ? item : item?.query;
    if (!query) return '';
    const gameId = getGame(item?.gameId)?.id || game?.id;
    const label = typeof item === 'object' && item.label ? item.label : query;
    return `<button type="button" class="companion-suggestion" data-suggest="${esc(query)}" ${gameId ? `data-game-id="${esc(gameId)}"` : ''} ${lock}><span>${esc(label)}</span>${ic('arrow',15)}</button>`;
  }
  function mine(text) {
    return `<article class="companion-mine" aria-label="Твой запрос"><p>${esc(text)}</p></article>`;
  }
  function recommendation(rec) {
    const game = getGame(rec.id);
    if (!game) return '';
    const id = esc(game.id);
    const saved = state.favorites?.includes(game.id) || false;
    return `<article class="companion-game">
      <div class="companion-cover"><a href="${gameUrl(game)}" aria-label="Подробнее об игре ${esc(game.title)}">${poster(game,esc)}</a>
      <button type="button" class="save ${saved ? 'saved' : ''}" aria-label="${saved ? 'Убрать из избранного' : 'В избранное'}: ${esc(game.title)}" aria-pressed="${saved}" data-save="${id}">${ic('bookmark',16)}</button></div>
      <div class="companion-game-body"><div class="companion-genre">${esc((game.genres || []).slice(0,2).join(' · '))}</div>
      <h3><a href="${gameUrl(game)}">${esc(game.title)}</a></h3>${rec.reason ? `<p>${esc(rec.reason)}</p>` : ''}
      ${offerMarkup(game,{compact:true})}
      <div class="companion-game-actions"><a class="companion-detail" href="${gameUrl(game)}">Об игре ${ic('right',13)}</a>${game.guides?.length ? `<button type="button" class="companion-guide" data-open-guide="${id}" ${lock}>${ic('book',14)} Гайд</button>` : ''}</div>
      </div></article>`;
  }
  function guideText(text, reply) {
    // The engine emits this marker only when the editor's guide has a verified step sequence.
    const step = reply.type === 'guide' && text.match(/^(.*?)\nШаг (\d{1,2}) из (\d{1,2})\.\s*([\s\S]+)$/u);
    if (!step || Number(step[2]) < 1 || Number(step[2]) > Number(step[3])) return `<p class="companion-answer-text">${esc(text)}</p>`;
    return `<div class="companion-step"><div><strong>${esc(step[1])}</strong><span>Шаг ${step[2]} из ${step[3]}</span></div><progress value="${step[2]}" max="${step[3]}" aria-label="Показанный шаг гайда"></progress><p class="companion-answer-text">${esc(step[4])}</p></div>`;
  }
  function turn(message) {
    if (message.role === 'user') return mine(message.text);
    const reply = message.reply || {};
    const recs = (reply.recommendations || []).map(recommendation).join('');
    const missing = reply.progress?.unverified || reply.type === 'clarification' || (reply.type === 'recommendations' && !recs);
    return `<article class="companion-response ${missing ? 'companion-clarify' : ''}" aria-label="Ответ BANKA AI">
      <div class="companion-byline">${mark}<strong>BANKA AI</strong></div>
      ${guideText(String(reply.text || message.text || ''),reply)}
      ${recs ? `<div class="companion-games" aria-label="Подходящие игры">${recs}</div>` : ''}
    </article>`;
  }
  const starter = `<div class="companion-welcome"><div>
    <h2>С чего <em>начнём?</em></h2>
    <p>Спроси про игру или расскажи, во что хочется сыграть.</p></div></div>
    <div class="companion-starters" role="group" aria-label="Начать подбор">${starterPrompts.map(s => `<button type="button" data-suggest="${esc(s.query)}"><span class="starter-symbol">${ic(s.icon,19)}</span><span>${esc(s.label)}</span>${ic('arrow',15)}</button>`).join('')}</div>`;
  const previousGame = previous?.type === 'guide' && !needsGame ? active : null;
  let prompts = Array.isArray(previous?.suggestions) ? previous.suggestions : [];
  if (previous?.type === 'recommendations' && previous.recommendations?.length) {
    const controls = ['Другие варианты'];
    if (previous.recommendations.some(rec => getGame(rec.id)?.priceRub > 0)) controls.push('А подешевле?');
    const details = prompts.filter(item => {
      const query = typeof item === 'string' ? item : item?.query;
      return !/другие.*вариант|ещ[её] вариант|подешевле/i.test(query);
    });
    prompts = [...details.slice(0,4 - controls.length), ...controls];
  }
  const materials = (previous?.sources || []).filter(item => {
    try { return typeof item?.title === 'string' && new URL(item.url).protocol === 'https:'; }
    catch { return false; }
  });
  const about = !pending && !chatError && materials.length > 0;
  const fallback = !pending && !chatError && previous?.mode === 'catalog' && fallbackCopy[previous.fallbackReason];
  const waiting = pending ? `${mine(pending.message)}<article class="companion-response companion-wait" role="status">${mark}<span>${pending.mode === 'guide' ? 'Сверяю гайд' : 'Готовлю ответ'}</span><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></article>` : '';
  const error = chatError ? `<div class="error-box" role="alert">${esc(chatError)}${failedRequest ? '<div class="retry-area"><button type="button" class="secondary" data-action="retry-chat">Повторить запрос</button></div>' : ''}</div>` : '';

  root.innerHTML = `<section class="chat-shell companion${hasConversation ? ' has-history' : ''}">
    <header class="companion-header"><div class="companion-header-copy"><h1>Игровой напарник</h1>
      ${active ? `<a class="companion-focus" href="${gameUrl(active)}"><img src="${esc(active.image)}" alt="" width="40" height="25"><span>${similar ? 'Похожие на' : 'В диалоге'} <strong>${esc(active.title)}</strong></span></a>` : ''}</div>
      ${hasConversation ? `<div class="companion-header-actions">
        ${about ? `<button type="button" class="companion-about-button" data-about-reply aria-haspopup="dialog" aria-controls="companion-answer-info">${ic('book',15)} Об этом ответе</button>` : ''}
        <button type="button" class="secondary" data-action="clear-chat" aria-label="Новый диалог" ${lock}>${ic('chat',16)}<span>Новый диалог</span></button>
      </div>` : ''}</header>
    ${fallback ? `<p class="companion-status" role="status">${esc(fallback)}</p>` : ''}
    <div class="messages companion-thread" data-owner="${account}" role="log" aria-label="История диалога" ${hasConversation ? 'tabindex="0"' : ''} aria-live="polite">${hasConversation ? '' : starter}${history.map(turn).join('')}${waiting}${!pending && chatError && failedRequest ? mine(failedRequest.message) : ''}${error}</div>
    ${!pending && !chatError && prompts.length ? `<div class="companion-follow" role="group" aria-label="Продолжить диалог">${prompts.slice(0,4).map(s => suggestion(s,previousGame)).join('')}</div>` : ''}
    <div class="chat-composer companion-composer">${form('chat', similar ? 'Уточни подборку или задай новый вопрос…' : active ? 'Продолжи про ' + active.title + ' или задай новый вопрос…' : 'Твоё сообщение…', draft)}</div>
    ${about ? `<dialog class="companion-info" id="companion-answer-info" aria-labelledby="companion-info-title">
      <div class="modal-pad"><button type="button" class="dialog-close" data-close-about aria-label="Закрыть">${ic('x',17)}</button>
      <h2 class="modal-title" id="companion-info-title">Об этом ответе</h2>
      <p class="companion-info-caption">${previous.progress?.unverified ? 'Подтверждённого гайда по этому вопросу пока нет. Ниже справочные материалы об игре.' : 'Материалы к последнему ответу напарника.'}</p>
      <div class="companion-info-links">${materials.map(source).join('')}</div>
      ${active && previous.progress?.stage ? `<p class="companion-info-stage"><strong>Твоя отметка</strong>${esc(previous.progress.stage)}</p>` : ''}</div>
    </dialog>` : ''}</section>`;

  const composer = root.querySelector('form[data-prompt="chat"]');
  if (composer?.elements?.message) {
    bindPromptForm(composer);
    if (selection) {
      composer.elements.message.focus({preventScroll:true});
      composer.elements.message.setSelectionRange(...selection);
    }
    root.querySelector('.companion-thread').scrollTop = scrollTop;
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
