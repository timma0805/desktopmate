"""Download finished generations listed in a saved status result.  python tools/fetch_gen.py status.json out_dir id=name ..."""
import json, sys, subprocess, concurrent.futures as cf
raw = open(sys.argv[1], encoding='utf8').read(); d = json.JSONDecoder().raw_decode(raw[raw.index('{'):])[0]; out = sys.argv[2]; N = dict(a.split('=') for a in sys.argv[3:])
print(d['status_counts'])
def go(l):
    n = N.get(l['generation_id'])
    if n: subprocess.run(['curl', '-sL', '-m', '50', '-o', f'{out}/{n}.png', l['download_url']]); return n
print([x for x in cf.ThreadPoolExecutor(12).map(go, d['generation_links']) if x])
