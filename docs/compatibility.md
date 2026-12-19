# Compatibility and local data

[Back to Academy Arcade](../README.md)

## Supported setup for this preview

| Environment | Coverage |
| --- | --- |
| Herdr desktop 0.1.21, macOS 27.2.1 | Mod loading, game windows, stock Mines, saves and layout switching exercised locally. |
| Other Herdr desktop versions, Windows and Linux | Unverified. Check for the installed win98 resources before trying the layout. |
| Herdr Core, TUI and mobile | This package targets the desktop layout engine. |
| Node.js 24 | Used for the optional tests. No Node installation is needed to play. |

Keep the supplied filenames and folder names. Herdr's own generated editor files and your settings stay out of the distribution. Start with a window at least 900 × 650. FreeCell fits the board to the window, keeping menus and status text at your chosen font size. At 1440 × 890 with Large Fonts, you get double-size cards. At 900 × 650, the cards shrink to fit. Long columns overlap more as they grow. Very small windows can still clip controls. Other games have fixed boards and may need a larger window with Large Fonts.

## Local state

Each game keeps one current position per Herdr profile. Opening the same game twice reuses its keyed window. Close or minimize through the game's title bar before leaving. An abrupt process exit can lose recent moves. Restoring an unfinished game is different from pressing F2, which starts over. Reversi has one human player. Mines uses the stock game and its own save rules.

The game views use Herdr's shared mod storage. Other mods in that profile can see this data. The desktop reads current space metadata and can show names, paths and branches in Properties. Native menus can manage tabs and spaces. Arcade adds no external service, analytics, startup daemon, shell execution or new account. Existing Herdr services and native actions still operate.

## Upgrade or remove

1. Close the game windows and the folder. Switch back to your previous layout, then quit Herdr.
2. If the installed pair is yours, move the two items below to a backup directory outside Herdr. If the names belong to another project, leave them alone and use a separate profile.
   - `layouts/academy-arcade.json`
   - `mods/academy-arcade/`
3. For an upgrade, review the new files and install the complete pair. For removal, simply reopen the original layout. Keep your backup until you verify the result.
4. If a save is unreadable, preserve the profile and try the previous matching version. Never delete Herdr's shared state file to clear a game.

## Troubleshooting

- **No folder** — Select academy-arcade, scroll below Network Neighborhood and confirm both items are in the same Herdr home.
- **Missing icons or cards** — Confirm the bundled win98 mod and the two Arcade artwork directories are intact. Give the icons a moment to load.
- **No taskbar button** — Use the Arcade folder to restore the six games. Native Mines uses the taskbar.
- **Unexpected keyboard behavior** — Click the board first. Try the Game menu if the OS intercepts a function key.
- **Reporting a problem** — Include the game, Herdr version, operating system, font scale, steps and expected result. Omit terminal contents, workspace names, tokens and shared data.
