// Baja Labs modified Herdr 98 Solitaire for new rules, options and resumable play.
// Solitaire (Klondike), the sol role: the table, its menus and its dialogs
// (Options, Deck, Statistics: this same class with props { dialog }).
// The rules (moves, scoring, the hint, the finish) are sol-rules.js.
// Kept state: <host>.sol.* (draw, scoring, deck, timed, status, outline,
// keep, vegas, stats, and game: the deal in play, so a reload of the mod keeps
// it); menu requests: <host>.sol.req.

import { HOST } from "./game-host.js";
import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, props, openOverlay, closeOverlay } from "herdr";
import { unit, scale, root, win, icon, own, button, label, bevel, well, apps, setApp, openMenu, openDialog, sfx } from "./kit.js";
import * as R from "./sol-rules.js";

const W = 596, H = 355, CW = 71, CH = 96, BACKS = 8, UNDO = 500, FLY = 6;
const K = `${HOST.mod}.sol`;
const GAME = `${K}.game`;
const DEFAULTS = { draw: 3, scoring: "standard", deck: 0, timed: true, status: true, outline: false, keep: true };
const opt = (name) => shared(`${K}.${name}`) ?? DEFAULTS[name];
const req = (cmd) => ({ shared: [`${K}.req`, { cmd, t: Date.now() }] });
const same = (a, b) => a && b && a.type === b.type && a.i === b.i && a.n === b.n;
const HOME_X = (i) => 258 + i * 82, TAB_X = (i) => 12 + i * 82;

export default class Solitaire {
  init(p, cx) {
    this.dialog = p.dialog;
    // A request from before this copy started was already handled.
    this.lastReq = shared(`${K}.req`)?.t;
    if (this.dialog) {
      this.o = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, opt(k)]));
      return;
    }
    this.focus = cx.focus_handle();
    try { this.focus.focus(); } catch {}
    const kept = R.restoreGame(shared(GAME));
    if (kept && kept.g.draw === opt("draw") && kept.g.scoring === opt("scoring")) this.resume(kept);
    else this.deal();
  }

  /** Puts a kept deal back; its clock goes on from its time once the window shows. */
  resume(kept) {
    Object.assign(this, kept);
    this.won = false; this.offered = false; this.bonus = 0;
    this.pick = this.press = this.drag = this.fly = this.tip = null; this.trails = []; this.msg = "";
  }

  // ---- the kept deal: a change is written at most once a second, from a timer

  changed() { if (!this.won) this.dirty = true; }

  autosave(cx) {
    if (!this.dirty || this.saveTimer) return;
    const wait = Math.max(0, 1000 - (Date.now() - (this.savedAt ?? 0)));
    this.saveTimer = cx.timer.after(wait, () => {
      this.saveTimer = null;
      if (!this.dirty) return;
      this.dirty = false;
      this.savedAt = Date.now();
      if (!this.won) setShared(GAME, R.saveGame(this));
    });
  }

  /** A new deal, or one won: nothing is kept. */
  forget() {
    this.saveTimer?.cancel();
    this.saveTimer = null;
    this.dirty = false;
    if (shared(GAME) != null) setShared(GAME, null);
  }

  // ---- the game's life

  stats() { return { ...R.emptyStats(), ...(shared(`${K}.stats`) ?? {}) }; }
  bank() { return this.base + this.g.score; }
  saveVegas() { if (this.g.scoring === "vegas") setShared(`${K}.vegas`, this.bank()); }

  /** A game left unfinished counts as lost. */
  endGame() {
    if (this.counted && !this.won) setShared(`${K}.stats`, R.statEnd(this.stats(), { won: false, vegas: this.g.scoring === "vegas" ? this.bank() : undefined }));
    this.counted = false;
  }

  deal() {
    if (this.g) this.endGame();
    this.stop();
    this.forget();
    const scoring = opt("scoring");
    this.base = scoring === "vegas" && opt("keep") ? shared(`${K}.vegas`) ?? 0 : 0;
    this.g = R.newGame({ draw: opt("draw"), scoring });
    this.saveVegas();
    this.hist = [];
    this.seconds = 0; this.running = false; this.won = false; this.counted = false; this.offered = false; this.bonus = 0;
    this.pick = this.press = this.drag = this.fly = this.tip = null; this.trails = []; this.msg = "";
    if (HOST.resumeOnClose) this.changed();
  }

  stop() {
    for (const t of ["clock", "anim", "fin", "tipTimer"]) { this[t]?.cancel(); this[t] = null; }
  }

  begin(cx) {
    if (!this.counted && !this.won) { this.counted = true; setShared(`${K}.stats`, R.statPlayed(this.stats())); }
    if (this.won || this.clock) return;
    this.running = true;
    this.clock = cx.timer.every(1000, (cx) => {
      this.seconds++;
      R.tick(this.g, this.seconds, opt("timed"));
      cx.notify();
    });
  }

  /** Runs fn on the game; if it changed something, it can be undone. */
  act(cx, fn) {
    if (this.won || this.fin) return false;
    const before = R.copy(this.g);
    if (!fn(this.g)) return false;
    this.hist.push(before);
    if (this.hist.length > UNDO) this.hist.shift();
    this.pick = this.press = this.drag = this.tip = null; this.msg = "";
    this.begin(cx);
    this.saveVegas();
    this.changed();
    if (R.won(this.g)) this.victory(cx);
    else if (R.canAutoFinish(this.g) && !this.offered) this.offer();
    cx.notify();
    return true;
  }

  move(from, to, cx) { return this.act(cx, (g) => R.move(g, from, to)); }
  flip(i, cx) { return this.act(cx, (g) => R.flip(g, i)); }
  sendHome(loc, cx) {
    return this.act(cx, (g) => {
      const n = R.pile(g, loc).length - 1, i = R.homeFor(g, loc);
      return i >= 0 && R.move(g, { ...loc, n }, { type: "home", i });
    });
  }
  sendAll(cx) { return this.act(cx, (g) => R.sendAllHome(g) > 0); }
  stock(cx) {
    if (this.anim) { this.anim.cancel(); this.anim = null; cx.notify(); return; }
    if (!this.act(cx, (g) => R.drawStock(g)) && !this.g.stock.length && this.g.waste.length && !R.canRedeal(this.g)) {
      this.msg = "No more passes through the deck."; cx.notify();
    }
  }

  undo(cx) {
    if (!this.hist.length || this.won || this.fin) return;
    this.g = this.hist.pop();
    this.pick = this.press = this.drag = this.tip = null; this.msg = "";
    if (!R.canAutoFinish(this.g)) this.offered = false;
    this.saveVegas();
    this.begin(cx);
    this.changed();
  }

  offer() {
    this.offered = true;
    return openDialog("confirm", { title: "Solitaire", icon: "question", text: "Every card is face up.\nDo you want to finish the game?", buttons: [{ label: "&Yes", default: true, act: req("finish") }, { label: "&No" }] });
  }

  /** Plays the rest home, one card at a time, each sliding to its foundation. */
  finish(cx) {
    if (this.won || this.fin || !R.canAutoFinish(this.g)) return;
    this.pick = this.tip = null;
    this.begin(cx);
    this.fin = cx.timer.every(25, (cx) => {
      if (!this.fly) {
        const m = R.autoStep(this.g);
        if (!m) { this.fin?.cancel(); this.fin = null; cx.notify(); return; }
        const a = this.at(m.from);
        this.fly = { m, c: R.cardsAt(this.g, m.from)[0], x0: a.x, y0: a.y, x1: HOME_X(m.to.i), y1: 10, f: 0 };
      }
      if (++this.fly.f >= FLY) {
        R.move(this.g, this.fly.m.from, this.fly.m.to);
        this.fly = null;
        this.saveVegas();
        this.changed();
        if (R.won(this.g)) { this.fin.cancel(); this.fin = null; this.victory(cx); }
      }
      cx.notify();
    });
  }

  victory(cx) {
    this.stop(); this.forget(); this.won = true; this.running = false; this.pick = this.drag = this.press = this.tip = null;
    const timed = opt("timed");
    this.bonus = this.g.scoring === "standard" && timed ? R.timeBonus(this.seconds) : 0;
    if (this.bonus) R.addScore(this.g, this.bonus);
    this.saveVegas();
    setShared(`${K}.stats`, R.statEnd(this.stats(), { won: true, seconds: this.seconds, timed, vegas: this.g.scoring === "vegas" ? this.bank() : undefined }));
    this.counted = false;
    this.msg = this.bonus ? `You won! Time bonus: ${this.bonus}` : "You won!";
    sfx("tada"); this.trails = []; this.frame = 0; this.launched = 0; this.flying = null;
    this.anim = cx.timer.every(33, (cx) => {
      this.frame++;
      if (!this.flying) {
        if (this.launched === 52) { this.anim.cancel(); this.anim = null; cx.notify(); return; }
        const n = this.launched++;
        this.flying = { c: (n % 4) * 13 + 12 - Math.floor(n / 4), x: HOME_X(n % 4), y: 10, vx: -3 - Math.random() * 4, vy: -2 };
      }
      const f = this.flying; f.x += f.vx; f.y += f.vy; f.vy += 0.7;
      if (f.y >= H - CH) { f.y = H - CH; f.vy = -Math.max(4, Math.abs(f.vy) * 0.8); }
      this.trails.push({ c: f.c, x: f.x, y: f.y });
      if (this.trails.length > 300) this.trails.shift();
      if (f.x < -CW) this.flying = null;
      if (this.frame > 5200) { this.anim.cancel(); this.anim = null; }
      cx.notify();
    });
  }

  hint(cx) {
    if (this.won || this.fin) return;
    this.tipTimer?.cancel();
    const h = R.hint(this.g);
    if (!h) { this.tip = null; this.msg = "No more moves. Deal again (F2)."; sfx("ding"); cx.notify(); return; }
    this.tip = h; this.pick = null; this.msg = "";
    this.tipTimer = cx.timer.after(1400, (cx) => { this.tip = null; this.tipTimer = null; cx.notify(); });
    cx.notify();
  }

  // ---- where things are on the table (Win98 px)

  tabYs(i) {
    const p = this.g.tab[i], ys = [];
    const faceCount = p.filter((c) => c.up).length;
    const step = Math.min(18, (H - 126 - CH - (p.length - faceCount) * 7) / Math.max(1, faceCount - 1));
    let y = 126;
    for (const c of p) { ys.push(y); y += c.up ? Math.max(4, step) : 7; }
    return ys;
  }

  /** The top-left corner of the card at a place. */
  at(loc) {
    if (loc.type === "home") return { x: HOME_X(loc.i), y: 10 };
    if (loc.type === "waste") {
      const visible = Math.min(this.g.draw, this.g.waste.length);
      return { x: 94 + (loc.n - this.g.waste.length + visible) * 15, y: 10 };
    }
    const ys = this.tabYs(loc.i);
    return { x: TAB_X(loc.i), y: ys[loc.n] ?? 126 };
  }

  /** Where a card dropped on pile `to` would land. */
  landing(to) {
    if (to.type === "home") return { x: HOME_X(to.i), y: 10 };
    const ys = this.tabYs(to.i);
    return { x: TAB_X(to.i), y: ys.length ? ys[ys.length - 1] : 126 };
  }

  point(e) {
    const b = e.bounds;
    return { x: (e.position.x - b.x) / scale(), y: (e.position.y - b.y) / scale() };
  }

  target(x, y) {
    if (y < 116) { for (let i = 0; i < 4; i++) if (x >= HOME_X(i) && x <= HOME_X(i) + CW) return { type: "home", i }; }
    if (y >= 122) { const i = Math.floor((x - 12) / 82); if (i >= 0 && i < 7 && x <= TAB_X(i) + CW) return { type: "tab", i }; }
    return null;
  }

  // ---- input

  down(loc, e, cx) {
    cx.stop_propagation();
    this.focus?.focus();
    if (this.anim) { this.anim.cancel(); this.anim = null; cx.notify(); return; }
    if (this.won || this.fin) return;
    this.tip = null;
    if (this.pick && this.move(this.pick, loc, cx)) return;
    const p = R.pile(this.g, loc);
    if (loc.type === "tab" && p[loc.n] && !p[loc.n].up) {
      if (loc.n === p.length - 1) this.flip(loc.i, cx);
      return;
    }
    if (!R.validPick(this.g, loc)) { this.pick = null; cx.notify(); return; }
    this.press = { loc, x: e.position.x, y: e.position.y, dx: (e.local_position?.x ?? 0) / scale(), dy: (e.local_position?.y ?? 0) / scale() };
    cx.notify();
  }

  key(e, cx) {
    const k = (e.key ?? "").toLowerCase(), mod = e.modifiers?.control || e.modifiers?.platform;
    if (k === "f2") { this.deal(); cx.notify(); }
    else if (k === "h" && !mod) this.hint(cx);
    else if (k === "z" && mod) { this.undo(cx); cx.notify(); }
    else if (k === "escape" && (this.pick || this.tip)) { this.pick = this.tip = null; cx.notify(); }
  }

  open(kind) {
    return openOverlay({ mod: HOST.mod, kind: "dialog", modal: true, width: unit()(kind === "deck" ? 384 : 340), props: { role: "sol", dialog: kind } });
  }

  leave(state) {
    this.stop();
    if (HOST.resumeOnClose && !this.won) {
      this.saveTimer?.cancel();
      this.saveTimer = null;
      this.dirty = false;
      setShared(GAME, R.saveGame(this));
    } else if (!state) {
      this.endGame();
      this.changed();
    }
    setApp("sol", state);
  }

  quit() { this.leave(null); }

  command(cmd, cx) {
    if (cmd === "deal") this.deal();
    if (cmd === "undo") this.undo(cx);
    if (cmd === "hint") this.hint(cx);
    if (cmd === "finish") this.finish(cx);
    if (cmd === "options" || cmd === "deck" || cmd === "stats") this.open(cmd);
    if (cmd === "resetvegas") { this.base = this.g.scoring === "vegas" ? -this.g.score : 0; setShared(`${K}.vegas`, 0); this.changed(); }
    if (cmd === "exit") this.quit();
    if (cmd === "help") openDialog("message", { title: "Solitaire Help", width: 400, text: [
      "Build each suit from Ace to King on the four foundations at the top right.",
      "Build the columns down in alternating colors. Only a King can fill an empty column.",
      "Click the deck to turn over cards. Drag or click cards to move them.",
      "Double-click or right-click a card to send it home; right-click the table to send every card that can go.",
      "H shows a hint, F2 deals, Ctrl+Z undoes.",
      "Vegas: each deal costs $52 and each card home pays $5; Draw Three allows three passes, Draw One one.",
    ].join("\n") });
    if (cmd === "about") openDialog("message", { title: "About Solitaire", text: "Solitaire\n" + HOST.product + "\n\nKlondike. A little patience goes a long way." });
  }

  // ---- drawing

  card(u, c, up = true, selected = false, deck = opt("deck")) {
    const file = up ? `${selected ? "select-" : ""}${R.suit(c)}-${R.rank(c)}` : `back-${deck}`;
    return div().relative().w(u(CW)).h(u(CH)).child(image(HOST.card(file)).w(u(CW)).h(u(CH)));
  }

  ring(u, x, y, h = CH) {
    return div().absolute().left(u(x - 2)).top(u(y - 2)).w(u(CW + 4)).h(u(h + 4)).border(u(2)).border_color("#ffff00").rounded(u(4));
  }

  dialogView(u) {
    const kind = this.dialog, p = props(), o = this.o;
    const radio = (text, selected, fn) => own(div().id(`sol-opt-${text}`).py(u(3)).child(`${selected ? "◉" : "○"}  ${text}`).on_click(fn));
    const check = (text, key) => own(h_flex().id(`sol-chk-${key}`).py(u(3)).gap(u(6)).items_center()
      .child(div().w(u(13)).h(u(13)).flex_none().bg("#ffffff").border(u(1)).border_color("#808080").flex().items_center().justify_center().text_size(u(10)).child(o[key] ? "✓" : ""))
      .child(div().child(text)).on_click((_e, cx) => { o[key] = !o[key]; cx.notify(); }));
    const group = (title, children) => v_flex().flex_1().gap(u(1)).child(div().font_weight(700).pb(u(2)).child(title)).children(children);
    const close = () => closeOverlay(p.overlay);
    let body = v_flex().p(u(12)).gap(u(8));
    let buttons;
    let title;
    if (kind === "options") {
      title = "Options";
      body.child(h_flex().gap(u(16)).items_start()
        .child(group("Draw", [1, 3].map((n) => radio(n === 1 ? "Draw One" : "Draw Three", o.draw === n, (_e, cx) => { o.draw = n; cx.notify(); }))))
        .child(group("Scoring", [["standard", "Standard"], ["vegas", "Vegas"], ["none", "None"]].map(([v, t]) => radio(t, o.scoring === v, (_e, cx) => { o.scoring = v; cx.notify(); })))));
      body.child(h_flex().gap(u(16)).items_start()
        .child(v_flex().flex_1().child(check("Timed game", "timed")).child(check("Status bar", "status")))
        .child(v_flex().flex_1().child(check("Outline dragging", "outline")).child(check("Keep Vegas score", "keep"))));
      body.child(div().text_color("#404040").child("Changing Draw or Scoring deals a new game."));
      buttons = [["OK", () => { for (const k of ["draw", "scoring", "timed", "status", "outline", "keep"]) setShared(`${K}.${k}`, o[k]); close(); }, true], ["Cancel", close]];
    } else if (kind === "deck") {
      title = "Select Card Back";
      body.child(div().child("Select a card back:"));
      for (let row = 0; row < BACKS / 4; row++)
        body.child(h_flex().gap(u(8)).children([0, 1, 2, 3].map((j) => {
          const n = row * 4 + j;
          return own(div().id(`sol-deck-${n}`).p(u(3)).border(u(2)).border_color(o.deck === n ? "#000080" : "#c0c0c0").child(this.card(u, 0, false, false, n)).on_click((e, cx) => {
            o.deck = n; cx.notify();
            if (e.click_count >= 2) { setShared(`${K}.deck`, n); close(); }
          }));
        })));
      buttons = [["OK", () => { setShared(`${K}.deck`, o.deck); close(); }, true], ["Cancel", close]];
    } else {
      title = "Statistics";
      const s = this.stats(), vegas = shared(`${K}.vegas`) ?? 0;
      const pct = s.played ? Math.round((100 * s.won) / s.played) : 0;
      const row = (k, v) => h_flex().child(div().w(u(150)).child(k)).child(div().font_weight(700).child(String(v)));
      body.child(v_flex().gap(u(3))
        .child(row("Games played:", s.played))
        .child(row("Games won:", `${s.won} (${pct}%)`))
        .child(row("Current streak:", s.streak))
        .child(row("Longest streak:", s.bestStreak))
        .child(row("Best time:", s.bestTime === null ? "none yet" : `${s.bestTime} second${s.bestTime === 1 ? "" : "s"}`))
        .child(row("Best Vegas score:", s.bestVegas === null ? "none yet" : R.money(s.bestVegas)))
        .child(row("Vegas score now:", R.money(vegas))));
      buttons = [
        ["Reset", () => setShared(`${K}.stats`, R.emptyStats())],
        ["Reset Vegas", () => setShared(`${K}.req`, { cmd: "resetvegas", t: Date.now() })],
        ["OK", close, true],
      ];
    }
    body.child(h_flex().mt(u(4)).gap(u(8)).justify_end().children(buttons.map(([t, fn, d]) =>
      button(u, `sol-b-${t}`, t, () => fn(), { w: t === "Reset Vegas" ? 90 : 75, h: 23, default: Boolean(d) }))));
    return root(u, win(u, { id: "sol-dialog", title, body, controls: [["close", close]], w: kind === "deck" ? 380 : 336 }));
  }

  menuBar(u) {
    const menu = own(h_flex().h(u(19)).items_center().gap(u(2)));
    for (const name of ["Game", "Help"]) {
      const entries = name === "Game"
        ? [["&Deal", "deal", "F2"], null, ["&Undo", "undo", "Ctrl+Z"], ["&Hint", "hint", "H"], null, ["De&ck...", "deck"], ["&Options...", "options"], ["&Statistics...", "stats"], null, ["E&xit", "exit"]]
        : [["&Contents", "help"], null, ["&About Solitaire...", "about"]];
      menu.child(bevel(u, this.menu === name && shared(HOST.menuOwner) === "sol" ? "pressed" : "flat", label(`&${name}`), { pad: [1, 6] }).id(`sol-menu-${name}`).on_mouse_down("left", (e, cx) => {
        cx.stop_propagation(); this.menu = name;
        openMenu(entries.map((it) => it ? { label: it[0], shortcut: it[2], act: req(it[1]), disabled: (it[1] === "undo" && (!this.hist.length || this.won)) || (it[1] === "hint" && this.won) } : { sep: true }), { x: e.bounds.x, y: e.bounds.y + e.bounds.height }, { owner: "sol" });
        cx.notify();
      }));
    }
    return menu;
  }

  render(cx) {
    const u = unit();
    if (this.dialog) return this.dialogView(u);
    const request = shared(`${K}.req`);
    if (request && request.t !== this.lastReq) { this.lastReq = request.t; this.command(request.cmd, cx); }
    this.autosave(cx);
    // New Draw or Scoring options deal a new game.
    if (opt("draw") !== this.g.draw || opt("scoring") !== this.g.scoring) this.deal();
    const open = apps().sol === "open";
    if (!open) { this.stop(); this.drag = this.press = null; this.wasOpen = false; return div(); }
    if (!this.wasOpen) { this.wasOpen = true; try { this.focus.focus(); } catch {} }
    if (this.running && !this.won && !this.clock) this.begin(cx);
    const g = this.g, outline = opt("outline"), timed = opt("timed");

    const table = div().id("sol-table").relative().w(u(W)).h(u(H)).flex_none().bg("#008000").overflow_hidden()
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.focus.focus(); if (this.anim) { this.anim.cancel(); this.anim = null; } this.pick = null; cx.notify(); })
      .on_mouse_down("right", (e, cx) => { cx.stop_propagation(); this.focus.focus(); this.sendAll(cx); })
      .on_hover((hovered, cx) => { if (!hovered && this.press) { this.press = this.drag = null; cx.notify(); } })
      .on_mouse_move((e, cx) => {
        if (!this.press) return;
        const p = this.point(e);
        if (this.drag || Math.abs(e.position.x - this.press.x) + Math.abs(e.position.y - this.press.y) > 4) {
          this.drag = { x: p.x - this.press.dx, y: p.y - this.press.dy }; this.pick = null; cx.notify();
        }
      }).on_mouse_up("left", (e, cx) => {
        if (!this.press) return;
        const from = this.press.loc;
        if (this.drag) { const p = this.point(e), to = this.target(p.x, p.y); if (to) this.move(from, to, cx); this.pick = null; }
        else this.pick = this.pick && same(this.pick, from) ? null : from;
        this.press = this.drag = null; cx.notify();
      });
    const spot = (x, y) => div().absolute().left(u(x)).top(u(y)).w(u(CW)).h(u(CH)).border(u(1)).border_color("#004000").rounded(u(3));
    const canRedeal = R.canRedeal(g);
    table.child(spot(12, 10).id("sol-stock").when(g.stock.length > 0, (el) => el.child(this.card(u, 0, false)))
      .when(!g.stock.length, (el) => el.flex().items_center().justify_center().text_size(u(32)).text_color("#004000").child(canRedeal ? "↻" : "✕"))
      .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.focus.focus(); if (!this.fin) this.stock(cx); }));
    const tipFrom = this.tip?.from;
    const add = (loc, c, x, y, up = true) => {
      if (!outline && this.drag && this.press && this.press.loc.type === loc.type && this.press.loc.i === loc.i && loc.n >= this.press.loc.n) return;
      if (this.fly && same(this.fly.m.from, loc)) return;
      const inPick = (s) => s && s.type === loc.type && s.i === loc.i && loc.n >= s.n;
      const selected = up && (inPick(this.pick) || inPick(tipFrom));
      const top = loc.n === R.pile(g, loc).length - 1;
      table.child(this.card(u, c, up, selected).absolute().left(u(x)).top(u(y)).id(`sol-${loc.type}-${loc.i}-${loc.n}`)
        .on_mouse_down("left", (e, cx) => this.down(loc, e, cx))
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation(); this.focus.focus();
          if (up && top && loc.type !== "home" && R.homeFor(g, loc) >= 0) this.sendHome(loc, cx);
        })
        .on_click((e, cx) => { cx.stop_propagation(); if (e.click_count >= 2 && up && top && loc.type !== "home") { this.press = this.pick = null; this.sendHome(loc, cx); } }));
    };
    const visible = Math.min(g.draw, g.waste.length);
    for (let j = g.waste.length - visible; j < g.waste.length; j++) add({ type: "waste", i: 0, n: j }, g.waste[j], 94 + (j - g.waste.length + visible) * 15, 10);
    for (let i = 0; i < 4; i++) {
      const p = g.home[i], loc = { type: "home", i, n: p.length - 1 };
      table.child(spot(HOME_X(i), 10).id(`sol-home-spot-${i}`).on_mouse_down("left", (e, cx) => this.down(loc, e, cx)));
      if (p.length) add(loc, p[p.length - 1], HOME_X(i), 10);
    }
    for (let i = 0; i < 7; i++) {
      const p = g.tab[i], ys = this.tabYs(i);
      table.child(spot(TAB_X(i), 126).id(`sol-tab-spot-${i}`).on_mouse_down("left", (e, cx) => this.down({ type: "tab", i, n: 0 }, e, cx)));
      p.forEach((c, n) => add({ type: "tab", i, n }, c.c, TAB_X(i), ys[n], c.up));
    }
    // The hint: the cards to move are highlighted, and where they go is ringed.
    if (this.tip) {
      if (this.tip.stock) table.child(this.ring(u, 12, 10));
      else if (this.tip.flip !== undefined) { const ys = this.tabYs(this.tip.flip); table.child(this.ring(u, TAB_X(this.tip.flip), ys[ys.length - 1])); }
      else { const l = this.landing(this.tip.to); table.child(this.ring(u, l.x, l.y)); }
    }
    if (this.drag && this.press) {
      const cards = R.cardsAt(g, this.press.loc);
      if (outline) table.child(div().absolute().left(u(this.drag.x)).top(u(this.drag.y)).w(u(CW)).h(u(CH + (cards.length - 1) * 18)).border(u(1)).border_dashed().border_color("#000000"));
      else cards.forEach((c, i) => table.child(this.card(u, c).absolute().left(u(this.drag.x)).top(u(this.drag.y + i * 18))));
    }
    if (this.fly) {
      const f = this.fly, t = f.f / FLY;
      table.child(this.card(u, f.c).absolute().left(u(f.x0 + (f.x1 - f.x0) * t)).top(u(f.y0 + (f.y1 - f.y0) * t)));
    }
    for (const f of this.trails) table.child(this.card(u, f.c).absolute().left(u(f.x)).top(u(f.y)));

    let status = null;
    if (opt("status")) {
      const score = g.scoring === "vegas" ? `Score: ${R.money(this.bank())}` : g.scoring === "standard" ? `Score: ${g.score}` : "";
      const limit = R.passLimit(g);
      status = own(h_flex().h(u(19)).gap(u(2))
        .child(well(u, div().truncate().child(this.msg || (this.won ? "You won!" : ""))).flex_1().min_w(0))
        .when(Number.isFinite(limit), (el) => el.child(well(u, div().child(`Pass ${Math.min(g.passes, limit)} of ${limit}`)).w(u(80))))
        .when(Boolean(score), (el) => el.child(well(u, div().child(score)).w(u(95))))
        .when(timed, (el) => el.child(well(u, div().child(`Time: ${this.seconds}`)).w(u(80)))));
    }
    return root(u, div().id("sol-root").flex().flex_col().track_focus(this.focus).on_key_down((e, cx) => this.key(e, cx))
      .child(win(u, { id: "sol", title: HOST.solTitle, icon: icon(u, "sol", 16), controls: [["min", () => this.leave("min"), "Minimize"], ["close", () => this.quit(), "Close"]], menu: this.menuBar(u), body: table, status, w: 602 })));
  }
}
