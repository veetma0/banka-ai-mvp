import test from 'node:test';
import assert from 'node:assert/strict';
import { postChat } from '../test-support/post-chat.mjs';
import { mkdtemp, copyFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

// Exercise the real HTTP handler and SQLite ledger without opening a socket or spending API credit.
test('параллельные вкладки соблюдают общий бюджет, ошибки провайдера сохраняют резерв', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'banka-budget-'));
  // Windows may still hold the SQLite WAL/SHM files open; a leftover temp folder is harmless.
  t.after(() => rm(dir, {recursive:true,force:true,maxRetries:5,retryDelay:100}).catch(() => {}));
  const project = fileURLToPath(new URL('../',import.meta.url));
  await mkdir(path.join(dir,'public'));
  for (const file of ['server.mjs','shared.mjs','model-config.mjs','collection-preview.mjs','public/collections.js','public/icons.js','public/index.html']) await copyFile(path.join(project,file),path.join(dir,file));
  await writeFile(path.join(dir,'catalog.mjs'), 'export const games=[{id:"hades", title:"Hades", image:"/assets/games/hades.webp"}]');
  await writeFile(path.join(dir,'engine.mjs'), `
    export async function answer({message, allowAI}) {
      await new Promise(resolve => setTimeout(resolve,30));
      const attempted = allowAI && message !== 'локально';
      const confirmed = attempted && message !== 'сбой';
      return {type:'recommendations', text:'ответ', context:{}, recommendations:[], sources:[],
        attempted, mode:confirmed?'ai':'catalog', usage:confirmed?{input:100,output:20}:null};
    }
  `);
  const database = path.join(dir,'data');
  const config = {
    DATA_DIR:database, COMETAPI_KEY:'fixture-key', AI_DAILY_USD:'0.00145',
    AI_USER_DAILY_LIMIT:'2', AI_IP_DAILY_LIMIT:'40', AI_INPUT_USD_PER_MILLION:'0.12', AI_OUTPUT_USD_PER_MILLION:'0.48'
  };
  for (const [k,v] of Object.entries(config)) {
    const original = process.env[k];
    process.env[k] = v;
    t.after(() => { if (original === undefined) delete process.env[k]; else process.env[k] = original; });
  }
  const {createAppServer} = await import(pathToFileURL(path.join(dir,'server.mjs')));
  const server = createAppServer();
  const ledger = new DatabaseSync(path.join(database,'banka.sqlite'));
  t.after(() => ledger.close());
  const send = (message,cookie) => postChat(server,{message},cookie);
  const runs = await Promise.all([send('первый'),send('второй')]);
  assert.deepEqual(runs.map(r=>r.status),[200,200]);
  assert.deepEqual(runs.map(r=>r.data.reply.mode).sort(),['ai','catalog']);
  assert.equal(runs.find(r=>r.data.reply.mode==='catalog').data.reply.fallbackReason,'daily_budget');
  assert.equal(ledger.prepare('SELECT micros FROM calls').get().micros,22);
  const cookie = runs.find(r=>r.data.reply.mode==='ai').cookie;
  // Early local answers release both the cost reservation and the personal quota.
  await send('локально',cookie);
  assert.equal(ledger.prepare('SELECT COUNT(*) AS n FROM calls').get().n,1);
  // A timed-out provider may have processed the call. Keep the upper bound as spent.
  await send('сбой',cookie);
  assert.equal(ledger.prepare("SELECT micros FROM calls WHERE status='unconfirmed'").get().micros,1380);
  const fallback = await send('проверка',cookie);
  assert.equal(fallback.data.reply.mode,'catalog');
  assert.equal(ledger.prepare('SELECT SUM(micros) AS spent FROM calls').get().spent,1402);
});
