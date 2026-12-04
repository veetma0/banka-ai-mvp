import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';
import { chatInput, publicReply } from '../shared.mjs';
import { featuredOffer, offerDue } from '../public/promotion.js';

function model(reply, inspect = () => {}) {
  return async (url, request) => {
    const body = JSON.parse(request.body);
    inspect(JSON.parse(body.messages[1].content), body.messages[0].content);
    return Response.json({choices:[{message:{content:JSON.stringify(reply)}, finish_reason:'stop'}],
      usage:{prompt_tokens:620, completion_tokens:58}});
  };
}
const run = (message, options = {}) => answer({message, games, apiKey:'fixture-only', ...options});

test('напарник отвечает об игре вне каталога, а затем объясняет свою подсказку', async () => {
  const title = 'Tunic';
  assert.ok(!games.some(g => g.title === title));
  const question = 'Где в Tunic найти меч?';
  const text = 'Ищи меч в Могиле героя в Восточном лесу.';
  const first = await run(question, {fetchImpl:model({intent:'answer', gameTitle:title, text, sources:[{url:'https://example.com'}]}, (_input, system) => {
    assert.match(system, /вне каталога/u);
  })});
  assert.equal(publicReply(first).kind, 'ai');
  assert.equal(publicReply(first).text, text);
  assert.deepEqual(publicReply(first).sources, []);
  assert.equal(first.context.conversationGameTitle, title);
  const second = await run('Объясни проще, куда идти?', {context:first.context,
    history:[{role:'user',text:question},{role:'assistant',text}],
    fetchImpl:model({intent:'answer', text:'Начни с Восточного леса и ищи дорожку к могиле.'}, input => {
      assert.equal(input.conversationGame, title);
      assert.ok(input.previous.includes('assistant: ' + text));
    })});
  assert.match(second.text, /Восточного леса/u);
});

test('реплика для беседы и уточнение публикуются как AI-ответы', async () => {
  for (const [message, intent, text] of [
    ['Привет!', 'chat', 'Привет! Во что сейчас играешь?'],
    ['Я застрял, помоги', 'clarify', 'В какой игре и на каком задании?'],
  ]) {
    const reply = publicReply(await run(message, {fetchImpl:model({intent,text})}));
    assert.equal(reply.kind, 'ai');
    assert.equal(reply.text, text);
  }
});

test('выбранный пошаговый гайд использует только редакционный текст и источник', async () => {
  const game = {id:'test', title:'Test Game', status:'available', guides:[{
    topic:'Дверь башни', answer:'Возьми ключ. Открой дверь.', steps:['Возьми ключ.', 'Открой дверь.'],
    sourceUrl:'https://example.com/guide', sourceTitle:'Справочник',
  }]};
  const input = chatInput({mode:'verified',gameId:'test',message:game.guides[0].topic}, id => assert.equal(id, game.id));
  const options = {...input, games:[game], apiKey:'fixture-only', fetchImpl:() => assert.fail('Гайду не нужен API')};
  const first = await answer(options);
  const reply = publicReply(first);
  assert.equal(reply.kind, 'verified');
  assert.equal(reply.progress.step, 1);
  assert.match(reply.text, /Шаг 1 из 2/u);
  assert.equal(reply.sources[0].url, game.guides[0].sourceUrl);
  const next = publicReply(await answer({...options,message:'Следующий шаг',context:first.context}));
  assert.equal(next.progress.step, 2);
  assert.match(next.text, /Открой дверь/u);
});

test('промо выбирает доступную платную игру, предпочитает избранное и не повторяется в течение суток', () => {
  const free = {id:'free',status:'available',priceRub:0};
  const paid = {id:'paid',title:'Paid',status:'available',priceRub:1200};
  const saved = {...paid,id:'saved'};
  const upcoming = {...paid,id:'upcoming',status:'upcoming'};
  assert.equal(featuredOffer([free,paid,saved,upcoming], ['free','saved','upcoming']), saved);
  assert.equal(offerDue(null, 5000), true);
  assert.equal(offerDue('5000', 6000), false);
  assert.equal(offerDue('5000', 5000 + 86400000), true);
});

test('the model answers comparisons and cannot replace known catalog prices', async () => {
  const comparison = 'Чем отличается боёвка в Hades и Dead Cells?';
  const text = 'В Hades бои на аренах, а в Dead Cells важны движение и вертикальность.';
  const result = await run(comparison, {fetchImpl:model({intent:'answer',text}, input => assert.equal(input.current,comparison))});
  assert.equal(publicReply(result).kind,'ai');
  assert.equal(result.text,text);

  const price = 'Сколько стоит Portal 2?';
  const fromCatalog = await run(price, {fetchImpl:model({intent:'answer',text:'777777 ₽'}, input => assert.equal(input.current,price))});
  assert.equal(fromCatalog.attempted,true);
  assert.equal(publicReply(fromCatalog).kind,'catalog');
  assert.match(fromCatalog.text,/демонстрационной цене/);
  assert.doesNotMatch(fromCatalog.text,/777777/);
});
