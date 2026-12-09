"""Block Shooter asset build.
Usage: python3 -I build_assets.py <kenney-root> <3d-render-dir> <prev-assets-dir> <out-assets-dir> [<model renders> <dance renders> <skin renders>]
Writes atlas.png, dance.png (the dance frames), skin_<id>.png (one sheet per extra skin), frames.json, bg_lane.png, provenance.json and copies fonts and audio.
Every sprite comes from a CC0 Kenney pack (2D sprites, or 3D models rendered by render/drive.js); the only drawn art
is the sticker outline, contact shadows, the path strip of the lane and the crown carried over from the earlier build.
"""
import sys, os, json, math, shutil, subprocess
from PIL import Image, ImageDraw, ImageChops, ImageFilter
import numpy as np

KEN, R3D, PREV, OUTD = sys.argv[1:5]
M3D = sys.argv[5] if len(sys.argv) > 5 else os.path.join(os.path.dirname(R3D), 'models3d')   # renders of render/job_models.json
D3D = sys.argv[6] if len(sys.argv) > 6 else os.path.join(os.path.dirname(R3D), 'dance3d')     # renders of render/job_dance.json
os.makedirs(OUTD, exist_ok=True)
OUT = (53, 53, 65)
P2 = os.path.join(KEN, '2D assets')
NPP = os.path.join(P2, 'New Platformer Pack/Sprites')
ZOM = os.path.join(P2, 'Toon Characters/Zombie/PNG/Poses HD')
BGE = os.path.join(P2, 'Background Elements Remastered')
EXP = os.path.join(P2, 'Explosion Pack/PNG/Regular explosion')
prov = []

def rec(asset, source, pack, note=''):
    prov.append({'asset': asset, 'source': source.replace(KEN + '/', ''), 'pack': pack, 'licence': 'original' if pack == 'pipeline' else 'OFL-1.1' if pack in ('lilita-one', 'fredoka') else 'CC0-1.0', 'note': note})

def load(p):
    return Image.open(p).convert('RGBA')

def outline(im, px):
    """Sticker outline: round dilation of the alpha by px, filled with the outline colour, sprite on top."""
    pad = px + 2
    c = Image.new('RGBA', (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0)); c.paste(im, (pad, pad))
    a = c.split()[3]
    d = a.copy()
    n = max(12, int(px * 3))
    for i in range(n):
        ang = 2 * math.pi * i / n
        for r in (px, px * 0.55):
            d = ImageChops.lighter(d, ImageChops.offset(a, int(round(math.cos(ang) * r)), int(round(math.sin(ang) * r))))
    d = d.filter(ImageFilter.GaussianBlur(0.6))
    base = Image.new('RGBA', c.size, OUT + (0,)); base.putalpha(d)
    base.alpha_composite(c)
    return base, pad

def hsv(arr):
    r, g, b = [arr[..., i].astype(np.float32) / 255 for i in range(3)]
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0); gc = np.where(m, (mx - g) / np.where(m, d, 1), 0); bc = np.where(m, (mx - b) / np.where(m, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2 + rc - bc, 4 + gc - rc)); h = (h / 6) % 1.0; h = np.where(m, h, 0)
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    return h * 360, s, mx

def unhsv(h, s, v):
    h = (h % 360) / 60.0; i = np.floor(h).astype(int) % 6; f = h - np.floor(h)
    p = v * (1 - s); q = v * (1 - s * f); t = v * (1 - s * (1 - f))
    r = np.choose(i, [v, q, p, p, t, v]); g = np.choose(i, [t, v, v, q, p, p]); b = np.choose(i, [p, p, t, v, v, q])
    return np.stack([r, g, b], -1)

def recolour(im, rules):
    """rules: list of (hue_lo, hue_hi, s_min, fn(h,s,v)->(h,s,v)). Only pixels inside a hue band change."""
    a = np.asarray(im).copy(); h, s, v = hsv(a)
    for lo, hi, smin, fn in rules:
        m = (h >= lo) & (h <= hi) & (s >= smin)
        nh, ns, nv = fn(h, s, v)
        h = np.where(m, nh, h); s = np.where(m, np.clip(ns, 0, 1), s); v = np.where(m, np.clip(nv, 0, 1), v)
    rgb = unhsv(h, s, v)
    a[..., :3] = np.clip(rgb * 255 + 0.5, 0, 255).astype(np.uint8)
    return Image.fromarray(a, 'RGBA')

def hue_all(im, dh, sm=1.0, vm=1.0, sset=None):
    return recolour(im, [(0, 360, 0.12, lambda h, s, v: (h + dh, (s * sm) if sset is None else np.full_like(s, sset), v * vm))])

sprites = {}   # name -> (image, ax, ay)

def add(name, im, ax=None, ay=None):
    sprites[name] = (im, im.width / 2 if ax is None else ax, im.height / 2 if ay is None else ay)

def scaled(im, f):
    return im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)

# ---------- hero: 3D renders of Kenney Blocky Characters + Blaster Kit
meta = json.load(open(os.path.join(R3D, 'meta.json')))
HS = 0.75
hero_ids = ['idle%d' % i for i in range(6)] + ['shoot%d' % i for i in range(4)] + ['cheer0', 'cheer1'] + ['die%d' % i for i in range(4)]
for hid in hero_ids:
    im = load(os.path.join(R3D, 'hero_%s.png' % hid)); m = meta['hero_' + hid]
    bb = im.getbbox(); cr = im.crop(bb)
    o, pad = outline(cr, 9)
    ax = (m['ground'][0] - bb[0] + pad) * HS; ay = (m['ground'][1] - bb[1] + pad) * HS
    add('hero_' + hid, scaled(o, HS), ax, ay)
    rec('hero_' + hid, '3D assets/Blocky Characters/Models/GLB format/character-b.glb + 3D assets/Blaster Kit/Models/GLB format/blaster-c.glb', 'Blocky Characters, Blaster Kit', 'rendered with three.js (render/drive.js), sticker outline added')
# dances for when he is not shooting: eight loops posed by hand (tools/make_dances.py -> render/job_dance.json), each with its
# own number of frames. They go on a sheet of their own (dance.png), which the game loads after everything else, and are
# stored smaller than the other shooter frames (DS against HS); frames.json carries the ratio, the frame counts and the speed.
dmeta = json.load(open(os.path.join(D3D, 'meta.json'))); HEADS = {}; DS = 0.5; SHEET2 = set()
djob = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'render', 'job_dance.json')))[0]
DANCE_N = djob['counts']; DANCE_FPS = djob['fps']
for hid in hero_ids: m = meta['hero_' + hid]; HEADS['hero_' + hid] = [round((m['head'][0] - m['ground'][0]) * HS, 1), round((m['head'][1] - m['ground'][1]) * HS, 1)]
for d, n in enumerate(DANCE_N):
    for i in range(n):
        hid = 'dance%d_%d' % (d, i); im = load(os.path.join(D3D, 'hero_%s.png' % hid)); m = dmeta['hero_' + hid]
        bb = im.getbbox(); cr = im.crop(bb); o, pad = outline(cr, 9)
        add('hero_' + hid, scaled(o, DS), (m['ground'][0] - bb[0] + pad) * DS, (m['ground'][1] - bb[1] + pad) * DS); SHEET2.add('hero_' + hid)
        HEADS['hero_' + hid] = [round((m['head'][0] - m['ground'][0]) * HS, 1), round((m['head'][1] - m['ground'][1]) * HS, 1)]
        rec('hero_' + hid, '3D assets/Blocky Characters/Models/GLB format/character-b.glb + 3D assets/Blaster Kit/Models/GLB format/blaster-c.glb', 'Blocky Characters, Blaster Kit', 'dance pose set by hand (tools/make_dances.py: key poses with eased frames between), arms split at the elbow and legs at the knee in render/page.html, rendered with three.js, sticker outline added')
# Skins: the same sixteen shooter frames and all the dance frames on other characters of the pack (render/skins.json and
# tools/make_skins.py; every character there has the same rig). Each skin gets one sheet of its own, skin_<id>.png, which the
# game loads only when that skin is worn; frames.json lists its frames under skins.<id>, with the same names as the standard
# ones. A small portrait of every skin, the standard one included, goes on the main sheet for the locker.
SKD = sys.argv[7] if len(sys.argv) > 7 else None; SKINS = {}; PS = 0.3
skin_list = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'render', 'skins.json'))) if SKD else []
def portrait(sid, im, m):
    bb = im.getbbox(); o, pad = outline(im.crop(bb), 9); add('skinpic_' + sid, scaled(o, PS), (m['ground'][0] - bb[0] + pad) * PS, (m['ground'][1] - bb[1] + pad) * PS)
portrait('classic', load(os.path.join(R3D, 'hero_idle0.png')), meta['hero_idle0'])
rec('skinpic_classic', '3D assets/Blocky Characters/Models/GLB format/character-b.glb + 3D assets/Blaster Kit/Models/GLB format/blaster-c.glb', 'Blocky Characters, Blaster Kit', 'the standing frame, small, for the locker')
for s_ in skin_list:
    sd = os.path.join(SKD, s_['id']); sm = json.load(open(os.path.join(sd, 'meta.json'))); sp = {}
    for hid, sc in [(h, HS) for h in hero_ids] + [('dance%d_%d' % (d, i), DS) for d, n in enumerate(DANCE_N) for i in range(n)]:
        im = load(os.path.join(sd, 'hero_%s.png' % hid)); m = sm['hero_' + hid]; bb = im.getbbox(); o, pad = outline(im.crop(bb), 9)
        sp['hero_' + hid] = (scaled(o, sc), (m['ground'][0] - bb[0] + pad) * sc, (m['ground'][1] - bb[1] + pad) * sc)
        if hid == 'idle0': portrait(s_['id'], im, m)
    SKINS[s_['id']] = sp
    src_ = '3D assets/Blocky Characters/Models/GLB format/%s.glb + 3D assets/Blaster Kit/Models/GLB format/blaster-c.glb' % s_['char']
    rec('skin_%s.png' % s_['id'], src_, 'Blocky Characters, Blaster Kit', 'skin: the shooter\'s %d frames and the %d dance frames rendered on another character of the pack with the same poses (tools/make_skins.py), sticker outline added' % (len(hero_ids), sum(DANCE_N)))
    rec('skinpic_' + s_['id'], src_, 'Blocky Characters, Blaster Kit', 'the standing frame, small, for the locker')
m0 = meta['hero_idle0']
HERO = {'muzzle': [round((m0['muzzle'][0] - m0['ground'][0]) * HS, 1), round((m0['muzzle'][1] - m0['ground'][1]) * HS, 1)], 'height': round(2.7 * 120 * HS, 1)}

def prop(name, src, target_w, ol, flip=False, pack='Blaster Kit'):
    im = load(os.path.join(R3D, src)); im = im.crop(im.getbbox())
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    im = scaled(im, target_w / im.width)
    if ol: im, _ = outline(im, ol)
    add(name, im)
    rec(name, '3D assets/Blaster Kit/Models/GLB format/' + src.split('_')[0], pack, 'rendered with three.js, sticker outline added')
prop('dart', 'dart_still.png', 84, 5)
prop('ic_dart', 'dart3q_still.png', 60, 6)
prop('ic_blaster', 'blaster_still.png', 150, 7, flip=True)
prop('ic_clip', 'clip_still.png', 84, 7)
prop('ic_grenade', 'grenade_still.png', 84, 7)
prop('ic_crate', 'crate_still.png', 150, 7)

# ---------- zombies: Kenney Toon Characters, clothing recoloured per type
def z_runner(im):
    return recolour(im, [(222, 262, 0.3, lambda h, s, v: (np.full_like(h, 356.0), s * 1.35, v * 1.08)),
                         (14, 38, 0.4, lambda h, s, v: (h, s * 0.1, np.minimum(1, v * 1.07)))])
def z_brute(im):
    return recolour(im, [(222, 262, 0.3, lambda h, s, v: (h, s * 0.22, v * 0.5)),
                         (14, 38, 0.4, lambda h, s, v: (h - 4, s * 0.95, v * 0.62))])
def z_boss(im):
    return recolour(im, [(222, 262, 0.3, lambda h, s, v: (np.full_like(h, 44.0), s * 1.5, np.minimum(1, v * 1.28))),
                         (14, 38, 0.4, lambda h, s, v: (np.full_like(h, 268.0), s * 0.9, v * 0.62))])
ZT = {'zw': (None, ['walk%d' % i for i in range(8)] + ['attack0', 'attack1', 'attack2', 'hit', 'fallDown', 'down', 'cheer0', 'cheer1']),
      'zr': (z_runner, ['run0', 'run1', 'run2', 'attack0', 'attack1', 'attack2', 'hit', 'fallDown', 'down']),
      'zb': (z_brute, ['walk%d' % i for i in range(8)] + ['attack0', 'attack1', 'attack2', 'hit', 'fallDown', 'down']),
      'zk': (z_boss, ['walk0', 'walk2', 'walk4', 'walk6', 'attack0', 'attack1', 'attack2', 'hit', 'fallDown', 'down'])}
foot = max(load(os.path.join(ZOM, 'character_zombie_walk%d.png' % i)).getbbox()[3] for i in range(8))
ZH = foot - min(load(os.path.join(ZOM, 'character_zombie_walk%d.png' % i)).getbbox()[1] for i in range(8))
for fam, (fn, poses) in ZT.items():
    for pz in poses:
        src = os.path.join(ZOM, 'character_zombie_%s.png' % pz); im = load(src)
        if fn: im = fn(im)
        bb = im.getbbox(); cr = im.crop(bb); o, pad = outline(cr, 6)
        add('%s_%s' % (fam, pz), o, 96 - bb[0] + pad, foot - bb[1] + pad)
        rec('%s_%s' % (fam, pz), src, 'Toon Characters', ('clothing recoloured; ' if fn else '') + 'sticker outline added')

# ---------- blocks and items: New Platformer Pack
T = os.path.join(NPP, 'Tiles/Double')
def tile(name, src, fn=None, size=96, note=''):
    im = load(os.path.join(T, src + '.png'))
    if fn: im = fn(im)
    bb = im.getbbox(); im = im.crop(bb)
    im = scaled(im, size / max(im.width, im.height)); add(name, im)
    rec(name, os.path.join(T, src + '.png'), 'New Platformer Pack', note)
tile('blk_blue', 'block_blue'); tile('blk_green', 'block_green'); tile('blk_red', 'block_red'); tile('blk_yellow', 'block_yellow')
tile('blk_purple', 'block_blue', lambda im: hue_all(im, 62, 0.95, 0.98), note='recoloured from block_blue')
tile('blk_orange', 'block_yellow', lambda im: hue_all(im, -19, 1.05, 0.99), note='recoloured from block_yellow')
tile('blk_pink', 'block_red', lambda im: hue_all(im, -28, 0.72, 1.06), note='recoloured from block_red')
tile('blk_white', 'block_yellow', lambda im: recolour(im, [(0, 360, 0.3, lambda h, s, v: (np.full_like(h, 228.0), s * 0.09, np.minimum(1, v * 1.0 + 0.0)))]), note='recoloured from block_yellow')
tile('blk_grey', 'block_blue', lambda im: recolour(im, [(0, 360, 0.3, lambda h, s, v: (np.full_like(h, 236.0), s * 0.2, v * 0.62))]), note='recoloured from block_blue')
for n, s, sz in [('ic_bomb', 'bomb', 96), ('ic_fire', 'fireball', 84), ('ic_frost', 'gem_blue', 84), ('ic_heart', 'heart', 84), ('ic_hud_heart', 'hud_heart', 84),
                 ('ic_coin', 'coin_gold', 84), ('ic_star', 'star', 84), ('ic_spring', 'spring', 96), ('ic_weight', 'weight', 96)]:
    tile(n, s, size=sz)
# small outlined star for hit sparks
tile('fx_star', 'star', size=40)
# crown carried over from the earlier build's atlas (drawn there)
pa = load(os.path.join(PREV, 'atlas.png')); add('crown', pa.crop((1530, 1296, 1650, 1380))); rec('crown', 'Claw Lab (gauntlet build) atlas', 'pipeline', 'drawn for the earlier build')
# explosion frames
for i in range(9):
    src = os.path.join(EXP, 'regularExplosion%02d.png' % i); im = load(src)
    c = Image.new('RGBA', (200, 200), (0, 0, 0, 0)); c.paste(im, ((200 - im.width) // 2, (200 - im.height) // 2), im)
    add('boom%d' % i, scaled(c, 0.8)); rec('boom%d' % i, src, 'Explosion Pack')

# ---------- super-power sprites
def find(pack, name):
    hits = [os.path.join(dp, f) for dp, _, fs in os.walk(os.path.join(P2, pack)) for f in fs if f == name + '.png']
    hits.sort(key=lambda q: (0 if any(k in q for k in ('Retina', 'Double', 'X2')) else 1, len(q)))
    return hits[0]
src = find('Space Shooter Extension', 'spaceMissiles_001'); im = load(src).transpose(Image.ROTATE_270); im = scaled(im.crop(im.getbbox()), 2.0)
im, _ = outline(im, 5); add('sp_missile', im); rec('sp_missile', src, 'Space Shooter Extension', 'turned to point right, enlarged, sticker outline added')
src = find('Space Shooter Extension', 'spaceMeteors_001'); im = load(src); im = scaled(im.crop(im.getbbox()), 110 / im.width)
im, _ = outline(im, 5); add('sp_meteor', im); rec('sp_meteor', src, 'Space Shooter Extension', 'sticker outline added')
tile('sp_rock', 'rock', size=128)
for n in ('bee_a', 'bee_b'):
    src = os.path.join(NPP, 'Enemies/Double', n + '.png'); im = load(src); im = im.crop(im.getbbox()); add('sp_' + n, scaled(im, 84 / im.width)); rec('sp_' + n, src, 'New Platformer Pack')

# ---------- blocky models made for this game (render/page.html MODELS, render/job_models.json), so the supers match the shooter
mmeta = json.load(open(os.path.join(M3D, 'meta.json')))
def model(prefix, src, ids, size, ol, by='h', anchor=None, pack='pipeline', source='render/page.html: boxes and prisms built in three.js', note='made for this game; rendered by render/drive.js, sticker outline added'):
    """Crop each frame, scale the whole set by one factor (the largest frame's height or width becomes size), add the outline.
    anchor 'ground': the projected model origin (feet, or the centre for models built on the origin); None: the middle of the sprite."""
    ims = [(i, load(os.path.join(M3D, '%s_%s.png' % (src, i)))) for i in ids]
    ref = max((im.crop(im.getbbox()).height if by == 'h' else im.crop(im.getbbox()).width) for _, im in ims); f = size / ref
    for n, (i, im) in enumerate(ims):
        bb = im.getbbox(); cr = scaled(im.crop(bb), f); o, pad = outline(cr, ol)
        name = prefix + (str(n) if len(ids) > 1 else '')
        if anchor == 'ground': g = mmeta['%s_%s' % (src, i)]['ground']; add(name, o, (g[0] - bb[0]) * f + pad, (g[1] - bb[1]) * f + pad)
        else: add(name, o)
        rec(name, source, pack, note)
F4 = ['0', '1', '2', '3']
model('yeti', 'yeti', F4, 300, 5, anchor='ground', pack='Blocky Characters', source='3D assets/Blocky Characters/Models/GLB format/character-b.glb',
      note='the character rig in plain white with a face, fangs, horns, fists and feet added in three.js (render/page.html); rendered by render/drive.js, sticker outline added')
model('sp_twister', 'twister', F4, 270, 5, anchor='ground')
model('sp_snow', 'snow', F4, 190, 5, anchor='ground')
model('sp_saucer', 'saucer', ['still'], 210, 5, by='w')
model('sp_hole', 'hole', ['still'], 200, 5, anchor='ground')
model('sp_magma', 'magma', ['still'], 230, 5)
model('ic_volcano', 'volcano', ['still'], 110, 6)
model('ic_bolt', 'bolt', ['still'], 120, 6)

# ---------- pack into the sheets: atlas.png, and dance.png for the dance frames (a seventh number, 1, marks those in frames.json)
AW = 2048; frames = {}
def pack(names, fname, sheet, src=None, table=None, indexed=None):
    src = sprites if src is None else src; table = frames if table is None else table; indexed = bool(sheet) if indexed is None else indexed
    items = sorted(((n, src[n]) for n in names), key=lambda kv: -kv[1][0].height)
    x = y = rowh = 0; place = []
    for name, (im, ax, ay) in items:
        if x + im.width + 2 > AW: x = 0; y += rowh + 2; rowh = 0
        place.append((im, x, y)); table[name] = [x, y, im.width, im.height, round(ax, 1), round(ay, 1)] + ([sheet] if sheet else [])
        x += im.width + 2; rowh = max(rowh, im.height)
    sh = Image.new('RGBA', (AW, y + rowh), (0, 0, 0, 0))
    for im, px, py in place: sh.paste(im, (px, py))
    if indexed: save_indexed(sh, os.path.join(OUTD, fname))
    else: sh.save(os.path.join(OUTD, fname), optimize=True)
    return sh
def save_indexed(sh, path, n_op=224, n_al=31):
    """256-colour PNG for a sheet of stickers: 224 colours picked from the solid pixels, and the outline colour at 31 levels
    of see-through for the soft outer edge. About a sixth of the bytes of the full-colour sheet."""
    a = np.asarray(sh); al = a[..., 3]; op = al == 255
    pix = a[..., :3][op]; side = int(math.ceil(math.sqrt(len(pix)))); pad = np.empty((side * side, 3), np.uint8); pad[:len(pix)] = pix; pad[len(pix):] = pix[0]
    pim = Image.fromarray(pad.reshape(side, side, 3), 'RGB').quantize(n_op, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    idx = np.asarray(Image.fromarray(np.ascontiguousarray(a[..., :3]), 'RGB').quantize(palette=pim, dither=Image.Dither.NONE)).copy()
    lv = np.clip(np.round(al.astype(float) / 255 * (n_al + 1)).astype(int), 0, n_al + 1)      # 0 = clear, n_al + 1 = solid
    part = ~op
    idx[part & (lv == 0)] = 255
    edge = part & (lv > 0); idx[edge] = n_op + np.minimum(lv[edge], n_al) - 1
    pal = (pim.getpalette()[:n_op * 3] + [0] * (n_op * 3))[:n_op * 3] + list(OUT) * (n_al + 1)
    tr = [255] * n_op + [round(255 * (i + 1) / (n_al + 1)) for i in range(n_al)] + [0]
    out = Image.fromarray(idx.astype(np.uint8), 'P'); out.putpalette(pal); out.save(path, transparency=bytes(tr), optimize=True)
atlas = pack([n for n in sprites if n not in SHEET2], 'atlas.png', 0)
dsheet = pack([n for n in sprites if n in SHEET2], 'dance.png', 1)
SKIN_FR = {}
for sid, sp in SKINS.items(): SKIN_FR[sid] = {}; pack(list(sp), 'skin_%s.png' % sid, 0, sp, SKIN_FR[sid], True)
json.dump({'frames': frames, 'hero': HERO, 'heads': HEADS, 'skins': SKIN_FR, 'danceN': DANCE_N, 'danceFps': DANCE_FPS, 'danceScale': round(HS / DS, 4), 'zombieH': ZH + 12}, open(os.path.join(OUTD, 'frames.json'), 'w'), separators=(',', ':'))
print('atlas', atlas.size, 'dance', dsheet.size, len(frames), 'frames; hero', HERO, 'zombieH', ZH)

# ---------- lane background, 800 x 640 (drawn bottom-anchored at half size)
BW, BH = 800, 640
HORIZON = 300            # top of the back lawn
PATH_TOP, PATH_BOT = 436, 616
bgsrc = load(os.path.join(BGE, 'Backgrounds/backgroundColorGrass.png'))
bg = Image.new('RGBA', (BW, BH), (207, 239, 252, 255))
sky = bgsrc.crop((0, 300, 1024, 640)).resize((BW, 266), Image.LANCZOS)   # sky and the pale cloud bank, without the pack's own trees' trunks line
bg.paste(sky, (0, HORIZON - 262))
lawn = bgsrc.getpixel((512, 900)); rim = bgsrc.getpixel((30, 640))
d = ImageDraw.Draw(bg)
d.rectangle((0, HORIZON, BW, BH), fill=lawn)
d.rectangle((0, HORIZON, BW, HORIZON + 7), fill=(60, 214, 138, 255))
R = os.path.join(BGE, 'PNG/Retina')
def put(name, cx, base, sc, shadow=True, flip=False):
    im = load(os.path.join(R, name + '.png'))
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    im = scaled(im, sc)
    if shadow:
        sh = Image.new('RGBA', bg.size, (0, 0, 0, 0)); w = im.width * 0.5
        ImageDraw.Draw(sh).ellipse((cx - w, base - w * 0.16, cx + w, base + w * 0.16), fill=(18, 122, 78, 110)); bg.alpha_composite(sh)
    bg.alpha_composite(im, (int(cx - im.width / 2), int(base - im.height)))
for n, cx, base, sc in [('cloud3', 150, 120, 0.42), ('cloud5', 560, 96, 0.36), ('cloud1', 760, 170, 0.3)]:
    put(n, cx, base, sc, shadow=False)
put('treeLong', 44, HORIZON + 14, 0.46); put('houseAlt2', 205, HORIZON + 26, 0.46); put('treeSmall_green3', 352, HORIZON + 20, 0.8)
put('tree', 430, HORIZON + 12, 0.42); put('houseSmall2', 545, HORIZON + 22, 0.72); put('treePine', 655, HORIZON + 16, 0.4); put('house1', 790, HORIZON + 30, 0.44)
for cx, base, flip in [(330, HORIZON + 78, False), (640, HORIZON + 84, True), (60, HORIZON + 86, False)]:
    put('fence', cx, base, 0.44, flip=flip)
for n, cx, base, sc in [('bush1', 470, HORIZON + 96, 0.34), ('bush4', 150, HORIZON + 104, 0.36), ('bush2', 735, HORIZON + 108, 0.34), ('bush3', 262, HORIZON + 116, 0.26)]:
    put(n, cx, base, sc, shadow=False)
# the path the zombies walk: a flat strip with a lip, speckles and a front verge (drawn)
d = ImageDraw.Draw(bg)
PATH = (243, 224, 181, 255); PATH_D = (229, 206, 158, 255); PATH_L = (250, 236, 203, 255)
d.rectangle((0, PATH_TOP, BW, PATH_BOT), fill=PATH)
d.rectangle((0, PATH_TOP, BW, PATH_TOP + 7), fill=PATH_D)
d.rectangle((0, PATH_TOP - 5, BW, PATH_TOP), fill=(22, 150, 92, 255))
rng = np.random.RandomState(7)
for i in range(46):
    cx = rng.randint(10, BW - 10); cy = rng.randint(PATH_TOP + 22, PATH_BOT - 14); w = rng.randint(7, 20); h = max(3, int(w * 0.36))
    d.ellipse((cx - w, cy - h, cx + w, cy + h), fill=PATH_D if i % 3 else PATH_L)
d.rectangle((0, PATH_BOT, BW, BH), fill=(31, 168, 104, 255))
d.rectangle((0, PATH_BOT, BW, PATH_BOT + 4), fill=(22, 150, 92, 255))
for cx in (38, 215, 372, 548, 705):
    put('bush2', cx, PATH_BOT + 22, 0.22, shadow=False)
bg.convert('RGB').save(os.path.join(OUTD, 'bg_lane.png'), optimize=True)
rec('bg_lane.png', 'Backgrounds/backgroundColorGrass; PNG/Retina: clouds, houses, trees, fence, bushes', 'Background Elements Remastered', 'composited by tools/build_assets.py; path strip, verge and contact shadows drawn')
print('bg_lane', bg.size, 'path', PATH_TOP, PATH_BOT)

# ---------- the other worlds: same geometry as the lawn lane (horizon, path, verge), different scenery
def grad(c0, c1, h):
    g = Image.new('RGBA', (BW, h)); gd = ImageDraw.Draw(g)
    for y in range(h):
        u = y / max(1, h - 1); gd.line((0, y, BW, y), fill=tuple(int(c0[i] + (c1[i] - c0[i]) * u) for i in range(3)) + (255,))
    return g
def ramp(im, c0, c1):
    a = np.asarray(im).astype(np.float32); lum = (a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11) / 255.0
    lo, hi = lum[a[..., 3] > 0].min(), lum[a[..., 3] > 0].max(); u = np.clip((lum - lo) / max(1e-3, hi - lo), 0, 1)[..., None]
    out = a.copy(); out[..., :3] = np.array(c0) * (1 - u) + np.array(c1) * u
    return Image.fromarray(out.astype(np.uint8), 'RGBA')
def world(name, sky0, sky1, ground, rim, path, lip, sp_a, sp_b, edge, verge):
    w = Image.new('RGBA', (BW, BH), sky1 + (255,)); w.paste(grad(sky0, sky1, HORIZON + 4), (0, 0))
    def place(im, cx, base, sc, shadow=None, flip=False):
        if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        im = scaled(im, sc)
        if shadow:
            sh = Image.new('RGBA', w.size, (0, 0, 0, 0)); ww = im.width * 0.5
            ImageDraw.Draw(sh).ellipse((cx - ww, base - ww * 0.16, cx + ww, base + ww * 0.16), fill=shadow); w.alpha_composite(sh)
        w.alpha_composite(im, (int(cx - im.width / 2), int(base - im.height)))
    def ground_and_path():
        d = ImageDraw.Draw(w)
        d.rectangle((0, HORIZON, BW, BH), fill=ground + (255,)); d.rectangle((0, HORIZON, BW, HORIZON + 7), fill=rim + (255,))
    def path_strip():
        d = ImageDraw.Draw(w)
        d.rectangle((0, PATH_TOP, BW, PATH_BOT), fill=path + (255,)); d.rectangle((0, PATH_TOP, BW, PATH_TOP + 7), fill=lip + (255,)); d.rectangle((0, PATH_TOP - 5, BW, PATH_TOP), fill=edge + (255,))
        r2 = np.random.RandomState(11)
        for i in range(46):
            cx = r2.randint(10, BW - 10); cy = r2.randint(PATH_TOP + 22, PATH_BOT - 14); ww = r2.randint(7, 20); hh = max(3, int(ww * 0.36))
            d.ellipse((cx - ww, cy - hh, cx + ww, cy + hh), fill=(sp_a if i % 3 else sp_b) + (255,))
        d.rectangle((0, PATH_BOT, BW, BH), fill=verge + (255,)); d.rectangle((0, PATH_BOT, BW, PATH_BOT + 4), fill=edge + (255,))
    return w, place, ground_and_path, path_strip
E = lambda n: load(find('Background Elements Remastered', n)); T2 = lambda n: load(os.path.join(T, n + '.png'))
# ICE
w, place, gnd, pth = world('ice', (186, 224, 250), (236, 247, 255), (244, 250, 255), (255, 255, 255), (207, 230, 246), (181, 214, 238), (222, 240, 251), (188, 220, 241), (160, 198, 228), (244, 250, 255))
m = E('mountains'); place(m, 400, HORIZON + 120, BW / m.width); place(E('mountainA'), 640, HORIZON + 30, 0.62); place(E('mountainC'), 130, HORIZON + 30, 0.5)
gnd()
for n, cx, sc in [('treeLongSnow', 44, 0.44), ('treePineSnow', 190, 0.42), ('treeSnow', 330, 0.4), ('treePineSnow', 450, 0.34), ('treeSnow', 565, 0.44), ('treeLongSnow', 668, 0.4), ('treePineSnow', 770, 0.44)]:
    place(E(n), cx, HORIZON + 22, sc, shadow=(176, 208, 234, 150))
for cx, base, sc in [(120, HORIZON + 96, 0.7), (420, HORIZON + 110, 0.55), (690, HORIZON + 100, 0.75), (285, HORIZON + 122, 0.4)]:
    sn = T2('snow'); place(sn.crop(sn.getbbox()), cx, base, sc, shadow=(176, 208, 234, 130))
pth(); w.convert('RGB').save(os.path.join(OUTD, 'bg_ice.png'), optimize=True)
# LAVA
w, place, gnd, pth = world('lava', (255, 146, 88), (255, 214, 140), (84, 66, 80), (106, 86, 100), (150, 132, 142), (122, 104, 116), (164, 147, 156), (136, 118, 129), (58, 42, 54), (255, 122, 26))
DK0, DK1 = (64, 34, 50), (128, 72, 78)
m = E('mountains'); place(ramp(m, DK0, DK1), 400, HORIZON + 120, BW / m.width); place(ramp(E('mountainA'), DK0, DK1), 600, HORIZON + 30, 0.66); place(ramp(E('mountainB'), DK0, DK1), 190, HORIZON + 30, 0.6)
gnd(); d = ImageDraw.Draw(w)
for cx, cy, rw in [(150, HORIZON + 70, 70), (470, HORIZON + 96, 92), (705, HORIZON + 62, 58)]:
    rh = rw * 0.3; d.ellipse((cx - rw - 4, cy - rh - 4, cx + rw + 4, cy + rh + 4), fill=(58, 42, 54, 255)); d.ellipse((cx - rw, cy - rh, cx + rw, cy + rh), fill=(255, 138, 42, 255)); d.ellipse((cx - rw * 0.6, cy - rh * 0.55, cx + rw * 0.45, cy + rh * 0.3), fill=(255, 194, 71, 255))
for cx, base in [(290, HORIZON + 60), (610, HORIZON + 112), (60, HORIZON + 118)]:
    place(T2('torch_on_a'), cx, base, 0.5, shadow=(44, 32, 42, 140))
rk = T2('rock'); place(rk.crop(rk.getbbox()), 380, HORIZON + 52, 0.42, shadow=(44, 32, 42, 140)); place(rk.crop(rk.getbbox()), 760, HORIZON + 116, 0.5, shadow=(44, 32, 42, 140), flip=True)
pth(); lt = scaled(T2('lava_top'), 0.42)
for x in range(0, BW, lt.width): w.paste(lt, (x, PATH_BOT + 3))
ImageDraw.Draw(w).rectangle((0, PATH_BOT, BW, PATH_BOT + 4), fill=(58, 42, 54, 255))
w.convert('RGB').save(os.path.join(OUTD, 'bg_lava.png'), optimize=True)
# SPACE
w, place, gnd, pth = world('space', (20, 22, 50), (46, 40, 96), (124, 116, 180), (148, 140, 202), (186, 178, 226), (158, 150, 206), (200, 193, 235), (170, 162, 214), (78, 70, 134), (96, 88, 152))
d = ImageDraw.Draw(w); r3 = np.random.RandomState(5)
for i in range(120):
    x, y, r = r3.randint(0, BW), r3.randint(0, HORIZON), r3.choice([1, 1, 1.5, 2, 2.5]); d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, 255) if i % 4 else (190, 204, 255, 255))
PL = lambda n: load(find('Planets', n))
place(PL('planet09'), 640, 232, 0.15); place(PL('planet02'), 150, 150, 0.075); place(PL('planet00'), 400, 96, 0.05)
d = ImageDraw.Draw(w)
for cx, rw, rh in [(90, 170, 46), (330, 210, 60), (590, 190, 44), (800, 150, 64)]:
    d.ellipse((cx - rw, HORIZON - rh, cx + rw, HORIZON + rh), fill=(104, 96, 162, 255))
gnd(); d = ImageDraw.Draw(w)
for cx, cy, rw in [(130, HORIZON + 62, 44), (520, HORIZON + 92, 60), (700, HORIZON + 50, 30), (330, HORIZON + 112, 34)]:
    rh = rw * 0.32; d.ellipse((cx - rw, cy - rh, cx + rw, cy + rh + 4), fill=(148, 140, 202, 255)); d.ellipse((cx - rw, cy - rh, cx + rw, cy + rh), fill=(102, 94, 160, 255))
mt = load(find('Space Shooter Extension', 'spaceMeteors_003')); place(mt, 430, HORIZON + 44, 0.11, shadow=(84, 76, 140, 150)); place(mt, 772, HORIZON + 118, 0.15, shadow=(84, 76, 140, 150), flip=True)
place(T2('flag_red_a'), 262, HORIZON + 70, 0.55, shadow=(84, 76, 140, 150))
pth(); w.convert('RGB').save(os.path.join(OUTD, 'bg_space.png'), optimize=True)
for n, packs in [('bg_ice.png', 'Background Elements Remastered, New Platformer Pack'), ('bg_lava.png', 'Background Elements Remastered, New Platformer Pack'), ('bg_space.png', 'Planets, Space Shooter Extension, New Platformer Pack')]:
    rec(n, 'composited by tools/build_assets.py', packs, 'sky, ground, path strip, pools, craters and contact shadows drawn')
print('worlds built')

# ---------- fonts and audio
os.makedirs(os.path.join(OUTD, 'fonts'), exist_ok=True); os.makedirs(os.path.join(OUTD, 'audio'), exist_ok=True)
for f in os.listdir(os.path.join(PREV, 'fonts')): shutil.copyfile(os.path.join(PREV, 'fonts', f), os.path.join(OUTD, 'fonts', f))
rec('fonts/lilita-one-latin-400-normal.woff2', 'npm @fontsource/lilita-one', 'lilita-one', 'Google Fonts family (OFL-1.1)')
rec('fonts/fredoka-latin-600-normal.woff2', 'npm @fontsource/fredoka', 'fredoka', 'Google Fonts family (OFL-1.1)')
prev_prov = {r['asset']: r for r in json.load(open(os.path.join(PREV, 'provenance.json')))['records']}
KEEP = ['drop', 'grab', 'tick', 'hit', 'hit2', 'crit', 'boom', 'pour', 'card', 'pick', 'ui', 'deny', 'shoot', 'pop', 'coin', 'star', 'heal', 'hurt', 'clear', 'lose', 'music']
for n in KEEP:
    shutil.copyfile(os.path.join(PREV, 'audio', n + '.mp3'), os.path.join(OUTD, 'audio', n + '.mp3'))
    r = prev_prov.get('audio/%s.mp3' % n)
    if r: prov.append(r)
A = os.path.join(KEN, 'Audio')
NEW = {'freeze': 'Impact Sounds/Audio/impactGlass_heavy_001.ogg', 'blast': 'Sci-Fi Sounds/Audio/explosionCrunch_000.ogg', 'whoosh': 'Foley Sounds/Audio/Woosh.ogg',
       'line': 'Interface Sounds/Audio/confirmation_003.ogg', 'jam': 'Impact Sounds/Audio/impactWood_heavy_002.ogg', 'special': 'Digital Audio/Audio/powerUp5.ogg',
       'rotate': 'Interface Sounds/Audio/tick_001.ogg', 'bite': 'Impact Sounds/Audio/impactPunch_heavy_000.ogg'}
for n, src in NEW.items():
    p = os.path.join(A, src)
    if not os.path.exists(p):
        cands = [f for f in os.listdir(os.path.dirname(p)) if f.lower().startswith(os.path.basename(src).split('_')[0].split('.')[0].lower())]
        print('missing', src, 'candidates', cands[:6]); continue
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-ac', '1', '-codec:a', 'libmp3lame', '-q:a', '5', os.path.join(OUTD, 'audio', n + '.mp3')], capture_output=True, text=True)
    if r.returncode: print('ffmpeg failed', n, r.stderr[:200])
    else: rec('audio/%s.mp3' % n, 'Audio/' + src, src.split('/')[0], 'transcoded to MP3')
json.dump({'generated_by': 'tools/build_assets.py', 'records': prov}, open(os.path.join(OUTD, 'provenance.json'), 'w'), indent=1)
print('audio', sorted(os.listdir(os.path.join(OUTD, 'audio'))))
