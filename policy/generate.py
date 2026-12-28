"""Build disjoint synthetic table families. Ground truth is defined by construction."""
from pathlib import Path
import json, random, itertools
ROOT=Path(__file__).resolve().parent
ids=['订单号','订单编号','交易编号','Order ID','Order No','收银单号']
paid=['支付金额','实付金额','买家实付','实收金额','Amount Paid','付款合计']
refund=['退款','退回值','实退','Refund','Credit','返款','售后金额','返还款','回款']
status=['退款状态','售后状态','Refund Status']
regions=['门店','渠道','区域','品类','Region','班次']
rng=random.Random(50703)
combos=list(itertools.product(ids,paid,refund,status))
rng.shuffle(combos)
seen=set()
for split,count,letter in [('train',36,'A'),('dev',12,'B'),('test',24,'C')]:
    items=[]
    for i in range(count):
        a,b,c,s=combos.pop()
        k=2+i%2
        names=[a,b]+[c+'_'+v for v in 'XYZ'[:k]]+[s,regions[i%6]]
        family=letter+str(i+1).zfill(2)
        key=tuple(sorted(names));assert key not in seen;seen.add(key)
        layout=list(range(len(names)));rng.shuffle(layout)
        headers=[names[j] for j in layout]
        for rep,kind in enumerate(['one','one','one','tie','none','weak']):
            n=rng.choice([8,10,12,16])
            stress=split=='test' and i%4 in [2,3]
            if stress:n=rng.choice([40,56,80])
            good=[rep%k] if kind=='one' else ([0,1] if kind=='tie' else ([0] if kind=='weak' else []))
            pos=rng.sample(range(n),n//2)
            if kind=='weak' and i%3==0:pos=pos[:1]
            flips=[set(rng.sample(range(n),1 if stress else rng.randint(2,min(5,n//2)))) for _ in range(k)]
            rows=[]
            for r in range(n):
                p=rng.randrange(60,700)
                success=r in pos
                state=rng.choice(['已退款','部分退款','refunded']) if success else rng.choice(['未退款','审核中','pending'])
                if kind=='weak' and i%3==1 and r==1:state='待确认'
                if kind=='weak' and i%3==2:state=''
                amounts=[]
                for j in range(k):
                    nonzero=success if j in good or r not in flips[j] else not success
                    amounts.append(str(rng.randint(1,p)) if nonzero else '0')
                row=[f'K{rng.randrange(100,999)}-{r:03}',str(p),*amounts,state,'G'+str(r%5)]
                rows.append([row[z] for z in layout])
            gold=[layout.index(z)+1 for z in (0,1,2+good[0])] if kind=='one' else None
            items.append(dict(id=family+'-'+str(rep+1),family=family,kind=kind,stress=stress,headers=headers,rows=rows,gold=gold))
    rng.shuffle(items)
    (ROOT/(split+'.json')).write_text(json.dumps(items,ensure_ascii=False,separators=(',',':')),encoding='utf8')
    print(split,count,len(items))
