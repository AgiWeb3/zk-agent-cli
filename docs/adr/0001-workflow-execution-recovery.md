# ADR-0001：付款执行记录、互斥与未知提交恢复

- 日期：2026-12-22
- 状态：**Accepted（2026-12-22 方案 B 与 2.0.0 兼容性变更已批准）；native/token workflow 已接线，验收范围见实现文档**
- 适用里程碑：`2.0.0` 开发线（原 `1.2.0` 可靠性范围）；先限定 checkpoint-backed native/token payment
- 相关：[版本规划](../24-next-release-roadmap.md)、[离线评测](../25-workflow-evaluation.md)

## 问题与原路径事实（第三批前）

当前调用顺序：读取 checkpoint → 检查已记录 goal 的广播/hash → 检查钱包/余额 →
调用 provider → 将结果写回 checkpoint。

代码依据：

- `packages/agent-tools/src/workflow-run-tool.ts` 的 checkpoint runner。
- `packages/agent-tools/src/workflow-orchestrator-tool.ts` 的 auto/pay 共用执行段。
- `packages/zk-agent-cli/src/commands/workflow.ts` 的 CLI run/auto 执行段。
- `packages/agent-core/src/workflow-checkpoint.ts` 的 v1 记录与顺序重放 guard。
- `packages/agent-core/src/storage.ts` 的 encrypted record 读写。

当前 guard 可以阻止**仍保存着目标提交证据**的顺序重放，但：

1. 两个执行上下文可能同时读到旧 checkpoint，再分别调用 provider。
2. provider 已接收请求，随后抛出超时；本地没有 hash，重试无法区分是否已提交。
3. provider 返回 hash，但 checkpoint 保存失败；下一次仍可重发。
4. 只读状态更新也会写 checkpoint；在并发场景下不能把它视为提交记录的一致性保证。
5. SDK dispatcher 接受 `unknown` 后分发；第一批缺少与 MCP schema 对齐的共享校验。
   第二批已增加付款执行前检查，但它仍不替代 provider、权限或链上验证。

第一批审计时通用存储用 `writeFileSync` 就地写 encrypted JSON，没有提交事务、排他执行、
原子替换或显式刷盘协议；初始化 encryption-key 的 exists→write 也没有排他创建。
第二批已修复初始化竞争，新增独立 durable writer/journal（第二批尚未接线）；其他通用记录的
原写法未被一并重写，见 [实现边界](../26-local-execution-store.md)。
这些是实现观察，**没有对密码算法或其安全强度进行分析**。不要先接上并发 journal，
再假设现有存储已经提供了崩溃一致性。

## 目标与非目标

目标：相同已批准付款请求在并发、重试、重启和不确定结果下，不盲目重复提交；
保留可核验的原动作和提交状态；把不能自动继续的情况明确交还操作者。

不是：

- 跨数据库、RPC 与链的 exactly-once 保证。
- 自动付款授权、自动扩大 session 权限、自动部署或账户/VM 迁移。
- 通用多租户服务、网络共享盘锁、分布式协调服务。
- 以 LLM 判断、MCP annotations 或审批 UI 文案替代实际执行权限。
- 用 hash、preview 或 readiness 冒充成功 receipt、资产变化或跨层完成。

## 方案比较与建议

| 方案 | 优点 | 问题 | 建议 |
| --- | --- | --- | --- |
| A：只在 checkpoint 加一个 submitting 标记 | 改动最小 | 仍需互斥和可靠写入；状态检查/编辑会竞争同一记录；自定义 adapter 不保证 CAS | 不足以单独解决问题 |
| B：单机独立执行记录 + 请求级排他执行 + 安全文件写入协议 | 无新增生产依赖；把动作提交证据与可变 readiness 分离 | 需明确刷盘、锁残留、legacy 记录与 adapter 契约；不能泛化到分布式 | **方向已批准；先验证存储基础，再按兼容性决策接线** |
| C：事务型数据库/外部协调服务 | 可选择更强事务能力 | 新增依赖、迁移和运维边界；仍不能消除 RPC 接收不确定性 | 有实际托管需求后另行决策 |

B 先限定：同一台主机、同一个本地 storage root、协作遵守协议的进程。
不支持 NFS/跨主机共享目录；不同 storage root 无法互相去重。
同一钱包的不同请求也不自动获得 nonce 协调保证；钱包级并发是另一个验收面。

**所有者已确认（2026-12-22）**：以 B 作为后续实现边界，在默认本地存储上引入独立
执行记录和请求级互斥；不添加数据库，不迁移账户，不承诺共享盘/分布式执行。
第一批完成离线评测；第二批先实现共享输入校验和内部存储基础。旧 v1 记录的迁移、
自定义 adapter 契约及广播行为另行清点。随后所有者明确批准三项不兼容变更，并将本部分
调整为 `2.0.0` 开发目标；实际接线与限制见[实现文档](../26-local-execution-store.md)。
这不授权旧请求自动迁移、真实交易或发布。

## 请求身份与授权绑定

执行记录必须绑定不可变的动作定义：

- 原 request/checkpoint ID、钱包稳定身份、chain ID 和动作阶段。
- native/token、目标地址、精确金额及单位；token 地址/decimals 来源；有效的费用选择。
- 审批对象/范围的引用与版本，不保存私钥、session secret 或完整审批密文。
- funding 和 goal 是不同动作，不能用 funding hash 代替付款 hash。

先校验输入、消除参数歧义，再生成确定的动作描述。这里不宣布一个已经存在的新 API
或新的签名格式。相同请求若试图修改目标/金额/网络，应明确拒绝，不覆盖旧提交证据。
新的合法付款使用新的请求身份，但**不能自动新建身份来绕过旧请求的不确定状态**。
外部 ID 必须验证，不能直接把任意输入拼成文件路径。

## 目标状态机与分批实现

以下名字不是当前 v1 checkpoint 新增的字段或工具返回值。第二批内部 journal 已实现
前四种状态；confirmed/failed 与真实 receipt 处理尚未实现。

| 状态 | 证据含义 | 是否允许自动再次调用提交 provider |
| --- | --- | --- |
| prepared | 动作已验证并可靠保存，尚未进入可能提交的区域 | 仅持有有效排他执行权且再次检查记录时允许首次提交 |
| submitting | 已可靠保存“即将/可能提交”；RPC 结果尚未知 | 否 |
| submitted | 已保存返回的交易 hash 与动作关联 | 否；只查询原交易 |
| unknown | 无法确定是否被接收，或无法可靠保存其结果 | 否；只查询/人工处理 |
| confirmed | receipt 与目标网络/原请求关联，并达到已明确的确认策略 | 否；不能仅凭它声称资产变化或跨层目标已完成 |
| failed | 有确定的拒绝/失败证据，且说明失败发生在哪个阶段 | 否；不自动重用该身份 |

- provider 抛错不等于链上没有接收；不能把所有 throw 都写成可重试的 failed。
- reverted receipt 不能当作支付完成；是否重新付款须另行明确决定。
- unknown/submitting 不设“过几分钟自动清除后重发”。
- 链重组或确认依据失效时重新进入待核对状态；确认策略必须按已验证网络决定，
  这里不猜测统一确认块数。

## 写入顺序与排他执行

建议协议，需先通过故障注入验证才能接入真实提交：

1. 校验输入与 adapter 能力；获得当前请求的排他执行权；**获得后重新加载记录**。
2. 绑定动作身份、检查已有提交证据和授权前置条件；已有/未知提交只返回跟进信息。
3. 将动作与 prepared 可靠保存。进入 provider 前将 submitting 可靠保存。
   任一写入失败，均不得调用提交 provider。
4. 调用 provider 一次。返回 hash 后尽快可靠保存 submitted，再做非必要输出/后续工作。
5. 若提交结果不确定，保留 submitting/unknown；若保存返回 hash 失败，旧 submitting
   仍必须能阻止重发。不能依赖内存中还保存着一个 hash。
6. 最后释放执行权。finally 释放不能删除 submitting/submitted/unknown 证据。

文件方案的验证要求：

- 排他创建、受限目录/文件权限、验证过的 record key；互斥须跨进程，而不只是 JS mutex。
- 使用完整记录的安全替换/持久化顺序，而不是给现有就地覆盖加一个内存标记。
  在目标平台测试文件/目录操作的失败与重启效果，不能泛称“rename 后一定耐断电”。
- 初始化存储密钥的竞争要先解决并验证已有记录可读；不更改现有密钥内容或加密格式。
- 不因为锁超时、PID 不存在或执行者租约过期就直接删锁重发；先看持久化动作状态。
  对可能提交过的动作一律停止，过期锁不是未广播的证明。
- stale read、只读 checkpoint 更新、手工编辑 checkpoint，均不能擦除独立的提交记录。

Node 官方 fs 文档说明排他创建标志、`fsync` 与 write 的 flush 行为，并提示排他标志在
网络文件系统上的适用限制。它们是实现原语，不是完整跨文件/跨 RPC 事务保证：
[Node 24 fs 文档](https://nodejs.org/docs/latest-v24.x/api/fs.html)。

## 自定义存储与 legacy v1

- 原 `AgentToolContext` 的普通 load/save callbacks 不提供排他/CAS/持久化提交协议。
  第三批增加显式 `executionStore`，不能用一个进程内锁冒充自定义数据库/多个副本安全。
- 当前接口是 `WorkflowExecutionStore`（createRequest/assertRequest/inspect/execute），
  adapter 缺失时 native/token broadcast 报 `WORKFLOW_EXECUTION_STORE_REQUIRED`，不偷偷
  使用默认磁盘。运行时检查方法存在不等于验证了第三方 adapter 的一致性实现。
- v1 中已记录 goal hash → 只能推断 submitted，不能推断 confirmed。
- v1 goal 记录 broadcast 但无 hash → 视作待核对，不自动补发。
- v1 preview 或空 lastRun 并不能证明历史上从未提交过。旧版本可能已有写盘失败或记录覆盖；
  迁移策略必须向用户说明，不能从“没有证据”推导出可安全再次支付。
- 现有 v1 文件本批不迁移、不覆盖。后续迁移需可回退、无真实密钥样本的离线测试，
  保留只读检查和已知提交的 guard。

## 兼容性与混合版本限制

- 新协议只能约束遵守它的写入者。旧 CLI、未接入的直接 send 命令或自定义脚本可以
  不看 journal/锁；不能宣称升级一个进程就保护了整个钱包。接入时需明确所有写入者
  的版本与入口，停止混合版本自动写入；另一个 storage root 不提供跨目录去重。
- 文件互斥不是本地恶意进程的安全沙箱；拥有该目录/账户权限的进程仍可能修改记录。
- adapter 能力要求和 legacy 执行限制可能影响合法的现有 SDK 调用。实现前必须清点
  CLI/SDK/MCP 的兼容性，不能为保住 `1.2.0` 名称而静默改变契约或降级安全。
  本批三项变更已另获所有者批准，并改列 `2.0.0` 开发目标；不授权额外账户/API 迁移。
- 批准本 ADR 的单机存储方向，不等于批准任意公开 API 变更、账户迁移、真实交易或发布。

## 验证矩阵与分批落地

30 场景是 L1 wrapper 验收，不是完整未来恢复协议或链上验收。原 v1 目录保留，
v2 仅版本化 P05 的保守未知错误契约并增加重试负例，见[评测说明](../25-workflow-evaluation.md)。

| 已有场景/后续验收 | 证明边界 |
| --- | --- |
| R01/R02 | 已保存 hash 的顺序重放与 preview 切换 |
| R03 | 同进程两个上下文、真实本地文件读写竞争；还不是跨进程锁验证 |
| R04 | mock 接收后超时，再调用；不是实际 RPC 行为 |
| R05 | provider 返回后保存抛错；不是断电/写入中 kill |
| R06 | 新进程读取已完整持久化记录；不是广播窗口崩溃 |
| 第三批已新增：双进程提交竞争、四个提交边界 kill/restart | 互斥与持久化协议真实接线，不只测试纯状态机 |
| 第二/三批已新增：缺损记录、锁残留、key 初始化竞争、adapter 不支持 | fail-closed，不自动清理证据或换新身份绕过 |
| 第二/三批已新增：intent/金额/收款人变更、funding/goal 分离 | 执行身份与授权绑定 |
| 获批后测试网：receipt、revert、超时核对、跨层状态 | 真正的链上证据，不由 mock 结果替代 |

分批落地顺序（第三批前四项已接线，验收范围见实现文档；第五项尚待授权）：

1. 所有者批准方案 B 的边界；先完成默认本地存储的排他创建/安全写入/初始化竞争测试。
2. 设计最小执行记录接口与动作身份校验；自定义 adapter 能力不足时明确拒绝。
3. 先接 checkpoint-backed native/token payment；CLI、SDK、MCP 使用同一执行边界。
4. 回归 R03–R05，再扩展跨进程/kill 故障点；不修改 catalog 的 expected 来制造通过。
5. 对有批准的账户/预算另跑真实 host/model 与测试网；未通过前不扩大付款权限。


## 第四批：只读 receipt 快照，不开放恢复写入

所有者批准继续实现只读 receipt / 对账；不包含真实 RPC 或资金验收。共享 reconciler
只读独立执行来源、chain ID 和已有 hash；查询原网络 chain ID、receipt 及对应区块。
CLI/SDK/MCP 共用此逻辑，查询不依赖当前 wallet/checkpoint，也不会新增授权或修改 journal。
旧 checkpoint 的 hash 不自动导入；没有 hash、查不到、回滚和区块不一致均不授权补发。

`included-success` / `included-reverted` 是响应中的快照分类，不是 journal 的新状态。
所有结果保持 resubmissionAllowed=false、finality=not-assessed、paymentVerified=false。
不写 confirmed/failed，不删除锁，不提供自动解锁或 hash 关联接口；观察不会累积成重组
历史，也不验证 token 资产结算。可选 provider read capability 不迫使旧 adapter 升级，
但缺少能力时不允许换存储/网络偷偷查询。支持和错误契约见[实现文档](../26-local-execution-store.md)。
