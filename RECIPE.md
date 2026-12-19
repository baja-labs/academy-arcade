# Academy Arcade

Remember playing Solitaire while waiting for something to finish? Now your agents can do the working. Academy Arcade brings Solitaire, FreeCell, Sudoku, Reversi, Snake and Blockfall to a familiar Herdr 98 desktop folder, alongside a shortcut to Mines. Learn FreeCell with an interactive tutorial, save your progress locally and pick up where you left off. Your native taskbar and terminals stay right where they are.

![Academy Arcade](preview.png)

## What you see

The desktop is teal (#008080). A 120 px scrolling strip on the left holds My Computer, Recycle Bin, spaces, Mines, Solitaire, Network Neighborhood and Academy Arcade, in order. Arcade has a folder and a small card badge. The active tab fills the main area. Its pane headers and the assistant at bottom left come from Herdr 98. The stock 40 px taskbar spans the bottom.

The 388-unit folder window uses the Pixelated MS Sans Serif interface face, silver (#c0c0c0) beveled controls, a blue title bar and a white icon field. Below the address and About button are four tiles on the first row and three on the second. Each has a 32-unit icon, a name and a gray caption. A navy label marks the selection. The status bar shows seven objects and the version.

## How it behaves

- Active spaces show an open folder. Remote spaces have a network folder. Working shows an hourglass, blocked a blinking warning and done a check. Idle has no badge. Single-click a space to select it. Right-click for native actions. Deleting a space asks for confirmation and can end all of its programs.
- Click Academy Arcade once. Each tile opens its window. Drag the title bar to move it. Menus highlight as you point at choices. Close the folder without closing its games. The desktop's original Solitaire icon remains separate.
- The gray caption becomes Open while a game is open, Restore while minimized and Resume for a saved game. The folder is the way back to those games. Mines opens the native version and has its own taskbar button.
- Use F2 to start over. Use H for Solitaire hints, F3 for a numbered FreeCell deal, P for Sudoku pencil marks, and arrows and Space to play Reversi. Snake and Blockfall pause on focus loss and reopen paused. Press P to continue. See [all controls](docs/games.md).

## Built from

Start from the bundled win98 layout in Herdr desktop 0.1.21. Use the supplied layout and mod as a pair. Keep the win98 theme, titlebar settings, terminal font PxPlus IBM VGA 8x16, UI font, pane borders and 10 px main padding.

- In `layouts/academy-arcade.json`, the root column contains a screen row with the desktop and active tab, plus a bottom taskbar block. The desktop loads `academy-arcade` with role `launcher`. Retain the shipped `win98` roles `window`, `clippy` and `taskbar`. Leave the original layout and key sections alone.
- In `mods/academy-arcade/`, set `mod.json` placement to `none`. In `main.js`, dispatch by `props().role`. The launcher draws `desktop.js`, handles `nextCommand` outside check mode, and opens a keyed folder near (104, 48). Folder tiles request `sol`, `freecell`, `sudoku`, `reversi`, `snake`, `blocks` or `mines`. Only the first six have Arcade game views. The other overlay roles are `menu` and `dialog`.
- Use `openOverlay` for draggable frameless windows, popup menus and modal dialogs. Use `closeOverlay` for dismissal. Each game has a distinct key and a kept window. Same-key launches replace the view. Persist game positions separately through `shared` and `setShared` under `academy-arcade.*`. Check saved shapes before opening. Preserve unreadable saves.
- Pair each game view with its pure JavaScript rules module. Bind game keys in the focused view. Use timers for movement, computer replies and saving. Check the Herdr window's visibility and activity as well as keyboard focus. Cancel pending work when leaving. Give each falling piece and the snake a fresh interval after resume.
- `kit.js` draws controls with gpui-kit and gpui-base. Respect `settings`, `win98.scale` and `win98.mute`. Use `playSound` with the installed sounds. `game-host.js` resolves stock cards and six local backs. The five extra icon pairs are local SVGs. Herdr supplies stock artwork and fonts.
- The desktop reads `spaces()`. Its direct `run` targets are `space.select`, `win98.mycomputer`, `win98.bin`, `win98.mines`, `win98.sol` and `win98.network`. Native menus and prompts also handle refresh via `layout.switch`, `space.new`, `space.rename`, confirmed `space.close` and `tab.new`. Arcade runs no external executables. Herdr's own taskbar and terminal actions retain their normal behavior.

## Watch out

The mod alone has no resident launcher. Copy the layout and the entire matching mod folder. Keep the stock win98 mod available. If a target exists, stop before overwriting. Use a separate profile to test. Do not import someone else's saved state, terminal configuration or key map.

Build each icon row completely before attaching it to the parent. The renderer consumes child elements once. Move focus requests and state-changing menu actions outside rendering. Preserve the desktop scroll area even if there are no spaces. The original disabled arrangement and paste commands remain disabled. FreeCell reads the viewport on each draw. Keep the menu, title and status at the selected font size. Trim empty space before shrinking cards and use the same scale for drawing and dragging. Other games use fixed boards.

## Done when

1. The mod passes `herdr-app check` and the layout picker shows academy-arcade beside win98.
2. An empty profile can open the folder. With many spaces it follows Network Neighborhood in the same scroll area.
3. Each of the six games opens from its tile. Mines shows the stock taskbar button. Desktop Solitaire and Academy Solitaire remain distinct.
4. In FreeCell click Hint. Check that the yellow selection and blue destinations appear before a move. Click a blue destination, close the game, resume and undo. On a descending sequence, click the exposed strip of the higher card to select the run, then the bottom card to select it alone. Minimize a running game and restore it from the folder. Switch away from Blockfall and Snake and check that neither keeps moving.
5. In FreeCell, use Settings to hide the move limit and enable the guided tutorial. Check the blocked move in step five and complete it in step eight. Finish and verify that the same deal, moves and statistics return. Toggle the counter back on.
6. With Large Fonts at 1440 × 890 and 900 × 650, check all eight FreeCell columns, the status bar and the native taskbar. Drag a card to a free cell and undo. Return to normal fonts and verify the same deal.
7. Quit and reopen with unfinished play. Verify positions return, including a single pending reply in Reversi. Switch back to the prior layout without changing its files.
