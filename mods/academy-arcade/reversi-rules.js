// Reversi's rules and its two computer players: pure logic, no imports, so
// Node can test it. A board is 64 cells, row by row (i = row * 8 + col):
// 0 empty, 1 black, 2 white. Black moves first.

export const SIZE = 8;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

export function opponent(p) {
  return p === BLACK ? WHITE : BLACK;
}

/** The opening position: two discs of each colour crossed in the centre. */
export function initialBoard() {
  const b = new Array(64).fill(EMPTY);
  b[27] = WHITE; b[28] = BLACK;
  b[35] = BLACK; b[36] = WHITE;
  return b;
}

/** The discs a disc of `p` at `i` would flip, in direction order; [] if none (an illegal move). */
export function flipsAt(board, i, p) {
  if (i < 0 || i > 63 || board[i] !== EMPTY) return [];
  const o = opponent(p);
  const r0 = Math.floor(i / 8), c0 = i % 8;
  const out = [];
  for (const [dr, dc] of DIRS) {
    let r = r0 + dr, c = c0 + dc;
    const run = [];
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === o) {
      run.push(r * 8 + c);
      r += dr; c += dc;
    }
    if (run.length && r >= 0 && r < 8 && c >= 0 && c < 8 && board[r * 8 + c] === p) out.push(...run);
  }
  return out;
}

/** Every legal move of `p`: [{ i, flips }], in board order. */
export function legalMoves(board, p) {
  const moves = [];
  for (let i = 0; i < 64; i++) {
    if (board[i] !== EMPTY) continue;
    const flips = flipsAt(board, i, p);
    if (flips.length) moves.push({ i, flips });
  }
  return moves;
}

export function hasMove(board, p) {
  for (let i = 0; i < 64; i++) if (board[i] === EMPTY && flipsAt(board, i, p).length) return true;
  return false;
}

/** Plays `p` at `i`: { board (a new one), flips }, or null when the move is illegal. */
export function play(board, i, p) {
  const flips = flipsAt(board, i, p);
  if (!flips.length) return null;
  const next = board.slice();
  next[i] = p;
  for (const f of flips) next[f] = p;
  return { board: next, flips };
}

export function counts(board) {
  let black = 0, white = 0;
  for (const v of board) { if (v === BLACK) black++; else if (v === WHITE) white++; }
  return { black, white, empty: 64 - black - white };
}

/**
 * Whose turn it is after `moved` played (or passed): { turn, passed, over }.
 * `passed` is the side that has no move and must pass, or null; `over` when
 * neither side can move.
 */
export function nextTurn(board, moved) {
  const o = opponent(moved);
  if (hasMove(board, o)) return { turn: o, passed: null, over: false };
  if (hasMove(board, moved)) return { turn: moved, passed: o, over: false };
  return { turn: null, passed: null, over: true };
}

export function isOver(board) {
  return !hasMove(board, BLACK) && !hasMove(board, WHITE);
}

/** BLACK, WHITE, or EMPTY for a draw (by the discs on the board). */
export function winner(board) {
  const { black, white } = counts(board);
  return black > white ? BLACK : white > black ? WHITE : EMPTY;
}

// ---- the computer players

/** Square weights: corners high, the squares next to them low, edges good. */
export const WEIGHTS = [
  100, -20, 10, 5, 5, 10, -20, 100,
  -20, -50, -2, -2, -2, -2, -50, -20,
  10, -2, 1, 1, 1, 1, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 1, 1, 1, 1, -2, 10,
  -20, -50, -2, -2, -2, -2, -50, -20,
  100, -20, 10, 5, 5, 10, -20, 100,
];

// Each corner and the squares beside it: once the corner is taken, they stop being dangerous.
const CORNERS = [[0, [1, 8, 9]], [7, [6, 15, 14]], [56, [48, 57, 49]], [63, [62, 55, 54]]];
const WIN = 100000;

function mobility(board, p) {
  let n = 0;
  for (let i = 0; i < 64; i++) if (board[i] === EMPTY && flipsAt(board, i, p).length) n++;
  return n;
}

/** How good `board` is for `p`: weighted squares, mobility and the final count when it is over. */
export function evaluate(board, p) {
  const o = opponent(p);
  const mp = mobility(board, p), mo = mobility(board, o);
  if (!mp && !mo) {
    const { black, white } = counts(board);
    const diff = p === BLACK ? black - white : white - black;
    return diff > 0 ? WIN + diff : diff < 0 ? -WIN + diff : 0;
  }
  let score = 0;
  for (let i = 0; i < 64; i++) {
    if (board[i] === p) score += WEIGHTS[i];
    else if (board[i] === o) score -= WEIGHTS[i];
  }
  for (const [corner, near] of CORNERS) {
    if (board[corner] === EMPTY) continue;
    for (const j of near) {
      if (board[j] === p) score -= WEIGHTS[j];
      else if (board[j] === o) score += WEIGHTS[j];
    }
  }
  score += 8 * (mp - mo);
  return score;
}

/** Beginner: the move that flips the most, ties broken at random, and now and then any legal move. */
export function beginnerMove(board, p, rng = Math.random) {
  const moves = legalMoves(board, p);
  if (!moves.length) return -1;
  if (rng() < 0.2) return moves[Math.floor(rng() * moves.length)].i;
  const most = Math.max(...moves.map((m) => m.flips.length));
  const best = moves.filter((m) => m.flips.length === most);
  return best[Math.floor(rng() * best.length)].i;
}

class Timeout extends Error {}

function order(moves) {
  return moves.sort((a, b) => WEIGHTS[b.i] - WEIGHTS[a.i]);
}

function negamax(board, p, depth, alpha, beta, ctx) {
  if (++ctx.nodes % 256 === 0 && ctx.now() > ctx.deadline) throw new Timeout();
  const moves = legalMoves(board, p);
  if (!moves.length) {
    if (!hasMove(board, opponent(p)) || depth <= 0) return evaluate(board, p);
    return -negamax(board, opponent(p), depth - 1, -beta, -alpha, ctx);
  }
  if (depth <= 0) return evaluate(board, p);
  let best = -Infinity;
  for (const m of order(moves)) {
    const next = board.slice();
    next[m.i] = p;
    for (const f of m.flips) next[f] = p;
    const v = -negamax(next, opponent(p), depth - 1, -beta, -alpha, ctx);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Expert: alpha-beta search with corner and edge weights, deepened one ply at
 * a time up to `depth` (4) and stopped at `budget` ms (120), so it never
 * holds the window. With 8 or fewer empty squares it searches to the end.
 * o: { depth, budget, now } . Returns the square, or -1 when it must pass.
 */
export function expertMove(board, p, o = {}) {
  const moves = order(legalMoves(board, p));
  if (!moves.length) return -1;
  if (moves.length === 1) return moves[0].i;
  const now = o.now ?? (() => Date.now());
  const ctx = { nodes: 0, now, deadline: now() + (o.budget ?? 120) };
  const empty = counts(board).empty;
  const maxDepth = empty <= 8 ? empty : (o.depth ?? 4);
  let bestMove = moves[0].i;
  for (let d = 1; d <= maxDepth; d++) {
    try {
      let alpha = -Infinity, pick = moves[0].i;
      for (const m of moves) {
        const next = board.slice();
        next[m.i] = p;
        for (const f of m.flips) next[f] = p;
        const v = -negamax(next, opponent(p), d - 1, -Infinity, -alpha, ctx);
        if (v > alpha) { alpha = v; pick = m.i; }
      }
      bestMove = pick;
      // Search the best move first at the next depth.
      moves.sort((a, b) => (b.i === pick) - (a.i === pick));
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
  }
  return bestMove;
}

// ---- helpers for tests and notation

/** A board from 8 strings of "." "B" "W" (or "x" "o"). */
export function fromText(rows) {
  const b = [];
  for (const row of rows) for (const ch of row.replace(/\s/g, "")) b.push(ch === "B" || ch === "x" ? BLACK : ch === "W" || ch === "o" ? WHITE : EMPTY);
  if (b.length !== 64) throw new Error(`board needs 64 cells, got ${b.length}`);
  return b;
}

/** "d3" style name of a square (columns a-h, rows 1-8 from the top). */
export function squareName(i) {
  return "abcdefgh"[i % 8] + String(Math.floor(i / 8) + 1);
}

// ---- a game kept across a reload of the mod (<host>.reversi.game)
// Plain JSON: the board, whose turn, the last move, the undo history and the
// level; a version, so an older or damaged shape gives a new game.

export const SAVE_VERSION = 1;
/** Undo steps kept in a save (a game has at most 60 moves). */
export const SAVE_UNDO = 64;

const isBoard = (b) => Array.isArray(b) && b.length === 64 && b.every((v) => v === EMPTY || v === BLACK || v === WHITE);
const isLast = (n) => Number.isInteger(n) && n >= -1 && n < 64;
const isMsg = (m) => typeof m === "string" && m.length <= 200;

/** A game in play as plain JSON. `s` is the view's state: { board, turn, last, history, level, msg }. */
export function saveGame(s) {
  return {
    v: SAVE_VERSION,
    board: s.board.slice(),
    turn: s.turn,
    last: s.last,
    history: s.history.slice(-SAVE_UNDO).map((h) => ({ board: h.board.slice(), last: h.last, msg: h.msg })),
    level: s.level,
    msg: s.msg,
  };
}

/**
 * The view's state from a save, or null when it is missing, of another
 * version, damaged or already over. A damaged history alone is dropped.
 */
export function restoreGame(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  if (!isBoard(raw.board) || (raw.turn !== BLACK && raw.turn !== WHITE) || !isLast(raw.last)) return null;
  if (raw.level !== "beginner" && raw.level !== "expert") return null;
  if (isOver(raw.board)) return null;
  const entry = (h) => h && typeof h === "object" && isBoard(h.board) && isLast(h.last) && isMsg(h.msg);
  const history = Array.isArray(raw.history) && raw.history.length <= SAVE_UNDO && raw.history.every(entry)
    ? raw.history.map((h) => ({ board: h.board.slice(), last: h.last, msg: h.msg }))
    : [];
  const msg = isMsg(raw.msg) ? raw.msg : raw.turn === BLACK ? "Your move." : "White is thinking...";
  return { board: raw.board.slice(), turn: raw.turn, last: raw.last, history, level: raw.level, msg };
}
