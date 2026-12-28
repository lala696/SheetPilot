const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const llm=require('./llm.cjs'),data=require('./data/test.json');
const engine=require('../dist/engine.js'),before=require('./engine-v2.cjs');
const get=n=>fs.readFileSync(__dirname+'/../dist/'+n+'.js','utf8');
const live=new Function('Engine',get('mlp-data')+'\n'+get('mlp')+'\nreturn Neural')(engine);
const metrics=require('./results/training.json');
test('test families do not overlap training or validation templates',()=>{
 let groups=new Map();
 for(let split of ['train','dev','test']){
  const samples=require('./data/'+split+'.json');
  for(const d of samples){
   const key=d.headers.map(engine.norm).sort().join('|');
   if(groups.has(key))assert.equal(groups.get(key),d.family);groups.set(key,d.family)
  }
 }
 assert.equal(groups.size,68)
});
test('browser and Python agree on all 288 seed 17 decisions',()=>{
 let n=0;
 for(const m of metrics.filter(r=>r.seed===17))data.forEach((d,i)=>{
  const p=m.records[i];
  assert.deepEqual(live.predict(d.headers,m.mode).cols,p.score>=.78?p.choice:null);
  n++
 });assert.equal(n,288)
});
test('validation selection and held-out counts are reproducible',()=>{
 for(const r of metrics){
  assert.equal(r.threshold,[...r.grid].sort((a,b)=>b.utility-a.utility||a.wrong-b.wrong||b.t-a.t)[0].t);
  assert.equal(r.summary.correct+r.summary.wrong+r.summary.review,96)
 }
});
test('frozen refunds and estimates are never automatically accepted in V3',()=>{
 const h=['交易编号','支付金额','冻结退款金额','待审批款项'];
 assert.ok(before.classify(h)[2].ok);assert.ok(!engine.classify(h)[2].ok);
 assert.equal(engine.classify(['Order ID','Paid','Refund Estimate'])[2].index,-1);
});
test('prompt examples only use training templates',()=>{
 const q=llm.direct(['a','b','c'],true);
 assert.equal(q.length,10);assert.equal(llm.direct(['a'],false).length,2);
 assert.ok(!q.at(-1).content.includes('gold'));
 for(let i=1;i<9;i+=2)assert.ok(require('./data/train.json').some(t=>JSON.stringify(t.headers)===JSON.stringify(JSON.parse(q[i].content).headers)))
});
const mock=actions=>async (url,o)=>{
 const req=JSON.parse(o.body);assert.ok(!req.messages.at(-1).content.includes('gold'));
 return Response.json({choices:[{message:{content:JSON.stringify(actions.shift())}}],usage:{total_tokens:120}})
};
test('agent accumulates usage and checks before submitting',async()=>{
 const input={headers:['订单号','已退金额','支付金额'],rows:[['A1','10','150']]};
 const ans=await llm.predict(input,'agent','fixture',mock([{action:'check',columns:[1,3,2]},{action:'submit',columns:[1,3,2]}]));
 assert.deepEqual(ans.choice,[1,3,2]);assert.equal(ans.tokens,240);assert.equal(ans.calls,2);
 const bad=await llm.predict(input,'agent','fixture',mock([{action:'submit',columns:[1,3,2]}]));
 assert.equal(bad.choice,null);assert.ok(bad.error)
});
test('invalid direct output, explicit abstention and unavailable transport stay distinct',async()=>{
 const r=await llm.predict(data[0],'zero','fixture',mock([{columns:[1,1,3]}]));assert.ok(r.error);
 const q=await llm.predict(data[0],'few','fixture',mock([{columns:null}]));assert.equal(q.error,'');assert.equal(q.choice,null);
 await assert.rejects(llm.predict(data[0],'zero','fixture',async()=>{throw Error('unavailable')}));
 assert.equal(llm.summarize([q,r]).conditionalError,null)
});
test('metrics distinguish wrong rows and wrong families',()=>{
 const q=require('./results/baselines.json');
 const wrong=q.filter((r,i)=>r.hybrid&&String(r.hybrid)!==String(data[i].gold));
 assert.equal(wrong.length,3);assert.equal(new Set(wrong.map(r=>r.id.split('-')[0])).size,1)
});
