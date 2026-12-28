const P=require('../dist/policy.js'),truth=require('./test.json'),weights=require('./weights.json'),{status}=require('./score.cjs'),fs=require('node:fs'),path=require('node:path');
function sensitivity(){
 const rows=truth.filter(d=>d.gold&&!d.stress);
 return [1,2,4,8,16].flatMap(factor=>{
  const inputs=rows.map(d=>P.expand(d,factor));
  return weights.filter(w=>w.mode!=='blind').map(({mode,net,seed})=>{
   const s={factor,mode,seed,correct:0,wrong:0,review:0};
   inputs.forEach((input,i)=>s[status(rows[i],P.play(input,mode,net).choice)]++);
   return s
  })
 })
}
if(require.main===module){
 const data=sensitivity();fs.writeFileSync(path.join(__dirname,'sensitivity.json'),JSON.stringify(data,null,1));fs.writeFileSync(path.join(__dirname,'../dist/sensitivity-data.js'),'const Sensitivity5='+JSON.stringify(data)+';');console.log(data.length+' paired summaries')
}
module.exports={sensitivity};
