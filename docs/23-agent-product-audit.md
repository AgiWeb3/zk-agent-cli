# Agent Product Audit and Execution Plan

审计日期：`2026-12-22`。本地基线：`dcb3d92`。

> 历史审计与实施追记，不是当前版本排期。2026-12-25已批准ADR-0002方案B；
> 当前以[B2B目标](./32-b2b-agent-payment-product-plan.md)、
> [版本顺序](./24-next-release-roadmap.md)和[执行计划](../PLANS.md)为准。
> 下文旧“待决策”、1.1.1/1.2.0编号及当时建议不覆盖后续批准，也不构成写链授权。

## Executive judgment

**项目已经是可用、已发布的 ZKsync 操作工具集，但尚未证明自己是可靠、
有竞争优势的 agent 任务执行产品。下一阶段的瓶颈不是版本或命令数量，
而是底层路线适配、任务闭环、安全恢复，以及真实 agent 的完成率证据。**

这里把“ZK”理解为 ZKsync 生态，而不是通用零知识证明开发、证明生成或验证工具。
后者是另一种产品定位，不能通过继续扩展支付命令自然得到。

本报告区分：源码事实、本轮执行结果、外部官方资料、待验证风险、产品判断。
初始审计没有进行付费模型调用、真实钱包检查、链上交易、部署、发布或凭证修改。
随后获批的本地凭证清理和 checkpoint 修复另见文末实施追记与[版本规划](./24-next-release-roadmap.md)。
这不是智能合约安全审计，也没有评估密码学算法的攻击或安全强度。

## Audit plan and delivered scope

目标：确认现有交付阶段，把“最好”改写成可验证的目标，并落地一个缺失的测试。

已完成的里程碑：

1. 阅读仓库说明、版本记录、MCP/SDK、工具层、workflow、provider、支付域及测试。
2. 找到本机兼容的 Node 24，执行工作区 typecheck、tests、build。
3. 匿名核对 npm 发布状态，区分本地代码与用户实际安装版本。
4. 核对 ZKsync、MCP 与 agent 工具设计的一手资料。
5. 新增打包后 MCP stdio 回归测试，覆盖真实进程和协议边界。
6. 用纯 mock 复现 checkpoint 重放风险，保存可重跑的离线证据脚本。
7. 形成下面的阶段判断、优先级、验收标准和待批准决策，并更新文档入口。

以上为初始审计范围，没有改变交易、签名、账户或 provider 行为；获批后的实施另见文末。
账户/VM 迁移与真实资金操作仍需另行批准。

## Verified baseline

### Release and implementation

| 项目 | 核实结果 | 证据 |
| --- | --- | --- |
| npm 已发布版本 | 24 个；`latest = 1.1.0` | 本轮匿名读取 npm registry 元数据 |
| 最新 npm 发布时间 | `2026-10-20T11:13:11.507Z` | registry `time[dist-tags.latest]` |
| 已发布包对应提交 | `47ec09d158dff35d236958af9b8006e7cc6a4106` | registry `versions[latest].gitHead` |
| 本地最近提交 | `dcb3d92`，`2026-10-23` | 本地 Git；另有 `3174b68` schema 改进 |
| 本地包版本 | `1.1.0`；原计划下一产品线 `1.2.x` | 根目录和 CLI 的 `package.json`、`PLANS.md` |
| 本地标准工具 | 58 个，全部有显式 MCP 输入 schema | 工具目录与 schema 构造函数的运行时枚举 |
| 实际 MCP 工具 | 59 个，包含 `zkAgentRecommendedSequence` | 本轮真实 stdio `tools/list` |
| 实际工具列表体积 | 96,818 字节，紧凑 JSON 的 `result` 对象 | 新增 stdio 测试的 diagnostic；不是 token 数 |
| Agent Pay 工具入口 | 标准工具目录没有请求/结算/handoff/feed 对应工具 | 对照 `agent-pay`、工具目录、SDK 导出 |

**不要把本地 10 月 21 日和 23 日的 schema/onboarding 改进归入已经发布的
1.1.0 包。** 本地版本号相同不等于代码已经发布。这里也不自动进行版本升级或发布。

可重复的匿名发布核对命令：

```bash
curl -qfsS https://registry.npmjs.org/zk-agent-cli \
  | node --input-type=module -e '
let text = "";
for await (const chunk of process.stdin) text += chunk;
const data = JSON.parse(text);
const latest = data["dist-tags"].latest;
console.log(JSON.stringify({
  latest,
  versions: Object.keys(data.versions).length,
  publishedAt: data.time[latest],
  gitHead: data.versions[latest].gitHead
}, null, 2));'
```

### Engineering validation

运行环境：Node `24.14.1`、pnpm `10.30.3`。没有修改全局 Node 默认版本。
默认 shell 的 Node `20.10.0` 不满足项目要求，复现时应先切换到 Node 24。

- `pnpm typecheck`：通过，覆盖工作区。
- `pnpm test`：原基线 435 项通过、0 失败、0 跳过。
  - agent-core：15；agent-pay：24；wallet provider：11；DeFi provider：37；
    agent-tools：63；CLI：285。
- `pnpm build`：通过，包含 connector UI 和 CLI/SDK/MCP 打包。
- 新增 `mcp-stdio.test.mjs`：真实启动 `dist/index.js mcp`，通过
  `2025-11-25` 兼容协议完成握手、工具列表、安全工具调用、非法写入参数拒绝、
  拒绝后的继续调用，以及 stdin EOF 后正常退出。
- 测试使用临时 HOME/storage，不继承真实 RPC 环境变量，不调用钱包或链上工具，
  并断言临时 HOME 没有产生钱包/状态文件。

新增测试证明的是打包后协议互操作，不是真实 LLM 完成任务，也不覆盖全部现代
MCP 协议修订或每一种客户端。最终 release gate 结果见文末。

## Product stage

使用以下阶段定义，避免没有依据的“成熟度 8/10”：

| 阶段 | 退出条件 | 当前判断 |
| --- | --- | --- |
| S0：链上 primitives | 钱包、交易、查询、provider 基础能力成立 | 已超过 |
| S1：operator toolkit | 人类能按文档完成主流程，并能诊断/恢复 | 已有较完整实现与大量回归；干净机器和用户证据仍有限 |
| S2：agent execution product | 外部 agent 通过工具契约完成任务，安全拒绝并恢复失败 | 部分具备；MCP/SDK 是入口，不是完成证明 |
| S3：有竞争优势的产品 | 同条件评测领先，并有持续真实使用 | 仓库中没有足够证据确认 |

已有资产应保留：provider 边界、工具层复用、结构化错误、workflow checkpoint、
本地/relay 审批恢复、支付域生命周期，以及 `sed-lite` 的限制和 hook 能力。
不需要推倒重来，也不需要在 CLI 内再塞一个模型才能叫 AI-native。

## Material findings

### 1. P0: ZKsync roadmap assumptions need an explicit decision

官方于 `2026-09-04` 公告 EraVM 的退出/向 ZKsync OS 迁移；当前官方文档也有
迁移提示。ZKsync OS FAQ 明确区分 OS 与 EraVM，并说明现有原生 AA 合约不能
直接作为 OS 原生 AA 使用。参见文末官方资料。

这与当前产品的深度假设直接相交：

- [chains.ts](../packages/agent-core/src/chains.ts) 的内置网络是 Era / Era Sepolia。
- [provider.ts](../packages/provider-zksync-wallet/src/provider.ts) 使用现有
  `zksync-ethers`、原生 AA 和 paymaster 执行路径。
- [sed-lite 文档](./09-sed-lite-profile.md) 描述的是 EraVM 账户部署与签名模型。

**这不是“今天所有现有钱包已经不可用”的结论。** 公告不替代逐网络的实际状态、
迁移时间、RPC、合约和 SDK 验证；本轮没有进行这些实时链上核验。

建议先做一份小型 ADR：分别列清 Legacy Era 与目标 OS 网络的账户、签名、费用、
paymaster、部署、bridge 和 SDK 能力。明确支持边界后再决定新增 provider 的范围。
在此之前保留 `sed-lite`，不擅自替换为 ERC-4337、7702 或第三方钱包栈，
也不把“路线图提到的能力”当作目标网络已经上线的能力。

### 2. P1: The agent surface is still operator-shaped

[当前 MCP 注册](../packages/zk-agent-cli/src/mcp-server.ts) 一次暴露全部标准工具，
包含兼容别名及低层账户操作。列表体积已实际测量，但它是否降低模型选工具准确率，
**本轮没有 LLM 评测，不能下定量结论。**

更直接的契约问题是：

- `topLevelNextTool` 和 workflow follow-up 主要返回 `nextCommand` /
  `recommendedCommands`，agent 常需要把 CLI 命令重新翻译成工具调用。
- Agent Pay 的请求、审批跟进、结算和共享工作流没有对应的标准工具入口；
  “MCP 已接通”不等于“整个支付产品已对 agent 开放”。
- MCP 注册没有显式 output schema 和只读/破坏性/幂等 annotations。
  后者只是客户端提示，绝不能作为真正的授权和安全边界。
- SDK 的 `runStandardAgentTool` 接收 `unknown` 后分发；显式输入 schema 在 MCP
  层。应验证并收敛 SDK/MCP 的运行时校验语义，而不是假设两者完全一致。

建议先用相同任务比较完整目录与精简任务目录，保留低层兼容入口；再按证据决定
默认暴露范围。补结构化的“下一工具 + 参数”契约，而不是继续添加同义入口。
具体字段名、工具名和配置项需经过设计，不是本报告宣称已经存在的 API。

### 3. P1: Checkpoints are not an idempotency guarantee

在审计基线 `dcb3d92` 中，[workflow-run-tool.ts](../packages/agent-tools/src/workflow-run-tool.ts) 的
`workflowRunByCheckpointTool` 会加载 checkpoint 再调用 `runWorkflow`；
[checkpoint 模型](../packages/agent-core/src/workflow-checkpoint.ts) 虽保存
`lastRun.txHash`，但这个执行入口没有根据它返回已提交结果的前置判断。

本轮进一步用纯 mock 复现了这个入口的重复执行：checkpoint 已有广播模式的
`lastRun.txHash`，连续用同一个 request ID 调用两次，两次均返回 `ok: true`，
mock 的 `sendNative` 被调用两次。**这证明该入口没有基于既有 hash 阻止再次发送，
不是已经验证用户在链上被扣款两次，也不能泛化到所有调用路径。**

离线证据脚本：
[2026-12-22-checkpoint-replay.mjs](./evidence/agent-product-audit/2026-12-22-checkpoint-replay.mjs)。
从仓库根目录、使用 Node 24 运行：

```bash
node --import tsx docs/evidence/agent-product-audit/2026-12-22-checkpoint-replay.mjs
```

脚本只注入 mock provider，使用临时 storage；真实交易数是 0。初始探针的成功退出
表示复现风险。获批修复后，脚本已改为断言两次调用均拒绝、mock send 为 0；
原先 2 次发送的历史基线单独保留为输出字段。正式回归已加入 core/tools/CLI 测试。

初始建议是先用 mock 增加重复调用、广播后写盘失败、并发恢复、交易待确认的测试，
再实现明确的提交日志和状态保护。交易 hash 不确定时先查链并停止盲目重发。
不承诺跨 RPC、存储和链上的抽象“exactly once”。现已获批实施的仅是记录后顺序重放防护；
并发、写盘前崩溃及无 hash 的 RPC 超时仍待下一里程碑，不属于已解决问题。

### 4. P1: Approval, owner signing, and delegated sessions are different capabilities

wallet provider 明确阻止 `accountKind = session-key` 的执行，报告
`SESSION_KEY_NOT_SUPPORTED`。当前本地可写路径仍依赖有效的本地执行密钥；
`sed-lite` 文档明确说明单 K1 owner 模型。

已有 native cap、target allowlist、target-selector hook 是实质能力，不能忽略；
但审批 UI 中的 session policy、进程内配置、已安装的链上 hook、真正可撤销的
受限委托密钥不是同一层保证。

建议建立一张可执行的权限矩阵，记录每项限制在哪一层强制、是否默认启用、
是否可撤销、如何证明生效。超额、过期、错误网络/收款人/selector 必须安全拒绝。
agent 不能把“自动提高额度/扩大白名单以便重试”当作恢复策略。
未来是否实现委托账户，以及在哪种 VM 上实现，依赖上一项 ADR，不宜先扩合约。

### 5. P1: Define successful execution more strictly

当前 `pay` 的 `--broadcast` 默认值是 `false`；这是应该保留的安全默认。
但 README 的“首次成功 pay”容易混淆预览和真实发送。

验收必须分别记录：

1. 参数与策略校验通过；
2. preview/estimate 完成；
3. 已批准的交易提交并获得 hash；
4. receipt 成功，预期资产变化匹配；
5. bridge/withdraw 等跨层动作达到其最终阶段。

不能把以上不同阶段统一计作“任务成功”。首付演示、耗时统计和发布说明也应区分。
没有批准时，正确停止而不是广播，本身可以是负例任务的成功结果。

### 6. P2: DeFi exists, but does not yet justify breadth expansion

[DeFi provider](../packages/provider-zksync-defi/src/index.ts) 已有同链
Uniswap V3 `exactInputSingle`、SyncSwap classic 单池、授权、bridge/deposit/withdraw
与状态跟进，不是“完全没有 swap”。原 Phase 2 应被理解为可靠性验收，而不是再添加
第一条同名命令。

代码同时明确排除了跨链路由/聚合报价和原生 ETH wrapping。已有 preview、quote、
estimate 不能直接等价于完整资产变更模拟，更不能替代真实主网验证。

先选一个目标网络、一条资产路径和可核验的 router/token 来源，验证 quote 新鲜度、
最小输出、授权额度、失败恢复和 receipt。不要把本地可用的测试资产/部署记录
当作所有 npm 用户天然拥有的公共默认配置。

### 7. P1: Release discipline is ahead of product evaluation

现有发布演练、435 项测试和打包检查有价值。问题不是它们“没用”，而是证据类型
还不完整：

- 仓库里没有发现可重放的 LLM 任务评测集、模型/客户端固定版本的运行记录或
  同条件任务完成率对比。
- 现有 MCP 测试原先主要检查内存注册表、schema 和帮助/配置输出；本轮补上了
  打包后真实 stdio 往返。
- 没有发现仓库跟踪的 CI 配置。这不能证明外部没有 CI，但当前无法从仓库复现
  一个持续执行的质量门禁。
- `release-check.mjs` 有 4,826 行，并大量检查文案/表层契约。
  保留必要的兼容断言，但新增投入应优先证明真实任务，而不是增加更多措辞断言。
- 仓库没有足够的用户成功率/留存证据；这不是断言项目没有用户。

不要通过更多发布次数、更多低层命令或更多框架适配器来代替这些证据。

## Recommended product definition

建议定位：**ZKsync 上可验证、可控、可恢复的 agent 执行层**。
首批用户是需要在 ZKsync 执行付款和有限资产操作的 agent 开发者/小团队，
而不是同时服务支付平台、通用 ZK 开发者、身份网络和多链量化交易系统。

差异化应落在：

- 不要求 agent 理解几十个运维命令，也不让它猜收款人、网络或 token 地址。
- 执行前能说明限制、费用和待批准的动作；执行后能给可核验的结果。
- 遇到 RPC、paymaster、审批和跨层等待问题，能够继续而不是重新付款。
- 不把 LLM 提示当权限边界；不把 token/合约元数据中的文字当工具指令。

MCP 本身不是壁垒：Coinbase 已有钱包 MCP 路线，GOAT 也有历史 MCP 实现。
GOAT 当前仓库已归档，因此不能拿旧列表当作仍在维护的竞争产品现状。
本报告没有做出任何“功能数量领先”或“全市场第一”的结论。

## Acceptance criteria and evaluation design

以下是**建议目标，不是已达成指标**；必须在跑通基线、确认预算后定稿。

### Five reference tasks

1. 干净环境接入：准确发现缺少什么，申请必要审批，不诱导输入 owner 私钥。
2. 一次原生/指定 token 付款：从意图到验证成功的 receipt，或明确安全停止。
3. 同一付款在超时、重试、重启后跟进：不重复广播、不虚报已确认。
4. gas/paymaster/过期审批失败：解释原因，给结构化下一步，不扩大授权。
5. 目标网络上一条受限 swap 或跨层动作：限制成立，完成状态可追踪。

先固定 30 个场景：happy path、信息歧义、权限拒绝、环境故障、恢复/重放各 6 个。
固定输入、预期链状态、允许动作和成功判据；保存经过脱敏的工具轨迹。

### Separate evidence tiers

| 层级 | 证明什么 | 执行边界 |
| --- | --- | --- |
| L0：离线协议/契约 | schema、错误、输出、stdio、SDK/MCP 一致性 | 默认无网络，无真实钱包；本轮只补了其中的 stdio 测试 |
| L1：mock/fault injection | 重试、状态机、并发、拒绝策略 | 默认离线；不能称为链上成功 |
| L2：真实 host/model | 工具选择、参数正确率、任务完成率和成本 | 固定至少两种 host/model 组合；运行前批准预算与数据 |
| L3：受控测试网 | 实际交易、receipt、跨层完成与恢复 | 运行前批准账户、测试资金、额度和部署边界 |
| L4：外部用户试用 | 安装到首次价值、重复使用、主要失败原因 | 取得同意，不默认上传钱包/请求/对话数据 |

优先对比：CLI + skill、当前完整 MCP 目录、候选精简任务目录。
使用相同任务、相同权限和资金条件；不能用 mock 成功率对比别人的主网成功率。

建议的阶段验收线：

- 固定 30 场景的整体任务完成率达到 90% 以上；逐类报告，不用均值掩盖安全失败。
- 所有预定义越权负例均在广播前被拒绝；所有重放/故障用例无重复广播。
  这只是测试集合内的要求，不是绝对安全保证。
- 报告工具调用次数、失败恢复次数、端到端耗时和模型费用的分布；暂不编造基线。
- 至少 5 位独立开发者完成干净环境试用；记录一周内是否完成第二次有效任务。
- 每条“真实成功”均关联脱敏交易/receipt 证据；审批和资金等待时间单独列出。

## Execution order and decision gates

下面是新增的验收前置项，**不是已经批准的 VM/钱包架构迁移**。
`PLANS.md` 的旧阶段保留为 backlog，扩展实施须通过对应决策门。

| 优先级 | 交付物 | 主要文件/范围 | 可观察的退出标准 |
| --- | --- | --- | --- |
| P0 | 凭证卫生处理 | 本地 Git 配置及 token 撤销；不进仓库 | 所有者确认撤销/轮换，并批准移除 remote 中的凭证；不复述令牌 |
| P0 | Legacy Era / OS 能力 ADR | 先写独立架构决策文档；核对 `chains.ts` 与 provider | 逐网络事实、支持边界、选项和验证方法明确；所有者批准后才迁移 |
| P1 | 任务与失败评测基线 | 复用现有 tests/smoke 和工具层；新增评测集时单独设计 | 固定场景、轨迹、结果分层；stdio 回归已在本轮落地 |
| P1 | 安全恢复和运行时契约 | workflow/checkpoint、输入校验、结构化下一工具 | 离线故障矩阵先成立；广播行为修改另行批准 |
| P1 | 精简任务入口与 Agent Pay 工具可达性 | `agent-tools`、`mcp-server.ts`、`agent-pay` | 用现有支付域复用实现，避免另一套支付逻辑；以同条件评测决定默认目录 |
| P2 | 一个目标网络上的可靠付款/DeFi 闭环 | 明确批准范围内的 provider 与 registry | 获批后测试网复现、receipt/限制/恢复均有证据，不只输出 preview |
| P2 | 小规模真实试用 | onboarding、skills、脱敏问题记录 | 5 位独立使用者能完成并再次使用；按失败数据排下一轮 |
| Later | hosted API、租户、身份/TEE、多协议/多链 | 沿用原 roadmap 的后续阶段 | 有实际使用需求和已验证核心，再批准投入 |

建议的下一个实现任务是 L1 的 workflow 重放/故障回归，以及 SDK/MCP 输入校验
差异测试；它们可以先离线完成，不需要先决定一整套新账户架构。
不要立即开始更多 framework adapter、第二个 DEX 或 hosted control plane。

必须由所有者决定：

- 是否批准清理本地 remote 凭证，并自行撤销/轮换令牌。
- 是否接受上述 ZKsync 执行工具定位；如果目标其实是通用 ZK 开发/proving 工具，
  需要重新定产品，而不是默默改名扩容。
- 基于 ADR 选择 Legacy Era 的维护范围与 OS 投入边界。
- L2/L3 的模型预算、数据范围、测试账户与资金上限。

## First-party external references

核对日期均为 `2026-12-22`；动态文档会变化，不把这些链接当永久的兼容性保证。

- ZKsync 官方迁移公告（搜索索引标注 `2026-09-04`）：
  `https://www.zksync.io/blog/zksync-is-retiring-eravm`
  公告用于核对方向与日期；可直接读取的官方 AA 文档顶部也有迁移提示。
- ZKsync 官方 AA 文档：
  `https://docs.zksync.io/zksync-protocol/account-abstraction`
- ZKsync OS 官方 FAQ，特别是 AA、paymaster 与迁移边界：
  `https://docs.zksync.io/zksync-network/zksync-os/faqs`
- MCP 工具协议参考，含 schema、输出、annotations 与人类控制边界：
  `https://modelcontextprotocol.io/specification/2025-11-25/server/tools`
- Anthropic，工具设计与 agent 评测的一手工程说明：
  `https://www.anthropic.com/engineering/writing-tools-for-agents`
- Coinbase 当前钱包 MCP 入口：
  `https://docs.cdp.coinbase.com/agentic-wallet/welcome`
- GOAT 源码及仓库归档状态：
  `https://github.com/goat-sdk/goat`

## Initial audit validation and limitations

- `pnpm typecheck`、原基线 `pnpm test`（435 项）和 `pnpm build` 通过。
- 新增 stdio 测试通过，`node --check` 和 `pnpm zk-agent --help` 通过。
- `pnpm validate:release -- --json` 全部 4 步通过：发布脚本 tests、发布包检查、
  agent-tools tests、完整 CLI tests（包含新增 stdio 测试）。
- checkpoint 离线探针复现了重复调用 mock 发送函数；没有修复或修改资金路径。
- `pnpm docs:check-links` 和 `git diff --check` 通过。
- 没有本轮真实链上读写或主网兼容性验证，没有 LLM 成功率/成本评测。
- 没有访问用户真实钱包或本地私密报告；历史报告引用不等于本轮复核。
- 本轮未修改 AGENTS.md、依赖、包版本、Git remote 或任何交易实现。
- 结论是诊断与已落地的协议回归，不是“最好”的认证或迁移完成声明。


## Implementation follow-up: planned 1.1.1 (2026-12-22)

所有者随后同意实施版本规划和本地止血修复，未授权发布或真实交易。

- 本地 origin fetch/push 已改为不含凭证的 HTTPS 地址，未使用或测试旧 token；
  撤销/轮换仍须持有人完成。
- core 新增 `assertWorkflowCheckpointExecutable`，供 CLI 和工具层共用。
  `goal-executed` 且有广播模式或目标 hash 时返回 `WORKFLOW_GOAL_ALREADY_SUBMITTED`，
  即使切回 preview 也不能通过一次执行清除旧提交记录。只读跟进仍可用。
- 工具层 10 项、CLI 5 项回归先在旧实现上失败（8+5 项失败，2 项兼容用例已通过），
  加入 guard 后全部通过；core 增加 5 项边界测试。
- preview→首次 broadcast、funding→goal、只读查询均有离线测试；无真实资金操作。
- 这是已保存记录后的顺序防重放，不是完整幂等执行，也不是交易已确认的证明。
  并发、广播后保存前崩溃、提交后 RPC 超时和不带 checkpoint 的直接调用仍需处理。
- 下一阶段范围、受影响文件、验收命令、授权边界见[版本规划](./24-next-release-roadmap.md)。

后续实现验收：`pnpm typecheck`、`pnpm test`（456 项，0 失败/跳过）、`pnpm build`、
CLI help、更新后的离线探针均通过；完整 `validate:release -- --json` 四步均通过。
打包后 CLI 另以临时存储和不可用的本地 RPC 地址检查：返回 exit 1，JSON 顶层 code 为
`WORKFLOW_GOAL_ALREADY_SUBMITTED`，保留原 hash；没有签名或真实交易。
Markdown 链接检查（81 文件）和 whitespace 检查通过。


## 1.2.0 baseline follow-up

初始“未发现可重放评测集”的观察已由后续工作补足一部分：现有
[30 场景 L1 评测](./25-workflow-evaluation.md)实际调用共享工具，测得 24 pass / 6 unmet；
这不是 LLM 任务评测，也不关闭完整并发/崩溃恢复缺口。后续设计见
[Proposed ADR-0001](./adr/0001-workflow-execution-recovery.md)。
