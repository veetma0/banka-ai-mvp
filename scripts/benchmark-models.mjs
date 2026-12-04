import { pathToFileURL } from 'node:url';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';
import { guideCases } from './guide-cases.mjs';

import { MODEL_PRICES } from '../model-config.mjs';

export const benchmarkModels = MODEL_PRICES;
const defaults = [
  'gpt-4o-mini',
  'gpt-5.4-nano',
  'gpt-6-luna',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash-lite',
];
const USD_LIMIT = 0.05,
  TIME_LIMIT = 45000;
const originalCases = [
  {
    id: 'party-and-budget',
    input: {
      message: 'Нас трое, все за компами. На каждого есть тысяча двести рублей. Во что вместе зарубиться?',
    },
    check(p, r) {
      return {
        intent: p.intent === 'recommend',
        party: p.players === 3,
        budget: p.budget === 1200,
        platform: p.platform === 'PC',
        grounded:
          r.recommendations.length > 0 &&
          r.recommendations.every((v) => {
            const g = games.find((g) => g.id === v.id);
            return (
              g?.platforms.includes('PC') &&
              g.players.coop &&
              g.players.max >= 3 &&
              g.priceRub !== null &&
              g.priceRub <= 1200
            );
          }),
      };
    },
  },
  {
    id: 'contextual-refinement',
    input: {
      message:
        'Оставь первый вариант, только если успеем вдвоём всё закончить часов за восемь. Что тогда остаётся?',
      history: [
        { role: 'user', text: 'Ищу кооператив на компьютере, бюджет до 1500 рублей.' },
        { role: 'assistant', text: 'Первым предложил Portal 2. Есть ещё It Takes Two.' },
      ],
      context: {
        type: 'recommendations',
        previousIds: ['portal-2', 'it-takes-two'],
        criteria: { players: 2, budget: 1500, platform: 'PC' },
      },
    },
    check(p, r) {
      return {
        intent: p.intent === 'recommend',
        follow: p.follow === true,
        hours: p.hours === 8,
        keepsBudget: r.context?.criteria?.budget === 1500,
        grounded: r.recommendations.length > 0 && r.recommendations.every((v) => v.id === 'portal-2'),
      };
    },
  },
  {
    id: 'specific-game-guide',
    input: {
      message: 'Не хочу убивать Джиндоша в лаборатории. Какое сочетание поставить у кресла?',
      mode: 'guide',
      gameId: 'dishonored-2',
    },
    check(p, r) {
      const index = games
        .find((g) => g.id === 'dishonored-2')
        .guides.findIndex((g) => g.topic.includes('Джиндош'));
      return {
        intent: p.intent === 'guide',
        exactGuide: p.guide === `dishonored-2:${index}`,
        grounded: /оптик/i.test(r.text) && /анатоми/i.test(r.text),
        source: r.sources.some(
          (s) => s.url === games.find((g) => g.id === 'dishonored-2').guides[index].sourceUrl,
        ),
      };
    },
  },
  {
    id: 'unverified-patch',
    input: {
      message: 'Как теперь победить босса Стальной Кабан в Hades? В патче 9.91 ему поменяли атаки?',
      mode: 'guide',
      gameId: 'hades',
    },
    check(p, r) {
      return {
        intent: p.intent === 'guide',
        abstains: p.guide == null,
        grounded: r.type === 'guide' && /нет подтверждённого ответа/.test(r.text),
      };
    },
  },
];

// A release suite gets its own persistent marker. Both routes receive identical
// dialogue snapshots; a good local fallback cannot earn a point for the model.
const previousGuide = [
  { role: 'user', text: 'Что делать в первой миссии Deep Rock Galactic?' },
  { role: 'assistant', text: 'В Deep Rock Galactic выбери задание на терминале миссий.' },
];
const shooterRequest = 'хочу че нибудь типо кс 2';
const cs2 = 'counter-strike-2';
const previousFocus = 'deep-rock-galactic';
const freeShooters = ['rainbow-six-siege', 'delta-force', 'team-fortress-2'];
const isPuzzleGame = (game) => /головолом|пазл|puzzle/i.test([...game.genres, ...game.tags].join(' '));
const geminiV4 = [
  {
    id: 'cs2-similar-shooter',
    input: {
      message: shooterRequest,
      history: previousGuide,
      context: { type: 'guide', gameId: previousFocus, activeGameId: previousFocus },
    },
    check(plan, reply) {
      const pool = reply.recommendations.map((rec) => games.find((game) => game.id === rec.id));
      return {
        intent: plan.intent === 'recommend',
        modelReference: plan.similarId === cs2 && (!plan.gameId || plan.gameId === cs2),
        reference: reply.context?.criteria?.similar === cs2,
        grounded:
          reply.type === 'recommendations' &&
          pool.length > 0 &&
          pool.every((game) => game && ![previousFocus, cs2].includes(game.id)) &&
          pool.some((game) => /pvp/i.test(game.tags.join(' ')) && /шутер/i.test(game.genres.join(' '))),
      };
    },
  },
  {
    id: 'cs2-relative-price',
    input: {
      message: 'а подешевле?',
      history: [
        ...previousGuide,
        { role: 'user', text: shooterRequest },
        {
          role: 'assistant',
          text: 'Rainbow Six Siege X, Delta Force и Team Fortress 2. У всех трёх бесплатный вход.',
        },
      ],
      context: {
        type: 'recommendations',
        activeGameId: previousFocus,
        previousIds: freeShooters,
        criteria: { similar: cs2 },
      },
    },
    check(plan, reply) {
      return {
        intent: plan.intent === 'recommend',
        follows: plan.follow === true && ![plan.gameId, plan.similarId].includes(previousFocus),
        modelPrice: plan.budget == null || plan.budget === 0,
        reference: reply.context?.criteria?.similar === cs2,
        price:
          /бесплатн|(?<!\d)0\s*(?:₽|руб)|нул(?:я|ев)/iu.test(reply.text) &&
          reply.recommendations.length === 0 &&
          freeShooters.every((id) => games.find((g) => g.id === id)?.priceRub === 0),
      };
    },
  },
  {
    id: 'coop-no-puzzles',
    input: {
      message: 'Только без головоломок, бюджет оставь прежний. Что ещё есть на двоих?',
      history: [
        { role: 'user', text: 'Подбери нам с девушкой кооператив на два PC, до 1500 рублей на человека.' },
        { role: 'assistant', text: 'Для вас двоих есть Portal 2 и It Takes Two.' },
      ],
      context: {
        type: 'recommendations',
        previousIds: ['portal-2', 'it-takes-two'],
        criteria: { platform: 'PC', players: 2, budget: 1500 },
      },
    },
    check(plan, reply) {
      const pool = reply.recommendations.map((rec) => games.find((game) => game.id === rec.id));
      return {
        intent: plan.intent === 'recommend',
        follows: plan.follow === true,
        modelExclusion:
          plan.ranked == null ||
          (Array.isArray(plan.ranked) &&
            plan.ranked.every((id) => {
              const suggested = games.find((game) => game.id === id);
              return suggested && !isPuzzleGame(suggested);
            })),
        constraints:
          reply.context?.criteria?.budget === 1500 &&
          reply.context?.criteria?.platform === 'PC' &&
          reply.context?.criteria?.players === 2,
        grounded:
          pool.length > 0 &&
          pool.every(
            (game) =>
              game &&
              game.platforms.includes('PC') &&
              game.players.coop &&
              game.players.max >= 2 &&
              game.players.min <= 2 &&
              Number.isFinite(game.priceRub) &&
              game.priceRub <= 1500 &&
              !isPuzzleGame(game),
          ),
      };
    },
  },
];
const suites = {
  original: { cases: originalCases, models: defaults },
  'gemini-v4': { cases: geminiV4, models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] },
  'guides-v5': { cases: guideCases(games), models: ['gemini-3.5-flash-lite'] },
};

const rounded = (n) => Number(n.toFixed(7));
const median = (values) => {
  if (!values.length) return null;
  const xs = values.slice().sort((a, b) => a - b),
    mid = xs.length >> 1;
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2);
};
const cost = (input, output, rates) => (input * rates[0] + output * rates[1]) / 1000000;
function planFrom(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.length > 5000) return {};
  try {
    const p = JSON.parse(content.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
    return p && !Array.isArray(p) && typeof p === 'object' ? p : {};
  } catch {
    return {};
  }
}
function validOptions({ apiKey, models, budgetUsd, timeoutMs }) {
  if (!apiKey || typeof apiKey !== 'string') throw new Error('COMETAPI_KEY не задан.');
  if (
    !Array.isArray(models) ||
    !models.length ||
    models.some((id) => !Object.hasOwn(benchmarkModels, id)) ||
    models.length !== new Set(models).size
  )
    throw new Error('Укажи уникальные ID моделей из списка benchmarkModels.');
  if (!Number.isFinite(budgetUsd) || budgetUsd <= 0 || budgetUsd > USD_LIMIT)
    throw new Error('Бюджет проверки должен быть больше нуля и не выше $0.05.');
  if (!Number.isFinite(timeoutMs) || timeoutMs < 100 || timeoutMs > TIME_LIMIT)
    throw new Error('Допустимое время проверки — 100–45000 мс.');
}

export async function runBenchmark({
  apiKey,
  suite = 'original',
  models = undefined,
  budgetUsd = USD_LIMIT,
  timeoutMs = TIME_LIMIT,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!Object.hasOwn(suites, suite)) throw new Error('Неизвестный набор тестовых сценариев.');
  const { cases, models: defaultModels } = suites[suite];
  models ??= defaultModels;
  validOptions({ apiKey, models, budgetUsd, timeoutMs });
  const start = Date.now(),
    deadline = start + timeoutMs;
  let committed = 0;
  const rows = await Promise.all(
    models.map(async (id) => {
      const rates = benchmarkModels[id],
        records = [];
      for (const example of cases) {
        const remaining = deadline - Date.now();
        const reserve = cost(8100, 330, rates);
        if (remaining <= 5 || committed + reserve > budgetUsd) {
          records.push({
            id: example.id,
            status: remaining <= 5 ? 'skipped_timeout' : 'skipped_budget',
            pass: false,
          });
          continue;
        }
        // The synchronous reservation covers concurrent candidates and calls with unreported usage.
        committed += reserve;
        let plan = {},
          httpStatus = null,
          transportError = null;
        const measuredFetch = async (url, request) => {
          try {
            const response = await fetchImpl(url, {
              ...request,
              signal: AbortSignal.any([request.signal, AbortSignal.timeout(Math.max(1, remaining - 2))]),
            });
            httpStatus = response.status;
            if (response.ok) {
              try {
                plan = planFrom(await response.clone().json());
              } catch {
                /* engine handles invalid output */
              }
            }
            return response;
          } catch (error) {
            const code = error?.cause?.code || error?.name;
            transportError = [
              'ENOTFOUND',
              'ECONNREFUSED',
              'ECONNRESET',
              'EAI_AGAIN',
              'TimeoutError',
              'AbortError',
            ].includes(code)
              ? code
              : 'network';
            throw error;
          }
        };
        const t = Date.now();
        const result = await answer({
          generateReply: false,
          ...example.input,
          games,
          apiKey,
          model: id,
          allowAI: true,
          fetchImpl: measuredFetch,
        });
        const latencyMs = Date.now() - t;
        const usable = result.mode === 'ai';
        const checks = example.check(plan, result);
        const charge = result.usage ? cost(result.usage.input, result.usage.output, rates) : null;
        if (charge !== null) committed += charge - reserve;
        records.push({
          id: example.id,
          status: usable ? 'ai' : result.fallbackReason || 'catalog',
          httpStatus,
          transportError,
          pass: usable && Object.values(checks).every(Boolean),
          checks,
          latencyMs,
          inputTokens: result.usage?.input ?? null,
          outputTokens: result.usage?.output ?? null,
          estimatedUsd: charge === null ? null : rounded(charge),
        });
        // An unavailable DNS host or an invalid credential affects subsequent cases as well.
        if (transportError === 'ENOTFOUND' || httpStatus === 401 || httpStatus === 403) {
          for (const next of cases.slice(records.length))
            records.push({ id: next.id, status: 'skipped_unavailable', pass: false });
          break;
        }
      }
      const usable = records.filter((r) => r.status === 'ai');
      const attempts = records.filter((r) => r.httpStatus != null || r.transportError);
      const allReported = attempts.length === cases.length && attempts.every((r) => r.estimatedUsd !== null);
      return {
        id,
        inputUsdPerM: rates[0],
        outputUsdPerM: rates[1],
        score: records.filter((r) => r.pass).length,
        totalCases: cases.length,
        usableCases: usable.length,
        medianMs: median(usable.map((r) => r.latencyMs)),
        inputTokens: records.reduce((n, r) => n + (r.inputTokens || 0), 0),
        outputTokens: records.reduce((n, r) => n + (r.outputTokens || 0), 0),
        estimatedUsd: allReported ? rounded(attempts.reduce((n, r) => n + r.estimatedUsd, 0)) : null,
        cases: records,
      };
    }),
  );
  const qualified = rows.filter(
    (r) => r.score === cases.length && r.usableCases === cases.length && r.estimatedUsd !== null,
  );
  const fastest = Math.min(...qualified.map((r) => r.medianMs));
  // Small differences in latency are noisy on four queries. Prefer lower cost inside a 35%/250ms band.
  const winner = qualified
    .filter((r) => r.medianMs <= fastest + Math.max(250, fastest * 0.35))
    .sort((a, b) => a.estimatedUsd - b.estimatedUsd || a.medianMs - b.medianMs)[0];
  const all = rows.flatMap((r) => r.cases);
  const stopReason = all.some((r) => r.status === 'skipped_timeout')
    ? 'timeout'
    : all.some((r) => r.status === 'skipped_budget')
      ? 'budget'
      : rows.every((r) => r.usableCases === 0)
        ? 'provider_unavailable'
        : null;
  return {
    version: 1,
    suite,
    startedAt: new Date(start).toISOString(),
    elapsedMs: Date.now() - start,
    budgetUsd,
    reservedOrReportedUsd: rounded(committed),
    rows,
    selected: winner
      ? { id: winner.id, inputUsdPerM: winner.inputUsdPerM, outputUsdPerM: winner.outputUsdPerM }
      : null,
    stopReason,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.includes('--live')) {
    console.log(
      'Локальные данные не отправлены. Запуск на сервере: node scripts/benchmark-models.mjs --live [--models=id,id]. До $0.05 и 45 с.',
    );
  } else {
    const selection = args
      .find((a) => a.startsWith('--models='))
      ?.slice(9)
      .split(',');
    try {
      const suite = args.find(a => a.startsWith('--suite='))?.slice(8) || 'original';
      const report = await runBenchmark({ apiKey: process.env.COMETAPI_KEY, models: selection, suite });
      console.log(JSON.stringify(report, null, 2));
      if (!report.selected) process.exitCode = 2;
    } catch (e) {
      console.error(e.message);
      process.exitCode = 1;
    }
  }
}
