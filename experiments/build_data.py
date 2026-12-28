"""Create synthetic files, labels and fixed split manifests. No test data in the training inputs."""
from pathlib import Path
import json, random, collections, re

ROOT=Path(__file__).resolve().parent
def dump(f,obj):
    (ROOT/'data'/f).write_text(json.dumps(obj,ensure_ascii=False,indent=1),encoding='utf8')
def norm(h):return re.sub(r'[\s_]','',h.lower())

def generate():
    groups={s:[] for s in ('train','dev','test')}
    seen=set()
    for line in (ROOT/'templates.txt').read_text(encoding='utf8').splitlines():
        if not line or line.startswith('#'):continue
        if line.startswith('['):
            split=line.strip('[]')
            continue
        cols=[]
        for i,h in enumerate(line.split('|')):
            if h=='-':continue
            k=i if i<3 else 3
            if h[1:2]==':':k,h=int(h[0]),h[2:]
            cols.append((h,k))
        key=tuple(sorted(norm(h) for h,k in cols))
        assert key not in seen,key
        seen.add(key)
        groups[split].append(cols)
    assert list(map(len,groups.values()))==[24,12,32]
    for split,templates in groups.items():
        data=[]
        for n,cols in enumerate(templates,1):
            family=f"{split[0].upper()}{n:02}"
            rnd=random.Random(23000+ord(split[0])*113+n)
            gold_ok=all(sum(t==k for _,t in cols)==1 for k in range(3))
            ordered=list(range(len(cols)));rnd.shuffle(ordered)
            layouts=[ordered,ordered[::-1],ordered[1:]+ordered[:1]]
            vals=[]
            for j in range(6):
                paid=str([89,49,128,169,199,99][j])
                refund=str([0,49,0,25,0,0][j])
                row=[]
                for h,role in cols:
                    v=[f"SP{n:03}{j:04}",paid,refund][role] if role<3 else None
                    if role==3:
                        if norm(h)=='退款状态':v='已退款' if refund!='0' else '无退款'
                        elif re.search('金额|款项|额|paid|refund|amount|total|gross|价|cost',h,re.I):v=str([39,49,78,49,0,0][j])
                        elif re.search('日期|时间|date|time',h,re.I):v=f'2025-08-{10+j}'
                        else:v=f'类别{j%3+1}'
                    row.append(v)
                vals.append(row)
            for j,order in enumerate(layouts):
                labels=[cols[i][1] for i in order]
                rec={'id':family+'-'+str(j),'family':family,
                     'headers':[cols[i][0] for i in order],
                     'rows':[[r[i] for i in order] for r in vals],
                     'gold':[labels.index(k)+1 for k in range(3)] if gold_ok else None}
                if split=='train':rec['roles']=labels
                data.append(rec)
        dump(split+'.json',data)
        print(split,len(templates),len(data),sum(d['gold'] is None for d in data))
    # Optional supervised records for external LLM training. Only the training split.
    examples=[]
    for d in json.loads((ROOT/'data/train.json').read_text(encoding='utf8')):
        examples.append({'messages':[{'role':'system','content':(ROOT/'task.txt').read_text(encoding='utf8').strip()},
            {'role':'user','content':json.dumps({'headers':d['headers']},ensure_ascii=False)},
            {'role':'assistant','content':json.dumps({'columns':d['gold']})}]})
    (ROOT/'data/train-sft.jsonl').write_text('\n'.join(json.dumps(x,ensure_ascii=False) for x in examples)+'\n',encoding='utf8')

if __name__=='__main__':generate()
