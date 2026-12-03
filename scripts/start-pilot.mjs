// Railway's pilot explicitly selects --select-model. Normal npm start skips evaluation.
import { spawn } from 'node:child_process';
import { mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(root, process.env.DATA_DIR || '.data');
const legacyTrial = 'model-trial';
const geminiTrial = 'model-trial-gemini-v4';

async function readReport(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function trial(name, suite, timeoutMs, models) {
  const reportFile = resolve(dataDir, name + '-report.json');
  let report = await readReport(reportFile);
  if (!report) {
    // Keep the marker after timeout or restart. A failed trial must never trigger paid loops.
    let marker;
    try {
      marker = await open(resolve(dataDir, name + '-started'), 'wx', 0o600);
    } catch (error) {
      if (error.code === 'EEXIST') return;
      throw error;
    }
    await marker.close();
    const { runBenchmark } = await import('./benchmark-models.mjs');
    const raw = await runBenchmark({
      apiKey: process.env.COMETAPI_KEY,
      budgetUsd: 0.05,
      timeoutMs,
      suite,
      models,
    });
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
        cases: cases.map(({ id, status, pass, latencyMs, httpStatus, checks }) => ({
          id,
          status,
          pass,
          latencyMs,
          httpStatus,
          ...(checks ? { checks } : {}),
        })),
      }),
    );
    report = {
      suite: raw.suite,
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
  return report;
}

async function selectModel() {
  const compareGemini = process.argv.includes('--compare-gemini-v4');
  const selectFromOriginal = process.argv.includes('--select-model');
  if ((!compareGemini && !selectFromOriginal) || !process.env.COMETAPI_KEY) return;
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  let report;
  if (compareGemini) {
    // On release boots run only the new suite. Its winner is observational.
    await trial(geminiTrial, 'gemini-v4', 26000);
    if (!selectFromOriginal || process.env.COMETAPI_MODEL) return;
    report = await readReport(resolve(dataDir, legacyTrial + '-report.json'));
  } else {
    report = await trial(legacyTrial, 'original', 45000);
    if (process.env.COMETAPI_MODEL) return;
  }
  const winner = report?.selected;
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
  if (process.argv.includes('--verify-guides-v5') && process.env.COMETAPI_KEY) {
    const { modelSettings } = await import('../model-config.mjs');
    await mkdir(dataDir, { recursive: true, mode: 0o700 });
    await trial('model-trial-guides-v5', 'guides-v5', 45000, [modelSettings(process.env).model]);
  }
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
