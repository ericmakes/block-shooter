# Writes render/job_dance.json: eight dance loops for the shooter, posed by hand on the Blocky Characters rig
# (render/page.html adds the elbows and knees). Each dance is a short list of key poses on a 0..1 loop, or a pose
# written as a function of the loop; the frames in between are eased, FPS to the second, so the movement flows.
# Angles are degrees: part -> [rx, ry, rz]. rz raises an arm sideways (positive = towards his left, for both arms);
# rx negative swings a limb forward; knees take one bend angle each (thigh forward, shin back, foot under the hip).
# hip: sideways shift of the hips with the feet staying put (positive = to his left).
# zL, zR: which way an arm goes when it would otherwise pass through the body: in front of it (>= 0) or behind it (< 0).
#   render/page.html then moves the arm along the line of sight just far enough to clear, so nothing passes through anything.
# Usage: make_dances.py <hero job.json> <out job.json> [only this dance]
import json, math, sys
src, out = sys.argv[1], sys.argv[2]; ONLY = int(sys.argv[3]) if len(sys.argv) > 3 else None
hero = json.load(open(src))[0]['cfg']
cfg = {k: hero[k] for k in ('size', 'char', 'yaw', 'pitch', 'span', 'cy', 'cx', 'light', 'gun')}
cfg['elbows'] = -0.45        # local height of the cut in each arm
cfg['knees'] = -0.5          # and in each leg
cfg['layers'] = 1            # arms pass in front of or behind the body, never through it
cfg['sword'] = {'node': 'arm-right', 'pos': [-0.2, -1.02, 0.02], 'rot': [35, 0, 0], 'scale': 1}   # the katana of the ninja frames, in the blaster's hand
FPS = 15
FACE = -36                   # turn towards the viewer while dancing
FRONT = 6 - cfg['yaw']       # facing the viewer almost square on
LEG = 1.0                    # hip to sole, in rig units
NAMES = {'aL': 'arm-left', 'aR': 'arm-right', 'fL': 'forearm-left', 'fR': 'forearm-right', 'head': 'head', 'torso': 'torso'}
SCAL = ('kl', 'kr', 'spread', 'twist', 'hip', 'dx', 'lean', 'bob', 'zL', 'zR')
frames = []; counts = []

def P(**kw):
    d = {k: [0, 0, 0] for k in NAMES}; d.update({k: 0 for k in SCAL}); d['spread'] = 4; d['zL'] = d['zR'] = 1; d.update(kw); return d
def mix(p, q, u):
    return {k: ([a + (b - a) * u for a, b in zip(p[k], q[k])] if isinstance(p[k], list) else p[k] + (q[k] - p[k]) * u) for k in p}
EASE = {'cos': lambda u: (1 - math.cos(math.pi * u)) / 2, 'out': lambda u: 1 - (1 - u) ** 3, 'lin': lambda u: u,
        'snap': lambda u: (lambda v: v * v * v * (v * (6 * v - 15) + 10))(u)}      # snap: lingers at each end, quick through the middle

def dance(d, n, keys=None, fn=None, post=None, turn=FACE, gun_away=False, sword=False):
    """keys: [(time 0..1, pose, ease towards the next key)], looping; or fn(u) -> pose. n frames."""
    counts.append(n)
    if ONLY is not None and d != ONLY: return
    if keys: ks = sorted(keys, key=lambda k: k[0]); ks.append((ks[0][0] + 1, ks[0][1], ks[0][2]))
    for i in range(n):
        u = i / n
        if fn: p = fn(u)
        else:
            if u < ks[0][0]: u += 1
            for (t0, p0, e), (t1, p1, _) in zip(ks, ks[1:]):
                if t0 <= u < t1: p = mix(p0, p1, EASE[e]((u - t0) / (t1 - t0))); break
        if post: post(p, i / n)
        kl, kr = max(0, p['kl']), max(0, p['kr'])
        sway = math.degrees(math.asin(max(-0.6, min(0.6, -p['hip'] / LEG))))       # legs tilt so the feet stay where they were
        pose = {NAMES[k]: [round(v, 2) for v in p[k]] for k in NAMES}
        pose.update({'leg-left': [-kl, p['twist'], p['spread'] + sway], 'shin-left': [2 * kl, 0, 0], 'leg-right': [-kr, p['twist'], -p['spread'] + sway], 'shin-right': [2 * kr, 0, 0]})
        drop = -LEG * (1 - math.cos(math.radians(min(kl, kr))) * math.cos(math.radians(sway)))   # keep the straighter leg's foot on the ground
        f = {'id': 'dance%d_%d' % (d, i), 'clips': [], 'gunRotX': 90, 'turn': turn, 'pose': pose, 'dx': round(p['dx'] + p['hip'], 4), 'dy': round(p['bob'] + drop, 4), 'lean': round(p['lean'], 2), 'layer': {'arm-left': -1 if p['zL'] < 0 else 1, 'arm-right': -1 if p['zR'] < 0 else 1}}
        if gun_away or sword: f['gunAway'] = 1
        if sword: f['sword'] = 1
        frames.append(f)

S = lambda u: math.sin(2 * math.pi * u)
C = lambda u: math.cos(2 * math.pi * u)

# 0 dab: a crouch, then snap the head into one bent arm with the other arm straight out and up; then the other side
prep = P(aL=[-25, 0, 14], fL=[-70, 0, 0], aR=[-25, 0, -14], fR=[-70, 0, 0], head=[6, 0, 0], kl=22, kr=22, spread=7)
dabL = P(zL=-1, aL=[0, 0, 124], aR=[-112, 0, 34], fR=[-118, 0, 0], head=[24, -18, 14], torso=[0, 0, -6], kl=4, kr=22, spread=7, lean=-8, hip=-0.08)
dabL2 = dict(dabL, kl=10, kr=28, lean=-10)
dabR = P(zR=-1, aR=[0, 0, -124], aL=[-112, 0, -34], fL=[-118, 0, 0], head=[24, 18, -14], torso=[0, 0, 6], kl=22, kr=4, spread=7, lean=8, hip=0.08)
dabR2 = dict(dabR, kl=28, kr=10, lean=10)
dance(0, 18, [(0, prep, 'out'), (0.16, dabL, 'cos'), (0.30, dabL2, 'cos'), (0.42, dabL, 'cos'), (0.5, prep, 'out'), (0.66, dabR, 'cos'), (0.80, dabR2, 'cos'), (0.92, dabR, 'cos')], turn=-44)

# 1 robot: three stiff poses with quick, straight moves between them and a dip on each
rA = P(zL=-1, zR=-1, aL=[0, 0, 90], fL=[0, 0, 90], aR=[0, 0, -90], fR=[0, 0, 90], head=[0, 32, 0], lean=4)
rB = P(zL=-1, zR=-1, aL=[0, 0, 90], fL=[0, 0, -90], aR=[0, 0, -90], fR=[0, 0, -90], head=[0, -32, 0], lean=-4)
rC = P(aL=[0, 0, 10], fL=[-90, 0, 0], aR=[0, 0, -10], fR=[-90, 0, 0], torso=[14, 0, 0], head=[-10, 0, 0], kl=24, kr=24)
dance(1, 18, [(0, rA, 'lin'), (0.11, dict(rA, kr=20), 'lin'), (0.22, rA, 'snap'), (0.33, rB, 'lin'), (0.44, dict(rB, kl=20), 'lin'), (0.55, rB, 'snap'),
              (0.67, rC, 'lin'), (0.78, dict(rC, kl=14, kr=14), 'lin'), (0.89, rC, 'snap')])

# 2 twist: knees bent, shoulders one way and feet the other, sinking and rising
def tw(u):
    s = S(u); k = 20 + 10 * abs(S(u))
    return P(torso=[6, 40 * s, 0], head=[0, -18 * s, 0], aL=[-14 + 34 * s, 0, 24], fL=[-84, 0, 0], aR=[-14 - 34 * s, 0, -24], fR=[-84, 0, 0], kl=k, kr=k, spread=6, twist=-30 * s, lean=5 * s, hip=-0.1 * s)
dance(2, 12, fn=tw)

# 3 disco point: one hand on the hip, the other sweeps up and then down across the body, the knee popping on the beat
hipHand = dict(aR=[8, 0, -40], fR=[-10, 0, 82])
dUp = P(zL=-1, aL=[0, 0, 146], head=[-12, 12, 0], kr=10, spread=6, lean=-5, hip=0.12, **hipHand); dUp2 = dict(dUp, kr=28, hip=0.18)
dDn = P(aL=[-34, 0, -38], head=[14, -12, 0], kl=10, spread=6, lean=5, hip=-0.12, **hipHand); dDn2 = dict(dDn, kl=28, hip=-0.18)
dance(3, 16, [(0, dUp, 'cos'), (0.12, dUp2, 'cos'), (0.24, dUp, 'cos'), (0.36, dUp2, 'cos'), (0.5, dDn, 'cos'), (0.62, dDn2, 'cos'), (0.74, dDn, 'cos'), (0.86, dDn2, 'cos')])

# 4 head-bang with air guitar: wide bent-knee stance, one hand out on the neck, the other strums across the belly
def ag(u):
    s = S(u); s2 = S(2 * u)
    return P(torso=[12 + 10 * s, 0, 0], head=[14 + 26 * s, 0, 0], aL=[-20, 0, 58], fL=[0, 0, -30], aR=[-10, 0, -16], fR=[-78 + 16 * s2, 0, 50], kl=22 + 8 * s, kr=22 + 8 * s, spread=12)
dance(4, 12, fn=ag)

# 5 arm letters: Y, A, T, with a dip on each
Y = P(zL=-1, zR=-1, aL=[0, 0, 148], aR=[0, 0, -148], spread=5)
A = P(zL=-1, zR=-1, aL=[0, 0, 160], fL=[0, 0, 62], aR=[0, 0, -160], fR=[0, 0, -62], spread=5)
T = P(zL=-1, zR=-1, aL=[0, 0, 90], aR=[0, 0, -90], spread=5)
dip = lambda p: dict(p, kl=16, kr=16)
dance(5, 24, [(0, Y, 'cos'), (0.11, dip(Y), 'cos'), (0.22, Y, 'snap'), (0.33, A, 'cos'), (0.44, dip(A), 'cos'), (0.55, A, 'snap'), (0.67, T, 'cos'), (0.78, dip(T), 'cos'), (0.89, T, 'snap')], turn=-50)

# 6 straight-arm side swing: both arms, held straight, swing down and across to one side while the hips go the other way.
#   The arm that crosses the body passes in front of it on one swing and behind it on the next: it is put on a layer in front
#   of the body or behind it (zL, zR), so it never goes through him. Four swings to a loop, faced square on, with the blaster
#   put away so both hands are free.
TILT, HIP = 13, 0.38
def sw(s, front):            # s: +1 = arms to his left, -1 = to his right; front: the crossing arm passes in front of the body
    near = [0, 0, (50 + TILT) * s]
    cross = [0, 0, ((58 if front else 62) + TILT) * s]         # far enough across that the fist shows past the hip
    ry = 10 * s * (1 if front else -1)                        # the shoulder of the crossing arm leads a little
    z = 1 if front else -1                                    # the crossing arm's layer; the other arm is out to the side, clear of him
    return P(aL=near if s > 0 else cross, aR=cross if s > 0 else near, zL=0 if s > 0 else z, zR=z if s > 0 else 0,
             torso=[0, ry, -TILT * s], head=[0, -0.7 * ry, 0.8 * TILT * s], hip=-HIP * s, kl=7, kr=7, spread=6)
def sw_post(p, u): k = 7 * (1 - math.cos(8 * math.pi * u)) / 2; p['kl'] += k; p['kr'] += k    # a small bounce through the middle of each swing
dance(6, 24, [(0, sw(-1, True), 'cos'), (0.25, sw(1, False), 'cos'), (0.5, sw(-1, False), 'cos'), (0.75, sw(1, True), 'cos')], post=sw_post, turn=FRONT, gun_away=True)

# 7 bent-arm side swing: elbows bent, both arms rocking to one side and then the other, stepping from foot to foot
def bs(u):
    s = S(u); c = C(u)
    return P(aL=[-24, 0, 16 + 46 * s], fL=[-66, 0, 0], aR=[-24, 0, -16 + 46 * s], fR=[-66, 0, 0], torso=[0, 8 * s, -9 * s], head=[8 * abs(c), 0, 14 * s],
             kl=6 + 22 * max(0, -s), kr=6 + 22 * max(0, s), spread=5, hip=-0.14 * s, dx=0.16 * s, lean=3 * s)
dance(7, 16, fn=bs)

# 8 six seven: both forearms held out in front, the hands going up and down against each other as if weighing two things,
#   with a bounce in the knees and the head tipping from side to side. Faced square on, the blaster put away so both hands
#   are free. The hands change over twice a loop.
def sx(u):
    s = S(2 * u); w = S(u); k = 9 + 8 * abs(S(2 * u))
    return P(aL=[-26 - 16 * s, 0, 22], fL=[-70 - 34 * s, 0, 0], aR=[-26 + 16 * s, 0, -22], fR=[-70 + 34 * s, 0, 0],
             head=[4, 0, 11 * w], torso=[2, 0, -4 * s], kl=k, kr=k, spread=6, hip=-0.05 * w, lean=1.5 * w)
dance(8, 16, fn=sx, turn=-30, gun_away=True)

# 9 not a dance: the six poses of the Ninja Strike wheel prize, katana in hand, faced as he stands in the lane. The game moves
#   and turns them itself. 0 katana raised, 1 crouched ready, 2 tucked for the somersault, 3 the end of the first cut (down and
#   forward), 4 the end of the second (up and back), 5 standing with the katana lowered and a fist on the hip.
NINJA = [
    P(aR=[-140, 0, -8], aL=[22, 0, 16], fL=[-24, 0, 0], head=[-14, 0, 0], torso=[-6, 0, 0], kl=5, kr=5, spread=7),
    P(aR=[-58, 0, -8], fR=[-30, 0, 0], aL=[-40, 0, 20], fL=[-60, 0, 0], torso=[12, 0, 0], head=[-4, 0, 0], kl=30, kr=30, spread=9),
    P(aR=[-70, 0, -10], fR=[-95, 0, 0], aL=[-70, 0, 10], fL=[-95, 0, 0], torso=[40, 0, 0], head=[30, 0, 0], kl=72, kr=72, spread=5),
    P(aR=[-48, 0, 24], fR=[-8, 0, 0], aL=[40, 0, 18], fL=[-25, 0, 0], torso=[20, 18, 0], head=[-8, -10, 0], kl=8, kr=34, spread=12, dx=-0.5),   # set back so the blade stays in the picture
    P(aR=[-118, 0, -42], fR=[-10, 70, 0], aL=[-20, 0, 28], fL=[-70, 0, 0], torso=[6, -22, 0], head=[-6, 12, 0], kl=22, kr=14, spread=11),
    P(aR=[24, 0, -14], fR=[-12, 0, 0], aL=[8, 0, 40], fL=[-10, 0, -82], head=[-6, 0, 0], kl=4, kr=4, spread=6),
]
dance(9, len(NINJA), fn=lambda u: NINJA[int(round(u * len(NINJA)))], turn=0, sword=True)

cfg['frames'] = frames
json.dump([{'name': 'hero', 'cfg': cfg, 'counts': counts, 'fps': FPS}], open(out, 'w'), indent=1)
print('frames', len(frames), counts, sum(counts))
