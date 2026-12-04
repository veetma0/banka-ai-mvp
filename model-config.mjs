// CometAPI standard text rates in USD per million tokens, checked 2026-12-03.
// See docs/models.md for official sources and the evaluation protocol.
export const AI_MAX_INPUT = 8100;
export const AI_MAX_OUTPUT = 850;

export const DEFAULT_MODEL = 'gpt-4o-mini';
export const MODEL_PRICES = Object.freeze({
  'gpt-4o-mini': [0.12, 0.48],
  'gpt-4.1-mini': [0.32, 1.28],
  'gpt-5.4-nano': [0.16, 1.00],
  'gpt-5.4-mini': [0.60, 3.60],
  'gpt-6-luna': [0.08, 0.40],
  'gemini-2.5-flash-lite': [0.08, 0.32],
  'gemini-3.5-flash-lite': [0.24, 2.016],
  'gemini-3.5-flash': [1.20, 7.20],
  'gemini-3.8-flash': [0.60, 3.00],
  'gemini-4-hydrogen': [1.20, 6.00],
});

export function modelSettings(env) {
  const model = env.COMETAPI_MODEL || DEFAULT_MODEL;
  const prices = Object.hasOwn(MODEL_PRICES, model) ? MODEL_PRICES[model] : [];
  function rate(override, catalogue) {
    const value = Number(override ?? catalogue);
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error('Для выбранной модели укажите тарифы AI_INPUT_USD_PER_MILLION и AI_OUTPUT_USD_PER_MILLION.');
    }
    return value;
  }
  return {
    model,
    inputRate: rate(env.AI_INPUT_USD_PER_MILLION, prices[0]),
    outputRate: rate(env.AI_OUTPUT_USD_PER_MILLION, prices[1]),
  };
}
