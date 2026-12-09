# Writes render/job_dance.json: eight dance loops of six frames for the shooter, posed by hand on the Blocky Characters rig
# (render/page.html adds the elbows and knees). Angles are degrees: part -> [rx, ry, rz]. rz raises an arm sideways
# (left arm positive, right arm negative); rx negative swings a limb forward; a positive rx on a shin bends the knee.
import json, math, sys
src, out = sys.argv[1], sys.argv[2]
hero = json.load(open(src))[0]['cfg']
cfg = {k: hero[k] for k in ('size', 'char', 'yaw', 'pitch', 'span', 'cy', 'cx', 'light', 'gun')}
cfg['elbows'] = -0.45        # local height of the cut in each arm
cfg['knees'] = -0.5          # and in each leg
FACE = -36                   # turn towards the viewer while dancing
frames = []
S = lambda i: math.sin(2 * math.pi * i / 6); C = lambda i: math.cos(2 * math.pi * i / 6)

def legs(kl, kr, spread=4, twist=0, sway=0):
    """Knee bends kl and kr (thigh forward by k, shin back by 2k, so the foot stays under the hip). Returns the leg poses and
    how far the hips drop to keep the straighter leg's foot on the ground."""
    pose = {'leg-left': [-kl, twist, spread + sway], 'shin-left': [2 * kl, 0, 0], 'leg-right': [-kr, twist, -spread + sway], 'shin-right': [2 * kr, 0, 0]}
    return pose, -(1 - math.cos(math.radians(min(kl, kr))))

def fr(d, i, pose, knees=(0, 0), spread=4, twist=0, sway=0, **kw):
    lp, drop = legs(knees[0], knees[1], spread, twist, sway)
    p = dict(lp); p.update(pose)
    f = {'id': 'dance%d_%d' % (d, i), 'clips': [], 'gunRotX': 90, 'turn': FACE, 'pose': p}; f.update(kw); f['dy'] = round(kw.get('dy', 0) + drop, 4); frames.append(f)

# 0 dab: tuck the head into one bent arm, the other arm straight out and up; then the other side
prep = {'arm-left': [-25, 0, 14], 'forearm-left': [-70, 0, 0], 'arm-right': [-25, 0, -14], 'forearm-right': [-70, 0, 0], 'head': [6, 0, 0]}
dabL = {'arm-left': [0, 0, 124], 'arm-right': [-112, 0, 34], 'forearm-right': [-118, 0, 0], 'head': [24, -18, 14], 'torso': [0, 0, -6]}
dabR = {'arm-right': [0, 0, -124], 'arm-left': [-112, 0, -34], 'forearm-left': [-118, 0, 0], 'head': [24, 18, -14], 'torso': [0, 0, 6]}
for i, (p, kn, kw) in enumerate([(prep, (20, 20), {}), (dabL, (4, 24), {'lean': -8}), (dabL, (10, 28), {'lean': -8}), (prep, (20, 20), {}), (dabR, (24, 4), {'lean': 8}), (dabR, (28, 10), {'lean': 8})]): fr(0, i, p, kn, spread=7, **kw)

# 1 robot: three stiff poses, each held for two frames with a small dip
rA = {'arm-left': [0, 0, 90], 'forearm-left': [0, 0, 90], 'arm-right': [0, 0, -90], 'forearm-right': [0, 0, 90], 'head': [0, 32, 0]}
rB = {'arm-left': [0, 0, 90], 'forearm-left': [0, 0, -90], 'arm-right': [0, 0, -90], 'forearm-right': [0, 0, -90], 'head': [0, -32, 0]}
rC = {'arm-left': [0, 0, 10], 'forearm-left': [-90, 0, 0], 'arm-right': [0, 0, -10], 'forearm-right': [-90, 0, 0], 'torso': [14, 0, 0], 'head': [-10, 0, 0]}
for i, (p, kn, kw) in enumerate([(rA, (0, 0), {'lean': 4}), (rA, (0, 22), {'lean': 4}), (rB, (0, 0), {'lean': -4}), (rB, (22, 0), {'lean': -4}), (rC, (26, 26), {}), (rC, (18, 18), {})]): fr(1, i, p, kn, **kw)

# 2 twist: knees bent, shoulders one way and feet the other, sinking and rising
for i in range(6):
    k = 20 + 10 * abs(S(i))
    fr(2, i, {'torso': [6, 40 * S(i), 0], 'head': [0, -18 * S(i), 0],
              'arm-left': [-14 + 34 * S(i), 0, 24], 'forearm-left': [-84, 0, 0], 'arm-right': [-14 - 34 * S(i), 0, -24], 'forearm-right': [-84, 0, 0]}, (k, k), spread=6, twist=-30 * S(i), lean=6 * S(i), dx=0.06 * S(i))

# 3 disco point: one hand on the hip, the other points up and then down across the body, with the knee popping on the beat
hip = {'arm-right': [8, 0, -40], 'forearm-right': [-10, 0, 82]}
dUp = dict(hip, **{'arm-left': [0, 0, 146], 'head': [-12, 12, 0]})
dDn = dict(hip, **{'arm-left': [-34, 0, -38], 'head': [14, -12, 0]})
for i, (p, kn, kw) in enumerate([(dUp, (0, 26), {'lean': -6}), (dUp, (0, 12), {'lean': -6}), (dUp, (0, 26), {'lean': -6}), (dDn, (26, 0), {'lean': 6}), (dDn, (12, 0), {'lean': 6}), (dDn, (26, 0), {'lean': 6})]): fr(3, i, p, kn, spread=6, **kw)

# 4 head-bang with air guitar: wide bent-knee stance, one hand out on the neck, the other strums across the belly
for i in range(6):
    k = 22 + 8 * S(i)
    fr(4, i, {'torso': [12 + 10 * S(i), 0, 0], 'head': [14 + 26 * S(i), 0, 0],
              'arm-left': [-20, 0, 58], 'forearm-left': [0, 0, -30], 'arm-right': [-10, 0, -16], 'forearm-right': [-78 + 16 * S(2 * i), 0, 50]}, (k, k), spread=12)

# 5 arm letters: Y, A, T, with a dip between
Y = {'arm-left': [0, 0, 148], 'arm-right': [0, 0, -148]}
A = {'arm-left': [0, 0, 160], 'forearm-left': [0, 0, 62], 'arm-right': [0, 0, -160], 'forearm-right': [0, 0, -62]}
T = {'arm-left': [0, 0, 90], 'arm-right': [0, 0, -90]}
for i, (p, kn) in enumerate([(Y, (0, 0)), (Y, (16, 16)), (A, (0, 0)), (A, (16, 16)), (T, (0, 0)), (T, (16, 16))]): fr(5, i, p, kn, spread=5)

# 6 straight-arm side swing: both arms to one side, hips to the other, passing in front and then behind, knees soft
def swing(side, front):   # side +1 = his left
    rx = -20 if front else 20
    near = [rx * 0.7, 0, 40 * side]; far = [rx * 1.1, 0, 28 * side]
    return {'arm-left': near if side > 0 else far, 'arm-right': far if side > 0 else near, 'head': [0, 0, 5 * side]}
mid = {'arm-left': [-6, 0, 6], 'arm-right': [-6, 0, -6]}
for i, (p, kn, sw, kw) in enumerate([(swing(1, True), (16, 8), -6, {'lean': 7, 'dx': -0.06}), (mid, (12, 12), 0, {}), (swing(-1, False), (8, 16), 6, {'lean': -7, 'dx': 0.06}),
                                     (swing(-1, True), (8, 16), 6, {'lean': -7, 'dx': 0.06}), (mid, (12, 12), 0, {}), (swing(1, False), (16, 8), -6, {'lean': 7, 'dx': -0.06})]): fr(6, i, p, kn, sway=sw, **kw)

# 7 bent-arm side swing: elbows bent, both arms rocking to one side and then the other, stepping from foot to foot
for i in range(6):
    kl = 6 + 22 * max(0, -S(i)); kr = 6 + 22 * max(0, S(i))
    fr(7, i, {'arm-left': [-24, 0, 16 + 46 * S(i)], 'forearm-left': [-66, 0, 0], 'arm-right': [-24, 0, -16 + 46 * S(i)], 'forearm-right': [-66, 0, 0],
              'torso': [0, 8 * S(i), -9 * S(i)], 'head': [8 * abs(C(i)), 0, 14 * S(i)]}, (kl, kr), spread=5, sway=6 * S(i), dx=0.16 * S(i), lean=5 * S(i))

cfg['frames'] = frames
json.dump([{'name': 'hero', 'cfg': cfg}], open(out, 'w'), indent=1)
print('frames', len(frames))
