"""Run the real scoring pipeline on a transport stub. No weights or model scores."""
import json,tempfile,unittest,subprocess
from pathlib import Path
from lab import audit,validate_results
REPLAY=r"""
const {runMode}=require('./policy/eval.cjs'),fs=require('node:fs'),path=require('node:path');
const dir=process.argv[1],n=Number(process.argv[2]);
const send=async(u,{body})=>{
 const q=JSON.parse(JSON.parse(body).messages.at(-1).content);
 const content=q.context?'{"action":"abstain"}':'{"columns":null}';
 return {ok:true,json:async()=>({choices:[{message:{content}}],usage:{total_tokens:10}})}
};
(async()=>{
 const report=[];
 for(const m of ['zero','few','agent','sft-agent'])report.push(await runMode(m,'stub',send,n,r=>fs.appendFileSync(path.join(dir,m+'.jsonl'),JSON.stringify(r)+'\n')));
 fs.writeFileSync(path.join(dir,n===144?'metrics.json':'smoke.json'),JSON.stringify(report))
})().catch(e=>{console.error(e);process.exitCode=1})
"""
class TestLab(unittest.TestCase):
    def test_audit(self):
        a=audit()
        self.assertEqual(a['unique_inputs'],651)
        self.assertEqual(a['conflicts'],0)
    def check_run(self,n):
        with tempfile.TemporaryDirectory() as name:
            folder=Path(name)
            subprocess.run(['node','-e',REPLAY,name,str(n)],cwd=Path(__file__).parent,check=True)
            report=validate_results(folder,n==144)
            self.assertEqual([r['invalid'] for r in report],[0]*4)
            file=folder/'few.jsonl'
            lines=file.read_text('utf8').splitlines()
            file.write_text('\n'.join(lines[:-1]),encoding='utf8')
            with self.assertRaises(ValueError):validate_results(folder,n==144)
    def test_smoke_dev(self):self.check_run(3)
    def test_full_test(self):self.check_run(144)
if __name__=='__main__':unittest.main()
