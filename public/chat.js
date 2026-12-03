const fallbackCopy = {
  no_key: 'AI-сервис пока не подключён. Ответ собран по игровому каталогу.',
  daily_budget: 'Дневной бюджет AI исчерпан. Ответ собран по игровому каталогу.',
  daily_limit: 'Дневной лимит AI исчерпан. Ответ собран по игровому каталогу.',
  quota: 'Доступен подбор по игровому каталогу.',
  busy: 'Модель сейчас занята. Ответ собран по игровому каталогу.',
  not_configured: 'AI-сервис не подключён. Ответ собран по игровому каталогу.',
  provider_limit: 'Провайдер временно ограничил запросы. Ответ собран по игровому каталогу.',
  timeout: 'Модель не успела ответить. Использован игровой каталог.',
  invalid_response: 'Ответ модели не прошёл проверку. Использован игровой каталог.',
  provider_error: 'AI-сервис временно недоступен. Ответ собран по игровому каталогу.',
  catalog_unavailable: 'Каталог временно недоступен.',
};

const starters = [
  'Во что поиграть с другом на выходных?',
  'Хочу сюжетную игру на два вечера',
  'Как победить Маргита в Elden Ring?',
];

export function renderChat({
  root,
  state,
  pending,
  chatError,
  failedRequest,
  ic,
  esc,
  form,
  getGame,
  source,
}) {
  const history = state.history || [];
  const lastReply = history.findLast((turn) => turn.role === 'assistant')?.reply;
  const hasConversation = Boolean(history.length || pending || failedRequest);
  function chip(query) {
    return `<button type="button" class="pill" data-suggest="${esc(query)}">${esc(query)}</button>`;
  }
  function mine(text) {
    return `<article class="bubble mine" aria-label="Твой запрос"><p>${esc(text)}</p></article>`;
  }
  function recommendation(rec) {
    const game = getGame(rec.id);
    if (!game) return '';
    return `<a class="rec-row" href="#game/${esc(encodeURIComponent(game.id))}"><img loading="lazy" src="${esc(game.image)}" alt=""><span><strong>${esc(game.title)}</strong><small>${esc(rec.reason)}</small></span>${ic('right', 17)}</a>`;
  }
  function turn(message) {
    if (message.role === 'user') return mine(message.text);
    const reply = message.reply || {};
    const recs = (reply.recommendations || []).map(recommendation).join('');
    const sources = (reply.sources || []).map(source).join('');
    const engine = reply.mode === 'ai' ? 'CometAPI' : 'Каталог';
    const fallback =
      reply.mode === 'catalog' && (fallbackCopy[reply.fallbackReason] || 'Ответ из игрового каталога.');
    return `<article class="bubble" aria-label="Ответ BANKA AI"><div class="bot-name">${ic('sparkles', 14)} BANKA AI <span aria-hidden="true">·</span> ${engine}</div><p>${esc(reply.text || message.text)}</p>${recs}${sources ? `<div class="message-source" aria-label="Источники">${sources}</div>` : ''}${fallback ? `<div class="chat-fallback">${esc(fallback)}</div>` : ''}</article>`;
  }
  const waiting = pending
    ? `${mine(pending.message)}<article class="bubble pending-row" role="status"><div class="bot-name">${ic('sparkles', 14)} BANKA AI</div><p>Проверяю каталог <span class="typing" aria-hidden="true"><i></i><i></i><i></i></span></p></article>`
    : '';
  const error = chatError
    ? `<div class="error-box" role="alert">${esc(chatError)}${failedRequest ? '<div class="retry-area"><button type="button" class="secondary" data-action="retry-chat">Повторить запрос</button></div>' : ''}</div>`
    : '';
  const empty = !hasConversation
    ? `<article class="bubble"><div class="bot-name">${ic('sparkles', 14)} BANKA AI</div><p>Расскажи, во что уже играл и чего хочется сейчас. Если застрял в игре, напиши название и момент, с которым помочь.</p><div class="chat-chips">${starters.map(chip).join('')}</div></article>`
    : '';
  const suggestions =
    lastReply?.type === 'recommendations' && lastReply.recommendations?.length
      ? ['А до 1 500 рублей?', 'А за два вечера?', 'Покажи ещё варианты']
      : [];
  root.innerHTML = `<section class="chat-shell"><a class="back" href="#home">${ic('back', 15)} На главную</a><div class="chat-top"><h1>Игровой помощник</h1>${hasConversation ? `<button type="button" class="secondary" data-action="clear-chat" aria-label="Новый диалог" ${pending ? 'disabled' : ''}>${ic('chat', 16)}<span>Новый диалог</span></button>` : ''}</div><div class="messages" aria-live="polite">${empty}${history.map(turn).join('')}${waiting}${!pending && chatError && failedRequest ? mine(failedRequest.message) : ''}${error}</div><div class="chat-composer">${form('chat', hasConversation ? 'Уточни запрос или задай новый вопрос' : 'Опиши игру или задай вопрос')}${!pending && !chatError && suggestions.length ? `<div class="chat-chips" aria-label="Уточнить подборку">${suggestions.map(chip).join('')}</div>` : ''}</div></section>`;
}
