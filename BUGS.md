# Bug list: testing pass and review, 2026-12-15

Found while testing in the browser (a separate server on port 8091, with its own saved data) and by reading the uncommitted diff. Nothing is fixed yet.

## Passed
- Puzzle Rush: scoring, 3 strikes, the "Rush over" screen, personal best, XP.
- Mistakes mode: positions saved from a review, solve, wrong answer, removal after solving, XP.
- Review: retry this move (the bad move gets "Not quite" and the board resets; the right move gets "works!").
- A full bot game against Queen Victoria (with coach Ada) to checkmate: end screen, defeat mood and quote, +52 XP, first_game and first_win, botWins, history. "Game review" from the end screen works. No console errors.

## Bugs, most important first

1. **Play setup: the Play button is off screen on laptop-height windows.** `.pick.card` is `position: sticky; top: 84px` and 941 px tall, so in a 1024×768 window the "Play <name>" button sits at y≈953 and stays there while you scroll. It's only reachable at the very bottom of the page. Fix: `max-height: calc(100vh - 100px); overflow-y: auto` on `.pick`, or a shorter portrait. (css/style.css)
2. **Mobile: picking a character sends you to the far end of the page.** Below 900 px the panel renders after all 28 cards (top ≈ 4,260 px, Play button ≈ 5,150 px). `scrollIntoView` lands on the portrait, so the Play button is still about 900 px further down. Fix: a sticky bottom "Play <name>" bar on mobile, or open the panel as a sheet. (js/play.js:426, css)
3. **Pasted PGNs without a Result header are saved as unfinished (`*`) even when the game ended in checkmate.** Then `out` is null, so the win or loss isn't counted, and the "comeback" and "clean" achievements can't fire. Fix: when the header is missing, take the result from the final position (`isCheckmate()` / `isDraw()`). (js/review.js:67, js/review.js:100)
4. **Mobile nav cuts off mid-word ("Ar…") with no sign that it scrolls.** Online, Watch and Profile can't be found (overflow-x: auto with a hidden scrollbar). Fix: a fade on the edge, or move items into a menu below 600 px.
5. **The Puzzles "Mistakes (3)" tab count doesn't update after you solve one.** The info panel correctly says "2 left". The tab label is only built on mount. (js/puzzles.js:87)
6. **Reopening an in-progress or finished game shows the greeting again.** "One may begin. Do not slouch." and the coach's intro appear on a game that's already over. Speech isn't restored from `G`.
7. **Mistakes from one game are trained in reverse order** (last mistake first): `unshift` inside a forward loop. (js/review.js:206)
8. **A Board keydown listener leaks.** Every `new Board()` adds a `document` keydown listener that is never removed (guarded, so harmless, but it keeps old boards alive). (js/board.js:263)
9. **Pre-existing performance issue:** the opening name replays the whole game for every ply on every `sync()` (O(n²) chess.js moves) when only the first 24 positions are used. Slows long games. (js/play.js:172)
10. **Accessibility:** character cards are buttons with no accessible name (screen readers say just "button"). Add `aria-label="<name>, <rating>"` in `charCard()`. (js/util.js)

## Not tested
- Online play with a real Lichess token; chess.com and Lichess import; the Watch screen (another session is building it).
- The premove code in board.js looked correct on reading but wasn't exercised in the browser.
