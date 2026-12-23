"""3D sprite set (D-009, D-010): renders CC0 models in Blender and packs them into one WebP atlas
(src/assets/sprites/sprites3d.webp) + frame table (src/ui/sprite3dFrames.ts).

    python scripts/art/build_sprites.py [--render-only name-prefix ...] [--pack-only]     (BLENDER=... optional)

Sources (all CC0, licences next to the models in art-src/): KayKit Adventurers + Restaurant Bits (Kay Lousberg),
Tiny Treats Charming Kitchen + Baked Goods (Isa Lousberg), Kenney Food Kit.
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
ROOT = os.path.join(REPO, 'art-src')
WORK = os.path.join(REPO, 'art-src', '.render')            # gitignored frame cache
OUT_IMG = os.path.join(REPO, 'src', 'assets', 'sprites', 'sprites3d.webp')
OUT_TS = os.path.join(REPO, 'src', 'ui', 'sprite3dFrames.ts')

KC = 'kaykit/adventurers/'
KR = 'kaykit/restaurant/'
TK = 'tinytreats/kitchen/'
TB = 'tinytreats/baked/'
FK = 'kenney/food-kit/'

# ---- characters (KayKit chibi adventurers with their armour, capes and weapons hidden) ----------------------------
CH_WORLD_PER_M = 58          # a 2.25 m KayKit character ~ 130 world px, same height as the previous set
CH_RES, CH_ORTHO = (224, 224), 3.0
GEAR = ['1H_', '2H_', 'Badge_', 'Rectangle_', 'Round_', 'Spike_', 'Barbarian_Round', 'Mug', 'Spellbook', 'Knife',
        'Throwable', 'Knight_Cape', 'Barbarian_Cape', 'Rogue_Cape']
HATS = ['Knight_Helmet', 'Mage_Hat', 'Barbarian_Hat']
CUSTOMERS = [   # (model, keep its hat/cape) - 8 looks from 5 models
    ('Rogue', ''), ('Knight', ''), ('Mage', 'Mage_Hat'), ('Barbarian', 'Barbarian_Hat'),
    ('Rogue_Hooded', ''), ('Mage', ''), ('Barbarian', ''), ('Knight', 'Knight_Helmet'),
]
WALK = {'anim': 'Walking_A', 'tag': 'walk', 'frames': 8}
IDLE = {'anim': 'Idle', 'tag': 'idle', 'frames': 1, 'at': 0.0}
SIT = {'anim': 'Sit_Chair_Idle', 'tag': 'sit', 'frames': 1, 'at': 0.0}
WORK_POSE = {'anim': 'Interact', 'tag': 'work', 'frames': 6}
STAFF = {
    'chef': ('Rogue', [{'kind': 'chef-hat'}, {'kind': 'apron', 'color': '#f6f3ec'}], [IDLE, WALK, WORK_POSE]),
    'runner': ('Mage', [{'kind': 'apron', 'color': '#e0482f'}], [IDLE, WALK]),
    'cashier': ('Knight', [{'kind': 'apron', 'color': '#2f7fe0'}], [IDLE, WALK, WORK_POSE]),
    'owner': ('Barbarian', [{'kind': 'chef-hat', 'tall': 0.4, 'band': '#e9b33b'}, {'kind': 'apron', 'color': '#d8412b'}],
              [IDLE, WALK]),
}


def char_render(name, model, acc, poses, keep=''):
    hide = GEAR + [h for h in HATS if h != keep] + ([] if keep == 'Mage_Cape' else ['Mage_Cape'])
    return {'name': name, 'parts': [{'file': KC + model + '.glb', 'hide': hide}], 'acc': acc, 'poses': poses,
            'yaw': 35, 'el': 32, 'ortho': CH_ORTHO, 'res': CH_RES, 'target_z': 1.1, 'anchor': (0, 0, 0),
            'k': CH_WORLD_PER_M / (CH_RES[0] / CH_ORTHO)}


# ---- dishes (~0.85 m across) ----------------------------------------------------------------------------------------
def P(f, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, tint=None):
    d = {'file': (f if '/' in f else FK + f + '.glb'), 'loc': loc, 'rot': rot, 'scale': scale}
    if tint:
        d['tint'] = tint
    return d


PL_R = P('plate-rectangle', scale=0.95)
PLATE = P(TK + 'plate.gltf', scale=1.15)
DINNER = P(KR + 'plate.gltf', scale=0.92)
DISHES = {
    'skewers': ([PLATE, P('skewer', (0, -0.08, 0.04), (0, 0, 12), 1.3), P('skewer', (0.02, 0.1, 0.06), (0, 0, 12), 1.3)], []),
    'tacos': ([P('taco', (-0.05, -0.1, 0), (0, 0, 8), 1.45), P('taco', (0.06, 0.12, 0), (0, 0, 8), 1.45)], []),
    'lemonade': ([P('soda-glass', scale=1.6), P('lemon-half', (0.27, -0.16, 0), scale=1.35)], []),
    'churros': ([P('fries-empty', scale=1.9)] + [P('loaf-baguette', (dx, 0.02, 0.28), (0, ry, 0), 0.26, '#e2a35c')
                                                  for dx, ry in ((-0.06, 70), (0.0, 88), (0.06, 108))], []),
    'smash-burger': ([P(KR + 'food_burger.gltf', scale=0.95)], []),
    'fries': ([P('fries', scale=1.95)], []),
    'milkshake': ([P('frappe', scale=1.6)], []),
    'apple-pie': ([P(TB + 'pie_apple.gltf', scale=0.74)], []),
    'ramen': ([P('bowl-broth', scale=1.45), P('chopstick', (0.05, 0.0, 0.44), (0, 0, 35), 1.7),
               P('chopstick', (0.1, 0.03, 0.44), (0, 0, 30), 1.7)], []),
    'dumplings': ([PLATE] + [P('dim-sum', (x, y, 0.07), scale=1.9) for x, y in
                             ((-0.17, -0.1), (0.13, -0.12), (-0.14, 0.14), (0.16, 0.13))], []),
    'takoyaki': ([PLATE], [{'r': 0.085, 'loc': (x, y, 0.16), 'color': '#c27a35'}
                           for x, y in ((-0.18, -0.1), (0.02, -0.14), (0.2, -0.04), (-0.12, 0.12), (0.1, 0.14))]),
    'matcha-boba': ([P('frappe', scale=1.6, tint='#b6e59a')], []),
    'salmon-nigiri': ([PL_R, P('sushi-salmon', (-0.12, 0, 0.07), (0, 0, 90), 2.5),
                       P('sushi-salmon', (0.14, 0, 0.07), (0, 0, 90), 2.5)], []),
    'tempura': ([PL_R, P('fish', (0, 0, 0.06), (0, 0, 90), 1.15, '#f2c36a')], []),
    'udon': ([P(KR + 'stew_bowl.gltf', (0, 0, -0.12), scale=1.1)], []),
    'mochi': ([PLATE], [{'r': 0.13, 'loc': loc, 'color': c} for loc, c in
                        (((-0.16, -0.06, 0.16), '#ffc9d6'), ((0.14, -0.08, 0.16), '#fbf3e6'),
                         ((0.0, 0.15, 0.16), '#c4e7a4'))]),
    'truffle-steak': ([P(KR + 'food_dinner.gltf', scale=0.86)], []),
    'lobster': ([DINNER, P('fish', (-0.04, 0, 0.08), (0, 0, 80), 1.1, '#ff7a55'),
                 P('lemon-half', (0.26, -0.2, 0.07), scale=1.1)], []),
    'vintage-mocktail': ([P('cocktail', scale=1.55)], []),
    'souffle': ([P(TB + 'muffin.gltf', scale=2.3)], []),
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


# ---- stations: Tiny Treats stove (hot) / countertop (cold), 2 m wide models scaled to one 64 px tile ----------------
ST_WORLD_PER_M = 150
ST_SCALE = 0.23
ST_Z = 0.36            # stretched upward so the oven door / drawers read from the 32° camera
ST_RES, ST_ORTHO = (176, 192), 0.7


def station_render(icon):
    parts, spheres = DISHES[icon]
    hot = icon in HOT
    base = [{'file': TK + ('stove.gltf' if hot else 'countertop_straight_A.gltf'), 'scale': (ST_SCALE, ST_SCALE, ST_Z)}]
    top = 1.0 * ST_Z
    ps, ss = [], []
    spots = [(0, -0.02, top)] if hot else [(-0.1, -0.02, top), (0.1, -0.04, top)]
    for off in spots:
        a, b = scaled(parts, spheres, 0.34 if hot else 0.27, off)
        ps += a
        ss += b
    return {'name': 'station-' + icon, 'parts': base + ps, 'spheres': ss, 'yaw': 0, 'el': 32, 'ortho': ST_ORTHO,
            'res': ST_RES, 'target_z': 0.2, 'anchor': (0, -0.75 * ST_SCALE, 0),
            'k': ST_WORLD_PER_M / (ST_RES[0] / ST_ORTHO)}


# ---- tables: KayKit round table + stools (or chairs at the bistro) ------------------------------------------------
TB_RES, TB_ORTHO, TB_WORLD_PER_M = (256, 192), 1.5, 80

TABLES = {   # venue: (seat model, table hsv, seat hsv) - hsv = (hue shift, saturation, value) on the orange palette
    'street-cart': ('chair_stool', None, (-0.035, 1.1, 0.9)),
    'corner-diner': ('chair_stool', (0, 0.12, 1.35), (-0.04, 1.2, 0.85)),
    'night-market': ('chair_stool', (0.0, 0.8, 0.38), (0.06, 1.2, 1.1)),
    'harbor-sushi': ('chair_stool', (0.03, 0.45, 1.15), (0.5, 0.9, 0.95)),
    'skyline-bistro': ('chair_A', (0, 0.05, 1.4), (0.55, 0.55, 0.5)),
}


def table_render(venue):
    seat, top, tint = TABLES[venue]
    tb = {'file': KR + 'table_round_A_small.gltf', 'scale': 0.56}
    if top:
        tb['hsv'] = top
    parts = [tb]
    for side in (-1, 1):
        sp = {'file': KR + seat + '.gltf', 'scale': 0.6 if seat == 'chair_stool' else 0.5,
              'loc': (side * 0.55, 0.02, 0), 'rot': (0, 0, -90 * side if seat == 'chair_A' else 0)}
        if tint:
            sp['hsv'] = tint
        parts.append(sp)
    return {'name': 'table-' + venue, 'parts': parts, 'yaw': 0, 'el': 32, 'ortho': TB_ORTHO, 'res': TB_RES,
            'target_z': 0.2, 'anchor': (0, 0, 0), 'k': TB_WORLD_PER_M / (TB_RES[0] / TB_ORTHO)}


def job():
    rs = [char_render('cu' + str(i), m, [], [IDLE, WALK, SIT], keep) for i, (m, keep) in enumerate(CUSTOMERS)]
    rs += [char_render(role, m, acc, poses) for role, (m, acc, poses) in STAFF.items()]
    rs += [dish_render(i) for i in DISHES]
    rs += [station_render(i) for i in DISHES]
    rs += [table_render(v) for v in TABLES]
    return {'root': ROOT, 'renders': rs}


def blender_path():
    b = os.environ.get('BLENDER') or os.path.join(REPO, 'art-src', '.tools', 'blender-4.2.23-windows-x64', 'blender.exe')
    if not os.path.exists(b):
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
    lines = ['// Generated by scripts/art/build_sprites.py (D-009): 3D-rendered sprites from CC0 models (KayKit, Tiny Treats, Kenney). Do not edit.',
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
