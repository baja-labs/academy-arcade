// Baja Labs adapted the Herdr 98 entry point for the Arcade folder and game windows.
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { run, checking, nextCommand, openOverlay, closeOverlay, props, shared } from "herdr";
import { C, unit, root, win, icon, label, own, well, button, bevel, openDialog, perform, apps, setApp } from "./kit.js";
import Solitaire from "./sol.js";
import Sudoku from "./sudoku.js";
import Snake from "./snake.js";
import Desktop from "./desktop.js";
import Menu from "./menu.js";
import { restoreGame as readDeal } from "./sol-rules.js";
import { restoreGame as readPuzzle } from "./sudoku-rules.js";
import { restoreGame as readSnake } from "./snake-rules.js";
import FreeCell from "./freecell.js";
import Reversi from "./reversi.js";
import Blockfall from "./blocks.js";
import { restoreGame as readFreeCell } from "./freecell-rules.js";
import { restoreGame as readReversi } from "./reversi-rules.js";
import { restoreGame as readBlocks } from "./blocks-rules.js";

const GAMES = [
  { id: "sol", name: "Solitaire", detail: "Klondike", restore: readDeal, view: Solitaire },
  { id: "freecell", name: "FreeCell", detail: "Card puzzle", restore: readFreeCell, view: FreeCell },
  { id: "sudoku", name: "Sudoku", detail: "Number puzzle", restore: readPuzzle, view: Sudoku },
  { id: "reversi", name: "Reversi", detail: "Strategy", restore: readReversi, view: Reversi },
  { id: "snake", name: "Snake", detail: "Arcade", restore: readSnake, view: Snake },
  { id: "blocks", name: "Blockfall", detail: "Falling blocks", restore: readBlocks, view: Blockfall },
];

const ITEMS = [...GAMES, { id: "mines", name: "Mines", detail: "Herdr 98", native: true }];

function about() {
  openDialog("message", {
    title: "About Academy Arcade", icon: "programs",
    text: "Academy Arcade   /   v0.1.0\nBaja Labs\n\nA little patience between tasks.\n\nPart of Academy OS, a home for people, agents and the work they share.\n\nOpen this folder to restore a minimized game or resume a saved one. Mines opens in Herdr 98.",
  });
}

function launch(role) {
  if (role === "mines") return run("win98.mines");
  if (role === "about") return about();
  if (role !== "folder" && !GAMES.some(g => g.id === role)) return;
  if (role !== "folder") setApp(role, "open");
  // Herdr deduplicates keyed windows and remembers their dragged position.
  return openOverlay({
    mod: "academy-arcade", kind: "window", frame: "none",
    ...(role === "folder" ? { at: { x: unit()(104), y: unit()(48) } } : {}),
    key: `academy-arcade.${role}`, keep: role !== "folder", props: { role },
  });
}

class Launcher extends Desktop {
  init(_p, cx) {
    super.init(() => launch("folder"));
    if (checking()) return;
    cx.spawn(async () => {
      for (;;) launch(await nextCommand());
    });
  }
}

class Folder {
  init() { this.selected = "sol"; }
  render() {
    const u = unit(), state = apps();
    const close = () => closeOverlay(props().overlay);
    const address = h_flex().flex_none().items_center().gap(u(6)).px(u(3)).py(u(2))
      .child(label("Address"))
      .child(well(u, h_flex().items_center().gap(u(4)).child(icon(u, "folder-open")).child("Academy Arcade"), { bg: C.white }).flex_1())
      .child(button(u, "about", "About...", about, { w: 60, h: 21 }));
    const tiles = v_flex().p(u(6)).gap(u(2));
    // Keep native Mines in the same icon grid, outside our save and window registry.
    let row;
    for (const [i, g] of ITEMS.entries()) {
      if (i % 4 === 0) row = h_flex().gap(u(2));
      const selected = g.id === this.selected;
      const detail = g.native ? g.detail : state[g.id] === "min" ? "Restore" : state[g.id] === "open" ? "Open" :
        shared(`academy-arcade.${g.id}.game`) ? "Resume" : g.detail;
      row.child(v_flex().id(`open-${g.id}`).w(u(90)).py(u(8)).gap(u(4)).items_center()
        .on_mouse_down("left", (_e, cx) => { cx.stop_propagation(); this.selected = g.id; cx.notify(); })
        .on_click(() => launch(g.id))
        .child(icon(u, g.id, 32))
        .child(div().px(u(3)).py(u(1)).when(selected, el => el.bg(C.navy).text_color(C.white)).child(g.name))
        .child(label(detail, { color: C.gray })));
      if (i % 4 === 3 || i === ITEMS.length - 1) tiles.child(row);
    }
    const status = h_flex().flex_none().gap(u(2))
      .child(well(u, label(`${ITEMS.length} objects`)).flex_1())
      .child(well(u, label("Baja Labs   •   v0.1.0")).w(u(156)));
    return root(u, win(u, {
      id: "arcade", title: "Academy Arcade", icon: icon(u, "folder-open"), w: 388,
      controls: [["close", close, "Close"]], menu: own(address),
      body: own(bevel(u, "field", tiles, { bg: C.white, pad: 1 })), status,
    }));
  }
}

class UnreadableSave {
  constructor(game) { this.game = game; }
  render() {
    const u = unit();
    const close = () => setApp(this.game.id, null);
    return root(u, win(u, {
      id: "arcade-save", title: this.game.name, w: 340,
      controls: [["close", close, "Close"]],
      body: own(v_flex().p(u(14)).gap(u(12))
        .child("Academy Arcade cannot read the saved game. The original is untouched. Please report this to Baja Labs.")
        .child(button(u, "save-close", "Close", close, { h: 23 }))),
    }));
  }
}

class Dialog {
  render() {
    const u = unit(), p = props();
    const close = () => closeOverlay(p.overlay);
    const row = h_flex().justify_center().gap(u(6));
    (p.buttons ?? [{ label: "OK", default: true }]).forEach((b, i) => {
      row.child(button(u, `answer-${i}`, b.label, () => {
        close();
        perform(b.act);
      }, { default: b.default, w: 76, h: 23 }));
    });
    const message = h_flex().gap(u(12)).items_start().child(icon(u, p.icon ?? "info", 32))
      .child(div().flex_1().min_w(0).child(p.text ?? ""));
    return root(u, win(u, {
      id: "arcade-info", title: p.title ?? "Academy Arcade", w: p.width ?? 356,
      controls: [["close", close, "Close"]], body: own(v_flex().gap(u(16)).p(u(14)).child(message).child(row)),
    }));
  }
}

const roles = { launcher: Launcher, folder: Folder, menu: Menu, dialog: Dialog };
for (const g of GAMES) roles[g.id] = g.view;

export default class Arcade extends View {
  init(p, cx) {
    const options = props() ?? p ?? {};
    const game = GAMES.find(g => g.id === options.role);
    if (game && !options.dialog) {
      const saved = shared(`academy-arcade.${game.id}.game`);
      if (saved != null && !game.restore(saved)) {
        this.view = new UnreadableSave(game);
        return;
      }
    }
    const Role = roles[options.role] ?? Launcher;
    this.view = new Role();
    this.view.init?.(options, cx);
  }
  render(cx) { return this.view.render(cx); }
}
