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
