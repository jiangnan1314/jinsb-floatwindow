# 小窗 Pro（Floating Window for jinsb）2.3.0

> 已部署：<https://github.com/jiangnan1314/jinsb-floatwindow> · Pages <https://jiangnan1314.github.io/jinsb-floatwindow/> · 单文件源 `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`

> 一个**完全独立**的 jinsb 小窗引擎：窗口容器、外观、手势、场景托管都用脚本自己实现，**不调用、不依赖** jinsb 内置的 MilkyWay（`MW*` 类一个都不引用）。

---

## 一、2.3 改了什么（针对真机 2.2 的反馈）

| 反馈 | 2.3 的做法 |
|---|---|
| 小窗打开应用时上下留一点空间给小白条，滑动时不误触应用内容 | 窗口内容区 `stage` 上下各内缩 **28pt**（`FW_STAGE_PAD = FW_BAR_INSET 4 + FW_BAR_TOUCH_H 24`），小白条的触摸区完全落在预留带里；窗口总高 = 应用内容高 + 56pt，所以应用画面大小与 2.2 相同、只是上下多了白条专属空间。默认窗口 157×**396**（内容 157×340），横屏 322×**205**（内容 322×149）；全屏/缩放时同样保持上下留白 |
| 贴边图标改为打开应用的图标，且只显示一半、另一半藏在屏幕外 | 贴边小图标改为 **UIImageView 显示真实应用图标**：优先 `SBIconController.sharedInstance.model expectedIconForDisplayIdentifier:` → `generateIconImageWithInfo:`（`SBIconImageInfo = [58,58,scale,13]`）；失败再试 `SBApplicationIcon initWithApplication:`、`UIImage/UIApplication _applicationIconImageForBundleIdentifier:format:scale:`；全部失败才回退圆角方块 + 应用名首字。贴边位置：左侧 `x = -29`（只露右半）、右侧 `x = 屏宽 - 29`（只露左半），图标宽 58，正好一半在屏幕外；拖动时可在屏幕内移动/换边，松手再吸回半隐藏位置；点击露出的一半即可还原 |
| 小白条滑动动画太生硬，慢一点、更灵动 | 帧循环改为 **60fps**（`FW_ANIM_STEP=0.016`），新增**轻微回弹**（`kind 4`，约 3.7% 过冲）与**阻尼弹簧**（`kind 5`）缓动；顶部拖动跟手从 0.10s 放慢到 0.16s，松手惯性 0.40s（快甩 0.55s + 过冲回弹）；全屏/还原 0.30→0.44s 带回弹；贴边缩图标 0.44s、恢复 0.42s、换边 0.34s；底部小白条松手不再瞬间跳回，而是 0.38s 回弹滑回，拖动时白条轻微拉长（最多 +30%）、上推整窗变淡；上推关闭改为 0.28s 收起动画（白条上滑 + 整窗淡出）后再清理 |
| 左右下角小白条按参考图改成贴合圆角外侧的弧形 | 下角白条从"旋转的直条"改为 **CAShapeLayer 圆弧**：与窗口圆角**同心**、半径 `r + 6`（在圆角外侧留 6pt 间隙）、跨度 96°、粗 4pt、圆头、白色带阴影，随圆角半径实时重绘（`UIBezierPath bezierPathWithArcCenter:radius:startAngle:endAngle:clockwise:`）；挂在 `card` 上（不放在会裁剪圆角的 `surface` 里）所以能画到圆角外面；触摸区 38×38 贴角（避开底部白条），圆角外侧的弧段也做了扩展命中（±12pt） |

> 说明：jinsb 脚本运行时**不能把 JS 函数当 block 传给 `UIView animateWithDuration:`**（`Script.m` 的 `from_js` 对 `@?` 直接拒绝），所以动画全部由脚本自己的 `every(0.016)` 帧循环实现。

---

## 二、2.3 架构（全部自有）

```
jinsb 常驻运行时 (SpringBoard)
└─ tweak.js
   ├─ 自建类 (newClass)
   │   ├─ FWWindow      : UIWindow    → hitTest:withEvent: 只转发给根视图，空白处返回 nil（点击穿透）
   │   ├─ FWRootView    : UIView      → hitTest:withEvent: 遍历所有小窗 / 贴边小图标 / 下角弧条外侧，未命中返回 nil
   │   ├─ FWTarget      : NSObject    → 手势回调（开窗 / 顶条拖动 / 底条滑动 / 顶条双击 / 角条缩放 / 图标点击与拖动）
   │   └─ FWPressDelegate : NSObject  → 允许手势并发识别
   ├─ 帧动画器（fwAnimTo / fwAnimTick / fwEase，60fps 逐帧插值；通道 win / mini / bar / fade / pill）
   ├─ 自绘窗口（每个小窗一棵视图树）
   │   card(带投影, clipsToBounds=NO)
   │     ├─ surface(底色/圆角/描边/裁剪圆角)
   │     │    ├─ stage     内容区（0, 28, W, H-56），上下各留 28pt 给小白条
   │     │    ├─ topBar    顶部小白条（64×24 透明触摸区 + 40×5 白色圆角条，贴顶 4pt）→ 拖动移动 / 双击全屏还原
   │     │    └─ bottomBar 底部小白条（同上，贴底 4pt）→ 上推关闭 / 下滑全屏
   │     ├─ gripL     左下角弧形白条（38×38 触摸区 + CAShapeLayer 圆弧）→ 拖动等比缩放（锚定右上）
   │     └─ gripR     右下角弧形白条（38×38 触摸区 + CAShapeLayer 圆弧）→ 拖动等比缩放（锚定左上）
   │   贴边小图标 miniView（58×58，独立挂在根视图，仅贴边时加入）：
   │      UIImageView 真实应用图标（回退：圆角方块 + 应用名首字 label）＋ 点击/拖动手势，贴边时一半在屏幕外
   ├─ 外观：5 套自有配色 FW_STYLES（midnight/frost/graphite/ocean/rose）+ 白色小白条/弧条；圆角/投影可调
   ├─ 尺寸
   │   竖屏：宽 = 屏宽 × widthRatio（默认 0.40），内容高 = 宽 × 屏比例，窗口总高 = 内容高 + 56，上限屏高 56%
   │   横屏：宽 = 屏宽 × 82%，内容高按横屏比例，窗口总高 = 内容高 + 56；最小宽 140pt
   │   缩放/移动/动画都夹在屏幕与安全区之内
   ├─ 内容托管（两条路线，自动降级）
   │   ① 场景视图路线（默认）：handle newSceneViewController → 设参考尺寸 → _sceneView/view 激活 →
   │      按场景方向（mode 100 用 clientSettings 方向角：3→-90°、4→+90°、2→180°）缩放/旋转居中 →
   │      键盘挂接（外部场景句柄列表 + 事件延迟扩展）
   │   ② 图层容器路线：_UISceneLayerHostContainerView initWithScene:debugDescription: + _createHostViewForLayer:
   ├─ 横屏处理
   │   fwOrientationMask / fwDesiredOrientation → fwEnsureLandscape（请求横屏 + 轮询等待，最多 2.4s）
   │   fwPatchManagedSettings（托管场景 updateSettings 强制前台 + 只支持横屏的应用补 interfaceOrientation）
   │   fwFollowOrientation（每秒保活时检查方向变化，自动换横竖比例并重排；贴边时同步恢复尺寸）
   └─ 入口
       多任务卡片长按 0.45s（SBFluidSwitcherItemContainer / SBAppSwitcherPageView 的 didMoveToWindow + layoutSubviews 补挂；
         若内置 MilkyWay 还在，则接管其 mw_longPressAction:，不再落到原生实现）
       主屏图标菜单（SBIconView applicationShortcutItems 追加 "小窗打开"，并过滤掉 MW 的 "Open in Window"；
         菜单点击由 SBHIconViewApplicationShortcutsContextMenuProvider 两个方法拦截）
```

后台保活：`RBSAssertion`（reason 7 / flags 43，`targetWithPid:`）+ 每秒 `updateSettings:withTransitionContext:` 拉回 `foreground=YES`；并挂 `UIMutableApplicationSceneSettings setDeactivationReasons:`、`FBScene updateSettings:*`、`_UISceneHostingActivationStateHostComponent setForeground:`、`FBSceneLayerManager _setLayers:`、`SBApplication _didExitWithContext:`、键盘焦点两个钩子（宿主窗口不抢键盘焦点）。

### 与 MilkyWay 的能力对照

| MilkyWay（C/ObjC） | 2.3（JS，独立） | 说明 |
|---|---|---|
| `MWPassthroughWindow`（windowLevel 950，点穿透） | `FWWindow` + `FWRootView` 自建类 | 不再引用 MW 类名 |
| `MWWindowView`（标题栏/按钮/缩放/拖动） | `fwBuildChrome` 自绘 card/surface/stage/topBar/bottomBar/gripL/gripR + `FWTarget` 手势 | 标题栏换成上下小白条；下角为贴合圆角的弧形白条 |
| `MWWindowView` 的"贴边/最小化"形态 | `fwMini` / `fwMiniRestore` / `fwOnMiniPan` + `fwEnsureMini` / `fwIconImage` | 贴边显示真实应用图标、只露一半、点击还原、拖动换边 |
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
├── repo.json                     ★ 单文件自包含源（约 214KB，含内联脚本与图标；脚本 86KB < 192KB 常驻上限）
├── docs/                         ★ GitHub Pages 站点根（标准多文件源）
│   ├── index.html                源介绍页（含一键复制地址）
│   ├── repo.json
│   ├── icon.png
│   ├── icons/com.johnherry.floatwindow.png
│   └── packages/com.johnherry.floatwindow-2.3.0.json
├── source/                       可编辑源工程（交给 make_source.py 重建）
│   ├── source.json
│   ├── icon.png
│   └── tweaks/FloatingWindow/{package.json, tweak.js, icon.png}
├── tools/make_source.py          jinsb 官方源构建脚本
├── build.sh                      ./build.sh 一键重建 docs/ 与 repo.json
├── README.md                     本文件
└── build/                        构建中间件与模拟测试（未入库）
    ├── mock_v2.js                独立引擎的 jinsb 常驻运行时模拟测试（142 项断言）
    └── v1_backup/                1.0.0 的 tweak.js / package.json 备份
```

**在线地址（已部署）**

| 用途 | 地址 |
|---|---|
| 仓库 | https://github.com/jiangnan1314/jinsb-floatwindow |
| 单文件源（raw） | https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json |
| 单文件源（备用 jsDelivr，raw 慢/不通时用） | https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.3.0/repo.json |
| Pages 站点（源地址 + 介绍页） | https://jiangnan1314.github.io/jinsb-floatwindow/ |

---

## 四、安装（iOS 27.0–27.2，jinsb 2.x）

**方式一：单文件源（最省事）**

1. 打开 jinsb → **Sources** 标签 → 右上角 `+` → 粘贴直链：
   `https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json`
   （若 raw 打不开，改用备用直链 `https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.3.0/repo.json`）
2. 刷新源 → 找到 **小窗 Pro**（2.3.0）→ 安装。
3. jinsb → **Tweaks** 页：确认「小窗 Pro」开启；**建议把内置 MilkyWay 关掉**（不是必须，但关掉后只有一套手势与一套窗口样式）→ 点一次 **Inject**。
   - 若之前装过旧版，先更新到 2.3.0 再 Inject。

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
  - 应用画面上下各留 28pt 给小白条，滑动小白条不会误触应用内容。
  - 顶部**小白条**：**按住拖动 = 移动窗口**（柔和跟手 + 松手惯性回弹）；拖到左右边缘会磁吸，松手后**缩成应用真实图标贴边（只露一半）**；**双击 = 全屏 / 还原**。
  - 底部**小白条**：**向上推 = 关闭小窗**（推过 26pt 或快速上滑即关，带头收起动画，否则回弹）；**向下滑 = 全屏**（全屏时再下滑 = 还原）；拖动时白条会略微拉长。
  - 左右**下角弧形白条**（贴圆角外侧的白色圆弧）：**按住拖动 = 等比调整大小**（右下角锚定左上、左下角锚定右上）。
  - **贴边小图标**：显示该应用的真实图标，一半在屏幕内、一半在屏幕外；点露出的一半还原成原尺寸原位置；按住拖动可在屏幕内移动/换边，松手吸附到最近左右边缘并回到半隐藏位置；应用退出时小图标随窗关闭。
- 横屏应用/游戏：只支持横屏的应用会自动请求横屏并等应用切换后以横屏比例开窗；普通应用若自己转横屏，窗口也会在 1 秒内跟着切换比例。
- 设置项（12 项，jinsb → 小窗 Pro）：
  - `enabled` 总开关（关掉会立刻关闭所有小窗）
  - `cardGesture` 卡片长按开窗；`iconMenu` 图标菜单“小窗打开”
  - `style` 外观：midnight 玄夜黑 / frost 霜白 / graphite 石墨 / ocean 深海蓝 / rose 樱粉
  - `widthRatio` 默认宽度比例 0.30–0.66（默认 0.40）
  - `cornerRadius` 圆角 8–32（默认 20）；`shadowOn` 投影
  - `keyboard` 用 SpringBoard 场景视图承载（键盘可用；关掉=强制图层容器路线）
  - `keepAlive` 后台保活
- 排查：看 jinsb 日志里 `[小窗]` 开头的行（`宿主窗口就绪` / `卡片长按` / `开窗请求` / `请求场景横屏` / `窗口已开 … 尺寸 WxH sceneView|container 横屏|竖屏` / `全屏展开` / `全屏还原` / `贴边小图标 … 左|右 x,y` / `恢复小窗` / `方向更新` / `找不到场景，放弃` / `已关闭`）。改设置后需要重新 Inject 生效（脚本也响应 `onPrefs` 即时重排已开窗口）。

---

## 六、验证情况（如实说明）

已完成（本地 + 模拟运行时 `build/mock_v2.js`，**142 项断言全通过**）：

1. `node --check` 语法通过；`make_source.py` 构建通过；`prefs` 的 choice 默认值在 options 内、脚本 86KB < 常驻模式 `0x30000` 上限；包描述/作者/版本齐备。
2. 模拟器覆盖：
   - 启动：创建 `FWWindow`（hidden=false, level=950）与 `FWRootView`，所有 `hook` 均命中真实类方法（无丢失）；
   - 卡片长按：`didMoveToWindow`/`layoutSubviews` 补挂 `fw.open` 长按（0.45s、delegate 已设、重复不叠加）；
   - 开窗：默认 157×396（内容 340 + 上下各 28）、居中 y=102、完全在屏内；结构 card>[surface, gripL, gripR]、surface>[stage, topBar, bottomBar]；窗口内无任何文字/标题/旧按钮；stage 位于 (0,28,157,340)、内容等比缩放居中不压白条；圆角/描边/配色/投影；RBS 断言；场景管理器登记与激活；
   - 小白条：顶部 40×5 白条居中贴顶、底部 40×5 白条居中贴底；左右下角 38×38 触摸区贴角，CAShapeLayer 圆弧与圆角同心（半径 r+6、跨度 96°、白色描边、粗 4、圆头、无填充），圆角改 12 时半径/圆心同步重绘；
   - 点击穿透：上/下小白条与两个下角弧条（含圆角外侧弧段）可命中、内容区命中应用、窗口外返回 nil、根视图空白不吞触摸；
   - 顶部白条：只移动不改尺寸（高度保持 396）；拖动是逐帧动画（起步未跳变、过程插值）；拖到右/左边缘磁吸贴边；松手贴边 → 0.44s 缩成 58×58 小图标贴边（左 x=-29 / 右 x=364，y=窗口中线）；小图标为 UIImageView 真实图标（圆角 13、透明底、阴影、无首字标签）；贴边日志；露出半边可命中、屏幕外半边不拦触摸；点击恢复原尺寸原位置、小图标移除、恢复日志；小图标拖动换边不再瞬跳、松手再吸回半隐藏位置；贴边状态下应用退出窗口与小图标一起清理；无真实图标时回退应用名首字且同样只露半屏；
   - 底部白条：上推跟手上移+拉长+变淡、推过阈值先播 0.28s 收起动画再清理（移除视图、断言 invalidate、场景控制器 invalidate、停保活）；推不够带回弹滑回不关窗；下滑跟手（限 22pt）且白条拉长、下滑不够带回弹回位、下滑触发全屏（动画过程尺寸介于两者之间）、全屏 [8,67,377,743] 舞台仍留上下 28pt、圆角 12 角条隐藏，再下滑还原（圆角 20 角条恢复）；
   - 下角弧条：右下角沿对角拖 = 左上角不动等比放大、内拖到底最小宽 140、外拖到底不超屏、左下角拖放大锚定右上角、缩放后内容仍等比适配舞台且上下留白；横屏窗口下角缩放保持横向比例、最小宽 140；
   - 双击顶条：放大/还原（0.44s 回弹动画）；
   - 横屏游戏：只支持横屏的应用收到 `interfaceOrientation=4` 的场景设置 → 应用响应后以 322×205（内容 149 + 上下 56）横屏比例开窗，内容旋转 90° 并等比缩放；运行中应用自己转横屏/竖屏时窗口自动跟随切比例；
   - 保活：每秒把场景拉回前台；`setDeactivationReasons:` 只拦托管场景、其它场景透传；`FBScene updateSettings:*` 强制 foreground；激活组件 `setForeground:NO→YES`；键盘焦点钩子只拦宿主窗口；`_setLayers:` 刷新容器宿主；
   - 偏好热更新：切霜白、改圆角（弧条随圆角重绘）、关投影即时生效；应用退出自动关窗；图标菜单过滤 MW 项并追加“小窗打开”、点击被接管；`mw_longPressAction:` 被接管；关掉 `keyboard` 走图层容器路线（2 个图层宿主）；未运行应用 `launchApplicationWithIdentifier:suspended:YES` 后 28 次重试放弃不崩；总开关 off/on 正常；
   - 全程未出现任何 `MW*` 类调用。

**没有做的（沙箱内无法验证，需要真机确认）：**

- 真机 iOS 27 + jinsb 注入下的实际画面与交互。已知需要真机确认/可能出问题的点：
  1. 帧动画是在 `every(0.016)` 定时器里逐帧 `setFrame`，真机 SpringBoard 主线程繁忙时可能掉帧（视觉上略卡但不会错位）；如需要可调 `FW_ANIM_STEP` 与各动画时长；回弹过冲幅度由 `fwEase` kind 4 的系数控制；
  2. 下角弧形白条：`CAShapeLayer` 的 path/lineCap/lineWidth 在真机上的绘制，以及弧线画在 38×38 容器之外（`clipsToBounds=NO`）是否被宿主窗口/屏幕边缘裁剪；若位置偏内/偏外可调 `FW_GRIP_GAP`（默认 6）、弧长 `FW_GRIP_SPAN`（默认 96°）、粗细 `FW_GRIP_STROKE`（默认 4）；
  3. 真实应用图标：`SBIconImageInfo` 结构体以 4 个数字的扁平数组传给 `generateIconImageWithInfo:` 是否被 jinsb 运行时正确封装；若真机上取不到会按回退链尝试 `SBApplicationIcon` / UIKit 私有接口，最终回退应用名首字（不会崩溃）；
  4. `UIWindowScene` 的 `_sceneView` / `newSceneViewController` 私有方法在 27.x 上的行为（失败自动回退图层容器路线）；
  5. 贴边判定：拖到距左右边缘 18pt 内松手即变图标（`FW_EDGE_SNAP`），半隐藏露出比例由 `FW_MINI_VISIBLE`（默认 0.5）控制；全屏状态不能拖动顶条（双击或底条下滑还原）。

**回滚**：jinsb → Sources 里关闭/卸载「小窗 Pro」→ 注销（Respring）。本包不修改任何系统文件；关闭开关或卸载后宿主窗口随脚本停止一并消失。内置 MilkyWay 是 jinsb 自带组件，本包没有改动它。

---

## 七、许可证与署名

- 窗口引擎为本项目原创（`source/tweaks/FloatingWindow/tweak.js`），接口用法参考 jinsb `tweak_sources/MilkyWay`（jinsb 为 GPL-3.0），按 GPL-3.0 兼容方式共享。
- 1.0 曾移植 John-Herry-Repo 收录的 **MilkyWayPro 1.2（作者 Alaaaya）** 外观层；2.0 起已不再使用其代码，但仍感谢原作者的探索。
- 打包配置与文档：John Herry。
