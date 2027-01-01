# 小窗 Pro（Floating Window for jinsb）2.1.0

> 已部署：<https://github.com/jiangnan1314/jinsb-floatwindow> · Pages <https://jiangnan1314.github.io/jinsb-floatwindow/> · 单文件源 `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`

> 一个**完全独立**的 jinsb 小窗引擎：窗口容器、外观、手势、场景托管都用脚本自己实现，**不调用、不依赖** jinsb 内置的 MilkyWay（`MW*` 类一个都不引用）。

---

## 一、2.1 改了什么（针对真机 2.0 的反馈）

| 反馈 | 2.1 的做法 |
|---|---|
| 窗口还是带应用名的标题栏（图二）| **去掉标题栏、应用名、⤢/✕ 按钮和右下角圆钮**；改为 iOS 悬浮窗风格的上下两条白色小短条（40×5pt，触摸区 64×24pt，带轻微投影）|
| 需要小白条控制大小与关闭 | **顶部小白条**：上下拖 = 等比缩放（底边固定，上拉变大/下拉变小）；左右拖 = 移动窗口；双击 = 放大/还原。**底部小白条**：向上推超过 26pt（或上滑速度够快）= 关闭小窗，没推够松手会回弹；上推过程中整窗变淡提示 |
| 游戏（如 Fortnite）打开不会横屏 | 新增横屏识别：读 `clientSettings.supportedInterfaceOrientations`（回退应用 Info.plist），若应用**只支持横屏**，自动把托管场景的 `interfaceOrientation` 拨到横屏（4=横屏左），等应用 `clientSettings.interfaceOrientation` 真的变成 3/4 后再开窗，窗口直接用横屏比例（默认约 82% 屏宽）；开窗后每秒保活时也会跟随应用自身方向变化，自动把窗口在 157×340（竖）与 322×149（横）之间切换，内容同步旋转 90° 等比缩放；`FBScene updateSettings` 钩子对托管场景持续补横屏方向 |
| 小窗长度太长 | 窗口高度不再额外加 36pt 标题栏；默认宽度从屏宽 45% 降到 **40%**（393 宽机型默认 **157×340**，约屏高 40%），高度硬上限从 62% 降到 **56%**；宽度滑块范围 0.30–0.66（默认 0.40）|

---

## 二、2.1 架构（全部自有）

```
jinsb 常驻运行时 (SpringBoard)
└─ tweak.js
   ├─ 自建类 (newClass)
   │   ├─ FWWindow      : UIWindow    → hitTest:withEvent: 只转发给根视图，空白处返回 nil（点击穿透）
   │   ├─ FWRootView    : UIView      → hitTest:withEvent: 遍历所有小窗，未命中返回 nil
   │   ├─ FWTarget      : NSObject    → 手势回调（开窗 / 顶部拖动 / 底部上推 / 顶部双击）
   │   └─ FWPressDelegate : NSObject  → 允许手势并发识别
   ├─ 自绘窗口（每个小窗一棵视图树）
   │   card(带投影) > surface(底色/圆角/描边/裁剪)
   │        ├─ stage   内容区，铺满整个窗口（0,0,W,H）
   │        ├─ topBar  顶部小白条（64×24 透明触摸区 + 40×5 白色圆角条，居中贴顶 4pt）
   │        └─ bottomBar 底部小白条（同上，居中贴底 4pt）
   ├─ 外观：5 套自有配色 FW_STYLES（midnight/frost/graphite/ocean/rose）+ 白色小白条
   ├─ 手势（挂在自绘视图上，不依赖任何 MW 类）
   │   topBar: fwTopPan:（上下缩放 / 左右移动）、fwTopDoubleTap:（放大还原）
   │   bottomBar: fwBottomPan:（上推关闭，阈值 26pt 或速度 ≤ -320）
   ├─ 尺寸
   │   竖屏：宽 = 屏宽 × widthRatio（默认 0.40），高 = 宽 × 屏比例，上限屏高 56%
   │   横屏：宽 = 屏宽 × 82%，高按横屏比例，最小高度 90pt
   │   缩放/移动/窗口切换都夹在屏幕与安全区之内
   ├─ 内容托管（两条路线，自动降级）
   │   ① 场景视图路线（默认）：handle newSceneViewController → 设参考尺寸 → _sceneView/view 激活 →
   │      按场景方向（mode 100 用 clientSettings 方向角：3→-90°、4→+90°、2→180°）缩放/旋转居中 →
   │      键盘挂接（外部场景句柄列表 + 事件延迟扩展）
   │   ② 图层容器路线：_UISceneLayerHostContainerView initWithScene:debugDescription: + _createHostViewForLayer:
   ├─ 横屏处理
   │   fwOrientationMask / fwDesiredOrientation → fwEnsureLandscape（请求横屏 + 轮询等待，最多 2.4s）
   │   fwPatchManagedSettings（托管场景 updateSettings 强制前台 + 只支持横屏的应用补 interfaceOrientation）
   │   fwFollowOrientation（每秒保活时检查方向变化，自动换横竖比例并重排）
   └─ 入口
       多任务卡片长按 0.45s（SBFluidSwitcherItemContainer / SBAppSwitcherPageView 的 didMoveToWindow + layoutSubviews 补挂；
         若内置 MilkyWay 还在，则接管其 mw_longPressAction:，不再落到原生实现）
       主屏图标菜单（SBIconView applicationShortcutItems 追加 "小窗打开"，并过滤掉 MW 的 "Open in Window"；
         菜单点击由 SBHIconViewApplicationShortcutsContextMenuProvider 两个方法拦截）
```

后台保活：`RBSAssertion`（reason 7 / flags 43，`targetWithPid:`）+ 每秒 `updateSettings:withTransitionContext:` 拉回 `foreground=YES`；并挂 `UIMutableApplicationSceneSettings setDeactivationReasons:`、`FBScene updateSettings:*`、`_UISceneHostingActivationStateHostComponent setForeground:`、`FBSceneLayerManager _setLayers:`、`SBApplication _didExitWithContext:`、键盘焦点两个钩子（宿主窗口不抢键盘焦点）。

### 与原版 MilkyWay 的能力对照

| MilkyWay（C/ObjC） | 2.1（JS，独立） | 说明 |
|---|---|---|
| `MWPassthroughWindow`（windowLevel 950，点穿透） | `FWWindow` + `FWRootView` 自建类 | 不再引用 MW 类名 |
| `MWWindowView`（标题栏/按钮/缩放/拖动） | `fwBuildChrome` 自绘 card/surface/stage/topBar/bottomBar + `FWTarget` 手势 | 标题栏换成上下小白条，样式与交互完全自有 |
| `MWThemeManager` 读 plist 主题 | `FW_STYLES` 5 套内嵌配色 + 包内设置 | 不读 MW 的 plist，可由用户改圆角/投影 |
| `MWSceneHelper` 找 `FBScene`（6 种策略） | `fwFindScene` 同策略 JS 版 | 含 `_scenesByID`、句柄映射、`allScenes`、`SBSceneIdentityProvider` |
| `MWWindowView applyHostOrientation`（跟随宿主界面方向） | `fwEnsureLandscape` + `fwPatchManagedSettings` + `fwFollowOrientation` | 横屏专用应用请求横屏并等待其响应；开窗后方向变化也跟随 |
| `MWKeyboard` 场景视图 + 键盘挂接 | `fwMakeContent` 路线 ① + `fwAttachKeyboard` / `fwDetachKeyboard`（含 2 个键盘焦点钩子） | 失败自动回退路线 ② |
| `MWBackgrounderManager` + 保活 | `fwKeepBids`/`fwKeepSids` + hooks + `RBSAssertion` + 每秒保活 | 关窗即释放 |
| `Tweak.x` 的 `mw_longPressAction:` / 图标菜单 | 自有长按手势 + `mw_longPressAction:` 接管；图标菜单自建 type `com.johnherry.floatwindow.open` | 关掉 MilkyWay 也能独立工作 |
| `MWWindowView` 固定 0.5 尺寸 | `widthRatio` 滑块（0.30–0.66，默认 0.40）+ 高度上限 56% + 等比 | 解决"太长" |

---

## 三、产物清单

```
/workspace/floatwindow/            ← Git 仓库，已推送 GitHub
├── repo.json                     ★ 单文件自包含源（约 182KB，含内联脚本与图标；脚本 60KB < 192KB 常驻上限）
├── docs/                         ★ GitHub Pages 站点根（标准多文件源）
│   ├── index.html                源介绍页（含一键复制地址）
│   ├── repo.json
│   ├── icon.png
│   ├── icons/com.johnherry.floatwindow.png
│   └── packages/com.johnherry.floatwindow-2.1.0.json
├── source/                       可编辑源工程（交给 make_source.py 重建）
│   ├── source.json
│   ├── icon.png
│   └── tweaks/FloatingWindow/{package.json, tweak.js, icon.png}
├── tools/make_source.py          jinsb 官方源构建脚本
├── build.sh                      ./build.sh 一键重建 docs/ 与 repo.json
├── README.md                     本文件
└── build/                        构建中间件与模拟测试（未入库）
    ├── mock_v2.js                v2 引擎的 jinsb 常驻运行时模拟测试（92 项断言）
    └── v1_backup/                1.0.0 的 tweak.js / package.json 备份
```

**在线地址（已部署）**

| 用途 | 地址 |
|---|---|
| 仓库 | https://github.com/jiangnan1314/jinsb-floatwindow |
| 单文件源（raw） | https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json |
| 单文件源（备用 jsDelivr，raw 慢/不通时用） | https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.1.0/repo.json |
| Pages 站点（源地址 + 介绍页） | https://jiangnan1314.github.io/jinsb-floatwindow/ |

---

## 四、安装（iOS 27.0–27.2，jinsb 2.x）

**方式一：单文件源（最省事）**

1. 打开 jinsb → **Sources** 标签 → 右上角 `+` → 粘贴直链：
   `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`
   （若 raw 打不开，改用备用直链 `https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.1.0/repo.json`）
2. 刷新源 → 找到 **小窗 Pro**（2.1.0）→ 安装。
3. jinsb → **Tweaks** 页：确认「小窗 Pro」开启；**建议把内置 MilkyWay 关掉**（不是必须，但关掉后只有一套手势与一套窗口样式）→ 点一次 **Inject**。
   - 若之前装过 1.0.0 / 2.0.x，先更新到 2.1.0 再 Inject。

**方式二：整目录托管（Pages）**

在 Sources 里添加 `https://jiangnan1314.github.io/jinsb-floatwindow/`（jinsb 自动拼 `repo.json` 并解析 `packages/...` 与 `icons/...`）。浏览器打开该地址可见介绍页与一键复制按钮。

**合进你自己的源**

```bash
cp -r /workspace/floatwindow/source/tweaks/FloatingWindow <你的源>/source/tweaks/
python3 tools/make_source.py <你的源>/source -o .
```

---

## 五、使用与设置

- 多任务界面 → **长按应用卡片 0.45 秒** → 打开小窗。
- 主屏 → **长按图标 → “小窗打开”**。
- 小窗操作：
  - 顶部**小白条**：上下拖 = 等比缩放（上拉变大 / 下拉变小）；左右拖 = 移动窗口；双击 = 放大/还原。
  - 底部**小白条**：向上推 = 关闭小窗（推过 26pt 或快速上滑即关，否则回弹）。
  - 内容区域照常触摸操作应用。
- 横屏应用/游戏：只支持横屏的应用会自动请求横屏并等应用切换后以横屏比例开窗；普通应用若自己转横屏，窗口也会在 1 秒内跟着切换比例。
- 设置项（12 项，jinsb → 小窗 Pro）：
  - `enabled` 总开关（关掉会立刻关闭所有小窗）
  - `cardGesture` 卡片长按开窗；`iconMenu` 图标菜单“小窗打开”
  - `style` 外观：midnight 玄夜黑 / frost 霜白 / graphite 石墨 / ocean 深海蓝 / rose 樱粉
  - `widthRatio` 默认宽度比例 0.30–0.66（默认 0.40）
  - `cornerRadius` 圆角 8–32（默认 20）；`shadowOn` 投影
  - `keyboard` 用 SpringBoard 场景视图承载（键盘可用；关掉=强制图层容器路线）
  - `keepAlive` 后台保活
- 排查：看 jinsb 日志里 `[小窗]` 开头的行（`宿主窗口就绪` / `卡片长按` / `开窗请求` / `请求场景横屏` / `窗口已开 … 尺寸 WxH sceneView|container 横屏|竖屏` / `方向更新` / `找不到场景，放弃` / `已关闭`）。改设置后需要重新 Inject 生效（脚本也响应 `onPrefs` 即时重排已开窗口）。

---

## 六、验证情况（如实说明）

已完成（本地 + 模拟运行时 `build/mock_v2.js`，**92 项断言全通过**）：

1. `node --check` 语法通过；`make_source.py` 构建通过；`prefs` 的 choice 默认值在 options 内、脚本 60 KB < 常驻模式 `0x30000` 上限；包描述/作者/版本齐备。
2. 模拟器覆盖：
   - 启动：创建 `FWWindow`（hidden=false, level=950）与 `FWRootView`，所有 `hook` 均命中真实类方法（无丢失）；
   - 卡片长按：`didMoveToWindow`/`layoutSubviews` 补挂 `fw.open` 长按（0.45s、delegate 已设、重复不叠加）；
   - 开窗：默认 157×340（屏宽 40%）、居中 y=102、完全在屏内；结构 card>surface>[stage, topBar(40×5 白条), bottomBar(40×5 白条)]；窗口内无任何文字/标题/旧按钮；内容铺满 stage 并等比缩放居中；圆角/描边/配色/投影；RBS 断言；场景管理器登记与激活；
   - 点击穿透：顶部/底部小白条可命中、内容区命中应用、窗口外返回 nil、根视图空白不吞触摸；
   - 顶部小白条：左右拖移动（越界夹回、拖回原位）；上下拖等比缩放（+60 高宽等比、底边不变、最小宽 140、不出屏）；双击放大到安全区（圆角 12、小白条跟随）再双击还原；
   - 底部小白条：上推时跟手上移并变淡；推过阈值关闭并清理（移除视图、断言 invalidate、场景控制器 invalidate、停止保活）；推不够松手回弹不关窗；
   - 横屏游戏：只支持横屏的应用收到 `interfaceOrientation=4` 的场景设置 → 应用响应后以 322×149 横屏比例开窗，内容旋转 90° 并等比缩放；横屏窗口同样能用顶部小白条缩放；运行中应用自己转横屏/竖屏时窗口自动跟随切比例（方向更新日志）；
   - 保活：每秒把场景拉回前台；`setDeactivationReasons:` 只拦托管场景、其它场景透传；`FBScene updateSettings:*` 强制 foreground；激活组件 `setForeground:NO→YES`；键盘焦点钩子只拦宿主窗口；`_setLayers:` 刷新容器宿主；
   - 偏好热更新：切霜白、改圆角、关投影即时生效；应用退出自动关窗；图标菜单过滤 MW 项并追加“小窗打开”、点击被接管；`mw_longPressAction:` 被接管；关掉 `keyboard` 走图层容器路线（2 个图层宿主）；未运行应用 `launchApplicationWithIdentifier:suspended:YES` 后 28 次重试放弃不崩；总开关 off/on 正常；
   - 全程未出现任何 `MW*` 类调用。

**没有做的（沙箱内无法验证，需要真机确认）：**

- 真机 iOS 27 + jinsb 注入下的实际画面与交互。已知需要真机确认/可能出问题的点：
  1. `FWWindow` 作为 `UIWindow` 子类用 `initWithWindowScene:` 创建后、仅 `hidden=NO` 不设 rootViewController 的悬浮窗口能否正常显示并接收触摸（2.0 若已正常显示则沿用同一宿主实现，风险低）；
  2. 横屏请求：`FBScene updateSettings` 写 `interfaceOrientation=4` 后，游戏是否会把 `clientSettings.interfaceOrientation` 切到 4（切了才会以横屏开窗；2.4 秒内没切会按原方向开窗并在日志写“应用未响应横屏”）。如果某游戏不响应场景方向，需要再考虑直接旋转内容或驱动应用方向的其他私有接口；
  3. `UIWindowScene` 的 `_sceneView` / `newSceneViewController` 私有方法在 27.x 上的行为（失败自动回退图层容器路线）；
  4. 小白条在浅色内容上的辨识度（白色 94% 不透明 + 轻微投影），以及 64×24 触摸区手感；如需更大/更小可在脚本顶部常量 `FW_PILL_W/FW_BAR_TOUCH_*/FW_BAR_INSET` 调整。

**回滚**：jinsb → Sources 里关闭/卸载「小窗 Pro」→ 注销（Respring）。本包不修改任何系统文件；关闭开关或卸载后宿主窗口随脚本停止一并消失。内置 MilkyWay 是 jinsb 自带组件，本包没有改动它。

---

## 七、许可证与署名

- 窗口引擎为本项目原创（`source/tweaks/FloatingWindow/tweak.js`），接口用法参考 jinsb `tweak_sources/MilkyWay`（jinsb 为 GPL-3.0），按 GPL-3.0 兼容方式共享。
- 1.0 曾移植 John-Herry-Repo 收录的 **MilkyWayPro 1.2（作者 Alaaaya）** 外观层；2.0 起已不再使用其代码，但仍感谢原作者的探索。
- 打包配置与文档：John Herry。
