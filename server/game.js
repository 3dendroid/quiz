// Игровая логика квиза. Без сети и таймеров — только состояние и правила.
// Фазы: lobby → roundIntro → question → reveal → leaderboard → (question | roundIntro | final)

const DEFAULT_TIME_MS = 10000;

// Очки за верный ответ: 1000 за мгновенный, 500 за ответ в последнюю секунду.
function scoreFor(elapsedMs, timeMs) {
  const ratio = Math.min(Math.max(elapsedMs / timeMs, 0), 1);
  return Math.round(1000 - 500 * ratio);
}

class Game {
  constructor(rounds, now = Date.now) {
    this.rounds = rounds;
    this.now = now;
    this.players = new Map(); // id → Player
    this.phase = 'lobby';
    this.roundIndex = -1;
    this.questionIndex = -1;
    this.answers = new Map(); // id → { option, at }
    this.startedAt = null;
    // Номер шага: растёт при каждом переходе. Ведущий присылает шаг, который видел,
    // и сервер игнорирует устаревшие нажатия (двойной клик, гонка с автозакрытием).
    this.step = 0;
  }

  join(id, name, avatar) {
    let p = this.players.get(id);
    if (!p) {
      p = { id, name, avatar, score: 0, lastGain: 0, lastCorrect: false };
      this.players.set(id, p);
    }
    p.name = name;
    p.avatar = avatar;
    return p;
  }

  currentQuestion() {
    const round = this.rounds[this.roundIndex];
    return round ? round.questions[this.questionIndex] : undefined;
  }

  timeMs() {
    const q = this.currentQuestion();
    return q && q.time ? q.time * 1000 : DEFAULT_TIME_MS;
  }

  next() {
    this.step += 1;
    switch (this.phase) {
      case 'lobby':
        this.roundIndex = 0;
        this.phase = 'roundIntro';
        break;
      case 'roundIntro':
        this.questionIndex = 0;
        this.startQuestion();
        break;
      case 'question':
        this.close();
        break;
      case 'reveal':
        this.phase = 'leaderboard';
        break;
      case 'leaderboard': {
        const round = this.rounds[this.roundIndex];
        if (this.questionIndex + 1 < round.questions.length) {
          this.questionIndex += 1;
          this.startQuestion();
        } else if (this.roundIndex + 1 < this.rounds.length) {
          this.roundIndex += 1;
          this.questionIndex = -1;
          this.phase = 'roundIntro';
        } else {
          this.phase = 'final';
        }
        break;
      }
    }
  }

  startQuestion() {
    this.phase = 'question';
    this.answers = new Map();
    this.startedAt = this.now();
  }

  answer(id, option) {
    if (this.phase !== 'question' || !this.players.has(id) || this.answers.has(id)) return false;
    if (!Number.isInteger(option) || option < 0 || option > 3) return false;
    this.answers.set(id, { option, at: this.now() });
    return true;
  }

  allAnswered() {
    return this.players.size > 0 && this.answers.size >= this.players.size;
  }

  close() {
    if (this.phase !== 'question') return;
    this.step += 1;
    const q = this.currentQuestion();
    const timeMs = this.timeMs();
    for (const p of this.players.values()) {
      const a = this.answers.get(p.id);
      p.lastCorrect = !!a && a.option === q.correct;
      p.lastGain = p.lastCorrect ? scoreFor(a.at - this.startedAt, timeMs) : 0;
      p.score += p.lastGain;
    }
    this.phase = 'reveal';
  }

  ranking() {
    return [...this.players.values()].sort((a, b) => b.score - a.score);
  }

  view() {
    const q = this.currentQuestion();
    const inQuestion = ['question', 'reveal', 'leaderboard'].includes(this.phase) && q;
    const revealed = this.phase === 'reveal' || this.phase === 'leaderboard';
    let counts = null;
    if (revealed) {
      counts = [0, 0, 0, 0];
      for (const a of this.answers.values()) counts[a.option] += 1;
    }
    const round = this.rounds[this.roundIndex];
    return {
      phase: this.phase,
      step: this.step,
      roundIndex: this.roundIndex,
      roundCount: this.rounds.length,
      questionIndex: this.questionIndex,
      roundTitle: round ? round.title : null,
      question: inQuestion
        ? {
            text: q.text,
            options: q.options,
            audio: q.audio || null,
            number: this.questionIndex + 1,
            total: round.questions.length,
          }
        : null,
      correct: revealed && q ? q.correct : null,
      counts,
      answeredCount: this.answers.size,
      players: this.ranking().map((p) => ({ ...p })),
      deadline: this.phase === 'question' ? this.startedAt + this.timeMs() : null,
    };
  }

  playerView(id) {
    const v = this.view();
    const p = this.players.get(id);
    if (!p) return { ...v, you: null };
    const a = this.answers.get(id);
    const place = v.players.findIndex((x) => x.id === id) + 1;
    return {
      ...v,
      you: { ...p, place, answered: !!a, choice: a ? a.option : null },
    };
  }
}

module.exports = { Game, scoreFor, DEFAULT_TIME_MS };
