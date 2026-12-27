const modes5={blind:'隐藏工具统计',ratio:'冲突比例',flag:'比例 + 冲突标记',rule:'纯规则核对'};
const groups5={short:'短表 · 有解',long:'长表 · 有解',tie:'多个合理候选',none:'全部有冲突',weak:'状态信息不足'};
let seed5=17,id5='C05-1',group5='short',factor5=1,view5='ratio';
function rows5(){
 return PolicyData.truth.filter(d=>group5==='short'?d.gold&&!d.stress:group5==='long'?d.gold&&d.stress:d.kind===group5)
}
function update5(k,v){
 if(k==='group'){group5=v;id5=rows5()[0].id;factor5=1}
 if(k==='seed')seed5=+v;
 if(k==='id'){id5=v;factor5=1}
 if(k==='factor')factor5=+v;
 if(k==='view')view5=v;
 lab5()
}
function help5(){
 modal('从示范动作到自主判断',`<h3>训练什么？</h3><p>先用词表定位订单号、实付和 2 至 3 个退款候选。专家示范按列序检查候选，最后提交某列或弃答。模型只看到候选是否存在、检查进度和允许查看的统计量，无法读取答案、场景类型或原始单元格。</p>
 <h3>怎么评估？</h3><p>训练、验证和测试分别使用 36、12、24 套模拟模板，每套生成 6 种情况。216 张训练表提供 756 条下一步动作记录。三种输入方案各训练 3 次，使用验证集损失选择轮次。推断从空历史开始，每步由 965 个参数的神经网络选择动作。界面显示的分数未经概率校准。</p>
 <h3>如何解读？</h3><p>72 张测试表能确定唯一列，另外 72 张应当转人工。任何不正确的提议均计为错选。规则也能解决这里的案例。数据由程序生成，观察到的差异不能直接推广至商户。这里展示小模型实测，大语言模型 LoRA 需另用源码和本地权重运行。</p>
 <p>下方扩表示例是事后诊断。只复制所有候选都没有冲突的行，并为副本更换订单号。无此类行时，行数保持不变。</p>`)
}
function rates5(r){
 const den=r.s.correct+r.s.wrong;
 return `<tr><td>${modes5[r.mode]}</td><td><div class="perf"><b style="width:${r.s.correct/144*100}%"></b><i style="width:${r.s.wrong/144*100}%"></i></div></td><td>${r.s.correct}</td><td>${r.s.wrong}</td><td>${r.s.review}</td><td>${r.s.solvableMiss}</td><td>${den?(100*r.s.wrong/den).toFixed(1)+'%':'—'}</td></tr>`
}
function save5(){
 const rows=[['案例','模板','场景','长度','方法','随机种子','训练轮次','检查数','预测列','参考列','结论','无效动作']];
 for(const r of PolicyData.reports)r.rows.forEach((t,i)=>{
  const d=PolicyData.truth[i];
  rows.push([d.id,d.family,groups5[d.kind]||(d.stress?groups5.long:groups5.short),d.rows.length,modes5[r.mode],r.seed||'',r.epoch||'',t.checks,columnText(t.choice),columnText(d.gold),!t.choice?d.gold?'有解但转人工':'必要复核':String(t.choice)===String(d.gold)?'正确':'错选',t.invalid?'是':'否'])
 });
 download('SheetPilot-V5-144张原表评测.xlsx',IO.xlsx(rows,[3,5,6,7]))
}
function lab5(){
 lab=true;reviewMode=false;
 const reports=PolicyData.reports.filter(r=>r.seed===seed5||!r.seed);
 const d=PolicyData.truth.find(v=>v.id===id5);
 const net=m=>PolicyData.weights.find(w=>w.seed===seed5&&w.mode===m);
 const expanded=Policy5.expand(d,factor5),test=m=>Policy5.play(expanded,m,net(m).net);
 const r=test(view5),weights=net(view5);
 const select=(k,label,options,active)=>`<label>${label} <select aria-label="${label}" onchange="update5('${k}',this.value)">${options.map(([v,name])=>option(v,name,v===active)).join('')}</select></label>`;
 const bars=[1,2,4,8,16].map(f=>{
  const data=Sensitivity5.filter(x=>x.seed===seed5&&x.factor===f);
  return `<button class="fold5 ${factor5===f?'on':''}" onclick="update5('factor',${f})" aria-pressed="${factor5===f}"><span>×${f}</span>${data.map(x=>`<div style="--h:${100*x.correct/36}%"><i></i><b>${x.correct}</b></div>`).join('')}</button>`
 }).join('');
 const trace=r.trace.map(({call:a,result:v,p,y})=>{
  const st=v.stats,title=a.action==='check'?'检查 '+col(a.columns[2]-1)+' 列':a.action==='submit'?'建议 '+col(a.columns[2]-1)+' 列':a.action==='abstain'?'转人工':'无效动作';
  const n=st?st.zeroRefunded+st.positivePending:0;
  return `<li><div class="between"><b>${title}</b><small>动作分数 ${(100*p[y]).toFixed(1)}%</small></div>${st?`<div class="muted">${n} 行状态冲突，占 ${(100*n/st.total).toFixed(2)}%${st.pending+st.refunded<st.total?' · 存在未知状态':''}${Math.min(st.refunded,st.pending)<2?' · 某类不足两行':''}</div>`:''}</li>`
 }).join('');
 const decisions=['ratio','flag'].map(m=>{
  const x=test(m),a=x.choice,correct=String(a)===String(d.gold);
  return `<div class="e-row"><span>${modes5[m]}</span><strong>${a?col(a[2]-1)+' 列':'转人工'}</strong>${tag(correct?a?'正确':'必要复核':a?'错选':'有解但弃答',correct?'':a?'red':'gold')}</div>`
 }).join('');
 const ref=Evidence.analyze(expanded.headers,expanded.rows);
 const sample=expanded.rows.slice(0,d.rows.length).map((row,i)=>`<tr><td>${i+2}</td>${row.map((v,j)=>{
  const q=ref.checks.find(a=>a.i===j+1);
  const mismatch=q&&ReviewConflict5(row,ref,i);
  return `<td class="${q?(mismatch.has(j+1)?'conflict':'hilite'):''}">${esc(v)}</td>`
 }).join('')}</tr>`).join('');
 function ReviewConflict5(row,z,i){
  const set=new Set();
  for(const q of z.checks)if(q.refs.includes(i+2))set.add(q.i);
  return set
 }
 const summary=d.gold?col(d.gold[2]-1)+' 列':'转人工';
 app.innerHTML=`<div class="title"><div><h1>工具调用策略实验</h1><p class="sub">一行退款冲突，会被更多正常订单掩盖吗？</p></div><div class="actions">${btn('BookOpen','实验说明','help5()')}${btn('FileDown','导出全部原表结果','save5()','primary')}</div></div>
 <div class="actions study-tabs">${btn('Sparkles','动作学习 · 144 张','lab5()','chosen')}${btn('Columns3','同表头实验 · 28 张','paired()')}${btn('FlaskConical','留出测试 · 96 张','study()')}${btn('History','原始回归 · 48 张','renderLab()')}</div>
 <section class="card labBody"><div class="between"><h2>模拟测试集　<small>24 套模板 · 72 张有唯一答案</small></h2><div class="actions">${select('seed','随机种子',[17,41,83].map(v=>[v,v]),seed5)}</div></div>
 <div class="scroller"><table class="study-metrics"><thead><tr><th>处理方式</th><th>正确 / 错选 / 复核</th><th>正确提议</th><th>错选</th><th>转人工</th><th>有解但转人工</th><th>提议中错选占比</th></tr></thead><tbody>${reports.map(rates5).join('')}</tbody></table></div>
 <div class="explain">前三行是同一结构的小型神经网络。隐藏统计时仅保留候选位置与检查进度。最后一行是规则对照。表内为原始测试结果，下面的扩表只影响单例推断。</div></section>
 <div class="between pick4"><h2>保持冲突行不变</h2><div class="actions">${select('group','场景',Object.entries(groups5),group5)}${select('id','表格',rows5().map(v=>[v.id,v.id]),id5)}</div></div>
 <div class="review-layout five"><section class="stack"><article class="card block"><div class="between"><h2>36 张有解短表中，模型选对了几张？</h2>${tag('配对实验','gray')}</div>
 <div class="keys5"><span>只用冲突比例</span><span>增加冲突标记</span></div><div class="grid5">${bars}</div>
 <p class="sub">点击倍数，改变下方案例中无冲突行的份数。上图固定使用 36 张有解短表，纵轴上限为 36 张。</p></article>
 <article class="card block"><div class="between"><h2>${d.id}　${d.rows.length} → ${expanded.rows.length} 行</h2>${tag('参考判断 · '+summary,'gray')}</div><p class="sub">无冲突行保留 ${factor5} 份。各模型重新读取扩展后的表格。</p>${decisions}
 <div class="scroller"><table class="pairgrid"><thead><tr><th>行</th>${d.headers.map((h,j)=>`<th>${col(j)}　${esc(h)}</th>`).join('')}</tr></thead><tbody>${sample}</tbody></table></div>
 <p class="sub">仅展示原表。绿色为退款候选，橙色为与状态冲突的金额。</p></article></section>
 <aside class="stack"><article class="card block"><h2>逐步推断</h2><div class="actions select5">${select('view','输入',Object.entries(modes5).slice(0,3),view5)}</div>
 <ol class="timeline">${trace}</ol><p class="sub">每步先选动作，再获得工具返回值。动作分数未经校准。</p></article>
 <article class="card block"><h2>训练记录</h2><div class="e-row">示范动作 <b>756 条</b></div><div class="e-row">验证集最优轮次 <b>${weights.epoch} / 80</b></div><div class="e-row">验证集交叉熵 <b>${weights.loss.toFixed(5)}</b></div><p class="sub">网络结构为 24 → 32 → 5。这里运行的是本地小模型，独立大模型评测脚本在源码包内。</p></article></aside></div>`
}
