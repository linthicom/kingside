# Leader expressions: what to generate and when each shows

**13 images per leader**, all in the same chat as that leader's neutral image. If you already made the original 7, you only need the **6 new ones** marked ★.

Every file goes in `img/chars/<id>/` with exactly the filename below. Any missing image falls back to a close substitute (shown in the table), so you can add them in any order.

## The set

### Held moods (follow the game, can last many moves)

The game checks the leader's own engine eval after every move and switches between these. They stay until the position changes enough.

| File | When it shows | Look | Falls back to |
|---|---|---|---|
| `neutral.png` | Even game, start of game | Relaxed, mouth closed, personality showing | — |
| `smug.png` | Leader is ahead (about +2.5) | Superior half-smile, one brow up, chin lifted | neutral |
| `happy.png` | Leader is winning big (+7 or more) | Openly gloating, laughing, eyes crinkled | smug |
| `worried.png` | Leader is behind (about −2.5) | Brows pinched up, tight grimace, sweat bead | neutral |
| `angry.png` | Way behind (−7), **fiery leaders** | Red-faced fury, jaw clenched, vein on temple | worried |
| `sad.png` | Way behind (−7), **gloomy leaders** | Glassy eyes, pout, slumped shoulders | worried |

Fiery leaders use `angry`: Victoria, Cleopatra, Caesar, Genghis, Catherine, Churchill, Napoleon, Bismarck, Alexander.
Gloomy leaders use `sad`: Lincoln and Sun Tzu.
It's worth making both for everyone anyway: the end-of-game screen uses the other one as a backup.

### Flash reactions (show for about 1.5 seconds, then snap back to the held mood)

| File | When it shows | Look | Falls back to |
|---|---|---|---|
| `shock.png` | You take their **queen or rook**, or a big swing against them | Eyes huge, brows shot up, mouth in an O, head pulled back | worried |
| ★ `annoyed.png` | You take a **pawn, knight or bishop** | Irritated glare, lips pressed thin, nostrils flared. Mild, not furious | worried |
| ★ `triumph.png` | They **capture** something or **give check** | Sharp, delighted, predatory grin, leaning in, eyes glinting | smug |
| ★ `thinking.png` | While they're **calculating their move** (held until they move) | Eyes narrowed and looking down at the board, hand to chin or brow furrowed | neutral |

### End of game (stays on the result screen)

| File | When it shows | Look | Falls back to |
|---|---|---|---|
| ★ `victory.png` | They **beat you** | Full-blown victory: triumphant, arms or chin raised, the proudest version of them | happy |
| ★ `defeat.png` | **You beat them** | The sorest loser version of them: either a tantrum or a crushed sulk (see the cues) | angry or sad |
| ★ `draw.png` | Draw | Grudging, unimpressed: a shrug, rolled eyes, a "fine" face | neutral |

---

## The prompt to send ChatGPT (one image per message, same chat as the neutral)

```
Same character, same outfit, same framing, camera, scale, lighting and transparent background as the neutral image. Keep the head in exactly the same position in the frame. Change only the facial expression, plus at most a small head tilt, shoulder movement, or one hand gesture that stays inside the frame.

EXPRESSION: <paste the expression name and look from the table>
FOR THIS CHARACTER: <paste this leader's cue from the list below>

It has to read instantly at thumbnail size, so push the expression further than feels natural: this is caricature.
```

Example, Bismarck `triumph`:

```
Same character, same outfit, same framing, camera, scale, lighting and transparent background as the neutral image. Keep the head in exactly the same position in the frame. Change only the facial expression, plus at most a small head tilt, shoulder movement, or one hand gesture that stays inside the frame.

EXPRESSION: TRIUMPH. A sharp, delighted, predatory grin, leaning in, eyes glinting. He just took one of your pieces.
FOR THIS CHARACTER: a cold, thin smile under the walrus moustache, one huge eyebrow raised, eyes like a man signing a treaty you didn't read.

It has to read instantly at thumbnail size, so push the expression further than feels natural: this is caricature.
```

---

## Per-leader cues

Each leader's personality makes the same emotion look different. Paste the matching cue into the **FOR THIS CHARACTER** line.

### Queen Victoria (`victoria`): fiery. Never laughs openly, everything is prim disapproval.
- **neutral**: stern, mouth a flat line, utterly unamused
- **smug**: the faintest prim smile, eyebrows raised, looking down her nose
- **happy**: restrained satisfied smile, chin very high, eyes half-closed in superiority. No teeth.
- **worried**: lips pursed tight, eyes sliding sideways, a gloved hand to her pearls
- **angry**: scandalised fury, face blotchy red, crown slightly askew
- **sad**: stiff upper lip failing, single tear, still trying to look regal
- **shock**: mortally offended, mouth open, hand clutching her pearls
- **annoyed**: the full "we are not amused" glare, nostrils flared
- **triumph**: a haughty little sniff, eyes closed, chin up
- **thinking**: peering through a small gold lorgnette, frowning
- **victory**: serene and regal, a tiny gracious nod, as if accepting tribute
- **defeat**: turned half away, eyes shut, deeply offended, refusing to look at you
- **draw**: bored, heavy-lidded, utterly unimpressed

### Abe Lincoln (`lincoln`): gloomy. Kind, folksy, melancholy.
- **neutral**: calm, kind, a little tired around the eyes
- **smug**: a folksy, lopsided grin, one eye half-closed like he's about to tell a story
- **happy**: a big, warm, genuine laugh, head tipped back
- **worried**: brows knitted, rubbing his beard, lines deepened
- **angry**: rare stern anger, jaw set, brows down hard. Righteous, not wild.
- **sad**: deep, famous melancholy, eyes downcast, the weight of the world
- **shock**: hat tipping back, eyebrows up, mouth open in honest surprise
- **annoyed**: dry, disappointed look over the top of imaginary spectacles
- **triumph**: a sly, homespun "gotcha" grin, tapping his temple
- **thinking**: long fingers steepled under his chin, staring down at the board
- **victory**: modest, gentle smile, tipping his stovepipe hat
- **defeat**: gracious but crushed, hat held to his chest, sad smile
- **draw**: a shrug and a wry half-smile, "fair's fair"

### Cleopatra (`cleopatra`): fiery. Theatrical, vain, seductive.
- **neutral**: cool, regal, heavy-lidded, quietly dangerous
- **smug**: a slow, seductive smirk, one perfect brow arched
- **happy**: a delighted, throaty laugh, head thrown back, earrings swinging
- **worried**: kohl eyes wide, biting her lip, fingers at her collar
- **angry**: imperious fury, eyes blazing, teeth bared, the cobra diadem seeming to rear
- **sad**: dramatic tragic-queen sorrow, kohl tear streak
- **shock**: gasp, hand to her chest, eyes huge
- **annoyed**: an icy side-eye, lips pressed, "how dare you"
- **triumph**: a predatory, cat-like smile, eyes narrowed
- **thinking**: one finger tapping her lips, eyes narrowed in calculation
- **victory**: arms raised theatrically, basking, utterly radiant
- **defeat**: a furious, dramatic tantrum, turning away with a flick of her hair
- **draw**: an elegant, bored wave of the hand

### Julius Caesar (`caesar`): fiery. Arrogant, sarcastic, paranoid.
- **neutral**: hawkish, appraising, faint sneer
- **smug**: a sarcastic, arrogant smirk, laurel tilted
- **happy**: a booming conqueror's laugh, chin high
- **worried**: eyes darting suspiciously sideways, "who's behind me?"
- **angry**: veins bulging, shouting, finger pointing
- **sad**: brooding, betrayed, staring into the distance
- **shock**: "Et tu?!", betrayed disbelief, mouth open, hand to his chest
- **annoyed**: a tight-lipped glare, nostrils flared
- **triumph**: a fist raised, a conquering grin, "veni, vidi, vici"
- **thinking**: a hand on his chin, eyes narrowed, plotting
- **victory**: arms spread, an emperor accepting a triumph, laurel gleaming
- **defeat**: a stunned, betrayed, wounded look, clutching his toga
- **draw**: a dismissive flick of the wrist, sneering

### Genghis Khan (`genghis`): fiery. Blunt, ferocious, hungry.
- **neutral**: hard, weathered, measuring you like a city to burn
- **smug**: a slow, wolfish grin showing a few teeth
- **happy**: a huge roaring laugh, head back
- **worried**: brows drawn, gripping his moustache, eyes scanning the horizon
- **angry**: a full war-cry roar, mouth wide, teeth bared
- **sad**: grim, silent, staring at the ground, beard drooping
- **shock**: eyes wide, mouth open, leaning back in disbelief
- **annoyed**: a low growl, lip curled, nostrils wide
- **triumph**: a predatory grin, leaning forward, eyes gleaming
- **thinking**: eyes narrowed to slits, stroking his long braided beard
- **victory**: a fist raised high, roaring in triumph
- **defeat**: a smouldering, grudging glare, jaw clenched, promising revenge
- **draw**: a gruff grunt, a shrug, arms folded

### Sun Tzu (`suntzu`): gloomy. Serene, passive-aggressive, quietly wise.
- **neutral**: serene, half-closed eyes, a faint knowing smile
- **smug**: a tranquil, insufferable smile, eyes closed as if everything went to plan
- **happy**: a gentle, delighted chuckle, eyes creased shut
- **worried**: a single bead of sweat, still trying to look serene
- **angry**: a cold, piercing glare. Controlled, not shouting.
- **sad**: a wistful sigh, eyes downcast, beard drooping
- **shock**: eyes open wide for the first time, eyebrows up, a tiny "o" mouth
- **annoyed**: a pained, patient expression, like a teacher with a slow student
- **triumph**: a calm, knowing nod, one finger raised as if quoting his book
- **thinking**: deep meditation, eyes closed, fingers on his scroll
- **victory**: a serene bow of the head, hands folded
- **defeat**: a quiet, rueful smile, eyes closed, accepting the lesson
- **draw**: a balanced, peaceful smile, "harmony"

### Catherine the Great (`catherine`): fiery. Imperious, shrewd, amused by your weakness.
- **neutral**: shrewd, confident, faintly amused
- **smug**: a cat-that-got-the-cream smile, eyes half-lidded
- **happy**: a rich, delighted laugh, head tilted back
- **worried**: lips pressed, eyes calculating, fingers at her sash
- **angry**: imperial fury, eyes blazing, teeth bared, crown askew
- **sad**: a regal pout, eyes glistening, chin trembling
- **shock**: an affronted gasp, eyebrows sky-high, fan or hand raised
- **annoyed**: a withering, icy stare down her nose
- **triumph**: a sly, satisfied smile, a regal finger raised
- **thinking**: eyes narrowed, a finger tapping her chin, scheming
- **victory**: radiant, crown gleaming, accepting applause
- **defeat**: a furious glare, already plotting the rematch
- **draw**: a cool, diplomatic half-smile, "a treaty, for now"

### Winston Churchill (`churchill`): fiery. Bulldog, grumpy, witty. Keep the cigar in every image.
- **neutral**: bulldog scowl, cigar steady, smoke curling
- **smug**: a pleased, puffing grin, smoke ring rising
- **happy**: a big jowly chuckle, cigar raised like a baton
- **worried**: chewing the cigar hard, brows pulled down
- **angry**: red-faced bulldog bark, cigar clenched almost bitten through
- **sad**: cigar drooping and gone out, jowls sagging
- **shock**: the cigar falling out of his gaping mouth
- **annoyed**: a sour harrumph, cigar jutting upward
- **triumph**: the famous V-for-victory hand sign, cigar grin
- **thinking**: a thoughtful puff, eyes narrowed through the smoke
- **victory**: a double V sign, beaming, hat tipped back
- **defeat**: defiant even in loss, jaw jutted, "we shall never surrender"
- **draw**: a grumbling shrug, relighting his cigar

### Napoleon (`napoleon`): fiery. Prickly, dramatic, touchy about his height.
- **neutral**: intense, one hand tucked in his coat
- **smug**: a self-satisfied smirk, chin up, hand still in the coat
- **happy**: a gleeful, triumphant laugh, bicorne tilted
- **worried**: sweating, tugging his collar, glancing sideways
- **angry**: an apoplectic tantrum, face red, shouting, hat askew
- **sad**: a brooding exile, staring into the distance, coat collar up
- **shock**: an indignant gasp, eyebrows shot up, hat nearly falling off
- **annoyed**: a petulant scowl, arms crossed, pouting
- **triumph**: pointing forward like at the head of a charge, eyes blazing
- **thinking**: hand in coat, frowning down at an imaginary map
- **victory**: a heroic pose, chin raised, gazing into a glorious future
- **defeat**: a pouting, sulking tantrum, "this is NOT Waterloo"
- **draw**: an irritated Gallic shrug, lips pushed out

### Otto von Bismarck (`bismarck`): fiery. Cold, calculating, contemptuous.
- **neutral**: cold, heavy-lidded, contemptuous stare
- **smug**: a thin, cold smile under the walrus moustache, one huge eyebrow raised
- **happy**: a rare, rumbling, menacing laugh, moustache lifting
- **worried**: huge brows knotted, eyes narrowed, a muscle twitching in his jaw
- **angry**: iron fury, face reddening, moustache bristling, glare like a cannon
- **sad**: heavy, weary, eyes downcast, the weight of the empire
- **shock**: huge eyebrows shot up, eyes bulging, moustache parted
- **annoyed**: a cold, disdainful sneer, nostrils flared
- **triumph**: a cold, thin smile, eyes like a man signing a treaty you didn't read
- **thinking**: hand on his chin, brows lowered, calculating
- **victory**: a stiff, satisfied nod, chest out, "as planned"
- **defeat**: a seething, cold fury, glaring, jaw locked
- **draw**: an unimpressed grunt, a curt diplomatic nod

### Alexander the Great (`alexander`): fiery. Cocky, charismatic, theatrical.
- **neutral**: confident, heroic, gazing slightly upward
- **smug**: a cocky, dazzling grin, one brow raised
- **happy**: a jubilant laugh, golden hair tossed back
- **worried**: brows knitted, jaw tight, gripping his cloak
- **angry**: a battle roar, eyes blazing, teeth bared
- **sad**: weeping that there are no worlds left to conquer, dramatic tears
- **shock**: gaping in disbelief, "Bucephalus!"
- **annoyed**: an irritated, sulky glare, lips pushed out
- **triumph**: a fist raised, a dazzling grin, eyes alight
- **thinking**: chin up, eyes narrowed, plotting the next conquest
- **victory**: arms raised, golden and glorious, chest out, a conquering hero
- **defeat**: a stunned disbelief turning into a dramatic sulk
- **draw**: a cocky shrug, "we'll call it even, for now"

---

## Order to generate in

If you want the biggest payoff first, do them in this order for each leader:

1. `neutral`, `smug`, `worried`: these cover most of every game
2. `triumph`, `annoyed`, `shock`: the reactions you'll see most moves
3. `angry` or `sad` (whichever fits the temper), `happy`, `thinking`
4. `victory`, `defeat`, `draw`, then the other one of `angry`/`sad`
