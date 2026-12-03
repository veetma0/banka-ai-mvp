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
  const active = getGame(pending?.gameId || previous?.activeGameId || state.profile?.playing);
  const hasConversation = Boolean(history.length || pending || failedRequest);
  const guidable = state.games.filter(game => game.guides?.length || game.id === active?.id);
  const lock = pending ? 'disabled' : '';
  const gameUrl = game => '#game/' + esc(encodeURIComponent(game.id));
  const robot = '<span class="companion-bot" aria-hidden="true"><i></i><b></b></span>';
  const before = root.querySelector?.('.companion-side');
  const sideOpen = before ? before.open : Boolean(globalThis.matchMedia?.('(min-width: 860px)').matches);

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
      <div class="companion-game-actions"><a class="companion-detail" href="${gameUrl(game)}">Карточка игры ${ic('right',13)}</a>${game.guides?.length ? `<button type="button" class="companion-guide" data-chat-guide="${id}" data-game-id="${id}" ${lock}>${ic('book',14)} Гайд</button>` : ''}</div>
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
    const sources = (reply.sources || []).map(source).join('');
    const title = getGame(reply.activeGameId)?.title;
    const typeLabel = reply.type === 'guide' ? (title || 'Прохождение') : reply.type === 'recommendations' ? 'Подбор игр' : '';
    const fallback = reply.mode === 'catalog' && fallbackCopy[reply.fallbackReason];
    const missing = reply.progress?.unverified || reply.type === 'clarification' || (reply.type === 'recommendations' && !recs);
    return `<article class="companion-response ${missing ? 'companion-clarify' : ''}" aria-label="Ответ BANKA AI">
      <div class="companion-byline">${robot}<strong>BANKA AI</strong>${typeLabel ? `<span>${esc(typeLabel)}</span>` : ''}</div>
      ${guideText(String(reply.text || message.text || ''),reply)}
      ${recs ? `<div class="companion-games" aria-label="Подходящие игры">${recs}</div>` : ''}
      ${sources ? `<details class="companion-sources" ${reply.type === 'guide' ? 'open' : ''}><summary>${ic('book',13)} Источники <span>${(reply.sources || []).length}</span> ${ic('chevron',13)}</summary><div>${sources}</div></details>` : ''}
      <div class="companion-mode">${ic(reply.mode === 'ai' ? 'sparkles' : 'layers',13)} ${esc(fallback || (reply.mode === 'ai' ? 'AI · CometAPI' : 'Игровой каталог'))}</div>
    </article>`;
  }
  function gamePanel(game) {
    const current = game && active?.id === game.id;
    const progress = current && previous?.activeGameId === game.id && previous?.progress;
    return `${game ? `<a href="${gameUrl(game)}" class="companion-side-art"><img src="${esc(game.image)}" alt="" decoding="async"></a>
        <a class="companion-side-title" href="${gameUrl(game)}">${esc(game.title)} ${ic('right',14)}</a>` : ''}
      ${progress?.stage ? `<p class="companion-stage"><small>Твоя отметка</small>${esc(progress.stage)}</p>` : ''}
      ${progress?.topic && !progress.unverified ? `<p class="companion-stage"><small>Последняя тема</small>${esc(progress.topic)}</p>` : ''}
      ${game ? `<button type="button" class="companion-enter" data-chat-guide="${esc(game.id)}" data-game-id="${esc(game.id)}" ${lock}>${ic('book',15)} ${current ? 'Вернуться к гайдам' : 'Начать прохождение'} ${ic('arrow',14)}</button>` : ''}`;
  }
  const starter = `<div class="companion-welcome"><div class="companion-welcome-art" aria-hidden="true"></div>
    <div><h2>Во что играем?</h2><p>Опиши, что ищешь, или выбери игру и расскажи, где застрял.</p></div></div>
    <div class="companion-starters" aria-label="Начать подбор">${starterPrompts.map(s => `<button type="button" data-suggest="${esc(s.query)}">${ic(s.icon,17)}<span>${esc(s.label)}</span>${ic('arrow',14)}</button>`).join('')}</div>`;
  const previousGame = previous?.type === 'guide' ? getGame(previous.activeGameId) : null;
  const prompts = Array.isArray(previous?.suggestions) && previous.suggestions.length
    ? previous.suggestions
    : previous?.type === 'recommendations' && previous.recommendations?.length ? ['А подешевле?', 'А за два вечера?', 'Покажи ещё варианты'] : [];
  const sideDefault = active || (previous?.recommendations || []).map(r => getGame(r.id)).find(g => g?.guides?.length)
    || guidable.find(g => state.favorites?.includes(g.id)) || guidable.find(g => g.guides?.some(guide => guide.steps?.length)) || guidable[0];
  const activeLabel = active?.id === state.profile?.playing ? 'Сейчас играешь' : 'Игра в фокусе';
  const waiting = pending ? `${mine(pending.message)}<article class="companion-response companion-wait" role="status">${robot}<span>${pending.mode === 'guide' ? 'Сверяю гайд' : 'Проверяю каталог'}</span><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></article>` : '';
  const error = chatError ? `<div class="error-box" role="alert">${esc(chatError)}${failedRequest ? '<div class="retry-area"><button type="button" class="secondary" data-action="retry-chat">Повторить запрос</button></div>' : ''}</div>` : '';

  root.innerHTML = `<section class="chat-shell companion"><a class="back" href="#home">${ic('back',15)} На главную</a>
    <header class="companion-header"><div class="companion-avatar">${robot}</div><div><h1>Игровой напарник</h1><p>${active ? `${activeLabel} · ${esc(active.title)}` : 'Подбор игр и помощь в прохождении'}</p></div>
    ${hasConversation ? `<button type="button" class="secondary" data-action="clear-chat" aria-label="Новый диалог" ${lock}>${ic('chat',16)}<span>Новый диалог</span></button>` : ''}</header>
    <div class="companion-layout"><div class="companion-main"><div class="messages companion-thread" aria-live="polite">${hasConversation ? '' : starter}${history.map(turn).join('')}${waiting}${!pending && chatError && failedRequest ? mine(failedRequest.message) : ''}${error}</div>
    ${!pending && !chatError && prompts.length ? `<div class="companion-follow" aria-label="Продолжить диалог">${prompts.slice(0,4).map(s => suggestion(s,previousGame)).join('')}</div>` : ''}
    <div class="chat-composer companion-composer">${form('chat', active ? 'Спроси про игру или уточни запрос' : 'Напиши напарнику…')}</div></div>
    ${guidable.length ? `<details class="companion-side" ${sideOpen ? 'open' : ''}><summary>${ic('game',18)}<span>${active ? activeLabel : 'Прохождение игры'}</span>${ic('chevron',15)}</summary>
      <div class="companion-side-body"><label><span>${active ? 'Сменить игру' : 'Выбери игру для гайда'}</span><select class="select" data-comp-game-picker ${lock}>${guidable.map(g => `<option value="${esc(g.id)}" ${sideDefault?.id === g.id ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
      <div data-comp-game-preview>${gamePanel(sideDefault)}</div></div></details>` : ''}
    </div></section>`;
  root.querySelector?.('[data-comp-game-picker]')?.addEventListener('change', event => {
    root.querySelector('[data-comp-game-preview]').innerHTML = gamePanel(getGame(event.target.value));
  });
}
