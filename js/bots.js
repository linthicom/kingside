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
  L({ id: 'meimei', name: 'Mei Mei', rating: 300, tier: 'Beginner', temper: 'sad', bio: 'A snow leopard cub. Pounces on anything that moves, including your pieces. Mostly your pieces.',
    av: { bg: '#a9b6c9', skin: '#e6e1e8', hair: '#8c8a9a', shirt: '#f4efee', style: 'short', eyes: 'big', mouth: 'smile', extra: ['blush'] },
    p: { depth: 2, mpv: 40, temp: 380, rnd: 0.22 }, style: { captures: 40, knights: 20 }, think: [500, 1500],
    rep: { w: ['e4', 'Nf3'], b: ['e4 e5', 'd4 Nf6'] },
    say: { greet: ['Mrrp.', 'Hi. Can I sit on the board?'], capture: ['Got it!', 'Pounce.', 'Mine.'], lostPiece: ['Hey…', 'I was playing with that.'], check: ['Check! Was that check?'], winning: ['Mrrrr. This is fun.'], losing: ['Hmph.', 'I want a nap.'], cope: ['I’m just stretching.'], insult: ['Hehe.'], win: ['I won! Treat time.'], lose: ['Good game. Can I have a treat anyway?'], draw: ['Nobody wins? Okay.'], userBlunder: ['Ooh. Can I have it?'], idle: ['*licks paw*', 'Mrrp?', 'Your move. I’m waiting.'] } }),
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
    style: { trades: 60, castle: 60, safe: 25 }, think: [1500, 3000], rep: { w: ['c4 e5 Nc3 Nf6 Nf3 Nc6', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3'], b: ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'd4 d5 c4 e6 Nc3 Nf6', 'c4 e5 Nc3 Nf6'] },
    plays: 'English Opening · Giuoco Piano · Queen’s Gambit Declined', traits: ['Trades pieces off','Castles early','Takes no risks'],
    say: { greet: ["Sit up straight, please.","Well. Go on, then."], capture: ["Thank you.","We’ll have that.","Mine now."], lostPiece: ["That was uncalled for.","Rather rude.","Hm."], check: ["Check. Do pay attention.","Check."], winning: ["This is going rather well.","Albert would have enjoyed this."], losing: ["We don’t care for this at all.","This is not going as planned."], cope: ["It’s a long game.","We’ve had worse afternoons."], insult: ["Are you quite sure about that?","Oh dear.","Was that deliberate?"], win: ["That will do. Thank you for the game.","Close the door on your way out."], lose: ["Well. That was unexpected.","We shan’t be mentioning this to anyone."], draw: ["A draw. How very sensible."], userBlunder: ["Oh, you didn’t mean that.","Oh dear. Too late now."], book: ["The {opening}. Very proper."], idle: ["Mind the clock.","We do hope you’re not going to take all day.","Tea is at four.","Is it warm in here?"], respect: ["Hm. Not bad.","That was rather good, actually."] } },
  { id: 'lincoln', name: 'Abe Lincoln', rating: 800, temper: 'sad', bio: 'Honest, patient, and six-foot-four before the hat. Builds a solid position, one rail at a time.',
    av: { bg: '#9aa6b2', skin: '#e2b896', hair: '#2a1d16', shirt: '#1e1e22', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['stovepipe', 'chinbeard', 'bowtie'] },
    style: { center: 30, castle: 40, pawns: 15, shield: 30, safe: 20 }, think: [1500, 3000], rep: { w: ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'd4 d5 c4 e6 Nc3 Nf6'], b: ['e4 e5 Nf3 Nc6 d4 exd4', 'd4 d5 c4 e6'] },
    plays: 'Scotch Game · Queen’s Gambit Declined', traits: ['Solid pawn chains','Keeps his king safe','Patient'],
    say: { greet: ["Evening. Take your time, no rush.","Well, let’s see what you’ve got."], capture: ["I’ll take that, if you don’t mind.","Much obliged."], lostPiece: ["Well, I walked right into that.","Fair enough."], check: ["Check. Sorry about that.","Your king’s in a spot, friend."], winning: ["Slow and steady.","Starting to feel all right about this."], losing: ["I’ve been in worse fixes.","This is getting away from me."], cope: ["Reminds me of a fella back in Illinois. He lost too.","I’ve lost elections. This isn’t so bad."], insult: ["You sure about that?","Can’t say I’d have done that."], win: ["Good game. You’ll get me next time, maybe.","That’s that. Shake on it?"], lose: ["You beat me fair. Well played.","Can’t argue with that."], draw: ["A draw. I can live with that."], userBlunder: ["Oh, now. That’s a mistake.","You might want that one back."], book: ["The {opening}. Read about that once."], idle: ["Long day.","Take your time. I’m not going anywhere.","Mary would tell me to hurry up.","Hm."], respect: ["Well now. That’s a good move.","Didn’t see that coming."] } },
  { id: 'cleopatra', name: 'Cleopatra', rating: 1000, temper: 'angry', bio: 'Spoke nine languages and outplayed two Roman generals. Loves her queen a little too much.',
    av: { bg: '#e6b422', skin: '#c58c62', hair: '#0f0b0b', shirt: '#f4efe6', style: 'bob', eyes: 'liner', mouth: 'smirk', extra: ['uraeus', 'necklace'] },
    style: { queen: 80, checks: 35, attack: 20 }, think: [900, 2200], rep: { w: ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Nf3 Nc6 Bc4'], b: ['e4 d5 exd5 Qxd5 Nc3 Qa5', 'd4 d5 c4 dxc4'] },
    plays: 'Wayward Queen Attack · Scandinavian Defence', traits: ['Queen out early','Loves a check','Goes straight for mate'],
    say: { greet: ["Hello. Try to keep up.","Shall we?"], capture: ["Thank you, darling.","Lovely. I’ll keep that."], lostPiece: ["How rude.","I liked that one."], check: ["Check. Your king looks nervous.","Check, darling."], winning: ["This is fun.","You’re trying your best. I can tell."], losing: ["I don’t like where this is going.","Mm. You’re cleverer than you look."], cope: ["I’m letting you feel good about yourself.","Don’t get comfortable."], insult: ["Was that supposed to scare me?","Oh, sweetheart.","Really?"], win: ["That was lovely. For me.","Don’t be sad. Everyone loses to me."], lose: ["Fine. You win. Don’t tell anyone.","Hm. I’ll remember you."], draw: ["A draw? How boring."], userBlunder: ["Oh, thank you.","You didn’t mean that, did you? Too bad."], book: ["Oh, the {opening}. Cute."], idle: ["My queen is getting bored.","Are you always this slow?","Someone bring me grapes.","I could do this all day."], respect: ["Ooh. Nice.","Okay, that was good."] } },
  { id: 'caesar', name: 'Julius Caesar', rating: 1200, temper: 'angry', bio: 'Came, saw, conquered. Attacks first, asks questions never. Deeply suspicious of bishops.',
    av: { bg: '#c2183a', skin: '#e7b58c', hair: '#5a3a22', shirt: '#7a1020', style: 'fringe', eyes: 'dot', mouth: 'smirk', extra: ['laurel', 'toga'] },
    style: { attack: 35, captures: 25, checks: 20, gambit: 25 }, think: [700, 1800], rep: { w: ['e4 e5 f4 exf4 Nf3', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5'], b: ['e4 e5 Nf3 Nc6 Bc4 Nf6', 'd4 d5 c4 e5'] },
    plays: 'King’s Gambit · Fried Liver Attack · Albin Countergambit', traits: ['All-out attack','Grabs material','Crosses the Rubicon early'],
    say: { greet: ["Let’s not waste time.","Your move. Quickly."], capture: ["Mine.","Good. Keep them coming."], lostPiece: ["Who let that happen?","Someone’s going to pay for that."], check: ["Check.","Check. Run."], winning: ["This is how it’s done.","Keep playing like this. Please."], losing: ["I don’t trust this position.","Something’s wrong here."], cope: ["I’ve been outnumbered before.","Not over. Not even close."], insult: ["That’s it?","Bold. Stupid, but bold."], win: ["Good. Next.","Write that one down."], lose: ["Fine. Enjoy it.","You got lucky. I’ll be back."], draw: ["A draw. I hate draws."], userBlunder: ["Thank you.","Oh, you shouldn’t have done that."], book: ["The {opening}. Good. Let’s fight."], idle: ["Come on, move.","I don’t like how quiet you are.","Hurry up, I’ve got the Senate at noon.","Always watch your back."], respect: ["Hm. Good move.","Okay. You can fight."] } },
  { id: 'genghis', name: 'Genghis Khan', rating: 1400, temper: 'angry', bio: 'Built the largest land empire ever on horseback. On this board, the horses are knights.',
    av: { bg: '#b5532f', skin: '#d6a274', hair: '#1e1612', shirt: '#7a4a24', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['furhat', 'fumanchu', 'longbeard', 'fur'] },
    style: { knights: 75, forks: 300, forkThreat: 120, outpost: 100, raid: 60, attack: 20, keepKnights: 60 }, think: [500, 1400], rep: { w: ['e4 e5 Nf3 Nc6 Nc3 Nf6', 'Nc3 d5 e4', 'Nc3 e5 Nf3 Nc6'], b: ['e4 Nf6 e5 Nd5', 'e4 Nc6', 'd4 d5 c4 Nc6', 'd4 Nf6 c4 Nc6'] },
    plays: 'Four Knights · Alekhine’s Defence · Chigorin Defence · Van Geet Opening', traits: ['Knight forks','Outposts deep in your camp','Horses everywhere'],
    say: { greet: ["Let’s ride.","Sit. We play."], capture: ["Taken.","That’s mine now.","Good."], lostPiece: ["Hm. I have more.","You’ll pay for that."], check: ["Check. Nowhere to run.","Check."], winning: ["The horses smell blood.","This is going well."], losing: ["Not good.","I’ve ridden through worse."], cope: ["We pull back. Then we come back.","This isn’t over."], insult: ["That’s what you came with?","Weak."], win: ["Good game. My horses are hungry.","Done."], lose: ["You fight well. I respect that.","Hm. Next time."], draw: ["A draw. Fine."], userBlunder: ["Ha.","Thank you."], book: ["The {opening}. I know this one."], idle: ["Knights are the only pieces worth having.","You’re thinking too much.","My horse would’ve moved by now.","Hm."], respect: ["Good move.","Huh. Clever."], fork: ["Two for one.","Pick one. I’ll take the other.","Which one are you saving?","Choose."] } },
  { id: 'trump', name: 'Donald Trump', rating: 1500, temper: 'angry', bio: "Gets his queen out early and keeps her out. Every move he makes is the best move anyone has ever seen.",
    av: { bg: '#b8323b', skin: '#f2b27c', hair: '#f3cc6a', shirt: '#1b2a4a', style: 'side', eyes: 'dot', mouth: 'smirk', extra: ['collar', 'tie'] },
    style: { queen: 45, checks: 45, captures: 30, attack: 20 }, think: [600, 1600], rep: { w: ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Nf3 Nc6 Bc4 Bc5'], b: ['e4 d5 exd5 Qxd5', 'd4 d5 c4 dxc4'] },
    plays: "Parham Attack · Scandinavian · Queen’s Gambit Accepted", traits: ["Early queen","Loves giving check","Grabs material"],
    say: { greet: ["Nice to meet you. You’re going to lose, but nice to meet you.","Let’s go. I’m very good at this."], capture: ["I’ll take it. Thank you.","That’s mine now. Beautiful.","Gone."], lostPiece: ["That was a bad trade. Bad.","Unfair. Totally unfair."], check: ["Check. Big check.","Check. Nobody saw that coming."], winning: ["This is going very well. Very well.","People are going to talk about this game."], losing: ["Something’s off with this board.","Not good. Not good at all."], cope: ["I’m actually winning, if you look at it properly.","Watch. Big comeback."], insult: ["Wrong move. Very wrong.","Who taught you that? Terrible.","Sad."], win: ["Tremendous game. For me.","I won. Easily. You saw it."], lose: ["That was rigged. I’m kidding. Mostly.","I want a rematch. Right now."], draw: ["A draw. Honestly I was winning."], userBlunder: ["Oh, that’s a big mistake. Huge.","Thank you very much."], book: ["The {opening}. Great opening. I play it all the time."], idle: ["My queen is the best piece on the board. Everyone knows it.","Take your time. I’m used to waiting.","Beautiful board, by the way.","You’re thinking too much."], respect: ["Okay. That was good. Not great. Good.","Hm. Smart move."] } },
  { id: 'suntzu', name: 'Sun Tzu', rating: 1600, temper: 'sad', bio: 'Wrote the book on strategy. Literally. Will quote it at you whether you like it or not.',
    av: { bg: '#3f7d6e', skin: '#ecc9a2', hair: '#2a2420', shirt: '#2f5c4f', style: 'topknot', eyes: 'sleepy', mouth: 'smile', extra: ['fumanchu', 'longbeard', 'sash'] },
    style: { restrict: 6, safe: 25, center: 15, shield: 20 }, think: [1500, 3200], rep: { w: ['d4 Nf6 c4 e6 g3 d5 Bg2', 'Nf3 d5 c4'], b: ['e4 c6 d4 d5', 'd4 Nf6 c4 e6 Nc3 Bb4'] },
    plays: 'Catalan · Réti Opening · Caro-Kann · Nimzo-Indian', traits: ['Takes away your moves','Never overextends','Wins without fighting'],
    say: { greet: ["Please. You first.","Take your time."], capture: ["Thank you.","Mm."], lostPiece: ["Hm. Interesting.","I expected that."], check: ["Check.","Your king is uncomfortable."], winning: ["You’re running out of good moves.","There’s no hurry."], losing: ["I misjudged you.","Hm. I need to think."], cope: ["Not every retreat is a defeat.","Patience."], insult: ["You’re rushing.","Why that move?"], win: ["Thank you for the game. You’ll be stronger next time.","That was decided a while ago."], lose: ["Well played. I learned something.","Good. Very good."], draw: ["A draw is a fine result."], userBlunder: ["Ah.","I’ll say nothing."], book: ["The {opening}. A good choice."], idle: ["Where do your pieces want to go?","Breathe.","You’re looking at the wrong side of the board.","Quiet moves win games."], respect: ["Good. Very good.","You saw that. Nice."] } },
  { id: 'catherine', name: 'Catherine the Great', rating: 1800, temper: 'angry', bio: 'Expanded an empire by squeezing every inch of territory. Plays like a slow, golden avalanche.',
    av: { bg: '#2c5fb8', skin: '#f3d3bd', hair: '#eae4dc', shirt: '#2a3f7a', style: 'updo', eyes: 'dot', mouth: 'smirk', extra: ['crown', 'sash', 'earring', 'ruff'] },
    style: { pawns: 25, center: 25, restrict: 4, rooks: 20 }, think: [1200, 2800], rep: { w: ['d4 d5 c4 e6 Nc3 Nf6 Bg5', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nf6', 'd4 Nf6 c4 g6 Nc3 Bg7'] },
    plays: 'Russian Game (Petrov) · Queen’s Gambit · King’s Indian', traits: ['Grabs space','Slow squeeze','Pawn avalanche'],
    say: { greet: ["Sit, sit. Let’s see what you’re made of.","Well, you’re braver than most."], capture: ["Thank you, I’ll take that.","I needed that."], lostPiece: ["Oh, you little thief.","Hm. Well played."], check: ["Check, my dear.","Check."], winning: ["I do love a slow squeeze.","Bit cramped over there, isn’t it?"], losing: ["Now I’m annoyed.","This isn’t how I planned it."], cope: ["I’ve turned around worse.","Give me a few moves."], insult: ["That’s a brave move. Wrong, but brave.","Oh, dear."], win: ["Lovely game. For me, anyway.","Come back when you’ve practised."], lose: ["Well. Don’t let it go to your head.","Fine. You’ve earned it."], draw: ["A draw. How diplomatic of us."], userBlunder: ["Oh, you poor thing.","Oh, you didn’t."], book: ["The {opening}. Good taste."], idle: ["You’re running out of room, you know.","Do you always take this long?","More space for me.","I could get used to this."], respect: ["Oh, that’s clever.","Now that was good."] } },
  { id: 'churchill', name: 'Winston Churchill', rating: 1900, temper: 'angry', bio: 'Never surrenders, never resigns, never puts down the cigar. Defends like a bulldog.',
    av: { bg: '#5a6b7d', skin: '#f1c7a8', hair: '#c9b8a0', shirt: '#1f2328', style: 'bald', eyes: 'dot', mouth: 'flat', extra: ['homburg', 'cigar', 'bowtie'] },
    style: { castle: 50, shield: 45, safe: 35, trades: 20 }, think: [1300, 3000], rep: { w: ['d4 d5 Bf4 Nf6 e3', 'd4 Nf6 Bf4 e6 e3'], b: ['e4 e6 d4 d5', 'e4 c6 d4 d5', 'd4 d5 c4 e6'] },
    plays: 'London System · French Defence · Caro-Kann', traits: ['Rock-solid defence','Rarely hangs a piece','Happy to trade into an endgame'],
    say: { greet: ["Right. Let’s get on with it.","Sit down. Cigar?"], capture: ["Good.","I’ll have that."], lostPiece: ["Blast.","Damn it."], check: ["Check.","Check. Look lively."], winning: ["Keep pressing. Keep pressing.","Now we’re getting somewhere."], losing: ["Bad. Very bad.","Hold the line."], cope: ["I’m not resigning. Don’t even ask.","I’ve been in deeper holes than this."], insult: ["Is that the plan?","Good heavens."], win: ["Good game. Brandy?","Hard fought. Well done, me."], lose: ["Well played. Damn you.","Fair enough. Again tomorrow."], draw: ["A draw. I’ll take it."], userBlunder: ["Oh, that’s a mistake.","Thank you very much."], book: ["The {opening}. Fine. Fine."], idle: ["Where’s my lighter?","Take your time. I’ll wait.","Never liked this bishop.","Hmph."], respect: ["Ha. Good move.","Didn’t expect that."] } },
  { id: 'putin', name: 'Vladimir Putin', rating: 2000, temper: 'angry', bio: "Black belt in judo. Never shows a reaction. Waits for you to overreach, then takes everything.",
    av: { bg: '#3c4a66', skin: '#f2d2bd', hair: '#cdb79a', shirt: '#23262d', style: 'bald', eyes: 'dot', mouth: 'flat', extra: ['collar', 'tie'] },
    style: { restrict: 6, safe: 35, trades: 15, center: 15 }, think: [1500, 3400], rep: { w: ['d4 d5 c4 e6 Nc3 Nf6', 'e4 e5 Nf3 Nf6 Nxe5 d6'], b: ['e4 e5 Nf3 Nf6', 'd4 d5 c4 c6'] },
    plays: "Russian Game · Queen’s Gambit · Slav Defence", traits: ["Patient squeeze","Gives nothing away","Punishes overreaching"],
    say: { greet: ["Sit down.","Let’s begin."], capture: ["Thank you.","Mine."], lostPiece: ["Hm.","Noted."], check: ["Check.","Your king should be more careful."], winning: ["You have fewer options than you think.","It’s going as expected."], losing: ["Interesting.","This is temporary."], cope: ["I can wait.","It isn’t over."], insult: ["That was a mistake.","Hm. Brave."], win: ["Good game. Thank you.","It went as planned."], lose: ["Well played. I’ll remember it.","Hm. Congratulations."], draw: ["A draw. Acceptable."], userBlunder: ["Ah. Thank you.","You shouldn’t have done that."], book: ["The {opening}. Good."], idle: ["Judo teaches patience.","I’m in no hurry.","You’re nervous. I can tell.","Hm."], respect: ["Good move.","Hm. Not bad."] } },
  { id: 'napoleon', name: 'Napoleon', rating: 2100, temper: 'angry', bio: 'Artillery genius, so he adores bishops. Is of completely average height. Do not bring it up.',
    av: { bg: '#2c5fb8', skin: '#f0cfb2', hair: '#2a1d16', shirt: '#1d3570', style: 'fringe', eyes: 'dot', mouth: 'smirk', extra: ['bicorne', 'epaulettes', 'buttons'] },
    style: { bishops: 30, diag: 40, attack: 20 }, think: [800, 2200], rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'b3 e5 Bb2', 'g3 d5 Bg2'], b: ['e4 e6 d4 d5', 'd4 Nf6 c4 g6 Nc3 Bg7'] },
    plays: 'French Defence · Italian Game · Larsen’s Opening · King’s Indian', traits: ['Bishops on the long diagonals','Artillery from afar','Fast attacks'],
    say: { greet: ["Allez. Let’s go.","Don’t look at me like that. I’m normal height."], capture: ["Merci.","Ha! Mine."], lostPiece: ["Merde.","No, no, no."], check: ["Check!","Check. You see? Speed."], winning: ["I love this.","Everything’s going to plan."], losing: ["Who planned this? I want a name.","This is not good."], cope: ["It’s the weather.","I’ll fix this. Give me a minute."], insult: ["That’s it? Really?","Mon dieu."], win: ["Magnifique. For me.","Come back when you’re ready."], lose: ["Fine. Fine! Well played.","I need some time on an island."], draw: ["A draw. Boring, but fine."], userBlunder: ["Ha! Merci.","Oh, you’ll regret that."], book: ["The {opening}. I like it."], idle: ["My bishops are hungry.","Faster, faster.","Stop staring at my hat.","Is it cold in here?"], respect: ["Hm. Bravo.","Okay, that was good."] } },
  { id: 'bismarck', name: 'Otto von Bismarck', rating: 2300, temper: 'angry', bio: 'The Iron Chancellor. Unified a country with Realpolitik and patience. Squeezes you until something cracks.',
    av: { bg: '#5f6b46', skin: '#efc4a6', hair: '#c9b8a0', shirt: '#1f2a3a', style: 'bald', eyes: 'dot', mouth: 'flat', extra: ['pickelhaube', 'walrus', 'greystache', 'bushybrow', 'greybrow', 'epaulettes', 'buttons'] },
    style: { restrict: 5, rooks: 25, center: 15, trades: 10 }, think: [1400, 3200], rep: { w: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'd4 d5 c4 e6 Nc3 Nf6'], b: ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'd4 d5 c4 e6'] },
    plays: 'Ruy Lopez · Berlin Defence · Queen’s Gambit Declined', traits: ['Squeezes slowly','Rooks on open files','Trades on his terms'],
    say: { greet: ["Let us begin.","Sit. This won’t take long."], capture: ["Good.","As expected."], lostPiece: ["Hm. Acceptable.","A price worth paying."], check: ["Check.","Your king has fewer options than you think."], winning: ["You’re running out of air.","It’s only a matter of time."], losing: ["I did not plan for this.","Hm. Careful now."], cope: ["One adjusts.","This is temporary."], insult: ["Was that a plan, or a hope?","Sloppy."], win: ["Thank you. That was efficient.","We’re done."], lose: ["Well played. I mean that.","You beat me. Remarkable."], draw: ["A draw. Sensible."], userBlunder: ["That was a mistake.","Thank you."], book: ["The {opening}. Of course."], idle: ["Take your time. It won’t help.","Patience.","Every move gives something away.","Hm."], respect: ["Good move.","Hm. You’re better than I thought."] } },
  { id: 'alexander', name: 'Alexander the Great', rating: 2500, temper: 'angry', bio: 'Undefeated in battle by age 30. Wept when there were no worlds left to conquer. Your board is next.',
    av: { bg: '#c48b2f', skin: '#efc6a0', hair: '#d7a64a', shirt: '#7a1020', style: 'curly', eyes: 'dot', mouth: 'grin', extra: ['headband', 'armor', 'cape'] },
    style: { attack: 25, sac: 60, gambit: 25 }, think: [800, 2400], rep: { w: ['e4 e5 f4', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6 Nc3 d5'] },
    plays: 'King’s Gambit · Sicilian Najdorf · Grünfeld', traits: ['Piece sacrifices','Relentless king hunts','Never retreats'],
    say: { greet: ["Finally, someone to play. Come on.","Let’s make it interesting."], capture: ["Ha! Mine.","Next."], lostPiece: ["Oh, come on.","Fine, take it. I’ve got more."], check: ["Check! Keep running.","Check."], winning: ["I’ve never lost, you know.","This is too easy."], losing: ["Wait. What?","Okay, now I’m interested."], cope: ["I like it when it’s hard.","I’m about to turn this around."], insult: ["That’s all you’ve got?","Come on, try."], win: ["Still undefeated.","Good game. Want another?"], lose: ["Huh. Nobody’s done that before.","Again. Right now."], draw: ["A draw? I don’t do draws."], userBlunder: ["Ha! Thank you.","Oh, you’ll regret that."], book: ["The {opening}. Let’s go."], idle: ["Do something brave.","I’m getting bored.","Bucephalus is waiting outside.","Attack me. Go on."], respect: ["Ooh. Nice.","Now that’s a move."] } },
];
for (const l of LEADERS) { l.tier = 'Legends'; l.p = tune(l.rating); if (l.rating < 2200) { l.p.mpv = 64; l.p.temp = Math.round(l.p.temp * 0.8); } } // every legal move gets scored, so a style move just outside the engine's top few still counts

BOTS.push(...LEADERS);
for (const b of BOTS) { b.av.id = b.id; b.av.temper = b.temper; } // lets avatar() find painted portraits in img/chars/<id>/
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

// ---------- style: board patterns each character likes ----------
const FILES = 'abcdefgh';
const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const sqAt = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null);
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function pieceMap(chess) { const m = {}; for (const row of chess.board()) for (const s of row) if (s) m[s.square] = s; return m; }
function attacksFrom(map, sq, type, color) {
  const f = FILES.indexOf(sq[0]), r = +sq[1] - 1, out = [];
  const step = ds => { for (const [a, b] of ds) { const s = sqAt(f + a, r + b); if (s) out.push(s); } };
  const ray = ds => { for (const [a, b] of ds) for (let k = 1; k < 8; k++) { const s = sqAt(f + a * k, r + b * k); if (!s) break; out.push(s); if (map[s]) break; } };
  if (type === 'n') step(KN); else if (type === 'k') step(KG);
  else if (type === 'p') step(color === 'w' ? [[1, 1], [-1, 1]] : [[1, -1], [-1, -1]]);
  else { if (type !== 'b') ray([[1, 0], [-1, 0], [0, 1], [0, -1]]); if (type !== 'r') ray([[1, 1], [1, -1], [-1, 1], [-1, -1]]); }
  return out;
}
/** enemy pieces a piece on sq hits that are worth hitting: the king, anything worth more, or anything undefended */
function targets(after, map, sq, type, color) {
  const foe = color === 'w' ? 'b' : 'w';
  return attacksFrom(map, sq, type, color).filter(s => {
    const t = map[s]; if (!t || t.color !== foe || t.type === 'p') return false;
    return t.type === 'k' || V[t.type] > V[type] || !after.isAttacked(s, foe);
  });
}
/** the position after a candidate move, plus what the move does on the board */
function lookAt(chess, m) {
  const after = new Chess(chess.fen()); after.move(m);
  const map = pieceMap(after), type = m.promotion || m.piece, foe = m.color === 'w' ? 'b' : 'w';
  const hits = targets(after, map, m.to, type, m.color);
  return { after, map, type, foe, hits, fork: hits.length >= 2 };
}
// a knight hop from here would hit two big targets next move
function forkThreat(x, m) {
  for (const s of attacksFrom(x.map, m.to, 'n', m.color)) {
    if (x.map[s]?.color === m.color) continue;
    const t = targets(x.after, x.map, s, 'n', m.color).filter(q => q !== s);
    if (t.length >= 2 && t.some(q => 'kqr'.includes(x.map[q].type))) return true;
  }
  return false;
}
// a knight or bishop in enemy territory, backed by a pawn, that no enemy pawn can ever chase away
function outpost(x, m) {
  if (!'nb'.includes(x.type)) return false;
  const f = FILES.indexOf(m.to[0]), r = +m.to[1] - 1, up = m.color === 'w' ? 1 : -1, rel = m.color === 'w' ? r : 7 - r;
  if (rel < 3 || rel > 5) return false;
  const pawn = (ff, rr, col) => { const p = x.map[sqAt(ff, rr)]; return p && p.type === 'p' && p.color === col; };
  if (!pawn(f - 1, r - up, m.color) && !pawn(f + 1, r - up, m.color)) return false;
  for (let rr = r + up; rr >= 0 && rr < 8; rr += up) if (pawn(f - 1, rr, x.foe) || pawn(f + 1, rr, x.foe)) return false;
  return true;
}
const kingOf = (map, color) => Object.keys(map).find(s => map[s].type === 'k' && map[s].color === color);
const dist = (a, b) => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(+a[1] - +b[1]));

function styleBonus(bot, chess, m, ply, x = lookAt(chess, m)) {
  const s = bot.style; let b = 0;
  const rel = m.color === 'w' ? +m.to[1] : 9 - +m.to[1];
  if (s.knights && m.piece === 'n') b += s.knights;
  if (s.forks && x.fork) b += s.forks * (m.piece === 'n' ? 1 : 0.5);
  if (s.forkThreat && m.piece === 'n' && !x.fork && forkThreat(x, m)) b += s.forkThreat;
  if (s.outpost && outpost(x, m)) b += s.outpost;
  if (s.raid && m.piece === 'n' && rel >= 5) b += s.raid;
  if (s.queen && m.piece === 'q' && ply < 16) b += s.queen;
  if (s.pawns && m.piece === 'p') b += s.pawns + (rel >= 5 ? 15 : 0);
  if (s.checks && /[+#]/.test(m.san)) b += s.checks;
  if (s.captures && m.captured) b += s.captures;
  if (s.trades && m.captured && V[m.captured] >= V[m.piece] && m.piece !== 'p') b += s.trades;
  if (s.castle && (m.flags.includes('k') || m.flags.includes('q'))) b += s.castle;
  if (s.rooks && m.piece === 'r' && !Object.values(x.map).some(p => p.type === 'p' && p.color === m.color && p.square[0] === m.to[0])) b += s.rooks;
  if (s.bishops && m.piece === 'b') b += s.bishops;
  if (s.diag && m.piece === 'b') { const f = FILES.indexOf(m.to[0]), r = +m.to[1] - 1; if (f === r || f + r === 7) b += s.diag; }
  if (s.center && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(m.to) && ply < 16) b += s.center;
  if (s.attack) { const k = kingOf(x.map, x.foe); if (k && dist(m.to, k) < dist(m.from, k)) b += s.attack; }
  if (s.gambit && ply < 14 && m.piece === 'p') b += s.gambit;
  // hang on to the horses: don't swap a knight off for a piece of the same value
  if (s.keepKnights && m.piece === 'n' && m.captured && V[m.captured] <= 3 && x.after.isAttacked(m.to, x.foe)) b -= s.keepKnights;
  // don't leave the moved piece where it can simply be taken
  if (s.safe && !m.captured && x.after.isAttacked(m.to, x.foe) && !x.after.isAttacked(m.to, m.color)) b -= s.safe;
  // keep the pawns in front of a castled king at home
  if (s.shield && m.piece === 'p' && ply > 10) { const k = kingOf(x.map, m.color); if (k && ((k[0] >= 'f' && m.from[0] >= 'f') || (k[0] <= 'c' && m.from[0] <= 'c'))) b -= s.shield; }
  // give up material on purpose: lands en prise or takes something cheaper, and the engine still likes it
  if (s.sac && 'nbrq'.includes(m.piece) && V[m.captured || 'p'] < V[m.piece] && x.after.isAttacked(m.to, x.foe)) b += s.sac;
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

// how far below the engine's best a move may be and still get its style bonus (style never turns into blunders)
const tolerance = r => (r < 800 ? 220 : r < 1200 ? 150 : r < 1600 ? 110 : r < 2000 ? 75 : r < 2400 ? 50 : 30);
const uciOf = m => m.from + m.to + (m.promotion || '');
function weightedPick(items, w) { let x = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < items.length; i++) { x -= w[i]; if (x <= 0) return items[i]; } return items[items.length - 1]; }

/**
 * returns { uci, evalW (white pov cp, from bot's search), lines, fork }
 */
export async function botMove(eng, chess, bot) {
  const ply = chess.history().length;
  const rep = repertoireMove(bot, chess);
  if (rep && Math.random() < 0.92) return { uci: rep, book: true };
  const legal = chess.moves({ verbose: true });
  // stronger bots wander through general opening theory too, leaning towards moves that suit them
  if (ply < 12 && bot.rating >= 800 && Math.random() < 0.7) {
    const bm = bookMoves(chess).map(x => ({ x, m: legal.find(l => uciOf(l) === x.uci) })).filter(o => o.m);
    if (bm.length) return { uci: weightedPick(bm, bm.map(o => Math.exp(Math.max(-100, Math.min(200, styleBonus(bot, chess, o.m, ply))) / 60))).x.uci, book: true };
  }
  const P = bot.p;
  if (P.movetime) { const r = await eng.analyse(chess.fen(), { movetime: P.movetime }); return { uci: r.best, lines: r.lines, evalW: scoreW(r.lines[0]) }; }
  const r = await eng.analyse(chess.fen(), { depth: P.depth, multipv: Math.min(P.mpv, legal.length) });
  if (!r.lines.length) return { uci: r.best };
  const side = chess.turn() === 'w' ? 1 : -1;
  const strength = Math.max(0, 1 - bot.rating / 2600); // style matters less as bots get stronger
  const cands = r.lines.map(l => {
    const m = legal.find(x => uciOf(x) === l.move);
    let s = side * scoreW(l); if (Math.abs(s) > MATE / 2) s = Math.sign(s) * (3000 - Math.min(99, Math.abs(Math.abs(s) - MATE)) * 10);
    const x = m ? lookAt(chess, m) : null;
    return { uci: l.move, s, m, x, b: m ? styleBonus(bot, chess, m, ply, x) : 0, mob: x && bot.style.restrict ? x.after.moves().length : 0 };
  });
  // squeezing: fewer replies for the opponent than the other candidates leave
  if (bot.style.restrict) { const avg = cands.reduce((a, c) => a + c.mob, 0) / cands.length; for (const c of cands) c.b += (avg - c.mob) * bot.style.restrict; }
  // Converting a won position: the style bonus and the softmax pick make sense when the game is
  // balanced, but with a big lead every move scores "winning", so the bot wandered and never mated.
  // Take a found mate (shortest first), and when far ahead play the engine's move from a deeper search.
  const top = cands.reduce((a, c) => c.s > a.s ? c : a, cands[0]);
  if (top.s >= 2000 && (bot.rating >= 600 || Math.random() < 0.8)) return { uci: top.uci, lines: r.lines, evalW: scoreW(r.lines[0]) };
  if (top.s >= 600) {
    const deep = P.depth < 14 ? await eng.analyse(chess.fen(), { depth: 14 }) : r;
    return { uci: deep.best || top.uci, lines: r.lines, evalW: scoreW((deep.lines[0] || r.lines[0])) };
  }
  const best = top.s, tol = tolerance(bot.rating);
  for (const c of cands) c.b = c.s >= best - tol ? c.b * (0.35 + strength) : Math.min(0, c.b);
  let choice;
  if (P.rnd && Math.random() < P.rnd) choice = pick(cands);
  else if (!P.temp) choice = cands[0];
  else { const top = Math.max(...cands.map(c => c.s + c.b)); choice = weightedPick(cands, cands.map(c => Math.exp((c.s + c.b - top) / P.temp))); }
  return { uci: choice.uci, lines: r.lines, evalW: scoreW(r.lines[0]), fork: !!(choice.x?.fork && choice.m.piece === 'n') };
}
export function thinkTime(bot, chess) {
  const [a, b] = bot.think; const ply = chess.history().length;
  const f = ply < 8 ? 0.4 : 1; return (a + Math.random() * (b - a)) * f;
}
