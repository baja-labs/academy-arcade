# Games and controls

[Back to Academy Arcade](../README.md)

Open a game from the folder and click inside its window before using the keyboard. **F2** starts a fresh game. Use the Game menu if your keyboard reserves the function keys. **Undo** uses ⌘Z or Ctrl+Z in the games that support it.

## Solitaire

![Academy Solitaire](screenshots/sol.png)

Build four foundations from Ace to King by suit. Stack cards downward in alternating colors on the table. Only a King can fill an empty column. Click the stock to draw. Click a card and then its destination, or drag it. **H** hints, **Esc** clears the selection. Check the Game menu for undo, scoring, draw options and card backs. The separate desktop shortcut opens stock Solitaire.

## FreeCell

![FreeCell](screenshots/freecell.png)

**Win by getting all 52 cards into the four piles at the top right.** Each pile takes a single suit, from Ace to King. The entire deck is already on the table. There is no draw pile.

1. **Find a card to uncover.** Look for a buried Ace or the next rank your home piles need. Click **Hint (H)** if you want a suggested move. It selects cards without playing them.
2. **Pick up a card.** Click a bottom card or the visible strip of a card above it. The yellow outline shows what will move. You can take a group if it counts down in alternating colors and you have enough temporary space to move it.
3. **Click a blue outline or drag to it.** In the eight columns, put a red 9 on a black 10, for example. An empty column accepts any card or a legal group. To move a red 9 with a black 8 below it, click the strip showing the 9. Clicking the 8 selects only the 8.
4. **Use the four free cells at the top left for temporary storage.** Each holds one card. For example, if two sixes cover an Ace, park one six in each of two cells. The Ace goes home automatically. Move the sixes back onto opposite-color sevens when you can.

Double-click a bottom card to send it home if it fits, or to an open free cell. Safe cards go home automatically. **Esc** cancels a selection. **Undo** reverses your last move and any automatic moves it triggered.

**FreeCell settings**

![Step five of guided practice shows why the four-card run needs more space.](screenshots/freecell-tutorial.png)

- **Guided tutorial** is off by default. Turn it on for eight steps on a separate practice deal. Start with the yellow outline and follow the instructions. The orange outline marks a move you’ll try before and after making room for it. Close and reopen to resume a lesson. Choose **Exit tutorial** or **Finish** to return to your own game. Practice leaves your moves, undo history and statistics alone.
- **Show move limit** is on by default. The limit counts how many ordered cards you can move together. Two free cells give you room for three cards. Each empty column doubles that capacity, except the column you’re moving into. With one free cell and one empty column you can move four cards onto a card, or two into the empty column. If a move fails, the status bar explains why even with the counter hidden.

**F3** selects an Academy deal from 1 to 1,000,000. The numbers belong to this implementation. Try deal **42**, make a move, close and resume. **Backspace** also undoes. Restarting or abandoning a played deal can count as a loss. Closing the window keeps it.

## Sudoku

![Sudoku](screenshots/sudoku.png)

Fill each row, column and 3×3 box with 1–9. Click a cell or use the arrows, then enter a digit. **P** toggles pencil marks, **H** gives a hint and **Backspace** erases. Try Easy first. The generator verifies a unique solution. Difficulty uses clue targets and a simpler solving constraint for Easy, so individual puzzles vary.

## Reversi

![Reversi](screenshots/reversi.png)

You play Black. Trap a line of White discs between your own. Dots show legal moves. Click one or use the arrows and **Space** or **Enter**. **H** toggles dots. **Backspace** takes back a turn. The computer plays locally and passes are automatic. The higher disc count at the end wins.

## Snake

![Snake](screenshots/snake.png)

Steer with arrows or **WASD**. Eat the fruit without hitting your tail or a wall. **P** or **Space** pauses and resumes. A saved run opens paused. Changing speed or Wrap Edges starts over. Each combination has its own high score.

## Blockfall

![Blockfall](screenshots/blocks.png)

Use **← →** to move, **↑** or **X** to rotate clockwise and **Z** to rotate the other way. **↓** speeds descent and **Space** drops immediately. Complete rows to clear them. Every ten lines the level rises. **P** or **Esc** pauses and resumes. Press **P** when returning to a saved game.

## Mines

![Herdr 98 Mines](screenshots/mines.png)

Open a square with a click. Right-click to mark a suspected mine. The numbers count adjacent mines. This shortcut opens Herdr's installed game, with Herdr's own options, taskbar button and progress behavior.
