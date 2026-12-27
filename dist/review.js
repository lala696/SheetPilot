// Read-only evidence tools. Coordinates in the public protocol are 1-based.
const Review=(()=>{
 const E=typeof Engine!=='undefined'?Engine:require('./engine.js');
 const fields=['order','paid','refund'],labels=['订单号','实付金额','退款金额'];
 const number=x=>/^\d{1,12}(\.\d{1,2})?$/.test(String(x??'').trim());
 const txt=v=>String(v??'').trim();
 const known=[/^(订单号|交易编号|流水号|orderid)$/, /^(实付金额|实收金额|支付金额|paid|amountpaid)$/, /^(退款金额|已退金额|refunded|refund)$/];
 const denied=/冻结|待审批|待确认|待处理|未到账|未结算|frozen|estimate|onhold|unsettled|预计|预估|申请|上限|预期|拟退|待审|待退|应退|状态|时间|日期|手续费|税费|优惠|折扣|未付|笔数|原因|requested|proposed|planned|expected|pending|status|date|discount|shipping|fee/;
 function validIndex(i,n){return Number.isInteger(i)&&i>=1&&i<=n}
 function protocol(obj){
   if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error('模型输出须为 JSON 对象');
   const spec={profile:['action','column'],check:['action','columns'],submit:['action','columns'],abstain:['action']};
   if(!Object.hasOwn(spec,obj.action)||typeof obj.action!=='string'||Object.keys(obj).sort().join()!==spec[obj.action].join())throw Error('工具名称或参数不符合约定');
   if(obj.action==='profile'&&!Number.isInteger(obj.column))throw Error('列号必须为整数');
   if(['check','submit'].includes(obj.action)&&(!Array.isArray(obj.columns)||obj.columns.length!==3||!obj.columns.every(Number.isInteger)))throw Error('需要按顺序给出三个整数列号');
   return obj
 }
 function session(headers,body,mapping){
  const h=headers.map(E.norm),n=h.length,total=body.length,base=mapping.map(m=>m.index<0?null:m.index+1);
  const statusCols=h.map((s,i)=>/^(退款状态|售后状态|refundstatus)$/.test(s)?i:-1).filter(i=>i>=0);
  const status=statusCols.length===1?statusCols[0]:-1;
  const history=[],profiles=new Map(),checks=new Map();
  function profile(i){
   if(!validIndex(i,n))throw Error('列号超出原表范围');
   if(profiles.has(i))return profiles.get(i);
   let empty=0,numeric=0,nonzero=0;const vals=new Set();
   for(const {r} of body){
    const v=txt(r[i-1]);if(!v){empty++;continue}
    vals.add(v);if(number(v)){numeric++;if(+v>0)nonzero++}
   }
   const result={column:i,empty,numeric,distinct:vals.size,nonzero,total};
   profiles.set(i,result);return result
  }
  function check(cols){
   const errors=[],warnings=[],issues=[],refs=[];
   if(cols.length!==3||!cols.every(i=>validIndex(i,n)))return {errors:['缺少有效列或列号越界'],warnings,issues,refs};
   if(new Set(cols).size!==3)errors.push('同一列不能用于不同字段');
   const [a,b,c]=cols.map(x=>x-1);
   cols.forEach((i,k)=>{
    const s=h[i-1],key=labels[k];
    if(!s||denied.test(s)||E.blocked.test(s))errors.push(key+'选中了空表头或非实际值列');
    if(known.some((rx,t)=>k!==t&&rx.test(s)))errors.push(key+'与已知字段含义冲突');
    if(mapping[k].ok&&base[k]!==i)errors.push(key+'与已确认的映射冲突');
    if(known[k].test(s)&&h.filter(v=>known[k].test(v)).length>1)warnings.push(key+'存在多个标准候选');
    if(h.filter(x=>x===s).length>1)warnings.push(key+'存在同名列');
    const p=profile(i);
    if(!total||p.empty===total)errors.push(key+'没有可用值');
    if(k>0&&!p.numeric)errors.push(key+'没有有效金额');
   });
   let pending=0,positivePending=0,refunded=0,zeroRefunded=0,over=0,invalid=0;
   for(const {r,n:row} of body){
    const paid=txt(r[b]),refund=txt(r[c]),state=status===-1?'':E.norm(r[status]);
    const reasons=[];
    if(!txt(r[a])||!number(paid)||!number(refund)){invalid++;reasons.push('缺少订单号或金额格式异常')}
    else{
     if(+refund>+paid){over++;reasons.push('退款超过实付')}
     if(/^(无退款|未退款|审核中|待审核|已拒绝|申请中|pending|rejected|none)$/.test(state)){
      pending++;if(+refund>0){positivePending++;reasons.push('未完成退款却有正金额')}
     }else if(/^(已退款|退款成功|部分退款|refunded|partialrefund)$/.test(state)){
      refunded++;if(+refund===0){zeroRefunded++;reasons.push('已发生退款但金额为零')}
     }
    }
    if(reasons.length)issues.push({row,reasons});
    if(refs.length<3&&number(refund)&&headers.some((x,i)=>/申请退款|requestedrefund/.test(h[i])&&number(r[i])&&+r[i]!==+refund))refs.push(row);
   }
   if(invalid)warnings.push(invalid+' 行缺值或金额格式异常');
   if(over)warnings.push(over+' 行退款超过实付');
   if(positivePending+zeroRefunded)warnings.push((positivePending+zeroRefunded)+' 行金额与退款状态不符');
   return {errors:[...new Set(errors)],warnings:[...new Set(warnings)],issues,refs,stats:{total,invalid,over,pending,positivePending,refunded,zeroRefunded,statusColumn:status<0?null:status+1}}
  }
  // Only column labels, positions and aggregate statistics may reach an inference endpoint.
  function context(){return {schema:'sheetpilot-2',headers:headers.map((name,i)=>({column:i+1,name:name.slice(0,96)})),current:base,locked:mapping.map(m=>!!m.ok),rows:total}}
  function step(input){
   if(history.length>=8)throw Error('已达到 8 步调用上限，请人工复核');
   const a=protocol(input);let result,detail;
   if(a.action==='profile')result=profile(a.column);
   if(a.action==='check'){
    detail=check(a.columns);checks.set(a.columns.join(),detail);
    const {errors,warnings,stats}=detail;result={errors,warnings,stats}
   }
   if(a.action==='submit'){
    detail=checks.get(a.columns.join());if(!detail)throw Error('提交前必须校验同一组列号');
    if(detail.errors.length)throw Error('未通过程序校验，已阻止写入');
    result={status:'needs_review'}
   }
   if(a.action==='abstain')result={status:'abstained'};
   history.push({call:a,result});return {result,detail}
  }
  function offline(){
   let cols=base.slice();
   // An ambiguous field is never silently assigned.
   for(let k=0;k<3;k++){
    if(mapping[k].ok||mapping[k].manual)continue;
    const rx=[/交易单|商户单|orderid|orderno|订单编号/,/买家实付|到账货款|实收款|amountpaid/,/货款退回|售后返还|实际返款|退至原账户|退回客户|returnedamount|moneyback/][k];
    const possible=h.map((v,i)=>rx.test(v)&&!denied.test(v)?i+1:0).filter(Boolean);
    if(possible.length===1&&(!cols[k]||denied.test(h[cols[k]-1])))cols[k]=possible[0];
   }
   for(const i of new Set(cols.filter(Boolean)))step({action:'profile',column:i});
   if(cols.some(x=>!x)){step({action:'abstain'});return {cols:null,reason:'缺少可辨认的来源列，请手动选择。'}}
   const {detail}=step({action:'check',columns:cols});
   if(detail.errors.length){step({action:'abstain'});return {cols:null,detail,reason:detail.errors.join('，')}}
   step({action:'submit',columns:cols});return {cols,detail}
  }
  return {history,context,step,offline,check,profile}
 }
 async function loop(s,ask,onStep=()=>{}){
  for(let i=0;i<8;i++){
   let next=await ask({context:s.context(),history:s.history});
   if(typeof next==='string'){try{next=JSON.parse(next)}catch{throw Error('模型未返回有效 JSON，已中止')}}
   const {detail}=s.step(next);onStep(s.history);
   if(next.action==='submit')return {cols:next.columns,detail};
   if(next.action==='abstain')return {cols:null,reason:'模型选择弃答，请人工复核。'}
  }
  throw Error('模型超过 8 步仍未提交，已中止')
 }
 return {session,loop,protocol,fields}
})();
if(typeof module!=='undefined')module.exports=Review;
