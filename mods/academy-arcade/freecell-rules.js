// FreeCell's rules, pure: the deal, the moves, the supermove limit, the safe
// moves home and the statistics. No gpui or herdr here, so Node can test it.
//
// A card is a number 0..51 as Solitaire draws it: suit = floor(c / 13)
// (0 and 1 red, 2 and 3 black), rank = c % 13 + 1 (1 ace .. 13 king).
// A game: { cols: [8 arrays, bottom card last], cells: [4 x card|null],
//           home: [4 arrays, each one suit from the ace up], moves }.
// A place: { type: "col", i, n } (n: the first card taken), { type: "cell", i },
//          { type: "home", i }.

export const MAX_GAME = 1000000;
export const rank = (c) => (c % 13) + 1;
export const suit = (c) => Math.floor(c / 13);
export const red = (c) => suit(c) < 2;

/** A small seeded generator of our own (mulberry32): the same seed, the same numbers. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function validGame(n) {
  return Number.isInteger(n) && n >= 1 && n <= MAX_GAME;
}

/** A random game number from 1 to 1,000,000. */
export function randomGame(random = Math.random) {
  return 1 + Math.floor(random() * MAX_GAME);
}

/** Game number n: 52 cards shuffled by its own seed and dealt left to right into eight columns. */
export function deal(n) {
  if (!validGame(n)) throw new Error(`no game ${n}`);
  const next = rng(n * 2654435761 + 12345);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const cols = Array.from({ length: 8 }, () => []);
  deck.forEach((c, i) => cols[i % 8].push(c));
  return { cols, cells: [null, null, null, null], home: [[], [], [], []], moves: 0 };
}

export function clone(g) {
  return { cols: g.cols.map((c) => c.slice()), cells: g.cells.slice(), home: g.home.map((h) => h.slice()), moves: g.moves };
}

/** b can lie on a: one rank lower, the other colour. */
export function stacks(a, b) {
  return red(a) !== red(b) && rank(a) === rank(b) + 1;
}

/** Cards in order down a column, each on the one before. */
export function isRun(cards) {
  for (let i = 1; i < cards.length; i++) if (!stacks(cards[i - 1], cards[i])) return false;
  return true;
}

/** Where the run at the bottom of column i starts. */
export function runStart(g, i) {
  const col = g.cols[i];
  let n = col.length - 1;
  while (n > 0 && stacks(col[n - 1], col[n])) n--;
  return Math.max(0, n);
}

export const freeCells = (g) => g.cells.filter((c) => c === null).length;
export const emptyCols = (g) => g.cols.filter((c) => !c.length).length;

/** The supermove limit: (free cells + 1) x 2^(empty columns), the column moved into not counted. */
export function maxMove(g, intoEmpty = false) {
  const empties = emptyCols(g) - (intoEmpty ? 1 : 0);
  return (freeCells(g) + 1) * 2 ** Math.max(0, empties);
}

/** The highest rank home for suit s (0: none). */
export function homeRank(g, s) {
  for (const h of g.home) if (h.length && suit(h[0]) === s) return h.length;
  return 0;
}

/** The home pile card c can go on, or -1. */
export function homeFor(g, c) {
  for (let i = 0; i < 4; i++) {
    const h = g.home[i];
    if (h.length && suit(h[0]) === suit(c)) return rank(c) === h.length + 1 ? i : -1;
  }
  if (rank(c) !== 1) return -1;
  return g.home.findIndex((h) => !h.length);
}

/** The cards a place would give up. */
export function taken(g, from) {
  if (!from) return [];
  if (from.type === "col") {
    const col = g.cols[from.i];
    if (!col || from.n < 0 || from.n >= col.length) return [];
    return col.slice(from.n);
  }
  if (from.type === "cell") return g.cells[from.i] === null || g.cells[from.i] === undefined ? [] : [g.cells[from.i]];
  return [];
}

/**
 * Whether from -> to is legal: { ok: true } or { ok: false, reason }.
 * Cards never leave home (as in the classic game).
 */
export function check(g, from, to) {
  const cards = taken(g, from);
  if (!cards.length) return { ok: false, reason: "Nothing to move." };
  if (!isRun(cards)) return { ok: false, reason: "Those cards are not in order." };
  if (!to || (to.type === from.type && to.i === from.i)) return { ok: false, reason: "" };
  const c = cards[0];
  if (to.type === "cell") {
    if (cards.length !== 1) return { ok: false, reason: "A free cell holds one card." };
    if (g.cells[to.i] !== null) return { ok: false, reason: "That free cell is taken." };
    return { ok: true };
  }
  if (to.type === "home") {
    if (cards.length !== 1) return { ok: false, reason: "Cards go home one at a time." };
    const h = g.home[to.i];
    const fits = h.length ? suit(h[0]) === suit(c) && rank(c) === h.length + 1 : rank(c) === 1;
    if (fits) return { ok: true };
    return { ok: false, reason: !h.length ? "Start an empty home pile with an Ace." :
      suit(h[0]) !== suit(c) ? "Use the home pile for that suit." : "Home piles go up one rank at a time." };
  }
  if (to.type === "col") {
    const col = g.cols[to.i];
    if (col.length && !stacks(col[col.length - 1], c)) {
      const top = col[col.length - 1];
      return { ok: false, reason: red(top) === red(c) ? "Alternate colors. Put red on black or black on red." :
        "Count down one rank. For example, put a 7 on an 8." };
    }
    const limit = maxMove(g, !col.length);
    if (cards.length > limit)
      return { ok: false, code: "capacity", limit, reason: `${cards.length} selected. Limit ${limit}. ` +
        (col.length ? "Free a cell or clear a column." : "The empty target can't help.") };
    return { ok: true };
  }
  return { ok: false, reason: "" };
}

/** Moves without checking; returns a new game. */
function apply(g, from, to) {
  const next = clone(g);
  const cards = taken(next, from);
  if (from.type === "col") next.cols[from.i].splice(from.n);
  else next.cells[from.i] = null;
  if (to.type === "cell") next.cells[to.i] = cards[0];
  else if (to.type === "home") next.home[to.i].push(cards[0]);
  else next.cols[to.i].push(...cards);
  next.moves++;
  return next;
}

/** A legal move: { ok: true, game } with the new game, or { ok: false, reason }. */
export function move(g, from, to) {
  const r = check(g, from, to);
  return r.ok ? { ok: true, game: apply(g, from, to) } : r;
}

/** Double-click: home if it can go, else the first free cell. */
export function sendAway(g, from) {
  const cards = taken(g, from);
  if (cards.length !== 1 && from?.type === "col") return sendAway(g, { ...from, n: g.cols[from.i].length - 1 });
  if (cards.length !== 1) return { ok: false, reason: "" };
  const h = homeFor(g, cards[0]);
  if (h >= 0) return move(g, from, { type: "home", i: h });
  if (from.type === "cell") return { ok: false, reason: "" };
  const cell = g.cells.indexOf(null);
  if (cell < 0) return { ok: false, reason: "There is no free cell." };
  return move(g, from, { type: "cell", i: cell });
}

/**
 * A card is safe to send home when no card still out could need it: aces and
 * twos always; otherwise both suits of the other colour are home up to one rank below.
 */
export function safeHome(g, c) {
  if (homeFor(g, c) < 0) return false;
  const r = rank(c);
  if (r <= 2) return true;
  const others = red(c) ? [2, 3] : [0, 1];
  return others.every((s) => homeRank(g, s) >= r - 1);
}

/** The next safe move home from a free cell or the bottom of a column, or null. */
export function nextSafe(g) {
  for (let i = 0; i < 4; i++) {
    const c = g.cells[i];
    if (c !== null && safeHome(g, c)) return { from: { type: "cell", i }, to: { type: "home", i: homeFor(g, c) } };
  }
  for (let i = 0; i < 8; i++) {
    const col = g.cols[i];
    if (!col.length) continue;
    const c = col[col.length - 1];
    if (safeHome(g, c)) return { from: { type: "col", i, n: col.length - 1 }, to: { type: "home", i: homeFor(g, c) } };
  }
  return null;
}

/** Every safe move home, one after the other: the new game and how many went. */
export function autoHome(g) {
  let game = g, count = 0, step;
  while ((step = nextSafe(game))) { game = apply(game, step.from, step.to); count++; }
  return { game, count };
}

export function won(g) {
  return g.home.every((h) => h.length === 13);
}

export function cardsLeft(g) {
  return 52 - g.home.reduce((n, h) => n + h.length, 0);
}

/** Find a useful next step, not a solution. Prefer progress toward home.
 * In particular, moving a run from one ten to another just to reveal a
 * second ten does not improve the position. */
export function hint(g) {
  let best = null;
  const offer = (from, to, score, uncover = null) => {
    if (score > (best?.score ?? 0) && check(g, from, to).ok)
      best = { from, to, score, uncover };
  };
  const cell = g.cells.indexOf(null);
  const inspect = (from, c) => {
    const home = homeFor(g, c);
    if (home >= 0) offer(from, { type: "home", i: home }, safeHome(g, c) ? 100 : 25);
    const col = from.type === "col" ? g.cols[from.i] : null;
    const above = col?.[from.n - 1];
    const opens = above != null && safeHome(g, above);
    const breaksRun = above != null && stacks(above, c);
    const twoDeep = col && from.n >= 2 && safeHome(g, col[from.n - 2]);
    for (let i = 0; i < 8; i++) {
      const dest = g.cols[i], top = dest[dest.length - 1];
      if (dest.length && !stacks(top, c)) continue;
      if (!dest.length && (!col || from.n === 0)) continue;
      if (breaksRun && !opens && !(twoDeep && freeCells(g))) continue;
      offer(from, { type: "col", i }, opens ? 95 : twoDeep && freeCells(g) ? 82 :
        !col ? 70 : !from.n ? 65 : dest.length ? 50 : 30, opens ? above : null);
    }
    if (cell >= 0 && col && from.n === col.length - 1 && (!breaksRun || opens)) {
      const access = twoDeep && freeCells(g) >= 2;
      offer(from, { type: "cell", i: cell }, opens ? 90 : access ? 80 : from.n ? 15 : 10,
        opens ? above : access ? col[from.n - 2] : null);
    }
  };
  g.cells.forEach((c, i) => { if (c !== null) inspect({ type: "cell", i }, c); });
  g.cols.forEach((col, i) => {
    for (let n = runStart(g, i); n < col.length; n++) inspect({ type: "col", i, n }, col[n]);
  });
  return best;
}

export function hasMoves(g) {
  if (freeCells(g) && g.cols.some(c => c.length)) return true;
  for (const c of g.cells) {
    if (c !== null && (homeFor(g, c) >= 0 || g.cols.some(d => !d.length || stacks(d[d.length - 1], c)))) return true;
  }
  return g.cols.some((col, i) => {
    if (!col.length) return false;
    if (homeFor(g, col[col.length - 1]) >= 0) return true;
    for (let n = runStart(g, i); n < col.length; n++) {
      if (g.cols.some((_, j) => check(g, {type: "col", i, n}, {type: "col", i: j}).ok)) return true;
    }
    return false;
  });
}

// ---- statistics: { won, lost, streak (current: + wins, - losses), bestWin, bestLoss }

export function freshStats() {
  return { won: 0, lost: 0, streak: 0, bestWin: 0, bestLoss: 0 };
}

/** The statistics after a game ends: result "won" or "lost". */
export function record(stats, result) {
  const s = { ...freshStats(), ...(stats ?? {}) };
  if (result === "won") {
    s.won++;
    s.streak = s.streak > 0 ? s.streak + 1 : 1;
    s.bestWin = Math.max(s.bestWin, s.streak);
  } else {
    s.lost++;
    s.streak = s.streak < 0 ? s.streak - 1 : -1;
    s.bestLoss = Math.max(s.bestLoss, -s.streak);
  }
  return s;
}

export function statsText(stats) {
  const s = { ...freshStats(), ...(stats ?? {}) };
  const total = s.won + s.lost;
  const pct = total ? Math.round((s.won / total) * 100) : 0;
  const cur = s.streak === 0 ? "none" : `${Math.abs(s.streak)} ${s.streak > 0 ? (s.streak === 1 ? "win" : "wins") : s.streak === -1 ? "loss" : "losses"}`;
  return `Won: ${s.won}\nLost: ${s.lost}\nWon ${pct}% of ${total} games\n\nCurrent streak: ${cur}\nLongest winning streak: ${s.bestWin}\nLongest losing streak: ${s.bestLoss}`;
}

// Older Academy deals predate the version field. Check the whole deck and
// every undo step before allowing a saved deal to replace the current one.
function validPosition(g) {
  const size = (arr, n) => Array.isArray(arr) && arr.length === n;
  if (!g || !Number.isSafeInteger(g.moves) || g.moves < 0 ||
      !size(g.cols, 8) || !size(g.cells, 4) || !size(g.home, 4)) return false;
  const seen = new Set();
  function take(c) {
    if (!Number.isInteger(c) || c < 0 || c > 51 || seen.has(c)) return false;
    seen.add(c);
    return true;
  }
  for (const pile of g.cols) if (!Array.isArray(pile) || !pile.every(take)) return false;
  for (const c of g.cells) if (c !== null && !take(c)) return false;
  for (const pile of g.home) {
    if (!Array.isArray(pile) || !pile.every((c, i) =>
      take(c) && rank(c) === i + 1 && suit(c) === suit(pile[0]))) return false;
  }
  return seen.size === 52;
}

export function restoreGame(raw) {
  if (!raw || (raw.v !== undefined && raw.v !== 1) || !validGame(raw.n) ||
      !validPosition(raw.g) || raw.won !== won(raw.g) ||
      ![null, "won", "lost"].includes(raw.counted) ||
      !Array.isArray(raw.history) || raw.history.length > 400 ||
      !raw.history.every(validPosition)) return null;
  return { n: raw.n, g: raw.g, history: raw.history.slice(), won: raw.won, counted: raw.counted };
}

// A short, legal practice line. Rebuild from the step number so no practice
// cards, undo history or results ever enter the player's saved deal.
// [source column, length, target (negative for free cells), title, task]
const LESSON = [
  [1, 1, -1, "Free cells hold one card each.", "Park the 6 of clubs in Free 1."],
  [1, 1, -2, "Uncover an Ace to start a home pile.", "Move the 6 of spades to Free 2."],
  [4, 3, 1, "The Ace went home. Now move a run.", "Click the red 6 in column 4, then the black 7."],
  [6, 1, 4, "Build down in alternating colors.", "Move the red 4 in column 6 onto the black 5."],
  [1, 4, 8, "Four cards, but only two free cells.", "Try the black 7 on the red 8 in column 8."],
  [6, 1, -3, "Make space by clearing column 6.", "Move the King of clubs to Free 3."],
  [6, 1, 5, "An empty column doubles your limit.", "Move the black 9 to the red 10 in column 5."],
  [1, 4, 8, "Now you have room for four cards.", "Move the black 7 and its run to the red 8."],
];
export const lessonCount = LESSON.length;

function lessonMove(g, [column, count, destination]) {
  const i = column - 1;
  return {
    from: { type: "col", i, n: g.cols[i].length - count },
    to: destination < 0 ? { type: "cell", i: -destination - 1 } : { type: "col", i: destination - 1 },
  };
}

export function practice(step) {
  if (!Number.isInteger(step) || step < 0 || step > lessonCount) return null;
  let g = deal(363503);
  const setup = [[2, 1, 5], [5, 2, 4], [6, 2, 3]];
  for (const action of [...setup, ...LESSON.slice(0, step)]) {
    const { from, to } = lessonMove(g, action);
    const result = move(g, from, to);
    if (result.ok) g = autoHome(result.game).game;
    else if (action !== LESSON[4] || result.code !== "capacity") return null;
  }
  const task = LESSON[step];
  if (!task) return { g, step, title: "You moved all four cards!", text: "Finish to return to your own deal." };
  const { from, to } = lessonMove(g, task);
  return { g, step, from, to, blocked: !check(g, from, to).ok, title: task[3], text: task[4] };
}

// A descending run cannot contain more than thirteen ranks, even if the
// available space could carry more. The receiving column can't help move it.
export function capacity(g) {
  const onto = Math.min(13, maxMove(g));
  const empty = emptyCols(g) ? Math.min(13, maxMove(g, true)) : null;
  return { onto, empty };
}
