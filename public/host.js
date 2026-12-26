// Экран ведущего (ноутбук → проектор): QR, вопросы, таймер, музыка, таблица лидеров.
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SHAPES = ['▲', '◆', '●', '■'];
  // Короткий беззвучный WAV: проигрываем его по первому клику, чтобы браузер разрешил звук.
  const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

  const socket = io();
  const music = $('music');
  let state = null;
  let audioKey = null;
  let audioUnlocked = false;
  let timerFrame = null;

  socket.on('connect', () => socket.emit('host:hello'));
  socket.on('state', (s) => {
    state = s;
    if (s.remainingMs != null) state.localDeadline = Date.now() + s.remainingMs;
    render();
  });

  function next() {
    if (!audioUnlocked) {
      audioUnlocked = true;
      music.src = SILENCE;
      music.play().catch(() => {});
    }
    if (state) socket.emit('host:next', { step: state.step });
  }
  $('next').onclick = () => { $('next').blur(); next(); };
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.target.tagName === 'BUTTON') return;
    e.preventDefault();
    if (!e.repeat) next(); // зажатый пробел не листает игру
  });

  // ---------- Музыка ----------
  function syncAudio(s) {
    const q = s.question;
    const file = s.phase === 'final' ? 'final.mp3' : s.phase === 'question' && q && q.audio;
    if (file) {
      const key = s.phase === 'final' ? 'final' : `${s.roundIndex}-${s.questionIndex}`;
      if (audioKey !== key) {
        audioKey = key;
        music.src = '/audio/' + encodeURIComponent(file);
        music.currentTime = 0;
        music.play().catch((e) => console.warn('Не удалось включить музыку:', e.message));
      }
    } else if (s.phase !== 'question') {
      music.pause();
      audioKey = null;
    }
  }
  music.addEventListener('error', () => {
    // Не ошибка: mp3 необязательны, без них ведущий включает песни сам
    if (audioKey) console.warn('Файл мелодии не найден:', music.src);
  });

  // ---------- Экраны ----------
  function card(p) {
    return `<div class="player-card"><div class="avatar-mid">${Avatar.render(p.avatar)}</div><div class="name">${esc(p.name)}</div></div>`;
  }

  function nextLabel(s) {
    switch (s.phase) {
      case 'lobby': return '▶ Начать игру';
      case 'roundIntro': return '▶ Первый вопрос';
      case 'question': return '⏭ Показать ответ';
      case 'reveal': return '▶ Таблица лидеров';
      case 'leaderboard': {
        const lastQ = s.questionIndex + 1 >= s.question.total;
        if (!lastQ) return '▶ Следующий вопрос';
        return s.roundIndex + 1 < s.roundCount ? '▶ Следующий раунд' : '🏆 Итоги';
      }
      default: return '';
    }
  }

  function options(s) {
    const q = s.question;
    const revealed = s.correct !== null;
    return `<div class="host-options">${q.options.map((o, i) => `
      <div class="opt opt-${i} ${revealed && i !== s.correct ? 'dim' : ''} ${revealed && i === s.correct ? 'right' : ''}">
        <span class="shape">${SHAPES[i]}</span><span class="text">${esc(o)}</span>
        ${revealed ? `<span class="count">${i === s.correct ? '✔ ' : ''}${s.counts[i]}</span>` : ''}
      </div>`).join('')}</div>`;
  }

  function render() {
    const s = state;
    document.body.dataset.phase = s.phase;
    $('next').textContent = nextLabel(s);
    $('next').hidden = s.phase === 'final';
    cancelAnimationFrame(timerFrame);
    syncAudio(s);
    syncParty(s.phase === 'final');
    const stage = $('stage');
    const q = s.question;

    switch (s.phase) {
      case 'lobby':
        stage.innerHTML = `
          <div class="lobby ${s.wifi ? 'with-wifi' : ''}">
            ${s.wifi ? `<div class="qr-box">
              <h2>1. Wi-Fi</h2>
              <img src="/wifi.svg" alt="QR-код Wi-Fi">
              <div class="url">${esc(s.wifi.ssid)}</div>
              <div class="muted">Пароль: <b>${esc(s.wifi.password)}</b></div>
            </div>` : ''}
            <div class="qr-box">
              ${s.wifi ? '<h2>2. Квиз</h2>' : ''}
              <img src="/qr.svg" alt="QR-код">
              <div class="url">${esc(s.joinUrl)}</div>
              <div class="muted">${s.wifi ? 'Сначала подключитесь к Wi-Fi' : 'Подключитесь к домашнему Wi-Fi и отсканируйте код'}</div>
            </div>
            <div class="lobby-right">
              <h1>🎂 Квиз в честь именинницы!</h1>
              <h2>Игроков: ${s.players.length}</h2>
              <div class="cards">${s.players.map(card).join('')}</div>
            </div>
          </div>`;
        break;
      case 'roundIntro':
        stage.innerHTML = `
          <div class="intro">
            <div class="muted">Раунд ${s.roundIndex + 1} из ${s.roundCount}</div>
            <h1>${esc(s.roundTitle)}</h1>
          </div>`;
        break;
      case 'question':
        stage.innerHTML = `
          <div class="q-head">
            <span>${esc(s.roundTitle)} · Вопрос ${q.number}/${q.total}</span>
            <span id="seconds" class="seconds"></span>
          </div>
          <div class="timer"><div id="timer-bar"></div></div>
          <h1 class="host-q">${esc(q.text)}</h1>
          ${q.audio ? `<div class="audio-note">🎵 Слушаем…</div>` : ''}
          ${options(s)}
          <div class="answered">Ответили: ${s.answeredCount}/${s.players.length}</div>`;
        tickTimer();
        break;
      case 'reveal':
        stage.innerHTML = `
          <div class="q-head"><span>${esc(s.roundTitle)} · Вопрос ${q.number}/${q.total}</span></div>
          <h1 class="host-q">${esc(q.text)}</h1>
          ${options(s)}`;
        break;
      case 'leaderboard':
        stage.innerHTML = `
          <h1 class="center">Таблица лидеров</h1>
          <div class="leaders">${s.players.slice(0, 10).map((p, i) => `
            <div class="leader-row">
              <span class="place">${i + 1}</span>
              <span class="avatar-row">${Avatar.render(p.avatar)}</span>
              <span class="name">${esc(p.name)}</span>
              <span class="gain">${p.lastGain ? '+' + p.lastGain : ''}</span>
              <span class="score">${p.score}</span>
            </div>`).join('')}</div>`;
        break;
      case 'final': {
        const [first, second, third] = s.players;
        const step = (p, place, cls) => p ? `
          <div class="podium-col ${cls}">
            <div class="avatar-mid">${Avatar.render(p.avatar)}</div>
            <div class="name">${esc(p.name)}</div>
            <div class="score">${p.score}</div>
            <div class="block">${place}</div>
          </div>` : '<div class="podium-col"></div>';
        stage.innerHTML = `
          <h1 class="center">🏆 Итоги квиза</h1>
          <div class="podium">${step(second, 2, 'second')}${step(first, 1, 'first')}${step(third, 3, 'third')}</div>
          <div class="rest">${s.players.slice(3).map((p, i) => `<span>${i + 4}. ${esc(p.name)} — ${p.score}</span>`).join('')}</div>
          <h2 class="center">С днём рождения, Саша! 🎉</h2>`;
        break;
      }
    }
  }

  // Конфетти и эмоджи на финале. Отдельный слой, а не #stage: перерисовка экрана не сбивает анимацию
  function syncParty(on) {
    const party = $('party');
    if (!on) { party.innerHTML = ''; return; }
    if (party.childElementCount) return;
    const EMOJI = ['🎉', '🎈', '🎂', '🎁', '🥳', '🎊', '💖', '✨'];
    const COLORS = ['#ff4f8b', '#ffd23f', '#3bceac', '#4ea8ff', '#ff8c42', '#ffffff'];
    const rnd = (min, max) => min + Math.random() * (max - min);
    party.innerHTML = Array.from({ length: 150 }, (_, i) => {
      const emoji = i % 5 === 0;
      const look = emoji
        ? `font-size:${rnd(2, 4)}vw`
        : `width:${rnd(.5, .9)}vw;height:${rnd(.9, 1.6)}vw;background:${COLORS[i % COLORS.length]}`;
      const turn = emoji ? rnd(-40, 40) : rnd(-1080, 1080);
      return `<span style="left:${rnd(0, 98)}%;${look};--sway:${rnd(-8, 8)}vw;--turn:${turn}deg;`
        + `animation-duration:${rnd(4, 9)}s;animation-delay:${rnd(0, 6)}s">${emoji ? EMOJI[(i / 5) % EMOJI.length] : ''}</span>`;
    }).join('');
  }

  function tickTimer() {
    const left = Math.max(state.localDeadline - Date.now(), 0);
    const bar = $('timer-bar');
    const sec = $('seconds');
    if (bar) bar.style.width = (100 * left) / state.timeMs + '%';
    if (sec) sec.textContent = Math.ceil(left / 1000);
    if (left > 0) timerFrame = requestAnimationFrame(tickTimer);
  }
})();
