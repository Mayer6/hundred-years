# v0.9.1 材质图集的来源与核验

本版随项目提供两张 CC0 WebP 图集，合计 **4,327,802 字节**，供 WebGL 2 在原有三维网格上增加表面细节。首访街坊仍默认采用 CG 动漫风格，可切换写实。主角继续支持随机生成、自定义角色卡和本机工坊模型。材质更新不要求更换角色或重新开局。

[来源与摘要清单](./real-material-sources.json) · [材质加载器](../src/graphics/real-materials.js) · [项目代码许可](../LICENSE) · [史料与重建边界](./HISTORICAL-SOURCES.md)

## 来源、费用与许可

本版采用免费提供的 CC0-1.0 素材，资产采购费用为 0。此处说明本版纳入的文件及其许可，不提供网站套餐、镜像或其他版本的实时报价。免费只说明取得成本，可否修改和再分发仍应查看相应资产的许可。项目自有代码沿用 MIT。两张派生材质图集按 CC0-1.0 提供。资料页、网站程序、商标及其他未列入的资源不在这项说明范围内。

图集由 3 × 3 个单元组成。下表按图像自上而下、每行从左向右编号，从 0 开始。前七格来自 [Poly Haven 的 CC0 资产库](https://polyhaven.com/license)。各取四个 1K JPG 通道，原始地址、文件大小和摘要逐一记录在清单中。

| 格 | 材质与来源 | 游戏中的表面用途 | 此次本地原件复核 |
| --- | --- | --- | --- |
| 0 | [Wooden Rough Planks](https://polyhaven.com/a/wooden_rough_planks) | 粗木板、木构件的纹理参考 | 沿用原清单 |
| 1 | [Clay Plaster](https://polyhaven.com/a/clay_plaster) | 泥灰墙面 | 沿用原清单 |
| 2 | [Dirt Floor](https://polyhaven.com/a/dirt_floor) | 土路、地表 | 4 个源通道均匹配 |
| 3 | [Leafy Grass](https://polyhaven.com/a/leafy_grass) | 草地表面 | 4 个源通道均匹配 |
| 4 | [Rough Linen](https://polyhaven.com/a/rough_linen) | 粗麻织物 | 沿用原清单 |
| 5 | [Fabric Leather 01](https://polyhaven.com/a/fabric_leather_01) | 皮革与相关衣装细节 | 沿用原清单 |
| 6 | [Stone Floor](https://polyhaven.com/a/stone_floor) | 石地表面 | 沿用原清单 |
| 7 | [MakeHuman 系统材质包](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) 中的 `young_asian_female` | 成人面部色彩细节 | PNG 字节数、SHA-256 和材质声明均匹配 |
| 8 | [同一系统材质包](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) 中的 `young_asian_male` | 成人面部色彩细节 | PNG 字节数、SHA-256 和材质声明均匹配 |

两份 MakeHuman 材质说明文件都标注 CC0，且各自指向清单列出的皮肤 PNG。系统包索引也将这两个条目标为 CC0。制作面部投影时使用 [MPFB 的 base.obj](https://github.com/makehumancommunity/mpfb2/blob/894957c40086d0751655c05fd75554014d186503/src/mpfb/data/3dobjs/base.obj) 提供的几何和 UV，对应 [该版本的资产许可](https://raw.githubusercontent.com/makehumancommunity/mpfb2/894957c40086d0751655c05fd75554014d186503/LICENSE.ASSETS.md)。网格文件头也载有 CC0 声明。本次核对的网格共 1,749,303 字节，SHA-256 与清单记录一致。

包内仅保留派生图集。原始 JPG、完整人体皮肤 PNG、投影 OBJ、MakeHuman 与 MPFB 的程序代码均不作为材质依赖随游戏分发。本说明也不替玩家自行导入的角色设定图、照片或 `.hylook` 文件授予使用权。

## 运行方式与画质边界

| 资源 | 解码后字节数 | 内容 |
| --- | ---: | --- |
| 色彩图集（1 个分块） | 465,694 | 有损 WebP 色彩数据和独立 Alpha 通道。RGB 表示以中性灰为基准的色彩变化，最后两格的 Alpha 表示面部覆盖权重 |
| 法线图集（8 个分块） | 3,862,108 | 无损 WebP。R、G 保存 OpenGL 切线空间法线的 X、Y 分量，B 为粗糙度，A 为环境遮蔽。这里的 A 是材质数据 |

为兼容双击打开离线包，游戏用 9 个本地脚本分块携带图集的 Base64 数据，总计约 5.5 MiB。读取后按序合并、解码，不向外部请求原图。分块文件的完整路径、长度与摘要见清单。`node tests/real-material-test.cjs` 会核对每一块只包含固定格式的数据赋值，以及两份 WebP 的内容与尺寸。

两张图集均为 1536 × 1536。每格 512 × 512，四边各有 4 像素复制边界，中间有效区域 504 × 504。加载器使用相对页面的 `src/textures/` 路径，在 HTTP 或 HTTPS 下从游戏所在来源读取，在离线包中读取本地文件。原素材链接只用于查阅。加载材质不需要访问 Poly Haven、MakeHuman 或外部模型服务。研究版的联网统计另见[数据与参与说明](./RESEARCH.md)。

街景流畅档把两张图缩小到 768 × 768 后上传，标准与精细档使用原尺寸，角色展厅请求原尺寸。按两张 RGBA8 纹理含缩小级别估算，显存约为 6 MiB 或 24 MiB。此值不含图像解码、临时画布、其他纹理、几何与帧缓冲。浏览器无法解码、尺寸异常或纹理暂未就绪时，保留程序化表面。离线分发请保留完整的 `src/` 目录。若浏览器限制本地脚本，可在解压目录运行本机静态服务并从同一地址打开游戏。

制作时以面部朝前的网格片段投影皮肤色彩，并对眼、口、鼻孔和脸部边界做遮罩或衰减。两格对应的法线图数据均为固定的 `[128, 128, 138, 255]`。皮肤起伏仍依赖角色网格和程序化细节，没有采用实测人体法线。面部材质不能提供独立的毛发、骨骼或表情动画，角色外形仍由相应的游戏模型决定。

[场景着色器](../src/graphics/materials.js)按构件颜色、朝向与高度选择木板、灰墙和地面细节，并根据距离衰减。部分材料通过这些规则推断，朝向或底色相近的构件可能被分到同一类。木石、泥灰和织物用于表现表面微结构。素材没有提供唐初长安特定街坊的考古测量、建筑年代、服饰版型或真实居民面貌。判断坊墙、道路、建筑和服饰是否符合某一时代，仍需逐项查阅[长安场景说明](./CHANGAN.md)与[历史来源](./HISTORICAL-SOURCES.md)。这两张图也不包含古代建筑、整城模型或真人扫描角色。

## 核验范围与再分发检查

两张 WebP 从既有的本地来源清单和派生文件中提取。拼合后与原图集逐字节一致，无重新压缩。已核对尺寸、文件长度及 SHA-256，检查到的 WebP 容器均无 EXIF、XMP、ICC 或动画区块。

28 个 Poly Haven 源通道中，本地有原件可复核的 8 个通道，其文件长度、SHA-256 和清单保留的 MD5 全部一致。另 5 套材质共 20 个源通道沿用原清单的地址与摘要，本次未取得原件重新计算。原始输入的核验状态和本版派生图集的核验状态分别记录在清单的 `verification` 中。摘要用于检测字节差异，授权依据来自对应来源的公开许可和资产声明。

在项目根目录执行下列命令即可离线检查随包的两份文件。检查只读本地清单与数据分块，无需安装额外的 Node 包。

```sh
node - <<'JS'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const manifest = JSON.parse(fs.readFileSync('docs/real-material-sources.json', 'utf8'))
for (const name of ['color', 'normal']) {
  const item = manifest.generated[name]
  const encoded = item.parts.map((part, index) => {
    assert.equal(part.path, 'src/textures/' + name + '-' + (index + 1) + '.js')
    const text = fs.readFileSync(part.path, 'utf8')
    assert.equal(crypto.createHash('sha256').update(text).digest('hex'), part.sha256)
    const match = text.match(/hyAtlasData='([A-Za-z0-9+/=]+)';\n$/)
    assert.ok(match)
    return match[1]
  }).join('')
  const bytes = Buffer.from(encoded, 'base64')
  assert.equal(bytes.length, item.bytes)
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), item.sha256)
  console.log(name, item.bytes, 'OK')
}
JS
```

发布前分别打开街景与角色展厅，核对纹理路径能在项目子目录下解析。切换画质、写实和动漫模式，再检查带贴图的工坊角色。可在独立测试副本中省去一份材质分块，确认基础表面仍可用。重新制作图集时保留来源许可与通道顺序，记录新的尺寸、字节数和 SHA-256，避免沿用旧文件的验证结论。
