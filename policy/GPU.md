# 在 GPU 机房复现工具调用实验

当前包只包含合成数据、策略小模型和代码。下面的大语言模型路径尚未在 GPU 上执行。请先做小规模联通检查，保留运行日志。不要把脚本替身、动作分类器或小规模检查的结果混入正式成绩。

## 1　准备环境

使用你有权访问的本地指令模型目录，模型需要原生支持聊天模板、系统提示和 q_proj、v_proj 层。使用带 CUDA 的 PyTorch、Transformers、PEFT、NumPy、Python 3.10+ 和 Node 22+。根据机房已装环境选择兼容版本。脚本只读本地权重，不运行模型仓库的自定义代码。工作目录为解压出的 SheetPilot 根目录。

```bash
python -c "import torch, transformers, peft; print(torch.cuda.is_available(), torch.__version__, transformers.__version__, peft.__version__)"
node --version
node --test policy/policy.test.cjs
export PYTHON="$(command -v python)"
export MODEL="/path/to/local/instruct-model"
```

确认输出 CUDA 可用。将 MODEL 换成本机实际目录。若有多张卡，在任务调度和资源许可范围内选卡。根据显存选择适用的小参数模型。训练仅用一张卡，单条前向，不自动量化。支持 BF16 时采用 BF16，其他情况使用 FP32，所需显存可能更高。

## 2　先试跑，再训练

```bash
python policy/finetune.py "$MODEL" policy/adapter-smoke --limit 8 --epochs 1
node policy/eval.cjs "$MODEL" policy/adapter-smoke 3
```

检查四个模式均能完成。试跑使用验证集中的三张表，生成 smoke.json。若输出格式经常无法解析，请核对模型聊天模板、是否默认输出思考内容、系统指令以及 160 个新 token 的输出上限。禁止通过查看测试答案调整提示词。正式跑分前固定这些设置。所有适配器均需使用新目录，重复运行请更改目录名称。

```bash
python policy/finetune.py "$MODEL" policy/adapter-main --epochs 2
node policy/eval.cjs "$MODEL" policy/adapter-main 144
```

训练端固定种子 17，LoRA 秩为 8，alpha 为 16，dropout 为 0.05，学习率为 0.0001。只监督下一条助手动作及结尾标记，屏蔽提示词的损失。若模板前缀不一致或训练序列超过 2048 token，编码器中止，避免错误截断。适配器目录的 run.json 记录训练设置、版本、训练损失与可训练参数量。请确保评估用的基础模型与训练完全一致。

## 3　解释四组结果

| 模式 | 权重 | 可见输入 |
|---|---|---|
| zero | 基础权重 | 任务说明和表头 |
| few | 基础权重 | 同上，另附 4 个旧版训练集映射示例 |
| agent | 基础权重 | 表头和工具调用历史，最多 8 步 |
| sft-agent | 基础权重 + 本次适配器 | 与 agent 相同的输入和工具预算 |

重点比较 agent 和 sft-agent，这两组使用相同输入协议。前两组只能看表头，无法区分同名表头下互换的退款值。小型动作网络另外获得词表生成的候选组合，不能据此直接比较语言模型与小网络的推理能力。

每个模型通过独立的本机 Python 子进程加载，不需要对外开放端口。推理使用贪心解码。输出目录为 policy/gpu-时间戳。每种模式的 JSONL 含原始输出、检查记录、错误、总 token 数与耗时。小规模轮次使用 1 至 72 张验证表，正式跑满 144 张测试表才产生 metrics.json。中断时只保留已写的明细。脚本不会给不完整的轮次生成完整成绩。

- correct、wrong、review 分别统计三列正确、错选和转人工。invalid 单独记录格式或动作不合法的输出，也计入转人工。
- coverage 为有具体建议的比例，conditionalError 为提议中的错误比例，wrongRate 以所有表为分母。没有建议时 conditionalError 为空。
- meanTokens 为每张表所有请求的输入加输出 token 数均值，含重复历史。meanCalls 为平均请求次数。p50ms 和 p95ms 是每张表全流程延迟，含进程通信与工具执行，不含权重加载。第一条推理可能有预热影响。
- 输出只针对 144 张合成表。该脚本生成的结果不适用于 V4 的 28 题导入入口。如需发布，先检查推理日志、目录信息、模型许可和数据授权。

## 4　保留失败样例

按模板汇总结果，分别检查短表、长表、多解、无有效列和状态缺失。记录基础模型选对但微调后选错的案例，区分 JSON 解析问题、未检查就提交、过度调用、列号错误和过度弃答。采用新的独立模板验证任何后续改动。
