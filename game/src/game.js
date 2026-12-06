// HANDOFF! core game logic: the chain state, the handoff rule, scoring and hints.
// Pure state and rules live here; ui.js renders whatever this module reports.
'use strict';

const TURN_SECONDS = 20;
const HINT_COST = 15;
const STREAK_BONUS = 50;
const STREAK_EVERY = 5;

// A tiny seeded RNG (mulberry32) so ?seed=N makes a run — and its screenshots — reproducible.
function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom(items, random) {
  return items[Math.floor(random() * items.length)];
}

// The two letters the next word must start with: the tail of the current word.
function handoffPrefix(word) {
  return word.slice(-2);
}

// Points for one accepted word, before the streak bonus: length squared rewards long words.
function wordPoints(word) {
  return word.length * word.length;
}

function createGame(random) {
  const starter = pickRandom(STARTER_WORDS, random).toUpperCase();
  return {
    chain: [starter],
    usedWords: new Set([starter.toLowerCase()]),
    score: 0,
    hintsUsed: 0,
    over: false,
    endReason: '',
    lastGain: 0,
    random,
  };
}

// Every dictionary word that could legally follow the current tail word right now.
function possibleMoves(game) {
  const prefix = handoffPrefix(game.chain[game.chain.length - 1]).toLowerCase();
  return wordsStartingWith(prefix).filter((word) => !game.usedWords.has(word));
}

function countPossibleMoves(game) {
  return possibleMoves(game).length;
}

// Check a typed word against every rule; returns { ok } or { ok:false, reason } for feedback.
function checkWord(game, rawWord) {
  const word = rawWord.trim().toLowerCase();
  const needed = handoffPrefix(game.chain[game.chain.length - 1]).toLowerCase();
  if (word.length < 3) return { ok: false, reason: 'Words need at least 3 letters.' };
  if (!word.startsWith(needed)) {
    return { ok: false, reason: `Must start with ${needed.toUpperCase()} — the handoff!` };
  }
  if (!isDictionaryWord(word)) return { ok: false, reason: `"${word.toUpperCase()}" is not in the dictionary.` };
  if (game.usedWords.has(word)) return { ok: false, reason: `"${word.toUpperCase()}" is already in your chain.` };
  return { ok: true, word };
}

// Accept a word: extend the chain, award length squared, plus a streak bonus every 5 words.
function playWord(game, rawWord) {
  const check = checkWord(game, rawWord);
  if (!check.ok) return check;
  const word = check.word;
  game.chain.push(word.toUpperCase());
  game.usedWords.add(word);
  let gain = wordPoints(word);
  if (game.chain.length % STREAK_EVERY === 0) gain += STREAK_BONUS;
  game.score += gain;
  game.lastGain = gain;
  return { ok: true, word, gain };
}

// A hint costs points and names one legal continuation, chosen at random.
function takeHint(game) {
  const moves = possibleMoves(game);
  if (moves.length === 0) return null;
  game.score = Math.max(0, game.score - HINT_COST);
  game.hintsUsed += 1;
  return pickRandom(moves, game.random).toUpperCase();
}

function endGame(game, reason) {
  game.over = true;
  game.endReason = reason;
}

// Best score survives between visits; the game still works where localStorage does not.
function loadBestScore() {
  try {
    return Number(localStorage.getItem('handoff-best-score')) || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    const best = Math.max(loadBestScore(), score);
    localStorage.setItem('handoff-best-score', String(best));
    return best;
  } catch {
    return score;
  }
}
