"""Optional offline causal-LM adapter training for a chat model with q_proj and v_proj.
No weights are downloaded. Requires local PyTorch, Transformers and PEFT installations.
"""
from pathlib import Path
import json, argparse, os
ROOT=Path(__file__).resolve().parent

def encode(item,tokenizer):
    messages=item['messages']
    prefix=tokenizer.apply_chat_template(messages[:-1],tokenize=True,add_generation_prompt=True)
    full=tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=False)
    if hasattr(full,'keys'): full=full['input_ids']
    if hasattr(prefix,'keys'): prefix=prefix['input_ids']
    prefix,full=list(prefix),list(full)
    if not prefix or full[:len(prefix)]!=prefix or len(full)<=len(prefix):
        raise ValueError('Incompatible chat template: generation prefix does not match answer span.')
    if len(full)>2048:raise ValueError('Record exceeds the configured 2048 token guard.')
    return full,[-100]*len(prefix)+full[len(prefix):]

def main():
    p=argparse.ArgumentParser()
    p.add_argument('local_model',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('--epochs',type=int,default=2)
    p.add_argument('--rank',type=int,default=8)
    a=p.parse_args()
    if not a.local_model.is_dir() or a.output.exists() or min(a.epochs,a.rank)<1:
        p.error('Use a local model directory, a new output directory and positive settings')
    os.environ['HF_HUB_OFFLINE']='1'
    import torch
    from transformers import AutoTokenizer,AutoModelForCausalLM
    from peft import get_peft_model,LoraConfig
    if not torch.cuda.is_available():raise RuntimeError('This optional run expects a CUDA device')
    torch.manual_seed(17)
    tok=AutoTokenizer.from_pretrained(a.local_model,local_files_only=True,trust_remote_code=False)
    records=[encode(json.loads(line),tok) for line in (ROOT/'data/train-sft.jsonl').read_text('utf8').splitlines()]
    dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
    base=AutoModelForCausalLM.from_pretrained(a.local_model,local_files_only=True,trust_remote_code=False,torch_dtype=dtype)
    cfg=LoraConfig(task_type='CAUSAL_LM',r=a.rank,lora_alpha=2*a.rank,lora_dropout=.05,
                   target_modules=['q_proj','v_proj'],bias='none')
    model=get_peft_model(base,cfg).to('cuda')
    model.train()
    opt=torch.optim.AdamW([w for w in model.parameters() if w.requires_grad],lr=1e-4)
    log=[]
    for epoch in range(a.epochs):
        order=torch.randperm(len(records)).tolist()
        losses=[]
        for i in order:
            x,y=records[i]
            opt.zero_grad(set_to_none=True)
            loss=model(input_ids=torch.tensor([x],device='cuda'),labels=torch.tensor([y],device='cuda'),use_cache=False).loss
            if not torch.isfinite(loss):raise ValueError('Non-finite loss')
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
            opt.step()
            losses.append(loss.item())
        log.append(sum(losses)/len(losses))
        print(epoch+1,log[-1])
    a.output.mkdir(parents=True,exist_ok=False)
    model.save_pretrained(a.output)
    tok.save_pretrained(a.output)
    (a.output/'run.json').write_text(json.dumps(dict(epoch_loss=log,seed=17,examples=len(records),rank=a.rank)),encoding='utf8')
if __name__=='__main__':main()
