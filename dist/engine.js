// Transparent, browser-local softmax model. Training examples are fixed, never user data.
const Engine=(()=>{
const aliases=[['订单号','流水号','orderid','交易编号'],['实付金额','实收金额','paid','amountpaid','支付金额'],['退款金额','refund','refunded','已退金额']];
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s_]/g,'');
const blocked=/冻结|待审批|待确认|待处理|未到账|未结算|frozen|estimate|onhold|unsettled|申请|预估|预计|计划|主订单|待退|待付|应收|应付|上限|时间|日期|状态|方式|原因|笔数|原价|优惠|运费|比例|费率|折扣|requested|pending|expected|status|date|time|rate|gross|discount|shipping/;
const train=[
 '平台订单编号 客户订单号 交易单号 流水编号 交易流水号 子单号 商户订单号 订单ID 订单序列号 网店单号 订单编码 交易编码 订单号码 订单号(文本) transactionid ordernumber orderno salesorderid purchaseid',
 '实付总额 实际付款 实际支付 实收货款 客户支付金额 买家实付 付款金额 实付金额(元) 成交金额 订单实收 订单支付额 支付合计 实付(元) 到账金额 用户已支付 付款合计 totalpaid paidamount paymentamount customerpaid actualpayment',
 '实际退款金额 退款总额 退款额 成功退款金额 实退金额 已退款 退款合计 实际退回 已退回金额 订单实退 退还客户金额 已退款项 实退(元) 退款金额(元) 退款成功金额 退款金额合计 退款到账 amountrefunded actualrefund refundamount totalrefund',
 '优惠金额 订单状态 付款时间 退款笔数 退款申请 申请退款金额 退款类型 运费 订单时间 订单日期 支付渠道 退款状态 商品名称 收件人 城市 商品数量 售价 预估退款 应付金额 优惠券 预计实付 折扣金额 gross price date refundstatus customer shipping sku status requestedrefund'
];
function features(s){
 const t='^'+norm(s)+'$',f=new Set();
 for(let k=1;k<=3;k++)for(let i=0;i<=t.length-k;i++)f.add(t.slice(i,i+k));return [...f]
}
const params=new Map(),samples=train.flatMap((s,k)=>s.split(' ').map(t=>[features(t),k]));
function probs(f){
 const scores=[0,0,0,0],scale=1/Math.sqrt(f.length);
 for(const x of f){const w=params.get(x);if(w)w.forEach((v,k)=>scores[k]+=v*scale)}
 const exp=scores.map(v=>Math.exp(v)),z=exp.reduce((a,b)=>a+b);return exp.map(v=>v/z)
}
for(let e=0;e<45;e++)for(const [f,y] of samples){
 const p=probs(f),rate=.55/Math.sqrt(f.length);
 for(const x of f){if(!params.has(x))params.set(x,[0,0,0,0]);const w=params.get(x);p.forEach((v,k)=>w[k]+=rate*((k===y?1:0)-v))}
}
function classify(headers,threshold=.78){
 const hs=headers.map(norm),pr=hs.map(h=>probs(features(h)));
 return aliases.map((dict,k)=>{
  const exact=[],rank=[];
  hs.forEach((h,i)=>{if(!h||blocked.test(h))return;
   if(dict.includes(h))exact.push(i);
   if(pr[i][k]===Math.max(...pr[i])&&pr[i][k]>.38)rank.push({i,p:pr[i][k]})
  });
  rank.sort((a,b)=>b.p-a.p);const lead=rank[0],gap=(lead?.p||0)-(rank[1]?.p||0);
  const index=exact[0]??lead?.i??-1;
  const others=rank.filter(x=>x.i!==index&&x.p>.60);
  const conflict=exact.length>1||others.length>0;
  const ok=!conflict&&(exact.length===1||(lead?.p>=threshold&&gap>=.15));
  return {index,ok:!!ok,score:pr[index]?.[k]??0,method:exact.length?'别名匹配':'模型推荐',
    reason:conflict?'存在多个候选列':index<0?'未找到合适的列':!ok?'模型把握较低':'已匹配',conflict}
 })
}
function run(cases,threshold){
 const out=[];
 for(const c of cases){
  const ids=c.headers.map((_,i)=>i);
  [ids,[...ids].reverse(),[...ids.slice(1),0]].forEach((layout,n)=>{
   const hs=layout.map(i=>c.headers[i]),gold=c.gold?.map(x=>layout.indexOf(x-1)+1)||null;
   const m=classify(hs,threshold);
   const result=[false,true].map(strict=>aliases.map(dict=>{
    const hits=hs.map((h,i)=>dict.some(a=>strict?norm(h)===a:norm(h).includes(a))?i+1:0).filter(Boolean);
    return strict&&hits.length!==1?0:hits[0]||0
   }));
   result.push(m.map(v=>v.ok?v.index+1:0));
   result.forEach((a,k)=>{
    const pred=a.includes(0)||new Set(a).size<3?null:a;
    out.push({id:c.id+'-'+n,group:c.group,hs,gold,k,pred,status:!pred?'review':String(pred)===String(gold)?'correct':'wrong'})
   })
  })
 }return out
}
return {run,classify,norm,blocked}
})();
if(typeof module!=='undefined')module.exports=Engine;
