// The save, check and restore functions of the five games' rules.
import { test } from "node:test";
import assert from "node:assert/strict";
const M = "../../mods/academy-arcade/";
const Su = await import(M + "sudoku-rules.js");
const Sn = await import(M + "snake-rules.js");
const B = await import(M + "blocks-rules.js");
const Rv = await import(M + "reversi-rules.js");
const So = await import(M + "sol-rules.js");

const json = (x) => JSON.parse(JSON.stringify(x));
const CORRUPT = [undefined, null, 0, "x", [], {}, { v: 1 }, { v: "1" }];

// ---- Sudoku

function sudokuState() {
  const g = Su.generate("easy", Sn.seeded(7));
  const s = { level: "easy", solution: g.solution, given: g.puzzle.map(Boolean), values: g.puzzle.slice(), notes: new Array(81).fill(0), hinted: new Array(81).fill(false), history: [], sel: 0, seconds: 0, hints: 0 };
  const empty = s.values.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  // A right digit, a wrong one, a pencil mark, a hint.
  s.history.push({ values: s.values.slice(), notes: s.notes.slice(), hinted: s.hinted.slice(), sel: 0 });
  s.values[empty[0]] = g.solution[empty[0]];
  s.history.push({ values: s.values.slice(), notes: s.notes.slice(), hinted: s.hinted.slice(), sel: empty[0] });
  s.values[empty[1]] = (g.solution[empty[1]] % 9) + 1;
  s.notes[empty[2]] = 0b101;
  s.values[empty[3]] = g.solution[empty[3]]; s.hinted[empty[3]] = true; s.hints = 1;
  s.sel = empty[2]; s.seconds = 125;
  return s;
}

test("sudoku: a game round-trips through JSON", () => {
  const s = sudokuState();
  const back = Su.restoreGame(json(Su.saveGame(s)));
  assert.deepEqual(back, s);
});

test("sudoku: the undo stack is capped at 200 in a save", () => {
  const s = sudokuState();
  const h = s.history[0];
  s.history = Array.from({ length: 450 }, (_v, k) => ({ ...h, sel: k % 81 }));
  const saved = Su.saveGame(s);
  assert.equal(saved.history.length, Su.SAVE_UNDO);
  assert.equal(Su.restoreGame(json(saved)).history.length, 200);
  assert.equal(Su.restoreGame(json(saved)).history[199].sel, 449 % 81);
});

test("sudoku: corrupt saves give null (a new game)", () => {
  for (const c of CORRUPT) assert.equal(Su.restoreGame(c), null);
  const good = json(Su.saveGame(sudokuState()));
  const bad = (f) => { const x = json(good); f(x); return Su.restoreGame(x); };
  assert.equal(bad((x) => { x.level = "impossible"; }), null);
  assert.equal(bad((x) => { x.values = x.values.slice(1); }), null);
  assert.equal(bad((x) => { x.notes[3] = 600; }), null);
  assert.equal(bad((x) => { x.seconds = -1; }), null);
  assert.equal(bad((x) => { x.sel = 81; }), null);
  // A given that differs from the puzzle, or a puzzle that differs from the solution.
  const gi = good.puzzle.search(/[1-9]/);
  assert.equal(bad((x) => { x.values = x.values.slice(0, gi) + ((Number(x.values[gi]) % 9) + 1) + x.values.slice(gi + 1); }), null);
  assert.equal(bad((x) => { x.solution = x.solution.slice(0, gi) + ((Number(x.solution[gi]) % 9) + 1) + x.solution.slice(gi + 1); }), null);
  // A solved board is not a game in progress.
  assert.equal(bad((x) => { x.values = x.solution; }), null);
});

test("sudoku: a damaged undo stack alone is dropped, the board kept", () => {
  const good = json(Su.saveGame(sudokuState()));
  good.history[0].values = "nope";
  const back = Su.restoreGame(good);
  assert.ok(back);
  assert.deepEqual(back.history, []);
  assert.equal(back.seconds, 125);
});

test("sudoku: an old shape (no version, or arrays of the first build) gives null", () => {
  const s = sudokuState();
  assert.equal(Su.restoreGame({ ...json(Su.saveGame(s)), v: undefined }), null);
  assert.equal(Su.restoreGame({ ...json(Su.saveGame(s)), v: 0 }), null);
  assert.equal(Su.restoreGame(json(s)), null);
});

// ---- Snake

function snakeGame() {
  const g = Sn.newGame({ speed: "fast", wrap: true }, Sn.seeded(3));
  const rnd = Sn.seeded(4);
  // Straight right through the wrapped edge, growing, then down two rows.
  for (let k = 0; k < 16; k++) {
    if (k === 14) Sn.turn(g, "down");
    const head = Sn.nextHead(g);
    g.food = { x: head.x, y: head.y }; // feed it every step so it grows
    Sn.step(g, rnd);
  }
  Sn.turn(g, "up");
  return g;
}

test("snake: a game round-trips through JSON", () => {
  const g = snakeGame();
  assert.equal(g.over, false);
  assert.ok(g.snake.length > 15 && g.snake.some((c) => c.x === 0) && g.snake.some((c) => c.x === 23));
  const back = Sn.restoreGame(json(Sn.saveGame(g)));
  assert.deepEqual(back, g);
  // It plays on the same way.
  const r1 = Sn.step(g, Sn.seeded(9)), r2 = Sn.step(back, Sn.seeded(9));
  assert.deepEqual(r1, r2); assert.deepEqual(back, g);
});

test("snake: corrupt saves give null (a new game)", () => {
  for (const c of CORRUPT) assert.equal(Sn.restoreGame(c), null);
  const good = json(Sn.saveGame(snakeGame()));
  const bad = (f) => { const x = json(good); f(x); return Sn.restoreGame(x); };
  assert.equal(bad((x) => { x.speed = "ludicrous"; }), null);
  assert.equal(bad((x) => { x.snake[2] = { x: 999, y: 0 }; }), null);
  assert.equal(bad((x) => { x.snake[3] = { ...x.snake[1] }; }), null);
  assert.equal(bad((x) => { x.snake.splice(2, 1); }), null);
  assert.equal(bad((x) => { x.food = { ...x.snake[0] }; }), null);
  assert.equal(bad((x) => { x.food = null; }), null);
  assert.equal(bad((x) => { x.queue = ["up", "up", "up"]; }), null);
  assert.equal(bad((x) => { x.dir = "sideways"; }), null);
  assert.equal(bad((x) => { x.score = -5; }), null);
});

test("snake: an old shape (no version) gives null", () => {
  const g = snakeGame();
  assert.equal(Sn.restoreGame(json(g)), null);
  assert.equal(Sn.restoreGame({ ...json(Sn.saveGame(g)), v: 2 }), null);
});

// ---- Blockfall

function blocksGame() {
  const g = B.newGame(5, Sn.seeded(11));
  for (let k = 0; k < 9; k++) { B.shift(g, (k % 3) - 1); B.turn(g, 1); B.hardDrop(g); }
  B.shift(g, -1); B.tick(g); B.tick(g);
  return g;
}
const playOn = (g) => { const out = []; for (let k = 0; k < 12; k++) { B.hardDrop(g); out.push(g.piece.kind, g.next, g.score); } return out; };

test("blockfall: a game round-trips through JSON, bag included", () => {
  const g = blocksGame();
  assert.equal(g.over, false);
  const back = B.restoreGame(json(B.saveGame(g)), Sn.seeded(1));
  assert.deepEqual(back.board, g.board);
  assert.deepEqual(back.piece, g.piece);
  assert.equal(back.next, g.next);
  assert.deepEqual(back.bag.items(), g.bag.items());
  for (const k of ["score", "lines", "start", "level", "last", "over"]) assert.equal(back[k], g[k], k);
  // The bag's queue comes back, so the next pieces are the same ones.
  const queued = g.bag.items().length;
  assert.deepEqual(playOn(back).slice(0, 3 * (queued - 1)), playOn(g).slice(0, 3 * (queued - 1)));
});

test("blockfall: corrupt saves give null (a new game)", () => {
  for (const c of CORRUPT) assert.equal(B.restoreGame(c), null);
  const good = json(B.saveGame(blocksGame()));
  const bad = (f) => { const x = json(good); f(x); return B.restoreGame(x); };
  assert.equal(bad((x) => { x.board.pop(); }), null);
  assert.equal(bad((x) => { x.board[19][0] = "Q"; }), null);
  assert.equal(bad((x) => { x.piece.kind = "Q"; }), null);
  assert.equal(bad((x) => { x.piece.x = -5; }), null);
  assert.equal(bad((x) => { x.board[x.piece.y + 1] = Array(10).fill("I"); x.board[x.piece.y + 2] = Array(10).fill("I"); }), null);
  assert.equal(bad((x) => { x.next = x.bag[1] === x.bag[0] ? "Q" : x.bag[1]; }), null);
  assert.equal(bad((x) => { x.level = x.level + 3; }), null);
  assert.equal(bad((x) => { x.start = 0; }), null);
});

test("blockfall: an old shape (no version, a bag object) gives null", () => {
  const g = blocksGame();
  assert.equal(B.restoreGame(json(g)), null);
  assert.equal(B.restoreGame({ ...json(B.saveGame(g)), v: undefined }), null);
});

test("blockfall: makeBag still deals bags of seven, and goes on from a queue", () => {
  const bag = B.makeBag(Sn.seeded(5));
  const first = Array.from({ length: 14 }, () => bag.take());
  assert.deepEqual(first.slice(0, 7).sort(), [...B.KINDS].sort());
  assert.deepEqual(first.slice(7).sort(), [...B.KINDS].sort());
  const on = B.makeBag(Sn.seeded(5), ["T", "O"]);
  assert.equal(on.take(), "T"); assert.equal(on.take(), "O");
});

// ---- Reversi

function reversiState() {
  let board = Rv.initialBoard(), turn = Rv.BLACK, last = -1;
  const history = [];
  for (let k = 0; k < 10; k++) {
    const i = Rv.beginnerMove(board, turn, Sn.seeded(k + 1));
    if (turn === Rv.BLACK) history.push({ board, last, msg: `msg ${k}` });
    board = Rv.play(board, i, turn).board; last = i;
    turn = Rv.nextTurn(board, turn).turn;
  }
  return { board, turn, last, history, level: "beginner", msg: "Your move." };
}

test("reversi: a game round-trips through JSON", () => {
  const s = reversiState();
  assert.deepEqual(Rv.restoreGame(json(Rv.saveGame(s))), s);
});

test("reversi: corrupt saves give null (a new game)", () => {
  for (const c of CORRUPT) assert.equal(Rv.restoreGame(c), null);
  const good = json(Rv.saveGame(reversiState()));
  const bad = (f) => { const x = json(good); f(x); return Rv.restoreGame(x); };
  assert.equal(bad((x) => { x.board[5] = 7; }), null);
  assert.equal(bad((x) => { x.board = x.board.slice(1); }), null);
  assert.equal(bad((x) => { x.turn = null; }), null);
  assert.equal(bad((x) => { x.level = "grandmaster"; }), null);
  assert.equal(bad((x) => { x.last = 64; }), null);
  // A finished board is not a game in progress.
  assert.equal(bad((x) => { x.board = new Array(64).fill(Rv.BLACK); }), null);
  // A damaged history alone is dropped.
  const h = bad((x) => { x.history[0].board = "?"; });
  assert.ok(h); assert.deepEqual(h.history, []);
});

test("reversi: an old shape (no version) gives null", () => {
  const s = reversiState();
  assert.equal(Rv.restoreGame(json(s)), null);
});

// ---- Solitaire

function solState() {
  const g = So.newGame({ draw: 3, scoring: "vegas" }, So.shuffle(Sn.seeded(21)));
  const hist = [];
  for (let k = 0; k < 40; k++) {
    const h = So.hint(g);
    if (!h) break;
    hist.push(So.copy(g));
    if (h.stock) So.drawStock(g);
    else if (h.flip !== undefined) So.flip(g, h.flip);
    else So.move(g, h.from, h.to);
  }
  return { g, hist, seconds: 77, base: -104, counted: true, running: true };
}

test("solitaire: a deal round-trips through JSON (stock, waste, tableau, foundations, passes, score)", () => {
  const s = solState();
  assert.ok(s.hist.length > 5);
  assert.ok(s.g.waste.length && s.g.tab.some((p) => p.some((x) => !x.up)));
  const back = So.restoreGame(json(So.saveGame(s)));
  assert.deepEqual(back, s);
});

test("solitaire: pack and unpack are each other's inverse", () => {
  const { g } = solState();
  assert.deepEqual(So.unpack(json(So.pack(g))), g);
});

test("solitaire: the undo stack is capped at 200 in a save", () => {
  const s = solState();
  s.hist = Array.from({ length: 500 }, () => So.copy(s.hist[0]));
  const saved = json(So.saveGame(s));
  assert.equal(saved.hist.length, So.SAVE_UNDO);
  assert.equal(So.restoreGame(saved).hist.length, 200);
});

test("solitaire: corrupt saves give null (a new deal)", () => {
  for (const c of CORRUPT) assert.equal(So.restoreGame(c), null);
  const good = json(So.saveGame(solState()));
  const bad = (f) => { const x = json(good); f(x); return So.restoreGame(x); };
  assert.equal(bad((x) => { x.game.s.push(x.game.s[0]); }), null); // a card twice
  assert.equal(bad((x) => { x.game.s.pop(); }), null); // 51 cards
  assert.equal(bad((x) => { x.game.t.pop(); }), null);
  assert.equal(bad((x) => { x.game.d = 2; }), null);
  assert.equal(bad((x) => { x.game.m = "casino"; }), null);
  assert.equal(bad((x) => { x.game.p = 0; }), null);
  assert.equal(bad((x) => { x.seconds = -3; }), null);
  // A face-down card above a face-up one.
  assert.equal(bad((x) => { const col = x.game.t.find((c) => c.length > 1 && c[c.length - 1] >= 0); col[col.length - 1] = -col[col.length - 1] - 1; col[0] = col[0] < 0 ? -col[0] - 1 : col[0]; }), null);
  // A foundation out of order.
  assert.equal(bad((x) => { x.game.h[0] = [5]; const i = x.game.s.indexOf(5); if (i >= 0) x.game.s.splice(i, 1); else x.game.w.splice(x.game.w.indexOf(5), 1); }), null);
  // A won deal is not a game in progress.
  const won = { g: { stock: [], waste: [], tab: Array.from({ length: 7 }, () => []), home: Array.from({ length: 4 }, (_v, s) => Array.from({ length: 13 }, (_w, r) => s * 13 + r)), score: 0, draw: 3, scoring: "standard", passes: 1 }, hist: [], seconds: 1, base: 0, counted: true, running: false };
  assert.equal(So.restoreGame(json(So.saveGame(won))), null);
  // A damaged undo stack alone is dropped.
  const h = bad((x) => { x.hist[0].s = [99]; });
  assert.ok(h); assert.deepEqual(h.hist, []);
});

test("solitaire: an old shape (no version, an unpacked game) gives null", () => {
  const s = solState();
  assert.equal(So.restoreGame(json(s)), null);
  assert.equal(So.restoreGame({ v: 1, game: json(s.g), hist: [], seconds: 0, base: 0 }), null);
});

test("the saves are small enough to write once a second", () => {
  const su = sudokuState(); su.history = Array.from({ length: 500 }, () => su.history[0]);
  const so = solState(); so.hist = Array.from({ length: 500 }, () => So.copy(so.hist[0]));
  const sizes = { sudoku: JSON.stringify(Su.saveGame(su)).length, sol: JSON.stringify(So.saveGame(so)).length };
  console.log("full-undo save sizes (bytes):", sizes);
  assert.ok(sizes.sudoku < 100_000 && sizes.sol < 100_000);
});
