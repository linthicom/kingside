# Handoff: game-screen player bars + Lichess profiles

Written 2026-12-15 when the session ran out of usage. Nothing below is started yet.

## What the user asked for (from a screenshot of a game vs Yosie)

1. **Player bars are broken.** The name ("Yosie"), the rating ("(800)") and the captured-pieces strip with "+12" are stacked and spill out of the bar above the board. Everything should sit on one row inside the bar: avatar, name, rating, captured pieces with the material count, and the **clock on the right side of the bar** (chess.com-style). Fix the bottom "You" bar the same way.
2. **Your own bar:** clicking "You" goes to `#profile`. Hovering shows a small card with your ratings per time control (bullet / blitz / rapid / classical / puzzles).
3. **Opponent bars:** hovering shows the same kind of card for bots (rating, tier, bio, record against you).
4. **Lichess ("lead chess" = Lichess):** when an opponent is a Lichess account (online games, Watch), pull their Lichess username, profile picture, flag/title and ratings per time control, and show them in the bar and hover card. Pull your own Lichess ratings into your card too if a token is saved.

## Where things are

- Game screen and player bars: `js/play.js` (bot card rendering around line 28). Shared helpers: `js/core.js`, `js/util.js` (`portrait()`, `avatar()`, card helpers around line 231). Styles: `css/style.css`.
- Lichess client: `js/online.js` (`API = 'https://lichess.org'`, token in `store.get('lichessToken')`). Use the public `GET /api/user/{username}` endpoint for profile and `perfs` ratings; it needs no token. Lichess has no avatar endpoint, so fall back to initials or the flag.
- The Watch screen (`js/watch.js`) also shows Lichess players and should reuse the same bar component.

## Uncommitted work from this session (on branch `feat/remaining-screens`)

- `js/bots.js`: new characters Yosie (800, Beginner), Joan of Arc (900), Einstein (1100), Teddy Roosevelt (1700), Frederick the Great (2200), Polgár (2550), Fischer (2600), Kasparov (2650), Carlsen (2750). The four chess legends got higher-"aura" bios and lines. The user said **not now** to doing the same for Frederick, Bismarck and Alexander.
- `img/chars/<id>/neutral.png` for all of the above. Every new image had an empty strip under the shoulders; the fix is to crop to the alpha bounding box, scale so the content runs from y=50 to the bottom edge of a 1024×1024 canvas, and centre it. **Check every new portrait for that gap before adding it.**
- `art/leader-style-reference.png`: all leader portraits on one sheet, for use as a GPT style reference.
- `css/style.css` was already modified by the user before this session; leave it alone unless the bar fix needs it.

## User preferences learned

- Never take over the screen (no full-screen computer use). Use background tools, CLIs or APIs.
- The Codex CLI is logged in with the user's ChatGPT plan and has image generation enabled, but `gpt-6.1-sol` and `gpt-6.1-terra` are rejected for it. Finding a model that works was not finished.
- Verify visual changes with a screenshot **and** by measuring (bounding boxes, element rectangles). A small screenshot alone missed the portrait gap.
- Test server: port 8092 (`http://localhost:8092`) was already running and serves this folder.
