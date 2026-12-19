// Sudoku's rules: the generator, the solver, conflicts and the win check.
// Pure JavaScript (no gpui-kit, gpui-base or herdr), so Node can test it.
// A grid is an array of 81 numbers, row by row; 0 is an empty cell.

export const LEVELS = {
  easy: { title: "Easy", givens: 38, singles: true },
  medium: { title: "Medium", givens: 30, singles: false },
  hard: { title: "Hard", givens: 24, singles: false },
};

const ALL = 0x1ff; // the nine digits as bits 0..8

export const row = (i) => Math.floor(i / 9);
export const col = (i) => i % 9;
export const box = (i) => Math.floor(row(i) / 3) * 3 + Math.floor(col(i) / 3);

/** The 20 cells that share a row, column or box with cell i. */
export const PEERS = Array.from({ length: 81 }, (_v, i) => {
  const out = [];
  for (let j = 0; j < 81; j++) if (j !== i && (row(j) === row(i) || col(j) === col(i) || box(j) === box(i))) out.push(j);
  return out;
});

/** The 27 units (9 rows, 9 columns, 9 boxes), each a list of 9 cells. */
export const UNITS = [
  ...Array.from({ length: 9 }, (_v, r) => Array.from({ length: 9 }, (_w, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_v, c) => Array.from({ length: 9 }, (_w, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_v, b) => Array.from({ length: 9 }, (_w, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))),
];

const bitCount = (m) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };

/** The digits (bitmask) cell i may still take in grid g. */
export function candidateMask(g, i) {
  if (g[i]) return 0;
  let used = 0;
  for (const j of PEERS[i]) if (g[j]) used |= 1 << (g[j] - 1);
  return ALL & ~used;
}

/** The digits cell i may still take, as a list. */
export function candidates(g, i) {
  const m = candidateMask(g, i), out = [];
  for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) out.push(d);
  return out;
}

function shuffle(a, rng) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Counts the grid's solutions up to `limit` (backtracking on the cell with the
 * fewest candidates). With `out`, the first solution found is written there.
 * With `rng`, digits are tried in a random order (used to fill a new grid).
 */
export function countSolutions(grid, limit = 2, out = null, rng = null) {
  const g = grid.slice();
  if (conflicts(g).size) return 0;
  let found = 0;
  const step = () => {
    let best = -1, bestMask = 0, bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = candidateMask(g, i), n = bitCount(m);
      if (n === 0) return false;
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n === 1) break; }
    }
    if (best < 0) {
      found++;
      if (out && found === 1) for (let i = 0; i < 81; i++) out[i] = g[i];
      return found >= limit;
    }
    const digits = [];
    for (let d = 1; d <= 9; d++) if (bestMask & (1 << (d - 1))) digits.push(d);
    if (rng) shuffle(digits, rng);
    for (const d of digits) {
      g[best] = d;
      if (step()) return true;
    }
    g[best] = 0;
    return false;
  };
  step();
  return found;
}

/** One solution of the grid, or null. */
export function solve(grid) {
  const out = new Array(81).fill(0);
  return countSolutions(grid, 1, out) ? out : null;
}

/**
 * Solves by singles alone (a cell with one candidate, or a digit with one
 * place in a unit). Returns the grid it reached; full means an Easy puzzle.
 */
export function solveBySingles(grid) {
  const g = grid.slice();
  for (let moved = true; moved;) {
    moved = false;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = candidateMask(g, i);
      if (m === 0) return g;
      if (bitCount(m) === 1) { g[i] = Math.log2(m) + 1; moved = true; }
    }
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << (d - 1);
        if (unit.some((i) => g[i] === d)) continue;
        const spots = unit.filter((i) => candidateMask(g, i) & bit);
        if (spots.length === 1) { g[spots[0]] = d; moved = true; }
      }
    }
  }
  return g;
}

const full = (g) => g.every((v) => v !== 0);

/**
 * A new puzzle with exactly one solution. Cells are taken away in a random
 * order while the puzzle keeps one solution (and, for Easy, stays solvable by
 * singles), until the level's number of givens or no cell can go.
 * Returns { level, puzzle, solution, givens }.
 */
export function generate(level = "medium", rng = Math.random) {
  const spec = LEVELS[level] ?? LEVELS.medium;
  const solution = new Array(81).fill(0);
  countSolutions(new Array(81).fill(0), 1, solution, rng);
  const puzzle = solution.slice();
  let givens = 81;
  for (const i of shuffle(Array.from({ length: 81 }, (_v, k) => k), rng)) {
    if (givens <= spec.givens) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    const ok = spec.singles ? full(solveBySingles(puzzle)) : countSolutions(puzzle, 2) === 1;
    if (ok) givens--;
    else puzzle[i] = keep;
  }
  return { level: LEVELS[level] ? level : "medium", puzzle, solution, givens };
}

/** The cells whose digit appears twice in a row, column or box. */
export function conflicts(g) {
  const bad = new Set();
  for (const unit of UNITS) {
    const seen = new Map();
    for (const i of unit) {
      const v = g[i];
      if (!v) continue;
      if (seen.has(v)) { bad.add(i); bad.add(seen.get(v)); }
      else seen.set(v, i);
    }
  }
  return bad;
}

/** A full grid with no conflicts: the puzzle is solved. */
export function isSolved(g) {
  return g.length === 81 && g.every((v) => v >= 1 && v <= 9) && conflicts(g).size === 0;
}

/**
 * The cell a hint fills: the selected one if it is empty or wrong, else the
 * first wrong cell, else a random empty one; -1 when nothing is left.
 */
export function hintCell(g, solution, selected = -1, locked = [], rng = Math.random) {
  const open = (i) => !locked[i] && g[i] !== solution[i];
  if (selected >= 0 && open(selected)) return selected;
  const wrong = g.findIndex((v, i) => v && open(i));
  if (wrong >= 0) return wrong;
  const empty = [];
  for (let i = 0; i < 81; i++) if (open(i)) empty.push(i);
  return empty.length ? empty[Math.floor(rng() * empty.length)] : -1;
}

/** Moves a selection by arrow key, wrapping at the edges. */
export function moveSelection(i, key) {
  const r = row(i), c = col(i);
  if (key === "left") return r * 9 + (c + 8) % 9;
  if (key === "right") return r * 9 + (c + 1) % 9;
  if (key === "up") return ((r + 8) % 9) * 9 + c;
  if (key === "down") return ((r + 1) % 9) * 9 + c;
  return i;
}

/** 75 -> "1:15". */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

// ---- a game kept across a reload of the mod (<host>.sudoku.game)
// Plain JSON: grids as 81-digit strings, pencil marks as 81 bitmasks (0..511),
// hinted cells as an 81-character "0"/"1" string; a version, so an older shape
// gives a new game.

export const SAVE_VERSION = 1;
/** Undo steps kept in a save. */
export const SAVE_UNDO = 200;

const digits = (g) => g.join("");
const flags = (a) => a.map((b) => (b ? "1" : "0")).join("");
const isGrid = (s) => typeof s === "string" && /^[0-9]{81}$/.test(s);
const isFlags = (s) => typeof s === "string" && /^[01]{81}$/.test(s);
const isNotes = (a) => Array.isArray(a) && a.length === 81 && a.every((m) => Number.isInteger(m) && m >= 0 && m <= ALL);
const isCount = (n) => Number.isInteger(n) && n >= 0;
const isSel = (n) => Number.isInteger(n) && n >= -1 && n < 81;
const grid = (s) => Array.from(s, Number);

/** The game in play as plain JSON. `s` is the view's state: { level, solution, given, values, notes, hinted, history, sel, seconds, hints }. */
export function saveGame(s) {
  const puzzle = s.values.map((v, i) => (s.given[i] ? v : 0));
  return {
    v: SAVE_VERSION,
    level: s.level,
    puzzle: digits(puzzle),
    solution: digits(s.solution),
    values: digits(s.values),
    notes: s.notes.slice(),
    hinted: flags(s.hinted),
    history: s.history.slice(-SAVE_UNDO).map((h) => ({ values: digits(h.values), notes: h.notes.slice(), hinted: flags(h.hinted), sel: h.sel })),
    sel: s.sel,
    seconds: s.seconds,
    hints: s.hints,
  };
}

/**
 * The view's state from a save, or null when the save is missing, of another
 * version, damaged, inconsistent or already solved (then a new game starts).
 * A damaged undo stack alone is dropped; the board is kept.
 */
export function restoreGame(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  if (!LEVELS[raw.level] || !isGrid(raw.puzzle) || !isGrid(raw.solution) || !isGrid(raw.values)) return null;
  if (!isNotes(raw.notes) || !isFlags(raw.hinted) || !isSel(raw.sel) || !isCount(raw.seconds) || !isCount(raw.hints)) return null;
  const puzzle = grid(raw.puzzle), solution = grid(raw.solution), values = grid(raw.values);
  if (!isSolved(solution) || isSolved(values)) return null;
  const given = puzzle.map(Boolean);
  const hinted = Array.from(raw.hinted, (c) => c === "1");
  for (let i = 0; i < 81; i++) {
    if (given[i] && (puzzle[i] !== solution[i] || values[i] !== puzzle[i])) return null;
    if (hinted[i] && (given[i] || values[i] !== solution[i])) return null;
  }
  const keepsGivens = (s) => given.every((g, i) => !g || Number(s[i]) === puzzle[i]);
  const entry = (h) => h && typeof h === "object" && isGrid(h.values) && keepsGivens(h.values) && isNotes(h.notes) && isFlags(h.hinted) && isSel(h.sel);
  const history = Array.isArray(raw.history) && raw.history.length <= SAVE_UNDO && raw.history.every(entry)
    ? raw.history.map((h) => ({ values: grid(h.values), notes: h.notes.slice(), hinted: Array.from(h.hinted, (c) => c === "1"), sel: h.sel }))
    : [];
  return { level: raw.level, solution, given, values, notes: raw.notes.slice(), hinted, history, sel: raw.sel, seconds: raw.seconds, hints: raw.hints };
}
