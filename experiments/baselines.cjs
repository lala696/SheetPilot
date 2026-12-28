// Score the actual V2 engine, without modifying its training list or thresholds.
const fs=require('fs'),eng=require('./engine-v2.cjs');
const data=require('./data/test.json');
const rows=data.map(d=>{
 const r=eng.run([{headers:d.headers,id:d.id,group:'heldout',gold:d.gold}],.78);
 return {id:d.id,substring:r[0].pred,exact:r[1].pred,hybrid:r[2].pred};
});
for(const key of ['substring','exact','hybrid']){
 let c=0,w=0;rows.forEach((r,i)=>{if(r[key])JSON.stringify(r[key])===JSON.stringify(data[i].gold)?c++:w++});
 console.log(key,c,w,rows.length-c-w)
}
fs.writeFileSync(__dirname+'/results/baselines.json',JSON.stringify(rows,null,2));
