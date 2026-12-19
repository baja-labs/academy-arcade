import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../../../mods/academy-arcade/sol-rules.js";

const C = (s, r) => s * 13 + r - 1; // suit, rank -> card
const seeded = (seed) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const empty = (o = {}) => ({ stock: [], waste: [], tab: Array.from({ length: 7 }, () => []), home: [[], [], [], []], score: 0, draw: 3, scoring: "standard", passes: 1, ...o });
const up = (...cs) => cs.map((c) => ({ c, up: true }));

test("shuffle is a permutation of 52", () => {
  const d = R.shuffle(seeded(7));
  assert.equal(d.length, 52);
  assert.equal(new Set(d).size, 52);
});

test("deal: 28 on the table, 24 in stock, top cards up", () => {
  const g = R.newGame({ draw: 1, scoring: "standard" }, R.shuffle(seeded(1)));
  assert.equal(g.tab.flat().length, 28);
  assert.equal(g.stock.length, 24);
  g.tab.forEach((p, i) => { assert.equal(p.length, i + 1); p.forEach((x, j) => assert.equal(x.up, j === i)); });
  assert.equal(g.score, 0);
  assert.equal(g.draw, 1);
});

test("vegas deal costs $52", () => {
  const g = R.newGame({ scoring: "vegas" }, R.shuffle(seeded(2)));
  assert.equal(g.score, -52);
  assert.equal(R.money(g.score), "-$52");
  assert.equal(R.money(15), "$15");
});

test("tableau move: alternate colours, one lower", () => {
  const g = empty();
  g.tab[0] = up(C(2, 8)); // 8 of black
  g.tab[1] = up(C(0, 7)); // 7 red
  g.tab[2] = up(C(3, 7)); // 7 black
  assert.ok(R.canMove(g, { type: "tab", i: 1, n: 0 }, { type: "tab", i: 0 }));
  assert.ok(!R.canMove(g, { type: "tab", i: 2, n: 0 }, { type: "tab", i: 0 }));
  assert.ok(R.move(g, { type: "tab", i: 1, n: 0 }, { type: "tab", i: 0 }));
  assert.equal(g.tab[0].length, 2);
  assert.equal(g.tab[1].length, 0);
});

test("only a King fills an empty column", () => {
  const g = empty();
  g.tab[0] = up(C(0, 12));
  g.tab[1] = up(C(1, 13));
  assert.ok(!R.canMove(g, { type: "tab", i: 0, n: 0 }, { type: "tab", i: 2 }));
  assert.ok(R.canMove(g, { type: "tab", i: 1, n: 0 }, { type: "tab", i: 2 }));
});

test("a run moves as one; a broken run doesn't", () => {
  const g = empty();
  g.tab[0] = [{ c: C(0, 2), up: false }, ...up(C(2, 9), C(0, 8), C(3, 7))];
  g.tab[1] = up(C(1, 10));
  assert.ok(R.validPick(g, { type: "tab", i: 0, n: 1 }));
  assert.ok(!R.validPick(g, { type: "tab", i: 0, n: 0 }));
  assert.ok(R.move(g, { type: "tab", i: 0, n: 1 }, { type: "tab", i: 1 }));
  assert.equal(g.tab[1].length, 4);
  g.tab[2] = up(C(2, 9), C(3, 8));
  assert.ok(!R.validPick(g, { type: "tab", i: 2, n: 0 }));
});

test("foundations: ace first, same suit, up by one; standard points", () => {
  const g = empty();
  g.waste = [C(1, 1)];
  g.tab[0] = up(C(1, 2));
  g.tab[1] = up(C(0, 2));
  assert.ok(!R.canMove(g, { type: "tab", i: 0, n: 0 }, { type: "home", i: 0 }));
  assert.ok(R.move(g, { type: "waste", i: 0, n: 0 }, { type: "home", i: 0 }));
  assert.equal(g.score, 10);
  assert.ok(!R.canMove(g, { type: "tab", i: 1, n: 0 }, { type: "home", i: 0 }));
  assert.ok(R.move(g, { type: "tab", i: 0, n: 0 }, { type: "home", i: 0 }));
  assert.equal(g.score, 20);
  assert.equal(R.homeFor(g, { type: "tab", i: 1 }), -1);
});

test("standard scoring: waste to column +5, home to column -15, flip +5, never below 0", () => {
  const g = empty();
  g.tab[0] = up(C(2, 8));
  g.waste = [C(0, 7)];
  R.move(g, { type: "waste", i: 0, n: 0 }, { type: "tab", i: 0 });
  assert.equal(g.score, 5);
  g.home[1] = [C(2, 1), C(2, 2), C(2, 3), C(2, 4), C(2, 5), C(2, 6)];
  R.move(g, { type: "home", i: 1, n: 5 }, { type: "tab", i: 0 });
  assert.equal(g.score, 0);
  g.tab[3] = [{ c: C(3, 3), up: false }];
  assert.ok(R.flip(g, 3));
  assert.equal(g.score, 5);
  assert.ok(!R.flip(g, 3));
});

test("vegas scoring: $5 a card home, back $5 when it leaves", () => {
  const g = empty({ scoring: "vegas", score: -52 });
  g.waste = [C(0, 1)];
  R.move(g, { type: "waste", i: 0, n: 0 }, { type: "home", i: 2 });
  assert.equal(g.score, -47);
  g.tab[3] = [{ c: C(3, 3), up: false }];
  R.flip(g, 3);
  assert.equal(g.score, -47);
});

test("none scoring keeps 0", () => {
  const g = empty({ scoring: "none" });
  g.waste = [C(0, 1)];
  R.move(g, { type: "waste", i: 0, n: 0 }, { type: "home", i: 0 });
  R.tick(g, 10);
  assert.equal(g.score, 0);
});

test("stock: draw three, redeal, standard penalties", () => {
  const g = empty({ draw: 3 });
  g.stock = [1, 2, 3, 4, 5];
  assert.equal(R.drawStock(g), "draw");
  assert.deepEqual(g.waste, [5, 4, 3]);
  R.drawStock(g);
  assert.deepEqual(g.waste, [5, 4, 3, 2, 1]);
  g.score = 100;
  for (let pass = 2; pass <= 3; pass++) { assert.equal(R.drawStock(g), "redeal"); assert.equal(g.score, 100); R.drawStock(g); R.drawStock(g); }
  assert.equal(R.drawStock(g), "redeal"); // the fourth pass costs 20
  assert.equal(g.score, 80);
  assert.equal(g.passes, 4);
  const one = empty({ draw: 1, score: 150 });
  one.waste = [1];
  assert.equal(R.drawStock(one), "redeal");
  assert.equal(one.score, 50);
  assert.equal(R.drawStock(empty()), false);
});

test("vegas pass limits: three for draw three, one for draw one", () => {
  const g = empty({ scoring: "vegas", draw: 3 });
  assert.equal(R.passLimit(g), 3);
  g.stock = [1, 2, 3];
  R.drawStock(g);
  assert.equal(R.drawStock(g), "redeal");
  R.drawStock(g);
  assert.equal(R.drawStock(g), "redeal");
  R.drawStock(g);
  assert.equal(g.passes, 3);
  assert.equal(R.drawStock(g), false);
  const one = empty({ scoring: "vegas", draw: 1 });
  assert.equal(R.passLimit(one), 1);
  one.waste = [4];
  assert.equal(R.drawStock(one), false);
  assert.equal(R.passLimit(empty()), Infinity);
});

test("clock: -2 each ten seconds, timed standard only", () => {
  const g = empty({ score: 10 });
  R.tick(g, 9); assert.equal(g.score, 10);
  R.tick(g, 10); assert.equal(g.score, 8);
  R.tick(g, 20, false); assert.equal(g.score, 8);
  const v = empty({ scoring: "vegas", score: -52 });
  R.tick(v, 10); assert.equal(v.score, -52);
});

test("time bonus 700000 / seconds over 30", () => {
  assert.equal(R.timeBonus(30), 0);
  assert.equal(R.timeBonus(31), 22580);
  assert.equal(R.timeBonus(100), 7000);
});

function nearlyDone() {
  const g = empty();
  for (let s = 0; s < 4; s++) g.home[s] = Array.from({ length: 11 }, (_, r) => C(s, r + 1));
  g.tab[0] = up(C(0, 13), C(2, 12));
  g.tab[1] = up(C(2, 13), C(0, 12));
  g.tab[2] = up(C(1, 13), C(3, 12));
  g.tab[3] = up(C(3, 13), C(1, 12));
  return g;
}

test("auto-finish: offered only when all is face up and the stock is empty", () => {
  const g = nearlyDone();
  assert.ok(R.canAutoFinish(g));
  g.tab[0][0].up = false;
  assert.ok(!R.canAutoFinish(g));
  g.tab[0][0].up = true;
  g.waste = [];
  g.stock = [C(0, 13)];
  assert.ok(!R.canAutoFinish(g));
});

test("auto-finish plays every card home, lowest first, and wins", () => {
  const g = nearlyDone();
  let steps = 0;
  for (let m; (m = R.autoStep(g)); steps++) {
    assert.equal(R.rank(R.cardsAt(g, m.from)[0]), steps < 4 ? 12 : 13);
    assert.ok(R.move(g, m.from, m.to));
  }
  assert.equal(steps, 8);
  assert.ok(R.won(g));
  assert.ok(!R.canAutoFinish(g));
});

test("send all home moves every card it can", () => {
  const g = nearlyDone();
  assert.equal(R.sendAllHome(g), 8);
  assert.ok(R.won(g));
  const h = empty();
  h.tab[0] = up(C(0, 5));
  assert.equal(R.sendAllHome(h), 0);
});

test("hint: flip first, then home, then an uncovering run, then waste, then stock", () => {
  const g = empty();
  g.tab[0] = [{ c: C(0, 4), up: false }];
  assert.deepEqual(R.hint(g), { flip: 0 });
  g.tab[0][0].up = true;
  g.tab[1] = up(C(2, 1));
  assert.deepEqual(R.hint(g), { from: { type: "tab", i: 1, n: 0 }, to: { type: "home", i: 0 } });
  g.tab[1] = [{ c: C(1, 9), up: true }];
  g.tab[2] = [{ c: C(2, 2), up: false }, { c: C(3, 3), up: true }];
  const h = R.hint(g);
  assert.deepEqual(h, { from: { type: "tab", i: 2, n: 1 }, to: { type: "tab", i: 0 } });
  g.tab[2] = [];
  g.waste = [C(3, 8)];
  assert.deepEqual(R.hint(g), { from: { type: "waste", i: 0, n: 0 }, to: { type: "tab", i: 1 } });
  g.waste = [C(3, 11)];
  g.stock = [C(0, 10)];
  assert.deepEqual(R.hint(g), { stock: true });
  g.stock = [];
  g.scoring = "vegas"; g.draw = 1;
  assert.equal(R.hint(g), null);
});

test("hint never suggests a King moving from the bottom of one column to an empty one", () => {
  const g = empty();
  g.tab[0] = up(C(0, 13));
  assert.equal(R.hint(g), null);
});

test("hint moves are always legal on random deals", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = R.newGame({ draw: seed % 2 ? 1 : 3 }, R.shuffle(seeded(seed)));
    for (let k = 0; k < 300; k++) {
      const h = R.hint(g);
      if (!h) break;
      if (h.flip !== undefined) assert.ok(R.flip(g, h.flip));
      else if (h.stock) { if (!R.drawStock(g)) break; }
      else assert.ok(R.move(g, h.from, h.to), JSON.stringify(h));
      const all = [...g.stock, ...g.waste, ...g.tab.flat().map((x) => x.c), ...g.home.flat()];
      assert.equal(new Set(all).size, 52);
    }
  }
});

test("statistics: played, won, streaks, best time and best Vegas", () => {
  let s = R.statPlayed(undefined);
  s = R.statEnd(s, { won: true, seconds: 120, timed: true });
  s = R.statPlayed(s);
  s = R.statEnd(s, { won: true, seconds: 90, timed: true, vegas: 33 });
  s = R.statPlayed(s);
  s = R.statEnd(s, { won: false, vegas: -19 });
  s = R.statPlayed(s);
  s = R.statEnd(s, { won: true, seconds: 10, timed: false });
  assert.deepEqual(s, { played: 4, won: 3, streak: 1, bestStreak: 2, bestTime: 90, bestVegas: 33 });
});
