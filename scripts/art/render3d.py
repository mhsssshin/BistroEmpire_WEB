"""Blender-side renderer for the 3D sprite set (D-009). Run by build_sprites.py:

    blender -b --factory-startup -P scripts/art/render3d.py -- job.json out_dir

The job lists renders; each one builds a small scene from CC0 Kenney models (art-src/kenney/), optionally adds staff
accessories (chef hat, apron), then renders one PNG per pose frame through a fixed orthographic 3/4 top-down camera with
a warm key light from the front-left, and writes meta.json with each frame's anchor (where the scene origin, the feet or
the centre, lands in the image). Deterministic: same job -> same pixels."""
import bmesh
import bpy
import json
import math
import os
import sys
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
JOB = json.load(open(ARGS[0], encoding='utf8'))
OUT = ARGS[1]
ROOT = JOB['root']
os.makedirs(OUT, exist_ok=True)


def scene_reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
    sc.eevee.taa_render_samples = 24
    sc.render.film_transparent = True
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.compression = 30
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.60, 0.60, 0.66, 1)
    bg.inputs[1].default_value = 0.62
    key = bpy.data.objects.new('key', bpy.data.lights.new('key', 'SUN'))
    key.data.energy = 4.6
    key.data.color = (1.0, 0.95, 0.88)
    key.data.angle = math.radians(35)
    key.rotation_euler = (math.radians(42), 0, math.radians(-38))   # from the front-left, above
    sc.collection.objects.link(key)
    rim = bpy.data.objects.new('rim', bpy.data.lights.new('rim', 'SUN'))
    rim.data.energy = 1.6
    rim.data.color = (0.85, 0.9, 1.0)
    rim.rotation_euler = (math.radians(-60), 0, math.radians(30))   # from behind-right: a cool edge
    sc.collection.objects.link(rim)
    return sc


def mat_flat(name, rgb, rough=0.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    return m


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def fix_materials(mats, tint=None, hsv=None):
    """Kenney GLBs leave the colormap's alpha unwired: wire it (hidden helper texels vanish) and optionally tint."""
    for m in mats:
        nt = m.node_tree
        tex = next((n for n in nt.nodes if n.type == 'TEX_IMAGE'), None)
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        bsdf.inputs['Roughness'].default_value = 0.65
        if not tex and tint:   # untextured pieces (furniture): tint the flat base colour
            c = bsdf.inputs['Base Color'].default_value
            t = srgb(tint)
            bsdf.inputs['Base Color'].default_value = (c[0] * t[0], c[1] * t[1], c[2] * t[2], 1)
        if tex:
            nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
            if tint:
                mix = nt.nodes.new('ShaderNodeMix')
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs[0].default_value = 1.0
                nt.links.new(tex.outputs['Color'], mix.inputs[6])
                mix.inputs[7].default_value = (*srgb(tint), 1)
                nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
            if hsv:   # (hue shift, saturation, value): recolours the palette, greys stay grey
                hn = nt.nodes.new('ShaderNodeHueSaturation')
                hn.inputs['Hue'].default_value = 0.5 + hsv[0]
                hn.inputs['Saturation'].default_value = hsv[1]
                hn.inputs['Value'].default_value = hsv[2]
                nt.links.new(tex.outputs['Color'], hn.inputs['Color'])
                nt.links.new(hn.outputs['Color'], bsdf.inputs['Base Color'])
        m.surface_render_method = 'DITHERED'


def import_part(sc, holder, p):
    before_o, before_m = set(bpy.data.objects), set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, p['file']))
    new = [o for o in bpy.data.objects if o not in before_o]
    hide = p.get('hide', [])
    for o in list(new):
        if o.name.startswith('Icosphere') or (o.type == 'MESH' and any(o.name.startswith(h) for h in hide)):
            new.remove(o)
            bpy.data.objects.remove(o)
    fix_materials([m for m in bpy.data.materials if m not in before_m], p.get('tint'), p.get('hsv'))
    if p.get('char'):
        for o in new:   # helper islands beyond the hands (hidden by the pack's own engine)
            if o.type == 'MESH' and o.name.startswith('body'):
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) > 0.385], context='VERTS')
                bm.to_mesh(o.data)
                bm.free()
    piv = bpy.data.objects.new('part', None)
    sc.collection.objects.link(piv)
    piv.parent = holder
    for o in new:
        if o.parent is None:
            o.parent = piv
    if p.get('center'):
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
        mn = Vector([min(q[i] for q in pts) for i in range(3)])
        mx = Vector([max(q[i] for q in pts) for i in range(3)])
        off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
        for o in new:
            if o.parent == piv:
                o.location -= off
    piv.location = p.get('loc', (0, 0, 0))
    piv.rotation_euler = [math.radians(a) for a in p.get('rot', (0, 0, 0))]
    s = p.get('scale', 1)
    piv.scale = (s, s, s) if isinstance(s, (int, float)) else s
    return new


def attach(obj, arm, bone):
    mw = obj.matrix_world.copy()
    obj.parent = arm
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    bpy.context.view_layer.update()
    obj.matrix_world = mw


def mesh_box(objs, word):
    ms = [o for o in objs if o.type == 'MESH' and word in o.name.lower()]
    pts = [o.matrix_world @ Vector(c) for o in ms for c in o.bound_box]
    return Vector([min(q[i] for q in pts) for i in range(3)]), Vector([max(q[i] for q in pts) for i in range(3)])


def bone_named(arm, word):
    return next(b.name for b in arm.data.bones if word in b.name.lower())


def head_top(objs):
    hm = next(o for o in objs if o.type == 'MESH' and 'head' in o.name.lower())
    pts = [hm.matrix_world @ Vector(c) for c in hm.bound_box]
    return (Vector(((min(q.x for q in pts) + max(q.x for q in pts)) / 2, (min(q.y for q in pts) + max(q.y for q in pts)) / 2,
                    max(q.z for q in pts))), max(q.x for q in pts) - min(q.x for q in pts))


def add_accessories(sc, objs, acc):
    arm = next((o for o in objs if o.type == 'ARMATURE'), None)
    if not arm or not acc:
        return
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    top, hw = head_top(objs)
    hb = bone_named(arm, 'head')
    tb = next((b.name for b in arm.data.bones if b.name.lower() in ('torso', 'chest', 'spine', 'body')), None) or bone_named(arm, 'spine')
    bmn, bmx = mesh_box(objs, 'body')
    for a in acc:
        kind = a['kind']
        col = srgb(a.get('color', '#ffffff'))
        if kind == 'chef-hat':
            tall = a.get('tall', 0.23) * hw   # in head widths
            bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=hw * 0.36, depth=tall,
                                                location=(top.x, top.y, top.z + tall / 2 - hw * 0.04))
            band = bpy.context.object
            band.data.materials.append(mat_flat('hat', col, 0.8))
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=hw * 0.46,
                                                 location=(top.x, top.y, top.z + tall + hw * 0.08))
            puff = bpy.context.object
            puff.scale = (1, 1, 0.62)
            puff.data.materials.append(mat_flat('hat', col, 0.8))
            bpy.ops.object.shade_smooth()
            for o in (band, puff):
                attach(o, arm, hb)
            if a.get('band'):
                bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=hw * 0.365, depth=hw * 0.05,
                                                    location=(top.x, top.y, top.z + hw * 0.03))
                b2 = bpy.context.object
                b2.data.materials.append(mat_flat('band', srgb(a['band']), 0.4))
                attach(b2, arm, 'head')
        elif kind == 'cap':   # blocky to match the heads: a flat box crown and a short brim
            bpy.ops.mesh.primitive_cube_add(size=1, location=(top.x, top.y + 0.005, top.z + 0.012))
            cap = bpy.context.object
            cap.scale = (hw * 0.98, hw * 0.98, 0.05)
            cap.data.materials.append(mat_flat('cap', col, 0.7))
            bpy.ops.mesh.primitive_cube_add(size=1, location=(top.x, top.y - hw * 0.6, top.z - 0.002))
            brim = bpy.context.object
            brim.scale = (hw * 0.8, hw * 0.3, 0.016)
            brim.data.materials.append(mat_flat('cap', tuple(c * 0.85 for c in col), 0.7))
            for o in (cap, brim):
                attach(o, arm, hb)
        elif kind == 'apron':
            bw, bh = bmx.x - bmn.x, bmx.z - bmn.z
            bd = bmx.y - bmn.y
            cy = (bmn.y + bmx.y) / 2
            # a waist apron wrapped round the body (a flat panel reads as a held card on these chibi bodies)
            bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=1, depth=bh * 0.5,
                                                location=(0, cy, bmn.z + bh * 0.25))
            ap = bpy.context.object
            ap.scale = (bw * 0.47, bd * 0.54, 1)
            bv = ap.modifiers.new('bv', 'BEVEL')
            bv.width = bh * 0.03
            bv.segments = 3
            ap.data.materials.append(mat_flat('apron', col, 0.75))
            bpy.ops.mesh.primitive_cube_add(size=1, location=(0, bmn.y - bd * 0.02, bmn.z + bh * 0.2))
            pk = bpy.context.object   # pocket stripe
            pk.scale = (bw * 0.4, bd * 0.08, bh * 0.1)
            pk.data.materials.append(mat_flat('pocket', tuple(min(1, c * 0.75) for c in col), 0.75))
            for o in (ap, pk):
                attach(o, arm, tb)
    arm.data.pose_position = 'POSE'


def set_action(objs, name):
    arm = next((o for o in objs if o.type == 'ARMATURE'), None)
    if not arm:
        return None
    act = next((x for x in bpy.data.actions if x.name == name or x.name.rsplit('_', 1)[0] == name), None)   # importer adds _<armature>
    if not act:
        raise SystemExit(f'no action {name}')
    arm.animation_data_create()
    arm.animation_data.action = act
    return act


def render_one(r, meta):
    sc = scene_reset()
    holder = bpy.data.objects.new('holder', None)
    sc.collection.objects.link(holder)
    objs = []
    for p in r['parts']:
        objs += import_part(sc, holder, p)
    for p in r.get('spheres', []):   # procedural balls (takoyaki)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=p['r'], location=p['loc'])
        o = bpy.context.object
        o.data.materials.append(mat_flat('ball', srgb(p['color']), 0.55))
        bpy.ops.object.shade_smooth()
        o.parent = holder
    add_accessories(sc, objs, r.get('acc'))
    holder.rotation_euler = (0, 0, math.radians(r.get('yaw', 0)))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = r['ortho']
    el = math.radians(r.get('el', 32))
    tz = r.get('target_z', 0.25)
    cam.location = (0, -10 * math.cos(el), tz + 10 * math.sin(el))
    cam.rotation_euler = (math.pi / 2 - el, 0, 0)
    res = r['res']
    sc.render.resolution_x = res[0]
    sc.render.resolution_y = res[1]
    bpy.context.view_layer.update()
    v = world_to_camera_view(sc, cam, Vector(r.get('anchor', (0, 0, 0))))
    anchor = (v.x * res[0], (1 - v.y) * res[1])
    for pose in r.get('poses', [{'tag': 'still', 'frames': 1}]):
        act = set_action(objs, pose['anim']) if pose.get('anim') else None
        n = pose['frames']
        for i in range(n):
            if act:
                a, b = act.frame_range
                t = pose.get('at', i / n)
                sc.frame_set(int(round(a + (b - a) * t)))
            name = f"{r['name']}.{pose['tag']}.{i}"
            sc.render.filepath = os.path.join(OUT, name + '.png')
            bpy.ops.render.render(write_still=True)
            meta[name] = {'anchor': anchor, 'k': r['k']}


meta = {}
for r in JOB['renders']:
    if JOB.get('only') and not any(r['name'].startswith(x) for x in JOB['only']):
        continue
    render_one(r, meta)
    print('RENDERED', r['name'], flush=True)
old = {}
mp = os.path.join(OUT, 'meta.json')
if os.path.exists(mp) and JOB.get('only'):
    old = json.load(open(mp, encoding='utf8'))
old.update(meta)
json.dump(old, open(mp, 'w', encoding='utf8'), indent=0)
