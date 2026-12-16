// What's new: a short, human changelog. The newest entry's id drives the "New" badge on the home page.
import { esc, store } from './util.js';

export const NEWS = [
  { id: '2026-12-16b', date: 'December 16, 2026', title: 'Kuki, MintMonkey and cleaner portraits',
    items: ['Kuki, the calico cat from SlivkiShow, joins at 550 and brings his queen out early.',
      'MintMonkey, a soda-powered puppy, joins at 1150 with the Jobava London and the Stafford Gambit.',
      'Nine of the newest portraits were redrawn in the simpler style of the originals.'] },
  { id: '2026-12-16a', date: 'December 16, 2026', title: 'Fourteen new characters',
    items: ['New faces: Henry VIII, King Tut, Leonardo da Vinci, Erik the Red, Sherlock Holmes, Isaac Newton, Nikola Tesla, Paul Morphy, Mikhail Tal and Hikaru Nakamura.',
      'For the holidays: Santa Claus (he plays the Carol-Kann) and his reindeer Blitzen. Kittyheimer’s little brother Melon has arrived too.',
      'NOVA-7 is now the Mechanical Turk, the 1770 chess automaton that beat Napoleon.',
      'Characters are now grouped by strength, from Beginner to Grandmaster, and sorted by rating. Characters without a portrait have retired.'] },
  { id: '2026-12-15d', date: 'December 15, 2026', title: 'Meet Kittyheimer',
    items: ['A new 1900 character: a Scottish Fold with a taste for offbeat but sound openings.',
      'He answers 1.d4, 1.c4 and 1.Nf3 with the Dutch, meets 1.e4 with Alekhine’s Defence, and opens with Bird’s 1.f4 as White.'] },
  { id: '2026-12-15c', date: 'December 15, 2026', title: 'Live events, profile pictures and fair play',
    items: ['Events: follow tournaments being played right now, with standings and every game one tap from a full review.',
      'Pick a profile picture: any character’s portrait, or a photo of your own (it stays on this device).',
      'Fair play: the analysis board stays locked while one of your Lichess games is in progress.'] },
  { id: '2026-12-15b', date: 'December 15, 2026', title: 'Characters that play like their rating',
    items: ['Every character was re-measured against Stockfish and now makes mistakes at the rate a real player of that rating does. The stronger ones were playing hundreds of points above their label.',
      'No more junk openings from grandmasters: Fischer opens 1.e4 nearly every game, and Kasparov sticks to the Najdorf and the Grünfeld.',
      'Yosie now plays like a real 800-rated player: the English as White, the Sicilian as Black.',
      'The home page has a carousel of every character: drag or swipe through them.',
      'Right-click while holding a piece to put it back.'] },
  { id: '2026-12-15a', date: 'December 15, 2026', title: 'A cleaner look, and faster reviews',
    items: ['Calmer colours, flatter cards and a faint chessboard behind every page.',
      'Game review shows every move’s verdict within a few seconds, then keeps refining to the depth you picked.',
      'In puzzles you can pick up a piece while the opponent’s move is still coming in.'] },
  { id: '2026-12-14', date: 'December 14, 2026', title: 'Better on phones',
    items: ['The page no longer jumps around when you move, and a flipped board stays flipped.',
      'Move sounds play instantly, every time.',
      'Kingside loads in under a second.'] },
  { id: '2026-12-10', date: 'Earlier in December', title: 'New characters',
    items: ['Nine new characters with painted portraits, from Queen Victoria to Magnus Carlsen.',
      'Characters finish off won endgames instead of shuffling.',
      'Player banners around the board show captured pieces and who’s ahead.'] },
];
export const unseenNews = () => store.get('seenNews', '') !== NEWS[0].id;

export function mount(el) {
  store.set('seenNews', NEWS[0].id);
  el.innerHTML = `<div class="news">
    <p class="eyebrow">Changelog</p><h1>What’s new</h1>
    ${NEWS.map(n => `<article class="card news-item"><div class="dim small">${esc(n.date)}</div><h2>${esc(n.title)}</h2>
      <ul>${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></article>`).join('')}
  </div>`;
}
