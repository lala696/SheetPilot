const fs=require('node:fs'),path=require('node:path'),cases=require('./cases.json'),truth=require('./answers.json');
const direct=require('./header-decisions.json'),tool=require('./tool-decisions.json'),{session}=require('./session.cjs');
const Evidence=require('../../dist/evidence.js'),Engine=require('../../dist/engine.js');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function classify(gold,pred){
 if(pred===null)return gold===null?'necessary':'missed';
 return same(pred,gold)?'correct':'wrong'
}
function stats(rows,k){
 const s={correct:0,wrong:0,necessary:0,missed:0};
 for(const d of rows)s[classify(d.gold,d.p[k])]++;
 return {...s,total:rows.length,review:s.necessary+s.missed};
}
function replay(d,trace){
 const s=session(d);let pred=null,done=false;
 for(const a of trace){
  if(done)throw Error('action after terminal');
  s.step(a);
  if(a.action==='abstain')done=true;
  if(a.action==='submit'){pred=a.columns;done=true}
 }
 if(!done)throw Error('unfinished');
 return {pred,history:s.history};
}
function run(){
 return cases.map((d,i)=>{
  const {pred,history}=replay(d,tool[i]),local=Evidence.analyze(d.headers,d.rows);
  const m=Engine.classify(d.headers),ref=m.every(x=>x.ok)?m.map(x=>x.index+1):null;
  const p={v3:ref,headers:direct[i],tools:pred,rule:local.columns};
  return {...d,...truth[d.id],p,history}
 })
}
if(require.main===module){
 const records=run(),summary=Object.fromEntries(['v3','headers','tools','rule'].map(k=>[k,stats(records,k)]));
 const out={records,summary};
 fs.writeFileSync(path.join(__dirname,'results.json'),JSON.stringify(out,null,2));
 fs.writeFileSync(path.join(__dirname,'../../dist/challenge-data.js'),'const ChallengeData='+JSON.stringify(out)+';');
 console.log(summary);
 console.log('tool actions',records.reduce((n,d)=>n+d.history.length,0));
}
module.exports={run,stats,replay,classify};
