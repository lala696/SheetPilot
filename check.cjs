// Run with Node 22+ in the root of the project.
const test=require('node:test'),assert=require('node:assert/strict');
const Engine=require('./dist/engine.js'),IO=require('./dist/io.js'),cases=require('./benchmark/cases.json');
test('same test suite in the demo and in Python',()=>{
 const code=require('fs').readFileSync('dist/cases.js','utf8');
 assert.deepEqual(JSON.parse(code.split('=')[1].split(';')[0]),cases)
});
test('fixed regression counts',()=>{
 const rows=Engine.run(cases,.78);
 assert.equal(rows.length,144);
 assert.deepEqual([0,1,2].map(k=>['correct','wrong','review'].map(s=>rows.filter(r=>r.k===k&&r.status===s).length)),[[23,16,9],[27,0,21],[33,0,15]])
});
test('pending amount is never treated as refund',()=>{
 const out=Engine.classify(['订单号','实付金额','申请退款金额','货款退回']);
 assert.equal(out[2].index,3);assert.equal(out[2].ok,false);
 assert.equal(Engine.classify(['订单号','实付金额','申请退款金额'])[2].index,-1)
});
test('duplicates need human review',()=>assert.ok(!Engine.classify(['流水号','订单号','实付金额','退款金额'])[0].ok));
test('threshold changes actually affect coverage',()=>assert.ok(Engine.run(cases,1).filter(x=>x.k===2&&x.status==='review').length>15));
test('quoted cells and line breaks',()=>assert.deepEqual(IO.csv('id,product,paid\r\n001,"a,b\nc",20'),[['id','product','paid'],['001','a,b\nc','20']]));
test('Excel column coordinates',()=>assert.deepEqual([0,25,26,255].map(IO.col),['A','Z','AA','IV']));
test('XLSX export preserves literal text',async()=>{
 const f=IO.xlsx([['订单号','实付金额'],['000012','98'],['=1+1','29']],[1]);
 const s=await f.text();assert.ok(s.includes('000012')&&s.includes('=1+1')&&!s.includes('<f>')&&s.includes('<v>98</v>'))
})
