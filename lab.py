"""One entry point for a GPU lab. No downloads, no credential lookup."""
import argparse,sys,os,shutil,json,subprocess,datetime,zipfile,importlib,tempfile
from pathlib import Path
from policy.audit import audit, ensure
ROOT=Path(__file__).resolve().parent
os.environ.update(PYTHONUTF8='1',HF_HUB_OFFLINE='1',PYTHON=sys.executable)
sys.path.insert(0,str(ROOT/'experiments'))
def environment():
    warnings=[]
    node=shutil.which('node')
    print('Python',sys.version.split()[0])
    if sys.version_info<(3,10):warnings.append('请使用 Python 3.10 或更高版本')
    if not node:warnings.append('未找到 Node.js，评测需要 Node.js 22+')
    else:
        version=subprocess.check_output([node,'--version'],text=True).strip()
        print('Node.js',version)
        if int(version.lstrip('v').split('.')[0])<22:warnings.append('请切换到 Node.js 22+')
    for pkg in ['torch','transformers','peft']:
        try:
            lib=importlib.import_module(pkg)
            print(pkg,lib.__version__)
            if pkg=='torch':
                if not lib.cuda.is_available():warnings.append('当前 Python 看不到 CUDA 设备')
                else:
                    free,total=lib.cuda.mem_get_info()
                    print('GPU',lib.cuda.get_device_name(0),'空闲 / 总显存 GiB',round(free/2**30,2),round(total/2**30,2))
                    lib.zeros(1,device='cuda').add_(1);lib.cuda.synchronize()
        except Exception as e:warnings.append(pkg+' 不可用或 CUDA 自检失败，'+str(e)[:200])
    print('输出磁盘剩余 GiB',round(shutil.disk_usage(ROOT).free/2**30,2))
    return warnings

def check_model(path):
    from transformers import AutoTokenizer
    from optional_sft import encode
    ensure((path/'config.json').is_file(),'模型目录缺少 config.json')
    ensure(any(path.glob('*.safetensors')) or any(path.glob('pytorch_model*.bin')),'模型目录缺少本地权重')
    tok=AutoTokenizer.from_pretrained(path,local_files_only=True,trust_remote_code=False)
    lengths=[];out=[]
    for line in (ROOT/'policy/tool-sft.jsonl').read_text('utf8').splitlines():
        a,b=encode(json.loads(line),tok)
        lengths.append(len(a));out.append(sum(x!=-100 for x in b))
    print('最长训练序列',max(lengths),'最长监督动作',max(out))
    ensure(max(out)<=160,'动作长度超过推理上限，需先核对模型聊天模板')
    print('聊天模板与 756 条动作的损失掩码检查通过。模型加载与真实显存占用仍需试跑。')

def validate_results(folder,full):
    name='metrics.json' if full else 'smoke.json'
    report=json.loads((folder/name).read_text('utf8'))
    modes=['zero','few','agent','sft-agent']
    ensure([r['mode'] for r in report]==modes,'缺少评测方案')
    split='test' if full else 'dev'
    src=json.loads((ROOT/'policy'/(split+'.json')).read_text('utf8'))
    if not full:src=[next(d for d in src if d['kind']==k) for k in ('one','tie','weak')]
    n=len(src)
    for row in report:
        mode=row['mode']
        records=[json.loads(line) for line in (folder/(mode+'.jsonl')).read_text('utf8').splitlines()]
        ensure(row['n']==n and row['complete']==full and row['split']==split and len(records)==n,'评测数量或来源不符')
        counts={'wrong':0,'correct':0,'review':0,'invalid':0}
        for d,r in zip(src,records):
            ensure(d['id']==r['id'] and r['mode']==mode and r['split']==split,'评测编号或模式不符')
            key='review' if r['choice'] is None else 'correct' if d['gold']==r['choice'] else 'wrong'
            ensure(key==r['status'],'评分不符')
            counts[key]+=1;counts['invalid']+=int(bool(r['error']))
        ensure(all(row[k]==v for k,v in counts.items()),'汇总与原始记录不符')
    return report

def execute(args):
    print('数据检查通过',audit(),flush=True)
    if args.action=='audit':return 0
    errors=environment()
    if args.model:
        if not args.model.is_dir():errors.append('本地模型目录不存在，请核对路径')
        elif not errors:check_model(args.model)
    elif args.action!='check':errors.append('缺少本地模型目录')
    if errors:
        for e in errors:print('待处理',e)
        return 2
    if args.action=='check':
        print('基础自检通过。' if args.model else '基础环境自检通过，尚未提供本地模型路径。')
        return 0
    full=args.action=='full'
    root=ROOT/'lab-runs';root.mkdir(exist_ok=True)
    run=Path(tempfile.mkdtemp(prefix=args.action+'-'+datetime.datetime.now().strftime('%Y%m%d-%H%M%S-'),dir=root))
    print('本轮目录',run,flush=True)
    adapter=run/'adapter';folder=run/'evaluation'
    cmd=[sys.executable,'-u','policy/finetune.py',str(args.model.resolve()),str(adapter)]
    if not full:cmd+=['--limit','8','--epochs','1']
    subprocess.run(cmd,cwd=ROOT,check=True)
    subprocess.run(['node','policy/eval.cjs',str(args.model.resolve()),str(adapter),'144' if full else '3'],
         env=dict(os.environ,SHEETPILOT_OUTPUT=str(folder)),cwd=ROOT,check=True)
    results=validate_results(folder,full)
    dest=run/('full-results.zip' if full else 'smoke-results.zip')
    with zipfile.ZipFile(dest,'x',zipfile.ZIP_DEFLATED) as z:
        z.write(adapter/'run.json','training.json')
        for f in folder.glob('*.json*'):z.write(f,'evaluation/'+f.name)
    print('结果包',dest)
    print('适配器单独保存在',adapter,'，不含在结果包中。')
    if any(r['invalid'] for r in results):
        print('检测到无效模型输出。检查 JSONL 中的 error 与 trace，再判断能否正式运行。')
        if not full:return 3
    print('完整评测已核对。' if full else '仅完成验证集试跑。请核对动作和输出，再运行 full。')
    return 0

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='SheetPilot 机房助手')
    parser.add_argument('action',nargs='?',default='check',choices=['audit','check','smoke','full'])
    parser.add_argument('model',type=Path,nargs='?',help='本地指令模型目录')
    try:sys.exit(execute(parser.parse_args()))
    except Exception as e:print('已停止，未生成新成绩。',str(e),file=sys.stderr);sys.exit(1)
