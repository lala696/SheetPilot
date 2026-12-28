import unittest,json
from train import ROOT,load,score,calibrate,SEEDS,np
from optional_sft import encode

class Reproducibility(unittest.TestCase):
    def test_reload(self):
        runs=json.loads((ROOT/'results/training.json').read_text(encoding='utf8'))
        self.assertEqual(len(runs),9)
        for seed in SEEDS:
            for r in (x for x in runs if x['seed']==seed):
                weights={}
                for name in ('frozen',r['mode']):
                    with np.load(ROOT/'weights'/f'{seed}-{name}.npz') as z:
                        weights.update({k:z[k] for k in z.files})
                selected,_=calibrate(score(weights,load('dev')),load('dev'))
                self.assertEqual(selected,r['threshold'])
                self.assertEqual(score(weights,load('test')),r['records'])
    def test_train_chat(self):
        items=[json.loads(line) for line in (ROOT/'data/train-sft.jsonl').read_text(encoding='utf8').splitlines()]
        self.assertEqual(len(items),72)
        for x,d in zip(items,load('train')):
            self.assertEqual(json.loads(x['messages'][1]['content']),{'headers':d['headers']})
            self.assertEqual(json.loads(x['messages'][2]['content']),{'columns':d['gold']})
    def test_mask(self):
        class Example:
            def apply_chat_template(self,messages,tokenize,add_generation_prompt):
                return [5,6] if add_generation_prompt else [5,6,7,8]
        self.assertEqual(encode({'messages':[1,2,3]},Example()),([5,6,7,8],[-100,-100,7,8]))
if __name__=='__main__':unittest.main()
