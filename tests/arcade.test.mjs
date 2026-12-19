import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { H } from "./host/herdr.mjs";
import { rec, reset } from "./host/chain.mjs";

const stubs = { herdr: "./host/herdr.mjs", "gpui-base": "./host/gpui-base.mjs", "gpui-kit": "./host/gpui-kit.mjs" };
registerHooks({ resolve(id, ctx, next) {
  return Object.hasOwn(stubs, id) ? { shortCircuit: true, url: new URL(stubs[id], import.meta.url).href } : next(id, ctx);
}});
const base = "../mods/academy-arcade/";
const games = ["sol", "sudoku", "snake", "freecell", "reversi", "blocks"];
const { perform } = await import(base + "kit.js");
const { default: Arcade } = await import(base + "main.js");
const file = name => readFileSync(new URL(name, import.meta.url), "utf8");
const timer = () => ({ cancel() {} });
const cx = {
  timer: { after: timer, every: timer },
  focus_handle: () => ({ focus() {}, is_focused: () => true }),
  spawn: f => f(cx), bind_keys() {}, stop_propagation() {}, notify() {},
};
test.beforeEach(() => { H.store.clear(); H.runs.length = 0; H.overlays.length = 0; H.closed.length = 0; });
test.afterEach(() => {
  for (const key of H.store.keys()) assert.match(key, /^academy-arcade\./);
});

function show(role) {
  reset();
  H.props = { role, overlay: role + "-window" };
  const instance = new Arcade();
  instance.init({}, cx);
  instance.render(cx);
  return instance.view;
}
function click(id) {
  const h = rec.byId.get(id)?.on;
  assert.ok(h?.on_click, id);
  h["on_mouse_down:left"]?.({}, cx);
  h.on_click({}, cx);
}
function play(role) {
  show("folder");
  click("open-" + role);
  assert.equal(H.overlays.at(-1).key, "academy-arcade." + role);
  return show(role);
}

test("folder opens from desktop, about is local and seven tiles are labeled", () => {
  show("launcher");
  click("arcade-folder");
  assert.equal(H.overlays.at(-1).props.role, "folder");
  show("folder");
  for (const name of ["Solitaire", "Sudoku", "Snake", "FreeCell", "Reversi", "Blockfall", "Mines", "7 objects"]) assert.ok(rec.texts.includes(name));
  click("about~btn");
  assert.equal(H.overlays.at(-1).props.title, "About Academy Arcade");
  assert.equal(H.runs.length, 0);
});

test("stock click, minimize, resume, close and restore preserve the same deal", () => {
  let sol = play("sol");
  sol.stock(cx);
  const stock = sol.g.stock.slice();
  assert.equal(stock.length, 21);
  click("sol-min~btn");
  assert.equal(H.store.get("academy-arcade.windows").sol, "min");
  sol = play("sol");
  assert.deepEqual(sol.g.stock, stock);
  sol.quit();
  assert.equal(H.closed.at(-1), "sol-window");
  assert.deepEqual(play("sol").g.stock, stock);
});

test("Sudoku entered digit survives an immediate close", () => {
  const game = play("sudoku");
  const cell = game.sel, value = game.solution[cell];
  game.enter(value);
  game.leave(null);
  assert.equal(play("sudoku").values[cell], value);
});

test("Snake reopens paused at the last position", () => {
  const game = play("snake");
  game.start(cx);
  game.tick(cx);
  const snake = structuredClone(game.g.snake);
  game.close();
  const restored = play("snake");
  assert.equal(restored.state, "paused");
  assert.deepEqual(restored.g.snake, snake);
});

test("Mines delegates to the stock command and creates no Arcade game or taskbar", () => {
  show("folder");
  const count = H.overlays.length;
  const before = structuredClone(H.store);
  click("open-mines");
  assert.equal(H.runs.at(-1)[0], "win98.mines");
  assert.equal(H.overlays.length, count);
  assert.deepEqual(H.store, before);
  const layout = JSON.parse(file("../layouts/academy-arcade.json"));
  assert.deepEqual(layout.children.find(el => el.id === "taskbar").content,
    { mod: "win98", props: { role: "taskbar" } });
});

test("FreeCell close, minimize and exit keep deal and undo history without a loss", () => {
  let f = play("freecell");
  f.start(42);
  clickCard();
  function clickCard() {
    f.render(cx);
    const on = rec.byId.get("freecell-table").on;
    const e = { local_position: { x: 25, y: 232 } };
    on["on_mouse_down:left"](e, cx);
    on.on_window_mouse_up(e, cx);
    on["on_mouse_down:left"]({ ...e, click_count: 2 }, cx);
  }
  assert.equal(f.history.length, 1);
  const board = structuredClone(f.g);
  click("freecell-min~btn");
  f = play("freecell");
  assert.deepEqual(f.g, board);
  click("freecell-close~btn");
  f = play("freecell");
  assert.equal(f.n, 42);
  assert.deepEqual(f.g, board);
  f.command("exit");
  f = play("freecell");
  assert.equal(f.stats().lost, 0);
  f.undo();
  assert.equal(f.g.moves, 0);
  clickCard();
  f.command("new");
  assert.equal(f.stats().lost, 1);
});

test("FreeCell selects numbered deals in its own host and rejects invalid saves", () => {
  const f = play("freecell");
  f.command("select");
  const spec = H.overlays.at(-1);
  assert.equal(spec.mod, "academy-arcade");
  H.props = { ...spec.props, overlay: "select" };
  reset();
  const dialog = new Arcade();
  dialog.init({}, cx);
  dialog.render(cx);
  dialog.view.text = "1000001";
  click("freecell-sel-ok~btn");
  assert.ok(dialog.view.error);
  dialog.view.text = "909";
  click("freecell-sel-ok~btn");
  assert.equal(H.store.get("academy-arcade.freecell.req").n, 909);
  const key = "academy-arcade.freecell.game";
  const original = H.store.get(key);
  const duplicate = structuredClone(original);
  duplicate.g.cols[0][0] = duplicate.g.cols[1][0];
  for (const data of [duplicate, { ...original, v: 99 }, { ...original, history: [{}] }]) {
    H.store.set(key, data);
    show("freecell");
    assert.ok(rec.texts.some(t => t.includes("original is untouched")));
    assert.equal(H.store.get(key), data);
  }
  H.store.set(key, original);
});

test("Reversi suspends a pending reply and resumes with one computer move", () => {
  let game = play("reversi");
  game.request("beginner");
  click("reversi-sq-19");
  const board = game.board.slice();
  const pending = [];
  const clock = { ...cx, timer: { after(ms, cb) {
    const t = { ms, cb, cancel() { this.cancelled = true; } };
    pending.push(t);
    return t;
  } } };
  game.schedule(clock);
  click("reversi-close~btn");
  assert.ok(pending[0].cancelled);
  game = play("reversi");
  assert.deepEqual(game.board, board);
  assert.equal(game.options.level, "beginner");
  assert.equal(game.history.length, 1);
  game.think = null; // replace the inert test clock with the controllable clock
  game.schedule(clock);
  game.schedule(clock);
  assert.equal(pending.length, 2);
  pending[1].cb(cx);
  assert.notDeepEqual(game.board, board);
  const reply = game.board.slice();
  click("reversi-min~btn");
  game = play("reversi");
  assert.deepEqual(game.board, reply);
  game.undo();
  game.request("exit");
  assert.equal(play("reversi").history.length, 0);
});

test("Blockfall saves the exact piece, score and next block on loss of focus and exit", async () => {
  let game = play("blocks");
  game.key({ key: "left" }, cx);
  game.key({ key: "space" }, cx);
  assert.ok(game.g.score > 0);
  const { saveGame } = await import(base + "blocks-rules.js");
  const afterDrop = saveGame(game.g);
  game.step(cx);
  game.focus.is_focused = () => false;
  game.due = 0;
  game.step(cx);
  assert.equal(game.state, "paused");
  assert.equal(game.timer, null);
  assert.deepEqual(H.store.get("academy-arcade.blocks.game"), afterDrop);
  click("blocks-min~btn");
  game = play("blocks");
  assert.equal(game.state, "paused");
  assert.deepEqual(saveGame(game.g), afterDrop);
  game.key({ key: "p" }, cx);
  game.key({ key: "down" }, cx);
  const moved = saveGame(game.g);
  assert.notDeepEqual(moved, afterDrop);
  click("blocks-close~btn");
  game = play("blocks");
  assert.equal(game.state, "paused");
  assert.deepEqual(saveGame(game.g), moved);
  game.request("exit", cx);
  assert.deepEqual(saveGame(play("blocks").g), moved);
});

test("switching away from Herdr pauses both real-time games even with keyboard focus", () => {
  const snake = play("snake");
  snake.start(cx);
  const blocks = play("blocks");
  blocks.resume(cx);
  const y = blocks.g.piece.y;
  H.active = false;
  try {
    blocks.due = 0;
    blocks.step(cx);
    snake.tick(cx);
    assert.equal(snake.state, "paused");
    assert.equal(blocks.state, "paused");
    assert.equal(blocks.g.piece.y, y);
    blocks.request("pause", cx);
    assert.equal(blocks.state, "paused");
    assert.equal(blocks.menuItems(false)[1].act.shared[1].cmd, "resume");
  } finally { H.active = true; }
});

test("game menus reach only registered Arcade request keys", () => {
  for (const id of [...games, "mines", "unknown"]) {
    const key = "academy-arcade." + id + ".req";
    perform({ shared: [key, { cmd: "help", t: 101 }] });
    assert.equal(H.store.get(key)?.cmd, games.includes(id) ? "help" : undefined);
  }
  perform({ shared: ["win98.apps", {}] });
  assert.ok(!H.store.has("win98.apps"));
});

test("Arcade ships no service calls", () => {
  for (const fileName of ["main", "kit", "menu", ...games, ...games.map(id => id + "-rules"), "game-host"]) {
    assert.doesNotMatch(file(base + fileName + ".js"), /\b(exec|hc|fetch|readTextFile|writeTextFile)\s*\(/);
  }
});

test("a future save survives even if Herdr reopens the game at startup", () => {
  const future = { v: 900, data: "future" };
  H.store.set("academy-arcade.sol.game", future);
  show("sol");
  assert.ok(rec.texts.some(t => t.includes("original is untouched")));
  click("save-close~btn");
  assert.deepEqual(H.store.get("academy-arcade.sol.game"), future);
});

test("Arcade follows Network Neighborhood in the same scrolling list, with or without spaces", () => {
  for (const count of [0, 1, 15]) {
    H.spaces = Array.from({ length: count }, (_, i) => ({ id: "sp" + i, name: "A space name that wraps " + i }));
    show("launcher");
    const icons = rec.byId.get("desktop").kids.map(child => child.__el.id);
    assert.equal(icons.length, count + 6);
    assert.deepEqual(icons.slice(-4), ["dk-mines", "dk-sol", "dk-net", "arcade-folder"]);
    click("dk-net");
    assert.equal(H.runs.at(-1)[0], "win98.network");
    click("arcade-folder");
    assert.equal(H.overlays.at(-1).props.role, "folder");
  }
  H.spaces = [];
});

test("Solitaire cannot record a win from a debug command", () => {
  const game = play("sol");
  const before = structuredClone(game.g);
  game.command("autowin", cx);
  assert.equal(game.won, false);
  assert.deepEqual(game.g, before);
});

const almostHome = () => [0, 1, 2, 3].map(suit =>
  Array.from({ length: suit === 3 ? 12 : 13 }, (_, i) => suit * 13 + i));

test("Solitaire finishes on a legal last card and deals again", () => {
  const game = play("sol");
  game.deal();
  Object.assign(game.g, { stock: [], waste: [51], home: almostHome(), tab: Array.from({length: 7}, () => []) });
  game.sendHome({type: "waste"}, cx);
  assert.ok(game.won);
  game.key({key: "f2"}, cx);
  assert.equal(game.g.stock.length, 24);
  assert.equal(game.won, false);
});

test("a won FreeCell deal does not reopen as a resumable game", () => {
  let game = play("freecell");
  game.start(108);
  game.g = { cols: Array.from({length: 8}, () => []), cells: [51, null, null, null], home: almostHome(), moves: 42 };
  const input = boardInput(game);
  input.tap(input.at("cell-0-0"));
  input.tap(input.at("home-spot-3"));
  assert.equal(game.won, true);
  const wins = game.stats().won;
  click("freecell-close~btn");
  assert.ok(!H.store.get("academy-arcade.freecell.game"));
  game = play("freecell");
  assert.equal(game.won, false);
  assert.equal(game.stats().won, wins);
});

test("Sudoku accepts a completed generated grid and restarts", () => {
  const game = play("sudoku");
  game.newGame();
  for (let i = 0; i < 81; i++) {
    game.sel = i;
    game.enter(game.solution[i], false);
  }
  assert.equal(game.won, true);
  game.key({key: "f2"}, cx);
  assert.equal(game.won, false);
  assert.ok(game.values.includes(0));
});

test("Reversi plays a full match, records one result and restarts", async () => {
  const R = await import(base + "reversi-rules.js");
  const game = play("reversi");
  game.request("beginner");
  game.request("new");
  const count = () => Object.values(game.stats().beginner).reduce((a,b) => a + b, 0);
  const before = count();
  for (let i = 0; !game.over && i < 60; i++) {
    if (game.turn === R.BLACK) game.place(R.legalMoves(game.board, R.BLACK)[0].i);
    else game.computer();
  }
  assert.ok(game.over);
  assert.equal(count(), before + 1);
  game.key({key: "f2"}, cx);
  assert.deepEqual(game.board, R.initialBoard());
});

test("Snake reaches a wall and starts a fresh run", () => {
  const game = play("snake");
  game.newGameNow(cx);
  game.start(cx);
  for (let i = 0; game.state === "playing" && i < 25; i++) game.tick(cx);
  assert.equal(game.state, "over");
  game.key({key: "f2"}, cx);
  assert.equal(game.state, "ready");
  assert.equal(game.g.score, 0);
});

test("Blockfall tops out, keeps the high score and starts over", () => {
  const game = play("blocks");
  game.newGame(cx);
  for (let i = 0; game.state === "play" && i < 25; i++) game.key({key: "space"}, cx);
  assert.equal(game.state, "over");
  const high = game.high.score;
  assert.ok(high > 0);
  game.key({key: "f2"}, cx);
  assert.equal(game.state, "play");
  assert.equal(game.g.score, 0);
  assert.equal(game.high.score, high);
});

function withViewport(width, height, scale, check) {
  const view = window.viewport_size;
  window.viewport_size = () => ({ width, height });
  H.store.set("win98.scale", scale);
  try { check(play("freecell")); }
  finally {
    assert.equal(H.store.get("win98.scale"), scale);
    H.store.delete("win98.scale");
    window.viewport_size = view;
  }
}

test("Large Fonts keeps full-size cards, status and taskbar at 1440 × 890", () => {
  withViewport(1440, 890, 2, f => {
    const table = rec.byId.get("freecell-table").calls;
    assert.equal(rec.byId.get("freecell-title").calls.h[0], 36);
    assert.equal(rec.byId.get("freecell-col-0-0").calls.w[0], 142);
    assert.ok(table.h[0] + 2 * 64 + 2 * 56 <= 890);
    assert.ok(rec.texts.some(t => t.startsWith("Cards left:")));
    f.g.cols[0] = Array.from({length: 19}, (_, i) => i);
    reset();
    f.render(cx);
    const last = rec.byId.get("freecell-col-0-18").calls;
    assert.ok(last.top[0] + last.h[0] <= table.h[0]);
  });
});

test("FreeCell keeps normal geometry and adapts to resizing without changing the deal", () => {
  withViewport(870, 625, 1, f => {
    const table = () => rec.byId.get("freecell-table").calls;
    assert.deepEqual([table().w[0], table().h[0]], [644, 430]);
    const before = structuredClone(f.g);
    window.viewport_size = () => ({ width: 610, height: 475 });
    reset();
    f.render(cx);
    assert.ok(table().w[0] + 6 <= 610 && table().h[0] + 64 + 56 <= 475);
    assert.deepEqual(f.g, before);
  });
});

test("Large Fonts at 900 × 650 maps drag offsets and releases to the drawn free cell", () => {
  withViewport(900, 650, 2, f => {
    f.start(42);
    reset();
    f.render(cx);
    const card = rec.byId.get("freecell-col-0-6"), cell = rec.byId.get("freecell-cell-spot-3").calls;
    const table = rec.byId.get("freecell-table");
    assert.ok(table.calls.w[0] + 12 <= 900 && table.calls.h[0] + 128 + 112 <= 650);
    const k = card.calls.w[0] / 71;
    const bounds = { x: 28, y: 110 };
    const event = (item) => ({ bounds, position: { x: bounds.x + item.left[0] + 5*k, y: bounds.y + item.top[0] + 8*k }, pressed_button: "left" });
    table.on["on_mouse_down:left"](event(card.calls), cx);
    table.on.on_window_mouse_move(event(cell), cx);
    assert.ok(Math.abs(f.drag.x * k - cell.left[0]) < 0.01);
    table.on.on_window_mouse_up(event(cell), cx);
    assert.equal(f.history.length, 1);
    assert.notEqual(f.g.cells[3], null);
    f.undo();
    assert.equal(f.g.moves, 0);
  });
});

// Hit the board in window coordinates, including a redraw between press and
// release. No test here calls a move helper in place of a pointer event.
function boardInput(f) {
  const draw = () => { reset(); f.render(cx); };
  const at = (id, y = 7) => {
    const a = rec.byId.get('freecell-' + id).calls;
    return { x: a.left[0] + a.w[0] / 2, y: a.top[0] + y };
  };
  const emit = (name, position, extra = {}) => {
    const bounds = { x: 167, y: 92 };
    const e = { bounds, position: { x: bounds.x + position.x, y: bounds.y + position.y },
      local_position: position, pressed_button: "left", ...extra };
    rec.byId.get("freecell-table").on[name](e, cx);
    draw();
  };
  const down = p => emit("on_mouse_down:left", p);
  const move = p => emit("on_window_mouse_move", p);
  const up = p => emit("on_window_mouse_up", p);
  draw();
  return { at, down, move, up, draw, tap(p) { down(p); up(p); } };
}

function exampleDeal(f) {
  f.start(363503);
  const input = boardInput(f);
  for (const [src,dst] of [["1-6","4-5"],["4-5","3-6"],["5-4","2-6"]]) {
    input.tap(input.at("col-"+src));
    input.tap(input.at("col-"+dst));
  }
  assert.equal(f.g.moves, 3);
  return input;
}

test("Hint opens the ace in two steps instead of swapping identical ranks", () => {
  const f = play("freecell");
  const ui = exampleDeal(f);
  click("freecell-hint~btn");
  ui.draw();
  assert.equal(f.g.moves, 3);
  assert.deepEqual(f.pick, { type: "col", i: 0, n: 6 });
  assert.match(f.msg,/A hearts/);
  ui.tap(ui.at("cell-spot-0"));
  assert.equal(f.g.cells[0],31);
  f.key({key:"h"}, cx);
  ui.draw();
  assert.deepEqual(f.pick, { type: "col", i: 0, n: 5 });
  ui.tap(ui.at("cell-spot-1"));
  assert.deepEqual(f.g.cells, [31,44,null,null]);
  assert.deepEqual(f.g.home[0], [0]);
  assert.equal(f.g.cols[0].at(-1),45);
});

test("clicking the visible nine selects both cards, shows their legal destination and supports Undo", () => {
  const f = play("freecell");
  const ui = exampleDeal(f);
  ui.tap(ui.at("col-2-7"));
  assert.deepEqual(f.pick, { type: "col", i: 2, n: 7 });
  assert.ok(rec.byId.has("freecell-selected-col-2"));
  assert.ok(rec.byId.has("freecell-target-col-6"));
  assert.ok(!rec.byId.has("freecell-target-cell-0"));
  ui.tap(ui.at("col-6-5", 45));
  assert.deepEqual(f.g.cols[6].slice(-3), [48, 8, 46]);
  click("freecell-undo~btn");
  assert.equal(f.g.moves, 3);
});

test("drop the eight alone without silently adding the nine or redirecting to another cell", () => {
  const f = play("freecell");
  const ui = exampleDeal(f);
  const from = ui.at("col-2-8", 42), wrong = ui.at("col-6-5", 45);
  ui.down(from); ui.move(wrong); ui.up(wrong);
  assert.equal(f.g.moves, 3);
  assert.ok(f.msg);
  const cell = ui.at("cell-spot-2", 40);
  ui.down(from); ui.move({ x: -3, y: 14 }); ui.move(cell); ui.up(cell);
  assert.equal(f.g.cells[2], 46);
  assert.equal(f.g.cols[2].at(-1), 8);
  ui.tap(cell); ui.tap(ui.at("col-2-7", 25));
  assert.equal(f.g.cols[2].at(-1), 46);
});

test("covered cards, a cancelled drag and a release outside never substitute a different card", () => {
  const f = play("freecell");
  const ui = exampleDeal(f);
  ui.tap(ui.at("col-2-0"));
  assert.equal(f.pick, null);
  assert.match(f.msg, /bottom|covered/i);
  const from = ui.at("col-2-7"), to = ui.at("col-6-5");
  ui.down(from); ui.move(to); ui.up({x: to.x, y: 500});
  assert.equal(f.g.moves, 3);
  ui.down(from); ui.move(to); f.key({ key: "escape" }, cx); ui.up(to);
  assert.equal(f.g.moves, 3);
  ui.down(from); ui.move(to); ui.up(to);
  assert.equal(f.g.moves, 4);
});

test("Hint and selection of an exposed strip work at both Large Fonts sizes", () => {
  for (const [w,h] of [[1440,890],[900,650]]) withViewport(w,h,2,f => {
    const ui = exampleDeal(f);
    ui.tap(ui.at("col-2-7"));
    assert.deepEqual(f.pick, { type: "col", i: 2, n: 7 });
    ui.tap(ui.at("col-2-8"));
    assert.deepEqual(f.pick, { type: "col", i: 2, n: 8 });
    ui.tap(ui.at("col-2-8"));
    assert.equal(f.pick, null);
    f.key({key:"h"}, cx);
    ui.draw();
    ui.tap(ui.at("cell-spot-0"));
    assert.equal(f.g.cells[0],31);
    H.store.clear();
    H.store.set("win98.scale", 2);
  });
});

function freecellSettings() {
  rec.byId.get("freecell-menu-1").on["on_mouse_down:left"]({ bounds: {x: 2, y: 3, height: 18} }, cx);
  return H.overlays.at(-1).props.items;
}

test("FreeCell Settings handles the two checkmarks independently and remembers them", () => {
  let f = play("freecell");
  const ui = boardInput(f);
  assert.deepEqual(freecellSettings().map(i => i.checked), [true, false]);
  assert.ok(rec.byId.has("freecell-limit"));
  assert.ok(!rec.byId.has("freecell-lesson"));
  assert.ok(rec.texts.includes("Max 5 cards"));
  const [indicator] = freecellSettings();
  perform(indicator.act);
  const jobs = [];
  f.render({ ...cx, timer: { after: (_, cb) => jobs.push(cb) } });
  jobs.forEach(j => j(cx));
  ui.draw();
  assert.ok(!rec.byId.has("freecell-limit"));
  f = play("freecell");
  assert.deepEqual(freecellSettings().map(i => i.checked), [false, false]);
  const [,tutorial] = freecellSettings();
  assert.equal(tutorial.act.shared[1].cmd, "tutorial");
  f.command("tutorial");
  f = play("freecell");
  assert.deepEqual(freecellSettings().map(i => i.checked), [false, true]);
  assert.ok(rec.byId.has("freecell-lesson"));
  f.command("indicator");
  f = play("freecell");
  assert.deepEqual(freecellSettings().map(i => i.checked), [true, true]);
  f.command("tutorial");
  f = play("freecell");
  assert.deepEqual(freecellSettings().map(i => i.checked), [true, false]);
});

test("a blocked four-card move explains the limit for both click and drag, even with the indicator off", async () => {
  const R = await import(base + "freecell-rules.js");
  const f = play("freecell");
  f.g = R.practice(4).g;
  const before = structuredClone(f.g);
  const ui = boardInput(f);
  assert.ok(rec.texts.includes("Max 3 cards"));
  const from = ui.at("col-0-3"), to = ui.at("col-7-5");
  ui.tap(from); ui.tap(to);
  assert.match(f.msg, /4 selected.*Limit 3.*Free a cell/);
  assert.equal(f.pick, null);
  assert.deepEqual(f.g, before);
  f.command("indicator");
  ui.down(from); ui.move(to); ui.up(to);
  assert.ok(!rec.byId.has("freecell-limit"));
  assert.match(f.msg, /4 selected.*Limit 3/);
  assert.deepEqual(f.g, before);
  assert.equal(f.history.length, 0);
});

test("practice follows simulated pointer events, explains a failed move, finishes and restores the live deal", () => {
  const f = play("freecell");
  exampleDeal(f);
  const key = "academy-arcade.freecell.game";
  const before = structuredClone(H.store.get(key));
  const stats = structuredClone(f.stats());
  f.command("tutorial");
  const ui = boardInput(f);
  const moves = [
    ["col-0-6", "cell-spot-0"], ["col-0-5","cell-spot-1"],
    ["col-3-6","col-0-3"], ["col-5-3","col-3-4"],
    ["col-0-3","col-7-5"], ["col-5-1","cell-spot-2"],
    ["col-5-0","col-4-4"], ["col-0-3","col-7-5"],
  ];
  for (const [i,[a,b]] of moves.entries()) {
    assert.equal(f.lesson.step,i);
    const start = ui.at(a), end = ui.at(b);
    const old = structuredClone(f.g);
    if (i % 2) { ui.down(start); ui.move(end); ui.up(end); }
    else { ui.tap(start); ui.tap(end); }
    if (i === 4) {
      assert.match(f.msg,/Limit 3/);
      assert.deepEqual(f.g,old);
    }
    if (i === 6) assert.ok(rec.texts.includes("Max 4 on card, 2 on empty"));
    assert.deepEqual(H.store.get(key),before);
    assert.deepEqual(f.stats(),stats);
  }
  assert.equal(f.lesson.step,8);
  assert.deepEqual(f.g.cols[7].slice(-5), [20,45,18,30,3]);
  click("freecell-finish~btn");
  assert.equal(f.lesson,null);
  assert.equal(f.n,363503);
  assert.deepEqual(f.g,before.g);
  assert.deepEqual(f.history,before.history);
  f.undo();
  assert.equal(f.g.moves,2);
});

test("wrong actions, undo, restart and close inside practice cannot affect a player's game or losses", () => {
  let f = play("freecell");
  f.start(42);
  const saved = structuredClone(H.store.get("academy-arcade.freecell.game"));
  f.command("tutorial");
  const ui = boardInput(f);
  ui.tap(ui.at("col-1-5"));
  assert.match(f.msg,/yellow/);
  ui.tap(ui.at("col-0-6")); ui.tap(ui.at("cell-spot-2"));
  assert.equal(f.lesson.step,0);
  f.hint(); ui.tap(ui.at("cell-spot-0"));
  assert.equal(f.lesson.step,1);
  f.command("new"); f.command("select"); f.command("play",123);
  f.command("exit");
  f = play("freecell");
  assert.equal(f.lesson.step,1);
  f.undo();
  assert.equal(f.lesson.step,0);
  f.command("restart");
  f.command("tutorial");
  assert.equal(f.n,42);
  assert.deepEqual(f.g,saved.g);
  assert.deepEqual(H.store.get("academy-arcade.freecell.game"),saved);
  assert.equal(f.stats().lost,0);
});

test("Large Fonts practice fits at 900 by 650 and 1440 by 890 including the instruction panel", () => {
  for (const [w,h] of [[900,650],[1440,890]]) withViewport(w,h,2,f => {
    f.command("tutorial");
    const ui = boardInput(f);
    const table = rec.byId.get("freecell-table").calls;
    assert.ok(table.h[0] + rec.byId.get("freecell-lesson").calls.h[0] + 128 + 112 <= h);
    ui.tap(ui.at("col-0-6")); ui.tap(ui.at("cell-spot-0"));
    assert.equal(f.lesson.step,1);
    click("freecell-finish~btn");
  });
});
