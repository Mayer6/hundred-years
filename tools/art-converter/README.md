# 百年行旅 · 原画转换引擎 v0.1
**这不是新的真人 NPC 完成版。** 它是不用 CUDA、无需服务器、无需训练权重的第一条真实转换路径。

## 已实现
- 以具有共同尺度、视角、分割透明背景的正交图组输入。带来源声明与文件 SHA-256。至少四个分布均匀的方位，建议八个水平视图与俯仰补充。留出视图不得参与生成。
- 每张图计算轮廓距离，三维体素交集求形，再以插值等值面输出闭合候选几何；从原画投射真正 UV 贴图，而不是平面精灵或屏幕人脸贴图。使用法向、近似可见性择取纹理投影源，边缘外扩防黑缝。
- 输出 GLB、原始贴图图集及结构化报告（实际网格、输入散列、轮廓 IoU、未充分观测面比例、耗时），可独立 Blender/glTF 导入。
- 首次样例为独立解析渲染的原创彩纹陶器测试物，未使用用户游戏角色或真实考古照片。运行中不需要任何网络。

## 使用
Python 3.10+，numpy / scipy / Pillow；没有专门的 3D AI 服务。默认 CPU 限制每边 96 格，允许 32–160。见 demo/manifest.json 的实际输入格式。
```sh
python converter.py demo/manifest.json result --resolution 96
python test_converter.py
blender -b -t 4 -P verify_blender.py -- "$(pwd)/demo/output"
```

输入必须真正是同一对象、同一中心/尺度、已知正交镜头，且前景为 RGBA。普通单张图不可以凭空精确恢复背面。本版不会自行生成视角，也不会补做/冒充未观察到的细节。

## 整体引擎设计（后续）
1. **原画包**：同一实体 ID、固定年龄/身高、正侧背+45°和近脸，标注遮挡与推定。用独立留出视角评估轮廓、颜色、脸和服装。正交参数人工录入或由标定求解。单图通过真实 3D 模型适配器推断缺面；仅作为推断候选。
2. **几何层**：可插拔后端：当前 CPU calibrated hull；Mac Metal/MLX TRELLIS.2 候选（公开移植项目需 16 GB 以上、兼容检查、DINOv3 权限，未在本机跑通）；有权可用 CUDA 的设备再选择原版。几何与原画关键点约束迭代；凹陷识别另需深度或多视角匹配，不能靠轮廓解决。
3. **材质层**：分离皮肤、眼、发丝、衣料、金属、木石。原画纹理与光照分离，补法线/粗糙/金属等 PBR 贴图，当前 CPU 仅投射颜色并使用常量粗糙度。做 UV 接缝融合、隐藏面标记，不在脸上二维覆贴。
4. **人物层**：将重建高模与许可允许的标准拓扑配准、重新投射材质、保持 NPC 稳定身份与真实身高、骨骼/皮肤权重、服装各部物理约束、年龄变化、口型表情。这些尚未实现；自动绑骨不能和静态 GLB 混淆。
5. **场景层**：按建筑、地面、家具、植被分区，统一世界尺度、碰撞、寻路、天气与材质。完整场景需几何可走动而不是海报或有限视角景深。
6. **输出层**：原始高模、PC 及移动端 LOD、GLB、纹理、可复验报告、输入与模型权重的来源权限。开放仓只提交获准全球再分发的资产。保留原 NPC 数据与游戏世界后端，由渲染层替换资产。
7. **验收层**：同机位的原画/实机并排，脸、体态、发型、衣饰高一致性；多个留出角、双灯光；真实走停转身、自然表情；内存、帧时间以及移动设备。技术 PASS 不等于写实美术 PASS。

## 重要限制
视觉外壳法上的凹槽、重叠衣物、发丝、眼睑和皮肤复杂形变不可由轮廓精确推断。原画组必须一致，否则拒绝或显式失败。官方 GLB 在动画绑定、LOD、材质和遮挡检查前不得标为可用游戏 NPC。请勿把合成测试标为历史复原。

## 首次实跑验收（云端 CPU）
- 10 张输入视图、2 张不参与转换的留出角；96³，约 8 秒完成重建、UV 和 GLB。真实 115,200 个三角面，接缝拆分前几何边界边和非流形边均为 0。
- 独立 Blender 4.3.2 实际导入、渲染：正面轮廓交并比 98.73%，两个留出角均为 94.88%。留出角内部 RGB 绝对误差均值约 8.9–11.5/255；纹理存在投影接缝，未达到人物审美验收。
- 单图、重复和分布不足的输入被拒绝；不宣称单张任意生图能精确转换 1:1。详见 VALIDATION.json。此阶段独立工具未进入游戏正式渲染。

## v0.2 实验增量：人物表面细节和原画预处理
v0.1 的轮廓指标不代表真实感。新后端可从**已标定的多视角深度**与 RGBA 联合求交，并生成高频法线残差贴图、保留更平滑的几何法线；在最小深度剔除与平滑混合对照后选取稳定参数。此项没有从单张图凭空获取真实深度；不会自动把模型的相对深度当米或填补不可见面。
- RGB-D 输入：同一坐标系的正交照片与 `depth_encoding: "uint16le_front_dot_span_v1"`。每个视图的 `depth` 文件按行、由上至下的 little-endian uint16，不含头；每个像素映射到相对标定中心沿相机正向的世界坐标 `z = 2*span_m*u16/65535 - span_m`。透明背景不参与。与 RGBA 使用完全相同原始像素尺寸，输入/输出深度来源和量纲需核实。 `python converter.py manifest.json output --resolution 160 --depth-assisted`；较密网格上限224，峰值资源随视图/表面复杂度增长，不能假定手机适配。默认 RGB 路径保持。
- 单图原画：macOS 原生 Vision `swift landmarks.swift image.png > landmarks.json`、`swift person-mask.swift image.png mask`；`python prepare_reference.py image.png output --landmarks landmarks.json` 保持输入长宽比，输出完整观察视图与脸部裁切及映射。
- 本地深度模型候选 [Apple 官方 Depth Anything V2 Small F16 Core ML](https://huggingface.co/apple/coreml-depth-anything-v2-small)（Apache-2.0）。官方模型包 `DepthAnythingV2SmallF16.mlpackage` 下载后，`swift coreml-depth.swift path/to/DepthAnythingV2SmallF16.mlpackage output/face-input.png output/face-relative`。输出浮点**相对深度**及元数据。模型输入518×392；保留原图与映射；禁止将归一化相对深度直接传给上述真实标定深度后端。权重独立下载，不提交用户原画、模型、原始/重建扫描及私人素材。
- 验收：`quality_gate.py` 在已标定相机的**真实渲染**上分别查轮廓、实际深度、局部眼/鼻/口颜色和两套光照；错误五官/光照负例即使轮廓相同也不能通过。 `python test_rgbd.py` 可复验解析RGB-D和负例逻辑。此工具只给静态技术检验结果，永远不自称人物、原画、真实动作和用户美术验收通过。
- 真实头部技术样本：见 `VALIDATION_RGBD.json`。Infinite Scan by Lee Perry-Smith，CC BY 3.0，Morgan McGuire / Guedis Cardenas 格式转换，Keijiro Takahashi 适配，[原公开包](https://github.com/keijiro/InfiniteScan)。由真实授权扫描网格生成标定 RGB-D 视图作隔离技术原型，18输入3留出；未使用真人身份作为游戏NPC，未发布扫描或产物。224³高模约54.6万三角面仍需LOD和骨骼。不同于直接从真实相机照片或单张AI原画生成三维真人。
- 仍未完成：原画真实侧/背视角、摄像机/尺度/相对深度与可信深度标定、拟合可动标准拓扑、真实服饰结构、表情/行走动作和用户视觉批准。

## v0.3 实验：单幅原画对既有蒙皮骨架的有限约束配准
- `fit_rig.py` 输入原有标准 GLB、同一静止网格上实际射线相交的具名脸部观测 JSON（`groups` 含各点的 `point: [x,y,z]` 和 `face: [i,j,k]`）、参考图 Vision 点位 JSON。先验证点确实位于源模型对应三角面，稳健估计相机，按单幅轮廓与五官约束做有界平滑局部变形。单幅相对深度不作为真实米制坐标。中性对称与眼眶保护避免追逐单张姿态和拉坏眼睛；眼球、衣物、头发和骨骼权重不改。当前限定单个共享顶点、无 morph targets 的蒙皮 GLB；非通用 Maya/UE 导入器。
- `python fit_rig.py base.glb mesh_hits.json reference-landmarks.json candidate.glb` 输出候选及 `candidate.fit.json`，仅位置和法线缓冲允许变化；越界三角、翻面、应变和局部奇异变形拒绝。控制点留出检验仍然是拟合内的观察，不是最终真实渲染分数。
- 必须用渲染器实际加载候选与原网格，在同机位重新识别五官。 `python fit_render_gate.py reference.json before-render.json after-render.json observation.json --before-camera before-render-report.json --after-camera after-render-report.json` 独立评价对齐两瞳孔的相对距离（最低15%观察误差下降，不允许眼区域明显倒退）；即使通过也只是送审的技术门，不等同真实感或用户批准。 `python test_fit_rig.py` 使用非人脸简化控制点验证有界变形及负例。
- 本地实际单图试验见 VALIDATION_RIG_FIT.json，69骨、4条动画数据及真实WebGL行走头骨位置采样、纹理/权重/鞋与衣装数据保持。初次无眼保护的方案虽然实际识别误差下降约30%，眼睛形变不自然，明确弃用。保护后实际独立观察仅约5.9%下降，未达技术观察门，更未过写实美术。不得发布试验人物、不用用户未确认参考图替换现有NPC。
