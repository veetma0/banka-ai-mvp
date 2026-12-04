// Shared by the Node/SQLite server and the hosted Worker adapter.
export const demoGames = ['gta-vi', 'dishonored-2', 'cyberpunk-2077', 'it-takes-two', 'hades', 'elden-ring', 'portal-2'];
export const defaultProfile = () => ({platform: '', genres: [], played: [], budget: null, players: null, hours: null, hardware: '', playing:'', avatar:''});

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new ApiError(status, message); };
const interfaceEvents = new Set([
  'welcome_view', 'welcome_start', 'welcome_dismiss', 'resume_view', 'resume_click',
  'collection_share', 'collection_open',
  'streak_view', 'profile_meter_click', 'tab_return',
]);
// answer_* rate the latest reply; the optional game is the one the reply was about.
const gameEvents = new Set(['pay_click', 'game_open', 'pay_demo', 'answer_helpful', 'answer_unhelpful']);

export function clientEvent(input, validateGame) {
  const {type, gameId, amount} = input;
  if (interfaceEvents.has(type)) {
    if (Object.keys(input).some(key => key !== 'type')) fail(400, 'Для этого события нужен только его тип.');
    return {type, gameId:''};
  }
  if (!gameEvents.has(type)) fail(400,'Неизвестное событие.');
  if (gameId) validateGame(gameId);
  if (amount !== undefined && (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 1000000))
    fail(400,'Проверьте сумму.');
  return {type, gameId:gameId || ''};
}

// Keep counts for the delivered reply, independent of which game the client passed in.
export function replyEvents(reply, gamesById) {
  const events = [];
  if (reply.recommendations.length) events.push(['recommendations']);
  for (const {id} of reply.recommendations) {
    if (gamesById.has(id)) events.push(['recommendation_impression', id]);
  }
  if (reply.type === 'guide') {
    const game = gamesById.get(reply.activeGameId);
    events.push(['guide', game?.id || '']);
    const guide = game?.guides?.find(item => item.topic === reply.progress?.topic);
    if (!reply.progress?.unverified && guide && reply.sources.some(source => source.url === guide.sourceUrl))
      events.push(['guide_topic', game.id]);
  }
  if (reply.mode !== 'ai') events.push(['catalog_answer']);
  return events;
}

export function boundedText(value, max) {
  if (typeof value !== 'string' || value.length > max) fail(400,'Проверьте длину текстового поля.');
  return value.trim();
}
const legacyMobile = value => typeof value === 'string' && /^(?:android|ios|mobile)(?:\s*[/,]\s*(?:android|ios|mobile))*$/i.test(value.trim());

// Guests and demo users can return with older mobile-only defaults. Repair the copied
// conversation filter as well, but keep the rest of the profile, history and progress.
export function migrateStoredSpace(space) {
  const resetProfile = legacyMobile(space.profile?.platform);
  const resetFilter = legacyMobile(space.context?.criteria?.platform) &&
    space.context.criteria.mobileRequested !== true;
  if (resetProfile) space.profile.platform = '';
  if (resetFilter) space.context.criteria.platform = null;
  return resetProfile || resetFilter;
}
export const persistSpaceMigration = 'UPDATE spaces SET profile=?,context=? WHERE visitor=? AND demo=? AND profile=? AND context=?';

function cleanQuestion(text) {
  return text.normalize('NFC').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '').trim();
}

export function chatInput(input, validateGame) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400,'Ожидается объект JSON.');
  const message = cleanQuestion(boundedText(input.message, 1200));
  if (!message) fail(400, 'Введите вопрос или опишите игру, которую ищете.');
  if (input.gameId) validateGame(input.gameId);
  const modes = ['verified', 'guide', 'recommend', 'recommendations', 'chat', 'auto'];
  if (input.mode && !modes.includes(input.mode)) fail(400, 'Неизвестный режим помощника.');
  if (input.requestId != null && (typeof input.requestId !== 'string' || !/^[\w-]{8,64}$/.test(input.requestId))) fail(400,'Некорректный идентификатор запроса.');
  if (input.filters != null && (!input.filters || typeof input.filters !== 'object' || Array.isArray(input.filters))) fail(400,'Некорректные фильтры подбора.');
  const mode = {verified:'verified', guide:'guide', recommend:'recommend', recommendations:'recommend'}[input.mode];
  const validated = editProfile({},input.filters || {});
  const filters = {};
  for (const key of ['platform','genres','played','budget','players','hours','hardware']) {
    if (Object.hasOwn(validated,key)) filters[key] = validated[key];
  }
  if (legacyMobile(input.filters?.platform)) filters.platform = 'Mobile';
  return {message, gameId: input.gameId || undefined, mode, filters, requestId: input.requestId || undefined};
}

export function historyForModel(history) {
  return history.slice(-12).flatMap(turn => {
    const text = turn?.text ?? turn?.content;
    if (!['user','assistant'].includes(turn?.role) || typeof text !== 'string') return [];
    return [{role:turn.role,text:cleanQuestion(text.slice(0,1200))}];
  });
}

// The retained exchange is the idempotency record, local to this user's space.
export function repeatedExchange(history, input) {
  if (!input.requestId) return null;
  const index = history.findIndex(turn => turn.role === 'user' && turn.requestId === input.requestId);
  if (index < 0) return null;
  const original = history[index];
  if (original.text !== input.message || original.gameId !== input.gameId || original.mode !== input.mode || JSON.stringify(original.filters || {}) !== JSON.stringify(input.filters))
    fail(409,'Этот запрос уже был отправлен с другими параметрами.');
  const reply = history[index + 1]?.reply;
  return reply ? {reply,history} : null;
}

export function editProfile(profile, changes) {
  const next = {...profile};
  for (const [field,value] of Object.entries(changes)) {
    switch (field) {
      case 'avatar': {
        if (value === '') { next.avatar = ''; break; }
        if (typeof value !== 'string' || value.length > 12000 || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(value))
          fail(400,'Выберите корректное фото профиля.');
        const encoded = value.slice('data:image/jpeg;base64,'.length);
        if (encoded.length % 4 !== 0 || !atob(encoded).endsWith('\xff\xd9'))
          fail(400,'Не удалось прочитать фото профиля.');
        next.avatar = value;
        break;
      }
      case 'playing':
        next.playing = boundedText(value,100);
        break;
      case 'platform': {
        const platform = boundedText(value,32);
        next.platform = legacyMobile(platform) ? '' : platform;
        break;
      }
      case 'hardware':
        next.hardware = boundedText(value,240);
        break;
      case 'genres':
      case 'played':
        if (!Array.isArray(value) || value.length > (field === 'played' ? 128 : 64)) fail(400,'Некорректный список предпочтений.');
        next[field] = [...new Set(value.map(v => boundedText(v,100)).filter(Boolean))];
        break;
      case 'budget':
      case 'players':
      case 'hours': {
        const ceiling = {budget:1000000,players:256,hours:5000}[field];
        if (value === null || value === '') { next[field] = null; break; }
        if (typeof value !== 'number' || !Number.isFinite(value) || value < (field === 'budget' ? 0 : 1) || value > ceiling || (field==='players' && !Number.isInteger(value))) fail(400,'Проверьте числовое значение в профиле.');
        next[field] = value;
        break;
      }
      default: fail(400,'Неизвестное поле профиля.');
    }
  }
  return next;
}

export function userInfo(demo) {
  return {username: demo ? 'admin' : null, name: demo ? 'admin' : 'Гость', isDemo: Boolean(demo)};
}

export function publicReply(result, fallbackReason) {
  const recommendations = result.recommendations || [];
  const reply = {type: result.type, text: result.text, recommendations,
    gameIds: recommendations.map(r => r.id), sources: result.sources || [], mode: result.mode,
    provider: result.mode === 'ai' ? 'cometapi' : 'catalog'};
  const context = result.context || {};
  if (result.type === 'recommendations' && context.criteria)
    reply.platform = context.criteria.platform || '';
  const active = Object.hasOwn(result,'activeGameId') ? result.activeGameId : context.activeGameId;
  reply.awaitingGame = Boolean(context.awaitingGame);
  reply.activeGameId = reply.awaitingGame ? null : active || null;
  if (result.type === 'recommendations' && context.criteria?.similar)
    reply.referenceGameId = context.criteria.similar;
  reply.kind = result.type === 'recommendations' ? 'catalog' : result.verifiedGuide ? 'verified' :
    result.generated ? 'ai' : 'local';
  if (reply.activeGameId && result.type === 'guide') {
    const entry = result.context?.progress?.[active];
    if (entry) reply.progress = Object.fromEntries(['topic','step','stage','closed','unverified'].filter(key=>entry[key]!==undefined).map(key=>[key,entry[key]]));
  }
  if (Array.isArray(result.suggestions)) reply.suggestions=result.suggestions.slice(0,4);
  if (result.mode !== 'ai') {
    const reason = result.fallbackReason;
    reply.fallbackReason = reason && reason !== 'quota' ? reason : (reply.kind !== 'verified' && fallbackReason) || reason || 'catalog';
  }
  return reply;
}

export function appendExchange(history, message, reply, input = {}) {
  const sentAt = new Date().toISOString();
  const request = input.requestId ? {requestId:input.requestId,gameId:input.gameId,mode:input.mode,filters:input.filters} : {};
  return [...history, {role:'user',text:message,sentAt,...request}, {role:'assistant',text:reply.text,reply,sentAt}].slice(-30);
}
