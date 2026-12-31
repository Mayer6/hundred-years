# 世界模型训练语料
- 运行 `node training/export.cjs ./local-training-data`，生成 `train.jsonl`、`validation.jsonl`、`test.jsonl`、`fiction.jsonl`、`evidence.jsonl` 和含 SHA256 的 manifest。文件是可复现结构化训练样本，不代表模型已经训练完成。
- 每个场景输入包括时空、气候、资源、历史事件、全球人口估计与已记录名人；输出为原创机制、候选行动、可否执行、经真实模拟副本校验的结果。服务器确认前只读。虚构/神话样本另行存放，不得覆盖历史事实；剧情机制需受到所属世界包的允许。
- 后续原作语料接收合同：source/title/author/publishedAt/rankingSource/rankingDate/license/permission/allowedScope；只有确实具备使用权的材料才进入可分发数据集。热门榜单用于发现题材，原创因果模板以状态、目标、冲突、选择、后果为单元；不把受保护故事的长段文本或完整剧情作为开源项目训练正文。
- 目标训练流程：先历史知识与模拟状态约束，做事件提议 SFT，再用服务端合法性与因果一致性反馈校验，验证留出的机制与不同世界；模型不拥有直接修改人口/物资的权限。GPU、基座模型、训练超参和效果待真实训练后另行记录。
