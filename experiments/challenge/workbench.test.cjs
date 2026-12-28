// Headless functional check of the static scripts. No browser or network needed.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../../dist',f),'utf8');
test('workbench applies supported suggestions, refuses ambiguous tables and respects manual choices',()=>{
 const script=[...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m=>read(m[1])).join('\n');
 const nodes={},document={querySelectorAll:()=>[],getElementById:id=>nodes[id]??={innerHTML:'',scrollIntoView(){},getBoundingClientRect(){return {left:0}},showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 new Function('document','assert',script+`
 navigate('lab');assert.ok(app.innerHTML.includes('同表头实验'));
 for(const d of ChallengeData.records){
  changeGroup(d.kind);casePick(d.id);assert.ok(!app.innerHTML.includes('undefined'));
  useCase4();assert.equal(body.length,10);assert.deepEqual(reviewRun.out.cols,d.gold,d.id);
  if(d.gold){acceptReview();applySuggestion();assert.ok(mapping.every(m=>m.ok));assert.deepEqual(mapping.map(m=>m.index+1),d.gold)}
 }
 const pair=ChallengeData.records.filter(d=>d.family==='P1');
 casePick(pair[0].id);useCase4();navigate('work');
 selectColumn(2,pair[1].gold[2]-1);startReview();assert.equal(reviewRun.out.cols,null);
 `)(document,assert)
});
