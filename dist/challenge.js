// Paired-table explorer and live evidence comparison for the active workbook.
const methods4={v3:'V3 表头分类',headers:'对话回放 · 仅表头',tools:'对话回放 · 查数据',rule:'程序 · 查数据'};
const group4={pair:'同表头换列',clear:'字段明确',ambiguous:'两个都合理',missing:'缺实际退款'};
let example4=ChallengeData.records.find(d=>d.family==='P1').id,visibleKind='pair',externalRun=null;
function evidenceReport(){
 return Evidence.analyze(headers,body.map(v=>v.r))
}
function checkWithEvidence(a){
 const report=evidenceReport();a.evidence=report;
 if(report.options.length<2&&!report.columns)return a.s.offline();
 const canUse=report.checks.length>0&&report.checks.length<=6;
 if(canUse)for(const v of report.checks)a.s.step({action:'check',columns:v.cols});
 const x=report.columns;
 if(!x||mapping.some((m,k)=>(m.ok||m.manual)&&m.index!==x[k]-1)){
  a.s.step({action:'abstain'});
  return {cols:null,reason:!x?report.reason:'状态证据与已选字段冲突。请回到工作台核对，不会自动覆盖。'}
 }
 const d=a.s.check(x);
 if(d.errors.length){a.s.step({action:'abstain'});return {cols:null,reason:d.errors.join('，')}}
 a.s.step({action:'submit',columns:x});
 return {cols:x,detail:d,reason:report.reason}
}
function conflictCard(a){
 const z=a.evidence;if(!z||z.options.length<2)return '';
 return '<article class="card block"><div class="between"><h2>退款列对照</h2>'+tag(z.options.length+' 个候选','gray')+'</div><p class="sub">'+esc(z.reason)+'</p>'+
 z.checks.map(v=>'<div class="e-row"><span>'+col(v.i-1)+'　'+esc(headers[v.i-1])+'</span>'+tag(v.valid?'状态一致':!v.enough?'信息不足':v.mismatch?v.mismatch+' 行状态冲突':'需核实',v.valid?'':'gold')+
 (v.refs.length?btn('Eye','查看第 '+body[v.refs[0]-2].n+' 行','locateEvidence('+body[v.refs[0]-2].n+')','plain'):'')+'</div>').join('')+'</article>'
}
function casePick(id){example4=id;paired()}
function changeGroup(k){visibleKind=k;example4=ChallengeData.records.find(d=>d.kind===k).id;paired()}
function pairedInfo(){
 modal('这轮实验检验什么？','<p>28 张全新的模拟订单表来自 20 套表头。8 对共 16 张表只互换两列的金额，正确答案随之反转。其余包括 4 张列名明确、4 张缺少实际退款列和 4 张证据不足的表。</p><h3>对话回放</h3><p>同一次对话中，助手先依据表头记录选择，再批量指定待检查的列，读取工具返回的状态冲突数，提交建议或转人工。助手也参与设计了数据，不能视为独立盲测。单击案例可以检查每次调用。</p><h3>程序对照</h3><p>本地程序用列名生成候选，在状态可完整识别且正反状态各至少两行时，检查每个候选的金额与状态。仅一列符合全部条件时提出建议。规则针对当前业务场景设计，未经过真实商家检验。</p><h3>怎么看成绩</h3><p>正确提议要求三列全部选对。对缺失和歧义表提出任意选择都算错选。转人工包括必须复核和可解但放弃的情况。审核中是否允许部分退款须以实际业务为准。</p>')
}
function externalDetails(d){
 if(!externalRun)return '';
 return '<article class="card block"><h2>导入结果 · '+esc(externalRun.model)+'</h2>'+externalRun.runs.map(m=>{
  const r=m.rows.find(r=>r.id===d.id);if(!r)return '';
  return '<div class="e-row"><b>'+esc(m.mode)+'</b><span>'+columnText(r.choice)+'</span>'+tag(r.error?'输出无效':!r.choice?'转人工':String(r.choice)===String(d.gold)?'正确':'错选',r.error||!r.choice?'gold':String(r.choice)===String(d.gold)?'':'red')+'</div>'
 }).join('')+'</article>'
}
function paired(){
 lab=true;reviewMode=false;
 const rec=ChallengeData.records,d=rec.find(t=>t.id===example4),twins=rec.filter(t=>t.family===d.family);
 const shown=rec.filter(t=>t.kind===visibleKind);
 const badge4=v=>v?' <strong>'+columnText(v)+'</strong>':' <span class="muted">转人工</span>';
 const opts=Object.entries(group4).map(([v,t])=>option(v,t,visibleKind===v)).join('');
 const compare=Evidence.analyze(d.headers,d.rows);
 const list=Object.entries(ChallengeData.summary).map(([k,v])=>({title:methods4[k],...v}));
 if(externalRun)for(const r of externalRun.runs)list.push({title:'导入 · '+r.mode,...r.s});
 const table=list.map(v=>'<tr><td>'+esc(v.title)+'</td><td><div class="perf"><b style="width:'+v.correct/28*100+'%"></b><i style="width:'+v.wrong/28*100+'%"></i></div></td><td>'+v.correct+'</td><td>'+v.wrong+'</td><td>'+v.review+'</td><td>'+v.missed+'</td></tr>').join('');
 const trace=d.history.map(({call,result})=>'<li><b>'+({check:'检查',submit:'提交候选',abstain:'转人工'}[call.action])+'　'+(call.columns?columnText(call.columns):'')+'</b><div>'+(result.stats?'未退款却有金额 '+result.stats.positivePending+' 行，已退款却为零 '+result.stats.zeroRefunded+' 行。':call.action==='abstain'?'没有唯一可确认的实际退款列。':'候选保留给人工确认。')+'</div></li>').join('');
 const nh=compare.options;
 const header=d.headers.map((h,j)=>'<th class="'+(nh.includes(j+1)?'hilite':'')+'">'+col(j)+'　'+esc(h)+'</th>').join('');
 const grid=d.rows.map((r,i)=>'<tr><td>'+(i+2)+'</td>'+r.map((v,j)=>{
   const ch=compare.checks.find(x=>x.i===j+1);
   return '<td class="'+(ch?ch.refs.includes(i+2)?'conflict':'hilite':'')+'">'+esc(v)+'</td>'
 }).join('')+'</tr>').join('');
 const evidence=compare.checks.map(q=>'<div class="e-row"><span>'+col(q.i-1)+'　'+esc(d.headers[q.i-1])+'</span>'+tag(q.mismatch+' 行冲突',q.mismatch?'gold':'')+'</div>').join('');
 const sw=twins.length===2?'<div class="actions">'+twins.map((t,j)=>btn('','表 '+(j?'B':'A')+' · '+t.id,"casePick('"+t.id+"')",d.id===t.id?'chosen':'')).join('')+'</div>':'';
 app.innerHTML=`<div class="title"><div><h1>评测实验室</h1><p class="sub">当两张表的列名和顺序完全相同，怎样找到实际退款？</p></div><div class="actions">${btn('BookOpen','实验说明','pairedInfo()')}${btn('FileDown','导出对照明细','export4()','primary')}</div></div>
 <div class="actions study-tabs">${btn('Sparkles','动作学习 · 144 张','lab5()')}${btn('Columns3','同表头实验 · 28 张','paired()','chosen')}${btn('FlaskConical','留出测试 · 96 张','study()')}${btn('History','原始回归 · 48 张','renderLab()')}</div>
 <section class="card labBody"><div class="between"><h2>同一批表的处理结果</h2><div class="actions">${externalRun?btn('X','移除导入','externalRun=null;paired()'):''}${btn('Upload','导入模型结果','import4()')}</div></div>
 <div class="scroller"><table class="study-metrics"><thead><tr><th>方法</th><th>提议占比 · 绿对橙错</th><th>正确提议</th><th>错选</th><th>转人工</th><th>可解但转人工</th></tr></thead><tbody>${table}</tbody></table></div>
 <div class="explain">20 张有唯一答案，8 张需要人工复核。对话助手参与了出题，手动回放仅用于演示。查数据的两种方法都选对了 20 张，当前样例未显示模型优于程序。</div></section>
 ${externalRun?'<p class="note">已导入 '+esc(externalRun.model)+'。无效输出计入转人工（'+externalRun.runs.map(r=>r.mode+' '+r.s.invalid+' 张').join('，')+'）。下方工具回放来自内置示例。</p>':''}
 <div class="between pick4"><h2>逐表检查</h2><div class="actions"><select aria-label="问题类型" onchange="changeGroup(this.value)">${opts}</select><select aria-label="案例" onchange="casePick(this.value)">${shown.map(t=>option(t.id,t.id+' · '+t.family,t.id===example4)).join('')}</select></div></div>
 <div class="review-layout"><section class="stack"><article class="card"><div class="between block"><h2>模拟订单 · ${d.id}</h2>${sw}</div>
 <div class="explain">${sw?'切换 A、B 两张表，观察浅绿色候选列和橙色冲突值。':'绿色显示可核对的退款列。'} 数值单位相同。</div>
 <div class="scroller"><table class="pairgrid"><thead><tr><th>行</th>${header}</tr></thead><tbody>${grid}</tbody></table></div>
 <div class="foot">${btn('Download','下载此表','downloadCase4()')}${btn('Table2','载入工作台','openCase4()','primary')}</div></article>
 <article class="card block"><h2>程序核对</h2>${evidence}<p class="sub">${esc(compare.reason)}</p></article>
 </section><aside class="stack"><article class="card block"><h2>来源列判断</h2><p class="sub">顺序为订单号、实付、退款。</p>
 ${Object.keys(methods4).map(k=>'<div class="e-row"><span>'+methods4[k]+'</span>'+badge4(d.p[k])+'</div>').join('')}
 <div class="e-row green">参考答案 ${badge4(d.gold)}</div></article>${externalDetails(d)}
 <article class="card block"><h2>对话工具回放</h2><ol class="timeline">${trace}</ol></article>
 </aside></div>`
}
function activeCase4(){return ChallengeData.records.find(x=>x.id===example4)}
function downloadCase4(){const d=activeCase4();download('SheetPilot-'+d.id+'.xlsx',IO.xlsx([d.headers,...d.rows]))}
function openCase4(){
 modal('载入模拟订单','<p>会替换当前工作台的表格和映射。如需保留，请先取消并导出当前工作。</p><div class="actions">'+btn('','取消','pop.close()')+btn('Table2','载入并核对','useCase4()','primary')+'</div>')
}
function useCase4(){
 const d=activeCase4();pop.close();loading++;forgetReview();demo=false;book=[{name:d.id,rows:[d.headers,...d.rows]}];fileName='SheetPilot-'+d.id+'.xlsx';logs=[];pick(0);startReview()
}
function export4(){
 const a=[['样例','模板','类型','方法','预测列','参考答案','结论','回放动作数','请求耗时 ms','Token','模型请求数','模型名','输出无效']];
 for(const d of ChallengeData.records){
  const record=(k,p,steps,ms,tokens,r)=>a.push([d.id,d.family,group4[d.kind],k,columnText(p),columnText(d.gold),!p?d.gold?'可解但复核':'必要复核':String(p)===String(d.gold)?'正确提议':'错选',steps??'',ms??'',tokens??'',r?.calls??'',r?externalRun.model:'',r?r.error?'是':'否':'']);
  for(const k of Object.keys(methods4))record(methods4[k],d.p[k],k==='tools'?d.history.length:null);
  if(externalRun)for(const m of externalRun.runs){const r=m.rows.find(v=>v.id===d.id);record(m.mode,r.choice,null,r.ms,r.tokens,r)}
 }
 download('SheetPilot-V4-对照明细.xlsx',IO.xlsx(a,[7,8,9,10]))
}
function import4(){
 const input=document.createElement('input');input.type='file';input.accept='.json';
 input.onchange=async()=>{const f=input.files[0];if(!f)return;
 try{if(f.size>8*1024*1024)throw Error('JSON 文件过大');externalRun=ChallengeValidator.parse(JSON.parse(await f.text()),ChallengeData.records);paired();toast('已按参考答案重新评分')}
 catch(e){modal('无法导入','<p>请选择 V4 脚本生成的完整 28 题结果文件。</p><p>'+esc(e.message)+'</p>')}};
 input.click()
}
