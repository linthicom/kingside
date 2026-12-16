// Characters: each bot has a rating, a playing style, an opening repertoire and a voice.
// Moves come from local Stockfish: MultiPV candidates, a style bonus, then a temperature pick.
import { Chess } from './chess.js';
import { pick, VAL } from './util.js';
import { scoreW, MATE, bookMoves } from './core.js';

const L = (o) => o; // readability
export const BOTS = [
  L({ id: 'meimei', name: 'Mei Mei', rating: 300, temper: 'sad', bio: 'A snow leopard cub. Pounces on anything that moves, including your pieces. Mostly your pieces.',
    av: { bg: '#a9b6c9', skin: '#e6e1e8', hair: '#8c8a9a', shirt: '#f4efee', style: 'short', eyes: 'big', mouth: 'smile', extra: ['blush'] },
    p: { depth: 2, mpv: 40, temp: 380, rnd: 0.22 }, style: { captures: 40, knights: 20 }, think: [500, 1500],
    rep: { w: ['e4', 'Nf3'], b: ['e4 e5', 'd4 Nf6'] },
    say: {"greet": ["Hi! Can I sit on the board?", "Hello! I’m going to pounce on everything, okay?"], "capture": ["Got it!", "Pounce! That’s mine now.", "Mine!"], "lostPiece": ["Hey, I was playing with that!", "That’s not fair…"], "check": ["Check! Was that check? I think that was check!"], "winning": ["This is so much fun!"], "losing": ["Hmph. I want a nap.", "This game is too hard."], "cope": ["I was just stretching. I wasn’t really trying."], "insult": ["Hehe, you dropped one!"], "win": ["I won! Is it treat time?"], "lose": ["Good game. Can I still have a treat?"], "draw": ["Nobody wins? Okay, that’s fine."], "userBlunder": ["Ooh, can I have that one?"], "idle": ["Your turn! I’m waiting.", "Are you still there?", "Hurry up, I’m getting sleepy."]} }),
  L({ id: 'melon', name: 'Melon', rating: 350, temper: 'sad', bio: 'Kittyheimer’s little brother. Lives inside a watermelon and hides every piece behind a wall of pawns.',
    av: { bg: '#6aa84f', skin: '#c9c3cc', hair: '#9f98a8', shirt: '#3d7a35', style: 'short', eyes: 'big', mouth: 'smile', extra: ['blush'] }, style: { pawns: 25, safe: 20 }, think: [600, 1600],
    rep: { w: ['g3 d5 Bg2', 'e3', 'b3'], b: ['e4 g6 d4 Bg7', 'd4 e6', 'e4 e6', 'c4 g6'] },
    plays: 'Hippopotamus Defence · pawn shells',
    say: {"greet": ["Hi… I’m going to stay in my melon, if that’s okay.", "Oh! You want to play? Okay."], "capture": ["Got it!", "Sorry, I had to take that."], "lostPiece": ["Oh no… I’m going back inside.", "That was my favourite one."], "check": ["Um… check?", "Check! I think."], "winning": ["I’m actually winning? Really?"], "losing": ["I think I’ll hide for a bit."], "cope": ["It’s very cozy in here. I wasn’t really looking."], "insult": ["Even I saw that, and I can barely see out of here."], "win": ["I won! I’m so happy I could roll away."], "lose": ["Good game. I’m going to hide now."], "draw": ["A draw? Want some melon?"], "userBlunder": ["Oh! Was that on purpose?"], "idle": ["Take your time, I’m comfy.", "Is it my turn yet?"]} }),
  L({ id: 'yosie', name: 'Yosie', rating: 800, temper: 'sad', bio: 'Works the night shift at a Circle K. Plays chess on her phone between customers. Has not slept since Tuesday.',
    av: { bg: '#3a3548', skin: '#f3dcc8', hair: '#1a1418', shirt: '#2a2228', style: 'long', eyes: 'sleepy', mouth: 'flat', extra: [] },
    // Modelled on a real 750-835 player's last 40 games (Nov-Dec 2026): 1.c4 in 20 of 20 games as White, always
    // followed by Nc3 and Nf3; 1...c5 against 1.e4 in 14 of 14 games, nearly always with ...Nc6; ...Nf6 or ...g6
    // against 1.d4. Castles in 83% of games (around move 10), seldom moves the queen early, plays every game out
    // (69 plies on average) and only takes back on the same square 29% of the time, so no trade-hunting.
    p: { depth: 5, mpv: 35, temp: 160, rnd: 0.06 }, style: { castle: 30, safe: 25, knights: 15, queen: -20 }, think: [1400, 3200],
    rep: {
      w: ['c4 e5 Nc3 Nc6 Nf3 Nf6', 'c4 e5 Nc3 Bc5 Nf3', 'c4 e5 Nc3 d6 Nf3', 'c4 e5 Nc3 Nf6 Nf3', 'c4 c6 Nc3 d5 cxd5 cxd5', 'c4 c6 Nc3 Nf6 Nf3',
        'c4 e6 Nc3 c5 Nf3', 'c4 c5 Nc3 Nc6 Nf3', 'c4 Nf6 Nc3 e6 Nf3', 'c4 d5 cxd5 Qxd5 Nc3'],
      b: ['e4 c5 Nf3 Nc6 Bc4 e6', 'e4 c5 Nc3 Nc6 Nf3 Nf6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3', 'e4 c5 f4 Nc6 Nf3 g6', 'e4 c5 c3 Nc6 Nf3 g6',
        'e4 c5 Bc4 Nc6', 'e4 c5 Nf3 Nc6 Nc3 Nf6', 'd4 Nf6', 'd4 g6', 'e3 c5', 'd3 g6', 'c4 c5', 'Nf3 c5'],
      fixedFirst: true,
    },
    plays: 'English Opening · Sicilian Defence',
    say: { greet: ['…Oh. Hi. Pump four is free.', 'Welcome to Circle K. Do you want to play or…'], capture: ['Thanks.', 'Rung up.'], lostPiece: ['Oh. Okay.', 'That’s fine. Everything’s fine.'], check: ['Check. I think.', 'Check… sorry.'], winning: ['Huh. I’m winning? Okay.', 'This is better than restocking the cooler.'], losing: ['I’m so tired.', 'Can I go on break?'], cope: ['My shift ends at six. I can wait.'], insult: ['…Why.', 'Okay.'], win: ['Oh. I won. Do you want a receipt?', 'Cool. Back to the register.'], lose: ['Good game. The coffee’s on the left.', 'Okay. I’m going to sit in the back.'], draw: ['A draw. Fine by me.'], userBlunder: ['Oh… you didn’t mean that.', 'I’ll take it. Sorry.'], idle: ['Take your time, I’m in no rush.', 'Someone’s been at pump six for twenty minutes.', 'We’re out of ice. Again.', 'Take your time. I get paid hourly.'] } }),
  L({ id: 'kuki', name: 'Kuki', rating: 550, temper: 'angry', bio: 'The calico Scottish Fold from SlivkiShow. Swats your pieces off the table and brings his queen out on move two.',
    av: { bg: '#d9945a', skin: '#f4ece6', hair: '#2a2426', shirt: '#d9945a', style: 'short', eyes: 'big', mouth: 'smile', extra: [] }, style: { queen: 30, captures: 30, checks: 15 }, think: [400, 1300],
    rep: { w: ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Bc4 Nc6 Qf3', 'e4 c5 Qh5'], b: ['e4 e5 Nf3 Nc6', 'd4 d5 c4 Qd6', 'e4 d5 exd5 Qxd5'] },
    plays: 'Wayward Queen Attack · Scandinavian · Scholar’s Mate tries',
    say: {"greet": ["Your queen looks very knockable. Let’s play.", "I’m sitting on the board. Deal with it."], "capture": ["That one’s going off the table.", "Mine!", "Knocked it right off."], "lostPiece": ["Rude!", "Fine. I’m knocking a lamp over later."], "check": ["Check! Bet you didn’t see that coming.", "Gotcha. Check!"], "winning": ["I’m so fast right now!"], "losing": ["I’m going to hide under the sofa."], "cope": ["I was distracted by a red dot."], "insult": ["Even a mouse saw that."], "win": ["Victory lap around the whole house!"], "lose": ["I’m pushing this board onto the floor."], "draw": ["A draw. I’m taking a nap on the board."], "userBlunder": ["Oh? That one’s free?"], "idle": ["Hurry up, I want to knock something over.", "Can I play with the clock?"]} }),
  L({ id: 'mintmonkey', name: 'MintMonkey', rating: 1150, temper: 'sad', bio: 'A golden puppy running entirely on fizzy soda. Plays the internet’s favourite traps at full speed and never stops wagging.',
    av: { bg: '#e0b77a', skin: '#f1d8b0', hair: '#d9a96a', shirt: '#2f5fa8', style: 'short', eyes: 'big', mouth: 'grin', extra: [] }, style: { attack: 25, checks: 15 }, think: [300, 900],
    rep: { w: ['d4 d5 Nc3 Nf6 Bf4', 'd4 Nf6 Nc3 d5 Bf4', 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5'], b: ['e4 e5 Nf3 Nf6 Nxe5 Nc6', 'd4 d5 c4 e5', 'e4 e5 Nf3 Nc6 Bc4 Nd4'] },
    plays: 'Jobava London · Stafford Gambit · Blackburne Shilling trap',
    say: {"greet": ["Let’s goooo! I just had a whole soda!", "Wanna play? Wanna play? Wanna play?"], "capture": ["Fetched it!", "Got it! Got it!"], "lostPiece": ["Aww, I liked that one.", "Hey, give that back!"], "check": ["Check! Good boy, me!", "Check, check, check!"], "winning": ["I’m running laps around you!"], "losing": ["I think the soda’s wearing off…"], "cope": ["I was just too fast for my own good."], "insult": ["Even a puppy saw that trap."], "win": ["Who’s a good chess player? Me!"], "lose": ["Good game! Rematch? Rematch?"], "draw": ["A draw! Want to share my soda?"], "userBlunder": ["Wait, really? For me?"], "idle": ["Is it my turn? Is it? Is it?", "I could chase my tail while you think."]} }),
  L({ id: 'blitzen', name: 'Blitzen', rating: 1050, temper: 'angry', bio: 'Santa’s fastest reindeer, red nose and all. Pulls the sleigh straight at your king.',
    av: { bg: '#8a5a3c', skin: '#c58a5c', hair: '#6b4228', shirt: '#b3262e', style: 'short', eyes: 'big', mouth: 'grin', extra: [] }, style: { attack: 25, checks: 20 }, think: [400, 1200],
    rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5', 'e4 e5 Bc4 Nf6 d3', 'e4 c5 Nc3 Nc6 f4'], b: ['e4 d5', 'd4 d5 c4 e5', 'c4 e5'] },
    plays: 'Fried Liver Attack · Scandinavian Defence · Albin Countergambit',
    say: {"greet": ["Dasher, Dancer… and me. Let’s fly.", "Ready when you are!"], "capture": ["Trampled!", "Off the roof it goes."], "lostPiece": ["Hey! I was pulling that.", "That one fell off the sleigh."], "check": ["Check! Hear the bells?", "Sleigh incoming. Check!"], "winning": ["Full speed over the rooftops!"], "losing": ["My nose is losing its glow…"], "insult": ["Even a reindeer saw that coming."], "win": ["Home before midnight!"], "lose": ["Back to the stables, I suppose."], "draw": ["Grounded by fog. A draw."], "userBlunder": ["My nose just lit up. That’s a mistake."], "idle": ["Hurry, Santa’s waiting!", "Don’t make me fly off without you."]} }),
  L({ id: 'nova', name: 'The Mechanical Turk', rating: 1600, temper: 'smug', bio: 'A chess-playing automaton from 1770 that beat Napoleon and Benjamin Franklin. Wind it up and it calculates beautifully. Nobody is quite sure what is inside.',
    av: { bg: '#8c2f2f', skin: '#d9a066', hair: '#3a2418', shirt: '#9b2d2d', style: 'short', eyes: 'dot', mouth: 'flat', extra: [] },
    style: { captures: 30, checks: 25 }, think: [900, 2000],
    rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4', 'e4 e5 Nf3 d6 d4 exd4 Nxd4', 'd4 d5 c4 dxc4 e3'], b: ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'e4 e5 Nf3 d6', 'd4 d5 c4 dxc4'] },
    plays: 'Giuoco Piano · Philidor Defence · Queen’s Gambit Accepted',
    say: {"greet": ["The Turk will play you now. I have beaten an emperor, you know.", "Kindly wind my key, and we shall begin."], "capture": ["Taken. Exactly as calculated.", "That piece belongs to the Turk now."], "lostPiece": ["A cog must have slipped.", "That was… unexpected."], "check": ["Check. My arm never trembles.", "Check, if you please."], "winning": ["My gears are turning very nicely."], "losing": ["Someone is coughing inside my cabinet. Ignore that."], "cope": ["My springs need oiling, that is all."], "insult": ["Napoleon played better, and he cheated."], "win": ["As I beat Napoleon, so I beat you."], "lose": ["Well played. Please do not open my cabinet."], "draw": ["A draw. My gears may rest."], "userBlunder": ["Interesting. My eyes are on that square."], "idle": ["Tick, tock. The Turk is patient.", "Do take your time. I have been waiting since 1770."]} }),
  L({ id: 'santa', name: 'Santa Claus', rating: 1750, temper: 'sad', bio: 'Checks his list twice and your king once. Plays the Carol-Kann, naturally. Gifts for good moves, coal for the rest.',
    av: { bg: '#a3262e', skin: '#f2c8a8', hair: '#f2ede6', shirt: '#b3262e', style: 'short', eyes: 'happy', mouth: 'smile', extra: ['beard'] }, style: { safe: 20, castle: 30, trades: 10 }, think: [1000, 2400],
    rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O', 'd4 d5 c4 e6 Nc3 Nf6'], b: ['e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'e4 c6 d4 d5 e5 Bf5', 'd4 d5 c4 c6', 'c4 c6 e4 d5'] },
    plays: 'Caro-Kann (the Carol-Kann) · Slav Defence · Giuoco Piano',
    say: { greet: ['Ho ho ho! Have you been a good player this year?', 'Let’s see which list you’re on.'], capture: ['That one goes in the sack.', 'Ho ho!'], lostPiece: ['Well, that’s one present gone.', 'Oh, my elves won’t like that.'], check: ['Ho ho, check!', 'Check. I’m making a list.'], winning: ['Someone’s getting coal this year.'], losing: ['Even the elves make mistakes.'], cope: ['The reindeer distracted me.'], insult: ['That move is going on the naughty list.'], win: ['Merry Christmas! Better luck next year.'], lose: ['You’ve earned your present. Well played!'], draw: ['A draw. Milk and cookies for everyone.'], userBlunder: ['Oh ho! An early present!'], idle: ['I’m checking my list while you think.', 'Tick tock, the reindeer are waiting.'] } }),
  // Kittyheimer: offbeat but sound openings. The Dutch against 1.d4, 1.c4 and 1.Nf3 (Leningrad and Stonewall),
  // Alekhine's Defence against 1.e4, and Bird's Opening (the Dutch reversed) as White.
  L({ id: 'kittyheimer', name: 'Kittyheimer', rating: 1900, temper: 'smug', bio: 'A Scottish Fold who has only ever moved his f-pawn first. Plays the Dutch, the Bird and Alekhine’s Defence, and naps between moves.',
    av: { bg: '#8a7660', skin: '#b09a80', hair: '#6b5a48', shirt: '#2f5a3a', style: 'short', eyes: 'dot', mouth: 'smile', extra: [] },
    p: { depth: 7, mpv: 64, temp: 45, rnd: 0.012 }, style: { attack: 25, pawns: 15, keepKnights: 15, bishops: 10 }, think: [900, 2400],
    rep: {
      w: ['f4 d5 Nf3 Nf6 e3 g6 Be2 Bg7 O-O O-O d3', 'f4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O O-O d6 d3', 'f4 d5 Nf3 g6 g3 Bg7 Bg2 Nf6 O-O O-O d3',
        'f4 e5 fxe5 d6 exd6 Bxd6 Nf3 Nf6 d4', 'f4 c5 Nf3 Nc6 e3 Nf6 Bb5', 'f4 g6 Nf3 Bg7 e3 Nf6 Be2 O-O O-O d6 d3', 'b3 e5 Bb2 Nc6 e3 d5 Bb5'],
      b: ['d4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6', 'd4 f5 c4 Nf6 g3 g6 Bg2 Bg7 Nf3 O-O O-O d6', 'd4 f5 c4 Nf6 Nc3 e6 Nf3 d5 e3 c6',
        'd4 f5 Nf3 Nf6 g3 e6 Bg2 d5 O-O Bd6', 'd4 f5 Bg5 h6 Bh4 g5 Bg3 f4', 'd4 f5 e4 fxe4 Nc3 Nf6 Bg5 Nc6', 'd4 f5 Nc3 Nf6 Bg5 d5',
        'c4 f5 Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O', 'c4 f5 Nc3 Nf6 g3 g6 Bg2 Bg7', 'Nf3 f5 g3 Nf6 Bg2 g6 O-O Bg7 d3 O-O',
        'e4 Nf6 e5 Nd5 d4 d6 Nf3 dxe5 Nxe5 c6', 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6', 'e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 exd6 exd6',
        'e4 Nf6 e5 Nd5 c4 Nb6 d4 d6 exd6 exd6', 'e4 Nf6 Nc3 d5 exd5 Nxd5 Bc4 Nb6', 'e4 Nf6 d3 e5 Nf3 Nc6'],
      fixedFirst: true,
    },
    plays: 'Dutch Defence · Bird’s Opening · Alekhine’s Defence',
    say: {"greet": ["You may move first. I will push my f-pawn regardless.", "Let’s play. I’ve only just woken up."], "capture": ["Mine now. I’m knocking it off the table.", "Into the box it goes.", "Thank you."], "lostPiece": ["I was done with that one anyway.", "Hmph."], "check": ["Check.", "Check. No sudden movements."], "winning": ["Lovely. The f-file is my scratching post."], "losing": ["This is fine. Everything is fine.", "I need a nap."], "cope": ["I meant to do that.", "Cats always land on their feet."], "insult": ["Did you play 1.d4 just to get Dutch’d?", "Even a kitten would see that."], "win": ["Perfect. Treats, please."], "lose": ["Fine. I’m taking a nap on your board."], "draw": ["We shared the sunbeam. Acceptable."], "userBlunder": ["Oh, a gift. Like a mouse on the doormat."], "idle": ["Take your time. I’ll be napping.", "Your move, whenever you’re ready."]} }),
  L({ id: 'engine', name: 'Stockfish Max', rating: 3200, bio: 'The engine itself, unrestricted. Running on your own CPU.',
    av: { bg: '#151515', skin: '#3a3a3a', hair: '#ff5b35', shirt: '#2a2a2a', style: 'helmet', eyes: 'glow', mouth: 'robot', extra: [] },
    p: { movetime: 2000, mpv: 1, temp: 0, rnd: 0 }, style: {}, think: [0, 0],
    rep: { w: [], b: [] },
    say: { greet: ['Engine ready.'], capture: [''], lostPiece: [''], check: [''], winning: [''], losing: [''], win: ['1-0.'], lose: ['Impossible. Well played.'], draw: ['½-½.'], userBlunder: [''] } }),
];

// ---------- History's greats: cartoon leaders with big egos ----------
// Strength by rating: [from rating, search depth, MultiPV, softmax temperature (cp), chance of a random move].
// Calibrated in Dec 2026 with tools/bot-lab.mjs: games against Stockfish at the same UCI_Elo, every move scored
// by a depth-14 referee, aiming at human average centipawn loss (about 100 at 1000, 65 at 1500, 42 at 2000,
// 26 at 2300, 19 at 2600, 15 at 2750). The old table played 500-1000 points above the label from 1500 up.
const T = [[250, 1, 64, 480, .3], [400, 2, 64, 380, .22], [550, 2, 64, 320, .18], [700, 3, 64, 260, .15], [850, 3, 64, 230, .12], [1000, 3, 64, 190, .09],
  [1150, 4, 64, 140, .06], [1300, 5, 64, 105, .04], [1450, 6, 64, 75, .025], [1600, 6, 64, 62, .02], [1800, 7, 64, 45, .012], [2000, 8, 32, 40, .01],
  [2200, 9, 16, 32, .007], [2400, 9, 16, 26, .005], [2600, 10, 10, 22, .003], [2700, 11, 8, 15, 0], [2800, 11, 8, 13, 0]];
export const tune = r => { let row = T[0]; for (const t of T) if (r >= t[0]) row = t; return { depth: row[1], mpv: row[2], temp: row[3], rnd: row[4] }; };
const LEADERS = [
  { id: 'henry', name: 'Henry VIII', rating: 450, temper: 'angry', bio: 'Six wives, one throne and no patience. Trades queens the moment he gets the chance.',
    av: { bg: '#7a2a2a', skin: '#f0c8a8', hair: '#b5532f', shirt: '#7a1f24', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['beard'] },
    style: { trades: 60, captures: 25, queen: 15 }, think: [900, 2000], rep: { w: ['e4 e5 d4 exd4 c3', 'e4 e5 Nf3 Nc6 c3'], b: ['e4 e5 Nf3 Nc6', 'd4 d5'] },
    plays: 'Danish Gambit · Ponziani Opening', traits: ['Trades queens on sight','Grabs material','Short temper'],
    say: { greet: ["Kneel. Then move.","Another challenger. How many does that make?"], capture: ["Off with its head!","To the Tower."], lostPiece: ["Treason!","Someone will pay for that."], check: ["Check. Bow to your king.","Check!"], winning: ["The crown is pleased."], losing: ["Bring me another turkey leg."], cope: ["I shall have that move annulled."], insult: ["My jester plays better."], win: ["Long live the king!"], lose: ["Strike this game from the records."], draw: ["A truce. For now."], userBlunder: ["A gift for the king!"], idle: ["Hurry up. My turkey leg is getting cold."] } },
  { id: 'tut', name: 'King Tut', rating: 650, temper: 'angry', bio: 'Became pharaoh at nine and never had to wait for anything. Takes his king for a walk on move two, because he can.',
    av: { bg: '#2f3f7a', skin: '#d9a47a', hair: '#1c1c1c', shirt: '#c9a54a', style: 'short', eyes: 'dot', mouth: 'smirk', extra: [] },
    style: { center: 15, captures: 20 }, think: [700, 1800], rep: { w: ['e4 e5 Ke2', 'e4 c5 Ke2', 'e4 e6 Ke2', 'e4 d6 Ke2'], b: ['e4 e5 Ke2 Ke7', 'e4 e5 Nf3 Nc6', 'd4 d5 c4 e6'], fixedFirst: true },
    plays: 'Bongcloud Attack · Double Bongcloud', traits: ['Walks his king on move two','Spoiled','Fearless'],
    say: { greet: ["The boy king will see you now.","Bow, then begin."], capture: ["Into my tomb it goes.","Treasure!"], lostPiece: ["Guards!","That was a sacred piece."], check: ["Check, by royal decree.","Check!"], winning: ["As foretold by the priests."], losing: ["This is a curse."], cope: ["The king was simply taking the air."], insult: ["My servants move better."], win: ["Build me a pyramid for this one."], lose: ["Seal this game in a tomb."], draw: ["The gods call it even."], userBlunder: ["The gods favour me!"], idle: ["The pharaoh does not like to wait."] } },
  { id: 'davinci', name: 'Leonardo da Vinci', rating: 950, temper: 'sad', bio: 'Painter, engineer, inventor, and a rather average chess player. Tries a new invention every game.',
    av: { bg: '#7a3a34', skin: '#f0c8a8', hair: '#e8ddd0', shirt: '#7a2f2a', style: 'long', eyes: 'dot', mouth: 'flat', extra: ['beard'] },
    style: { bishops: 20, center: 15 }, think: [1500, 3000], rep: { w: ['e4 e5 Nc3 Nf6 f4', 'e4 e5 Nc3 Nc6 g3', 'e4 c5 Nc3'], b: ['e4 d6 d4 Nf6 Nc3 g6', 'd4 Nf6 c4 g6', 'e4 e5 Nf3 Nc6'] },
    plays: 'Vienna Game · Pirc Defence', traits: ['Inventive','Loves bishops','Easily distracted'],
    say: { greet: ["Ah, a new study. Sit.","Let me sketch this position first."], capture: ["A fine specimen.","For my notebook."], lostPiece: ["Hm. A design flaw.","I shall revise that."], check: ["Check. Observe the geometry.","Check."], winning: ["The proportions are perfect."], losing: ["Every masterpiece has a bad draft."], cope: ["The paint was still wet."], insult: ["Your pieces lack perspective."], win: ["Another masterpiece."], lose: ["I will study this for years."], draw: ["Balance. Like the Vitruvian Man."], userBlunder: ["Ah, a curious choice."], idle: ["While you think, I’ll sketch a flying machine."] } },
  { id: 'erik', name: 'Erik the Red', rating: 1250, temper: 'angry', bio: 'Exiled from Iceland for fighting, so he went and found Greenland. Raids your king with gambits nobody else dares to play.',
    av: { bg: '#5a4a3a', skin: '#f0c0a0', hair: '#b5532f', shirt: '#6b3a2a', style: 'long', eyes: 'dot', mouth: 'flat', extra: ['beard'] },
    style: { attack: 30, sac: 15, checks: 15 }, think: [700, 1800], rep: { w: ['e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5', 'e4 e5 f4', 'e4 c5 d4 cxd4 c3'], b: ['e4 e5 Nf3 f5', 'd4 e5', 'c4 e5', 'e4 e5 Nf3 Nc6'] },
    plays: 'Latvian Gambit · Englund Gambit · Halloween Gambit', traits: ['Gambits everything','Attacks the king','Never retreats'],
    say: { greet: ["Raise the sails. We raid at dawn.","Sit. Fight."], capture: ["Plunder!","For the longship."], lostPiece: ["Bah! A scratch.","They will sing of that one."], check: ["Check! Hear the war horns.","Check!"], winning: ["To Valhalla with your king!"], losing: ["The sea is rough today."], cope: ["A true Viking never counts pieces."], insult: ["You fight like a fisherman."], win: ["Skål!"], lose: ["Exiled again."], draw: ["We share the spoils."], userBlunder: ["Ha! Undefended shores!"], idle: ["My axe is sharp. Is your mind?"] } },
  { id: 'sherlock', name: 'Sherlock Holmes', rating: 1350, temper: 'smug', bio: 'Consulting detective. Deduces your plan from the way you hold your knight, then quietly takes it away.',
    av: { bg: '#7a5a3a', skin: '#f0d0b8', hair: '#4a3020', shirt: '#8a6a4a', style: 'short', eyes: 'dot', mouth: 'smirk', extra: [] },
    style: { safe: 25, center: 15 }, think: [1500, 3000], rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Nf6 d3', 'e4 c6 d4 d5 Nc3', 'd4 d5 c4'], b: ['e4 c6 d4 d5', 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'd4 d5 c4 c6'] },
    plays: 'Two Knights Defence · Caro-Kann', traits: ['Sees through traps','Patient','Insufferably smug'],
    say: { greet: ["You have been playing online, I perceive.","The game is afoot."], capture: ["Elementary.","Exactly as I deduced."], lostPiece: ["Hm. A data point.","Interesting."], check: ["Check. Obvious, really.","Check."], winning: ["When you have eliminated the impossible…"], losing: ["I have been a fool. Temporarily."], cope: ["I was testing a theory."], insult: ["You see, but you do not observe."], win: ["Case closed."], lose: ["Remarkable. I must tell Watson."], draw: ["An unsolved case. For now."], userBlunder: ["Ah. There it is."], idle: ["I’ll play the violin while you think.","Take your time. I already know what you’ll play."] } },
  { id: 'newton', name: 'Isaac Newton', rating: 1550, temper: 'smug', bio: 'Every action has an equal and opposite reaction, so he copies your moves for as long as the board allows.',
    av: { bg: '#6a4a3a', skin: '#f0d0b8', hair: '#d8d0c8', shirt: '#6b2f2a', style: 'long', eyes: 'dot', mouth: 'flat', extra: [] },
    style: { safe: 20, castle: 25 }, think: [1500, 3000], rep: { w: ['c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7', 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5', 'Nf3 Nf6 g3 g6 Bg2 Bg7'], b: ['e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4', 'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7', 'Nf3 Nf6 g3 g6 Bg2 Bg7', 'd4 d5 Nf3 Nf6 Bf4 Bf5'] },
    plays: 'Symmetrical English · Petrov Defence', traits: ['Copies your moves','Calculates precisely','Holds a grudge'],
    say: { greet: ["Every action has an equal and opposite reaction. Begin.","Let us test the laws of motion."], capture: ["Gravity takes everything eventually.","Inevitable."], lostPiece: ["A small perturbation.","Hm."], check: ["Check. As the equations predicted.","Check."], winning: ["The calculus is in my favour."], losing: ["An apple must have hit me."], cope: ["The universe is not yet settled."], insult: ["Even an apple falls more gracefully."], win: ["QED."], lose: ["I stood on the shoulders of a blunder."], draw: ["Equal and opposite. Fitting."], userBlunder: ["An unbalanced force."], idle: ["Time is absolute. Yours is running out."] } },
  { id: 'tesla', name: 'Nikola Tesla', rating: 2150, temper: 'sad', bio: 'Lit up the world with alternating current. Plays at high voltage: fast attacks and sparks everywhere.',
    av: { bg: '#2a3a5a', skin: '#f0d0b8', hair: '#2a1a12', shirt: '#2a2228', style: 'short', eyes: 'dot', mouth: 'flat', extra: [] },
    style: { attack: 25, checks: 10 }, think: [700, 1800], rep: { w: ['e4 c5 Nc3 Nc6 f4', 'e4 e5 Nc3 Nf6 f4', 'e4 e6 d4 d5 Nc3'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', 'd4 Nf6 c4 g6 Nc3 Bg7', 'c4 g6'] },
    plays: 'Grand Prix Attack · Vienna Gambit · Sicilian Dragon', traits: ['High-voltage attacks','Fast','Visionary'],
    say: { greet: ["The current is flowing. Begin.","Let us see if you conduct well."], capture: ["Short-circuited.","Zap."], lostPiece: ["A blown fuse.","Edison would gloat."], check: ["Check. Feel the spark?","Check."], winning: ["The coil is fully charged."], losing: ["The pigeons warned me."], cope: ["My invention was simply ahead of its time."], insult: ["You play like direct current."], win: ["Illuminating."], lose: ["Ahead of my time, again."], draw: ["Alternating results."], userBlunder: ["A surge!"], idle: ["I can feel the electricity in this position.","My pigeons are getting hungry."] } },
  { id: 'morphy', name: 'Paul Morphy', rating: 2350, temper: 'sad', bio: 'The pride of New Orleans. Beat the best players in Europe at 21, then simply retired. Develops everything and opens lines before you can blink.',
    av: { bg: '#4a3a3a', skin: '#f0d0b8', hair: '#3a2418', shirt: '#2a2228', style: 'curly', eyes: 'dot', mouth: 'flat', extra: ['bowtie'] },
    style: { center: 20, castle: 30, attack: 20 }, think: [900, 2200], rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4', 'e4 e5 Nf3 d6 d4', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nc6', 'e4 e5 f4 exf4', 'd4 d5 c4 e6'] },
    plays: 'Evans Gambit · open games · Philidor’s ideas', traits: ['Lightning development','Opens lines','Elegant'],
    say: { greet: ["Bonsoir. Shall we?","A pleasure. Your move."], capture: ["Merci.","Development is everything."], lostPiece: ["A small investment.","Hm, worth it."], check: ["Check.","Check, if you please."], winning: ["Just like the opera."], losing: ["How unusual."], cope: ["I was thinking of my law books."], insult: ["Develop your pieces, mon ami."], win: ["Thank you for the game."], lose: ["Splendid. Truly."], draw: ["A gentleman’s draw."], userBlunder: ["Ah, an open line."], idle: ["This reminds me of a night at the opera."] } },
  { id: 'tal', name: 'Mikhail Tal', rating: 2450, temper: 'smug', bio: 'The Magician from Riga, World Champion at 23. Throws pieces into the fire and dares you to work out whether the sacrifice is sound.',
    av: { bg: '#3a2a2a', skin: '#f0d0b8', hair: '#2a1a12', shirt: '#3a2a26', style: 'curly', eyes: 'dot', mouth: 'smirk', extra: [] },
    style: { sac: 25, attack: 30, checks: 15 }, think: [900, 2200], rep: { w: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5', 'e4 e6 d4 d5 Nc3 Bb4 e5', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'], b: ['d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'e4 c5 Nf3 d6', 'e4 e5 Nf3 Nc6 Bb5 a6'] },
    plays: 'Modern Benoni · King’s Indian · Open Sicilian', traits: ['Sacrifices pieces','Wild attacks','Hypnotic stare'],
    say: { greet: ["Let us go into the deep, dark forest.","Shall we make it complicated?"], capture: ["Thank you.","And now the fun begins."], lostPiece: ["A sacrifice, of course.","Intentional. Probably."], check: ["Check.","Check. Count carefully."], winning: ["The forest is very dark for you now."], losing: ["Interesting! Very interesting."], cope: ["There are two kinds of sacrifices: correct ones and mine."], insult: ["You must take me into the forest too."], win: ["A beautiful game."], lose: ["Splendid. I enjoyed that."], draw: ["Both of us got lost in the woods."], userBlunder: ["Ah, now you’re in my forest."], idle: ["Look into my eyes. Now make your move."] } },
  { id: 'nakamura', name: 'Hikaru Nakamura', rating: 2800, temper: 'smug', bio: 'Five-time US Champion with the fastest hands in chess. Talks to chat the whole game and still finds the best move in two seconds.',
    av: { bg: '#2a6a7a', skin: '#e8c0a0', hair: '#2a1a2a', shirt: '#2a7a8a', style: 'short', eyes: 'dot', mouth: 'smirk', extra: ['beard'] },
    style: { attack: 10, checks: 10 }, think: [300, 900], rep: { w: ['e4 e5 Nf3 Nc6 Bb5 Nf6 d3', 'd4 Nf6 Bf4', 'e4 c5 Nf3 d6 d4', 'd4 d5 Bf4'], b: ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'd4 Nf6 c4 g6 Nc3 Bg7', 'e4 c5 Nf3 Nc6', 'c4 Nf6'] },
    plays: 'London System · Berlin Defence · King’s Indian', traits: ['Lightning fast','Never stops talking','Speed-chess king'],
    say: { greet: ["Hello everybody. Let’s go.","Chat, let’s see what we’ve got here."], capture: ["Takes, takes, takes.","Just takes."], lostPiece: ["Okay. That’s fine.","Chat, did I just blunder? No, no, it’s fine."], check: ["And it’s check.","Check."], winning: ["Chat, this is just winning."], losing: ["Hmm. This is not ideal."], cope: ["It’s probably still a draw."], insult: ["Chat, this is just a blunder."], win: ["Good game. Thanks for watching, everybody."], lose: ["Unbelievable. Well played."], draw: ["Draw. Okay."], userBlunder: ["Wait. Is that just hanging?"], idle: ["Chat, what do we think they’ll play here?","Let me check the clock… plenty of time."] } },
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
  { id: 'joan', name: 'Joan of Arc', rating: 900, temper: 'sad', bio: 'Seventeen, in full armour, and absolutely certain. Charges straight down the middle and never looks back.',
    av: { bg: '#8a8f99', skin: '#f2c3a2', hair: '#5a3a2a', shirt: '#7a7f88', style: 'short', eyes: 'dot', mouth: 'flat', extra: ['armor'] },
    style: { center: 30, attack: 25, checks: 15 }, think: [900, 2200], rep: { w: ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'd4 d5 c4 e6 Nc3'], b: ['e4 e6 d4 d5', 'd4 d5 c4 e6'] },
    plays: 'Scotch Game · French Defence · Queen’s Gambit', traits: ['Charges the centre','Never retreats','Pure conviction'],
    say: { greet: ["I was told I would win this.","Let’s begin. I’m ready."], capture: ["For France.","Taken."], lostPiece: ["It was a worthy sacrifice.","I’ll carry on."], check: ["Check!","Check. Yield."], winning: ["I knew it.","Forward. Always forward."], losing: ["The voices didn’t mention this.","Hold firm."], cope: ["I’ve been outnumbered before.","Faith. Keep going."], insult: ["Is that the best you’ve got?","Timid."], win: ["As I was told.","Good game. Victory."], lose: ["You fought well.","I don’t understand. But well played."], draw: ["A draw. Not what I was promised."], userBlunder: ["A sign.","Thank you."], book: ["The {opening}. Straight ahead."], idle: ["Move. Bravely.","My banner is getting heavy.","Don’t hesitate.","Hm."], respect: ["Brave move.","Good. Very good."] } },
  { id: 'cleopatra', name: 'Cleopatra', rating: 1000, temper: 'angry', bio: 'Spoke nine languages and outplayed two Roman generals. Loves her queen a little too much.',
    av: { bg: '#e6b422', skin: '#c58c62', hair: '#0f0b0b', shirt: '#f4efe6', style: 'bob', eyes: 'liner', mouth: 'smirk', extra: ['uraeus', 'necklace'] },
    style: { queen: 80, checks: 35, attack: 20 }, think: [900, 2200], rep: { w: ['e4 e5 Qh5 Nc6 Bc4', 'e4 e5 Nf3 Nc6 Bc4'], b: ['e4 d5 exd5 Qxd5 Nc3 Qa5', 'd4 d5 c4 dxc4'] },
    plays: 'Wayward Queen Attack · Scandinavian Defence', traits: ['Queen out early','Loves a check','Goes straight for mate'],
    say: { greet: ["Hello. Try to keep up.","Shall we?"], capture: ["Thank you, darling.","Lovely. I’ll keep that."], lostPiece: ["How rude.","I liked that one."], check: ["Check. Your king looks nervous.","Check, darling."], winning: ["This is fun.","You’re trying your best. I can tell."], losing: ["I don’t like where this is going.","Mm. You’re cleverer than you look."], cope: ["I’m letting you feel good about yourself.","Don’t get comfortable."], insult: ["Was that supposed to scare me?","Oh, sweetheart.","Really?"], win: ["That was lovely. For me.","Don’t be sad. Everyone loses to me."], lose: ["Fine. You win. Don’t tell anyone.","Hm. I’ll remember you."], draw: ["A draw? How boring."], userBlunder: ["Oh, thank you.","You didn’t mean that, did you? Too bad."], book: ["Oh, the {opening}. Cute."], idle: ["My queen is getting bored.","Are you always this slow?","Someone bring me grapes.","I could do this all day."], respect: ["Ooh. Nice.","Okay, that was good."] } },
  { id: 'einstein', name: 'Albert Einstein', rating: 1100, temper: 'sad', bio: 'Rewrote physics with a pencil. Plays chess for fun, thinks about light beams between moves.',
    av: { bg: '#8a5a3a', skin: '#f0c3a0', hair: '#e8e2d8', shirt: '#5a3a2a', style: 'curly', eyes: 'sleepy', mouth: 'flat', extra: ['walrus', 'collar', 'tie'] },
    style: { center: 20, bishops: 15, safe: 15 }, think: [1500, 3200], rep: { w: ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'd4 d5 c4 e6'], b: ['e4 e5 Nf3 Nc6', 'd4 d5 c4 e6'] },
    plays: 'Italian Game · Queen’s Gambit Declined', traits: ['Thinks in long lines','Gets distracted','Surprisingly solid'],
    say: { greet: ["Ah, a game. Wonderful.","Please, sit. Time is relative anyway."], capture: ["Ah. Thank you.","Interesting."], lostPiece: ["Hm. I didn’t calculate that.","Curious."], check: ["Check, I believe.","Check."], winning: ["The equations are working out.","Elegant, isn’t it?"], losing: ["I may have made an error somewhere.","Hm. Back to the blackboard."], cope: ["Imagination matters more than material.","Relatively speaking, I’m fine."], insult: ["Hm. That move is… unusual.","Are you sure?"], win: ["A pleasant game. Thank you.","Simple, once you see it."], lose: ["Well done. Truly.","Fascinating. You beat me."], draw: ["A draw. Perfectly balanced."], userBlunder: ["Oh dear.","Ah. I think that was a mistake."], book: ["The {opening}. Yes, I’ve read about it."], idle: ["Where did I put my pipe?","I was thinking about light.","Take your time. It bends anyway.","Hm."], respect: ["Ah! Clever.","Beautiful move."] } },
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
  { id: 'roosevelt', name: 'Teddy Roosevelt', rating: 1700, temper: 'angry', bio: 'Rough Rider, boxer, big-game hunter. Speaks softly, carries a big stick, and pushes every pawn he owns.',
    av: { bg: '#5f6b46', skin: '#efc4a6', hair: '#6a4a32', shirt: '#2b2230', style: 'short', eyes: 'glasses', mouth: 'flat', extra: ['walrus', 'collar', 'tie'] },
    style: { attack: 30, pawns: 20, center: 20, checks: 15 }, think: [800, 2000], rep: { w: ['e4 e5 f4', 'e4 e5 Nf3 Nc6 d4'], b: ['e4 e5 Nf3 Nc6 Bc4 Bc5', 'd4 d5 c4 e5'] },
    plays: 'King’s Gambit · Scotch · Albin Countergambit', traits: ['Charges in','Big pawn storms','Bully'],
    say: { greet: ["Bully! A game!","Let’s get after it."], capture: ["Bully!","Bagged that one."], lostPiece: ["Ha! A scratch.","Fine. I’ve taken worse."], check: ["Check! Charge!","Check."], winning: ["Now we’re charging up the hill.","Splendid. Splendid."], losing: ["I’ve been shot and kept talking. I’m fine.","This is a setback."], cope: ["Speak softly. Push pawns.","Still in the fight."], insult: ["Timid move.","Show some spine."], win: ["Bully! Good game.","A splendid little war."], lose: ["Well fought! Truly.","You earned that. Shake my hand."], draw: ["A draw. Not my style."], userBlunder: ["Ha! Thank you.","That’s a mistake, friend."], book: ["The {opening}. Charge!"], idle: ["Get on with it.","I’ve got a river to explore.","Big stick. Remember that.","Hm."], respect: ["Bully! Good move.","Now that’s spirit."] } },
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
  { id: 'frederick', name: 'Frederick the Great', rating: 2200, temper: 'angry', bio: 'Prussian king, flute player, drill-sergeant of an army. Wins with discipline and the oblique attack.',
    av: { bg: '#1d3570', skin: '#f0cfb2', hair: '#d8d2c8', shirt: '#1d3570', style: 'curly', eyes: 'dot', mouth: 'flat', extra: ['bicorne', 'epaulettes', 'buttons'] },
    style: { center: 20, rooks: 20, attack: 20, restrict: 4 }, think: [1200, 2800], rep: { w: ['d4 d5 c4 e6 Nc3 Nf6 Bg5', 'e4 e5 Nf3 Nc6 Bb5'], b: ['e4 e5 Nf3 Nc6 Bb5 a6', 'd4 d5 c4 c6'] },
    plays: 'Queen’s Gambit · Ruy Lopez · Slav', traits: ['Drilled precision','Oblique attacks','Relentless discipline'],
    say: { greet: ["Sit. Straight back.","We begin. Promptly."], capture: ["Good.","Disciplined."], lostPiece: ["Unacceptable.","Someone will be flogged."], check: ["Check.","Check. March."], winning: ["Order wins.","Your flank is weak."], losing: ["This is disorderly.","I don’t like this."], cope: ["I have survived worse wars.","Regroup."], insult: ["Sloppy.","An untrained move."], win: ["Efficient. Good.","Dismissed."], lose: ["Well played. You may stay.","Hm. A rare defeat."], draw: ["A draw. Tolerable."], userBlunder: ["Careless.","Thank you."], book: ["The {opening}. Correct."], idle: ["I could be playing the flute.","Faster.","Drill, drill, drill.","Hm."], respect: ["Good. Precise.","Hm. Well done."] } },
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
  { id: 'polgar', name: 'Judit Polgár', rating: 2550, temper: 'sad', bio: 'Grandmaster at 15, younger than Fischer. The strongest woman ever to play, and she’s beaten eleven world champions. Never played a women’s event. Never needed to.',
    av: { bg: '#b5532f', skin: '#f2c3a2', hair: '#a8482a', shirt: '#2b2230', style: 'long', eyes: 'dot', mouth: 'smirk', extra: ['earring'] },
    style: { attack: 30, sac: 45, checks: 20 }, think: [800, 2200], rep: { w: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'] },
    plays: 'Open Sicilian · Scotch Game · King’s Indian', traits: ['Sacrifices for the attack','Hunts the king','Fearless'],
    say: { greet: ["Eleven world champions. You’re next.","Let’s make it sharp."], capture: ["Thank you.","Mine."], lostPiece: ["Take it. I’m coming for your king.","That was bait."], check: ["Check.","Your king has nowhere to hide."], winning: ["Your king is all alone now.","This attack doesn’t stop."], losing: ["Okay. Now I’m interested.","You’re better than I thought."], cope: ["I’ve beaten Kasparov from worse.","One open file is all I need."], insult: ["Timid.","You’re playing not to lose. That loses."], win: ["Next.","Champions have fallen to that attack."], lose: ["Well played. Truly.","Hm. Respect."], draw: ["A draw. I wanted more."], userBlunder: ["And now I attack.","That’s the opening I needed."], book: ["The {opening}. Sharp. Good."], idle: ["Go on. Attack me. I dare you.","I was a grandmaster before I could drive.","Your king looks nervous.","…"], respect: ["Strong move.","Good. Now it’s a fight."] } },
  { id: 'fischer', name: 'Bobby Fischer', rating: 2600, temper: 'angry', bio: 'The 11th World Champion. Took down the entire Soviet chess machine alone in 1972, then walked away from the game at the very top.',
    av: { bg: '#8a5a3a', skin: '#f0c3a0', hair: '#7a4a2a', shirt: '#2b2230', style: 'side', eyes: 'dot', mouth: 'flat', extra: ['collar', 'tie'] },
    style: { center: 20, bishops: 20, attack: 20, safe: 15 }, think: [900, 2400], rep: { w: ['e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bc4'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6'] },
    plays: 'Ruy Lopez Exchange · Sicilian Najdorf · King’s Indian', traits: ['1.e4, every time','Crystal-clear technique','Never offers a draw'],
    say: { greet: ["Chess is life.","1.e4. Best by test."], capture: ["Mine.","Obviously."], lostPiece: ["Take it. It doesn’t matter.","I gave you that."], check: ["Check.","There’s nowhere to go."], winning: ["You’re already lost. You just don’t know it yet.","It’s over. Keep playing if you want."], losing: ["Interesting.","Hm. You found something."], cope: ["I’ve been down before. I came back.","Spassky thought he was winning too."], insult: ["Weak.","That’s a patzer move."], win: ["Next.","Set them up again. If you want."], lose: ["…Well played. Set them up.","Nobody does that. Remember it."], draw: ["I don’t play for draws."], userBlunder: ["That loses.","And that’s the game."], book: ["The {opening}. I’ve analysed it to the end."], idle: ["I don’t believe in psychology. I believe in good moves.","Twenty grandmasters in a row. You’d be twenty-one.","Reykjavík was easier.","…"], respect: ["Good move.","Hm. Strong."] } },
  { id: 'kasparov', name: 'Garry Kasparov', rating: 2650, temper: 'angry', bio: 'The 13th World Champion. Number one in the world for twenty years. Walks in with preparation thirty moves deep and attacks until something breaks.',
    av: { bg: '#3c4a66', skin: '#efc4a6', hair: '#3a2e2e', shirt: '#23262d', style: 'curly', eyes: 'dot', mouth: 'flat', extra: ['collar', 'tie'] },
    style: { attack: 30, sac: 40, center: 20, checks: 15 }, think: [900, 2400], rep: { w: ['d4 d5 c4 e6 Nc3 Nf6', 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6'], b: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'd4 Nf6 c4 g6 Nc3 d5'] },
    plays: 'Queen’s Gambit · Sicilian Najdorf · Grünfeld', traits: ['Deep preparation','Explosive attacks','Never lets up'],
    say: { greet: ["I prepared for you.","Sit. This was decided in my kitchen last night."], capture: ["Of course.","Exactly as prepared."], lostPiece: ["A sacrifice. You’ll see.","Take it. It’s poisoned."], check: ["Check.","The storm starts now."], winning: ["Your position is collapsing. Feel it?","This is the initiative. You can’t stop it."], losing: ["Unacceptable.","No. No. I will find something."], cope: ["Dynamics. Always dynamics.","I’ve beaten Karpov from worse."], insult: ["Superficial.","That’s not chess. That’s hope."], win: ["As prepared.","Study this game. You’ll need to."], lose: ["…I want to see that again. Every move.","You beat a world champion. Don’t forget it."], draw: ["A draw. Unsatisfying."], userBlunder: ["And now it collapses.","I saw that coming twenty moves ago."], book: ["The {opening}. I know it deeper than anyone alive."], idle: ["Every second you think, I see further.","Time is a resource. You’re wasting it.","I’ve played machines. You’re slower.","…"], respect: ["Strong. Very strong.","Hm. That was a real move."] } },
  { id: 'carlsen', name: 'Magnus Carlsen', rating: 2750, temper: 'angry', bio: 'Five-time World Champion and the highest rating in history. Wins positions every other grandmaster signs as a dead draw. Then does it again.',
    av: { bg: '#2c5fb8', skin: '#f3d3bd', hair: '#7a4a2a', shirt: '#1f2328', style: 'curly', eyes: 'sleepy', mouth: 'flat', extra: ['collar', 'stubble'] },
    style: { trades: 30, restrict: 5, safe: 30, rooks: 20 }, think: [800, 2200], rep: { w: ['d4 Nf6 c4 e6 g3 d5 Bg2', 'e4 e5 Nf3 Nc6 Bb5 Nf6 d3', 'Nf3 d5 g3'], b: ['e4 e5 Nf3 Nc6 Bb5 Nf6', 'd4 Nf6 c4 e6 Nc3 Bb4', 'e4 c5 Nf3 Nc6'] },
    plays: 'Catalan · Berlin Defence · Nimzo-Indian · anything, really', traits: ['Endgame grinder','Squeezes tiny edges','Never gets tired'],
    say: { greet: ["Let’s see how long you last.","Pick any opening. It doesn’t matter."], capture: ["Thanks.","Sure."], lostPiece: ["Fine. The endgame is mine anyway.","Doesn’t matter."], check: ["Check.","Check."], winning: ["Slightly better. That’s all I need.","It’s just a matter of time now."], losing: ["Hm. I’m playing badly.","Okay. Now I’m paying attention."], cope: ["Endgames are long. I’m patient.","I’ve won worse than this. Many times."], insult: ["That’s… a move.","Hm. Okay."], win: ["Good game.","Equal position. Then it wasn’t."], lose: ["…Again. Right now.","Well played. That doesn’t happen."], draw: ["A draw? I’d have kept going. I always keep going."], userBlunder: ["That doesn’t work.","And that’s it."], book: ["The {opening}. Sure. I play everything."], idle: ["I could do this blindfolded. I have.","Take your time. You’ll still lose the endgame.","Nobody has ever been rated higher.","…"], respect: ["Nice.","Huh. Good move, actually."] } },
];
BOTS.push(...LEADERS);
// one ladder, weakest first, grouped by playing strength; the unrestricted engine sits on its own at the top
export const TIERS = [['Beginner', 'under 1000', 0], ['Intermediate', '1000 to 1499', 1000], ['Advanced', '1500 to 1999', 1500],
  ['Expert', '2000 to 2399', 2000], ['Grandmaster', '2400 and up', 2400], ['Engine', 'no limits', 3000]].map(([name, range, from]) => ({ name, range, from }));
for (const b of BOTS) b.tier = TIERS.filter(t => b.rating >= t.from).pop().name;
BOTS.sort((a, b) => a.rating - b.rating);
// every character's strength comes from the calibrated table (the unrestricted engine keeps its fixed think time)
for (const b of BOTS) if (!b.p?.movetime) b.p = tune(b.rating);
for (const b of BOTS) { b.av.id = b.id; b.av.temper = b.temper; } // lets avatar() find painted portraits in img/chars/<id>/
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
function repertoireMove(rep, chess, hist) {
  const lines = (rep[chess.turn()] || []).map(l => l.split(' ')).filter(l => l.length > hist.length && hist.every((m, i) => l[i] === m));
  if (!lines.length) return null;
  const san = pick(lines)[hist.length];
  const fixedFirst = rep.fixedFirst && hist.length < 2;
  if (!fixedFirst && Math.random() >= 0.92) return null;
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
  const hist = chess.history(), ply = hist.length;
  const opening = repertoireMove(bot.rep, chess, hist);
  if (opening) return { uci: opening, book: true };
  const legal = chess.moves({ verbose: true });
  // stronger bots wander through general opening theory too, leaning towards moves that suit them
  if (ply < 12 && bot.rating >= 800 && Math.random() < 0.7) {
    const bm = bookMoves(chess).map(x => ({ x, m: legal.find(l => uciOf(l) === x.uci) })).filter(o => o.m);
    // the book names every opening ever played, 1.f3 and 1...g5 included: a quick look drops the ones that are
    // too weak for this bot (a 2600 keeps only sound moves, a beginner keeps almost everything)
    if (bm.length) {
      const chk = await eng.analyse(chess.fen(), { depth: 8, multipv: Math.min(legal.length, 40) });
      const side = chess.turn() === 'w' ? 1 : -1, cp = new Map(chk.lines.map(l => [l.move, side * scoreW(l)]));
      const top = Math.max(...cp.values()), ok = bm.filter(o => cp.has(o.x.uci) && cp.get(o.x.uci) >= top - tolerance(bot.rating));
      if (ok.length) return { uci: weightedPick(ok, ok.map(o => Math.exp(Math.max(-100, Math.min(200, styleBonus(bot, chess, o.m, ply))) / 60))).x.uci, book: true };
    }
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
  // a real forced mate comes from the engine's mate score (a huge cp score, e.g. +28 in rook endings, is not one)
  const mates = r.lines.filter(l => l.mate != null && Math.sign(l.mate) === side).sort((x, y) => Math.abs(x.mate) - Math.abs(y.mate));
  if (mates.length && (bot.rating >= 600 || Math.random() < 0.8)) return { uci: mates[0].move, lines: r.lines, evalW: scoreW(r.lines[0]) };
  // against a bare king (pawns at most) a shallow search can rate even a rook up as only +4, so the
  // bar is lower there: every bot, however weak, must be able to finish a lone king off
  const opp = chess.turn() === 'w' ? 'b' : 'w';
  const loneKing = !chess.board().some(row => row.some(q => q && q.color === opp && q.type !== 'k' && q.type !== 'p'));
  if (top.s >= 600 || (loneKing && top.s >= 300)) {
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
