# Kingside — handoff

A free chess site in the spirit of chess.com, but open like Lichess: you play animated cartoon characters (including historical leaders), and Stockfish runs **locally in the browser**, never in the cloud. Plain HTML, CSS and ES modules. No build step and no framework.

**Status: runs, all screens built.** Start it with `start.bat` or `node serve.js`. See "Still to do" below.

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
| `data/puzzles.json` | **14,977** real Lichess puzzles (CC0), rated 400–2975, sampled evenly per 100-point band for every collection: mate in 1–5, 8 named mate patterns, 20 tactic themes. Format: `{id, fen, last, moves[], rating, themes[], mateIn}`. `last` is the opponent's move to auto-play first; `moves` are UCI, starting with the solver's move and alternating. Rebuild with `tools/puzzle-gen/from-db.mjs`. |
| `tools/puzzle-gen/` | `from-db.mjs` builds `data/puzzles.json` from the Lichess puzzle database: download `lichess_db_puzzle.csv.zst` (311 MB) from database.lichess.org, then `node tools/puzzle-gen/from-db.mjs <file> [seed]`. It filters for well-tested puzzles (rating deviation ≤90, popularity ≥80, ≥300 plays) and reads the pzstd frames itself, since Node's stream decoder rejects them. The older `gen.js` + `uci.js` (native Stockfish) generator and `book.js` (builds `openings.json`) are still there. |
| `js/util.js` | Helpers: `$`, `esc`, `store` (localStorage, never throws), `settings`, `sound` (synthesized WebAudio), toast and modal, `copyText`. **`avatar(look, size, mood, full)`**: procedural cartoon SVG characters. Moods: neutral, happy, smug, worried, angry, shock, sad. Costumes: pickelhaube, walrus moustache, bicorne, laurel, nemes and uraeus, fur hat, stovepipe, homburg, cigar, epaulettes, toga, armour and more. SVG groups `.hd` (head), `.mo` (mouth), `.ey` (eyes) and `.bd` (body) are what the CSS animates. Also `CLS` (move-class labels, colours, icons) and `clsIcon()`. |
| `js/engine.js` | `Engine` wraps the Stockfish worker. `analyse(fen, {depth\|movetime\|nodes, multipv, onInfo, skill, elo})` returns `{lines:[{move,pv,cp,mate,depth}], best, aborted}`. **Scores are from White's point of view.** Runs one job at a time; `stop()` aborts and drops the queue. Two shared instances: `engine('play')` for bots and `engine('think')` for coach, analysis and review. |
| `js/board.js` | `Board` class: drag or click to move, legal dots, animated piece diffing, right-click arrows and circles, promotion picker, a classification badge on a square, highlights. API: `board.set({fen, last, check, movable:'w'\|'b'\|'both'\|null, dests:Map, arrows:[{from,to,c}], badge:{sq,cls}, marks:[], animate})`, `flip()`, `setOrientation()`. Also exports `destsOf(chess)`, `kingSq(chess)` and `evalBar(el).set(winW, label, flipped)`. |
| `js/core.js` | Review brain: `loadBook`, `inBook`, `openingName`, `openingOf(fens)`, `bookMoves`, `scoreW`, `winPct` (Lichess logistic), `evalLabel`, `moveAccuracy` and `gameAccuracy` (Lichess formulas), `hanging()`. **`classifyGame(positions, verboseMoves)`**: positions `[{fen, lines (multipv 2, white POV), win}]`, length n+1. Returns `{moves:[{cls, loss, acc, best, bestSan, phase…}], accuracy:{w,b}, phaseAcc, acpl, perf}`. **`explain(P, Q, move, row, oppName)`** gives plain-English "why". |
| `js/bots.js` | `BOTS`: 16 fictional characters (Pip 250 to Titan 2700, plus Stockfish Max) and **11 leaders** (tier `Legends`): Victoria 600, Lincoln 800, Cleopatra 1000, Caesar 1200, Genghis 1400, Sun Tzu 1600, Catherine 1800, Churchill 1900, Napoleon 2100, **Bismarck 2300**, Alexander 2500. Each has `say` lines (greet, capture, lostPiece, check, winning, losing, **cope**, **insult**, win, lose, draw, userBlunder), a style bias, an opening repertoire, and `temper` (angry or sad when losing). `botMove()` uses MultiPV, adds the style bonus, then makes a softmax pick at a rating-tuned temperature. Also `COACHES` (Ada, Brick, Juniper) and `line()` (cope falls back to losing, insult to winning). |
| `js/progress.js` | XP and levels (Pawn, Knight … Grandmaster), daily streak, `ACH` (19 achievements), `unlock()`, `addXP()`, `recordGame()`, game history in `P.games`, puzzle stats in `P.puzzle`, `P.mistakes`. All in localStorage under `kingside:v1:`. |
| `js/play.js` | `mountSetup` (character picker, colour, clock, coach, takebacks) and `mountGame` (live game). Live game covers: clocks, a big animated character portrait with speech bubble, **moods driven by the bot's own eval** (via `setMood`, `react('hop'\|'shake')`, `say()` with talking-mouth animation), coach comments with classification, hints, show best move, take back and retry, draw offers, resign, captured material, opening name, end-of-game modal, XP and achievements. The game persists in `store('game')`. |
| `js/app.js` | Hash router (`#home`, `#play`, `#game`, `#puzzles`, `#review`, `#analysis`, `#online`, `#profile`) that lazy-loads view modules. Also the home dashboard (hero lineup of leaders on a perspective board) and the boot code, with the `window.claude.hot` snapshot hook. `app.reviewId` passes a game id to the review screen. |

## Done in the 2026-12-15 session (branch `feat/remaining-screens`)

- **Running locally:** `serve.js` (zero-dependency, also serves directory listings that the portrait loader reads), `start.bat`, `.gitattributes`, `README.md`.
- **All screens built and loading with no console errors:** `puzzles.js`, `review.js`, `profile.js`, `analysis.js`, `online.js`.
- **Visual redesign:** a darker neutral palette (`--bg #13110f`) with the same orange and gold accents, a Fraunces serif for headings, borderless cards, flat buttons, and portrait cards for characters (`charCard()` in util.js). The previous rule "background #1c1713" was replaced at the user's request ("the UI is ugly").
- **Painted portraits:** `avatar()` uses `img/chars/<id>/<mood>.png` when it exists and the SVG face otherwise. 13 moods, each with a fallback chain. The user is generating the images in ChatGPT with `art/LEADER-ART-PROMPTS.md` and `art/EXPRESSIONS.md`. **Don't generate character images.**
- **Expression events in play.js:** held moods follow the bot's eval. Flash reactions (`setMood(m, true)`): `shock` when it loses a queen or rook, `annoyed` for a minor piece, `triumph` when it captures, gives check or sees you blunder, `thinking` while it calculates more than 1.5 s. End of game: `victory`, `defeat` or `draw`.
- **Fixed:** the `.thinking` dots ignored `[hidden]`; the "-0.0" eval label.

## Verified in a browser

- The engine boots, drag and drop works, and a bot replies with the opening name shown.
- Puzzles load and play.
- Review: a pasted PGN is classified sensibly (book, mistake, blunder, great), with arrow, badge and graph.
- Analysis: live top-3 lines to depth 20+.
- The Profile and Online token screens render.
- The portrait fallback chain was tested with placeholder PNGs, which were then deleted.

## Still to do

1. **Online with a real token:** never tested end to end (seek, challenge, the move stream, and recording the result to history).
2. ~~Sounds~~ **done:** `sound` in util.js plays the Lichess "sfx" set by Enigmahack (AGPLv3+) from `sounds/`; see `sounds/README.md`. Credit is in the footer. `sound.end(out)` takes 'win' / 'loss' / 'draw'.
3. **Untested:** Puzzle Rush and the mistakes mode end to end, Review's retry-this-move, chess.com and Lichess import (needs a real username), and a full bot game to checkmate with the end modal.
4. **Puzzles:** done. Puzzles has Rated (5 difficulty levels), Checkmates and Themes collections, Rush, Daily and Mistakes, plus a rating graph and per-theme success rates (`P.puzzle.won`, `hist`, `th`).
5. **Mobile:** the layout under 600 px hasn't been checked.
6. **Optional:** publish as a claude.ai artifact (online play and imports won't work there; the code already shows a note).

## Design rules already chosen (keep them)

- Fixed dark palette in both themes: background `#1c1713`, accent `#ff5b35`, gold `#ffd25e`. No purple gradients or emoji icons.
- Characters are **original or historical caricatures only**: no real living chess players and no chess.com branding or look.
- Move-class colours: brilliant teal, great blue, best and excellent green, book brown, inaccuracy yellow, mistake orange, miss salmon, blunder red, megablunder magenta.
- Credits are in the footer: Stockfish.js (GPLv3), cburnett pieces (CC BY-SA 3.0), lichess chess-openings (CC0), and the Lichess API.
