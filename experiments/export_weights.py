"""Export one pre-specified training seed for browser inference."""
import numpy as np,json
from pathlib import Path
root=Path(__file__).resolve().parent
def get(name):
    with np.load(root/'weights'/f'17-{name}.npz') as z:
        return {k:z[k] for k in z.files}
w=get('frozen');a=get('lora');f=get('full')
def flat(x):
    return [round(float(v),7) for v in x.flatten()]
out=dict(frozen={k:flat(x) for k,x in w.items()},full={k:flat(x) for k,x in f.items()},delta=flat(a['A']@a['B']))
(root.parent/'dist/mlp-data.js').write_text('const Learned='+json.dumps(out,separators=(',',':'))+';',encoding='utf8')
