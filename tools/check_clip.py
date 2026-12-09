# Usage: python3 check_clip.py <dance render dir>
# Reads meta.json written by render/drive.js for render/job_dance.json and fails if, in any dance frame, an arm sinks more than
# LIMIT rig units into the torso, head, legs or the other arm (an arm is 1.0 long). render/page.html measures this per frame.
import json, sys
LIMIT = 0.03
m = json.load(open(sys.argv[1] + '/meta.json')); N = {}; bad = 0
for k, v in m.items():
    if 'dance' not in k: continue
    d = int(k.split('dance')[1].split('_')[0]); N.setdefault(d, []).append((int(k.split('_')[-1]), v.get('clip', {})))
for d in sorted(N):
    fr = sorted(N[d], key=lambda t: t[0]); mx = max(fr, key=lambda t: t[1].get('max', 0)); over = [i for i, c in fr if c.get('max', 0) > LIMIT]; bad += len(over)
    print('dance %d: %2d frames, deepest %.3f %s (frame %d), over the limit: %d' % (d, len(fr), mx[1].get('max', 0), mx[1].get('worst', ''), mx[0], len(over)))
print('FAIL' if bad else 'no arm passes through the body in any frame'); sys.exit(1 if bad else 0)
