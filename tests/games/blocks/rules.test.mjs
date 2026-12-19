import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../../mods/academy-arcade/blocks-rules.js";

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const fill = (board, y, except = []) => { for (let x = 0; x < R.W; x++) if (!except.includes(x)) board[y][x] = "J"; };

test("the well is 10 by 20 and empty", () => {
  const b = R.emptyBoard();
  assert.equal(b.length, 20);
  assert.ok(b.every((r) => r.length === 10 && r.every((c) => c === null)));
});

test("seven shapes, four squares each, in every state", () => {
  assert.deepEqual(R.KINDS, ["I", "O", "T", "S", "Z", "J", "L"]);
  for (const k of R.KINDS) for (let rot = 0; rot < 4; rot++) {
    const c = R.cells({ kind: k, rot, x: 0, y: 0 });
    assert.equal(c.length, 4);
    assert.equal(new Set(c.map(String)).size, 4);
  }
});

test("pieces spawn inside the well, near the middle", () => {
  for (const k of R.KINDS) {
    const p = R.spawn(k);
    assert.equal(R.collides(R.emptyBoard(), p), false, k);
    const xs = R.cells(p).map(([x]) => x);
    assert.ok(Math.min(...xs) >= 3 && Math.max(...xs) <= 6, k);
  }
});

test("four turns the same way come back to the start", () => {
  const b = R.emptyBoard();
  for (const k of R.KINDS) for (const dir of [1, -1]) {
    let p = { ...R.spawn(k), y: 8 };
    const start = R.cells(p).map(String).sort();
    for (let i = 0; i < 4; i++) p = R.rotated(b, p, dir);
    assert.deepEqual(R.cells(p).map(String).sort(), start, `${k} ${dir}`);
  }
});

test("a turn and its reverse undo each other in open space", () => {
  const b = R.emptyBoard();
  for (const k of R.KINDS) {
    const p = { ...R.spawn(k), y: 8 };
    const back = R.rotated(b, R.rotated(b, p, 1), -1);
    assert.deepEqual(back, p, k);
  }
});

test("moves stop at the walls", () => {
  const g = R.newGame(1, seq([0]));
  for (let i = 0; i < 20; i++) R.shift(g, -1);
  assert.equal(Math.min(...R.cells(g.piece).map(([x]) => x)), 0);
  assert.equal(R.shift(g, -1), false);
  for (let i = 0; i < 20; i++) R.shift(g, 1);
  assert.equal(Math.max(...R.cells(g.piece).map(([x]) => x)), 9);
  assert.equal(R.shift(g, 1), false);
});

test("wall kicks: a vertical I against each wall turns without leaving the well", () => {
  const b = R.emptyBoard();
  for (const side of ["left", "right"]) for (const dir of [1, -1]) {
    let p = R.rotated(b, { ...R.spawn("I"), y: 6 }, 1); // vertical, column 5
    while (R.moved(b, p, side === "left" ? -1 : 1, 0)) p = R.moved(b, p, side === "left" ? -1 : 1, 0);
    const q = R.rotated(b, p, dir);
    assert.ok(q, `${side} ${dir}`);
    for (const [x, y] of R.cells(q)) assert.ok(x >= 0 && x < 10 && y < 20, `${side} ${dir} ${x},${y}`);
  }
});

test("wall kicks: T, J, L, S, Z at both walls stay inside and off blocks", () => {
  for (const k of ["T", "J", "L", "S", "Z"]) for (const side of [-1, 1]) for (const dir of [1, -1]) {
    const b = R.emptyBoard();
    let p = R.rotated(b, { ...R.spawn(k), y: 10 }, side < 0 ? 1 : -1);
    while (R.moved(b, p, side, 0)) p = R.moved(b, p, side, 0);
    const q = R.rotated(b, p, dir);
    if (q) {
      assert.equal(R.collides(b, q), false);
      for (const [x] of R.cells(q)) assert.ok(x >= 0 && x < 10);
    }
  }
});

test("a turn that would pass through blocks is refused", () => {
  const b = R.emptyBoard();
  // A vertical I in a 1-wide shaft cannot turn flat.
  for (let y = 10; y < 20; y++) fill(b, y, [4]);
  let p = R.rotated(R.emptyBoard(), { ...R.spawn("I"), x: 2, y: 14 }, 1); // column 4, rows 14..17
  assert.deepEqual(R.cells(p).map(([x]) => x), [4, 4, 4, 4]);
  assert.equal(R.collides(b, p), false);
  assert.equal(R.rotated(b, p, 1), null);
  assert.equal(R.rotated(b, p, -1), null);
});

test("kicks never put a piece in a wall or a block, all states, all columns", () => {
  const b = R.emptyBoard();
  fill(b, 19, [0, 9]);
  b[15][2] = "Z"; b[15][7] = "Z";
  let tried = 0;
  for (const k of R.KINDS) for (let rot = 0; rot < 4; rot++) for (let x = -3; x < 10; x++) for (let y = 10; y < 19; y++) {
    const p = { kind: k, rot, x, y };
    if (R.collides(b, p)) continue;
    for (const dir of [1, -1]) {
      const q = R.rotated(b, p, dir);
      tried++;
      if (q) assert.equal(R.collides(b, q), false);
    }
  }
  assert.ok(tried > 500);
});

test("the O piece turns in place", () => {
  const b = R.emptyBoard();
  const p = R.spawn("O");
  assert.deepEqual(R.cells(R.rotated(b, p, 1)).map(String).sort(), R.cells(p).map(String).sort());
});

test("collision: floor, walls, blocks; above the top is open", () => {
  const b = R.emptyBoard();
  b[19][0] = "L";
  assert.equal(R.collides(b, { kind: "O", rot: 0, x: -1, y: 18 }), true); // cell (0,19)
  assert.equal(R.collides(b, { kind: "O", rot: 0, x: 3, y: 19 }), true); // floor
  assert.equal(R.collides(b, { kind: "O", rot: 0, x: -2, y: 0 }), true); // wall
  assert.equal(R.collides(b, { kind: "O", rot: 0, x: 3, y: -1 }), false); // above
});

test("drop distance and the ghost", () => {
  const g = R.newGame(1, seq([0]));
  const d = R.dropDistance(g.board, g.piece);
  const lowest = Math.max(...R.cells(g.piece).map(([, y]) => y));
  assert.equal(d, 19 - lowest);
  assert.equal(Math.max(...R.cells(R.ghost(g)).map(([, y]) => y)), 19);
});

test("lines clear and the rows above drop", () => {
  const b = R.emptyBoard();
  fill(b, 19); fill(b, 18, [3]); fill(b, 17); b[16][5] = "T";
  const r = R.clearLines(b);
  assert.equal(r.cleared, 2);
  assert.deepEqual(r.rows, [17, 19]);
  assert.equal(r.board.length, 20);
  assert.equal(r.board[19][3], null);
  assert.equal(r.board[19][0], "J");
  assert.equal(r.board[18][5], "T");
  assert.ok(r.board[17].every((c) => c === null));
});

test("scores for 1 to 4 lines, times the level", () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => R.linePoints(n, 1)), [100, 300, 500, 800]);
  assert.equal(R.linePoints(4, 3), 2400);
  assert.equal(R.linePoints(0, 5), 0);
});

test("four lines at once with an I piece", () => {
  const g = R.newGame(1, seq([0]));
  for (let y = 16; y < 20; y++) fill(g.board, y, [0]);
  g.piece = R.rotated(g.board, { ...R.spawn("I"), y: 4 }, 1);
  while (R.shift(g, -1));
  const before = g.score;
  R.hardDrop(g);
  assert.equal(g.lines, 4);
  assert.equal(g.score - before, 800 + 2 * 12);
  assert.ok(g.board.every((r) => r.every((c) => c === null)));
});

test("levels speed up every 10 lines", () => {
  assert.equal(R.levelFor(1, 9), 1);
  assert.equal(R.levelFor(1, 10), 2);
  assert.equal(R.levelFor(5, 25), 7);
  assert.equal(R.levelFor(10, 0), 10);
  for (let l = 1; l < 20; l++) assert.ok(R.fallMs(l + 1) <= R.fallMs(l));
  assert.equal(R.fallMs(1), 1000);
  assert.ok(R.fallMs(10) < R.fallMs(5) && R.fallMs(5) < R.fallMs(1));
  assert.ok(R.fallMs(99) >= 60);
});

test("a game levels up after ten lines", () => {
  const g = R.newGame(1, seq([0]));
  for (let i = 0; i < 10; i++) {
    g.board = R.emptyBoard();
    fill(g.board, 19, [0]);
    g.piece = R.rotated(g.board, { ...R.spawn("I"), y: 4 }, 1);
    while (R.shift(g, -1));
    R.hardDrop(g);
  }
  assert.equal(g.lines, 10);
  assert.equal(g.level, 2);
});

test("the 7-bag deals each shape once per seven", () => {
  const bag = R.makeBag();
  for (let round = 0; round < 50; round++) {
    const seven = Array.from({ length: 7 }, () => bag.take());
    assert.deepEqual(seven.slice().sort(), R.KINDS.slice().sort());
  }
});

test("the bag's peek is the next take", () => {
  const bag = R.makeBag();
  for (let i = 0; i < 30; i++) { const p = bag.peek(); assert.equal(bag.take(), p); }
});

test("the next piece shown is the one that comes", () => {
  const g = R.newGame();
  for (let i = 0; i < 20 && !g.over; i++) { const n = g.next; R.hardDrop(g); if (!g.over) assert.equal(g.piece.kind, n); g.board = R.emptyBoard(); }
});

test("soft drop scores a point a row; gravity locks a resting piece", () => {
  const g = R.newGame(1, seq([0]));
  assert.equal(R.softDrop(g), "fell");
  assert.equal(g.score, 1);
  while (!R.grounded(g)) R.tick(g);
  const kind = g.piece.kind;
  assert.equal(R.tick(g), "locked");
  assert.ok(g.board[19].some((c) => c === kind));
});

test("game over when a new piece cannot enter", () => {
  const g = R.newGame(1, seq([0.5]));
  for (let y = 1; y < 20; y++) fill(g.board, y, [y % 10]);
  g.piece = { ...g.piece, y: -2 };
  const r = R.hardDrop(g);
  assert.equal(r, "over");
  assert.equal(g.over, true);
  assert.equal(R.shift(g, 1), false);
  assert.equal(R.tick(g), "over");
});

test("stacking without clears ends the game", () => {
  const g = R.newGame(1);
  let n = 0;
  while (!g.over && n < 200) { R.hardDrop(g); n++; }
  assert.equal(g.over, true);
  assert.ok(n < 100);
});
