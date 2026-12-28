const test=require('node:test'),assert=require('node:assert/strict');
const {run,stats}=require('./score.cjs'),{collect,evaluate}=require('./run.cjs');
const Evidence=require('../../dist/evidence.js');
const rows=run(),pairs=rows.filter(x=>x.kind==='pair');
test('8 paired templates preserve every value except the swapped refund columns',()=>{
 const groups=new Set(pairs.map(d=>d.family));
 assert.equal(groups.size,8);assert.equal(new Set(rows.map(d=>d.family)).size,20);
 for(const group of groups){
  const twins=pairs.filter(x=>x.family===group);assert.equal(twins.length,2);
  const [a,b]=twins;assert.deepEqual(a.headers,b.headers);assert.deepEqual(a.p.v3,b.p.v3);
  const x=a.gold[2]-1,y=b.gold[2]-1;assert.notEqual(x,y);
  assert.deepEqual(a.rows.map(r=>{const z=r.slice();z[x]=r[y];z[y]=r[x];return z}),b.rows)
 }
});
test('all recorded calls replay and offline results are reproducible',()=>{
 assert.deepEqual(rows,require('./results.json').records);
 assert.equal(rows.reduce((n,d)=>n+d.history.length,0),72);
 for(const m of ['tools','rule'])assert.deepEqual(stats(rows,m),{correct:20,wrong:0,necessary:8,missed:0,total:28,review:8});
 assert.equal(stats(rows,'headers').correct,4);assert.equal(stats(rows,'v3').correct,3);
});
test('abstain on unavailable, unknown, duplicated or underrepresented status',()=>{
 const d=pairs[0],j=d.headers.findIndex(s=>/状态|status/i.test(s));
 assert.ok(j>=0);
 for(const states of [d.rows.map(()=>''),d.rows.map((r,i)=>i?'已退款':'未退款'),d.rows.map((r,i)=>i?r[j]:'?')]){
  const changed=d.rows.map((r,i)=>{const t=r.slice();t[j]=states[i];return t});
  assert.equal(Evidence.analyze(d.headers,changed).columns,null)
 }
 assert.equal(Evidence.analyze([...d.headers,d.headers[j]],d.rows.map(r=>[...r,r[j]])).columns,null);
});
const fake=async(url,{body})=>{
 assert.equal(url,'http://127.0.0.1:11434/v1/chat/completions');
 const q=JSON.parse(JSON.parse(body).messages.at(-1).content);
 assert.ok(!('gold' in q));assert.ok(!Array.isArray(q.rows));
 return {ok:true,json:async()=>({choices:[{message:{content:q.context?'{"action":"abstain"}':'{"columns":null}'}}]})}
};
test('scripted transport checks integration only, cannot import partial/forged scores',async()=>{
 const data=await collect('test','zero,few,agent',fake);
 data.runs[0].s={correct:28};
 for(const m of evaluate(data).runs){assert.equal(m.s.correct,0);assert.equal(m.s.review,28);assert.equal(m.s.invalid,0)}
 for(const edit of [a=>a.pop(),a=>a[1]=a[0],a=>a[0].choice=[1,1,2],a=>a[0].choice=[1,2,999],a=>a[0].ms=-2,a=>a[0].id='unknown']){
  const t=structuredClone(data);edit(t.runs[0].rows);assert.throws(()=>evaluate(t))
 }
 await assert.rejects(()=>collect('test','agent',async()=>{throw Error('offline')}),/offline/);
});

