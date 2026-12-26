# E2.3：只读完整日志证据采集

日期：2026-12-25。对应[当前计划](../PLANS.md)的内部适配批次，
不是新发布版本、生产付款验证或真实测试网付款验收。

## 已实现

- `packages/provider-zksync-wallet/src/transaction-receipt.ts`：原 reader 与新增内部
  `readTransactionReceiptEvidence(query, rpc)` 共用 receipt/chain/block 校验。
  旧 `readTransactionReceipt` 不要求日志、不增加 RPC、返回形状不变。
- `packages/provider-zksync-wallet/src/transaction-evidence.ts`：内部
  `readTransactionEvidence(query, rpc)` 复用上述 reader 和既有 transaction reader。
  显式注入 `send(method, params)`，不加载钱包、环境文件或默认 provider。
- 完整捕获 receipt 的所有日志，不按 token/topic 过滤；包含无关合约和匿名事件。
  每项校验 chain 外层身份、交易/区块、规范十六进制数量、唯一 logIndex、地址、
  0–4 个 topic、完整字节 data 与显式 `removed:false`。在下一次 await 前复制嵌套数组。
  缺少 logs 不伪造 `[]`；空数组本身可以是完整响应。数量转换使用 BigInt。
- 交易 envelope 前后各读一份 receipt/log/block 快照。归一化后的两端不同即拒绝，
  receipt 与 envelope 的区块高度/hash 不一致也拒绝；不重试、不等待、不写状态。
  大小写不同但相同的 hex 身份不会误报变化。

有 receipt 时固定8次请求：

```text
eth_chainId -> eth_getTransactionReceipt -> eth_getBlockByNumber(height, false)
eth_chainId -> eth_getTransactionByHash
eth_chainId -> eth_getTransactionReceipt -> eth_getBlockByNumber(height, false)
```

两次 receipt 都缺失时是6次；envelope 只允许缺失或 pending，不能把 mined envelope
与缺失 receipt 混成 pending。两端稳定的 reverted/noncanonical 证据保留原状态，
不升级成成功付款。RPC 异常只返回既有净化错误；变化/不一致返回
`WORKFLOW_EVIDENCE_INCONSISTENT`，不附原始异常、URL 或任意节点字段。

## 接线与原身份边界

返回值的 `evidence` 与[E2.2](./35-offline-payment-evidence.md)的输入结构直接兼容。
原 chain/tx 应由已有 journal 检查结果提供，而不是根据日志、unsigned hash 或默认链推导。
E2.2 仍独立检查原 request/action/chain/tx/block；采集器不是新的请求身份或支付引擎。
这两个新函数均未从 provider/core/CLI/SDK/MCP barrel 导出，也没有注册候选网络读写支持。

测试使用隔离目录中的实际 v2 journal、合成提交回调和 mock RPC 贯通两层：
原生币/ERC20 观察可匹配，但 journal 字节不变、重复提交仍拒绝。
E2.1 unsigned evaluation 即使接到一份成功采集结果也保持不可提交，不成为 txHash。

## 证据源与信任模型

```json
{
  "source": "single-rpc-readonly",
  "consistency": "matched-bookends",
  "writable": false,
  "authorizationVerified": false,
  "assetIdentityVerified": false,
  "paymentVerified": false,
  "finality": "not-assessed",
  "resubmissionAllowed": false
}
```

- `complete:true` 只表示完整复制了**单个节点声称的 receipt 日志数组**，
  并通过结构/身份检查；不证明节点没有删日志、伪造响应或返回陈旧数据。
- 两端一致不是原子快照，不能检测读取间先变化又恢复，也不是独立多源核验。
- `canonical:true` 仅表示该节点在该次读取中返回同高度 hash 且交易列表包含原 hash；
  不是共识、L1 proof/execute、资产真实性、商户到账或交付证据。
- E2.2 继续将输入视作外部离线快照；不因为 `source` 标签便提升可信度。
  确认策略、sender/审批来源和资产策略仍未通过验收。

## 官方来源复核与确认策略

2026-12-25 UTC 重新取得以下官方页面（系统 curl 正常验证 TLS，均 HTTP200）：

1. [OS Network Details](https://docs.zksync.io/zksync-network/zksync-os/network-details)：
   仍列出开发者预览测试网 chain8022833 及其公开 RPC。
2. [OS FAQs](https://docs.zksync.io/zksync-network/zksync-os/faqs)：
   描述预览环境与 EVM 差异；本批不将这些描述视作本项目写入或结算实测。

这两页没有提供足以绑定本候选环境的确认层级、L1 结算身份和可执行最终性查询契约。
此结论仅限本次读取的页面，不声称官方其他资料不存在相关说明。
因此**本批不选择确认策略**，不用任意块数或仅靠 `finalized` 标签替代验收，
也不把 EraVM/mainnet 的规则直接套到 OS preview。确认来源、时间和页面摘要散列
记录于[本批 receipt](./evidence/evm-capability/2026-12-25-e23-readonly-evidence-validation.json)，
不覆盖此前链观测或研究。Python 抓取曾受本地证书链配置阻挡，随后系统 curl 验证成功；
未禁用证书校验。

## 验证

```bash
node --import ./scripts/ensure-test-storage-isolation.mjs --import tsx --test \
  packages/provider-zksync-wallet/tests/transaction-evidence.test.ts
pnpm exec tsc --noEmit --target ES2023 --module NodeNext --moduleResolution NodeNext \
  --strict --skipLibCheck --resolveJsonModule --allowJs --esModuleInterop \
  packages/provider-zksync-wallet/tests/transaction-evidence.test.ts
pnpm test
pnpm typecheck
pnpm build
pnpm validate:release
pnpm --silent eval:workflow --json
pnpm docs:check-links
```

开发者真实 `.env` / `.env.local` 由临时 import guard 阻止读取，合成 fixture 不受影响。
定向89项已通过，含禁止 fetch/socket 的独立测试。全仓1,474项（包含这89项）、严格测试类型、
workspace typecheck/build、源码help及完整四阶段发布门禁全部通过，无跳过。门禁含脚本135项、
本地打包/独立安装验收、tools160项和CLI370项；不将重叠计数相加。原目录v2仍为30/30，
不是模型或链成功率。完整结果见本批 receipt 和[独立目录报告](./evidence/evm-capability/2026-12-25-e23-readonly-evidence-workflow-v2.json)。
本批没有真实 RPC、签名、授权签发、资金、部署、迁移或发布。文档 HTTP 读取不计作链测试。

## 下一个交付门槛

将原 request 的只读采集接到既有恢复调用链，明确节点来源配置与确认策略失败时的
机器输出，再做有边界的只读端到端验收；不先开放广播。确认、sender/资产与生产
signer/write adapter、独立商户到账证据、真实付款仍各有验收/授权门槛。

### 后续接线

[E2.4恢复入口和真实链准备](./37-readonly-recovery-and-live-validation.md)已将本采集器
接到现有原ID恢复CLI/SDK/MCP，并明确固定候选只读源；不改变本批历史验收含义、
可操作chain registry、默认链、写支持或最终性边界。
