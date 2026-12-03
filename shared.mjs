// Shared by the Node/SQLite server and the hosted Worker adapter.
export const demoGames = ['gta-vi', 'dishonored-2', 'cyberpunk-2077', 'it-takes-two', 'hades', 'elden-ring', 'portal-2'];
export const defaultProfile = () => ({platform: '', genres: [], played: [], budget: null, players: null, hours: null, hardware: '', playing:'', avatar:''});

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new ApiError(status, message); };
export function boundedText(value, max) {
  if (typeof value !== 'string' || value.length > max) fail(400,'Проверьте длину текстового поля.');
  return value.trim();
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
      case 'platform':
      case 'hardware':
        next[field] = boundedText(value,field === 'platform' ? 32 : 240);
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
  const active = Object.hasOwn(result,'activeGameId') ? result.activeGameId : context.activeGameId;
  reply.awaitingGame = Boolean(context.awaitingGame);
  reply.activeGameId = reply.awaitingGame ? null : active || null;
  if (reply.activeGameId && result.type !== 'recommendations') {
    const entry = result.context?.progress?.[active];
    if (entry) reply.progress = Object.fromEntries(['topic','step','stage','closed','unverified'].filter(key=>entry[key]!==undefined).map(key=>[key,entry[key]]));
  }
  if (Array.isArray(result.suggestions)) reply.suggestions=result.suggestions.slice(0,4);
  if (result.mode !== 'ai') reply.fallbackReason = fallbackReason || result.fallbackReason || 'catalog';
  return reply;
}

export function appendExchange(history, message, reply) {
  const sentAt = new Date().toISOString();
  return [...history, {role:'user',text:message,sentAt}, {role:'assistant',text:reply.text,reply,sentAt}].slice(-30);
}
