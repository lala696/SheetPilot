const fs=require('node:fs'),path=require('node:path'),R=require('../../dist/review.js');
const cases=require('./cases.json');
function empty(){return [0,1,2].map(()=>({index:-1,ok:false}))}
function session(d){return R.session(d.headers,d.rows.map((r,i)=>({r,n:i+2})),empty())}
const name=i=>'C'+String(i).padStart(2,'0');
function inspect(plans){
 return cases.map((d,i)=>{
   const s=session(d),[a,b,...indices]=plans[i]||[];
   if(!a)return [d.id,[]];
   return [d.id,indices.map(j=>{
    const c=s.step({action:'check',columns:[a,b,j]}).result;
    const t=c.stats;
    return [j,c.errors.join(','),t?.positivePending,t?.zeroRefunded,t?.over,t?.invalid]
   })]
 })
}
if(require.main===module){
 if(process.argv[2]==='check')console.log('id, [column, error, positivePending, zeroRefunded, overPaid, invalid]\n'+JSON.stringify(inspect(require('./plans.json'))));
 else for(const d of cases)console.log(d.id+' '+d.headers.map((h,i)=>i+1+'='+h).join(', '))
}
module.exports={session,inspect};
