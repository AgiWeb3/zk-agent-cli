# 本地付款执行协议：2.0.0 接线与兼容性

日期：2026-12-22。**开发目标，不是已发布版本或真实付款验收。**
所有者已批准 legacy 广播限制、自定义存储能力要求、native/token 共享提交边界，
以及 batch 7 的新请求 v2 执行绑定与 v1 兼容策略。
包版本仍保持 `1.1.0`；没有自动迁移旧数据。

## 已接通的范围

`agent-core/runWorkflow` 对 native/token **broadcast** 要求可信新请求来源与
`WorkflowExecutionStore`。工具 checkpoint runner、auto/pay/orchestrator、CLI
run/resume/auto/pay/顶层 pay 共用该边界；SDK/MCP 经相同工具实现调用。

- 广播入口先核对来源与提交状态，再进入钱包 readiness / 自动授权流程。无可信来源的 legacy、
  locked / submitting / submitted / unknown 请求提前拒绝；实际提交仍在锁内重读核验。
- 新请求在 checkpoint 保存前排他保留身份，保存原始目标、钱包地址和 chain ID。
  `workflow start`、`startWorkflowCheckpointTool`、新建 checkpoint 的 auto/pay 使用该流程。
- 待批准的钱包可以先保留请求。实际首次提交前，在 sync 之后绑定当前公开批准材料和
  已解析的有效 paymaster mode/address/token；把同一显式费用选择传给 provider。
- 批准引用是公开材料的 fingerprint，**不是签名验证或付款授权证明**。provider 原有
  权限、signer、policy 和链上检查没有被替代。不保存完整 wallet/session 或私钥。
- 排他锁覆盖重新读取、动作绑定、prepared、submitting、provider callback 与结果保存。
  必须先可靠保存 submitting，再进入可能提交的区域。
- callback 异常、无效 hash、结果保存失败均保留 unknown，或保留已刷盘的 submitting。
  **不根据错误码声称“肯定没接收”**；后续同一身份不能自动再调用提交 provider。
- journal 独立于可变 checkpoint。只读状态刷新、保存 checkpoint 失败或删除 checkpoint
  均不删除执行证据，也不能让同一身份再次成为新请求。

文件（相对于所选 storage root）：

```text
workflow-execution-requests/<id>.goal.json  # 加密、不可覆盖的新请求来源
workflow-executions/<id>.goal.json         # 加密、动作与提交状态
workflow-executions/<id>.goal.lock         # 排他锁，不按 TTL/PID 自动删除
```

状态：reserved → prepared → submitting → submitted / unknown。
reserved 只是保留身份；submitted 只是返回 hash，**不是 confirmed 或支付完成**。
锁未释放时，即使状态是 prepared，也不自动清锁继续。

## E2.1 未签名评估的额外边界（2026-12-25）

[内部EVM候选接线](./34-unsigned-evm-journal-adapter.md)复用上述v2记录与锁，
不注册新链/账户写支持。action可选`unsignedEvaluation`仅绑定unsigned交易摘要，
`approvalReference`固定为`unsigned-evaluation:not-authorization`；不是签名或审批证明。
`txHash`仍为空；已有v1/v2记录不回填或迁移，不了解新标记的旧reader拒绝该记录。

这类身份只允许保留来源后进入`prepared`，不能进入提交路径。广播前置检查、
store.execute和low-level submission都返回`WORKFLOW_UNSIGNED_EVALUATION_ONLY`；
移除标记后同一身份也因action不匹配而拒绝。recovery为`manual-review`、
reason `unsigned-evaluation-only`，不建议批准后继续该身份。显式receipt查询也不
把unsigned摘要当交易hash；记录损坏/未知/锁状态仍保持原保守边界。

## E2.7 显式v3 signed-hash协议（2026-12-25）

所有者已明确批准并实现，仅用于真正的新direct EVM EOA native/ERC20付款。
默认`createRequest`仍v2；独立`signedHashSubmissionVersion:1`协商
`createSignedHashRequest`和`executeWithSignedHash`，不改旧adapter默认能力。
同一store、命名空间、锁、来源及绑定；v1/v2不迁移、不回填、不换ID恢复未知付款。

状态仍是reserved → prepared → submitting → submitted/unknown。
只有v3允许`submitting + txHash`：受信内部adapter先校验签名交易与exact unsigned bytes、sender，
再await `context.persistSignedTransactionHash(localHash)`完成原子写入/flush，最后核链及单次广播。
写入失败绝不广播；已flush后超时/ack矛盾/终态保存失败保留原hash，不接纳RPC替换hash。
raw signed bytes不落盘。callback只在当前锁内有效，同hash幂等、异hash拒绝且不能晚写覆盖终态。

generic workflow/low-level execute不得提交v3；缺独立完整能力的adapter拒绝，不降级。
unsigned evaluation不能升级；旧v1/v2仍可能unknown无hash，不把本次改动当作历史记录修复。
现有CLI/SDK/MCP原ID只读恢复可识别v3，但不写记录、不解锁、不重签重发，not-found也不例外。
E2.8新增[显式公开workflow与宿主授权](./38-public-evm-payment-workflow.md)，普通CLI仅保留/预览；
宿主需注入signer、transport和逐笔授权。真实signer/钱包、签名、资金或部署仍未验收或授权。
具体API、故障矩阵及验证边界见
[E2.7 durable signed-hash protocol](./37-readonly-recovery-and-live-validation.md#e27-durable-signed-hash-protocol)。

## 有意改变的调用行为

| 路径 | 2.0.0 开发线行为 |
| --- | --- |
| 旧 v1 checkpoint，没有新请求来源 | 可读、可做未记录提交的 preview；拒绝 broadcast，不自动补 journal |
| v1 已记录 goal 广播/hash | 保留既有 replay guard；切回 preview 也不能抹掉证据 |
| 新 native/token checkpoint | 按新请求流程保留来源后，才可进行首次受保护广播 |
| 无 request ID 的 native/token workflow run/send convenience tool | 允许 preview；broadcast 拒绝，先 start 或使用 pay 创建请求 |
| 自定义 wallet/checkpoint callbacks，未传执行存储 | 不偷偷使用默认磁盘；允许只读/preview，广播明确拒绝 |
| native/token workflow 中隐式广播 funding | 明确拒绝；goal journal 不保护 funding，应另行检查并显式发起独立 funding 动作 |
| 显式 low-level send、DeFi、funding 命令 | 本批未接线；不能套用受保护 goal 的承诺 |

不要通过改 ID、删 checkpoint/锁、换 storage root 或新建 pay 来绕过旧请求的不确定状态。
不同合法付款应有不同身份，但“新身份”不是重试未知付款的恢复机制。

## 使用方式

新 native 请求可先 preview，保留返回的 request ID：

```bash
zk-agent pay --wallet main --to <address> --amount <amount>
zk-agent workflow show --request-id <returned-id>
# 只有确认这是允许执行的新请求后，才显式广播
zk-agent workflow resume --request-id <returned-id> --broadcast
```

Token 请求使用 `workflow start --intent send-token`，按其 `--help` 提供 token、decimals、
收款人与金额，再用原 request ID 跟进。不要把每次重试写成创建一个全新 pay。

`workflow show` 和 `getWorkflowCheckpointTool` 的 `execution` 提供 provenance、state、
locked、schemaVersion、绑定动作和已有 hash；没有来源的 legacy checkpoint 若也没有
journal，返回 null。未配置执行存储的自定义
context 不查询默认磁盘。`workflow status` 仍主要表示钱包/资金 readiness，不能把 ready
当成 journal 允许重发，也不代表交易 confirmed。

若 checkpoint 创建保存失败，可能留下保留身份，但没有 checkpoint。不要重建该身份；
可用 SDK context 的 `executionStore.inspect(requestId)` 查询残留证据。
没有清锁、重新授权旧请求或自动迁移命令；遇到 unknown/locked 应停止自动化并人工核对。

## 第四批：只读 receipt 查询与对账

```bash
zk-agent workflow reconcile --request-id <original-id>
```

这是显式只读查询入口，**已有可信 hash 时会访问原网络的 RPC**；本批实现与验收只使用
离线 stub，没有访问真实链。`workflow show` 和广播前置检查不会隐式发起 receipt 查询。
SDK/MCP 使用 `workflowReconcileTool`，默认输入 `{ requestId }`（第八批增加可选 `includeTransaction`）；SDK 也导出共享函数
`reconcileWorkflowExecution`。CLI 不接受替换 hash、network、broadcast 或 unlock 参数，
MCP schema 和共享运行时也拒绝额外字段。

来源只取独立执行记录中的 chain ID 与 tx hash，不从当前钱包、checkpoint 的 lastRun、
操作者提供的其他 hash 补造。即使 wallet/checkpoint 已删除、journal 为 unknown 或锁未释放，
也可以读取已有证据；记录、锁、来源和 checkpoint 均不被修改，观察结果只在响应中返回。
没有清锁、补 hash、修复 journal、写入 confirmed/failed 或重新开放提交的功能。
读取时也不初始化缺失的标准目录或密钥；原 key 丢失/损坏会明确报错，不生成替代 key。
此读取修正不改变加密格式或正常写入时的初始化机制，缺失 key 与目录的回归均先复现后修复。

| outcome | 本次观察含义；所有情况都不授予重新提交权限 |
| --- | --- |
| `no-evidence` | 没有独立执行证据，不查询 RPC；不能推断从未提交 |
| `untrusted-evidence` | 只有旧内部记录、缺少可信新请求来源，不查询 RPC |
| `no-hash` | 来源存在但没有保存 hash；无法自动匹配链上交易，不查询 RPC |
| `not-found` | 原 hash 的 receipt 返回 null；不区分待打包、节点落后或其他缺失原因 |
| `included-success` | receipt 成功，且同一高度的区块 hash、交易成员关系与 receipt 一致 |
| `included-reverted` | receipt 回滚，且上述区块检查一致；仍不自动重新支付 |
| `inconsistent` | 区块缺失、hash 改变或不再含该交易；停止推断成功，不清理原记录 |

默认钱包 provider 新增可选 `getTransactionReceipt` 能力，复用已安装 JSON-RPC provider。
它先核对实际 `eth_chainId`，再查询原 receipt，并按 receipt 的 block number 查区块进行
hash/交易成员关系检查。大整数 block number 返回十进制字符串，不通过 Number 舍入。
这是一次多次读取组成的快照，不是原子链状态或持续重组监测；底层传输行为没有被替换。

每个成功响应都固定包含 `resubmissionAllowed: false`、`finality: "not-assessed"`、
`paymentVerified: false`。**`ok: true` 只表示查询/观察成功，不表示付款成功。**
没有 L1 batch/finality、确认数阈值、ERC20 transfer log/实际余额结算或多 RPC 共识验收；
后一次观察可以与前一次不同。RPC 及自定义 adapter 仍是信任边界，receipt 不是密码学证明。

RPC/adapter 异常返回 `WORKFLOW_RECEIPT_QUERY_FAILED`，不能降级为 not-found；错误响应不
转发原始 provider 文本或凭证。网络不符为 `WORKFLOW_RECEIPT_CHAIN_MISMATCH`，无配置网络
为 `WORKFLOW_RECEIPT_CHAIN_UNSUPPORTED`，不合法数据为 `WORKFLOW_RECEIPT_INVALID`，
不一致本地证据为 `WORKFLOW_RECEIPT_EVIDENCE_INVALID`。provider 未实现可选能力且 hash
存在时返回 `WORKFLOW_RECEIPT_PROVIDER_REQUIRED`；没有 hash 时不要求 RPC 能力。
自定义存储仍需显式 execution store，没有默认磁盘 fallback。

已增加 core/provider/tool/CLI/SDK/registered MCP handler 离线测试；覆盖成功、回滚、null、
链/hash/区块错误、RPC 失败、观察变化、损坏记录、无 hash 与锁残留/孤儿记录。
测试比较所有本地文件 bytes、inode、mtime 和权限，并验证查询后原请求仍无法重发。
这些不构成真实 host/model 或真实链上对账证据；原 30 场景评测目录不做改动。
[第四批 v2 提交回归](./evidence/workflow-evaluation/2026-12-22-reconciliation-v2.json)仍为 30/30，
[保留 v1 判据的回归](./evidence/workflow-evaluation/2026-12-22-reconciliation-v1.json)仍为 29/30（P05）。
这两份报告不包含新 receipt 场景，也不能替代其专门测试；第三批文件保留为历史证据。

第四批最终本地验证：Node `24.14.1` / pnpm `10.30.3`，扩展定向 116 项与全量 630 项
测试通过，零失败/取消/跳过；typecheck、build、顶层/reconcile help、打包验收四步均通过。
打包验收还检查了已安装 SDK/core 导出、工具注册及无证据时的 CLI 查询，不代表真实 RPC、
finality、资产结算或真实 host/model 已获验收。

## 第五批：只做结算语义的离线契约

[结算证据契约](./27-settlement-evidence-contract.md)提供测试专用模型和反例，区分 inclusion、
原动作/envelope 匹配、资产证据与 finality；不改变上述生产 API、journal 状态或重发屏障。
默认 EraVM native-AA / sed-lite 不能按 EOA 猜测；精确 token event 也不是净到账证明。
finalized marker 未配 chain policy，实验模型从不返回已验证 finality 或 paymentVerified=true。
源码仅位于 core tests/fixtures，不在构建/SDK/MCP 导出中；离线通过不等于新增网络支持。

## 第六批：sed-lite 执行证据仍是候选适配

[sed-lite 执行适配与绑定提案](./28-sed-lite-execution-binding.md)验证了实际安装 SDK 的
无密钥/无签名/无 RPC population，并用人工 struct 检查 sender/type/value/reserved。
没有把缺失 reserved 补零，也没有将 AA 改标 EOA。候选适配只在 provider tests/fixtures，
不在生产 receipt reader / SDK/MCP 验证导出中。batch 7 已获批并实现以下最小持久绑定；
它没有把本实验适配器接入生产结算。
旧记录没有被回填、迁移或解除防重发；receipt 查询的公开语义不变。

## 第七批：仅新请求的 v2 不可变执行绑定

新分配身份的来源文件 envelope `version=2`，里面的 request 仍是原始请求、钱包、链与目标；
这里的 version 指解密后的业务记录，不是外层密文封装；加密机制/密钥格式未改。
使用 `workflow show` 的 execution.schemaVersion 或 adapter.inspect 观察版本，不从密文字段推断。
保留身份时不伪造尚未批准的账户绑定。实际提交前、sync 之后，在现有排他锁内将如下四字段
与公开 approvalReference、goal、有效费用一起写入 `version=2` journal 的 action：

```json
{
  "execution": {
    "accountKind": "smart-account",
    "profile": "sed-lite",
    "executionAddress": "0x1111111111111111111111111111111111111111",
    "encoding": "eravm-native-direct-v1"
  }
}
```

这是公开执行声明的不可变快照，不是可信部署代码、审批授权或付款验证结果：

- accountKind/profile 来自实际提交钱包；未声明 profile 为显式 null，不猜 sed-lite。
- executionAddress 与默认 provider 共用 `resolveWalletExecutionAddress`：优先审批 payload 的
  account.address，否则 walletAddress；必须与 readiness inspection 的 sender、账户种类和链声明一致。
  v2 可以绑定不同于钱包展示地址的 sender，但不使用 owner 或当前钱包回填旧记录。
- 默认 provider 的纯同步 `describePaymentExecution({wallet,target,intent})` 声明编码，
  不查 RPC、不签名。smart-account 的普通 native/token 路径为 eravm-native-direct-v1；
  token 目标为账户自身、含 calldata 的既有手工 self-call 路径另记
  eravm-native-self-call-v1。native 空 calldata 的 self target 不冒充该手工路径。
  EOA 为 eoa-direct-v1；不支持的 session-key 声明 unspecified，不新增写入能力。
- 自定义 provider 没有 descriptor 时 encoding=unspecified，不能按默认 native-direct 解释。
  存在 descriptor 却返回空/矛盾结果时拒绝，不静默降级。自定义的其他有界 encoding 只保存，
  不启用解释；profile 名称本身也不证明该部署属于此 profile。
- profile 必须显式为 null 或最长 64 字符的 `[A-Za-z0-9][A-Za-z0-9_-]*` 标识；
  encoding 是最长 96 字符的 `[A-Za-z0-9][A-Za-z0-9_.:-]*` 标识。EOA 的 profile 为 null，
  已知 EOA/native-AA encoding 必须与 accountKind 一致；未知编码只存储、不解释。
- 四字段首次 prepared 后均不可改；缺字段、错误形状、额外持久字段或 revision 不匹配均拒绝。
  外部输入只选公开字段，磁盘已有异常字段不被静默删除重写。提交 wallet/goal 在 await 前快照，
  避免等待锁/写盘期间调用者变更输入。prepared/submitting 可靠持久化顺序与旧屏障不变。

### 兼容矩阵

| 记录 / 调用方 | 行为 |
| --- | --- |
| 可信 v1 来源，reserved 或 prepared | 保留既有首次广播行为；journal 仍是 v1，不增加 execution；保留原 walletAddress sender guard |
| v1 checkpoint，没有可信来源 | 仍不能 broadcast；不因为新 schema 补造来源 |
| v1/v2 submitting、submitted、unknown 或 locked | 仍拒绝自动提交；不清锁、不换身份重试 |
| v2 来源及 v2 journal | journal 必须含合法 execution；不能缺失后退回 v1 |
| v1/v2 来源与 journal 混配、未知 revision | 明确错误，保留原文件，不迁移、不广播 |
| 旧 v1 local writer 遇到 v2 文件 | 原 v1 读取器的 version 检查会拒绝；不宣称旧二进制可继续 v2 |

`inspect` 返回原来源/journal 的 schemaVersion（包括 reserved），没有绑定仍没有绑定。
v1/v2 的 reconcile 均仅查询原链/原 hash 的 receipt 快照，保留全部文件与执行状态，
paymentVerified=false、finality=not-assessed、resubmissionAllowed=false。
禁止混合版本自动写入；此兼容策略不是跨版本协调器或自动升级机制。

[本批机器证据](./evidence/execution-binding/2026-12-22-local.json)保留 112 项定向结果、
准确命令和源码摘要；其中包含既有回归，新增测试共 83 项。实验与测试不属于 src tsconfig，
本批另对三个新测试文件及受影响 CLI 执行测试显式运行 strict noEmit 类型检查；CLI 测试
沿用 .ts import，检查命令带 --allowImportingTsExtensions。共享 .mjs fixture 仅补公开
wallet/goal 的 JSDoc 类型，不改运行行为。工作区 938 项测试、typecheck/build/help 与完整发布门禁四步全部通过；安装包 SDK smoke
额外核对绑定在 mock callback 前随 submitting 落盘。完整状态见 PROJECT_STATE 的 batch 7。
未运行真实链、签名/资金、部署 profile 验证或模型任务；本批不是发布验收或已确认付款。


## 第八批：可选的原交易信封观察

```bash
zk-agent workflow reconcile --request-id <original-id> --include-transaction
```

SDK/MCP 为 `{ requestId, includeTransaction: true }`；共享 SDK 函数同名字段。
省略或传 false 时，原 receipt-only 输出与 RPC 调用不变。不要为了查看信封重新广播。
新能力同样只使用可信 journal 中的原 chain/hash，锁定或 wallet/checkpoint 已删除仍可查，
不迁移 v1/v2、不加载钱包、不写入任何状态或观察历史；没有 hash 时不发任何 RPC。

显式选项要求 provider 同时支持 receipt 查询及可选的
`getTransaction(query): Promise<TransactionObservation>`；缺失能力会在 RPC 前明确拒绝，
不换 provider/storage、不退回 receipt-only 冒充已采集。默认实现额外只调用
`eth_chainId` 与 `eth_getTransactionByHash`，无 trace、签名、等待循环或补造 struct。
本批仅以注入 RPC stub 验证，没有访问真实链；操作者使用该选项时会读取原网络 RPC。

响应新增 `transactionObservation: { chainId, txHash, transaction }`：

- transaction 为 null 表示本次未观察到交易，不证明未提交/可重试。
- 非空信封白名单：txHash、from、to、value、input、type、blockNumber、blockHash。
  value/type/blockNumber 使用精确十进制字符串，input 为原 RPC 字节；type 未报告为 null，
  pending 的 blockNumber/blockHash 都为 null，合约创建的 to 为 null。
- 错 chain/hash、缺失必要字段、畸形数量/地址/字节或不成对的 block 身份明确报错，
  不转成 transaction=null。额外 RPC/自定义 provider 字段不进入响应，错误不回显 URL/凭证。
- 同时存在 receipt 与信封但 block 身份不同（含 pending/已收录冲突），outcome 为 inconsistent。
  transaction 缺失时 outcome 仍描述 receipt，不能把 included-success 读成信封匹配或付款验证。
- from/to/value/input 是 RPC 信封，不是 sed-lite 实际内部调用、可信 reserved tuple、
  部署身份、审批签名、token logs、净资产变化或 finality。字段可见不等于与原目标已验证匹配。
  paymentVerified=false、finality=not-assessed、resubmissionAllowed=false 保持不变。

新增错误族：WORKFLOW_TRANSACTION_PROVIDER_REQUIRED、CHAIN_UNSUPPORTED、CHAIN_MISMATCH、
INVALID、QUERY_FAILED（后四者同样带 WORKFLOW_TRANSACTION_ 前缀）。
JSON-RPC 语义核对来源为官方 [Ethereum JSON-RPC](https://ethereum.org/developers/docs/apis/json-rpc/#eth_gettransactionbyhash)
与 [ZKsync Ethereum JSON-RPC](https://docs.zksync.io/zksync-protocol/api/ethereum-rpc)。
通用字段文档不证明某目标网络、已部署账户或 AA 执行语义已获验收。

## 统一的付款恢复指引（未发布）

```bash
# 默认仅检查原 journal；没有钱包或 checkpoint 也能运行
zk-agent workflow recovery-plan --request-id <original-id>
# 获得 RPC 读取授权后才执行
zk-agent workflow recovery-plan --request-id <original-id> --query-receipt
# 同时观察原 RPC envelope，不验证内部 AA 调用
zk-agent workflow recovery-plan --request-id <original-id> --query-receipt --include-transaction
```

共享 core/SDK 函数：`planWorkflowRecovery(input, dependencies)`；SDK/MCP 工具：
`workflowRecoveryPlanTool`。输入为 `requestId`、可选 boolean `queryReceipt`、
`includeTransaction`、`includePaymentEvidence`。后两项为 true 均须明确
`queryReceipt:true`；完整证据包含 envelope，不接受与 `includeTransaction:false` 混用。
完整证据入口为 `--query-receipt --include-payment-evidence`，通过同一原ID恢复函数与
可选 provider `getTransactionEvidence` 采集。新增 `paymentEvidence` 仍不证明授权、
资产、付款最终性或重发许可；未显式请求不增加结果字段。
[真实链准备指引](./37-readonly-recovery-and-live-validation.md)说明显式只读源、凭证边界与启动门槛。
未知字段、替换 hash/chain、broadcast/unlock 与非法 ID 在读取存储前拒绝。
既有 reconcile 输出与默认行为不变。

| 本地记录或查询结果 | `status` | `nextActions` |
| --- | --- | --- |
| 无原记录 / 无可信来源 | `no-evidence` / `untrusted-evidence` | 人工恢复原证据，不创建替代 ID |
| E2.1 unsignedEvaluation记录 | `manual-review` | `unsigned-evaluation-only`，不可原地升级/签名/提交 |
| 未锁定 reserved/prepared，无 hash | `awaiting-authorization` | 人工检查原请求；不是首发授权 |
| 残留锁或 submitting/submitted/unknown，无 hash | `manual-review` | 人工调查，不清锁或重发 |
| 有可信原 hash，尚未查询 | `receipt-check-available` | 原 ID 的 `workflowRecoveryPlanTool` + `queryReceipt: true` |
| receipt 未找到 | `receipt-not-found` | 人工等待后决定是否再次只读查询，不自动轮询 |
| included success / reverted / 不一致 | `included-success` / `included-reverted` / `inconsistent` | 人工检查；success 仍需独立结算证据 |

工具型 next action 携带 `toolName`、`arguments`、`effect: "rpc-read"`、
`readOnly: true`、`requiresApproval: true`、`automaticRetry: false`；人工型携带
`reason`，不得当作可执行工具。输出是建议，不是 RPC、签名或广播授权。
所有结果固定 `resubmissionAllowed: false`、`paymentVerified: false`、
`finality: "not-assessed"`；规划器只检查一个原 journal 快照，复用既有对账器查询。
错误码：`WORKFLOW_RECOVERY_INPUT_INVALID`、`WORKFLOW_RECOVERY_EVIDENCE_INVALID`；
存储能力/版本与可选 RPC 能力错误沿用既有契约，无默认存储或 provider 回退。

本地验收覆盖 native/token 孤儿 unknown 记录、typed action 跟进、CLI/SDK/MCP 一致性、
真实 stdio 传输和安装包入口；RPC 数据仍为注入回调，不是链上或真实模型任务证据。

## SDK 与自定义 adapter

公开运行时导出 `createLocalWorkflowExecutionStore`；adapter 的 TypeScript 接口
`WorkflowExecutionStore` / `WorkflowExecutionInspection` 定义在源码中。本批没有新增
独立的已安装包 `.d.ts` 分发验收，不把源码类型导出冒充该能力。默认 context 在未覆盖 wallet/checkpoint 持久化时选择本地
实现；手工构造 context 或提供这些 callbacks 时，必须显式提供执行存储。

```ts
import { createZkAgentToolContext, createLocalWorkflowExecutionStore } from 'zk-agent-cli';

// 仅适用于 callbacks 仍操作同一本机存储的情况，不是数据库/分布式 adapter。
const context = createZkAgentToolContext({
  executionStore: createLocalWorkflowExecutionStore()
});
const evidence = await context.executionStore?.inspect('original-request-id');
```

接口见 `packages/agent-core/src/workflow-execution.ts`：
`createRequest`、`assertRequest`、`inspect`、`execute`。
更新后的 CLI/tools 分配新请求前要求 adapter 明确声明 `requestSchemaVersion: 2`；
它承诺 createRequest 只分配 v2，并在 inspect 中显式返回原记录 schemaVersion。
声明 v2 却省略 revision，或向 local store 传入剥掉 execution 的 action，都会拒绝。
旧 adapter 没有声明时，仅可继续已有 v1（inspect 缺 revision 仅在该兼容分支视为 v1）；
不能通过新入口静默创建旧格式，也不能访问默认存储兜底。自定义 adapter 仍必须自己实现
相同的 durable/互斥/版本/不可变性契约，属性声明不是正确性证明。
这不是一个 `supportsSafety: true` 标记。实现者必须保证排他分配、跨进程互斥、锁内重读、
不可变绑定、提交前可靠持久化与不可逆的未知结果屏障。接口存在性检查不能证明第三方
adapter 正确；本批没有提供或验收数据库 adapter。

## 持久化与支持边界

同目录 `0600` 临时文件，完整 write + file fsync 后发布；初建用不覆盖的 hard-link，
更新用 rename，并 flush 所需目录。任何失败向上传播，不降级普通覆盖或内存锁。
密钥初始化竞争已在第二批修复；已有密钥和加密格式不变。
**其他 legacy JSON 写入仍不是全部 crash-safe。**

仅验证本机 macOS / Node `24.14.1`。未验证 Windows、NFS/共享盘、硬件断电、恶意本地
进程或多个存储根。同一钱包的不同请求没有新增 nonce 协调。旧版本、直接 send 或
自定义脚本若不遵守协议，不能声称升级一个进程就保护了整个钱包。禁止混合版本自动写入。
本协议不是跨文件/RPC/链上事务，也不是 exactly-once 保证。

## 第三批验证与历史证据

```bash
pnpm --filter @zk-agent/agent-core test
pnpm --filter @zk-agent/agent-tools test
pnpm --filter zk-agent-cli test
pnpm --silent eval:workflow --json
```

- 保留[第一批 24/30](./evidence/workflow-evaluation/2026-12-22-baseline.json)和
  [第二批 27/30](./evidence/workflow-evaluation/2026-12-22-input-validation.json)历史报告。
- 本批产品 wrapper 的双进程竞争，以及 prepared、submitting、mock 接收后、submitted
  已保存但 checkpoint 未保存处的四个 SIGKILL/新进程测试，独立于存储模块测试。
- 新请求/legacy/custom 分界、native/token、批准/费用变化、保存故障与 SDK/registered MCP
  handler/CLI 路径均有测试。没有真实 MCP host/model、RPC 接收或链上扣款证据。
- [第三批 v2 报告](./evidence/workflow-evaluation/2026-12-22-protected-v2.json)：30/30；
  [同实现 v1 报告](./evidence/workflow-evaluation/2026-12-22-protected-v1.json)：29/30，严格退出 1。
- 原 catalog v1 完整保留；原 R03–R05 判据不变。v1 的 P05 错误码期望与保守 unknown
  契约不一致，仍如实报告未达标。catalog v2 只版本化这一项，并增加同请求再次调用验证，
  仍要求 provider 仅调用一次、mock 接收零次。详见[评测说明](./25-workflow-evaluation.md)。

最终本地验证：Node `24.14.1` / pnpm `10.30.3`，定向 56 项、工作区全量 587 项测试
零失败/取消/跳过；typecheck、build、CLI help 与 `validate:release` 四步全部通过。
v2 连续两次完整运行的状态和观测一致；v1 判据与两份历史报告逐项一致。
第三批当时完成的是提交边界；第四批新增只读 receipt 快照，见上节。
完整 2.0.0 的最终确认、结算验证与真实 agent 任务验收仍未完成。

无新生产依赖、版本递增、自动迁移、真实签名/资金、模型预算、提交、推送或发布。
