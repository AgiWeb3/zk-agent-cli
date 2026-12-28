# 本地隔离回归（E2.29）

用途：在现有依赖已安装的前提下，让测试不再因为工作目录和继承环境而意外读取开发者的真实
`.env` 或钱包存储。它是合作代码的回归防线，**不是 OS 沙箱，也不能运行不可信代码**。
当前面向 macOS/Linux（POSIX 路径和进程组），不授予实链、真实钱包签名、部署、模型计费、
发布或上传日志的权限。

## 命令

从仓库根执行，使用项目要求的 Node 和已安装的 pnpm：

```bash
# 仅验证隔离脚本自身；所有测试输入都是合成 fixture
pnpm test:isolation

# 无凭证快照：发布脚本单测、顺序 workspace 套件、typecheck/build/help、文档链接
pnpm validate:isolated

# 针对 CLI 排查；仍会执行后续 typecheck/build/文档检查
pnpm validate:isolated -- --suite cli

# 资源紧张时：CLI 相同文件集逐文件运行，typecheck/build 逐包运行；不改测试断言/超时
pnpm validate:isolated -- --suite cli-serial --temp-parent /path/to/neutral-temp-directory

# 需要指定磁盘或本机已缓存的 pnpm 时（替换占位路径）
pnpm validate:isolated -- --temp-parent /path/to/neutral-temp-directory \
  --pnpm /path/to/installed/pnpm/bin/pnpm.cjs
```

不支持任意命令、install 或网络 bootstrap 参数。找不到 `packageManager` 精确版本的
`pnpm.cjs` 会直接失败；不会通过 Corepack shim 下载。默认临时目录需要容纳一份现有依赖、
构建和测试输出；支持时使用文件系统 copy-on-write，否则普通复制，**不硬链接源码或依赖**。
临时目录不能在真实 checkout 内，也不能有 `.env` 祖先；只检查存在性，不读取内容。

## 执行与结果

1. Git 跟踪文件及未忽略的新源码按路径/扩展名白名单复制；排除真实 dotenv、用户 npm 配置、
   私钥容器、钱包/journal 目录、`node_modules` 和旧 `dist`。允许公开 `.env.example`。
   另取公开 `AGENTS.md`、account-profiles 预编译 JSON 和 legacy test-asset 部署 JSON。
   这些是受信任的源码输入约定，不是任意文件内容的秘密检测器。
2. 独立复制现有依赖并重写 `.bin` wrapper 的 checkout 绝对路径；工作区相对链接保留，
   越界链接拒绝。已有的内部悬空链接原样保留，不自动修复、安装或补造包。
3. 重新构造环境，只保留执行所需的白名单字段；使用临时 HOME/TMP/XDG，禁止隐式下载。
   **不全局设置 `ZK_AGENT_STORAGE_DIR`**，以免覆盖测试自己设置的临时 HOME。
4. Node guard 通过 `NODE_OPTIONS` 传给正常继承环境的子进程：拒绝真实 checkout/原钱包
   存储读取及临时区域外的 dotenv/npm 凭证读取；拦截非 loopback TCP/TLS 连接。
   合成本机 HTTP 和 Unix IPC 可用。仅保留 `NODE_OPTIONS` 的精简环境 worker 也可从 guard
   同目录取得配置/阶段；记录父子进程关系以归因间接 CLI 调用。guard 不打印凭证、完整环境、
   完整 argv 或 RPC URL。
5. 每个阶段保存日志；任何非零退出或 guard 拒绝都会停止后续阶段，即使测试捕获异常并
   返回成功，也不能将该次运行标为通过。单阶段 20 分钟超时或运行中 SIGINT/SIGTERM 会
   终止该阶段进程组。源码文件清单和内容摘要在结束时复核。
6. 正常完成和可处理失败后，删除快照、临时 HOME/TMP/bin；保留 `report.json`、
   `source-manifest.json`、guard 配置/事件和阶段日志。强制杀死宿主、断电或文件系统清理
   失败不保证自动清理；遗留临时目录可能含合成加密测试存储，不应上传。

脚本标准输出是 JSON（需要纯 JSON 时用 `pnpm --silent validate:isolated`），进程退出码 `0` 才表示本次请求范围全部通过。重点看：

- `ok`、`steps[].exitCode`、`steps[].guardEvents`；
- `guardEvents`：阶段、进程、测试文件（能识别时）、快照相对栈位置和脱敏主机名；
- `sourceUnchanged`、`disposableStateRemoved`；
- `reportDirectory`：日志/报告所在的本机临时目录，不写入版本控制。

准备失败可能没有阶段日志。`failedStage` 和可用的 `systemErrorCode` 用于区分复制与执行
问题；不回显任意异常文本。全量检查不是原地的 `pnpm test` 或 `validate:release` 的别名。
本脚本不替代发布门禁、不会自动完成包安装验收，也不代表实链/B2B/最终性验收。
带真实凭证的 checkout 不应原地运行全量 `pnpm test` 或 `pnpm validate:release`；
完整发布门禁应另在独立干净环境运行。

## 防线限制

Node monkey patch 无法约束原生扩展、非 Node 子进程、主动移除 `NODE_OPTIONS` 的子进程、
预先打开的文件描述符或同用户恶意修改。受信任本地源码和依赖仍是前提；需要执行陌生仓库
时应改用真正的无凭证容器/虚拟机和 OS 网络策略。文件白名单和摘要也不证明依赖未被污染。
测试日志仍应按本地开发产物保管，不自动上传或纳入 commit。

## 历史事实

E2.28 曾在原 checkout 运行全量测试，既有 toolset 测试自动加载了真实 `.env`；发现后已
停止，未打印秘密内容。之后改用临时源码快照。该批最后一次 CLI 回归仍有一次非本机连接
被拦截，但旧事件只有 pid，不能据此追溯到具体调用。本批复现结果应单独记录，不改写
[E2.28 回执](./evidence/b2b/2026-12-27-e228-business-execution.json)，也不把历史批次描述成
“零 dotenv 读取”或“零网络企图”。

本批已复现一条默认 RPC 外连路径：
`smoke-remote-approval-runtime.test.mjs` → `smoke-remote-approval.ts` → CLI `wallet status`。
成功批准后的最后一步原本会读取真实默认 RPC，但 smoke 将读取失败作为 best-effort 错误返回，
测试又仅在 `walletStatus` 存在时检查结果，因此测试能绿而外连仍被尝试。
现在该项测试显式注入 loopback JSON-RPC，只接受 `eth_chainId`/`eth_getCode`/`eth_getBalance`，并强制检查
`walletStatus` 成功、地址/区块参数和方法集合。不删除真实产品读取，不扩大 guard 白名单。
旧 pid-only 事件不能被追溯证明为该次调用；这是本批可重复归因，不是历史日志的事后补证。
最终CLI串行八阶段验收通过：27项新runner测试包含在179项脚本测试中；非CLI1,708项已在
前一快照通过，随后全部532项CLI在原超时下通过；串行类型检查/构建、CLI帮助与115文件
链接检查通过。不是一次全量全绿。外层guard没有拒绝事件（负例会在测试
自己的日志中验证预期拦截），源码清单/内容与清理检查通过。
[回执](./evidence/b2b/2026-12-27-e229-isolated-regression.json)及
[PROJECT_STATE](../PROJECT_STATE.md)记录失败尝试与边界；不宣称整批零外连尝试。
