const fs=require('node:fs'),path=require('node:path'),P=require('../dist/policy.js'),E=require('../dist/evidence.js');
const truth=require('./test.json'),weights=require('./weights.json');
function status(d,c){return c===null?'review':String(c)===String(d.gold)?'correct':'wrong'}
function summarize(rows){
 const s={correct:0,wrong:0,review:0,invalid:0,checks:0,stressWrong:0,normalWrong:0,solvableMiss:0};
 rows.forEach((r,i)=>{
  const d=truth[i],out=status(d,r.choice);s[out]++;
  if(r.invalid)s.invalid++;
  if(out==='wrong')s[d.stress?'stressWrong':'normalWrong']++;
  if(out==='review'&&d.gold)s.solvableMiss++;
  s.checks+=r.checks
 });
 return s
}
function run(){
 const reports=weights.map(({mode,seed,net,epoch,loss})=>{
  const rows=truth.map(({headers,rows})=>{
   const r=P.play({headers,rows},mode,net);
   return {choice:r.choice,invalid:r.invalid,checks:r.trace.filter(q=>q.call.action==='check').length}
  });
  return {mode,seed,epoch,loss,rows,s:summarize(rows)}
 });
 const rows=truth.map(({headers,rows})=>{const r=E.analyze(headers,rows);return {choice:r.columns,checks:r.checks.length}});
 reports.push({mode:'rule',seed:0,rows,s:summarize(rows)});
 return reports
}
if(require.main===module){
 const reports=run();console.table(reports.map(r=>({mode:r.mode,seed:r.seed,...r.s})));
 fs.writeFileSync(path.join(__dirname,'metrics.json'),JSON.stringify(reports,null,1));
 fs.writeFileSync(path.join(__dirname,'../dist/policy-data.js'),'const PolicyData='+JSON.stringify({truth,weights,reports})+';')
}
module.exports={status,summarize,run};
