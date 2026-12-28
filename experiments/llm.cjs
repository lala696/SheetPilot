// For a locally installed OpenAI-compatible model on port 11434. Only synthetic data.
const fs=require('node:fs'),path=require('node:path'),perf=require('node:perf_hooks').performance;
const R=require('../dist/review.js'),prompt=require('../dist/protocol.js');
const S=fs.readFileSync(path.join(__dirname,'task.txt'),'utf8').trim();
const train=require('./data/train.json'),test=require('./data/test.json');
const modes=['zero','few','agent','sft','sft-agent'];
const examples=[0,5,15,19].map(i=>train[i*3]);
const endpoint='http://127.0.0.1:11434/v1/chat/completions';
function direct(headers,few){
 const msg=[{role:'system',content:S}];
 if(few)for(const row of examples){
  msg.push({role:'user',content:JSON.stringify({headers:row.headers})},
           {role:'assistant',content:JSON.stringify({columns:row.gold})});
 }
 return [...msg,{role:'user',content:JSON.stringify({headers})}]
}
function parse(s,n){
 const o=JSON.parse(s);
 if(!o||Object.keys(o).length!==1||!('columns' in o))throw Error('invalid response schema');
 if(o.columns===null)return null;
 const a=o.columns;
 if(!Array.isArray(a)||a.length!==3||new Set(a).size!==3||!a.every(x=>Number.isInteger(x)&&x>=1&&x<=n))throw Error('invalid column number');
 return a
}
async function predict(input,mode,model,send=fetch){
 const t=perf.now(),trace=[];let choice=null,error='',tokens=0,calls=0,usageComplete=true,history=[];
 async function ask(messages){
  const t0=perf.now();calls++;
  const r=await send(endpoint,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({model,messages,temperature:0,stream:false,max_tokens:160,response_format:{type:'json_object'}}),
     signal:AbortSignal.timeout(90000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  const v=await r.json(),s=v.choices?.[0]?.message?.content;
  if(Number.isInteger(v.usage?.total_tokens))tokens+=v.usage.total_tokens;else usageComplete=false;
  trace.push({output:s,ms:+(perf.now()-t0).toFixed(2),usage:v.usage??null});
  if(typeof s!=='string')throw Error('no content');return s
 }
 try{
  if(mode==='agent'||mode==='sft-agent'){
   // No gold, no locked answers, no original cell values in the model request.
   const ss=R.session(input.headers,input.rows.map((r,i)=>({n:i+2,r})),[0,1,2].map(()=>({index:-1,ok:false})));
   history=ss.history;
   const result=await R.loop(ss,q=>ask([{role:'system',content:prompt},{role:'user',content:JSON.stringify(q)}]));
   choice=result.cols
  }else choice=parse(await ask(direct(input.headers,mode==='few')),input.headers.length)
 }catch(e){
  if(!trace.length||calls>trace.length)throw e;
  error=String(e.message)
 }
 return {mode,model,choice,error,ms:+(perf.now()-t).toFixed(2),calls,tokens:usageComplete?tokens:null,trace,history}
}
function summarize(rows){
 const n=rows.length,correct=rows.filter(r=>r.status==='correct').length,wrong=rows.filter(r=>r.status==='wrong').length;
 const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
 return {n,correct,wrong,review:n-correct-wrong,invalid:rows.filter(r=>r.error).length,coverage:(correct+wrong)/n,conditionalError:correct+wrong?wrong/(correct+wrong):null,p50ms:times[Math.ceil(n*.5)-1],p95ms:times[Math.ceil(n*.95)-1],meanTokens:rows.every(r=>r.tokens!==null)?rows.reduce((a,r)=>a+r.tokens,0)/n:null}
}
async function run(){
 const [model,methods='zero,few,agent',limit='96']=process.argv.slice(2);
 if(!model||!/^[-.:/_a-z0-9]{1,140}$/i.test(model)||/cloud/i.test(model)||methods.split(',').some(s=>!modes.includes(s))||!Number.isInteger(+limit)||+limit<1||+limit>96)throw Error('Usage: node experiments/llm.cjs MODEL zero,few,agent 96');
 const dir=path.join(__dirname,'results','run-'+Date.now());fs.mkdirSync(dir);
 for(const mode of methods.split(',')){
  const rows=[];
  for(const d of test.slice(0,+limit)){
   const r=await predict({headers:d.headers,rows:d.rows},mode,model);
   const status=!r.choice?'review':String(r.choice)===String(d.gold)?'correct':'wrong';
   rows.push({id:d.id,status,...r});
   fs.appendFileSync(path.join(dir,mode+'.jsonl'),JSON.stringify(rows.at(-1))+'\n')
  }
  const summary=summarize(rows);fs.writeFileSync(path.join(dir,mode+'.json'),JSON.stringify({mode,model,...summary},null,2));console.log(mode,summary)
 }
}
if(require.main===module)run().catch(e=>{console.error('Stopped without assigning a score for incomplete runs:',e.message);process.exitCode=1});
module.exports={direct,predict,parse,summarize};
