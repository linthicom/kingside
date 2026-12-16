# Kingside leader portraits: ChatGPT prompt pack

The app now loads real portraits from `img/chars/<id>/<mood>.png` when they exist, and falls back to the old SVG faces when they don't. Drop files in and reload. Nothing else needs changing.

## How to generate (one chat per character)

1. Start a **new ChatGPT chat** for each leader. Paste the **Style block**, then that leader's **Character block**, and ask for the `neutral` image.
2. Re-roll until the neutral is right. It becomes the reference for everything else.
3. In the **same chat**, send each **Mood prompt** one at a time (6 more images). Don't ask for a sheet or grid: single images keep the face and framing consistent.
4. Download each image as PNG and save it as:

```
img/chars/<id>/neutral.png
img/chars/<id>/happy.png
img/chars/<id>/smug.png
img/chars/<id>/worried.png
img/chars/<id>/angry.png
img/chars/<id>/shock.png
img/chars/<id>/sad.png
```

Only `neutral.png` is required. Any missing mood falls back to neutral.

Ids: `victoria`, `lincoln`, `cleopatra`, `caesar`, `genghis`, `suntzu`, `catherine`, `churchill`, `napoleon`, `bismarck`, `alexander`.

If ChatGPT gives you a solid background instead of a transparent one, reply: *"Same image, but with a fully transparent background, PNG."*

---

## Style block (paste first, every time)

```
I'm making a set of character portraits for a chess game where you play against caricatures of historical leaders. They gloat when winning and sulk when losing. I need one consistent, premium art style across every character and every expression.

STYLE
- Hand-painted digital caricature portrait at the level of a big-budget animated film's character concept art: confident painterly brushwork, visible but controlled strokes, crisp edges where it matters, soft edges elsewhere.
- Caricature proportions: head about 30% larger than realistic, exaggerated defining features (jaw, nose, brow, moustache, hair), but still clearly a real, recognisable, period-accurate person. Think classic editorial caricature painted with modern film lighting.
- Real material rendering: wool, velvet, fur, gold braid, polished metal, leather and skin all look like what they are, with believable texture and specular highlights.
- Lighting: warm key light from the upper left, a cool blue-grey rim light on the right edge of the silhouette, soft ambient occlusion. Slightly cinematic contrast.
- Colour: rich and warm, slightly desaturated in the shadows. It has to sit well on a dark walnut-brown interface with an orange (#ff5b35) and gold (#ffd25e) accent.
- Strong, readable silhouette, so it still reads at 64 pixels wide.

DO NOT
- No clip art, flat vector, emoji, sticker or mobile-game-ad look.
- No thick uniform black outlines, no cel-shaded flat fills, no glossy plastic 3D render, no chibi, no anime, no photorealism.
- No text, letters, logos, frames, borders, badges, watermarks or signatures.
- No background scenery: transparent background only.

FRAMING (identical for every image so the expressions can swap in place)
- Square 1024x1024 PNG, transparent background.
- Head-and-shoulders bust. The shoulders run off the bottom edge.
- The character is centred horizontally. The top of the head, including any hat or crown, sits about 6% below the top edge. The eyes sit about 40% down from the top.
- Body turned three-quarters toward the viewer's LEFT, face turned slightly left, eyes looking at the viewer. They sit to the right of a chessboard and should feel like they're looking across at their opponent.
- Same camera, lens, scale, lighting and pose in every image. Only the facial expression and small head/shoulder gestures change.

Reply "ready" and wait for the character description.
```

---

## Character blocks

Paste one of these after the Style block, then add: **"Make the NEUTRAL expression first: relaxed, mouth closed, a hint of the character's personality."**

### `victoria`: Queen Victoria (rated 600)
```
CHARACTER: Queen Victoria in her later widowhood years, around 1880s.
Look: short, round, stern; small mouth turned down at the corners, heavy-lidded eyes, double chin, dark hair parted dead centre and pulled back tightly. Black mourning dress of matte silk and crape, white lace widow's veil falling behind the head, a small diamond crown perched on top, pearl necklace and a jewelled brooch, the blue Garter sash across the chest.
Personality: famously "not amused". Imperious, prim, easily offended, hilariously above everything.
```

### `lincoln`: Abe Lincoln (rated 800)
```
CHARACTER: Abraham Lincoln, around 1863.
Look: very tall and gaunt, long angular face, deep-set kind eyes with heavy brows, prominent cheekbones and a mole on the right cheek, chin-strap beard with no moustache, untidy dark hair. Tall black stovepipe hat, black frock coat, white shirt with a stiff collar and a black bow tie, slightly rumpled.
Personality: folksy, honest, patient, dry humour. Melancholy when things go badly.
```

### `cleopatra`: Cleopatra (rated 1000)
```
CHARACTER: Cleopatra VII, Ptolemaic queen of Egypt.
Look: sharp intelligent features, strong nose, bold kohl-lined almond eyes with a winged liner, glossy black braided bob with a gold uraeus (rearing cobra) diadem on the brow, broad gold-and-lapis collar necklace (usekh), white pleated linen gown, gold arm cuffs at the edge of frame.
Personality: regal, seductive confidence, theatrical, vain about her queen, quick to fury.
```

### `caesar`: Julius Caesar (rated 1200)
```
CHARACTER: Julius Caesar around 48 BC.
Look: lean, sharp, hawkish face, prominent nose, thin lips, deep lines around the eyes, receding hair combed forward in a fringe, a gold laurel wreath on the head. Deep crimson general's cloak (paludamentum) pinned at the shoulder with a gold brooch over a white toga edge and a bronze cuirass collar.
Personality: arrogant conqueror, sarcastic, paranoid about betrayal (especially by bishops).
```

### `genghis`: Genghis Khan (rated 1400)
```
CHARACTER: Genghis Khan, Mongol Great Khan, early 1200s.
Look: weathered, broad face, high cheekbones, narrow piercing eyes, long thin drooping moustache and a long thin braided beard. Tall Mongol hat with a fur brim (sable) and a red top with a gold finial, heavy quilted deel coat in brown and rust silk with a wide fur collar, leather and lamellar details on the shoulders.
Personality: fearsome, blunt, hungry for conquest, loves his horses (knights).
```

### `suntzu`: Sun Tzu (rated 1600)
```
CHARACTER: Sun Tzu, Chinese general and strategist, around 500 BC.
Look: elderly, serene, lean face, long thin white-streaked moustache and a long wispy beard, hair in a topknot held by a simple bronze pin, calm half-closed eyes. Dark green and black layered Zhou-era robes with a wide sash, a bamboo-slip scroll tucked visibly into the robe.
Personality: unbearably calm, quotes his own book, passive-aggressively wise.
```

### `catherine`: Catherine the Great (rated 1800)
```
CHARACTER: Catherine the Great, Empress of Russia, around 1780.
Look: full, confident face, bright shrewd blue eyes, a strong chin, powdered white hair in a tall 18th-century updo. A small jewelled imperial crown, a lace ruff collar, an embroidered silver-and-blue court gown, the blue sash of the Order of St Andrew across the chest, diamond earrings.
Personality: imperious, sharp, amused by your weakness, always expanding.
```

### `churchill`: Winston Churchill (rated 1900)
```
CHARACTER: Winston Churchill around 1940.
Look: round, jowly bulldog face, pouty lower lip, heavy-lidded eyes, balding with wisps of pale ginger-grey hair. Black homburg hat, dark three-piece suit with a gold watch chain, white shirt and a navy polka-dot bow tie, a fat lit cigar in the corner of his mouth with a curl of smoke.
Personality: defiant, grumpy, witty, never surrenders, bulldog stubbornness.
```

### `napoleon`: Napoleon (rated 2100)
```
CHARACTER: Napoleon Bonaparte around 1805.
Look: intense dark eyes, strong brow, a straight nose, hair brushed forward in a short fringe, clean-shaven. The black bicorne hat worn sideways with a tricolour cockade, dark blue French general's coat with heavy gold epaulettes, red collar with gold embroidery, white waistcoat, one hand tucked inside the coat.
Personality: ambitious, prickly, extremely touchy about his height (which is average), dramatic.
```

### `bismarck`: Otto von Bismarck (rated 2300)
```
CHARACTER: Otto von Bismarck, the Iron Chancellor, around 1870.
Look: big, heavy, bald head, enormous bushy grey eyebrows, pale piercing eyes with heavy bags, a huge walrus moustache in grey-white. The black Prussian pickelhaube spiked helmet with a gold eagle plate and gold spike, dark blue cuirassier uniform tunic with a high collar, gold epaulettes and buttons, the Iron Cross at the throat.
Personality: cold, calculating, contemptuous, Realpolitik incarnate. Squeezes you slowly.
```

### `alexander`: Alexander the Great (rated 2500)
```
CHARACTER: Alexander the Great around 331 BC, aged about 25.
Look: young, handsome, heroic, strong jaw, clean-shaven, a wild leonine mane of wavy golden-brown hair with a gold diadem band, head tilted slightly upward as in his statues, intense eyes. A gilded bronze muscle cuirass with a lion-head motif, a deep red cloak pinned at the shoulder.
Personality: cocky, charismatic, undefeated and wants you to know it, theatrical.
```

---

## Expressions

**The full list (13 per leader), when each one shows in the game, per-leader cues and the prompt template are in [EXPRESSIONS.md](EXPRESSIONS.md).** The short version of the original 7 is kept below.

### Original mood prompts (send one at a time in the same chat)

Each one starts with the same line, which keeps it consistent:

```
Same character, same outfit, same framing, camera, lighting and transparent background as the neutral image. Change only the expression and a small head or shoulder gesture:
```

Then add one of these:

- **happy**: `HAPPY: a big, genuine, delighted grin showing teeth, eyes crinkled, cheeks lifted, head tilted back slightly as if laughing. They're winning and loving it.`
- **smug**: `SMUG: a smug, superior half-smile on one side of the mouth, eyes half-lidded, one eyebrow raised, chin lifted, looking down their nose at the viewer. Quietly gloating.`
- **worried**: `WORRIED: brows pinched up in the middle, eyes wide and darting, a tight uneasy grimace, a bead of sweat on the temple, shoulders slightly hunched. Things are going badly.`
- **angry**: `ANGRY: furious. Brows slammed down, nostrils flared, teeth bared or jaw clenched, face flushed red, a vein on the temple, leaning forward. They've just lost a big piece.`
- **shock**: `SHOCK: stunned disbelief. Eyes very wide, eyebrows shot up, mouth open in an O, head pulled back. They didn't see that move coming.`
- **sad**: `SAD: defeated and sulky. Brows tilted up, eyes glassy and looking down, lower lip pushed out, shoulders slumped, a single tear. They're losing and coping badly.`

Tune for character if you want: Victoria's "happy" can stay restrained (a tight satisfied smile); Churchill keeps the cigar in every mood (clenched hard when angry, drooping when sad); Sun Tzu's angry can be a cold glare rather than shouting.

---

## Checklist before saving

- The face is the same person across all 7 images, with the same hat, costume and jewellery.
- The head is in the same spot in every image. Flick between them: nothing should jump.
- The background is really transparent (check it on a dark background).
- It still reads at thumbnail size (64 px).
- No text or watermark anywhere.
