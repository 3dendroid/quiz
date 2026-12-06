const test = require('node:test');
const assert = require('node:assert');
const { Game, scoreFor } = require('../server/game');

const q = (correct = 0) => ({ text: 'Q', options: ['a', 'b', 'c', 'd'], correct });
const fixture = () => [
  { title: 'R1', questions: [q(0), q(1)] },
  { title: 'R2', questions: [q(2), q(3)] },
];

function makeGame() {
  let t = 0;
  const game = new Game(fixture(), () => t);
  return { game, setTime: (v) => { t = v; } };
}

test('scoreFor', () => {
  assert.strictEqual(scoreFor(0, 10000), 1000);
  assert.strictEqual(scoreFor(10000, 10000), 500);
  assert.strictEqual(scoreFor(5000, 10000), 750);
  assert.strictEqual(scoreFor(20000, 10000), 500);
});

test('phase sequence', () => {
  const { game } = makeGame();
  const phases = [game.view().phase];
  while (game.view().phase !== 'final') { game.next(); phases.push(game.view().phase); }
  assert.deepStrictEqual(phases, [
    'lobby',
    'roundIntro', 'question', 'reveal', 'leaderboard', 'question', 'reveal', 'leaderboard',
    'roundIntro', 'question', 'reveal', 'leaderboard', 'question', 'reveal', 'leaderboard',
    'final',
  ]);
});

test('question closes via next() too (host skips timer)', () => {
  const { game } = makeGame();
  game.next(); game.next();
  game.next();
  assert.strictEqual(game.view().phase, 'reveal');
});

test('scoring: correct at 2s = 900, wrong = 0, none = 0', () => {
  const { game, setTime } = makeGame();
  game.join('a', 'A', {}); game.join('b', 'B', {}); game.join('c', 'C', {});
  game.next(); game.next(); // question 1, correct 0
  setTime(2000);
  assert.strictEqual(game.answer('a', 0), true);
  assert.strictEqual(game.answer('b', 1), true);
  game.close();
  const byId = Object.fromEntries(game.view().players.map((p) => [p.id, p]));
  assert.strictEqual(byId.a.score, 900);
  assert.strictEqual(byId.b.score, 0);
  assert.strictEqual(byId.c.score, 0);
  assert.strictEqual(byId.a.lastGain, 900);
  assert.strictEqual(byId.a.lastCorrect, true);
  assert.strictEqual(byId.b.lastCorrect, false);
});

test('invalid answers ignored', () => {
  const { game } = makeGame();
  game.join('a', 'A', {});
  assert.strictEqual(game.answer('a', 0), false); // lobby
  game.next(); game.next();
  assert.strictEqual(game.answer('a', 7), false);
  assert.strictEqual(game.answer('nobody', 0), false);
  assert.strictEqual(game.answer('a', 1), true);
  assert.strictEqual(game.answer('a', 0), false); // second answer
  game.close();
  assert.strictEqual(game.view().players[0].score, 0);
});

test('join restores player, duplicate names allowed', () => {
  const { game } = makeGame();
  game.join('a', 'Аня', { skin: 1 });
  game.next(); game.next();
  game.answer('a', 0); game.close();
  const p = game.join('a', 'Анна', { skin: 2 });
  assert.strictEqual(p.score, 1000);
  assert.strictEqual(p.name, 'Анна');
  assert.deepStrictEqual(p.avatar, { skin: 2 });
  game.join('b', 'Анна', {});
  assert.strictEqual(game.view().players.length, 2);
});

test('rejoin mid-question keeps ability to answer once', () => {
  const { game } = makeGame();
  game.join('a', 'A', {});
  game.next(); game.next();
  game.join('a', 'A', {});
  assert.strictEqual(game.playerView('a').you.answered, false);
  game.answer('a', 2);
  game.join('a', 'A', {});
  const v = game.playerView('a');
  assert.strictEqual(v.you.answered, true);
  assert.strictEqual(v.you.choice, 2);
});

test('correct hidden until reveal, counts on reveal', () => {
  const { game } = makeGame();
  game.join('a', 'A', {}); game.join('b', 'B', {});
  game.next(); game.next();
  const v = game.view();
  assert.strictEqual(v.correct, null);
  assert.strictEqual(v.counts, null);
  assert.ok(!('correct' in v.question));
  assert.strictEqual(game.playerView('a').correct, null);
  game.answer('a', 0); game.answer('b', 0);
  assert.strictEqual(game.allAnswered(), true);
  game.close();
  const r = game.view();
  assert.strictEqual(r.correct, 0);
  assert.deepStrictEqual(r.counts, [2, 0, 0, 0]);
});

test('close twice scores once', () => {
  const { game } = makeGame();
  game.join('a', 'A', {});
  game.next(); game.next();
  game.answer('a', 0);
  game.close(); game.close();
  assert.strictEqual(game.view().players[0].score, 1000);
});

test('timeMs default 10000, question override in seconds', () => {
  const g = new Game([{ title: 'R', questions: [{ ...q(), time: 15 }, q()] }], () => 0);
  g.next(); g.next();
  assert.strictEqual(g.timeMs(), 15000);
  assert.strictEqual(g.view().deadline, 15000);
  g.next(); g.next(); g.next();
  assert.strictEqual(g.timeMs(), 10000);
});

test('playerView place', () => {
  const { game } = makeGame();
  game.join('a', 'A', {}); game.join('b', 'B', {});
  game.next(); game.next();
  game.answer('b', 0); game.close();
  assert.strictEqual(game.playerView('b').you.place, 1);
  assert.strictEqual(game.playerView('a').you.place, 2);
});

test('step changes on every transition, including auto close', () => {
  const { game } = makeGame();
  game.join('a', 'A', {});
  const s0 = game.view().step;
  game.next();
  const s1 = game.view().step;
  assert.notStrictEqual(s1, s0);
  game.next(); // question
  const s2 = game.view().step;
  game.answer('a', 0);
  game.close(); // автозакрытие: все ответили
  assert.notStrictEqual(game.view().step, s2);
  const s3 = game.view().step;
  game.close(); // повторное закрытие ничего не меняет
  assert.strictEqual(game.view().step, s3);
});
