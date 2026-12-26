> Historical snapshot of `docs/24-next-release-roadmap.md`, archived on 2026-12-25.
> Not an active plan, implementation claim, or authorization. Earlier proposals
> and status wording are preserved as history; ADR-0002 option B is Accepted.
> Use the [current version plan](../../24-next-release-roadmap.md),
> [current execution plan](../../../PLANS.md), and
> [latest state](../../../PROJECT_STATE.md). Relative Markdown links were relocated.

# 下一阶段版本规划：EVM-first底座 → B2B支付 → 受限自动化

初版：2026-12-22；**2026-12-25按所有者确认的新目标重排**。
本文件是开发执行计划，不是发布公告或资金/部署授权。

## 目标与已确认决策

最终目标见[B2B产品计划](../../32-b2b-agent-payment-product-plan.md)：在具备可对标Polygon Agent CLI
的支付相关基础能力之上，构建ZKsync原生B2B Agent Payment执行与对账基础设施。
Polygon对标是基础门槛，B2B是商业主线；不再把通用CLI扩张当主线、把Payment排为附加功能。

[ADR-0002方案B](../../adr/0002-zksync-os-capability-boundary.md)已于2026-12-25获得所有者批准：
新增投入EVM-first，保留EraVM兼容，共享支付/恢复runtime，账户/费用/确认显式适配。
无需再次询问是否批准方案B。该批准不选择生产链/账户厂商，不改默认链、不迁移钱包/旧请求，
不授权新凭证、依赖升级、部署、签名/资金、付费模型、发布或推送。312旧部署提案继续暂停。

本地根包与CLI包版本仍为`1.1.0`；本轮未查询npm实时dist-tag，也不自动bump版本。
原已批准2.0执行恢复与兼容性变更保留；原1.2/1.3/1.4编号仅作历史，不按其旧顺序执行。

## 版本总览

| 版本/批次 | 产品结果 | 核心交付/硬门槛 | 状态与不纳入范围 |
| --- | --- | --- | --- |
| E1能力验证批，不发版 | 明确下一条付款路径能做什么、不能做什么 | 网络/VM/account能力与证据；无密钥OS只读；离线EVM付款/拒绝场景 | 方向已批准，实现未完成；不注册写支持，不切默认或部署 |
| `1.1.1` 可选维护补丁 | 现有用户得到兼容修复 | 从breaking分支隔离checkpoint/MCP修复，独立验收与发布授权 | 不阻塞2.0，不把整支分支直接发成patch |
| **`2.0.0` Payment-ready Core** | 一条可供Agent操作、有人监督的可靠付款路径 | EVM-first适配、原生币/ERC20、受保护执行、原请求到账/确认策略、恢复、CLI/SDK/MCP一致与真实任务基线 | 复用已有journal/查询；付款验证和目标环境验收未完成；不承诺无人值守/全部Polygon功能 |
| **`2.1.0` B2B Payment Pilot** | 一个买方企业向一个供应商购买一项服务，可付款、交付、对账 | 业务单据身份/去重、可信收款信息、审批绑定、执行尝试、独立商户到账证据、交付状态与审计导出 | 人工批准、单企业/单实例边界；x402为优先可选入口，不是整个产品或强制阻塞项 |
| **`2.2.0` Controlled B2B Automation** | 在可强制执行的授权范围内自动采购/支付 | 额度/累计预算、目标/资产/签名范围、有效期、撤销、批准/执行权限边界；离线授权与交易路径共同验收 | 调查/设计提前进行；不自建通用AA框架，不默认支持7702，不把owner key称受限session |
| **`2.3.0` Enterprise Integration（条件性）** | 接入一个真实企业环境/业务系统 | 按客户需求选择Prividium或其他已验证环境；认证/权限/记录访问边界与一个业务对账连接器 | 无客户/环境时不提前建设；不等于银行平台、托管或多租户SaaS |

2.0解决“能否可靠付”，2.1解决“谁因何付款、对方是否收款/交付、双方如何对账”，
2.2解决“可否安全委托Agent持续操作”，2.3解决“如何进入真实企业环境”。
受限授权、Prividium需求调查可前置，但不能把未完成能力写成已支持；依赖变化时更新计划。

## 2.0工程批次：先跑通最小产品，不再只补发布文案

| 批次 | 直接实现范围 | 主要文件/现有边界 | 可观察结果 |
| --- | --- | --- | --- |
| E1 能力与离线验证 | 最小能力契约、混用/未知能力负例；隔离公共OS读探针；付款构造/证据离线测试 | `agent-core`、wallet provider、`scripts/`；沿用现有ethers | 未知新写能力签名前拒绝；探针不读密钥/钱包/全局默认；有可复核支持矩阵 |
| E2 受保护付款与结算 | 依据E1证据选择最小执行adapter；把动作/资产证据及网络级确认策略接入同一流程 | 现有workflow/journal、wallet provider、`agent-pay`；不新建绕路runtime | 单请求并发/超时/崩溃不盲重付；不匹配不报verified；独立审批后才做测试网写入 |
| E3 Agent可用性与版本候选 | 干净环境、CLI/SDK/MCP契约、恢复引导、打包和真实任务 | CLI、tools、skills、现有release gate | 固定配置任务记录；文档与实际支持一致；达到门槛后才申请发布 |

E1是下一开发批，不再停留在路线投票。具体能力公共字段、适配器实现、存储演进先做最小设计与
测试；不得将本计划的领域词当作已存在API。没有可用OS环境时明确报告、继续可独立的离线工作，
不静默改回EraVM合约扩建。新依赖、账户迁移或重大实现选择仍单独确认。

### 2.0退出门槛

- 保留原30场景及兼容/故障回归，新增适配/混用负例独立计数，不改expected刷通过。
- 选定网络/账户/资产身份有证据；收款、金额、费用与审批一致；未知/不支持在签名前拒绝。
- 获批后在测试网完成原生币与一种已核实ERC20的付款/拒绝/恢复；测试token不能冒称真实稳定币。
- 付款证据绑定原request/action/hash与交易/日志/区块，明确inclusion与所选确认层级，不把hash或
  receipt success单独当商户结算；旧请求和自定义adapter不得绕过原保护。
- 固定真实host/model任务建议20场景×至少3轮；正常任务目标≥90%，安全负例均正确拒绝，
  任何观测到的重复付款、错误链写入、错误verified均阻断。预算另批；小样本不证明市场排名。
- 完整相关检查与打包gate通过，未验证内容如实记录；没有模型预算/链证据时不得声称该门槛完成。

## 2.1工程批次：B2B是业务闭环，不是只增加HTTP402

1. B1：在`agent-pay`已有payer/payee/request/asset/history基础上，设计最小业务单据/授权与
   幂等绑定；旧记录/metadata不自动升级成企业身份或已授权账单。具体schema另行评审。
2. B2：接入同一受保护执行与核验；供应商端用自己的证据/确认策略，不只读取买方本地paid。
   记录交付与付款两个维度；支付后交付失败不重付，不自动退款。
3. B3：完成独立B2B负例集与单实例对账导出；真实试点另批环境、数据、服务与资金范围。
   x402若可用则做一个network/asset/scheme/facilitator组合；否则先用获批直接付款/账单通道，
   不自行编写全栈facilitator，不让外部协议响应绕过企业授权。

**退出门槛**：满足[产品计划的B2B验收矩阵](../../32-b2b-agent-payment-product-plan.md#六b2b验收集新建业务测试不改旧分母)，
同业务不同request ID/并发不重付、冲突/越权/过期拒绝、已付未交付与已交付未核验能正确处理；
双方可关联业务/授权/链证据/交付记录。fixture验收与真实客户采用分别报告，不能互相代替。

## 2.2 / 2.3进入门槛

- 2.2需先明确独立signer或账户组件实际强制哪些权限；ERC-4337、EntryPoint、bundler、paymaster
  均按目标网络验证。交易Hook不自动限制typed-data授权，撤销/过期/累计额度必须覆盖全部签发路径。
- 2.3需有明确企业需求/环境/认证方式与数据边界。多个organization字段不构成租户隔离；
  没有服务端身份、授权、存储访问和运营边界，不得对外声称多租户。
- 客户确需Prividium时可重新排序环境接入，但要记录原因与新增门槛，不用机构标签提前平台化。

## 资金路线与其他backlog

保留Polygon对标的资金准备/必要swap/bridge方向，但只在真实付款任务需要时做一条经验证路线，
独立处理额度/报价/滑点/跨层生命周期与失败恢复。未完成时公开标注，不抢B2B核心投入。
身份/声誉、TEE、全DeFi、任意跨链、托管/法币、税务/ERP与完整企业SaaS继续不列当前主线。

## 授权与发布纪律

已批准的是方向与开发计划所需的低风险本地/只读工作。每次涉及密钥、凭证、签名/授权签发、
测试网或主网写入、部署、费用、付费模型、客户数据、发布/推送，仍需明确范围与授权。
没有授权时先完成可独立离线验证的部分，不反复要求重新批准既定方向，也不越权执行外部操作。

## 已有执行方案与历史批次

以下保留2026-12-22起的实现范围和验收历史；其中旧`1.2/1.3/1.4`编号不再作为未来发布顺序。
它们不覆盖上面的最新决策门槛；历史提案状态以后续明确批准为准，也不产生资金/发布授权。

## 1.1.1 — 已知风险止血，而不是宣称 exactly-once

### 交付

1. 清除本地 Git remote 的内嵌凭证，仅检查脱敏属性；token 撤销/轮换由持有人完成。
2. 在 core 定义统一 checkpoint 执行前置规则：`lastRun.stage=goal-executed` 且
   已记录广播模式或目标 tx hash 时拒绝再次执行。不要因切回 preview 清除提交证据。
3. 覆盖工具 checkpoint runner、auto/pay/兼容 orchestrator，以及 CLI run/resume/
   auto/pay/顶层 pay 共用入口。保留只读 status、get、update 和 follow-up。
4. 兼容 checkpoint v1，不改变成功返回结构；新增稳定错误码和人工跟进建议。
5. 将已有未发布 MCP schema/onboarding 改进与 packaged stdio 回归一起验收。
6. 将历史复现脚本转为当前安全回归，文档保留“修复前 2 次 mock send”的历史事实。

### 边界

这只是**已持久化提交记录的顺序重放防护**。不覆盖两个进程同时读取旧记录、
广播后未落盘即崩溃、RPC 接收后超时但本地没有 hash，以及不带 checkpoint 的直接调用。
不得把“安全拒绝重发”说成“已经确认付款成功”；不得自动清 hash 或自动重建请求重发。
这些缺口属于 `1.2.0` 的前置执行设计，仍是生产资金风险。

### 涉及文件与验证

- `packages/agent-core/src/workflow-checkpoint.ts`：共享 guard 和 core 单测。
- `packages/agent-tools/src/workflow-run-tool.ts`、`workflow-orchestrator-tool.ts`：入口接线与 mock 回归。
- `packages/zk-agent-cli/src/commands/workflow.ts`：CLI 入口一致性与命令测试。
- `docs/evidence/agent-product-audit/`：离线历史证据/修复验证。
- `README.md`、`PLANS.md`、`PROJECT_STATE.md`：状态与限制对齐。

先证明新增测试在旧实现上失败，再实现。验收运行 core/tools/CLI 相关测试，之后执行
`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm zk-agent --help`、
`pnpm validate:release -- --json`、`pnpm docs:check-links`、`git diff --check`。
本补丁不执行真实交易，不发布 npm，不推送 Git。

## 2.0.0 开发目标 — Agent Execution Reliability（原 1.2.0）

按以下顺序分批交付，避免一次大重构：

1. **执行记录与恢复 ADR**：定义 request/action 身份、审批绑定、持久化先后顺序、
   单机互斥及过期锁处置；约束自定义 storage adapter 的一致性契约。
   状态至少区分 prepared、submitting、submitted、confirmed、failed、unknown。
   unknown 只允许查询/人工处理，不允许盲重发；不能凭一个 tx hash 宣称 exactly-once。
2. **付款闭环**：先做 native/token send。关联原请求、hash、receipt 与实际结果；
   revert、确认等待、链重组/超时按已验证网络行为处理。跨层动作单独跟进，不混计成功。
3. **统一契约**：tool/SDK/MCP 共用运行时输入校验，稳定错误码；next action 可包含
   tool name、arguments、是否只读/需批准/可重试，而不是只有 shell 文本。
   不猜测尚未定稿的公共字段名；先做兼容性设计和契约测试。
4. **任务级入口**：提供完成付款所需的候选精简目录；专家目录保持兼容可用。
   默认目录切换前，必须用同条件任务实测决定分组，不把减少 token 数当作任务成功的替代指标。
5. **评测与自动门禁**：固定 30 场景（正常、歧义、拒绝、环境故障、恢复各 6 个）；
   mock 故障注入、并发竞争、进程重启都可离线运行；轨迹脱敏且默认不上传。
   获得预算/数据授权后，在本版本就测真实 host/model 基线，对比完整/精简目录，
   记录成本、耗时、错误与正确拒绝，不只统计“调用成功”；不等到功能扩张后才评测。

batch 5 的[结算离线契约](../../27-settlement-evidence-contract.md)将 inclusion、动作、资产证据和
finality 分开；没有开启确认/结算或自动重试。batch 6 的 [AA 候选适配](../../28-sed-lite-execution-binding.md)
已离线验证默认 EraVM native-AA 的 envelope/struct 边界，提出最小绑定方案，未验证部署代码。
batch 7 已按明确批准的兼容策略实现新请求 v2 的不可变执行绑定，旧 v1 不回填，保留已有
reserved/prepared 广播行为与全部防重发屏障。下一门槛仍是只读执行证据/部署身份和资产、
finality 的独立验收；不把字段落盘或 EOA/AA fixture 当作链上验收。

**退出门槛**：所有确定性安全负例通过；明确审批范围内才可执行；
相同请求并发/重启不盲目重复付款；共享入口输出一致；schema、stdio、恢复测试进入可重复门禁。
这阶段不以真实模型的成功率替代确定性执行检查。若尚无 L2 预算或基线，
保留兼容的默认目录，不声称已证明精简目录更好。

## 原1.3.0范围 — Compatibility and Verified Execution（历史编号）

兼容性研究在 `1.1.1/1.2.0` 期间并行进行，但迁移不是已批准的实现事项。

1. ADR 列出目标网络、VM、钱包类型、签名/授权方式、paymaster、bridge 等能力，
   标注“文档支持 / 本地已实现 / mock 已验证 / 测试网已验证”；分别说明审批元数据、
   本地 owner 签名、链上 hook 与真正可撤销委托的边界，不能混称 session 安全。
2. 依据官方文档与目标网络实际能力，选择继续支持、显式限制或增加 adapter；
   不预设必须换到某个 AA 标准/SDK，不静默迁移 `sed-lite` 或现有钱包。
3. 先完成离线 capability detection 和不支持路径的签名前拒绝；任何部署、
   密钥/账户迁移、真实交易都另行确认账户、预算、额度与回退办法。
4. 在批准的测试网验证付款、拒绝越权、超时后查询、receipt 和必要的跨层状态。

若 ADR 需要不兼容的账户、存储或公开 API 变更，应改列 `2.0.0` 迁移计划并另行批准，
不把破坏性迁移塞进 `1.3.0` 小版本。

**退出门槛**：公开支持矩阵与可复核证据一致；安装用户不会被导向未经验证的默认地址；
无法验证的网络/能力明确拒绝，不包装成通用支持。

参考：[ZKsync OS FAQ](https://docs.zksync.io/zksync-network/zksync-os/faqs)。
官方页面的迁移提示不等于现有所有账户已经不可用；最终取舍必须落到具体网络和验证结果。

## 原1.4.0范围（历史编号） — Agent Pay + One Guardrailed DeFi Path

- 将现有 Agent Pay request/approval/settlement/handoff/feed 能力接到共享工具层，
  复用已有模块，不再另造支付状态机。
- 优先打通一个付款请求的全链路，再选已有 provider 支持的一条 swap 路径验收。
  校验可信 token/router 来源、报价新鲜度、滑点、spender/额度、session/hook 拒绝与最终结果。
- 不顺手扩展更多协议、跨链聚合、身份/TEE、多租户托管平台。
- 获得预算/数据授权后，对比 CLI+skill、当前完整 MCP、任务级 MCP：
  至少两种固定 host/model 组合，每个场景重复 3 次，保存配置与脱敏轨迹。

**拟定产品目标，非当前成绩**：每组场景任务达成率至少 90%，确定性越权/重复付款负例
全部正确停止；首次安装到可验证 preview 的耗时、真实执行成功率、费用分别报告。
小样本不能证明安全或市场第一；测试网执行和模型调用单列证据等级。
邀请 3–5 位外部开发者试用，记录首次价值与重复使用原因，不默认收集地址/对话/凭证。
未达门槛时修复高频失败，不通过继续发版或新增命令掩盖。

## 执行顺序与决策点

- **现在**：本地 credential hygiene → 重放回归（先红后绿）→ 全量门禁 → 更新交接文档。
- **下一批**：执行恢复 ADR + 30 场景规格 → 持久化/并发协议的小步实现 → 契约统一。
- **需单独确认**：账户/VM 架构改变、真实模型预算、测试网交易与资金上限、部署、发布/推送。
- 不自动增加生产依赖；不更改 AGENTS；不把本地安全补丁描述为已发布版本。


## 1.1.1 补丁批次实际完成（不是发布记录）

- 本地 origin 凭证清理完成；持有人撤销/轮换仍待确认。
- core 共享 guard 与 CLI/tools 入口接线完成，新增 20 项执行安全回归。
  在旧实现上先观察到 tools 8 项 / CLI 5 项失败，再确认修复后全部通过。
- 全工作区 456 项测试通过（0 失败、0 跳过）；typecheck、build、CLI help、
  离线重放探针通过。完整 `pnpm validate:release -- --json` 四步通过，无跳过。
- 单独验证打包后 CLI 的 JSON 错误与 exit 1，原 tx hash 保留；使用临时 storage、
  不可用的本地 RPC 地址，未签名、未操作真实钱包或真实资金。
- `pnpm docs:check-links`（81 文件）和 `git diff --check` 通过。
- 根目录和 CLI package 的版本仍为 `1.1.0`；未提交、推送、发布或迁移账户。
- 当时排定的下一批次是 `1.2.0` 的执行恢复 ADR 和 30 场景规格，现状见下节。
  并发与写盘前崩溃风险尚未关闭，不能因门禁通过就扩大自动付款权限或宣称生产资金安全。


## 1.2.0 第一批：恢复 ADR 与可执行 L1 基线

- [ADR-0001](../../adr/0001-workflow-execution-recovery.md) 已写明提交状态、顺序、互斥、
  unknown 处置、旧 checkpoint 与自定义 adapter 边界。第一批时方案 B 为建议，随后已获所有者批准；当时
  没有接入真实广播路径或改现有 production storage。
- [30 场景评测](../../25-workflow-evaluation.md) 已实现，不只是规格。连续三次观察一致：
  24 pass、6 unmet、0 driver error，严格退出 1。A04–A06 是输入校验缺口，
  R03–R05 是并发/未知提交/保存失败后的重发缺口。
- 这是付款 wrapper 的 L1 基础集，不是 L2 自然语言任务、真实 MCP host 或链上成功率；
  不能用 24/30 宣称 agent 达成率 80%。更完整故障注入/权限绑定验收仍需继续增加。
- 下一实施项：先修共享入口 A04–A06，再按获批 ADR 接入执行记录/互斥并补跨进程与
  kill/restart 测试。未达标时不发布 `1.2.0`，不改 expected 把失败刷成通过。

## 1.2.0 第二批：共享输入校验与获批的本地存储基础

- 所有者于 2026-12-22 批准 ADR-0001 方案 B。新增内部 journal、排他执行、
  安全文件发布及初始化竞争测试；未将新协议接入旧的付款入口。
- A04–A06 现在在写 provider 前被共享运行时校验拒绝；CLI/SDK/MCP handler
  回归通过。原始 catalog 判据不变；第二批当时评测 27 pass / 3 unmet / 0 errors，退出 1。
- R03–R05 仍是现有产品路径的缺口；独立 journal 的跨进程与 SIGKILL 测试通过
  不等于 wrapper 已受保护。不得扩大自动付款权限或发布 `1.2.0`。
- [第二批实现与下一接线边界](../../26-local-execution-store.md)：先明确 legacy 来源与
  自定义 adapter 契约；如果必须引入不兼容行为，另行批准并改列 `2.0.0`。

## 2.0.0 第三批：已批准的兼容性变更与付款入口接线

所有者明确批准：无可信来源的旧请求不再广播；自定义存储没有执行协议时拒绝广播；
新 native/token workflow 经 CLI/SDK/MCP 共用受保护边界。本地实现不使用数据库，不自动
迁移旧记录，不通过新 ID 绕过未知提交。Funding/DeFi/low-level send 不套用此保证。

实施与升级说明见[本地执行协议](../../26-local-execution-store.md)，版本化评测差异见
[30 场景说明](../../25-workflow-evaluation.md)。上面的第一、二批节是历史 checkpoint；
不能再用“journal 尚未接线”描述第三批后的 native/token workflow。
包版本仍为 `1.1.0`；`2.0.0` 是开发目标，不是发布或真实交易授权。


## 2.0.0 第四批：只读 receipt 与对账

新增 `workflow reconcile --request-id <id>` 与 SDK/MCP `workflowReconcileTool`，只取
原独立执行证据，核对 RPC chain ID、receipt 和对应区块的一致性。unknown/孤儿/锁残留
可检查已有 hash，但没有自动补 hash、清锁、重发或 journal 状态迁移。成功响应也不表示
最终确认或 token 付款结算；所有结果都保留 resubmissionAllowed=false。

本地/offline 测试与实际链上验收分开；本批不授权真实 RPC、资金、付费模型或发布。
具体命令、结果分类、错误与边界见[协议文档](../../26-local-execution-store.md)。
后续仍需最终确认/资产结算设计，以及另获批准的真实 host/model 和测试网证据。


## 2.0.0 第八批：可选的原交易信封采集

阶段基线 `e86a6b8` 已在 `feat/workflow-execution-v2` 本地提交，未推送/发版。
继续开发限定为既有 reconcile 的可选 `--include-transaction` / includeTransaction，
不增加另一套付款状态机，默认仍只读 receipt；仅原 journal 的 chain/hash 可被查询。
新能力采集 RPC envelope，不验证 AA 内部调用、部署代码、审批、资产到账或 finality，
不改变 v1/v2、锁和防重发；不授权访问真实 RPC、签名/资金、模型预算或发布。
实现、错误和证据边界见[本地执行协议](../../26-local-execution-store.md#第八批可选的原交易信封观察)。
完整发布仍须补齐可信执行 struct/部署身份、资产/finality 策略与获批的真实链/host/model 验收，
不能因本地信封 stub 通过就宣布 `2.0.0` 已完成。

本批本地验证完成：100/100 定向检查（58 项新增）、996/996 工作区测试、显式测试类型检查、
typecheck/build/help 与完整四阶段发布门禁通过。v2 固定目录两次 30/30，原 v1 仍 29/30
（P05，严格退出 1），观测与历史一致；[机器证据](../../evidence/transaction-observation/2026-12-23-local.json)
明确区分注入 RPC/SDK callback 的本地检查与尚未开展的真实链/模型验收。


## 合并交付里程碑：统一恢复指引

为缩短交付周期，机器可读 next action、CLI/SDK/MCP 接线、定向回归与安装包验收
合并交付，不再逐个字段单独验收。新增 `workflow recovery-plan` 默认只读本地，
明确 `--query-receipt` 才查询原 hash；typed next action 可直接用于同 ID 的只读工具跟进，
或明确要求人工处理。没有新增付款状态机，既有 reconcile 默认契约不变。
具体状态/输入/安全边界见[本地执行协议](../../26-local-execution-store.md)。
本里程碑落实第 3 项契约的一条完整恢复路径，不代表所有任务的 next action 已统一，
也不关闭最终确认、结算验证与真实 host/model 验收；不更改版本或发布退出门槛。

本地验收完成：27 项新增回归、显式测试类型检查、workspace typecheck/build/help、
完整四阶段发布门禁与 86 文件文档链接检查通过。标准目录只追加恢复工具，默认推荐顺序
不变；修正目录精确数量断言为 60，没有降低安全判据。未访问真实 RPC/模型或发布。
