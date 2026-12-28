"""JSON lines worker. Stdout is reserved for the local evaluation process."""
import sys,os,json,contextlib
from pathlib import Path

def send(x):
    print(json.dumps(x,ensure_ascii=True),file=sys.__stdout__,flush=True)

def work():
    os.environ['HF_HUB_OFFLINE']='1'
    import torch
    from transformers import AutoModelForCausalLM,AutoTokenizer
    if not torch.cuda.is_available():raise RuntimeError('CUDA required')
    base=Path(sys.argv[1])
    if not base.is_dir():raise ValueError('Model directory unavailable')
    kw=dict(local_files_only=True,trust_remote_code=False)
    tok=AutoTokenizer.from_pretrained(base,**kw)
    dtype=torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
    model=AutoModelForCausalLM.from_pretrained(base,torch_dtype=dtype,**kw).to('cuda')
    if len(sys.argv)>2:
        from peft import PeftModel
        adapter=Path(sys.argv[2])
        if not adapter.is_dir():raise ValueError('Adapter directory unavailable')
        model=PeftModel.from_pretrained(model,adapter,local_files_only=True)
    model.eval()
    send({'ready':True})
    for line in sys.stdin:
        msg=json.loads(line)
        ids=tok.apply_chat_template(msg,tokenize=True,add_generation_prompt=True)
        if hasattr(ids,'keys'):ids=ids['input_ids']
        x=torch.tensor([list(ids)],device='cuda')
        if x.shape[1]+160>getattr(model.config,'max_position_embeddings',4096):raise ValueError('Input too long')
        with torch.inference_mode():
            result=model.generate(input_ids=x,attention_mask=torch.ones_like(x),do_sample=False,
                                  pad_token_id=tok.pad_token_id if tok.pad_token_id is not None else tok.eos_token_id,
                                  max_new_tokens=160)
        answer=result[0,x.shape[1]:]
        send({'text':tok.decode(answer,skip_special_tokens=True).strip(),'tokens':int(result.shape[1])})

if __name__=='__main__':
    with contextlib.redirect_stdout(sys.stderr):work()
