"""Dev preview: every prop on a neutral backdrop, labelled order left to right."""
import sys, time
from PIL import Image
import paint as P, props as R
out = sys.argv[1]
fns = [R.wall_bricks, R.window_warm, R.awning_stripes, R.counter_wood, R.cabinet, R.planter, R.picket, R.crate,
       R.menu_board, R.potted_plant, R.lamp_post, R.register]
ims = []
for f in fns:
    t = time.time(); im = P.to_pil(f()); ims.append(im); print(f.__name__, im.size, f'{time.time() - t:.1f}s')
W = 1400; x = y = rowh = 0; pos = []
for im in ims:
    if x + im.width > W: x, y, rowh = 0, y + rowh + 12, 0
    pos.append((x, y)); x += im.width + 12; rowh = max(rowh, im.height)
sheet = Image.new('RGBA', (W, y + rowh), (205, 160, 110, 255))
for im, p in zip(ims, pos): sheet.alpha_composite(im, p)
sheet.save(out)
