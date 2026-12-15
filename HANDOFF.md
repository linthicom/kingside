# Kingside — handoff

A free chess site in the spirit of chess.com, but open like Lichess: you play animated cartoon characters (including historical leaders), and Stockfish runs **locally in the browser**, never in the cloud. Plain HTML, CSS and ES modules. No build step and no framework.

**Status: not runnable yet.** About 5,000 lines are written but **nothing has been run in a browser yet.** Five screens are missing (see "What's left"). The router lazy-loads them, so those nav links will show an error until they exist.

---

## The user's goals

- A free version of chess.com: play bots, review games, puzzles, analysis, and gamification (XP, levels, streaks, achievements).
- Characters with personalities. Most recent ask: **cartoon historical leaders** like Bismarck, with **small animations** for talking and reacting, and **attitude changes** depending on the game: insults when winning, cope when losing, in each character's own voice.
- **Local engine analysis** (Stockfish WASM in the browser).
- **Game review**: accuracy plus move classes Book / Brilliant / Great / Best / Excellent / Good / Inaccuracy / Mistake / Miss / Blunder, and a **"super blunder"** (implemented as **Megablunder**).
- "Better than Lichess": nicer UI, more careful review, characters and gamification.
- They asked whether the site could "control chess.com" to use chess.com's player pool. **Answer: no.** chess.com has no play API, automating it breaks their terms, and the accounts involved would get banned. Instead:
  - **Lichess Board API**: official, free, CORS-enabled. A third-party site can play real Lichess players with a personal token (scope `board:play`).
  - **chess.com public API**: read-only. Useful for importing a user's games for review.
- The user wants to run it **on their PC** from GitHub.

## Repo and environment

- GitHub: `linthicom/kingside`, branch `main` (pushed). Everything, including this file, `tools/` and `data/puzzles.json`, is pushed.
- To run locally, serve the folder over HTTP. ES modules and Web Workers don't work from `file://`.
  - `python -m http.server 8080` in the repo root, then open http://localhost:8080
  - or `npx serve .`
  - TODO: add a zero-dependency `serve.js` and a Windows `start.bat`.
- It can also be published as a claude.ai artifact (multi-file). Constraints there:
  - **CSP blocks fetch to other hosts**, so Lichess online play and chess.com/Lichess game import only work when self-hosted. Show a note in the artifact.
  - No downloads, so offer Copy buttons for PGN and FEN.
  - Images must be data: URIs (already done in `css/pieces.css`).
  - Web Workers from the site's own files are allowed.
  - Not yet checked: whether WASM is allowed. Fallback: `stockfish-18-asm.js` from npm `stockfish@18.0.8` (10.5 MB, slow).

## File map (done)

| File | What it is |
|---|---|
| `index.html` | Shell: top nav (Play, Puzzles, Review, Analysis, Online, Profile), `#view`, `#toasts`, `#modal`, footer credits. Loads `js/app.js` as a module. |
| `css/style.css` | Whole design: dark walnut palette, orange accent `--acc`, Archivo + Inter fonts, board themes (`.th-walnut`, ocean, slate, rose, sand, ice, coral, ink), classification colours `--c-*`, and character animations (`.char.idle/.talking/.hop/.shake`, `[data-mood]`, eye blink, sweat, cigar smoke). |
| `css/pieces.css` | cburnett piece SVGs as data URIs. Classes `.pc.wK` (board) and `.pi.wK` (inline). |
| `js/chess.js` | chess.js 1.4.0 (ESM). |
| `engine/stockfish-18-lite-single.{js,wasm}` | Stockfish 18 lite, single-threaded. Needs no COOP/COEP headers. GPLv3; licence text included. |
| `data/openings.json` | `{names:["ECO\|Name"...], pos:{epd: nameIndex or -1}}`, built from lichess-org/chess-openings (CC0). 3,865 names, 7,982 positions. Used for "Book" detection and opening names. |
| `data/puzzles.json` | **327** generated puzzles, rated 501–1277, 46 mates. Format: `{id, fen, last, moves[], rating, themes[], mateIn}`. `last` is the opponent's move to auto-play first; `moves` are UCI, starting with the solver's move and alternating. Too few hard puzzles: generate more. |
| `tools/puzzle-gen/` | `gen.js` + `uci.js` (Node + native Stockfish at `/usr/games/stockfish`, `apt install stockfish`) play noisy engine games and keep positions where one side just blundered and the other has a unique winning line. `book.js` builds `openings.json`. They expect `chess.cjs` (chess.js CJS build) and the `a–e.tsv` opening files next to them. Usage: `node gen.js out.json <games> <seed>`. |
| `js/util.js` | Helpers: `$`, `esc`, `store` (localStorage, never throws), `settings`, `sound` (synthesized WebAudio), toast and modal, `copyText`. **`avatar(look, size, mood, full)`**: procedural cartoon SVG characters. Moods: neutral, happy, smug, worried, angry, shock, sad. Costumes: pickelhaube, walrus moustache, bicorne, laurel, nemes and uraeus, fur hat, stovepipe, homburg, cigar, epaulettes, toga, armour and more. SVG groups `.hd` (head), `.mo` (mouth), `.ey` (eyes) and `.bd` (body) are what the CSS animates. Also `CLS` (move-class labels, colours, icons) and `clsIcon()`. |
| `js/engine.js` | `Engine` wraps the Stockfish worker. `analyse(fen, {depth\|movetime\|nodes, multipv, onInfo, skill, elo})` returns `{lines:[{move,pv,cp,mate,depth}], best, aborted}`. **Scores are from White's point of view.** Runs one job at a time; `stop()` aborts and drops the queue. Two shared instances: `engine('play')` for bots and `engine('think')` for coach, analysis and review. |
| `js/board.js` | `Board` class: drag or click to move, legal dots, animated piece diffing, right-click arrows and circles, promotion picker, a classification badge on a square, highlights. API: `board.set({fen, last, check, movable:'w'\|'b'\|'both'\|null, dests:Map, arrows:[{from,to,c}], badge:{sq,cls}, marks:[], animate})`, `flip()`, `setOrientation()`. Also exports `destsOf(chess)`, `kingSq(chess)` and `evalBar(el).set(winW, label, flipped)`. |
| `js/core.js` | Review brain: `loadBook`, `inBook`, `openingName`, `openingOf(fens)`, `bookMoves`, `scoreW`, `winPct` (Lichess logistic), `evalLabel`, `moveAccuracy` and `gameAccuracy` (Lichess formulas), `hanging()`. **`classifyGame(positions, verboseMoves)`**: positions `[{fen, lines (multipv 2, white POV), win}]`, length n+1. Returns `{moves:[{cls, loss, acc, best, bestSan, phase…}], accuracy:{w,b}, phaseAcc, acpl, perf}`. **`explain(P, Q, move, row, oppName)`** gives plain-English "why". |
| `js/bots.js` | `BOTS`: 16 fictional characters (Pip 250 to Titan 2700, plus Stockfish Max) and **11 leaders** (tier `Legends`): Victoria 600, Lincoln 800, Cleopatra 1000, Caesar 1200, Genghis 1400, Sun Tzu 1600, Catherine 1800, Churchill 1900, Napoleon 2100, **Bismarck 2300**, Alexander 2500. Each has `say` lines (greet, capture, lostPiece, check, winning, losing, **cope**, **insult**, win, lose, draw, userBlunder), a style bias, an opening repertoire, and `temper` (angry or sad when losing). `botMove()` uses MultiPV, adds the style bonus, then makes a softmax pick at a rating-tuned temperature. Also `COACHES` (Ada, Brick, Juniper) and `line()` (cope falls back to losing, insult to winning). |
| `js/progress.js` | XP and levels (Pawn, Knight … Grandmaster), daily streak, `ACH` (19 achievements), `unlock()`, `addXP()`, `recordGame()`, game history in `P.games`, puzzle stats in `P.puzzle`, `P.mistakes`. All in localStorage under `kingside:v1:`. |
| `js/play.js` | `mountSetup` (character picker, colour, clock, coach, takebacks) and `mountGame` (live game). Live game covers: clocks, a big animated character portrait with speech bubble, **moods driven by the bot's own eval** (via `setMood`, `react('hop'\|'shake')`, `say()` with talking-mouth animation), coach comments with classification, hints, show best move, take back and retry, draw offers, resign, captured material, opening name, end-of-game modal, XP and achievements. The game persists in `store('game')`. |
| `js/app.js` | Hash router (`#home`, `#play`, `#game`, `#puzzles`, `#review`, `#analysis`, `#online`, `#profile`) that lazy-loads view modules. Also the home dashboard (hero lineup of leaders on a perspective board) and the boot code, with the `window.claude.hot` snapshot hook. `app.reviewId` passes a game id to the review screen. |

## What's left, in priority order

1. **`js/puzzles.js`**. `app.js` imports these exports: `mount(el)`, `dailyPuzzle()` (returns a puzzle) and `miniBoard(el, fen)`. Modes:
   - Rated: Elo against puzzle rating, K≈24.
   - Puzzle Rush: 3 minutes, 3 strikes, rising difficulty.
   - Daily: picked by `dayNumber()`; set `P.puzzle.daily = new Date().toDateString()`.
   - My mistakes: from `P.mistakes`.

   Accept any mating move as correct. A hint or a wrong first try counts as a fail. Hook the `pz10`, `pz100`, `pzstreak` and `rush15` achievements.
2. **`js/review.js`**: `mount(el)`. If `app.reviewId` is set, load that game from `P.games` (it has a `pgn`); otherwise offer paste PGN, pick from history, or import by chess.com/Lichess username (CORS works when self-hosted).
   - Analyse every position with `engine('think')` at depth ~16 (Fast 12, Deep 20), multipv 2, with progress.
   - Terminal positions get no lines: set `win` = 0 or 100 for mate, 50 for a draw.
   - Then `classifyGame` and display:
     - accuracy boxes and estimated performance
     - a count table by class
     - a clickable eval graph (SVG)
     - phase accuracy
     - move list with icons
     - board badge plus green best-move arrow
     - coach panel using `explain()`
     - "next mistake" and "retry this move"
   - Afterwards:
     - `P.reviews++`; at 5 reviews, unlock `reviewer`
     - unlock `brilliant`, `acc90`, `clean` and `comeback` (win% under 15 at some point, then won)
     - push the user's mistakes and blunders to `P.mistakes`
     - `addXP(20)`
3. **`js/profile.js`**: `mount(el)` and **`gameRows(container, games)`** (imported by `app.js`; renders `.gitem` rows that open review). Shows level, XP bar, stats, achievements grid, characters beaten, game history, and settings: board theme, sound, coordinates, legal dots, auto-queen, animation speed, plus reset and export (Copy JSON).
4. **`js/analysis.js`**: free analysis board with an infinite eval (`onInfo`), top 3 lines, eval bar, best-move arrow, FEN/PGN load, Copy FEN/PGN, book moves and opening name. Accept `app.analysisFen`.
5. **`js/online.js`**: play real people through the Lichess Board API.
   - The user pastes a personal token, created at `https://lichess.org/account/oauth/token/create?scopes[]=board:play`.
   - Streams:
     - `GET /api/stream/event` (ndjson) for `gameStart`
     - `GET /api/board/game/stream/{id}` for `gameFull` and `gameState`
   - Actions:
     - Seek with `POST /api/board/seek` (form: `time`, `increment`, `rated`; keep the connection open). **Rapid and classical only** for seeks. Blitz only through a direct challenge: `POST /api/challenge/{username}`.
     - Move: `POST /api/board/game/{id}/move/{uci}`
     - Resign and draw: `/resign`, `/draw/yes`
   - **Fair play: no engine, hints or eval during live online games.** Review afterwards is fine.
   - Unlock `online` at the end of a game.
6. Add `serve.js`, `start.bat`, a README section on running locally, and `.gitattributes` marking `*.wasm` as binary.
7. **Test in a real browser** (Playwright is preinstalled in cloud sessions):
   - engine boots
   - drag and drop works
   - a bot game plays to the end
   - review classifies sensibly
   - leader moods and animations show
   - no console errors

   Things likely to need fixing: chess.js API details (`attackers()` exists in 1.4.0; `setHeader` and `pgn()`), the `#ps-top .who .av` selector in `setMood` (swaps the small avatar), and an unused leftover variable `oldUnmount` in `play.js`.
8. Generate more puzzles, especially 1300–2500. Raise `game` counts and depth in `tools/puzzle-gen/gen.js`; the difficulty-to-rating formula currently skews low.
9. Optional: publish as a claude.ai artifact (`publish_files`), with an in-page note that online play and imports need self-hosting.

## Design rules already chosen (keep them)

- Fixed dark palette in both themes: background `#1c1713`, accent `#ff5b35`, gold `#ffd25e`. No purple gradients or emoji icons.
- Characters are **original or historical caricatures only**: no real living chess players and no chess.com branding or look.
- Move-class colours: brilliant teal, great blue, best and excellent green, book brown, inaccuracy yellow, mistake orange, miss salmon, blunder red, megablunder magenta.
- Credits are in the footer: Stockfish.js (GPLv3), cburnett pieces (CC BY-SA 3.0), lichess chess-openings (CC0), and the Lichess API.
