// Blockfall's rules: the well, the seven pieces, rotation with wall kicks,
// collision, line clears, scoring, levels and the 7-bag. Pure: no gpui-kit,
// gpui-base or herdr, so Node can test it.

export const W = 10;
export const H = 20;
export const KINDS = ["I", "O", "T", "S", "Z", "J", "L"];

// Each piece's four rotation states, as [x, y] cells in its box (y down).
// State 0 is the spawn state; 1 is a quarter turn clockwise from it.
const BOX = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

// Wall kicks: the offsets tried in order for a turn from state a to state b,
// as [dx, dy] with y down. Every offset is checked for collision, so a kick
// never puts a piece inside a wall, the floor or another block.
const KICKS = {
  "0>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "1>0": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "1>2": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "2>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "2>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "3>2": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "3>0": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "0>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};
const KICKS_I = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

/** Points for 1, 2, 3 and 4 lines at once, times the level. */
export const LINE_POINTS = [0, 100, 300, 500, 800];

// ---- the well

/** An empty well: H rows of W cells, each null or a piece kind. */
export function emptyBoard() {
  return Array.from({ length: H }, () => Array(W).fill(null));
}

/** A piece: { kind, rot, x, y } with (x, y) the top-left of its box. */
export function spawn(kind) {
  return { kind, rot: 0, x: 3, y: 0 };
}

/** The well cells [x, y] a piece covers. */
export function cells(p) {
  return BOX[p.kind][p.rot].map(([cx, cy]) => [p.x + cx, p.y + cy]);
}

/** The cells of a kind in its spawn state, for the preview. */
export function shape(kind) {
  return BOX[kind][0];
}

/** Whether a piece overlaps a wall, the floor or a block (above the top is open). */
export function collides(board, p) {
  for (const [x, y] of cells(p)) {
    if (x < 0 || x >= W || y >= H) return true;
    if (y >= 0 && board[y][x]) return true;
  }
  return false;
}

/** The piece moved by (dx, dy), or null if it would collide. */
export function moved(board, p, dx, dy) {
  const q = { ...p, x: p.x + dx, y: p.y + dy };
  return collides(board, q) ? null : q;
}

/** The piece turned clockwise (dir 1) or counter-clockwise (dir -1) with kicks, or null. */
export function rotated(board, p, dir) {
  const to = (p.rot + (dir > 0 ? 1 : 3)) % 4;
  if (p.kind === "O") return { ...p, rot: to };
  const tests = (p.kind === "I" ? KICKS_I : KICKS)[`${p.rot}>${to}`];
  for (const [dx, dy] of tests) {
    const q = { ...p, rot: to, x: p.x + dx, y: p.y + dy };
    if (!collides(board, q)) return q;
  }
  return null;
}

/** How far a piece can fall straight down. */
export function dropDistance(board, p) {
  let d = 0;
  while (!collides(board, { ...p, y: p.y + d + 1 })) d++;
  return d;
}

/** A new well with the piece written into it (cells above the top are lost). */
export function lock(board, p) {
  const b = board.map((row) => row.slice());
  for (const [x, y] of cells(p)) if (y >= 0 && y < H && x >= 0 && x < W) b[y][x] = p.kind;
  return b;
}

/** The full rows taken out and the rest dropped: { board, cleared, rows }. */
export function clearLines(board) {
  const rows = [];
  const kept = [];
  board.forEach((row, y) => (row.every(Boolean) ? rows.push(y) : kept.push(row.slice())));
  while (kept.length < H) kept.unshift(Array(W).fill(null));
  return { board: kept, cleared: rows.length, rows };
}

// ---- scoring and speed

/** Points for clearing n lines at a level. */
export function linePoints(n, level) {
  return (LINE_POINTS[Math.max(0, Math.min(4, n))] ?? 0) * level;
}

/** The level after a number of lines, from a start level: one up every 10 lines. */
export function levelFor(start, lines) {
  return start + Math.floor(lines / 10);
}

/** Milliseconds per row of fall at a level: faster every level, never under 60. */
export function fallMs(level) {
  return Math.max(60, Math.round(1000 * Math.pow(0.85, level - 1)));
}

// ---- the 7-bag

/** One bag: the seven kinds in a random order (rand gives [0, 1)). */
export function shuffledBag(rand = Math.random) {
  const bag = KINDS.slice();
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

/**
 * A queue of kinds drawn from fresh bags of seven: { take(), peek(), items() }.
 * `start` is a queue to go on from (a kept game's); items() is a copy of the
 * queue, for a save.
 */
export function makeBag(rand = Math.random, start = []) {
  let queue = start.slice();
  const fill = () => { while (queue.length < 7) queue = queue.concat(shuffledBag(rand)); };
  return {
    take() { fill(); return queue.shift(); },
    peek() { fill(); return queue[0]; },
    items() { return queue.slice(); },
  };
}

// ---- a game

/** A new game from a start level (1 to 15). */
export function newGame(start = 1, rand = Math.random) {
  const bag = makeBag(rand);
  const g = { board: emptyBoard(), bag, piece: null, next: null, score: 0, lines: 0, start, level: start, over: false, last: 0 };
  g.piece = spawn(bag.take());
  g.next = bag.peek();
  return g;
}

/** Brings the next piece in; the game is over when it cannot enter. */
function enter(g) {
  g.piece = spawn(g.bag.take());
  g.next = g.bag.peek();
  if (collides(g.board, g.piece)) {
    g.over = true;
    return false;
  }
  return true;
}

/** Locks the current piece, clears lines, scores and brings the next: the lines cleared. */
export function settle(g) {
  if (g.over) return 0;
  const { board, cleared } = clearLines(lock(g.board, g.piece));
  g.board = board;
  g.last = cleared;
  if (cleared) {
    g.score += linePoints(cleared, g.level);
    g.lines += cleared;
    g.level = levelFor(g.start, g.lines);
  }
  enter(g);
  return cleared;
}

/** Left (-1) or right (1): whether it moved. */
export function shift(g, dx) {
  if (g.over) return false;
  const q = moved(g.board, g.piece, dx, 0);
  if (q) g.piece = q;
  return Boolean(q);
}

/** Clockwise (1) or counter-clockwise (-1): whether it turned. */
export function turn(g, dir) {
  if (g.over) return false;
  const q = rotated(g.board, g.piece, dir);
  if (q) g.piece = q;
  return Boolean(q);
}

/** Whether the piece rests on something. */
export function grounded(g) {
  return !g.over && !moved(g.board, g.piece, 0, 1);
}

/** Gravity: one row down, or the piece locks. Returns "fell", "locked" or "over". */
export function tick(g) {
  if (g.over) return "over";
  const q = moved(g.board, g.piece, 0, 1);
  if (q) { g.piece = q; return "fell"; }
  settle(g);
  return g.over ? "over" : "locked";
}

/** Soft drop: one row down for a point, or the piece locks. */
export function softDrop(g) {
  if (g.over) return "over";
  const q = moved(g.board, g.piece, 0, 1);
  if (q) { g.piece = q; g.score += 1; return "fell"; }
  settle(g);
  return g.over ? "over" : "locked";
}

/** Hard drop: straight to the bottom for 2 points a row, then locks. */
export function hardDrop(g) {
  if (g.over) return "over";
  const d = dropDistance(g.board, g.piece);
  g.piece = { ...g.piece, y: g.piece.y + d };
  g.score += 2 * d;
  settle(g);
  return g.over ? "over" : "locked";
}

/** Where the piece would land (the ghost). */
export function ghost(g) {
  return { ...g.piece, y: g.piece.y + dropDistance(g.board, g.piece) };
}

// ---- a game kept across a reload of the mod (<host>.blocks.game)
// Plain JSON: the well, the piece, the next kind, the bag's queue and the
// score; a version, so an older or damaged shape gives a new game.

export const SAVE_VERSION = 1;

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const isKind = (k) => KINDS.includes(k);

/** A game in play as plain JSON. */
export function saveGame(g) {
  return {
    v: SAVE_VERSION,
    board: g.board.map((row) => row.slice()),
    piece: { kind: g.piece.kind, rot: g.piece.rot, x: g.piece.x, y: g.piece.y },
    next: g.next,
    bag: g.bag.items(),
    score: g.score, lines: g.lines, start: g.start, level: g.level, last: g.last,
  };
}

/** The game from a save, or null when it is missing, of another version, damaged or impossible. */
export function restoreGame(raw, rand = Math.random) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  const b = raw.board;
  if (!Array.isArray(b) || b.length !== H || !b.every((row) => Array.isArray(row) && row.length === W && row.every((k) => k === null || isKind(k)))) return null;
  const p = raw.piece;
  if (!p || typeof p !== "object" || !isKind(p.kind) || !isInt(p.rot, 0, 3) || !isInt(p.x, -3, W) || !isInt(p.y, -3, H)) return null;
  const piece = { kind: p.kind, rot: p.rot, x: p.x, y: p.y };
  if (collides(b, piece)) return null;
  if (!isKind(raw.next) || !Array.isArray(raw.bag) || raw.bag.length > 14 || !raw.bag.every(isKind)) return null;
  if (raw.bag.length && raw.bag[0] !== raw.next) return null;
  if (!isInt(raw.score, 0, Number.MAX_SAFE_INTEGER) || !isInt(raw.lines, 0, 1e6) || !isInt(raw.start, 1, 15) || !isInt(raw.last, 0, 4)) return null;
  if (raw.level !== levelFor(raw.start, raw.lines)) return null;
  const bag = makeBag(rand, raw.bag.length ? raw.bag : [raw.next]);
  return { board: b.map((row) => row.slice()), bag, piece, next: bag.peek(), score: raw.score, lines: raw.lines, start: raw.start, level: raw.level, over: false, last: raw.last };
}
