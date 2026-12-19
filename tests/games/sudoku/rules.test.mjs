import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../../mods/academy-arcade/sudoku-rules.js";

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// A known puzzle with one solution.
const P = "530070000600195000098000060800060003400803001700020006060000280000419005000080079".split("").map(Number);
const S = "534678912672195348198342567859761423426853791713924856961537284287419635345286179".split("").map(Number);

test("solver solves a known puzzle", () => {
  assert.deepEqual(R.solve(P), S);
  assert.equal(R.countSolutions(P, 2), 1);
});

test("an empty grid has many solutions; a conflicting grid none", () => {
  assert.equal(R.countSolutions(new Array(81).fill(0), 2), 2);
  const bad = P.slice(); bad[2] = 5; // two 5s in row 0
  assert.equal(R.countSolutions(bad, 2), 0);
  assert.equal(R.solve(bad), null);
});

test("removing givens can make a puzzle ambiguous", () => {
  const loose = S.slice();
  // Two rows' 4 cells forming a deadly rectangle: 0,1 and 9? use a swap check
  for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) loose[i] = 0;
  assert.ok(R.countSolutions(loose, 2) >= 1);
  assert.equal(R.countSolutions(new Array(81).fill(0).map((_v, i) => (i < 9 ? S[i] : 0)), 2), 2);
});

for (const level of ["easy", "medium", "hard"]) {
  test(`generated ${level} puzzles have exactly one solution`, () => {
    for (let n = 0; n < 12; n++) {
      const g = R.generate(level, seeded(1000 * n + level.length));
      assert.equal(g.level, level);
      assert.equal(g.puzzle.length, 81);
      assert.ok(R.isSolved(g.solution), "solution is a valid full grid");
      g.puzzle.forEach((v, i) => { if (v) assert.equal(v, g.solution[i]); });
      assert.equal(g.givens, g.puzzle.filter(Boolean).length);
      assert.equal(R.countSolutions(g.puzzle, 2), 1, "exactly one solution");
      assert.deepEqual(R.solve(g.puzzle), g.solution);
      assert.ok(g.givens >= R.LEVELS[level].givens, "not below the level's givens");
      if (level === "easy") assert.ok(R.isSolved(R.solveBySingles(g.puzzle)), "easy is solvable by singles");
    }
  });
}

test("levels get harder: fewer givens on average", () => {
  const avg = (level) => { let t = 0; for (let n = 0; n < 8; n++) t += R.generate(level, seeded(77 + n)).givens; return t / 8; };
  const e = avg("easy"), m = avg("medium"), h = avg("hard");
  assert.ok(e > m && m > h, `easy ${e} > medium ${m} > hard ${h}`);
  assert.ok(e <= 40 && m <= 32 && h <= 28, `givens ${e} ${m} ${h}`);
});

test("Math.random generation works and an unknown level falls back to medium", () => {
  const g = R.generate("nonsense");
  assert.equal(g.level, "medium");
  assert.equal(R.countSolutions(g.puzzle, 2), 1);
});

test("conflict check finds a repeat in a row, a column and a box", () => {
  const g = new Array(81).fill(0);
  assert.equal(R.conflicts(g).size, 0);
  g[0] = 5; g[8] = 5; // row
  assert.deepEqual([...R.conflicts(g)].sort((a, b) => a - b), [0, 8]);
  const c = new Array(81).fill(0); c[4] = 3; c[76] = 3; // column 4
  assert.deepEqual([...R.conflicts(c)].sort((a, b) => a - b), [4, 76]);
  const b = new Array(81).fill(0); b[0] = 7; b[20] = 7; // box 0, different row and column
  assert.deepEqual([...R.conflicts(b)].sort((a, b2) => a - b2), [0, 20]);
  const ok = new Array(81).fill(0); ok[0] = 7; ok[30] = 7; // different row, column and box
  assert.equal(R.conflicts(ok).size, 0);
  assert.equal(R.conflicts(P).size, 0);
  assert.equal(R.conflicts(S).size, 0);
});

test("win check: solved only when full and without conflicts", () => {
  assert.equal(R.isSolved(S), true);
  assert.equal(R.isSolved(P), false);
  const one = S.slice(); one[40] = 0;
  assert.equal(R.isSolved(one), false);
  const swapped = S.slice(); [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.equal(R.isSolved(swapped), false);
  const wrongDigit = S.slice(); wrongDigit[0] = wrongDigit[0] % 9 + 1;
  assert.equal(R.isSolved(wrongDigit), false);
});

test("peers, units and candidates", () => {
  assert.ok(R.PEERS.every((p) => p.length === 20));
  assert.equal(R.UNITS.length, 27);
  assert.ok(R.UNITS.every((u) => new Set(u).size === 9));
  assert.deepEqual(R.candidates(P, 2), [1, 2, 4]);
  assert.deepEqual(R.candidates(P, 0), []);
});

test("hint picks the selected wrong or empty cell, then a wrong one, then an empty one", () => {
  const locked = P.map(Boolean);
  const g = P.slice();
  assert.equal(R.hintCell(g, S, 2, locked), 2);
  assert.notEqual(R.hintCell(g, S, 0, locked), 0); // a given is never hinted
  g[3] = 1; // wrong
  assert.equal(R.hintCell(g, S, 0, locked), 3);
  const done = S.slice();
  assert.equal(R.hintCell(done, S, -1, locked), -1);
  const almost = S.slice(); almost[2] = 0;
  assert.equal(R.hintCell(almost, S, -1, locked), 2);
});

test("arrow keys move and wrap", () => {
  assert.equal(R.moveSelection(0, "left"), 8);
  assert.equal(R.moveSelection(0, "up"), 72);
  assert.equal(R.moveSelection(80, "right"), 72);
  assert.equal(R.moveSelection(80, "down"), 8);
  assert.equal(R.moveSelection(40, "x"), 40);
});

test("clock formats", () => {
  assert.equal(R.clock(0), "0:00");
  assert.equal(R.clock(75), "1:15");
  assert.equal(R.clock(3725), "1:02:05");
});

test("generation is quick", () => {
  const t = Date.now();
  for (let n = 0; n < 5; n++) R.generate("hard", seeded(9 + n));
  assert.ok(Date.now() - t < 2500, `took ${Date.now() - t} ms`);
});
