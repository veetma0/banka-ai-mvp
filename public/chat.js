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
  { icon: 'users', label: 'Кооператив на выходные', query: 'Во что поиграть с другом на выходных?' },
  { icon: 'moon', label: 'Сюжет на два вечера', query: 'Хочу сюжетную игру на два вечера' },
  { icon: 'coins', label: 'Уложиться в 1 500 ₽', query: 'Подбери игру до 1 500 рублей' },
];

export function renderChat({root, state, pending, chatError, failedRequest, ic, esc, form, getGame, source}) {
  const history = state.history || [];
  const previous = history.findLast(turn => turn.role === 'assistant')?.reply;
  const needsGame = previous?.awaitingGame === true;
  const active = !pending && !chatError && !needsGame && previous?.activeGameId ? getGame(previous.activeGameId) : null;
  const hasConversation = Boolean(history.length || pending || failedRequest);
  const lock = pending ? 'disabled' : '';
  const gameUrl = game => '#game/' + esc(encodeURIComponent(game.id));
  const robot = '<span class="companion-bot" aria-hidden="true"><i></i><b></b></span>';

  function suggestion(item, game) {
    const query = typeof item === 'string' ? item : item?.query;
    if (!query) return '';
    const gameId = getGame(item?.gameId)?.id || game?.id;
    const label = typeof item === 'object' && item.label ? item.label : query;
    return `<button type="button" class="companion-suggestion" data-suggest="${esc(query)}" ${gameId ? `data-game-id="${esc(gameId)}"` : ''} ${lock}>${esc(label)} ${ic('arrow',14)}</button>`;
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
      <div class="companion-game-actions"><a class="companion-detail" href="${gameUrl(game)}">Карточка игры ${ic('right',13)}</a>${game.guides?.length ? `<button type="button" class="companion-guide" data-chat-guide="${id}" data-game-id="${id}" ${lock}>${ic('chat',14)} Спросить об игре</button>` : ''}</div>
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
      <div class="companion-byline">${robot}<strong>BANKA AI</strong></div>
      ${guideText(String(reply.text || message.text || ''),reply)}
      ${recs ? `<div class="companion-games" aria-label="Подходящие игры">${recs}</div>` : ''}
    </article>`;
  }
  const starter = `<div class="companion-welcome"><div class="companion-welcome-art" aria-hidden="true"></div>
    <div><h2>Во что играем?</h2><p>Расскажи, во что хочется поиграть или на каком моменте нужна подсказка.</p></div></div>
    <div class="companion-starters" aria-label="Начать подбор">${starterPrompts.map(s => `<button type="button" data-suggest="${esc(s.query)}">${ic(s.icon,17)}<span>${esc(s.label)}</span>${ic('arrow',14)}</button>`).join('')}</div>`;
  const previousGame = previous?.type === 'guide' && !needsGame ? active : null;
  const prompts = Array.isArray(previous?.suggestions) && previous.suggestions.length
    ? previous.suggestions
    : previous?.type === 'recommendations' && previous.recommendations?.length ? ['А подешевле?', 'А за два вечера?', 'Покажи ещё варианты'] : [];
  const materials = (previous?.sources || []).filter(item => {
    try { return typeof item?.title === 'string' && new URL(item.url).protocol === 'https:'; }
    catch { return false; }
  });
  const about = !pending && !chatError && materials.length > 0;
  const fallback = !pending && !chatError && previous?.mode === 'catalog' && fallbackCopy[previous.fallbackReason];
  const waiting = pending ? `${mine(pending.message)}<article class="companion-response companion-wait" role="status">${robot}<span>${pending.mode === 'guide' ? 'Сверяю гайд' : 'Проверяю каталог'}</span><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></article>` : '';
  const error = chatError ? `<div class="error-box" role="alert">${esc(chatError)}${failedRequest ? '<div class="retry-area"><button type="button" class="secondary" data-action="retry-chat">Повторить запрос</button></div>' : ''}</div>` : '';

  root.innerHTML = `<section class="chat-shell companion"><a class="back" href="#home">${ic('back',15)} На главную</a>
    <header class="companion-header"><div class="companion-avatar">${robot}</div><div><h1>Игровой напарник</h1>
      <p>${active ? `Обсуждаем <a class="companion-focus" href="${gameUrl(active)}">${esc(active.title)}</a>` : 'Подбор игр и помощь в прохождении'}</p></div>
      ${hasConversation ? `<div class="companion-header-actions">
        ${about ? `<button type="button" class="companion-about-button" data-about-reply aria-haspopup="dialog" aria-controls="companion-answer-info">${ic('book',15)} Об этом ответе</button>` : ''}
        <button type="button" class="secondary" data-action="clear-chat" aria-label="Новый диалог" ${lock}>${ic('chat',16)}<span>Новый диалог</span></button>
      </div>` : ''}</header>
    ${fallback ? `<p class="companion-status" role="status">${esc(fallback)}</p>` : ''}
    <div class="messages companion-thread" aria-live="polite">${hasConversation ? '' : starter}${history.map(turn).join('')}${waiting}${!pending && chatError && failedRequest ? mine(failedRequest.message) : ''}${error}</div>
    ${!pending && !chatError && prompts.length ? `<div class="companion-follow" aria-label="Продолжить диалог">${prompts.slice(0,4).map(s => suggestion(s,previousGame)).join('')}</div>` : ''}
    <div class="chat-composer companion-composer">${form('chat', active ? 'Уточни вопрос или начни новую тему…' : 'Напиши напарнику…')}</div>
    ${about ? `<dialog class="companion-info" id="companion-answer-info" aria-labelledby="companion-info-title">
      <div class="modal-pad"><button type="button" class="dialog-close" data-close-about aria-label="Закрыть">${ic('x',17)}</button>
      <h2 class="modal-title" id="companion-info-title">Об этом ответе</h2>
      <p class="companion-info-caption">${previous.progress?.unverified ? 'Подтверждённого гайда по этому вопросу пока нет. Ниже справочные материалы об игре.' : 'Материалы к последнему ответу напарника.'}</p>
      <div class="companion-info-links">${materials.map(source).join('')}</div>
      ${active && previous.progress?.stage ? `<p class="companion-info-stage"><strong>Твоя отметка</strong>${esc(previous.progress.stage)}</p>` : ''}</div>
    </dialog>` : ''}</section>`;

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
