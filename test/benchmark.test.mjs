import test from 'node:test';
import assert from 'node:assert/strict';
import { runBenchmark } from '../scripts/benchmark-models.mjs';

const token = 'only-used-in-test';
function compatibleResponse(_url, request) {
  const body = JSON.parse(request.body);
  const input = JSON.parse(body.messages[1].content);
  let plan;
  if (input.current.startsWith('Нас трое'))
    plan = { intent: 'recommend', budget: 1200, players: 3, platform: 'PC' };
  else if (input.current.startsWith('Оставь первый'))
    plan = { intent: 'recommend', hours: 8, follow: true, players: 2 };
  else if (input.selected === 'dishonored-2') plan = { intent: 'guide', guide: 'dishonored-2:0' };
  else plan = { intent: 'guide', guide: null };
  return Response.json({
    choices: [{ message: { content: JSON.stringify(plan) } }],
    usage: { prompt_tokens: 1200, completion_tokens: 65 },
  });
}
test('benchmark requires live answers, direct plan accuracy, grounded output and usage', async () => {
  const result = await runBenchmark({
    apiKey: token,
    models: ['gpt-4o-mini'],
    fetchImpl: compatibleResponse,
  });
  const row = result.rows[0];
  assert.equal(row.score, 4, JSON.stringify(row.cases));
  assert.equal(row.usableCases, 4);
  assert.equal(result.selected.id, 'gpt-4o-mini');
  assert.equal(row.inputTokens, 4800);
  assert.ok(row.estimatedUsd > 0);
  assert.ok(!JSON.stringify(result).includes(token));
});
test('API errors are recorded and fallback output is excluded from selection', async () => {
  let calls = 0;
  const result = await runBenchmark({
    apiKey: token,
    models: ['gpt-4o-mini'],
    fetchImpl: async () => {
      calls++;
      return new Response(null, { status: 401 });
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.selected, null);
  assert.equal(result.rows[0].score, 0);
  assert.equal(result.rows[0].cases[1].status, 'skipped_unavailable');
});
test('benchmark validates finite budgets and reserves the full cost before any network call', async () => {
  for (const bad of [Infinity, NaN, 0.051, -1, '1e+5'])
    await assert.rejects(runBenchmark({ apiKey: token, budgetUsd: bad }));
  let calls = 0;
  const result = await runBenchmark({
    apiKey: token,
    budgetUsd: 0.00001,
    fetchImpl: async () => {
      calls++;
      throw Error('must not fetch');
    },
  });
  assert.equal(calls, 0);
  assert.equal(result.stopReason, 'budget');
  assert.equal(result.selected, null);
});

const releaseFixtures = {
  'хочу че нибудь типо кс 2': { intent: 'recommend', similarId: 'counter-strike-2' },
  'а подешевле?': { intent: 'recommend', follow: true },
  'Только без головоломок, бюджет оставь прежний. Что ещё есть на двоих?': {
    intent: 'recommend',
    follow: true,
    players: 2,
  },
};
function plannerResponse(plan) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(plan) } }],
    usage: { prompt_tokens: 1200, completion_tokens: 65 },
  });
}

test('v4 sends the same three release cases to each Gemini and validates the rendered result', async () => {
  const calls = new Map();
  const report = await runBenchmark({
    suite: 'gemini-v4',
    apiKey: token,
    fetchImpl: async (_url, request) => {
      const body = JSON.parse(request.body);
      const input = JSON.parse(body.messages[1].content);
      const seen = calls.get(body.model) || [];
      seen.push(input.current);
      calls.set(body.model, seen);
      return plannerResponse(releaseFixtures[input.current]);
    },
  });
  assert.equal(report.suite, 'gemini-v4');
  assert.deepEqual([...calls.keys()].sort(), ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  for (const questions of calls.values()) assert.deepEqual(questions, Object.keys(releaseFixtures));
  assert.ok(report.reservedOrReportedUsd <= 0.05);
  for (const row of report.rows) {
    assert.deepEqual(
      row.cases.map((item) => item.id),
      ['cs2-similar-shooter', 'cs2-relative-price', 'coop-no-puzzles'],
    );
    assert.equal(row.score, 3, JSON.stringify(row.cases));
  }
});

test('v4 does not credit a model that misreads fresh requests as a Deep Rock guide', async () => {
  const report = await runBenchmark({
    suite: 'gemini-v4',
    models: ['gemini-3.5-flash-lite'],
    apiKey: token,
    fetchImpl: async () => plannerResponse({ intent: 'guide', gameId: 'deep-rock-galactic' }),
  });
  const [shooter, price, coop] = report.rows[0].cases;
  assert.equal(shooter.checks.modelReference, false);
  assert.equal(price.checks.follows, false);
  assert.equal(coop.checks.intent, false);
  assert.equal(report.rows[0].score, 0);
  assert.equal(report.selected, null);
});

test('v4 counts invented budgets and a directly recommended puzzle as model errors', async () => {
  const report = await runBenchmark({
    suite: 'gemini-v4',
    models: ['gemini-3.5-flash-lite'],
    apiKey: token,
    fetchImpl: async (_url, request) => {
      const input = JSON.parse(JSON.parse(request.body).messages[1].content);
      return plannerResponse({ ...releaseFixtures[input.current], budget: 999, ranked: ['portal-2'] });
    },
  });
  const [, price, coop] = report.rows[0].cases;
  assert.equal(price.checks.modelPrice, false);
  assert.equal(coop.checks.modelExclusion, false);
  assert.equal(price.pass, false);
  assert.equal(coop.pass, false);
});

test('guide acceptance reports model topic selection separately from supported player-facing answers', async () => {
  const tried = [];
  const report = await runBenchmark({
    suite: 'guides-v5', apiKey: token,
    fetchImpl: async (_url, request) => {
      tried.push(JSON.parse(request.body).model);
      return plannerResponse({ intent:'guide', guide:null });
    },
  });
  const row = report.rows[0];
  assert.equal(row.totalCases, 7);
  assert.deepEqual(tried, Array(7).fill('gemini-3.5-flash-lite'));
  assert.ok(row.cases.filter(c => c.id !== 'help-unverified').every(c => c.checks.exactGuide === false && !c.pass));
  assert.equal(row.cases.find(c => c.id === 'help-quest').checks.source, true);
  assert.equal(row.cases.find(c => c.id === 'help-unverified').pass, true);
});
