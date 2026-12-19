import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../../../mods/academy-arcade/freecell-rules.js";

const C = (s, r) => s * 13 + r - 1; // suit 0,1 red; 2,3 black
const empty = () => ({ cols: Array.from({ length: 8 }, () => []), cells: [null, null, null, null], home: [[], [], [], []], moves: 0 });
const homeUpTo = (g, s, r) => { const i = g.home.findIndex((h) => !h.length); for (let k = 1; k <= r; k++) g.home[i].push(C(s, k)); };

test("same number, same deal; different numbers differ", () => {
  for (const n of [1, 2, 617, 11982, 999999, 1000000]) assert.deepEqual(R.deal(n), R.deal(n));
  assert.notDeepEqual(R.deal(1).cols, R.deal(2).cols);
  const seen = new Set();
  for (let n = 1; n <= 200; n++) seen.add(JSON.stringify(R.deal(n).cols));
  assert.equal(seen.size, 200);
});

test("a deal is 52 distinct cards in columns of 7,7,7,7,6,6,6,6", () => {
  for (const n of [1, 500000, 1000000]) {
    const g = R.deal(n);
    assert.deepEqual(g.cols.map((c) => c.length), [7, 7, 7, 7, 6, 6, 6, 6]);
    assert.deepEqual(g.cols.flat().sort((a, b) => a - b), Array.from({ length: 52 }, (_, i) => i));
    assert.deepEqual(g.cells, [null, null, null, null]);
  }
});

test("game numbers outside 1..1,000,000 are refused", () => {
  for (const n of [0, -1, 1000001, 1.5, NaN]) assert.throws(() => R.deal(n));
  for (let i = 0; i < 100; i++) assert.ok(R.validGame(R.randomGame()));
  assert.equal(R.randomGame(() => 0), 1);
  assert.equal(R.randomGame(() => 0.9999999999), 1000000);
});

test("illegal moves are refused", () => {
  const g = empty();
  g.cols[0] = [C(2, 9)];           // 9 black
  g.cols[1] = [C(0, 8)];           // 8 red
  g.cols[2] = [C(3, 8)];           // 8 black
  g.cols[3] = [C(0, 7), C(2, 5)];  // not a run
  g.cols[4] = [C(1, 5)];
  g.cells = [C(1, 4), C(1, 6), C(1, 9), null];
  assert.equal(R.check(g, { type: "col", i: 2, n: 0 }, { type: "col", i: 0 }).ok, false, "same colour");
  assert.equal(R.check(g, { type: "col", i: 0, n: 0 }, { type: "col", i: 1 }).ok, false, "higher onto lower");
  assert.equal(R.check(g, { type: "col", i: 3, n: 0 }, { type: "col", i: 5 }).ok, false, "not in order");
  assert.equal(R.check(g, { type: "col", i: 4, n: 0 }, { type: "cell", i: 0 }).ok, false, "cell taken");
  assert.equal(R.check(g, { type: "col", i: 4, n: 0 }, { type: "home", i: 0 }).ok, false, "5 to empty home");
  assert.equal(R.check(g, { type: "cell", i: 3 }, { type: "col", i: 0 }).ok, false, "empty cell");
  assert.equal(R.check(g, { type: "col", i: 1, n: 0 }, { type: "col", i: 1 }).ok, false, "onto itself");
  assert.equal(R.move(g, { type: "col", i: 2, n: 0 }, { type: "col", i: 0 }).ok, false);
  // a legal one leaves the old game alone
  const r = R.move(g, { type: "col", i: 1, n: 0 }, { type: "col", i: 0 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.game.cols[0], [C(2, 9), C(0, 8)]);
  assert.deepEqual(g.cols[0], [C(2, 9)]);
  assert.equal(r.game.moves, 1);
  // home: ace first, then the same suit up
  const h = empty(); h.cols[0] = [C(3, 2), C(3, 1)];
  const a = R.move(h, { type: "col", i: 0, n: 1 }, { type: "home", i: 2 });
  assert.ok(a.ok);
  assert.equal(R.check(a.game, { type: "col", i: 0, n: 0 }, { type: "home", i: 0 }).ok, false, "two on empty home");
  assert.ok(R.check(a.game, { type: "col", i: 0, n: 0 }, { type: "home", i: 2 }).ok);
  // two cards never go to a cell or home at once
  const t = empty(); t.cols[0] = [C(2, 9), C(0, 8)];
  assert.equal(R.check(t, { type: "col", i: 0, n: 0 }, { type: "cell", i: 0 }).ok, false);
});

// A run of k cards from K down in column 0, alternating, plus a target.
function runGame(k, freeCells, emptyCols) {
  const g = empty();
  const run = [];
  for (let i = 0; i < k; i++) run.push(C(i % 2 ? 0 : 2, 12 - i)); // Q black, J red, ...
  g.cols[0] = run;
  g.cols[1] = [C(1, 13)]; // red king: the black queen fits
  let filler = 0;
  const fill = () => C(3, 1 + (filler++ % 13));
  for (let i = 2; i < 8 - emptyCols; i++) g.cols[i] = [fill()];
  g.cells = [0, 1, 2, 3].map((i) => (i < freeCells ? null : fill()));
  return g;
}

test("supermove limit: (free cells + 1) x 2^(empty columns)", () => {
  for (const [free, empties] of [[0, 0], [1, 0], [4, 0], [0, 1], [2, 1], [3, 2], [4, 2], [1, 3]]) {
    const g = runGame(11, free, empties);
    const limit = (free + 1) * 2 ** empties;
    assert.equal(R.maxMove(g), limit);
    for (let k = 1; k <= 11; k++) {
      const from = { type: "col", i: 0, n: 11 - k };
      // only the queen's run fits the king; cut the run so its head is the queen
      const h = runGame(k, free, empties);
      const r = R.check(h, { type: "col", i: 0, n: 0 }, { type: "col", i: 1 });
      assert.equal(r.ok, k <= limit, `free ${free} empty ${empties} k ${k}`);
      void from;
    }
  }
});

test("a column moved into is not counted", () => {
  const g = runGame(8, 1, 2); // limit 2*4 = 8 onto a card, 2*2 = 4 into an empty column
  assert.equal(R.maxMove(g, false), 8);
  assert.equal(R.maxMove(g, true), 4);
  const emptyCol = g.cols.findIndex((c) => !c.length);
  assert.equal(R.check(g, { type: "col", i: 0, n: 3 }, { type: "col", i: emptyCol }).ok, false, "5 into an empty column: room for 4");
  assert.equal(R.check(g, { type: "col", i: 0, n: 4 }, { type: "col", i: emptyCol }).ok, true);
  assert.equal(R.check(g, { type: "col", i: 0, n: 0 }, { type: "col", i: 1 }).ok, true, "8 onto the king");
  assert.equal(R.move(g, { type: "col", i: 0, n: 0 }, { type: "col", i: emptyCol }).ok, false);
});

test("only the selected run can move, never the card above it", () => {
  const g = empty();
  g.cols[0] = [C(2, 10), C(0, 9), C(3, 8)];
  g.cols[2] = [C(3, 10)];
  const to = { type: "col", i: 2 };
  assert.equal(R.move(g, { type: "col", i: 0, n: 2 }, to).ok, false);
  const r = R.move(g, { type: "col", i: 0, n: 1 }, to);
  assert.deepEqual(r.game.cols[2], [C(3, 10), C(0, 9), C(3, 8)]);
});

test("double-click sends home, else to a free cell", () => {
  const g = empty();
  g.cols[0] = [C(2, 1)];
  g.cols[1] = [C(2, 5)];
  let r = R.sendAway(g, { type: "col", i: 0, n: 0 });
  assert.ok(r.ok); assert.equal(r.game.home.flat().length, 1);
  r = R.sendAway(g, { type: "col", i: 1, n: 0 });
  assert.ok(r.ok); assert.equal(r.game.cells[0], C(2, 5));
  const full = empty(); full.cols[0] = [C(2, 5)]; full.cells = [1, 2, 3, 4];
  assert.equal(R.sendAway(full, { type: "col", i: 0, n: 0 }).ok, false);
});

test("safe auto-moves: aces and twos always; others when the other colour is home", () => {
  const g = empty();
  g.cols[0] = [C(0, 3), C(2, 1)];
  g.cols[1] = [C(2, 2)];
  let a = R.autoHome(g);
  assert.equal(a.count, 2, "black ace and two go");
  assert.deepEqual(a.game.cols[0], [C(0, 3)], "red three waits: no red two home");
  const h = empty();
  homeUpTo(h, 0, 2); // hearts-ish red to 2
  homeUpTo(h, 2, 1); homeUpTo(h, 3, 1); // black aces
  h.cols[0] = [C(0, 3)]; // red 3 needs both blacks at 2
  assert.equal(R.safeHome(h, C(0, 3)), false);
  h.home[1].push(C(2, 2)); // black suit 2 to 2 (home index 1 holds suit 2)
  assert.equal(R.safeHome(h, C(0, 3)), false);
  h.home[2].push(C(3, 2));
  assert.equal(R.safeHome(h, C(0, 3)), true);
  a = R.autoHome(h);
  assert.equal(a.count, 1);
});

test("a win is detected; autoHome finishes a sorted board", () => {
  const g = empty();
  // every suit in a column, king on top, ace at the bottom (last)
  for (let s = 0; s < 4; s++) for (let r = 13; r >= 1; r--) g.cols[s].push(C(s, r));
  assert.equal(R.won(g), false);
  const a = R.autoHome(g);
  assert.equal(a.count, 52);
  assert.equal(R.won(a.game), true);
  assert.equal(R.cardsLeft(a.game), 0);
  assert.equal(R.hasMoves(a.game), false);
});

test("a stuck board has no moves; a fresh deal has some", () => {
  assert.ok(R.hasMoves(R.deal(1)));
  const g = empty();
  // every column holds one red 5 or black 5..., cells full: nothing stacks
  for (let i = 0; i < 8; i++) g.cols[i] = [C(i % 2 ? 0 : 1, 5 + (i % 2) * 0)];
  g.cells = [C(0, 9), C(1, 9), C(0, 10), C(1, 10)];
  assert.equal(R.hasMoves(g), false);
});

test("statistics: won, lost, streaks", () => {
  let s = R.freshStats();
  s = R.record(s, "won"); s = R.record(s, "won");
  assert.deepEqual([s.won, s.lost, s.streak, s.bestWin], [2, 0, 2, 2]);
  s = R.record(s, "lost");
  assert.deepEqual([s.won, s.lost, s.streak, s.bestLoss], [2, 1, -1, 1]);
  s = R.record(s, "won");
  assert.equal(s.streak, 1);
  assert.match(R.statsText(s), /Won: 3\nLost: 1\nWon 75% of 4 games/);
  assert.match(R.statsText(s), /Current streak: 1 win/);
});

test("random play never breaks the deck", () => {
  for (let n = 1; n <= 30; n++) {
    let g = R.deal(n); const rnd = R.rng(n);
    for (let step = 0; step < 300; step++) {
      const from = rnd() < 0.3 ? { type: "cell", i: Math.floor(rnd() * 4) } : (() => { const i = Math.floor(rnd() * 8); return { type: "col", i, n: Math.max(0, g.cols[i].length - 1 - Math.floor(rnd() * 3)) }; })();
      const tos = [{ type: "cell", i: Math.floor(rnd() * 4) }, { type: "home", i: Math.floor(rnd() * 4) }, { type: "col", i: Math.floor(rnd() * 8) }];
      const r = R.move(g, from, tos[Math.floor(rnd() * 3)]);
      if (r.ok) g = R.autoHome(r.game).game;
      const all = [...g.cols.flat(), ...g.cells.filter((c) => c !== null), ...g.home.flat()].sort((a, b) => a - b);
      assert.deepEqual(all, Array.from({ length: 52 }, (_, i) => i));
      for (const h of g.home) h.forEach((c, k) => { assert.equal(R.rank(c), k + 1); assert.equal(R.suit(c), R.suit(h[0])); });
    }
  }
});

test("the limit excludes the empty destination and never promises a run above King", () => {
  const g = R.practice(7).g;
  assert.deepEqual(R.capacity(g), {onto: 4, empty: 2});
  const from = {type:"col",i:0,n:3};
  const blocked = R.check(g,from,{type:"col",i:5});
  assert.equal(blocked.limit,2);
  assert.match(blocked.reason,/empty target/);
  assert.equal(R.check(g,from,{type:"col",i:7}).ok,true);
  assert.deepEqual(R.capacity(empty()), {onto:13,empty:13});
});

test("blocked placements explain color, rank, cell and home rules", () => {
  const g = empty();
  g.cols[0] = [C(0,7)];
  g.cols[1] = [C(1,8)];
  g.cols[2] = [C(2,9)];
  g.home[0] = [C(1,1)];
  g.home[1] = [C(0,1)];
  g.cells[0] = C(3,3);
  const reason = (type,i) => R.check(g,{type:"col",i:0,n:0},{type,i}).reason;
  assert.match(reason("col",1),/colors/);
  assert.match(reason("col",2),/rank/);
  assert.match(reason("cell",0),/taken/);
  assert.match(reason("home",0),/suit/);
  assert.match(reason("home",1),/rank/);
  assert.match(reason("home",2),/Ace/);
});

test("practice accepts only a valid step number and leaves exactly one planned move blocked", () => {
  for (const bad of [undefined,null,false,-1,2.5,"0",9,NaN]) assert.equal(R.practice(bad),null);
  for (let i=0;i<R.lessonCount;i++) {
    const {g,from,to,blocked} = R.practice(i);
    assert.equal(blocked,i===4);
    const result = R.move(g,from,to);
    assert.deepEqual(R.practice(i+1).g,blocked ? g : R.autoHome(result.game).game);
  }
});
