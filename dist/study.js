let policy='dev',trial='avg',algo='hybrid',outcome='all',studyPage=0;
const studyTitles={substring:'子串首项',exact:'精确别名',hybrid:'V2 规则与分类器',frozen:'冻结 MLP',full:'全量微调',lora:'LoRA 微调'};
const columnText=a=>a?a.map(n=>col(n-1)).join(' / '):'转人工';
function chooseRuns(mode,which=trial){
 return StudyData.runs.filter(r=>r.mode===mode&&(r.policy==='fixed'||(r.policy===policy&&(which==='avg'||r.seed===Number(which)))))
}
function studyState(k,v){
 if(k==='trial')trial=v;if(k==='policy')policy=v;if(k==='algo')algo=v;if(k==='outcome')outcome=v;
 studyPage=0;study()
}
function studyRollup(mode){
 const rr=chooseRuns(mode),avg=k=>rr.reduce((v,r)=>v+r[k],0)/rr.length,c=avg('correct'),w=avg('wrong'),q=avg('review');
 return {c,w,q,threshold:rr.length>1?'按轮次':rr[0].threshold??'—',params:rr[0].params,cov:((c+w)*100/96).toFixed(2)+'%',err:(c+w)?(100*w/(c+w)).toFixed(2)+'%':'—'}
}
function studyList(){
 const rr=chooseRuns(algo);
 return StudyData.cases.flatMap((d,i)=>rr.map(r=>{
  const pred=r.p[i],decision=!pred?'review':String(pred)===String(d.gold)?'correct':'wrong';
  return {d,i,pred,decision,seed:r.seed}
 })).filter(v=>outcome==='all'||v.decision===outcome)
}
function studyDetail(i){
 const d=StudyData.cases[i],show=a=>a?a.map(j=>col(j-1)+' '+esc(d.headers[j-1])).join(' ／ '):'转人工';
 modal('留出案例 '+d.id,'<p>目标顺序为订单号、实付金额、实际退款金额。</p><p>'+d.headers.map((h,j)=>col(j)+'　'+esc(h)).join('<br>')+'</p><h3>参考答案</h3><p>'+show(d.gold)+'</p>'+Object.entries(studyTitles).map(([m,t])=>'<h3>'+t+'</h3>'+chooseRuns(m).map(r=>'<p>'+(r.seed?'种子 '+r.seed+'　':'')+show(r.p[i])+'</p>').join('')).join(''))
}
function studyDownload(){
 const rows=[['实验口径','策略','随机种子','阈值','案例','表头','参考列','预测列','判定']];
 for(const [m,t] of Object.entries(studyTitles))for(const r of chooseRuns(m))StudyData.cases.forEach((d,i)=>rows.push([r.policy,t,r.seed??'',r.threshold??'',d.id,d.headers.join(' ／ '),columnText(d.gold),columnText(r.p[i]),statusName[!r.p[i]?'review':String(r.p[i])===String(d.gold)?'correct':'wrong']]));
 download('SheetPilot-V3-留出测试.xlsx',IO.xlsx(rows))
}
function studyHelp(){
 modal('实验设计和边界','<p>24 套训练模板、12 套验证模板、32 套测试模板分别保留，每套生成 3 个列序。列名可能重复，96 张测试表只代表 32 套模拟模板。24 张缺失或歧义表的参考结论是转人工。</p><p>MLP 以字符片段训练四分类器。冻结版本只看基础词表，全量微调更新 16,548 个参数，LoRA 在输入层学习秩 4 的增量，更新 2,176 个参数。这里没有调用大语言模型。</p><p>验证集选阈值时，每正确处理一张得 1 分，错放一张扣 5 分，转人工计 0 分。同分优先少错、再选高阈值。统一阈值 0.78 是补充对照。两种口径仅调整 MLP。</p><p>平均行按 3 次训练求均值，错误率为总错放数除以总放行数。精确别名等固定算法只运行一次。V2 分数已冻结。修改后的规则只用于当前工作台。</p>')
}
function setStudyPage(n){studyPage=n;study()}
function study(){
 lab=true;reviewMode=false;
 const lines=Object.entries(studyTitles).map(([m,t])=>{
  const s=studyRollup(m);
  return '<tr class="'+(algo===m?'selected-model':'')+'" onclick="studyState(\'algo\',\''+m+'\')"><td><button class="plain">'+t+'</button></td><td>'+(s.params==null?'—':s.params.toLocaleString('en-US'))+'</td><td>'+s.c+'</td><td>'+s.w+'</td><td>'+s.q+'</td><td>'+s.cov+'</td><td>'+s.err+'</td></tr>'
 }).join('');
 const data=studyList(),rowsOut=data.slice(10*studyPage,10*studyPage+10).map(({d,i,seed,pred,decision})=>'<tr onclick="studyDetail('+i+')"><td><button class="plain">'+d.id+'</button></td><td>'+(seed||'—')+'</td><td>'+esc(d.headers.join(' ／ '))+'</td><td>'+columnText(d.gold)+'</td><td>'+columnText(pred)+'</td><td>'+badge(decision)+'</td></tr>').join('');
 const current=['frozen','full','lora'].map(m=>{
  const q=Neural.predict(headers,m),c=q.cols;
  return '<div><small>'+studyTitles[m]+'</small><strong>'+columnText(c)+'</strong><span class="muted">'+(c?c.map(k=>esc(headers[k-1])).join(' ／ '):q.reason)+'</span></div>'
 }).join('');
 app.innerHTML=`<div class="title"><div><h1>评测实验室</h1><p class="sub">在 32 套留出模板的 96 张模拟表上，对比规则与小型神经网络。</p></div><div class="actions">${btn('BookOpen','实验说明','studyHelp()')}${btn('FileDown','导出对照明细','studyDownload()','primary')}</div></div>
 <div class="actions study-tabs">${btn('Sparkles','动作学习 · 144 张','lab5()')}${btn('Columns3','同表头实验 · 28 张','paired()')}${btn('FlaskConical','留出测试 · 96 张','study()','chosen')}${btn('History','原始回归 · 48 张','renderLab()')}</div>
 <section class="card labBody"><div class="between"><h2>放行与复核</h2><div class="actions"><select aria-label="阈值口径" onchange="studyState('policy',this.value)">${option('dev','按验证集选阈值',policy==='dev')}${option('shared','统一阈值 0.78',policy==='shared')}</select><select aria-label="训练轮次" onchange="studyState('trial',this.value)">${['avg','17','41','83'].map(k=>option(k,k==='avg'?'3 次训练均值':'随机种子 '+k,trial===k)).join('')}</select></div></div>
 <div class="scroller"><table class="study-metrics"><thead><tr><th>策略</th><th>更新参数</th><th>正确放行</th><th>错放</th><th>转人工</th><th>自动覆盖率</th><th>放行错误率</th></tr></thead><tbody>${lines}</tbody></table></div>
 <p class="explain">每套模板使用 3 种列序。点击策略查看逐表判断。大语言模型尚未实测，表中 LoRA 仅用于小型分类器。</p></section>
 <section class="card labBody"><div class="between"><h2>${studyTitles[algo]}　<small>${data.length} 条判断</small></h2><div class="actions"><select aria-label="对照策略" onchange="studyState('algo',this.value)">${Object.entries(studyTitles).map(([k,t])=>option(k,t,algo===k)).join('')}</select><select aria-label="结论筛选" onchange="studyState('outcome',this.value)">${option('all','全部判定',outcome==='all')+Object.entries(statusName).map(([k,v])=>option(k,v,outcome===k)).join('')}</select></div></div>
 <div class="scroller"><table><thead><tr><th>案例</th><th>种子</th><th>表头</th><th>参考列</th><th>预测列</th><th>判定</th></tr></thead><tbody>${rowsOut}</tbody></table>${!rowsOut?'<div class="block">没有符合筛选条件的记录。</div>':''}</div><div class="foot"><span>点击案例查看各策略的来源列</span>${paging(data.length,studyPage,'setStudyPage')}</div></section>
 <section class="card labBody"><div class="between"><h2>在当前表上试算</h2>${btn('Table2','返回工作台',"navigate('work')")}</div><p class="explain">${esc(fileName)}　/　${esc(book[sheet].name)}　·　固定种子 17，阈值 0.78。按订单号、实付、退款排序，仅供比较，不改变工作台。</p><div class="reviewcols live-cols">${current}</div></section>`;
}

