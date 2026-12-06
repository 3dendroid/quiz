# Квиз на день рождения — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Синхронный квиз в стиле Kahoot для домашней вечеринки: стена (ноутбук → проектор) + телефоны гостей.

**Architecture:** Один Node-процесс: Express отдаёт статику из `public/`, Socket.IO синхронизирует экраны. Вся логика игры — чистый класс `Game` без сети (тестируется `node:test`); `server/index.js` только связывает сокеты, таймер и `Game`.

**Tech Stack:** Node.js ≥20, express, socket.io, qrcode; фронтенд — HTML/CSS/JS без сборки. Playwright (предустановлен) для e2e.

**Spec:** `docs/superpowers/specs/2026-12-06-birthday-quiz-design.md`

## Global Constraints
- Весь интерфейс на русском.
- Никаких внешних CDN/шрифтов: socket.io-клиент берётся с `/socket.io/socket.io.js`, шрифты системные.
- 3 раунда × 10 вопросов × 4 варианта, `correct` — индекс 0–3.
- Таймер по умолчанию 10 000 мс (`time` в вопросе переопределяет, в секундах).
- Очки: верно → `round(1000 - 500 * elapsed / timeMs)`, в пределах [500, 1000]; неверно/нет ответа → 0.
- `correct` не уходит клиентам до фазы `reveal`.
- Порт по умолчанию 3000 (`PORT`), публичный адрес для QR — `PUBLIC_URL` или `http://<LAN IP>:<PORT>`.

## Review Focus
1. Гость обновил страницу посреди вопроса → возвращается с теми же очками, аватаром и может ответить, если ещё не отвечал (тест в Task 1 и Task 5).
2. Повторный ответ того же гостя / ответ вне фазы `question` / индекс вне 0–3 → игнорируется (Task 1).
3. Два гостя с одинаковым именем → оба в игре, различаются id (Task 1).
4. Все ответили раньше таймера → вопрос закрывается сразу, таймер не срабатывает второй раз (Task 1, Task 3).
5. Файл мелодии отсутствует → экран ведущего показывает вопрос без падения, в консоль предупреждение (Task 4, ручная проверка).

---

### Task 1: Игровая логика `Game`

**Files:**
- Create: `package.json`, `.gitignore`, `server/game.js`
- Test: `tests/game.test.js`

**Interfaces:**
- Produces (`server/game.js`, CommonJS):
  - `scoreFor(elapsedMs: number, timeMs: number): number`
  - `class Game { constructor(rounds: Round[], now = Date.now) }`, где `Round = {title, questions: Question[]}`, `Question = {text, options: string[4], correct: number, audio?: string, time?: number}`
  - `game.join(id: string, name: string, avatar: object): Player` — создаёт или восстанавливает (имя/аватар обновляются, очки сохраняются). `Player = {id, name, avatar, score, lastGain, lastCorrect}`
  - `game.next(): void` — фазы: `lobby → roundIntro → question → reveal → leaderboard → question … ; после 10-го вопроса раунда leaderboard → roundIntro следующего; после последнего → final`
  - `game.answer(id, option: number): boolean`
  - `game.close(): void` — `question → reveal`, начисляет очки, идемпотентно
  - `game.allAnswered(): boolean`, `game.timeMs(): number`
  - `game.view(): {phase, roundIndex, questionIndex, roundTitle, question: {text, options, audio, number, total} | null, correct: number|null, counts: number[4]|null, answeredCount, players: Player[] (по убыванию score), deadline: number|null}`
  - `game.playerView(id): {phase, ..., you: Player & {place, answered, choice}}`

- [ ] **Step 1:** `npm init`, зависимости `express socket.io qrcode`, скрипты `"start": "node server/index.js"`, `"test": "node --test tests/"`; `.gitignore` с `node_modules`.
- [ ] **Step 2: Тесты** в `tests/game.test.js`:
  - `scoreFor(0,10000)===1000`, `scoreFor(10000,10000)===500`, `scoreFor(5000,10000)===750`, `scoreFor(20000,10000)===500`.
  - полный проход фаз на фикстуре 2 раунда × 2 вопроса: последовательность `next()` даёт `roundIntro,question,reveal,leaderboard,question,reveal,leaderboard,roundIntro,…,final`.
  - верный ответ на 2-й секунде (подменённый `now`) → `score===900`; неверный → 0; без ответа → 0.
  - повторный ответ, ответ в `lobby`, `option 7` → `false`, счёт не меняется.
  - `join` с тем же id после очков → очки сохранены; два разных id с одним именем → 2 игрока.
  - `view()` в фазе `question` не содержит правильного индекса (`correct===null`), в `reveal` — содержит и `counts` верны.
  - `close()` дважды → очки начислены один раз.
- [ ] **Step 3:** `npm test` → FAIL (модуля нет).
- [ ] **Step 4:** Реализовать `server/game.js`.
- [ ] **Step 5:** `npm test` → все PASS.
- [ ] **Step 6:** Commit `feat: game logic`.

### Task 2: Вопросы

**Files:** Create `questions.json`, `public/audio/.gitkeep`; Test: дополнить `tests/game.test.js`

- [ ] **Step 1: Тест** `questions.json valid`: 3 раунда с названиями «Фильмы», «Угадай мелодию», «Факты про именинницу»; в каждом 10 вопросов; у каждого 4 непустых варианта и `correct` ∈ 0..3; у вопросов раунда 2 есть `audio`.
- [ ] **Step 2:** Заполнить: раунд 1 — 10 настоящих вопросов о известных фильмах; раунд 2 — `audio: "song01.mp3"…"song10.mp3"`, текст «Что это за песня?», варианты `"ЗАМЕНИ: исполнитель — песня"`; раунд 3 — 10 шаблонов вида «Какой любимый фильм именинницы?» с вариантами `"ЗАМЕНИ"`.
- [ ] **Step 3:** `npm test` → PASS. Commit `feat: questions`.

### Task 3: Сервер

**Files:** Create `server/index.js`, `server/network.js`

**Interfaces:**
- `network.js`: `lanUrl(port: number): string` — первый IPv4 не-internal интерфейс, иначе `localhost`; `PUBLIC_URL` имеет приоритет.
- HTTP: `/` → `public/index.html`, `/host` → `public/host.html`, `/qr.svg` → QR-код (`qrcode.toString(url,{type:'svg'})`), `/audio/*` статикой.
- Socket.IO события:
  - клиент → `host:hello`, `host:next`; `player:join {id,name,avatar}`, `player:answer {option}`
  - сервер → комнате `host`: `state` (`game.view()` + `joinUrl`); каждому игроку: `state` (`game.playerView(id)`)
- Таймер: при входе в `question` — `setTimeout(close, game.timeMs())`; после `answer`, если `allAnswered()` → `clearTimeout` + `close()`. После каждого изменения — рассылка.

- [ ] **Step 1:** Реализовать, загрузка `questions.json` при старте; в консоль печатать `Экран ведущего: http://localhost:PORT/host` и адрес для гостей.
- [ ] **Step 2:** `npm start`, `curl -s localhost:3000/qr.svg | head -c 50` → начинается с `<svg`. Commit `feat: server`.

### Task 4: Аватар + экран игрока

**Files:** Create `public/avatar.js`, `public/index.html`, `public/player.js`, `public/style.css`

**Interfaces:**
- `avatar.js` (глобально `window.Avatar`): `PARTS = {skin, face, eyes, mouth, hair, hairColor, accessory, bg}` — массивы вариантов (≥4 у каждого, аксессуары включают «нет», очки, шляпу, корону, бант); `render(avatar: {[part]: number}): string` (SVG 100×100); `random(): avatar`.
- Телефон: id в `localStorage.quizId` (`crypto.randomUUID()`), имя и аватар тоже в localStorage — при повторном заходе сразу `player:join`.
- Экраны по `phase`: ввод имени → редактор (превью + «◀ название ▶» на каждую часть + «🎲 Случайно» + «Готово») → `lobby` «Ждём начала» с аватаром → `roundIntro` название раунда → `question` текст + 4 кнопки (красная/синяя/жёлтая/зелёная) → после нажатия «Ответ принят» → `reveal` «Верно! +N» / «Неверно» → `leaderboard` место и очки → `final` место.

- [ ] **Step 1:** Реализовать; кнопки минимум 64px высотой.
- [ ] **Step 2:** Открыть в Playwright с эмуляцией iPhone, скриншот редактора и экрана вопроса — проверить глазами. Commit `feat: player screen and avatars`.

### Task 5: Экран ведущего + e2e

**Files:** Create `public/host.html`, `public/host.js` (стили — в `style.css`), `tests/e2e.test.js`

- Экраны: `lobby` — крупный QR (`/qr.svg`), адрес текстом, сетка аватаров с именами, «Игроков: N»; `roundIntro` — «Раунд N: название»; `question` — номер, текст, 4 цветные плашки, полоса таймера по `deadline`, «Ответили: X/N», при `audio` — `<audio src="/audio/…">` играет автоматически (ошибка загрузки → `console.warn`, вопрос виден); `reveal` — подсветка правильного, столбики `counts`, аудио останавливается; `leaderboard` — топ-10 с аватарами и очками; `final` — пьедестал топ-3 + остальные.
- Управление: кнопка «Далее ▶» и пробел → `host:next`. Звук разблокируется кнопкой «Начать», нажатой в лобби (политика автозапуска браузера).

- [ ] **Step 1: e2e тест** (`node:test` + playwright, сервер на порту 3100 с `QUESTIONS=tests/fixture.json` — 1 раунд × 2 вопроса): ведущий + 2 игрока заходят → на хосте 2 аватара; `next` ×2 → у игроков 4 кнопки; оба отвечают → хост сразу в `reveal`; верно ответивший имеет >0 очков на экране; игрок перезагружает страницу → видит те же очки.
- [ ] **Step 2:** Реализовать (сервер читает путь вопросов из `QUESTIONS`, по умолчанию `questions.json`).
- [ ] **Step 3:** `npm test` → всё PASS. Скриншот хоста 1920×1080 — проверить читаемость. Commit `feat: host screen`.

### Task 6: Документация

**Files:** Create `README.md`, `docs/obsidian/*.md`

- [ ] **Step 1:** `README.md`: что это; установка (`npm install`, `npm start`); как заполнить `questions.json` и положить mp3; чек-лист дня праздника (Wi-Fi, проектор в режиме «расширить/дублировать», колонка, открыть `/host`, нажать «Начать»); структура проекта; как запустить тесты.
- [ ] **Step 2:** `docs/obsidian/`: `00 Квиз — обзор.md` (карта со ссылками), `Архитектура.md`, `Сервер.md`, `Игровая логика.md`, `Фазы игры.md`, `Подсчёт очков.md`, `Экран ведущего.md`, `Экран игрока.md`, `Аватар.md`, `Вопросы.md`, `Музыка.md`, `Сеть и QR-код.md`, `Запуск на празднике.md`, `Тесты.md`. Каждая: что это, из каких файлов/функций состоит, почему так сделано, wikilinks на связанные.
- [ ] **Step 3:** Проверить: каждая заметка достижима из обзора, нет битых wikilinks (скрипт: все `[[X]]` имеют файл `X.md`). Commit `docs: readme and obsidian notes`.
