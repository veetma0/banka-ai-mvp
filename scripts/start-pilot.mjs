// Railway's pilot explicitly selects --select-model. Normal npm start skips evaluation.
import { spawn } from 'node:child_process';
import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(root, process.env.DATA_DIR || '.data');
const reportFile = resolve(dataDir, 'model-trial-report.json');

async function selectModel() {
  if (!process.argv.includes('--select-model') || !process.env.COMETAPI_KEY) return;
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  let report;
  try {
    report = JSON.parse(await readFile(reportFile, 'utf8'));
  } catch {
    /* First pilot boot. */
  }
  if (!report) {
    // Keep the marker after timeout or restart. A failed trial must never trigger paid loops.
    let marker;
    try {
      marker = await open(resolve(dataDir, 'model-trial-started'), 'wx', 0o600);
    } catch (error) {
      if (error.code === 'EEXIST') return;
      throw error;
    }
    await marker.close();
    const { runBenchmark } = await import('./benchmark-models.mjs');
    const raw = await runBenchmark({ apiKey: process.env.COMETAPI_KEY, budgetUsd: 0.05, timeoutMs: 45000 });
    const rows = raw.rows.map(
      ({
        id,
        score,
        totalCases,
        usableCases,
        medianMs,
        inputTokens,
        outputTokens,
        estimatedUsd,
        inputUsdPerM,
        outputUsdPerM,
        cases,
      }) => ({
        id,
        score,
        totalCases,
        usableCases,
        medianMs,
        inputTokens,
        outputTokens,
        estimatedUsd,
        inputUsdPerM,
        outputUsdPerM,
        cases: cases.map(({ id, status, pass, latencyMs, httpStatus }) => ({ id, status, pass, latencyMs, httpStatus })),
      }),
    );
    report = {
      startedAt: raw.startedAt,
      elapsedMs: raw.elapsedMs,
      budgetUsd: 0.05,
      selected: raw.selected,
      rows,
    };
    const temporary = reportFile + '.' + process.pid + '.tmp';
    await writeFile(temporary, JSON.stringify(report), { mode: 0o600 });
    await rename(temporary, reportFile);
    console.log(
      '[BANKA] Model trial completed:',
      rows.map((r) => [r.id, r.score, r.totalCases, r.medianMs]),
    );
  }
  // Explicit serving settings take precedence after the trial has been recorded.
  if (process.env.COMETAPI_MODEL) return;
  const winner = report.selected;
  if (
    winner &&
    typeof winner.id === 'string' &&
    Number.isFinite(winner.inputUsdPerM) &&
    Number.isFinite(winner.outputUsdPerM)
  ) {
    process.env.COMETAPI_MODEL = winner.id;
    process.env.AI_INPUT_USD_PER_MILLION = String(winner.inputUsdPerM);
    process.env.AI_OUTPUT_USD_PER_MILLION = String(winner.outputUsdPerM);
    console.log('[BANKA] Selected model:', winner.id);
  }
}
try {
  await selectModel();
} catch {
  console.warn('[BANKA] Model trial unavailable; starting with the configured default.');
}
const child = spawn(process.execPath, [resolve(root, 'server.mjs')], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
child.once('error', () => {
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal === 'SIGTERM' ? 0 : 1);
});
