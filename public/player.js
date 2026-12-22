// Телефон гостя: имя → аватар → ответы на вопросы.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SHAPES = ['▲', '◆', '●', '■'];

  // id гостя живёт в localStorage: после обновления страницы очки не теряются.
  let id = localStorage.getItem('quizId');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
    localStorage.setItem('quizId', id);
  }
  let name = localStorage.getItem('quizName') || '';
  let avatar = JSON.parse(localStorage.getItem('quizAvatar') || 'null');
  let joined = false;
  let state = null;
  let timerFrame = null;
  let renderedKey = null; // что сейчас нарисовано в #game-body

  const socket = io();

  function show(screen) {
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === 'screen-' + screen);
  }

  function join() {
    localStorage.setItem('quizName', name);
    localStorage.setItem('quizAvatar', JSON.stringify(avatar));
    joined = true;
    socket.emit('player:join', { id, name, avatar });
    show('game');
  }

  // При каждом (пере)подключении сокета заново представляемся серверу.
  socket.on('connect', () => { if (joined) socket.emit('player:join', { id, name, avatar }); });

  // ---------- Имя ----------
  $('name-input').value = name;
  $('name-ok').onclick = () => {
    const v = $('name-input').value.trim();
    if (!v) return $('name-input').focus();
    name = v;
    if (!avatar) avatar = Avatar.random();
    openEditor();
  };
  $('name-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('name-ok').click(); });

  // ---------- Редактор аватара ----------
  function openEditor() {
    $('editor-name').value = name;
    show('editor');
    renderEditor();
  }

  function renderEditor() {
    $('editor-preview').innerHTML = Avatar.render(avatar);
    $('editor-parts').innerHTML = Object.entries(Avatar.PARTS).map(([key, part]) => `
      <div class="part">
        <button data-part="${key}" data-step="-1" aria-label="назад">◀</button>
        <div><div class="muted">${part.label}</div><b>${esc(Avatar.pick(avatar, key).name)}</b></div>
        <button data-part="${key}" data-step="1" aria-label="вперёд">▶</button>
      </div>`).join('');
  }

  $('editor-parts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const n = Avatar.PARTS[b.dataset.part].options.length;
    avatar[b.dataset.part] = ((avatar[b.dataset.part] || 0) + Number(b.dataset.step) + n) % n;
    renderEditor();
  };
  $('editor-random').onclick = () => { avatar = Avatar.random(); renderEditor(); };
  $('editor-done').onclick = () => {
    name = $('editor-name').value.trim() || name; // пустое поле — оставляем старое имя
    join();
  };

  // ---------- Игра ----------
  socket.on('state', (s) => {
    state = s;
    if (s.remainingMs != null) state.localDeadline = Date.now() + s.remainingMs;
    // Игра началась, пока гость правил аватар, — возвращаем его в игру.
    if (s.phase !== 'lobby' && $('screen-editor').classList.contains('active')) show('game');
    renderGame();
  });

  function renderGame() {
    const s = state;
    const you = s.you;
    if (!you) return;
    $('me-avatar').innerHTML = Avatar.render(you.avatar);
    $('me-name').textContent = you.name;
    $('me-score').textContent = `${you.score} очков · ${you.place} место`;
    cancelAnimationFrame(timerFrame);
    const body = $('game-body');

    // Пока гость думает, другие отвечают и приходят новые состояния.
    // Кнопки не пересоздаём, иначе нажатие в этот момент потеряется.
    const key = [s.phase, s.roundIndex, s.questionIndex, you.answered].join('-');
    if (s.phase === 'question' && key === renderedKey) {
      tickTimer();
      return;
    }
    renderedKey = key;

    switch (s.phase) {
      case 'lobby':
        body.innerHTML = `
          <div class="center">
            <div class="avatar-big">${Avatar.render(you.avatar)}</div>
            <h2>Ты в игре!</h2>
            <p class="muted">Ждём, пока ведущий начнёт…</p>
            <button id="edit-avatar" class="secondary">✏️ Изменить имя и аватара</button>
          </div>`;
        $('edit-avatar').onclick = () => { avatar = { ...you.avatar }; openEditor(); };
        break;
      case 'roundIntro':
        body.innerHTML = `<div class="center"><p class="muted">Раунд ${s.roundIndex + 1} из ${s.roundCount}</p><h1>${esc(s.roundTitle)}</h1><p class="muted">Смотри на экран!</p></div>`;
        break;
      case 'question': {
        const q = s.question;
        if (you.answered) {
          body.innerHTML = `<div class="center"><h2>Ответ принят</h2><div class="opt opt-${you.choice} chosen">${SHAPES[you.choice]} ${esc(q.options[you.choice])}</div><p class="muted">Ждём остальных…</p></div>`;
          break;
        }
        body.innerHTML = `
          <div class="timer"><div id="timer-bar"></div></div>
          <p class="muted">Вопрос ${q.number} из ${q.total}</p>
          <h2 class="q-text">${esc(q.text)}</h2>
          <div class="options">
            ${q.options.map((o, i) => `<button class="opt opt-${i}" data-i="${i}">${SHAPES[i]} ${esc(o)}</button>`).join('')}
          </div>`;
        body.querySelector('.options').onclick = (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          socket.emit('player:answer', { option: Number(b.dataset.i) });
          // Мгновенная реакция, не дожидаясь сервера.
          body.querySelectorAll('.opt').forEach((x) => { x.disabled = true; x.classList.toggle('dim', x !== b); });
        };
        tickTimer();
        break;
      }
      case 'reveal':
      case 'leaderboard': {
        const q = s.question;
        let verdict;
        if (you.lastCorrect) verdict = `<h1 class="good">✅ Верно!</h1><p class="gain">+${you.lastGain}</p>`;
        else if (you.answered) verdict = '<h1 class="bad">❌ Неверно</h1>';
        else verdict = '<h1>⏰ Не успел(а)</h1>';
        body.innerHTML = `
          <div class="center">
            ${verdict}
            <p>Правильный ответ:</p>
            <div class="opt opt-${s.correct}">${SHAPES[s.correct]} ${esc(q.options[s.correct])}</div>
            <h2>${you.place} место</h2>
          </div>`;
        break;
      }
      case 'final':
        body.innerHTML = `
          <div class="center">
            <h1>${['🏆', '🥈', '🥉'][you.place - 1] || '🎉'} ${you.place} место</h1>
            <div class="avatar-big">${Avatar.render(you.avatar)}</div>
            <h2>${you.score} очков</h2>
            <p>Спасибо за игру! С днём рождения, Саша! 🎂</p>
          </div>`;
        break;
    }
  }

  function tickTimer() {
    const bar = $('timer-bar');
    if (!bar || !state.localDeadline) return;
    const left = Math.max(state.localDeadline - Date.now(), 0);
    bar.style.width = (100 * left) / state.timeMs + '%';
    if (left > 0) timerFrame = requestAnimationFrame(tickTimer);
  }

  // ---------- Старт ----------
  if (name && avatar) join();
  else show('name');
})();
