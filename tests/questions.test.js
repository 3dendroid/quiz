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

test('melody round has real options, one file per question', () => {
  const songs = rounds[1].questions;
  for (const q of songs) q.options.forEach((o) => assert.ok(!o.includes('ЗАМЕНИ'), o));
  assert.deepStrictEqual(songs.map((q) => q.audio), songs.map((_, i) => `song${String(i + 1).padStart(2, '0')}.mp3`));
  assert.strictEqual(new Set(songs.map((q) => q.options[q.correct])).size, songs.length, 'songs repeat');
});

test('melody round gives 20 seconds: the host starts songs by hand', () => {
  for (const q of rounds[1].questions) assert.strictEqual(q.time, 20);
});
