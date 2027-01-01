# 小窗 Pro（Floating Window for jinsb）1.0.0

> 已部署：<https://github.com/jiangnan1314/jinsb-floatwindow> · Pages <https://jiangnan1314.github.io/jinsb-floatwindow/> · 单文件源 `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`

> 把 John-Herry-Repo 里那一套"小窗"能力，从"只是主题、依赖越狱时代的 MilkyWay"改造成**一个自包含的 jinsb 注入包**：不越狱、不装 deb、不需要 MobileSubstrate，用 jinsb 2.x 的 `tweak.js` 注入即可开小窗 + 换 15 套外观。

---

## 一、两个项目的源码分析

### 1. `34306/jinsb`（2.6.0，克隆自 main，commit `388ee8c`）

一个**非越狱**的 SpringBoard 注入器，结构如下：

| 模块 | 作用 |
|---|---|
| `jinsb/Script.m` | 桥接式 JS 运行时：脚本跑在 jinsb App 里，通过 `RLProxy`/pump 远程给 SpringBoard 发消息、挂钩子 |
| `jinsb/Resident.m` + `resident.js` | 常驻运行时：默认把脚本**直接放进 SpringBoard 进程**（JavaScriptCore + `NSInvocation` + TouchML `TMLBlock`），jinsb 关掉后仍生效，直到注销 |
| `jinsb/TweakRT.m`、`Hook.m`、`Bridge.m` | 编译型 tweak 的远程执行/挂钩引擎（`__DATA,__rl_ctors`、twin class 等） |
| `tweak_sources/MilkyWay/` | **小窗引擎本体**（C/ObjC：`Tweak.x` 816 行 + `MWWindowView` 610 行 + `MWPassthroughWindow` 240 行 + `MWSceneHelper` 260 行 + `MWBackgrounderManager` + `MWKeyboard` + `MWThemeManager`） |
| `jinsb/Sources.m`、`tools/make_source.py` | 源/包解析：`repo.json` → `packages/<id>-<ver>.json`（含 `script` 字段）→ 安装到 `Application Support/sources/installed/` |

**关键发现（决定整个适配方案）：**

1. MilkyWay 引擎在 `TweakRT.m` 里是**默认开启**的：
   `static NSString *const kTweaksOnByDefault = @" 2nd NetHUD MilkyWay ";`
2. 引擎的入口（`tweak_sources/MilkyWay/Tweak.x`）：
   - 多任务卡片长按：`SBFluidSwitcherItemContainer` / `SBAppSwitcherPageView` 的 `-initWithFrame:` 里挂 `UILongPressGestureRecognizer` → `-mw_longPressAction:` → `mw_createWindowForApp(bundleID, sceneID)`；
   - 主屏图标快捷菜单：`SBIconView` 注入 "Open in Window" 快捷项（type `com.milkyway.reborn.openwindow`）→ `mw_openInWindow()`；
   - 调试入口：`Cmd.m` 的 `window <bundleid>`。
3. `mw_createWindowForApp` 的完整流程：`MWBackgrounderManager setForeground/enabled` → `MWSceneHelper wakeUpScene` → 100ms 后取 `FBScene` → `_UISceneLayerHostContainerView initWithScene:debugDescription:`（失败回退 `MWSceneHelper createLayerHostView:`）→ `MWWindowView initWithContentView:identifier:scene:` → 加入 `MWPassthroughWindow contentHolder` → `addWindowedId` / `startKeepAliveForBundleID` → 0.1s 后 `updateLayers/layoutSubviews/mw_keyboard_attach`，并申请 `RBSAssertion` 防挂起。
4. 宿主窗口（`MWPassthroughWindow`，windowLevel 950）与卡片手势都是**启动期钩子**；热注入（不注销）时靠 `%ctor` 里 2 秒后的 `mw_runtimeActivate()` 补做：补建窗口 + 遍历现有窗口树给已存在的卡片补挂手势。
5. JS 运行时限制：不能从脚本传 block；`hook()` 只能替换**已存在**的方法；`pref()` 在常驻模式下缺省返回 `null`（不是 `undefined`）；常驻脚本大小上限 `0x30000`（192KB）；`whenGone` 在常驻模式下是空操作；`newClass()`/`onPost()` 等属于运行时内部函数（常驻模式有、桥接模式没有）。

### 2. `minhdepzai11200-hash/John-Herry-Repo`（v1.6）

- 它**不是越狱源**，而是一个 **jinsb 源**：`repo.json`（382 个包）+ `packages/*.json`（每包一段 `script`）+ `source/tweaks/<Name>/{package.json,tweak.js,icon.png}`（`tools/make_source.py` 可重建）。
- 与"开小窗"直接相关的是 **`MilkyWayPro` 1.2**（`com.alaaya.milkywaypro`，作者 Alaaaya，49KB JS，15 套主题：liquid/clear/dark/macos/neon/minimal/pastel/solid/stage/island/polaroid/win11/cyber/sticker + custom）。
- 但 `MilkyWayPro` **只是外观层**：它 `hook("MWWindowView", "didMoveToWindow"/"layoutSubviews"/"removeFromSuperview")`、给窗口塞玻璃视图、改圆角/描边/标题栏/按钮，**并不会创建小窗**；缺引擎时它自己日志就写着 `MilkyWayPro: MWWindowView not found (enable MilkyWay in Tweaks)`。
- 也就是说：所谓"必须越狱设备使用"来自**原版 MilkyWay / MilkyWay2（Cydia 的 MobileSubstrate tweak）**；而 jinsb 早已把它的重写版引擎**编译内置**，本来就能非越狱运行。真正的缺口是：
  1. 热注入/异常时序下，宿主窗口与卡片长按不一定就位，用户只看到"长按没反应"；
  2. 引擎的 `%new` 方法（`mw_longPressAction:`）不在时没有任何备用开窗路径；
  3. 只装 `MilkyWayPro` 时，用户以为它是完整"小窗软件"，其实还要单独确认 jinsb 的 Tweaks 页里 MilkyWay 已开。

---

## 二、这次适配做了什么

产物是**一个** jinsb 包 `com.johnherry.floatwindow`（"小窗 Pro"），单文件 66KB，分两层：

### Part A：注入适配层（新写的 JS，`tweak.js` 前 ~430 行）

| 原引擎（C/ObjC，越狱时代逻辑） | 本包里的 JS 注入实现 | 说明 |
|---|---|---|
| `mw_setupPassthroughWindowIfNeeded()` | `fwEnsureHostWindow()` | 检测不到 `MWPassthroughWindow.sharedInstance()` 时，用引擎类现场 `alloc/init`、设 frame / clearColor / clipsToBounds / `followsSceneRotation` 时的 rootVC+`MWPassthroughView` / windowLevel 950 / `setSharedInstance:` / `hidden=NO` |
| `mw_attachGestureToView()` + `initWithFrame:` 钩子 | `fwInstallCardHooks()`（hook 两个卡片类的 `didMoveToWindow`）+ `fwScanCards()` + `fwAttachCard()` | 给 `SBFluidSwitcherItemContainer` / `SBAppSwitcherPageView` 挂长按；**先去重**（卡片上已有 `UILongPressGestureRecognizer` 就跳过），并**延迟 3.2 秒**首次扫描，让引擎自己的 `mw_runtimeActivate` 先跑，避免一张卡挂两个手势导致开两个窗 |
| `-mw_longPressAction:`（引擎 `%new` 方法） | 优先把手势 target 指向卡片本身、action `mw_longPressAction:`（走原生成熟路径）；方法不存在时改用 `newClass("JinsbFloatTarget","NSObject",{"longPress:":["v@:@", ...]})` 建 JS 目标类，由 `fwLongPress` 处理 | 只有常驻运行时提供 `newClass`；桥接运行时自动退回原生 target |
| `mw_createWindowForApp(bundleID, sceneID)` | `fwOpenWindow()` + `fwMakeWindow()` + `fwLaunchInBackground()` | 纯 JS 复刻：`MWBackgrounderManager` 置前台 → `MWSceneHelper wakeUpScene:` → 取 `FBScene`（找不到且允许时用 `UIApplication launchApplicationWithIdentifier:suspended:` 挂起启动后 0.25s 轮询最多 24 次）→ `setSceneForeground:` → `_UISceneLayerHostContainerView initWithScene:debugDescription:`（按版本回退 `initWithScene:` / `MWSceneHelper createLayerHostView:`）→ 逐 layer `_createHostViewForLayer:` → `MWWindowView initWithContentView:identifier:scene:` → 设标题 → 加进 `contentHolder` → `addWindowedId` / `startKeepAliveForBundleID` → 0.12s 后 `updateLayers/layoutSubviews` |
| `mw_bundleIDFromLayout` / `mw_sceneIDFromLayout` / `mw_findAppLayout` / 收起切换器 | `fwIdsFromLayout()` / `fwLayoutOfView()` / `fwDismissSwitcher()` | 读 `SBAppLayout allItems/centerItem` 的 `bundleIdentifier/uniqueIdentifier`；`SBMainSwitcherViewController` 的 `_dismissSwitcherNoninteractivelyToAppLayout:dismissFloatingSwitcher:animated:` |
| `RBSAssertion` + `task_resume` + `mw_keyboard_attach` | **未移植** | JS 无法传 `NSError**`、也无法调 C 函数；引擎原生开窗时这些照旧生效，JS 兜底路径依赖引擎的 `startKeepAliveForBundleID`。这是本适配的已知功能差集 |
| 引擎自检/降级 | `fwInit()` / `fwRefreshEngine()` / `fwWarnMissing()` | 找不到 `MWWindowView` 时写一条中文诊断日志并每 2 秒重试（最多 30 次、约 60 秒）；期间脚本退化为纯主题层，绝不抛错影响 SpringBoard |

### Part B：外观层（移植自 `MilkyWayPro` 1.2，作者 Alaaaya，保留全部 15 套设计）

- 逻辑未改：`mwParts/mwRemember/mwConfig/mwEnsureGlass/mwApply12/mwStyleWindow/mwRestoreRecord/...`，事件驱动（`didMoveToWindow` + `layoutSubviews` + `removeFromSuperview` + `onPrefs` + `onSwitch`），零轮询；关闭开关会逐项还原原始圆角/描边/投影/标题栏/按钮/约束常量。
- 为适配本包做的修改：
  1. `pref(...)` 全面改为 `mwp(...)`：常驻运行时缺省返回 `null`，统一按 `package.json` 的默认值兜底；
  2. `mwChoice()` 支持"键 · 中文名"选项（如 `liquid · 液态玻璃` → `liquid`），大小写不敏感；
  3. 选项值改为纯键名 + 中文标签，便于中文用户；
  4. 所有 pref 键在 `package.json` 里都有显式默认值。

---

## 三、产物清单

```
/workspace/floatwindow/            ← 已是 Git 仓库并推送到 GitHub
├── repo.json                     ★ 单文件自包含源（194KB，含内联脚本与图标）
├── docs/                         ★ GitHub Pages 站点根（标准多文件源）
│   ├── index.html                源介绍页（含一键复制地址）
│   ├── repo.json
│   ├── icon.png
│   ├── icons/com.johnherry.floatwindow.png
│   └── packages/com.johnherry.floatwindow-1.0.0.json
├── source/                       可编辑的源工程（交给 make_source.py 重建）
│   ├── source.json
│   ├── icon.png
│   └── tweaks/FloatingWindow/{package.json, tweak.js, icon.png}
├── tools/make_source.py          jinsb 官方源构建脚本
├── build.sh                      ./build.sh 一键重建 docs/ 与 repo.json
├── README.md                     本文件（分析 + 使用 + 风险）
└── build/                        构建中间件与本地冒烟测试（未入库）
    ├── engine_part.js  theme_part.js
    └── mock_test.js  mock_test2.js  mock_test3.js  check_choice.js
```

**在线地址（已部署）**

| 用途 | 地址 |
|---|---|
| 仓库 | https://github.com/jiangnan1314/jinsb-floatwindow |
| 单文件源（raw） | https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json |
| 单文件源（备用 jsDelivr，raw 慢/不通时用） | https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@main/repo.json |
| Pages 站点（源地址 + 介绍页） | https://jiangnan1314.github.io/jinsb-floatwindow/ |

---

## 四、安装（iOS 27.0–27.2，jinsb 2.x，推荐 2.6.0）

**方式一：单文件源（最省事）**

1. 打开 jinsb → **Sources** 标签 → 右上角 `+` → 粘贴直链：
   `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`
   （若 raw 打不开，改用备用直链 `https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@main/repo.json`）
2. 刷新源 → 找到 **小窗 Pro** → 安装（install）。
3. 确认 jinsb → **Tweaks** 页里 `MilkyWay` 处于开启状态（内置、默认开）→ 点一次 **Inject**。

**方式二：整目录托管（Pages）**

在 Sources 里添加 `https://jiangnan1314.github.io/jinsb-floatwindow/`。jinsb 会自动拼 `repo.json` 并解析相对路径的 `packages/...` 与 `icons/...`。浏览器打开该地址可见源介绍页与一键复制按钮。

**合进你自己的源（如 John-Herry-Repo）**

```bash
cp -r /workspace/floatwindow/source/tweaks/FloatingWindow <你的源>/source/tweaks/
python3 tools/make_source.py <你的源>/source -o .
```

---

## 五、使用

- 打开应用 → 上滑进多任务 → **长按应用卡片** → 该应用进入可拖动小窗；点击小窗标题栏/按钮可移动、缩放、最小化、最大化、关闭。
- 主屏长按图标 → **Open in Window**（引擎自带快捷项）同样可开窗。
- 在 jinsb 里点开 **小窗 Pro** 的设置：
  - `theme`：15 套整套外观（默认液态玻璃）；选 `custom · 自定义` 时才启用下方材质/圆角/描边/标题栏/动画/透明度等单项；
  - `engineGuard`：自动补建宿主窗口、补挂卡片长按（建议开）；
  - `attachGesture`：只在引擎没挂时补挂（去重后不会与引擎重复）；
  - `jsOpen`：原生 `mw_longPressAction:` 缺失时用 JS 直接开窗（兜底）；
  - `launchIfNeeded`：目标应用不在后台时先挂起启动、等场景出现再开窗（首次开某应用时建议开）。

---

## 六、验证情况（如实说明）

已做的（本地、静态 + 模拟运行时）：

1. `node --check` 语法通过；产物经 jinsb 自带 `tools/make_source.py` 生成，`repo.json`/内联包/prefs schema（switch/slider/choice/text/note 的默认值、选项命中）逐项校验通过；脚本 66.9KB < 常驻模式 `0x30000` 上限。
2. 用自写的 jinsb 运行时模拟器（`build/mock_test*.js`）跑了三种场景：
   - 引擎类存在 + 16 项默认 prefs：加载无异常，正确 hook `SBFluidSwitcherItemContainer`/`SBAppSwitcherPageView` 的 `didMoveToWindow` 与 `MWWindowView` 的三个方法；
   - 引擎类缺席：输出中文诊断日志、不抛错、按 2 秒节奏重试；
   - 完整 JS 兜底开窗链路：`JinsbFloatTarget` 创建 → 长按 handler → `MWBackgrounderManager` 置前台 → `wakeUpScene` → `_UISceneLayerHostContainerView initWithScene:debugDescription:` → `MWWindowView initWithContentView:identifier:scene:` → `contentHolder addSubview:` → `updateLayers/layoutSubviews`，调用序列与引擎 `mw_createWindowForApp` 对齐，无未捕获异常；15 套主题逐套调用 `mwStyleWindow`（含新建/重排两种入口）共 244 次样式写入，无异常。

**没有做的（沙箱内无法完成，需要你在真机确认）：**

- 真机 iOS 27 + jinsb 注入下的实际表现。已知的不可验证点与预期：
  1. 常驻脚本运行在 SpringBoard 进程，`cls("MWWindowView")` 等依赖 jinsb 把 MilkyWay 的 twin 类注册进 SpringBoard（这是 jinsb 既有机制，`MilkyWayPro` 也这么用）；`MWSceneHelper`/`MWBackgrounderManager` 是纯 NSObject 类，**可能没有 twin 类**。此时 `fwEngineOK` 为假，JS 兜底开窗会打印"缺少引擎类 MWSceneHelper"并放弃——不影响原生长按开窗与主题；
  2. 热注入后引擎 `%ctor` 的 2 秒激活与脚本的 3.2 秒扫描存在先后依赖，已按源码时序留了 1.2 秒余量；
  3. `whenGone` 在常驻模式下为空操作，因此关闭本包时玻璃视图等由 `mwRestoreRecord` 主动还原，不依赖 `whenGone`。

**回滚**：在 jinsb 的 Sources 里关闭/卸载「小窗 Pro」→ 注销（Respring）。原生 MilkyWay 引擎属于 jinsb 内置，不受影响；主题改动会在脚本 `onSwitch(false)` 时即时还原。

---

## 七、许可证与署名

- 小窗引擎：jinsb `tweak_sources/MilkyWay`（jinsb 采用 GPL-3.0，第三方部分保留各自许可）。
- 外观主题代码：移植自 John-Herry-Repo 收录的 **MilkyWayPro 1.2（作者 Alaaaya）**，已保留其全部设计逻辑与作者署名。
- 本适配包（Part A 注入层 + 打包配置）：在 jinsb 的脚本 API 上编写，按 GPL-3.0 兼容方式共享；请保留 jinsb、Alaaaya、John Herry 的署名。
