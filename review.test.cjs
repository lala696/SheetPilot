const assert=require('node:assert/strict'),test=require('node:test');
const R=require('./dist/review'),E=require('./dist/engine'),{create}=require('./server.cjs');
const cols=['订单号','实付金额','申请退款金额','货款退回','退款状态'];
const rows=[{r:['000022','159','159','0','审核中'],n:5},{r:['000023','99','99','29','部分退款'],n:7}];
const start=()=>R.session(cols,rows,E.classify(cols));
const act=(action,columns=[1,2,4])=>({action,columns});
test('evidence rows are kept local',()=>{
 const s=start(),r=s.offline();assert.deepEqual(r.cols,[1,2,4]);assert.deepEqual(r.detail.refs,[5,7]);
 assert.equal(r.detail.stats.refunded,1);assert.equal(r.detail.stats.pending,1);
 assert.ok(!JSON.stringify({context:s.context(),history:s.history}).includes('000022'));
 assert.ok(!JSON.stringify(s.history).includes('refs'))
});
test('forbid unverified recommendations and invalid selection',()=>{
 for(const c of [[1,2,3],[1,2,2],[0,2,4],[1,2,8],[2,1,4],[1,4,2]]){
  const s=start();assert.throws(()=>s.step(act('submit',c)));assert.ok(s.step(act('check',c)).result.errors.length);assert.throws(()=>s.step(act('submit',c)))
 }
});
test('reject extra keys, non-integers and unknown tools',()=>{
 for(const item of [{action:'submit',columns:[1,'2',4]},{action:'abstain',x:1},{action:'write'},null,{action:'profile',column:1.2},{action:'__proto__'}])assert.throws(()=>R.protocol(item))
});
test('nonconforming model output never reaches the workbench',async()=>{
 await assert.rejects(R.loop(start(),async()=>'<not json>'));await assert.rejects(R.loop(start(),async()=>act('submit')))
});
test('abstention is explicit',async()=>assert.equal((await R.loop(start(),async()=>({action:'abstain'}))).cols,null));
test('action budget stops repetition',async()=>{const s=start();await assert.rejects(R.loop(s,async()=>({action:'profile',column:1})));assert.equal(s.history.length,8)});
test('data warnings retain original row numbers',()=>{
 const s=R.session(cols,[{r:['','128','159','159','待审核'],n:11},{r:['id','10','20','15','未退款'],n:14}],E.classify(cols));
 const d=s.check([1,2,4]);assert.equal(d.stats.over,1);assert.equal(d.stats.positivePending,1);assert.equal(d.stats.invalid,1);assert.deepEqual(d.issues.map(x=>x.row),[11,14])
});
test('empty source column and missing required field cannot pass',()=>{
 const d=R.session(cols,[],E.classify(cols)).offline();assert.equal(d.cols,null);
 const h=['订单号','支付金额','预计退款金额'];assert.equal(R.session(h,rows,E.classify(h)).offline().cols,null)
});
test('loopback integration using a scripted inference adapter',async t=>{
 const actions=[{action:'profile',column:4},act('check',[1,2,3]),act('check'),act('submit')];
 const server=create(async(url,init)=>{
  if(url.endsWith('/models'))return Response.json({data:[{id:'test-only'},{id:'cloud-service'}]});
  const payload=JSON.parse(init.body);
  assert.equal(url,'http://127.0.0.1:11434/v1/chat/completions');
  assert.ok(!init.body.includes('000022'));assert.ok(!init.body.includes('审核中'));
  assert.equal(payload.messages[0].role,'system');
  return Response.json({choices:[{message:{content:JSON.stringify(actions.shift())}}]})
 });
 await new Promise((ok,no)=>server.once('error',no).listen(0,'127.0.0.1',ok));t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const post=(path,obj,origin=root)=>fetch(root+'/api/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(obj)});
 assert.equal((await fetch(root+'/')).status,200);assert.equal((await post('step',{},'http://other.invalid')).status,403);
 assert.deepEqual((await (await post('models',{})).json()).models,['test-only']);
 const s=start();const result=await R.loop(s,async q=>(await(await post('step',{model:'test-only',...q})).json()).action);
 assert.deepEqual(result.cols,[1,2,4]);assert.equal(s.history.length,4);assert.equal(actions.length,0)
});
