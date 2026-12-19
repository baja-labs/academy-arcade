import { test } from "node:test";
import assert from "node:assert/strict";
import { seeded, newGame, step, turn, placeFood, freeCells, interval, SPEEDS, DIRS, OPPOSITE, START_LENGTH, COLS, ROWS } from "../../../mods/academy-arcade/snake-rules.js";

const game = (o = {}, seed = 7) => newGame(o, seeded(seed));
const onSnake = (s, c) => s.snake.some((p) => p.x === c.x && p.y === c.y);

test("seeded random is deterministic and in [0, 1)", () => {
  const a = seeded(42), b = seeded(42), c = seeded(43);
  const xs = Array.from({ length: 50 }, () => a());
  assert.deepEqual(xs, Array.from({ length: 50 }, () => b()));
  assert.notDeepEqual(xs, Array.from({ length: 50 }, () => c()));
  for (const x of xs) assert.ok(x >= 0 && x < 1);
});

test("same seed gives the same game, food included", () => {
  assert.deepEqual(game({}, 5), game({}, 5));
  const s = game();
  assert.equal(s.cols, COLS); assert.equal(s.rows, ROWS);
  assert.equal(s.snake.length, START_LENGTH);
  assert.equal(s.dir, "right");
  assert.ok(s.food && !onSnake(s, s.food));
});

test("a plain move keeps the length and moves the head", () => {
  const s = game(); s.food = { x: 0, y: 0 };
  const h = s.snake[0];
  assert.equal(step(s).event, "move");
  assert.deepEqual(s.snake[0], { x: h.x + 1, y: h.y });
  assert.equal(s.snake.length, START_LENGTH);
});

for (const [dir, setup] of [
  ["right", (s) => { s.snake = [{ x: s.cols - 1, y: 5 }, { x: s.cols - 2, y: 5 }]; s.dir = "right"; }],
  ["left", (s) => { s.snake = [{ x: 0, y: 5 }, { x: 1, y: 5 }]; s.dir = "left"; }],
  ["up", (s) => { s.snake = [{ x: 5, y: 0 }, { x: 5, y: 1 }]; s.dir = "up"; }],
  ["down", (s) => { s.snake = [{ x: 5, y: s.rows - 1 }, { x: 5, y: s.rows - 2 }]; s.dir = "down"; }],
]) {
  test(`walls end the game (${dir})`, () => {
    const s = game(); setup(s); s.food = { x: 10, y: 10 };
    const before = JSON.stringify(s.snake);
    assert.deepEqual(step(s), { event: "dead", why: "wall" });
    assert.equal(s.over, "wall");
    assert.equal(JSON.stringify(s.snake), before);
    assert.equal(step(s).event, "over");
  });
}

test("wrap mode carries the snake through every edge", () => {
  const cases = [
    ["right", [{ x: COLS - 1, y: 4 }, { x: COLS - 2, y: 4 }], { x: 0, y: 4 }],
    ["left", [{ x: 0, y: 4 }, { x: 1, y: 4 }], { x: COLS - 1, y: 4 }],
    ["up", [{ x: 4, y: 0 }, { x: 4, y: 1 }], { x: 4, y: ROWS - 1 }],
    ["down", [{ x: 4, y: ROWS - 1 }, { x: 4, y: ROWS - 2 }], { x: 4, y: 0 }],
  ];
  for (const [dir, snake, want] of cases) {
    const s = game({ wrap: true }); s.snake = snake; s.dir = dir; s.food = { x: 10, y: 10 };
    assert.equal(step(s).event, "move", dir);
    assert.deepEqual(s.snake[0], want, dir);
    assert.equal(s.over, false);
  }
});

test("self collision ends the game", () => {
  const s = game();
  // A long snake curled so that turning down then left then up bites the body.
  s.snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }, { x: 3, y: 6 }, { x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }];
  s.dir = "right"; s.food = { x: 20, y: 1 };
  assert.ok(turn(s, "down"));
  assert.deepEqual(step(s), { event: "dead", why: "self" });
  assert.equal(s.over, "self");
});

test("self collision in wrap mode too", () => {
  const s = game({ wrap: true });
  s.snake = [{ x: 0, y: 3 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 0, y: 4 }, { x: COLS - 1, y: 4 }, { x: COLS - 1, y: 3 }, { x: COLS - 1, y: 2 }];
  s.dir = "left"; s.food = { x: 10, y: 10 };
  assert.deepEqual(step(s), { event: "dead", why: "self" });
});

test("the head may follow the tail into the cell it leaves", () => {
  const s = game();
  s.snake = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
  s.dir = "up"; s.queue = []; s.food = { x: 20, y: 1 };
  assert.ok(turn(s, "down") === false); // reversal ignored
  s.dir = "left"; assert.ok(turn(s, "down"));
  assert.equal(step(s).event, "move");
  assert.deepEqual(s.snake[0], { x: 5, y: 6 });
});

test("but not while growing", () => {
  const s = game();
  s.snake = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }];
  s.dir = "down"; s.grow = 1; s.food = { x: 20, y: 1 };
  assert.deepEqual(step(s), { event: "dead", why: "self" });
});

test("eating grows the snake, scores and places new food off the snake", () => {
  const s = game({ speed: "fast" });
  const h = s.snake[0];
  s.food = { x: h.x + 1, y: h.y };
  const r = step(s, seeded(3));
  assert.equal(r.event, "eat");
  assert.equal(s.snake.length, START_LENGTH + 1);
  assert.equal(s.score, SPEEDS.fast.points);
  assert.equal(s.eaten, 1);
  assert.ok(s.food && !onSnake(s, s.food));
  assert.equal(step(s).event, "move");
  assert.equal(s.snake.length, START_LENGTH + 1);
});

test("points follow the speed level", () => {
  for (const speed of ["slow", "normal", "fast"]) {
    const s = game({ speed }); const h = s.snake[0]; s.food = { x: h.x + 1, y: h.y };
    step(s); assert.equal(s.score, SPEEDS[speed].points);
  }
  assert.equal(game({ speed: "bogus" }).speed, "normal");
});

test("reversal and repeats are ignored; the queue holds two turns", () => {
  const s = game();
  assert.equal(turn(s, "left"), false);
  assert.equal(turn(s, "right"), false);
  assert.equal(turn(s, "nowhere"), false);
  assert.equal(turn(s, "up"), true);
  assert.equal(turn(s, "down"), false); // opposite of the queued "up"
  assert.equal(turn(s, "left"), true);
  assert.equal(turn(s, "down"), false); // queue full
  s.food = { x: 0, y: 0 };
  const h = { ...s.snake[0] };
  step(s); assert.deepEqual(s.snake[0], { x: h.x, y: h.y - 1 });
  step(s); assert.deepEqual(s.snake[0], { x: h.x - 1, y: h.y - 1 });
  assert.equal(s.dir, "left");
});

test("a quick reversal never kills: up then down only takes up", () => {
  const s = game(); s.food = { x: 0, y: 0 };
  turn(s, "up"); turn(s, "down");
  assert.equal(step(s).event, "move");
  assert.equal(step(s).event, "move");
  assert.equal(s.over, false);
});

test("food never lands on the snake (1000 seeded placements)", () => {
  const r = seeded(99);
  for (let n = 0; n < 1000; n++) {
    const s = game({ cols: 6, rows: 5 }, n + 1);
    // Cover a random part of the board with the snake.
    const cells = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) cells.push({ x, y });
    s.snake = cells.filter(() => r() < 0.7);
    if (s.snake.length === 30) s.snake.pop();
    const f = placeFood(s, r);
    assert.ok(f, "a free cell exists");
    assert.ok(!onSnake(s, f));
    assert.ok(f.x >= 0 && f.x < 6 && f.y >= 0 && f.y < 5);
  }
});

test("the only free cell gets the food; a full board has none", () => {
  const s = game({ cols: 3, rows: 2 });
  s.snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }];
  assert.deepEqual(placeFood(s, seeded(1)), { x: 0, y: 1 });
  assert.deepEqual(freeCells(s), [{ x: 0, y: 1 }]);
  s.snake.push({ x: 0, y: 1 });
  assert.equal(placeFood(s, seeded(1)), null);
});

test("filling the board wins", () => {
  const s = game({ cols: 3, rows: 2 });
  s.snake = [{ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }];
  s.dir = "right"; s.food = { x: 1, y: 1 };
  assert.deepEqual(step(s), { event: "won" });
  assert.equal(s.over, "won");
  assert.equal(s.snake.length, 6);
});

test("a seeded game played by a simple bot is reproducible and always legal", () => {
  const play = (seed) => {
    const r = seeded(seed); const s = newGame({ speed: "normal" }, r); const log = [];
    for (let i = 0; i < 400 && !s.over; i++) {
      const h = s.snake[0];
      const want = [s.food.x > h.x && "right", s.food.x < h.x && "left", s.food.y > h.y && "down", s.food.y < h.y && "up", "up", "down", "left", "right"].filter(Boolean);
      const safe = (d) => { const [dx, dy] = DIRS[d]; const x = h.x + dx, y = h.y + dy; return d !== OPPOSITE[s.dir] && x >= 0 && y >= 0 && x < s.cols && y < s.rows && !s.snake.slice(0, -1).some((c) => c.x === x && c.y === y); };
      const d = want.find(safe); if (d && d !== s.dir) turn(s, d);
      const e = step(s, r).event; log.push(e);
      if (s.food) assert.ok(!onSnake(s, s.food));
      assert.equal(new Set(s.snake.map((c) => `${c.x},${c.y}`)).size, s.snake.length);
    }
    return { log, score: s.score, len: s.snake.length };
  };
  assert.deepEqual(play(11), play(11));
  assert.ok(play(11).score >= 10 * 10, "the bot eats at least ten foods");
});

test("speed rises a little as the snake grows, with a floor", () => {
  assert.equal(interval("normal", START_LENGTH), SPEEDS.normal.ms);
  assert.ok(interval("normal", START_LENGTH + 5) < SPEEDS.normal.ms);
  assert.ok(interval("slow", 10) > interval("normal", 10));
  assert.ok(interval("normal", 10) > interval("fast", 10));
  assert.equal(interval("fast", 400), Math.round(SPEEDS.fast.ms * 0.55));
  assert.equal(interval("nope", START_LENGTH), SPEEDS.normal.ms);
});
