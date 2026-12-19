// Reversi: you are Black against the computer on an 8x8 board.
// The rules and both computer players are in reversi-rules.js.
// Kept: <host>.reversi.options { level, hints }, <host>.reversi.stats,
// <host>.reversi.game (the game in play, so a reload of the mod keeps it);
// menu requests arrive on <host>.reversi.req.

import { HOST } from "./game-host.js";
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared } from "herdr";
import { unit, root, C, bevel, win, icon, label, own, well, apps, setApp, openMenu, openDialog, sfx } from "./kit.js";
import { BLACK, WHITE, EMPTY, initialBoard, legalMoves, play, counts, nextTurn, winner, beginnerMove, expertMove, saveGame, restoreGame } from "./reversi-rules.js";

const KEY = `${HOST.mod}.reversi`;
const CELL = 28;
const GREEN = "#008000";
const HOVER = "#00a000";
const LINE = "#003000";
const THINK_MS = 400;

const blankStats = () => ({ beginner: { wins: 0, losses: 0, draws: 0 }, expert: { wins: 0, losses: 0, draws: 0 } });

export default class Reversi {
  init(_props, cx) {
    this.focus = cx.focus_handle();
    const o = shared(`${KEY}.options`) ?? {};
    this.options = { level: o.level === "beginner" ? "beginner" : "expert", hints: o.hints !== false };
    this.req = shared(`${KEY}.req`)?.t;
    this.wasOpen = false;
    this.cursor = 19;
    this.kbd = false;
    const kept = restoreGame(shared(`${KEY}.game`));
    if (kept) {
      this.over = false;
      this.board = kept.board;
      this.turn = kept.turn;
      this.last = kept.last;
      this.history = kept.history;
      this.msg = kept.msg;
      if (kept.level !== this.options.level) { this.options.level = kept.level; this.saveOptions(); }
    } else this.reset();
  }

  // ---- the kept game: written at most once a second, from a timer

  changed() { if (!this.over) this.dirty = true; }

  autosave(cx) {
    if (!this.dirty || this.saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - (this.savedAt ?? 0)));
    this.saveTimer = cx.timer.after(wait, () => {
      this.saveTimer = null;
      if (!this.dirty) return;
      this.dirty = false;
      this.savedAt = Date.now();
      if (!this.over) setShared(`${KEY}.game`, saveGame({ ...this, level: this.options.level }));
    });
  }

  /** A new game, or one over: nothing is kept. */
  forget() {
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (shared(`${KEY}.game`) != null) setShared(`${KEY}.game`, null);
  }

  saveOptions() { setShared(`${KEY}.options`, this.options); }

  stats() {
    const s = shared(`${KEY}.stats`) ?? {};
    const b = blankStats();
    for (const lv of ["beginner", "expert"]) b[lv] = { ...b[lv], ...(s[lv] ?? {}) };
    return b;
  }

  stopThinking() { this.think?.cancel(); this.think = null; }

  reset() {
    this.stopThinking();
    this.forget();
    this.board = initialBoard();
    this.turn = BLACK;
    this.over = false;
    this.last = -1;
    this.history = [];
    this.msg = "Your move. You play Black.";
  }

  // ---- play

  place(i) {
    if (this.over || this.turn !== BLACK) return;
    const r = play(this.board, i, BLACK);
    if (!r) { sfx("chord"); return; }
    this.history.push({ board: this.board, last: this.last, msg: this.msg });
    this.board = r.board;
    this.last = i;
    this.after(BLACK, r.flips.length);
  }

  computer() {
    if (this.over || this.turn !== WHITE) return;
    const i = this.options.level === "beginner" ? beginnerMove(this.board, WHITE) : expertMove(this.board, WHITE, { depth: 4, budget: 120 });
    const r = i >= 0 ? play(this.board, i, WHITE) : null;
    if (!r) { this.turn = BLACK; return; }
    this.board = r.board;
    this.last = i;
    this.after(WHITE, r.flips.length);
  }

  after(moved, flipped) {
    const t = nextTurn(this.board, moved);
    if (t.over) { this.finish(); return; }
    this.turn = t.turn;
    this.changed();
    const n = `${flipped} disc${flipped === 1 ? "" : "s"}`;
    if (t.passed === WHITE) { this.msg = `You flipped ${n}. White must pass. Your move.`; sfx("ding"); }
    else if (t.passed === BLACK) { this.msg = "You have no legal move and must pass."; sfx("ding"); }
    else this.msg = moved === BLACK ? `You flipped ${n}. White is thinking...` : `White flipped ${n}. Your move.`;
  }

  finish() {
    this.over = true;
    this.turn = null;
    this.stopThinking();
    this.forget();
    const { black, white } = counts(this.board);
    const w = winner(this.board);
    const stats = this.stats();
    const s = stats[this.options.level];
    let text;
    if (w === BLACK) { s.wins++; text = `You win, ${black} to ${white}!`; sfx("tada"); }
    else if (w === WHITE) { s.losses++; text = `White wins, ${white} to ${black}.`; sfx("chord"); }
    else { s.draws++; text = `A draw, ${black} to ${white}.`; sfx("ding"); }
    setShared(`${KEY}.stats`, stats);
    this.msg = `Game over. ${text}`;
    openDialog("message", { title: "Reversi", icon: "info", text: `${text}\n\nChoose New from the Game menu to play again.` });
  }

  undo() {
    if (this.over || !this.history.length) return;
    this.stopThinking();
    const h = this.history.pop();
    this.board = h.board;
    this.last = h.last;
    this.turn = BLACK;
    this.msg = "Move taken back. Your move.";
    this.changed();
  }

  // The computer answers after a pause, while the window is open.
  schedule(cx) {
    if (this.over || this.turn !== WHITE || this.think) return;
    this.think = cx.timer.after(THINK_MS, (cx) => {
      this.think = null;
      if (apps().reversi !== "open") return;
      this.computer();
      cx.notify();
    });
  }

  leave(state) {
    this.stopThinking();
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (HOST.resumeOnClose && !this.over) {
      setShared(`${KEY}.game`, saveGame({ ...this, level: this.options.level }));
    } else if (!HOST.resumeOnClose && !state) this.reset();
    setApp("reversi", state);
  }

  // ---- menus

  request(cmd) {
    if (cmd === "new") this.reset();
    else if (cmd === "undo") this.undo();
    else if (cmd === "beginner" || cmd === "expert") {
      this.options.level = cmd;
      this.saveOptions();
      this.changed();
      this.msg = `${cmd === "expert" ? "Expert" : "Beginner"} level. ${this.over ? "" : this.turn === BLACK ? "Your move." : "White is thinking..."}`;
    } else if (cmd === "hints") { this.options.hints = !this.options.hints; this.saveOptions(); }
    else if (cmd === "stats") this.showStats();
    else if (cmd === "resetstats") setShared(`${KEY}.stats`, blankStats());
    else if (cmd === "exit") this.leave(null);
    else if (cmd === "help") openDialog("message", { title: "How to Play Reversi", icon: "help", width: 380, text: "You are Black; the computer is White. Black moves first.\n\nPlace a disc so that it closes a straight line (across, up and down, or diagonal) of White discs between it and another Black disc. Every White disc in those lines turns Black.\n\nThe dots show where you can play. If you have no legal move you must pass. The game ends when neither side can move; whoever has more discs wins.\n\nKeys: arrows and Space to play, Backspace to undo, F2 for a new game, H for the dots." });
    else if (cmd === "about") openDialog("message", { title: "About Reversi", icon: "info", text: `Reversi\n${HOST.product}\n\nCorners are worth a lot. The squares next to them, much less.` });
  }

  showStats() {
    const s = this.stats();
    const line = (name, r) => {
      const n = r.wins + r.losses + r.draws;
      return `${name}:  ${r.wins} won, ${r.losses} lost, ${r.draws} drawn${n ? `  (${Math.round((100 * r.wins) / n)}% won)` : ""}`;
    };
    openDialog("message", {
      title: "Reversi Statistics", icon: "info", width: 360,
      text: `${line("Beginner", s.beginner)}\n${line("Expert", s.expert)}`,
      buttons: [{ label: "OK", default: true }, { label: "&Reset", act: { shared: [`${KEY}.req`, { cmd: "resetstats", t: Date.now() }] } }],
    });
  }

  menuItems(help) {
    if (help) return [
      { label: "&How to Play", act: { shared: [`${KEY}.req`, { cmd: "help", t: Date.now() }] } },
      { sep: true },
      { label: "&About Reversi...", act: { shared: [`${KEY}.req`, { cmd: "about", t: Date.now() }] } },
    ];
    const item = (name, cmd, extra = {}) => ({ label: name, ...extra, act: { shared: [`${KEY}.req`, { cmd, t: Date.now() }] } });
    return [
      item("&New", "new", { shortcut: "F2" }),
      item("&Undo", "undo", { shortcut: "Bksp", disabled: this.over || !this.history.length }),
      { sep: true },
      item("&Beginner", "beginner", { radio: this.options.level === "beginner" }),
      item("&Expert", "expert", { radio: this.options.level === "expert" }),
      { sep: true },
      item("Show &Legal Moves", "hints", { checked: this.options.hints, shortcut: "H" }),
      { sep: true },
      item("&Statistics...", "stats"),
      { sep: true },
      item("E&xit", "exit"),
    ];
  }

  menuBar(u) {
    return own(h_flex().flex_none().h(u(18)).items_center().children(["&Game", "&Help"].map((name, i) =>
      bevel(u, shared(HOST.menuOwner) === `reversi-${i}` ? "well" : "flat", label(name), { pad: [0, 6] }).id(`reversi-menu-${i}`).h(u(18)).justify_center()
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          const b = e.bounds;
          openMenu(this.menuItems(i === 1), b ? { x: b.x, y: b.y + b.height } : undefined, { owner: `reversi-${i}` });
          cx.notify();
        }))));
  }

  // ---- keys

  key(e, cx) {
    const k = e.key;
    const r = Math.floor(this.cursor / 8), c = this.cursor % 8;
    if (k === "f2") this.reset();
    else if (k === "backspace" || (k === "z" && (e.modifiers?.platform || e.modifiers?.control))) this.undo();
    else if (k === "h") { this.options.hints = !this.options.hints; this.saveOptions(); }
    else if (k === "left") { this.kbd = true; this.cursor = r * 8 + ((c + 7) % 8); }
    else if (k === "right") { this.kbd = true; this.cursor = r * 8 + ((c + 1) % 8); }
    else if (k === "up") { this.kbd = true; this.cursor = ((r + 7) % 8) * 8 + c; }
    else if (k === "down") { this.kbd = true; this.cursor = ((r + 1) % 8) * 8 + c; }
    else if (k === "space" || k === "enter") { this.kbd = true; this.place(this.cursor); }
    else return;
    cx.stop_propagation?.();
    cx.notify();
  }

  // ---- drawing

  disc(u, i, color) {
    const size = CELL - 7;
    const layer = (who, bg, edge) => div().id(`reversi-${who}-${i}`).absolute().left(u(3)).top(u(3)).w(u(size)).h(u(size)).rounded_full()
      .bg(bg).border(u(1)).border_color(edge).opacity(color === (who === "b" ? BLACK : WHITE) ? 1 : 0).transition("opacity", 260);
    return [layer("b", "#000000", "#202020"), layer("w", "#ffffff", "#808080")];
  }

  cell(u, i, legal) {
    const v = this.board[i];
    const mine = this.turn === BLACK && !this.over;
    let el = div().id(`reversi-cell-${i}`).relative().flex_none().w(u(CELL - 1)).h(u(CELL - 1)).bg(GREEN)
      .flex().items_center().justify_center().children(this.disc(u, i, v));
    if (mine && legal) el = el.hover((s) => s.bg(HOVER));
    if (v === EMPTY && legal && mine && this.options.hints)
      el = el.child(div().relative().w(u(6)).h(u(6)).rounded_full().bg(LINE));
    if (i === this.last && v !== EMPTY)
      el = el.child(div().relative().w(u(4)).h(u(4)).bg("#ff0000"));
    if (this.kbd && i === this.cursor)
      el = el.child(div().absolute().left(u(1)).top(u(1)).w(u(CELL - 3)).h(u(CELL - 3)).border(u(1)).border_color("#ffff00"));
    return div().flex_none().border_r(u(1)).border_b(u(1)).border_color(LINE).child(el)
      .id(`reversi-sq-${i}`)
      .on_click((_e, cx) => { this.focus.focus(); this.kbd = false; this.cursor = i; this.place(i); cx.notify(); });
  }

  render(cx) {
    const req = shared(`${KEY}.req`);
    if (req && req.t !== this.req) {
      this.req = req.t;
      cx.timer.after(0, cx => { this.request(req.cmd); cx.notify(); });
    }
    this.autosave(cx);
    if (apps().reversi !== "open") {
      this.stopThinking();
      this.wasOpen = false;
      return div();
    }
    if (!this.wasOpen) { this.wasOpen = true; cx.timer.after(0, () => this.focus.focus()); }
    this.schedule(cx);
    const u = unit();
    const legal = new Set(this.turn === BLACK && !this.over ? legalMoves(this.board, BLACK).map((m) => m.i) : []);
    // You must pass: say so and let White go on.
    if (this.turn === BLACK && !this.over && !legal.size) { this.turn = WHITE; this.msg = "You have no legal move and must pass."; this.schedule(cx); }
    const rows = v_flex().flex_none().border_t(u(1)).border_l(u(1)).border_color(LINE).children(
      Array.from({ length: 8 }, (_v, r) => h_flex().flex_none().children(Array.from({ length: 8 }, (_w, c) => this.cell(u, r * 8 + c, legal.has(r * 8 + c))))));
    const board = bevel(u, "pressed", rows, { bg: LINE }).flex_none();
    const turnDisc = this.over ? null : div().flex_none().w(u(11)).h(u(11)).rounded_full().border(u(1))
      .border_color(this.turn === BLACK ? "#000000" : "#808080").bg(this.turn === BLACK ? "#000000" : "#ffffff");
    const panel = bevel(u, "well", h_flex().h(u(20)).items_center().gap(u(5)).px(u(4))
      .when(Boolean(turnDisc), (el) => el.child(turnDisc))
      .child(div().flex_1().min_w(0).truncate().child(this.msg))).flex_none();
    const body = own(v_flex().flex_none().p(u(6)).gap(u(6)).child(panel).child(board))
      .on_mouse_down("left", () => this.focus.focus());
    const { black, white } = counts(this.board);
    const status = h_flex().flex_none().gap(u(2)).p(u(2)).children([
      well(u, h_flex().items_center().gap(u(4)).child(div().w(u(9)).h(u(9)).rounded_full().bg("#000000")).child(`Black: ${black}`)).w(u(72)).flex_none(),
      well(u, h_flex().items_center().gap(u(4)).child(div().w(u(9)).h(u(9)).rounded_full().bg("#ffffff").border(u(1)).border_color("#808080")).child(`White: ${white}`)).w(u(72)).flex_none(),
      well(u, div().truncate().child(this.options.level === "expert" ? "Expert" : "Beginner")).flex_1().min_w(0),
    ]);
    return root(u, win(u, {
      id: "reversi", title: "Reversi", icon: icon(u, "reversi", 16), w: CELL * 8 + 23,
      controls: [["min", () => this.leave("min"), "Minimize"], ["close", () => this.leave(null), "Close"]],
      menu: this.menuBar(u), body, status,
    })).id("reversi-root").track_focus(this.focus).on_key_down((e, cx) => this.key(e, cx));
  }
}
