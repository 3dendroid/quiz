const test = require('node:test');
const assert = require('node:assert');
const rounds = require('../questions.json');

test('questions.json valid', () => {
  assert.deepStrictEqual(rounds.map((r) => r.title), ['Фильмы', 'Угадай мелодию', 'Факты про именинницу']);
  rounds.forEach((r, ri) => {
    assert.strictEqual(r.questions.length, 10, r.title);
    for (const q of r.questions) {
      assert.ok(q.text, 'text');
      assert.strictEqual(q.options.length, 4, q.text);
      q.options.forEach((o) => assert.ok(typeof o === 'string' && o.trim(), q.text));
      assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct <= 3, q.text);
      if (ri === 1) assert.ok(q.audio, 'audio in melody round');
    }
  });
});
