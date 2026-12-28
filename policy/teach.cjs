// Expert traces on training data only. The label is never included in a user message.
const fs=require('node:fs'),path=require('node:path'),P=require('../dist/policy.js');
const system=require('../dist/protocol.js');
function build(rows){
 const examples=[],messages=[];
 for(const d of rows){
  const env=P.setup(d);
  const target=d.gold?env.choices.findIndex(c=>String(c)===String(d.gold))+1:4;
  if(!target)throw Error('Unreachable target');
  for(const y of [...env.choices.map(()=>0),target]){
   const user=JSON.stringify({context:env.session.context(),history:env.session.history});
   const x=Object.fromEntries(['blind','ratio','flag'].map(m=>[m,P.features(env,m)]));
   const action=P.step(env,y);
   examples.push({id:d.id,x,y});
   messages.push({messages:[{role:'system',content:system},{role:'user',content:user},{role:'assistant',content:JSON.stringify(action)}]})
  }
 }
 return {examples,messages}
}
if(require.main===module){
 for(const name of ['train','dev']){
  const {examples,messages}=build(require('./'+name+'.json'));
  fs.writeFileSync(path.join(__dirname,name+'-steps.json'),JSON.stringify(examples));
  if(name==='train')fs.writeFileSync(path.join(__dirname,'tool-sft.jsonl'),messages.map(x=>JSON.stringify(x)).join('\n')+'\n');
  console.log(name,examples.length)
 }
}
module.exports={build};
