# 完成提醒 / Completion popup

DSH 的「任务完成」提醒插件。对话或任务跑完一轮、而你又不在 DSH 前面时，弹一条系统通知（Windows / macOS），同时在屏幕右下角留一张应用内卡片；点它回到对应会话。默认行为对齐 WorkBuddy：**窗口在前台盯着看时不打扰**。

> **命名说明**：本仓库的包名是 `dsh-turn-popup`（旧名 `dsh-task-popup`）。npm 上另有一个同名的 `dsh-task-popup`（作者 methylorange-kun），实现与本插件无关，请勿混淆。

## 功能

- **完成检测**：监听会话状态 `running: true → false`，只对根会话提醒，子代理会话静音。
- **授权 / 提问**：工具等待批准、`ask_user_question` 等待回答、方案等待确认时也会提醒，点击回到会话后直接处理。
- **系统通知**：窗口失焦、被遮挡或最小化时，用系统通知提醒（走浏览器标准 `Notification` API，Windows / macOS 同一套代码；桌面端通常已授权，web 端需点一次「请求权限」）。
- **应用内卡片**：DSH 右下角的轻量卡片，主题跟随深浅色，悬停暂停自动消失，点「打开」回到会话。
- **三种时机**：仅后台（默认，最像 WorkBuddy）/ 智能（前台只提示其他会话）/ 总是。
- **降噪**：2.5 秒内多个完成合并成一条；同一会话同一轮只提醒一次；可设最短运行时长。
- **声音 / 免打扰**：系统通知默认播放系统提示音；打开「提示音」后改用插件合成音，并把系统通知静音（避免双响）。可设跨午夜免打扰时段。
- **测试**：设置页有「测试卡片」「测试系统通知」「试听」。

## 兼容性

| 平台 | 状态 |
|---|---|
| Windows 11 · DSH Desktop 0.2.2-rc.1 | 已实测（开发环境） |
| macOS（DSH Desktop） | 代码无平台分支，**未实测**；需在「系统设置 → 通知」里允许 DSH，否则只有应用内卡片 |
| Linux | 未验证 |
| 浏览器访问 dsh web | 可用；通知需一次用户手势授权 |

插件要求 `engines.dsh` 落在 `>=0.2.2-rc.0 <0.3.0` 区间内，宿主版本不匹配时插件管理器会标记不兼容。

## 安装

插件是本地 bundle，不需要构建。三种方式任选：

### 方式一：本地目录（最快）

```powershell
# 在 DSH 里让 Agent 安装，或在 设置 → 插件 里添加本地目录
plugin_manager -> install_bundle, target: "<本仓库绝对路径>"
```

### 方式二：从 GitHub 克隆

```bash
git clone https://github.com/lgh-hhh/dsh-turn-popup.git
```

克隆后按方式一填克隆下来的目录。

### 方式三：npm

暂未发布。`dsh-task-popup` 这个名字在 npm 上已被他人占用，正式发布时会改用 `dsh-turn-popup`。

安装后确认插件页出现「完成提醒」，设置页多出同名入口。客户端 bundle 热加载；若宿主提示重启，按提示重启一次。

## 设置

设置 → 完成提醒：

| 项 | 默认 | 说明 |
|---|---|---|
| 启用 | 开 | 总开关 |
| 提醒时机 | 仅后台 | 仅后台 / 智能 / 总是 |
| 系统通知 | 开 | 后台时用系统通知 |
| 通知权限 | — | 桌面端通常已授权；web 端点「请求权限」（需用户手势） |
| 应用内卡片 | 开 | 右下角卡片 |
| 卡片停留 / 最多卡片 | 8s / 3 | — |
| 合并窗口 | 2500ms | 多个完成合并 |
| 最短运行时长 | 0 | 低于该时长的回合忽略 |
| 隐私模式 | 关 | 通知只显示「有会话完成」，不带标题 |
| 提示音 / 音量 | 关 / 50 | 系统通知保持静音，避免双响 |
| 免打扰 | 空 | `HH:MM` 起止，支持跨午夜 |

## 限制

- 页面/DSH 进程必须存活；应用完全退出后没有提醒。
- 系统通知依赖系统通知权限与专注助手/专注模式设置；横幅被收起时仍会进通知中心。
- v1 把 `running → false` 视为「本轮结束」，不区分成功/失败；文案是中性「本轮已结束」。
- 最小化时应用内卡片不可见，这是浏览器渲染的限制；此时走系统通知。
- 设置存在当前页面的 `localStorage`；桌面端 origin 固定，web 端换端口可能丢设置。
- macOS 上若「系统设置 → 通知」里找不到 DSH，说明 Electron 壳未注册通知权限；此时应用内卡片仍可用、系统横幅不可用（未实测）。
- `scripts/*.ps1` 是 Windows 专用的开发脚本（备份/回滚 profile），macOS / Linux 上不适用，但不影响插件运行。

## 开发

```powershell
node --check index.js
node --check client.js
node scripts/smoke.mjs
```

无打包步骤：`client.js` 就是浏览器加载的文件。修改后重新加载页面即可；宿主变更才需要重启。

结构：

- `client.js` — 全部运行逻辑（完成检测、卡片、系统通知、设置页）。
- `index.js` — 空宿主半，避免宿主崩溃。
- `cordis.patch.yml` — 插入 `turn-popup` 行。
- `locale/*.json` — 插件管理器展示的标题/描述/详情。
- `scripts/smoke.mjs` — 离线自检（含 `ctx.*` 必须登记的硬检查）。
- `scripts/backup-desktop-profile.ps1` / `rollback-desktop-profile.*` — 安装前备份与回滚（Windows）。

## 卸载与回滚

- 应用内：设置 → 插件 → 停用/移除 `dsh-turn-popup`。
- Agent：`plugin_manager -> remove_bundle, target: dsh-turn-popup`。
- 配置异常：运行 `scripts\rollback-desktop-profile.cmd` 恢复安装前备份。

## 隐私

不读取会话正文、不访问网络、不调用模型；只使用会话标题、运行状态与本地设置。提醒正文不含模型输出。

## License

MIT
