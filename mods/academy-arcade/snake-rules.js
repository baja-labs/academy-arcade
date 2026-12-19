// Snake's rules: the board, the moves, collisions, growth and food. Pure
// JavaScript (no gpui-kit, gpui-base or herdr), so Node can test it.
//
// A game is a plain object: { cols, rows, wrap, speed, snake: [{x, y}, ...]
// (head first), dir, queue (turns not yet taken), grow (cells still to add),
// food: {x, y} | null, score, eaten, over: false | "wall" | "self" | "won" }.

export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };

/** Milliseconds per step at the start, and points per food, by speed level. */
export const SPEEDS = {
  slow: { ms: 180, points: 5 },
  normal: { ms: 120, points: 10 },
  fast: { ms: 75, points: 15 },
};

export const COLS = 24;
export const ROWS = 18;
export const START_LENGTH = 3;
/** Cells a food adds to the snake. */
export const GROW = 1;
/** Turns kept ahead of the snake, so two quick keys make a tight U-turn. */
export const QUEUE = 2;

/** A seeded random source (mulberry32): the same seed gives the same game. */
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (x, y) => `${x},${y}`;

/** A new game: the snake in the middle, heading right, and the first food. */
export function newGame(o = {}, random = Math.random) {
  const cols = o.cols ?? COLS;
  const rows = o.rows ?? ROWS;
  const length = Math.min(o.length ?? START_LENGTH, cols);
  const y = Math.floor(rows / 2);
  const x = Math.max(length - 1, Math.floor(cols / 2));
  const s = {
    cols,
    rows,
    wrap: Boolean(o.wrap),
    speed: SPEEDS[o.speed] ? o.speed : "normal",
    snake: Array.from({ length }, (_v, i) => ({ x: x - i, y })),
    dir: "right",
    queue: [],
    grow: 0,
    food: null,
    score: 0,
    eaten: 0,
    over: false,
  };
  s.food = placeFood(s, random);
  return s;
}

/** The free cells: every cell the snake does not cover. */
export function freeCells(s) {
  const taken = new Set(s.snake.map((c) => key(c.x, c.y)));
  const free = [];
  for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) if (!taken.has(key(x, y))) free.push({ x, y });
  return free;
}

/** A random free cell for the food, or null when the snake fills the board. */
export function placeFood(s, random = Math.random) {
  const free = freeCells(s);
  if (!free.length) return null;
  return free[Math.min(free.length - 1, Math.floor(random() * free.length))];
}

/**
 * Asks the snake to turn. A turn back into itself (the opposite of the last
 * direction asked for), the same direction again, or one past the queue's
 * length is ignored. Answers whether the turn was kept.
 */
export function turn(s, dir) {
  if (!DIRS[dir] || s.over) return false;
  const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  if (dir === last || dir === OPPOSITE[last]) return false;
  if (s.queue.length >= QUEUE) return false;
  s.queue.push(dir);
  return true;
}

/** Where the head goes next, before walls: { x, y, out } (out: through a wall). */
export function nextHead(s) {
  const dir = s.queue.length ? s.queue[0] : s.dir;
  const [dx, dy] = DIRS[dir];
  let x = s.snake[0].x + dx;
  let y = s.snake[0].y + dy;
  const out = x < 0 || y < 0 || x >= s.cols || y >= s.rows;
  if (out && s.wrap) {
    x = (x + s.cols) % s.cols;
    y = (y + s.rows) % s.rows;
    return { x, y, out: false };
  }
  return { x, y, out };
}

/**
 * Moves the snake one cell. Answers { event }: "move", "eat", "dead" (with
 * why: "wall" or "self"), "won" (the snake filled the board) or "over" (the
 * game had already ended).
 */
export function step(s, random = Math.random) {
  if (s.over) return { event: "over" };
  const head = nextHead(s);
  if (s.queue.length) s.dir = s.queue.shift();
  if (head.out) {
    s.over = "wall";
    return { event: "dead", why: "wall" };
  }
  const eating = Boolean(s.food) && s.food.x === head.x && s.food.y === head.y;
  if (eating) s.grow += GROW;
  // The tail moves away this step unless the snake is growing, so the head
  // may follow it into the cell it leaves.
  const keepsTail = s.grow > 0;
  const body = keepsTail ? s.snake : s.snake.slice(0, -1);
  if (body.some((c) => c.x === head.x && c.y === head.y)) {
    if (eating) s.grow -= GROW;
    s.over = "self";
    return { event: "dead", why: "self" };
  }
  s.snake.unshift({ x: head.x, y: head.y });
  if (keepsTail) s.grow--;
  else s.snake.pop();
  if (!eating) return { event: "move" };
  s.score += SPEEDS[s.speed].points;
  s.eaten++;
  s.food = placeFood(s, random);
  if (!s.food) {
    s.over = "won";
    return { event: "won" };
  }
  return { event: "eat" };
}

/** Milliseconds per step: the level's pace, a little faster per cell grown, never below 55 % of it. */
export function interval(speed, length) {
  const base = (SPEEDS[speed] ?? SPEEDS.normal).ms;
  const grown = Math.max(0, length - START_LENGTH);
  return Math.max(Math.round(base * 0.55), base - grown * 2);
}

// ---- a game kept across a reload of the mod (<host>.snake.game)
// The game object is plain data already; a save is a checked copy of it with a
// version, so an older or damaged shape gives a new game.

export const SAVE_VERSION = 1;

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const inBoard = (c, cols, rows) => c && typeof c === "object" && isInt(c.x, 0, cols - 1) && isInt(c.y, 0, rows - 1);

/** A game in play as plain JSON. */
export function saveGame(s) {
  return {
    v: SAVE_VERSION,
    cols: s.cols, rows: s.rows, wrap: s.wrap, speed: s.speed,
    snake: s.snake.map((c) => ({ x: c.x, y: c.y })),
    dir: s.dir, queue: s.queue.slice(), grow: s.grow,
    food: s.food ? { x: s.food.x, y: s.food.y } : null,
    score: s.score, eaten: s.eaten,
  };
}

/** The game from a save, or null when it is missing, of another version, damaged or impossible. */
export function restoreGame(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  const { cols, rows } = raw;
  if (!isInt(cols, 2, 200) || !isInt(rows, 2, 200) || typeof raw.wrap !== "boolean" || !SPEEDS[raw.speed]) return null;
  if (!Array.isArray(raw.snake) || !raw.snake.length || raw.snake.length > cols * rows || !raw.snake.every((c) => inBoard(c, cols, rows))) return null;
  const cells = new Set(raw.snake.map((c) => key(c.x, c.y)));
  if (cells.size !== raw.snake.length) return null;
  for (let i = 1; i < raw.snake.length; i++) {
    const a = raw.snake[i - 1], b = raw.snake[i];
    const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
    const near = (n, size) => n === 1 || (raw.wrap && n === size - 1);
    if (!((dx === 0 && near(dy, rows)) || (dy === 0 && near(dx, cols)))) return null;
  }
  if (!DIRS[raw.dir] || !Array.isArray(raw.queue) || raw.queue.length > QUEUE || !raw.queue.every((d) => DIRS[d])) return null;
  if (!isInt(raw.grow, 0, cols * rows) || !isInt(raw.score, 0, Number.MAX_SAFE_INTEGER) || !isInt(raw.eaten, 0, cols * rows)) return null;
  // A game in play always has food: none left means the board was full (won).
  if (!inBoard(raw.food, cols, rows) || cells.has(key(raw.food.x, raw.food.y))) return null;
  return {
    cols, rows, wrap: raw.wrap, speed: raw.speed,
    snake: raw.snake.map((c) => ({ x: c.x, y: c.y })),
    dir: raw.dir, queue: raw.queue.slice(), grow: raw.grow,
    food: { x: raw.food.x, y: raw.food.y },
    score: raw.score, eaten: raw.eaten, over: false,
  };
}
