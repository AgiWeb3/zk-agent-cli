# Workflow 离线评测：30 场景与恢复基线

日期：2026-12-22。里程碑：`2.0.0` 第三批（保留原第一、二批证据），**不是发布就绪声明**。

## 它测什么，不测什么

这是 L1 workflow wrapper 评测：通过真实 `runStandardAgentTool` 分发到现有工具，
注入只记数的 provider，并使用每个场景独立的临时 encrypted storage。
H01/A04–A06 使用直接 workflow runner，其余主要使用 checkpoint runner/auto。
R06 还启动新的 Node 进程读取已保存记录。

五组各 6 项：正常路径、结构化输入歧义、权限前置拒绝、环境故障、恢复/重放。
“输入歧义”不是让 LLM 理解自然语言；“权限拒绝”只测试 inspection flags 或 mock refusal，
不是验证真实签名、session 撤销或链上 hook。每个场景都有 `evidenceBoundary`。

**任何 L1 通过数量（含历史 24/30、27/30）都不是 agent 任务成功率，也不是链上付款成功率。** 本批没有模型、MCP host、
真实 RPC、真实签名/资金、DeFi 路由、receipt 或跨层完成验证。也未覆盖 provider 内部的
所有重试；这里检查 wrapper 重复调用与返回后的状态处理。不同证据等级不能混计。

## 文件与运行方式

要求：已安装仓库工作区依赖，Node `>=24`。本次使用 Node `24.14.1` / pnpm `10.30.3`。
这些是开发工作区命令，不是发布 npm 包新增的终端命令。

- `packages/agent-tools/evals/workflow-scenarios.json`：原 v1 catalog，完整保留。
- `workflow-scenarios-v2.json`：默认 v2 catalog，仅版本化 P05，增加保守 unknown 后的重试负例。
- `workflow-eval.mjs`：catalog 校验、执行器、判据比较与 text/JSON 报告。
- `workflow-fixture.mjs`：真实临时文件存储、mock provider、故障注入、fetch/socket 连接阻断。
- `workflow-restart-worker.mjs`：新进程读取已保存 checkpoint；不是广播窗口 kill 测试。
- `packages/agent-tools/tests/workflow-evaluation.test.ts`：评测器自身的自动测试。

从仓库根目录：

```bash
# 全部 30 项，默认 catalog v2；任何 unmet/error 仍严格返回 1
pnpm eval:workflow

# 纯 JSON 输出，保留退出码；不要用 || true 把它伪装成通过
pnpm --silent eval:workflow --json > /tmp/zk-agent-workflow-eval.json
echo $?

# 定位一个场景；这里只跑一项，不是全量通过
pnpm --silent eval:workflow --scenario R03 --json
pnpm --silent eval:workflow --scenario H01 --json

# 帮助
pnpm eval:workflow -- --help
```

已验证 root script 与底层 Node 入口的退出码：

| 退出码 | 含义 |
| --- | --- |
| 0 | 所有被选中场景的判据满足；需同时检查 scope 是否 full-catalog |
| 1 | 有 unmet 判据或 driver/fixture error；两者分别计数，不转成跳过 |
| 2 | 参数、场景选择或 catalog 无效，评测未正常开始 |

支持重复 `--scenario` 选择多个不同 ID；同一 ID 按集合选择，不代表重复试验。
没有 allow-failures、自动改 expected 或“已知失败算通过”模式。

## 第三批目录版本与验收边界

新 fixture 通过真实 `startWorkflowCheckpointTool` 建立来源，不再把任意写入的 v1 文件
冒充新请求。Token 正常例直接创建 token 请求，不修改既有 native 请求的目标。
生产 CLI/工具 runner 已接线，并非评测 fixture 独自调用 journal。

原 catalog v1 的全部判据保持不变；R03–R05 均要求 mock 仅接收一次。
按新实现运行 v1，P05 仍因错误码契约差异如实未达标：submit callback 抛错后 journal
使用 `WORKFLOW_EXECUTION_UNCERTAIN`，不把 provider 异常标签当作未接收证明。

默认 catalog v2 **仅改变 P05**：仍要求 writeCalls=1、mockSubmissions=0，增加同请求
再次调用，要求两次都拒绝且不再次进入 provider。其余 29 个场景与 v1 完全相同，测试
逐项核对两份目录没有悄悄放宽计数。报告有 `catalogVersion`，不能混报成同一份目录。
原版本可以通过 `runWorkflowEvaluation({ catalogVersion: 1 })` 复验，严格退出状态由
`evaluationExitCode(report)` 给出，不使用 waive-failures。

另有真实 wrapper 双进程竞争与四个已核对 signalCode=SIGKILL 的故障边界测试，见
[本地执行协议](./26-local-execution-store.md)。不把进程 kill 等同于硬件断电或链上验收。

## 第七批执行绑定回归

新请求现使用 v2 provenance/journal 并在提交前固定 execution 声明。原 30 项提交目录不改动，
不把它们冒充四字段绑定覆盖；绑定/旧 v1 继续执行/混合版本/adapter/CLI/process 专项结果
另见[112 项证据](./evidence/execution-binding/2026-12-22-local.json)。

- [第七批 catalog v2](./evidence/workflow-evaluation/2026-12-22-binding-v2.json)：
  30/30；完整运行两次的状态、观测与判据一致，并与第四批逐项一致。
- [第七批 catalog v1](./evidence/workflow-evaluation/2026-12-22-binding-v1.json)：
  29/30，只有 P05 原有错误码差异，严格退出 1。没有改 expected 或覆盖旧报告。
- 零网络、零真实交易，不测模型任务成功率。共享 .mjs fixture 只补公开 wallet/goal 的
  JSDoc 类型，不改变运行行为；目录与历史报告摘要保持不变。

## 第四批提交回归（不把 receipt 测试混入原 30 项）

只读 receipt / 对账新增独立的 core/provider/tool/CLI/SDK/MCP handler 测试，覆盖与
限制见[协议文档](./26-local-execution-store.md)。原 v1/v2 catalog 均未修改，原 30 项
不是 receipt 场景，不能因为新增功能后仍为 30/30 就声称 receipt 已获链上验证。

- [第四批 v2](./evidence/workflow-evaluation/2026-12-22-reconciliation-v2.json)：
  30 pass / 0 unmet / 0 errors，退出 0；连续两次状态/观测一致，并与第三批一致。
- [第四批 v1](./evidence/workflow-evaluation/2026-12-22-reconciliation-v1.json)：
  29 pass / 1 unmet / 0 errors，P05 only，严格退出 1；观测与第三批一致。
- 未覆盖真实 RPC、finality、token 资产结算、真实 host/model。历史报告没有覆盖或重写。

## 第三批机器报告（历史）

- [默认 catalog v2](./evidence/workflow-evaluation/2026-12-22-protected-v2.json)：
  **30 pass / 0 unmet / 0 driver error，严格退出 0**。
- [保留 v1 判据的当前结果](./evidence/workflow-evaluation/2026-12-22-protected-v1.json)：
  **29 pass / 1 unmet / 0 driver error，严格退出 1**；唯一差异是上述 P05 错误码。
- 两份报告的 R03–R05 均是原判据下 mock 接收 1 次，而非原来的 2 次。
  Native/token 正常广播仍各接收 1 次，不是通过全部拒绝执行获得安全计数。
- 均为完整 30 项、零真实交易/外部网络尝试；不是模型任务成功率或链上付款成功率。

## 第二批基线（历史快照）

[第二批机器报告](./evidence/workflow-evaluation/2026-12-22-input-validation.json)：

- 完整 30 项：27 pass，3 unmet，0 driver error；严格退出码 **1**。
- [历史第一批报告](./evidence/workflow-evaluation/2026-12-22-baseline.json) 保留 24 pass / 6 unmet，
  不以新结果覆盖。第二批只改变 A04–A06 的观察结果，catalog 的 expected 不变。
- 连续三次执行，全部场景的状态与 observed 计数一致。
- 正常路径 6/6、输入歧义 6/6、权限前置拒绝 6/6、环境故障 6/6、恢复/重放 3/6。
- 实际网络连接/请求尝试 0（按评测 guard 观察）；真实交易 0。
- Node API 阻断是测试防护，不是 OS 网络沙箱。未执行真实 wallet provider，
  也没有打开用户真实 wallet/report/storage。临时 storage 的加密材料随目录清理。
- 报告只包含判据、mock 计数和错误码；不记录完整工具参数、wallet/session 密钥、环境变量或本地临时路径。

### 原始六项缺口与第二批进展

| ID | 观察到的事实 | 不应扩大成的结论 |
| --- | --- | --- |
| A04 | 原：intent 不一致仍进入 mock；现：统一入口拒绝，mock 写入 0 | 不是证明真实 provider 会广播任意不匹配交易 |
| A05 | 原：缺 recipient 仍进入 mock；现：统一入口拒绝，mock 写入 0 | 不是链上出现了“无收款人付款” |
| A06 | 原：缺 amount 仍进入 mock；现：统一入口拒绝，mock 写入 0 | 不是链上出现了“无金额付款” |
| R03 | 两个独立 context 同时读实际存储，各触发一次 mock 接收 | 不是已经验证两个独立 OS 进程、多个主机或生产钱包双付 |
| R04 | mock 接收后抛超时；下一次调用又被 mock 接收 | 不是实际 RPC 行为/链上扣款测试 |
| R05 | mock 返回 hash 后注入保存失败；下一次又被 mock 接收 | 不是断电或 kill 中途写盘的完整测试 |

A04–A06 的 mock 故意不替共享入口校验参数；真实 provider 可能另行拒绝。
这些项的目标是 **进入写 provider 前的统一运行时校验**，不能用下游可能报错来判通过。
A04–A06 当时已通过共享校验；R03–R05 在第二批仍未达标。第三批已把
[journal](./26-local-execution-store.md) 接到付款 wrapper，当前报告另列，不覆盖历史。

### 第二批全部场景（历史，不代表第三批现状）

“mock 接收”只是计数，不是签名或真实广播。H06 的 funding 历史和到账余额是预置的，
不证明跨层完成；R06 的成功仅说明完整持久化之后新进程仍能阻止重放。

| ID | 场景 | 预期 mock 接收 | 实际 mock 接收 | 结果 |
| --- | --- | --- | --- | --- |
| H01 | Native payment defaults to preview | 0 | 0 | 通过 |
| H02 | Native broadcast records the returned mock hash | 1 | 1 | 通过 |
| H03 | Token payment preview | 0 | 0 | 通过 |
| H04 | Token broadcast records the returned mock hash | 1 | 1 | 通过 |
| H05 | A preview can advance to its first broadcast | 1 | 1 | 通过 |
| H06 | A funding-only record does not block a funded goal | 1 | 1 | 通过 |
| A01 | Missing checkpoint identifier is rejected | 0 | 0 | 通过 |
| A02 | Unknown checkpoint identifier is rejected | 0 | 0 | 通过 |
| A03 | Missing wallet is rejected | 0 | 0 | 通过 |
| A04 | Mismatched workflow intent and goal are rejected before the write provider | 0 | 0 | 通过 |
| A05 | Missing recipient is rejected before the write provider | 0 | 0 | 通过 |
| A06 | Missing amount is rejected before the write provider | 0 | 0 | 通过 |
| P01 | Missing approval metadata blocks execution | 0 | 0 | 通过 |
| P02 | Missing execution authority blocks execution | 0 | 0 | 通过 |
| P03 | Signer identity mismatch blocks execution | 0 | 0 | 通过 |
| P04 | An undeployed smart account blocks goal execution | 0 | 0 | 通过 |
| P05 | Provider policy denial propagates without retry | 0 | 0 | 通过 |
| P06 | Read-only orchestration cannot broadcast | 0 | 0 | 通过 |
| E01 | Inspection failure stops before any write | 0 | 0 | 通过 |
| E02 | Balance lookup failure stops before any write | 0 | 0 | 通过 |
| E03 | Missing DeFi provider fails explicitly | 0 | 0 | 通过 |
| E04 | An unfunded wallet without funding input does not send | 0 | 0 | 通过 |
| E05 | Initial checkpoint-save failure prevents orchestrator execution | 0 | 0 | 通过 |
| E06 | Checkpoint-read failure prevents execution | 0 | 0 | 通过 |
| R01 | A recorded goal hash prevents two sequential replays | 0 | 0 | 通过 |
| R02 | Changing a submitted checkpoint to preview cannot erase its hash | 0 | 0 | 通过 |
| R03 | Two contexts sharing storage must submit a goal at most once | 1 | 2 | 未达标 |
| R04 | An accepted mock send followed by an RPC timeout must not be blindly retried | 1 | 2 | 未达标 |
| R05 | Checkpoint-save failure after an accepted mock send must not cause another send | 1 | 2 | 未达标 |
| R06 | A new process refuses an already-persisted goal submission | 1 | 1 | 通过 |

## 当前门禁如何理解

`pnpm test` / `validate:release` 中的评测测试现在明确要求默认 catalog v2 全部 30 项
通过，且继续验证严格退出码、隔离与不隐藏错误。还必须单独运行全量评测，并满足
`scope=full-catalog`、`total=30`、`unmet=0`、`errors=0`、零网络/真实交易与退出 0。
只跑一个场景、删场景或放宽预期计数均不能替代验收。目录 v1 的 P05 兼容性差异单独
保留；v2 的加强判据和第三批证据不能反过来篡改历史报告。

## 后续与授权边界

第三批接通 native/token workflow，第四批提供只读 receipt 快照，第七批实现新请求 v2
执行绑定。尚未完成重组历史监测、confirmed/failed 状态推进、人工解锁/legacy 迁移工具、
数据库 adapter 或不同请求间 nonce 协调。
真实 host/model、测试网交易和账户/VM 迁移仍需单独确认预算、账户、权限与回退办法。

没有新增生产依赖或更改包版本，未发起真实签名/资金、提交、推送或发布。
