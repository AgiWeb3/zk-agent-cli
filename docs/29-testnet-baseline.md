# 产品目标与测试链基线

日期：2026-12-24。基于 `61f12d7` 加当前工作区改动；包版本仍为 `1.1.0`，
不表示这些开发改动已经发布。本次不审计历史交易，不迁移旧记录。

> 本文的余额、旧配置代码检查和 registry 缺口描述的是 05:27 UTC 的历史检查点。
> 后续已独立接入 312，新开发默认与配置边界见 [312 迁移说明](./30-era-testnet-312.md)。
> 以下历史证据不回写。当前脚本选择 312 时使用独立 `ZKSYNC_ERA_TESTNET_*`
> 命名空间；未配置新 RPC 时选官方内置端点，不继承旧 RPC/部署地址，也不在失败后回退。

## 两个目标及其验收口径

1. **ZKsync 原生 Agent CLI，对标 Polygon Agent CLI 的完整任务体验。**
   验收从 agent 发现能力、连接/授权钱包，到预览、执行、查询与失败恢复。
   不以命令数量、版本数量、离线测试数量代替真实任务完成率。
2. **基于 ZKsync 的 Agent Payment 体系，作为商业化核心。**
   支付请求、执行授权、防重复执行、链上收款核验和恢复必须串成闭环。
   本地状态标记、发出了交易、RPC 返回成功，都不能独立证明商户已经收款。

本次参照了本机 Polygon 仓库 README 描述的钱包授权、余额、操作及支付入口，
只用于确定任务类别；没有实测其服务，也不声称完成与其最新公开版本的性能对比。
ZKsync 的账户、权限和 paymaster 边界不能直接复制 Polygon/Sequence 假设。

## 可重复执行的只读基线

先使用符合仓库要求的 Node 24 和 pnpm 版本，再运行：

```bash
pnpm test:testnet-baseline
pnpm baseline:testnet -- --era-chain-id 312
pnpm baseline:testnet -- --era-chain-id 312 --output /tmp/zk-agent-baseline-$(date -u +%Y%m%dT%H%M%SZ).json
```

`--output` 接受新文件路径，父目录必须存在。上例使用带时间戳的临时路径。输出文件使用排他创建，
不会覆盖已有证据；不指定 `--output` 时仅向 stdout 输出 JSON。
`--era-chain-id` 必须显式选择 `300` 或 `312`，不接受主网或其他链 ID。
如需检查旧预期网络，用 `--era-chain-id 300`；端点不匹配时只查身份便停止。

**退出码 0 / `collectionOk: true` 只代表只读采集完整，不代表产品或支付验收通过。**
报告单独列出 `productAcceptance`、`paymentAcceptance`、`productRegistry` 与 `blockers`。
本次两项 acceptance 均为 `not-established`。

脚本边界：

- 仅解析 `.env` 和进程环境中的公开配置白名单；不解析私钥、解密钱包、加载 session
  或继承 `~/.zk-agent/config.json` 的主网默认。
- 只使用明确配置的两个测试网 RPC，不自动回退或更换端点。错误不输出原始 RPC
  消息或带凭证的 URL；不接受 URL 用户名/密码、HTTP 或重定向。
- 每条链先校验 `eth_chainId`，身份不符不发业务请求。链 ID 按大整数字符串记录。
- ETH、代币余额和代码查询固定到同一区块高度，最后复核链 ID 和该高度的区块 hash。
  gas price 单独标明未固定到该区块。单请求 15 秒、无重试、每网最多 64 次请求。
- 只允许报告中列出的 7 个只读 RPC 方法；不签名、不广播、不估算部署或交易预算。
- 仅检查 `ZKSYNC_SEPOLIA_WALLET_ADDRESS` 指定的公开地址；不遍历/解密其他本地钱包，
  也没有证明目前控制了该地址的 signer。空账户代码不能独立证明其是可签名 EOA。

## 新的实链快照

证据：[原始只读报告](./evidence/network-readonly/2026-12-24-product-baseline.json)。
采集：2026-12-24 05:27:10–05:27:21 UTC，即上海时间 13:27:10–13:27:21。
配置地址：`0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`。

| 项目 | Ethereum Sepolia | 当前 Era 配置端点 |
| --- | --- | --- |
| 观察到的 chain ID | 11155111 | 312，显式诊断选择，不是产品自动迁移 |
| 固定区块高度 | 12400991 | 52266 |
| ETH | 0.366098924526769684 | 0 |
| 配置 USDC | 59，代码及 ERC-20 读取成功 | 配置地址无代码，不能报告代币余额 |
| 配置 USDT | 0，代码及 ERC-20 读取成功 | 配置地址无代码，不能报告代币余额 |
| fee token | 不适用 | 配置地址无代码；TEST_TOKEN / PAYMASTER_TOKEN 是同一地址 |
| paymaster、3 hooks、2 routers、factory | 未检查 L1 应用部署 | 7 个配置地址均无代码 |
| 复核同高度区块 hash / chain ID | 一致 | 一致 |
| 实际 RPC 请求 | 16 | 18 |

**现有配置地址确实在 Ethereum Sepolia 上有测试 ETH；不能据此认定 Era 上也有 gas，
也未证明足以支付所有后续部署/交易。现在无需先充值。**
以上是这两个网络上同一地址的新观察，不是旧 300 链资产丢失、合约删除或历史交易
失败的证据；也不代表检查了用户全部钱包。

## 两条产品主线的验收矩阵

| 任务 | 已核实的当前基础 | 本轮实链结论 / 缺口 |
| --- | --- | --- |
| Agent 发现及调用 | SDK/MCP 与真实 stdio 子进程集成回归通过 | 未运行付费模型或测真实 agent 任务成功率 |
| 钱包连接及授权 | 现有本地/relay 流程与权限实现保留 | 未批准或解密新 session；未完成当前 Era 的实链授权验收 |
| 余额与合约读取 | 两网新快照；现有错链 guard 有 CLI/tool 回归 | 原生产品 registry 仍是 300，不支持将 312 当作原生成功路径 |
| ETH / ERC-20 执行 | 受保护执行、防重放、binding、恢复和回执观察有离线基础 | 未签名/广播，不能称为当前测试链转账通过 |
| AA / paymaster | sed-lite、权限 hooks、paymaster 有实现和历史记录 | 312 配置地址无代码；当前执行兼容性与部署未验收 |
| Payment 请求及运营视图 | create/inspect/quote/next/history/report 等本地能力通过回归 | 当前 `settlement` 命令呈现本地状态，不自动建立链上到账证明 |
| Payment 结算核验 | 已有 receipt/envelope 观察及离线 settlement contract 设计 | 未建立并验收“支付请求 → 执行证据 → 收款核验”的完整真链闭环 |
| Payment 不确定结果恢复 | protected workflow 有拒绝重复发送与恢复计划基础 | 仍需把商户支付请求、幂等键与执行记录贯通并实链验收 |
| 跨链资金路径 | 具备 L1/DeFi provider 基础 | L1 余额可读不等于通用 L1 钱包、充值或 bridge lifecycle 已通过 |

特别注意：`packages/agent-pay/src/service.ts` 的 `settleStoredPaymentRequest`
构造已有状态视图；`reconcileStoredPaymentRequest` 持久化操作者提供的状态。
本次没有改变它们的语义。`paid` / `confirmed` 等本地显示名称不能充当独立到账证据。
现有 protected workflow 与 Agent Pay 请求域之间的完整集成尚需专门验收。

## 本轮发现并修复的支付视图缺陷

首次运行现有 Agent Pay suite：23/24，通过失败日志发现 `recentActivity` 仅按毫秒
时间戳排序；同一请求的两个事件时间相同时，较旧的 quote refresh 会排在较新的
reconciliation 前面。这是本地报告排序缺陷，不是已证明的链上重复扣款。

新增 2 个确定性回归，修复前均失败。现在先复制并逆序单个请求的 history，再做
稳定的时间戳降序排序。相同时间戳保留“后追加的事件优先”，不同时间戳仍按时间
优先，且不修改存储 history。没有推断不同请求之间同毫秒事件的真实先后。
完整 Agent Pay suite 修复后 26/26 通过。

## 本轮验证与边界

- 基线脚本：28/28，包含错链先拒绝、JSON-RPC envelope、错误脱敏、无重试、
  同高度换块/链切换、代币解析、配置隔离、真实子进程与拒绝覆盖证据。
- Agent Pay：26/26；core 的 settlement contract、recovery、execution binding、
  transaction observation：205/205，均为离线验证，不是付款成功证明。
- 支付 CLI、打包 MCP stdio 与错链 CLI/tools 集成：32/32。
- workspace typecheck、CLI build（含 connector）、Agent Pay build 通过。
- 发布脚本检查、文档链接和最终 diff 检查见
  [验证清单](./evidence/network-readonly/2026-12-24-product-validation.json)。
- 本轮未重跑完整 workspace tests 或完整 release gate，不将上一轮通过结果冒充
  当前改动后的全量发布验收。没有修改 UI 行为，也未进行新的浏览器批准流程。

官方网络资料本轮重新取回，网络详情标出 312，公告说明其替代 300 且为新部署；
引用及获取时间保存在验证清单。**这些资料和本次 RPC 观察都不等于已经验证现有
SDK / EraVM 账户 / paymaster 的全部执行兼容性，不能仅替换一个常量就上线。**

## 当时建议（历史，不作为当前排期）

以下保留12月24日的建议，不覆盖12月25日已接受的方向。
当前以[B2B产品目标](./32-b2b-agent-payment-product-plan.md)、
[版本计划](./24-next-release-roadmap.md)和[PLANS.md](../PLANS.md)的E1为准，
不将此处的EraVM部署/验收建议当作已批准操作或独立路线。

1. **网络兼容门槛**：核实当前 Era 执行模型、SDK、账户部署、签名/权限、paymaster
   及 L1 路由；提出显式的新网络支持方案。保留旧 300 的 wallet/workflow identity，
   不把历史记录重标为 312。不先自动迁移或重部署。
2. **最小 CLI 真链任务**：在确认兼容的测试链上，针对明确的钱包与收款地址，
   预览/估算后给出金额、gas 上限及是否需部署；获批后执行一笔最小 ETH 转账，
   保存 receipt/envelope，验证重复调用不会再次发送。再做 ERC-20。
3. **ZK 原生验收**：逐项验证 sed-lite、权限拒绝和 paymaster；缺什么才部署什么，
   不先把旧测试资产一套重部署。
4. **商业支付最小闭环**：将 request ID / 外部幂等键、链、资产、最小单位金额、
   收款方与执行记录绑定；验证到账和失败/未知/重组边界，区分已提交、链上执行成功、
   已核验付款和最终性。具体数据模型/API 变更应先评审，不在基线任务中偷偷更换架构。
5. **Agent 验收**：先让 CLI/SDK/MCP 完成相同支付任务；如需付费模型，再确认预算，
   按固定任务集衡量成功率、人工介入次数和恢复结果，而非把 mock 测试当实测。

当前交付是**已建立的只读基线和清晰的执行/支付阻塞项**，不是两条产品主线已完成。
