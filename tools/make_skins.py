# Writes one render job per extra skin: the shooter's sixteen frames and all the dance frames, on another character of the
# Blocky Characters pack. Every character in the pack has the same rig, so the poses carry over unchanged.
# Usage: make_skins.py <hero job.json> <dance job.json> <skins.json> <out dir for the job files>
import json, os, sys
hero = json.load(open(sys.argv[1]))[0]; dance = json.load(open(sys.argv[2]))[0]; skins = json.load(open(sys.argv[3])); out = sys.argv[4]
os.makedirs(out, exist_ok=True)
for s in skins:
    sets = []
    for src in (hero, dance):
        cfg = dict(src['cfg']); cfg['char'] = os.path.dirname(cfg['char']) + '/' + s['char'] + '.glb'
        sets.append({'name': 'hero', 'cfg': cfg})
    json.dump(sets, open(os.path.join(out, 'job_skin_%s.json' % s['id']), 'w'))
    print(s['id'], s['char'], sum(len(x['cfg']['frames']) for x in sets), 'frames')
