# E2.13–E2.14 — OS 原生币/ERC20 付款操作与私钥边界

这是开发中的 **2.0.0 目标路径**，不是已发布的新版本，也不是企业托管钱包。
仅支持显式选择的 OS candidate `8022833`、专用测试 EOA，以及原生 ETH 或精确配置的 ERC20。
E2.14 接通 ERC20 本地监督入口与离线异常恢复，不代表真实代币验收。
E2.16 的权限拦截记录保留；随后另行批准的 E2.17 已完成最小 ZKTEST 部署、1.25枚付款与
原ID恢复/重放验收，见[实链基线](./43-os-erc20-test-asset-baseline.md)。该批使用一次性诊断
宿主读取获准既有测试key，不是下面 Keystore/TTY 产品路径的实链验收，也不新增产品 dotenv 私钥入口。
复用现有 v3 journal / protected submission / original-ID recovery；不切换 Era312、
不注册默认 OS WalletProvider、不自动迁移旧钱包、不接通 MCP 自批准。

本批尚未发布。下面的 `zk-agent` 是目标打包入口；当前从源码使用时，在包含
根 `package.json` / `pnpm-workspace.yaml` 的仓库目录，把它替换成 `pnpm zk-agent`：

```bash
pnpm zk-agent workflow evm-signer --help
```

不要期待已经安装的旧发行版自动拥有这些新入口；本批不执行全局升级或发布。

## 1. 私钥保护与明确不保证的事项

新签名凭证使用已安装 ethers 的标准口令加密 JSON Keystore：

- 默认文件 `~/.zk-agent/os-signers/<name>.json`；`ZK_AGENT_STORAGE_DIR` 仅选择存储根目录。
  自定义根目录请放在版本库外；不要提交 Keystore，即使它已经加密。
- 独立强口令，至少16字符；不落盘，不进入 argv、环境变量、Agent JSON、日志或付款 journal。
- **不使用**旧存储目录内的 `.encryption-key` 解锁新 OS Keystore。旧钱包和 journal
  的存储机制保持不变，不能将这次改动描述成全部历史钱包的安全迁移。
- 不要复用已经保存在旧明文/同目录主密钥存储中的私钥来宣称获得独立保护；旧副本仍然存在。
  使用新建的专用测试 EOA，仅保留必要测试资金，不导入主钱包。
- 导入/解锁只接受本地 stdin 与 stderr 均为交互终端的隐藏输入；没有 `/dev/tty` 自动回退。
- Keystore 根/子目录检查当前属主及 `0700`，凭证文件检查当前属主、单一硬链接及 `0600`；
  拒绝符号链接端点、非普通文件与超大文件。异常时拒绝，不自动 chmod 或覆盖旧文件。
- 首批要求能执行 POSIX 属主/权限及 no-follow 检查的本地文件系统；不宣称 Windows、
  NFS 或分布式锁支持。不抵抗同用户恶意进程、root、调试器或受控依赖。
- 解锁后只返回一次签名句柄，付款结束即释放引用；不缓存口令或维持长期解锁服务。
  JavaScript 字符串/ethers 对象不保证确定性内存清零。
- EOA 私钥不是链上限额或限定链的 session key；应用策略不能约束持钥者在其他入口签名。
  Agent 若拥有同用户下不受限制的 shell/PTY/文件权限，人工终端并不是强隔离。

后续 B2B 无人值守资金应使用能独立强制策略的外部签名/授权边界；本批不实现或冒充它。

## 2. 显式导入与检查

由操作员在本地终端执行，不把私钥/口令发给 Agent：

```bash
zk-agent workflow evm-signer import --name os-test
zk-agent --json workflow evm-signer show --name os-test
```

导入依次隐藏询问测试私钥、独立口令和口令确认。没有 `--private-key`、`--password`、
`--yes`、JSON 或环境变量秘密入口。返回的只有公开地址、名称和格式；不回显秘密。
已有同名文件绝不覆盖。若持久化报错，先 `show` 检查是否已发布成功，不删除文件重试。
旧 `wallet signer attach` 的历史参数不因本批被移除，**新 OS 路径不要使用它**。

## 3. 非秘密配置：一份配置固定一笔付款

手动准备 `os-payment.json`。以下地址、ID、nonce 和费用仅为示例，**不是实时参数或资金授权**。
将 sender 替换为 `evm-signer show` 地址；独立核实收款地址、RPC、余额与费用参数。
配置仅放公开 RPC；URL 不接受用户名、密码、query 或 fragment，也不要在路径中放服务凭证。
配置文件必须是当前用户拥有的普通文件，不能允许 group/other 写入。

```json
{
  "schemaVersion": 1,
  "rpcUrl": "https://zksync-os-testnet-alpha.zksync.dev/",
  "signerName": "os-test",
  "paymentPolicy": {
    "id": "os-native-policy-001",
    "requestId": "os-native-example-001",
    "chainId": 8022833,
    "sender": "0x1111111111111111111111111111111111111111",
    "recipient": "0x2222222222222222222222222222222222222222",
    "amount": "0.000001",
    "asset": { "kind": "native" },
    "maxGasFeeWei": "60000000000000",
    "confirmation": "testnet-inclusion-only"
  }
}
```

这是精确宿主策略，不是 Agent 传来的权限。拒绝未知字段；ERC20 必须完整指定资产 pins，见第8节。每笔真正的新业务
付款才使用新 requestId；未知结果不能换 ID、signer、目录或 journal 来重付。
显式 `--config` 路径以及 `evm-signer` 命令**完全不加载 dotenv**，也不发现旧钱包或默认 RPC。
无 `--config` 的已有 trusted-host SDK/tool/MCP 接口与权限要求不变。

## 4. 保留 → 预览 → 预检 → 人工批准与提交

首次保留原始请求；`walletName` 是 journal 标签，不会加载旧钱包记录：

```bash
zk-agent --json workflow evm-start --config ./os-payment.json --input '{"requestId":"os-native-example-001","walletName":"os-test","from":"0x1111111111111111111111111111111111111111","chainId":8022833,"goal":{"intent":"send-native","to":"0x2222222222222222222222222222222222222222","amount":"0.000001","paymaster":{"mode":"none"}},"nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
```

无 RPC、签名或批准的预览：

```bash
zk-agent --json workflow evm-run --config ./os-payment.json --input '{"requestId":"os-native-example-001","nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
```

显式只读预检，不解锁、不写 journal、不消耗 attempt：

```bash
zk-agent --json workflow evm-check --config ./os-payment.json --input '{"requestId":"os-native-example-001","nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000"}'
```

预检只观察 pending 链/EOA code/nonce/原生币可支付性，并收尾复核链与本地请求。
不是 gas 估算、执行模拟、余额/费用预留或商户认证；pending 多次读取不是原子快照。
费用与 nonce 均须显式指定；预检失败后原请求仍可在**未尝试提交**前修正费用再预览。

由操作员在本地交互终端执行提交：

```bash
zk-agent --json workflow evm-run --config ./os-payment.json --input '{"requestId":"os-native-example-001","nonce":0,"gasLimit":"60000","maxFeePerGas":"1000000000","maxPriorityFeePerGas":"1000000","broadcast":true}'
```

命令再次预检，在 stderr 显示链/RPC/发送者/实际收款者/资产与金额/最小单位金额/native value、费用最大暴露、完整交易字段、
未签名 hash 和策略 digest。操作员核对后输入屏幕显示的 `approve <hash末8位>`，再隐藏输入口令。
JSON stdout 只包含结果或脱敏错误，审批和口令不在 JSON 中传递。

- 非 TTY、拒绝审批、错误口令、解锁地址不匹配均发生在不可重试屏障**之前**；不签名、不发送，
  不改变请求的未尝试状态。审批拒绝后也不要删除原请求。
- 提交屏障内重新核对完整精确审批绑定，再重复 pending 检查，核对签名内容与发送者，
  **先持久化签名交易 hash，再最多广播一次**。不自动填费、重试、轮询或等待入块。
- 屏障之后任何失败都可能被保守记为 unknown，即使尚未广播。保留证据并进入恢复；
  不将“没有成功返回”理解成“可以再发”。
- 人工批准不是 receipt、商户到账或 L1 finality；`paymentVerified` 等仍为 false。

## 5. 原 ID 状态与只读恢复

本地状态不读 Keystore、不解锁、不联网：

```bash
zk-agent --json workflow recovery-plan --config ./os-payment.json --request-id os-native-example-001
```

需要时由操作员显式批准对原 hash 的只读查询：

```bash
zk-agent --json workflow recovery-plan --config ./os-payment.json --request-id os-native-example-001 --query-receipt --include-payment-evidence
```

只使用配置中的 RPC，复用已有完整 receipt/envelope bookend 收集器；没有签名、重发、清锁或迁移。
`observed-canonical-inclusion` 只说明当前节点观察到匹配入块；当前配置不是历史审批的认证证明。
`approvalBindingVerified:false`、`paymentVerified:false`、`finality:not-assessed` 和
`resubmissionAllowed:false` 保持不变。不要改配置假装旧付款有了新的授权。

| 情况 | 操作 |
| --- | --- |
| 未批准 / 错口令 / 地址不匹配 | 修正本地输入后仍使用原 ID；先确认状态仍为 reserved/prepared |
| 提交结果未知 / 回执丢失 / 进程中断 | 保留原 ID、hash、journal 与 claim/lock，先本地恢复，再显式只读查询 |
| receipt 未找到 | 不是未广播证明；不重付，不自动清锁 |
| 入块成功 | 只是测试网包含观察，继续独立核对商户/业务/最终性 |
| 口令或备份丢失 | 不提供后台找回私钥；依赖操作员自己的独立备份 |

## 6. 备份与本批验收

离线备份加密 Keystore，口令独立保管；不要把二者放在同一备份或发送给 Agent。
先用无资金测试凭证在隔离目录演练 `show`/解锁，不在恢复演练中付款。
付款恢复还需保留完整存储根及原配置（包括 journal、claim/lock 和现有 journal 加密主密钥）；
这些备份涉及旧钱包资料，不能误当成只含新 Keystore 的独立保险箱，也不能用旧备份回滚来重付。

本批自动验收使用临时目录、随机生成的无资金测试密钥、模拟 HTTP 与终端输入；
覆盖打包 CLI 的成功/回执丢失、拒绝/错口令、同 ID 恢复与重放拒绝。
本批没有真实 RPC、真实账户密钥访问、资金操作、代币部署、发布或新的链验收。
E2.14 的 ERC20 离线验证见下文；E2.17 单次宿主实链成功路径见第9节，Keystore/TTY与真实异常恢复仍需单独验收。

## 7. 接口与Agent指南

仓库新增 [OS专项skill](../skills/zk-os-payment/SKILL.md)，不能用旧缓存里的Era signer
指引替代。公开SDK的独立只读恢复reader与MCP权限说明、SDK声明交付、已修复问题和仍缺少的
B2B业务工具见 [接口Review](./41-interface-mcp-skills-review.md)。这些补齐不增加MCP解锁、
人工审批代答或真实链权限；CLI `--config` 不是MCP JSON字段。

## 8. ERC20：精确资产配置与恢复验收边界

不按 `USDC`/`USDT` symbol、旧链地址或 token registry 默认选择资产。
将第3节配置的 `paymentPolicy` 中 `amount` 与 `asset` 替换为以下结构，其他字段保持
与该笔真正新付款一致；这不是独立配置文件：

```json
{
  "amount": "1.25",
  "asset": {
    "kind": "erc20",
    "address": "0x3333333333333333333333333333333333333333",
    "decimals": 6,
    "runtimeCodeHash": "0x5e3ce470a8506d55e59815db7232a08774174ae0c7fdb2fbc81a49e4e242b0d6"
  }
}
```

以上地址、6位精度和 hash 是**离线合成示例**，hash 来自 mock code `0x60006000`，
不代表该地址有部署、具有 ERC20 语义或为官方稳定币。没有可据以宣称本网络官方
USDC/USDT 的本批核验记录；部署测试 token 也必须另行批准并明确标为自部署资产。

相应地，将首次 `evm-start --input` 的 `goal` 替换为下方结构；`requestId`、发送者、链、
nonce 和费用仍须精确提供。只针对真正的新业务付款选择新 ID，不能替换未知结果：

```json
{
  "intent": "send-token",
  "to": "0x2222222222222222222222222222222222222222",
  "amount": "1.25",
  "tokenAddress": "0x3333333333333333333333333333333333333333",
  "decimals": 6,
  "paymaster": { "mode": "none" }
}
```

后续 `evm-run` 预览、`evm-check`、人工批准、Keystore 解锁与恢复命令不变。
审批明确区分 `recipient`（实际收款者）和 `transaction.to`（代币合约）；显示资产合约、
`decimals`、`runtimeCodeHash`、`amount`、`amountBaseUnits`（例中1250000）、
`valueWei:0` 与 ETH gas 上限。symbol 不作为资产身份展示或授权依据。

- token runtime 在人工审批前只读检查，提交屏障内签名前再次检查。
- 只读检查返回 `tokenBalance:not-assessed`、`executionSimulation:not-performed`。
  没有查询 token 余额/allowance，没有执行模拟或保证 transfer 的返回语义。
- runtime hash 不是 proxy 实现/storage、发行方、精度真实性、黑名单/手续费/可升级行为证明；
  这些由独立资产核实承担，不能将 pending-checks-passed 称为可用稳定币验收。
- 测试用 Transfer event 与精确 calldata 核验只是节点观察；即使匹配也不代表商户结算。

| 恢复观察 | 含义与处理 |
| --- | --- |
| `receipt-not-found` | 保留原 hash/ID/锁；不是未广播证明，不重付 |
| `included-reverted` | 交易回滚观察，不是自动重发授权 |
| `included-success` + `token-event-missing` | 可能无对应事件、错误金额/收款者/合约；不得报到账 |
| `ambiguous-token-events` / envelope `mismatch` | 保留完整证据，人工核查，不自动选择有利事件 |
| `inconsistent` / `WORKFLOW_EVIDENCE_INCONSISTENT` | 节点 canonical/bookend 证据不一致，不推断最终状态 |
| 链不符 / RPC失败 | 脱敏错误即停止；不自动切RPC、解锁、重发或改写 journal |

离线验收覆盖打包 CLI 的 native/ERC20 成功与丢失确认，以及上表恢复矩阵。
所有恢复保持原 journal/hash/lock 不变，不解锁、不签名；同 ID 再提交被拒绝。
`paymentVerified:false`、`assetIdentityVerified:false`、`resubmissionAllowed:false`、
`finality:not-assessed` 均不能被成功 receipt/event 改成商业付款已完成。
本地证据见 [E2.14验证记录](./evidence/evm-capability/2026-12-26-e214-erc20-operator-recovery-validation.json)。

## 9. 最小测试资产：受限实链基线已建立

E2.17已按另行批准的测试key、合约、金额和费用边界完成一次部署与一次付款。
OS chain8022833上的实际合约为 `0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0`，
ZK Agent Test Token / ZKTEST，6位精度，构造时发行1,000,000枚给原测试账户，无外部mint。
实际runtime（含immutable精度）、metadata/supply/初始余额与源码匹配；随后沿现有公开v3
protected payment API向用户收款地址转入1.25枚，原ID恢复included-success，重放被拒绝。
完整地址、hash、区块、费用和非秘密asset配置见[实链基线](./43-os-erc20-test-asset-baseline.md)。

这不是USDC/USDT或稳定币承诺。采用现有测试key的一次性宿主，不代表上述Keystore/TTY
产品签名流程已实链验收：未提供独立口令，未创建Keystore，也未宣称旧凭证安全迁移。
本次仅经批准收紧`.env`到0600，不把密码保存在`.env`，不放宽产品秘密输入边界。

本地token验证仍可独立运行（已安装Anvil；不安装依赖、不连接测试链）：

```bash
pnpm --filter @zk-agent/paymaster-test-assets test:token:local
```

脚本内存编译现有源码，Anvil仅loopback/chain31337，空临时cwd/HOME、不fork外链或读真实
密钥；10个行为场景、含父测试11个Node测试通过，结束清理。该本地测试本身不是OS验收。
[E2.15未签名准备](./evidence/contract-preflight/2026-12-26-e215-minimal-token-deployment-preparation.json)
及E2.16签名前停止记录均保留，不将旧预测地址/nonce/报价作为新的交易许可。

`workflow evm-run --config`仍是付款入口，不支持合约创建。不要把部署字节码塞进付款配置，
不要运行旧dotenv/旧网络标签部署脚本绕过边界。E2.17的55次读RPC、2次签名/广播已结束，
费用合计0.000078857390567测试ETH（批准上限0.0004）；授权已消耗、不继承余量。
保留原始claim/journal/hash，不重付、不重复部署。新付款/异常实链测试需新有界授权。

## 10. E2.19：真实终端与崩溃恢复，不等于实链验收

新增显式 `pnpm --filter zk-agent-cli test:os-payment-pty` 验收，使用真实 POSIX PTY、
构建后 CLI 和 Python3 标准库；不伪造 TTY 属性，不增加 CLI 运行依赖。六项测试覆盖
native/ERC20 成功、响应丢失、广播后 SIGKILL；冷进程保留原 hash/锁并拒绝重放。
隐藏输入、Unicode 口令、终端属性恢复、拒绝、错口令与 Ctrl+C/SIGTERM 也已验证。
这些仍是临时无资金密钥/模拟 RPC，不是实链成功或 Agent 可代答真实终端审批。

解锁期间取消现在保留 `OS_PAYMENT_INPUT_CANCELLED`；终端读取失败保留
`OS_PAYMENT_TERMINAL_FAILED`，不再全部误报为密码错误。二者均不消耗付款 attempt。
[实链验收手册](./44-keystore-tty-live-acceptance.md)列出人工导入、正常付款、异常恢复、
新资金授权和发布停止线。原实链 grant 已消耗；不会因测试通过自动解锁或签名。
