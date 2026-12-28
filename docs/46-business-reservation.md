# B2.A：单主机业务占位与原执行身份

日期：2026-12-27。内部草案，承接 [B1 条款](./45-post-beta-delivery-plan.md#5-e226已开始的最小-b1-内部草案)。
本批只做本地持久占位，不接通 CLI/SDK/MCP、不签发批准、不创建/提交 workflow。

## 最小设计审查

既有 workflow journal 已保护单个 request ID，但本身不识别同一业务换 ID。
本批用 B1 的可信宿主命名空间/买方/供应商/业务单号导出的 business key，
绑定唯一的 `b2b-<businessKey>` workflow ID。业务金额/收款/资产/服务等变化不改变该 key，
而是发生 termsDigest 冲突。不同合法业务仍有各自身份。业务单号必须由可信采购流程固定；
本原语不做语义重复采购识别，不把供应商换一个 businessId 当成新采购的授权。

选择**单一、不可覆盖记录 + 确定性 workflow ID**，不采用可由调用方任意指定的新 request ID，
也不增加业务索引/反向索引的两文件事务。此映射是为将来接线准备的身份，**不证明实际
workflow request 存在**。旧请求和历史交易不自动转成 B2B 记录。

- 工厂要求明确的 `namespace / buyerId / supplierId` 宿主上下文，严格匹配单据，固定当前
  storage root。调用方改变上下文不能自动获得新主体身份；将来须由可信宿主完成身份映射。
- 占位要求应用既有加密 storage 已初始化且原 key 为32字节文件；本模块不负责初始化或恢复 key。
  空/缺 key 的目录可只读检查，但 reserve 在写入前拒绝，不让新业务顺手生成替代 key。元数据检查不认证 key 的来源。
- 记录存于独立 `business-payment-reservations` collection，复用 agent-core 的加密存储、
  独占原子发布、文件与目录 flush。不更改现有钱包、workflow journal 或密钥格式。
- 记录仅含 format/version、businessKey、termsDigest、原 workflowRequestId、规范化条款和
  createdAt；创建后不更新。每次读取都验证 schema、条款/key/digest/ID 绑定。
- 用同 collection 的 owner lock 排除协作进程；落盘或锁所有权不确定即停止，保留仍存在的锁。
  没有 TTL、陈旧 PID 自动解锁、自动修复、覆盖或换 ID 重试。
- `inspect` 仅做本地读取，不初始化目录/密钥、不改原记录/锁。可报告“尚无业务记录但有锁”，
  不能解释成从未执行或允许再付。

## 行为约定

| 情况 | 行为 |
| --- | --- |
| 已初始化 storage 中的第一次有效单据 | 独占创建规范化记录，返回固定 workflow ID；不创建实际 workflow |
| 同业务、同条款重复 | 返回相同原记录/ID，不更新密文或创建时间；不是批准或提交许可 |
| 同业务、条款冲突 | 稳定错误，原记录不变；不能把冲突作为新业务 |
| 试图带入 requestId/批准/verified 等额外字段 | B1 严格 schema 拒绝，不支持 caller override |
| 宿主 namespace/主体不匹配或 storage root 改变 | 在写入前拒绝，不暗中换账本 |
| 占位文件无效/解密失败/缺少原 key | 失败关闭，不初始化替代 key、不覆盖 |
| 并发争用/遗留锁 | 拒绝本次占位，保留原身份；操作者可显式只读 inspect |
| 写入/目录 flush/释放锁不确定 | 报错且不授予任何动作；保留可保留的原锁/记录 |
| 原 v3 workflow 已 unknown/submitted/locked | 将来仍只能映射原 ID，实际执行继续受原 journal 限制；本批不解除该限制 |

## 内部接口与核对方式

开发源码中的 `createLocalBusinessPaymentStore(hostScope)` 固定宿主上下文和当前 root；
其 `reserve(terms)` 返回 `created/existing` 和原 reservation，`inspect(terms)` 返回
reservation 或 null、锁的当前存在状态。二者都返回 false 的授权/付款/重试标志。
它们不是公开 SDK/CLI/MCP API；不要以 `created`、`existing` 或 `locked:false` 作为付款许可。
锁的观察不替代实际 workflow journal 的锁/状态，两个锁有不同职责。

本地验证：`pnpm --filter @zk-agent/agent-pay test`。所有进程故障、文件篡改和 mock 提交计数
只在临时隔离测试目录/fixture 内运行，没有生产故障开关或真实交易。

## 边界与后续接线

这只是**同一 storage root 上协作本地进程的占位原语**，不是企业认证、多租户隔离、
分布式事务或抵御同用户删文件/换根目录的安全边界，也不声明物理断电/NFS 保证。
重复 reserve 的成功响应不能用于判断是否执行付款。

本批返回值继续保留 `authorizationVerified:false / paymentVerified:false /
resubmissionAllowed:false`。有效期区间在 B1 仅做语法和顺序检查，过期条款也可留作历史
比较和占位检查；**签名前仍须由可信执行入口评估当前有效性与精确批准**。

后续 B2 必须在实际入口完成：固定业务占位 → 核对/创建唯一原 v3 request → 绑定完整条款、
费用和批准 → 签名前检查当前有效性 → 原受保护执行。已有 request 不得被重新创建或替换，
已有 unknown/locked 不得变为可重试。Low-level/旧请求入口不能冒称受到本批 B2B 保护。

本批将用真实本地文件/进程和合成提交回调验证组成关系；这不是公开业务 API 已经接线，
不是链上付款、独立供应商核验、交付或 B2B 商用验收。结果见 [PROJECT_STATE](../PROJECT_STATE.md)。

后续进展（E2.28）：[B2.B原执行/批准接线](./47-business-execution.md)已在内部组合现有v3
runtime；本文件仍描述B2.A原语边界，不代表已提供公开B2B接口或商户验收。
