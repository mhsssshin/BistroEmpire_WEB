"""Dev preview: each floor tiled 2 x 2 (seams visible if any), side by side, at half size."""
import sys, numpy as np
from PIL import Image
import paint as P, floors as F
out = sys.argv[1]
ims = []
for name, fn in F.FLOORS.items():
    t = P.to_pil(fn())
    big = Image.new('RGBA', (t.width * 2, t.height * 2))
    for i in range(2):
        for j in range(2):
            big.paste(t, (i * t.width, j * t.height))
    ims.append(big.resize((t.width, t.height), Image.LANCZOS))
    print(name, 'ok')
sheet = Image.new('RGBA', (sum(i.width for i in ims) + 10 * len(ims), ims[0].height), (30, 30, 30, 255))
x = 0
for i in ims:
    sheet.paste(i, (x, 0)); x += i.width + 10
sheet.save(out)
