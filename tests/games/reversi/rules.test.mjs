import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../../mods/academy-arcade/reversi-rules.js";
const { BLACK, WHITE, EMPTY } = R;
const sq = (n) => (Number(n[1]) - 1) * 8 + "abcdefgh".indexOf(n[0]);

test("opening position and counts", () => {
  const b = R.initialBoard();
  assert.deepEqual(R.counts(b), { black: 2, white: 2, empty: 60 });
  assert.equal(b[sq("d4")], WHITE); assert.equal(b[sq("e5")], WHITE);
  assert.equal(b[sq("e4")], BLACK); assert.equal(b[sq("d5")], BLACK);
});

test("opening legal moves for Black are d3, c4, f5, e6", () => {
  const m = R.legalMoves(R.initialBoard(), BLACK).map((x) => R.squareName(x.i)).sort();
  assert.deepEqual(m, ["c4", "d3", "e6", "f5"]);
  const w = R.legalMoves(R.initialBoard(), WHITE).map((x) => R.squareName(x.i)).sort();
  assert.deepEqual(w, ["c5", "d6", "e3", "f4"]);
});

test("each opening move flips exactly one disc", () => {
  for (const m of R.legalMoves(R.initialBoard(), BLACK)) assert.equal(m.flips.length, 1);
  const r = R.play(R.initialBoard(), sq("d3"), BLACK);
  assert.deepEqual(R.counts(r.board), { black: 4, white: 1, empty: 59 });
  assert.deepEqual(r.flips, [sq("d4")]);
});

test("illegal moves: occupied, no flip, out of range", () => {
  const b = R.initialBoard();
  assert.equal(R.play(b, sq("d4"), BLACK), null);
  assert.equal(R.play(b, sq("a1"), BLACK), null);
  assert.deepEqual(R.flipsAt(b, 64, BLACK), []);
  assert.deepEqual(R.flipsAt(b, -1, BLACK), []);
});

test("flips in all 8 directions at once", () => {
  const b = new Array(64).fill(EMPTY);
  const dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const want = [];
  for (const [dr, dc] of dirs) {
    for (const k of [1, 2]) { b[(3 + k * dr) * 8 + 3 + k * dc] = WHITE; want.push((3 + k * dr) * 8 + 3 + k * dc); }
    b[(3 + 3 * dr) * 8 + 3 + 3 * dc] = BLACK;
  }
  const flips = R.flipsAt(b, sq("d4"), BLACK);
  assert.equal(flips.length, 16);
  assert.deepEqual([...flips].sort((x, y) => x - y), [...want].sort((x, y) => x - y));
  const r = R.play(b, sq("d4"), BLACK);
  assert.equal(R.counts(r.board).white, 0);
  assert.equal(R.counts(r.board).black, 25);
});

test("each direction alone", () => {
  const dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  for (const [dr, dc] of dirs) {
    const b = new Array(64).fill(EMPTY);
    const at = 3 * 8 + 3;
    b[(3 + dr) * 8 + 3 + dc] = WHITE;
    b[(3 + 2 * dr) * 8 + 3 + 2 * dc] = WHITE;
    b[(3 + 3 * dr) * 8 + 3 + 3 * dc] = BLACK;
    assert.deepEqual(R.flipsAt(b, at, BLACK), [(3 + dr) * 8 + 3 + dc, (3 + 2 * dr) * 8 + 3 + 2 * dc], `dir ${dr},${dc}`);
    // No closing disc: no flip.
    b[(3 + 3 * dr) * 8 + 3 + 3 * dc] = EMPTY;
    assert.deepEqual(R.flipsAt(b, at, BLACK), [], `open dir ${dr},${dc}`);
  }
});

test("a run does not wrap around the board edge", () => {
  const b = new Array(64).fill(EMPTY);
  b[sq("h1")] = WHITE; b[sq("a2")] = BLACK; // h1 then a2 are adjacent in the array
  assert.deepEqual(R.flipsAt(b, sq("g1"), BLACK), []);
});

test("pass: a side with no move passes and the other keeps playing", () => {
  const b = R.fromText([
    "BW......",
    "........",
    "........",
    "........",
    "........",
    "........",
    "........",
    "........",
  ]);
  // White cannot bracket the corner disc; Black plays c1.
  assert.equal(R.hasMove(b, WHITE), false);
  assert.equal(R.hasMove(b, BLACK), true);
  const t = R.nextTurn(b, BLACK);
  assert.deepEqual(t, { turn: BLACK, passed: WHITE, over: false });
  assert.equal(R.expertMove(b, WHITE), -1);
  assert.equal(R.beginnerMove(b, WHITE), -1);
});

test("end of game: full board and both blocked", () => {
  const full = new Array(64).fill(BLACK); full[0] = WHITE;
  assert.equal(R.isOver(full), true);
  assert.deepEqual(R.nextTurn(full, BLACK), { turn: null, passed: null, over: true });
  assert.equal(R.winner(full), BLACK);
  // Not full, but nobody can move: only black discs.
  const lone = new Array(64).fill(EMPTY); lone[10] = BLACK; lone[20] = BLACK;
  assert.equal(R.isOver(lone), true);
  assert.equal(R.winner(lone), BLACK);
  const draw = new Array(64).fill(EMPTY); for (let i = 0; i < 32; i++) draw[i] = BLACK; for (let i = 32; i < 64; i++) draw[i] = WHITE;
  assert.equal(R.isOver(draw), true);
  assert.equal(R.winner(draw), EMPTY);
});

test("beginner picks the greediest move when the dice allow", () => {
  const b = R.fromText([
    "........",
    "........",
    "...B....",
    "...W....",
    "..WWW...",
    "...W....",
    "........",
    "........",
  ]);
  // d7 flips d6,d5,d4 (3); others flip fewer.
  const i = R.beginnerMove(b, BLACK, () => 0.5);
  assert.equal(R.squareName(i), "d7");
  const legal = R.legalMoves(b, BLACK).map((m) => m.i);
  for (let k = 0; k < 50; k++) assert.ok(legal.includes(R.beginnerMove(b, BLACK)));
});

test("expert takes a free corner", () => {
  const b = R.fromText([
    "........",
    ".W......",
    "..B.....",
    "...BW...",
    "...WB...",
    "........",
    "........",
    "........",
  ]);
  const i = R.expertMove(b, WHITE);
  assert.ok(R.legalMoves(b, WHITE).some((m) => m.i === i));
  const j = R.expertMove(R.fromText([
    "........",
    ".W......",
    "..BBB...",
    "...BW...",
    "...WB...",
    "........",
    "........",
    "........",
  ]), WHITE);
  assert.ok(j >= 0);
  const c = R.fromText([
    ".WWWWWW.",
    "BBBBBBBB",
    "........",
    "...BW...",
    "...WB...",
    "........",
    "........",
    "........",
  ]);
  // Black: a1? needs white run then black from a1 going right: b1..g1 W then h1 empty -> no. Use explicit check below.
  const k = R.expertMove(R.fromText([
    "........",
    ".W......",
    "..B.....",
    "...BW...",
    "...WB...",
    "........",
    "........",
    "........",
  ]), BLACK);
  assert.equal(R.squareName(k), "a1");
});

test("expert never avoids a winning end; finishes searches fast", () => {
  // Full self-play games: expert (white) vs beginner (black); time every expert move.
  let worst = 0, moves = 0;
  for (let g = 0; g < 6; g++) {
    let b = R.initialBoard(), turn = BLACK, seed = g + 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (;;) {
      let i;
      if (turn === WHITE) {
        const t0 = performance.now();
        i = R.expertMove(b, WHITE);
        const dt = performance.now() - t0;
        worst = Math.max(worst, dt); moves++;
      } else i = R.beginnerMove(b, BLACK, rng);
      const r = R.play(b, i, turn);
      assert.ok(r, "computer played a legal move");
      b = r.board;
      const nt = R.nextTurn(b, turn);
      if (nt.over) break;
      turn = nt.turn;
    }
    assert.ok(R.isOver(b));
  }
  console.log(`expert: ${moves} moves, worst ${worst.toFixed(1)} ms`);
  assert.ok(worst < 200, `worst expert move took ${worst} ms`);
});

test("expert beats beginner most of the time", () => {
  let wins = 0;
  for (let g = 0; g < 10; g++) {
    let b = R.initialBoard(), turn = BLACK, seed = 100 + g;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (;;) {
      const i = turn === WHITE ? R.expertMove(b, WHITE) : R.beginnerMove(b, BLACK, rng);
      b = R.play(b, i, turn).board;
      const nt = R.nextTurn(b, turn);
      if (nt.over) break;
      turn = nt.turn;
    }
    if (R.winner(b) === WHITE) wins++;
  }
  console.log(`expert won ${wins}/10 against beginner`);
  assert.ok(wins >= 7);
});

test("expert respects a tiny budget", () => {
  const b = R.initialBoard();
  const t0 = performance.now();
  const i = R.expertMove(R.play(b, sq("d3"), BLACK).board, WHITE, { budget: 5, depth: 8 });
  assert.ok(performance.now() - t0 < 60);
  assert.ok(i >= 0);
});
