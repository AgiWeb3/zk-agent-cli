# B2.B：业务条款到原始受保护执行的内部接线

日期：2026-12-27。承接 [B2.A 占位](./46-business-reservation.md)。
本批为**内部宿主组合服务及离线验收**，不是新的 CLI/SDK/MCP API、企业认证或商业就绪声明。
已发布的 `2.0.0-beta.1` 不变。

## 实现与信任边界

`packages/agent-pay/src/business-execution.ts` 的内部工厂
`createLocalBusinessPaymentExecutor` 固定宿主 scope、walletName、批准核验器、时钟和 runtime
factory。每次 `execute(terms, fees)` 只接收严格条款和明确 nonce/gas/fee 数据；不接收
requestId、signer、RPC、批准布尔值或运行时回调。它不加载钱包或密钥。

宿主须提供可信采购流程映射的主体和业务单号；namespace/buyerId/supplierId 是引用 pin，
不提供企业认证。`verifyApproval` 必须对**已被人工批准的精确 review**做当前状态核验，
不是弹窗/签发授权入口，更不能默认返回 true、只比较哈希或信任供应商的 `approved` 字段。
它会在同一次执行中被调用多次，不能产生批准副作用。

runtime factory 是可信宿主适配器，不是 agent 提供的插件或任意函数执行沙箱。须把服务传入的
`executionStore / paymentPolicy / authorize / revalidate` **原样**交给已有内部
`createEvmPaymentWorkflow`，由它调用既有 `submitProtectedEvmPayment`。不能绕过 hooks、
另建 journal、自动重试或直接调用 signer。测试已运行这个真实源码组合；未将其配置为公开入口。

## 不可拆开的绑定

1. 先规范化/冻结完整 B1 条款，快照费用，不经浮点将 base units 转成明确十进制金额。
   native 固定18位；ERC20使用明确 decimals。B1可以保留0–255位条款，但本执行适配器
   只接受已安装 EVM 运行时支持的0–80位；更高精度在占位之前拒绝，不暗中截断。
2. 构造仅支持现有 OS 测试网的宿主 payment policy，检查 gasLimit × maxFeePerGas 上限。
   任意正链ID可作 B1 数据，但不因此得到执行支持。paymaster 固定 none。
3. B2.A仍只分配 `b2b-<businessKey>`。检查该ID下的原请求，只有不存在时独占创建 v3；
   已存在必须为完全相同的 v3/new-request。legacy、不同 alias/目标/资产/金额及原
   unknown/submitted/locked均拒绝。竞争创建失败不会自动收养、换ID或继续提交。
4. policy ID为 `b2b-<完整 termsDigest>`。既有 action approvalReference已绑定
   request、unsigned transaction hash和policy binding，因此服务/有效期/费用上限/runtime pin
   等完整条款也进入原action指纹；**指纹仍不是批准证明**。
5. runtime提供的preview必须匹配原request、policy binding、明确费用和unsigned hash格式。
   宿主收到冻结的完整条款、业务key、termsDigest、完整实际preview及policy后，独立核验批准。
   runtime负责既有交易编码、签名/恢复地址、runtime code pin及精确signed bytes核对。
   批准材料须使用runtime给出的实际preview，不能用业务层自拼JSON字段顺序代替现有action摘要。

## 异步边界与失败关闭

原 `authorize` 仍在 durable submitting barrier 内、任何signer/transport调用之前执行。
本批增加内部、可选的非交互 `revalidate` hook：

- pending预检、signer地址、ERC20代码检查之后，**立即在 signTransaction 前**执行；
- 已签名hash持久化和最终chain读取之后，**立即在 broadcastTransaction 前**执行。

业务服务每次都重读原业务占位并检查锁、原ID/digest，以及当前批准；每次await前后核对
可信时钟/根目录，要求 `notBefore <= now < expiresAt`，批准核验返回严格的true。
回调在工厂创建时捕获，不读取执行过程中被替换的方法。旧宿主未配置hook时不新增交互或重复批准。

预检/签名等待期间过期或撤销批准：不进入下一个签名/广播回调。已经签名则保留原hash；
已经广播后的撤销不能撤回交易。任何 barrier 内失败都沿既有 journal 留作unknown，不清锁、
不降级、不中途换ID。恢复仍是只读核对，不重新授权付款。

这些检查不是链上可撤销授权或跨存储原子事务。进程内配置（包括环境中的storage root）、
时钟、批准核验器和适配器必须可信且稳定；根目录变化会拒绝后续动作，但**不保证既有core
在异常换根期间每次终态写入都仍指向原目录**。不支持同用户删改文件、换key、NFS/分布式
宿主隔离；原占位缺失不能解释成从未执行。断电与真实网络故障仍需单独验收。

## 本轮核对方式与下一步

- `pnpm --filter @zk-agent/agent-pay test`
- `pnpm --filter @zk-agent/provider-zksync-wallet test`
- `pnpm typecheck`、`pnpm build`、按项目测试脚本执行工作区回归。

provider组合用固定**公开合成签名**做标准解析/恢复、mock transport和临时加密存储；
新组合测试没有私钥、真实钱包签名、RPC或链广播。全量回归的既有toolset测试会自动探测
仓库dotenv；本轮发现后停止原地回归，改用排除真实dotenv/本地存储的源码副本，清空继承
环境并阻止真实凭证读取和非loopback连接。首轮隔离CLI中的共享storage覆盖导致5项串扰，
去掉该全局覆盖后532项全部通过。最后CLI回归有1次非loopback连接尝试被阻断，日志未定位来源；
真实凭证读取拦截为0。不宣称整个批次零dotenv读取/零连接尝试。没有打印dotenv内容。
测试计数与校验记录见 [PROJECT_STATE](../PROJECT_STATE.md)。
所有输出仍为 `authorizationVerified:false / assetIdentityVerified:false /
paymentVerified:false / resubmissionAllowed:false / finality:not-assessed`；
当前宿主核验不证明历史批准、资产真实性、结算或最终性。

下一步是可信宿主批准记录/操作员流程、CLI/SDK/MCP统一业务入口和skill，再做供应商独立
证据、交付与对账。稳定20×3模型验收和有界测试网端到端验收保持独立；原E2.22额度不能复用。

E2.28验证回执：[内部执行绑定与隔离验证](./evidence/b2b/2026-12-27-e228-business-execution.json)。

后续：内部[可信宿主批准记录 B2.C](./49-business-host-approval.md)已补上显式批准/永久撤销
及只读核验；监督式操作员接线、统一公开入口和供应商闭环仍未完成。
