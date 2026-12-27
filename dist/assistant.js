// The agent does not write cells. Only applySuggestion, initiated by the user, can update a selection.
let reviewMode=false,reviewRun=null,controller=null,choices=[],selectedModel='',manual=false;
const bridge=()=>typeof location!=='undefined'&&location.hostname==='127.0.0.1'&&location.protocol==='http:';
function forgetReview(){if(controller)controller.abort();controller=null;reviewRun=null;manual=false}
function beginReview(mode='本地检查'){
 forgetReview();
 reviewRun={s:Review.session(headers,body,mapping.map(m=>({...m}))),mode,out:null,error:'',running:false,at:now()};
 return reviewRun
}
function startReview(){
 reviewMode=true;lab=false;
 $('workTab').className='';$('labTab').className='';$('agentTab').className='active';
 if(!reviewRun){const a=beginReview();a.out=checkWithEvidence(a);log('本地工具已核对 '+body.length+' 行')}
 renderReview()
}
function resetReview(){forgetReview();startReview()}
function sampleRows(detail,cols){
 const r=detail?.issues||[],refs=detail?.refs||[];
 let ids=[...new Set([...r.slice(0,3).map(x=>x.row),...refs])].slice(0,5);
 if(!ids.length)ids=body.slice(0,3).map(o=>o.n);
 if(!cols||!ids.length)return '<p class="sub">请回到映射工作台，补齐可用的来源列。</p>';
 const shown=[...new Set([...cols.map(i=>i-1),...headers.map((s,i)=>/申请退款|退款状态|requested.?refund|refund.?status/i.test(s)?i:-1).filter(i=>i>=0)])].sort((a,b)=>a-b);
 return '<div class="scroller"><table><thead><tr><th>原表行</th>'+shown.map(j=>'<th>'+col(j)+'　'+esc(headers[j])+'</th>').join('')+'<th>核对原因</th></tr></thead><tbody>'+ids.map(i=>{
  const row=rows[i-1],reason=r.find(q=>q.row===i);
  return '<tr><td><button class="plain green" onclick="locateEvidence('+i+')">第 '+i+' 行</button></td>'+shown.map(j=>'<td class="'+(j===cols[2]-1?'refundCell':'')+'">'+esc(row[j]??'')+'</td>').join('')+'<td>'+esc(reason?reason.reasons.join('，'):refs.includes(i)?'申请与实际不同':'抽样查看')+'</td></tr>'
 }).join('')+'</tbody></table></div>'
}
function locateEvidence(i){
 page=Math.max(0,Math.floor(body.findIndex(v=>v.n===i)/10));preview=false;focus=2;navigate('work');
 const row=$('scroll').querySelector('[data-row="'+i+'"]');
 if(row){row.classList.add('selected-row');row.scrollIntoView({block:'center',behavior:'smooth'})}
}
function actionText(entry){
 const a=entry.call,r=entry.result;
 if(a.action==='profile')return ['列概况 · '+col(a.column-1)+' 列',r.total+' 行，空值 '+r.empty+'，不同值 '+r.distinct+'，非零金额格式 '+r.nonzero];
 if(a.action==='check')return ['校验字段组合',r.errors.length?r.errors.join('，'):r.warnings.length?r.warnings.join('，'):'列号、金额和可用的退款状态检查通过'];
 return a.action==='submit'?['提交建议','等待人工核对，尚未更改原表']:['转人工','证据不足或校验未通过']
}
function renderReview(){
 if(!reviewMode||!reviewRun)return;
 const a=reviewRun,d=a.out?.detail,x=a.out?.cols,st=d?.stats,wait=a.running;
 const issues=d?.issues||[],trace=a.s.history;
 const msg=a.error||a.out?.reason||(wait?'正在等待本机模型选择检查工具…':manual?'等待输入下一步 JSON':issues.length?'有 '+issues.length+' 行需要核对':'以下是待你核对的映射建议');
 const warning=!!a.error||!x||!!issues.length;
 const info=st?'<div class="summarygrid">'+[['检查行数',st.total],['缺值或格式异常',st.invalid],['退款超实付',st.over],['状态与金额不符',st.statusColumn?st.positivePending+st.zeroRefunded:'未检查']].map(([s,v])=>'<div><small>'+s+'</small><strong>'+v+'</strong></div>').join('')+'</div>':'';
 app.innerHTML=`<div class="title"><div><h1>复核助手</h1><p class="sub">${esc(fileName)}　/　${esc(book[sheet].name)}　·　${body.length} 行</p></div><div class="actions">${btn('RotateCcw','重新检查','resetReview()','',wait)}${btn('FileDown','导出复核记录','saveAudit()','',wait||!trace.length)}</div></div>
 <div class="review-layout"><section class="stack">
 <article class="card"><div class="between block"><h2>来源列建议</h2>${tag(a.mode,'gray','Sparkles')}</div>
 <div class="notice ${warning?'caution':''}">${icon(warning?'CircleAlert':'CircleCheck')}${esc(msg)}</div>
 ${x?'<div class="reviewcols">'+x.map((i,k)=>'<div><small>'+names[k]+'</small><strong>'+col(i-1)+'　'+esc(headers[i-1])+'</strong>'+tag(mapping[k].ok?'保留选择':'待确认',mapping[k].ok?'':'gold')+'</div>').join('')+'</div>':''}
 <div class="actions block">${btn('Table2','返回工作台',"navigate('work')")}${x?btn('Check',mapping.every(m=>m.ok)?'查看标准表':'核对并采用','acceptReview()','primary'):''}</div></article>
 ${conflictCard(a)}${refundContrast(x)}<article class="card"><div class="between block"><h2>原表证据</h2><small>点行号可定位原始记录</small></div>${info}
 ${st?'<p class="explain">'+(st.statusColumn?'根据 '+col(st.statusColumn-1)+' 列的状态，识别出 '+st.pending+' 行未退或审核中、'+st.refunded+' 行已发生退款。':'未找到唯一的退款状态列，跳过状态核对。')+(d.refs.length?' 下方优先展示异常行及申请与实际金额不同的样本。':'')+'</p>':''}
 ${sampleRows(d,x)}${issues.length?'<div class="block">'+btn('Download','导出全部异常行号','downloadIssues()')+'</div>':''}</article>
 </section>
 <aside class="stack"><section class="card block"><h2>大模型复核</h2>${demo&&sheet===0&&hr===0&&!wait?btn('History','回放示例指令','demoReview()','full'):''}${a.mode==='示例回放'?'<p class="sub">使用预先记录的两条 JSON 指令，现场重新校验。未调用在线模型。</p>':''}<p class="sub">模型只接收表头、列号和汇总统计。不会自动发送订单明细。</p>
 ${wait?btn('X','停止调用','stopAgent()','full'):choices.length?'<select class="full" aria-label="本机模型" onchange="selectedModel=choices[+this.value]">'+choices.map((m,i)=>option(i,m,m===selectedModel)).join('')+'</select>'+btn('Sparkles','运行本机模型','modelReview()','primary full'):bridge()?btn('Search','检测本机模型','findModels()','full'):''}
 ${!wait?btn('ClipboardList','手动接入模型','manualReview()','full'):''}
 ${!bridge()?'<p class="sub">单文件版支持手动交换 JSON。自动调用请使用源码包中的本地服务。</p>':''}
 </section>
 <section class="card block"><div class="between"><h2>工具调用记录</h2><small>${trace.length} / 8 步</small></div>
 <ol class="timeline">${trace.map(entry=>{let [title,note]=actionText(entry);return '<li><strong>'+esc(title)+'</strong><div>'+esc(note)+'</div></li>'}).join('')}</ol>${trace.length?'':'<p class="sub">等待第一条工具指令。</p>'}</section></aside></div>`
}
function acceptReview(){
 const a=reviewRun,cols=a?.out?.cols;if(!cols)return;
 if(mapping.every(m=>m.ok)){preview=true;navigate('work');return}
 const changed=cols.map((c,k)=>mapping[k].ok?'':'<p>'+names[k]+' 取自 '+col(c-1)+' 列「'+esc(headers[c-1])+'」</p>').join('');
 modal('确认来源列',changed+(a.out.detail.warnings.length?'<p class="caution">'+esc(a.out.detail.warnings.join('，'))+'。确认列名后仍需核对异常行。</p>':'')+'<div class="actions">'+btn('','取消','pop.close()')+btn('Check','确认并预览','applySuggestion()','primary')+'</div>')
}
function applySuggestion(){
 const a=reviewRun,x=a?.out?.cols;if(!x||a.s.check(x).errors.length)return;
 mapping.forEach((m,k)=>{if(!m.ok)Object.assign(m,{index:x[k]-1,ok:true,human:true,manual:false})});
 a.accepted=true;log('人工采纳 '+a.mode+' 建议，依次使用 '+x.map(i=>col(i-1)).join('、')+' 列');pop.close();preview=true;focus=-1;page=0;navigate('work')
}
function saveAudit(){
 const a=reviewRun;const report={version:2,mode:a.mode,time:a.at,model:a.model||null,context:a.s.context(),events:a.s.history,proposal:a.out?.cols??null,issueRows:a.out?.detail?.issues??[],error:a.error||null,accepted:!!a.accepted};
 download('SheetPilot-review.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
}
function downloadIssues(){
 const q=reviewRun?.out?.detail?.issues||[];
 download('SheetPilot-issues.xlsx',IO.xlsx([['原表行号','复核原因'],...q.map(x=>[x.row,x.reasons.join('，')])],[0]))
}
function stopAgent(){if(!reviewRun)return;const a=reviewRun;controller?.abort();controller=null;a.running=false;a.error='本次运行已停止，原映射未更改。';renderReview()}
async function post(url,input,signal){
 const r=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal});
 if(!r.ok)throw Error('本机服务不可用，请确认已启动服务并加载本地模型。');return r.json()
}
async function findModels(){
 try{const r=await post('models',{},AbortSignal.timeout(6000));choices=r.models;selectedModel=choices[0]||'';if(!selectedModel)throw Error();renderReview()}
 catch{toast('未检测到可用的本机模型，可继续使用本地检查或手动接入。')}
}
async function modelReview(){
 if(!selectedModel||!bridge())return;
 const a=beginReview('本机大模型');a.model=selectedModel;a.running=true;
 const ac=controller=new AbortController();renderReview();
 try{
  const res=await Review.loop(a.s,async input=>{
   const v=await post('step',{...input,model:a.model},ac.signal);if(ac.signal.aborted)throw Error('已停止');return v.action
  },()=>renderReview());
  if(!ac.signal.aborted&&a===reviewRun)a.out=res
 }catch(e){if(!ac.signal.aborted)a.error=e.message}
 finally{if(a===reviewRun){a.running=false;controller=null;renderReview()}}
}
function manualReview(){
 if(!manual||!reviewRun||reviewRun.out||reviewRun.error){beginReview('手动模型');manual=true}
 const s=reviewRun.s;
 const prompt=PilotPrompt+'\n'+JSON.stringify({context:s.context(),history:s.history});
 renderReview();
 modal('手动接入模型　'+(s.history.length+1)+' / 8','<p>先检查表头是否可分享。将下面的任务复制到你选择的模型，再把它返回的单条 JSON 粘贴回来。每次调用工具后会更新任务，直到提交或弃答。</p><textarea id="instruction" readonly aria-label="任务文本">'+esc(prompt)+'</textarea><div class="actions">'+btn('ClipboardList','复制任务','copyPrompt()')+btn('FileDown','保存任务','savePrompt()')+'</div><textarea id="answer" aria-label="模型返回" placeholder="粘贴模型返回的 JSON"></textarea><p id="manualErr"></p><div class="actions">'+btn('','暂停','pop.close()')+btn('Check','校验并执行','manualStep()','primary')+'</div>')
}
function savePrompt(){download('SheetPilot-task.txt',new Blob([$('instruction').value],{type:'text/plain;charset=utf-8'}))}
async function copyPrompt(){const t=$('instruction');t.select();try{await navigator.clipboard.writeText(t.value);$('manualErr').textContent='任务已复制。'}catch{$('manualErr').textContent='已选中文本，按 Ctrl+C 复制。'}}
function manualStep(){
 const a=reviewRun;let action;
 try{action=JSON.parse($('answer').value);const {detail}=a.s.step(action);
 if(action.action==='submit')a.out={cols:action.columns,detail};
 if(action.action==='abstain')a.out={cols:null,reason:'模型选择弃答，请人工复核。'};
 if(!a.out&&a.s.history.length===8)a.error='达到调用上限，未更改原表。';
 if(!a.out&&!a.error){manualReview();return}
 manual=false;pop.close();renderReview()
 }catch(e){$('manualErr').textContent=e instanceof SyntaxError?'请粘贴一个完整 JSON 对象，不含代码围栏。':e.message}
}

// Compare the two source columns in cents without putting row contents in model context.
function refundContrast(x){
 if(!x)return '';
 const candidates=headers.map((v,j)=>/申请退款|退款申请|requestedrefund|refundrequested/.test(Engine.norm(v))?j:-1).filter(j=>j>=0);
 if(candidates.length!==1||candidates[0]===x[2]-1)return '';
 const [request,actual]=[candidates[0],x[2]-1];
 let req=0n,amt=0n,changed=0,valid=0;
 const cents=v=>{const [a,b='']=String(v).trim().split('.');return BigInt(a)*100n+BigInt(b.padEnd(2,'0'))};
 const money=v=>(v<0?'-':'')+((v<0?-v:v)/100n).toLocaleString('en-US')+'.'+String((v<0?-v:v)%100n).padStart(2,'0');
 for(const {r} of body){if(!isAmount(r[request])||!isAmount(r[actual]))continue;
 const p=cents(r[request]),q=cents(r[actual]);req+=p;amt+=q;valid++;if(p!==q)changed++}
 if(!valid)return '';
 const unit=demo?' 元':'';
 return `<article class="card block"><div class="between"><h2>选错列会差多少？</h2>${tag(changed+' 行不同',changed?'gold':'gray')}</div><div class="compare"><div><small>${col(request)} 列 · ${esc(headers[request])}</small><strong>${money(req)}${unit}</strong></div><div><small>${col(actual)} 列 · ${esc(headers[actual])}</small><strong>${money(amt)}${unit}</strong></div></div><p class="sub">若用 ${col(request)} 列代替 ${col(actual)} 列，合计${req===amt?'不变':(req>amt?'多计 ':'少计 ')+'<b>'+money(req>amt?req-amt:amt-req)+unit+'</b>'}。比较了 ${valid} 行同单位数值，排除 ${body.length-valid} 行缺失或格式异常的记录。</p></article>`
}
async function demoReview(){
 if(!demo||sheet!==0||hr!==0)return;
 const a=beginReview('示例回放');
 const tape=[{"action":"check","columns":[1,3,5]},{"action":"submit","columns":[1,3,5]}];
 try{a.out=await Review.loop(a.s,async()=>tape.shift())}
 catch(e){a.error='当前选择与示例不一致，请重置映射后再试。'}
 renderReview()
}
