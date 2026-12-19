// Snake: a snake on a timer in a sunken Win98
// well. Arrow keys or WASD steer, P or Space pauses, F2 starts over. The
// rules (moves, walls, growth, food) are snake-rules.js; this is the view.
// Kept: <host>.snake.options { speed, wrap }, .high { "<speed>[-wrap]": n },
// .last { score, speed, wrap, at }, .game (the game in play, so a reload of the
// mod keeps it; it comes back paused); menu requests come through .req.

import { HOST } from "./game-host.js";
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, window as appWindow } from "herdr";
import { unit, root, C, bevel, win, well, icon, label, own, apps, setApp, openMenu, openDialog, sfx } from "./kit.js";
import { COLS, ROWS, SPEEDS, newGame, step, turn, interval, saveGame, restoreGame } from "./snake-rules.js";

const KEY = "snake";
const GAME = `${HOST.mod}.${KEY}.game`;
const CELL = 12;
const LEVELS = ["slow", "normal", "fast"];
const NAMES = { slow: "Slow", normal: "Normal", fast: "Fast" };
const STEER = { left: "left", right: "right", up: "up", down: "down", a: "left", d: "right", w: "up", s: "down" };
const PAL = { board: "#000000", hi: "#00ff00", body: "#008000", head: "#00c000", dead: "#ff0000", deadHi: "#ff8080", food: "#ff0000", foodDark: "#800000", stem: "#808000" };
// Eyes (2x2 px) inside the head, by the way it faces.
const EYES = { right: [[7, 2], [7, 7]], left: [[3, 2], [3, 7]], up: [[2, 3], [7, 3]], down: [[2, 7], [7, 7]] };

const HELP = [
  "Steer the snake with the arrow keys or W, A, S and D.",
  "Eat the red food to grow and score: 5 points on Slow,\n10 on Normal, 15 on Fast. The snake speeds up a little\nas it grows.",
  "A wall or the snake's own body ends the game. With Wrap\nEdges on, the snake comes out on the other side.",
  "P or Space pauses; F2 starts a new game. The game\npauses by itself when its window is minimised or\nloses the keyboard.",
].join("\n\n");

export default class Snake {
  init(_props, cx) {
    this.acx = cx;
    this.focus = cx.focus_handle();
    const o = shared(`${HOST.mod}.${KEY}.options`) ?? {};
    this.options = { speed: LEVELS.includes(o.speed) ? o.speed : "normal", wrap: Boolean(o.wrap) };
    this.req = shared(`${HOST.mod}.${KEY}.req`)?.t;
    this.wasOpen = false;
    this.seenFocus = false;
    // F2 is the app's (rename a tab); a binding of our own, deeper in, comes first.
    try {
      cx.bind_keys([{ keystroke: "f2", action: HOST.snakeNew, context: HOST.snakeContext }]);
    } catch {}
    const kept = restoreGame(shared(GAME));
    if (kept && kept.speed === this.options.speed && kept.wrap === this.options.wrap) {
      this.g = kept;
      this.state = "paused";
      this.newHigh = false;
    } else this.reset();
    if (apps()[KEY] === "open") this.focus.focus();
  }

  // ---- state

  save() {
    setShared(`${HOST.mod}.${KEY}.options`, this.options);
  }

  highKey() {
    return `${this.options.speed}${this.options.wrap ? "-wrap" : ""}`;
  }

  high() {
    return Number((shared(`${HOST.mod}.${KEY}.high`) ?? {})[this.highKey()]) || 0;
  }

  stopTimer() {
    this.timer?.cancel();
    this.timer = null;
  }

  // ---- the kept game: written at most once a second, from a timer, while a game is on

  changed() { this.dirty = true; }

  autosave(cx) {
    if (!this.dirty || this.saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - (this.savedAt ?? 0)));
    this.saveTimer = cx.timer.after(wait, () => {
      this.saveTimer = null;
      if (!this.dirty) return;
      this.dirty = false;
      this.savedAt = Date.now();
      if (this.state === "playing" || this.state === "paused") setShared(GAME, saveGame(this.g));
    });
  }

  /** A new game, or one over: nothing is kept. */
  forget() {
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (shared(GAME) != null) setShared(GAME, null);
  }

  reset() {
    this.stopTimer();
    this.forget();
    this.g = newGame({ cols: COLS, rows: ROWS, speed: this.options.speed, wrap: this.options.wrap });
    this.state = "ready"; // ready | playing | paused | over
    this.newHigh = false;
  }

  schedule(cx) {
    this.stopTimer();
    this.timer = cx.timer.after(interval(this.g.speed, this.g.snake.length), (cx) => this.tick(cx));
  }

  start(cx) {
    this.state = "playing";
    this.seenFocus = this.focus.is_focused();
    this.schedule(cx);
  }

  pause() {
    if (this.state !== "playing") return;
    this.stopTimer();
    this.state = "paused";
    if (HOST.resumeOnClose) setShared(GAME, saveGame(this.g));
    this.changed();
  }

  /** Whether the player can see and steer: the window shown and active, and the keyboard ours. */
  attentive() {
    if (apps()[KEY] !== "open") return false;
    const win = appWindow();
    if (win?.visible === false || win?.active === false) return false;
    // Only trust the focus handle once it has said yes in this game.
    if (this.focus.is_focused()) this.seenFocus = true;
    else if (this.seenFocus) return false;
    return true;
  }

  tick(cx) {
    this.timer = null;
    if (this.state !== "playing") return;
    if (!this.attentive()) {
      this.pause();
      cx.notify();
      return;
    }
    const r = step(this.g);
    if (r.event === "dead" || r.event === "won") this.finish(r.event);
    else { this.changed(); this.schedule(cx); }
    cx.notify();
  }

  finish(event) {
    this.stopTimer();
    this.state = "over";
    this.forget();
    const score = this.g.score;
    setShared(`${HOST.mod}.${KEY}.last`, { score, speed: this.options.speed, wrap: this.options.wrap, at: Date.now() });
    if (score > this.high()) {
      setShared(`${HOST.mod}.${KEY}.high`, { ...(shared(`${HOST.mod}.${KEY}.high`) ?? {}), [this.highKey()]: score });
      this.newHigh = true;
    }
    sfx(event === "won" || this.newHigh ? "tada" : "chord");
  }

  /** Gives the keyboard back to the board after a menu or a dialog took it. */
  refocus(ms = 60) {
    try {
      this.acx.timer.after(ms, (cx) => {
        if (apps()[KEY] === "open") this.focus.focus();
        cx.notify();
      });
    } catch {}
  }

  // ---- input

  key(e, cx) {
    const m = e.modifiers ?? {};
    if (m.platform || m.control || m.alt) return;
    const k = String(e.key ?? "").toLowerCase();
    if (k === "f2") return this.newGameNow(cx);
    if (STEER[k]) {
      if (this.state === "over") return;
      if (turn(this.g, STEER[k])) this.changed();
      if (this.state === "ready" || this.state === "paused") this.start(cx);
      cx.notify();
      return;
    }
    if (e.is_held) return;
    if (k === "space" || k === "p") {
      if (this.state === "playing") this.pause();
      else if (this.state === "ready" || this.state === "paused") this.start(cx);
      else if (k === "space") this.reset();
      cx.notify();
    } else if (k === "escape") {
      this.pause();
      cx.notify();
    } else if (k === "enter" && this.state === "over") {
      this.reset();
      cx.notify();
    }
  }

  newGameNow(cx) {
    this.reset();
    this.focus.focus();
    cx.notify();
  }

  request(cmd) {
    if (LEVELS.includes(cmd)) {
      this.options.speed = cmd;
      this.save();
      this.reset();
    } else if (cmd === "wrap") {
      this.options.wrap = !this.options.wrap;
      this.save();
      this.reset();
    } else if (cmd === "new") this.reset();
    else if (cmd === "pause") {
      if (this.state === "playing") this.pause();
      else if (this.state === "paused") {
        // Resume once the keyboard is back, so the first step doesn't pause again.
        this.state = "playing";
        this.seenFocus = false;
        try {
          this.acx.timer.after(80, (cx) => {
            if (this.state === "playing" && !this.timer) this.schedule(cx);
          });
        } catch {}
      }
    } else if (cmd === "high") {
      const highs = shared(`${HOST.mod}.${KEY}.high`) ?? {};
      const line = (lv, wrap) => `${NAMES[lv]}${wrap ? ", wrap edges" : ""}: ${Number(highs[`${lv}${wrap ? "-wrap" : ""}`]) || 0}`;
      openDialog("message", { title: "Snake High Scores", icon: "info", text: [...LEVELS.map((lv) => line(lv, false)), "", ...LEVELS.map((lv) => line(lv, true))].join("\n") });
      return;
    } else if (cmd === "exit") {
      this.close();
      return;
    }
    this.refocus();
  }

  close() {
    this.stopTimer();
    if (HOST.resumeOnClose) {
      this.pause();
      this.saveTimer?.cancel();
      this.saveTimer = null;
      if (this.state === "paused") setShared(GAME, saveGame(this.g));
    } else this.reset();
    setApp(KEY, null);
  }

  // ---- menus

  menuItems(help) {
    if (help)
      return [
        { label: "&How to Play...", act: { dialog: { kind: "message", title: "How to Play Snake", icon: "info", width: 380, text: HELP } } },
        { sep: true },
        { label: "&About Snake...", act: { dialog: { kind: "message", title: "About Snake", icon: "info", text: "Snake\n" + HOST.product + "\n\nSteer, eat, grow, and keep off the walls and your own tail." } } },
      ];
    const item = (name, cmd, extra = {}) => ({ label: name, ...extra, act: { shared: [`${HOST.mod}.${KEY}.req`, { cmd, t: Date.now() }] } });
    return [
      item("&New", "new", { shortcut: "F2" }),
      item("&Pause", "pause", { shortcut: "P", checked: this.state === "paused", disabled: this.state === "ready" || this.state === "over" }),
      { sep: true },
      ...LEVELS.map((lv) => item(`&${NAMES[lv]}`, lv, { radio: lv === this.options.speed })),
      { sep: true },
      item("&Wrap Edges", "wrap", { checked: this.options.wrap }),
      { sep: true },
      item("&High Score...", "high"),
      { sep: true },
      item("E&xit", "exit"),
    ];
  }

  menuBar(u) {
    return own(
      h_flex()
        .flex_none()
        .h(u(18))
        .items_center()
        .children(
          ["&Game", "&Help"].map((name, i) =>
            bevel(u, shared(HOST.menuOwner) === `${KEY}-${i}` ? "well" : "flat", label(name), { pad: [0, 6] })
              .id(`${KEY}-menu-${i}`)
              .h(u(18))
              .justify_center()
              .on_mouse_down("left", (e, cx) => {
                cx.stop_propagation();
                if (i === 0) this.pause();
                const b = e.bounds;
                openMenu(this.menuItems(i === 1), b ? { x: b.x, y: b.y + b.height } : undefined, { owner: `${KEY}-${i}` });
                cx.notify();
              }),
          ),
        ),
    );
  }

  // ---- drawing

  rect(u, x, y, w, h, color) {
    return div().absolute().left(u(x)).top(u(y)).w(u(w)).h(u(h)).bg(color);
  }

  segment(u, c, head) {
    const dead = head && this.state === "over" && this.g.over !== "won";
    const x = c.x * CELL;
    const y = c.y * CELL;
    let inner = div()
      .absolute()
      .left(u(1))
      .top(u(1))
      .w(u(CELL - 2))
      .h(u(CELL - 2))
      .bg(dead ? PAL.dead : head ? PAL.head : PAL.body);
    if (head) inner = inner.children(EYES[this.g.dir].map(([ex, ey]) => this.rect(u, ex - 1, ey - 1, 2, 2, "#000000")));
    return this.rect(u, x, y, CELL - 1, CELL - 1, dead ? PAL.deadHi : PAL.hi).child(inner);
  }

  food(u, f) {
    const x = f.x * CELL;
    const y = f.y * CELL;
    return div()
      .absolute()
      .left(u(x))
      .top(u(y))
      .w(u(CELL))
      .h(u(CELL))
      .children([
        this.rect(u, 3, 3, 7, 7, PAL.foodDark),
        this.rect(u, 2, 4, 8, 5, PAL.food),
        this.rect(u, 3, 3, 6, 7, PAL.food),
        this.rect(u, 4, 4, 1, 2, "#ffffff"),
        this.rect(u, 6, 1, 1, 2, PAL.stem),
        this.rect(u, 7, 1, 2, 1, PAL.body),
      ]);
  }

  message(u) {
    let lines = null;
    if (this.state === "ready") lines = [["Snake", true], ["Press an arrow key or W A S D to start."], ["P or Space pauses."]];
    else if (this.state === "paused") lines = [["Paused", true], ["Press P or Space to go on."]];
    else if (this.state === "over") {
      lines = [[this.g.over === "won" ? "You filled the board!" : "Game over", true], [`Score: ${this.g.score}`]];
      if (this.newHigh) lines.push(["A new high score!"]);
      lines.push(["Press F2 or Space for a new game."]);
    }
    if (!lines) return null;
    const box = bevel(
      u,
      "raised",
      v_flex()
        .items_center()
        .gap(u(3))
        .children(lines.map(([text, bold]) => label(text, { bold, noAccess: true }))),
      { pad: [8, 12], bg: C.face },
    ).flex_none();
    // Above the middle row, where the snake starts, so it stays in sight.
    return div().absolute().top(0).left(0).size_full().flex().flex_col().items_center().pt(u(24)).child(box);
  }

  board(u) {
    const g = this.g;
    const children = [];
    if (g.food) children.push(this.food(u, g.food));
    for (let i = g.snake.length - 1; i >= 0; i--) children.push(this.segment(u, g.snake[i], i === 0));
    const msg = this.message(u);
    if (msg) children.push(msg);
    const field = div()
      .relative()
      .flex_none()
      .w(u(COLS * CELL))
      .h(u(ROWS * CELL))
      .bg(PAL.board)
      .overflow_hidden()
      .children(children);
    return bevel(u, "field", field, { pad: 0, bg: PAL.board })
      .flex_none()
      .id(`${KEY}-board`)
      .on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        this.focus.focus();
        cx.notify();
      });
  }

  status(u) {
    const state = { ready: "Ready", playing: NAMES[this.options.speed], paused: "Paused", over: "Game over" }[this.state];
    return h_flex()
      .flex_none()
      .gap(u(2))
      .child(well(u, label(`Score: ${this.g.score}`, { noAccess: true })).flex_1())
      .child(well(u, label(`High: ${this.high()}`, { noAccess: true })).flex_1())
      .child(well(u, label(`${state}${this.options.wrap ? ", wrap" : ""}`, { noAccess: true })).w(u(96)).flex_none());
  }

  render(cx) {
    const req = shared(`${HOST.mod}.${KEY}.req`);
    if (req && req.t !== this.req) {
      this.req = req.t;
      this.request(req.cmd);
    }
    this.autosave(cx);
    const open = apps()[KEY] === "open";
    if (!open) {
      this.pause();
      this.wasOpen = false;
      return div();
    }
    if (!this.wasOpen) {
      this.wasOpen = true;
      this.refocus(0);
    }
    const u = unit();
    const body = own(v_flex().flex_none().p(u(5)).gap(u(4)).child(this.board(u)));
    return root(
      u,
      win(u, {
        id: KEY,
        title: "Snake",
        icon: icon(u, "snake", 16),
        w: COLS * CELL + 22,
        controls: [
          ["min", () => { this.pause(); setApp(KEY, "min"); }, "Minimize"],
          ["close", () => this.close(), "Close"],
        ],
        menu: this.menuBar(u),
        body,
        status: this.status(u),
      }),
    )
      .id(`${KEY}-window`)
      .key_context(HOST.snakeContext)
      .track_focus(this.focus)
      .on_key_down((e, cx) => this.key(e, cx))
      .on_action(HOST.snakeNew, (_e, cx) => this.newGameNow(cx));
  }
}
