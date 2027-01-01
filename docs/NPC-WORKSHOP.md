# 居民造型工坊与 .hylook 文件

[打开独立工坊](../workshop.html) · [试用五视图](../workshop.html#example) · [回到游戏](../index.html) · [轮廓重建与纹理烘焙原理](./VISUAL-HULL.md)

工坊把同一位成年角色的多角度全身图重建为可旋转的静态网格。应用后，游戏用整套网格替换指定居民的可见外观，保留这位居民的身份、经历和行为。模型的头发、身体、背包与衣物一起移动。当前没有单件换衣、唇形同步或由照片推断表情骨骼的功能。

## 先选操作入口

| 入口 | 能选择谁 | 适用情形 |
| --- | --- | --- |
| 游戏菜单中的「居民造型工坊」 | 当前开局里可编辑的本地成年居民 | 给本次旅程的某个街坊换造型 |
| 对话或「众生名册」中的「编辑这位居民的造型」 | 对应居民及当前本地名单 | 指定某一代人。名册还能带入本地名单以外的一个有效居民编号 |
| 直接打开 `workshop.html` | 唐初、都城、种子 `618729` 的第 0 天示范名单 | 脱离游戏试做、导出或给示范人物应用。可在同一来源的游戏首页进入「人物特写」查看 |
| [穿越者造型](../studio.html) | 玩家自己的角色卡 | 调整玩家的面容、发型和服装。居民造型包由工坊读取 |

要给自己的存档换造型，先从独立工坊「保存造型包」，再进入该存档，从目标居民处打开工坊，在「应用与导出」里「读造型包」，核对姓名、年龄和职业后点「应用到此人」。直接打开 `workshop.html#edit` 不会自行取得游戏中的角色名单。名册内的远方居民仍按原有出场规则活动，安装造型不会把他传送到面前。

## 用一组图制作角色

1. 点击「试用五视图」先走通流程，或导入 PNG、JPEG、WebP。可用分开的图片或一张横排转面图。单个输入文件最多 24 MiB、2400 万像素，尽量使用平整背景或透明遮罩。
2. 使用同一个成年角色的 2 至 5 张等比例、等姿态全身图。让手臂稍离躯干，双脚间留缝。用「剪影」检查发顶、指尖、鞋底、背包边缘，清掉地面阴影和图中文字。前后视图无法单独确定厚度，优先补一张侧面。
3. 统一头顶、脚底与竖直中线。角度以度为单位，正面为 0°，鼻尖朝画面右边的左侧面为 +90°，背面为 180°，右侧面为 −90°，默认斜侧为 +33°。至少一对视角的较小夹角要在 30° 至 150° 之间。贴近镜头的广角照片或不同步的姿态会造成重影、断肢和侧面变形。
4. 点「生成三维模型」。拖动旋转、滚轮缩放、按住 Shift 拖动平移。用「素模」检查鼻梁、腋下、腿间、后脑和鞋底，再用「线框」检查细长面与孤立碎片。先修剪影，再调身高、肩宽、腰围和厚度。出现「待更新」时须重新生成。
5. 在「应用与导出」选择顶点色或 1K、2K 烘焙贴图，填写造型名。若要保留旧版本，先载入旧造型并另存包，再替换。选择「恢复原貌」仅删除这位居民的本地绑定。「清空本机工作台」清掉当前参考图和预览，保留已安装的造型。

重建依赖轮廓与颜色。衣服下的结构和被遮挡的凹面没有充分的空间信息，细发、饰品、手指可能与相邻表面合并。贴图能保留投影可见的妆容和图案，也可能把原图的阴影一起带入模型。没有源图证据的位置会用邻近颜色补足。

## 局部雕刻

「雕刻」页可以直接修改指定三维表面。先转到合适角度，再选推拉、抹平、外扩或内收。滚轮缩放，按住空格临时转动，Shift 拖动平移。触屏可用双指缩放。用小半径和低力度先试，修肩线、发梢或鞋尖时可开启镜像。撤销和恢复也可用 Ctrl 或 ⌘ 配合 Z 和 Shift+Z。每次完整拖动算一笔，历史有 32 笔和约 24 MiB 的上限。

[画笔](../src/characters/sculpt-brush.js)从射线命中位置沿相连表面求邻域，排除背面、遮挡和过深部分，避免一笔拉动身后另一片几何。若移动会导致局部三角面翻转，系统会缩小位移或跳过。手动调整不会增删三角面，也不会重新切割贴图，适合局部细化。大幅变形会拉伸原有纹理，复杂重拓扑需在外部建模软件中处理。使用造型包保存编辑后的网格，原图、遮罩和撤销历史不包含在包中。

向游戏导入工坊模型有两条路径。直接给当前居民应用时使用[居民造型库](../src/core/npc-costumes.js)。作为玩家自己的穿越身体时使用[本体造型库](./PLAYER-AVATAR.md)。两者独立存储与管理。

## 精度、预览和运行成本

| 选项 | 建议 |
| --- | --- |
| 网格精度 96 / 144 | 草稿或普通居民。适合先修姿态与剪影 |
| 208 | 工坊默认值。可先用这里的结果核对脸、衣领和手部 |
| 288 / 320 | 原图清楚且轮廓对齐时再尝试。尺寸数值表示沿身高的采样精度，面数取决于形体 |
| 高清参考图投影 | 只作用于当前预览。切换视角会从原图重新取色，导出或应用时需要另外选择烘焙 |
| 轻量顶点色 | 无贴图，包较小。小字、刺绣和眼部细节容易被顶点插值抹平 |
| 1K / 2K 贴图 | 1024² 或 2048² RGBA，单张原始像素各约 4 或 16 MiB。还要为几何、UV、上传缓冲和缩小级别留空间 |

「严格按全部轮廓求交」适合已精确对齐的设定图。它禁用人体形状修正、圆角和轮廓容差，姿态偏差也会被直接反映到模型上。具体参数和限制见[重建说明](./VISUAL-HULL.md)。

游戏使用右手米制坐标，+X 向画面右方，+Y 向上，+Z 朝正面观察者，脚底在 Y=0。游戏先把人物归一到 1.74 米的动作空间，再按记录身高缩放。步态、呼吸、手势和转头使用按位置估计的形变。长裙、合并双腿、交叉手臂或大件行李可能随错关节，发布前要在游戏中试走。

| `buildVisitorMesh` 的 detail | 运行时网格与颜色 |
| --- | --- |
| 小于 0.5 | 远景最多 18,000 面，使用顶点色 |
| 0.5 至小于 1 | 常规视距最多 80,000 面，使用顶点色 |
| 1 至小于 2 | 有贴图时保留完整网格与 UV。无贴图时最多 220,000 面 |
| 2 及以上 | 保留原始网格，有贴图则展开 UV |

人物特写使用近景档。街头是否进入近景还取决于距离、视野和画质。当前近景条件包括距离小于 3.65 米且画质至少为 1。游戏在较远处主动切回顶点色，UV 接缝无需跟随简化后的三角形。内核生成上限为 36 万面。造型包校验上限为 64 万面，单个文件和解码后的模型数组各限 64 MiB。达到任一上限时降低精度或重新选择较小贴图后导出。能被造型包加载的外部网格还要满足各个导出器自己的上限。

## 交换文件与本地保存

| 格式 | 包含什么 | 后续用途 |
| --- | --- | --- |
| `.hylook` | 名称、位置、法线、RGB 顶点色、三角形，可选 UV 和烘焙贴图 | 游戏内再次读取、跨设备迁移、绑定另一位成年居民 |
| 无贴图 `.glb` | glTF 2.0 静态网格，`POSITION`、`NORMAL`、线性 `COLOR_0` 和索引 | 在支持顶点色的三维工具中检查和编辑 |
| 贴图 `.glb` | 沿 UV 接缝拆分顶点，写入 `TEXCOORD_0` 和一张内嵌 PNG 基础色贴图 | 需要保留图案的静态展示与编辑 |
| `.obj` | 文本网格，`v x y z r g b`、`vn` 和 `f v//vn`。部分导入器忽略额外的 RGB 分量 | 核查几何或进入兼容顶点色的工具。没有 UV、贴图或 MTL |

工坊当前只读取 `.hylook` 造型包。GLB 和 OBJ 用于外部工具，均不含骨骼、动作或原始参考图。要在游戏中继续使用，请同时保存一份 `.hylook`。包内没有原来的视角校准、遮罩编辑记录或未烘焙原图，重新调整轮廓或重烘贴图时还需要另行保留源图。

- 浏览器会把绑定写入同一来源的 IndexedDB 数据库 `hundred-years-costumes-v1`。来源包括协议、主机和端口。不同浏览器配置、不同端口和公开站点之间不会自动同步。离线使用可通过相同地址的本地静态服务打开解压目录。直接用 `file:` 打开时浏览器可能限制跨页面存储或 Worker。
- 同一时代、种子和实际人物代次共用一套外观。键形如 `tang/618729/p0g0` 或 `tang/618729/n999999g1`。街坊使用 `p0` 至 `p89` 的有效槽位，跳过 `p25`。数字名册的显示人号从 1 开始，程序编号从 0 开始，不能把显示人号直接当成键。继任者拥有新代次。系统会拒绝未满 18 岁的人物、儿童角色和历史人物。
- 同一绑定可跨同种子分支复用。外观库独立于游戏存档与轨迹，复制存档不会带走它。浏览器拒绝写入时，界面会标出「当前窗口有效」。在关闭或刷新前导出包，临时内存中的修改不能保证恢复。
- 工坊本地处理参考图。包与外部模型都可能保留可辨认的外貌、服饰、文字和图案。仅导入有权使用的成年角色图，分享前另行确认素材授权和肖像使用范围。不要把私人信息写进造型名。校验和只能发现传输出错，不能证明来源或授权。

## 给开发者的接口示例

在已加载本地脚本的上下文中调用。生成器依赖数学、网格、角色卡、身体、衣装和写实头部模块。脚本装载顺序可参考 [hull-worker.js](../src/characters/hull-worker.js)。调用以下示例另需加载 [npc-costumes.js](../src/core/npc-costumes.js)。重建和烘焙为同步计算，页面可将其放进专用 Worker。

```js
const frames = SampleViews.build(384)
const mesh = MultiHull.build(frames, {
  resolution: 144, height: 1.74, align: false, projection: true
})
mesh.atlas = HullAtlas.bake(mesh, frames, { size: 1024 })
const packet = NPCCostumes.encode(mesh, '旅人行装')
const { model, label } = NPCCostumes.decode(packet)
const texturedGLB = HullAtlas.glb(model, model.atlas)
const plainGLB = MultiHull.glb(model)
const objText = MultiHull.obj(model)
```

在游戏侧使用当前开局配置和真实角色对象。以下函数只在明确选择「应用到此人」后调用，调用会覆盖已有绑定。

```js
async function applyLook(config, actor, packet) {
  if (!NPCCostumes.key(config, actor)) throw Error('请选择当前成年居民')
  const row = await NPCCostumes.installPacket(config, actor, packet)
  return { key: row.key, persistent: row.persistent, textureSize: row.textureSize }
}
```

`await NPCCostumes.refresh(config)` 只刷新名单元数据。随后可用同步的 `has(config, actor)` 检查绑定，`lookup(config, actor)` 读取缓存，缓存未命中时再 `await NPCCostumes.load(config, actor)`。这些方法都在 `NPCCostumes` 上。导出已保存绑定可使用 `await NPCCostumes.pack(key)`，得到二进制 Blob。直接把模型交给 `install(config, actor, model, label)` 也会校验并保存。游戏内工坊通过同源父页面确认当前名单和目标键，独立页面操作其示范名单。

## HYLK 二进制布局

所有多字节数字使用小端序。文件以 40 字节固定头开始，字段偏移从 0 计。写入器在没有贴图时选择 v1，有完整烘焙贴图时选择 v2。两版都保留顶点色。

| 字节偏移 | 类型 | 说明 |
| --- | --- | --- |
| 0 | 4 字节 | ASCII `HYLK`，按小端读为 `0x4b4c5948` |
| 4、6 | 两个 uint16 | 版本 1 或 2、头长度 40 |
| 8、12 | 两个 uint32 | 原始顶点数 V、三角形数 T |
| 16、20 | 两个 uint32 | UTF-8 名称字节数 L、整个文件字节数 |
| 24 | uint32 | CRC-32，初始值和最终异或值均为 `0xffffffff`，反射多项式为 `0xedb88320`，计算时跳过字节 24 至 27 |
| 28 | uint32 | 原始网格索引的每项字节数，V ≤ 65536 时为 2，否则为 4 |
| 32、36 | 两个 uint32 | v1 均为 0。v2 依次为方形贴图边长 S 和 UV 顶点数 W |

头后连续存放以下数据，流之间没有对齐填充。读取未对齐数字时可使用 `DataView`。

1. 名称占 L 个 UTF-8 字节，无末尾空字符。写入前按 NFKC 规范化并去除首尾空白，结果限 1 至 32 个文字、组合标记、数字或许可标点。分隔符可用空格、间隔号、下划线、圆括号、井号和短横线。
2. 依次写 3V 个 float32 位置、3V 个 float32 法线、3V 个 uint8 RGB 分量、3T 个从 0 开始的原始网格索引。索引宽度由偏移 28 决定。
3. 仅 v2 继续写入 2W 个 float32 UV、3T 个 UV 索引，最后写 4S² 字节逐行 RGBA8 像素。S 取 1024 或 2048，UV 原点在左上角，范围为 [0, 1]。UV 索引宽度由 W 单独决定，W ≤ 65536 时为 2，否则为 4。透明像素的 RGB 为零。
4. 接缝对应关系可由每个三角形角点重建为 `source[atlas.indices[i]] = mesh.indices[i]`。同一 UV 顶点必须始终对应同一个原始顶点，所有 UV 顶点都必须被引用。`source` 数组不单独写入文件。

## 发布前复核

- 在正面、背面、两侧和斜侧检查头顶、衣领、背包、手脚与背景残留。切到素模查看轮廓，关闭高清参考图投影再比较顶点色。
- 导出后重新读取造型包，核对名称、身高、三角面数和贴图尺寸。再从游戏选择一名成年居民，检查近景、远景、转身、步态和脚底接地，确认切换代次后没有继承。
- 在目标三维软件核对 GLB 或 OBJ 的米制尺寸、朝向、颜色和贴图。只分享有权公开的模型，另行保存用于编辑的原始图组。
- 在仓库根目录用 Node 分别运行下列检查。存储单测采用模拟事务，真实浏览器仍需检查同源重新打开、无持久存储提示和移除绑定。

```sh
node tests/reference-views-test.cjs
node tests/sample-views-test.cjs
node tests/hull-test.cjs
node tests/sculpt-brush-test.cjs
node tests/mesh-preview-brush-test.cjs
node tests/npc-costumes-test.cjs
node tests/packed-geometry-test.cjs
```

## English technical note

Use 2–5 aligned orthographic full-body views of the same adult character. The mesh is right-handed, in metres, with +Y up and +Z toward the front camera. HYLK v1 uses vertex colours. HYLK v2 also carries split UVs and a baked 1024² or 2048² RGBA atlas. Only `.hylook` round-trips through this editor. GLB and OBJ are static exports without a skeleton. Bind an outfit from the running game to target its current resident. Standalone mode uses the demo roster. Keep your own copy of the source plates and export a portable package before leaving a temporary session.
