const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../dist/policy.js'),E=require('../dist/evidence.js');
const {run}=require('./score.cjs'),{sensitivity}=require('./sensitivity.cjs');
const tr=require('./train.json'),dv=require('./dev.json'),tt=require('./test.json');
const {build}=require('./teach.cjs'),fs=require('node:fs'),path=require('node:path');
test('72 disjoint templates and six scenarios per template',()=>{
 const seen=new Set();
 for(const [arr,count] of [[tr,36],[dv,12],[tt,24]]){
  const families=new Set(arr.map(d=>d.family));assert.equal(families.size,count);
  for(const k of families){
   const group=arr.filter(d=>d.family===k);
   assert.equal(group.length,6);assert.equal(group.filter(d=>d.gold).length,3);
   const key=JSON.stringify(group[0].headers.slice().sort());
   assert.ok(!seen.has(key));seen.add(key)
  }
 }
 assert.equal(tt.filter(d=>d.stress).length,72)
});
test('expert actions match cold replay and contain no row values or answer keys',()=>{
 const {messages,examples}=build(tr);
 assert.equal(messages.length,756);assert.deepEqual(examples,require('./train-steps.json'));
 assert.deepEqual(messages,fs.readFileSync(path.join(__dirname,'tool-sft.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s)));
 for(const row of messages){
  const s=row.messages[1].content;assert.doesNotMatch(s,/gold|family|K\d{3}-|stress/);
  assert.ok(JSON.parse(s).history.length<=3)
 }
});
test('ground truth follows declared uniqueness rule; no unobserved row statistics before checking',()=>{
 for(const d of [...tr,...dv,...tt]){
  const env=P.setup(d);
  assert.deepEqual(E.analyze(d.headers,d.rows).columns,d.gold);
  assert.deepEqual(P.features(env,'flag'),P.features(P.setup({headers:d.headers,rows:[]}),'flag'));
  assert.throws(()=>P.step(env,1));
 }
});
test('all 9 checkpoints and program reproduce reported test decisions',()=>{
 const stats=run();assert.deepEqual(stats,require('./metrics.json'));
 for(const r of stats)assert.equal(r.s.correct+r.s.wrong+r.s.review,144)
});
test('adding clean orders preserves conflict counts and labels on all paired cases',()=>{
 for(const d of tt.filter(d=>!d.stress&&d.gold)){
  const base=E.analyze(d.headers,d.rows),ext=P.expand(d,16);
  const out=E.analyze(ext.headers,ext.rows);
  assert.deepEqual(out.columns,d.gold);assert.deepEqual(out.checks.map(r=>r.mismatch),base.checks.map(r=>r.mismatch))
 }
 assert.deepEqual(sensitivity(),require('./sensitivity.json'))
});
test('transport stub tests protocol only, distinguishes invalid output and partial evaluation',async()=>{
 const {runMode}=require('./eval.cjs');
 const send=async(_url,{body})=>{
  const msg=JSON.parse(body).messages.at(-1).content;assert.doesNotMatch(msg,/gold|family|K\d{3}-|stress/);
  return {ok:true,json:async()=>({choices:[{message:{content:msg.includes('"context"')?'{"action":"abstain"}':'bad'}}],usage:{total_tokens:12}})}
 };
 for(const m of ['zero','few','agent','sft-agent']){
  const r=await runMode(m,'fixture',send,2);
  assert.equal(r.complete,false);assert.equal(r.meanTokens,12);assert.equal(r.invalid,m.endsWith('agent')?0:2)
 }
 await assert.rejects(()=>runMode('agent','fixture',async()=>{throw Error('offline')},1),/offline/)
});
