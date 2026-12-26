# 原 ID 只读恢复闭环与真实链验收准备

日期：2026-12-25。E2.4 开发批次，不是产品2.4版本或已发布支持。
本批完成可调用的证据恢复入口；**没有完成真实付款/生产结算验收**。

后续E2.8公开接线与当前限制见[public EVM workflow](./38-public-evm-payment-workflow.md)。
本页各E2.4—E2.7章节保留各自批次事实；后续单独授权的E2.9自转/恢复记录见下文，
不把历史未就绪状态或一次成功自转当作完整付款验收。

后续单独批准的[5次账户只读预检](./evidence/network-readonly/2026-12-25-e28-os-account-preflight.json)
已完成：chain8022833前后匹配，公开测试账户pending代码为空、nonce0、余额
`0.048049523753175200`测试ETH。它不验证signer、费用、付款或B2B；授权已消耗，不能自动重跑。
[验证记录](./evidence/network-readonly/2026-12-25-e28-os-account-preflight-validation.json)
保留单RPC/pending非固定区块限制，以及官方页面成功核对在RPC之后取得的执行顺序说明。

## 已接通的入口

```bash
# 默认仍然只检查原 journal
pnpm zk-agent --json workflow recovery-plan --request-id <original-id>
# 获得相应读取授权后，采集原 chain/tx 的完整证据
pnpm zk-agent --json workflow recovery-plan --request-id <original-id> \
  --query-receipt --include-payment-evidence
```

SDK/MCP 工具 `workflowRecoveryPlanTool` 使用同一输入：

```json
{ "requestId": "original-id", "queryReceipt": true, "includePaymentEvidence": true }
```

直接 SDK/core 函数仍是 `planWorkflowRecovery(input, dependencies)`。
新增可选依赖/钱包能力 `getTransactionEvidence(query)`，不新增支付引擎或工具名。
`includePaymentEvidence:true` 必须显式批准 receipt 读取，并包含 envelope；
与 `includeTransaction:false` 冲突时拒绝。字段遗漏/false 保持旧形状与默认行为。

- 原 journal 只读取一次；chain/tx 来自不可替换的原记录。先检查 request/action 绑定。
- 复用[E2.3采集器](./36-readonly-payment-evidence.md)及[E2.2评估](./35-offline-payment-evidence.md)。
  自定义 provider 也必须通过 whitelist、receipt/envelope 与完整日志一致性校验，
  包括原生币、revert 和不支持解释的账户；不信任它自行附加的 verified 字段。
- 缺记录、缺 hash、unsigned evaluation 不发 RPC；伪造 marker+hash 拒绝。
  unknown/锁可供检查，但不改写文件、清锁、重发或创建替代身份。
- 新读能力只使用四种读取方法，单次请求15秒、禁止重定向、无应用重试或SDK探测。
  既有内建300/312/324来源与固定OS候选8022833来源分开；后者只是显式只读源，
  **没有加入可操作 chain registry，没有改变默认链或启用写能力**。
  未配置来源返回 `WORKFLOW_EVIDENCE_CHAIN_UNSUPPORTED`，不偷偷换链。

新增结果只在显式请求时出现：

```json
{
  "paymentEvidence": {
    "collection": "collected",
    "source": "single-rpc-readonly",
    "consistency": "matched-bookends",
    "inclusion": "included-success",
    "action": "matched-envelope",
    "asset": "native-call-observed",
    "confirmation": { "status": "not-assessed", "reason": "network-policy-not-selected" },
    "writable": false,
    "authorizationVerified": false,
    "assetIdentityVerified": false,
    "paymentVerified": false,
    "finality": "not-assessed",
    "resubmissionAllowed": false
  }
}
```

这是形状示例，不是链上结果。零RPC路径为 `collection:not-applicable`、
`source:not-collected`。单节点日志完整与两端一致不证明节点诚实、授权、资产或最终性。

## 不加载 .env 的开发者只读调用

**标准 CLI 仍保留既有启动时加载 cwd `.env` 的行为。默认工具上下文还会搜索 `.env`。**
不要把上面的 CLI 命令描述为凭证隔离入口。本批测试用临时 guard 阻止真实凭证文件读取。
真实只读验收可使用下面的显式依赖方式，不创建默认工具上下文、不调用 CLI bootstrap，
也不改变原存储位置。先单独批准目标原 journal 与只读RPC范围，再执行：

```bash
# 在仓库根执行；仅将原始 requestId 填入，不添加 chain/tx/钱包覆盖。
node --import tsx --input-type=module <<'JS'
import { createLocalWorkflowExecutionStore, planWorkflowRecovery } from './packages/agent-core/src/index.ts';
import { ZkSyncWalletProvider } from './packages/provider-zksync-wallet/src/index.ts';
const provider = new ZkSyncWalletProvider();
const result = await planWorkflowRecovery({
  requestId: 'REPLACE_WITH_ORIGINAL_REQUEST_ID', queryReceipt: true, includePaymentEvidence: true
}, {
  executionStore: createLocalWorkflowExecutionStore(),
  getTransactionEvidence: provider.getTransactionEvidence.bind(provider)
});
console.log(JSON.stringify(result, null, 2));
JS
```

这不是新runtime，只调用与CLI同一个 core/provider。它不主动加载 `.env`，
但仍继承已存在的进程环境；执行前确认存储位置和RPC覆盖，不打印环境或解密钱包。
如果原 journal 无真实 txHash，必须停在零RPC结果；**不能把历史 hash 填进新记录**，
也不能将 E2.1 unsigned ID 改造成已提交交易。

## 真实链分阶段验收与启动条件

| 阶段 | 入口/证据 | 启动条件与停止点 |
| --- | --- | --- |
| A：公开RPC只读 | `pnpm probe:os -- --chain-id 8022833 --output <new-report.json>`；随后原ID完整证据入口 | 单独确认公共RPC读取范围；不需要钱包。OS源仍须在执行时重新核对。探针成功仅为网络快照，不是付款 |
| B：原交易只读恢复 | 上述原ID入口，报告包含 chain/tx/block、观察结果、信任限制 | 有真实原请求和真实txHash；若无则明确待首笔受保护提交，不能造记录或查询unsigned digest |
| C：首笔小额原生币 | 受保护workflow的真实首次提交及同ID恢复 | 先完成并测试目标OS路径的受保护EOA signer/write适配、明确测试账户/来源与收款方、金额/费用上限和操作授权；E2.9已单独授权完成一次自转，不可从A/B或该笔成功推导新交易放行 |
| D：ERC20与异常恢复 | 原token/收款方/最小单位金额、完整日志、重复提交/unknown/锁检查 | 先有已核验测试token及行为约束、明确部署或使用授权；不因Transfer匹配就报最终付款 |
| E：B2B商用验收 | 买方授权、业务单据幂等、商户到账/交付、对账 | 商户独立证据与确认策略通过验收；不是一次测试转账或x402演示可以替代 |

A可在读取授权后独立启动，不必等待最终性策略；B只在真实原记录存在时启动。
C/D的金额、费用上限、账户和token地址均未在本文件预设，必须单独确认。
312兼容验证与OS候选验证分开记录；legacy300、主网324或Sepolia充值证据不能改标复用。
此前Sepolia→312充值授权已消耗，Account+Hook部署仍暂停；不自动再次充值或部署。

停止条件：错链/源不可用、快照改变、receipt与envelope/logs矛盾、revert、资产歧义、
签名/授权或金额边界不满足、提交结果unknown。保留journal与锁；不自动重发、换ID、换根或换链。
即便只读入口匹配，confirmation仍未评估；不得把任意确认数或`finalized`标签当作已选策略。

## E2.9原生币自转与原ID恢复 — 2026-12-25

后续独立批准的一笔OS8022833自转已完成：0.000001 ETH，同地址收款，
最多0.0001 ETH gas费用。实际签名/广播各一次，总21次RPC（20读）；
block823524观察到成功入块，gas费用0.0000034192935 ETH。
官方网络页面成功核验并保存于RPC之前；这次没有沿用阶段A/账户预检的已消耗授权。

[真实报告](./evidence/evm-capability/2026-12-25-e29-os-self-transfer.json)及
[验证记录](./evidence/evm-capability/2026-12-25-e29-os-self-transfer-validation.json)独立保存。
[公开workflow记录](./38-public-evm-payment-workflow.md#e29-authorized-native-self-transfer)
包含原ID/hash和永久journal位置。通过同ID完整日志/receipt/envelope只读恢复，
重复提交未再触发签名或RPC；新进程仅本地恢复同一hash，journal文件不变。
这提供阶段B/C的限定原生币happy-path证据；D/ERC20/真实异常注入和E/B2B未完成。

`asset:self-transfer`不是商户到账；verified字段仍false，finality未评估，禁止重发。
本次授权及预算已全部消耗，不能自动再次查询/签名/转账，也不能换ID、清锁或换存储根。
下文早期阶段文字保留当时状态，不覆盖此记录或放宽后续确认/资产/商户验收门槛。

## 阶段A实测记录 — 2026-12-25

所有者批准的一次6读公共RPC探针已执行完成，未重试或扩大读取范围：

- 返回链ID `8022833`，首尾两次检查一致。
- 固定区块 `822079` 的 hash、timestamp、base fee 复读一致，采集成功。
- [原始报告](./evidence/network-readonly/2026-12-25-e24-os-preview-readonly.json)及
  [验证记录](./evidence/network-readonly/2026-12-25-e24-os-preview-validation.json)独立保存，未覆盖E1历史。
- 使用既有脚本直接入口，清空继承环境，仅保留PATH，附加临时凭证文件读取guard；
  未加载 `.env`，未访问钱包/journal，未签名、转账、部署或改变默认链。

本次授权已消耗，不支持自动再探测。阶段B未执行，仍需真实原journal/hash和单独读取范围；
阶段C/D未就绪。成功结果仅是单一公共源的本次网络快照，`paymentVerified:false`、
`writable:false`、`finality:not-assessed`、`resubmissionAllowed:false` 均保持不变。
报告的 `sourceCheckedOn` 继承既有公开配置，不表示本次独立验证了VM或确认策略。

## E2.5：受保护EOA首次提交适配（内部、未注册）

内部模块 `packages/provider-zksync-wallet/src/evm-payment-submission.ts` 复用E1的
精确EIP1559构造和现有v2 execution store；不新增journal或存储schema。
输入为原request、公开bound action、包含nonce/gas/fee的精确payment输入，
以及显式注入的兼容store、标准形状signer和transport。它不加载钱包或密钥，
不构造RPC，也未导出到provider barrel、CLI、公开SDK或MCP，不启用目标OS写入。

处理顺序：

1. 在第一次await前捕获输入和依赖方法；拒绝非EOA、混用链/编码/动作、缺少显式
   broadcast意图及未签名评估标记。原unsigned ID即便移除marker也不能复用。
2. 由现有store校验原reservation/action，持久化 `submitting`，然后才调用任何
   signer或transport方法；旧ID、并发、锁、损坏记录继续由同一边界拦截。
3. 检查目标链、sender无code、pending nonce完全匹配、原生币余额至少覆盖
   `value + gasLimit × maxFeePerGas`，再比对signer address。
4. 解析注入signer返回的bytes；要求完整EIP1559 unsigned序列化和恢复sender匹配，
   禁止换链、收款、金额、calldata、nonce、gas、fees或access list。广播前复查链，
   仅发送一次raw transaction，且响应hash必须等于本地解析hash。
5. 成功返回的hash由原store持久化；同ID可交给E2.4只读入口核对。所有
   `paymentVerified`、`authorizationVerified`、`assetIdentityVerified` 仍为false，
   最终性未评估，不允许重发。

**尚未完成的边界：**

- 本批只有mock transport/signer和公开合成签名字节fixture，没有使用私钥或实际签名。
  native/ERC20的mock提交→同ID完整日志恢复均经过同一store；不是链上付款证据。
- approval fingerprint不是权限证明。调用方仍须独立执行operator的账户、收款、金额、
  费用/资产授权；本适配不提供会话限额或企业授权，也不创建/导入钱包。
- 所有外部回调在持久化屏障后运行，所以preflight/signing失败也保守停在unknown，
  不能用同ID重试。E2.5/legacy v2广播抛错或ack hash矛盾时，可能unknown且无hash；
  该默认路径不包含广播前hash协议，**不承诺这种情况下的自动原hash恢复**。
  下文E2.7仅为显式新v3请求新增durable hash，不迁移或修复历史v2记录。
- 注入依赖是信任边界：getNetwork必须实际观察目标源，不能只返回缓存/声明的chain；
  signer不得自行广播，transport的broadcast不得自行重试、重填字段或等待确认。
  本模块调用一次广播方法，不代表任意自定义client只发送一次底层RPC。
- 标准形状transport的pending读取、真实signer及OS公开workflow接线尚未实测或启用。
  当前scope不是生产可写能力，也不是2.0付款就绪。任何新的真实RPC、密钥/签名、
  资金或部署均不包含在已消耗的阶段A授权中。

验证与精确范围见[独立E2.5记录](./evidence/evm-capability/2026-12-25-e25-submission-validation.json)。

## E2.6 HTTP transport and hash proposal

### 已实现：内部显式HTTP transport

`packages/provider-zksync-wallet/src/evm-payment-transport.ts` 实现E2.5已有的
`EvmPaymentTransport`接口，不另起工作流或journal。工厂要求显式HTTPS `rpcUrl`和
显式`fetch`，构造时不联网、无默认源、不读取环境或钱包。URL不允许userinfo或fragment；
endpoint与fetch在首次await前捕获，错误不回显URL、请求体或签名字节。

- `getNetwork`每次发送`eth_chainId`，不使用SDK缓存或声明的chain。
- code/nonce/balance严格使用`pending`；校验hex字节、规范uint256 quantity及safe-integer nonce。
- `broadcastTransaction`只调用一次`eth_sendRawTransaction`，透传原字节，不populate、不改gas/fee、
  不等待receipt、不重试。完整签名、sender和本地hash/ack匹配仍由E2.5适配器检查。
- 每次调用一次注入fetch，显式15秒AbortSignal、拒绝重定向、不携带ambient credentials、
  不使用HTTP缓存；严格检查JSON-RPC版本、原ID、result/error互斥。注入fetch仍是信任边界，
  不得隐藏重试或忽略abort；“一次fetch调用”不是任意客户端底层只发一个网络包的证明。
- 不公开导出、不注册CLI/SDK/MCP写入口、不改chain registry/defaults。
  使用mock HTTP和公开合成签名fixture接入真实隔离store测试；没有真实网络或实际签名。

离线定向检查（仓库根目录，使用已安装的Node24/pnpm依赖）：

```sh
node --import tsx --test packages/provider-zksync-wallet/tests/evm-payment-transport.test.ts
```

[本批验证记录](./evidence/evm-capability/2026-12-25-e26-transport-validation.json)独立保存结果，
不覆盖既有链上只读报告或旧catalog。上述测试命令不是公共付款命令。

**这不是未知广播恢复的修复。** 当前v2在广播前仍不能落盘signed hash。
HTTP抛错或ack矛盾后`unknown`可能无hash；测试保留并明确验证这个限制，不能改报成功。

### E2.6历史提案：最小durable signed-hash协议

以下记录E2.6时的设计提案；当时未实现、未批准。所有者随后明确批准，已在下文E2.7实现。
不能把一般方向上的“继续”当成协议或链上操作授权。
建议只为新申请的受保护EVM付款显式选择v3，不迁移v1/v2、不改变既有默认分配；
复用同一store、原requestId、锁及恢复入口，不保存raw signed transaction。
v3仅适用于真正的新付款；不能给既有uncertain付款换ID绕过屏障，也不能把unsigned evaluation
升级成可提交请求。所有版本继续禁止自动重发。

1. **协商能力**：store新增独立的signed-hash提交能力及v3读写支持，旧adapter缺能力时
   在调用signer/RPC前拒绝；不能只把`requestSchemaVersion`改个数字便视为实现。
   旧v1/v2继续原行为；旧二进制遇到v3必须fail closed，不得降级或换目录重试。
2. **写入顺序**：锁内验证原request/action → durable `submitting` → 现有preflight和签名校验
   → 从通过精确unsigned字节/sender校验的signed tx提取hash → 原子写入并flush
   `submitting + txHash` → 最后一次chain核对 → 单次广播 → ack一致后写`submitted + txHash`。
   保存hash失败就绝不广播。v3 loader只允许明确的新协议记录持有这种中间态。
3. **hash不可替换**：一次性绑定原request/action；重复同hash可供内部幂等检查，不接受异hash。
   hash来自本地已校验的signed tx，不从RPC错误文本、caller恢复参数或未知交易搜索推测。
   后续失败写`unknown`时保留同hash；ack不一致也不覆盖它。
4. **只读恢复**：已有`recovery-plan`使用原journal hash查询receipt/envelope/logs；
   不开放caller传入hash，不重签、不重发、不清锁、不换ID。读到success仍不代表
   operator authority、资产真实性、最终性或商户收款已验证。

| 中断点 | 预期持久证据 | 允许行为 |
| --- | --- | --- |
| 签名完成但hash尚未flush | `submitting`或`unknown`，可能无hash；尚未调用广播 | 人工停止；不声称无交易、不解锁重试 |
| hash flush后、广播前 | `submitting + txHash` | 原hash只读核对；not-found不授权重发 |
| 广播中断、超时或ack矛盾 | 原`txHash`随`submitting/unknown`保留 | 原hash只读恢复；不采用矛盾ack |
| ack一致后结果保存失败 | 原hash已在此前flush，仍可留`submitting/unknown` | 同ID恢复；不假装一定提交或一定未提交 |
| ack一致且最终写入完成 | `submitted + txHash` | 查收据；不等于已确认或付款verified |

原定实施顺序的前两项已在E2.7完成：v3协议及崩溃/flush/并发/兼容测试 → 接入E2.5与本节transport →
显式目标OS公开workflow及受信signer接线 → 另行批准小额测试链签名/资金验收。
本提案不包含实际密钥读取、签名、资金或部署授权，也不实现企业付款授权和B2B商户核验。

## E2.7 durable signed-hash protocol

2026-12-25所有者明确批准上节协议变更；实现及本地门禁已通过，见
[独立E2.7验证记录](./evidence/evm-capability/2026-12-25-e27-signed-hash-validation.json)。
批准范围仅内部协议和离线验证，不含真实钱包读取、签名、RPC、资金、部署、发布或默认切换。

### 实际API与兼容边界

同一个`createLocalWorkflowExecutionStore()`返回的store保持`requestSchemaVersion:2`和
`createRequest(request)`默认v2，独立声明`signedHashSubmissionVersion:1`并实现：

```ts
await store.createSignedHashRequest(request); // 仅真正的新请求，显式分配v3
await store.executeWithSignedHash(request, action, async (context) => {
  // 受信适配器校验exact unsigned bytes、chain、sender、signature之后：
  await context.persistSignedTransactionHash(validatedLocalHash);
  // 再做fresh chain check，才允许单次广播；此处不保存raw signed bytes。
  return { txHash: validatedLocalHash };
});
```

这是store协议示意，不是可直接使用的钱包/广播脚本，也不表示store自行验证签名或operator authority。
`requireSignedHashWorkflowExecutionStore`要求原v2完整能力和上述独立版本、两个实际方法，
不接受仅有flag的custom adapter。内部`submitProtectedEvmPayment`另须显式
`signedHashBeforeBroadcast:true`；未从provider barrel、CLI、SDK或MCP公开注册写入口。
SDK/tool仅增加协议类型导出，没有新增写工具或schema。

- v3只允许完整绑定的direct EVM EOA、native fee、公开approval fingerprint和native/ERC20付款。
  fingerprint不是operator授权证明；unsigned evaluation、EraVM/smart-account/session路径不能套用。
- generic workflow在readiness/自动批准前拒绝v3；low-level和旧execute也不能降级提交。
  显式v3 adapter不能接管v2请求。全部版本共享原request ID命名空间和排他锁。
- v1/v2读写语义不变，不迁移、不回填hash。旧reader遇v3拒绝，而不是把它当v2。
  prepared始终禁止hash；只有合法完整v3来源允许`submitting + txHash`。
- hash先同步绑定为lowercase再原子写入/flush；重复同hash复用同一次写入，异hash使结果不确定。
  callback生命周期结束即不可再写，未await的hash写入也在终态写入前drain，避免晚写覆盖终态。
  client仍必须await成功后才广播；store不能替代恶意adapter的信任边界。
- raw signed transaction从不落盘；RPC返回的不同hash不能覆盖本地已校验hash。
  提交成功只是`submitted`，不是confirmed、paymentVerified或商户收款证明。

### 持久化顺序与故障边界

原锁内：原request/action验证 → durable `submitting` → preflight/签名及字节校验 →
await durable `submitting + 原hash` → fresh chain check → 单次广播 → 一致ack → durable `submitted`。

| 故障/中断 | 保留证据及行为 |
| --- | --- |
| hash写入前强杀 | submitting可能无hash，锁保留；未进入广播，仍不自动清锁或重试 |
| hash rename/file fsync/directory fsync失败 | adapter await拒绝，绝不广播；如后续unknown写入成功，可含同一已知本地hash，不保证故障后一定无hash |
| hash写入后、广播前强杀 | submitting + 原hash及锁保留；not-found不授权重发 |
| 广播后强杀/超时/ack矛盾 | 原hash保留，状态可能submitting/unknown；绝不采纳另一个ack hash |
| submitted和unknown最终写入均失败 | 先前已flush的submitting + 原hash仍在；只读恢复，禁止重发 |
| 正常submitted后进程退出 | 原hash保留，正常锁已释放；ALREADY_SUBMITTED仍拒绝再次提交 |

现有`workflow recovery-plan --request-id <original-id> --query-receipt --include-payment-evidence`
使用原journal链与hash；锁定unknown也能通过CLI/直接SDK/工具SDK/MCP得到一致只读结果。
不接收caller替换hash，不改变journal bytes/inode/mtime/mode，不重签、不重发、不清锁。
单RPC观察仍不能建立资产真实性、operator authority、最终性或独立商户核验：
`paymentVerified:false`、finality `not-assessed`、resubmission false保持不变。

68项新增测试覆盖core37/provider27/CLI4；定向295、全仓1,747（无skip）、严格测试类型检查、
typecheck/build/help及完整四阶段发布门禁通过（scripts135、独立包安装、tools160、CLI378）。
首次门禁有两项未改动的时序/临时目录清理失败；隔离13项和原命令完整重跑均通过，
未改断言、超时或跳过阶段；记录保留，根因尚未确定。
包含四个真实独立进程SIGKILL点、同ID双进程并发最多一次mock acceptance、flush/rename/终态故障，
及native/ERC20的HTTP mock→重开store→原hash恢复。全部只用公开合成签名fixture和隔离存储，
无私钥读取、真实签名算法调用、live RPC或真实交易；不能将测试数当成链上付款或模型成功率。

在E2.7当时，下一关键路径是目标OS公开workflow与受信signer接线，而不是重复审批v3协议。
后续E2.8完成公开入口，E2.9单独授权并实测一次原生币自转/恢复；D/E及更广验收仍未完成。
任何新增密钥读取、签名、RPC或付款仍须单独界定授权。

## 本批验证与剩余工作

新建核心、provider HTTP、CLI/SDK/MCP三组回归，覆盖真实隔离journal和mock HTTP完整调用链。
CLI/直接SDK/工具SDK/MCP输出对齐，旧输入保持兼容；测试不是链上付款或模型成功率。
最终计数、命令、源码摘要与限制见[本批验证记录](./evidence/evm-capability/2026-12-25-e24-recovery-validation.json)。

上述E2.4当时的公开接线/真实signer关键路径已由E2.8/9分别推进，限定自转结果见前文。
当前剩余的是收款/资产信任、网络确认策略、更广真实付款及异常恢复验收，
不再增加另一套离线结算模型。确认策略与商户独立证据仍是生产verified/B2B的必要条件。
