# Era Testnet 312：新开发目标与验收边界

日期：2026-12-24。当前工作区开发改动，包版本仍为 `1.1.0`，尚未发布。
首轮接入独立网络、切换新建默认并建立只读基线；后续经批准完成一次小额 SDK 充值，
见下文独立记录。不是资金或账户的自动迁移，也没有启用未经验证的 CLI bridge。

## 网络身份

官方 [网络参数](https://docs.zksync.io/zksync-network/zksync-era/network-details) 与
[2026-11-20 公告](https://www.zksync.io/blog/zksync-era-testnet-chain-312)
说明新 Era Testnet 是 Ethereum Sepolia 上的全新部署，不是旧 300 的改名。

| 用途 | 本项目 chain key | Chain ID | RPC 配置 |
| --- | --- | --- | --- |
| 新开发 / 新测试 | `zksync-era-testnet` | 312 | `ZKSYNC_ERA_TESTNET_RPC_URL` |
| 旧测试记录 | `zksync-sepolia` | 300 | `ZKSYNC_SEPOLIA_RPC_URL` |
| 主网，不在本轮测试范围 | `zksync-era` | 324 | `ZKSYNC_ERA_RPC_URL` |

312 官方默认值：

```text
RPC:      https://rpc.zksync-era-testnet.zksync.dev
Explorer: https://block-explorer.zksync-era-testnet.zksync.dev
L1:       Ethereum Sepolia (11155111)
Currency: ETH
```

- key、数字 ID、数字字符串均可解析到独立 registry entry，使用各自 RPC override。
- 新的 `setup` 和无现有 config 的 `wallet create` 默认选 312。
- 已有 config 优先，不被 `setup` 自动覆盖；本机原主网默认没有改动。
- 钱包/session、workflow、支付请求与部署历史保留原链身份；不能只把 `300` 改成 `312`。
- 新链没有自动继承旧链的 ETH、token、paymaster、hook、router 或 AA 部署。
  在 312 查不到旧地址的代码，不证明旧链合约被删除或旧交易失败。

## 当前能力，不把只读通过当作执行通过

| 能力 | 状态 |
| --- | --- |
| 独立 registry、RPC env、新建 setup / session request | 已接入并有回归 |
| SDK 6.21.2 网络、L1、桥地址发现、Era 账户信息查询 | 真链只读通过；无需升级依赖 |
| wallet provider 原生余额、agent tool / 打包 CLI 系统合约读取 | 真链只读通过 |
| 错链拒绝，旧300与新312钱包元数据隔离 | 本地回归及真链 CLI 拒绝通过 |
| 原执行网络的 receipt / envelope reader | 312 本地回归通过；未用新交易验收 |
| 一次明确授权的 Sepolia→312 原生 ETH SDK 充值 | L1/L2 回执及到账已核验；不是 CLI bridge 验收 |
| 原生 / ERC-20 转账、sed-lite 部署/授权、paymaster | 未做本轮真链执行验收 |
| Agent Payment 到账与恢复闭环 | 未验收；本地 `paid/confirmed` 不等于商户到账 |
| 默认 DeFi / bridge provider | 312 明确拒绝，错误 `ERA_TESTNET_DEFI_NOT_VALIDATED` |

DeFi 门禁在默认 provider factory 的缓存/实例化、signer 读取前执行。
显式注入的自定义 provider factory 不由此门禁包办校验，需自行建立网络/能力边界。
wallet 的通用转账/部署并未整体禁用，仍使用既有权限与 chain guard；**能调用不代表已验收**。

SDK 桥发现的 `erc20L1`、`wethL1`、`wethL2` 为零地址，而 shared bridge 有地址。
因此不能照搬旧 CLI deposit 参数。312 funding guidance 指向 Sepolia→Era Testnet 的
官方 portal 人工检查路径，不推荐未验收的 CLI deposit/bridge，也不落入主网资金路径。
这不是 portal 充值成功或整个 bridge lifecycle 验收通过的证明。

## 公共配置与只读复现

使用当前 checkout、Node 24 和仓库指定 pnpm；已发布 npm 版本不包含本轮改动。
不要把真实 `.env` 整份打印、复制进报告或提交。

```bash
# 可选；不指定时使用 registry 中的官方默认端点
export ZKSYNC_ERA_TESTNET_RPC_URL=https://rpc.zksync-era-testnet.zksync.dev

pnpm baseline:testnet -- --era-chain-id 312
pnpm baseline:testnet -- --era-chain-id 312 --output /tmp/zk-agent-era312-$(date -u +%Y%m%dT%H%M%SZ).json
```

输出使用排他创建，拒绝覆盖。`collectionOk: true` 只表示读取完成；必须另看
`productAcceptance`、`paymentAcceptance` 和 `blockers`。

- 新链公共资产配置使用 `.env.example` 中独立的 `ZKSYNC_ERA_TESTNET_*`。
  这些资产字段供 baseline 采集，不会自动变成 provider 的已验证部署或启用 DeFi。
- baseline 选312时不继承旧 RPC、token、router、paymaster 或 hook。
  缺少新 RPC 配置时选官方内置值，不是请求失败后的自动 endpoint fallback。
- 公共探测地址优先 `ZKSYNC_ERA_TESTNET_WALLET_ADDRESS`；未设置可沿用旧
  `ZKSYNC_SEPOLIA_WALLET_ADDRESS` 作为**只读地址**，报告记录来源，不迁移钱包。
- L1 沿用 `ETHEREUM_SEPOLIA_RPC_URL` 及其公开 token 配置；不增加通用 L1 钱包执行支持。
- 当前旧部署脚本和 smoke 配置仍绑定300，尤其 `account-profiles`、
  `paymaster-test-assets` 的 deploy 工具。**不要直接运行它们向312部署**。
- `zk-agent defaults` 中已有的 validated 部署/路由仍是其标明网络上的历史目录，
  不是312已通过的默认资产或执行证明；不能照抄地址当作新链配置。

无 config 时新请求已默认312，但本机有旧 config，应显式选择链。以下只创建待审批请求，
不等待浏览器、不签名；执行前仍需操作者决定新钱包/session 范围：

```bash
pnpm zk-agent --json wallet create --name era312-dev --chain zksync-era-testnet
```

本轮没有运行上述真实钱包创建命令。测试只在隔离临时 HOME/storage 中创建请求。
不要为切默认而盲目执行 `setup --force`：它会覆写已有配置。

## 2026-12-24 的新证据

- [10:45 UTC baseline](./evidence/network-readonly/2026-12-24-era312-baseline.json)：
  Ethereum Sepolia 为16次、Era为8次只读请求；链与 block hash 重查通过。
  同一公共地址 L1 有 `0.366098924526769684 ETH`、`59 USDC`、`0 USDT`；
  312 有 `0 ETH`，新链 token/app 配置均未设置，未继承旧配置。
- [SDK / 产品接入及本地验证](./evidence/network-readonly/2026-12-24-era312-integration.json)：
  SDK 使用14次只读 RPC；产品 probe 再以10次只读 RPC 验证 provider、tool、打包 CLI。
  `getAccountInfo(address)` 调用的是有代码的系统 deployer `0x…8006`，
  不是拿无代码地址的空调用当成功。返回 AA version 0 / nonce ordering 0
  仅是该地址的查询结果，不是 sed-lite / AA 执行验收。
- 早前 [基线说明](./29-testnet-baseline.md) 和四份历史 network-readonly JSON 不回写。
  其中“312未注册”等描述属于之前检查点；旧验证文件的 source digest 不代表当前源码。

上述只读检查点的实链请求都没有加载私钥、session 或全局 config；未签名、广播、充值、部署，
没有调用付费模型。只检查这个公开地址，不声称已检查全部本地钱包或其 signer 控制权。

## 后续经批准的小额充值：已到账

2026-12-24 `11:17:36 UTC` 广播，`11:20:11 UTC` 完成两端执行核验。
这是一次独立的 SDK 操作，不是旧300充值路径复用，也没有解除312 DeFi 门禁。

- 用户批准：从 Sepolia11155111 向312同地址转入 `0.05` 测试 ETH，
  L1+L2 手续费上限 `0.005` 测试 ETH，最多扣款 `0.055`。
- 地址：`0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`；本地测试私钥对应地址已匹配。
- 通过官方312 RPC 发现 Bridgehub `0xF49C690785b9fE5261d786237348A66896e2F477`，
  并在 Sepolia 核对 `getZKChain(312)` 与312发现的 main contract 一致、base token 为 ETH、
  桥代码存在。SDK6.21.2 原生 ETH 走 `requestL2TransactionDirect`，无需旧 ERC20/WETH 桥。
- 未签名 payload 与签名后解码均核对：L1 chain11155111、L2 chain312、本金、
  收款与退款地址、无额外调用或部署、固定 gasPrice 与费用上界。签名前重新估算、模拟通过。
- L1 交易：`0x558970b38d9fd115a3e22a1c0a27f3cb1ac5d8fe9676dcb7ab450dcec205f752`，
  block `12402608`，status1；观察时11次确认。
- 从 L1 priority event 解析 L2 交易：
  `0x23331e9804e49fbb08de16b4cf03c4aaa0a655ace443d55b3800707394715675`，
  block `52598`，status1。核对 sender、recipient、value、空 calldata 及两端区块 hash。
- 312 余额由0变为 `0.050114014730650436 ETH`，含 `0.000114014730650436 ETH`
  未用完的 L2 预付费用退款。L1 收据区块余额为 `0.315914222850728946 ETH`。
- L1 实际 gas费 `0.000001511097811886 ETH`，L2 执行费 `0.000069175847578416 ETH`，
  合计 `0.000070686945390302 ETH`。源扣款、目标增量、退款与费用账目一致，低于批准上限。
- 持久化排他 intent 和签名 hash 后，只签名、广播各一次；无自动重发，不保存签名原文或密钥。
  [公共交易与验证证据](./evidence/network-funding/2026-12-24-era312-deposit.json)。
- [充值后只读基线](./evidence/network-funding/2026-12-24-era312-after-funding-baseline.json)：
  再次独立采集并重查两端链/区块身份；余额与收据核验一致，L1 USDC 仍为59、USDT 为0。

这只解除该 EOA 的测试 gas 缺口。不等于协议最终性、CLI bridge、sed-lite/session、
paymaster 或 Agent Payment 商户到账闭环验收，也不授权后续转账或部署。

## 2026-12-24 路线复核：下一笔部署暂停

本文件记录的是312接入与历史预检，不再把“马上部署 EraVM账户/Hook”当自动下一步。
[路线评估](./31-zksync-roadmap-assessment.md)及[ADR-0002](./adr/0002-zksync-os-capability-boundary.md)
确定先验证OS/EVM与账户能力边界；方案B已于2026-12-25获批准，目标转为[B2B支付主线](./32-b2b-agent-payment-product-plan.md)。
该批准不包含部署/写链。312资金/证据保留，不切默认、不搬迁账户。
下文的部署费用只是历史提案，**从未获得部署授权，现处于暂停状态**。

## 合约开发第一批：只读部署预检

不是升级旧300合约地址：当前 `sed-lite` 是直接部署的单账户实现，本轮不做代理 implementation
升级，也不改动 Solidity 业务逻辑。先验证现有账户及策略 Hook 在312的部署可行性。

```bash
# 仓库根目录，Node24 / 仓库指定 pnpm；不需要私钥。
pnpm --filter @zk-agent/account-profiles compile:eravm
pnpm test:era312-contracts
pnpm preflight:era312-contracts -- --chain-id 312
# 可保存到新的路径；拒绝覆盖。
pnpm preflight:era312-contracts -- --chain-id 312 --output /tmp/era312-contract-preflight.json
```

`artifacts/` 是 Git 忽略的本地编译产物，不应假设新 checkout 自带；缺失/格式不符会在 RPC 前
失败。编译、估费不需要导入会自动解析真实私钥的旧部署 config。只筛选 baseline 已有公共
环境字段，优先使用 `ZKSYNC_ERA_TESTNET_WALLET_ADDRESS`；也可沿用已充值的公开
`ZKSYNC_SEPOLIA_WALLET_ADDRESS` 作为明确的 owner/deployer 输入，不迁移其 session。
RPC 只使用新命名空间或312内置默认，不继承旧 RPC/部署地址，不允许主网或旧链 ID。

2026-12-24 `11:29:55 UTC` 的 [真实预检](./evidence/contract-preflight/2026-12-24-era312-contracts.json)：
55 个 Solidity 文件编译成功；RPC15次，两端链 ID312/11155111 及采样区块 hash 复查通过。
`create2Account` factory `0x0000000000000000000000000000000000010000` 与原生 deployer
`0x0000000000000000000000000000000000008006` 均有代码，四个独立估算成功。
账户 factoryDeps 包含对应 EOAValidator 及账户 bytecode；记录 artifact SHA256、EraVM bytecode
hash、构造参数、部署调用及依赖 hash，不写入完整依赖 bytecode、私钥或凭证 RPC URL。

| 合约 | 现有部署方式 | 带缓冲费用提案（测试 ETH） |
| --- | --- | ---: |
| sed-lite Account（含内部 EOAValidator） | `create2Account` | 0.00056052932 |
| NativePerTxLimitHook | 原生 `create` | 0.0000585301275 |
| TargetAllowlistHook | 原生 `create` | 0.0000883983425 |
| TargetSelectorAllowlistHook | 原生 `create` | 0.000163605715 |
| 四项独立提案合计 | 不是批次模拟 | 0.000871063505 |

缓冲分别为 gas limit 和 maxFeePerGas 的130%，不是未来费用保证、交易强制上限或授权。
命令 exit0 / `preflightOk:true` 只表示当前估费与资金观察通过。未部署，未验收 AA、权限拒绝、
paymaster 或 Agent Payment；原312 DeFi 门禁保持。旧 `deploy:*` 脚本仍不能用于312。

历史建议（现暂停、未获批准）：首批部署仅做 Account + NativePerTxLimitHook，当时报价提案合计
`0.0006190594475 ETH`；需另行确认手续费上限，执行前复核 owner、nonce、预测地址和费用。
其后再单独审批账户资金、Hook启用与最小转账。不要在未获授权时顺带部署三种 Hook、token、
paymaster 或给其充值。测试覆盖参数/错链、缺依赖、无代码入口、低余额、RPC错误脱敏、快照变化
和输出拒绝覆盖，并接入 `test:release-scripts` 持续门禁。
[编译、测试与源码摘要记录](./evidence/contract-preflight/2026-12-24-era312-validation.json)。

## 若批准继续312写链：最小真实验收候选

以下只是保留的条件性候选，不是当前E1批次。VM/account方向已于2026-12-25批准；
只有明确选择312用途并另获操作预算后，
才按产品任务推进，不先重部署全部历史资产：

1. 明确312钱包/授权方式，做必要的执行兼容性与费用估算；提出单次及总预算。
2. 操作者批准资金来源、预算和交易后，建立最小原生转账基线：
   preview → policy → 原请求ID广播 → receipt/envelope 查询与恢复。
3. 按任务所需逐项接入 sed-lite / 权限 hook / 最小 paymaster / 测试 token，
   每项独立记录312部署身份、费用与成功/拒绝场景。
4. 贯通 Agent Payment 请求、幂等键、受保护执行 journal 与商户到账核验；
   验证失败/未知结果不重付，再谈商业支付验收。
5. 如付款任务确需swap/bridge，再独立验收所需路线及生命周期，不自动扩展DeFi。

12月24日证据时点该312测试EOA已有上述gas；此处未重查当前余额，后续写入/部署仍需独立预算和授权。
只读接入阶段未动用测试币；后续只执行了上述已批准充值，未改变全局默认或替换加密钱包。
