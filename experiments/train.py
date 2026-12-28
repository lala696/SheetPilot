"""CPU-only classifier experiment. No language-model weights or inference are used here."""
from pathlib import Path
import json, re, unicodedata, zlib, time
import numpy as np

ROOT=Path(__file__).resolve().parent
D,H,R=512,32,4
SEEDS=[17,41,83]
GRID=[.40,.50,.60,.70,.80,.90,.95,.99]
def load(name):return json.loads((ROOT/'data'/(name+'.json')).read_text(encoding='utf8'))
def norm(s):return re.sub(r'[\s_]','',unicodedata.normalize('NFKC',s).lower())
def vector(s):
    s='^'+norm(s)+'$'
    out=np.zeros(D)
    for size in range(1,4):
        for i in range(len(s)-size+1):
            out[zlib.crc32(s[i:i+size].encode())%D]=1.
    return out/np.linalg.norm(out)
def softmax(z):
    x=np.exp(z-z.max(1,keepdims=True))
    return x/x.sum(1,keepdims=True)

def fit(X,Y,base,seed,mode):
    """Full batch Adam. LoRA changes the input projection only; biases and head stay frozen."""
    rng=np.random.default_rng(seed)
    p={k:v.copy() for k,v in base.items()}
    if mode=='lora':
        p.update(A=rng.normal(0,.04,(D,R)),B=np.zeros((R,H)))
        keys=['A','B']
    else:keys=list(p)
    m={k:np.zeros_like(p[k]) for k in keys}
    v={k:np.zeros_like(p[k]) for k in keys}
    steps,lr=(80,.025) if mode=='base' else (45,.012)
    log=[]
    for i in range(1,steps+1):
        weight=p['W']+p['A']@p['B'] if mode=='lora' else p['W']
        T=np.tanh(X@weight+p['b'])
        scores=softmax(T@p['V']+p['c'])
        if i==1 or i%5==0:log.append([i,float(-np.mean(np.sum(Y*np.log(scores+1e-12),axis=1)))])
        delta=(scores-Y)/len(X)
        g=(delta@p['V'].T)*(1.-T*T)
        dW=X.T@g
        grad={'W':dW,'b':g.sum(0),'V':T.T@delta,'c':delta.sum(0)}
        if mode=='lora':
            grad['A']=dW@p['B'].T
            grad['B']=p['A'].T@dW
        for k in keys:
            m[k]=.9*m[k]+.1*grad[k]
            v[k]=.999*v[k]+.001*grad[k]**2
            p[k]-=lr*(m[k]/(1-.9**i))/(np.sqrt(v[k]/(1-.999**i))+1e-8)
    if mode=='lora':
        assert all(np.array_equal(base[k],p[k]) for k in base)
    return p,log,sum(p[k].size for k in keys)
def predict(p,X):
    w=p['W']+p['A']@p['B'] if 'A' in p else p['W']
    return softmax(np.tanh(X@w+p['b'])@p['V']+p['c'])
def candidate(probs):
    # A second strong candidate creates ambiguity. Ranking is independent of column order.
    out=[];conf=1.
    for k in range(3):
        ids=np.argsort(-probs[:,k],kind='stable')
        i=ids[0];s=probs[i,k]
        if probs[i].argmax()!=k or s-probs[ids[1],k]<.15 or probs[ids[1],k]>.60:return None,0.
        out.append(int(i+1));conf=min(conf,float(s))
    return (out,conf) if len(set(out))==3 else (None,0.)
def score(p,data):
    out=[]
    for d in data:
        X=np.vstack([vector(h) for h in d['headers']])
        a,prob=candidate(predict(p,X))
        out.append({'id':d['id'],'choice':a,'score':prob})
    return out
def count(records,data,t):
    correct=wrong=0
    for rec,d in zip(records,data):
        assert rec['id']==d['id']
        if rec['choice'] and rec['score']>=t:
            if rec['choice']==d['gold']:correct+=1
            else:wrong+=1
    return dict(t=t,correct=correct,wrong=wrong,review=len(data)-correct-wrong,utility=correct-5*wrong)
def calibrate(records,dev):
    grid=[count(records,dev,t) for t in GRID]
    best=max(grid,key=lambda v:(v['utility'],-v['wrong'],v['t']))
    return best['t'],grid
def xy(pairs):
    return np.stack([vector(h) for h,k in pairs]),np.eye(4)[[k for h,k in pairs]]

def run():
    origin=load('base')
    baseX,baseY=xy([(h,k) for k,names in enumerate(origin) for h in names])
    train,dev=load('train'),load('dev')
    # Repeated column permutations are not additional supervised examples.
    unique=sorted({(h,k) for d in train for h,k in zip(d['headers'],d['roles'])})
    assert len({norm(x) for x,k in unique})==len({(norm(x),k) for x,k in unique})
    X,Y=xy(unique);print('pretrain labels:',len(baseX),'train pairs:',len(X))
    frozen=[]
    for seed in SEEDS:
        rng=np.random.default_rng(seed)
        init=dict(W=rng.normal(0,.06,(D,H)),b=np.zeros(H),V=rng.normal(0,.15,(H,4)),c=np.zeros(4))
        base,base_curve,total=fit(baseX,baseY,init,seed,'base')
        for mode in ['frozen','full','lora']:
            p,curve,params=(base,base_curve,0) if mode=='frozen' else fit(X,Y,base,seed,mode)
            dest=ROOT/'weights'/f'{seed}-{mode}.npz'
            np.savez_compressed(dest,**({k:p[k] for k in ['A','B']} if mode=='lora' else p))
            threshold,grid=calibrate(score(p,dev),dev)
            frozen.append((dict(seed=seed,mode=mode,threshold=threshold,grid=grid,params=params,total=total,loss=curve),p))
    # No test label is read until all thresholds and training runs have been fixed.
    test=load('test');report=[]
    for meta,p in frozen:
        rec=score(p,test)
        summary=count(rec,test,meta['threshold'])
        print(meta['seed'],meta['mode'],meta['params'],summary)
        report.append(dict(**meta,records=rec,summary=summary))
    (ROOT/'results/training.json').write_text(json.dumps(report,indent=1),encoding='utf8')
if __name__=='__main__':run()
