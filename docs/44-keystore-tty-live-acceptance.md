# Keystore / TTY 实链与异常恢复验收

日期：2026-12-26。native 正常路径与 ERC20 ACK 丢失后的原 hash 冷恢复均已取得操作员测试链验收结果，公开 ERC20 审计匹配。**本批额度全部用完，不再查链或付款；尚不授权发布**。**不等于商业结算或最终性，不授权发布**。
本文件接续 [OS 操作指南](./40-os-payment-operator.md)，不替代资金授权。

## 当前完成与缺口

- 真实 POSIX PTY 已覆盖构建产物 `dist/index.js`（不是新 npm 安装包验收），而不只是
  伪造 `isTTY`/输入事件：隐藏导入、独立口令、
  Unicode 输入、精确审批、错口令、拒绝、Ctrl+C/SIGTERM 中断及完整终端属性恢复。
- native/ERC20 各覆盖成功、广播响应丢失和广播后 SIGKILL；冷进程按原 ID/hash 恢复，
  保留 `submitting` 与已持久化 hash，拒绝重放；未找到/reverted/RPC 失败不解锁或改 journal。
- 以上使用临时随机无资金密钥和禁止真实网络的模拟 RPC；**不是 Keystore/TTY 实链通过**。
  没有新增生产故障开关、Agent 自动批准或从 `.env` 读 OS 私钥的入口。
- E2.21 交付 source-only ERC20 一次性异常响应宿主，封存公开计划/源码、持久化尝试额度，
  只丢弃匹配的广播 ACK；真实 PTY + 模拟 RPC 验证不等于实链验收，详见第7节。

显式本地验收命令（POSIX + Python3 标准库，仅开发测试需要 Python）：

```bash
pnpm --filter zk-agent-cli test:os-payment-pty
```

这是单独的接受检查，不会把 Python 加入 CLI 安装/运行依赖，也不悄悄跳过不支持的环境。
既有 Node-only 测试与发布门禁不替代此项检查。

## 1. 操作员先准备独立口令

**导入步骤只供尚未导入者参考。E2.22 操作员已反馈导入完成，不要再次导入或覆盖。** 使用 Node.js >=24 和项目现有 pnpm，
在 Git 根目录构建当前代码；不要误用全局
已发布的旧 CLI。独立选择并保留测试存储根，不复用/回滚历史 E2.17 journal：

```bash
pnpm --filter zk-agent-cli build
export ZK_AGENT_STORAGE_DIR="$HOME/.zk-agent-os-tty-acceptance"
node packages/zk-agent-cli/dist/index.js workflow evm-signer import --name os-tty-test
node packages/zk-agent-cli/dist/index.js --json workflow evm-signer show --name os-tty-test
```

导入要由操作员在本地真实终端输入测试私钥和自己保管的独立口令；不要发给 Agent/聊天，
不要写入口令文件、`.env`、argv、JSON 或录屏。Agent 不能代答真实审批或解锁。
只能反馈公开的 signer 名称/地址。若已有同名 Keystore，先 `show`，不要删除覆盖。
加密导入不删除旧明文副本，也不抵抗 root/同用户恶意进程；绝不使用主钱包。
如果改用新 EOA，其资助/跨链也需要单独批准，本计划不包含资金迁移。

## 2. 新实链授权提案与原始边界（E2.22 已批准，进展见第8节）

以下只引用历史基线，**不是实时可用性、当前余额/费用或部署的重新核验**：

| 项目 | 提案边界 |
| --- | --- |
| 网络 | OS `8022833`；现有显式 RPC 快照，先重新核验官方网络资料与返回 chainId；不切 Era312/legacy300 |
| 发送者 | 历史测试地址 `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28`，Keystore 公开地址须完全一致 |
| 收款人 | `0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf`；地址由用户指定，不证明收款人所有权 |
| 正常路径 | 一笔真正新的 native `0.000001` test ETH 付款 |
| 异常路径 | 另行审查一次性故障宿主后，一笔真正新的 `1.25` ZKTEST 付款；不重复正常付款 |
| 测试资产 | 现有 `0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0`，6 decimals；先重新核验代码/余额/语义，不新增部署 |
| 历史 runtime pin | `0x720933c7aba8f6c7ccb2b6e1e485b480daafc3c765225127993f8ca1bf231220`；不是新观察 |
| 每笔费用上限 | 各 `0.0001` test ETH；两笔总 gas 不超过 `0.0002`，含 native value 最大支出 `0.000201` |
| 总次数 | 最多64次只读 RPC、2次签名尝试、2次广播尝试；每笔最多一次，不轮询、不重试、不替换 |
| 不包含 | 主网、真实稳定币、approve/无限授权、部署、旧钱包/旧请求迁移、自动充值或 npm 发布 |

先批准新的精确 grant，封存该次配置/应用/故障宿主摘要与一次运行 claim，再开始计数。
失败或中断也消耗该次授权；未用预算不继承，不能把 E2.17 剩余次数当作新授权。
实际 nonce、gasLimit、费用与余额必须来自获准的新只读观察，不照抄示例，不自动补费。
若费用/地址/链/asset pin 不匹配、预算不足或证据不一致，签名前停止并报告。
现有 ERC20 `evm-check` 不做 token 余额/执行模拟；实链宿主的额外检查不能伪称产品已有此能力。

## 3. 正常实链操作顺序

获得授权后，按文档40准备一份非秘密精确策略 `os-native.json`，以及只含公开交易字段的
`os-native-start.json`、`os-native-preview.json`、`os-native-submit.json`。
三者固定同一原始 requestId/nonce/费用；只有 submit 明确含 `broadcast:true`。
下列 shell 只读取公开 JSON，CLI 本身不接受 `@file`，绝不能借此传入秘密：

```bash
node packages/zk-agent-cli/dist/index.js --json workflow evm-start --config ./os-native.json --input "$(cat ./os-native-start.json)"
node packages/zk-agent-cli/dist/index.js --json workflow evm-run --config ./os-native.json --input "$(cat ./os-native-preview.json)"
node packages/zk-agent-cli/dist/index.js --json workflow evm-check --config ./os-native.json --input "$(cat ./os-native-preview.json)"
node packages/zk-agent-cli/dist/index.js --json workflow evm-run --config ./os-native.json --input "$(cat ./os-native-submit.json)"
```

`evm-check` 的 JSON 不含 `broadcast`。逐笔核对 stderr 上的链、sender、recipient、资产、金额、
费用暴露、完整交易与 hash 后，由操作员手动输入精确 approval token 和隐藏口令。
stdout 可单独保存为非秘密结果；stdin/stderr 必须仍是终端，不通过管道/自动输入替代审批。
拒绝/错口令/Ctrl+C/SIGTERM 必须发生在尝试屏障前；取消返回 `OS_PAYMENT_INPUT_CANCELLED`，
终端故障返回 `OS_PAYMENT_TERMINAL_FAILED`，不能伪装成密码错误，更不能触发签名重试。

## 4. 异常恢复如何验收

- 如另行批准实链前的取消演练，在真实终端中断一次解锁：验证终端恢复、原请求仍未尝试、
  零签名/广播。停止后重新取得执行授权，后续仍用原 ID；两笔提案不隐含额外取消/重试。
- 实链广播响应丢失/广播后进程退出需要**另行审查封存的一次性故障宿主**，由操作员继续
  手动审批/解锁，并验证故障只影响响应，不新增广播。当前 test preload/PTY driver **只供
  无资金模拟测试**，不能换成真实凭证就当实链宿主，更不能加入生产故障环境变量。
- E2.21 已交付并离线审查第7节的一次性 ACK 丢弃宿主，**未实链执行**，不包含实链
  SIGKILL 故障宿主。不能因实现通过就直接付款；仍需新的精确资金/只读授权。
  不通过改配置、关校验、删除 claim/lock、回滚存储、换 ID 或再次付款来制造“恢复成功”。
- 若自然发生未知结果，立即保留原 config、整个 journal/claim/lock 和已持久化 hash，停止
  付款。先本地读取，再在只读预算内查询；恢复命令不需要 TTY、Keystore 解锁或签名。

```bash
node packages/zk-agent-cli/dist/index.js --json workflow recovery-plan --config ./os-native.json --request-id ORIGINAL_REQUEST_ID
node packages/zk-agent-cli/dist/index.js --json workflow recovery-plan --config ./os-native.json --request-id ORIGINAL_REQUEST_ID --query-receipt --include-payment-evidence
```

查不到 receipt 不等于没有广播；RPC 失败/reverted 也不允许自动重付。原存储的 bytes/inode/
mtime/权限、原 ID/hash 应保持不变；重放要在解锁、RPC 或新签名前被拒绝。
真实异常批的结果若是 stopped/uncertain，保留原样，不改写为 accepted。

## 5. 验收证据与发布停止线

分别记录正常/异常路径的配置摘要、公开 signer 地址、原 ID/hash、实际 RPC/签名/广播计数、
费用与节点观察；禁止归档口令、私钥、raw signed bytes、TTY 录制或旧钱包秘密。
`paymentVerified`、`approvalBindingVerified`、`assetIdentityVerified` 仍为 false，
`resubmissionAllowed:false`、`finality:not-assessed`；入块不是商户交付/B2B/最终性。

[E2.19 验证记录](./evidence/evm-capability/2026-12-26-e219-keystore-tty-recovery-validation.json)与
[E2.21 宿主验证记录](./evidence/evm-capability/2026-12-26-e221-one-shot-host-validation.json)
只证明各自记录中实际执行的本地测试。实链 gate 未关闭前不发布；E2.18 的旧 tarball 仍是历史
检查点，不代表后续源代码已重新封包。实链验收后重跑完整发布门禁，再审查提交和申请发布。

## 6. E2.20：已批准的只读准备，不是付款授权

2026-12-26，用户反馈 `os-tty-test` 的公开 show 地址与历史测试 EOA 一致；Agent
未读取该 Keystore，也没有尝试口令。随后用户单独批准最多16次只读 RPC，**不等于批准
第2节两笔付款提案**，也不允许在这轮读取秘密或付款。

官方资料仍列出仓库记录的 OS8022833/同一端点。本轮封存一次性只读宿主，先通过10项
模拟故障/预算/端点/写方法拒绝检查，再完成16/16次真实只读调用，无重试/轮询/端点切换。

| 观察 | 本轮结果 |
| --- | --- |
| 固定区块 | 826252 / `0xc9b8c`，首尾区块字段一致 |
| 发送者 test ETH | 0.0479628839369582 |
| 发送者 / 收款者 ZKTEST | 999998.75 / 1.25（不是本轮新转账） |
| token 代码 | 1920 bytes、历史 runtime pin 匹配，decimals6 |
| pending nonce | 4，瞬时观察，不保留 nonce |
| 原生币 / ERC20 gas 估算 | 21165 / 34786 gas units，仅 pending 状态上的无签名假设 |

余额覆盖原提案的0.000201 test ETH最大敞口和1.25 ZKTEST，但不构成新的资金授权。
估算未固定最终 nonce/fee/gasLimit，不能直接当作未来执行参数或声称精确签名交易模拟。
真实付款前必须在**新的有界授权**内重新核对费用/nonce/余额/asset pin；不能在已耗尽的
16次额度外再查询。失败/未用额度也不结转。

[完整请求与结果](./evidence/evm-capability/2026-12-26-e220-readonly-payment-preflight.json)及
[本地验证/审计](./evidence/evm-capability/2026-12-26-e220-readonly-preflight-validation.json)。
E2.20 未解锁、签名、广播、部署或发布；只读诊断不是真实异常响应宿主。
E2.21 的后续实现/离线验收见下节，不能反写成 E2.20 已交付或已实链验收。


## 7. E2.21：source-only ERC20 一次性异常响应宿主

实现：`packages/zk-agent-cli/scripts/os-payment-acceptance.ts`。不进入 npm 的 `files`、
CLI dist/SDK/MCP/Skills，不添加生产故障开关、秘密参数或自动审批入口。
[离线验证记录](./evidence/evm-capability/2026-12-26-e221-one-shot-host-validation.json)。

### 公开计划与封存

`--plan` 指定**不含秘密**的 JSON，未知字段拒绝；不是旧 `.env` 或 Keystore 文件。
计划文件必须是当前用户拥有的普通单链接文件，不能是 symlink 或 group/other 可写。
公开计划与审计也应留在仓库外；不要把本机专用路径、凭证或临时产物加入提交。

| 字段 | 约束 |
| --- | --- |
| `schemaVersion` | 固定 `1` |
| `authorizationId` | 人工批准批次的公开标签；标签本身不授予权限 |
| `expiresAt` | UTC ISO 毫秒时间，如 `YYYY-MM-DDTHH:mm:ss.sssZ`；执行时尚未过期且剩余不超过24小时 |
| `storageDirectory` | 操作员选定的原 journal/Keystore 绝对规范路径；执行时必须与 `ZK_AGENT_STORAGE_DIR` 完全相同 |
| `auditDirectory` | 另一个绝对规范路径，与 storage 不嵌套；父目录已存在，目录/祖先无 symlink，最终目录 owned `0700` |
| `maxReadRpcAttempts` | `1..32`，提交和一次冷恢复**合计**额度，失败请求也占用；不支持重试/轮询 |
| `config` | 嵌入文档40的完整公开 `schemaVersion/rpcUrl/signerName/paymentPolicy`，不是文件名；只接受 OS8022833 ERC20 exact policy |
| `run` | 原 `requestId`、`nonce`、`gasLimit`、`maxFeePerGas`、`maxPriorityFeePerGas` 和 `broadcast:true`，不含其他字段 |

宿主进一步限制 token 数量不超过1.25、gas 最大敞口不超过0.0001 test ETH，且交易费用
不超过原 policy cap；这不是对任意资产价值的限制或真实稳定币授权。余额、资产语义、
实际 decimals/代码、nonce/费用须在**新的有界授权**内核验；既有产品 pending 检查不做
ERC20 token 余额/执行模拟。独立预检不在宿主的32次计数中，必须另行分配预算；E2.20 的
16次已经用完。禁止照抄其瞬时 nonce/费用，也不能通过提高上限来绕过失败。

计划封存包含标准化公开配置、交易字段、Node 版本、宿主/工作区源码、package manifests
及 lockfile；改源码/配置/费用后旧 seal 失效。seal **不是资金授权、数字签名或沙箱**，
不证明来源可信，也不完整证明已安装 node_modules、Node 二进制、外部 loader/预加载代码
或本机安全。它不保护被恶意同用户/root进程或其他不受信任账户改写的工作区/依赖，
也不锁定其权限；使用已审查的干净本地环境，绝不能把测试 preload/PTY driver 接到真钱包。
inspection 不读 wallet/journal、不创建目录、不查链，只读取显式公开计划和公共源码。

### 执行顺序（通用模板；E2.22 当前进展见第8节末尾）

先单独批准明确的链/地址/资产/金额/费用/次数/期限，并准备原 reserved request。宿主
**不 start、不重新 reserve、不导入密钥**。由操作员在 Git 根目录、Node>=24、本项目现有
依赖下执行。`PUBLIC_PLAN_FILE`、`APPROVED_SEAL` 只是公开 shell 变量，不承载秘密；
先赋值为已审查计划路径和 `inspect` 的实际64位 seal，禁止填写猜测值。

```bash
# 仅 inspect 无网络/钱包副作用；输出 authorizationGranted:false 是有意设计。
node --import tsx packages/zk-agent-cli/scripts/os-payment-acceptance.ts inspect --plan "$PUBLIC_PLAN_FILE"

# 以下两步仅在明确授权和剩余额度内执行；stdin/stderr 保持真实终端。
node --import tsx packages/zk-agent-cli/scripts/os-payment-acceptance.ts submit --plan "$PUBLIC_PLAN_FILE" --seal "$APPROVED_SEAL"
node --import tsx packages/zk-agent-cli/scripts/os-payment-acceptance.ts recover --plan "$PUBLIC_PLAN_FILE" --seal "$APPROVED_SEAL"
```

提交先持久化 exclusive `submit.claim.json`，再进入原产品审批/解锁和 protected workflow。
每次 RPC/签名/广播都在动作前持久化 attempt；日志只含方法/次数/公开 hash，不存 raw
signed bytes、口令或底层 RPC/signer 错误。独立口令仍只交给既有隐藏 TTY Keystore 解锁。

只有节点成功返回**匹配本地 signed hash** 的 ACK，宿主才写 `ack-discarded` 并主动抛错。
正常注入时提交进程应为退出码1、`faultInjected:true`、`WORKFLOW_EXECUTION_UNCERTAIN`，
不是“付款失败可以重付”。错误 hash/HTTP/RPC 失败绝不能标成注入成功。产品在广播前
已持久化原 hash；原 ID/hash 是后续核对的唯一对象。

冷 `recover` 需要最后写入的 `submit.finished.json`、相同 seal 和未改动的提交 ledger，
独占 `recover.claim.json`；只读查询原 hash，**不解锁、不签名、不广播、不写 journal**。
即便收到成功 receipt，`paymentVerified/approvalBindingVerified/assetIdentityVerified`
仍为 false，`resubmissionAllowed:false`、`finality:not-assessed`。

拒绝/错口令/Ctrl+C/SIGTERM/预算不足均消耗 claim。任何同批重跑在钱包解锁或 RPC 前
拒绝；不要删除或修复 claim/ledger 来重试。没有 finished marker、自然崩溃、审计损坏、
源码变化或到期时，宿主 fail closed。保留所有原始文件，先用第4节**不带查询开关**的本地
恢复；若需新增链查询，另取原 ID/hash 的只读授权，不重新付款。完成 marker 不等于
商户结算或 B2B 交付，也不关闭发布停止线。


## 8. E2.22：新授权、只读完成与 native 人工交接

以下按时间保留交接历史；**可执行的当前状态以本节末尾验收关闭为准；历史命令均不得重跑**。
不要重跑历史 native 命令。

用户已批准第2节精确提案，并在本机报告 Node24.14.1、TTY_READY，以及已有
`os-tty-test` 的公开地址一致。不是再次导入指令，也不代表独立口令已经验证。
本批最多64次读 RPC、2次签名尝试、2次广播；Agent 不代答审批或输入口令。

- 新一次性诊断完成16/16只读调用，余额、runtime pin/decimals匹配；没有解锁或付款。
  [原始观察](./evidence/evm-capability/2026-12-26-e222-readonly-native-preparation.json)与
  [验证/公开候选](./evidence/evm-capability/2026-12-26-e222-readonly-native-preparation-validation.json)。
- 剩余48次读：native 正常提交最多10、一次完整冷恢复最多8；余下30留给稍后 ERC20
  重新准备/宿主提交/恢复。不要先单独跑一次 `evm-check`，这会额外消耗未分配的5次。
  native 提交本身已先检查 pending，审批/解锁后再次检查；不保证费用可用或执行成功。
- 原始 native requestId：`e222-native-20261226-130245`；nonce4、gasLimit32000、
  maxFeePerGas298103400、maxPriorityFeePerGas49683900（单位 wei）。实际 gas 最大敞口
  0.0000095393088 test ETH，含转账总敞口0.0000105393088，不是费用已支付。
- unsigned hash：`0x12f5d6327cbb8f67ec4cc7d9c2112b4e51ec7434fbd1d216a04fa67044bd5879`；人工审批内容
  `approve 44bd5879`。必须先与终端展示的完整交易一致，再人工输入，不能自动回答。
- 公开 config/start/preview/submit/preparation 文件在仓库外新目录，未改真实 journal；
  226个公开文件的 SHA256SUMS 包含工作区 source/manifests/lock、built CLI 和候选参数。
  `shasum -a 256 -c --status` 应先通过；不 attest Node/依赖，也不授权或隔离恶意进程。
  操作员命令额外检查 `2026-12-27T13:02:34.457Z` 到期线；这不是产品内置 policy expiry。
- 操作员在真实终端按第4节用 built CLI 顺序 start → 无 broadcast 预览 → 一次
  broadcast 提交，使用 `&&` 在前一步报错时停止。不得接测试 preload/PTY driver。
  start 已存在即拒绝，整段重跑不能越过原 ID。拒绝/错口令/异常也不自行重跑。
- 不并行使用该 EOA 发其他交易、不手改 nonce/费用/配置、不换 ID 或清 journal/claim。
  任何错误先保留原始输出/ID/hash，使用无查询开关的本地 recovery；下一次原 hash
  只读查询也计预算。没有 receipt 不等于没广播，不重付。
- 此次只交接正常 native 路径，不在它上面复用 ERC20 ACK 丢弃宿主。等用户发回公开
  结果后再查询原交易，并在余量内准备 ERC20 的新 nonce/费用，不猜测 nonce+1。

此历史交接时 native/ERC20 gate 尚未关闭；native 后续结果见本节末尾，发布仍停止。


### E2.22 人工取消后的原请求状态（13:15:55 UTC）

用户反馈只输入 hash 后8位；随后贴出的本地 recovery 为 `reserved`、`locked:false`、
`awaiting-authorization`，没有 tx hash。与产品在错误审批文本后、解锁前取消一致；
不是实链入块或资金查询证据。Agent 未读取真实 store，没有做新 RPC。
[状态与预算记录](./evidence/evm-capability/2026-12-26-e222-native-approval-cancelled-state.json)。

按只进入过一次审批提示计算，前置5次 RPC 已消耗：累计21/64，剩余43，重新分配
native 首次实际提交/一次冷恢复最多18，后续 ERC20 整阶段最多25；总上限不变。
若用户额外运行过任何付款/查链命令，先核算，不直接继续。旧 handoff metadata 中的
48/30只是准备时快照，不能继续按旧余量查链。

请求已建立，**不要再次 start**。人工确认相同 config/参数/内容摘要仍有效后，只允许
操作员显式再次审阅原候选、手动输入完整审批与口令，以进行尚未发生的首次提交；
不是对 unknown/submitting 请求重发的许可，也不新增签名/广播额度。
任何 further error 都停止保留原状态；不自动重跑/换 ID/改费/删锁。


### E2.22 正常 native 广播 ACK（历史交接，冷恢复结果见下文）

用户贴出原请求的 `mode:broadcast` / `ok:true`，tx hash 为
`0xf9bdb462edbd70988778c783d2e2507be5cf8d5825d358003b854bc4e649417b`，
链/发送者/收款者/1e12 wei/value/data/policy digest 与准备项一致。
[公开原始输出与计数](./evidence/evm-capability/2026-12-26-e222-native-broadcast-reported.json)。
这只记录产品广播结果，不证明 receipt、区块包含、商户结算或最终性。

按取消/成功命令各一次，累计31/64读，剩余33。下一步由操作员用新的 built CLI 进程，
同一配置和原 requestId，执行一次 `recovery-plan --query-receipt --include-payment-evidence`，
从原 journal 取得 hash 并做最多8次完整证据读取。Agent 不直接读取真实 journal，
也不另外查询 hash，避免重复消耗预算。该命令不应要求审批/口令或签名/广播。
缺失/回滚/不一致/查询失败均停止，不轮询、不再次付款。正常包含后余下至少25次读，
才用于准备 ERC20 阶段；当前尚未准备，不能照抄 native nonce+1。


### E2.22 native 冷恢复已反馈；ERC20 单次异常阶段准备完成

操作员在 `2026-12-26T13:23:04.375Z` 反馈原请求 `included-success`，区块826377，
receipt canonical，原 hash、交易 envelope 与 bookends 匹配。记录为**操作员提供的
正常 Keystore/TTY 测试链路径验收**，不是 Agent 独立检查、商户结算或最终性。
保留 `paymentVerified:false`、`resubmissionAllowed:false`、`finality:not-assessed`。
[记录](./evidence/evm-capability/2026-12-26-e222-native-cold-recovery-reported.json)。
此前“等待 native 冷恢复”仅为历史交接；不要再执行 native 查询或付款。

按已报告命令各一次，native 读数16+5+10+8=39。新独占诊断执行5次只读：链、pending
nonce、gasPrice、发送者 token balance、unsigned transfer gas estimate。nonce5，
余额999998.75 ZKTEST，gasPrice179420100 wei，estimate34786。本次不重新查询
code/decimals/native balance；运行宿主会在人工审批和签名前检查 pending code pin
和 native affordability。估算不是精确 nonce/fee 候选模拟，余额/费用不被预留。

新请求 `e222-erc20-abnormal-20261226-132807`：1.25 ZKTEST，gas53000，
maxFee358840200、priority89710050 wei，最多0.0000190185306测试 ETH gas。
和 native 的最大 value+gas 合计0.0000295578394测试 ETH，低于批准上限。
source/built preview 一致，222个公开文件绑定；公开配置位于本机临时交接目录，
不进入仓库。固定期限 `2026-12-27T13:02:34.457Z`，不自动延长。
[准备记录](./evidence/evm-capability/2026-12-26-e222-erc20-readonly-preparation.json)。

**剩余20次读由同一宿主 submit12 + recover8共享，签名/广播各只剩1次，无重试余量。**
若操作员还执行过未报告命令，先核对计数。只允许在真实本地 TTY：

1. 检查公开文件摘要、计划、期限、原 storage root 和 source seal；不读取秘密。
2. 用 prepared config/start 对此独立 ERC20 原请求执行一次产品 `evm-start`（仅本地 reserve）。
3. 用第7节 source-only host 执行一次 `submit --plan ... --seal ...`。
   不额外 `evm-check`，不用正常 `evm-run` 广播，不重新导入 Keystore。
4. 手动输入完整 `approve ada67eef`（不是仅后8位），再输入隐藏独立口令。
5. 预期故障：退出1，`faultInjected:true`、`WORKFLOW_EXECUTION_UNCERTAIN`，
   counts为12读/1签名/1广播/1丢弃ACK，带原始transactionHash。**不要重付或重跑。**
6. 先反馈公开JSON。核对后再在独立进程执行同一 plan/seal 的单次冷 `recover`，
   共享计数预期20读/1签名/1广播。不解锁、不签名、不写 journal。

任何错误（包括审批输错、错口令、取消）都会消耗一次性 claim。不要删 claim/锁、
换ID/nonce/费用/配置/目录、重置或重复命令。自然崩溃、缺少 finished marker、源码
变化、到期等均停止保留现场；新的查询/修复需要另行授权。准备完成不代表 ERC20
实链异常恢复已经通过，发布仍等待后续门禁。


### 当前停止线：操作员报告终端在审批前退出

此前 reserve/submit 整段交接**暂停，不要重跑**。用户未看到审批或口令提示，
报错未保留。已知宿主的公开 audit 目录目前不存在，真实 journal 没有由 Agent 读取；
这不证明请求不存在，也不构成重新付款许可。

旧 shell 包装的 `[[ -t 0 && -t 2 ]] || exit 1` 无可见诊断；`shasum --status`
也会隐藏失败明细。子 shell 内 `set -e` 让任一失败停止整段；若父 shell 已开启
ERREXIT，失败状态还可让父 shell 结束。7项纯 stub 的 shell/PTY 场景已复现这个
行为，**未复现 Terminal 应用崩溃，也未确定用户现场根因**。

下一条只允许操作员执行原 ID `e222-erc20-abnormal-20261226-132807` 的产品
`workflow recovery-plan --config <原公开config> --request-id <原ID>`，
**不加任何 query 开关**。使用明确的 Node/built CLI 绝对路径，环境变量仅对命令
生效，不用 set-e/exit，不加载测试 preload，以 `|| printf ...` 显示失败并保护父 shell。
此诊断本来就不弹审批/口令：不查链、不解锁、不签名、不广播、不写 journal。
6项合成存储测试覆盖 absent/reserved/config缺失和父 shell ERREXIT，全部通过。

先反馈本地 JSON，再决定是否需要核对公开审计或请求新的原 hash 只读授权；
不要 start、submit、冷宿主 recover、删锁/claim、改计划、延长期限或重付。
[诊断证据](./evidence/evm-capability/2026-12-26-e222-shell-handoff-diagnostic.json)。


### 本地诊断结果：原 ID 尚无记录；只交接首次本地 reserve

操作员在2026-12-26T13:42:28.384Z反馈 `no-evidence` / `execution:null`，policy digest
与原公开配置匹配。表示此次选定存储没有请求证据；不等于独立证明链上未广播。
结合未出现审批/口令提示和已知公开audit不存在，与旧命令在reserve前停止一致。

下一条只交接同一 `e222-erc20-abnormal-20261226-132807` 的产品 `evm-start`，
使用原config/start输入，明确的Node/built CLI绝对路径和仅命令级storage环境；
不设置set-e/exit，不加载测试preload，以 `|| printf` 显示失败并保护父shell。
这只创建原请求的本地reserved记录并生成unsigned preview，不查链/解锁/签名/广播，
本来就不弹审批/口令。Agent只在合成存储验证，真实操作由用户执行。

仅当输出 `ok:true`、`state:reserved`、`mode:preview` 且原request/policy/hash匹配，
再单独交接首次宿主submit；本步没有合并submit。任何错误（包括REQUEST_EXISTS）
停止反馈，不重复reserve、不换ID、不删锁/claim，不据此认为可以重付。
8项合成测试通过，覆盖首次reserve、重复拒绝、输入/配置错误及父shell ERREXIT。
预算不增加：此前44/64读，剩余20读共享宿主submit/recover，签名/广播各1次。
[本地结果与验证](./evidence/evm-capability/2026-12-26-e222-local-no-evidence-reported.json)。


### 当前：原请求 reserved/preview 已反馈，仅交接一次异常提交

操作员反馈原请求 `e222-erc20-abnormal-20261226-132807` 为 schema3/reserved/preview。
1.25 ZKTEST、nonce5、gas53000、费用、policy digest 与完整unsigned hash都匹配原准备项。
此为本地reserve，不是签名/广播。**不要再次start，不额外evm-check，不改费/换ID。**

已从仓库外验证绝对Node/tsx loader/宿主路径的inspect：222文件seal和原expiry匹配，
不读真实钱包/journal，不查链。下一条仅原计划 `submit --plan ... --seal ...`，
在操作员真实终端手动输入完整 `approve ada67eef` 和隐藏独立口令。
不使用set-e/exit、不覆盖当前shell环境；以 `|| printf` 打印宿主非零退出并保留shell，
不是吞掉错误或自动重试。没有非TTY/自动审批/测试preload/Agent代输入口。

预期宿主输出ok:false、faultInjected:true、WORKFLOW_EXECUTION_UNCERTAIN、原hash，
counts=12读/1签名/1广播/1丢弃ACK。host exit1为预期故障，仅在上述字段一致时成立。
任何其他错误也停止保留现场；即使审批输错/错口令/取消，也消耗一次性claim，不重跑。
先反馈公开JSON，再核对并单独交接冷recover；20读总额由submit12/recover8共享。
[Reserved结果](./evidence/evm-capability/2026-12-26-e222-erc20-reserved-reported.json)。


### 历史交接：ACK 丢失已注入、尚未冷恢复时（已由下节关闭）

操作员提交结果ok:false、WORKFLOW_EXECUTION_UNCERTAIN、faultInjected:true，
counts=12读/1签名/1广播/1丢弃ACK。原交易hash：
`0xa02416dc14d0d5b9b65a5b2daa3c9888a8ba1406421f7f977b299d76628c5dce`。
Agent只读公开宿主audit，核对claim/seal、finished、15条ledger事件和摘要均一致；
未读真实Keystore/journal，未另查链。recover claim/finished尚不存在。

批额度56/64读已用（native39推算、ERC20 prep5与submit12计数）；只剩8次读，
签名/广播各2/2已用完。下一条仅同一plan/seal/storage/ID的独立进程host `recover`，
**不再start/submit/check，不改计划/费用/nonce，不轮询/重试/换ID/重付**。
这一步不弹审批/口令、不解锁/签名/广播，不写payment journal；宿主会写恢复audit。

完整成功证据时预期recovery.status=included-success，原hash相同，ERC20宿主累计
counts=20读/1签名/1广播/1ACK。签名/广播是上一步累计值，不是本步又签一次。
仍保留paymentVerified:false、resubmissionAllowed:false、finality:not-assessed。
缺失/回滚/不一致/到期/其他错误都停止保留现场；本命令即使失败也不重跑。
`ok:true`本身不代表included-success，必须检查recovery.status和原hash/证据。
[提交结果与公开审计](./evidence/evm-capability/2026-12-26-e222-erc20-injected-submit-reported.json)。


### 验收关闭：native 正常路径与 ERC20 异常冷恢复通过测试链观察

操作员冷恢复observedAt2026-12-26T13:50:54.161Z：included-success，原hash相同，
block826439、canonical receipt、matched envelope/bookends、1条token event、
amount1250000 base units。宿主累计20读/1签名/1广播/1丢弃ACK。
Agent只读公开recover claim/finished/23条ledger核对相同结果，原submit前缀摘要不变，
最后8个event均为只读RPC尝试，未新增签名/广播；没有独立探链或读取真实journal。

加上native在826377的正常提交/冷恢复，本阶段Keystore/TTY测试链验收完成。
`execution.state:unknown`是只读恢复不改付款journal的预期，不应改成submitted或清理
以允许重付。仍保留paymentVerified:false、authorization/asset identity:false、
resubmissionAllowed:false、finality:not-assessed。单RPC事件观察不等于商户结算、
资产背书、原审批审计或B2B交付；全局商业化/stable gate仍未关闭。

**本批64读/2签名/2广播全部用完；不再执行本文件历史reserve/submit/recover/query。**
保留原ID/hash/config/storage/journal/claim/audit，任何新外部操作必须另取授权。
后续E2.23隔离本地release/package四阶段gate已全部通过（无跳过），另有13项合成
真实PTY回归通过；未保留最终发布包，历史tarball未改
（[本地证据](./evidence/evm-capability/2026-12-26-e223-isolated-release-validation.json)）。
接下来准备真实host/model评估，环境与模型预算另批；不自动调用模型或发布。
[关闭证据](./evidence/evm-capability/2026-12-26-e222-erc20-cold-recovery-closeout.json)。
