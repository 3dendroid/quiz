// Сквозной тест: ведущий + 2 гостя в настоящем браузере.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { chromium } = require('playwright');
const { start } = require('../server');

const PORT = 3100;
const URL = `http://localhost:${PORT}`;

async function joinAs(browser, name) {
  const page = await (await browser.newContext()).newPage();
  await page.goto(URL + '/');
  await page.fill('#name-input', name);
  await page.click('#name-ok');
  await page.click('#editor-done');
  return page;
}

test('host + 2 players play a question', async () => {
  const app = await start({ port: PORT, questionsPath: path.join(__dirname, 'fixture.json') });
  const browser = await chromium.launch();
  try {
    const host = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    await host.goto(URL + '/host');
    await host.waitForSelector('body[data-phase="lobby"]');

    const anya = await joinAs(browser, 'Аня');
    const boris = await joinAs(browser, 'Борис');
    await host.waitForFunction(() => document.querySelectorAll('.player-card').length === 2);

    await host.click('#next'); // → заставка раунда
    await host.waitForSelector('body[data-phase="roundIntro"]');
    await host.click('#next'); // → вопрос
    await host.waitForSelector('body[data-phase="question"]');

    await anya.waitForSelector('.options .opt');
    assert.strictEqual(await anya.locator('.options .opt').count(), 4);
    await anya.click('.options .opt-0'); // верно
    await boris.waitForSelector('.options .opt');
    await boris.click('.options .opt-1'); // неверно

    // Все ответили → раскрытие сразу, без ожидания таймера.
    await host.waitForSelector('body[data-phase="reveal"]', { timeout: 3000 });

    await anya.waitForSelector('.good');
    const score = await anya.textContent('#me-score');
    assert.match(score, /^[1-9]\d* очков · 1 место$/);
    assert.match(await boris.textContent('#me-score'), /^0 очков · 2 место$/);

    // Обновление страницы не теряет очки.
    await anya.reload();
    await anya.waitForSelector('#me-score:not(:empty)');
    assert.strictEqual(await anya.textContent('#me-score'), score);

    // Таблица лидеров на экране ведущего.
    await host.click('#next');
    await host.waitForSelector('body[data-phase="leaderboard"]');
    assert.match(await host.textContent('.leader-row:first-child'), /Аня/);
  } finally {
    await browser.close();
    await app.close();
  }
});

// ---------- Регрессии из финального ревью ----------
async function withGame(port, fn) {
  const app = await start({ port, questionsPath: path.join(__dirname, 'fixture.json') });
  const browser = await chromium.launch();
  try {
    const url = `http://localhost:${port}`;
    const host = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    await host.goto(url + '/host');
    await host.waitForSelector('body[data-phase="lobby"]');
    const join = async (name) => {
      const page = await (await browser.newContext()).newPage();
      await page.goto(url + '/');
      await page.fill('#name-input', name);
      await page.click('#name-ok');
      await page.click('#editor-done');
      return page;
    };
    await fn({ host, join, url });
  } finally {
    await browser.close();
    await app.close();
  }
}

test('double click on next does not skip the question', () => withGame(3102, async ({ host, join }) => {
  await join('Аня');
  await host.waitForSelector('.player-card');
  await host.click('#next');
  await host.waitForSelector('body[data-phase="roundIntro"]');
  await host.dblclick('#next');
  await host.waitForTimeout(500);
  assert.strictEqual(await host.getAttribute('body', 'data-phase'), 'question');
}));

test('held space does not skip phases', () => withGame(3103, async ({ host, join }) => {
  await join('Аня');
  await host.waitForSelector('.player-card');
  await host.click('#next');
  await host.waitForSelector('body[data-phase="roundIntro"]');
  // Зажатый пробел: одно нажатие и несколько событий автоповтора.
  await host.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    for (let i = 0; i < 5; i++) document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true, bubbles: true }));
  });
  await host.waitForTimeout(500);
  assert.strictEqual(await host.getAttribute('body', 'data-phase'), 'question');
}));

test('null payloads do not crash the server', () => withGame(3104, async ({ host, join, url }) => {
  const anya = await join('Аня');
  await host.waitForSelector('.player-card');
  await anya.evaluate(() => { const s = io(); s.emit('player:join', null); s.emit('player:answer', null); s.emit('host:next', null); });
  await anya.waitForTimeout(300);
  const res = await fetch(url + '/qr.svg');
  assert.strictEqual(res.status, 200);
}));

test('answer buttons survive other players answering', () => withGame(3105, async ({ host, join }) => {
  const anya = await join('Аня');
  const boris = await join('Борис');
  await join('Вика');
  await host.waitForFunction(() => document.querySelectorAll('.player-card').length === 3);
  await host.click('#next'); await host.waitForSelector('body[data-phase="roundIntro"]');
  await host.click('#next'); await host.waitForSelector('body[data-phase="question"]');
  await anya.waitForSelector('.options .opt-0');
  const btn = await anya.$('.options .opt-0');
  await boris.waitForSelector('.options .opt-1');
  await boris.click('.options .opt-1');
  await host.waitForFunction(() => /Ответили: 1\//.test(document.body.textContent));
  await anya.waitForTimeout(200);
  assert.strictEqual(await btn.evaluate((b) => b.isConnected), true);
}));

test('guest editing avatar is taken into the game when it starts', () => withGame(3106, async ({ host, join }) => {
  const anya = await join('Аня');
  await host.waitForSelector('.player-card');
  await anya.click('#edit-avatar');
  await anya.waitForSelector('#screen-editor.active');
  await host.click('#next');
  await anya.waitForSelector('#screen-game.active', { timeout: 2000 });
}));

test('guest can change their name in the lobby', () => withGame(3107, async ({ host, join }) => {
  const anya = await join('Аня');
  await host.waitForFunction(() => /Аня/.test(document.querySelector('.cards').textContent));
  await anya.click('#edit-avatar');
  await anya.waitForSelector('#screen-editor.active');
  assert.strictEqual(await anya.inputValue('#editor-name'), 'Аня');
  await anya.fill('#editor-name', 'Анна');
  await anya.click('#editor-done');
  await host.waitForFunction(() => /Анна/.test(document.querySelector('.cards').textContent), null, { timeout: 2000 });
  await anya.waitForFunction(() => document.querySelector('#me-name').textContent === 'Анна', null, { timeout: 2000 });
  assert.strictEqual(await host.locator('.player-card').count(), 1);
}));

test('melody question without an mp3 shows no warning on the wall', () => withGame(3108, async ({ host, join }) => {
  await join('Аня');
  await host.waitForSelector('.player-card');
  const missing = host.waitForEvent('console', (m) => /Файл мелодии не найден/.test(m.text()));
  // лобби → раунд → вопрос 1 → ответ → лидеры → вопрос 2 (файла missing.mp3 нет)
  for (const phase of ['roundIntro', 'question', 'reveal', 'leaderboard', 'question']) {
    await host.click('#next');
    await host.waitForSelector(`body[data-phase="${phase}"]`);
  }
  await missing;
  assert.match(await host.textContent('.audio-note'), /Слушаем/);
}));

test('final screen shows confetti that survives updates', () => withGame(3109, async ({ host, join }) => {
  await join('Аня');
  await host.waitForSelector('.player-card');
  assert.strictEqual(await host.locator('#party span').count(), 0);
  for (let i = 0; i < 40 && await host.getAttribute('body', 'data-phase') !== 'final'; i++) {
    await host.click('#next');
    await host.waitForTimeout(100);
  }
  await host.waitForSelector('body[data-phase="final"]');
  assert.ok(await host.locator('#party span').count() > 50);
  assert.match(await host.textContent('#party'), /🎈/);
  assert.match(await host.textContent('#stage'), /С днём рождения, Саша!/);
  await host.evaluate(() => { document.querySelector('#party span').dataset.same = '1'; });
  await join('Боря'); // новый гость → экран перерисовывается
  await host.waitForFunction(() => /Боря/.test(document.querySelector('.podium').textContent));
  assert.strictEqual(await host.locator('#party span[data-same]').count(), 1);
}));

test('host ticks in the last seconds and plays a fanfare once', () => withGame(3112, async ({ host, join }) => {
  await host.evaluate(() => {
    window.notes = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a) { window.notes.push(document.body.dataset.phase); return start.apply(this, a); };
  });
  const played = (phase) => host.evaluate((p) => window.notes.filter((x) => x === p).length, phase);
  await join('Аня');
  await host.waitForSelector('.player-card');
  await host.click('#next');
  await host.waitForSelector('body[data-phase="roundIntro"]');
  await host.click('#next');
  await host.waitForSelector('body[data-phase="question"]');
  assert.strictEqual(await played('question'), 0); // сначала тихо
  await host.waitForSelector('body[data-phase="reveal"]', { timeout: 15000 });
  assert.strictEqual(await played('question'), 3); // 3, 2, 1
  for (const phase of ['leaderboard', 'question']) {
    await host.click('#next');
    await host.waitForSelector(`body[data-phase="${phase}"]`);
  }
  await host.waitForSelector('body[data-phase="reveal"]', { timeout: 15000 });
  assert.strictEqual(await played('question'), 3); // вопрос с мелодией — без тиканья
  for (let i = 0; i < 40 && await host.getAttribute('body', 'data-phase') !== 'final'; i++) {
    await host.click('#next');
    await host.waitForTimeout(100);
  }
  await host.waitForSelector('body[data-phase="final"]');
  const fanfare = await played('final');
  assert.ok(fanfare > 0);
  await join('Боря'); // перерисовка экрана не запускает фанфары снова
  await host.waitForFunction(() => /Боря/.test(document.querySelector('.podium').textContent));
  assert.strictEqual(await played('final'), fanfare);
}));
