> Historical snapshot of `docs/31-zksync-roadmap-assessment.md`, archived on 2026-12-25.
> Not an active plan, implementation claim, or authorization. Earlier proposals
> and status wording are preserved as history; ADR-0002 option B is Accepted.
> Use the [current version plan](../../24-next-release-roadmap.md),
> [current execution plan](../../../PLANS.md), and
> [latest state](../../../PROJECT_STATE.md). Relative Markdown links were relocated.

# ZKsync 路线复核与 Agent CLI 技术排序

核对日期：**2026-12-24（UTC）**。性质：事实评估与版本建议，**不是迁移、部署或发布授权**。
仓库基线：`feat/workflow-execution-v2` / `61f12d7`，含此前尚未提交的312接入等改动。
本地根包与 CLI 包版本均为 `1.1.0`；本轮未查询 npm dist-tag，不能据此断言注册表最新版本。

## 2026-12-25 决策更新

所有者已批准ADR-0002方案B，并将B2B Agent Payment明确为商业主线，Polygon对标能力为基础。
下文保留12月24日的资料评估与当时提案，不把其中“待批准”理解为当前仍待路线确认。
最新目标见[B2B产品计划](../../32-b2b-agent-payment-product-plan.md)，版本顺序见[重排计划](../../24-next-release-roadmap.md)。
本更新不修改原证据时间，也不意味着已部署/迁移或已支持B2B。

## 结论

**建议 EVM-first、ZKsync-aware、payment-first；保留 EraVM 兼容，不再默认扩建 EraVM 专用合约。**

这是一项待批准的方向建议，落实方案见 [ADR-0002](../../adr/0002-zksync-os-capability-boundary.md)。
当前默认链、`sed-lite` 主 AA profile、已有钱包与防重发规则均不改变。

1. ZKsync 的官方战略重心已转向机构/企业应用、Prividium 与互操作，而不是仅扩展 Era DeFi。[S1][S2][S10]
2. Atlas 是包含 OS、sequencer、prover 的技术栈升级，不是一个可直接填入 CLI 的网络名称。
   OS 的 EVM 支持值得优先研究，但不能推出312已是 OS，或现有 native-AA 可原样运行。[S5][S6][S7]
3. **不能把整个 OS 都叫作 Developer Preview**：Matter Labs 的 Q3 报告称 OS v33 已在其运营的
   主网上运行；公开可接入的 Developer Preview 与具体机构主网是不同验收对象。[S2][S6]
4. 应先交付一条可恢复、商户到账可核验的支付任务，再接支付协议与受限自动化。
   “EVM 兼容”是降低集成成本的条件，不是本产品的竞争壁垒。
5. 暂停此前未获授权的312 Account + Hook 部署提案。已充值测试币与只读预检证据保留，
   不退款、不转移、不认定312工作作废；是否继续写链由明确的验收用途决定。

## 一、事实分层：路线图、交付报告与可用网络不能混为一谈

| 事项 | 本轮核对到的事实/声明 | 对本项目的含义 | 证据边界 |
| --- | --- | --- | --- |
| 官方战略 | 2026路线图强调 Prividium、Connect、OS；2026-10-12 的 Q3 报告说明6月调整了互操作优先级，私有互操作先于 Gateway 公共互操作 | 不能把公共多链 DeFi 聚合作为下一版默认主线 | 官方方向/交付声明，不是本项目的客户需求调查 [S1][S2] |
| EraVM | 2026-09-04 安全更新说明新功能开发停止，保留安全维护，开发重心转往 Atlas/OS | 保留已实现路径与必要修复；新增 VM 专用投入需要理由 | 不由维护措辞推算停网日期，也不宣称既有账户立即失效 [S3] |
| OS 实际交付 | Q3 报告称 v33 运行于 Matter Labs 运营的主网 | 不能以公开 preview 文档否定生产 OS 链的存在 | 本轮没有接入这些主网；这不是对所有链/客户的可用性保证 [S2] |
| 公共测试入口 | Era Testnet 为312；公开 OS Developer Preview 为8022833 | 两套链身份、资金、合约、证据分离 | 官方网络资料；本项目仅已有312实链证据，未对 OS RPC 探测 [S4][S6] |
| EVM 与账户 | OS 提供标准 EVM 工具链；FAQ 不支持 EraVM native-AA，支持 ERC-4337；EIP-7702 仍标未支持 | 账户、授权、交易封装和 paymaster 必须单独验证 | 文档支持4337不代表已找到可用 bundler / EntryPoint / paymaster [S5][S7] |
| 公共 Connect | 公开 overview 标注 not live；官方文档仓库固定快照又写 messaging 已可用 | Messaging、asset transfer、bundle、relayer 分开验收，不给总开关 | 官方材料存在差异，不能据此断言全部可用或全部不可用 [S9][S15] |
| Prividium Connect | 2026-11-10 公告面向机构资产/账本连接；公共链规范部署及费用机制仍需治理批准 | 与公共 ZKsync Connect 不作为同一现成服务；等目标环境和需求明确 | 公告与条件性发布方向，不是公共 CLI 可直接依赖的 endpoint [S10] |
| 企业接入 | Prividium 开发资料包含受权限控制的 RPC、身份/访问边界 | 未来需要企业认证 adapter；不是给公开 RPC 换个 URL | 本轮没有机构环境、凭证或客户授权 [S11] |

### 需要纠正的三个推论

- **“312的新测试网 = Atlas”不成立**。现有312接入按 EraVM 路径编译/预检；EraVM 的 EVM Interpreter 也不是 OS 执行环境。[S8] 未来链可能升级，
  因此 chain ID 也不能永久代替 VM/version 识别。[S4][S6][L1]
- **“EVM代码能部署 = 现有钱包和支付已兼容”不成立**。OS 的账户机制与 EraVM native-AA 不同；
  要分别验证字节码目标、gas/pubdata、交易、receipt、授权及结算。[S7]
- **“低延迟/快速证明 = 商户最终到账”不成立**。区块 inclusion、动作执行、资产证据与选定网络的
  settlement/finality 必须独立记录；本仓库目前的 reconcile 明确不作付款验证。[L2]

### 对资料时效和矛盾的处理

2026路线图是方向，不把已经过去的季度目标自动标成已交付。交付报告优于早期时间表，但仍不是
我们自己复核过的链状态。公开文档有 preview 语境；Q3 主网交付报告不证明公开 preview 的
每项能力均已更新。Connect 的公开页与固定仓库快照不一致，保持“待按组件/网络验证”。

OS FAQ 仍写初版 Cancun、Pectra/7702 后续支持，不能当作2026年末所有 OS 链的统一 hardfork
状态。真实接入前须记录目标网络的实际版本与所用 opcode/交易类型支持，不能默认编译器最新
target 即可运行。[S7] 本轮不指定未经验证的编译器、EntryPoint、token 或 facilitator 地址。

## 二、仓库目前的真实阶段

判断：**已有分发和离线执行可靠性基础，尚未完成新目标环境的付款产品验收。**
不是“以前链操作都错了”，也不是“还差部署几份合约就能商业化”。

| 层次 | 已有资产 | 缺口与风险 | 本轮检查入口 |
| --- | --- | --- | --- |
| Agent 接入 | CLI / SDK / MCP、skills、JSON、next / recovery guidance | 缺固定真实 host/model 的任务完成率基线；不能用 mock 30/30 替代 | `docs/22-mcp-client-onboarding.md`、`docs/25-workflow-evaluation.md` |
| 可靠提交 | native/token workflow journal、互斥、故障/恢复与旧请求边界 | low-level、funding、DeFi 不共享完整保护；新授权协议也不能自动继承 | `packages/agent-core/src/workflow-execution-store.ts`、`docs/26-local-execution-store.md` |
| 测试网 | 312独立注册、只读核验、获批单次充值及 EraVM 合约估费 | 不等于公开 CLI bridge、AA执行、商户到账验收；OS无本项目实测 | `docs/30-era-testnet-312.md`、[L1] |
| VM/账户 | provider 使用 `zksync-ethers`；sed-lite Account 依赖 IAccount、TransactionHelper、onlyBootloader 等 | 不能只换 solc 就当标准4337账户；必须保留旧请求编码绑定 | `packages/provider-zksync-wallet/src/provider.ts`、`packages/account-profiles/contracts/sed-lite/Account.sol` |
| 委托权限 | 审批策略、本地 owner、已有 Hook 实现 | provider 对 session-key 执行明确报 `SESSION_KEY_NOT_SUPPORTED`；审批记录不等于可撤销受限密钥 | wallet provider；`docs/23-agent-product-audit.md` |
| 付款结算 | 只读 receipt/envelope 查询、离线 settlement 与 sed-lite 模型 | production 仍是 `paymentVerified:false` / `finality:not-assessed`；商户视图不能以本地 paid 代替链证据 | [L2]；`packages/agent-pay/src/settlement.ts`、`payment-request.ts` |
| 商业支付 | Agent Pay request、hosted preview、handoff/feed | 还不是已验收的 x402 服务或多租户支付平台 | `docs/18-agent-pay-architecture.md` |

这些结论来自本轮阅读和已有证据，**没有重新运行历史功能测试**。资金余额/费用只引用原证据
时间点，不宣称本轮重新确认钱包余额。旧测试报告不修改为“当前通过”。

## 三、技术优先级：哪些先做，哪些明确不做

| 优先级 | 事项 | 排序理由 | 可观察交付 |
| --- | --- | --- | --- |
| P0 | 按链/version 的能力清单及签名前拒绝 | 阻止把 OS、EraVM、EOA、AA 误用为同一执行面 | 每项记录 declared / offline-tested / live-read / live-write 证据；未知能力不得写 |
| P0 | 一条标准 EVM 支付路径的隔离验证 | 对齐官方技术方向，并复用现有 ethers，而非先重写账户体系 | OS只读探测、离线 EVM 构造/解析，获批后再做真实最小转账 |
| P0 | 商户到账证据与网络级 finality policy | 付款产品最重要的正确性缺口 | 原 request/action/hash、交易/日志/区块、资产金额、确认层级可核对；不匹配不报 verified |
| P0 | 现有 journal / 恢复边界继续生效 | 不能因更换交易适配器丢掉已完成的可靠性投入 | 同请求并发、RPC未知、写盘故障/重启不盲重付；旧 provenance 不回填 |
| P0 | 最小真实 agent 任务评测 | 优化的是完整任务，不是命令数量或 schema 数量 | 一个固定 MCP host/model、版本/成本/人工介入/拒绝结果留档，预算单独批准 |
| P1 | 受限授权方案选型与负例原型 | 是无人值守支付的必要门槛，不是“以后再管安全” | 验证4337基础设施、撤销、额度、过期与签名范围；未完成前只称 supervised |
| P1 | 一条标准支付协议接入 | 避免把 Agent Pay 做成封闭请求格式 | 优先评估 x402 的一个 exact/资产/服务组合；不能先承诺支持矩阵 |
| P2 | Prividium 企业 adapter | 战略相关，但没有目标客户/网络时易过度建设 | 由真实试点触发：认证、权限、审计/隐私边界与业务对账 |
| P2 | 一条 swap 或必要补给路线 | 只为已证实的付款资金需求服务 | 独立完成资产/路由/额度/滑点/失败恢复证据，不能解除312默认 DeFi门禁 |
| 暂缓 | 新的 EraVM专用 AA扩张、全量 Hook/paymaster 重部署、通用多链聚合、身份/TEE、完整 SaaS | 不能直接关闭当前付款产品缺口 | 保留代码与历史证据，不做机会主义删除或大重写 |

**边界原则**：支付请求、幂等/执行记录、审批、结算语义留在共享 runtime；
VM编码、账户执行、代付、跨层状态留在明确 adapter。沿用现有包边界，不为本评估新建平台框架。
`sed-lite` 继续是已有 EraVM 主 profile；未来 OS adapter 不伪装成 sed-lite，也不改写旧记录。见 [ADR-0002](../../adr/0002-zksync-os-capability-boundary.md)。

Prover/sequencer升级值得跟踪，但对本CLI首先体现为费用、执行观察和确认策略的变化，
不应把下一版变成证明系统研发或TPS展示。未来执行环境也不列入当前支持承诺。
Prividium列P2是基于本项目尚无明确企业环境/客户；若获批试点直接需要它，应重新排序，
不是认为企业方向不重要。

## 四、Agent Payment 的最短商业验证路径

### 先证明什么

先选一个商户/服务、一条测试链和一种已核实资产，打通：

`支付需求 → 明确授权 → 持久化执行 → 提交/未知处置 → 链上到账核验 → 交付资源/业务对账`

业务核心是 payment intent、merchant/payee、asset/amount、费用上限、有效期、执行尝试、证据与
资源交付的对应关系，不是先发行 token、部署 escrow 或编写一套新智能账户。
原生ETH可用于执行基线，但不作为稳定币商业可行性的替代；测试ERC20也不等于真实USDC支持。
没有已核实资产时必须把资产准备列成单独获批工作，不冒用其他链的 token 地址。

标准 EVM-first 不意味着一切都做成通用 EVM CLI。差异化应是：**可解释的 ZKsync网络能力、
链上证据、恢复与权限边界**，而不是 RPC 命令包装。rollup 有效性证明也不自动赋予支付业务隐私；
未来企业隐私/权限需求须在具体部署与数据处理方式上单独设计。[S11]

### 为什么 x402 值得评估，但不能直接列为已兼容

x402 的协议可扩展到兼容网络，但 scheme、签名方式、资产能力、facilitator 实际支持必须一致。
官方网络支持资料并不能证明选中的 ZKsync链已经有可用服务。[S12]
钱包资料还区分 EOA、ERC-1271/6492 和 session-key，不能从“支持4337”推出所有支付签名可用。[S13]

尤其需要新增的安全设计，而不是仅加一个 HTTP402 handler：

- 商户/402响应都是不可信输入，不得自动改变链、收款人、金额、额度或许可范围。
- token authorization、UserOperation 和普通交易不是同一身份；签名发出就可能产生可执行权利，
  不能等拿到 txHash 才记幂等状态。原 journal 保证不能直接宣传覆盖这些新路径。
- 链上交易 Hook 不一定约束 offchain typed-data 支付授权，需验证相应签名策略。
- 支付成功但资源交付失败、超时重复请求、同授权重复提交，都必须能对账；不声称天然
  exactly-once，也不为“HTTP重试”重新签付款。
- 第一条商业试点可采用人工批准；受限委托未验收前不宣传无人值守或 agent 无权超额。

这也是建议先把2.0付款/恢复闭环做实，再做2.1协议试点的原因；原型调查可提前，不能绕过门禁。

## 五、对标 Polygon：比任务，而不是复制全部生态

对照固定为官方仓库本地干净快照 `360e65e2445f76239315f4bc1d8d6d5dfd4d69ac`
（2026-12-21），不是本轮联网拉取的最新HEAD，也没有实跑其服务。
README展示 allowance/session onboarding、支付/资金操作、x402 和按任务读取的 skills。[S14]
这是一份能力/体验参照，不是第三方安全审计或同条件性能对比。

| 用户任务 | 我们的验收问题 |
| --- | --- |
| 干净环境首次使用 | 不依赖开发者私有 `.env` 和历史部署记录，能否识别网络并说明缺什么？ |
| 批准一次，按边界执行 | 哪些限制由本地进程、独立 signer、链上账户强制？撤销/过期是否真能拒绝？ |
| 付一次钱 | 是否关联原请求与商户到账证据，而不只回一个 hash 或本地 paid？ |
| 断线/重启恢复 | 是否能查明已提交/未知，而不换ID再付？ |
| 购买一次API服务 | 签名、扣款、交付、失败对账是否闭环？ |
| Agent 自己完成 | 固定 host/model 能否找到正确步骤？工具调用少并不自动代表更好 |

建议的**未来验收目标，不是当前成绩**：保持原30场景完整通过；增加20个版本化真实任务
（正常/歧义/越权/环境故障/恢复各4个），同配置至少3轮，逐项报告分母。
安全负例均须正确拒绝；正常任务目标≥90%，任何观测到的重复付款、错误链写入、错误 verified
均为阻断项。模型成绩不能豁免确定性执行测试；小样本门禁不能证明市场排名第一。未获模型预算前不调用付费模型、不伪造任务成功率。

## 六、版本建议与进入条件

详细执行顺序以[版本规划](../../24-next-release-roadmap.md)为准；下面是本轮建议，不是排期承诺。

| 顺序/版本 | 硬交付 | 不纳入的范围 | 进入/退出门槛 |
| --- | --- | --- | --- |
| 决策批，不发版 | 批准 capability ADR；隔离 OS只读/离线验证；选定一条有证据的目标环境 | 不自动切默认、部署或迁移 | 没有可用 OS环境时记录阻塞，不能静默退回 EraVM 扩建来凑版本 |
| `1.1.1` 可选维护补丁 | 原已实现 checkpoint/MCP修复按兼容范围隔离 | 不把2.0 breaking changes整支打包 | 仅当已发布用户需要且能独立验收；不阻塞2.0主线、不自动发布 |
| `2.0.0` | 选定环境的一条**有人监督**付款闭环、链证据、恢复、CLI/SDK/MCP一致与真实任务基线 | 自建4337平台、无人值守、全DeFi、企业多租户 | 原30场景+新增故障/适配负例；获批测试交易/商户证据；发布前另获授权 |
| `2.1.0` 条件性 | 一个 Agent Payment / x402 试点组合，请求→授权→付款→资源交付→对账 | 多种scheme、全部facilitator、平台化 | 独立签名/授权幂等ADR、资产与服务可用、预算/认证授权明确 |
| `2.2.0` 条件性 | 基于已验证4337/账户组件的受限自动化：额度、撤销、过期、签名范围 | 原生重写AA框架、默认开启7702、全面企业平台 | 越权负例、基础设施与审计/信任边界证据完备；否则不能开放无人值守 |
| 之后按需求 | Prividium试点、必要资金路线或一条DeFi扩展 | 不预设另一个大版本包罗所有生态 | 真实需求与前序可靠性达标，重新评估公共Connect组件实际状态 |

受限授权调查在P1提前进行，**不是等到2.2才开始研究**。若2.0必须依赖智能账户而没有可验证
组件，应收紧/调整该版本范围，不用一个不受限的owner密钥冒充受限agent账户。
第一版监督式 EOA 是否成为正式支持路径，也由ADR后的原型和所有者批准决定。

## 七、下一批建议及明确授权边界

推荐批准 ADR-0002 方案B后，先做三个小交付，而不是重写整个 provider：

1. **能力契约**：在既有 `agent-core` / provider边界描述网络与执行能力，默认未知拒绝；
   记录证据来源/version，补 EraVM/OS 混用的离线负例。具体公共字段另做设计，不把本文件当API。
2. **隔离只读探针**：仅公共配置与白名单方法，核对候选OS链身份、L1归属、区块/receipt字段；
   不读钱包密钥、不加为默认、不注册写能力。不可达要区分网络环境限制与节点错误。
3. **离线最小EVM支付验证**：复用已安装 ethers，构造/解析直接付款、验证receipt/资产反例；
   本地EVM工具若缺失先报告，不自动装依赖/启动Docker。没有实链证据不提升为write-supported。

随后才提出“在哪条链、哪个账户/资产/收款人、几笔操作、每笔及总费用、失败停止方式”的预算。
新的EOA、4337、paymaster、测试token部署、授权签名、RPC凭证、客户数据、付费模型、发布/推送
都不在当前评估授权内。旧的312充值授权已经用完，旧0.001测试ETH部署建议从未获得批准。

## 八、主要风险与触发条件

- **路线漂移**：每个执行批开始核对与其相关的目标网络资料；新官方材料只触发重新评估，不自动改默认。
- **过度迁移**：保留312/300/324与旧请求的独立身份，旧执行编码不自动映射到EVM；不做账户/资金搬迁。
- **基础设施缺口**：没有目标 EntryPoint/bundler/paymaster/facilitator 证据时只声明未验证，不能推断上线。
- **测试与商用混淆**：测试ETH、测试token、preview、receipt inclusion均不能单独支持商业就绪结论。
- **企业范围失控**：官方押注机构不代表我们立即开发银行平台；先用真实商户任务验证付费价值。
- **版本失控**：不为“推进”频繁 bump，不改catalog刷通过，不重复执行无关全量gate来代替新增证据。

## 来源与复核方式

外部资料均于2026-12-24核对；发布日期只在已确认时列出。文档声明不是本项目RPC实测。
引用是事实摘要，不含性能/费用保证；下表保留可回访地址。

| ID | 一手资料 | 地址/固定身份 |
| --- | --- | --- |
| S1 | ZKsync Roadmap 2026 | `https://www.zksync.io/blog/zksync-roadmap-2026` |
| S2 | Matter Labs Q3 2026 Deliverables Report，2026-10-12 | `https://forum.zknation.io/t/matter-labs-q3-2026-deliverables-report/1172` |
| S3 | EraVM Security Update，2026-09-04 | `https://www.zksync.io/blog/eravm-security-update` |
| S4 | Era network details；312为新的独立测试网络 | `https://docs.zksync.io/zksync-network/zksync-era/network-details` |
| S5 | OS overview：Atlas组成与标准EVM工具链 | `https://docs.zksync.io/zksync-network/zksync-os` |
| S6 | OS Developer Preview network details | `https://docs.zksync.io/zksync-network/zksync-os/network-details` |
| S7 | OS FAQs：账户/VM/hardfork限制，含preview语境 | `https://docs.zksync.io/zksync-network/zksync-os/faqs` |
| S8 | EraVM EVM Interpreter overview；不是OS环境 | `https://docs.zksync.io/zksync-protocol/era-vm/evm-interpreter/overview` |
| S9 | 公共 Connect overview：状态按公开页面保守处理 | `https://docs.zksync.io/zksync-network/zksync-connect` |
| S10 | Introducing Prividium Connect，2026-11-10 | `https://www.zksync.io/blog/introducing-prividium-connect` |
| S11 | Prividium Developer Considerations：访问/开发边界 | `https://docs.zksync.io/zk-stack/prividium/developer-considerations` |
| S12 | x402 Network Support：按network/scheme/facilitator核对 | `https://docs.x402.org/core-concepts/network-support` |
| S13 | x402 Wallet Compatibility | `https://docs.x402.org/advanced-concepts/wallet-compatibility` |
| S14 | 官方 Polygon CLI README；本地固定快照，未实跑 | `https://github.com/0xPolygon/polygon-agent-cli`；commit `360e65e2445f76239315f4bc1d8d6d5dfd4d69ac`，`packages/polygon-agent-cli/README.md` |
| S15 | 官方docs固定快照：Connect messaging说法与公开页不同 | `https://github.com/matter-labs/zksync-docs/blob/8a19fbb2c0a23f1973e2ffb5ef008afd744bfa7e/content/00.zksync-network/45.zksync-connect/00.index.md` |
| L1 | 本地312充值、只读接入与合约估费证据 | [312能力边界](../../30-era-testnet-312.md)、[证据索引](../../evidence/README.md) |
| L2 | 当前reconcile与付款模型边界 | `packages/agent-core/src/workflow-reconcile.ts`、[结算契约](../../27-settlement-evidence-contract.md)、[执行绑定](../../28-sed-lite-execution-binding.md) |
