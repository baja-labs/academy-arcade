// FreeCell: eight columns, four free cells, four home cells.
// The rules are in freecell-rules.js; this is the window, the mouse and the menus.
// Kept with setShared: <host>.freecell.stats (won, lost, streaks) and
// <host>.freecell.game (the game in play, so a reload of the mod keeps it).

import { HOST } from "./game-host.js";
import { div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, setShared, props, openOverlay, closeOverlay } from "herdr";
import { unit, scale, root, win, icon, own, button, label, bevel, well, field, apps, setApp, openMenu, openDialog, sfx, C, ASSETS } from "./kit.js";
import * as R from "./freecell-rules.js";

const KEY = "freecell";
const OPTIONS = `${HOST.mod}.${KEY}.options`;
const LESSON_H = 38;
const W = 644, H = 430, CW = 71, CH = 96;
const TOP = 6, COLS_Y = 112, PITCH = 79, COL_X = 10;
const cellX = (i) => 6 + i * 73;
const homeX = (i) => W - 6 - CW - (3 - i) * 73;
const colX = (i) => COL_X + i * PITCH;
const req = (cmd) => ({ shared: [`${HOST.mod}.${KEY}.req`, { cmd, t: Date.now() }] });
const same = (a, b) => Boolean(a && b && a.type === b.type && a.i === b.i);

const exact = (a, b) => same(a, b) && a.n === b.n;
const cardName = c => ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][R.rank(c)-1] +
  [" hearts", " diamonds", " clubs", " spades"][R.suit(c)];

export default class FreeCell {
  init(p, cx) {
    this.focus = cx.focus_handle();
    this.dialog = p?.dialog ?? null;
    if (this.dialog) {
      this.text = String(shared(`${HOST.mod}.${KEY}.game`)?.n ?? "");
      this.fresh = true;
      this.error = "";
      this.focus.focus();
      return;
    }
    this.lastReq = shared(`${HOST.mod}.${KEY}.req`)?.t;
    this.wasOpen = false;
    this.pick = this.press = this.drag = null;
    this.msg = "";
    const kept = R.restoreGame(shared(`${HOST.mod}.${KEY}.game`));
    if (kept) Object.assign(this, { n: kept.n, g: kept.g, history: kept.history ?? [], won: Boolean(kept.won), counted: kept.counted ?? null });
    else this.start(R.randomGame());
    const prefs = shared(OPTIONS);
    this.indicator = prefs?.indicator !== false;
    this.practice(prefs?.step, false);
  }

  // Settings belong to this host's FreeCell profile. Null means normal play.
  saveOptions() {
    setShared(OPTIONS, { indicator: this.indicator, step: this.lesson?.step ?? null });
  }

  practice(step, write = true) {
    const next = R.practice(step);
    if (next) {
      if (!this.lesson) this.real = { g: this.g, won: this.won };
      this.g = next.g;
      this.won = false;
    } else if (this.real) {
      Object.assign(this, this.real);
      this.real = null;
    }
    this.lesson = next;
    this.pick = this.press = this.drag = null;
    this.errorMove = false;
    this.msg = "";
    if (write) this.saveOptions();
  }

  reject(reason) {
    this.errorMove = true;
    this.msg = reason;
    this.pick = this.press = this.drag = null;
    sfx("ding");
  }

  attempt(from, to) {
    const task = this.lesson;
    const result = R.move(this.g, from, to);
    if (!task) return this.play(result);
    if (!exact(from, task.from) || !same(to, task.to)) {
      this.reject(result.reason || "Try the marked destination for this step.");
      return false;
    }
    if (!result.ok && result.code !== "capacity") {
      this.reject(result.reason);
      return false;
    }
    this.practice(task.step + 1);
    if (!result.ok) this.reject(result.reason);
    return result.ok;
  }

  // ---- the game

  start(n) {
    this.errorMove = false;
    this.n = n;
    this.g = R.deal(n);
    this.history = [];
    this.won = false;
    this.counted = null;
    this.pick = this.press = this.drag = null;
    this.msg = "";
    this.keep();
  }

  keep() {
    if (this.lesson) return;
    setShared(`${HOST.mod}.${KEY}.game`, { v: 1, n: this.n, g: this.g, history: this.history.slice(-400), won: this.won, counted: this.counted });
  }

  stats() { return shared(`${HOST.mod}.${KEY}.stats`) ?? R.freshStats(); }

  /** A game left with moves made and not won is a loss, once per deal. */
  abandon() {
    if (this.won || this.counted || !this.history.length) return;
    setShared(`${HOST.mod}.${KEY}.stats`, R.record(this.stats(), "lost"));
    this.counted = "lost";
  }

  restart() {
    this.abandon();
    const counted = this.counted;
    this.start(this.n);
    this.counted = counted;
    this.keep();
  }

  /** Puts the result of a legal move in play, then every safe card goes home. */
  play(result) {
    if (this.lesson) return false;
    if (!result.ok) {
      if (result.reason) this.reject(result.reason);
      return false;
    }
    this.errorMove = false;
    this.history.push(this.g);
    this.g = R.autoHome(result.game).game;
    this.pick = this.press = this.drag = null;
    this.msg = "";
    if (R.won(this.g)) {
      this.won = true;
      if (this.counted !== "won") {
        setShared(`${HOST.mod}.${KEY}.stats`, R.record(this.stats(), "won"));
        this.counted = "won";
      }
      sfx("tada");
      openDialog("message", { title: "FreeCell", icon: "info", text: `Congratulations, you won game #${this.n}\nin ${this.g.moves} moves!\n\nChoose New from the Game menu to play again.` });
    } else if (!R.hasMoves(this.g)) this.msg = "No more moves. Undo or start a new game.";
    this.keep();
    return true;
  }

  undo() {
    if (this.lesson) return this.practice(Math.max(0, this.lesson.step - 1));
    this.errorMove = false;
    if (!this.history.length || this.won) return;
    this.g = this.history.pop();
    this.pick = this.press = this.drag = null;
    this.msg = "";
    this.keep();
  }

  command(cmd, n) {
    if (cmd === "indicator") { this.indicator = !this.indicator; this.saveOptions(); return; }
    if (cmd === "tutorial") { this.practice(this.lesson ? null : 0); return; }
    if (this.lesson) {
      if (cmd === "exit") { setApp(KEY, null); return; }
      if (cmd === "restart") { this.practice(0); return; }
      if (["new", "select", "play"].includes(cmd)) { this.reject("Exit the tutorial before changing deals."); return; }
    }
    if (cmd === "new") { this.abandon(); this.start(R.randomGame()); }
    if (cmd === "play" && R.validGame(n)) { this.abandon(); this.start(n); }
    if (cmd === "select") openOverlay({ mod: HOST.mod, frame: "none", kind: "dialog", modal: true, width: unit()(300), props: { role: KEY, dialog: "select" } });
    if (cmd === "restart") this.restart();
    if (cmd === "undo") this.undo();
    if (cmd === "stats") openDialog("message", { title: "FreeCell Statistics", icon: "info", text: R.statsText(this.stats()) });
    if (cmd === "exit") {
      if (!HOST.resumeOnClose) { this.abandon(); this.start(R.randomGame()); }
      else if (this.won) setShared(`${HOST.mod}.${KEY}.game`, null);
      setApp(KEY, null);
    }
    if (cmd === "help") openDialog("message", { title: "How to Play FreeCell", icon: "question", width: 400, text:
      "Goal: put all 52 cards at the top right, from Ace to King in each suit. There is no draw pile.\n\n" +
      "Build the eight columns down in alternating colours: a red 7 on a black 8.\n" +
      "Each free cell holds any one card. Any card or ordered run can fill an empty column.\n\n" +
      "Click a bottom card, then a blue outline. Click the visible strip of a card to select a run. Yellow marks your selection. H shows a move. Esc cancels.\n" +
      "Park one card in each free cell at the top left to uncover an Ace. Keep cells empty when you can to move longer runs.\n" +
      "Cards that no other card can need go home by themselves.\n\n" +
      "Settings lets you practice without changing your deal or hide the move limit. Empty columns help unless you are moving into one.\n\n" +
      "F2 deals a new game, F3 selects a game, Ctrl+Z undoes." });
    if (cmd === "about") openDialog("message", { title: "About FreeCell", icon: "info", text: `FreeCell\n${HOST.product}\n\nOne million deals, numbered 1 to 1,000,000.\nF3 selects a numbered Academy deal.` });
  }

  // Keep the window text at the chosen size. The centered window needs
  // clearance above and below for the taskbar, plus its own frame and bars.
  fitBoard() {
    const k = scale();
    const view = window.viewport_size();
    const width = view.width - 6 * k;
    const height = view.height - (64 + 2 * 28 + (this.lesson ? LESSON_H : 0)) * k;
    // Trim unused felt first. A full deal needs seven cards in a column.
    const dealHeight = COLS_Y + 6 * 18 + CH + 4;
    const pixels = Math.max(0.8, Math.min(k, width / W, height / dealHeight));
    const rows = Math.min(H, Math.max(dealHeight, Math.floor(height / pixels)));
    if (this.cardScale !== pixels || this.boardHeight !== rows) {
      this.press = this.drag = null;
      this.cardScale = pixels;
      this.boardHeight = rows;
    }
    return pixels / k;
  }

  // ---- the mouse

  // One hit surface for the entire board. Only the visible band of each
  // overlapping card belongs to that card, even during a selection redraw.
  point(e) {
    const p = e.local_position ?? (e.bounds && {
      x: e.position.x - e.bounds.x, y: e.position.y - e.bounds.y
    });
    return p && { x: p.x / this.cardScale, y: p.y / this.cardScale };
  }

  hit(p, drop = false) {
    if (!p || p.x < 0 || p.x >= W || p.y < 0 || p.y >= this.boardHeight) return null;
    const { x, y } = p;
    if (y < COLS_Y) {
      if (y < TOP - 2 || y > TOP + CH + 2) return null;
      for (let i = 0; i < 4; i++) {
        for (const type of ["cell", "home"]) {
          const left = type === "cell" ? cellX(i) : homeX(i);
          if (x >= left - 1 && x < left + CW + 1) return { type, i };
        }
      }
      return null;
    }
    const i = Math.floor((x - COL_X + 4) / PITCH);
    if (i < 0 || i >= 8) return null;
    const last = this.g.cols[i].length - 1;
    if (drop) return { type: "col", i };
    if (x < colX(i) || x >= colX(i) + CW || y >= COLS_Y + Math.max(0, last) * this.step(i) + CH) return null;
    return { type: "col", i, n: Math.min(last, Math.floor((y - COLS_Y) / this.step(i))) };
  }

  choose(loc) {
    this.errorMove = false;
    this.pick = loc;
    if (this.lesson) {
      this.msg = this.lesson.blocked ? "Try the orange outline." : "Click the blue outline.";
      return;
    }
    const cards = R.taken(this.g, loc);
    this.msg = cards.length > 1 ? cards.length + " cards selected. Click a blue outline." :
      "Selected " + cardName(cards[0]) + ". Click a blue outline.";
    if (cards.length > R.maxMove(this.g)) {
      this.errorMove = true;
      this.msg = `${cards.length} selected. Limit ${R.maxMove(this.g)}. Free a cell or clear a column.`;
    } else if (!this.targets().length) this.msg = "No legal destination. Try another card.";
  }

  targets() {
    const result = [];
    if (this.pick) for (const type of ["cell", "home", "col"]) {
      for (let i = 0; i < (type === "col" ? 8 : 4); i++) {
        if (R.check(this.g, this.pick, { type, i }).ok) result.push({ type, i });
      }
    }
    return result;
  }

  hint() {
    if (this.won) return;
    this.pick = this.press = this.drag = null;
    this.errorMove = false;
    if (this.lesson) { if (this.lesson.from) this.choose(this.lesson.from); return; }
    const next = R.hint(this.g);
    if (!next) { this.msg = "Try Undo or choose another card."; return; }
    const { from, to, uncover } = next;
    this.pick = from;
    const place = to.type === "cell" ? "free cell" : to.type === "home" ? "home" : "column";
    this.msg = "Click " + place + " " + (to.i + 1) + (uncover != null ? " to uncover " + cardName(uncover) : " for the selected cards") + ".";
  }

  down(e, cx) {
    cx.stop_propagation();
    this.focus.focus();
    if (this.won || (this.lesson && !this.lesson.from)) return;
    this.errorMove = false;
    const p = this.point(e), loc = this.hit(p);
    this.press = this.drag = null;
    const to = this.hit(p, true);
    const previous = this.pick;
    if (previous && to && !same(previous, to)) {
      this.attempt(previous, to);
    } else if (!loc) {
      this.pick = null;
      this.msg = "";
    } else {
      const cards = R.taken(this.g, loc);
      if (this.lesson && !exact(loc, this.lesson.from)) {
        this.reject("Start with the yellow outline. Click its top card.");
      } else if (!cards.length) {
        this.msg = loc.type === "home" ? "Cards stay home. Pick a card below." : "Pick a bottom card first.";
      } else if (!R.isRun(cards)) {
        this.pick = null;
        this.msg = "Covered card. Choose a bottom card or a descending run.";
      } else if (!this.lesson && e.click_count === 2 && exact(previous, loc) && cards.length === 1) {
        this.pick = null;
        this.play(R.sendAway(this.g, loc));
      } else {
        this.choose(loc);
        const x = loc.type === "cell" ? cellX(loc.i) : colX(loc.i);
        const y = loc.type === "cell" ? TOP : COLS_Y + loc.n * this.step(loc.i);
        this.press = { loc, x: p.x, y: p.y, dx: p.x - x, dy: p.y - y, toggle: exact(previous, loc) };
      }
    }
    cx.notify();
  }

  movePointer(e, cx) {
    if (!this.press) return;
    if (e.pressed_button !== "left") {
      this.press = this.drag = null;
      cx.notify();
      return;
    }
    const p = this.point(e);
    if (!p) return;
    const a = this.press;
    if (!this.drag && Math.hypot(p.x - a.x, p.y - a.y) * this.cardScale < 5) return;
    this.drag = { x: p.x - a.dx, y: p.y - a.dy, over: this.hit(p, true) };
    cx.notify();
  }

  up(e, cx) {
    if (!this.press) return;
    const { loc, toggle } = this.press;
    const to = this.hit(this.point(e), true);
    if (this.drag && to && !same(to, loc)) {
      this.attempt(loc, to);
    } else if (this.drag || toggle || !to) {
      this.errorMove = false;
      this.pick = null;
      this.msg = "";
    }
    this.drag = this.press = null;
    cx.notify();
  }

  step(i) {
    const n = this.g.cols[i].length;
    return n < 2 ? 18 : Math.min(18, ((this.boardHeight ?? H) - COLS_Y - CH - 4) / (n - 1));
  }

  // ---- drawing

  card(u, c, selected = false) {
    return image(`${ASSETS}/img/sol-${selected ? "select-" : ""}${R.suit(c)}-${R.rank(c)}.svg`).w(u(CW)).h(u(CH)).flex_none();
  }

  menuBar(u) {
    const game = [["&New Game", "new", "F2"], ["&Select Game...", "select", "F3"], ["&Restart Game", "restart"], null, ["&Undo", "undo", "Ctrl+Z"], ["S&tatistics...", "stats"], null, ["E&xit", "exit"]];
    const settings = [["Show move &limit", "indicator", undefined, this.indicator], ["Guided &tutorial", "tutorial", undefined, Boolean(this.lesson)]];
    const canUndo = this.lesson ? this.lesson.step > 0 : this.history.length && !this.won;
    const help = [["&How to Play", "help"], null, ["&About FreeCell...", "about"]];
    return own(h_flex().flex_none().h(u(18)).items_center().children(["&Game", "&Settings", "&Help"].map((name, i) =>
      bevel(u, shared(HOST.menuOwner) === `${KEY}-${i}` ? "well" : "flat", label(name), { pad: [0, 6] }).id(`${KEY}-menu-${i}`).h(u(18)).justify_center()
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          const items = [game, settings, help][i].map(it => it ? {
            label: it[0], shortcut: it[2], checked: it[3], act: req(it[1]),
            disabled: (it[1] === "undo" && !canUndo) ||
              (it[1] === "restart" && !this.lesson && !this.history.length) ||
              (Boolean(this.lesson) && ["new","select"].includes(it[1])),
          } : { sep: true });
          const b = e.bounds;
          openMenu(items, b ? { x: b.x, y: b.y + b.height } : undefined, { owner: `${KEY}-${i}` });
          cx.notify();
        })))
      .child(div().flex_1())
      .child(button(u, "freecell-hint", "Hint (H)", (_e, cx) => { this.hint(); cx.notify(); }, { w: 58, h: 18, disabled: this.won }))
      .child(button(u, "freecell-undo", "Undo", (_e, cx) => { this.undo(); cx.notify(); }, { w: 46, h: 18, disabled: !canUndo }))
      .child(button(u, "freecell-rules", "How to play", () => this.command("help"), { w: 77, h: 18 })));
  }

  key(e, cx) {
    const m = e.modifiers ?? {};
    if (e.key === "f2") this.command("new");
    else if (e.key === "f3") this.command("select");
    else if ((m.control || m.platform) && e.key === "z") this.undo();
    else if (e.key === "h") this.hint();
    else if (e.key === "backspace") this.undo();
    else if (e.key === "escape") { this.errorMove = false; this.pick = this.press = this.drag = null; this.msg = ""; }
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  table(u) {
    const g = this.g;
    const t = div().id(`${KEY}-table`).relative().w(u(W)).h(u(this.boardHeight)).flex_none().bg("#008000").overflow_hidden()
      .on_mouse_down("left", (e, cx) => this.down(e, cx))
      .on_window_mouse_move((e, cx) => this.movePointer(e, cx))
      .on_window_mouse_up("left", (e, cx) => this.up(e, cx));
    const spot = (x, y, id) => div().id(id).absolute().left(u(x)).top(u(y)).w(u(CW)).h(u(CH)).border(u(1)).border_color("#004000").rounded(u(2));
    const add = (loc, c, x, y) => {
      const selected = same(this.pick, loc) && (loc.type !== "col" || loc.n >= this.pick.n);
      if (selected && this.drag) return;
      t.child(this.card(u, c, selected).absolute().left(u(x)).top(u(y)).id(`${KEY}-${loc.type}-${loc.i}-${loc.n ?? 0}`));
    };
    const empty = (slot, text) => slot.flex().items_center().justify_center()
      .text_size(u(11)).line_height(u(14) + "px").text_color("#dbf6d7").child(text);
    // Free cells, a picture between, home cells.
    for (let i = 0; i < 4; i++) {
      const loc = { type: "cell", i };
      t.child(empty(spot(cellX(i), TOP, `${KEY}-cell-spot-${i}`), "Free " + (i+1)));
      if (g.cells[i] !== null) add(loc, g.cells[i], cellX(i), TOP);
    }
    t.child(div().absolute().left(u((cellX(3) + CW + homeX(0)) / 2 - 16)).top(u(TOP + 32)).child(icon(u, KEY, 32)));
    for (let i = 0; i < 4; i++) {
      const loc = { type: "home", i }, h = g.home[i];
      t.child(empty(spot(homeX(i), TOP, `${KEY}-home-spot-${i}`).border_color("#00c000"), "Ace to K"));
      if (h.length) add(loc, h[h.length - 1], homeX(i), TOP);
    }
    // The eight columns.
    for (let i = 0; i < 8; i++) {
      const col = g.cols[i], step = this.step(i);
      t.child(spot(colX(i), COLS_Y, `${KEY}-col-spot-${i}`));
      col.forEach((c, n) => add({ type: "col", i, n }, c, colX(i), COLS_Y + n * step));
    }
    const outline = (loc, selected) => {
      const i = loc.i, col = loc.type === "col";
      const last = col ? Math.max(0, g.cols[i].length - 1) : 0;
      const top = col && selected ? loc.n : last;
      const x = col ? colX(i) : loc.type === "cell" ? cellX(i) : homeX(i);
      const y = col ? COLS_Y + top * this.step(i) : TOP;
      const height = CH + (col ? (last - top) * this.step(i) : 0);
      const color = selected ? "#ffff00" : this.lesson?.blocked ? "#ff942e" : same(this.drag?.over, loc) ? "#ffffff" : "#00eaff";
      t.child(div().id(`${KEY}-${selected ? "selected" : "target"}-${loc.type}-${i}`).absolute()
        .left(u(x - 1)).top(u(y - 1)).w(u(CW + 2)).h(u(height + 2)).border(u(3)).border_color(color).rounded(u(2)));
    };
    const source = this.pick ?? this.lesson?.from;
    if (source && !this.drag) outline(source, true);
    if (this.lesson?.to) outline(this.lesson.to, false);
    else for (const target of this.targets()) outline(target, false);
    if (this.drag && this.press) {
      const src = this.press.loc, step = src.type === "col" ? this.step(src.i) : 18;
      R.taken(g, src).forEach((c, k) => t.child(this.card(u, c).absolute().left(u(this.drag.x)).top(u(this.drag.y + k * step))));
    }
    return t;
  }

  statusBar(u, width) {
    const compact = width < 545;
    const { onto, empty } = R.capacity(this.g);
    const different = empty != null && empty !== onto;
    const limit = different ? `Max ${onto} on card, ${empty} on empty` : `Max ${onto} ${onto === 1 ? "card" : "cards"}`;
    const info = different
      ? `At most ${onto} cards onto a card, or ${empty} into an empty column. The destination cannot help.`
      : "Maximum run using free cells and empty columns. Cards must descend in alternating colors.";
    const message = this.won ? "You won!" : this.msg || (this.lesson ?
      (this.lesson.from ? "Click the yellow card first." : "Goal: all suits from Ace to King.") : "Click a bottom card or try Hint.");
    const panel = (text, w) => well(u, div().child(text)).w(u(w)).flex_none();
    // Give explanations the full row on small windows. Never ellipsize the
    // reason just to keep a counter that is already in the message.
    const status = own(h_flex().h(u(19)).gap(u(2)));
    status.child(well(u, div().flex_1().truncate().text_color(this.errorMove ? "#800000" : C.text)
      .child(message)).flex_1().min_w(0).id("freecell-message").tooltip(message));
    if (this.indicator && !this.won && !(compact && this.errorMove))
      status.child(panel(limit, different ? 143 : 83).id("freecell-limit").tooltip(info));
    if (!this.errorMove) {
      if (!compact && !this.lesson) status.child(panel(`Cards left: ${R.cardsLeft(this.g)}`, 77));
      if (!compact || (!this.indicator && !this.lesson)) status.child(panel(`Moves: ${this.g.moves}`, 69));
      if (!this.lesson && (!compact || width >= 407)) status.child(panel(`Game #${this.n}`, 96));
    }
    return status;
  }

  lessonBar(u) {
    const { step, title, text, from } = this.lesson;
    const progress = from ? `${step + 1}/${R.lessonCount}` : "Done";
    return own(h_flex().id("freecell-lesson").h(u(LESSON_H)).flex_none().items_center()
      .px(u(6)).gap(u(5)).bg("#ffffdc")
      .child(v_flex().flex_1().min_w(0).gap(u(2))
        .child(label(progress + "   " + title, { bold: true, color: "#000080" }))
        .child(label(text)))
      .child(button(u, "freecell-finish", from ? "Exit tutorial" : "Finish", (_e, cx) => {
        this.command("tutorial"); cx.notify();
      }, { w: 73, h: 22 })));
  }

  dialogView(u) {
    const p = props();
    const close = () => closeOverlay(p.overlay);
    const ok = () => {
      const n = Number(this.text);
      if (!R.validGame(n)) { this.error = "Type a whole number from 1 to 1000000."; sfx("ding"); return; }
      setShared(`${HOST.mod}.${KEY}.req`, { cmd: "play", n, t: Date.now() });
      close();
    };
    const box = field(u, h_flex().h(u(15)).items_center().overflow_hidden()
      .child(div().when(this.fresh && Boolean(this.text), (el) => el.bg(C.select).text_color(C.selectText)).child(this.text))
      .child(div().w(u(1)).h(u(13)).bg(C.text).loop("opacity", { from: 0, to: 1, period: 1060 }))).w(u(120));
    const body = v_flex().p(u(12)).gap(u(10))
      .child(h_flex().gap(u(12)).items_start().child(icon(u, KEY, 32))
        .child(v_flex().flex_1().gap(u(8)).child(div().child("Select a game number from 1 to 1000000:")).child(box)
          .when(Boolean(this.error), (el) => el.child(div().text_color("#800000").child(this.error)))))
      .child(h_flex().gap(u(6)).justify_end()
        .child(button(u, `${KEY}-sel-ok`, "OK", () => ok(), { w: 75, h: 23, default: true }))
        .child(button(u, `${KEY}-sel-cancel`, "Cancel", () => close(), { w: 75, h: 23 })));
    return root(u, v_flex().id(`${KEY}-dialog`).track_focus(this.focus).on_key_down((e, cx) => {
      const m = e.modifiers ?? {};
      if (e.key === "enter") ok();
      else if (e.key === "escape") close();
      else if (e.key === "h") this.hint();
    else if (e.key === "backspace") this.text = this.fresh ? "" : this.text.slice(0, -1);
      else if (e.key_char && /^[0-9]$/.test(e.key_char) && !m.control && !m.platform) this.text = ((this.fresh ? "" : this.text) + e.key_char).slice(0, 7);
      else return;
      this.fresh = false;
      cx.stop_propagation();
      cx.notify();
    }).child(win(u, { id: `${KEY}-dialog-win`, title: "Select Game", icon: icon(u, KEY, 16), body, controls: [["close", () => close(), "Close"]], w: 296 })));
  }

  render(cx) {
    const u = unit();
    if (this.dialog) return this.dialogView(u);
    const request = shared(`${HOST.mod}.${KEY}.req`);
    if (request && request.t !== this.lastReq) {
      this.lastReq = request.t;
      cx.timer.after(0, cx => { this.command(request.cmd, request.n); cx.notify(); });
    }
    if (apps()[KEY] !== "open") { this.wasOpen = false; this.press = this.drag = null; return div(); }
    if (!this.wasOpen) {
      this.wasOpen = true;
      // focus() may not run during render: a task does it right after.
      try { cx.spawn(async () => { try { this.focus.focus(); } catch {} }); } catch {}
    }
    const ratio = this.fitBoard();
    const status = this.statusBar(u, W * ratio);
    const body = v_flex().id(`${KEY}-root`).track_focus(this.focus).on_key_down((e, cx) => this.key(e, cx))
      .when(Boolean(this.lesson), el => el.child(this.lessonBar(u)))
      .child(this.table(n => u(n * ratio)));
    return root(u, win(u, { id: KEY, title: this.lesson ? "FreeCell - Practice" : "FreeCell", icon: icon(u, KEY, 16), w: W * ratio + 6,
      controls: [["min", () => setApp(KEY, "min"), "Minimize"], ["close", () => this.command("exit"), "Close"]],
      menu: this.menuBar(u), body, status }));
  }
}
