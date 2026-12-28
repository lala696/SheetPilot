"""Imitate check / submit / abstain actions. Model selection uses dev loss only."""
import numpy as np, json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
read=lambda part: json.loads((ROOT/(part+'-steps.json')).read_text('utf8'))
def arrays(rows,mode):
    return np.array([r['x'][mode] for r in rows]),np.eye(5)[[r['y'] for r in rows]]
def fit(mode,seed,tr,dv):
    rng=np.random.default_rng(seed)
    x,y=arrays(tr,mode);xd,yd=arrays(dv,mode)
    params=[rng.normal(0,.28,(24,32)),np.zeros(32),rng.normal(0,.24,(32,5)),np.zeros(5)]
    m=[np.zeros_like(w) for w in params];v=[w.copy() for w in m]
    def forward(a):
        w,b,z,c=params
        h=np.maximum(a@w+b,0)
        logits=h@z+c
        exp=np.exp(logits-logits.max(axis=1,keepdims=True))
        return h,exp/exp.sum(axis=1,keepdims=True)
    def loss(a,b):
        return float(-np.log((forward(a)[1]*b).sum(axis=1).clip(1e-12)).mean())
    best=1e10;steps=0;curve=[]
    for epoch in range(1,81):
        for idx in np.array_split(rng.permutation(len(x)),12):
            steps+=1
            h,p=forward(x[idx])
            d=(p-y[idx])/len(idx);dh=(d@params[2].T)*(h>0)
            grads=[x[idx].T@dh,dh.sum(0),h.T@d,d.sum(0)]
            for j,g in enumerate(grads):
                m[j]=.9*m[j]+.1*g;v[j]=.999*v[j]+.001*g*g
                params[j]-=.008*(m[j]/(1-.9**steps))/(np.sqrt(v[j]/(1-.999**steps))+1e-8)
        score=loss(xd,yd)
        curve.append([loss(x,y),score])
        if score<best:
            best=score;chosen=epoch;net=[a.tolist() for a in params]
    return dict(mode=mode,seed=seed,epoch=chosen,loss=best,curve=curve,net=net)
if __name__=='__main__':
    tr,dv=read('train'),read('dev')
    out=[]
    for mode in ['blind','ratio','flag']:
        for seed in [17,41,83]:
            r=fit(mode,seed,tr,dv)
            print(mode,seed,r['epoch'],round(r['loss'],5))
            out.append(r)
    (ROOT/'weights.json').write_text(json.dumps(out,allow_nan=False),encoding='utf8')
