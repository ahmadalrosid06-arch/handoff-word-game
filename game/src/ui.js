// HANDOFF! screen wiring: renders game.js state into the three screens, runs the
// per-turn clock, and — for screenshots — renders the fixed states named by
// ?shot=howto|play|end&seed=N so every picture of the game is reproducible.
'use strict';

const screens = {
  howto: document.getElementById('screen-howto'),
  play: document.getElementById('screen-play'),
  end: document.getElementById('screen-end'),
};
const els = {
  score: document.getElementById('hud-score'),
  chainLength: document.getElementById('hud-chain'),
  moves: document.getElementById('hud-moves'),
  best: document.getElementById('hud-best'),
  timerBar: document.getElementById('timer-bar'),
  timerText: document.getElementById('timer-text'),
  chain: document.getElementById('chain'),
  feedback: document.getElementById('feedback'),
  form: document.getElementById('play-form'),
  prefixChip: document.getElementById('prefix-chip'),
  input: document.getElementById('word-input'),
  endTitle: document.getElementById('end-title'),
  endReason: document.getElementById('end-reason'),
  finalScore: document.getElementById('final-score'),
  bestScore: document.getElementById('best-score'),
  finalChainLength: document.getElementById('final-chain-length'),
  finalChain: document.getElementById('final-chain'),
};

let game = null;
let timeLeft = TURN_SECONDS;
let clockId = null;
let frozenClock = false; // screenshot states hold the clock still

function showScreen(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
}

// One chain tile: the word with its last two letters lit — those are the handoff.
function tileHtml(word, isCurrent) {
  const head = word.slice(0, -2);
  const tail = word.slice(-2);
  return `<span class="tile${isCurrent ? ' current' : ''}">${head}<span class="tail">${tail}</span></span>`;
}

function renderChain(container, words) {
  container.innerHTML = words
    .map((word, i) => tileHtml(word, i === words.length - 1) + (i < words.length - 1 ? '<span class="arrow">➜</span>' : ''))
    .join('');
}

function setFeedback(text, isBad) {
  els.feedback.textContent = text;
  els.feedback.classList.toggle('bad', Boolean(isBad));
}

function renderPlay() {
  const tail = game.chain[game.chain.length - 1];
  els.score.textContent = game.score;
  els.chainLength.textContent = game.chain.length;
  els.moves.textContent = countPossibleMoves(game);
  els.best.textContent = Math.max(loadBestScore(), game.score);
  els.prefixChip.textContent = handoffPrefix(tail);
  renderChain(els.chain, game.chain);
  renderClock();
}

function renderClock() {
  const pct = Math.max(0, (timeLeft / TURN_SECONDS) * 100);
  els.timerBar.style.width = pct + '%';
  els.timerBar.classList.toggle('low', timeLeft <= 5);
  els.timerText.textContent = Math.ceil(timeLeft) + 's';
}

function stopClock() {
  if (clockId !== null) clearInterval(clockId);
  clockId = null;
}

function startClock() {
  stopClock();
  if (frozenClock) return;
  clockId = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    renderClock();
    if (timeLeft <= 0) finishRun("Time's up! The clock beat you.");
  }, 100);
}

function startRun(seed) {
  game = createGame(makeSeededRandom(seed));
  timeLeft = TURN_SECONDS;
  showScreen('play');
  renderPlay();
  setFeedback(`Start from ${game.chain[0]} — it ends ${handoffPrefix(game.chain[0])}. Your handoff: ${handoffPrefix(game.chain[0])}…`, false);
  els.input.value = '';
  els.input.focus();
  startClock();
}

function finishRun(reason) {
  stopClock();
  endGame(game, reason);
  const best = saveBestScore(game.score);
  els.endTitle.textContent = reason.startsWith("Time's up") ? "Time's up!" : 'Run over';
  els.endReason.textContent = `${reason} The chain stopped at ${game.chain[game.chain.length - 1]}.`;
  els.finalScore.textContent = game.score;
  els.bestScore.textContent = best;
  els.finalChainLength.textContent = game.chain.length;
  renderChain(els.finalChain, game.chain);
  showScreen('end');
}

function submitWord(event) {
  event.preventDefault();
  if (!game || game.over) return;
  const typed = els.input.value;
  const result = playWord(game, typed);
  if (!result.ok) {
    setFeedback(result.reason, true);
    els.input.classList.remove('shake');
    void els.input.offsetWidth; // restart the shake animation
    els.input.classList.add('shake');
    return;
  }
  els.input.value = '';
  timeLeft = TURN_SECONDS;
  renderPlay();
  const streak = game.chain.length % STREAK_EVERY === 0 ? ' Streak bonus!' : '';
  setFeedback(
    `${result.word.toUpperCase()} +${result.gain}.${streak} It ends ${handoffPrefix(result.word.toUpperCase())} — your handoff: ${handoffPrefix(result.word.toUpperCase())}…`,
    false,
  );
  if (countPossibleMoves(game) === 0) {
    finishRun('No moves left! No word in the dictionary can follow that tail.');
  }
}

function useHint() {
  if (!game || game.over) return;
  const hint = takeHint(game);
  if (hint === null) {
    setFeedback('No moves left — there is nothing to hint.', true);
    return;
  }
  renderPlay();
  setFeedback(`Hint (−${HINT_COST}): ${hint} works. Type it before the clock runs out!`, false);
  els.input.focus();
}

// Build a game in an exact state by really playing the given words through playWord,
// so preset scores and gains are the game's own arithmetic, never hand-written numbers.
function buildPresetGame(words, seed) {
  const preset = {
    chain: [words[0].toUpperCase()],
    usedWords: new Set([words[0].toLowerCase()]),
    score: 0,
    hintsUsed: 0,
    over: false,
    endReason: '',
    lastGain: 0,
    random: makeSeededRandom(seed),
  };
  for (const word of words.slice(1)) {
    const result = playWord(preset, word);
    if (!result.ok) throw new Error(`preset chain is illegal at ${word}: ${result.reason}`);
  }
  return preset;
}

// The screenshot states: fixed chains the camera always finds the same way.
function renderShotState(shot, seed) {
  frozenClock = true;
  if (shot === 'play') {
    game = buildPresetGame(['water', 'erase', 'season', 'onion', 'online'], seed);
    timeLeft = 12;
    showScreen('play');
    renderPlay();
    els.input.value = 'ST';
    setFeedback('ONLINE +86 — streak bonus! It ends NE, so your next word starts NE…', false);
  } else if (shot === 'end') {
    game = buildPresetGame(['silver', 'erase', 'season', 'onion', 'online', 'nest', 'stone'], seed);
    finishRun("Time's up! The clock beat you.");
  } else {
    showScreen('howto');
  }
}

function init() {
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed')) || 1;
  document.getElementById('start-button').addEventListener('click', () => startRun(seed * 7919 + Date.now() % 100000));
  document.getElementById('again-button').addEventListener('click', () => startRun(seed * 104729 + Date.now() % 100000));
  document.getElementById('hint-button').addEventListener('click', useHint);
  document.getElementById('giveup-button').addEventListener('click', () => finishRun('You gave up.'));
  els.form.addEventListener('submit', submitWord);
  if (params.has('shot')) renderShotState(params.get('shot'), seed);
  else showScreen('howto');
}

init();
