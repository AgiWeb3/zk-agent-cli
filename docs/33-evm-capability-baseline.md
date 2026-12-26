# E1：OS只读与离线EVM付款能力基线

日期：2026-12-25。对应[版本路线](./24-next-release-roadmap.md)的E1，
落实[Accepted ADR-0002](./adr/0002-zksync-os-capability-boundary.md)。
本批不发版，不注册新的可写网络，不替换现有钱包/provider，也不是2.0付款验收完成。
当前状态：**E1完成**。实现、真实只读、严格类型检查、包级回归、构建与完整发布机器门禁通过。
[机器验证记录](./evidence/evm-capability/2026-12-25-e1-validation.json)区分本地/合成证据与真实RPC读取。

## 实现范围

### 1. 最小能力边界，而非通用多链框架

`packages/agent-core/src/payment-capabilities.ts`定义评估声明：
`chainId`、`vm`、`accountKind`、`encoding`、`feeModel`。
`OS_EVM_PAYMENT_CANDIDATE`固定为：

```json
{
  "chainId": 8022833,
  "vm": "evm",
  "accountKind": "eoa",
  "encoding": "evm-eip1559-direct-v1",
  "feeModel": "native"
}
```

这是文档选定的**离线候选声明**，不是RPC证明、账户授权或完整支持矩阵。
`assertEvmPaymentCapability`只允许`prepare-unsigned`；任意broadcast、未知字段值、
Era312/300/324、EraVM编码、旧`eoa-direct-v1`、smart-account/session-key/4337或
代付模型混用均返回`PAYMENT_CAPABILITY_UNVERIFIED`。调用方自行附加“live-write已验证”
字段也不能提升权限。没有把这个新守门器追溯接入旧provider或静默禁用旧行为。

公开目标配置位于`packages/agent-core/src/os-preview-target.json`，供核心和探针共用；
与`chains.ts`的现有可操作网络registry分离。相同chain ID不能证明VM版本永不变化；
将来增加写能力必须重新核验环境并显式适配，不能只修改这个JSON。

### 2. 无钱包/密钥的只读探针

```bash
pnpm probe:os -- --help
pnpm probe:os -- --chain-id 8022833
# 保存证据时必须使用尚不存在的文件，不会覆盖旧报告：
pnpm probe:os -- --chain-id 8022833 --output <new-file.json>
pnpm test:os-readonly
```

`scripts/os-readonly.mjs`只读取上述固定公共配置，不加载`.env`、全局默认、
钱包/session或部署记录；不接受RPC覆盖、private-key、broadcast参数。
严格限制为以下6次RPC，无自动重试、自动轮询、余额查询、估费或状态修改：

1. `eth_chainId`，不匹配立即停止；
2. `eth_blockNumber`；
3. `eth_getBlockByNumber`，锁定该高度；
4. `eth_gasPrice`；
5. 再读`eth_chainId`；
6. 再读同一区块并比较hash、时间和base fee。

失败使用脱敏错误码；数量必须为规范十六进制且不超过uint256；输出文件用`wx`独占创建。
返回的`collectionOk`只说明本次读请求和快照复核完成，不证明节点诚实、VM、支付、授权或最终性。
缺失base fee记录为null，不将其伪造为0或推导写支持。

[本次真实只读报告](./evidence/network-readonly/2026-12-25-os-preview-readonly.json)：
02:14:11–02:14:14 UTC，观测chain ID `8022833`、区块`821774`，6次读取与复核完成。
该报告不读取用户钱包地址/余额，也不重用此前312充值授权。
所有结果保持`networkRegistered:false`、`vmVerified:false`、`writable:false`、
`paymentVerified:false`、`finality:'not-assessed'`和`resubmissionAllowed:false`。

### 3. 使用既有SDK的离线交易构造，不新增结算器

`packages/provider-zksync-wallet/src/evm-payment-candidate.ts`是内部纯函数，
未从wallet provider barrel或CLI/SDK/MCP入口导出，也未接到workflow广播。
复用现有`WorkflowPaymentGoal`、共享输入校验和已安装ethers：

- 显式chain/EOA/EIP1559/native-fee能力；原生币value/空calldata，或ERC20 transfer ABI；
- 正整数最小单位金额、nonce、gas/费用上限与优先费；不经JS Number换算金额、不静默舍入；
- 不接受EraVM代付参数、任意call-write或零地址；不读取余额、估费或签名；
- 用`Transaction.from(...).unsignedSerialized`实际构造，再在测试中解析回读；
- unsigned交易无法恢复sender：返回的`declaredSender`仅为声明，不能成为审批/签名证据。

证据测试复用`agent-core/tests/fixtures/workflow-settlement-model.ts`，不是另造一套付款状态机。
测试中的sender、hash、receipt、Transfer日志均为明确标注的合成fixture，**不是链上付款**。
错链、错token/金额/收款方、混合hash/block、revert、非canonical、AA误标与不完整/歧义日志
均不能变成付款确认或重发许可。匹配时也只得到离线动作/事件观察，仍不报verified/finality。

## 证据分层与当前支持矩阵

| 目标/能力 | 当前证据 | 允许结论 | 不能推出 |
| --- | --- | --- | --- |
| OS公开preview / 8022833 RPC | 本次6次真实只读与区块复核 | 固定公共端点在该时点返回匹配链及一致快照 | VM身份、EVM写入、账户/资产/委托/最终性已验收 |
| 同一候选的native/ERC20直接付款 | 真实ethers未签名构造、解析和合成证据反例 | 离线编码与拒绝契约可复现 | 签名授权、真实广播、到账、受保护workflow已接线 |
| Era312 | 原registry/provider实现，12月24日读/一次SDK充值/估费证据 | 原独立网络及历史证据继续保留 | CLI AA/代付/付款已验收、可以继续部署或复用授权 |
| Legacy300 / mainnet324 | 原实现与历史记录；本批不查询 | 保持identity/编码/默认和记录边界 | 自动迁移为OS或获得新测试/主网资金权限 |
| ERC4337、7702、session-key、paymaster | 无本批执行验收 | 不作为新路径能力，保留显式不支持 | 文档提到支持就已有bundler/账户/可强制委托 |
| B2B业务授权/单据幂等/商户交付 | 产品计划与现有本地request基础 | 后续需独立实现与验收 | 增加metadata或离线Transfer匹配即可商用 |

## 验证与下一步

新增定向测试：核心能力33项、EVM构造/证据44项、探针32项，共109项。
探针测试注入fetch，隔离cwd/HOME并放置凭证sentinel；不访问真实用户配置或密钥。
真实RPC读取仅为上面单独记录的只读探针，不计入合成模型的任务成功率。
本批重新完成严格测试类型检查、workspace typecheck/build，全部7个有测试脚本的包合计
1,167项通过（按包回归及门禁汇总，不重复运行）；135项发布脚本检查与完整四阶段
`pnpm validate:release`通过，无跳过。文档链接98文件与空白检查通过。
这些结果不沿用前轮通过记录，也不关闭真实付款、授权或模型任务验收。

E2最小提案：基于同一journal/绑定/恢复流程设计候选adapter，明确可信sender/审批、
费用范围、原请求动作/资产证据及网络级确认策略。OS读通不等于选择了生产账户厂商或获得写权限。
实际接入新签名方式、部署、资金、外部凭证、付费模型或发布前仍须单独明确范围与授权。
`SESSION_KEY_NOT_SUPPORTED`、312 DeFi门禁、production reconcile的未验证/禁止重发语义保持不变。

后续实现见[E2.1离线journal接线](./34-unsigned-evm-journal-adapter.md)；
它只补上本地准备/绑定/恢复，不改变本篇E1证据的范围或新增写支持。

## 一手资料与时间边界

公开目标来自官方network details，2026-12-25重新获取并核对chain ID和RPC：
`https://docs.zksync.io/zksync-network/zksync-os/network-details`。
本地官方docs快照也记录同一ID/端点；不是凭Atlas名称或EVM兼容宣传推导。
只读观察不构成网络安全或最终性保证。
