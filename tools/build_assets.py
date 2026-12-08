"""Block Shooter asset build.
Usage: python3 -I build_assets.py <kenney-root> <3d-render-dir> <prev-assets-dir> <out-assets-dir>
Writes atlas.png, frames.json, bg_lane.png, provenance.json and copies fonts and audio.
Every sprite comes from a CC0 Kenney pack (2D sprites, or 3D models rendered by render/drive.js); the only drawn art
is the sticker outline, contact shadows, the path strip of the lane and the crown carried over from the earlier build.
"""
import sys, os, json, math, shutil, subprocess
from PIL import Image, ImageDraw, ImageChops, ImageFilter
import numpy as np

KEN, R3D, PREV, OUTD = sys.argv[1:5]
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

# ---------- pack into the atlas
AW = 2048
items = sorted(sprites.items(), key=lambda kv: -kv[1][0].height)
x = y = rowh = 0; frames = {}; place = []
for name, (im, ax, ay) in items:
    if x + im.width + 2 > AW: x = 0; y += rowh + 2; rowh = 0
    place.append((name, im, x, y)); frames[name] = [x, y, im.width, im.height, round(ax, 1), round(ay, 1)]
    x += im.width + 2; rowh = max(rowh, im.height)
AH = y + rowh
atlas = Image.new('RGBA', (AW, AH), (0, 0, 0, 0))
for name, im, px, py in place: atlas.paste(im, (px, py))
atlas.save(os.path.join(OUTD, 'atlas.png'), optimize=True)
json.dump({'frames': frames, 'hero': HERO, 'zombieH': ZH + 12}, open(os.path.join(OUTD, 'frames.json'), 'w'), separators=(',', ':'))
print('atlas', atlas.size, len(frames), 'frames; hero', HERO, 'zombieH', ZH)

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
