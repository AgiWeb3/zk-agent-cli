# sed-lite 执行证据与最小绑定提案

日期：2026-12-22。batch 6，**离线候选适配，不是生产 AA 付款验证上线**。
包版本仍是 `1.1.0`。batch 6 当时未改存储/journal/API；batch 7 现已按所有者批准的范围
实现[仅新请求 v2 的最小持久绑定](./26-local-execution-store.md#第七批仅新请求的-v2-不可变执行绑定)。
本页离线模型/历史证据仍未接入生产付款验证。

## 本批交付

- `packages/provider-zksync-wallet/tests/fixtures/sed-lite-execution-model.ts`：
  测试专用 AA 候选适配器，不在 `src`、构建或公开导出中。
- `packages/provider-zksync-wallet/tests/sed-lite-execution.test.ts`：94 项离线测试，
  包括真实安装 SDK 的 population、真实仓库 ABI 的 batch 编码、绑定/身份/金额/类型反例。
- [机器可读结果](./evidence/sed-lite-execution/2026-12-22-offline.json)：命令、逐项结果、
  模型/测试/参考源码摘要。batch 5 的模型与报告摘要保持不变。

候选结果只有 `conditional-direct-call`，没有付款成功状态。全部固定：
`profileVerified=false`、`paymentVerified=false`、`resubmissionAllowed=false`、
`asset=not-assessed`。finality 复用上一批的 unsupported/not-assessed/inconsistent 信号分类。

## 一、已核实的实现事实

### 1. 不把 native-AA 伪装成 EOA

当前 provider `buildSigner` 给 smart-account 创建 `ECDSASmartAccount`，真实 sender 取自
`resolveExecutionAddress(wallet)`，即优先 `sessionPayload.account.address`，否则 walletAddress。
`WalletSessionRecord` 的已有 profile 元数据字段是 `smartAccountProfileId`；不是猜测的
`wallet.profile`，而且该元数据本身不是已部署代码身份或授权证明。

测试使用 SDK 相同的默认 transaction builder，但创建 `SmartAccount` 时 secret 为 undefined，
并禁止 signTransaction；chainId、nonce、gas、fees 全部显式填入，provider 为 deny-all Proxy。
实际安装的 `zksync-ethers@6.21.2` 能在**零 provider 调用、零签名**下完成 native/token
population：from 是账户地址，type 是 113，目标/value/calldata 保持预期。没有使用真实密钥。

这不是一笔签好或上链的交易。测试随后附加的 tx hash / block hash 是人工锚点，SDK
population 没有产生它们，也没有提供 bootloader 的 reserved tuple。

### 2. envelope 不等于执行 struct

合约实际接收的 `Transaction` 包含 `uint256[4] reserved`、txType 和其他字段。
本批 `SedLiteEnvelope` 是归一化的交易观察；`SedLiteStructFixture` 是**精简、归一化的
人工 struct 证据**，有上下文 chain/hash/block 及 20-byte from/to。
它不是 Solidity 原始 struct（原始 from/to 是 uint256），也不是某个已经实现的 RPC 返回格式。

现有 `getTransactionReceipt` 只读 receipt/block 身份，不提供这些字段。SDK transaction
formatter / population 也不能在本批中提供可信的 reserved 证据。缺字段时返回
`missing-struct`，**不把 undefined 补成四个零**，不发明 trace RPC、API 参数或自动查询行为。

候选适配器强制复用上一批模型的 `eravm-native-aa` 路径，只复用原 request/action/receipt/
marker 身份与 inclusion 检查；从不将账户标记成 EOA，也不改原 walletAddress 来通过校验。

### 3. value 与调用失败语义

本地 `account-profiles/contracts/sed-lite/Account.sol` 的已审阅源码：

1. `_executeTransaction` 取原 to/data，调用 `_executeCall(..., false)`。
2. `_transactionMsgValue` 在 reserved[1] 非零时取它，否则取 value。
3. 生效 value 随后 safeCast 到 uint128；不能仅验证名义 value 是合法 uint256。
4. 直接调用的低层失败会传播 revert；这**不等于验证 ERC20 返回的 bool 是 true**，
   也不等于验证资产到账、session 权限、paymaster 或 finality。
5. `executeBatch` 有逐项 allowFailure，不能用 outer receipt success 推断各子项成功。

模型精确计算 effectiveValue / valueSource 并检查 uint128，但**所有非零 reserved 字段仍
返回 unsupported-reserved**：尚未核实它们在实际 type-113 observation 中的可靠来源/映射。
超出 uint128 返回 value-out-of-range，不使用 JS number 舍入或回退到另一个 value。

测试固定 Account.sol 的已审阅 SHA-256，变化时要求重新审阅；这只防止候选模型悄悄落后于
源文件，不证明源码与 artifact/已部署账户一致，也不是运行 Solidity / EraVM 的测试。

## 二、候选适配器的范围

顺序：原 request/action/hash/receipt → detached binding 上下文 → account/profile/encoding →
envelope → struct 一致性 → effective value → 原 native/token goal 的精确直接调用。

- detached binding 的 requestId / chainId / approvalReference 必须与原 action 一致。
- profile 只接受候选 `sed-lite`，accountKind 为 smart-account，encoding 为
  `eravm-native-direct-v1`。命名与 batch-7 绑定一致，但这里仍是**候选解释，
  不是新增公开 CLI 参数或生产付款验证支持矩阵**。
- envelope / struct 必须同原 hash、chain、block number/hash，且 type/from/to/value/data 一致。
  type 使用实验归一化十进制字符串 `113`；不是把 raw RPC 的 `0x71` 当成十进制。
- from 必须是候选 binding 的 executionAddress，不是 owner 或当前 wallet 的替代值。
  walletAddress 与 executionAddress 可以相同或不同，但只能依据原先绑定，不能现猜。
- native 只允许精确 to/value/empty data；token 只允许精确 token target、零 native value
  和当前 provider 构造的 transfer calldata。未解释完整 logs 或资产语义。
- 自调用一律 unsupported-self-call；真实 ABI 编码的 batch 两种 allowFailure 都拒绝推断。
  outside/type-2、未知类型、合约创建和已识别的 deployer system call 也不走直接付款路径。
  outside 测试在类型处拒绝 selector-shaped payload，不声称执行或完整解码了该方法。
- 错身份、malformed、缺 tuple、错误形状、数值越界不能升级成缺 receipt 或成功。
  只验证当前分支实际使用的字段；提前返回不代表其他字段通过校验。
- receipt 缺失、revert、非 canonical、locked unknown 和快照变化都不会恢复重发资格。
  没有 observation history 落盘或自动重组监测。

一个完全匹配的 fixture 仍只是：**假如原绑定与指定 profile 的执行 struct 可信，
则此直接调用与原目标一致**。它不验证部署代码、审批签名、token logs、净余额或链最终确认。

## 三、最小持久绑定（batch 7 已获批并实现）

新请求的 v2 journal 在 `action` 内增加如下不可变子对象（旧 v1 不新增）：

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

这是 **必要的最小身份/模式绑定**，不是足够的付款验证凭证。这里没有选择或伪造链上 code hash。
将来验证已部署 profile、代码版本/升级状态及可信账户注册仍是独立门槛。

| 字段 | 解决的问题 | 来源/限制 |
| --- | --- | --- |
| accountKind | 防止 EOA / AA 混解 | 执行前核实的钱包/审批材料，不能由 reconcile 调用者覆盖 |
| profile | 防止把任意 smart-account 当 sed-lite | 明确 profile 元数据且后续核实部署身份；名字本身不构成证明 |
| executionAddress | 固定真实 sender，不与 owner/wallet 展示地址混淆 | 与 provider 完全相同的地址解析，并核实原审批/chain 对应关系 |
| encoding | 固定 native-direct 解释，不套用 batch/outside/其他 VM | 显式支持矩阵中的解释版本，不从 receipt success 推断 |

实验中的 requestId / chainId / approvalReference 是 detached binding 的归属上下文；
真正持久化时应由父 action 已有的身份/审批绑定保证，不必复制整份 wallet/session 或另造授权。
审批 fingerprint 仍不是授权验证，不能持久化私钥，也不能只 hash 整个任意 wallet 对象。

### 已批准的兼容边界

所有者已明确批准：新来源 envelope 与 journal 都使用 v2；仅首次提交准备时绑定执行字段，
不是保留请求时伪造审批。旧 v1 不迁移/回填；prepared/reserved 保留既有广播与 sender guard。
实际实现与 adapter 握手见[生产协议](./26-local-execution-store.md)。以下为执行边界：

1. 新绑定在 sync 后确定，在现有请求锁内与首次 prepared action 一起 durable 写入；
   不能在 provider 提交后补录，更不能从当前 wallet 补造旧请求来源。
2. 老 v1 的 inspect / 原 hash receipt 查询继续可读，但不提供 AA 付款验证。
   submitted/submitting/unknown/locked 的防重发保持不变；不能为了“升级”换 ID/root 重试。
3. v1 prepared/reserved 的**既有广播行为**已按“保留既有行为”实现并测试；新旧 revision 不得混配，也不把“只读结算 unsupported”
   误写成禁用全部旧请求。旧 adapter 不声明 v2 时，不能经新入口分配新请求。
4. 不能将候选四字段自动当成 deployed-profile 验证；真实只读采集、代码身份、完整 logs、
   资产策略和 finality policy 仍需各自证据与验收。自定义 adapter 不得退回默认磁盘。

本批已实现新请求绑定及兼容/故障回归；profile 缺失显式 null，自定义编码缺失为 unspecified，
不把它们提升为 sed-lite 证据。下一门槛仍是独立的只读证据采集与部署身份/资产/finality 验收，
不是再写一套离线成功状态机，也没有开启付款确认、状态迁移或重发。

### 第八批的有限生产接线

`workflow reconcile --include-transaction` 现可选择采集原 chain/hash 的 RPC 信封；
默认仍只读 receipt。此增量只填补 envelope 的来源，**不提供本节模型要求的可信执行 struct**，
也不把 RPC from/to 当作 sed-lite 实际执行。type-113 没有 reserved tuple 仍是证据缺口；
不会从 value 推导 reserved[1] 或将缺失元组补零。未将本离线解释器移入生产 API。
详见[只读采集边界](./26-local-execution-store.md#第八批可选的原交易信封观察)。
代码身份、完整 logs、资产/finality、真实端点与 host/model 验收仍未完成。

## 四、验证与来源

```bash
node --import ./scripts/ensure-test-storage-isolation.mjs --import tsx --test \
  packages/provider-zksync-wallet/tests/sed-lite-execution.test.ts
pnpm exec tsc --noEmit --target ES2023 --module NodeNext --moduleResolution NodeNext \
  --strict --skipLibCheck --esModuleInterop --allowJs \
  packages/provider-zksync-wallet/tests/sed-lite-execution.test.ts
pnpm --filter @zk-agent/provider-zksync-wallet test
```

实验/测试不在 src tsconfig 中，类型检查单独执行；workspace typecheck 不冒充测试类型覆盖。
更广验证记录在 PROJECT_STATE 的 batch 6。没有新增依赖、包管理器、lint/format 脚本。

来源：本仓库 provider 的 buildSigner / resolveExecutionAddress / sendNative / sendToken /
buildBaseTxRequest / self-call fallback，Account.sol 和 ABI；已安装 SDK 6.21.2 的
smart-account.ts / smart-account-utils.ts / format.ts，以及已安装合约包的 Transaction struct。
源码摘要记录在本批 evidence，未把源码/ABI 冒充已部署账户验收。

本轮已成功读取官方 [Account abstraction design](https://docs.zksync.io/zksync-protocol/account-abstraction/design)
（2026-12-22），仅用于核对 EraVM account / bootloader 执行的架构背景；不据此宣布目标网络、
账户迁移状态、部署代码一致性或 finality 默认策略已经验证。batch 5 当时在线读取失败的
记录保持原样，没有改写历史证据。
