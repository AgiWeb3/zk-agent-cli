# 付款结算证据契约：离线模型，不是已上线的确认功能

日期：2026-12-22。对应 2.0.0 开发目标 batch 5；包版本仍是 `1.1.0`。

## 本批交付与非目标

本批交付是**可执行的设计契约与离线反例**。不是新 CLI/tool 命令，也没有给当前
`workflow reconcile` 增加付款确认能力。生产返回仍固定为：

```json
{ "finality": "not-assessed", "paymentVerified": false, "resubmissionAllowed": false }
```

模型只在 `packages/agent-core/tests/fixtures/workflow-settlement-model.ts` 中实现，
不在 `src`、barrel、SDK/MCP exports 或构建输出中；测试从
`packages/agent-core/tests/workflow-settlement-contract.test.ts` 执行。模型没有 wallet、
provider 或 journal 的运行时依赖，不读写文件、不联网、不签名、不广播。
它不是自定义 provider 可用的结算 API。类型/字段只是实验内部契约，不是公共兼容承诺。

[本次机器可读结果](./evidence/settlement-contract/2026-12-22-offline.json)记录命令、
测试名、计数与模型/测试文件摘要。原 30 场景评测及历史报告不变，也不能用本批测试数
扩大它们的分母。以下证据全部来自 fixture，不是模型任务、真实合约执行或链上成功率。

## 一、必须分开的四层

| 维度 | 模型能描述的证据 | 不能推出的结论 |
| --- | --- | --- |
| inclusion | 原 chain/hash 的单次 receipt、block identity、provider 声明 canonical | 最终确认、原动作正确、资产到账 |
| action | 明确声明为 direct EOA 的 fixture 中，from/to/value/calldata 与原 action 精确匹配 | 账户授权有效、AA 内部调用成功、净到账 |
| asset | native 调用证据；完整日志声明中的单个精确 ERC20 Transfer 形状事件 | 任意 token 可信、余额净变化、没有转出/手续费/rebase、最终结算 |
| finality | finalized marker 的高度/区块关系，或发现冲突 | L1 最终确认、batch 归属/执行证明、跨层完成 |

`approvalReference` 仍只是公开审批材料的 fingerprint，不是授权或签名验证。
`matched-envelope` 也不是 session/policy/paymaster 合规验证。

### inclusion 与身份

- 必须从原 request/action/hash 开始；不从当前 wallet、checkpoint、用户覆盖参数补证。
- 原 request/action 的 ID、钱包名/地址、chain、目标、资产、金额和 decimals 必须一致；
  显式请求的费用字段不可冲突，允许原来未指定的有效费用选择在审批后补齐。
- receipt、transaction 和 logs 必须对应相同原 hash / 区块号 / 区块 hash。
- blockNumber / value / amount 使用十进制字符串与 BigInt；不通过 `Number` 比较金额或高度。
  数值字段有界，金额必须适配 uint256，不能舍入。goal 的空白/小数语法沿用现有校验。
- 缺 receipt 不等于没提交；revert 不等于可重发；canonical=false 不继续评估动作或资产。
  malformed/身份混杂抛出稳定实验错误，不降级成 not-found，也不回显输入文本。
- 只验证当前评估分支实际使用的证据；缺证据时提前返回，不代表其余未使用字段已获校验。
- 每次评估独立：没有 durable observation history、reorg 检测器、跨 RPC 共识或缓存承诺。
  两次观察不同只说明快照不同；不能据此自动决定撤销/补发/落盘状态。

### action 与账户路径

当前 provider 的 native send 构造 `to=recipient, data=0x, value=amount`；
token send 构造 `to=token, value=0, data=transfer(recipient,amount)`。
这些来自现有 `provider-zksync-wallet/src/provider.ts`，**不是通用 AA 行为推断**。

当前 journal 没有绑定 `accountKind`、profile、真实 execution address 或执行编码版本。
因此模型的 `accountPath=eoa-direct` 仅由 fixture 显式给出，不能从地址长相、tx.to、
receipt success 或交易类型猜测。缺失、unknown 和 `eravm-native-aa` 都返回
`unsupported-account-path`，即使 envelope 看起来完全匹配。默认 `sed-lite` 没有因此获验收；
也没有增加 EOA 支持矩阵或把 EOA 模型接到 production。

token calldata 必须恰为当前 provider 构造的两个 ABI word：selector、地址 padding、
整数金额、长度均一致。截断、尾随字节、非规范地址 padding、错误金额都不能匹配。
这只模拟当前直接 transfer；router、batch、4337/UserOperation、系统调用、其他 VM
和 AA 执行适配不在本模型中。

本轮还直接复核了默认 AA 的本地执行源码，没有执行或部署合约：

- provider 的 `resolveExecutionAddress` 优先取 session account address，而 journal 当前绑定
  walletAddress；必须显式核实两者对应关系，不能总是假定它们相同。
- 已安装 SDK `SmartAccount.populateTransaction` 填 from，transaction builder 使用
  EIP712 transaction type；这不是把普通 EOA envelope 加一个“智能账户”标签。
- `account-profiles/contracts/sed-lite/Account.sol` 的 `_executeTransaction` 传递原 to/data，
  但 native value 经 `_transactionMsgValue` 选择：reserved[1] 非零时优先用它，否则用 value，
  再 safeCast 到 uint128。当前 receipt DTO 没有这些执行语义信息。
- 同一合约 `executeBatch` 支持每项 allowFailure，`_executeCall` 只在失败且不允许失败时
  传播 revert。即使以后支持 batch，也不能用 outer receipt success 推断所有子调用成功。
  当前付款 goal 不是任意 batch；这里是适配边界，不是在声称当前 pay 会发送这种 batch。

这些事实说明后续 adapter 应针对**具体 profile / 执行模式**，不是增加一个 AA 布尔开关。
仓库源码与已部署账户代码一致性仍未在本轮验证。

### asset 与 token 语义

- native 的 envelope + success 只称 `native-call-observed`。recipient 合约可继续调用、
  转出资金，发送方还可能付 gas；不能由 value 或未锚定的余额差推出净到账。
- token 的事件必须由原 token 地址发出；topics 必须是 ERC20 形状的 Transfer、from/to
  必须是原 sender/recipient，data 必须恰为一个 uint256 word 且等于原金额。
  不能用其他 token 的同名事件、ERC721 形状或匹配的 symbol 替代。
- `logs.complete` 是 fixture 对完整 receipt logs 的声明，不是由模型验证的节点诚实性。
  部分/过滤日志是 `incomplete-token-logs`。removed、重复 logIndex、混入其他 hash/block
  是 invalid；多条原 token Transfer 是 `ambiguous-token-events`，不挑选“看起来成功”的一条。
- success receipt + transfer calldata + 无匹配事件是 `token-event-missing`。
  “false-return-shaped”测试只是人工构造成功 receipt/无事件，**没有运行返回 false 的合约**。
  小于原金额的事件与额外 fee/refund 事件同样只是 fee-on-transfer-shaped fixture。
- 单个精确事件也只称 `token-event-observed`：未知/恶意 token 可以只发事件；fee-on-transfer、
  rebase、代理升级、hook 等需要资产专用语义。当前模型不验证 token 代码或 storage/balance。
  外加一个未锚定的 balanceDelta 字段不会升级结论。
- 零金额和 self-transfer 独立标注，不作为有价值付款或 recipient 净增的证据。

### finality 与 marker

当前**没有启用任何 chain finality policy**，包括内置 300 / 324 和自定义 chain。
没有确认数或等待时间默认值。实验 `finality` 是独立对象，不是生产字段结构变更：

| marker | 实验状态 | 含义 |
| --- | --- | --- |
| 未提供 | `not-assessed` | 没有 finality 信号 |
| 高度较低 | `unsupported / behind` | 连 marker 的高度都未覆盖；不等于判定未付款 |
| 同高同 hash | `unsupported / same-block` | 只是外部 RPC 对该区块的标签声明 |
| 更高 | `unsupported / ahead-unlinked` | 没有 ancestry / chain policy，数字比较不够 |
| 不同 chain 或同高不同 hash | `inconsistent` | 证据冲突，不能认证 |

`executeTxHash` 字符串、`status=finalized`、大量 confirmations、长等待时间、甚至一个
完整形状的 marker 都不构成已验证 finality；模型没有 `verified/finalized` 终态。
receipt revert 可与 finality 信号并存；“最终执行失败”与“可安全重新付款”是不同问题。
这些字段均不改变 irreversible submission barrier。

## 二、研究输入与可验证性

本轮在线网页工具未返回可用内容，直接 HTTPS 抓取也失败；不声称已核验截至今天的
官方网页或网络行为。以下是本地可读的研究输入，不复制其中的链上等待时长作为默认值：

1. ZKsync 官方文档的**本地 checkout 快照**，commit
   `8a19fbb2c0a23f1973e2ffb5ef008afd744bfa7e`，以下两个源文件未修改：
   `content/20.zksync-protocol/00.rollup/60.finality.md` 和
   `content/20.zksync-protocol/10.api/40.zks-rpc.md`。
   前者区分即时 inclusion 与 batch/L1 settlement；后者记录 L1 batch 的
   commit/prove/execute 引用字段。这不是特定目标链已部署配置的证据。
   对应官网入口：[Finality](https://docs.zksync.io/zksync-protocol/rollup/finality)、
   [ZKS RPC](https://docs.zksync.io/zksync-protocol/api/zks-rpc)。
2. 已安装 `zksync-ethers@6.21.2` 的 `src/provider.ts#getTransactionStatus` 和
   `src/types.ts#TransactionResponse.waitFinalize` 使用 finalized block 高度比较。
   本模型没有调用这些等待方法，也没有把该 SDK 便捷 API 当成独立 L1 证明。
3. 本仓库 `provider-zksync-wallet/src/provider.ts` 的 sendNative/sendToken、
   `transaction-receipt.ts` 的三类只读 RPC，及对应已有测试。
   ABI selector / Transfer topic 已用 provider 包已安装的 ethers `Interface` 离线核对。
4. 复核 `agent-pay/src/settlement.ts` 与 `payment-request.ts#reconcilePaymentRequest`：
   前者投影存储状态，后者接受显式状态变更，不是可复用的链上语义验证器。
   没有将这些用户声明状态反向当成 workflow 的链证据，也没有修改 Agent Pay 行为。

没有采用新的网络支持矩阵，也没有做 VM/账户迁移。链配置和跨层 finality 语义仍需
最新官方资料及获准的目标网络证据，不能只靠本地文档快照定案。

## 三、验收命令

使用项目要求的 Node >=24 / pnpm 工具链，从仓库根执行：

```bash
node --import ./scripts/ensure-test-storage-isolation.mjs --import tsx --test \
  packages/agent-core/tests/workflow-settlement-contract.test.ts
pnpm --filter @zk-agent/agent-core test
```

实验与测试不属于现有 `src` tsconfig；额外运行以下类型检查，不把 workspace typecheck
冒充实验类型覆盖：

```bash
pnpm exec tsc --noEmit --target ES2023 --module NodeNext --moduleResolution NodeNext \
  --strict --skipLibCheck --esModuleInterop --allowJs \
  packages/agent-core/tests/workflow-settlement-contract.test.ts
```

没有新增 lint / format 脚本。更广验证结果见 `PROJECT_STATE.md` 的 batch 5。

## 四、下一步的决策门槛

后续进展：batch 6 已提供 [sed-lite 候选执行适配与绑定提案](./28-sed-lite-execution-binding.md)。
本页 batch-5 模型/测试和摘要没有修改；生产仍未取得 AA 结算验证能力。


下一批优先收敛**默认 EraVM native-AA / sed-lite 的执行证据**，而不是把 EOA 模型上线
冒充 AA 支持。先离线验证实际 envelope、失败传播、真实 execution address 与事件归属；
提出 journal 最小新增字段和旧记录 unsupported 策略，再批准存储/公开契约变更。
此处不是批准迁移或开始真实交易。

后续 production 结算至少还需要：

1. 独立、只读的 transaction + 完整 receipt logs 采集与身份/区块绑定；明确 RPC 信任模型。
2. 审核并绑定账户执行模式；给主路径 AA 设计专用动作解释，而不是猜 EOA。
3. 明确资产 allowlist/行为策略和最小“已付款”定义；处理未知 token、零/自转、费用型 token。
4. 对选定 chain/version 记录 finality policy 与来源、batch 归属、实际 settlement layer、
   执行状态和所需 L1 最终确认。RPC 标签若被采用，也要明确只是单一节点信任还是额外验证。
5. 定义 observation history / reorg / 不一致证据的只读与人工跟进策略；涉及持久化或状态迁移
   另行批准，绝不因 receipt 缺失/revert 解除防重发。
6. 真实 RPC、签名/资金、付费 host/model、发布均单独授权；离线通过不替代这些验收。
