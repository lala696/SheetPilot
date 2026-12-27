// Local control policy. No model calls, training labels, predetermined case IDs or column positions.
const Evidence=(()=>{
 const e=typeof Engine!=='undefined'?Engine:require('./engine.js');
 const r=typeof Review!=='undefined'?Review:require('./review.js');
 const id=/订单号|订单编号|单号|下单编号|流水|交易编号|orderid|orderno|ordernumber/;
 const paid=/实付|支付金额|付款合计|实收|实际支付|到账货款|paid/;
 const refund=/退款|退回|实退|退给|退金额|售后金额|返款|返还|回款|refund|credit/;
 const prohibited=/预估|申请|冻结|上限|不退|待审|pending|estimated|request|status|状态|总计行/;
 function analyze(headers,rows){
  const names=headers.map(e.norm);
  const candidates=re=>names.flatMap((h,j)=>re.test(h)&&!prohibited.test(h)&&!e.blocked.test(h)?[j+1]:[]);
  const a=candidates(id),b=candidates(paid),options=candidates(refund);
  const rowCount=rows.length,checks=[];
  const finish=(reason,columns=null)=>({a,b,options,rowCount,checks,reason,columns});
  if(!rowCount||a.length!==1||b.length!==1||a[0]===b[0])return finish('请先核对订单号与实付金额。');
  if(!options.length)return finish('没有可用的实际退款列。');
  if(options.length>6)return finish('候选列超过 6 个，请手动缩小范围。');
  const ss=r.session(headers,rows.map((v,i)=>({r:v,n:i+2})),[0,1,2].map(()=>({ok:false,index:-1})));
  for(const i of options){
   const cols=[a[0],b[0],i],d=ss.step({action:'check',columns:cols}).detail;
   const t=d.stats;
   const enough=t&&t.statusColumn!==null&&t.pending>=2&&t.refunded>=2&&t.pending+t.refunded===rowCount;
   const mismatch=(t?.positivePending||0)+(t?.zeroRefunded||0);
   const valid=!d.errors.length&&!d.warnings.length&&enough;
   checks.push({i,cols,stats:t,errors:d.errors,warnings:d.warnings,mismatch,valid,enough,
    refs:d.issues.slice(0,5).map(x=>x.row)});
  }
  const clean=checks.filter(x=>x.valid);
  if(clean.length>1)return finish('多列都符合退款状态，现有证据无法区分。');
  if(!clean.length)return finish(checks.some(x=>x.enough)?'所有候选都有冲突，请核对原始记录。':'缺少唯一状态列、状态不能完整识别，或某类样本不足 2 行。');
  return finish('只有一列与全部可识别的退款状态和金额约束相符，请核实业务含义。',clean[0].cols);
 }
 return {analyze}
})();
if(typeof module!=='undefined')module.exports=Evidence;
