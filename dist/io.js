// Small, dependency-free XLSX reader/writer for rectangular order sheets.
const IO=(()=>{
const te=new TextEncoder(),td=new TextDecoder(),max=32*1024*1024;
function check(ok,msg='文件结构异常，请另存为标准 XLSX 或 CSV 后重试'){if(!ok)throw Error(msg)}
function col(n){return n>=26?col(Math.floor(n/26)-1)+String.fromCharCode(65+n%26):String.fromCharCode(65+n)}
function csv(text){
 text=text.replace(/^\ufeff/,'');const head=text.split(/\r?\n/)[0];
 const delim=['，',',',';','\t'].sort((a,b)=>head.split(b).length-head.split(a).length)[0];
 let rows=[],r=[],s='',quoted=false;
 for(let i=0;i<text.length;i++){
  let ch=text[i];
  if(ch==='"'&&(quoted||!s)){if(quoted&&text[i+1]==='"'){s+='"';i++}else quoted=!quoted}
  else if(!quoted&&ch===delim){r.push(s);s='';check(r.length<256,'最多支持 256 列')}
  else if(!quoted&&(ch==='\n'||ch==='\r')){r.push(s);rows.push(r);s='';r=[];if(ch==='\r'&&text[i+1]==='\n')i++;check(rows.length<=20001,'最多支持 20,000 条数据')}
  else s+=ch
 }
 check(!quoted,'CSV 引号未闭合');if(s||r.length)rows.push([...r,s]);return rows
}
async function unzip(buf){
 const view=new DataView(buf),u=i=>view.getUint16(i,true),l=i=>view.getUint32(i,true);
 let e=buf.byteLength-22;while(e>=0&&l(e)!==0x06054b50)e--;
 check(e>=0&&u(e+10)<2000);let off=l(e+16),files=new Map(),total=0;
 for(let i=0;i<u(e+10);i++){
  check(l(off)===0x02014b50&&!(u(off+8)&1));let name=td.decode(buf.slice(off+46,off+46+u(off+28))),ptr=l(off+42),len=l(off+20),size=l(off+24),method=u(off+10);
  total+=size;check(total<=max,'工作簿解压后超过 32 MB');check(l(ptr)===0x04034b50);
  let start=ptr+30+u(ptr+26)+u(ptr+28);files.set(name,{start,len,method,size,crc:l(off+16)});
  off+=46+u(off+28)+u(off+30)+u(off+32)
 }
 return async name=>{
  const file=files.get(name);if(!file)return null;
  const {start,len,method,size,crc}=file;let data=new Uint8Array(buf,start,len);check([0,8].includes(method));
  if(method===8){
   const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   data=new Uint8Array(size);let pos=0;
   for(;;){const {done,value}=await stream.read();if(done)break;check(pos+value.length<=size);data.set(value,pos);pos+=value.length}check(pos===size)
  }
  check(crc32(data)===crc,'工作簿校验失败');const str=td.decode(data);check(!/<!DOCTYPE/i.test(str));
  const doc=new DOMParser().parseFromString(str,'application/xml');check(!doc.querySelector('parsererror'));return doc
 }
}
const nodes=(n,key)=>Array.from(n.getElementsByTagNameNS('*',key)),value=(n,key)=>nodes(n,key).map(t=>t.textContent).join('');
async function read(file){
 check(file.size>0&&file.size<=8*1024*1024,'请选择非空且不超过 8 MB 的文件');
 const buf=await file.arrayBuffer();
 if(/\.(csv|tsv)$/i.test(file.name)){
  let t=td.decode(buf);if(t.includes('\uFFFD'))t=new TextDecoder('gb18030').decode(buf);
  return [{name:'Sheet1',rows:csv(t)}]
 }
 check(/\.xlsx$/i.test(file.name),'请上传 XLSX、CSV 或 TSV 文件');
 const get=await unzip(buf),wb=await get('xl/workbook.xml'),rel=await get('xl/_rels/workbook.xml.rels'),shared=await get('xl/sharedStrings.xml');check(wb&&rel);
 const ss=shared?nodes(shared,'si').map(n=>value(n,'t')):[],sheets=[];
 const paths=new Map(nodes(rel,'Relationship').map(n=>[n.getAttribute('Id'),n.getAttribute('Target')]));
 for(const sheet of nodes(wb,'sheet')){
  if(['hidden','veryHidden'].includes(sheet.getAttribute('state')))continue;
  let path=paths.get(sheet.getAttribute('r:id'));if(!path||!path.includes('worksheets/'))continue;
  let doc=await get(path.startsWith('/')?path.slice(1):'xl/'+path);check(doc);let rows=[],formulas=0;
  for(const row of nodes(doc,'row')){
   let i=Number(row.getAttribute('r')||rows.length+1)-1;check(i>=0&&i<20001,'工作表超过 20,001 行');
   const cells=[];
   for(const c of nodes(row,'c')){
    const label=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0];
    let j=label?[...label].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1:cells.length;
    check(j<256,'工作表超过 256 列');let s=value(c,'v'),t=c.getAttribute('t');
    if(nodes(c,'f').length)formulas++;
    cells[j]=t==='s'?ss[Number(s)]??'':t==='inlineStr'?value(c,'t'):s
   }rows[i]=cells
  }
  if(rows.some(r=>r.some(x=>x.trim())))sheets.push({name:sheet.getAttribute('name'),rows:Array.from(rows,r=>r||[]),formulas})
 }
 check(sheets.length,'未找到有数据的可见工作表');return sheets
}
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
function crc32(data){let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0}
function bytes(...items){const a=new Uint8Array(items.length*2),v=new DataView(a.buffer);items.forEach((i,j)=>v.setUint16(j*2,i,true));return a}
function zip(files){
 let local=[],central=[],offset=0,length=0;
 for(const [name,s] of Object.entries(files)){
  const f=te.encode(name),d=te.encode(s),crc=crc32(d),n=d.length;
  const meta=bytes(20,0,0,0,33,crc,crc>>>16,n,n>>>16,n,n>>>16,f.length,0);
  local.push(bytes(0x4b50,0x0403),meta,f,d);central.push(bytes(0x4b50,0x0201,20),meta,bytes(0,0,0,0,0,offset,offset>>>16),f);
  length+=46+f.length;offset+=30+f.length+n
 }
 const count=Object.keys(files).length;
 return new Blob([...local,...central,bytes(0x4b50,0x0605,0,0,count,count,length,length>>>16,offset,offset>>>16,0)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function xlsx(rows,numeric=[]){
 const ns='http://schemas.openxmlformats.org/',rel=ns+'officeDocument/2006/relationships',main=ns+'spreadsheetml/2006/main',type='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const esc=s=>String(s??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const refs=(path,kind)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+path+'"/></Relationships>';
 const body=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
 const name=col(j)+(i+1),s=esc(v);return i&&numeric.includes(j)&&/^-?\d{1,12}(\.\d{1,2})?$/.test(s)?'<c r="'+name+'"><v>'+s+'</v></c>':'<c r="'+name+'" t="inlineStr"><is><t xml:space="preserve">'+s+'</t></is></c>'
 }).join('')+'</row>').join('');
 return zip({'[Content_Types].xml':'<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+type+'sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="'+type+'worksheet+xml"/></Types>',
 '_rels/.rels':refs('xl/workbook.xml','officeDocument'),'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="Orders" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':refs('worksheets/sheet1.xml','worksheet'),
 'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+main+'"><cols><col min="1" max="256" width="22" customWidth="1"/></cols><sheetData>'+body+'</sheetData><autoFilter ref="A1:'+col(rows[0].length-1)+rows.length+'"/></worksheet>'})
}
return {col,csv,read,xlsx}
})();
if(typeof module!=='undefined')module.exports=IO;
