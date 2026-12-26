# E2.13 接口、MCP 与 Skills Review — 2026-12-26

## 结论与范围

**OS 原生币监督付款的接口接线与操作指引已补齐本批明确缺口，但不能说所有接口或
B2B Agent Payment 已经完善。** 这是当前开发工作树的本地接口 Review，不是一次
完整安全审计、真实 Agent 成功率评测、真实链验收或新版本发布。

本地命令图清点：34 个根命令、173 个命令节点（含根）、157 个叶命令；alias 不另计。
标准工具目录为63个，SDK/tool factories/受信MCP的这63个名字一致，全部有显式MCP输入
schema。经本页后续权限批次调整，开发版默认MCP仅8个已审查只读工具加1个helper；
宿主显式 `trusted` 才提供63个工具加 `zkAgentRecommendedSequence`，合计64个。**157 个 CLI 叶命令
不等于63个工具，不能把标准工具目录一致性称为全部 CLI 能力的 SDK/MCP 一比一覆盖。**
Skills 共9份 `SKILL.md`（本批新增 OS 专项1份），QUICKSTART 与插件 manifest 一起检查。
已安装旧插件缓存不是当前仓库内容；本批不更新缓存、不安装插件、不运行真实签名/资金操作。

## 接口检查矩阵

| 表面 | 本批检查与可观察结果 | 边界 |
| --- | --- | --- |
| CLI 注册/帮助 | 整体命令树；重点复核 evm-signer、evm-start/check/run、recovery-plan 的选项与配置接线；新 skill 中6条完整命令通过实际 Commander 解析 | 不是逐个执行157条命令或验证全部链上实现 |
| CLI JSON/终端 | 沿用 OS 专用隐藏输入、错误脱敏和非TTY拒绝验收；本批补 MCP 帮助中的 OS 边界 | 不绕过审批，不接管操作员PTY；旧参数入口未删除 |
| SDK | 核对运行时导出、context选项转发和默认权限；新增公开只读恢复工厂/类型与独立reader注入，独立解包安装门禁覆盖运行时导出 | 后续补真实声明交付及独立strict消费者，见下 |
| 标准工具 | factories、名字、目录、所有已提供 exampleInput 与 MCP schema 一致性；OS CLI 映射明确 `--config`；补 reservation 输入示例 | JSON不能携带宿主RPC、policy、signer、reader或授权 |
| MCP | 受信63个显式schema、effect hints；默认白名单、真实stdio双profile discovery/call/提权拒绝/EOF | 非法参数可由协议层拒绝，不能要求与业务错误同一个 envelope |
| Recovery | 默认不联网；显式原hash查询；reader跨 SDK/tool/MCP 转发；选择的reader失败不回落到provider；不改journal/钱包/checkpoint | `queryReceipt` 是显式意图，仍需外部授予查询权限；不代表独立商户核验 |
| Skills/插件 | 根路由、9份skill frontmatter、QUICKSTART、链接、插件发现路径；OS示例配置通过真实解析器并离线预览；旧signer示例改为公开show | 插件只声明技能包，不能把安装skill说成已启动/配置MCP |

## 已修复的明确问题

### 0. 高优先级：旧钱包工具默认脱敏漏了本地执行私钥字段

`wallet-lifecycle-tools.ts` 的公共wallet响应脱敏只去掉旧
`sessionPayload.sessionPrivateKey`，没有处理后来加入的
`localExecutionAuthority.privateKey`。因此不传敏感导出选项时，SDK/MCP导出仍可能返回
本地执行私钥，且bundle标成 `sensitiveDataIncluded:false`；同一helper用于其他生命周期
返回值。这是实际缺陷，不是仅仅文档缺失。

本批仅用内存wallet和不可作为私钥的合成标记复现，不加载真实钱包。修复按已有CLI
脱敏模式，同时清除两个已知秘密字段，保留公开signer元数据；不改持久化密钥、
不迁移钱包，也不改变操作员显式敏感备份的已有行为。回归检查默认/显式false导出、
MCP text/structuredContent、restore公开响应与内部原始记录不被清空。

如果过去把这类含本地执行私钥的钱包响应交给过模型或第三方日志，应由操作员复核
暴露范围并考虑轮换相应旧密钥；本批没有检查真实日志，也没有证据证明某个真实密钥
已经泄露，不能声称已替你轮换或清除历史副本。

### 1. 独立只读恢复源没有贯通公开 SDK/tool context

原先 `createEvmPaymentRecoveryReader` 仅从内部 provider 包导出，而 recovery tool
固定从 `context.provider` 取读取方法。公开 SDK 的便捷 context 无法直接指定独立恢复源，
与新的显式CLI config路径不对齐，使用者容易误以为pending read transport也负责恢复。

现在公开 SDK 同时导出 `createEvmPaymentRecoveryReader` 与
`EvmPaymentRecoveryReader`，所有 context factories 转发 `evmPaymentRecoveryReader`。
恢复工具在提供reader时只选它，不在失败或缺少方法时逐项混用默认provider。
未提供时保留旧provider行为，不静默删除既有兼容入口。

```ts
import { createEvmPaymentRecoveryReader, createZkAgentToolContext,
  createZkAgentMcpServer } from 'zk-agent-cli';

// Trusted host code only, with separately approved explicit endpoint/fetch/store.
const context = createZkAgentToolContext({
  executionStore,
  evmPaymentPolicy: approvedPolicy,
  evmPaymentRecoveryReader: createEvmPaymentRecoveryReader({ rpcUrl, fetch })
});
const server = createZkAgentMcpServer({ context });
```

这是接线片段，变量必须由宿主实际提供，不是可直接运行的无配置脚本。
没有 Keystore loader、自批准、签名权限或网络授权；`queryReceipt` 仍须显式选择。
默认 SDK context 保留现有dotenv行为；不要把CLI `--config` 跳过dotenv的保证套给它。

### 2. MCP 缺少副作用提示，旧 status/next 不能简单按名称当只读

所有注册工具补 effect hints。已复核的本地getter、恢复、reconcile与OScheck标明只读；
OSstart是本地保留写入；OSrun可能广播。其余旧路径先使用保守提示，而不是根据
`read` 分组、`preview/status/next` 名字推断只读或可重试。尤其 checkpoint status/next
会保存checkpoint，仍为非只读、非幂等提示。

这些 annotations 只帮助客户端展示/选择，**不是授权或安全边界**。有RPC读取的只读
工具仍标 open-world；本地保留不是可无限重试的新请求生成器。没有宣称全部旧工具
都已完成最细粒度effects建模。

### 3. Skills 没有覆盖新的OS操作路径，且仍示例化传私钥参数

新增 `skills/zk-os-payment/SKILL.md`，独立说明开发版本、显式配置、隐藏凭证输入、
预览/预检/人工审批和原ID恢复。根skill优先按Era/OS分流，其他7个专项skill补边界。
根/AA/relay中的秘密参数示例改成实际存在的 `wallet signer show --name main`，并明确
show只能检查，不会修复/附加密钥。没有删除旧CLI行为，也没有把旧钱包视作已迁移。

旧chain300示例也不再被描述成新Era312的执行验收；专项skill标明312的DeFi显式门禁，
不改链、不复制旧部署地址来让示例运行。所有专项skill明确不能拿Era桥/代币/paymaster
默认值推导OS支持，不能通过改ID、
路由或paymaster重付未知交易。Agent Pay本地状态修改不证明商户到账。

## 保留的错误与权限契约

- CLI业务错误使用 flat JSON：`{ok:false,code,message,...}`。
- 标准工具/SDK使用 `{ok:false,error:{code,message,...}}`。
- MCP业务返回 `{ok,toolName,result}`，text与structuredContent一致；失败标
  `isError:true`。schema/协议层拒绝可能直接返回JSON-RPC参数错误。
- 不为了表面统一而破坏这些已有封装。v2若要改错误形状，需要专门的兼容与迁移计划。
- OS四类输入是严格对象；旧工具仍有passthrough schema与各自运行时校验。
  “全部有显式schema”不等于“全部输入严格拒绝未知字段”。
- 新CLI Keystore不通过MCP暴露；plain stdio启动不读取OS config、不自动解锁。
  同用户无限shell/PTY权限不构成真正的人机密钥隔离。

## 尚未完善：后续优先级

0. **已实施的权限修复，仍有明确边界**：开发版默认MCP只注册8个已审查只读工具
   和helper，不注册wallet export/create/restore、审批、旧写入、OS start/run及别名。
   仅宿主 `--profile trusted` / SDK `profile:'trusted'` 恢复全部旧能力，含显式敏感
   导出和 `createWalletTool` 返回的审批通道解密秘密 `sessionSecretKey`。
   同时收紧低层SDK导出flag：只有boolean `true`才敏感导出，字符串/对象等truthy值
   不能误触发秘密返回；MCP wire schema仍拒绝非boolean值。本地人工备份不变。
   不能由工具JSON、signer存在、`--legacy`协议选项或Agent自称批准提权。
   discovery和实际call统一由注册白名单限制，helper只推荐可调用阶段，可能为空。
   保留本地人工备份和直接SDK受信API，不把read-only说成OS沙箱或任意元数据脱敏器；
   需隔离storage/读取授权；published1.1.0和旧插件缓存尚无本次限制。
1. **已实施SDK类型交付**：用已有TypeScript从真实源码生成两个公开入口和传递类型，
   私有workspace引用转为包内相对声明路径；exports映射types后保留JS default入口。
   发布门禁在独立离线安装项目中strict、`skipLibCheck:false`检查正反类型断言，拒绝
   从workspace解析类型。不再以源码type export冒充npm声明交付，也没有手写any壳。
   此前复现的TS7016及首轮验证记录保留为历史，不能误读为首次Review已修复此项。
2. **B2B业务接口尚未贯通（范围缺口）**：63个工具偏钱包/workflow/discovery，
   `payment submit/workspace/handoff/feed` 等CLI请求层并没有对应的标准工具。
   下一批应先定义最小只读请求/导出契约，再设计明确授权的写入接线，不能新增一个
   “任意CLI执行”工具来冒充覆盖，也不能将现有请求状态当商户结算证明。
3. **真实资产与B2B验收未完成**：E2.14已接通精确ERC20配置与离线异常恢复；
   USDC/USDT身份、ERC20真实链/异常恢复、企业授权、跨ID业务幂等、独立商户核验、交付与对账仍未验收。
4. **Skills行为评估仍有限**：本批验证frontmatter、发现/路由、命令解析与离线流程，
   不代表在真实模型上达到某个成功率。旧缓存需在未来明确发布/升级时验证，不能
   宣称本批修改已自动传播给安装用户。

## 验证记录

### 初次接口Review（历史记录）

本批新增9个回归case；最终定向18个case及全仓1,946个测试通过，无跳过。
`pnpm typecheck`、新测试strict类型检查、`pnpm build`、完整
`pnpm validate:release -- --json` 四阶段门禁均通过；独立解包/离线安装SDK与MCP
包含在门禁中。107份Markdown链接和9份skill YAML/name/description/fields检查通过。
`skill-creator` 的Python验证器因缺PyYAML不能直接运行，改用系统Ruby YAML安全解析
及对应字段/命名/长度检查，未安装新依赖。未进行真实模型行为评测或新插件安装验收。

首次全仓运行在一处旧 `evm-check` CLI映射字符串断言失败；改为匹配明确的
`--config <operator-config>` 映射后完整重跑通过，没有放宽断言或测试超时。
测试开发过程中修正了空存储快照与JSON序列化比较的fixture问题。
SDK strict消费者的TS7016在首次Review时是**既有未修复交付缺口**，并非当时的通过
门禁已覆盖；后续类型交付批次才修复它，不能追溯改写首次证据。

自动回归覆盖：所有目录/schema/已提供示例、effect hints、显式reader的默认零读取、
原hash收集、失败不fallback、只读不改文件、输入不能注入reader；实际stdio的schema
与annotations可见、非法authority不回显值；skill命令解析及离线配置预览；独立安装SDK。

完整命令、结果及本批文件摘要见
[本批验证凭据](./evidence/evm-capability/2026-12-26-e213-interface-review-validation.json)。
本批不访问真实凭证或保留的live journal，不签真实账户、不联网查询真实RPC、不付款、
不部署、不commit/push/发布。使用公开合成签名fixture和模拟fetch；全仓回归也会使用
隔离目录中新建的无资金合成密钥进行离线签名，不代表访问了真实账户。

### 后续：MCP宿主权限与声明发布

用户批准后实施 `read-only` / `trusted` 宿主profile。具体8个白名单工具、兼容迁移与
启动配置见 [MCP接入](./22-mcp-client-onboarding.md#development-upgrade-host-controlled-tool-profiles)。
新工具不会自动进入默认白名单；副作用annotations仍不是授权。生成配置对只读模式也
显式包含 `--profile read-only`，避免旧binary静默回退完整权限。

新增5个回归case，并扩展SDK导出flag非boolean断言。初次定向37个测试和独立离线
安装strict消费者通过，后者解析104个真实声明；最终全仓1,951个测试、typecheck、
build、新测试strict类型检查与完整四阶段发布门禁通过，无跳过。独立消费者检查
两个公开入口、正反类型断言与 `skipLibCheck:false`；门禁同时检查JS default入口
及受信兼容。9份skill frontmatter/长度检查通过。

首轮全仓有两处旧写入MCP测试仍假设默认全目录，产生undefined handler失败；现已
显式选择trusted，保留共享journal/不回落断言，全仓与完整门禁均重跑通过。声明构建
开发阶段排除了无声明输出的JSON源，并将私有包路径映射到源码后再生成传递声明；
最终不是复制缺失的类型、忽略诊断或用any补洞。
详见 [本次后续验证凭据](./evidence/evm-capability/2026-12-26-e213-mcp-profiles-sdk-types-validation.json)。
本次不读真实密钥、不执行真实RPC或资金操作，不升级依赖、不commit/push/发布。
