# Writes render/job_dance.json: eight dance loops of six frames for the shooter, posed by hand on the Blocky Characters rig
# (with elbows added by render/page.html). Angles are degrees: part -> [rx, ry, rz]; rz raises an arm sideways
# (left arm positive, right arm negative), rx negative swings a limb forward.
import json, math, sys
src, out = sys.argv[1], sys.argv[2]
hero = json.load(open(src))[0]['cfg']
cfg = {k: hero[k] for k in ('size', 'char', 'yaw', 'pitch', 'span', 'cy', 'cx', 'light', 'gun')}
cfg['elbows'] = -0.45        # local height of the cut in each arm
FACE = -36                   # turn towards the viewer while dancing
frames = []
def fr(d, i, pose, **kw):
    f = {'id': 'dance%d_%d' % (d, i), 'clips': [], 'gunRotX': 90, 'turn': FACE, 'pose': pose}; f.update(kw); frames.append(f)
S = lambda i: math.sin(2 * math.pi * i / 6); C = lambda i: math.cos(2 * math.pi * i / 6)

# 0 dab: tuck the head into one bent arm, the other arm straight out and up; then the other side
prep = {'arm-left': [-25, 0, 14], 'forearm-left': [-70, 0, 0], 'arm-right': [-25, 0, -14], 'forearm-right': [-70, 0, 0], 'head': [6, 0, 0]}
dabL = {'arm-left': [0, 0, 124], 'arm-right': [-112, 0, 34], 'forearm-right': [-118, 0, 0], 'head': [24, -18, 14], 'torso': [0, 0, -6], 'leg-left': [0, 0, 6], 'leg-right': [0, 0, -4]}
dabR = {'arm-right': [0, 0, -124], 'arm-left': [-112, 0, -34], 'forearm-left': [-118, 0, 0], 'head': [24, 18, -14], 'torso': [0, 0, 6], 'leg-left': [0, 0, 4], 'leg-right': [0, 0, -6]}
for i, (p, kw) in enumerate([(prep, {'dy': 0.0}), (dabL, {'lean': -7}), (dabL, {'lean': -7, 'dy': 0.05}), (prep, {'dy': 0.0}), (dabR, {'lean': 7}), (dabR, {'lean': 7, 'dy': 0.05})]): fr(0, i, p, **kw)

# 1 robot: three stiff poses, each held for two frames
rA = {'arm-left': [0, 0, 90], 'forearm-left': [0, 0, 90], 'arm-right': [0, 0, -90], 'forearm-right': [0, 0, 90], 'head': [0, 32, 0]}
rB = {'arm-left': [0, 0, 90], 'forearm-left': [0, 0, -90], 'arm-right': [0, 0, -90], 'forearm-right': [0, 0, -90], 'head': [0, -32, 0]}
rC = {'arm-left': [0, 0, 10], 'forearm-left': [-90, 0, 0], 'arm-right': [0, 0, -10], 'forearm-right': [-90, 0, 0], 'torso': [14, 0, 0], 'head': [-10, 0, 0]}
for i, (p, kw) in enumerate([(rA, {'lean': 4}), (rA, {'lean': 4, 'dy': 0.03}), (rB, {'lean': -4}), (rB, {'lean': -4, 'dy': 0.03}), (rC, {}), (rC, {'dy': 0.03})]): fr(1, i, p, **kw)

# 2 twist: shoulders one way, feet the other, elbows tucked in
for i in range(6):
    fr(2, i, {'torso': [6, 40 * S(i), 0], 'leg-left': [0, -30 * S(i), 6], 'leg-right': [0, -30 * S(i), -6], 'head': [0, -18 * S(i), 0],
              'arm-left': [-14 + 34 * S(i), 0, 24], 'forearm-left': [-84, 0, 0], 'arm-right': [-14 - 34 * S(i), 0, -24], 'forearm-right': [-84, 0, 0]}, dy=-0.06 * abs(C(i)), lean=7 * S(i), dx=0.06 * S(i))

# 3 disco point: one hand on the hip, the other points up and then down across the body
hip = {'arm-right': [8, 0, -40], 'forearm-right': [-10, 0, 82]}
dUp = dict(hip, **{'arm-left': [0, 0, 146], 'head': [-12, 12, 0], 'leg-left': [0, 0, 8], 'leg-right': [0, 0, -3]})
dDn = dict(hip, **{'arm-left': [-34, 0, -38], 'head': [14, -12, 0], 'leg-left': [0, 0, 3], 'leg-right': [0, 0, -8]})
for i, (p, kw) in enumerate([(dUp, {'lean': -6}), (dUp, {'lean': -6, 'dy': 0.06}), (dUp, {'lean': -6}), (dDn, {'lean': 6}), (dDn, {'lean': 6, 'dy': 0.06}), (dDn, {'lean': 6})]): fr(3, i, p, **kw)

# 4 head-bang with air guitar: one hand out on the neck, the other strums across the belly
for i in range(6):
    fr(4, i, {'torso': [12 + 10 * S(i), 0, 0], 'head': [14 + 26 * S(i), 0, 0], 'leg-left': [0, 0, 10], 'leg-right': [0, 0, -10],
              'arm-left': [-20, 0, 58], 'forearm-left': [0, 0, -30], 'arm-right': [-10, 0, -16], 'forearm-right': [-78 + 16 * S(2 * i), 0, 50]}, dy=0.04 * abs(S(i)))

# 5 arm letters: Y, A, T
Y = {'arm-left': [0, 0, 148], 'arm-right': [0, 0, -148]}
A = {'arm-left': [0, 0, 160], 'forearm-left': [0, 0, 62], 'arm-right': [0, 0, -160], 'forearm-right': [0, 0, -62]}
T = {'arm-left': [0, 0, 90], 'arm-right': [0, 0, -90]}
for i, (p, kw) in enumerate([(Y, {}), (Y, {'dy': 0.06}), (A, {}), (A, {'dy': 0.06}), (T, {}), (T, {'dy': 0.06})]): fr(5, i, p, **kw)

# 6 straight-arm side swing: both arms to one side, hips to the other, passing in front and then behind
def swing(side, front):   # side +1 = his left
    rx = -20 if front else 20
    near = [rx * 0.7, 0, 40 * side]; far = [rx * 1.1, 0, 28 * side]
    return {'arm-left': near if side > 0 else far, 'arm-right': far if side > 0 else near, 'leg-left': [0, 0, -6 * side], 'leg-right': [0, 0, -6 * side], 'head': [0, 0, 5 * side]}
mid = {'arm-left': [-6, 0, 6], 'arm-right': [-6, 0, -6]}
for i, (p, kw) in enumerate([(swing(1, True), {'lean': 7, 'dx': -0.06}), (mid, {'dy': 0.03}), (swing(-1, False), {'lean': -7, 'dx': 0.06}), (swing(-1, True), {'lean': -7, 'dx': 0.06}), (mid, {'dy': 0.03}), (swing(1, False), {'lean': 7, 'dx': -0.06})]): fr(6, i, p, **kw)

# 7 bent-arm side swing: elbows bent, both arms rocking to one side and then the other, hips swaying, head bobbing
for i in range(6):
    fr(7, i, {'arm-left': [-24, 0, 16 + 46 * S(i)], 'forearm-left': [-66, 0, 0], 'arm-right': [-24, 0, -16 + 46 * S(i)], 'forearm-right': [-66, 0, 0],
              'torso': [0, 8 * S(i), -9 * S(i)], 'head': [8 * abs(C(i)), 0, 14 * S(i)], 'leg-left': [0, 0, 4 + 8 * S(i)], 'leg-right': [0, 0, -4 + 8 * S(i)]}, dx=0.16 * S(i), dy=0.06 * abs(C(i)), lean=5 * S(i))

cfg['frames'] = frames
json.dump([{'name': 'hero', 'cfg': cfg}], open(out, 'w'), indent=1)
print('frames', len(frames))
