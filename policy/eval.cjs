// Keep each model loaded, communicate with a local Python child over stdio.
const path=require('node:path'),fs=require('node:fs'),{spawn}=require('node:child_process'),readline=require('node:readline');
const {predict,summarize}=require('../experiments/llm.cjs'),truth=require('./test.json');
const dev=require('./dev.json');
const probe=['one','tie','weak'].map(kind=>dev.find(d=>d.kind===kind));
const validation=[...probe,...dev.filter(d=>!probe.includes(d))];
async function worker(base,adapter){
 const proc=spawn(process.env.PYTHON||'python',['-u',path.join(__dirname,'worker.py'),base,...(adapter?[adapter]:[])],
   {stdio:['pipe','pipe','inherit'],env:{...process.env,PYTHONUTF8:'1'},windowsHide:true});
 const lines=readline.createInterface({input:proc.stdout})[Symbol.asyncIterator]();
 let error=null;
 proc.on('error',e=>{error=e});proc.stdin.on('error',e=>{error=e});
 async function read(){
  const r=await lines.next();
  if(error)throw error;
  if(r.done)throw Error('Local inference worker stopped');
  return JSON.parse(r.value)
 }
 try{if(!(await read()).ready)throw Error('Worker unavailable')}catch(e){proc.kill();throw e}
 async function send(_url,options){
  proc.stdin.write(JSON.stringify(JSON.parse(options.body).messages)+'\n');
  const v=await read();
  if(typeof v.text!=='string'||!Number.isSafeInteger(v.tokens))throw Error('Invalid worker response');
  return {ok:true,json:async()=>({choices:[{message:{content:v.text}}],usage:{total_tokens:v.tokens}})}
 }
 return {send,close(){proc.stdin.end();proc.kill()}}
}
async function runMode(mode,model,send,n=144,append=()=>{}){
 if(!Number.isInteger(n)||n<1||(n>validation.length&&n!==truth.length))throw Error('Bad case count');
 const rows=[];
 const split=n===truth.length?'test':'dev';
 for(const d of (split==='test'?truth:validation).slice(0,n)){
  const result=await predict({headers:d.headers,rows:d.rows},mode,model,send);
  const status=result.choice===null?'review':String(result.choice)===String(d.gold)?'correct':'wrong';
  const row={id:d.id,split,status,...result};append(row);rows.push(row)
 }
 const s=summarize(rows);
 const meanCalls=rows.reduce((a,r)=>a+r.calls,0)/rows.length;
 return {mode,model,split,...s,meanCalls,complete:n===truth.length,wrongRate:s.wrong/n}
}
async function main(){
 const [base,adapter,limit='144']=process.argv.slice(2),n=Number(limit);
 if(!base||!adapter||![base,adapter].every(p=>fs.statSync(p).isDirectory())||!Number.isInteger(n)||n<1||(n>72&&n!==144))throw Error('Usage: node policy/eval.cjs BASE ADAPTER [1..72 or 144]');
 const dir=process.env.SHEETPILOT_OUTPUT||path.join(__dirname,'gpu-'+Date.now());fs.mkdirSync(dir);
 const report=[];
 for(const use of [false,true]){
  const w=await worker(base,use?adapter:null);
  try{
   for(const mode of use?['sft-agent']:['zero','few','agent']){
    const dst=path.join(dir,mode+'.jsonl');
    const s=await runMode(mode,path.basename(use?adapter:base),w.send,n,r=>{fs.appendFileSync(dst,JSON.stringify(r)+'\n');console.log(mode,r.id,r.error?'invalid':'done')});
    report.push(s);console.log(s)
   }
  }finally{w.close()}
 }
 fs.writeFileSync(path.join(dir,n===144?'metrics.json':'smoke.json'),JSON.stringify(report,null,2));
 console.log(dir)
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={runMode};
