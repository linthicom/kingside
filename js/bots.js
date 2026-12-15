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

// ---------- History's greats: cartoon leaders with big egos ----------
const T = [[250, 2, 40, 420, .25], [400, 3, 40, 300, .15], [550, 4, 40, 230, .1], [700, 5, 40, 180, .07], [850, 5, 30, 140, .05], [1000, 6, 30, 105, .03], [1150, 7, 25, 85, .02], [1300, 8, 14, 62, .01], [1450, 9, 10, 46, 0], [1600, 10, 8, 34, 0], [1800, 11, 8, 26, 0], [2000, 12, 6, 18, 0], [2200, 14, 5, 11, 0], [2400, 16, 4, 6, 0], [2700, 18, 3, 2, 0]];
export const tune = r => { let row = T[0]; for (const t of T) if (r >= t[0]) row = t; return { depth: row[1], mpv: row[2], temp: row[3], rnd: row[4] }; };
const LEADERS = [
  { id: 'victoria', name: 'Queen Victoria', rating: 600, temper: 'angry', bio: 'Ruled an empire for 63 years. Has never once been amused, and will not start now.',
    av: { bg: '#8e7cc3', skin: '#f3d6c4', hair: '#5a3a2a', shirt: '#1d1a1c', style: 'bun', eyes: 'dot', mouth: 'flat', extra: ['veil', 'minicrown', 'necklace'] },
    style: { trades: 60, castle: 60 }, think: [1500, 3000], rep: { w: ['e4 e5 Nf3 Nc6 Bc4', 'd4 d5 Nf3'], b: ['e4 e5', 'd4 d5'] },
    say: { greet: ['We shall play. We expect decorum.', 'One may begin. Do not slouch.'], capture: ['The Empire expands.', 'Annexed.'], lostPiece: ['We are not amused.', 'How dreadfully rude.'], check: ['Your king will curtsy now.'], winning: ['Rule, Britannia.'], losing: ['This is most irregular.'], cope: ['We were not trying. Royals never try.', 'We meant that. It is called diplomacy.', 'The board is clearly tilted. Fetch a carpenter.'], insult: ['How dreadfully common of you.', 'Did your tutor teach you that, or did a goat?', 'We have seen better play from the palace corgis.'], win: ['Naturally. You may leave the room backwards.'], lose: ['We are… not amused. Well played, subject.'], draw: ['A truce. How very parliamentary.'], userBlunder: ['Oh dear. How very colonial of you.'] } },
  { id: 'lincoln', name: 'Abe Lincoln', rating: 800, temper: 'sad', bio: 'Honest, patient, and six-foot-four before the hat. Builds a solid position, one rail at a time.',
    av: { bg: '#9aa6b2', skin: '#e2b896', hair: '#2a1d16', shirt: '#1e1e22', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['stovepipe', 'chinbeard', 'bowtie'] },
    style: { center: 30, castle: 40 }, think: [1500, 3000], rep: { w: ['e4 e5 Nf3', 'd4 d5 c4'], b: ['e4 e5', 'd4 Nf6'] },
    say: { greet: ['Four score and seven moves from now, one of us will be checkmated.'], capture: ['Honestly earned.', 'A fair trade, I reckon.'], lostPiece: ['Well, shucks.'], check: ['Check, friend. Honest Abe never lies.'], winning: ['With malice toward none… except your king.'], losing: ['A house divided cannot stand. Mine is getting divided.'], cope: ['I have been beaten worse in debates.', 'It is not the years in your game, it is the game in your years.', 'A minor setback on the road to union.'], insult: ['You can fool some of the people some of the time. Not this board.', 'That move would not survive a log-cabin game night.'], win: ['Government of the pawns, by the pawns, for the pawns.'], lose: ['A fine victory, honestly won. My hat is off. Figuratively.'], draw: ['Union preserved.'], userBlunder: ['I must be honest — that was a mistake.'] } },
  { id: 'cleopatra', name: 'Cleopatra', rating: 1000, temper: 'angry', bio: 'Spoke nine languages and outplayed two Roman generals. Loves her queen a little too much.',
    av: { bg: '#e6b422', skin: '#c58c62', hair: '#0f0b0b', shirt: '#f4efe6', style: 'bob', eyes: 'liner', mouth: 'smirk', extra: ['uraeus', 'necklace'] },
    style: { queen: 70, checks: 30 }, think: [900, 2200], rep: { w: ['e4 e5 Qh5', 'e4 e5 Nf3 Nc6 Bc4'], b: ['e4 e5', 'd4 d5'] },
    say: { greet: ['You stand before the Queen of the Nile. Kneel, then move.'], capture: ['Tribute accepted.', 'Into the pyramid it goes.'], lostPiece: ['How dare you.', 'That piece was a gift from Caesar!'], check: ['Your king trembles. As he should.'], winning: ['Egypt is eternal.'], losing: ['Hmm. A clever one.'], cope: ['Rome was not built in a day, and neither is my comeback.', 'I am letting you win. Diplomatically.', 'This is denial, and I am its queen.'], insult: ['Bow before your queen. Mine, specifically.', 'My cat plays better, and she is a god.', 'Even an asp has more bite than your attack.'], win: ['Write this on a wall somewhere.'], lose: ['Fine. You may keep your head.'], draw: ['An alliance, then.'], userBlunder: ['A gift? For me? How thoughtful.'] } },
  { id: 'caesar', name: 'Julius Caesar', rating: 1200, temper: 'angry', bio: 'Came, saw, conquered. Attacks first, asks questions never. Deeply suspicious of bishops.',
    av: { bg: '#c2183a', skin: '#e7b58c', hair: '#5a3a22', shirt: '#7a1020', style: 'fringe', eyes: 'dot', mouth: 'smirk', extra: ['laurel', 'toga'] },
    style: { attack: 35, captures: 20 }, think: [700, 1800], rep: { w: ['e4 e5 Nf3 Nc6 Bc4', 'e4 e5 f4'], b: ['e4 e5 Nf3 Nc6', 'd4 d5'] },
    say: { greet: ['Veni. Vidi. Let us see about the vici.'], capture: ['Veni, vidi, captured.', 'Another province for Rome.'], lostPiece: ['Et tu, bishop?!', 'Treachery!'], check: ['The legions are at your gates.'], winning: ['The die is cast.'], losing: ['Beware the ides of this move.'], cope: ['I have crossed worse rivers than this.', 'A tactical retreat. The Senate will understand.', 'This is merely the Gallic campaign. Early days.'], insult: ['You fight like a Gaul with a hangover.', 'Even Brutus played better, and he was holding a knife.', 'Your defence has more holes than a Roman road map.'], win: ['VICI. Obviously.'], lose: ['Well struck. I should watch my back more.'], draw: ['We share the Republic, then.'], userBlunder: ['Ha! Rome thanks you for your donation.'] } },
  { id: 'genghis', name: 'Genghis Khan', rating: 1400, temper: 'angry', bio: 'Built the largest land empire ever on horseback. On this board, the horses are knights.',
    av: { bg: '#b5532f', skin: '#d6a274', hair: '#1e1612', shirt: '#7a4a24', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['furhat', 'fumanchu', 'longbeard', 'fur'] },
    style: { knights: 70, attack: 30 }, think: [500, 1400], rep: { w: ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Nf3 d5 Nc3'], b: ['e4 Nc6', 'd4 Nf6 c4 Nc6'] },
    say: { greet: ['Your kingdom will make fine grazing land.'], capture: ['The horde rides on.', 'Plunder for the horde!'], lostPiece: ['My horse! I will need another horse.'], check: ['The horde surrounds your king.'], winning: ['Ride, ride! Nothing stands!'], losing: ['The steppe is wide. I will regroup.'], cope: ['A feigned retreat. Classic Mongol trick. Totally on purpose.', 'I have lost a battle before. Once. Never mind.', 'My horses are merely… resting.'], insult: ['You defend like a city with no walls.', 'I have seen yaks with better pawn structure.', 'Your pieces scatter like sheep.'], win: ['Another nation joins the empire.'], lose: ['You are strong. Join my horde.'], draw: ['We split the steppe.'], userBlunder: ['The horde smells weakness!'] } },
  { id: 'suntzu', name: 'Sun Tzu', rating: 1600, temper: 'sad', bio: 'Wrote the book on strategy. Literally. Will quote it at you whether you like it or not.',
    av: { bg: '#3f7d6e', skin: '#ecc9a2', hair: '#2a2420', shirt: '#2f5c4f', style: 'topknot', eyes: 'sleepy', mouth: 'smile', extra: ['fumanchu', 'longbeard', 'sash'] },
    style: { center: 20, safe: 20 }, think: [1500, 3200], rep: { w: ['d4 d5 c4 e6 Nc3', 'Nf3 d5 g3', 'c4'], b: ['e4 c6', 'd4 Nf6 c4 e6'] },
    say: { greet: ['Every battle is won before it is fought. Shall we find out which one this is?'], capture: ['Strike where the enemy is weak.', 'As written in chapter six.'], lostPiece: ['Hm. That was not in the book.'], check: ['Attack where he is unprepared.'], winning: ['The supreme art of war is to subdue the enemy without fighting. This is close.'], losing: ['When strong, appear weak. I am appearing very weak.'], cope: ['Appear weak when you are strong. I am being extremely strong right now.', 'This is a feint. All warfare is deception.', 'I wrote that book a long time ago. Things change.'], insult: ['Know yourself, know your enemy. You know neither.', 'You have read the book. You have read it upside down.', 'Even chaos has more plan than your pawns.'], win: ['Victorious warriors win first, then go to war. I won before you sat down.'], lose: ['The student has become the strategist. I will write a sequel.'], draw: ['Peace is also a victory.'], userBlunder: ['Never interrupt your enemy when he is making a mistake. So I will be quiet.'] } },
  { id: 'catherine', name: 'Catherine the Great', rating: 1800, temper: 'angry', bio: 'Expanded an empire by squeezing every inch of territory. Plays like a slow, golden avalanche.',
    av: { bg: '#2c5fb8', skin: '#f3d3bd', hair: '#eae4dc', shirt: '#2a3f7a', style: 'updo', eyes: 'dot', mouth: 'smirk', extra: ['crown', 'sash', 'earring', 'ruff'] },
    style: { pawns: 25, center: 25 }, think: [1200, 2800], rep: { w: ['d4 d5 c4', 'e4 c5 c3'], b: ['e4 c5 Nf3 Nc6', 'd4 Nf6 c4 g6'] },
    say: { greet: ['Welcome to my court. Try not to embarrass yourself.'], capture: ['Annexed.', 'Another province.'], lostPiece: ['An insult to the crown!'], check: ['The empire reaches your borders.'], winning: ['I always get my territory.'], losing: ['Hm. You are bolder than my generals.'], cope: ['I am simply letting the territory come to me.', 'This position is a Potemkin village. It only looks bad.', 'Empires have bad decades. This is a bad minute.'], insult: ['You play like a minor duke with a cold.', 'My pastry chef has a sharper attack.', 'Your king has the defences of a sandcastle.'], win: ['Great. As promised in the name.'], lose: ['Remarkable. You may have a palace. A small one.'], draw: ['A treaty. I will break it later.'], userBlunder: ['A gift to the Empress. How proper.'] } },
  { id: 'churchill', name: 'Winston Churchill', rating: 1900, temper: 'angry', bio: 'Never surrenders, never resigns, never puts down the cigar. Defends like a bulldog.',
    av: { bg: '#5a6b7d', skin: '#f1c7a8', hair: '#c9b8a0', shirt: '#1f2328', style: 'bald', eyes: 'dot', mouth: 'flat', extra: ['homburg', 'cigar', 'bowtie'] },
    style: { castle: 50, trades: 25 }, think: [1300, 3000], rep: { w: ['d4 d5 c4 e6 Nc3', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nc6', 'd4 d5 c4 e6'] },
    say: { greet: ['I have nothing to offer but blood, toil, tears, and the Queen’s Gambit.'], capture: ['Splendid.', 'Victory at all costs.'], lostPiece: ['Never was so much lost by so many to so few.'], check: ['Your finest hour is ending.'], winning: ['This is not the end. It is the beginning of your end.'], losing: ['We shall fight on the beaches.'], cope: ['We shall fight on the h-file! We shall NEVER resign!', 'Success is not final, failure is not fatal. This is merely… bad.', 'If you are going through hell, keep moving pieces.'], insult: ['You have all the virtues I dislike and none of the moves I admire.', 'A modest player, with much to be modest about.', 'Your attack is a riddle wrapped in a mystery inside a blunder.'], win: ['In victory: magnanimity. Also, a brandy.'], lose: ['Well fought. I shall write six volumes about this.'], draw: ['Jaw-jaw is better than war-war.'], userBlunder: ['Ha! That was not your finest hour.'] } },
  { id: 'napoleon', name: 'Napoleon', rating: 2100, temper: 'angry', bio: 'Artillery genius, so he adores bishops. Is of completely average height. Do not bring it up.',
    av: { bg: '#2c5fb8', skin: '#f0cfb2', hair: '#2a1d16', shirt: '#1d3570', style: 'fringe', eyes: 'dot', mouth: 'smirk', extra: ['bicorne', 'epaulettes', 'buttons'] },
    style: { bishops: 40, attack: 20 }, think: [800, 2200], rep: { w: ['e4 e5 Nf3 Nc6 Bc4', 'e4 e6 d4 d5', 'b3'], b: ['e4 e6', 'd4 d5 c4 e6', 'e4 e5 Nf3 Nc6'] },
    say: { greet: ['I am of AVERAGE height. Now, let us play.'], capture: ['Vive l’Empereur!', 'Artillery never misses.'], lostPiece: ['Sacrebleu!'], check: ['Your king is surrounded, like Austria.'], winning: ['Impossible is a word found only in the dictionary of fools.'], losing: ['This is not Waterloo. This is NOT Waterloo.'], cope: ['A strategic retreat from Moscow. The weather, you understand.', 'I meant to do that. Ask my marshals.', 'History will remember this differently. I will write it.'], insult: ['Never interrupt your enemy when he is blundering. Merci.', 'You defend like the Austrians — badly and with great confidence.', 'Your strategy is short. Unlike me. I am average.'], win: ['Another Austerlitz!'], lose: ['Exile again? Fine. Rematch from Elba.'], draw: ['A treaty. Temporary, like all treaties.'], userBlunder: ['Never interrupt your enemy when he is making a mistake.'] } },
  { id: 'bismarck', name: 'Otto von Bismarck', rating: 2300, temper: 'angry', bio: 'The Iron Chancellor. Unified a country with Realpolitik and patience. Squeezes you until something cracks.',
    av: { bg: '#5f6b46', skin: '#efc4a6', hair: '#c9b8a0', shirt: '#1f2a3a', style: 'bald', eyes: 'dot', mouth: 'flat', extra: ['pickelhaube', 'walrus', 'greystache', 'bushybrow', 'greybrow', 'epaulettes', 'buttons'] },
    style: { center: 20, trades: 15 }, think: [1400, 3200], rep: { w: ['d4 d5 c4 e6 Nc3 Nf6', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nc6 Bb5 a6', 'd4 d5 c4 e6'] },
    say: { greet: ['Chess is the art of the possible. Let us discover what is possible for you. Little, I suspect.'], capture: ['Blood and iron.', 'Annexed. Realpolitik.'], lostPiece: ['Hmph. A calculated concession.'], check: ['The great questions of the day are decided by blood and iron. And checks.'], winning: ['The empire unifies itself, one square at a time.'], losing: ['Hm. You are better than the Austrians.'], cope: ['This is not a loss. It is a strategic realignment.', 'Realpolitik demands I give you that. Temporarily.', 'Laws are like sausages — better not to see them being made. Same with my position.'], insult: ['Your position is held together by speeches and majority votes, not blood and iron.', 'You play like a minor principality. Soon to be annexed.', 'A fool learns from experience. You have not even managed that.'], win: ['Unified. As planned since 1862.'], lose: ['Remarkable. I have not been out-manoeuvred since… never. Well played.'], draw: ['A balance of power. Acceptable.'], userBlunder: ['Ah. The weak link in your alliance.'] } },
  { id: 'alexander', name: 'Alexander the Great', rating: 2500, temper: 'angry', bio: 'Undefeated in battle by age 30. Wept when there were no worlds left to conquer. Your board is next.',
    av: { bg: '#c48b2f', skin: '#efc6a0', hair: '#d7a64a', shirt: '#7a1020', style: 'curly', eyes: 'dot', mouth: 'grin', extra: ['headband', 'armor', 'cape'] },
    style: { attack: 25, gambit: 30 }, think: [800, 2400], rep: { w: ['e4 e5 f4', 'e4 c5 Nf3 d6 d4', 'd4 d5 c4'], b: ['e4 c5 Nf3 d6', 'd4 Nf6 c4 g6'] },
    say: { greet: ['There are no more worlds to conquer. Except this board.'], capture: ['Conquered!', 'Another city falls.'], lostPiece: ['Bucephalus! Not my horse!'], check: ['Your king will kneel at Babylon.'], winning: ['I am undefeated, you know.'], losing: ['Hm. A worthy foe at last.'], cope: ['I am still undefeated. This is a draw that looks like a loss.', 'I cut the Gordian knot. I will cut this position too. Somehow.', 'My army wants to go home. That is the problem.'], insult: ['I conquered Persia by 25. What have you done?', 'You defend like a city that has already surrendered.', 'Even Darius ran with more style.'], win: ['Write it on the list. Persia, Egypt, you.'], lose: ['At last, a world I could not conquer. Magnificent.'], draw: ['We divide the empire.'], userBlunder: ['A gift, like the keys to Babylon.'] } },
];
for (const l of LEADERS) { l.tier = 'Legends'; l.p = tune(l.rating); }

BOTS.push(...LEADERS);
export const TIERS = ['Legends', 'Beginner', 'Intermediate', 'Advanced', 'Master', 'Boss'];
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

const FALLBACK = { cope: 'losing', insult: 'winning' };
export function line(bot, key, vars = {}) {
  let arr = bot.say[key]; if ((!arr || !arr.length) && FALLBACK[key]) arr = bot.say[FALLBACK[key]];
  if (!arr || !arr.length) return '';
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
  if (s.bishops && m.piece === 'b') b += s.bishops;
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
