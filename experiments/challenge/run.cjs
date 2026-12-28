// Run from the root. Only synthetic inputs enter predict(). Score after collection.
const fs=require('node:fs'),path=require('node:path');
const {predict}=require('../llm.cjs'),cases=require('./cases.json');
const validator=require('../../dist/challenge-validator.js');
async function collect(model,methods='zero,few,agent',send=fetch){
 const modes=methods.split(',');
 if(!model||!/^[A-Za-z0-9._:/-]{1,140}$/.test(model)||/cloud/i.test(model)||new Set(modes).size!==modes.length||modes.some(m=>!['zero','few','agent','sft','sft-agent'].includes(m)))throw Error('Usage: node experiments/challenge/run.cjs MODEL zero,few,agent');
 const out={schema:'sheetpilot-v4',model,runs:[]};
 for(const mode of modes){
  const rows=[];
  for(const {id,headers,rows:values} of cases){
   const r=await predict({headers,rows:values},mode,model,send);
   rows.push({id,...r});
   if(require.main===module)console.log(mode,id,r.error||'done')
  }
  out.runs.push({mode,rows})
 }
 return out
}
function evaluate(out){
 const answers=require('./answers.json');
 return validator.parse(out,cases.map(c=>({...c,gold:answers[c.id].gold})))
}
if(require.main===module)collect(process.argv[2],process.argv[3]).then(out=>{
 const {runs}=evaluate(out);
 const file=path.join(__dirname,'run-'+Date.now()+'.json');
 fs.writeFileSync(file,JSON.stringify(out,null,2),{flag:'wx'});
 console.table(runs.map(r=>({mode:r.mode,...r.s})));console.log(file)
}).catch(e=>{console.error('No complete score. Check the local service and model.',e.message);process.exitCode=1});
module.exports={collect,evaluate};
