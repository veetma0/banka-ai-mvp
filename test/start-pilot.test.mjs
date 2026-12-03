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
  await writeFile(
    join(scripts, 'benchmark-models.mjs'),
    `
    import {appendFile} from 'node:fs/promises';
    export async function runBenchmark({budgetUsd, timeoutMs}) {
      await appendFile(process.env.DATA_DIR + '/attempts', JSON.stringify([budgetUsd, timeoutMs])+'\\n');
      return {elapsedMs:1, rows:[], selected:{id:'fixture-winner',inputUsdPerM:0.11,outputUsdPerM:0.22}};
    }`,
  );
  await writeFile(
    join(root, 'server.mjs'),
    `
    console.log(JSON.stringify([process.env.COMETAPI_MODEL,process.env.AI_INPUT_USD_PER_MILLION,process.env.AI_OUTPUT_USD_PER_MILLION]));`,
  );
  async function launch(model) {
    const env = {
      DATA_DIR: data,
      COMETAPI_KEY: 'fixture-placeholder',
      AI_INPUT_USD_PER_MILLION: '0.3',
      AI_OUTPUT_USD_PER_MILLION: '1.1',
    };
    if (model) env.COMETAPI_MODEL = model;
    const { stdout } = await exec(process.execPath, [launcher, '--select-model'], { env });
    return JSON.parse(stdout.trim().split('\n').at(-1));
  }
  assert.deepEqual(await launch('operator-model'), ['operator-model', '0.3', '1.1']);
  const report = JSON.parse(await readFile(join(data, 'model-trial-report.json'), 'utf8'));
  assert.equal(report.selected.id, 'fixture-winner');
  assert.deepEqual(await launch('operator-model'), ['operator-model', '0.3', '1.1']);
  assert.deepEqual(await launch(), ['fixture-winner', '0.11', '0.22']);
  assert.equal(await readFile(join(data, 'attempts'), 'utf8'), '[0.05,45000]\n');
});
