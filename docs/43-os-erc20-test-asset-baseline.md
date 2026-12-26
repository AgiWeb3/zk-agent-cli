# 最小 ERC20 测试资产：OS 实链基线

日期：2026-12-26。**E2.17：最小测试资产部署与受保护 ERC20 付款成功入块。**
限定为自部署测试资产/指定账户的一次成功路径，不是稳定币、Keystore产品流程或B2B验收。

## 1. 已核实的资产与账户

| 字段 | 实际观察 |
| --- | --- |
| 网络 | OS测试链 `8022833`，不是Era312/legacy300 |
| 合约 | `0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0` |
| 名称 / symbol | ZK Agent Test Token / ZKTEST |
| decimals / supply | 6 / 1,000,000枚（`1000000000000` base units） |
| 发行 | 现有MIT `StandardTestToken.sol`，构造发行给发送者，无外部mint |
| 编译 | solc0.8.24、London、optimizer200、viaIR false；摘要见原报告 |
| 实际runtime hash | `0x720933c7aba8f6c7ccb2b6e1e485b480daafc3c765225127993f8ca1bf231220` |
| 发送者 | `0x523226698d86a8696D90C1fbfd3DFFfeBA5ccD28` |
| 用户指定收款者 | `0xE2f4a51246EFa6e9eDE0E8Ac55aE036F34B0DDbf`，所有权未独立认证 |
| 付款 | 1.25 ZKTEST / `1250000` base units，native value0 |

部署receipt、CREATE地址、交易envelope、canonical区块首尾一致性、完整runtime（包含
immutable decimals）、metadata/supply/双方初始余额和构造mint事件均通过本批校验。
这是本次实际部署结果，不再是E2.15/E2.16的CREATE预测；地址/资产仅适用于上述测试链。

下面只是可复用的**非秘密asset片段**，不是完整付款配置或新付款授权：

```json
{
  "kind": "erc20",
  "address": "0x8f4a2ee60691F78443a0Efd56253a5bcc1D117D0",
  "decimals": 6,
  "runtimeCodeHash": "0x720933c7aba8f6c7ccb2b6e1e485b480daafc3c765225127993f8ca1bf231220"
}
```

按[操作手册](./40-os-payment-operator.md)构造完整配置；真正新业务付款才分配新requestId。
不要为结果不确定的原付款更换ID、nonce、signer或存储目录来重付。新报价/nonce必须重新核实。
不新增默认token registry、默认链、通用部署CLI或MCP解锁/自批准入口。

## 2. 两笔实际交易与费用

| 交易 | 入块 | 实际gas费（测试ETH） |
| --- | --- | --- |
| 部署 | 825909 | 0.0000723349328679 |
| 1.25-ZKTEST付款 | 825914 | 0.0000065224576991 |
| 合计 | — | **0.000078857390567** |

部署hash：`0x2a84b15a27ab5aff66e1dda6123da6086d55b5eb981f9314eae7017d34f5c455`。

付款hash：`0xdaffd405336af95bc44819d95d5cca922366399081452a20625f8b91418c818e`。

授权上限分别0.0003/0.0001，合计0.0004测试ETH，均未超限。
运行于2026-12-26 09:48:38–09:50:00 UTC，共55次只读RPC、2次签名、2次广播，
无自动重试、替换nonce、重复部署或receipt轮询循环；部署/付款各等待一次，
付款恢复后另读一次receipt计算费用，不以receipt缺失触发等待重试。

付款块上的token余额：发送者 `999998750000` base units（999,998.75枚），
收款者 `1250000` base units（1.25枚），相较部署块收款余额0，观察差值恰为1.25枚。
这些是固定块读取，不独立证明余额变化的排他因果、商户身份、交付或L1最终性。

## 3. 付款、恢复与重放验证

本批一次性本地宿主复用产品现有公共API，而不是另造付款runtime：

- `defineWorkflowPaymentPolicy`精确绑定发送者、收款者、1.25枚、资产address/decimals/
  实际runtime hash及费用上限。宿主单独做pending transfer `eth_call`返回true与gas估算；
  不将此宿主额外检查冒称产品`evm-check`已内建token余额/执行模拟。
- 现有`createEvmPaymentWorkflow.start/check/run`：v3原始请求、预检不改journal、精确
  预览审批、pending runtime pin、签名交易hash在广播前落盘，随后最多广播一次。
- `planWorkflowRecovery`与现有完整日志reader按原ID/hash观察：`included-success`、
  `matched-envelope`、`token-event-observed`、`matched-bookends`和当前宿主策略下
  `observed-canonical-inclusion`；完整receipt仅1条匹配Transfer事件。
- 同进程重复提交被拒绝且不增加RPC/签名。独立本地进程重开原存储后，原v3/hash/
  `submitted`状态不变；再次拒绝重放，RPC/signer/authorizer回调均为0、文件内容不变。
  本地重开返回`receipt-check-available`，不是再做一次链观察或将journal改成商业结算。

`paymentVerified`、`authorizationVerified`、`assetIdentityVerified`均保持false，
`finality:not-assessed`、`resubmissionAllowed:false`。当前策略评估不是签名时审批证明；
恢复阶段也不重新观察runtime或费用暴露。测试网入块观察不能升级成商户付款最终确认。

## 4. 凭证、范围与保留记录

用户批准先将`.env`从0664收紧至0600；通过owner/regular/single-link/no-follow文件描述符
仅修改权限、不改内容。随后仅选择`ZKSYNC_SEPOLIA_WALLET_PRIVATE_KEY`字段，在内存中
加载一次并匹配获准测试地址；不完整加载dotenv、不输出/导出密钥、无raw signed bytes归档。

未提供独立本地口令，故本批不创建Keystore、不自动保存解锁密码、不声称旧副本安全迁移。
这是一次性诊断宿主的获准既有测试key路径；[Keystore/TTY产品输入边界](./40-os-payment-operator.md)
保持不变，产品入口仍不从`.env`取OS签名私钥。0600不抵抗同用户恶意进程或root，JS对象释放
也不保证确定性清零。Keystore/TTY产品路径尚未完成实链验收。

原始存储为 `~/.zk-agent/validation/os-zktest-deploy-payment-20261226-e217/`，保留claim、加密journal与报告，
不提交目录内主密钥或加密记录。原requestId为 `os-zktest-payment-20261226-e217`。
授权已消耗，未用预算不继承；后续新付款/实链异常测试需新的明确有界授权。本批不提交、
推送、发布、调整依赖/版本/默认链或修改参考合约。

## 5. 已验证与剩余门槛

- 新鲜离线：15宿主测试、805相关回归、11本地token测试（10个行为场景含父测试），
  均0失败/跳过；core/provider/CLI构建通过。mock另覆盖错误链、错误runtime、receipt缺失、
  付款确认丢失及原hash保留，不能代替这些异常的真实链验收。
- 收尾：135个release-script测试与109个Markdown文件链接检查通过；本批仅9个文档/证据
  文件改动，封存应用/宿主、428个参考文件和E2.16原始claim/report摘要不变，diff检查通过。
- 实链：仅上述最小测试资产部署/付款成功路径及一次原ID链恢复。
- 仍未验收：Keystore/TTY实链产品流程、真实异常恢复、真实host/model任务评估、商户
  身份/交付、B2B业务订单与对账、L1最终性、USDC/USDT或稳定币储备/价值承诺。
  未重跑完整工作区和全套打包release gate，不能宣布2.0全部退出门槛通过。

## 6. 证据与E2.16历史

- [E2.17原始运行报告](./evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment.json)
- [E2.17验证/独立重开记录](./evidence/evm-capability/2026-12-26-e217-os-erc20-deployment-payment-validation.json)
- [E2.15历史未签名准备](./evidence/contract-preflight/2026-12-26-e215-minimal-token-deployment-preparation.json)
- [E2.16原始停止报告](./evidence/evm-capability/2026-12-26-e216-os-erc20-deployment-payment.json)
- [E2.16元数据诊断与验证](./evidence/evm-capability/2026-12-26-e216-os-erc20-deployment-payment-validation.json)

E2.16于09:13 UTC完成13次读RPC后，因`.env`0664权限在读取私钥内容/签名前停止；
0签名/广播/部署/付款/费用。当时`credentialReads:1`仅为加载尝试，不能当作读取成功。
其claim/report保留在 `~/.zk-agent/validation/os-zktest-deploy-payment-20261226-e216/`，
旧额度不重用；E2.17是用户随后明确批准的新批次，不修改旧报告来冒充旧批次成功。
