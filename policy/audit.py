"""Offline audit of the fixed V5 training records, with no ML packages needed."""
from pathlib import Path
import json,collections
ROOT=Path(__file__).resolve().parent
def ensure(condition, msg):
    if not condition:raise ValueError(msg)
def audit():
    split={}
    families=set()
    for k,n in [('train',36),('dev',12),('test',24)]:
        rows=json.loads((ROOT/(k+'.json')).read_text('utf8'))
        templates={tuple(sorted(x['headers'])) for x in rows}
        ensure(len(rows)==6*n and len(templates)==n and not templates&families,'模板拆分异常 '+k)
        ensure(len({x['id'] for x in rows})==len(rows),'编号重复')
        families.update(templates);split[k]=rows
    lines=(ROOT/'tool-sft.jsonl').read_text('utf8').splitlines()
    counts=collections.Counter()
    labels=collections.defaultdict(set)
    i=0
    for d in split['train']:
        past=[];checked=[]
        while True:
            m=json.loads(lines[i])['messages'];i+=1
            ensure([v['role'] for v in m]==['system','user','assistant'],'对话角色错误')
            q=json.loads(m[1]['content']);a=json.loads(m[2]['content'])
            ensure(set(q)=={'context','history'} and [c['name'] for c in q['context']['headers']]==d['headers'],'输入与原表不符')
            ensure([v['call'] for v in q['history']]==past,'历史动作顺序错误')
            ensure(not any(val.startswith('K') and val in m[1]['content'] for row in d['rows'] for val in row),'原始编号进入请求')
            labels[m[1]['content']].add(m[2]['content']);counts[a['action']]+=1
            if a['action']=='check':
                ensure(a['columns'] not in checked,'重复检查')
                checked.append(a['columns']);past.append(a)
            else:
                ensure((a['action']=='submit' and a['columns']==d['gold'] and a['columns'] in checked) or
                       (a['action']=='abstain' and d['gold'] is None),'终止动作与参考标签不符')
                break
    ensure(i==len(lines)==756 and counts=={'check':540,'submit':108,'abstain':108},'训练数量不符')
    conflicts=sum(len(s)>1 for s in labels.values())
    ensure(not conflicts,'相同输入存在互相矛盾的监督动作')
    return dict(templates=len(families),tables=sum(map(len,split.values())),steps=i,actions=dict(counts),unique_inputs=len(labels),conflicts=conflicts)
if __name__=='__main__':print(json.dumps(audit(),indent=2))
