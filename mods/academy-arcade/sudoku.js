// Sudoku: fill the 9x9 grid so each row, column and 3x3 box holds 1 to 9 once.
// The generator, solver and checks are in sudoku-rules.js; this is the window.
import { HOST } from "./game-host.js";
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared } from "herdr";
import { unit, root, C, bevel, button, win, icon, label, well, own, apps, setApp, openMenu, openDialog, sfx } from "./kit.js";
import { LEVELS, PEERS, generate, conflicts, isSolved, hintCell, moveSelection, clock, saveGame, restoreGame } from "./sudoku-rules.js";

const REQ = `${HOST.mod}.sudoku.req`;
const LEVEL = `${HOST.mod}.sudoku.level`;
const BEST = `${HOST.mod}.sudoku.best`;
// The game in play, kept so a reload of the mod (any saved file) doesn't wipe it.
const GAME = `${HOST.mod}.sudoku.game`;
const CELL = 24;
const INK = { given: C.text, mine: "#0000ff", hint: "#008000", bad: "#ff0000" };
const req = (cmd) => ({ shared: [REQ, { cmd, t: Date.now() }] });

export default class Sudoku {
  init(_p, cx) {
    this.focus = cx.focus_handle();
    // A request from before this copy started was already handled.
    this.lastReq = shared(REQ)?.t;
    const level = shared(LEVEL);
    this.level = LEVELS[level] ? level : "easy";
    this.pencil = false;
    const kept = restoreGame(shared(GAME));
    if (kept) this.resume(kept);
    else this.newGame();
    if (apps().sudoku === "open") { this.wasOpen = true; this.focusSoon(cx); }
  }

  leave(state) {
    this.stop();
    if (HOST.resumeOnClose && !this.won) {
      this.saveTimer?.cancel();
      this.saveTimer = null;
      this.persist();
    }
    setApp("sudoku", state);
  }

  best() { return shared(BEST) ?? {}; }
  stop() { this.timer?.cancel(); this.timer = null; }

  newGame() {
    this.stop();
    this.forget();
    const g = generate(this.level);
    this.solution = g.solution;
    this.given = g.puzzle.map(Boolean);
    this.values = g.puzzle.slice();
    this.notes = new Array(81).fill(0);
    this.hinted = new Array(81).fill(false);
    this.history = [];
    this.sel = Math.max(0, this.values.indexOf(0));
    this.seconds = 0;
    this.hints = 0;
    this.won = false;
    this.record = false;
    this.paused = false;
    this.seenFocus = false;
    this.bad = new Set();
    if (HOST.resumeOnClose) this.changed();
  }

  /** Puts a kept game back; the clock goes on from its time. */
  resume(kept) {
    Object.assign(this, kept);
    this.won = false;
    this.record = false;
    this.paused = false;
    this.seenFocus = false;
    this.bad = conflicts(this.values);
  }

  // ---- the kept game: a change is written at most once a second, from a timer

  changed() { this.dirty = true; }

  autosave(cx) {
    if (!this.dirty || this.saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - (this.savedAt ?? 0)));
    this.saveTimer = cx.timer.after(wait, () => { this.saveTimer = null; if (this.dirty) this.persist(); });
  }

  persist() {
    this.dirty = false;
    this.savedAt = Date.now();
    setShared(GAME, saveGame(this));
  }

  /** A new game, or one won: nothing is kept. */
  forget() {
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (shared(GAME) != null) setShared(GAME, null);
  }

  // ---- moves

  locked(i) { return this.won || this.given[i] || this.hinted[i]; }

  snapshot() {
    this.history.push({ values: this.values.slice(), notes: this.notes.slice(), hinted: this.hinted.slice(), sel: this.sel });
    if (this.history.length > 2000) this.history.shift();
    this.changed();
  }

  undo() {
    if (this.won) return;
    const h = this.history.pop();
    if (!h) return;
    Object.assign(this, h);
    this.bad = conflicts(this.values);
    this.changed();
  }

  place(i, d) {
    this.values[i] = d;
    this.notes[i] = 0;
    const bit = 1 << (d - 1);
    for (const j of PEERS[i]) this.notes[j] &= ~bit;
  }

  enter(d, asNote = this.pencil) {
    const i = this.sel;
    if (i < 0 || this.locked(i)) return;
    if (asNote) {
      if (this.values[i]) return;
      this.snapshot();
      this.notes[i] ^= 1 << (d - 1);
      return;
    }
    if (this.values[i] === d) return;
    this.snapshot();
    this.place(i, d);
    this.check();
  }

  clear() {
    const i = this.sel;
    if (i < 0 || this.locked(i) || (!this.values[i] && !this.notes[i])) return;
    this.snapshot();
    this.values[i] = 0;
    this.notes[i] = 0;
    this.check();
  }

  hint() {
    if (this.won) return;
    const i = hintCell(this.values, this.solution, this.sel, this.given.map((g, k) => g || this.hinted[k]));
    if (i < 0) return;
    this.snapshot();
    this.place(i, this.solution[i]);
    this.hinted[i] = true;
    this.hints++;
    this.sel = i;
    this.check();
  }

  check() {
    this.bad = conflicts(this.values);
    if (!isSolved(this.values)) return;
    this.won = true;
    this.stop();
    this.forget();
    const best = this.best()[this.level];
    if (this.hints === 0 && (best === undefined || this.seconds < best)) {
      setShared(BEST, { ...this.best(), [this.level]: this.seconds });
      this.record = true;
    }
    sfx("tada");
  }

  // ---- the clock: runs while the window is open, stops while another window has the keyboard

  tick(cx) {
    const focused = this.focus.is_focused();
    if (focused) this.seenFocus = true;
    this.paused = this.seenFocus && !focused;
    if (!this.paused && !this.won) this.seconds++;
    cx.notify();
  }

  // ---- commands from the menus and the keyboard

  // Focus cannot move during render: a task moves it just after.
  focusSoon(cx) { cx.spawn(async () => this.focus.focus()); }

  request(cmd, cx) {
    if (LEVELS[cmd]) { this.level = cmd; setShared(LEVEL, cmd); this.newGame(); }
    else if (cmd === "new") this.newGame();
    else if (cmd === "undo") this.undo();
    else if (cmd === "hint") this.hint();
    else if (cmd === "pencil") this.pencil = !this.pencil;
    else if (cmd === "exit") { this.leave(null); return; }
    else if (cmd === "best") {
      const b = this.best();
      openDialog("message", { title: "Best Times", text: Object.entries(LEVELS).map(([k, l]) => `${l.title}: ${b[k] === undefined ? "none yet" : clock(b[k])}`).join("\n") + "\n\nOnly games solved without a hint count." });
    } else if (cmd === "help") {
      openDialog("message", { title: "How to Play Sudoku", text: "Fill the grid so that every row, every column and every 3x3 box holds the digits 1 to 9 once each.\n\nClick a cell or move with the arrow keys. Type 1-9 or click the pad to enter a digit; Delete or Backspace clears it.\n\nPencil marks (P, or Shift+digit) note small candidates. Clashing digits turn red. Hint (H) fills one correct cell and is counted. Ctrl+Z undoes; F2 starts a new game." });
    } else if (cmd === "about") {
      openDialog("message", { title: "About Sudoku", text: "Sudoku\n" + HOST.product + "\n\nEvery puzzle has exactly one solution." });
    }
    this.focusSoon(cx);
  }

  key(e, cx) {
    const k = e.key, m = e.modifiers ?? {};
    const digit = /^[1-9]$/.test(k) ? Number(k) : /^[1-9]$/.test(e.key_char ?? "") ? Number(e.key_char) : 0;
    if ((m.platform || m.control) && k === "z") this.undo();
    else if (k === "f2") this.newGame();
    else if (k === "left" || k === "right" || k === "up" || k === "down") this.sel = moveSelection(this.sel, k);
    else if (digit && !m.platform && !m.control) this.enter(digit, this.pencil || m.shift);
    else if (k === "backspace" || k === "delete" || k === "0" || k === "space") this.clear();
    else if (k === "p" && !m.platform && !m.control) this.pencil = !this.pencil;
    else if (k === "h" && !m.platform && !m.control) this.hint();
    else return;
    cx.stop_propagation?.();
    cx.notify();
  }

  // ---- drawing

  menuItems(help) {
    if (help) return [
      { label: "&How to Play", act: req("help") },
      { sep: true },
      { label: "&About Sudoku...", act: req("about") },
    ];
    const item = (name, cmd, extra = {}) => ({ label: name, ...extra, act: req(cmd) });
    return [item("&New", "new", { shortcut: "F2" }), { sep: true },
      ...Object.entries(LEVELS).map(([k, l]) => item(`&${l.title}`, k, { radio: k === this.level })),
      { sep: true },
      item("&Undo", "undo", { shortcut: "Ctrl+Z", disabled: this.won || !this.history.length }),
      item("H&int", "hint", { shortcut: "H", disabled: this.won }),
      item("&Pencil Marks", "pencil", { shortcut: "P", checked: this.pencil }),
      { sep: true }, item("&Best Times...", "best"), { sep: true }, item("E&xit", "exit")];
  }

  menuBar(u) {
    return own(h_flex().flex_none().h(u(18)).items_center().children(["&Game", "&Help"].map((name, i) =>
      bevel(u, shared(HOST.menuOwner) === `sudoku-${i}` ? "well" : "flat", label(name), { pad: [0, 6] }).id(`sudoku-menu-${i}`).h(u(18)).justify_center()
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          const b = e.bounds;
          openMenu(this.menuItems(i === 1), b ? { x: b.x, y: b.y + b.height } : undefined, { owner: `sudoku-${i}` });
          cx.notify();
        }))));
  }

  notesGrid(u, mask) {
    return v_flex().flex_none().children([0, 1, 2].map((r) => h_flex().flex_none().children([1, 2, 3].map((c) => {
      const d = r * 3 + c;
      return div().flex_none().w(u(8)).h(u(8)).flex().items_center().justify_center()
        .font_family("Arial").text_size(u(7)).line_height(`${u(8)}px`).text_color(C.shadow)
        .child(mask & (1 << (d - 1)) ? String(d) : "");
    }))));
  }

  cell(u, i) {
    const v = this.values[i], sel = this.sel;
    const selected = i === sel && !this.won;
    const peer = sel >= 0 && !this.won && PEERS[sel].includes(i);
    const same = sel >= 0 && v && this.values[sel] === v && i !== sel;
    const bad = this.bad.has(i);
    let bg = C.white;
    if (peer) bg = "#e8e8e8";
    if (same) bg = "#c8d8ff";
    if (selected) bg = C.select;
    let ink = this.given[i] ? INK.given : this.hinted[i] ? INK.hint : INK.mine;
    if (bad) ink = INK.bad;
    if (selected) ink = bad ? "#ff8080" : C.selectText;
    let el = div().flex_none().w(u(CELL)).h(u(CELL)).flex().items_center().justify_center().bg(bg).id(`sudoku-c-${i}`);
    if (v) el = el.child(div().font_family("Arial").font_weight(this.given[i] ? 700 : 400).text_size(u(16)).line_height(`${u(16)}px`).text_color(ink).child(String(v)));
    else if (this.notes[i]) el = el.child(this.notesGrid(u, this.notes[i]));
    return el.on_mouse_down("left", (_e, cx) => {
      cx.stop_propagation();
      this.sel = i;
      this.focus.focus();
      cx.notify();
    });
  }

  board(u) {
    const band = (b) => h_flex().flex_none().gap(u(2)).children([0, 1, 2].map((bx) =>
      v_flex().flex_none().gap(u(1)).bg(C.shadow).children([0, 1, 2].map((r) =>
        h_flex().flex_none().gap(u(1)).children([0, 1, 2].map((c) => this.cell(u, (b * 3 + r) * 9 + bx * 3 + c)))))));
    const grid = v_flex().flex_none().gap(u(2)).p(u(2)).bg(C.text).children([0, 1, 2].map(band));
    const won = this.won && div().absolute().top(0).left(0).size_full().flex().items_center().justify_center().child(
      bevel(u, "window", v_flex().items_center().gap(u(6)).p(u(8))
        .child(label("Solved!", { bold: true }))
        .child(div().child(`Time ${clock(this.seconds)}${this.hints ? `, ${this.hints} hint${this.hints > 1 ? "s" : ""}` : ""}`))
        .when(this.record, (el) => el.child(div().child("A new best time!")))
        .child(button(u, "sudoku-again", "&New Game", (_e, cx) => { this.newGame(); this.focus.focus(); cx.notify(); }, { w: 75, h: 23, default: true })),
      { pad: 1, bg: C.face }).flex_none());
    return div().relative().flex_none().child(bevel(u, "field", grid, { pad: 0, bg: C.text }).flex_none()).when(Boolean(won), (el) => el.child(won));
  }

  pad(u) {
    const count = (d) => this.values.filter((v) => v === d).length;
    const digit = (d) => button(u, `sudoku-d${d}`, this.pencil ? div().text_size(u(9)).text_color(C.shadow).child(String(d)) : String(d),
      (_e, cx) => { this.enter(d); this.focus.focus(); cx.notify(); }, { w: CELL, h: CELL, pad: [0, 0], disabled: this.won || count(d) >= 9 });
    const wide = (id, text, fn, o = {}) => button(u, `sudoku-${id}`, text, (_e, cx) => { fn(); this.focus.focus(); cx.notify(); }, { w: 3 * CELL + 4, h: 23, ...o });
    return v_flex().flex_none().gap(u(4))
      .children([0, 1, 2].map((r) => h_flex().flex_none().gap(u(2)).children([1, 2, 3].map((c) => digit(r * 3 + c)))))
      .child(div().h(u(4)))
      .child(wide("erase", "&Erase", () => this.clear(), { disabled: this.won }))
      .child(wide("pencil", "&Pencil", () => { this.pencil = !this.pencil; }, { toggled: this.pencil }))
      .child(wide("hint", "&Hint", () => this.hint(), { disabled: this.won }))
      .child(wide("undo", "&Undo", () => this.undo(), { disabled: this.won || !this.history.length }));
  }

  render(cx) {
    const r = shared(REQ);
    if (r && r.t !== this.lastReq) { this.lastReq = r.t; this.request(r.cmd, cx); }
    this.autosave(cx);
    if (apps().sudoku !== "open") { this.stop(); this.wasOpen = false; return div(); }
    if (!this.wasOpen) { this.wasOpen = true; this.seenFocus = false; this.focusSoon(cx); }
    if (!this.won && !this.timer) this.timer = cx.timer.every(1000, (cx) => this.tick(cx));
    const u = unit();
    const body = own(h_flex().flex_none().items_start().p(u(6)).gap(u(8)).child(this.board(u)).child(this.pad(u)));
    const status = h_flex().flex_none().gap(u(2)).px(u(1)).pb(u(1))
      .child(well(u, label(`Level: ${LEVELS[this.level].title}`)).flex_1())
      .child(well(u, label(this.pencil ? "Pencil" : "Pen")).w(u(46)))
      .child(well(u, label(`Hints: ${this.hints}`)).w(u(56)))
      .child(well(u, label(this.paused && !this.won ? "Paused" : clock(this.seconds))).w(u(52)));
    return root(u, win(u, {
      id: "sudoku", title: "Sudoku", icon: icon(u, "sudoku", 16), w: 336,
      controls: [["min", () => this.leave("min"), "Minimize"], ["close", () => { this.leave(null); }, "Close"]],
      menu: this.menuBar(u), body, status,
    }).track_focus(this.focus).on_key_down((e, cx) => this.key(e, cx)));
  }
}
