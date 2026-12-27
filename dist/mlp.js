// Browser inference for the exact same hashed MLP as experiments/train.py, seed 17.
const Neural=(()=>{
 const encoder=new TextEncoder();
 const crc=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
 function hash(s){let x=0xffffffff;for(const b of encoder.encode(s))x=crc[(x^b)&255]^(x>>>8);return (x^0xffffffff)&511}
 function features(h){
  const s=Array.from('^'+Engine.norm(h)+'$'),indices=new Set();
  for(let n=1;n<4;n++)for(let i=0;i+n<=s.length;i++)indices.add(hash(s.slice(i,i+n).join('')));
  return [...indices].sort((a,b)=>a-b)
 }
 function probabilities(h,mode){
  const x=features(h),p=mode==='full'?Learned.full:Learned.frozen,z=p.c.slice();
  for(let i=0;i<32;i++){
   let a=0;for(const j of x)a+=p.W[j*32+i]+(mode==='lora'?Learned.delta[j*32+i]:0);
   const t=Math.tanh(p.b[i]+a/Math.sqrt(x.length));
   for(let k=0;k<4;k++)z[k]+=t*p.V[i*4+k]
  }
  const score=z.map(v=>Math.exp(v-Math.max(...z))),sum=score.reduce((a,b)=>a+b,0);
  return score.map(x=>x/sum)
 }
 function predict(hs,mode,cutoff=.78){
  if(hs.length<3)return {cols:null,reason:'可选列不足'};
  const p=hs.map(h=>probabilities(h,mode)),cols=[];let min=1;
  for(let k=0;k<3;k++){
    const ids=hs.map((_,i)=>i).sort((a,b)=>p[b][k]-p[a][k]),[i,j]=ids;
    const top=p[i][k],second=p[j][k];
    if(top!==Math.max(...p[i])||top-second<.15||second>.6)return {cols:null,reason:'候选缺失或有歧义'};
    min=Math.min(min,top);cols.push(i+1)
  }
  if(new Set(cols).size!==3||min<cutoff)return {cols:null,reason:'未达到放行条件'};
  return {cols,reason:'候选已生成'}
 }
 return {predict,probabilities}
})();
