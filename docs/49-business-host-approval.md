# B2.C：可信宿主批准记录（内部切片）

日期：2026-12-27。承接 [原业务执行绑定](./47-business-execution.md)。
**仅内部受信宿主能力，尚无公开 B2B CLI/SDK/MCP 命令或 TTY 操作流程。**
不改包版本，不迁移钱包/默认链，不增加实链权限。

## 解决的问题

B2.B 已能反复调用 `verifyApproval(review)`，但没有持久化的当前批准来源。
`packages/agent-pay/src/business-approval.ts` 新增内部
`createLocalBusinessPaymentApprovalStore({ scope, now? })`，将显式批准写入与执行时只读核验分开。
执行器只应取得 `verifyApproval` 函数，不能取得可写 store，不能在 `authorize` 回调里自批。

三个方法：

- `approve(actualReview, { expiresAt })`：**可信操作员在执行前**的显式动作；
  这不是模型/供应商可提交的 `approved:true` 或哈希。要求原业务占位及完全匹配的
  v3/new-request 处于未尝试、无锁的 reserved/prepared 状态。提交 barrier 内拒绝签发批准。
- `verifyApproval(actualReview)`：不提示、不创建批准、不修改记录、不签名/广播；
  缺失、已撤销或不匹配返回 false，非法/损坏/锁定/过期等状态抛出错误。
  B2.B 将任何核验错误或非严格 true 视为无批准。该函数单独返回 true 不是可执行性判断，
  不能替代原 workflow 的状态/锁/字节/签名检查，也不允许重付。
- `revoke(originalTerms)`：对已有原业务写入不可逆 deny 标记；尚无批准时也能撤销，
  过期后也能撤销。无删除、取消撤销、续期、换交易/换 request ID 的 API。

工厂闭包捕获 scope、根目录和可信时钟；不发现钱包、签名私钥、RPC 或 signer。
缺少原有 32-byte application key 时拒绝，绝不初始化新 key。

## 精确绑定与有效期

保存完整实际 runtime preview，包括 request/wallet alias、businessKey、完整 termsDigest、
规范化完整条款、完整 paymentPolicy/binding、unsignedTransactionHash、全部交易字段
（type/chainId/nonce/to/data/value/gasLimit/maxFeePerGas/maxPriorityFeePerGas）及保守结果标记。
未知/缺失字段、会丢失内容的非 JSON 值和自行宣称 verified 的 preview 均拒绝。
JSON 属性顺序不作为额外权限；内容做严格深比较，冻结快照，调用方异步修改不能改变批准。

仍由可信的现有 EVM runtime 生成实际 preview、重建/核对交易字节和哈希，并执行 asset code/
签名/广播检查。**批准存储不是另一套交易编码器，也不认证交易来源。**
不得用供应商自拼的相似 JSON 代替可信 runtime 的实际 preview。

批准要求明确 UTC `expiresAt`，不超过原条款 expiresAt；每次核验检查
`max(terms.notBefore, approvedAt) <= now < min(terms.expiresAt, approval.expiresAt)`。
同一业务只保存一份批准；完全相同 review/expiry 的重复显式批准返回原记录，不改变时间或
密文。变更 nonce、fee、hash、条款或 expiry 不会覆盖/续期，必须停止并按原证据人工处理。
当前切片有意不提供“批准过期后重新签发”流程。

## 持久化与并发

复用 agent-core 的加密存储、独占发布、文件/目录 fsync；不创建第二套付款 journal：

```text
business-payment-approvals/<businessKey>.json
business-payment-approvals/<businessKey>.lock
business-payment-revocations/<businessKey>.json
```

批准与撤销共用独占 owner lock。写操作出错保留 deny lock（包括已存在批准的冲突写入）；
核验在异步读取前后检查锁/撤销，锁存在就不视为获批。不自动重试、清锁或覆盖记录。
释放锁若失败，尝试独占恢复 deny lock，绝不覆盖不同 owner；若文件系统持续不可写，
无法保证恢复或目录 flush，操作仍失败，需停机保留证据。崩溃可能留下已写记录和锁，
也可能在成功发布/释放之后丢失响应；不能仅凭宿主报错判断写入从未发生。

原业务/原 workflow/批准不是跨存储原子事务；批准记录不能覆盖原执行状态/锁。
同用户恶意删改/换 root/换 key、时钟作弊、NFS/分布式一致性、企业身份/双人审批/职责分离，
都不在该本地能力的保障内。加密 application key 与密文在同一宿主，不构成企业信任根或
防篡改历史审计。批准内容不包含密码/私钥，但业务资料和本地日志仍须保护，不应直接上传。

## 与原执行/异常恢复组合

可信操作员先用无 signer/transport 的原 EVM runtime 取得实际 preview，独立审阅后批准。
随后 B2.B 的 `verifyApproval` 使用该 store 的只读核验器；所有原请求/原 journal/完整条款绑定
不变。现有 `authorize` 和紧邻签名前、广播前的 revalidation 检查当前批准及有效期。

撤销/批准过期若在上述检查点被观察到，阻止下一个签名/广播回调；已签名则保留 signed hash
和原 unknown，不制造新 ID、不重试。签名进行中不能撤销已产生的签名，广播发生后也无法
撤回交易。跨进程撤销与签名/网络广播**不是原子事务**：最后检查与回调之间仍有竞争窗口；
这不是链上可撤销授权或强隔离 signer。原恢复仍只读，不因批准存在而解锁/重付。

业务结果继续保留 `authorizationVerified:false / assetIdentityVerified:false /
paymentVerified:false / resubmissionAllowed:false / finality:not-assessed`；本地人工批准
不等于企业授权已被独立认证、资产真实性、商户到账、交付或最终性。

## 验证与下一步

通过 [隔离 runner](./48-isolated-regression.md) 执行合成测试，禁止在带真实 dotenv 的原
checkout 运行广泛测试。测试覆盖精确绑定、缺失/撤销/期限/篡改、进程重启、多进程竞争、
写入/释放失败及 SIGKILL；provider 组合使用实际 EVM runtime、固定公开签名 fixture 和 mock
transport，分别验证 native/ERC20 及异步撤销、过期、ACK 丢失后的原 hash/unknown/replay 拒绝。
55项新批准用例、20项新增组合用例及完整1,783项非CLI测试通过；179脚本测试、全仓类型
检查/构建、CLI帮助与116文件链接检查通过。CLI全量出现3项既有失败，后因系统盘压力停止；
3项单独复验通过不等于完整CLI门禁通过。结果与偏差见
[回执](./evidence/b2b/2026-12-27-e230-business-host-approval.json)和
[PROJECT_STATE](../PROJECT_STATE.md)；不替代发布或商业验收。

下一步是把独立准备预览、可读业务/付款审阅、明确批准/撤销和原 ID 恢复接入**监督式操作员
流程**，再让 CLI/SDK/MCP 统一消费一个业务服务。当前测试中的准备步骤不是已开放命令。
供应商独立收款证据、交付、对账导出，以及 stable host/model 与实链验收仍需分别完成。
