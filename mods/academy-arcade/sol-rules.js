// Solitaire (Klondike) rules for Academy Arcade: pure functions, no drawing, so
// Node can test them. A card is 0..51: suit = floor(c / 13) (0, 1 red; 2, 3
// black), rank = c % 13 + 1. A game `g` is plain data:
//   { stock: [c], waste: [c], tab: [[{ c, up }] x7], home: [[c] x4],
//     score, draw: 1 | 3, scoring: "standard" | "vegas" | "none", passes }
// A place is { type: "tab" | "waste" | "home", i, n } (n: the index of the
// first card picked up).

export const rank = (c) => (c % 13) + 1;
export const suit = (c) => Math.floor(c / 13);
export const red = (c) => suit(c) < 2;
export const copy = (x) => JSON.parse(JSON.stringify(x));

export const VEGAS_ANTE = 52;
export const VEGAS_CARD = 5;

/** A shuffled deck (Fisher-Yates); rng() gives [0, 1). */
export function shuffle(rng = Math.random) {
  const cards = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** Deals a new game from `cards` (a shuffled deck, which it does not change). */
export function newGame(opts = {}, cards = shuffle()) {
  const deck = cards.slice();
  const draw = opts.draw === 1 ? 1 : 3;
  const scoring = ["standard", "vegas", "none"].includes(opts.scoring) ? opts.scoring : "standard";
  const g = { stock: [], waste: [], tab: [], home: [[], [], [], []], score: scoring === "vegas" ? -VEGAS_ANTE : 0, draw, scoring, passes: 1 };
  for (let i = 0; i < 7; i++) g.tab.push(deck.splice(0, i + 1).map((c, j) => ({ c, up: j === i })));
  g.stock = deck;
  return g;
}

/** How many passes through the stock the game allows (Vegas only limits it). */
export function passLimit(g) {
  if (g.scoring !== "vegas") return Infinity;
  return g.draw === 3 ? 3 : 1;
}

export function canRedeal(g) {
  return g.passes < passLimit(g);
}

export function addScore(g, points) {
  if (g.scoring === "none") return;
  g.score += points;
  if (g.scoring === "standard" && g.score < 0) g.score = 0;
}

export function pile(g, loc) {
  return loc.type === "tab" ? g.tab[loc.i] : loc.type === "home" ? g.home[loc.i] : g.waste;
}

export function cardsAt(g, loc) {
  return pile(g, loc).slice(loc.n).map((c) => (typeof c === "number" ? c : c.c));
}

/** Can the cards from `loc` on be picked up as one? */
export function validPick(g, loc) {
  const p = pile(g, loc);
  if (!p || loc.n < 0 || loc.n >= p.length) return false;
  if (loc.type !== "tab") return loc.n === p.length - 1;
  if (!p[loc.n].up) return false;
  for (let j = loc.n + 1; j < p.length; j++)
    if (!p[j].up || red(p[j].c) === red(p[j - 1].c) || rank(p[j].c) + 1 !== rank(p[j - 1].c)) return false;
  return true;
}

/** May the cards picked at `from` go onto pile `to` ({ type, i })? */
export function canMove(g, from, to) {
  if (!from || !to || !validPick(g, from)) return false;
  if (from.type === to.type && (from.i === to.i || to.type === "home")) return false;
  const cards = cardsAt(g, from), c = cards[0], dest = pile(g, to), last = dest[dest.length - 1];
  if (to.type === "home") return cards.length === 1 && rank(c) === dest.length + 1 && (last === undefined || suit(last) === suit(c));
  if (to.type === "tab") return !last ? rank(c) === 13 : last.up && red(last.c) !== red(c) && rank(last.c) === rank(c) + 1;
  return false;
}

/** The points a move earns under the game's scoring. */
export function movePoints(g, from, to) {
  if (g.scoring === "vegas") return to.type === "home" ? VEGAS_CARD : from.type === "home" ? -VEGAS_CARD : 0;
  if (g.scoring !== "standard") return 0;
  if (to.type === "home") return from.type === "home" ? 0 : 10;
  if (from.type === "home") return -15;
  if (from.type === "waste") return 5;
  return 0;
}

/** Moves the cards if the rules allow it; true when it did. */
export function move(g, from, to) {
  if (!canMove(g, from, to)) return false;
  const cards = cardsAt(g, from);
  pile(g, from).splice(from.n);
  pile(g, to).push(...(to.type === "tab" ? cards.map((c) => ({ c, up: true })) : cards));
  addScore(g, movePoints(g, from, to));
  return true;
}

/** Turns over the face-down top card of column i; true when it did. */
export function flip(g, i) {
  const p = g.tab[i], top = p?.[p.length - 1];
  if (!top || top.up) return false;
  top.up = true;
  if (g.scoring === "standard") addScore(g, 5);
  return true;
}

/**
 * A click on the stock: deals `draw` cards to the waste ("draw"), or turns
 * the waste back over ("redeal"), or nothing (false: empty, or out of passes).
 * Standard scoring costs 100 a pass after the first (Draw One) or 20 a pass
 * after the third (Draw Three).
 */
export function drawStock(g) {
  if (g.stock.length) {
    for (let i = 0; i < g.draw && g.stock.length; i++) g.waste.push(g.stock.pop());
    return "draw";
  }
  if (!g.waste.length || !canRedeal(g)) return false;
  g.stock = g.waste.reverse();
  g.waste = [];
  g.passes++;
  if (g.scoring === "standard") {
    const free = g.draw === 1 ? 1 : 3;
    if (g.passes > free) addScore(g, g.draw === 1 ? -100 : -20);
  }
  return "redeal";
}

/** The clock's cost: two points every ten seconds of a timed Standard game. */
export function tick(g, seconds, timed = true) {
  if (timed && g.scoring === "standard" && seconds > 0 && seconds % 10 === 0) addScore(g, -2);
}

/** The bonus for a timed Standard win: 700000 / seconds, after 30 seconds. */
export function timeBonus(seconds) {
  return seconds > 30 ? Math.floor(700000 / seconds) : 0;
}

export function won(g) {
  return g.home.every((p) => p.length === 13);
}

/** Every card face up, stock and waste empty: the rest plays itself. */
export function canAutoFinish(g) {
  return !won(g) && !g.stock.length && !g.waste.length && g.tab.every((p) => p.every((x) => x.up));
}

/** The foundation the top card at `loc` may go to, or -1. */
export function homeFor(g, loc) {
  const p = pile(g, loc);
  if (!p?.length || loc.type === "home") return -1;
  const l = { ...loc, n: p.length - 1 };
  for (let i = 0; i < 4; i++) if (canMove(g, l, { type: "home", i })) return i;
  return -1;
}

/** Every top card that can go home now: [{ from, to }]. */
export function homeMoves(g) {
  const out = [];
  const tops = [{ type: "waste", i: 0, n: g.waste.length - 1 }, ...g.tab.map((p, i) => ({ type: "tab", i, n: p.length - 1 }))];
  for (const from of tops) {
    if (from.n < 0) continue;
    const i = homeFor(g, from);
    if (i >= 0) out.push({ from, to: { type: "home", i } });
  }
  return out;
}

/** The next card to play home while finishing: the lowest rank first. */
export function autoStep(g) {
  const moves = homeMoves(g);
  if (!moves.length) return null;
  moves.sort((a, b) => rank(cardsAt(g, a.from)[0]) - rank(cardsAt(g, b.from)[0]));
  return moves[0];
}

/** Plays every card that can go home (again and again); the number moved. */
export function sendAllHome(g) {
  let n = 0;
  for (;;) {
    const m = homeMoves(g)[0];
    if (!m) return n;
    move(g, m.from, m.to);
    n++;
  }
}

/**
 * One legal, useful move, for the Hint: { flip: i }, { from, to }, { stock: true }
 * or null (nothing left to try). In order: a face-down top card to turn over;
 * a card home; a column run that uncovers a face-down card (or frees a column
 * for a waiting King); the waste's card to a column; the stock.
 */
export function hint(g) {
  if (won(g)) return null;
  for (let i = 0; i < 7; i++) {
    const p = g.tab[i];
    if (p.length && !p[p.length - 1].up) return { flip: i };
  }
  const home = homeMoves(g);
  if (home.length) return home[0];
  const runs = [];
  for (let i = 0; i < 7; i++) {
    const p = g.tab[i], n = p.findIndex((x) => x.up);
    if (n < 0) continue;
    for (let j = 0; j < 7; j++) {
      const to = { type: "tab", i: j };
      if (!canMove(g, { type: "tab", i, n }, to)) continue;
      // A King already at the bottom of its column gains nothing by moving.
      if (n === 0 && !g.tab[j].length) continue;
      runs.push({ from: { type: "tab", i, n }, to, uncovers: n > 0 });
    }
  }
  const best = runs.find((r) => r.uncovers) ?? runs.find((r) => g.tab[r.to.i].length);
  if (best) return { from: best.from, to: best.to };
  if (g.waste.length) {
    const from = { type: "waste", i: 0, n: g.waste.length - 1 };
    for (let j = 0; j < 7; j++) if (canMove(g, from, { type: "tab", i: j })) return { from, to: { type: "tab", i: j } };
  }
  if (g.stock.length || (g.waste.length && canRedeal(g))) return { stock: true };
  return null;
}

// ---- statistics: { played, won, streak, bestStreak, bestTime, bestVegas }

export function emptyStats() {
  return { played: 0, won: 0, streak: 0, bestStreak: 0, bestTime: null, bestVegas: null };
}

/** A game was begun (its first move). */
export function statPlayed(stats) {
  const s = { ...emptyStats(), ...(stats ?? {}) };
  s.played++;
  return s;
}

/** A game ended: won or not, its seconds (timed games only) and Vegas money. */
export function statEnd(stats, r) {
  const s = { ...emptyStats(), ...(stats ?? {}) };
  if (r.won) {
    s.won++;
    s.streak++;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    if (r.timed && r.seconds > 0 && (s.bestTime === null || r.seconds < s.bestTime)) s.bestTime = r.seconds;
  } else s.streak = 0;
  if (typeof r.vegas === "number" && (s.bestVegas === null || r.vegas > s.bestVegas)) s.bestVegas = r.vegas;
  return s;
}

/** "$12" or "-$52". */
export function money(n) {
  return n < 0 ? `-$${-n}` : `$${n}`;
}

// ---- a game kept across a reload of the mod (<host>.sol.game)
// Plain JSON. A game is packed small for the undo stack: a column card is its
// number face up, or -(number + 1) face down. A version, so an older or
// damaged shape gives a new deal.

export const SAVE_VERSION = 1;
/** Undo steps kept in a save. */
export const SAVE_UNDO = 200;

const isCard = (c) => Number.isInteger(c) && c >= 0 && c < 52;
const isInt = (n) => Number.isInteger(n) && Math.abs(n) <= 1e9;

/** A game, packed: { s, w, t, h, sc, d, m, p }. */
export function pack(g) {
  return { s: g.stock.slice(), w: g.waste.slice(), t: g.tab.map((p) => p.map((x) => (x.up ? x.c : -x.c - 1))), h: g.home.map((p) => p.slice()), sc: g.score, d: g.draw, m: g.scoring, p: g.passes };
}

/** A packed game back as a game, or null when it is not a whole, legal Klondike position. */
export function unpack(p) {
  if (!p || typeof p !== "object") return null;
  if (!Array.isArray(p.s) || !p.s.every(isCard) || !Array.isArray(p.w) || !p.w.every(isCard)) return null;
  if (!Array.isArray(p.t) || p.t.length !== 7 || !p.t.every((col) => Array.isArray(col) && col.every((v) => Number.isInteger(v) && v >= -52 && v < 52))) return null;
  if (!Array.isArray(p.h) || p.h.length !== 4 || !p.h.every((pile) => Array.isArray(pile) && pile.length <= 13 && pile.every(isCard))) return null;
  if (p.d !== 1 && p.d !== 3) return null;
  if (!["standard", "vegas", "none"].includes(p.m) || !isInt(p.sc) || !Number.isInteger(p.p) || p.p < 1 || p.p > 1e6) return null;
  const g = { stock: p.s.slice(), waste: p.w.slice(), tab: p.t.map((col) => col.map((v) => (v >= 0 ? { c: v, up: true } : { c: -v - 1, up: false }))), home: p.h.map((pile) => pile.slice()), score: p.sc, draw: p.d, scoring: p.m, passes: p.p };
  // Every card exactly once.
  const all = [...g.stock, ...g.waste, ...g.tab.flat().map((x) => x.c), ...g.home.flat()];
  if (all.length !== 52 || new Set(all).size !== 52) return null;
  // Each foundation one suit, Ace up.
  if (!g.home.every((pile) => pile.every((c, i) => rank(c) === i + 1 && suit(c) === suit(pile[0])))) return null;
  // In a column, face-down cards only under face-up ones (a face-down top card waits to be turned).
  if (!g.tab.every((col) => col.every((x, i) => x.up || !col.slice(0, i).some((y) => y.up)))) return null;
  return g;
}

/** The game in play as plain JSON. `s` is the view's state: { g, hist, seconds, base, counted, running }. */
export function saveGame(s) {
  return {
    v: SAVE_VERSION,
    game: pack(s.g),
    hist: s.hist.slice(-SAVE_UNDO).map(pack),
    seconds: s.seconds,
    base: s.base,
    counted: Boolean(s.counted),
    running: Boolean(s.running),
  };
}

/**
 * The view's state from a save, or null when it is missing, of another
 * version, damaged or already won. A damaged undo stack alone is dropped.
 */
export function restoreGame(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== SAVE_VERSION) return null;
  const g = unpack(raw.game);
  if (!g || won(g)) return null;
  if (!Number.isInteger(raw.seconds) || raw.seconds < 0 || !isInt(raw.base)) return null;
  let hist = [];
  if (Array.isArray(raw.hist) && raw.hist.length <= SAVE_UNDO) {
    const back = raw.hist.map(unpack);
    if (back.every((h) => h && h.draw === g.draw && h.scoring === g.scoring)) hist = back;
  }
  return { g, hist, seconds: raw.seconds, base: raw.base, counted: raw.counted === true, running: raw.running === true };
}
