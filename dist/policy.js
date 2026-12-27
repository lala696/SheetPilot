// The model can only observe the metadata and statistics of checks already made.
const Policy5=(()=>{
 const R=typeof Review!=='undefined'?Review:require('./review.js');
 function setup({headers,rows}){
  const match=rx=>headers.flatMap((h,i)=>rx.test(h)?[i+1]:[]);
  const id=match(/订单号|订单编号|交易编号|order id|order no|收银单号/i);
  const paid=match(/支付金额|实付|实收金额|amount paid|付款合计/i);
  const refund=match(/退款_|退回值_|实退_|refund_|credit_|返款_|售后金额_|返还款_|回款_/i);
  if(id.length!==1||paid.length!==1||refund.length<1||refund.length>3)throw Error('Outside candidate scope');
  const choices=refund.map(i=>[id[0],paid[0],i]);
  const session=R.session(headers,rows.map((r,i)=>({n:i+2,r})),[0,1,2].map(()=>({index:-1,ok:false})));
  return {choices,session,checked:[]}
 }
 function features(env,mode){
  const a=[];
  for(let j=0;j<3;j++){
   const d=env.checked[j],s=d?.stats,t=s?.total||1;
   a.push(+!!env.choices[j],+!!s);
   if(!s||mode==='blind')a.push(0,0,0,0,0,0);
   else{
    const m=s.zeroRefunded+s.positivePending;
    a.push(m/t,s.invalid/t,s.over/t,+(s.refunded<2||s.pending<2),+(s.pending+s.refunded!==t),mode==='flag'?+(m>0):0)
   }
  }
  return a
 }
 function step(env,y){
  let call;
  if(y===0&&env.checked.length<env.choices.length)call={action:'check',columns:env.choices[env.checked.length]};
  else if(y===4)call={action:'abstain'};
  else if(y>=1&&y<=env.checked.length)call={action:'submit',columns:env.choices[y-1]};
  else throw Error('Action out of sequence');
  const {result}=env.session.step(call);
  if(call.action==='check')env.checked.push(result);
  return call
 }
 const layer=(a,w,b)=>b.map((x,j)=>a.reduce((t,v,i)=>t+v*w[i][j],x));
 function predict(x,net){
  const [w,b,v,c]=net;
  const q=layer(layer(x,w,b).map(d=>Math.max(0,d)),v,c);
  const z=q.map(d=>Math.exp(d-Math.max(...q))),sum=z.reduce((a,b)=>a+b,0);
  return {p:z.map(d=>d/sum),y:q.indexOf(Math.max(...q))}
 }
 function play(input,mode,net){
  const env=setup(input),trace=[];
  let choice=null,invalid=false;
  for(let j=0;j<4;j++){
   const {p,y}=predict(features(env,mode),net);
   try{
    const a=step(env,y);
    trace.push({...env.session.history.at(-1),y,p});
    if(a.action!=='check'){choice=a.columns??null;break}
   }catch(e){invalid=true;trace.push({y,p,call:{action:'invalid'},result:{message:e.message}});break}
  }
  return {choice,invalid,trace}
 }
 function expand(input,factor){
  const {headers,rows}=input;
  if(![1,2,4,8,16].includes(factor))throw Error('Unsupported multiplier');
  const env=setup(input),bad=new Set();
  for(const cols of env.choices)for(const issue of env.session.check(cols).issues)bad.add(issue.row-2);
  const clean=rows.filter((r,i)=>!bad.has(i)),out=rows.slice(),id=env.choices[0][0]-1;
  for(let j=1;j<factor;j++)for(const r of clean){
   const copy=r.slice();copy[id]+='-'+j;out.push(copy)
  }
  return {headers,rows:out}
 }
 return {setup,features,step,predict,play,expand}
})();
if(typeof module!=='undefined')module.exports=Policy5;
