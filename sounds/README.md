# Sounds

The "sfx" sound set by [Enigmahack](https://github.com/Enigmahack), taken from Lichess ([lichess-org/lila](https://github.com/lichess-org/lila), `public/sound/sfx/`). Licence: **AGPLv3 or later** (see `LICENSE-AGPL.txt`, and lila's `COPYING.md`).

| File | Use in Kingside |
|---|---|
| `Move.mp3` | a normal move |
| `Capture.mp3` | a capture |
| `Check.mp3` | a check |
| `GenericNotify.mp3` | game start, and notifications |
| `Victory.mp3` | you win |
| `Defeat.mp3` | you lose |
| `Draw.mp3` | a draw |
| `LowTime.mp3` | clock under 20 seconds |

The original files are unmodified. AGPL means that anyone who hosts Kingside publicly must offer the source code of the site to its users. Linking to the GitHub repo in the footer does that. Credit "Sounds: Enigmahack (AGPLv3+), via Lichess" in the footer next to the other credits.

Played by `sound` in `js/util.js`. Puzzle and retry feedback reuse files: right answer is `GenericNotify`, wrong is `LowTime`, castling is `Move`.
