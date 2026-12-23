"""3D sprite set (D-009): renders CC0 Kenney models (art-src/kenney/) in Blender and packs them into one WebP atlas
(src/assets/sprites/sprites3d.webp) + frame table (src/ui/sprite3dFrames.ts).

    BLENDER=path/to/blender.exe python scripts/art/build_sprites.py [--render-only name-prefix ...] [--pack-only]

Characters face screen-right (the game mirrors them for facing left). Each frame records its anchor (feet for
characters, floor centre for tables and stations, the dish centre for dishes) and k = world px per source px."""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
ROOT = os.path.join(REPO, 'art-src', 'kenney')
WORK = os.path.join(REPO, 'art-src', '.render')            # gitignored frame cache
OUT_IMG = os.path.join(REPO, 'src', 'assets', 'sprites', 'sprites3d.webp')
OUT_TS = os.path.join(REPO, 'src', 'ui', 'sprite3dFrames.ts')

MC = 'mini-characters/character-'
FK = 'food-kit/'
FU = 'furniture-kit/'

# ---- characters -----------------------------------------------------------------------------------------------------
WORLD_PER_M = 150            # characters and counters share one scale: a 0.43 m counter = 64 world px (one tile)
CH_RES, CH_ORTHO = (224, 224), 1.0
CUSTOMERS = ['female-a', 'male-b', 'female-b', 'male-a', 'female-c', 'male-d', 'female-f', 'male-g']   # male-c is a police officer
WALK = {'anim': 'walk', 'tag': 'walk', 'frames': 8}
IDLE = {'anim': 'idle', 'tag': 'idle', 'frames': 1, 'at': 0.0}
SIT = {'anim': 'sit', 'tag': 'sit', 'frames': 1, 'at': 0.5}
WORK_POSE = {'anim': 'interact-right', 'tag': 'work', 'frames': 6}
STAFF = {
    'chef': ('female-e', [{'kind': 'chef-hat'}], [IDLE, WALK, WORK_POSE]),
    'runner': ('female-d', [{'kind': 'apron', 'color': '#e0482f'}], [IDLE, WALK]),
    'cashier': ('male-e', [{'kind': 'apron', 'color': '#2f7fe0'}],
                [IDLE, WALK, WORK_POSE]),
    'owner': ('male-f', [{'kind': 'chef-hat', 'tall': 0.12, 'band': '#e9b33b'}, {'kind': 'apron', 'color': '#d8412b'}],
              [IDLE, WALK]),
}


def char_render(name, model, acc, poses):
    return {'name': name, 'parts': [{'file': MC + model + '.glb', 'char': True}], 'acc': acc, 'poses': poses,
            'yaw': 35, 'el': 32, 'ortho': CH_ORTHO, 'res': CH_RES, 'target_z': 0.3, 'anchor': (0, 0, 0),
            'k': WORLD_PER_M / (CH_RES[0] / CH_ORTHO)}


# ---- dishes (composites of Food Kit pieces, ~0.85 m across) ---------------------------------------------------------
def P(f, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, tint=None):
    d = {'file': FK + f + '.glb', 'loc': loc, 'rot': rot, 'scale': scale}
    if tint:
        d['tint'] = tint
    return d


PL_R = P('plate-rectangle', scale=0.95)
DISHES = {
    'skewers': ([P('skewer', (0, -0.08, 0), (0, 0, 12), 1.35), P('skewer', (0.02, 0.1, 0.02), (0, 0, 12), 1.35)], []),
    'tacos': ([P('taco', (-0.05, -0.1, 0), (0, 0, 8), 1.45), P('taco', (0.06, 0.12, 0), (0, 0, 8), 1.45)], []),
    'lemonade': ([P('soda-glass', scale=1.6), P('lemon-half', (0.27, -0.16, 0), scale=1.35)], []),
    'churros': ([P('fries-empty', scale=1.9)] + [P('loaf-baguette', (dx, 0.02, 0.28), (0, ry, 0), 0.26, '#e2a35c')
                                                  for dx, ry in ((-0.06, 70), (0.0, 88), (0.06, 108))], []),
    'smash-burger': ([P('burger-cheese-double', scale=2.15)], []),
    'fries': ([P('fries', scale=1.95)], []),
    'milkshake': ([P('frappe', scale=1.6)], []),
    'apple-pie': ([P('pie', scale=0.88)], []),
    'ramen': ([P('bowl-broth', scale=1.45), P('chopstick', (0.05, 0.0, 0.44), (0, 0, 35), 1.7),
               P('chopstick', (0.1, 0.03, 0.44), (0, 0, 30), 1.7)], []),
    'dumplings': ([PL_R] + [P('dim-sum', (x, y, 0.07), scale=1.9) for x, y in
                            ((-0.17, -0.1), (0.13, -0.12), (-0.14, 0.14), (0.16, 0.13))], []),
    'takoyaki': ([PL_R], [{'r': 0.075, 'loc': (x, y, 0.15), 'color': '#b8702f'} for x in (-0.2, 0, 0.2) for y in (-0.1, 0.1)]),
    'matcha-boba': ([P('frappe', scale=1.6, tint='#b6e59a')], []),
    'salmon-nigiri': ([PL_R, P('sushi-salmon', (-0.12, 0, 0.07), (0, 0, 90), 2.5),
                       P('sushi-salmon', (0.14, 0, 0.07), (0, 0, 90), 2.5)], []),
    'tempura': ([PL_R, P('fish', (0, 0, 0.06), (0, 0, 90), 1.15, '#f2c36a')], []),
    'udon': ([P('bowl-soup', scale=1.45)], []),
    'mochi': ([P('plate', scale=0.9)], [{'r': 0.12, 'loc': loc, 'color': c} for loc, c in
                                         (((-0.16, -0.06, 0.15), '#ffc9d6'), ((0.14, -0.08, 0.15), '#fbf3e6'),
                                          ((0.0, 0.15, 0.15), '#c4e7a4'))]),
    'truffle-steak': ([P('plate-dinner', scale=0.9), P('meat-cooked', (0, 0, 0.06), scale=1.3)], []),
    'lobster': ([P('plate-dinner', scale=0.9), P('fish', (-0.04, 0, 0.06), (0, 0, 80), 1.1, '#ff7a55'),
                 P('lemon-half', (0.26, -0.2, 0.05), scale=1.1)], []),
    'vintage-mocktail': ([P('cocktail', scale=1.55)], []),
    'souffle': ([P('pudding', scale=3.0)], []),
}
HOT = {'skewers', 'tacos', 'churros', 'smash-burger', 'fries', 'ramen', 'dumplings', 'takoyaki', 'tempura', 'udon',
       'truffle-steak', 'lobster'}
DISH_RES, DISH_ORTHO, DISH_WORLD = (128, 128), 1.15, 34   # the dish's 0.9 m footprint ~ 34 world px at size 1


def dish_render(icon):
    parts, spheres = DISHES[icon]
    return {'name': 'dish-' + icon, 'parts': parts, 'spheres': spheres, 'yaw': 20, 'el': 42, 'ortho': DISH_ORTHO,
            'res': DISH_RES, 'target_z': 0.15, 'anchor': (0, 0, 0.12), 'k': DISH_WORLD / (0.9 * DISH_RES[0] / DISH_ORTHO)}


def scaled(parts, spheres, s, off):
    ps = [dict(p, loc=tuple(p['loc'][i] * s + off[i] for i in range(3)), scale=p['scale'] * s) for p in parts]
    ss = [dict(q, r=q['r'] * s, loc=tuple(q['loc'][i] * s + off[i] for i in range(3))) for q in spheres]
    return ps, ss


ST_RES, ST_ORTHO = (176, 192), 0.7


def station_render(icon):
    parts, spheres = DISHES[icon]
    hot = icon in HOT
    base = [{'file': FU + ('kitchenStove.glb' if hot else 'kitchenCabinet.glb'), 'center': True,
             'tint': '#b9b2ad' if hot else '#e2ad7c'}]
    ps, ss = [], []
    spots = [(0, 0.02, 0.45)] if hot else [(-0.1, 0.03, 0.45), (0.1, 0.0, 0.45)]
    for off in spots:
        a, b = scaled(parts, spheres, 0.34 if hot else 0.27, off)
        ps += a
        ss += b
    return {'name': 'station-' + icon, 'parts': base + ps, 'spheres': ss, 'yaw': 0, 'el': 32, 'ortho': ST_ORTHO,
            'res': ST_RES, 'target_z': 0.3, 'anchor': (0, -0.225, 0), 'k': WORLD_PER_M / (ST_RES[0] / ST_ORTHO)}


TB_RES, TB_ORTHO, TB_WORLD_PER_M = (256, 192), 1.5, 80


TABLES = {   # venue: (table model, top tint, stool tint)
    'street-cart': ('tableRound', '#a07c66', '#e0603f'),
    'corner-diner': ('tableRound', '#f4efe8', '#d8322b'),
    'night-market': ('tableRound', '#7a5c4c', '#f0b034'),
    'harbor-sushi': ('tableRound', '#b8a08e', '#4f8fbf'),
    'skyline-bistro': ('tableCloth', '#ffffff', '#2e2b33'),
}


def table_render(venue):
    model, top, stool = TABLES[venue]
    parts = [{'file': FU + model + '.glb', 'center': True, 'scale': 0.85 if model == 'tableRound' else 0.62,
              'tint': top},
             {'file': FU + 'stoolBar.glb', 'center': True, 'scale': 0.7, 'loc': (-0.5, 0.02, 0), 'tint': stool},
             {'file': FU + 'stoolBar.glb', 'center': True, 'scale': 0.7, 'loc': (0.5, 0.02, 0), 'tint': stool}]
    return {'name': 'table-' + venue, 'parts': parts, 'yaw': 0, 'el': 32, 'ortho': TB_ORTHO, 'res': TB_RES,
            'target_z': 0.2, 'anchor': (0, 0, 0), 'k': TB_WORLD_PER_M / (TB_RES[0] / TB_ORTHO)}


def job():
    rs = [char_render('cu' + str(i), m, [], [IDLE, WALK, SIT]) for i, m in enumerate(CUSTOMERS)]
    rs += [char_render(role, m, acc, poses) for role, (m, acc, poses) in STAFF.items()]
    rs += [dish_render(i) for i in DISHES]
    rs += [station_render(i) for i in DISHES]
    rs += [table_render(v) for v in TABLES]
    return {'root': ROOT, 'renders': rs}


def blender_path():
    b = os.environ.get('BLENDER')
    if not b or not os.path.exists(b):
        raise SystemExit('set BLENDER to blender.exe (Blender 4.2 LTS portable is enough)')
    return b


def render(only):
    j = job()
    if only:
        j['only'] = only
    os.makedirs(WORK, exist_ok=True)
    jp = os.path.join(WORK, 'job.json')
    json.dump(j, open(jp, 'w', encoding='utf8'))
    subprocess.run([blender_path(), '-b', '--factory-startup', '-P', os.path.join(HERE, 'render3d.py'), '--', jp, WORK],
                   check=True, stdout=subprocess.DEVNULL)


def pack():
    meta = json.load(open(os.path.join(WORK, 'meta.json'), encoding='utf8'))
    items = []
    for name in sorted(meta):
        im = np.asarray(Image.open(os.path.join(WORK, name + '.png')).convert('RGBA'))
        ys, xs = np.nonzero(im[:, :, 3] > 6)
        if len(xs) == 0:
            continue
        x0, x1, y0, y1 = max(0, xs.min() - 2), min(im.shape[1], xs.max() + 3), max(0, ys.min() - 2), min(im.shape[0], ys.max() + 3)
        ax, ay = meta[name]['anchor']
        items.append((name, im[y0:y1, x0:x1], ax - x0, ay - y0, meta[name]['k']))
    W, gap = 2048, 2
    x = y = shelf = 0
    places = {}
    for name, im, *_ in sorted(items, key=lambda t: -t[1].shape[0]):
        h, w = im.shape[:2]
        if x + w > W:
            x, y, shelf = 0, y + shelf + gap, 0
        places[name] = (x, y)
        x += w + gap
        shelf = max(shelf, h)
    atlas = np.zeros((y + shelf, W, 4), np.uint8)
    for name, im, *_ in items:
        px, py = places[name]
        atlas[py:py + im.shape[0], px:px + im.shape[1]] = im
    os.makedirs(os.path.dirname(OUT_IMG), exist_ok=True)
    Image.fromarray(atlas, 'RGBA').save(OUT_IMG, 'WEBP', quality=88, method=6)
    lines = ['// Generated by scripts/art/build_sprites.py (D-009): 3D-rendered sprites from CC0 Kenney models. Do not edit.',
             '/** [x, y, w, h, anchorX, anchorY, k] in atlas px; k = world px per atlas px. */',
             'export type Sprite3dFrame = readonly [number, number, number, number, number, number, number];',
             'export const SPRITE3D: Record<string, Sprite3dFrame> = {']
    for name, im, ax, ay, k in items:
        px, py = places[name]
        lines.append(f"  '{name}': [{px}, {py}, {im.shape[1]}, {im.shape[0]}, {ax:.1f}, {ay:.1f}, {k:.4f}],")
    lines.append('};')
    open(OUT_TS, 'w', encoding='utf8', newline='\n').write('\n'.join(lines) + '\n')
    print(f'sprites3d.webp {W}x{atlas.shape[0]} {os.path.getsize(OUT_IMG) // 1024} KB, {len(items)} frames')


if __name__ == '__main__':
    a = sys.argv[1:]
    if '--pack-only' not in a:
        render([x for x in a if not x.startswith('--')] if '--render-only' in a else None)
    pack()
