# Beta 后交付计划：ZKsync 企业 Agent CLI 收敛与 B2B 支付闭环

日期：**2026-12-27**。承接已发布的 `2.0.0-beta.1`，不改现有版本号或 npm 标签。
这是[版本路线](./24-next-release-roadmap.md)的近期执行切片，不另立竞争路线。
实现状态以 [PROJECT_STATE](../PROJECT_STATE.md) 为准；本文件的目标不代表能力已完成。
E2.27为[B2.A不可覆盖本地业务占位](./46-business-reservation.md)；
E2.28为[B2.B原请求/批准/有效期内部执行绑定](./47-business-execution.md)，尚未开放公开B2B入口。
E2.29完成[可重复隔离回归](./48-isolated-regression.md)与一次默认RPC外连的复现/fixture修正；
这是工程门禁，不是B2B功能增量。E2.30已实现内部宿主批准/撤销与只读核验；监督式业务
操作员和统一公开业务入口仍未完成，保留在2.1线，不扩大下一Beta的承诺。

## 本轮定位决定与最近发布范围

**2026-12-27所有者确认：ZKsync企业Agent CLI。** “企业”是目标用户，不是当前版本已通过
企业/生产验收的标签。B2B Payment仍是商业主线；不因竞品增加功能就追赶多链钱包平台。

| 范围 | 本轮决定 |
| --- | --- |
| 下一候选 | `2.0.0-beta.2`，E2.32本地验收完成，仍为有人监督的测试网开发者Beta；E2.34源码已推送，npm发布被2FA要求阻塞 |
| 保留 | 已有OS测试网原生币/ERC20付款、Keystore/TTY、审批、原ID只读恢复，以及显式EraVM兼容 |
| 本轮必须收尾 | 既有回归/发布阻塞、CLI/SDK/MCP/skill与文档一致性、新产物打包及安装消费者验收 |
| 不新增 | Base/Arbitrum结算轨道、Coinbase/Privy/Keypo/Elytro集成、SDK整体替换、通用Adapter大重构 |
| 非发布前置 | 新ERC-4337账户/Paymaster、x402、Prividium、新企业身份/多租户/无人值守系统 |
| 留在2.1 | 已有内部B1/B2成果、监督式业务prepare/review/approve/revoke/recovery、独立供应商证据/交付/对账 |

最近发布检查按以下顺序进行，**没有通过的项目必须保留阻塞状态**：

1. **E2.31已补齐完整CLI隔离回归**：532项全部通过、无失败/取消/跳过；同次179项发布脚本
   单测、全仓typecheck/build/help及116份Markdown链接检查通过。运行中源码未变、外层guard
   无拒绝、临时状态已清理；未改断言/超时，E2.30中断记录保持原样。这不等于最终产物门禁通过。
2. **E2.32已完成新候选本地门禁**：完整四阶段、185脚本/160tools/532CLI、全仓build/typecheck、
   13项真实PTY合成流程通过。同一门禁tarball补充离线独立CLI/SDK/MCP及104声明验收通过；
   扫描误判修正后分批复验，未改产品测试/超时或重打包。两份源码封存/清理均通过，外层guard无事件。
   [回执](./evidence/evm-capability/2026-12-27-e232-beta2-local-candidate.json)。不是E2.25旧产物证据，
   也不代表新增真实host/model、全套非CLI workspace tests或实链验收。
3. 发布说明准确标记测试链、测试资产、只读恢复、未验证付款/最终性、B2B内部状态及兼容边界；
   不宣传USDC/USDT、企业身份/合规、强制预算、主网/无人值守或商户履约已经可用。
4. 适用门禁全部通过后才申请阶段提交、feature branch推送及npm beta发布；不在本决定下
   自动执行。若需新模型/实链验收，先列目标、次数/费用与风险取得单独授权；旧live授权已耗尽。

2026-12-28另行授权后的E2.34结果：源码`0d6a20a`已提交/feature branch推送并核对远端SHA。
npm身份通过后的一次精确产物beta/public发布被E403拒绝，需要所有者本机发布2FA；
直接回读beta.2为HTTP404，旧beta/latest/rc未变。未重试或重打包，也未为不存在的版本宣称
安装验收。[交付与阻塞回执](./evidence/evm-capability/2026-12-28-e234-source-delivery.json)。

不迁移默认链、钱包或journal，不清除unknown/锁；不把EraVM接口冒充OS或ERC-4337。
2.0稳定版/RC原有门槛（包括20×3真实host/model）不降低；企业生产能力继续按后续里程碑验收。

## 1. 判断与取舍

目标收敛为：**ZKsync企业Agent CLI，以B2B Agent Payment为商业主线**。
Polygon保留作任务质量参考，不再以功能追平扩张近期范围；“超过”必须由相同任务、可复现
配置与证据证明，不能由命令数量、适配器数量或单元测试数推导。

当前已具备有人监督的 OS 原生币/ERC20 测试付款、Keystore/TTY、原 ID 只读恢复与
ACK 丢失保护基线；业务级持久占位/批准已有内部实现，但公开操作员流程、独立供应商验证、
交付与对账、受限委托及稳定真实host/model评测仍未完成。ZKTEST不是USDC/USDT支持证明。
旧live授权已消耗。

保留两条工程线，近期资源优先2.0收敛；不增加人手/并行Agent的默认授权：

- **2.0 收敛线**：修复实际任务中的阻塞，完善安装/发现/审批/恢复体验、CLI/SDK/MCP/skill
  一致性及真实任务证据。先完成低风险本地项，再单独申请必要的模型或链验收范围。
- **2.1 主功能线**：保留已完成的内部业务领域与批准实现，随后推进监督式操作员、独立供应商
  证据及对账；不把这些新增公开能力塞进最近Beta。公开接口与存储接线前评审schema/信任边界，
  不重写付款runtime，也不让实验模块混入2.0已承诺能力。

## 2. 下一批版本与交付包

版本号是计划，不是发布批准；按可验收成果合并小批次，不每修一个测试就发版，不承诺未经估算的日期。

| 版本/交付包 | 用户可见结果 | 必须满足的门槛 |
| --- | --- | --- |
| `2.0.0-beta.2` | 基于 beta.1 反馈的付款操作体验收敛；Agent 清楚下一步、审批与 unknown 的边界 | 对实际缺口逐项回归，CLI/SDK/MCP/skill 不分叉；干净安装、既有付款/恢复、真实 TTY 和包门禁不退化；未验证项目明确列出 |
| `2.0.0-rc.1` | 固定配置下可复现的可靠付款基座候选 | 版本化 20 场景 × 至少 3 轮真实 host/model 评测；正常任务目标 ≥90%，安全负例均正确拒绝；任何重复付款、错误链写入、错误 verified 直接阻断；未达标保留 beta |
| `2.0.0` | 有人监督的 Payment-ready Core | 原路线 2.0 全部门槛、目标环境/资产/确认边界、最终产物门禁满足；RC 不自动升级为 mainnet、无人值守或 B2B 商用认证 |
| `2.1.0-beta.1` / B1+B2 | 一张可信业务单据能绑定批准并沿既有 runtime 付款；不同 request ID 不能绕过同一业务 | 本地单实例的持久业务占位 + 冲突校验 + 原 execution 映射；多进程争用/崩溃/unknown 不重付；期限和授权在首次签名之前评估 |
| `2.1.0-beta.2` / B3 | 一个测试供应商的“收款—交付—对账”闭环 | 供应商从自己的配置/信任源采证；付款与交付分轴；已付未交付不重付；可导出关联原单据/批准/执行/证据的对账记录 |
| `2.1.0` | 单一明确场景的 supervised B2B pilot | [独立 B2B 验收集](./32-b2b-agent-payment-product-plan.md#六b2b验收集新建业务测试不改旧分母)通过；试点主体/资产/权限/运营异常流程明确，真实试点另行批准；fixture 不算客户采用 |
| `2.2.0` | 可强制执行的限额委托 | signer 或账户组件确实强制收款/资产/额度/有效期/撤销；不能把本地规则或 typed-data 签名路径遗漏包装成“受限 Agent” |
| 条件性 `2.3.0` | 企业环境接入 | 有目标客户/Prividium 环境后验证身份、访问、存储与运维隔离，不提前建完整多租户平台 |

## 3. Polygon 对标记分卡：先补差，再谈领先

2026-12-27 阅读了官方 Polygon README，钱包接入/批准额度、资金操作、按任务加载 skill
与 x402 服务入口值得对标。这里只核对文档，没有运行竞品；不能声称竞品的异常保护更弱。

| 维度 | 本项目下一项可观察指标 | 当前不能宣称 |
| --- | --- | --- |
| 安装与 Agent 发现 | 从 npm 干净安装，三个入口选择同一版本/流程；记录首次成功任务的步骤、耗时、人工次数 | 单一 Codex 16 任务不等于全面 host 兼容 |
| 付款体验 | 同一业务场景比较 preview/批准/结果/恢复；错误有稳定 code 和下一步；拒绝后不自动扩权限 | 不把拥有 CLI/SDK/MCP 等同于全接口功能相等 |
| 资金可用性 | 缺 gas/结算资产给出明确补给计划；需要时只做一条经验证的 swap/bridge 路线 | 旧 Era 路由不算 OS 新网络已验证路线 |
| 安全恢复 | 正常、拒绝、ACK 丢失、进程重启、不一致证据均有原身份和计数 | 单个成功 receipt 不等于商户结算或最终性 |
| B2B 差异化 | 同业务换 request ID 不重付；收款、服务、批准、交付可关联；双方能独立对账 | 当前内部 terms hash 不是业务防重付系统 |
| 效率与成本 | 分别记录模型调用成本、工具/RPC 次数、gas、用户操作时间，保留失败分母 | ZK 架构不能直接推出费用/速度优于 Polygon |

真实 host/model 任务必须由模型选择实际已安装工具，而不是重播固定命令冒充 Agent 成功率。
记录 host/model 的可核对标识、包完整性、任务目录版本、配置、每轮原始轨迹与失败原因；
合成 provider、单 RPC 测试网、独立供应商与真实模型结果分别计数。原 30 workflow 场景不改分母。
未获得付费模型/链操作授权时，只准备任务与离线 fixture，不偷偷调用外部服务。

## 4. ZKsync 能力排序：发挥优势，但逐项验证

本轮通过 TLS 校验的官方资料只读复核：OS overview/FAQ、Prividium developer considerations。
Python 默认信任库最初失败，改用正常校验证书的系统 curl；未绕过 TLS。

| 优先级 | 能力与投入 | 依赖/验证边界 |
| --- | --- | --- |
| P0 | OS/EVM-first：复用标准合约、工具链与支付接线，复用现有 journal | 每条链单独识别 VM/账户/资产/费用/交易；不切旧默认、不迁移 EraVM 钱包 |
| P0 | 付款证据与确认策略：区分 inclusion、所选确认层级、商户核验与最终性 | 当前仅测试网 inclusion 策略；不把 ZK 证明、低费用或快速最终性视为本项目已验收 |
| P1 | 受限支出/赞助费用：降低 Agent 操作成本 | 先确定目标网络上的 signer/账户、EntryPoint/bundler/paymaster 能否实际使用，再定实现；OS 的 ERC-4337 文档支持不等于部署可用；FAQ 仍标 EIP-7702 未支持 |
| P1 按客户需求 | Prividium 权限与业务数据边界 | 实际环境的 Permissions API/RPC/身份接入需单独适配；公开链转账、Keystore 或 ZK 标签本身不提供企业交易隐私 |
| P2 | Connect/跨链支付及资产周转 | 只有客户任务需要且具体网络/资产/协议可验证时实施；不先做跨链路由器或自建链 |

x402 保持可选采购入口。本轮旧 network-support 官方路径返回 404，**这不表示 ZKsync 不受支持**；
接入前须重新找到当前规范，并逐一核对 network/asset/scheme/facilitator。现在不引入新依赖或自建 facilitator。
ERC-3643/ATK 只在客户确需受限资产时评估，不把发行方 AgentRole 当作付款授权。

## 5. E2.26：已开始的最小 B1 内部草案

文件：`packages/agent-pay/src/business-terms.ts`；未从包根 re-export，不提供新 CLI/MCP/SDK 命令。

- 严格 v1 条款：`namespace / buyerId / supplierId / businessId`、服务引用/内容 pin、
  链、付款地址、收款地址、native 或精确 ERC20 合约/decimals/runtime pin、
  正整数 base-units 金额、gas 费用上限、`testnet-inclusion-only` 确认选择、UTC 有效期区间。
- `businessKey` 只绑定可信宿主映射后的主体命名空间和业务单号；**不包含 workflow request ID**，
  金额等变化保留同业务 key，单独改变 `termsDigest`，因此可识别冲突，不变成一笔“新业务”。
- 条款按固定字段顺序构造并冻结；只规范化十六进制大小写，不擅自 trim/合并业务身份。
  使用 SHA-256 做本地确定性内容标识，不是企业签名、可信内容来源或授权凭证。
- 旧 payment-request/metadata 不自动迁移；未知字段、缺字段、不明确资产、浮点/超限金额、
  自付、非法有效期区间等显式拒绝，错误不回显输入内容。
- 比较结果只有不同业务/同业务同条款/同业务冲突。全部保留
  `authorizationVerified:false / paymentVerified:false / resubmissionAllowed:false`。

**明确未做**：身份认证、当前时刻有效性评估、批准签发/核验、额度执行、持久业务占位、
进程并发保护、workflow 映射、供应商核验、交付/退款/结算。旧条款允许离线比较，不代表仍可付款；
任意正链 ID 在此仅是条款数据，不表示该网络获得写支持。草案 schema 在 B2 接线前评审，
不是已承诺的公开企业协议。测试与本轮实际结果见 [PROJECT_STATE](../PROJECT_STATE.md)。

## 6. 紧接着做什么

1. B2.A/B2.B已建立内部占位及原执行/批准接线；[B2.C](./49-business-host-approval.md)
   补上内部显式批准/永久撤销记录，继续监督式操作员流程及统一公开入口设计。
   命名空间/主体必须来自可信宿主；未知业务、不同 request ID、并发进程均不能绕过原 unknown。
   在签名前绑定有效期与批准；不把哈希匹配当批准，涉及新持久结构/公开协议时先评审。
2. 保留合成存储/provider的重复/冲突/并发/崩溃与异步过期负例；公开入口只消费唯一业务服务。
3. 让 CLI/SDK/MCP 消费同一个业务服务，补 task-oriented skill；不要各建一套账本。
4. 供应商侧独立证据、交付、对账导出；最后再为有界测试网端到端验收申请单独授权。

不在本轮做：新合约部署、全 DeFi、身份/声誉市场、托管/法币、ERP、通用多租户 SaaS、
真实客户数据、付费模型调用或再次 npm/Git 发布。没有必要为本轮读/写代码重新投票方向。

## 一手资料与复核边界

2026-12-27 只读获取；不是链端点、性能或竞品实测：

- Polygon CLI 官方 README：`https://raw.githubusercontent.com/0xPolygon/polygon-agent-cli/main/packages/polygon-agent-cli/README.md`。
  本地竞品快照 commit `f6e13c8a81c54451f5b3cb6689b79b7007ecec17`（2026-12-23），不与远端 main 混称同一快照。
- OS overview：`https://docs.zksync.io/zksync-network/zksync-os`。
- OS FAQ：`https://docs.zksync.io/zksync-network/zksync-os/faqs`。
- Prividium：`https://docs.zksync.io/zk-stack/prividium/developer-considerations`。
- 旧 x402 URL 本次 404：`https://docs.x402.org/core-concepts/network-support`；只记录查证缺口，不推导网络能力。
