# ERC20 / ERC-3643 参考合约复用评估

日期：2026-12-26。范围：用户提供的本地参考源码、现有测试资产及离线编译。
这是复用建议，不是新架构决策、代码安全审计、许可证放行或部署授权。
[证据与源码指纹](./evidence/contract-preflight/2026-12-26-erc20-reference-review.json)。

## 结论与优先级

1. **2.0 基础 ERC20 付款验收优先复用项目已有 MIT 测试代币**，不为此引入整个发行平台。
   这是候选建议，尚未选定实链资产或部署。测试资产不是官方 USDC/USDT。
2. **ERC-3643 和 ATK 用于受限资产适配与异常场景参考**。身份、冻结、暂停、合规模块
   都是普通 ERC20 ABI 之外的行为约束，不代表现有付款路径已经正确处理这些约束。
3. **ATK XvP 留给明确的企业多方交换需求**，不阻塞 2.0，也不自动变成 2.1 的必选依赖。
   B2B 商户身份、业务单据、交付与对账仍按现有产品计划实现。
4. 本轮没有复制参考合约、引入依赖或更改 CLI / SDK / MCP / Skills；参考资源进入规划，
   不等于已经增加代币发行、合规资产付款或原子结算能力。

## 本地来源与工具链边界

下列参考路径相对于主 Git 根的父工作区；它们不是主仓库源码或 npm 包依赖。
没有查询上游最新版本；版本号仅来自本地快照。

| 来源 | 固定依据 | 配置与引入成本 |
| --- | --- | --- |
| `contracts/`：ATK Asset Tokenization Kit | 本地 package 2.0.0；无 `.git`，用源码 SHA256 固定 | solc 0.8.30、Cancun、viaIR；OZ / upgradeable 5.4.0；forge-std 1.10.0、OnchainID 2.2.1 |
| `ERC-3643/` | 本地 package 4.1.3；commit `7c869e76caba5a5fe3a60ad16410b4869ba6fe06`，2026-12-14 | solc 0.8.17、London、非 viaIR；OZ / upgradeable 4.9.6；forge-std 1.16.2、OnchainID 2.2.1 |
| 主项目 `packages/paymaster-test-assets/` | 现有 MIT `StandardTestToken.sol` 与已安装 solc | solc 0.8.24；单文件、无 imports；不需要参考仓库依赖 |

两套参考均缺少各自声明的 `dependencies/` 和 `node_modules/`，本轮没有安装依赖或运行
上游编译/测试。不混用 OZ 4/5，不为了复用而修改 pragma 或升级现有编译器。
ERC-3643 的依赖安装/prepare 和项目现有 deploy 入口不属于离线评估步骤。

## 可复用内容与不能直接采用的部分

路径在本表中相对于所标来源的根目录。

| 来源 / 文件 | 适合参考或复用 | 当前决策与限制 |
| --- | --- | --- |
| 主项目 `packages/paymaster-test-assets/contracts/StandardTestToken.sol` | 可配置精度、构造时发行、transfer / approve / transferFrom | 基础测试候选；没有外部 mint。可考虑明确命名的 6 位精度测试资产，名称/供应量/接收方/部署仍待单独确认 |
| ATK `test/mocks/ERC20Mock.sol` | 可配置精度的 ERC20 测试形态 | FSL 文件，公开无限制 mint / burn；不作为商业发行模板，也不优于已有 MIT 测试代币 |
| ATK `test/utils/mocks/MockedERC20Token.sol` | 测试辅助行为 | 依赖 forge-std/Test，公开 mint / burn；不是干净的发行资产模板 |
| ATK `contracts/assets/stable-coin/ATKStableCoinImplementation.sol`、`contracts/assets/deposit/ATKDepositImplementation.sol` | 模块化资产、角色与合规设计 | 可升级发行体系而非简单 mock；StableCoin 初始化需要身份注册、合规、accessManager、抵押声明主题等。不把合约名称当储备、兑付或发行人信用证明 |
| ATK `contracts/smart/modules/TransferApprovalComplianceModule.sol` | 身份绑定预批准、过期、一次性消费、撤销测试 | 合规模块授权不等于 AI 签名授权，不直接替换现有宿主策略 |
| ATK `contracts/addons/xvp/ATKXvPSettlementImplementation.sol` | 多方 flow 同链交换、批准/撤销/取消、截止与转账失败 | 合约批准和 ERC20 allowance 是两层授权；不是完整商户支付协议 |
| ERC-3643 `contracts/token/Token.sol`、registry / compliance / proxy | 冻结余额、身份验证、合规判断和可变实现的适配边界 | 未来受限资产集成候选；不宣称现有 ERC20 路径通过 ERC-3643 验收 |
| ERC-3643 `contracts/_testContracts/TestERC20.sol` | owner mint / pause / unpause 的测试形态 | 普通 ERC20Pausable，不是完整 ERC-3643 token；GPL 文件，不迁入 MIT 主线 |

### `AgentRole` 不是 AI Agent 的付款权限

`ERC-3643/contracts/roles/AgentRole.sol` 由 owner 添加/移除 agent；`Token.sol` 用
`onlyAgent` 保护强制转账、mint、冻结、暂停等发行管理操作。
**不能因为同名就给 LLM / CLI 签名者发行管理权限。** 付款方的密钥保护、逐笔审批、
收款/资产/费用限制与未来 session policy 是另一条权限链。

### 代理地址的 code pin 不是完整资产信任

ERC-3643 参考实现可通过 implementation authority 改变代理实现，owner 也可改变
identityRegistry / compliance。即使代理 runtime code 不变，转账条件仍可能变化。
当前 OS operator 的 runtimeCodeHash 校验没有证明这些实现或存储状态固定，也没有
读取和验证全部暂停、冻结、身份、合规规则；不能据此宣布受限资产付款受支持。

### XvP 的边界

参考实现先检查 flow 发送方及 allowance，收齐合约批准后逐 flow 调用
`SafeERC20.safeTransferFrom`。可借鉴链内同交易多流执行与失败回滚的设计，
但本轮未运行其测试；这不是跨链原子性、链下交付、发票跨 ID 幂等或商业结算证明。
普通付款保持已有直接 transfer 路径，不因参考 XvP 增加 spender 授权或代扣。

## 许可证与源码复制门槛

以下是本地元数据盘点，不是对商业使用权限的法律结论。SPDX 计数扫描每个 `.sol` 的
前 12 行；“未找到”只表示该范围内未找到声明。

| 本地范围 | Solidity 文件 | SPDX 分布 |
| --- | ---: | --- |
| ATK `contracts/` | 213 | FSL-1.1-MIT 192；GPL-3.0 15；CC0-1.0 6 |
| ATK `test/` | 88 | MIT 45；FSL-1.1-MIT 37；GPL-3.0 6 |
| ERC-3643 `contracts/` | 66 | GPL-3.0 63；UNLICENSED 1；前 12 行未找到 2 |

- ATK package 标注 FSL-1.1-MIT。本地顶层及两层子目录的惯例 LICENSE / NOTICE /
  COPYING 文件名搜索未找到许可全文；不据此推断已转换 MIT、已获得商用许可或可任意复制。
- ERC-3643 有 `LICENSE.md` GPLv3 全文；源码也出现 Tokeny proprietary 或 GPLv3 的通知。
  没有证据表明本项目获得 proprietary 许可，不能把这些代码直接当 MIT 源码发布。
- ATK 六个 CC0 接口位于 `contracts/smart/interface/ERC-3643/`；只说明这些文件的声明，
  不将整个目录或其依赖视为 CC0。tests 目录同样不是整体 MIT。
- 采用具体源码前逐文件审查版本、许可全文、依赖、分发方式与维护成本；本轮只记录功能
  场景，不复制受限实现或上游测试源码。许可证不清楚时不引入。

## 异常场景如何进入验收

这些是后续测试设计输入，**不是本轮新增或已通过的合约执行测试**。
E2.14 已有的离线交易/日志/原 ID 恢复结果保留，不把它们改称受限资产验证。

| 场景组 | 后续可观察验收点 |
| --- | --- |
| 基础 ERC20 | 6 位精度 base units、余额不足、错误 token / recipient、事件缺失或不一致；明确支持哪些返回值/转账语义，不把 fee-on-transfer 当精确到账 |
| 受限资产 | paused、sender / recipient frozen、自由余额不足、recipient 未验证、compliance 拒绝；拒绝不产生成功付款结论 |
| 审批生命周期 | 过期、撤销、已消费；若发生在审批后/广播前，准确暴露失败或不确定状态，不自动重签重付 |
| 授权层次 | 直接 transfer 不需要 spender allowance；transferFrom / XvP 的 allowance 不等于付款审批或商业授权 |
| 代理/配置变化 | implementation、registry、compliance 的变化有明确处理策略；runtime hash 一致不能越过未验证边界 |
| 多方交换 | 一方未批准、allowance 不足/撤销、取消/截止、某 flow revert；与链下交付和对账验收分开 |

## 已执行验证与未验证内容

- 现有 `StandardTestToken.sol` 用已安装 solc
  `0.8.24+commit.e11b9ed9.Emscripten.clang` 做 standard JSON 内存编译：
  optimizer 200、viaIR false、显式 London；0 errors / 0 warnings。
- ABI 检查：构造参数为 string / string / uint8 / uint256 / address；
  transfer(address,uint256) 返回 bool；没有对外 mint 函数。
- creation bytecode 3,057 bytes；runtime **模板** 1,920 bytes。
  decimals 是 immutable，因此模板哈希不能充当部署后 runtimeCodeHash pin。
- 实验不 import 项目 `config.ts` / compiler wrapper / deploy，保留本地凭证文件读取
  guard，并阻断进程 TCP / UDP / fetch 网络入口；记录 0 次网络尝试。
  这些进程 guard 不是 OS 沙箱。输入、编译器、源码与产物指纹见证据文件。
- London 只是这次实验的显式设置，没有修改项目 compiler wrapper 的默认设置；
  没有生成或复用旧链部署 artifact，没有证明 EVM 执行、OS 链兼容、链上资产身份或安全性。
- 文档链接与 release-script 检查结果在证据中单独记录；此前 E2.14 全仓验证不计作本轮新跑。

复现最小编译时，从主项目根执行以下命令；只读取现有合约并输出诊断，不使用项目部署入口。
已安装依赖是前提，不需要安装/联网；如本机另有强制加载配置的 NODE_OPTIONS，应先人工审查。

```sh
cd packages/paymaster-test-assets
node --input-type=module <<'JS'
import fs from 'node:fs';
import net from 'node:net';
import dgram from 'node:dgram';
import solc from 'solc';
const deny = () => { throw new Error('Offline compilation only'); };
net.Socket.prototype.connect = deny;
dgram.Socket.prototype.send = deny;
globalThis.fetch = deny;
const input = {
  language: 'Solidity',
  sources: { 'StandardTestToken.sol': {
    content: fs.readFileSync('contracts/StandardTestToken.sol', 'utf8')
  } },
  settings: { optimizer: { enabled: true, runs: 200 }, viaIR: false,
    evmVersion: 'london', outputSelection: { '*': { '*': ['abi',
      'evm.bytecode.object', 'evm.deployedBytecode.object',
      'evm.deployedBytecode.immutableReferences'] } } }
};
const output = JSON.parse(solc.compile(JSON.stringify(input)));
console.log(solc.version(), output.errors ?? []);
if ((output.errors ?? []).some(e => e.severity === 'error')) process.exitCode = 1;
JS
```

## 接下来的顺序

- **2.0**：先选定现有已核实测试代币或另批有界测试代币部署；获新授权后采集目标链资产
  与部署后 runtime 指纹，沿现有 Keystore / 人工审批 / journal / 原 ID recovery 验收。
  OS chain8022833 与 Era312/legacy300 的地址、artifact 和链授权不得混用。
- **2.1**：优先业务授权、商户身份、单据/交付/对账闭环。客户确有受限资产需求时，
  单独确定资产适配、许可和状态读取方案，不把发行平台作为所有商户的前置条件。
- **条件性后续**：有明确多方交换需求时再评估 XvP；无人值守权限仍按 2.2 的独立门槛推进。
- 本轮不增加任何真实 RPC、密钥访问、签名、部署、mint、付款或发布权限。
  [执行计划](../PLANS.md) / [版本路线](./24-next-release-roadmap.md) 仍为开发顺序的事实来源。
