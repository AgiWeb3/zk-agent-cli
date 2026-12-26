# E2.2：原请求付款证据的只读离线接线

日期：2026-12-25。**内部离线实现，不是链上付款验收、生产结算验证或发版。**
前置：[E2.1 unsigned journal](./34-unsigned-evm-journal-adapter.md)；
计划：[PLANS](../PLANS.md)；历史语义：[离线结算契约](./27-settlement-evidence-contract.md)。

## 实现

内部入口：
`packages/agent-core/src/workflow-payment-evidence.ts#inspectOfflineWorkflowPaymentEvidence`。

- 输入只有原 `requestId` 和可选离线 `evidence`：receipt observation、transaction
  observation、完整日志快照。原 chain、钱包、goal、execution binding、txHash 均来自
  既有 execution store；不能通过参数替换，也不提供账户路径或确认策略 override。
- 第一次 await 前捕获证据输入；复用 `planWorkflowRecovery` 对原 store **只 inspect 一次**，
  复用 reconciler 对 receipt/transaction 的身份和区块一致性检查。
- 通过既有 `boundRequestAction` 比较原 request/action，包括显式指定的费用。
  没有第二套 journal、支付状态机、自动补建来源、状态迁移或写回。
- 仅解释 schema v2、候选8022833、EOA、`evm-eip1559-direct-v1`、原 execution address、
  native fee 和 transaction type `2`。v1、缺失绑定、AA、自定义编码、其他链/交易类型不猜测。
  这些是离线解释边界，不是对网络、账户控制权、交易签名或部署代码的认证。
- 不从 core barrel、CLI、SDK 或 MCP 导出；没有新命令、provider 方法、依赖或配置。
  store 中的 matcher 只供内部模块复用，没有扩大公共执行 API。

## 四种判断分别报告

| 维度 | 示例结果 | 不能推出的结论 |
| --- | --- | --- |
| `inclusion` | `included-success` / `included-reverted` / `inconsistent` / `not-found` | 收录成功不代表原目标已付款；缺失或 revert 不授权重发 |
| `action` | `matched-envelope` / `mismatch` / `unsupported-execution-binding` | 匹配 envelope 不代表审批、sender 控制权或费用执行已认证 |
| `asset` | `native-call-observed` / `token-event-observed` / `ambiguous-token-events` | native call 不等于商户净到账；Transfer 不等于可信 token 或余额变化 |
| `confirmation` | `not-assessed`，原因 `network-policy-not-selected` | 不接受 finalized 标签、等待时长或确认数替代明确网络策略 |

native 路径要求 from/to/value 与原目标完全一致，calldata 恰为 `0x`。
ERC20 路径要求原 token 合约、value=0、精确 `transfer(address,uint256)` calldata；
日志快照的 chain/tx/block 必须与原 receipt 一致。所有日志索引唯一、未 removed、身份正确；
目标合约只能有一个严格 ERC20 形状且 from/to/amount 都匹配的 Transfer。
缺日志、部分日志、错误资产/双方/金额、NFT 形状、非规范地址填充、重复索引、费用/退款等
多次目标 token 转移，分别保持缺失、不完整、拒绝或歧义。金额用整数 base units，不经 Number。
`complete:true` 仍只是调用方声明；没有独立可信采集器。零金额、自转账有独立结果，不算收款。

输出始终包含：

```json
{
  "scope": "offline-only",
  "source": "caller-supplied-offline",
  "confirmation": { "status": "not-assessed", "reason": "network-policy-not-selected" },
  "writable": false,
  "authorizationVerified": false,
  "assetIdentityVerified": false,
  "paymentVerified": false,
  "finality": "not-assessed",
  "resubmissionAllowed": false
}
```

返回的 `recovery` 是既有恢复结果，仍保留同样的未验证/禁止重发边界。
E2.1 evaluation ID 返回 `action:unsigned-evaluation-only`、`inclusion:no-hash`；
即使外部提供一份成功 receipt，也不能把 unsigned 摘要升级为 txHash 或可提交身份。
unknown/locked、失败/不一致证据均不解锁、不重发，不积累所谓 finality。

## 验证与证据

以下命令应在无用户凭证文件的干净 checkout 中执行；本次使用临时 import guard
阻止真实 `.env` / `.env.local` 读取，没有禁用合成 fixture 或跳过测试。

```bash
node --import ./scripts/ensure-test-storage-isolation.mjs --import tsx --test \
  packages/agent-core/tests/workflow-payment-evidence.test.ts
pnpm exec tsc --noEmit --target ES2023 --module NodeNext --moduleResolution NodeNext \
  --strict --skipLibCheck --resolveJsonModule --allowJs --esModuleInterop \
  packages/agent-core/tests/workflow-payment-evidence.test.ts
pnpm test
pnpm typecheck
pnpm build
pnpm validate:release
pnpm --silent eval:workflow --json
pnpm docs:check-links
```

159 项定向测试已通过：保留模型语义差分、原身份/动作拒绝、完整与歧义日志、
真实隔离本地 journal 的单次读取/字节不变、unknown/锁、v1 不迁移、corrupt 不修复、
unsigned 不升级及延迟读取时输入捕获。网络守卫下新评估器的 fetch/socket 尝试为0。
这里的“真实 journal”仅指实际存储实现，交易提交回调全部是测试替身。
修复阻塞项后，重新运行 `pnpm test` 的全仓1,385项、严格核心测试类型检查、
workspace typecheck/build、源码 help 及完整四阶段 `pnpm validate:release` 均通过，无跳过。
发布脚本135项；原目录v2仍为30/30（网络尝试/真实交易0，不是模型或链成功率）。
文档链接100文件和空白/JSON检查通过。完整回归结果和源码摘要记录于
[本批验证 receipt](./evidence/evm-capability/2026-12-25-e2-payment-evidence-validation.json)，
原目录结果见[独立回归报告](./evidence/evm-capability/2026-12-25-e2-payment-evidence-workflow-v2.json)。
验证时阻止开发者真实 `.env` 被默认上下文读取，合成 fixture 仍可读取。

### 验证中修复的阻塞项

初次 `pnpm test` 的1,384项通过；随后完整发布门禁中的既有
`smoke-hosted-recovery` 出现子进程已退出、父进程仍等待 close 的竞态。
该脚本原先在 request/expiry 两次 await 后才监听退出。本批仅将 close/error 捕获
提前到 spawn 后，避免漏事件和过早的未处理 rejection；不改审批或 relay 协议。

`smoke-hosted-recovery-runtime.test.mjs` 新增一项确定性回归：fixture 发布 expiry 后
必须等 CLI 子进程真正 close 才允许 expiry I/O 返回，并检查 marker 证明顺序实际发生。
正常和延迟流程仍验证同一份恢复 JSON。测试子进程增加60秒上限，防止门禁无限挂起。
原卡住进程仅属于本批合成测试，已停止；首次门禁按失败/中断保留，不算通过，也不跳过。
修复后的完整复验见同一 receipt。

## 下一步与未完成门槛

[E2.3只读完整日志适配](./36-readonly-payment-evidence.md)已实现，模拟 RPC 验证
chain/tx/block/logs 一致性、读取中变化及错误净化；没有连接真实钱包或打开广播。
已记录单RPC信任模型并复核两页官方OS资料，但证据仍不足以选择候选环境确认策略。
未选定/验证策略前，confirmation 继续未评估；不能把本批判断直接接成生产 verified。

sender/审批可信来源、资产身份/行为策略、生产 signer/write adapter、独立商户到账证据和
真实测试网付款验收仍未完成。签名/授权签发、真实网络操作、资金、部署、凭证、迁移和
发布维持各自授权边界；本批没有授权或执行这些操作。
