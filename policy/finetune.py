"""LoRA on local chat weights. Train on one next action per record; no downloads."""
from pathlib import Path
import argparse, os, json, sys, random
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'experiments'))
from optional_sft import encode

def train():
    p=argparse.ArgumentParser()
    p.add_argument('model',type=Path);p.add_argument('adapter',type=Path)
    p.add_argument('--epochs',type=int,default=2);p.add_argument('--limit',type=int,default=0)
    a=p.parse_args()
    if not a.model.is_dir() or a.adapter.exists() or a.epochs<1 or a.limit<0:
        p.error('Expected existing local model and new adapter directory, valid epochs and limit')
    os.environ['HF_HUB_OFFLINE']='1'
    import torch,transformers,peft
    if not torch.cuda.is_available():raise RuntimeError('CUDA required')
    torch.manual_seed(17);random.seed(17)
    kwargs=dict(local_files_only=True,trust_remote_code=False)
    tok=transformers.AutoTokenizer.from_pretrained(a.model,**kwargs)
    lines=(ROOT/'tool-sft.jsonl').read_text('utf8').splitlines()
    examples=[encode(json.loads(line),tok) for line in lines[:a.limit or None]]
    dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
    base=transformers.AutoModelForCausalLM.from_pretrained(a.model,torch_dtype=dtype,**kwargs)
    cfg=peft.LoraConfig(task_type='CAUSAL_LM',r=8,lora_alpha=16,lora_dropout=.05,target_modules=['q_proj','v_proj'],bias='none')
    model=peft.get_peft_model(base,cfg).to('cuda')
    model.train();model.print_trainable_parameters()
    params=[w for w in model.parameters() if w.requires_grad]
    opt=torch.optim.AdamW(params,lr=1e-4)
    logs=[]
    for epoch in range(a.epochs):
        random.shuffle(examples);losses=[]
        for i,(x,y) in enumerate(examples):
            opt.zero_grad(set_to_none=True)
            loss=model(input_ids=torch.tensor([x],device='cuda'),labels=torch.tensor([y],device='cuda'),use_cache=False).loss
            if not torch.isfinite(loss):raise ValueError('Nonfinite loss')
            loss.backward();torch.nn.utils.clip_grad_norm_(params,1.0,error_if_nonfinite=True);opt.step()
            losses.append(loss.item())
            if (i+1)%50==0:print(epoch+1,i+1,sum(losses[-50:])/50,flush=True)
        logs.append(sum(losses)/len(losses))
    a.adapter.mkdir(parents=True,exist_ok=False)
    model.save_pretrained(a.adapter);tok.save_pretrained(a.adapter)
    run=dict(seed=17,n=len(examples),epoch_loss=logs,base_name=a.model.name,epochs=a.epochs,rank=8,lr=1e-4,
             trainable=sum(w.numel() for w in params),torch=torch.__version__,transformers=transformers.__version__,peft=peft.__version__)
    (a.adapter/'run.json').write_text(json.dumps(run,indent=2),encoding='utf8')
    print(run)
if __name__=='__main__':train()
