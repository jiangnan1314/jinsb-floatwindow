# 小窗 Pro（Floating Window for jinsb）2.0.1

> 已部署：<https://github.com/jiangnan1314/jinsb-floatwindow> · Pages <https://jiangnan1314.github.io/jinsb-floatwindow/> · 单文件源 `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`

> 一个**完全独立**的 jinsb 小窗引擎：窗口容器、外观、手势、场景托管都用脚本自己实现，**不调用、不依赖** jinsb 内置的 MilkyWay（`MW*` 类一个都不引用）。

---

## 一、为什么会有 2.0（1.0 的问题复盘）

1.0 是"薄壳 + 主题层"：借用内置 MilkyWay 的 `MWWindowView` / `MWPassthroughWindow` 开窗，再移植 `MilkyWayPro` 的 15 套主题去改它的样式。真机反馈有三个硬伤，根因都在"借壳"：

| 现象 | 根因 |
|---|---|
| 打开的窗口还是 MilkyWay 的样式 | 窗口本体就是 `MWWindowView`，主题层只改了一部分属性，标题栏/按钮/边框仍由原生类绘制 |
| 没有手势（或时有时无） | 拖动/缩放/按钮手势是 MilkyWay 在 `MWWindowView` 内部挂的；主题层重排子视图、或引擎类缺失/时序不对时，手势就不在或不响应 |
| 小窗长度不对，太长了 | `MWWindowView initWithContentView:identifier:scene:` 把尺寸写死成 `(cvFrame.w*0.5, cvFrame.h*0.5 + titleH)`，只按场景参考尺寸的一半算，不按内容比例约束；不同场景/横竖屏下高度不可控 |

结论：要"样式、手势、尺寸"三项都可控，必须把窗口引擎本身拿回来自己写。2.0 因此整体重写 `tweak.js`（约 55 KB，脚本仍跑在 jinsb 的常驻运行时里，SpringBoard 进程内 JavaScriptCore + `newClass`）。

---

## 二、2.0 架构（全部自有）

```
jinsb 常驻运行时 (SpringBoard)
└─ tweak.js
   ├─ 自建类 (newClass)
   │   ├─ FWWindow      : UIWindow    → hitTest:withEvent: 只转发给根视图，空白处返回 nil（点击穿透）
   │   ├─ FWRootView    : UIView      → hitTest:withEvent: 遍历所有小窗，未命中返回 nil
   │   ├─ FWTarget      : NSObject    → 手势回调（开窗 / 拖动 / 缩放 / 双击 / 放大 / 关闭）
   │   └─ FWPressDelegate : NSObject  → 允许手势并发识别
   ├─ 自绘窗口（每个小窗一棵视图树）
   │   card(带投影) > surface(底色/圆角/描边/裁剪) > [ stage(内容), bar(36pt 标题栏: 标题 + ⤢ + ✕), handle(右下角圆钮) ]
   ├─ 外观：5 套自有配色 FW_STYLES（midnight/frost/graphite/ocean/rose）
   ├─ 手势（挂在自绘视图上，不依赖任何 MW 类）
   │   bar: 拖动 Pan、双击 Tap；zoomBtn: ⤢ Tap；closeBtn: ✕ Tap；handle: 缩放 Pan
   ├─ 尺寸
   │   默认宽度 = 屏宽 × widthRatio（默认 0.45）；内容保持手机屏比例等比缩放；窗口高 = 内容高 + 36pt 标题栏，
   │   且不超过屏高 62%；右下角缩放实时保持比例并夹在屏内
   ├─ 内容托管（两条路线，自动降级）
   │   ① 场景视图路线（默认）：handle newSceneViewController → 设参考尺寸 → _sceneView/view 激活 →
   │      按场景方向（mode 100 用 clientSettings 方向角）缩放/旋转居中 → 键盘挂接（外部场景句柄列表 + 事件延迟扩展）
   │   ② 图层容器路线：_UISceneLayerHostContainerView initWithScene:debugDescription: + _createHostViewForLayer:
   └─ 入口
       多任务卡片长按 0.45s（SBFluidSwitcherItemContainer / SBAppSwitcherPageView 的 didMoveToWindow + layoutSubviews 补挂；
         若内置 MilkyWay 还在，则接管其 mw_longPressAction:，不再落到原生实现）
       主屏图标菜单（SBIconView applicationShortcutItems 追加 "小窗打开"，并过滤掉 MW 的 "Open in Window"；
         菜单点击由 SBHIconViewApplicationShortcutsContextMenuProvider 两个方法拦截）
```

后台保活：`RBSAssertion`（reason 7 / flags 43，`targetWithPid:`）+ 每秒 `updateSettings:withTransitionContext:` 拉回 `foreground=YES`；并挂 `UIMutableApplicationSceneSettings setDeactivationReasons:`、`FBScene updateSettings:*`、`_UISceneHostingActivationStateHostComponent setForeground:`、`FBSceneLayerManager _setLayers:`、`SBApplication _didExitWithContext:`、键盘焦点两个钩子（宿主窗口不抢键盘焦点）。

### 与原版 MilkyWay 的能力对照

| MilkyWay（C/ObjC） | 2.0（JS，独立） | 说明 |
|---|---|---|
| `MWPassthroughWindow`（windowLevel 950，点穿透） | `FWWindow` + `FWRootView` 自建类 | 不再引用 MW 类名 |
| `MWWindowView`（标题栏/按钮/缩放/拖动） | `fwBuildChrome` 自绘 card/surface/stage/bar/handle + `FWTarget` 手势 | 样式与交互完全自有 |
| `MWThemeManager` 读 plist 主题 | `FW_STYLES` 5 套内嵌配色 + 包内设置 | 不读 MW 的 plist，可由用户改圆角/投影 |
| `MWSceneHelper` 找 `FBScene`（6 种策略） | `fwFindScene` 同策略 JS 版 | 含 `_scenesByID`、句柄映射、`allScenes`、`SBSceneIdentityProvider` |
| `MWKeyboard` 场景视图 + 键盘挂接 | `fwMakeContent` 路线 ① + `fwAttachKeyboard` / `fwDetachKeyboard`（含 2 个键盘焦点钩子） | 失败自动回退路线 ② |
| `MWBackgrounderManager` + 保活 | `fwKeepBids`/`fwKeepSids` + hooks + `RBSAssertion` + 每秒保活 | 关窗即释放 |
| `Tweak.x` 的 `mw_longPressAction:` / 图标菜单 | 自有长按手势 + `mw_longPressAction:` 接管；图标菜单自建 type `com.johnherry.floatwindow.open` | 关掉 MilkyWay 也能独立工作 |
| `MWWindowView` 固定 0.5 尺寸 | `widthRatio` 滑块（0.40–0.72，默认 0.45）+ 高度上限 62% + 等比 | 解决"太长" |

---

## 三、产物清单

```
/workspace/floatwindow/            ← Git 仓库，已推送 GitHub
├── repo.json                     ★ 单文件自包含源（约 180KB，含内联脚本与图标；脚本 55KB < 192KB 常驻上限）
├── docs/                         ★ GitHub Pages 站点根（标准多文件源）
│   ├── index.html                源介绍页（含一键复制地址）
│   ├── repo.json
│   ├── icon.png
│   ├── icons/com.johnherry.floatwindow.png
│   └── packages/com.johnherry.floatwindow-2.0.1.json
├── source/                       可编辑源工程（交给 make_source.py 重建）
│   ├── source.json
│   ├── icon.png
│   └── tweaks/FloatingWindow/{package.json, tweak.js, icon.png}
├── tools/make_source.py          jinsb 官方源构建脚本
├── build.sh                      ./build.sh 一键重建 docs/ 与 repo.json
├── README.md                     本文件
└── build/                        构建中间件与模拟测试（未入库）
    ├── mock_v2.js                v2 引擎的 jinsb 常驻运行时模拟测试（74 项断言）
    └── v1_backup/                1.0.0 的 tweak.js / package.json 备份
```

**在线地址（已部署）**

| 用途 | 地址 |
|---|---|
| 仓库 | https://github.com/jiangnan1314/jinsb-floatwindow |
| 单文件源（raw） | https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json |
| 单文件源（备用 jsDelivr，raw 慢/不通时用） | https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.0.1/repo.json |
| Pages 站点（源地址 + 介绍页） | https://jiangnan1314.github.io/jinsb-floatwindow/ |

---

## 四、安装（iOS 27.0–27.2，jinsb 2.x）

**方式一：单文件源（最省事）**

1. 打开 jinsb → **Sources** 标签 → 右上角 `+` → 粘贴直链：
   `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`
   （若 raw 打不开，改用备用直链 `https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.0.1/repo.json`）
2. 刷新源 → 找到 **小窗 Pro**（2.0.1）→ 安装。
3. jinsb → **Tweaks** 页：确认「小窗 Pro」开启；**建议把内置 MilkyWay 关掉**（不是必须，但关掉后只有一套手势与一套窗口样式）→ 点一次 **Inject**。
   - 若之前装过 1.0.0 / 2.0.0，先更新到 2.0.1 再 Inject。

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
- 小窗操作：拖**标题栏**移动；拖右下角**圆钮**等比缩放；**双击标题栏**或点 **⤢** 放大/还原；点 **✕** 关闭。
- 设置项（12 项，jinsb → 小窗 Pro）：
  - `enabled` 总开关（关掉会立刻关闭所有小窗）
  - `cardGesture` 卡片长按开窗；`iconMenu` 图标菜单“小窗打开”
  - `style` 外观：midnight 玄夜黑 / frost 霜白 / graphite 石墨 / ocean 深海蓝 / rose 樱粉
  - `widthRatio` 默认宽度比例 0.40–0.72（默认 0.45）
  - `cornerRadius` 圆角 8–32（默认 20）；`shadowOn` 投影
  - `keyboard` 用 SpringBoard 场景视图承载（键盘可用；关掉=强制图层容器路线）
  - `keepAlive` 后台保活
- 排查：看 jinsb 日志里 `[小窗]` 开头的行（`宿主窗口就绪` / `卡片长按` / `开窗请求` / `窗口已开 … 尺寸 WxH sceneView|container` / `找不到场景，放弃` / `已关闭`）。改设置后需要重新 Inject 生效（脚本也响应 `onPrefs` 即时重排已开窗口）。

---

## 六、验证情况（如实说明）

已完成（本地 + 模拟运行时 `build/mock_v2.js`，**74 项断言全通过**）：

1. `node --check` 语法通过；`make_source.py` 构建通过；`prefs` 的 choice 默认值在 options 内、脚本 55 KB < 常驻模式 `0x30000` 上限；包描述/作者/版本齐备。
2. 模拟器覆盖：
   - 启动：创建 `FWWindow`（hidden=false, level=950）与 `FWRootView`，所有 `hook` 均命中真实类方法（无丢失）；
   - 卡片长按：`didMoveToWindow`/`layoutSubviews` 补挂 `fw.open` 长按（0.45s、delegate 已设、重复不叠加）；
   - 开窗：命中事件 → 找 appLayout → 尺寸计算（177×420，屏宽 45%，完全在屏内居中）→ 视图层级 card>surface>[stage,bar,handle] → 标题/⤢/✕/圆钮 → 内容按 177/393 缩放居中 → 圆角/描边/配色/投影 → RBS 断言获取 → 场景管理器登记与激活；
   - 点击穿透：标题栏命中、窗口外返回 nil、关闭按钮可命中、根视图空白不吞触摸；
   - 拖动：+40/+60 生效、越界夹回屏内、复原；缩放：+60 宽后高按比例、拉到极限不出屏、最小宽 150；放大/还原（按钮与双击，圆角与图标切换）；
   - 保活：每秒把场景拉回前台；`setDeactivationReasons:` 只拦托管场景、其它场景透传 0 改为原值；`FBScene updateSettings:*` 强制 foreground；激活组件 `setForeground:NO→YES`；键盘焦点钩子只拦宿主窗口；`_setLayers:` 刷新容器宿主；
   - 偏好热更新：切霜白、改圆角、关投影即时生效；关闭窗口：移除视图、`RBSAssertion invalidate`、场景视图控制器 `invalidate`、场景管理器登记清理、停止保活；应用退出自动关窗；
   - 图标菜单：过滤 MW 项、追加“小窗打开”、点击被接管（返回 NO）并延迟开窗；`mw_longPressAction:` 被接管且不落到原生实现；关掉 `keyboard` 走图层容器路线（2 个图层宿主，`_setLayers:` 后仍为 2）；未运行应用会 `launchApplicationWithIdentifier:suspended:YES`，28 次重试后放弃不崩；总开关 off/on 关闭与重建正常；
   - 全程未出现任何 `MW*` 类调用。

**没有做的（沙箱内无法验证，需要真机确认）：**

- 真机 iOS 27 + jinsb 注入下的实际画面与交互。已知需要真机确认/可能出问题的点：
  1. `FWWindow` 作为 `UIWindow` 子类用 `initWithWindowScene:` 创建后、仅 `hidden=NO` 不设 rootViewController 的悬浮窗口能否正常显示并接收触摸（原版 MW 窗口也不设 rootViewController，风险较低）；
  2. `UIWindowScene` 的 `_sceneView` / `newSceneViewController` 私有方法在 27.x 上的行为（失败会自动回退图层容器路线，最多画面无键盘）；
  3. `RBSAssertion` 在 SpringBoard 里申请是否被允许（不允许只是日志“保活断言失败”，保活仍靠每秒拉前台）；
  4. 横屏/竖屏方向：`fwSceneMetrics` 按场景 settings 的 `interfaceOrientationMode/clientSettings.interfaceOrientation` 计算旋转角，真机横屏应用如显示比例不对，需按日志调整。

**回滚**：jinsb → Sources 里关闭/卸载「小窗 Pro」→ 注销（Respring）。本包不修改任何系统文件；关闭开关或卸载后宿主窗口随脚本停止一并消失。内置 MilkyWay 是 jinsb 自带组件，本包没有改动它。

---

## 七、许可证与署名

- 2.0 的窗口引擎为本项目原创（`source/tweaks/FloatingWindow/tweak.js`），接口用法参考 jinsb `tweak_sources/MilkyWay`（jinsb 为 GPL-3.0），按 GPL-3.0 兼容方式共享。
- 1.0 曾移植 John-Herry-Repo 收录的 **MilkyWayPro 1.2（作者 Alaaaya）** 外观层；2.0 已不再使用其代码，但仍感谢原作者的探索。
- 打包配置与文档：John Herry。
