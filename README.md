# 小窗 Pro（Floating Window for jinsb）3.0.0

独立的 iOS 悬浮小窗引擎，运行在 jinsb 2.x 注入的 SpringBoard 里；**不需要越狱**，也**不依赖 jinsb 内置的 MilkyWay**（不调用任何 `MW*` 类，脚本可独立工作）。

## 〇、3.0.0 推翻旧版，按 AOSPFreeForm HyperOS 原版逻辑重构

> 参照仓库：[wushidia/AOSPFreeForm](https://github.com/wushidia/AOSPFreeForm)（Android / LSPosed 模块）。该仓库是 Kotlin/Android 源码，无法直接编译进 iOS；本版把它的 **HyperOS 原版核心窗口状态机与手势逻辑**逐项移植到 jinsb 注入脚本。侧边栏、手势轮盘、通知小窗、轻量打开按当前范围暂未移植。

| AOSPFreeForm 源码 | 3.0.0 jinsb 适配 |
|---|---|
| `Mode.NORMAL / MINI / PINNED` | 三态窗口：正常小窗（应用可交互）、迷你小窗（0.25 倍靠边 6pt、禁触、白边+真图标）、贴边收纳气泡（64×64 只露 24pt） |
| `Controls.changed()` | 五类命中区 `TOP / LEFT / RIGHT / BOTTOM / MINI / BUBBLE`，按 `captionSpace = min(60, logicalH/3) × 缩放 × 26/42` 与 `pad = min(68, (W-70)/2)` 计算，差集优先级 TOP > LEFT > RIGHT > BOTTOM，窗口中央交还应用 |
| `Controls.onTouchEvent` · `Hit.TOP` | 顶部白条弹簧跟手平移；拖到顶部中央 30%~70% 区间显示全屏预览高亮并松手展开全屏；快速甩向屏幕边缘（速度 ≥363.63）收纳成气泡；拖到顶部安全区变 MINI；顶栏中心 ±35pt 单击弹出「全屏 / 迷你 / 收纳 / 关闭」菜单 |
| `Controls.onTouchEvent` · `Hit.BOTTOM` | 底部白条上推按 `bottom()` 缩小并进入 MINI 候选，轻甩（dy<-80、vy<-1000）由外向里缩小 20% + 淡出关闭，下拉超过阈值（竖屏 300 / 横屏 25）展开全屏 |
| `Controls.onTouchEvent` · `Hit.LEFT / RIGHT` | 左右下角白色 80° 短弧按 `resize()` 等比缩放（可关闭比例锁定），缩到 `miniScale+0.10` 以下进入 MINI 候选；按住加粗、3 秒无触摸淡出、重触立即显示 |
| `Controls.onTouchEvent` · `Hit.MINI` | 单击 200ms 后还原小窗，双击切换全屏，上甩（py<100、vy<-1500）关闭，甩向屏幕边缘收纳为气泡；同侧多个 MINI 自动间隔 17pt 避让 |
| `Controls.onTouchEvent` · `Hit.BUBBLE` | 单击按 `fromMode` 恢复；向内拖超过气泡宽度 64pt 恢复；沿边上下拖动调用 `pin()` 移动 |
| `Motion.kt` / `Follow` | `spring(s, damping, response)`、`friction`、`sine` 与四边弹簧 `Follow(response=0.15, damping=0.86)` 按真实帧间隔子步积分，时长对齐源码（MINI 510ms、恢复 390/540ms、收纳 835/710ms、缩放 345ms、关闭 300ms），CADisplayLink 120Hz 垂直同步驱动 |

## 一、手势说明（HyperOS 原版）

- **顶部白条**：按住拖动移动窗口；拖到屏幕顶部中央 30%~70% 会出现全屏预览高亮，松手展开全屏；快速甩向屏幕边缘进入贴边气泡；点到顶栏中心弹出「全屏 / 迷你 / 收纳 / 关闭」菜单。
- **底部白条**：上推缩小并进入迷你小窗候选；快速上甩则由外向里缩小并淡出关闭；下拉超过阈值展开全屏。
- **左右下角白色 80° 短弧**：按住拖动等比缩放窗口，缩到最小会进入迷你小窗；按住时弧线加粗，3 秒不触摸自动淡出，重新触碰立即显示。
- **迷你小窗**：0.25 倍靠边 6pt 显示，带白边与应用真实图标，禁触；单击还原小窗，双击切换全屏，向上快甩关闭，甩向侧边收纳为气泡；同侧多个迷你窗自动错开 17pt。
- **贴边气泡**：64×64、只露出 24pt；单击按进入前的状态恢复，向内拖超过 64pt 恢复，沿屏幕边缘上下拖动可移动位置。
- **应用画面**：`NORMAL` 态应用可正常交互；`MINI` / `PINNED` 态禁触，命中测试由自建 `FWRootView.hitTest:withEvent:` 接管，窗口外一律返回 `nil` 交还 SpringBoard。

## 二、架构要点

```
FWWindow (UIWindow, level 950, 点击穿透)
└─ FWRootView (hitTest 统一命中：菜单 > 气泡 > 迷你窗 > 五类命中区差集 > 应用视图)
   └─ card
      ├─ surface (圆角裁剪 + 投影)
      │   ├─ stage (自然 scene 画布等比缩放，完整显示不裁切)
      │   ├─ hitTop / hitBottom / hitLeft / hitRight (AOSPFreeForm 差集命中区)
      │   └─ caption / preview / mini / bubble / menu
      └─ 左右下角 80° 短弧装饰层
```

- `FWTarget`：`fwOpenFromCard:` / `fwAfTopPan:` / `fwAfBottomPan:` / `fwAfGripPan:` / `fwAfMiniPan:` / `fwAfBubblePan:` / `fwAfMenu*` / `fwDisplayTick:`。
- 场景承载：优先 `existingSceneHandleForScene:` + `newSceneViewController`（键盘可用），回退 `_UISceneLayerHostContainerView`；`fwSceneMetrics` 读取自然 scene 画布比例并按 `aspect fit` 完整显示；RBSAssertion 保活；运行中转方向自动跟随。
- 外观：5 套自有配色（`midnight / frost / graphite / ocean / rose`），圆角与投影可调。
- 动画驱动：优先 CADisplayLink（`setPreferredFrameRateRange:` 取 `UIScreen maximumFramesPerSecond`，ProMotion 120Hz），按真实帧间隔 ≤4ms 子步积分弹簧，空闲暂停；不可用回退 `every(0.016)`。

## 三、仓库结构与地址

```
source/tweaks/FloatingWindow/tweak.js     脚本源码（103 KB，< 192KB 常驻上限）
source/tweaks/FloatingWindow/package.json 包信息 / 14 项偏好
source/source.json                        源信息
docs/                                     GitHub Pages（index.html / repo.json / 图标 / 分包 JSON）
repo.json                                 make_source.py --inline 生成的单文件源
build/mock_v3.js                          Node vm 模拟运行时测试（53 项断言）
build/mock_v2.js                          2.x 旧版回归测试备份
```

- 主直链：https://raw.githubusercontent.com/jiangnan1314/jinsb-floatwindow/main/repo.json
- 备用直链（jsDelivr，版本标签）：https://cdn.jsdelivr.net/gh/jiangnan1314/jinsb-floatwindow@v3.0.0/repo.json
- 网页源 / 介绍页：https://jiangnan1314.github.io/jinsb-floatwindow/
- 仓库：https://github.com/jiangnan1314/jinsb-floatwindow

## 四、安装与更新

1. jinsb → 源管理 → 添加/使用上述直链或网页源。
2. 刷新源 → 找到 **小窗 Pro**（3.0.0）→ 安装。
3. 重新 Inject（常驻模式）。若之前装过旧版，先更新再 Inject；建议同时关闭 jinsb 内置 MilkyWay，避免两套手势并存。

## 五、验证结果（本地模拟，53 项断言全过）

`build/mock_v3.js` 覆盖：启动与宿主窗口、长按卡片开窗与 HyperOS 装饰、五类命中视图与 caption hit rect、命中差集优先级与点穿透、TOP 拖动/顶栏菜单/全屏预览/甩边收纳、PINNED 气泡单击与内拖恢复、BOTTOM 上推缩 MINI/上甩关闭/下拉全屏、MINI 单击/双击/上甩关闭、LEFT/RIGHT 弧线缩放与 3 秒自动隐藏/重触显示、菜单操作、CADisplayLink 120Hz、总开关、`Motion.spring / friction`、多窗并存与多 MINI 避让。

## 六、真机需要留意的点

1. 3.0.0 按 HyperOS 原版允许 `NORMAL` 态应用画面交互；顶栏/底部/左右下角命中区位于画面边缘，若个别应用底部中间有高频按钮，可适度调小 `FW_AF_PAD_MAX` 或关闭对应手势偏好。
2. 顶部白条快速甩向屏幕边缘才会收纳为气泡，慢速拖到边缘只是停靠；收纳开关为偏好项 `edgePin`。
3. 下角弧线默认锁定比例（`aspectLock`），关闭后可按 AOSPFreeForm 的 `resize()` 各自调整宽高。
4. 若取不到真实应用图标，贴边气泡/迷你窗会回退为应用名首字圆角方块。
5. 排查请看 jinsb 日志中 `[小窗]` 开头的行；若提示「找不到场景」，等应用启动后再试；画面异常可关闭「用 SpringBoard 场景视图」改用图层容器。

## 七、历史版本

2.0 ~ 2.9.1 为早期自研独立引擎（白条、角把手、四角悬挂、贴边图标等），其交互已被 3.0.0 按 AOSPFreeForm HyperOS 原版推翻取代；`build/mock_v2.js` 与 `tweak_v291_backup.js` 仅作回归备份。
