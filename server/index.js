// Сервер квиза: отдаёт страницы, QR-код и синхронизирует экраны через Socket.IO.
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const { Game } = require('./game');
const { lanUrl } = require('./network');

const ROOT = path.join(__dirname, '..');

function cleanName(name) {
  return String(name || '').trim().slice(0, 20) || 'Гость';
}

function cleanAvatar(avatar) {
  const out = {};
  if (avatar && typeof avatar === 'object') {
    for (const [k, v] of Object.entries(avatar).slice(0, 12)) {
      if (/^[a-zA-Z]{1,20}$/.test(k) && Number.isInteger(v) && v >= 0 && v < 100) out[k] = v;
    }
  }
  return out;
}

// Текст QR-кода для подключения к Wi-Fi; спецсимволы экранируются по формату WIFI:
function wifiCode({ ssid, password }) {
  const esc = (s) => String(s).replace(/[\\;,:"]/g, '\\$&');
  return `WIFI:T:WPA;S:${esc(ssid)};P:${esc(password)};;`;
}

function start({ port = Number(process.env.PORT) || 3000, questionsPath, wifiPath = path.join(ROOT, 'wifi.json') } = {}) {
  const file = questionsPath || process.env.QUESTIONS || path.join(ROOT, 'questions.json');
  const rounds = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
  const game = new Game(rounds);
  const joinUrl = lanUrl(port);
  // { ssid, password } — необязательный локальный файл, не в git: репозиторий публичный
  const wifi = fs.existsSync(wifiPath) ? JSON.parse(fs.readFileSync(wifiPath, 'utf8')) : null;

  const app = express();
  app.get('/', (req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
  app.get('/host', (req, res) => res.sendFile(path.join(ROOT, 'public', 'host.html')));
  app.get('/qr.svg', async (req, res) => {
    res.type('image/svg+xml').send(await QRCode.toString(joinUrl, { type: 'svg', margin: 1 }));
  });
  if (wifi) {
    app.get('/wifi.svg', async (req, res) => {
      res.type('image/svg+xml').send(await QRCode.toString(wifiCode(wifi), { type: 'svg', margin: 1 }));
    });
  }
  app.use(express.static(path.join(ROOT, 'public')));

  const server = http.createServer(app);
  const io = new Server(server);
  let timer = null;

  // remainingMs — сколько осталось на ответ; часы телефонов могут отличаться от ноутбука.
  const withTime = (v) => ({
    ...v,
    timeMs: game.timeMs(),
    remainingMs: v.deadline ? Math.max(v.deadline - Date.now(), 0) : null,
  });
  const hostState = () => withTime({ ...game.view(), joinUrl, wifi });

  function broadcast() {
    io.to('host').emit('state', hostState());
    for (const socket of io.of('/').sockets.values()) {
      if (socket.data.playerId) socket.emit('state', withTime(game.playerView(socket.data.playerId)));
    }
  }

  function closeQuestion() {
    clearTimeout(timer);
    timer = null;
    game.close();
    broadcast();
  }

  // Обработчик событий: кривое сообщение (null, мусор) не должно ронять сервер и стирать игру.
  const safe = (fn) => (msg) => {
    try {
      fn(msg && typeof msg === 'object' ? msg : {});
    } catch (e) {
      console.error('Ошибка при обработке события:', e);
    }
  };

  io.on('connection', (socket) => {
    socket.on('host:hello', () => {
      socket.join('host');
      socket.emit('state', hostState());
    });

    socket.on('host:next', safe(({ step }) => {
      if (step !== game.step) return; // устаревшее нажатие
      clearTimeout(timer);
      timer = null;
      game.next();
      if (game.phase === 'question') timer = setTimeout(closeQuestion, game.timeMs());
      broadcast();
    }));

    socket.on('player:join', safe(({ id, name, avatar }) => {
      if (typeof id !== 'string' || !id || id.length > 64) return;
      socket.data.playerId = id;
      game.join(id, cleanName(name), cleanAvatar(avatar));
      broadcast();
    }));

    socket.on('player:answer', safe(({ option }) => {
      const id = socket.data.playerId;
      if (!id || !game.answer(id, option)) return;
      if (game.allAnswered()) closeQuestion();
      else broadcast();
    }));
  });

  return new Promise((resolve) => {
    server.listen(port, () => {
      resolve({
        server,
        joinUrl,
        close: () => new Promise((r) => { clearTimeout(timer); io.close(); server.close(r); }),
      });
    });
  });
}

if (require.main === module) {
  start().then(({ joinUrl }) => {
    const port = Number(process.env.PORT) || 3000;
    console.log(`Экран ведущего (откройте на ноутбуке): http://localhost:${port}/host`);
    console.log(`Адрес для гостей (в QR-коде):          ${joinUrl}`);
  });
}

module.exports = { start };
