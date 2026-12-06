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
