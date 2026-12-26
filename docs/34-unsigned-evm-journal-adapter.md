# E2.1：未签名 EVM 付款接入本地 journal

日期：2026-12-25。**本地离线接线，不是 E2 全部完成、写支持或发版。**
前置证据见 [E1 基线](./33-evm-capability-baseline.md)；当前顺序见 [PLANS](../PLANS.md)。
本批不新增真实链RPC读取，不沿用 E1 只读成功作为写入授权。

## 实现边界

内部入口 `packages/provider-zksync-wallet/src/evm-workflow-candidate.ts` 的
`prepareLocalUnsignedEvmWorkflow(request, input)`：

1. 调用者先显式用已有 `createLocalWorkflowExecutionStore().createRequest(...)`
   保留一个未使用的 v2 请求；适配器不补建来源、不接收旧请求迁移。
2. 在第一次 await 前捕获请求和构造输入，复用 E1 的能力守门、输入验证和
   `buildUnsignedEvmPayment`。仅候选8022833 / EVM / EOA / EIP1559 / native fee。
3. 校验声明 sender 与原钱包地址、chain ID 一致；原 goal 的匹配仍使用既有
   请求/action 比较。sender 只是声明，未认证其控制权。
4. 通过已安装 ethers 的 `Transaction.unsignedHash` 绑定完整 unsigned 字节：
   chain、nonce、gas、两项 fee、目标、value、calldata；不手写交易编码或引入依赖。
5. 用同一排他锁、加密存储、v2 action 和 `prepared` 状态持久化。重复相同输入
   不重写既有记录（仍获取/释放排他锁）；原目标、sender、网络或已准备交易字节改变则拒绝。

没有新增状态机、数据库、provider 写入口、CLI 命令或配置字段。
内部适配器和 E1 构造器均不从 wallet provider / CLI SDK barrel 导出，也没有 MCP 写工具。
函数沿用当前local store的root，不自动创建沙箱；本批仅在显式指向临时目录的
`ZK_AGENT_STORAGE_DIR`中运行。它会写本地加密记录，不是链上写入。

## 明确区分摘要、审批与交易哈希

v2 action 可选字段示例（hash 为占位符，不是观察到的交易）：

```json
{
  "approvalReference": "unsigned-evaluation:not-authorization",
  "execution": {
    "accountKind": "eoa",
    "profile": null,
    "executionAddress": "0x1111111111111111111111111111111111111111",
    "encoding": "evm-eip1559-direct-v1"
  },
  "unsignedEvaluation": {
    "kind": "evm-eip1559-unsigned-v1",
    "unsignedTransactionHash": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
}
```

- `unsignedTransactionHash` 只是未签名编码的摘要，不是 `txHash`、签名、sender
  认证或付款证据。记录与返回值都不把它填到 `txHash`。
- `approvalReference` 是固定的**非授权标记**，不能伪装成真实审批 fingerprint。
  第一份准备记录绑定费用输入，不等于用户已审批费用或获得估费/执行许可。
- 记录必须是显式 EOA/EVM 编码，不接受 AA、代付、任意 marker 字段或未知 kind。
- 不保存 unsigned 原文、钱包/session、私钥或任意输入 metadata。费用/nonce
  通过摘要绑定；恢复只展示停止原因，不能凭摘要反推出交易或认证付款。
- 这是 v2 的可选离线标记，不回填旧记录、不升级 v1。不了解标记的旧 reader
  会因 action 快照不一致拒绝，而不是把新记录解释为可广播付款。

## 强制禁止提交与保守恢复

- 广播前置检查在钱包 readiness / sync / approval 前返回
  `WORKFLOW_UNSIGNED_EVALUATION_ONLY`。
- `store.execute` 和 low-level submission primitive 都拒绝 marker，提交 callback
  不运行。移除 marker 后同一身份又会因不可变 action 不匹配而拒绝。
- `locked`、`submitting`、`unknown`、损坏记录和 v1 来源均不被重置/清锁/补建。
  一次本地持久化失败也不会伪造 `prepared` 或任何链上提交结果。
- `workflow recovery-plan`、SDK 和 MCP 返回相同 `manual-review`，manual reason 为
  `unsigned-evaluation-only`。它不是“批准后即可继续”的普通 prepared 付款。
- 即使显式指定 receipt/transaction 查询，也因没有原交易 hash 不调用 RPC。
  自定义 inspection 把摘要放进 `txHash` 会被拒绝；本地 reader 也拒绝这类损坏记录。
- 继续保持 `paymentVerified:false`、`finality:'not-assessed'`、
  `resubmissionAllowed:false`；候选返回 `writable:false`、`authorizationVerified:false`。

## 验证状态

新增定向测试58项：core27、wallet28、CLI/SDK/MCP3。
覆盖 native/ERC20、费用与 nonce 变更、原请求/资产混用、能力拒绝、输入捕获、
同进程竞争与真实子进程竞争/重启、持久化失败、未知/损坏状态及多入口只读恢复。
网络访问被测试 stub 禁止，存储/HOME 使用临时目录；没有真实付款或模型任务。

全部七个有测试脚本的包合计1,225项通过（新增58项包含其中，未重复运行整套）。
严格新测试类型检查、workspace typecheck/build、135项发布脚本检查与完整四阶段
`pnpm validate:release`通过，无跳过。原L1目录v2仍为30/30，判据/目录未修改，
真实交易与网络尝试均为0；不是Agent任务或链上付款成功率。文档链接99文件/空白检查通过。

验证期间额外阻止默认上下文读取开发者的真实 `.env`；测试自身的合成环境 fixture 保留。
[独立验证receipt](./evidence/evm-capability/2026-12-25-e2-unsigned-validation.json)与
[原目录回归报告](./evidence/evm-capability/2026-12-25-e2-unsigned-workflow-v2.json)
已保存；不覆盖 E1 或既有链证据。

## 剩余工作

E2.1 不解决真实 sender/审批可信来源、签名方式、资产身份、链上动作/日志获取、
网络确认策略和商户结算，也没有选择生产账户厂商或解锁 312 部署。
下一步 E2.2 继续原动作/资产证据与确认策略的最小离线接线，复用同一请求/恢复边界。
真正签名、写注册、资金、部署、凭证或迁移仍需明确的独立范围与授权。
`SESSION_KEY_NOT_SUPPORTED`、`ERA_TESTNET_DEFI_NOT_VALIDATED` 与已有默认/registry 不变。

后续进展：[E2.2 原动作/资产证据离线接线](./35-offline-payment-evidence.md)。
本页保持 E2.1 当批范围；最新任务以 [PLANS](../PLANS.md) 为准。
