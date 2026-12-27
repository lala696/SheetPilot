"""Rebuild the README diagnostic chart from the paired evaluations."""
import json
from pathlib import Path
from statistics import mean

root = Path(__file__).resolve().parent
rows = json.loads((root/'policy/sensitivity.json').read_text('utf8'))
factors = [1, 2, 4, 8, 16]
def series(mode):
    points = []
    for f in factors:
        group = [r for r in rows if r['factor']==f and r['mode']==mode]
        assert sorted(r['seed'] for r in group)==[17,41,83]
        points.append(mean(r['correct'] for r in group))
    return points

def render():
    out = ['''<svg xmlns="http://www.w3.org/2000/svg" width="960" height="408" viewBox="0 0 960 408" role="img" aria-labelledby="title desc">
<title id="title">What happens when consistent orders multiply?</title>
<desc id="desc">Correct proposals on the same 36 synthetic tables, averaged over three seeds.</desc>
<rect width="960" height="408" fill="#f6f9f8" rx="16"/>
<g font-family="Segoe UI,Arial,sans-serif" fill="#152f32">
<text x="38" y="45" font-size="24" font-weight="bold">Correct proposals on 36 synthetic tables</text>
<text x="38" y="75" font-size="16" fill="#52666a">Same conflicts  ·  Mean over three training seeds</text>''']
    for n in [0,9,18,27,36]:
        y=324-n*5.6
        out.append(f'<path d="M80 {y}H876" stroke="#d5e0df"/><text x="61" y="{y+5}" font-size="15" text-anchor="end" fill="#59696b">{n}</text>')
    for i,f in enumerate(factors):
        out.append(f'<text x="{104+i*188}" y="354" text-anchor="middle" font-size="16">×{f}</text>')
    for mode,label,color,x in [('ratio','Conflict rate','#475eab',498),('flag','Rate + conflict indicator','#007759',682)]:
        out.append(f'<circle cx="{x}" cy="75" r="6" fill="{color}"/><text x="{x+14}" y="80" font-size="15" fill="{color}">{label}</text>')
        pts=[(104+i*188,324-n*5.6,n) for i,n in enumerate(series(mode))]
        coords=' '.join(f'{x},{y:.2f}' for x,y,n in pts)
        out.append(f'<polyline fill="none" stroke="{color}" stroke-width="3.5" points="{coords}"/>')
        for x,y,n in pts:
            offset=-13 if mode=='flag' or n<10 else 25
            out.append(f'<circle cx="{x}" cy="{y}" r="5.5" stroke="#fff" stroke-width="1.5" fill="{color}"/><text x="{x}" y="{y+offset}" font-size="16" text-anchor="middle" font-weight="bold" fill="{color}">{n:.2f}</text>')
    out.append('<text x="480" y="389" font-size="16" text-anchor="middle" fill="#52666a">Copies of each consistent row</text></g></svg>')
    return '\n'.join(out)
if __name__=='__main__':
    (root/'sensitivity.svg').write_text(render(),encoding='utf8')
