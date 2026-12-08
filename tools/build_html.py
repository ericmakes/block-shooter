"""Inject assets/frames.json into the page. Usage: python3 -I build_html.py <src.html> <frames.json> <out.html>"""
import sys, json, re
src, fr, out = sys.argv[1:4]
s = open(src, encoding='utf-8').read()
data = json.dumps(json.load(open(fr)), separators=(',', ':'))
n = len(re.findall(r'/\*DATA\*/.*?/\*DATA\*/', s, flags=re.S))
assert n == 1, n
s = re.sub(r'/\*DATA\*/.*?/\*DATA\*/', lambda m: data, s, flags=re.S)
open(out, 'w', encoding='utf-8').write(s)
print('wrote', out, len(s), 'bytes')
