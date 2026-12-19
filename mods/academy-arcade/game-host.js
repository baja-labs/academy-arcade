export const HOST = {
  mod: "academy-arcade",
  resumeOnClose: true,
  menuOwner: "academy-arcade.menu.owner",
  snakeNew: "arcade_snake_new",
  snakeContext: "ArcadeSnake",
  product: "Academy Arcade",
  solTitle: "Academy Solitaire",
  card(file) {
    // The host supplies its own deck. Only our six designs travel with Arcade.
    const base = /^back-[2-7]$/.test(file) ? this.mod : "win98";
    return `mods/${base}/img/sol-${file}.svg`;
  },
};
