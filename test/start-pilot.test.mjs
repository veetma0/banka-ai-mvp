import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);

test('pilot evaluates a pinned deployment once and preserves its serving model and rates', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'banka-pinned-pilot-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scripts = join(root, 'scripts');
  const data = join(root, 'data');
  await mkdir(scripts);
  const launcher = join(scripts, 'start-pilot.mjs');
  await copyFile(new URL('../scripts/start-pilot.mjs', import.meta.url), launcher);
  await copyFile(new URL('../model-config.mjs', import.meta.url), join(root, 'model-config.mjs'));
  await writeFile(
    join(scripts, 'benchmark-models.mjs'),
    `
    import {appendFile} from 'node:fs/promises';
    export async function runBenchmark({budgetUsd, timeoutMs, suite}) {
      await appendFile(process.env.DATA_DIR + '/attempts', JSON.stringify([budgetUsd, timeoutMs, suite])+'\\n');
      return {suite, elapsedMs:1, rows:[], selected:{id:'fixture-'+suite,inputUsdPerM:0.11,outputUsdPerM:0.22}};
    }`,
  );
  await writeFile(
    join(root, 'server.mjs'),
    `
    console.log(JSON.stringify([process.env.COMETAPI_MODEL,process.env.AI_INPUT_USD_PER_MILLION,process.env.AI_OUTPUT_USD_PER_MILLION]));`,
  );
  async function launch(model, flags = ['--select-model']) {
    const env = {
      DATA_DIR: data,
      COMETAPI_KEY: 'fixture-placeholder',
      AI_INPUT_USD_PER_MILLION: '0.3',
      AI_OUTPUT_USD_PER_MILLION: '1.1',
    };
    if (model) env.COMETAPI_MODEL = model;
    const { stdout } = await exec(process.execPath, [launcher, ...flags], { env });
    return JSON.parse(stdout.trim().split('\n').at(-1));
  }
  assert.deepEqual(await launch('operator-model'), ['operator-model', '0.3', '1.1']);
  const report = JSON.parse(await readFile(join(data, 'model-trial-report.json'), 'utf8'));
  assert.equal(report.selected.id, 'fixture-original');
  assert.deepEqual(await launch('operator-model'), ['operator-model', '0.3', '1.1']);
  assert.deepEqual(await launch(), ['fixture-original', '0.11', '0.22']);
  const originalText = await readFile(join(data, 'model-trial-report.json'), 'utf8');
  const both = ['--select-model', '--compare-gemini-v4'];
  const pinned = ['operator-model', '0.3', '1.1'];
  const starts = await Promise.all([launch('operator-model', both), launch('operator-model', both)]);
  for (const entry of starts) assert.deepEqual(entry, pinned);
  const release = JSON.parse(await readFile(join(data, 'model-trial-gemini-v4-report.json'), 'utf8'));
  assert.equal(release.selected.id, 'fixture-gemini-v4');
  assert.equal(await readFile(join(data, 'model-trial-report.json'), 'utf8'), originalText);
  assert.deepEqual(await launch(undefined, both), ['fixture-original', '0.11', '0.22']);
  assert.deepEqual(await launch(undefined, ['--compare-gemini-v4']), [null, '0.3', '1.1']);
  const guides = [...both, '--verify-guides-v5'];
  assert.deepEqual(await launch('operator-model', guides), pinned);
  assert.deepEqual(await launch('operator-model', guides), pinned);
  assert.equal(JSON.parse(await readFile(join(data, 'model-trial-guides-v5-report.json'), 'utf8')).suite, 'guides-v5');
  assert.deepEqual(
    (await readFile(join(data, 'attempts'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
    [
      [0.05, 45000, 'original'],
      [0.05, 26000, 'gemini-v4'],
      [0.05, 45000, 'guides-v5'],
    ],
  );
});
