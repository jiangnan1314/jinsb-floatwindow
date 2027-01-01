# 小窗 Pro（Floating Window for jinsb）2.9.1

独立的 iOS 悬浮小窗引擎，运行在 jinsb 2.x 注入的 SpringBoard 里；**不需要越狱**，也**不依赖 jinsb 内置的 MilkyWay**（不调用任何 `MW*` 类，脚本可独立工作）。

## 〇、2.9.1 悬挂小窗贴边距离与禁触

| 追加说明 | 2.9.1 的做法 |
|---|---|
| 贴边小窗再贴边一点，距离屏幕边缘 10-14px 即可，只贴近屏幕边缘的范围留 10-14px | `FW_HANG_EDGE` 由 `6` 调整为 `12`（落在 10-14px 区间），仅靠屏幕边缘的两侧留 12px：`TL=(12,12)`、`TR=(scW-12-w,12)`、`BL=(12,scH-12-h)`、`BR=(scW-12-w,scH-12-h)`；仍按当前显示大小等比 0.62 缩小，画面完整不裁切。 |
| 贴边悬挂时禁止触摸，点击就变大成可触摸的小窗 | `fwSetHangTouch(st, true)` 关闭悬挂窗内 `surface` / 上下白条 / 左右下角弧把手的全部交互；`fwRootHit` 对悬挂窗直接返回整窗 `st.win`，只响应新增 `fwHangTap:`；点击后 `fwUnhang` 恢复原显示大小（默认 157×340）并 `fwSetHangTouch(st, false)` 恢复白条/角把手可操作，应用画面在小窗态继续保持禁触，全屏展开才恢复应用交互。原有角落上下推方向性关闭在放大后的可触摸小窗上仍然生效。 |

## 〇、2.9 小白条修复与四角缩小悬挂

| 反馈 / 需求 | 2.9 的做法 |
|---|---|
| 2.8 上下小白条没效果 | 命中测试 `fwRootHit` 新增**白条优先命中**：以可见抓手中心四周 `FW_BAR_HIT_R = 6`（12×12）为准直接返回 `topBar` / `bottomBar`，彻底避开下角 44×44 弧形把手与其它视图抢触摸；白条视图本身也收为 12×12 并显式 `userInteractionEnabled = true`。 |
| 触摸范围改成以小白条中心四周 6px | `fwBarFrame` / `fwPillFrame` 以可见抓手中心对齐，中心距窗口边缘 10px（抓手距边 8px）；中心 ±6px 命中，±7px 不命中。 |
| 快速轻甩白条漏触发 | `fwOnBottomPan` 同时判定 `Changed(2)` 与 `Ended(3)`，并支持 `locationInView` 位移兜底，避免只收到 `Ended` 时白条"没效果"。 |
| 拖到上下左右四个角时按显示大小缩小悬挂、朝该角方向显示 | `fwCornerOf` 判定四角（TL/TR/BL/BR）；松手 `fwHangCorner` 按当前显示大小等比缩小到 `FW_HANG_SCALE = 0.62` 并贴向该角（`FW_HANG_EDGE = 6`），0.28s 缓动到位，内容随窗口等比缩放完整显示；拖离角落 `fwUnhang` 按原显示大小还原。跨角拖动不会误触发关闭，同一角落上下推仍按方向滑出关闭。 |

## 〇、2.8 手势与窗口模型重构

| 需求 | 2.8 的做法 |
|---|---|
| 上下小白条距小窗边缘 8px，不需要动画 | `FW_BAR_INSET = 8`，`fwPillFrame` 可见抓手也距边 8px；取消小白条拖动缓动、松手惯性、白条限幅/拉伸/回弹、小图标缩放入场与恢复动画——**即时到位**；仅保留用户明确要求的关闭方向性滑出动画（CADisplayLink 满帧驱动）。 |
| 下小白条按住往上拖 → 关闭小窗 | `fwOnBottomPan` state2：`rawY <= -7` 立即 `fwCloseWinAnimated(st, "up")`；下滑不再有白条动画、不再全屏。 |
| 上小白条按住往屏幕边缘拖 → 变成一半在屏外的贴边图标 | `fwOnTopPan` state2：拖向非角落的屏幕左/右/上/下边缘（`FW_EDGE_SNAP=12`）立即 `fwMini`，图标 58×58 贴死屏幕边、`FW_MINI_VISIBLE=0.5` 一半在屏外；点击图标直接还原（无动画）。 |
| 小窗悬挂时软件内禁止触摸 | `stage` 与 `content` 的 `userInteractionEnabled = false`；全屏展开时恢复 `true`，还原小窗后再次关闭。 |
| 小窗靠近四角时往上/下推直接关闭 | `fwFrameNearCorner`（距横边与纵边均 ≤48pt）：拖进角落只停靠（不 mini），从角落往上/下推（≥7px）→ `fwCloseWinAnimated(st, "up"/"down")`。 |
| 往哪个方向滑关闭就往哪个方向滑出屏幕外消失 | `fwCloseWinAnimated(st, dir)`：按 `up/down/left/right` 把窗口帧移到屏幕外（如 up → y = -H-12，down → y = scH+12），0.36s 缓动滑出 + 同步淡出后清理。 |
| 打开大小按 PullOver-X 思路、直接获取自然 scene | `fwWindowSize(m, sc)` 不再用写死比例：读取自然 scene 的 `settings.frame`（`fwSceneMetrics`），按 `dispW/dispH` 计算窗口高宽 → 默认 **157×340**（横屏 **322×149**），内容 `Math.min` 等比缩放完整显示、几乎铺满无色块边。 |

独立的 iOS 悬浮小窗引擎，运行在 jinsb 2.x 注入的 SpringBoard 里；**不需要越狱**，也**不依赖 jinsb 内置的 MilkyWay**（不调用任何 `MW*` 类，脚本可独立工作）。

## 〇、2.7 重做（2.6.1 真机反馈）

| 反馈 | 2.7 的做法 |
|---|---|
| 小窗打开仍有色块填充、应用没铺满（图一 vs 图二） | 根因是窗口比例 1.7 与手机屏 2.17 差太多，等比完整显示必然留大边。2.7 把 `FW_WIN_ASPECT` 改为 **2.1**（默认 **157×330**，横屏 `FW_WIN_ASPECT_LAND=2.0` → 322×161）：接近手机屏比例，内容等比缩放（aspect fit）后**宽只差 2.4px**——应用以更小 dpi 渲染、整个界面全部可见且几乎铺满，色块大边消失。 |
| 小白条离边缘再加 3-5px，还是不灵敏 | `FW_BAR_INSET` 3 → **7**（可见抓手离边 8px），触摸区保持 72×20。 |
| 触碰上白条直接变成贴边图标（误触发）；图标也没贴边 | 根因：拖动中窗口一靠近边缘（≤12px）就标记 `edge`，松手**不看速度**直接 `fwMini`。2.7 改为松手时必须**快速甩向边缘**（`vx < -320` / `vx > 320`）才 `fwMini`；慢速拖到边缘松手只是停靠。贴边图标逻辑本身正确（`ix = -half`，只露一半贴死屏幕边），误触发消除后不会再出现"图标在中间"。 |
| 上推关闭要有"由外向里缩小最后消失"的动画 | `fwCloseWinAnimated` 新增 **shrink 通道**：整窗 `setTransform` 从 1 缩到 0.001（中心不动、弹簧缓动 0.46s），配合 surface 淡出 0.5s，最后移除窗口。 |

独立的 iOS 悬浮小窗引擎，运行在 jinsb 2.x 注入的 SpringBoard 里；**不需要越狱**，也**不依赖 jinsb 内置的 MilkyWay**（不调用任何 `MW*` 类，脚本可独立工作）。

## 〇、2.6 改了什么（针对真机 2.5 的反馈）

| 反馈 | 2.6 的做法 |
|---|---|
| 小窗打开后有颜色填充而不是软件完全打开 | 内容缩放从「等比缩小留边」（aspect fit）改为「**等比放大铺满整窗**」（aspect fill，`Math.max`）：应用画面始终完全覆盖窗口，超出部分被圆角 `clipsToBounds` 裁剪，**不再有任何背景色块填充**。 |
| 弧形把手 3 秒隐藏后，重新触碰无法继续调整大小 | 自动隐藏现在**只隐藏弧线图层**（`gripLShape/gripRShape`），44pt 触摸视图保持响应：弧条隐藏后直接触碰下角 → `fwOnGripPan` 立即触发 `fwShowGrips`（0.30s 淡入）且**同一手势即可继续缩放**。 |
| 动画生硬卡顿，要按机型最高帧率运行 | 动画驱动从 `every(0.016)` 定时器改为 **CADisplayLink 主线程垂直同步**：`displayLinkWithTarget:` 挂 FWTarget 的 `fwDisplayTick:`，加入 mainRunLoop（NSRunLoopCommonModes），`setPreferredFrameRateRange:` 设为 `UIScreen maximumFramesPerSecond`（ProMotion 120Hz 跑满 120），按**真实帧间隔**（timestamp 差值，上限 50ms）推进动画；空闲自动 `setPaused` 省电；引擎不可用自动回退 `every` 定时器。 |
| 小白条显示/触摸位置再贴边，少挡应用内容 | 触摸区 72×20 → **72×14**，inset 2 → **0**（完全贴住窗口上下边缘）；可见抓手不再居中而是**贴边只露 4pt**（顶 y=0 / 底对齐窗口底缘）。

## 〇一、2.6.1 修复（2.6 真机翻车的两项）

| 2.6 真机问题 | 2.6.1 的做法 |
|---|---|
| 微信初始界面登录/注册按钮被裁掉（aspect fill 放大裁剪） | 内容缩放改回**等比缩小完整显示**（aspect fit，`Math.min`）：`sc = min(W/dispW, stageH/dispH)`，整个应用界面全部落在窗口内，不裁切任何内容；窗口背景与应用同色，左右/上下露出的边看起来仍是应用背景。 |
| 小白条太贴边、触控一点不灵敏（inset 0 + 触摸区 14pt） | `FW_BAR_INSET = 3`（离窗口上下边缘 3px）、`FW_BAR_TOUCH_H` 恢复 **20pt**；可见抓手离边 4px（`fwPillFrame` 相对 y=1）。 |

独立的 iOS 悬浮小窗引擎，运行在 jinsb 2.x 注入的 SpringBoard 里；**不需要越狱**，也**不依赖 jinsb 内置的 MilkyWay**（不调用任何 `MW*` 类，脚本可独立工作）。

## 一、2.4 改了什么（针对真机 2.3 的反馈）

| 反馈 | 2.4 的做法 |
|---|---|
| 上下留白不要填充色块，按应用的样子上下多出一点，背景颜色一模一样 | 去掉 `FW_STAGE_PAD`，`stage` 改为**铺满整窗**（0,0,W,H），窗口高度不再额外加 56pt。应用画面等比缩放后铺满，顶部露出的就是应用自己的状态栏背景、底部是应用自己的底部安全区背景，**颜色与应用完全一致**，没有任何垫色块。小白条改成浮在应用画面上的半透明触摸层（透明底 + 灰色抓手式圆角短条 + 柔和阴影）。 |
| 小白条滑动限幅：上滑只动 3-5px，关闭时同样只上移一点，动画更慢更灵动 | 新增 `FW_BAR_TRAVEL = 4`：拖动时不论滑多远，白条**最多位移 4px**，同时按滑动进度最多拉长 18%（`stretch`）。上推关闭时白条同样只上移 4px，整窗再用 **0.52s** 淡出（`fwCloseWinAnimated`），不再整条甩出去。回弹/滑回改用阻尼弹簧缓动（`kind 5`，先快后慢轻微过冲），复位 0.42–0.46s；顶部拖动跟手 0.20s、松手 0.46s（快甩 0.58s）、全屏/还原 0.48s。 |
| 下角白条和上下白条更灵敏，小动作就能完成缩放和关闭 | 关闭/全屏阈值从 26/22pt 降到 **9pt**，速度阈值从 320 降到 **180**（轻推约 9px 或轻甩即可）。下角弧形白条触摸区 38→**44pt**，拖动缩放引入 **`FW_GRIP_GAIN = 1.8`** 增益（手指移动一点，尺寸变化 1.8 倍）。顶部磁吸距离 18→12pt，小图标拖动起判 4→2pt。 |
| 修改小窗比例，不要按屏幕比例垫小白条，现在太长 | 窗口高 = 应用自身比例（不再加 56pt），默认竖屏 **157×340**（2.3 为 157×396），横屏 **322×149**（2.3 为 322×205）；全屏、缩放时同样铺满、没有额外留白。宽高比始终跟随应用自身方向。 |

## 二、2.4 架构（全部自有）

```
FWWindow (UIWindow, level 950, 点击穿透)
└─ FWRootView (hitTest 倒序遍历小窗 / 贴边小图标 / 下角弧条外侧，未命中返回 nil)
   └─ card (clipsToBounds=NO，挂下角弧条)
      ├─ surface (圆角裁剪 + 投影)
      │   ├─ stage (铺满整窗) ── 应用场景视图 / 图层容器（等比缩放居中）
      │   ├─ topBar    透明触摸区 72×20 + 灰色抓手条（约窗口宽 14%，贴顶 2pt）
      │   └─ bottomBar 透明触摸区 72×20 + 灰色抓手条（约窗口宽 22%，贴底 2pt）
      ├─ gripL 左下角弧形白条（44×44 触摸区 + CAShapeLayer 圆弧）
      └─ gripR 右下角弧形白条（44×44 触摸区 + CAShapeLayer 圆弧）
```

- `FWTarget`：`fwOpenFromCard:` / `fwTopPan:` / `fwBottomPan:` / `fwTopDoubleTap:` / `fwGripPan:` / `fwMiniTap:` / `fwMiniPan:` / `fwDisplayTick:`（CADisplayLink 帧回调）。
- 动画通道：`win`（窗口 frame）/ `mini`（贴边图标）/ `bar`（白条）/ `fade`（surface alpha）/ `pill`（抓手拉伸）/ `grip`（弧条显隐）/ **`shrink`（关闭整窗缩小，2.7 新增）**。
- 内容：优先 `existingSceneHandleForScene:` + `newSceneViewController`（键盘可用），回退 `_UISceneLayerHostContainerView`；`fwSceneMetrics` 读取场景方向并计算显示宽高与旋转角；横屏专用应用会先请求横屏再以横屏比例开窗，运行中转方向由每秒保活定时器 `fwFollowOrientation` 跟随。
- 外观：5 套自有配色（`midnight / frost / graphite / ocean / rose`）+ 白色小白条与弧条；圆角默认 20、投影可调（阴影路径按尺寸/圆角缓存）。
- 尺寸：`fwWindowSize` 竖屏宽 = 屏宽 × `widthRatio`（默认 0.40），横屏宽 = 屏宽 × 82%，高 = 宽 × 应用显示比例（上下限屏高 56%），最小宽 140。
- 下角短弧把手：与窗口圆角同心、半径 `r + 6`、跨度 70°（短弧贴住圆角）、粗 4pt、白色；**不触摸 3 秒自动淡出隐藏（只藏弧线图层、触摸视图保持响应），重新触碰下角立即淡入显示并可继续缩放**。
- 关闭动画：**方向性滑出**（`fwCloseWinAnimated(st, dir)`，按 up/down/left/right 将整窗滑出屏幕外 + 淡出，0.36s）；小白条本身无缓动/拉伸/回弹动画。
- 动画引擎：`fwAnimStart` 优先创建 **CADisplayLink**（目标 FWTarget、`fwDisplayTick:`，mainRunLoop + NSRunLoopCommonModes），`setPreferredFrameRateRange: [max,max,max]`（`UIScreen maximumFramesPerSecond`，如 ProMotion 120）；`fwAnimTick(dt)` 按真实帧间隔推进；空闲自动暂停；不可用时回退 `every(0.016)`。

## 三、手势说明

- **顶部小白条**：按住拖动 = 移动窗口（柔和跟手 + 松手惯性）；拖到距左右边缘 12pt 内松手 = 缩成**应用真实图标贴边**（图标 58pt，只露一半 `FW_MINI_VISIBLE = 0.5` 在屏幕内，另一半藏在屏幕外）；点图标还原；拖图标换边；**双击 = 全屏 / 还原**。
- **底部小白条**：向上轻推（≥9px 或轻甩 ≥180）或继续上推 = **关闭**（白条只上移 4px，整窗 0.52s 淡出后清理）；向下轻滑 = **全屏**（全屏时再下滑 = 还原）；没到位松手 = 弹簧滑回。
- **左右下角弧形白条**：按住拖动 = **等比缩放**（右下锚定左上、左下锚定右上，1.8 倍增益），不超出屏幕，最小宽 140。
- **应用画面**：整窗铺满，圆角裁剪；触控命中按窗口矩形遍历，圆角外侧弧段扩展 12pt 命中。

## 四、仓库结构与地址

```
source/tweaks/FloatingWindow/tweak.js     脚本源码（87KB，< 192KB 常驻上限）
source/tweaks/FloatingWindow/package.json 包信息 / 12 项偏好
source/source.json                        源信息
docs/                                     GitHub Pages（index.html / repo.json / 图标 / 分包 JSON）
repo.json                                 make_source.py --inline 生成的单文件源
build/mock_v2.js                          Node vm 模拟运行时测试（171 项断言）
```

- 主直链：https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json
- 备用直链（jsDelivr，版本标签）：https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v2.9.1/repo.json
- 网页源 / 介绍页：https://jiangnan1314.github.io/jinsb-floatwindow/
- 仓库：https://github.com/jiangnan1314/jinsb-floatwindow

## 五、安装与更新

1. jinsb → 源管理 → 添加/使用上述直链或网页源。
2. 刷新源 → 找到 **小窗 Pro**（2.9.1）→ 安装。
3. 重新 Inject（常驻模式）。若之前装过旧版，先更新再 Inject。

## 六、验证结果（本地模拟，171 项断言全过）

- 2.9.1 新增/修复：四角悬挂小窗贴边距离改为 12px（10-14px 区间，仅靠边两侧留边）；悬挂态禁止一切触摸，点击整窗放大还原为可操作小窗（白条/角把手恢复），角落上下推方向性关闭仍保留。

- 2.9 新增/修复：小白条中心四周 6px 优先命中（修复 2.8 白条无响应）、Changed/Ended 双状态判定；窗口拖到四角松手按当前显示大小 0.62 等比缩小悬挂（TL/TR/BL/BR），拖离按原大小还原，同一角落上下推方向性滑出关闭。

- 2.8 新增/重写：自然 scene 比例窗口 157×340（横屏 322×149）；小白条离边 8px、无动画；上白条拖向边缘即刻变贴边一半图标、下白条上推即关闭；小窗内禁触、全屏恢复触摸；角落停靠 + 上下推方向滑出关闭；方向性关闭动画。

- 2.7 新增：窗口 157×330（比例 2.1）下内容等比缩放完整显示且宽仅差 2.4px；小白条 inset 7；**慢速拖到边缘松手只停靠不 mini、快甩（vx>320）才缩成贴边图标**；关闭动画整窗 shrink 缩小 + 淡出；横屏 322×161。

- 2.6 新增：内容 aspect fill 铺满整窗（157 宽全占、超出高度裁剪，缩放后仍铺满）；小白条触摸区 72×14 贴边 0pt、抓手贴边只露 4pt；弧形把手自动隐藏后**触摸区保持响应**、触碰下角拖动立即恢复缩放并重新显示弧条；**CADisplayLink 帧率驱动**（创建于 FWTarget、回调 fwDisplayTick:、preferredFrameRateRange=[120,120,120]、加入 mainRunLoop、空闲暂停、全屏动画由其驱动完成）。

- 开窗：固定比例默认 157×267、居中 y=102；结构 `card>[surface, gripL, gripR]`、`surface>[stage, topBar, bottomBar]`；**stage 铺满整窗且无背景色**（没有垫色块）；内容 393×852 等比缩放居中；顶部/底部白条 72×20 触摸区贴边 2pt、灰色抓手条（顶部约 14% / 底部约 22% 窗口宽、厚 4pt、无描边带阴影）；下角弧条 44pt 触摸区、半径 26、圆心随圆角、白色描边无填充；圆角/描边/投影/断言/场景管理器登记/未调用任何 MW 类。
- 命中：上下白条、两个下角弧条（含圆角外侧弧段）可命中；内容区命中应用；窗口外返回 nil。
- 顶部拖动：逐帧平滑插值、移动不改尺寸、右边缘磁吸、松手位置、拖回原位。
- 贴边图标：左/右半隐藏位置（x=-29 / 364）、真实 `UIImageView` 图标与样式、贴边日志、露出半边可命中/隐藏半边不拦触摸、点击还原（157×340）、拖动换边、应用退出时清理（断言/场景控制器 invalidate、停保活）。
- 底部白条：下滑 5px 白条只动 4px 且拉长、松手弹簧回位；下滑 30px 仍限幅 4px；轻甩触发全屏（动画中尺寸介于两者、0.48s 后 [8,67,377,743]，舞台铺满、圆角 12、角条隐藏）；再下滑还原 157×340。
- 下角缩放：1.8 倍增益放大（受屏幕宽度限制到 271）、内拖到最小宽 140、外拖不超屏、左下角锚定右上、缩放后内容仍铺满舞台；横屏窗口缩放保持横向比例。
- 横屏：只支持横屏的应用以 322×149 开窗、内容旋转 90°；运行中转横屏/竖屏自动跟随。
- 其他：外观/圆角热更新、应用退出关窗、图标菜单过滤 MW 并追加「小窗打开」、`mw_longPressAction:` 接管、图层容器回退、找不到场景 28 次重试后放弃、总开关、图标回退首字、偏好默认值校验。

## 七、真机需要留意的点

1. 应用画面铺满后，上下白条的触摸区会盖在应用自己的顶部状态栏 / 底部区域上（这是「背景颜色一致」的代价）。若某个应用底部中间有常用按钮被挡，可调小 `FW_BAR_TOUCH_W` / `FW_BAR_TOUCH_H`。
2. 白条滑动现在只位移 4px，视觉反馈主要靠拉长和整窗淡出；若觉得反馈不够可调 `FW_BAR_TRAVEL`（3–5 之间），阈值 `FW_SWIPE_CLOSE` / `FW_SWIPE_FULL`（默认 7）与速度 `FW_SWIPE_VEL`（默认 140）。
3. 动画帧率：默认跟随 `UIScreen maximumFramesPerSecond`；若个别机型上不想跑 120Hz，可在 `fwAnimStart` 里把 `setPreferredFrameRateRange:` 的上限改小。
4. 下角弧条在真机上的绘制与命中：`FW_GRIP_GAIN`（默认 1.8）调小更细腻、调大更灵敏；`FW_GRIP_GAP`（6）、`FW_GRIP_SPAN`（70°）、自动隐藏秒数 `FW_GRIP_AUTOHIDE`（3）、窗口比例 `FW_WIN_ASPECT`（1.7）/`FW_WIN_ASPECT_LAND`（1.9）、`FW_GRIP_STROKE`（4）可微调位置/弧长/粗细。
5. 灵敏度若在真机上手势识别器自身还有约 10pt 起判，可在 `fwOnBottomPan` 里改用 `translationInView` 的绝对值配合更小阈值，或降低 `FW_SWIPE_CLOSE`。
6. 贴边图标目前是 58pt 方形、半隐藏；若系统版本取不到真实图标会回退为应用名首字圆角方块。
