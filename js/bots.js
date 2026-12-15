// Characters: each bot has a rating, a playing style, an opening repertoire and a voice.
// Moves come from local Stockfish: MultiPV candidates, a style bonus, then a temperature pick.
import { Chess } from './chess.js';
import { pick, VAL } from './util.js';
import { scoreW, MATE, bookMoves } from './core.js';

const L = (o) => o; // readability
export const BOTS = [
  L({ id: 'pip', name: 'Pip', rating: 250, tier: 'Beginner', bio: 'Six and a half. Thinks the horsey is the best piece and is usually right.',
    av: { bg: '#7ecbff', skin: '#f2c29b', hair: '#f6a700', shirt: '#ff6b6b', style: 'spiky', eyes: 'big', mouth: 'grin', extra: ['blush'] },
    p: { depth: 2, mpv: 40, temp: 420, rnd: 0.25 }, style: { knights: 90, captures: 20 }, think: [500, 1400],
    rep: { w: ['Nc3', 'Nf3'], b: ['e4 Nc6', 'd4 Nf6'] },
    say: { greet: ['Hi!! Do you like horsies? I LOVE horsies.', 'My mom says I can play one game.'], capture: ['Gotcha!', 'Yoink!', 'Mine now!'], lostPiece: ['Hey! That was my favorite one.', 'Nooo my guy!'], check: ['Check! That means you’re in trouble, right?'], winning: ['Am I winning? I think I’m winning!'], losing: ['This is hard…'], win: ['I WON! Wait till I tell everybody!'], lose: ['Good game! Can we play again?'], draw: ['A tie! Everybody wins!'], userBlunder: ['Ooh, free piece!'] } }),
  L({ id: 'mabel', name: 'Grandma Mabel', rating: 400, tier: 'Beginner', bio: 'Knits during her opponent’s turn. Trades everything to keep the board tidy.',
    av: { bg: '#f4b6c2', skin: '#efc6a6', hair: '#d9d6d2', shirt: '#7a5aa6', style: 'bun', eyes: 'glasses', mouth: 'smile', extra: ['earring'] },
    p: { depth: 3, mpv: 40, temp: 300, rnd: 0.15 }, style: { trades: 70, castle: 40 }, think: [1200, 2600],
    rep: { w: ['e4 e5 Nf3', 'd4 d5 e3'], b: ['e4 e5', 'd4 d5'] },
    say: { greet: ['Oh, how lovely! Sit down dear, I’ll put the kettle on.'], capture: ['There we are, tidy board.', 'Swap swap!'], lostPiece: ['Oh dear, oh dear.', 'Well, I never!'], check: ['Mind your king, sweetheart.'], winning: ['My late husband taught me this one.'], losing: ['You’re a sharp one, aren’t you?'], win: ['Well done me! Cookie?'], lose: ['Marvellous game, dear. Take a biscuit for the road.'], draw: ['A draw! How polite of us both.'], userBlunder: ['Are you sure, dear? Too late now!'] } }),
  L({ id: 'dash', name: 'Dash', rating: 550, tier: 'Beginner', bio: 'Skates in, gets the queen out on move two, skates out.',
    av: { bg: '#ffd25e', skin: '#c68a5e', hair: '#1f1a17', shirt: '#2f80ed', style: 'cap', eyes: 'dot', mouth: 'grin', extra: [] },
    p: { depth: 4, mpv: 40, temp: 230, rnd: 0.1 }, style: { queen: 110, checks: 50 }, think: [300, 900],
    rep: { w: ['e4 e5 Qh5', 'e4 e5 Bc4 Nc6 Qh5', 'e4 c5 Qh5'], b: ['e4 e5', 'd4 e5'] },
    say: { greet: ['Yo. Let’s make this quick, I got a skate session at four.'], capture: ['Snagged!', 'Too fast for ya.'], lostPiece: ['Whatever, didn’t need it.'], check: ['Check! Bet you didn’t see that coming.'], winning: ['Speedrun any%.'], losing: ['Lag. That was lag.'], win: ['GG EZ. Kidding. Kinda.'], lose: ['Rematch. Now. Right now.'], draw: ['A draw? Boring!'], userBlunder: ['Bro just gave it away.'] } }),
  L({ id: 'bruno', name: 'Bruno', rating: 700, tier: 'Beginner', bio: 'Personal trainer. Believes every pawn wants to be pushed as far as it can go.',
    av: { bg: '#b7e36b', skin: '#e0a47a', hair: '#3b2414', shirt: '#1e1e1e', style: 'short', eyes: 'dot', mouth: 'grin', extra: ['headband', 'stubble'] },
    p: { depth: 5, mpv: 40, temp: 180, rnd: 0.07 }, style: { pawns: 70, attack: 20 }, think: [600, 1500],
    rep: { w: ['e4 e5 f4', 'f4', 'e4 c5 f4'], b: ['e4 e5 Nf3 f5', 'd4 f5'] },
    say: { greet: ['Let’s get those pawns MOVING. One more rep!'], capture: ['Gains!', 'Pump it!'], lostPiece: ['No pain no gain.'], check: ['Feel the burn, king!'], winning: ['Push! Push! PUSH!'], losing: ['Just a warm-up set.'], win: ['Protein shake on me.'], lose: ['Respect. You crushed leg day.'], draw: ['Rest day.'], userBlunder: ['Skipped a rep there, buddy.'] } }),
  L({ id: 'quill', name: 'Professor Quill', rating: 850, tier: 'Intermediate', bio: 'Knows every opening by name. Forgets where he put his bishop.',
    av: { bg: '#c9b28f', skin: '#f0cfae', hair: '#ffffff', shirt: '#6b4f3a', style: 'bald', eyes: 'glasses', mouth: 'smile', extra: ['mustache', 'bowtie'] },
    p: { depth: 5, mpv: 30, temp: 140, rnd: 0.05 }, style: { center: 30, castle: 50 }, think: [1500, 3200],
    rep: { w: ['e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', 'd4 d5 c4'], b: ['e4 e5 Nf3 Nc6', 'd4 d5 c4 e6', 'c4 e5'] },
    say: { greet: ['Ah! A student. Shall we begin with something classical?'], capture: ['As predicted in my 1987 paper.', 'Elementary.'], lostPiece: ['Hmm. Where did my… never mind.'], check: ['Check, as the Persians said — shah!'], winning: ['The theory holds, splendidly.'], losing: ['Fascinating. Truly fascinating.'], win: ['A textbook result. Chapter four.'], lose: ['Remarkable! I must update my lecture notes.'], draw: ['A scholarly draw.'], userBlunder: ['Ah — a common error, page 212.'], book: ['Ah, the {opening}! A fine choice.'] } }),
  L({ id: 'lola', name: 'Lola', rating: 1000, tier: 'Intermediate', bio: 'Barista. Plays the same solid setup every single game, like her morning order.',
    av: { bg: '#e9a46a', skin: '#a8724e', hair: '#2a1a12', shirt: '#2f6f62', style: 'curly', eyes: 'happy', mouth: 'smile', extra: ['earring'] },
    p: { depth: 6, mpv: 30, temp: 105, rnd: 0.03 }, style: { castle: 60, safe: 30 }, think: [900, 2200],
    rep: { w: ['d4 d5 Bf4', 'd4 Nf6 Bf4', 'd4 e6 Bf4'], b: ['e4 c6 d4 d5', 'd4 d5 c4 c6'] },
    say: { greet: ['One oat latte and one game of chess, coming up!'], capture: ['Extra shot!', 'On the house.'], lostPiece: ['Spilled it. Ugh.'], check: ['Order up — check!'], winning: ['Smooth like cold brew.'], losing: ['Too much espresso today…'], win: ['That one’s on me. Literally.'], lose: ['You earned a free refill.'], draw: ['Half-caf result.'], userBlunder: ['Oops, you dropped your cup.'] } }),
  L({ id: 'rook', name: 'Captain Rook', rating: 1150, tier: 'Intermediate', bio: 'Retired pirate. Castles early, swings his rooks across the deck like cannons.',
    av: { bg: '#5aa9c9', skin: '#d79a72', hair: '#5a2d14', shirt: '#2b2b3a', style: 'short', eyes: 'patch', mouth: 'smirk', extra: ['bandana', 'beard'] },
    p: { depth: 7, mpv: 25, temp: 85, rnd: 0.02 }, style: { castle: 90, rooks: 40, attack: 15 }, think: [800, 2000],
    rep: { w: ['e4 e5 Nf3 Nc6 Bc4', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nc6', 'd4 Nf6 c4 g6'] },
    say: { greet: ['Arr! Welcome aboard, landlubber.'], capture: ['Plunder!', 'Into Davy Jones’ locker with ye!'], lostPiece: ['Man overboard!'], check: ['Cannons aimed at yer king!'], winning: ['Hoist the colours!'], losing: ['Batten down the hatches…'], win: ['The treasure be mine!'], lose: ['Ye sail well. I’ll drink to that.'], draw: ['Becalmed, we are.'], userBlunder: ['Har! Ye left that unguarded!'] } }),
  L({ id: 'zara', name: 'Zara', rating: 1300, tier: 'Intermediate', bio: 'Streams to 40k followers. Plays wild gambits for the clips. Talks a lot of trash.',
    av: { bg: '#ff7ab6', skin: '#f1c3a0', hair: '#7b3fe4', shirt: '#151515', style: 'side', eyes: 'wink', mouth: 'smirk', extra: ['headset'] },
    p: { depth: 8, mpv: 14, temp: 62, rnd: 0.01 }, style: { attack: 35, checks: 30, gambit: 40 }, think: [400, 1400],
    rep: { w: ['e4 e5 f4', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'e4 c5 d4 cxd4 c3', 'd4 d5 e4'], b: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5', 'd4 e5', 'e4 e5 Nf3 f5'] },
    say: { greet: ['Chat, we got a new victim. Say hi!', 'This one’s going in the highlights.'], capture: ['CLIP IT!', 'Chat, did you see that?'], lostPiece: ['That was a sacrifice. Obviously.', 'I meant that. For content.'], check: ['Check! Chat’s going crazy.'], winning: ['Ratio + you’re getting checkmated.'], losing: ['Chat, I’m tilted. Don’t clip this.'], win: ['Like and subscribe!'], lose: ['Okay okay, you’re actually good. Follow me though.'], draw: ['Chat voted for a draw, I guess.'], userBlunder: ['LMAO chat he hung it'] } }),
  L({ id: 'viktor', name: 'Viktor', rating: 1450, tier: 'Advanced', bio: 'Old-school coach from a strict chess club. Trades into endgames and grinds you down.',
    av: { bg: '#8aa0b8', skin: '#e9c2a2', hair: '#6d6d6d', shirt: '#3c4a5c', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['mustache'] },
    p: { depth: 9, mpv: 10, temp: 46, rnd: 0 }, style: { trades: 35, safe: 25 }, think: [1500, 3500],
    rep: { w: ['d4 d5 c4', 'Nf3 d5 d4', 'c4'], b: ['e4 e6', 'd4 d5 c4 e6', 'c4 e5'] },
    say: { greet: ['Sit. Clock is running. We play properly.'], capture: ['Correct.', 'As it should be.'], lostPiece: ['Hm. Acceptable.'], check: ['Check. Think.'], winning: ['Endgame will be simple.'], losing: ['You have studied. Good.'], win: ['Again tomorrow. Six in the morning.'], lose: ['Not bad. For a beginner.'], draw: ['Draw is fair.'], userBlunder: ['No. Bad move. Very bad.'] } }),
  L({ id: 'nova', name: 'NOVA-7', rating: 1600, tier: 'Advanced', bio: 'A tactics robot built in a garage. Calculates beautifully, has no idea about strategy.',
    av: { bg: '#3d4f63', skin: '#c9d3dc', hair: '#ff5b35', shirt: '#5b6b7d', style: 'helmet', eyes: 'visor', mouth: 'robot', extra: [] },
    p: { depth: 10, mpv: 8, temp: 34, rnd: 0 }, style: { captures: 30, checks: 25 }, think: [700, 1800],
    rep: { w: ['e4 e5 Nf3 Nc6 d4', 'e4 c5 Nf3 d6 d4'], b: ['e4 c5', 'd4 Nf6 c4 e6'] },
    say: { greet: ['BOOT SEQUENCE COMPLETE. OPPONENT DETECTED.', 'HELLO HUMAN. PREPARE FOR CALCULATION.'], capture: ['MATERIAL ACQUIRED.', 'BEEP. THANK YOU.'], lostPiece: ['ERROR 404: KNIGHT NOT FOUND.'], check: ['KING THREAT LEVEL: HIGH.'], winning: ['PROBABILITY OF VICTORY: RISING.'], losing: ['RECALCULATING… RECALCULATING…'], win: ['GAME OVER. UPLOADING VICTORY.'], lose: ['SYSTEM HUMBLED. GOOD GAME, HUMAN.'], draw: ['DRAW. EQUILIBRIUM ACHIEVED.'], userBlunder: ['ANOMALY DETECTED IN HUMAN MOVE.'] } }),
  L({ id: 'fontaine', name: 'Mr. Fontaine', rating: 1800, tier: 'Advanced', bio: 'Park hustler. Fast hands, sneaky traps, will absolutely talk you out of your queen.',
    av: { bg: '#2f6f62', skin: '#7b4a2e', hair: '#1c1c1c', shirt: '#c9a54a', style: 'bald', eyes: 'shades', mouth: 'smirk', extra: ['beard', 'cap'] },
    p: { depth: 11, mpv: 8, temp: 26, rnd: 0 }, style: { attack: 20, checks: 20 }, think: [300, 1000],
    rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'e4 e6 d4 d5 e5', 'e4 c5 Nc3'], b: ['e4 e5 Nf3 Nc6 Bc4 Nd4', 'd4 d5 c4 e5'] },
    say: { greet: ['Five bucks a game, first one’s free. Sit down, young blood.'], capture: ['Pay the man.', 'Hands faster than your eyes.'], lostPiece: ['I let you have that.', 'Bait, baby.'], check: ['Check! Watch the hands.'], winning: ['You’re in my house now.'], losing: ['Hmm. You been practicing.'], win: ['Five bucks. Cash or card?'], lose: ['Alright, alright. You can sit at my table anytime.'], draw: ['Call it even.'], userBlunder: ['Thank you kindly!'] } }),
  L({ id: 'sakura', name: 'Sakura', rating: 2000, tier: 'Master', bio: 'Calm tournament player. Never panics, never gives you anything for free.',
    av: { bg: '#ffb3c7', skin: '#f3d0b5', hair: '#1a1414', shirt: '#ffffff', style: 'long', eyes: 'dot', mouth: 'smile', extra: ['flower'] },
    p: { depth: 12, mpv: 6, temp: 18, rnd: 0 }, style: { safe: 15 }, think: [1200, 3000],
    rep: { w: ['d4 Nf6 c4 e6 Nc3', 'Nf3 Nf6 c4', 'e4 c5 Nf3 d6 d4'], b: ['e4 c5 Nf3 d6', 'd4 Nf6 c4 e6', 'c4 c5'] },
    say: { greet: ['Thank you for the game. Let’s both play well.'], capture: ['…', 'Thank you.'], lostPiece: ['I see.'], check: ['Check.'], winning: ['Steady.'], losing: ['Well played.'], win: ['Thank you. You fought well.'], lose: ['Beautiful game. I learned something.'], draw: ['A fair result.'], userBlunder: ['…Are you sure?'] } }),
  L({ id: 'duchess', name: 'The Duchess', rating: 2200, tier: 'Master', bio: 'Old money, older openings. Sacrifices pieces with a flick of the wrist.',
    av: { bg: '#a3125f', skin: '#f1d2c0', hair: '#efe4d0', shirt: '#2a1638', style: 'bun', eyes: 'monocle', mouth: 'smirk', extra: ['crown', 'earring'] },
    p: { depth: 14, mpv: 5, temp: 11, rnd: 0 }, style: { attack: 18, gambit: 25 }, think: [1500, 3200],
    rep: { w: ['e4 e5 f4', 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'd4 d5 c4'], b: ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'd4 Nf6 c4 g6'] },
    say: { greet: ['How quaint. Do try to keep up.'], capture: ['Mine, darling.', 'Delightful.'], lostPiece: ['A small gift. Do enjoy it.'], check: ['Check, darling.'], winning: ['This is going rather well.'], losing: ['How… vulgar.'], win: ['Do come again. The staff will see you out.'], lose: ['Oh, well played. Truly.'], draw: ['A draw. How diplomatic.'], userBlunder: ['Oh dear. Oh dear oh dear.'] } }),
  L({ id: 'grim', name: 'Grim', rating: 2400, tier: 'Master', bio: 'Nobody knows where he came from. Nobody has seen him blunder.',
    av: { bg: '#2a2530', skin: '#e2dcd2', hair: '#121016', shirt: '#121016', style: 'hood', eyes: 'glow', mouth: 'none', extra: [] },
    p: { depth: 16, mpv: 4, temp: 6, rnd: 0 }, style: {}, think: [1500, 3500],
    rep: { w: ['e4 c5 Nf3 d6 d4', 'd4 Nf6 c4 e6'], b: ['e4 c5 Nf3 d6', 'd4 Nf6 c4 g6 Nc3 d5'] },
    say: { greet: ['…'], capture: ['…'], lostPiece: ['Interesting.'], check: ['…'], winning: ['It is decided.'], losing: ['Hm.'], win: ['Again.'], lose: ['You are… worthy.'], draw: ['…'], userBlunder: ['There it is.'] } }),
  L({ id: 'titan', name: 'Titan', rating: 2700, tier: 'Boss', bio: 'The final boss. Grandmaster-strength, no mercy, no small talk.',
    av: { bg: '#ff5b35', skin: '#8a5a3c', hair: '#151515', shirt: '#151515', style: 'short', eyes: 'shades', mouth: 'flat', extra: ['cape', 'beard'] },
    p: { depth: 18, mpv: 3, temp: 2, rnd: 0 }, style: {}, think: [1500, 4000],
    rep: { w: ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'd4 Nf6 c4 e6 Nf3'], b: ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'd4 Nf6 c4 e6'] },
    say: { greet: ['You made it this far. Let’s see if you deserve it.'], capture: ['Expected.'], lostPiece: ['Calculated.'], check: ['Check.'], winning: ['Resistance is admirable.'], losing: ['…Impressive.'], win: ['Come back stronger.'], lose: ['You are the new champion. Remember this moment.'], draw: ['You held. Few can.'], userBlunder: ['That is the game.'] } }),
  L({ id: 'engine', name: 'Stockfish Max', rating: 3200, tier: 'Boss', bio: 'The engine itself, unrestricted. Running on your own CPU.',
    av: { bg: '#151515', skin: '#3a3a3a', hair: '#ff5b35', shirt: '#2a2a2a', style: 'helmet', eyes: 'glow', mouth: 'robot', extra: [] },
    p: { movetime: 2000, mpv: 1, temp: 0, rnd: 0 }, style: {}, think: [0, 0],
    rep: { w: [], b: [] },
    say: { greet: ['Engine ready.'], capture: [''], lostPiece: [''], check: [''], winning: [''], losing: [''], win: ['1-0.'], lose: ['Impossible. Well played.'], draw: ['½-½.'], userBlunder: [''] } }),
];
export const TIERS = ['Beginner', 'Intermediate', 'Advanced', 'Master', 'Boss'];
export const botById = id => BOTS.find(b => b.id === id) || BOTS[0];

export const COACHES = [
  { id: 'ada', name: 'Coach Ada', bio: 'Warm, patient, explains the why behind every move.', av: { bg: '#ffd25e', skin: '#c88b62', hair: '#2a1a12', shirt: '#ff5b35', style: 'bun-long', eyes: 'glasses', mouth: 'smile', extra: ['earring'] },
    tone: { praise: ['Lovely move!', 'Yes — exactly what I would play.', 'That’s the spirit!'], ok: ['Fine move.', 'Reasonable.'], warn: ['Hmm, careful here.', 'Let’s pause on that one.'], bad: ['Oof. Let’s look at what happened.', 'That one hurts — but it’s fixable.'] } },
  { id: 'brick', name: 'Coach Brick', bio: 'Ex-boxer. Tough love, short sentences, big results.', av: { bg: '#9fb4c8', skin: '#e3a985', hair: '#2b2b2b', shirt: '#c2183a', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['stubble', 'headband'] },
    tone: { praise: ['Good. Again.', 'That’s a punch.', 'Clean!'], ok: ['Okay.', 'Fine. Keep moving.'], warn: ['Sloppy.', 'Guard up!'], bad: ['You dropped your guard.', 'That got you hit. Learn from it.'] } },
  { id: 'juniper', name: 'Coach Juniper', bio: 'Calm and curious. Asks questions so you find the answers yourself.', av: { bg: '#a7d3a6', skin: '#f2d2b6', hair: '#b5532f', shirt: '#355c4d', style: 'long', eyes: 'happy', mouth: 'smile', extra: ['flower'] },
    tone: { praise: ['Beautiful. What did you see?', 'You found it.'], ok: ['That works.', 'A quiet, sensible move.'], warn: ['Was there something more forcing?', 'What does your opponent want here?'], bad: ['Let’s breathe and look again.', 'What changed after your move?'] } },
];
export const coachById = id => COACHES.find(c => c.id === id) || COACHES[0];

export function line(bot, key, vars = {}) {
  const arr = bot.say[key]; if (!arr || !arr.length) return '';
  return pick(arr).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

// ---------- move choice ----------
const uciObj = u => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
function kingSq(chess, color) { for (const row of chess.board()) for (const s of row) if (s && s.type === 'k' && s.color === color) return s.square; }
const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]));

function styleBonus(bot, chess, m, ply) {
  const s = bot.style; let b = 0;
  if (s.knights && m.piece === 'n') b += s.knights;
  if (s.queen && m.piece === 'q' && ply < 16) b += s.queen;
  if (s.pawns && m.piece === 'p') b += s.pawns + (Math.abs(+m.to[1] - (m.color === 'w' ? 1 : 8)) >= 4 ? 15 : 0);
  if (s.checks && /[+#]/.test(m.san)) b += s.checks;
  if (s.captures && m.captured) b += s.captures;
  if (s.trades && m.captured && VAL[m.captured] >= VAL[m.piece] && m.piece !== 'p') b += s.trades;
  if (s.castle && (m.flags.includes('k') || m.flags.includes('q'))) b += s.castle;
  if (s.rooks && m.piece === 'r' && ply > 16) b += s.rooks;
  if (s.center && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(m.to) && ply < 16) b += s.center;
  if (s.attack) { const k = kingSq(chess, m.color === 'w' ? 'b' : 'w'); if (k && dist(m.to, k) < dist(m.from, k)) b += s.attack; }
  if (s.gambit && ply < 14 && m.piece === 'p') b += s.gambit;
  if (s.safe && m.to[1] === (m.color === 'w' ? '1' : '8')) b += 0;
  return b;
}

/** follow the bot's own repertoire while the game matches it */
function repertoireMove(bot, chess) {
  const hist = chess.history(); const color = chess.turn();
  const lines = (bot.rep[color] || []).map(l => l.split(' ')).filter(l => l.length > hist.length && hist.every((m, i) => l[i] === m));
  if (!lines.length) return null;
  const san = pick(lines)[hist.length];
  try { const c = new Chess(chess.fen()); const m = c.move(san); return m.from + m.to + (m.promotion || ''); } catch { return null; }
}

/**
 * returns { uci, evalW (white pov cp, from bot's search), lines }
 */
export async function botMove(eng, chess, bot) {
  const ply = chess.history().length;
  const rep = repertoireMove(bot, chess);
  if (rep && Math.random() < 0.92) return { uci: rep, book: true };
  // stronger bots wander through general opening theory too
  if (ply < 12 && bot.rating >= 800 && Math.random() < 0.7) {
    const bm = bookMoves(chess); if (bm.length) return { uci: pick(bm).uci, book: true };
  }
  const P = bot.p;
  if (P.movetime) { const r = await eng.analyse(chess.fen(), { movetime: P.movetime }); return { uci: r.best, lines: r.lines, evalW: scoreW(r.lines[0]) }; }
  const legal = chess.moves({ verbose: true });
  const r = await eng.analyse(chess.fen(), { depth: P.depth, multipv: Math.min(P.mpv, legal.length) });
  if (!r.lines.length) return { uci: r.best };
  const side = chess.turn() === 'w' ? 1 : -1;
  const strength = Math.max(0, 1 - bot.rating / 2600); // style matters less as bots get stronger
  const cands = r.lines.map(l => {
    const m = legal.find(x => x.from + x.to + (x.promotion || '') === l.move);
    let s = side * scoreW(l); if (Math.abs(s) > MATE / 2) s = Math.sign(s) * (3000 - Math.min(99, Math.abs(Math.abs(s) - MATE)) * 10);
    return { uci: l.move, s, b: m ? styleBonus(bot, chess, m, ply) * (0.35 + strength) : 0 };
  });
  let choice;
  if (P.rnd && Math.random() < P.rnd) choice = pick(cands);
  else if (!P.temp) choice = cands[0];
  else {
    const top = Math.max(...cands.map(c => c.s + c.b));
    const w = cands.map(c => Math.exp((c.s + c.b - top) / P.temp));
    let x = Math.random() * w.reduce((a, b) => a + b, 0);
    choice = cands[cands.length - 1];
    for (let i = 0; i < cands.length; i++) { x -= w[i]; if (x <= 0) { choice = cands[i]; break; } }
  }
  return { uci: choice.uci, lines: r.lines, evalW: scoreW(r.lines[0]) };
}
export function thinkTime(bot, chess) {
  const [a, b] = bot.think; const ply = chess.history().length;
  const f = ply < 8 ? 0.4 : 1; return (a + Math.random() * (b - a)) * f;
}
