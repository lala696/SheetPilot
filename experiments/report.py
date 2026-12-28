from pathlib import Path
import statistics, json, csv
ROOT=Path(__file__).resolve().parent
out=ROOT/'results'
def read(f):return json.loads((ROOT/f).read_text(encoding='utf8'))
def write_csv(name,rows):
    with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader();w.writerows(rows)

def build():
    test=read('data/test.json')
    runs=read('results/training.json')
    baseline=read('results/baselines.json')
    trace=[];summary=[];items=[]
    def add(mode,seed,params,cutoff,results,policy):
        assert len(results)==len(test)
        decisions=[]
        for d,r in zip(test,results):
            assert d['id']==r['id']
            a=r.get('choice') if cutoff is None or r['score']>=cutoff else None
            status='review' if not a else 'correct' if d['gold']==a else 'wrong'
            trace.append(dict(policy=policy,mode=mode,seed=seed,id=d['id'],family=d['family'],headers=' / '.join(d['headers']),
                 expected=json.dumps(d['gold']),predicted=json.dumps(a),status=status))
            decisions.append(a)
        parts=trace[-len(test):]
        c,w,q=[sum(r['status']==s for r in parts) for s in ['correct','wrong','review']]
        summary.append(dict(mode=mode,policy=policy,seed=seed,params=params,threshold=cutoff,n=len(test),
             correct=c,wrong=w,review=q,coverage=round((c+w)/len(test),5),error_given_pass=round(w/(c+w),5) if c+w else None,
             missed_valid=sum(d['gold'] is not None and not a for d,a in zip(test,decisions)),
             wrong_families=len({r['family'] for r in parts if r['status']=='wrong'})))
        items.append({**summary[-1],'p':decisions})
    for key in ['substring','exact','hybrid']:
        add(key,None,None,None,[dict(id=r['id'],choice=r[key]) for r in baseline],'fixed')
    for r in runs:
        add(r['mode'],r['seed'],r['params'],r['threshold'],r['records'],'dev')
        add(r['mode'],r['seed'],r['params'],.78,r['records'],'shared')
    write_csv('metrics.csv',summary);write_csv('predictions.csv',trace)
    write_csv('dev-sweep.csv',[dict(mode=r['mode'],seed=r['seed'],**z) for r in runs for z in r['grid']])
    data={'cases':[{k:d[k] for k in ('id','headers','gold')} for d in test],'runs':items}
    (ROOT.parent/'dist/study-data.js').write_text('const StudyData='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';',encoding='utf8')
    for mode in ['frozen','full','lora']:
        for pol in ['dev','shared']:
            rr=[r for r in summary if r['mode']==mode and r['policy']==pol]
            print(mode,pol,[(r['correct'],r['wrong'],r['review']) for r in rr])
if __name__=='__main__':build()
