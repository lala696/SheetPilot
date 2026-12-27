# SheetPilot

**Which column records the money actually refunded?** SheetPilot checks candidate columns against order status and payment data, shows the rows that disagree, and leaves ambiguous cases for human review.

[中文介绍](README.zh-CN.md) · [Offline demo](dist/index.html) · [Reproduce the experiment](#reproduce-the-experiment) · [GPU guide](policy/GPU.md)

## Try it in a minute

Download and extract this repository, then open `dist/index.html` in Chrome or Edge. The interface is in Chinese. The included demo runs offline, without installing dependencies.

1. Open **复核助手** (Review). On the 128 simulated orders, the requested refund total exceeds the actual refund total by **3,109.00**. Inspect row 5 to see why a pending request can be misleading.
2. Open **评测实验室 → 动作学习** (Evaluation → Policy). Choose seed 17 and case **C05-1**. Increase the number of copies of the consistent rows from ×1 to ×16. The contradictory rows stay unchanged.
3. Select **全部有冲突 → C10-5**. Both the evidence and the model’s proposed action are visible. Would you approve the selection?

## When a conflict becomes rare

One conflicting order in a long table can carry as much evidence as one in a short table. A classifier using only the fraction of conflicting rows became increasingly likely to abstain as the table grew. An explicit indicator for **any conflict** preserved the signal.

![Paired diagnostic on 36 synthetic order tables. Correct proposals from the rate model fall from 35.33 to zero as consistent rows are replicated. Adding a conflict indicator keeps the count at 36.](sensitivity.svg)

The chart is a **post-hoc diagnostic** using the same 36 solvable short tables at every step. Only consistent rows were copied, with fresh order IDs. Counts are averages across three training seeds. [Underlying observations](policy/sensitivity.json)

### Held-out evaluation

The test split contains 144 synthetic tables from 24 header templates. Half have one defensible answer. Half need a reviewer. A proposal is correct only when the order ID, payment and refund columns all match. Proposing any mapping for an ambiguous table counts as an error.

| Inputs or policy | Correct proposals | Wrong proposals | Sent for review |
|---|---:|---:|---:|
| Check progress only | 0 | 0 | 144 |
| Conflict rate and quality checks | 35.33 | 1 | 107.67 |
| Same inputs plus an any-conflict indicator | 72 | 0 | 72 |
| Deterministic rules | 72 | 0 | 72 |

Learned results average seeds 17, 41 and 83. The rule baseline matched the best model. Every policy made 360 checks per test run. These findings support using simple validation rules for this task. Real merchant data, lower tool costs and independent LLM performance remain unverified. [Per-table predictions](policy/metrics.json)

## How the policy works

- **Candidate generation** uses a vocabulary to identify one order ID, one payment and two or three refund candidates.
- **Read-only checks** inspect the amount and refund status. The model sees progress and permitted aggregate features. The original cells remain available for local inspection.
- **Decision** uses a 965-parameter NumPy network to check the next candidate in a fixed order, propose a checked candidate or abstain. The simulator starts each table with an empty action history.
- **Review** keeps the policy experiment separate from the interactive workbench. The user confirms proposed mappings before applying them.

The training split contains 216 tables and 756 demonstrated actions. A separate 72-table validation split selects checkpoints. The three splits share vocabulary but have disjoint header combinations. All records are synthetic. The generator and the rule baseline use the same business assumptions.

## Reproduce the experiment

Use Node.js 22+, Python 3.10+ and NumPy. The first two checks run from a fresh checkout without any GPU.

```bash
python lab.py audit
node --test policy/policy.test.cjs
```

To regenerate the training data, weights, metrics and diagnostic from the project root, run the commands below in order. They replace the generated outputs in your working copy.

```bash
python policy/generate.py
node policy/teach.cjs
python policy/train.py
node policy/score.cjs
node policy/sensitivity.cjs
python plot.py
```

| Explore | Where to start |
|---|---|
| Browser demo and workbook import | [Workbench](dist/index.html) · [Example workbook](examples/orders.xlsx) |
| Validation tools and decision policy | [Tool protocol](dist/review.js) · [Policy](dist/policy.js) |
| Training and evaluation | [Teacher traces](policy/teach.cjs) · [Training](policy/train.py) · [Scoring](policy/score.cjs) |
| Earlier experiments | [Paired tables](experiments/challenge/) · [Header classification](experiments/) · [Regression tests](benchmark/) |
| Optional language model experiments | [Lab checklist in Chinese](START-HERE.md) · [LoRA training](policy/finetune.py) · [Evaluation](policy/eval.cjs) |

The optional language model workflow requires local weights and a compatible CUDA environment. The reported policy ablation uses a small neural classifier. No language model benchmark scores are claimed.

## Data and attribution

Use the offline demo with the bundled synthetic workbook. If you connect a local model, review the selected header row and your inference service configuration first. The local bridge sends header names and summary information. Keep private workbooks and generated model logs out of the repository.

Icons by Lucide contributors. [Third-party notices](dist/NOTICE.txt)
