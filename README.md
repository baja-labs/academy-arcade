# Academy Arcade

**A little patience between tasks.** &nbsp; v0.1.0 · Public preview for Herdr 98

Open the folder below **Network Neighborhood** and deal a hand of Solitaire. When your build finishes, close the game. Next time, click **Resume** to pick up where you left off.

Academy Arcade adds six games and a shortcut to Herdr’s Mines in a separate layout. You keep the native taskbar, terminal panes and desktop Solitaire shortcut. Games save locally. No extra account or game server required.

[Install on macOS](#install-on-macos) · [Games and controls](docs/games.md) · [Compatibility](docs/compatibility.md) · [Release notes](CHANGELOG.md)

![The Arcade folder on the Herdr 98 desktop with Solitaire, Sudoku, Reversi and a paused game of Blockfall](preview.png)

## Install on macOS

You’ll need **Herdr Desktop** with the bundled `win98` layout and mod. We tested this preview on macOS with Herdr 0.1.21. Unzip the package and open the folder containing this README.

1. Note your current layout. In Finder, press **⇧⌘G** and enter `~/.config/herdr-app/`. If you use a custom Herdr home, open that folder instead.
2. Copy just the two items below. **If either destination already exists, stop** and follow the [upgrade instructions](docs/compatibility.md#upgrade-or-remove). Keep the existing parent folders.

   | From the package | Into your Herdr home |
   | --- | --- |
   | [academy-arcade.json](layouts/academy-arcade.json) | `layouts/` |
   | [academy-arcade](mods/academy-arcade/) (the whole folder) | `mods/` |

3. In Herdr, press **Ctrl+Shift+L** and select **academy-arcade**. If it’s missing, quit and reopen Herdr.
4. Click **Academy Arcade** below **Network Neighborhood**. Scroll down the desktop icons if needed. You can play even with no space open.

<details>
<summary>Prefer to install with an agent?</summary>

Give your agent the unpacked folder and this request.

> Read Herdr’s local AGENTS.md and the Arcade RECIPE.md. Inspect the two items listed in the README and explain what they access. Install them alongside my existing layouts and mods. Stop if either destination already exists. Leave my settings, keys and other mods alone. Run Herdr’s mod check and show me how to select the new layout.

[Read the integration recipe](RECIPE.md)

</details>

## Pick a game

| Game | Try this first |
| --- | --- |
| [Solitaire](docs/games.md#solitaire) | Press **H** for a hint, or choose a card back under **Game → Deck**. |
| [FreeCell](docs/games.md#freecell) | New to FreeCell? Open **Settings → Guided tutorial** and learn by playing. Already know the game? Press **F3** to choose a numbered deal. |
| [Sudoku](docs/games.md#sudoku) | Press **P** to pencil in candidates before committing to a digit. |
| [Reversi](docs/games.md#reversi) | Play Black against the computer. Try to take a corner. |
| [Snake](docs/games.md#snake) | Turn on wraparound and steer through the edge of the board. |
| [Blockfall](docs/games.md#blockfall) | Leave a gap for a long piece and clear several rows at once. |
| [Mines](docs/games.md#mines) | Open Herdr’s original game. It has its own taskbar button. |

## Back to work

The **Arcade folder** is where you return to the six games. Click the game marked **Restore** to bring back a minimized window or **Resume** to continue an unfinished game after closing it. Snake and Blockfall pause when you switch away. Starting a new game replaces the current one.

To return to your previous layout, press **Ctrl+Shift+L**. To [remove Arcade](docs/compatibility.md#upgrade-or-remove), close its windows, switch layouts, quit Herdr and move the two items you copied to a backup folder. Leave Herdr’s shared state file in place. It holds other mods’ data too.

## What stays on your machine

Arcade stores game positions, scores and preferences in Herdr’s shared state. Other mods in the same profile can read it. The desktop shows your Herdr spaces and their native menus. Confirming **Delete** on a space closes its tabs and running programs. You never need to do that to play.

Arcade adds no analytics, network client or shell launcher. [Read about local data and compatibility](docs/compatibility.md#local-state).

---

Academy Arcade is an independent [Baja Labs](https://github.com/baja-labs) project and part of Academy OS. [Contribute](CONTRIBUTING.md) · [Apache 2.0 license](LICENSE) · [Credits and upstream changes](NOTICE.md)
