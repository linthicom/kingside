# Sounds

Every sound here is a **real recording** under **CC0 1.0** (public domain dedication). Nothing is synthesized. The files were trimmed to a single hit or note, given a short fade-out, level-matched and saved as mono 96 kbps MP3. The two wood packs also have a gentle low-pass (4.5 kHz for Wood, 3.5 kHz for Soft wood) to take the sharp edge off the click.

Played by `sound` in `js/util.js`. The pack and volume are chosen in the settings (`js/sound-settings.js`), stored as `settings.soundPack` and `settings.volume`.

## Packs (`sounds/<pack>/move.mp3`, `capture.mp3`, `check.mp3`)

Castling uses `move`.

| Pack | Source | Author | Licence |
|---|---|---|---|
| `wood` (default) | Freesound [#733927 "Chess Pieces Move (Close)"](https://freesound.org/people/JJTaynos/sounds/733927/). Single hits cut at 24.40 s (move), 38.43 s (capture) and 30.12 s (check) | JJTaynos | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `soft` | Freesound [#733932 "Chess Pieces Move (Far)"](https://freesound.org/people/JJTaynos/sounds/733932/). Hits at 25.07 s (move), 14.36 s (capture) and 30.50 s (check) | JJTaynos | CC0 1.0 |
| `piano` | [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) `Keys/Upright Piano`, softest dynamic: `Player_dyn1_rr1_018` (A3, move), `_012` (A2, capture), `_020` (C#4, check), first 0.7–0.8 s | Simon Dalzell (Ivy Audio) for Versilian Studios | CC0 1.0 |
| `marimba` | VSCO 2 CE `Percussion/Marimba`: `Marimba_hit_Outrigger_G4_loud_01` (move), `_C4_` (capture), `_B4_` (check), first 0.55–0.65 s | Sam Gossner / Versilian Studios | CC0 1.0 |

## Shared sounds (`sounds/common/`)

| File | Used for | Source | Author | Licence |
|---|---|---|---|---|
| `win.mp3` | you win | Freesound [#413203 "Clean and Pompous Fanfare Trumpet"](https://freesound.org/people/joepayne/sounds/413203/) (pack "Trumpet Fanfares From Sensible to Silly"), the closing phrase 1.40–3.00 s | joepayne | CC0 1.0 |
| `loss.mp3` | you lose | VSCO 2 CE `Strings/Harp/KSHarp_A2_mf` (1.6 s) | Versilian Studios | CC0 1.0 |
| `draw.mp3` | a draw | VSCO 2 CE `Strings/Harp/KSHarp_D4_mf` (1.5 s) | Versilian Studios | CC0 1.0 |
| `notify.mp3` | game start, game over while watching or in pass-and-play | VSCO 2 CE `Strings/Harp/KSHarp_A4_mf` (1 s) | Versilian Studios | CC0 1.0 |
| `good.mp3` | right puzzle answer, brilliant or great move | VSCO 2 CE `Strings/Harp/KSHarp_C5_mf` (0.9 s) | Versilian Studios | CC0 1.0 |
| `bad.mp3` | wrong puzzle answer, mistake or blunder | VSCO 2 CE `Percussion/Marimba/Marimba_hit_Outrigger_G2_loud_01` (0.6 s) | Versilian Studios | CC0 1.0 |
| `low.mp3` | low-time warning | VSCO 2 CE `Percussion/Marimba/Marimba_hit_Outrigger_F3_loud_01` (0.6 s) | Versilian Studios | CC0 1.0 |

Each sound also has a level in `GAIN` in `js/util.js`: notifications and the low-time warning play quieter than moves.

CC0 needs no credit, but the footer credits the authors anyway.

## Not used

- Lichess's `standard` set (the classic wood clicks) and its other sets other than `sfx`, `piano`, `nes` and `futuristic` are listed as **non-free exceptions** in lila's `COPYING.md`, so they can't be redistributed. Lichess's `lisp` set is CC BY-NC-SA, which is non-commercial only.
- The old Lichess `sfx` set by Enigmahack (AGPLv3+) was removed because it was too sharp.
- No chess.com or other proprietary sounds.
