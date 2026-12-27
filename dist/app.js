const $=id=>document.getElementById(id),app=$('app'),pop=$('popup');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const icon=n=>'<svg aria-hidden="true" class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+icons[n]+'</svg>';
document.querySelectorAll('[data-icon]').forEach(x=>x.outerHTML=icon(x.dataset.icon));
const btn=(n,t,f,c='',disabled=false)=>'<button class="'+c+'" onclick="'+f+'" '+(disabled?'disabled':'')+' aria-label="'+esc(t||({ChevronLeft:'上一页',ChevronRight:'下一页',X:'关闭',RotateCcw:'重置映射'}[n]))+'">'+(n?icon(n):'')+esc(t)+'</button>';
const tag=(t,c='',n='')=>'<span class="tag '+c+'">'+(n?icon(n):'')+esc(t)+'</span>';
const names=['订单号','实付金额','退款金额'],strategies=['宽松匹配','精确匹配','规则 + 分类模型'],groups={standard:'标准列名',aliases:'别名变体',missing:'缺失字段',ambiguous:'多列歧义',distractor:'干扰列'},statusName={correct:'正确放行',wrong:'错误放行',review:'转人工'};
const col=IO.col,option=(v,t,s)=>'<option value="'+v+'" '+(s?'selected':'')+'>'+esc(t)+'</option>';
let book=[],fileName='',demo=true,sheet=0,rows=[],headers=[],body=[],hr=0,mapping=[],preview=false,focus=2,page=0,logs=[],lab=false,threshold=.78,filter=2,statusFilter='',groupFilter='',labPage=0,labResults=[],toastTimer,loading=0;
const now=()=>new Date().toTimeString().slice(0,8);
function log(s){logs.unshift([now(),s]);logs=logs.slice(0,80)}
function toast(s){$('toast').textContent=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',3700)}
function modal(t,html){pop.innerHTML='<div class="between"><h2>'+esc(t)+'</h2>'+btn('X','','pop.close()','plain')+'</div>'+html;if(!pop.open)pop.showModal()}
function help(){modal('使用说明','<h3>1. 导入订单明细</h3><p>拖入或选择 XLSX、CSV、TSV 文件。上限 8 MB，单表最多 20,000 条数据、256 列。支持切换工作表和表头行。切换会重新识别，请先导出需要保留的结果。</p><h3>2. 核对推荐列</h3><p>先用别名精确匹配，再用本地训练的字符分类模型推荐列。分数未经校准。预测、申请和计划类金额不会自动放行。点击定位原列查看数据，也可以手动更换来源列。</p><h3>3. 使用复核助手</h3><p>本地工具按金额、退款状态检查整表。自动模型调用需另行启动本机服务。手动模式下，先检查任务内容，再决定是否交给其他模型。模型建议须由你确认。</p><h3>4. 检查并导出</h3><p>标准表保留订单号、实付金额和退款金额。请核对金额单位。原表不被修改，公式只读取已保存的计算值，日期等格式不会保留。原始订单明细留在浏览器内，刷新后清除。</p><div class="actions">'+btn('Download','下载示例表','sampleDownload()')+btn('Check','知道了','pop.close()','primary')+'</div>')}
function download(name,blob){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)}
function example(){
 const goods=['轻量折叠伞','陶瓷马克杯','帆布托特包','便携保温杯','亚麻靠垫','香氛蜡烛','纯棉浴巾','桌面收纳盒','不锈钢餐具','玻璃花瓶','蓝牙音箱','旅行收纳袋'];
 const money=[89,49.9,129,159,79,99,69.9,39,59,119,249,89.9],r=[['订单号','商品名称','实付金额','申请退款金额','货款退回','退款状态']];
 for(let i=0;i<128;i++){let j=i%12,p=money[j],st=[0,1,0,2,0,3,1,0,2,0,0,1][j],req=st?p:0,refund=st===1?p:st===3?29:0;r.push(['OD'+(26080101+i),goods[j],p.toFixed(2),req.toFixed(2),refund.toFixed(2),['无退款','已退款','审核中','部分退款'][st]])}return r
}
function sampleDownload(){download('零售订单明细.xlsx',IO.xlsx(example(),[2,3,4]))}
function loadDemo(){forgetReview();loading++;book=[{name:'订单明细',rows:example()},{name:'海外订单',rows:[['Order ID','Amount Paid','Requested Refund','Refund'],['US0001','29.90','20','10'],['US0002','16','0','0'],['US0003','45','45','45']]}];demo=true;fileName='零售订单明细.xlsx';logs=[];pick(0)}
function chooseDemo(){modal('使用示例数据','<p>当前映射会被替换，尚未导出的调整将清除。</p><div class="actions">'+btn('','取消','pop.close()')+btn('','载入示例','pop.close();loadDemo()','primary')+'</div>')}
async function upload(f){if(!f)return;const n=++loading;try{
 toast('正在读取表格…');let data=await IO.read(f);if(n!==loading)return;
 data=data.filter(s=>s.rows.some(r=>r.some(v=>String(v).trim())));if(!data.length)throw Error('文件中没有可读取的数据');
 book=data;demo=false;fileName=f.name;logs=[];pick(0);toast('已在本地读取 '+book.length+' 个工作表')
}catch(e){if(n===loading)modal('未能导入表格','<p>'+esc(e.message)+'</p><p>可尝试用 Excel 另存为 XLSX 或 UTF-8 CSV 后再导入。原表仍然保留。</p>')}}
$('file').onchange=e=>{upload(e.target.files[0]);e.target.value=''};
let dragTimer;document.addEventListener('dragover',e=>{e.preventDefault();$('drag').className='on';clearTimeout(dragTimer);dragTimer=setTimeout(()=>$('drag').className='',220)});
document.addEventListener('drop',e=>{e.preventDefault();$('drag').className='';if(!pop.open)upload(e.dataTransfer.files[0])});
function pick(i){forgetReview();
 sheet=+i;rows=book[sheet].rows;let best=-1,idx=0;
 rows.slice(0,25).forEach((r,n)=>{const fields=r.filter(v=>String(v).trim()),score=fields.filter(x=>/[订单交易支付退金额]|order|paid|refund/i.test(x)).length*2+Math.min(6,fields.length)-n*.2;if(score>best){best=score;idx=n}});
 log('读取 '+fileName+' / '+book[sheet].name);reset(idx)
}
function reset(i=hr){forgetReview();
 hr=Number(i);const count=rows.reduce((n,r)=>Math.max(n,r.length),0);
 headers=Array.from({length:count},(_,j)=>String(rows[hr][j]??'').trim());body=rows.slice(hr+1).map((r,i)=>({r,n:i+hr+2})).filter(v=>v.r.some(x=>String(x).trim()));
 mapping=Engine.classify(headers,.78);focus=mapping.findIndex(m=>!m.ok);preview=false;page=0;
 log('表头位于第 '+(hr+1)+' 行，自动匹配 '+mapping.filter(m=>m.ok).length+' 个字段');navigate('work')
}
function navigate(v){reviewMode=false;$('agentTab').className='';lab=v==='lab';$('workTab').className=lab?'':'active';$('labTab').className=lab?'active':'';lab?lab5():render()}
function inspect(k){focus=k;preview=false;render();scrollColumn()}
function scrollColumn(){const x=$('focused'),el=$('scroll');if(x&&el){el.scrollLeft+=x.getBoundingClientRect().left-el.getBoundingClientRect().left-el.clientWidth/2+x.clientWidth/2;el.scrollIntoView({block:'nearest'})}}
function selectColumn(k,v){forgetReview();let m=mapping[k];m.index=+v;m.ok=false;m.manual=true;m.reason='等待确认';focus=k;preview=false;render();scrollColumn()}
function confirmField(k){
 const m=mapping[k];if(m.index<0||mapping.some((x,i)=>i!==k&&x.index===m.index))return;
 forgetReview();m.ok=true;m.human=true;m.manual=false;log('人工确认 '+names[k]+' 取自 '+col(m.index)+' 列「'+headers[m.index]+'」');focus=mapping.findIndex(x=>!x.ok);render();toast(focus<0?'所有字段已确认，可以预览并导出':'已确认 '+names[k])
}
function isAmount(v){return /^\d{1,12}(\.\d{1,2})?$/.test(String(v??'').trim())}
function badCell(r,j){let a=mapping.map(m=>r[m.index]??'');return j===0?!String(a[0]).trim():!isAmount(a[j])||(j===2&&Number(a[2])>Number(a[1]))}
function exportTable(){
 if(!body.length||mapping.some(m=>!m.ok)||new Set(mapping.map(m=>m.index)).size!==3)return;
 const review=Review.session(headers,body,mapping).check(mapping.map(m=>m.index+1));
 const flagged=new Set(review.issues.map(q=>q.row));
 const bad=body.filter(o=>flagged.has(o.n));
 if(review.errors.length){modal('来源列需要重新确认','<p>'+esc(review.errors.join('，'))+'。请检查来源列。</p><div class="actions">'+btn('Table2','重新选择','pop.close()')+btn('Download','仍按手动选择导出','pop.close();saveTable()')+'</div>');return}
 if(bad.length){modal('有 '+bad.length+' 行需要核对','<p>'+esc(review.warnings.join('，'))+'。首个问题位于原表第 '+bad[0].n+' 行。若继续，原值会保留，不会自动补零。</p><div class="actions">'+btn('Eye','查看异常','pop.close();locateEvidence('+bad[0].n+')')+btn('Download','保留原值导出','pop.close();saveTable()','primary')+'</div>');return}saveTable()
}
function saveTable(){download(fileName.replace(/\.[^.]*$/,'')+'_标准表.xlsx',IO.xlsx([names,...body.map(o=>mapping.map(m=>o.r[m.index]??''))],[1,2]));log('已生成标准表，共 '+body.length+' 行');render();toast('标准表已生成')}
function paging(total,p,fn,size=10){const n=Math.max(1,Math.ceil(total/size));return '<div class="row">'+btn('ChevronLeft','',fn+'('+(p-1)+')','',p<=0)+'<span>'+(p+1)+' / '+n+'</span>'+btn('ChevronRight','',fn+'('+(p+1)+')','',p>=n-1)+'</div>'}
function switchPage(n){const left=$('scroll').scrollLeft;page=n;render();$('scroll').scrollLeft=left}
function cellClass(i){let k=mapping.findIndex(x=>x.index===i);return k<0?'':(mapping[k].ok?'good':'warn')+(k===focus?' focus':'')}
function table(){
 const cols=preview?mapping.map(m=>m.index):headers.map((_,i)=>i),head=preview?names:headers;
 let t='<table class="sheet"><thead><tr class="letters"><th>#</th>'+cols.map((i,j)=>'<th class="'+cellClass(i)+'">'+(preview?col(j):col(i))+'</th>').join('')+'</tr><tr><th class="idx">'+(hr+1)+'</th>';
 t+=cols.map((i,j)=>{let k=mapping.findIndex(x=>x.index===i);return '<th title="'+esc(head[j])+'" class="'+cellClass(i)+' '+(k>=0?'head':'')+'" '+(k>=0?'onclick="inspect('+k+')"':'')+(focus>=0&&focus===k?' id="focused"':'')+'>'+esc(head[j]||'未命名')+'</th>'}).join('')+'</tr></thead><tbody>';
 t+=body.slice(page*10,page*10+10).map(({r,n})=>'<tr data-row="'+n+'"><td class="idx">'+n+'</td>'+cols.map((i,j)=>{let v=r[i]??'',k=mapping.findIndex(m=>m.index===i),bad=preview&&badCell(r,j);return '<td class="'+cellClass(i)+(bad?' bad':'')+(k>0||/金额|款项/.test(headers[i])?' number':'')+'" title="'+esc(v)+'">'+(i<0?'未选择':esc(v))+'</td>'}).join('')+'</tr>').join('');
 return t+'</tbody></table>'+(!body.length?'<p class="note">表头下没有数据，请调整表头行或更换工作表。</p>':'')
}
function field(m,k){
 const clash=m.index>=0&&mapping.some((a,i)=>i!==k&&a.index===m.index);
 const req=k===2&&headers.some(s=>s.includes('申请退款')||/requested.refund/i.test(s));
 const msg=clash?'同一列不能重复映射，请重新选择。':m.index<0?'请选择对应的源列，缺失时请补充原表。':Engine.blocked.test(Engine.norm(headers[m.index]))?'该列可能并非实际发生金额，请核实业务含义。':req?'请核对实际到账的退款，排除申请后尚未退回的金额。':m.conflict?'存在多个含义相近的列，请对照原表选择。':'请对照原表核实列名及数值。';
 return `<div class="field ${m.ok?'':'warn'}"><div class="fieldTitle"><b>${names[k]}</b>${m.ok?tag(m.human?'已确认':'已匹配','','CircleCheck'):tag('待复核','gold','CircleAlert')}</div>
 <select aria-label="${names[k]}来源列" onchange="selectColumn(${k},this.value)">${option(-1,'选择来源列',m.index<0)}${headers.map((h,j)=>option(j,col(j)+'　'+(h||'未命名'),m.index===j)).join('')}</select>
 <div class="between"><span>${m.manual?'手动选择':m.human?'人工确认':m.index<0?'未匹配':m.method==='模型推荐'?'模型评分 '+(m.score*100).toFixed(1)+'%':'精确匹配'}</span>${m.index>=0?'<button class="smallbtn" style="min-height:0;margin:0;width:auto;background:none;color:var(--green);padding:0;font-size:.81rem" onclick="inspect('+k+')">定位原列</button>':''}</div>
 ${m.ok?'':'<div class="hint">'+icon('Info')+'<span>'+esc(msg)+'</span></div>'+btn('Check','确认映射','confirmField('+k+')','',clash||m.index<0)}</div>`
}
function render(){
 let done=mapping.filter(m=>m.ok).length,ready=done===3&&body.length>0;
 app.innerHTML=`<div class="title"><div><h1>订单字段映射</h1><p class="sub">核对来源列，将不同格式的订单明细整理为标准表。</p></div><div class="actions">${btn('FlaskConical','动作学习实验',"navigate('lab')")}${demo?btn('Download','下载示例','sampleDownload()'):btn('FileSpreadsheet','载入示例','chooseDemo()')}${btn('Upload','导入表格',"$('file').click()",'primary')}</div></div>
 <div class="work"><section class="card"><div class="filedata"><div class="file"><div class="fileicon">${icon('FileSpreadsheet')}</div><div><div class="row"><strong title="${esc(fileName)}">${esc(fileName)}</strong>${demo?tag('示例','gray'):''}</div><div class="muted">${body.length.toLocaleString()} 行数据　${headers.length} 列　${book.length} 个工作表</div></div></div>
 <label class="controls">表头行<select aria-label="表头行" onchange="reset(this.value)">${rows.slice(0,Math.max(100,hr+1)).map((_,i)=>option(i,'第 '+(i+1)+' 行',i===hr)).join('')}</select></label></div>
 ${book[sheet].formulas?'<p class="note">此表含公式，仅读取已缓存的计算结果，请核对空白值。</p>':''}
 <div class="tabline"><nav><button class="${preview?'':'active'}" onclick="preview=false;render()">${icon('Table2')}原始表格</button><button class="${preview?'active':''}" onclick="preview=true;render()">${icon('Columns3')}标准表预览</button></nav>
 <div class="legend"><span><i class="swatch"></i>已匹配</span><span><i class="swatch amber"></i>待复核</span></div></div>
 <div class="scroller" id="scroll">${table()}</div>
 <div class="foot"><label class="row">${icon('Grid2X2')}<select aria-label="工作表" onchange="pick(this.value)">${book.map((s,i)=>option(i,s.name,i===sheet)).join('')}</select></label>
 <div class="row"><span>${body.length?page*10+1:0}–${Math.min(page*10+10,body.length)} / ${body.length} 行</span>${paging(body.length,page,'switchPage')}</div></div></section>
 <aside class="card"><div class="paneltop"><div class="between"><h2 class="row">${icon('Sparkles')}字段匹配</h2><div class="row"><span class="muted">${done} / 3 已完成</span>${btn('RotateCcw','','reset()','plain')}</div></div><div class="meter">${mapping.map(m=>'<div class="'+(m.ok?'':'wait')+'"></div>').join('')}</div>${btn('Sparkles','查看复核证据','startReview()','reviewLink')}</div>
 ${mapping.map(field).join('')}<div class="export">${btn('FileDown','导出标准表','exportTable()','primary full',!ready)}<small>${ready?'XLSX 格式，保留原始订单号':done<3?'请先确认剩余 '+(3-done)+' 个字段':'暂无可导出的订单'}</small></div></aside></div>
 <details class="card logs"><summary>${icon('History')}处理记录 ${tag(logs.length,'gray')}<span class="last muted ell">${esc(logs[0]?.[1])}</span><span class="end">${icon('ChevronDown')}</span></summary>${logs.map(([t,s])=>'<p><time>'+t+'</time>'+esc(s)+'</p>').join('')}</details>`;
}
function filtered(){return labResults.filter(r=>r.k===filter&&(!statusFilter||r.status===statusFilter)&&(!groupFilter||r.group===groupFilter))}
function caseDetail(id){
 const rr=labResults.filter(r=>r.id===id),item=rr[0],lookup=a=>a?a.map(x=>col(x-1)+' '+esc(item.hs[x-1])).join(' ／ '):'应转人工';
 modal('案例 '+id+'　'+groups[item.group],'<p>依次匹配订单号、实付金额、退款金额</p><p>'+item.hs.map((s,i)=>col(i)+'　'+esc(s)).join('<br>')+'</p><h3>参考答案</h3><p>'+lookup(item.gold)+'</p>'+rr.map(r=>'<h3>'+strategies[r.k]+'　'+badge(r.status)+'</h3><p>'+(r.pred?lookup(r.pred):'未自动放行')+'</p>').join(''))
}
const badge=s=>tag(statusName[s],s==='wrong'?'red':s==='review'?'gold':'');
function traceDownload(){
 let a=[['案例','类型','策略','状态','表头','预测列号','参考列号'],...labResults.map(r=>[r.id,groups[r.group],strategies[r.k],statusName[r.status],r.hs.join(' / '),r.pred?.join(',')||'复核',r.gold?.join(',')||'复核'])];
 download('SheetPilot_评测明细.xlsx',IO.xlsx(a));toast('已生成全部 144 条策略记录')
}
function renderLab(){
 labResults=Engine.run(CASES,threshold);let data=filtered(),shown=data.slice(10*labPage,10*labPage+10);
 const cards=strategies.map((s,k)=>{
 const rr=labResults.filter(r=>r.k===k),[c,w,q]=['correct','wrong','review'].map(x=>rr.filter(r=>r.status===x).length),auto=c+w;
 return `<article class="card stat"><div class="between"><h2>${s}</h2>${tag(k===2?'本地模型':'基线',k===2?'':'gray')}</div><div class="stats"><strong>${(auto/48*100).toFixed(2)}%</strong><small>自动覆盖率</small></div>
 <div class="bar">${[c,w,q].map((n,i)=>n?'<i style="width:'+n/48*100+'%;background:'+['#15936a','#e47a6b','#d7dfe3'][i]+'"></i>':'').join('')}</div><div class="between"><span class="green">正确 ${c}</span><span style="color:#ad403a">错误 ${w}</span><span class="muted">复核 ${q}</span></div><p class="sub">已放行样本的错误率　${auto?(100*w/auto).toFixed(2)+'%':'—'}（${w}/${auto}）</p></article>`
 }).join('');
 app.innerHTML=`<div class="title"><div><h1>评测实验室</h1><p class="sub">用 16 种模拟订单表头及其列序变体，共 48 个案例，对比三种映射策略。</p></div><div class="actions">${btn('BookOpen','评测说明','method()')}${btn('FileDown','导出评测明细','traceDownload()','primary')}</div></div>
 <div class="actions study-tabs">${btn('Sparkles','动作学习 · 144 张','lab5()')}${btn('Columns3','同表头实验 · 28 张','paired()')}${btn('FlaskConical','留出测试 · 96 张','study()')}${btn('History','原始回归 · 48 张','renderLab()','chosen')}</div>
 <section class="evalCards" style="margin-top:18px">${cards}</section><div class="note">${icon('SlidersHorizontal')}模型放行阈值 <input type="range" min="40" max="100" value="${Math.round(100*threshold)}" aria-label="放行阈值" oninput="$('level').textContent=this.value+'%'" onchange="threshold=+this.value/100;labPage=0;renderLab()"><b id="level">${Math.round(threshold*100)}%</b>${btn('RotateCcw','恢复默认','threshold=.78;labPage=0;renderLab()','plain')}<span class="muted">仅影响本页模型对照实验，工作台固定使用 78%。</span></div>
 <section class="card labBody"><div class="between"><h2>逐例对照　<small>${data.length} 条</small></h2><div class="actions"><select aria-label="评测策略" onchange="filter=+this.value;labPage=0;renderLab()">${strategies.map((s,k)=>option(k,s,k===filter)).join('')}</select>
 <select aria-label="案例类型" onchange="groupFilter=this.value;labPage=0;renderLab()">${option('','全部类型',!groupFilter)+Object.entries(groups).map(([k,s])=>option(k,s,k===groupFilter)).join('')}</select>
 <select aria-label="放行状态" onchange="statusFilter=this.value;labPage=0;renderLab()">${option('','全部状态',!statusFilter)+Object.entries(statusName).map(([k,s])=>option(k,s,k===statusFilter)).join('')}</select></div></div>
 <div class="scroller"><table><thead><tr><th>案例</th><th>类型</th><th>原表列名</th><th>预测列</th><th>参考列</th><th>判定</th><th>详情</th></tr></thead><tbody>
 ${shown.map(r=>`<tr onclick="caseDetail('${r.id}')"><td>${r.id}</td><td>${groups[r.group]}</td><td>${esc(r.hs.join(' / '))}</td><td>${r.pred?.map(x=>col(x-1)).join(', ')||'—'}</td><td>${r.gold?.map(x=>col(x-1)).join(', ')||'复核'}</td><td>${badge(r.status)}</td><td><button class="plain" aria-label="查看 ${r.id}">${icon('Eye')}</button></td></tr>`).join('')}</tbody></table>${!shown.length?'<p class="note">暂无符合条件的案例，请更换筛选条件。</p>':''}</div>
 <div class="foot"><span>点击任意案例查看三种策略的选择</span>${paging(data.length,labPage,'setLabPage')}</div></section>`
}
function setLabPage(n){labPage=n;renderLab()}
function method(){modal('如何读这份评测',`<h3>数据与标签</h3><p>16 组人工构造的表头分别按原顺序、反序、首列移至末尾测试。参考答案标明三列的正确位置或要求转人工。任一列错配即视为整表错误。</p><h3>三种策略</h3><p>宽松匹配选首个包含别名的列。精确匹配要求每个别名唯一命中。混合策略优先应用规则，再用字符 1–3 元组和四分类 Softmax 模型补充候选，排除申请、预估等非实际金额。列名歧义或分数不足时转人工。</p><h3>指标与限制</h3><p>自动覆盖率 = 自动放行数 ÷ 48。放行错误率 = 错误放行数 ÷ 自动放行数。训练示例与评测表头有重叠，同一模板的变体彼此相关。结果仅用于回归测试，无法推断真实业务准确率。模型分数未经概率校准。</p>`)}
loadDemo();

