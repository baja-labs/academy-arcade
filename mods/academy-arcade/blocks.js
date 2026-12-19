// Blockfall: a falling-blocks puzzle in a Win98 window. The rules (well,
// pieces, kicks, lines, scoring, the bag) are blocks-rules.js; this is the
// window, the keys, the clock, the menus and the high score.
// Kept: <host>.blocks.start, .high, and .game (the game in play, so a reload
// of the mod keeps it; it comes back paused).

import { HOST } from "./game-host.js";
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, window as appWindow } from "herdr";
import { unit, root, C, bevel, win, icon, label, own, well, apps, setApp, openMenu, openDialog, sfx } from "./kit.js";
import * as R from "./blocks-rules.js";

const KEY = "blocks";
const CONTEXT = HOST.resumeOnClose ? "ArcadeBlockfall" : "Blockfall";
const NEW = HOST.resumeOnClose ? "arcade_blocks_new" : "blockfall_new";
const PAUSE = HOST.resumeOnClose ? "arcade_blocks_pause" : "blockfall_pause";
const REQ = `${HOST.mod}.blocks.req`;
const GAME = `${HOST.mod}.blocks.game`;
const CELL = 16;
const MINI = 12;
const TICK = 20;
const LOCK_MS = 500;
const STARTS = [1, 5, 10];

// Our own palette, from Win98's system colours.
const FACE = { I: "#008080", O: "#808000", T: "#800000", S: "#000080", Z: "#008000", J: "#800080", L: "#808080" };

function mix(hex, to, t) {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
const TONE = Object.fromEntries(Object.entries(FACE).map(([k, c]) => [k, { face: c, hi: mix(c, "#ffffff", 0.55), lo: mix(c, "#000000", 0.55) }]));

/** One block: a small raised bevel, 2 px light on top and left, 2 px dark below and right. */
function block(u, kind, x, y, size) {
  const t = TONE[kind];
  const b = size >= 14 ? 2 : 1;
  return div().absolute().left(u(x)).top(u(y)).w(u(size)).h(u(size)).bg(t.hi)
    .child(div().absolute().left(u(b)).top(u(b)).w(u(size - b)).h(u(size - b)).bg(t.lo))
    .child(div().absolute().left(u(b)).top(u(b)).w(u(size - 2 * b)).h(u(size - 2 * b)).bg(t.face));
}

function ghostBlock(u, kind, x, y) {
  return div().absolute().left(u(x + 1)).top(u(y + 1)).w(u(CELL - 2)).h(u(CELL - 2)).border(u(1)).border_color(TONE[kind].hi);
}

export default class Blockfall {
  init(_p, cx) {
    this.focus = cx.focus_handle();
    this.req = shared(REQ)?.t;
    this.start = STARTS.includes(shared(`${HOST.mod}.blocks.start`)) ? shared(`${HOST.mod}.blocks.start`) : 1;
    this.high = shared(`${HOST.mod}.blocks.high`) ?? { score: 0, lines: 0, level: 0 };
    this.shown = apps()[KEY];
    this.timer = null;
    // F2 and Escape are the app's elsewhere; bound in our own context they come to us first.
    try {
      cx.bind_keys([
        { keystroke: "f2", action: NEW, context: CONTEXT },
        { keystroke: "escape", action: PAUSE, context: CONTEXT },
      ]);
    } catch {}
    const kept = R.restoreGame(shared(GAME));
    if (kept) {
      this.stop();
      this.g = kept;
      this.state = "paused";
      this.why = "reload"; // a click or P goes on
      this.hadFocus = false;
      this.due = Date.now() + R.fallMs(this.g.level);
      this.wantFocus = true;
    } else this.reset();
  }

  // ---- the kept game: written at most once a second, from a timer, while a game is on

  changed() { if (this.state !== "over") this.dirty = true; }

  autosave(cx) {
    if (!this.dirty || this.saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - (this.savedAt ?? 0)));
    this.saveTimer = cx.timer.after(wait, () => {
      this.saveTimer = null;
      if (!this.dirty) return;
      this.dirty = false;
      this.savedAt = Date.now();
      if (this.state !== "over" && !this.g.over) setShared(GAME, R.saveGame(this.g));
    });
  }

  /** A new game, or one over: nothing is kept. */
  forget() {
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (shared(GAME) != null) setShared(GAME, null);
  }

  // ---- the game

  reset() {
    this.stop();
    this.forget();
    this.g = R.newGame(this.start);
    this.state = "play"; // play | paused | over
    this.why = null; // why paused: key | focus | min
    this.hadFocus = false;
    this.due = Date.now() + R.fallMs(this.g.level);
    this.wantFocus = true;
  }

  stop() { this.timer?.cancel(); this.timer = null; }

  run(cx) {
    if (this.timer || this.state !== "play" || apps()[KEY] !== "open") return;
    this.due = Math.max(this.due, Date.now() + 1);
    this.timer = cx.timer.every(TICK, (cx) => this.step(cx));
  }

  interval() {
    const ms = R.fallMs(this.g.level);
    return R.grounded(this.g) ? Math.max(ms, LOCK_MS) : ms;
  }

  step(cx) {
    if (this.state !== "play" || apps()[KEY] !== "open") { this.stop(); return; }
    const win = appWindow();
    const inactive = win?.active === false || win?.visible === false;
    if (inactive || !this.focus.is_focused()) {
      if (inactive || this.hadFocus || Date.now() >= this.due) {
        this.pause("focus");
        cx.notify();
      }
      return;
    }
    this.hadFocus = true;
    const now = Date.now();
    if (now < this.due) return;
    this.changed();
    this.after(R.tick(this.g));
    this.due = now + this.interval();
    cx.notify();
  }

  /** What follows a move that may have locked a piece. */
  after(result) {
    if (result === "locked" && this.g.last) sfx(this.g.last === 4 ? "tada" : "ding");
    if (result === "over") this.gameOver();
  }

  gameOver() {
    this.state = "over";
    this.stop();
    this.forget();
    sfx("chord");
    if (this.g.score > (this.high.score ?? 0)) {
      this.high = { score: this.g.score, lines: this.g.lines, level: this.g.level, start: this.g.start, date: new Date().toISOString().slice(0, 10) };
      setShared(`${HOST.mod}.blocks.high`, this.high);
    }
  }

  pause(why) {
    if (this.state !== "play") return;
    this.state = "paused";
    this.why = why;
    this.stop();
    if (HOST.resumeOnClose) {
      this.saveTimer?.cancel();
      this.saveTimer = null;
      this.dirty = false;
      setShared(GAME, R.saveGame(this.g));
    }
  }

  resume(cx) {
    if (this.state !== "paused") return;
    this.state = "play";
    this.why = null;
    this.hadFocus = false;
    this.due = Date.now() + this.interval();
    this.run(cx);
  }

  togglePause(cx) {
    if (this.state === "play") this.pause("key");
    else this.resume(cx);
  }

  /** Takes the keyboard. focus() is refused during render, so a render asks for it on the next turn. */
  grab(cx) {
    try { this.focus.focus(); } catch {
      cx?.timer.after(1, (cx) => { try { this.focus.focus(); } catch {} cx.notify(); });
    }
  }

  newGame(cx) {
    this.reset();
    this.wantFocus = false;
    this.grab(cx);
    this.run(cx);
  }

  /** F2, P and Escape may arrive both as a key and as our bound action: act once. */
  once(name) {
    const now = Date.now();
    if (this.last?.name === name && now - this.last.t < 80) return false;
    this.last = { name, t: now };
    return true;
  }

  key(e, cx) {
    const k = e.key;
    if (k === "f2") { if (this.once("new")) this.newGame(cx); cx.stop_propagation(); cx.notify(); return; }
    if (k === "p" || k === "escape") { if (!e.is_held && this.once("pause")) this.togglePause(cx); cx.stop_propagation(); cx.notify(); return; }
    if (this.state !== "play") return;
    const g = this.g;
    let used = true;
    const wasGrounded = R.grounded(g);
    if (k === "left") R.shift(g, -1);
    else if (k === "right") R.shift(g, 1);
    else if (k === "down") { const r = R.softDrop(g); this.after(r); this.due = Date.now() + this.interval(); }
    else if (k === "up" || k === "x") { if (!e.is_held) R.turn(g, 1); }
    else if (k === "z") { if (!e.is_held) R.turn(g, -1); }
    else if (k === "space") { if (!e.is_held) { this.after(R.hardDrop(g)); this.due = Date.now() + this.interval(); } }
    else used = false;
    if (!used) return;
    this.changed();
    // A piece that walks off a ledge falls on the usual beat; one that lands gets its lock time.
    if (!wasGrounded && R.grounded(g)) this.due = Math.max(this.due, Date.now() + LOCK_MS);
    cx.stop_propagation();
    cx.notify();
  }

  leave(state) {
    if (HOST.resumeOnClose || state) this.pause("min");
    else this.reset();
    setApp(KEY, state);
  }

  // ---- menus

  request(cmd, cx) {
    if (cmd === "new") this.newGame(cx);
    else if (cmd === "pause") this.pause("key");
    else if (cmd === "resume") { this.grab(cx); this.resume(cx); }
    else if (cmd.startsWith("start")) {
      this.start = Number(cmd.slice(5)) || 1;
      setShared(`${HOST.mod}.blocks.start`, this.start);
      this.newGame(cx);
    } else if (cmd === "high") {
      const h = this.high;
      openDialog("message", { title: "Blockfall High Score", text: h.score ? `High score: ${h.score}\nLines: ${h.lines}\nLevel reached: ${h.level}${h.date ? `\nOn ${h.date}` : ""}` : "No high score yet.\nClear some lines!" });
    } else if (cmd === "exit") this.leave(null);
  }

  menuItems(help) {
    if (help) return [
      { label: "&Keys...", act: { dialog: { kind: "message", title: "Blockfall Keys", text: "Left, Right: move\nDown: drop faster\nUp or X: turn clockwise\nZ: turn counter-clockwise\nSpace: drop to the bottom\nP or Esc: pause\nF2: new game" } } },
      { sep: true },
      { label: "&About Blockfall...", act: { dialog: { kind: "message", title: "About Blockfall", text: `Blockfall\n${HOST.product}\n\nFit the falling blocks into full rows.\nA full row clears; four at once scores the most.\nEvery 10 lines the level goes up and the blocks fall faster.` } } },
    ];
    const item = (name, cmd, extra = {}) => ({ label: name, ...extra, act: { shared: [REQ, { cmd, t: Date.now() }] } });
    return [
      item("&New", "new", { shortcut: "F2" }),
      this.state === "paused" ? item("&Resume", "resume", { shortcut: "P" })
        : item("&Pause", "pause", { shortcut: "P", disabled: this.state === "over" }),
      { sep: true },
      ...STARTS.map((n) => item(n === 10 ? "Start Level 1&0" : `Start Level &${n}`, `start${n}`, { radio: this.start === n })),
      { sep: true },
      item("&High Score...", "high"),
      { sep: true },
      item("E&xit", "exit"),
    ];
  }

  menuBar(u) {
    return own(h_flex().flex_none().h(u(18)).items_center().children(["&Game", "&Help"].map((name, i) =>
      bevel(u, shared(HOST.menuOwner) === `blocks-${i}` ? "well" : "flat", label(name), { pad: [0, 6] }).id(`blocks-menu-${i}`).h(u(18)).justify_center()
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          const b = e.bounds;
          openMenu(this.menuItems(i === 1), b ? { x: b.x, y: b.y + b.height } : undefined, { owner: `blocks-${i}` });
          cx.notify();
        }))));
  }

  // ---- drawing

  board(u) {
    const g = this.g;
    const kids = [];
    g.board.forEach((row, y) => row.forEach((k, x) => { if (k) kids.push(block(u, k, x * CELL, y * CELL, CELL)); }));
    if (!g.over && this.state !== "over") {
      const gh = R.ghost(g);
      if (gh.y !== g.piece.y) for (const [x, y] of R.cells(gh)) if (y >= 0) kids.push(ghostBlock(u, g.piece.kind, x * CELL, y * CELL));
      for (const [x, y] of R.cells(g.piece)) if (y >= 0) kids.push(block(u, g.piece.kind, x * CELL, y * CELL, CELL));
    }
    const note = this.state === "over" ? ["Game Over", "F2: new game"]
      : this.state === "paused" ? ["Paused", this.why === "key" ? "P: go on" : "Click or P: go on"] : null;
    if (note) kids.push(div().absolute().left(0).top(0).size_full().flex().items_center().justify_center()
      .child(bevel(u, "raised", v_flex().items_center().gap(u(4)).child(label(note[0], { bold: true })).child(label(note[1], { noAccess: true })), { pad: [8, 12], bg: C.face })));
    const area = div().relative().w(u(W_PX)).h(u(H_PX)).overflow_hidden().bg(C.white).children(kids)
      .id("blocks-well")
      .on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        this.grab(cx);
        if (this.state === "paused" && this.why !== "key") this.resume(cx);
        cx.notify();
      });
    return bevel(u, "field", area, { bg: C.white }).flex_none();
  }

  preview(u) {
    const k = this.g.next;
    const s = R.shape(k);
    const xs = s.map(([x]) => x), ys = s.map(([, y]) => y);
    const bw = Math.max(...xs) - Math.min(...xs) + 1, bh = Math.max(...ys) - Math.min(...ys) + 1;
    const ox = (64 - bw * MINI) / 2 - Math.min(...xs) * MINI, oy = (36 - bh * MINI) / 2 - Math.min(...ys) * MINI;
    const area = div().relative().w(u(64)).h(u(36)).bg(C.white).children(s.map(([x, y]) => block(u, k, ox + x * MINI, oy + y * MINI, MINI)));
    return bevel(u, "field", area, { bg: C.white }).flex_none();
  }

  stat(u, name, value) {
    return v_flex().flex_none().gap(u(1))
      .child(label(name))
      .child(bevel(u, "field", h_flex().justify_end().child(String(value)), { pad: [1, 3], bg: C.white }).w(u(68)));
  }

  render(cx) {
    const req = shared(REQ);
    if (req && req.t !== this.req) {
      this.req = req.t;
      cx.timer.after(0, cx => { this.request(req.cmd, cx); cx.notify(); });
    }
    this.autosave(cx);
    const now = apps()[KEY];
    if (now !== this.shown) {
      if (now !== "open") {
        this.stop();
        if (!now && !HOST.resumeOnClose) this.reset();
        else if (this.state === "play") this.pause("min");
      } else this.wantFocus = true;
      this.shown = now;
    }
    if (now !== "open") return div();
    if (this.wantFocus) {
      this.wantFocus = false;
      cx.timer.after(0, cx => { if (apps()[KEY] === "open") this.grab(cx); });
    }
    try { this.run(cx); } catch {}
    const u = unit();
    const g = this.g;
    const side = v_flex().flex_none().w(u(68)).gap(u(6))
      .child(v_flex().gap(u(1)).child(label("Next")).child(this.preview(u)))
      .child(this.stat(u, "Score", g.score))
      .child(this.stat(u, "Lines", g.lines))
      .child(this.stat(u, "Level", g.level))
      .child(this.stat(u, "High", this.high.score ?? 0));
    const body = h_flex().flex_none().items_start().p(u(6)).gap(u(8)).child(this.board(u)).child(side);
    const text = this.state === "over" ? "Game over. F2 starts a new game."
      : this.state === "paused" ? "Paused. Press P to go on."
      : `Level ${g.level}: ${10 - (g.lines % 10)} lines to the next.`;
    const status = h_flex().flex_none().px(u(2)).pb(u(2)).child(well(u, label(text, { noAccess: true })).flex_1());
    const view = win(u, { id: KEY, title: "Blockfall", icon: icon(u, KEY, 16), w: WIN_W,
      controls: [["min", () => this.leave("min"), "Minimize"], ["close", () => this.leave(null), "Close"]],
      menu: this.menuBar(u), body, status });
    return root(u, div().id("blockfall").key_context(CONTEXT).track_focus(this.focus)
      .on_key_down((e, cx) => this.key(e, cx))
      .on_mouse_down("left", (_e, cx) => this.grab(cx))
      .on_action(NEW, (_e, cx) => { if (this.once("new")) this.newGame(cx); cx.notify(); })
      .on_action(PAUSE, (_e, cx) => { if (this.once("pause")) this.togglePause(cx); cx.notify(); })
      .child(view));
  }
}

const W_PX = R.W * CELL;
const H_PX = R.H * CELL;
// Frame (2 + 1 each side) + body padding (6 each side) + the well's bevel (2 each side) + gap + the side column.
const WIN_W = 3 + 6 + 2 + W_PX + 2 + 8 + 68 + 6 + 3;
