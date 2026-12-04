// The Vowel Thief — game logic.
// The twist: a thief stole every vowel. Each round shows a word as tiles with
// the consonants fixed and the vowel slots blank; the player types the missing
// vowels (keyboard or the on-screen vowel buttons) to rebuild the word.
// A correct rebuild scores length x 10 plus a streak bonus; a wrong one clears
// the vowels and breaks the streak. 60 seconds, as many words as you can.
import { WORDS } from './words.js';

const VOWELS = ['A', 'E', 'I', 'O', 'U'];
const ROUND_SECONDS = 60;
const $ = (id) => document.getElementById(id);

// Best score, kept across rounds in localStorage (0 when nothing is stored).
const BEST_KEY = 'vowel-thief-best';
function loadBest() {
  try {
    return Math.max(0, parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0);
  } catch {
    return 0;
  }
}
function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode or no storage: the best score just does not persist.
  }
}

const state = {
  screen: 'howto', // howto | playing | over
  word: '',
  slots: [], // {letter, fixed} per tile; fixed consonants, blank vowels
  filled: [], // vowel letters typed into the blank slots, in order
  score: 0,
  best: loadBest(), // all-time best score, persisted in localStorage
  streak: 0,
  bestStreak: 0,
  solved: 0,
  attempts: 0,
  correct: 0,
  timeLeft: ROUND_SECONDS,
  timer: null,
  used: new Set(),
};

// Short round for screenshot runs: ?t=<seconds>
const params = new URLSearchParams(location.search);
const roundSeconds = Math.max(5, parseInt(params.get('t') || String(ROUND_SECONDS), 10) || ROUND_SECONDS);

function skeleton(word) {
  return [...word].map((ch) => ({ letter: ch, fixed: !VOWELS.includes(ch) }));
}

function blankCount() {
  return state.slots.filter((s) => !s.fixed).length;
}

function pickWord() {
  const pool = WORDS.filter((w) => !state.used.has(w));
  const list = pool.length ? pool : WORDS;
  const word = list[Math.floor(Math.random() * list.length)];
  state.used.add(word);
  return word;
}

function renderTiles() {
  const box = $('tiles');
  box.innerHTML = '';
  let fillIdx = 0;
  for (const s of state.slots) {
    const tile = document.createElement('div');
    tile.className = 'tile' + (s.fixed ? ' fixed' : ' blank');
    if (s.fixed) {
      tile.textContent = s.letter;
    } else {
      tile.textContent = state.filled[fillIdx] || '';
      tile.classList.toggle('filled', !!state.filled[fillIdx]);
      fillIdx++;
    }
    box.appendChild(tile);
  }
}

function renderHud() {
  $('score').textContent = state.score;
  $('streak').textContent = state.streak;
  $('solved').textContent = state.solved;
  $('time').textContent = state.timeLeft;
  $('time').classList.toggle('low', state.timeLeft <= 10);
}

function feedback(msg, kind) {
  const el = $('feedback');
  el.textContent = msg;
  el.className = 'feedback ' + kind;
}

function nextWord() {
  state.word = pickWord();
  state.slots = skeleton(state.word);
  state.filled = [];
  renderTiles();
}

function startRound() {
  state.screen = 'playing';
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.solved = 0;
  state.attempts = 0;
  state.correct = 0;
  state.timeLeft = roundSeconds;
  state.used = new Set();
  $('howto').classList.add('hidden');
  $('over').classList.add('hidden');
  $('play').classList.remove('hidden');
  feedback('Type the missing vowels!', 'hint');
  nextWord();
  renderHud();
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    state.timeLeft--;
    renderHud();
    if (state.timeLeft <= 0) endRound();
  }, 1000);
}

function endRound() {
  clearInterval(state.timer);
  state.screen = 'over';
  $('play').classList.add('hidden');
  $('over').classList.remove('hidden');
  $('final-score').textContent = state.score;
  $('final-solved').textContent = state.solved;
  $('final-streak').textContent = state.bestStreak;
  const acc = state.attempts ? Math.round((state.correct / state.attempts) * 100) : 0;
  $('final-acc').textContent = acc + '%';
  // Best score: beat it and it is saved for next time.
  const isNewBest = state.score > state.best;
  if (isNewBest) {
    state.best = state.score;
    saveBest(state.best);
  }
  let bestEl = $('final-best');
  if (!bestEl) {
    bestEl = document.createElement('div');
    bestEl.innerHTML = 'Best<b id="final-best">0</b>';
    document.querySelector('#over .stats').appendChild(bestEl);
  }
  $('final-best').textContent = state.best + (isNewBest ? ' ★' : '');
  const hb = $('howto-best');
  if (hb) hb.textContent = 'Best: ' + state.best;
  const msg =
    state.score >= 400 ? 'Master Thief-Catcher!' :
    state.score >= 200 ? 'Sharp eyes — the vowels fear you.' :
    'The thief got away this time. Play again!';
  $('final-msg').textContent = msg;
}

function checkWord() {
  // Rebuild the word from the filled vowels and compare.
  let fillIdx = 0;
  let guess = '';
  for (const s of state.slots) {
    guess += s.fixed ? s.letter : state.filled[fillIdx++];
  }
  state.attempts++;
  if (guess === state.word) {
    state.correct++;
    state.solved++;
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    const points = state.word.length * 10 + (state.streak - 1) * 5;
    state.score += points;
    feedback(`Correct! ${state.word}  +${points} points`, 'good');
    renderHud();
    setTimeout(() => {
      if (state.screen === 'playing') {
        feedback('Type the missing vowels!', 'hint');
        nextWord();
      }
    }, 650);
  } else {
    state.streak = 0;
    feedback(`Not quite — the vowels reset. Try again!`, 'bad');
    const box = $('tiles');
    box.classList.add('shake');
    setTimeout(() => box.classList.remove('shake'), 400);
    state.filled = [];
    renderTiles();
    renderHud();
  }
}

function typeVowel(ch) {
  if (state.screen !== 'playing') return;
  ch = ch.toUpperCase();
  if (ch === 'BACKSPACE') {
    state.filled.pop();
    renderTiles();
    return;
  }
  if (!VOWELS.includes(ch)) return;
  if (state.filled.length >= blankCount()) return;
  state.filled.push(ch);
  renderTiles();
  if (state.filled.length === blankCount()) checkWord();
}

// Keyboard: vowels type into blanks, Backspace undoes, Enter starts/restarts.
document.addEventListener('keydown', (e) => {
  if (state.screen === 'howto' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startRound();
    return;
  }
  if (state.screen === 'over' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startRound();
    return;
  }
  if (e.key === 'Backspace') {
    e.preventDefault();
    typeVowel('BACKSPACE');
    return;
  }
  if (/^[a-zA-Z]$/.test(e.key)) typeVowel(e.key);
});

// On-screen vowel buttons (mouse / touch).
for (const v of VOWELS) {
  const btn = document.createElement('button');
  btn.className = 'vowel';
  btn.textContent = v;
  btn.setAttribute('aria-label', 'vowel ' + v);
  btn.addEventListener('click', () => typeVowel(v));
  $('vowels').appendChild(btn);
}
const undo = document.createElement('button');
undo.className = 'vowel undo';
undo.textContent = '⌫';
undo.setAttribute('aria-label', 'undo last vowel');
undo.addEventListener('click', () => typeVowel('BACKSPACE'));
$('vowels').appendChild(undo);

$('start-btn').addEventListener('click', startRound);
$('again-btn').addEventListener('click', startRound);

// Exposed for automated playtests (and curious players): current word + state.
window.__thief = state;

// Best score on the how-to panel, so returning players see the score to beat.
const howtoBest = document.createElement('p');
howtoBest.id = 'howto-best';
howtoBest.style.cssText = 'text-align:center; color:#ffd166; font-size:17px; margin:6px 0 0;';
howtoBest.textContent = 'Best: ' + state.best;
$('howto').appendChild(howtoBest);

renderHud();
