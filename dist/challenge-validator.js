// Score only complete sets. Never trust precomputed metrics from an import.
const ChallengeValidator=(()=>{
 function parse(data,records){
  const known=new Map(records.map(d=>[d.id,d])),modes=new Set();
  if(data?.schema!=='sheetpilot-v4'||typeof data.model!=='string'||!/^[A-Za-z0-9._:/-]{1,140}$/.test(data.model)||!Array.isArray(data.runs)||!data.runs.length)throw Error('不支持的文件格式或模型名');
  const runs=data.runs.map(run=>{
   if(!['zero','few','agent','sft','sft-agent'].includes(run?.mode)||modes.has(run.mode))throw Error('未知或重复的实验模式');
   modes.add(run.mode);
   if(!Array.isArray(run.rows)||run.rows.length!==known.size)throw Error('缺少完整的 28 张表');
   const s={correct:0,wrong:0,missed:0,necessary:0,review:0,invalid:0,total:known.size},ids=new Set();
   const rows=run.rows.map(r=>{
    const d=known.get(r?.id);
    if(!d||ids.has(d.id))throw Error('未知或重复的案例编号');
    ids.add(d.id);
    const {choice,ms,tokens,calls,error}=r;
    if(choice!==null&&!(Array.isArray(choice)&&choice.length===3&&new Set(choice).size===3&&choice.every(j=>Number.isInteger(j)&&j>0&&j<=d.headers.length)))throw Error('列号无效 '+d.id);
    if(r.model!==data.model||r.mode!==run.mode||!Number.isFinite(ms)||ms<0||!(tokens===null||Number.isSafeInteger(tokens)&&tokens>=0)||!Number.isInteger(calls)||calls<1||calls>8||typeof error!=='string'||error&&choice!==null)throw Error('模型、模式、调用统计或错误记录无效 '+d.id);
    if(error)s.invalid++;
    if(choice===null){s.review++;s[d.gold?'missed':'necessary']++}
    else s[String(choice)===String(d.gold)?'correct':'wrong']++;
    return {id:d.id,choice,ms,tokens,calls,error}
   });
   return {mode:run.mode,rows,s}
  });
  return {model:data.model,runs}
 }
 return {parse}
})();
if(typeof module!=='undefined')module.exports=ChallengeValidator;
