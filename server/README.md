# 世界模型研究站

这个目录包含当前公开接收端的业务代码与 SQLite 迁移。浏览器只需要静态游戏文件，搭建研究站要另行提供一个 Cloudflare Worker 兼容环境与名为 DB 的 D1 数据库。仓库不含生产数据库、管理凭据或部署权限。

## 接口

| 路径 | 用途 |
| --- | --- |
| GET / | 参与说明 |
| GET /v1/health | 检查服务与表结构是否就绪 |
| POST /v1/permit | 签发单次提交凭据 |
| POST /v1/check | 仅校验固定协议，不写入样本 |
| POST /v1/submit | 校验、去重并合并有限的数字行 |
| GET /v1/model | 公开通过最小支持度的分类预测，按五分钟窗口缓存 |

请求必须使用 JSON 或 UTF-8 纯文本承载 JSON，大小不超过 4096 字节。许可请求仅含 v=1 和 consent=1。提交或校验仅含 v、consent、token 和 rows。每个 token 是 32 位十六进制字符串。每条记录由类别、五个分类值及计数组成，最多 32 条互异记录。详见 [字段与保存期限](../docs/RESEARCH.md) 和 [边界校验](worker/index.js)。

数据库内的 evidence 按周次和分类键累加，不保存请求体。写入和消耗凭据使用同一个事务。相同凭据只能成功贡献一次。许可签发采用全局每五分钟 5,000 的上限。来源检查、限额和凭据用于约束输入，并不提供可信玩家认证。公开提交有样本偏差和灌入风险。请不要用它决定金钱、排行或高风险后果。

## 离线验证

在仓库根目录使用支持 node:sqlite 的 Node.js 22.22 或更新版本。

```sh
node --no-warnings server/tests.mjs
node tests/research-test.cjs
node tests/research-edges-test.cjs
node tests/research-model-test.cjs
```

测试用内存数据库或传输替身，模拟重复提交、签发时段竞争、隐藏身份、无授权、断网重试、多标签撤回、权限与配额故障、聚合门槛和预测。测试不联系实际接收端。自行部署时先把 [SQL 迁移](drizzle/0000_learning.sql) 应用到空库，再绑定 DB 并部署 [ESM 入口](worker/index.js)。分发分支时应将本机地址、页面来源、参与说明、运营者和收集域名一并改成自己的配置，避免误把自己的测试发给正式研究站。
