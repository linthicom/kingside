# Kingside

Free chess against painted caricatures of history's biggest egos, with game review, puzzles and analysis from Stockfish 18 running in your own browser. You can also play real people through Lichess.

## Run it

Browsers block ES modules and the engine's Web Worker on `file://`, so serve the folder over HTTP:

- **Windows:** double-click `start.bat`. It opens http://localhost:8080.
- **Any OS with Node:** `node serve.js`, then open http://localhost:8080
- **Python instead:** `python -m http.server 8080`

There's no build step, no dependencies and no install.

## What's in it

- **Play:** 16 characters plus 11 historical leaders, from 250 to 2500, with moods and trash talk, an optional coach, clocks and takebacks.
- **Puzzles:** about 15,000 real Lichess puzzles rated 400–3000: rated play with five difficulty levels, Checkmates collections (mate in 1–5 and named mating patterns), 20 tactic themes, Puzzle Rush, a daily puzzle, and practice on your own past mistakes.
- **Review:** every move rated Brilliant to Megablunder, accuracy, an eval graph, and retry-this-move. You can import games from chess.com and Lichess.
- **Analysis:** a free board with live top-3 engine lines, book moves, and FEN/PGN in and out.
- **Online:** real opponents through the Lichess Board API, using your own Lichess token.
- **Profile:** XP, levels, streaks, achievements, history and settings. Everything is saved in your browser.

## Character art

Painted portraits go in `img/chars/<id>/<mood>.png`. See `art/LEADER-ART-PROMPTS.md` and `art/EXPRESSIONS.md`. A character without a folder uses its built-in SVG face.

## Credits

Stockfish.js (GPLv3), the Lichess puzzle database (CC0), cburnett pieces (CC BY-SA 3.0), lichess-org/chess-openings (CC0), chess.js (BSD-2), and the Lichess API.
