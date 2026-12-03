import test from 'node:test';
import assert from 'node:assert/strict';
import { answer } from '../engine.mjs';
import { games } from '../catalog.mjs';
import { clientEvent } from '../shared.mjs';
import { profileMeter, visitStreak } from '../public/retention.js';

const ask = (message, extra = {}) => answer({ message, games, profile: {}, history: [], context: {}, allowAI: false, ...extra });

test('a catalog title followed by another Latin word is treated as a different game', async () => {
  for (const [message, title] of [
    ['Как пройти Hollow Knight Silksong финального босса?', 'Hollow Knight Silksong'],
    ['Elden Ring Nightreign как играть?', 'Elden Ring Nightreign'],
  ]) {
    const reply = await ask(message);
    assert.equal(reply.type, 'clarification');
    assert.equal(reply.context?.gameId ?? null, null);
    assert.match(reply.text, new RegExp(title));
  }
  const known = await ask('Как пройти Elden Ring на PC без смертей?');
  assert.equal(known.context.gameId, 'elden-ring');
  const margit = await ask('Как победить Маргита в Elden Ring?');
  assert.equal(margit.context.gameId, 'elden-ring');
  assert.ok(margit.sources.length);
});

test('greetings, thanks and keyboard mashes get a direct answer instead of "which game?"', async () => {
  for (const message of ['привет', 'Спасибо!', 'асдфыва', 'qwerty']) {
    const reply = await ask(message);
    assert.equal(reply.type, 'clarification');
    assert.doesNotMatch(reply.text, /О какой игре речь/);
    assert.ok(reply.suggestions?.length);
  }
});

test('a story request ranks narrative games above a PvP shooter with a side campaign', async () => {
  const reply = await ask('Хочу сюжетную игру, которую можно пройти за два вечера.');
  assert.equal(reply.type, 'recommendations');
  assert.notEqual(reply.recommendations[0].id, 'battlefield-6');
  for (const rec of reply.recommendations) assert.doesNotMatch(rec.reason, /^Под твой интерес/);
});

test('a beginner question without a verified beginner guide says so', async () => {
  const reply = await ask('Советы новичку в Dota 2');
  assert.equal(reply.context.gameId, 'dota-2');
  assert.match(reply.text, /гайда для новичков[^.]*нет/);
});

test('feedback and retention events are accepted, unknown ones are rejected', () => {
  const validate = (id) => { if (!games.some((g) => g.id === id)) throw new Error('unknown'); return id; };
  assert.deepEqual(clientEvent({ type: 'answer_helpful', gameId: 'elden-ring' }, validate), { type: 'answer_helpful', gameId: 'elden-ring' });
  assert.deepEqual(clientEvent({ type: 'answer_unhelpful' }, validate), { type: 'answer_unhelpful', gameId: '' });
  for (const type of ['streak_view', 'profile_meter_click', 'tab_return']) assert.equal(clientEvent({ type }, validate).type, type);
  assert.throws(() => clientEvent({ type: 'streak_view', gameId: 'elden-ring' }, validate));
  assert.throws(() => clientEvent({ type: 'nudge_spam' }, validate));
});

test('profile meter counts filled preferences', () => {
  assert.deepEqual(profileMeter({}), { filled: 0, total: 7, percent: 0 });
  const full = profileMeter({ platform: 'PC', genres: ['Хоррор'], played: ['portal-2'], budget: 1500, players: 2, hours: 10, hardware: 'GTX 1060' });
  assert.equal(full.percent, 100);
  assert.equal(profileMeter({ platform: 'PC', budget: 0 }).filled, 2);
});

test('visit streak grows on consecutive days and resets after a gap', () => {
  let saved = null;
  const storage = () => ({ getItem: () => saved, setItem: (_, value) => { saved = value; } });
  const at = (day) => () => new Date(`2026-12-${day}T12:00:00`);
  assert.equal(visitStreak(storage, at('01')).days, 1);
  assert.equal(visitStreak(storage, at('01')).fresh, false);
  assert.equal(visitStreak(storage, at('02')).days, 2);
  assert.equal(visitStreak(storage, at('03')).days, 3);
  const gap = visitStreak(storage, at('06'));
  assert.equal(gap.days, 1);
  assert.equal(gap.best, 3);
  const broken = () => ({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
  assert.equal(visitStreak(broken, at('06')).days, 1);
});
