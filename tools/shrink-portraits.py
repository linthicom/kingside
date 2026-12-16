"""Shrink exported portraits in place for the web copy (never run on the source img/ folder).
Portraits are painted at 1024px but shown at 250px at most, so 512px covers 2x screens.
Usage: python tools/shrink-portraits.py <exported img/chars folder>"""
import sys
from pathlib import Path
from PIL import Image

SIZE = 512
root = Path(sys.argv[1]).resolve()
if root == (Path(__file__).resolve().parent.parent / 'img' / 'chars'):
    sys.exit('refusing to shrink the source portraits; pass the exported copy')
before = after = 0
for f in sorted(root.glob('*/*.png')):
    before += f.stat().st_size
    im = Image.open(f)
    im.load()
    if max(im.size) > SIZE:
        im = im.resize((SIZE, round(im.height * SIZE / im.width)), Image.LANCZOS)
    im.save(f, optimize=True)
    after += f.stat().st_size
print(f'portraits: {before / 1048576:.1f} MB -> {after / 1048576:.1f} MB')
