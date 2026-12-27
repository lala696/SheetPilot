// Node 22+. Static workbench and a loopback-only, opt-in model bridge.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const prompt=require('./dist/protocol.js');
const root=path.join(__dirname,'dist');
const files=new Set(fs.readdirSync(root));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.txt':'text/plain'};
const base='http://127.0.0.1:11434/v1/';
const safeModel=name=>typeof name==='string'&&/^[A-Za-z0-9._:/-]{1,160}$/.test(name)&&!name.toLowerCase().includes('cloud');
async function request(endpoint,init={},transport=fetch){
 const r=await transport(base+endpoint,{...init,redirect:'error',signal:AbortSignal.timeout(endpoint==='models'?4000:60000)});
 if(!r.ok)throw Error('model endpoint unavailable');
 return r.json()
}
async function callModel({model,context,history},transport=fetch){
 if(!safeModel(model)||context?.schema!=='sheetpilot-2'||!Array.isArray(history)||history.length>=8)throw Error('invalid model request');
 const payload={model,temperature:0,max_tokens:160,stream:false,response_format:{type:'json_object'},messages:[{role:'system',content:prompt},{role:'user',content:JSON.stringify({context,history})}]};
 const r=await request('chat/completions',{method:'POST',body:JSON.stringify(payload),headers:{'Content-Type':'application/json'}},transport);
 const action=r?.choices?.[0]?.message?.content;
 if(typeof action!=='string'||action.length>4096)throw Error('invalid completion');
 return {action}
}
function create(transport=fetch){
 const server=http.createServer(async(req,res)=>{
  const host='127.0.0.1:'+server.address().port;
  function reply(status,data,type='application/json'){
   res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; connect-src 'self'"});
   res.end(type==='application/json'?JSON.stringify(data):data)
  }
  if(req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host))return reply(403,{error:'仅允许本机同源访问'});
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(req.method==='GET'&&files.has(name)&&mime[path.extname(name)])return reply(200,fs.readFileSync(path.join(root,name)),mime[path.extname(name)]);
  if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')return reply(403,{error:'不支持的请求'});
  try{
   if(name==='api/models'){
    const data=await request('models',{},transport);
    return reply(200,{models:data.data.map(x=>x.id).filter(safeModel)})
   }
   if(name==='api/step'){
    let size=0,parts=[];for await(const b of req){size+=b.length;if(size>98304)return reply(413,{error:'表头过长'});parts.push(b)}
    const input=JSON.parse(Buffer.concat(parts).toString('utf8'));
    return reply(200,await callModel(input,transport))
   }
   return reply(404,{error:'未找到接口'})
  }catch{return reply(502,{error:'本机模型服务没有返回可用结果，请检查服务与模型。'})}
 });
 return server
}
if(require.main===module){
 const s=create();s.on('error',e=>{console.error('服务启动失败',e.message);process.exitCode=1});
 s.listen(Number(process.env.PORT||5279),'127.0.0.1',()=>console.log('SheetPilot: http://127.0.0.1:'+s.address().port))
}
module.exports={create,callModel};
