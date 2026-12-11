"""Inject assets/frames.json into the page, stamp the page with the version of its sprite sheets, and write version.json beside it.
Usage: python3 -I build_html.py <src.html> <frames.json> <out.html>
version.json ({"build": N, "assets": "<hash>"}) is what a page on the game's own site reads to learn that a newer build is live."""
import sys, json, re, os, glob, hashlib
src, fr, out = sys.argv[1:4]
s = open(src, encoding='utf-8').read()
data = json.dumps(json.load(open(fr)), separators=(',', ':'))
n = len(re.findall(r'/\*DATA\*/.*?/\*DATA\*/', s, flags=re.S))
assert n == 1, n
s = re.sub(r'/\*DATA\*/.*?/\*DATA\*/', lambda m: data, s, flags=re.S)
# the version of the set: every sprite sheet, backdrop and the frame table, by content
ad = os.path.dirname(os.path.abspath(fr)); h = hashlib.sha1()
for f in sorted(glob.glob(os.path.join(ad, '*.png')) + [os.path.abspath(fr)]):
    h.update(os.path.basename(f).encode()); h.update(open(f, 'rb').read())
av = h.hexdigest()[:10]
if '/*AV*/' in s:
    assert len(re.findall(r"/\*AV\*/'[0-9a-f]*'/\*AV\*/", s)) == 1
    s = re.sub(r"/\*AV\*/'[0-9a-f]*'/\*AV\*/", "/*AV*/'%s'/*AV*/" % av, s)
open(out, 'w', encoding='utf-8').write(s)
m = re.search(r'\bBUILD = (\d+)', s)
if m: json.dump({'build': int(m.group(1)), 'assets': av}, open(os.path.join(os.path.dirname(os.path.abspath(out)), 'version.json'), 'w'))
print('wrote', out, len(s), 'bytes; assets', av, 'build', m.group(1) if m else '?')
