// ============================================================================
//  小窗 Pro 2.9.1 · 独立浮动窗口引擎（不依赖 jinsb 内置 MilkyWay）
//  运行在 jinsb 的常驻脚本运行时里（SpringBoard 进程）。
//  窗口、外观、手势、场景托管全部由本脚本实现，不引用任何 MW* 类。
// ============================================================================
const FW_VERSION = "2.9.1";
const FW_MIN_W = 140;                // 窗口最小宽度
const FW_PILL_TOP_R = 0.14;          // 顶部小白条可见宽度占窗口宽的比例（参考样式）
const FW_PILL_BOT_R = 0.22;          // 底部小白条可见宽度比例（比顶部略长）
const FW_PILL_TOP_MIN = 18;          // 顶部小白条最小/最大宽度
const FW_PILL_TOP_MAX = 36;
const FW_PILL_BOT_MIN = 26;          // 底部小白条最小/最大宽度
const FW_PILL_BOT_MAX = 46;
const FW_PILL_H = 4;                 // 小白条厚度
const FW_BAR_HIT_R = 6;              // 上下小白条触摸范围：以可见抓手中心为基准，四周 6px（12x12）
const FW_BAR_TOUCH_W = FW_BAR_HIT_R * 2;
const FW_BAR_TOUCH_H = FW_BAR_HIT_R * 2;
const FW_BAR_INSET = 8;              // 上下小白条距小窗边缘 8px
const FW_BAR_TRAVEL = 4;             // 滑动时小白条最多位移 4px（3-5px 之间，不跟着手指跑）
const FW_SWIPE_CLOSE = 7;            // 上推关闭阈值（更灵敏）
const FW_SWIPE_FULL = 7;             // 预留
const FW_SWIPE_VEL = 140;            // 轻甩速度阈值
const FW_CORNER_DOCK = 56;           // 窗口贴近屏幕四角的判定距离（角落上下推关闭 / 拖到四角缩小悬挂）
const FW_HANG_SCALE = 0.62;          // 拖到四角时按当前显示大小缩小的比例
const FW_HANG_EDGE = 12;             // 悬挂窗口距屏幕角落的边距（10-14px，只在贴近屏幕边缘的两侧留边）
const FW_GRIP_TOUCH = 44;            // 下角弧形白条触摸区边长
const FW_GRIP_GAIN = 1.8;            // 下角拖动放大系数（手指移动一点就能明显缩放）
const FW_GRIP_GAP = 6;               // 下角弧形白条距圆角边缘的间隙
const FW_GRIP_STROKE = 4;            // 下角弧形白条粗细
const FW_GRIP_SPAN = 70;             // 下角弧形白条跨度（度，短短地贴住圆角）
const FW_GRIP_AUTOHIDE = 3;          // 不触摸时下角弧形白条自动隐藏的秒数
const FW_EDGE_SNAP = 12;             // 拖到距左右边缘多少时磁吸
const FW_MINI_SIZE = 58;             // 贴边小图标尺寸
const FW_MINI_VISIBLE = 0.5;         // 贴边时只露出图标的多少（一半藏在屏幕外）
const FW_STAGE_PAD = 0;              // 应用画面铺满整窗，上下不再垫色块，白条直接浮在应用画面上
const FW_WIN_ASPECT = 2.1;           // 取不到自然 scene 尺寸时的回退竖屏比例
const FW_WIN_ASPECT_LAND = 2.0;      // 横屏回退比例
const FW_SHORTCUT_TYPE = "com.johnherry.floatwindow.open";
const FW_MW_SHORTCUT_TYPE = "com.milkyway.reborn.openwindow";

// ---------------- 自有外观（不是 MilkyWay 主题） ----------------
const FW_STYLES = {
  midnight: { surface: [17, 19, 26, 0.97], stage: [0, 0, 0, 1], border: [255, 255, 255, 0.14] },
  frost: { surface: [247, 249, 253, 0.97], stage: [255, 255, 255, 1], border: [0, 0, 0, 0.10] },
  graphite: { surface: [42, 45, 52, 0.98], stage: [0, 0, 0, 1], border: [255, 255, 255, 0.16] },
  ocean: { surface: [9, 30, 52, 0.97], stage: [0, 0, 0, 1], border: [130, 195, 255, 0.22] },
  rose: { surface: [42, 20, 32, 0.97], stage: [0, 0, 0, 1], border: [255, 160, 195, 0.20] },
};
const FW_STYLE_KEYS = ["midnight", "frost", "graphite", "ocean", "rose"];
const FW_PILL_COLOR = [163, 163, 159, 0.96];   // 上下小白条：iOS 抓手式灰色
const FW_GRIP_COLOR = [255, 255, 255, 0.97];   // 下角弧形把手：白色

// ---------------- 小工具 ----------------
function fwlog(...a) { try { log("[小窗]", ...a); } catch (e) {} }
function fwClamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function fwTry(fn, dflt) { try { const v = fn(); return v === undefined || v === null ? dflt : v; } catch (e) { return dflt; } }
function fwCan(o, sel) { if (!o) return false; try { if (typeof o.call !== "function") return false; return !!o.call("respondsToSelector:", sel); } catch (e) { return false; } }
function fwSame(a, b) { if (a === b) return true; if (a == null || b == null) return false; try { return !!a.call("isEqual:", b); } catch (e) { return false; } }
function fwK(name) { try { return cls(name); } catch (e) { return null; } }
function fwIter(x) {
  if (!x) return [];
  try {
    if (Array.isArray(x)) return x;
    if (typeof x === "object" && typeof x.call === "function") {
      for (const sel of ["allObjects", "allValues"]) { const a = fwTry(() => x.call(sel), null); if (Array.isArray(a)) return a; }
      if (Array.isArray(x)) return x;
    }
    if (typeof x === "object") { const ks = Object.keys(x); if (ks.length) return ks.map(k => x[k]); }
  } catch (e) {}
  return [];
}
function fwPref(k, d) { try { const v = pref(k); return (v === null || v === undefined || v === "") ? d : v; } catch (e) { return d; } }
function fwEnabled() { return fwActive && !!fwPref("enabled", true); }
function fwRadius() { return fwClamp(Math.round(Number(fwPref("cornerRadius", 20)) || 20), 6, 40); }
function fwStyleName() {
  const raw = String(fwPref("style", "midnight")).trim().toLowerCase();
  for (const k of FW_STYLE_KEYS) if (raw === k || raw.indexOf(k) === 0) return k;
  return "midnight";
}
function fwStyle() { return FW_STYLES[fwStyleName()] || FW_STYLES.midnight; }
function fwColor(c) {
  try { return fwK("UIColor").call("colorWithRed:green:blue:alpha:", c[0] / 255, c[1] / 255, c[2] / 255, c[3] == null ? 1 : c[3]); } catch (e) { return null; }
}

// ---------------- 轻量帧动画 ----------------
// jinsb 脚本不能把 JS 函数当 block 传给 UIView 动画，这里用 CADisplayLink / 定时器逐帧插值。
// 优先 CADisplayLink（主线程垂直同步、按机型最高刷新率 60/120Hz），引擎不可用时回退 every 定时器。
const FW_ANIM_STEP = 0.016;          // 回退定时器每帧推进的秒数（约 60fps）
let fwAnims = [];
let fwAnimStop = null;
let fwDLink = null;                  // CADisplayLink（存在时优先使用）
let fwLastTs = 0;                    // 上一帧时间戳（计算真实帧间隔）
function fwEase(t, kind) {
  if (kind === 1) return t * t;                        // 缓入
  if (kind === 2) return 1 - Math.pow(1 - t, 3);      // 缓出
  if (kind === 3) return 1 - Math.pow(1 - t, 4);      // 惯性缓出
  if (kind === 4) {                                    // 轻微回弹（约 3.7%）
    const u = t - 1;
    return 1 + 2 * u * u * u + u * u;
  }
  if (kind === 5) {                                    // 阻尼弹簧
    const e = Math.exp(-7 * t);
    return 1 - e * Math.cos(9 * t);
  }
  return t;
}
function fwAnimApply(st, kind, f) {
  if (!st) return;
  if (kind === "win") {
    if (!st.win) return;
    fwTry(() => st.win.call("setFrame:", [f[0], f[1], f[2], f[3]]));
    fwLayoutWin(st);
  } else if (kind === "mini") {
    if (st.miniView) fwTry(() => st.miniView.call("setFrame:", [f[0], f[1], f[2], f[3]]));
    if (st.miniLabel) fwTry(() => st.miniLabel.call("setFrame:", [0, 0, f[2], f[3]]));
    if (st.miniIcon) fwTry(() => st.miniIcon.call("setFrame:", [0, 0, f[2], f[3]]));
  } else if (kind === "bar") {
    if (st.bottomBar) fwTry(() => st.bottomBar.call("setFrame:", [f[0], f[1], f[2], f[3]]));
  } else if (kind === "grip") {
    const a = fwClamp(f[0], 0, 1);
    if (st.gripL) fwTry(() => st.gripL.call("setAlpha:", a));
    if (st.gripR) fwTry(() => st.gripR.call("setAlpha:", a));
  } else if (kind === "fade") {
    if (st.surface) fwTry(() => st.surface.call("setAlpha:", fwClamp(f[0], 0, 1)));
  } else if (kind === "pill") {
    if (st.bottomPill) fwTry(() => st.bottomPill.call("setTransform:", [f[0], 0, 0, 1, 0, 0]));
  } else if (kind === "shrink") {
    // 关闭动画：整窗由外向里缩小（中心不动），配合 fade 淡出
    const s = Math.max(0.001, fwClamp(f[0], 0, 1));
    if (st.win) fwTry(() => st.win.call("setTransform:", [s, 0, 0, s, 0, 0]));
  }
}
function fwAnimCurrent(st, kind) {
  if (kind === "mini" && st && st.miniView) return fwTry(() => st.miniView.call("frame"), [0, 0, FW_MINI_SIZE, FW_MINI_SIZE]);
  if (kind === "bar" && st && st.bottomBar) return fwTry(() => st.bottomBar.call("frame"), [0, 0, FW_BAR_TOUCH_W, FW_BAR_TOUCH_H]);
  if (kind === "grip" && st && st.gripL) return [Number(fwTry(() => st.gripL.call("alpha"), 1)) || 0, 0, 0, 0];
  if (kind === "fade" && st && st.surface) return [Number(fwTry(() => st.surface.call("alpha"), 1)) || 0, 0, 0, 0];
  if (kind === "pill" && st && st.bottomPill) {
    const t = fwTry(() => st.bottomPill.call("transform"), null);
    return [t && t.length ? (Number(t[0]) || 1) : 1, 0, 0, 0];
  }
  if (kind === "shrink" && st && st.win) {
    const t = fwTry(() => st.win.call("transform"), null);
    return [t && t.length ? (Number(t[0]) || 1) : 1, 0, 0, 0];
  }
  return fwTry(() => st && st.win ? st.win.call("frame") : null, [0, 0, 0, 0]);
}
function fwAnimTick(dt) {
  const step = Number(dt) > 0 ? Number(dt) : FW_ANIM_STEP;
  const list = fwAnims.slice();
  for (const a of list) {
    if (fwAnims.indexOf(a) < 0) continue;
    a.elapsed = (a.elapsed || 0) + step;
    let p = a.dur <= 0 ? 1 : a.elapsed / a.dur;
    if (p > 1) p = 1;
    const q = p >= 1 ? 1 : fwEase(p, a.ease);
    const f = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) f[i] = a.from[i] + (a.to[i] - a.from[i]) * q;
    fwAnimApply(a.st, a.kind, f);
    if (p >= 1) {
      fwAnims.splice(fwAnims.indexOf(a), 1);
      if (a.onDone) fwTry(() => a.onDone());
    }
  }
  if (!fwAnims.length) {
    if (fwAnimStop) { const stop = fwAnimStop; fwAnimStop = null; try { stop(); } catch (e) {} }
    if (fwDLink) { fwTry(() => fwDLink.call("setPaused:", true)); fwLastTs = 0; }
  }
}
// CADisplayLink 帧回调：按真实时间戳推进（机型最高刷新率下动画满帧、不生硬）
function fwDisplayTick(link) {
  const ts = fwTry(() => Number(link.call("timestamp")), 0) || 0;
  let dt = fwLastTs > 0 && ts > fwLastTs ? ts - fwLastTs : FW_ANIM_STEP;
  fwLastTs = ts;
  if (dt > 0.05) dt = 0.05;           // 偶尔掉帧时限制单帧推进，避免跳变
  if (dt < 0.002) dt = FW_ANIM_STEP;
  fwAnimTick(dt);
}
function fwAnimStart() {
  try {
    const dlk = fwK("CADisplayLink");
    if (dlk && fwTarget && !fwDLink && fwCan(dlk, "displayLinkWithTarget:selector:")) {
      const rl = fwTry(() => fwK("NSRunLoop").call("mainRunLoop"), null);
      if (rl) {
        const link = fwTry(() => dlk.call("displayLinkWithTarget:selector:", fwTarget, "fwDisplayTick:"), null);
        if (link) {
          let maxFps = 0;
          try { maxFps = fwTry(() => Number(fwK("UIScreen").call("mainScreen").call("maximumFramesPerSecond")), 0) || 0; } catch (e) {}
          if (maxFps >= 30) {
            if (fwCan(link, "setPreferredFrameRateRange:")) fwTry(() => link.call("setPreferredFrameRateRange:", [maxFps, maxFps, maxFps]));
            else if (fwCan(link, "setPreferredFramesPerSecond:")) fwTry(() => link.call("setPreferredFramesPerSecond:", maxFps));
          }
          fwTry(() => link.call("addToRunLoop:forMode:", rl, "NSRunLoopCommonModes"));
          fwDLink = link;
          fwLastTs = 0;
          fwlog("动画驱动: CADisplayLink " + (maxFps ? maxFps + "fps" : "垂直同步"));
        }
      }
    }
  } catch (e) { fwDLink = null; }
  if (fwDLink) { fwTry(() => fwDLink.call("setPaused:", false)); return; }
  if (!fwAnimStop) fwAnimStop = every(FW_ANIM_STEP, () => fwAnimTick(FW_ANIM_STEP));
}
function fwAnimTo(st, kind, to, dur, ease, onDone) {
  if (!st || !to) return;
  const from = fwAnimCurrent(st, kind);
  fwAnims = fwAnims.filter(a => !(a.st === st && a.kind === kind));
  fwAnims.push({ st, kind, from: [from[0], from[1], from[2], from[3]], to: [to[0], to[1], to[2], to[3]], elapsed: 0, dur: Number(dur) || 0.2, ease: ease || 2, onDone: onDone || null });
  fwAnimStart();
}
function fwAnimCancel(st, kind) {
  fwAnims = fwAnims.filter(a => a.st !== st || (kind && a.kind !== kind));
}

// ---------------- 全局状态 ----------------
let fwActive = false;        // 包开关状态
let fwBooted = false;
let fwHooksOn = false;
let fwHost = null;           // 宿主 UIWindow（FWWindow）
let fwRoot = null;           // 全屏根视图（FWRootView，负责点穿透）
let fwTarget = null;         // 手势目标（FWTarget）
let fwDelegate = null;       // 长按手势代理（FWPressDelegate）
let fwWins = [];             // 已开窗口状态（数组尾部 = 最上层）
let fwKeepBids = [];         // 需要保持前台的应用
let fwKeepSids = [];         // 需要保持前台的场景标识
let fwOpenAt = 0;            // 上一次开窗时间（防重复触发）

// ============================================================================
//  一、系统交互：场景、应用、前台保持、保活
// ============================================================================
function fwApp(bid) {
  if (!bid) return null;
  try {
    const c = fwK("SBApplicationController");
    if (!c) return null;
    const ctrl = fwTry(() => (fwCan(c, "sharedInstance") ? c.call("sharedInstance") : null), null);
    if (!ctrl) return null;
    if (fwCan(ctrl, "applicationWithBundleIdentifier:")) return fwTry(() => ctrl.call("applicationWithBundleIdentifier:", bid), null);
  } catch (e) {}
  return null;
}
function fwSceneManager() {
  try {
    const wsK = fwK("SBMainWorkspace");
    if (wsK && fwCan(wsK, "sharedInstance")) {
      const ws = wsK.call("sharedInstance");
      if (ws && fwCan(ws, "sceneManager")) { const m = ws.call("sceneManager"); if (m) return m; }
    }
  } catch (e) {}
  try {
    const fb = fwK("FBSceneManager");
    if (fb && fwCan(fb, "sharedInstance")) { const m = fb.call("sharedInstance"); if (m) return m; }
  } catch (e) {}
  return null;
}
function fwSceneFromHandle(h) {
  if (!h) return null;
  try { if (fwCan(h, "scene")) { const s = h.call("scene"); if (s && fwCan(s, "layerManager")) return s; } } catch (e) {}
  return null;
}
function fwFindSceneInDict(d, id) {
  if (!d || !id) return null;
  try {
    if (typeof d.call === "function" && fwCan(d, "objectForKey:")) {
      const v = d.call("objectForKey:", id); if (v) { const s = fwSceneFromHandle(v) || (fwCan(v, "layerManager") ? v : null); if (s) return s; }
    }
    if (typeof d === "object") {
      const keys = Object.keys(d);
      for (const k of keys) {
        if (String(k).indexOf(id) >= 0) { const v = d[k]; if (v) { const s = fwSceneFromHandle(v) || (fwCan(v, "layerManager") ? v : null); if (s) return s; } }
      }
      for (const k of keys) { const s = fwSceneFromHandle(d[k]); if (s) return s; }
    }
    if (typeof d.call === "function" && fwCan(d, "allKeys")) {
      for (const k of fwIter(d.call("allKeys"))) {
        if (String(k).indexOf(id) >= 0) { const v = d.call("objectForKey:", k); const s = fwSceneFromHandle(v) || (v && fwCan(v, "layerManager") ? v : null); if (s) return s; }
      }
    }
  } catch (e) {}
  return null;
}
function fwSceneID(scene) { return String(fwTry(() => scene.call("identifier"), "") || ""); }
function fwFindScene(id) {
  if (!id) return null;
  const mgr = fwSceneManager();
  if (!mgr) return null;
  const strategies = [
    () => { for (const sel of ["sceneWithIdentifier:", "sceneForIdentifier:", "existingSceneWithIdentifier:"]) if (fwCan(mgr, sel)) { const s = mgr.call(sel, id); if (s && fwCan(s, "layerManager")) return s; } return null; },
    () => { for (const k of ["_scenesByID", "_scenes"]) { const s = fwFindSceneInDict(fwTry(() => mgr.call("valueForKey:", k), null), id); if (s) return s; } return null; },
    () => { const ws = fwTry(() => mgr.call("valueForKey:", "_workspace"), null); if (ws) for (const k of ["_allScenesByID", "_scenesByIdentifier", "_scenesByID"]) { const s = fwFindSceneInDict(fwTry(() => ws.call("valueForKey:", k), null), id); if (s) return s; } return null; },
    () => {
      for (const k of ["_persistentMapSceneIdentityToSceneHandle", "_transientMapSceneIdentityToSceneHandle"]) {
        for (const h of fwIter(fwTry(() => mgr.call("valueForKey:", k), null))) {
          const sid = fwTry(() => h.call("sceneIdentifier"), null);
          if (sid && String(sid).indexOf(id) >= 0) { const s = fwSceneFromHandle(h); if (s) return s; }
        }
      }
      return null;
    },
    () => { if (fwCan(mgr, "allScenes")) { for (const s of fwIter(mgr.call("allScenes"))) { const sid = fwSceneID(s); if (sid && sid.indexOf(id) >= 0) return s; } } return null; },
    () => {
      const sc = fwK("SBSceneManager"), ip = fwK("SBSceneIdentityProvider");
      if (sc && ip && fwCan(sc, "existingSceneHandleForSceneIdentity:") && fwCan(ip, "identityForIdentifier:")) {
        const ident = ip.call("identityForIdentifier:", id);
        if (ident) { const s = fwSceneFromHandle(sc.call("existingSceneHandleForSceneIdentity:", ident)); if (s) return s; }
      }
      return null;
    },
  ];
  for (const run of strategies) { const s = fwTry(run, null); if (s && fwCan(s, "layerManager")) return s; }
  return null;
}
function fwKeepBidAdd(b) { if (b && fwKeepBids.indexOf(b) < 0) fwKeepBids.push(b); }
function fwKeepBidDel(b) { const i = fwKeepBids.indexOf(b); if (i >= 0) fwKeepBids.splice(i, 1); }
function fwKeepSidAdd(s) { if (s && fwKeepSids.indexOf(s) < 0) fwKeepSids.push(s); }
function fwKeepSidDel(s) { const i = fwKeepSids.indexOf(s); if (i >= 0) fwKeepSids.splice(i, 1); }
function fwShouldKeep(id) {
  if (!id) return false;
  const s = String(id);
  for (const b of fwKeepBids) if (b && s.indexOf(b) >= 0) return true;
  for (const x of fwKeepSids) if (x && s === x) return true;
  return false;
}
function fwSetSceneForeground(scene, fg) {
  if (!scene) return false;
  try {
    const settings = fwTry(() => scene.call("settings"), null) || fwTry(() => scene.call("mutableSettings"), null);
    if (!settings) return false;
    const m = fwTry(() => settings.call("mutableCopy"), null) || settings;
    if (!fwCan(m, "setForeground:")) return false;
    m.call("setForeground:", !!fg);
    if (fwCan(scene, "updateSettings:withTransitionContext:")) { scene.call("updateSettings:withTransitionContext:", m, null); return true; }
    if (fwCan(scene, "updateSettings:withTransitionContext:completion:")) { scene.call("updateSettings:withTransitionContext:completion:", m, null, null); return true; }
  } catch (e) { fwlog("setForeground 失败", String(e)); }
  return false;
}
function fwSettingsIdentifier(obj) {
  if (!obj) return "";
  const v = fwTry(() => obj.call("valueForKey:", "_identifier"), null);
  if (v && typeof v === "string") return v;
  for (const sel of ["identifier", "sceneIdentifier", "bundleIdentifier"]) if (fwCan(obj, sel)) { const x = fwTry(() => obj.call(sel), null); if (x && typeof x === "string") return x; }
  return "";
}
function fwAssert(bid) {
  try {
    const app = fwApp(bid); if (!app) return null;
    let pid = fwCan(app, "pid") ? Number(fwTry(() => app.call("pid"), 0)) || 0 : 0;
    if (!pid && fwCan(app, "processState")) { const ps = fwTry(() => app.call("processState"), null); if (ps && fwCan(ps, "pid")) pid = Number(fwTry(() => ps.call("pid"), 0)) || 0; }
    if (!(pid > 0)) return null;
    const tK = fwK("RBSTarget"), aK = fwK("RBSLegacyAttribute"), asK = fwK("RBSAssertion");
    if (!tK || !aK || !asK) return null;
    const target = fwTry(() => tK.call("targetWithPid:", pid), null);
    const attr = fwTry(() => aK.call("attributeWithReason:flags:", 7, 43), null);
    if (!target || !attr) return null;
    const assertion = fwTry(() => asK.call("alloc").call("initWithExplanation:target:attributes:", "FloatWindow keeps the app alive", target, [attr]), null);
    if (!assertion) return null;
    let ok = false; try { ok = !!assertion.call("acquireWithError:", null); } catch (e) { ok = false; }
    fwlog("保活断言", bid, "pid=" + pid, ok ? "成功" : "失败");
    return ok ? assertion : null;
  } catch (e) { fwlog("RBS 跳过:", String(e)); return null; }
}

// ============================================================================
//  二、宿主窗口与穿透根视图
// ============================================================================
function fwScreen() {
  try { if (fwRoot) { const b = fwRoot.call("bounds"); if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]]; } } catch (e) {}
  try { if (fwHost) { const b = fwHost.call("bounds"); if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]]; } } catch (e) {}
  const w = device && device.width ? Number(device.width) : 393, h = device && device.height ? Number(device.height) : 852;
  return [w, h];
}
function fwSafeInsets() {
  try {
    const v = fwHost || fwRoot;
    if (v) {
      const e = v.call("safeAreaInsets");
      if (e && e.length >= 4 && (e[0] > 0 || e[2] > 0)) return [Number(e[0]) || 0, Number(e[1]) || 0, Number(e[2]) || 0, Number(e[3]) || 0];
    }
  } catch (e) {}
  return [44, 0, 20, 0];
}
function fwIsWinScene(o) {
  if (!o) return false;
  const r = fwTry(() => o.call("isKindOfClass:", "UIWindowScene"), null);
  return r === null || r === undefined || !!r;
}
function fwActiveWindowScene() {
  try {
    const appK = fwK("UIApplication");
    const app = appK ? appK.call("sharedApplication") : null;
    if (app && fwCan(app, "windowSceneManager")) {
      const m = app.call("windowSceneManager");
      if (m) for (const sel of ["activeDisplayWindowScene", "embeddedDisplayWindowScene"]) {
        if (fwCan(m, sel)) { const s = fwTry(() => m.call(sel), null); if (s && fwIsWinScene(s)) return s; }
      }
    }
    if (app && fwCan(app, "connectedScenes")) {
      let first = null;
      for (const s of fwIter(app.call("connectedScenes"))) {
        if (!fwIsWinScene(s)) continue;
        if (!first) first = s;
        const st = Number(fwTry(() => s.call("activationState"), -1));
        if (st === 0) return s;                       // UISceneActivationStateForegroundActive
      }
      if (first) return first;
    }
  } catch (e) {}
  return null;
}
function fwEnsureHost() {
  if (fwHost && fwRoot) return true;
  try {
    const wcls = fwK("FWWindow"), rcls = fwK("FWRootView");
    if (!wcls || !rcls) { fwlog("缺少自建窗口类，脚本未就绪"); return false; }
    const win = wcls.call("alloc");
    let w = null;
    const ws = fwActiveWindowScene();
    if (ws && fwCan(win, "initWithWindowScene:")) w = fwTry(() => win.call("initWithWindowScene:", ws), null);
    if (!w) { const sc = fwScreen(); w = fwTry(() => win.call("initWithFrame:", [0, 0, sc[0], sc[1]]), null); }
    if (!w) { fwlog("宿主窗口创建失败"); return false; }
    fwHost = w;
    fwTry(() => w.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
    fwTry(() => w.call("setWindowLevel:", 950));
    fwTry(() => w.call("setHidden:", false));
    fwTry(() => w.call("setUserInteractionEnabled:", true));
    const b = fwTry(() => w.call("bounds"), [0, 0, fwScreen()[0], fwScreen()[1]]) || [0, 0, fwScreen()[0], fwScreen()[1]];
    const root = rcls.call("alloc").call("initWithFrame:", [0, 0, b[2], b[3]]);
    if (!root) { fwlog("根视图创建失败"); return false; }
    fwTry(() => root.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
    fwTry(() => w.call("addSubview:", root));
    fwRoot = root;
    fwlog("宿主窗口就绪", Math.round(b[2]) + "x" + Math.round(b[3]));
    return true;
  } catch (e) { fwlog("宿主窗口异常", String(e)); return false; }
}
function fwRootHit(point, ev) {
  try {
    const x = Number(point[0]), y = Number(point[1]);
    if (!isFinite(x) || !isFinite(y)) return null;
    // 角落悬挂小窗禁止窗口内任何触摸：只把整窗交给点击手势，点了就放大成可操作的小窗
    for (let i = fwWins.length - 1; i >= 0; i--) {
      const st = fwWins[i];
      if (!st || !st.hungCorner || st.mini || !st.win || st._closing) continue;
      const f = fwTry(() => st.win.call("frame"), null); if (!f) continue;
      if (x >= f[0] && x <= f[0] + f[2] && y >= f[1] && y <= f[1] + f[3]) return st.win;
    }
    // 上下小白条优先命中：以可见抓手中心四周 FW_BAR_HIT_R(6px) 为准，
    // 避免被下角弧形把手或应用画面抢占触摸（修复 2.8 白条无响应的问题）
    for (let i = fwWins.length - 1; i >= 0; i--) {
      const st = fwWins[i];
      if (st.mini || st.hungCorner || !st.win || st._closing) continue;
      const f = fwTry(() => st.win.call("frame"), null); if (!f) continue;
      const cx = f[0] + f[2] / 2;
      const cyTop = f[1] + FW_BAR_INSET + FW_PILL_H / 2;
      const cyBot = f[1] + f[3] - FW_BAR_INSET - FW_PILL_H / 2;
      if (Math.abs(x - cx) <= FW_BAR_HIT_R && Math.abs(y - cyTop) <= FW_BAR_HIT_R && st.topBar) return st.topBar;
      if (Math.abs(x - cx) <= FW_BAR_HIT_R && Math.abs(y - cyBot) <= FW_BAR_HIT_R && st.bottomBar) return st.bottomBar;
    }
    for (let i = fwWins.length - 1; i >= 0; i--) {
      const st = fwWins[i];
      if (st.mini && st.miniView) {
        const mf = fwTry(() => st.miniView.call("frame"), null);
        if (mf && x >= mf[0] && x <= mf[0] + mf[2] && y >= mf[1] && y <= mf[1] + mf[3]) {
          const mh = fwTry(() => st.miniView.call("hitTest:withEvent:", [x - mf[0], y - mf[1]], ev), null);
          if (mh) return mh;
        }
        continue;
      }
      const w = st.win; if (!w) continue;
      const f = fwTry(() => w.call("frame"), null); if (!f) continue;
      const inside = x >= f[0] && x <= f[0] + f[2] && y >= f[1] && y <= f[1] + f[3];
      if (inside) {
        const hit = fwTry(() => w.call("hitTest:withEvent:", [x - f[0], y - f[1]], ev), null);
        if (hit) return hit;
      }
      // 下角弧形白条贴在圆角外侧：窗口矩形之外的弧段也要能抓住（弧线图层可见时才需要）
      const gv = st.gripL && st.gripR && !st.maxed && !st.hidden && !st.hungCorner && !(st.gripLShape ? fwTry(() => st.gripLShape.call("isHidden"), true) : fwTry(() => st.gripL.call("isHidden"), true));
      if (gv) {
        const out = FW_GRIP_GAP + FW_GRIP_STROKE + 2;
        const gt = FW_GRIP_TOUCH, yb = f[1] + f[3];
        if (x >= f[0] - out && x <= f[0] + gt && y >= yb - gt && y <= yb + out) return st.gripL;
        if (x >= f[0] + f[2] - gt && x <= f[0] + f[2] + out && y >= yb - gt && y <= yb + out) return st.gripR;
      }
    }
  } catch (e) {}
  return null;
}

// ============================================================================
//  三、自建类（窗口 / 根视图 / 手势目标 / 手势代理）
// ============================================================================
function fwBuildClasses() {
  const tcls = fwTry(() => newClass("FWTarget", "NSObject", {
    "fwOpenFromCard:": ["v@:@", (self, orig, g) => { fwTry(() => fwOpenFromGesture(g)); }],
    "fwTopPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwOnTopPan(g)); }],
    "fwBottomPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwOnBottomPan(g)); }],
    "fwTopDoubleTap:": ["v@:@", (self, orig, g) => { fwTry(() => { const st = fwWinByView(fwTry(() => g.call("view"), null), "topBar"); if (st && !st.hungCorner) fwToggleMax(st); }); }],
    "fwGripPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwOnGripPan(g)); }],
    "fwDisplayTick:": ["v@:@", (self, orig, link) => { fwTry(() => fwDisplayTick(link)); }],
    "fwMiniTap:": ["v@:@", (self, orig, g) => { fwTry(() => { const st = fwWinByView(fwTry(() => g.call("view"), null), "miniView"); if (st) fwMiniRestore(st); }); }],
    "fwMiniPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwOnMiniPan(g)); }],
    "fwHangTap:": ["v@:@", (self, orig, g) => { fwTry(() => { const st = fwWinByView(fwTry(() => g.call("view"), null), "win"); if (st && st.hungCorner) fwUnhang(st); }); }],
  }), null);
  if (!tcls) { fwlog("FWTarget 类创建失败"); return false; }
  fwTarget = fwTry(() => tcls.call("alloc").call("init"), null);
  const dcls = fwTry(() => newClass("FWPressDelegate", "NSObject", {
    "gestureRecognizer:shouldRecognizeSimultaneouslyWithGestureRecognizer:": ["B@:@@", (self, orig) => true],
    "gestureRecognizerShouldBegin:": ["B@:@", (self, orig) => true],
  }), null);
  if (dcls) fwDelegate = fwTry(() => dcls.call("alloc").call("init"), null);
  const wcls = fwTry(() => newClass("FWWindow", "UIWindow", {
    "hitTest:withEvent:": ["@@:{CGPoint=dd}@", (self, orig, point, ev) => {
      try {
        if (!fwRoot || fwTry(() => self.call("isHidden"), false)) return null;
        const r = fwRoot.call("hitTest:withEvent:", point, ev);
        return r || null;
      } catch (e) { return null; }
    }],
  }), null);
  if (!wcls) { fwlog("FWWindow 类创建失败"); return false; }
  const rcls = fwTry(() => newClass("FWRootView", "UIView", {
    "hitTest:withEvent:": ["@@:{CGPoint=dd}@", (self, orig, point, ev) => fwRootHit(point, ev)],
  }), null);
  if (!rcls) { fwlog("FWRootView 类创建失败"); return false; }
  return !!(fwTarget && fwDelegate);
}

// ============================================================================
//  四、窗口外观（自有样式）
// ============================================================================
function fwNewView(frame, clsName) {
  const k = fwK(clsName || "UIView"); if (!k) return null;
  return fwTry(() => k.call("alloc").call("initWithFrame:", frame), null);
}
function fwNewLabel(frame, text, size, weight, color, align) {
  const l = fwNewView(frame, "UILabel"); if (!l) return null;
  fwTry(() => l.call("setText:", text));
  fwTry(() => l.call("setTextColor:", color));
  fwTry(() => l.call("setFont:", fwK("UIFont").call("systemFontOfSize:weight:", size, weight == null ? 0.3 : weight)));
  fwTry(() => l.call("setTextAlignment:", align || 0));
  fwTry(() => l.call("setLineBreakMode:", 4));
  fwTry(() => l.call("setUserInteractionEnabled:", false));
  return l;
}
function fwAddPan(view, action) {
  const k = fwK("UIPanGestureRecognizer"); if (!k || !fwTarget) return null;
  const g = fwTry(() => k.call("alloc").call("initWithTarget:action:", fwTarget, action), null);
  if (!g) return null;
  fwTry(() => g.call("setMaximumNumberOfTouches:", 1));
  fwTry(() => g.call("setCancelsTouchesInView:", true));
  fwTry(() => view.call("addGestureRecognizer:", g));
  return g;
}
function fwAddTap(view, action, taps) {
  const k = fwK("UITapGestureRecognizer"); if (!k || !fwTarget) return null;
  const g = fwTry(() => k.call("alloc").call("initWithTarget:action:", fwTarget, action), null);
  if (!g) return null;
  if (taps && taps > 1) fwTry(() => g.call("setNumberOfTapsRequired:", taps));
  fwTry(() => view.call("addGestureRecognizer:", g));
  return g;
}
function fwMakeArcLayer() {
  const k = fwK("CAShapeLayer"); if (!k) return null;
  let sh = fwTry(() => k.call("alloc").call("init"), null);
  if (!sh) sh = fwTry(() => k.call("layer"), null);
  if (!sh) return null;
  fwTry(() => sh.call("setFillColor:", fwColor([0, 0, 0, 0]).call("CGColor")));
  fwTry(() => sh.call("setStrokeColor:", fwColor(FW_GRIP_COLOR).call("CGColor")));
  fwTry(() => sh.call("setFrame:", [0, 0, FW_GRIP_TOUCH, FW_GRIP_TOUCH]));
  fwTry(() => sh.call("setLineWidth:", FW_GRIP_STROKE));
  fwTry(() => sh.call("setLineCap:", "round"));   // 圆头
  fwTry(() => sh.call("setLineJoin:", "round"));
  fwTry(() => sh.call("setShadowOpacity:", 0.32));
  fwTry(() => sh.call("setShadowRadius:", 3));
  fwTry(() => sh.call("setShadowOffset:", [0, 1]));
  fwTry(() => sh.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
  return sh;
}
// 小白条可见框：宽度按窗口宽的比例（顶部短、底部略长），可见抓手距窗口边缘 8px（与触摸区中心对齐）
function fwPillFrame(W, top) {
  const w = fwClamp(Math.round(W * (top ? FW_PILL_TOP_R : FW_PILL_BOT_R)), top ? FW_PILL_TOP_MIN : FW_PILL_BOT_MIN, top ? FW_PILL_TOP_MAX : FW_PILL_BOT_MAX);
  return [(FW_BAR_TOUCH_W - w) / 2, (FW_BAR_TOUCH_H - FW_PILL_H) / 2, w, FW_PILL_H];
}
// 小白条触摸框：12x12，中心正好落在可见抓手中心（抓手中心距窗口边缘 10px）
function fwBarFrame(W, H, top) {
  const pillY = top ? FW_BAR_INSET : H - FW_BAR_INSET - FW_PILL_H;
  const cy = pillY + FW_PILL_H / 2;
  return [(W - FW_BAR_TOUCH_W) / 2, cy - FW_BAR_TOUCH_H / 2, FW_BAR_TOUCH_W, FW_BAR_TOUCH_H];
}
function fwBuildChrome(st, frame) {
  const W = frame[2], H = frame[3];
  const pad = FW_STAGE_PAD;
  const card = fwNewView(frame);
  if (!card) return null;
  fwTry(() => card.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => card.call("setClipsToBounds:", false));
  fwTry(() => card.call("setUserInteractionEnabled:", true));
  const surface = fwNewView([0, 0, W, H]);
  fwTry(() => surface.call("setClipsToBounds:", true));
  // 舞台上下留出与小白条等高的空间：应用画面不会延伸到白条触摸区下面
  // 应用画面铺满整窗：上下不再垫色块，顶/底露出的就是应用自己的状态栏 / 底部安全区颜色
  const stage = fwNewView([0, pad, W, Math.max(1, H - pad * 2)]);
  fwTry(() => stage.call("setClipsToBounds:", true));
  // 小窗状态下软件内禁止触摸：只有白条/角落把手/贴边图标响应手势
  fwTry(() => stage.call("setUserInteractionEnabled:", false));
  // 上下小白条：透明触摸区 12x12（抓手中心四周 6px），距小窗上下边缘 8px，里面一条灰色圆角抓手
  const topBar = fwNewView(fwBarFrame(W, H, true));
  fwTry(() => topBar.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => topBar.call("setClipsToBounds:", false));
  fwTry(() => topBar.call("setUserInteractionEnabled:", true));
  const topPill = fwNewView(fwPillFrame(W, true));
  fwTry(() => topPill.call("setUserInteractionEnabled:", false));
  const bottomBar = fwNewView(fwBarFrame(W, H, false));
  fwTry(() => bottomBar.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => bottomBar.call("setClipsToBounds:", false));
  fwTry(() => bottomBar.call("setUserInteractionEnabled:", true));
  const bottomPill = fwNewView(fwPillFrame(W, false));
  fwTry(() => bottomPill.call("setUserInteractionEnabled:", false));
  // 左右下角弧形白条：贴着圆角外侧的一小段白色圆弧（CAShapeLayer 描边），按住拖动调整大小
  const gt = FW_GRIP_TOUCH;
  const gripL = fwNewView([0, H - gt, gt, gt]);
  fwTry(() => gripL.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => gripL.call("setClipsToBounds:", false));
  const gripR = fwNewView([W - gt, H - gt, gt, gt]);
  fwTry(() => gripR.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => gripR.call("setClipsToBounds:", false));
  const gripLS = fwMakeArcLayer(), gripRS = fwMakeArcLayer();
  if (gripLS) fwTry(() => gripL.call("layer").call("addSublayer:", gripLS));
  if (gripRS) fwTry(() => gripR.call("layer").call("addSublayer:", gripRS));
  // 手势：顶部白条拖动移动/四角悬挂/贴边缩图标、双击放大还原；底部白条上推关闭；下角白条拖动缩放；
  // 悬挂态整窗点击放大还原
  fwAddPan(topBar, "fwTopPan:");
  fwAddTap(topBar, "fwTopDoubleTap:", 2);
  fwAddPan(bottomBar, "fwBottomPan:");
  fwAddPan(gripL, "fwGripPan:");
  fwAddPan(gripR, "fwGripPan:");
  fwAddTap(card, "fwHangTap:", 1);
  fwTry(() => topBar.call("addSubview:", topPill));
  fwTry(() => bottomBar.call("addSubview:", bottomPill));
  fwTry(() => surface.call("addSubview:", stage));
  fwTry(() => surface.call("addSubview:", topBar));
  fwTry(() => surface.call("addSubview:", bottomBar));
  // 下角弧形白条要画到圆角外面，所以挂在 card 上（surface 会裁剪圆角）
  fwTry(() => card.call("addSubview:", surface));
  fwTry(() => card.call("addSubview:", gripL));
  fwTry(() => card.call("addSubview:", gripR));
  st.win = card; st.surface = surface; st.stage = stage;
  st.topBar = topBar; st.topPill = topPill; st.bottomBar = bottomBar; st.bottomPill = bottomPill;
  st.gripL = gripL; st.gripR = gripR; st.gripLShape = gripLS; st.gripRShape = gripRS;
  return card;
}
// 取打开应用的真实图标（多策略，失败时回退应用名首字）
let fwIconCache = {};
function fwIconImage(bid) {
  if (!bid) return null;
  if (Object.prototype.hasOwnProperty.call(fwIconCache, bid)) return fwIconCache[bid];
  let img = null;
  const S = FW_MINI_SIZE;
  const scale = Number(fwTry(() => fwK("UIScreen").call("mainScreen").call("scale"), 3)) || 3;
  const info = [S, S, Math.max(1, scale), Math.round(S * 0.2237)];   // SBIconImageInfo 结构体
  let foundIcon = null;
  const tryIcon = (icon) => {
    if (!icon || img) return;
    foundIcon = icon;
    if (fwCan(icon, "generateIconImageWithInfo:")) {
      const r = fwTry(() => icon.call("generateIconImageWithInfo:", info), null);
      if (r) img = r;
    }
  };
  try {
    const ck = fwK("SBIconController");
    const ctrl = ck && (fwCan(ck, "sharedInstance") ? fwTry(() => ck.call("sharedInstance"), null) : null);
    const model = ctrl && fwCan(ctrl, "model") ? fwTry(() => ctrl.call("model"), null) : null;
    if (model) {
      for (const sel of ["expectedIconForDisplayIdentifier:", "leafIconForIdentifier:", "applicationIconForBundleIdentifier:", "iconForDisplayIdentifier:"]) {
        if (img) break;
        if (!fwCan(model, sel)) continue;
        tryIcon(fwTry(() => model.call(sel, bid), null));
      }
    }
    if (!img && foundIcon && ctrl && fwCan(ctrl, "iconImageForIcon:")) {
      const r = fwTry(() => ctrl.call("iconImageForIcon:", foundIcon), null);
      if (r) img = r;
    }
  } catch (e) {}
  if (!img) {
    try {
      const app = fwApp(bid);
      const ik = fwK("SBApplicationIcon");
      if (app && ik && fwCan(ik, "alloc")) {
        const icon = fwTry(() => ik.call("alloc").call("initWithApplication:", app), null);
        tryIcon(icon);
      }
    } catch (e) {}
  }
  if (!img) {
    // UIKit 私有接口（部分系统版本可用）
    try {
      const targets = [fwK("UIImage"), fwTry(() => fwK("UIApplication").call("sharedApplication"), null)];
      for (const t of targets) {
        if (img || !t) continue;
        for (const sel of ["_applicationIconImageForBundleIdentifier:format:scale:", "_applicationIconImageForBundleIdentifier:format:"]) {
          if (img) break;
          if (!fwCan(t, sel)) continue;
          const r = sel.indexOf("scale:") > 0
            ? fwTry(() => t.call(sel, bid, 0, scale), null)
            : fwTry(() => t.call(sel, bid, 0), null);
          if (r) img = r;
        }
      }
    } catch (e) {}
  }
  fwIconCache[bid] = img || null;
  return fwIconCache[bid];
}
// 贴边小图标的样式：真实图标（或回退：圆角方块 + 应用名首字）
function fwStyleMini(st) {
  if (!st || !st.miniView) return;
  const c = fwStyle();
  const sh = !!fwPref("shadowOn", true);
  const layer = fwTry(() => st.miniView.call("layer"), null);
  const S = FW_MINI_SIZE;
  if (st.miniIcon) {
    const r = Math.round(S * 0.2237);
    fwTry(() => st.miniView.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
    if (layer) {
      fwTry(() => layer.call("setCornerRadius:", r));
      fwTry(() => layer.call("setBorderWidth:", 0));
      fwTry(() => layer.call("setShadowOpacity:", sh ? 0.38 : 0));
      fwTry(() => layer.call("setShadowRadius:", 10));
      fwTry(() => layer.call("setShadowOffset:", [0, 4]));
      if (sh) fwTry(() => layer.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
      const p = sh ? fwTry(() => fwK("UIBezierPath").call("bezierPathWithRoundedRect:cornerRadius:", [0, 0, S, S], r).call("CGPath"), null) : null;
      fwTry(() => layer.call("setShadowPath:", p));
    }
    if (st.miniLabel) fwTry(() => st.miniLabel.call("setHidden:", true));
    return;
  }
  const r = Math.min(16, fwRadius());
  fwTry(() => st.miniView.call("setBackgroundColor:", fwColor(c.surface)));
  if (layer) {
    fwTry(() => layer.call("setCornerRadius:", r));
    fwTry(() => layer.call("setBorderWidth:", 1));
    const bc = fwColor(c.border);
    if (bc) fwTry(() => layer.call("setBorderColor:", bc.call("CGColor")));
    fwTry(() => layer.call("setShadowOpacity:", sh ? 0.42 : 0));
    fwTry(() => layer.call("setShadowRadius:", 12));
    fwTry(() => layer.call("setShadowOffset:", [0, 5]));
    if (sh) fwTry(() => layer.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
    else fwTry(() => layer.call("setShadowPath:", null));
  }
  const bright = (c.surface[0] + c.surface[1] + c.surface[2]) / 3;
  if (st.miniLabel) fwTry(() => st.miniLabel.call("setTextColor:", fwColor(bright > 140 ? [20, 22, 28, 1] : [255, 255, 255, 1])));
}
function fwEnsureMini(st) {
  if (st.miniView) return st.miniView;
  const S = FW_MINI_SIZE;
  const v = fwNewView([0, 0, S, S]);
  if (!v) return null;
  fwTry(() => v.call("setClipsToBounds:", true));
  fwTry(() => v.call("setUserInteractionEnabled:", true));
  let icon = null, label = null;
  const img = fwIconImage(st.bid);
  if (img) {
    const ik = fwK("UIImageView");
    if (ik) {
      icon = fwTry(() => ik.call("alloc").call("initWithFrame:", [0, 0, S, S]), null);
      if (icon) {
        fwTry(() => icon.call("setImage:", img));
        fwTry(() => icon.call("setContentMode:", 1));
        fwTry(() => icon.call("setUserInteractionEnabled:", false));
        fwTry(() => icon.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
        if (!fwTry(() => { v.call("addSubview:", icon); return true; }, false)) icon = null;
      }
    }
  }
  if (!icon) {
    const txt = (String(st.name || "?").trim().charAt(0) || "?").toUpperCase();
    label = fwNewLabel([0, 0, S, S], txt, 24, 0.5, fwColor([255, 255, 255, 1]), 1);
    if (label) fwTry(() => v.call("addSubview:", label));
  }
  fwAddTap(v, "fwMiniTap:", 1);
  fwAddPan(v, "fwMiniPan:");
  st.miniView = v; st.miniIcon = icon; st.miniLabel = label;
  fwStyleMini(st);
  return v;
}
function fwApplyStyle(st) {
  if (!st || !st.win) return;
  const c = fwStyle();
  const r = st.maxed ? Math.min(fwRadius(), 12) : fwRadius();
  fwTry(() => st.surface.call("setBackgroundColor:", fwColor(c.surface)));
  fwTry(() => st.surface.call("layer").call("setCornerRadius:", r));
  fwTry(() => st.surface.call("layer").call("setBorderWidth:", c.border[3] > 0 ? 1 : 0));
  const bc = fwColor(c.border);
  if (bc) fwTry(() => st.surface.call("layer").call("setBorderColor:", bc.call("CGColor")));
  for (const pill of [st.topPill, st.bottomPill]) {
    if (!pill) continue;
    // 灰色抓手浮在应用画面上，配柔和阴影保证深浅背景都看得清
    fwTry(() => pill.call("setBackgroundColor:", fwColor(FW_PILL_COLOR)));
    fwTry(() => pill.call("layer").call("setCornerRadius:", FW_PILL_H / 2));
    fwTry(() => pill.call("layer").call("setBorderWidth:", 0));
    fwTry(() => pill.call("layer").call("setShadowOpacity:", 0.35));
    fwTry(() => pill.call("layer").call("setShadowRadius:", 3));
    fwTry(() => pill.call("layer").call("setShadowOffset:", [0, 1]));
    fwTry(() => pill.call("layer").call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
  }
  for (const sc of [st.gripLShape, st.gripRShape]) {
    if (!sc) continue;
    fwTry(() => sc.call("setStrokeColor:", fwColor(FW_GRIP_COLOR).call("CGColor")));
    fwTry(() => sc.call("setLineWidth:", FW_GRIP_STROKE));
    fwTry(() => sc.call("setShadowOpacity:", 0.32));
  }
  const shadow = !!fwPref("shadowOn", true);
  const layer = fwTry(() => st.win.call("layer"), null);
  if (layer) {
    fwTry(() => layer.call("setShadowOpacity:", shadow ? 0.42 : 0));
    fwTry(() => layer.call("setShadowRadius:", 20));
    fwTry(() => layer.call("setShadowOffset:", [0, 8]));
    if (shadow) fwTry(() => layer.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
    else { fwTry(() => layer.call("setShadowPath:", null)); st._shadowKey = ""; }
  }
  if (st.miniView) fwStyleMini(st);
}

// ============================================================================
//  五、内容（把目标应用的场景托管进窗口）
// ============================================================================
// ---- 横屏识别：读取应用支持的方向（clientSettings 掩码，回退 Info.plist） ----
function fwOrientationMask(scene, bid) {
  try {
    const cs = scene && fwCan(scene, "clientSettings") ? scene.call("clientSettings") : null;
    if (cs && fwCan(cs, "supportedInterfaceOrientations")) {
      const m = Number(fwTry(() => cs.call("supportedInterfaceOrientations"), 0)) || 0;
      if (m) return m;
    }
  } catch (e) {}
  if (bid) {
    try {
      const app = fwApp(bid);
      if (app && fwCan(app, "infoPlist")) {
        const pl = app.call("infoPlist");
        const arr = pl && fwCan(pl, "objectForKey:") ? fwIter(pl.call("objectForKey:", "UISupportedInterfaceOrientations")) : fwIter(pl);
        let mask = 0;
        for (const o of arr) {
          const t = String(o);
          if (t.indexOf("PortraitUpsideDown") >= 0) mask |= 4;
          else if (t.indexOf("Portrait") >= 0) mask |= 2;
          else if (t.indexOf("LandscapeLeft") >= 0) mask |= 16;
          else if (t.indexOf("LandscapeRight") >= 0) mask |= 8;
        }
        return mask;
      }
    } catch (e) {}
  }
  return 0;
}
function fwDesiredOrientation(scene, bid) {
  const mask = fwOrientationMask(scene, bid);
  if (mask) {
    const hasL = (mask & 8) || (mask & 16);
    const hasP = (mask & 2) || (mask & 4);
    if (hasL && !hasP) return { landscapeOnly: true, want: (mask & 16) ? 4 : 3 };
  }
  return { landscapeOnly: false, want: 0 };
}
function fwForceOrientation(scene, bid, want) {
  if (!scene || !want) return false;
  const mask = fwOrientationMask(scene, bid);
  if (mask && !(mask & (1 << want))) return false;
  try {
    const s = fwTry(() => scene.call("settings"), null); if (!s) return false;
    const cur = fwCan(s, "interfaceOrientation") ? Number(fwTry(() => s.call("interfaceOrientation"), 0)) || 0 : 0;
    if (cur === want) return false;
    const m = fwCan(s, "mutableCopy") ? fwTry(() => s.call("mutableCopy"), null) : null;
    if (!m || !fwCan(m, "setInterfaceOrientation:")) return false;
    m.call("setInterfaceOrientation:", want);
    if (fwCan(scene, "updateSettings:withTransitionContext:")) scene.call("updateSettings:withTransitionContext:", m, null);
    else if (fwCan(scene, "updateSettings:withTransitionContext:completion:")) scene.call("updateSettings:withTransitionContext:completion:", m, null, null);
    else return false;
    fwlog("请求场景横屏:", bid || fwSceneID(scene), want === 4 ? "横屏左" : want === 3 ? "横屏右" : String(want));
    return true;
  } catch (e) { return false; }
}
// 托管场景的设置补丁：强制前台；横屏专用应用在还停在竖屏时把场景方向拨到横屏
function fwPatchManagedSettings(scene, settings) {
  try {
    if (!scene || !settings) return settings;
    const id = fwSceneID(scene);
    if (!(id && fwShouldKeep(id))) return settings;
    let m = fwCan(settings, "mutableCopy") ? fwTry(() => settings.call("mutableCopy"), null) : null;
    if (!m) return settings;
    if (fwCan(m, "setForeground:")) m.call("setForeground:", true);
    const des = fwDesiredOrientation(scene, "");
    if (des.landscapeOnly && fwCan(m, "interfaceOrientation")) {
      const cur = Number(fwTry(() => m.call("interfaceOrientation"), 0)) || 0;
      if (cur !== 3 && cur !== 4 && fwCan(m, "setInterfaceOrientation:")) m.call("setInterfaceOrientation:", des.want);
    }
    return m;
  } catch (e) { return settings; }
}
// 横屏专用应用：请求横屏并等应用真正切换（clientSettings 变 3/4）再开窗，最多等约 2.4 秒
function fwEnsureLandscape(scene, bid, tries, cb) {
  const des = fwDesiredOrientation(scene, bid);
  if (!des.landscapeOnly) { cb(false); return; }
  let cur = 0;
  try {
    const cs = scene.call("clientSettings");
    if (cs && fwCan(cs, "interfaceOrientation")) cur = Number(cs.call("interfaceOrientation")) || 0;
  } catch (e) {}
  if (cur === 3 || cur === 4) { cb(true); return; }
  fwForceOrientation(scene, bid, des.want);
  if (tries < 16) {
    after(0.15, () => {
      if (!fwActive || fwFindWin(bid)) return;
      fwEnsureLandscape(fwFindScene(bid) || scene, bid, tries + 1, cb);
    });
  } else {
    fwlog("应用未响应横屏，按当前方向开窗:", bid);
    cb(false);
  }
}
function fwSceneMetrics(scene) {
  let refW = device && device.width ? Number(device.width) : 393;
  let refH = device && device.height ? Number(device.height) : 852;
  let mode = 0, orient = 1;
  try {
    const s = scene.call("settings");
    if (s) {
      const f = fwTry(() => s.call("frame"), null);
      if (f && f.length >= 4 && f[2] > 1 && f[3] > 1) { refW = Number(f[2]); refH = Number(f[3]); }
      if (fwCan(s, "interfaceOrientationMode")) mode = Number(fwTry(() => s.call("interfaceOrientationMode"), 0)) || 0;
      if (fwCan(s, "interfaceOrientation")) orient = Number(fwTry(() => s.call("interfaceOrientation"), 1)) || 1;
    }
  } catch (e) {}
  let angle = 0, landscape = false;
  if (mode === 100) {
    let o = orient;
    try {
      const cs = scene.call("clientSettings");
      if (cs && fwCan(cs, "interfaceOrientation")) { const v = Number(cs.call("interfaceOrientation")); if (v >= 1 && v <= 4) o = v; }
    } catch (e) {}
    orient = o;
    if (o === 3) { landscape = true; angle = -Math.PI / 2; }
    else if (o === 4) { landscape = true; angle = Math.PI / 2; }
    else if (o === 2) { angle = Math.PI; }
  }
  const dispW = landscape ? refH : refW;
  const dispH = landscape ? refW : refH;
  return { refW, refH, dispW, dispH, angle, mode, orient, landscape };
}
function fwSceneManagerForScene(scene) {
  const cands = [];
  fwTry(() => { const ws = fwActiveWindowScene(); if (ws && fwCan(ws, "sceneManager")) cands.push(ws.call("sceneManager")); });
  fwTry(() => { if (scene && fwCan(scene, "delegate")) cands.push(scene.call("delegate")); });
  fwTry(() => { const c = fwK("SBSceneManagerCoordinator"); if (c && fwCan(c, "mainDisplaySceneManager")) cands.push(c.call("mainDisplaySceneManager")); });
  for (const m of cands) if (m && fwCan(m, "existingSceneHandleForScene:")) return m;
  return null;
}
function fwMakeContent(st) {
  const scene = st.scene, m = st.metrics || fwSceneMetrics(scene);
  const refW = Math.max(1, Math.round(m.refW)), refH = Math.max(1, Math.round(m.refH));
  // 路线 1：SpringBoard 自己的场景视图控制器（画面最完整，键盘可用）
  if (fwPref("keyboard", true) !== false) {
    try {
      const mgr = fwSceneManagerForScene(scene);
      let handle = null;
      if (mgr && fwCan(mgr, "existingSceneHandleForScene:")) handle = fwTry(() => mgr.call("existingSceneHandleForScene:", scene), null);
      if (handle && fwCan(handle, "newSceneViewController")) {
        const ctrl = fwTry(() => handle.call("newSceneViewController"), null);
        if (ctrl) {
          fwTry(() => ctrl.call("setContentReferenceSize:withContentOrientation:andContainerOrientation:", [refW, refH], 1, 1));
          fwTry(() => ctrl.call("setSceneResizesHostedContext:", true));
          const v = fwTry(() => ctrl.call("view"), null);
          const inner = fwCan(ctrl, "_sceneView") ? fwTry(() => ctrl.call("_sceneView"), null) : null;
          if (v) {
            const list = inner && !fwSame(inner, v) ? [v, inner] : [v];
            for (const x of list) {
              fwTry(() => x.call("setFrame:", [0, 0, refW, refH]));
              if (fwCan(x, "setActive:")) fwTry(() => x.call("setActive:", true));
              if (fwCan(x, "setVisible:")) fwTry(() => x.call("setVisible:", true));
              if (fwCan(x, "setOcclusionState:inSteadyState:")) fwTry(() => x.call("setOcclusionState:inSteadyState:", 0, true));
              if (fwCan(x, "_updateReferenceSize:andOrientation:")) fwTry(() => x.call("_updateReferenceSize:andOrientation:", [refW, refH], 1));
              if (fwCan(x, "setDisplayMode:animationFactory:completion:")) fwTry(() => x.call("setDisplayMode:animationFactory:completion:", 4, null, null));
              if (fwCan(x, "_refresh")) fwTry(() => x.call("_refresh"));
            }
            if (fwCan(ctrl, "setDisplayMode:animationFactory:completion:")) fwTry(() => ctrl.call("setDisplayMode:animationFactory:completion:", 4, null, null));
            return { mode: "sceneView", content: v, controller: ctrl, handle, mgr };
          }
        }
      }
    } catch (e) { fwlog("场景视图不可用，改用图层容器:", String(e)); }
  }
  // 路线 2：_UISceneLayerHostContainerView 图层容器
  try {
    const cc = fwK("_UISceneLayerHostContainerView");
    if (cc) {
      let c = null;
      const hasDbg = fwTry(() => !!cc.call("instancesRespondToSelector:", "initWithScene:debugDescription:"), false);
      if (hasDbg) c = fwTry(() => cc.call("alloc").call("initWithScene:debugDescription:", scene, "FloatWindow"), null);
      if (!c) c = fwTry(() => cc.call("alloc").call("initWithScene:", scene), null);
      if (c) {
        fwTry(() => c.call("setFrame:", [0, 0, refW, refH]));
        return { mode: "container", content: c, controller: null, handle: null, mgr: null };
      }
    }
  } catch (e) { fwlog("图层容器不可用:", String(e)); }
  return null;
}
function fwRefreshLayers(st) {
  if (!st || st.mode !== "container" || !st.content || !st.scene) return;
  try {
    const lm = fwTry(() => st.scene.call("layerManager"), null); if (!lm) return;
    const layers = fwIter(fwTry(() => lm.call("layers"), null));
    if (!layers.length) return;
    if (!fwCan(st.content, "_createHostViewForLayer:")) return;
    for (const sub of fwIter(fwTry(() => st.content.call("subviews"), null))) fwTry(() => sub.call("removeFromSuperview"));
    const m = st.metrics || { refW: 393, refH: 852 };
    const w = Math.max(1, Math.round(m.refW)), h = Math.max(1, Math.round(m.refH));
    for (const layer of layers) {
      const hv = fwTry(() => st.content.call("_createHostViewForLayer:", layer), null);
      if (!hv) continue;
      fwTry(() => hv.call("setFrame:", [0, 0, w, h]));
      fwTry(() => st.content.call("addSubview:", hv));
    }
  } catch (e) {}
}
function fwAttachKeyboard(st) {
  if (!st || st.mode !== "sceneView" || !st.sceneHandle || !st.mgr) return;
  try {
    const handle = st.sceneHandle, mgr = st.mgr, scene = st.scene;
    for (const key of ["_externalApplicationSceneHandles", "_externalForegroundApplicationSceneHandles"]) {
      const set = fwTry(() => mgr.call("valueForKey:", key), null);
      if (set && fwCan(set, "addObject:")) fwTry(() => set.call("addObject:", handle));
    }
    if (fwCan(mgr, "_addReportedForegroundExternalApplicationSceneHandle:")) fwTry(() => mgr.call("_addReportedForegroundExternalApplicationSceneHandle:", handle));
    const extN = "_UISceneEventDeferringExtension", hostN = "_UISceneEventDeferringHostComponent";
    if (fwK(extN) && fwK(hostN)) {
      if (!fwTry(() => !!scene.call("conformsToExtension:", extN), false)) fwTry(() => scene.call("addExtension:", extN));
      const comp = fwTry(() => scene.call("componentForExtension:ofClass:", extN, hostN), null);
      if (comp) {
        if (!st.pathVC) {
          const vc = fwTry(() => fwK("UIViewController").call("alloc").call("init"), null);
          if (vc) { fwTry(() => vc.call("setView:", st.win)); st.pathVC = vc; }
        }
        if (st.pathVC) fwTry(() => comp.call("setValue:forKey:", st.pathVC, "_firstResponderTrackingSelectionPath"));
        fwTry(() => comp.call("sceneDidActivate:", scene));
      }
    }
  } catch (e) { fwlog("键盘挂接跳过:", String(e)); }
}
function fwDetachKeyboard(st) {
  if (!st || st.mode !== "sceneView" || !st.sceneHandle || !st.mgr) return;
  try {
    const handle = st.sceneHandle, mgr = st.mgr;
    for (const key of ["_externalApplicationSceneHandles", "_externalForegroundApplicationSceneHandles"]) {
      const set = fwTry(() => mgr.call("valueForKey:", key), null);
      if (set && fwCan(set, "removeObject:")) fwTry(() => set.call("removeObject:", handle));
    }
    if (fwCan(mgr, "_removeReportedForegroundExternalApplicationSceneHandle:")) fwTry(() => mgr.call("_removeReportedForegroundExternalApplicationSceneHandle:", handle));
  } catch (e) {}
}

// ============================================================================
//  六、窗口管理（拖动 / 缩放 / 最大化 / 关闭）
// ============================================================================
function fwFindWin(bid) { for (const st of fwWins) if (st.bid === bid) return st; return null; }
function fwWinByView(v, which) {
  if (!v) return null;
  for (let i = fwWins.length - 1; i >= 0; i--) if (fwSame(fwWins[i][which], v)) return fwWins[i];
  return null;
}
function fwBringToFront(st) {
  if (!st || !st.win) return;
  fwTry(() => fwRoot && fwRoot.call("bringSubviewToFront:", st.win));
  const i = fwWins.indexOf(st);
  if (i >= 0 && i !== fwWins.length - 1) { fwWins.splice(i, 1); fwWins.push(st); }
}
function fwWindowSize(m, sc) {
  const W = sc[0], H = sc[1];
  let ratio = Number(fwPref("widthRatio", 0.40)); if (!(ratio >= 0.25 && ratio <= 0.9)) ratio = 0.40;
  let cw = m.landscape ? Math.round(W * 0.82) : Math.round(W * ratio);
  cw = fwClamp(cw, FW_MIN_W, Math.max(FW_MIN_W, W - 16));
  // PullOver-X 思路：窗口几何取自自然 scene 画布比例（settings.frame），自然铺满、完整显示、不裁切
  let nat = (m.landscape ? (m.dispW || 0) / Math.max(1, m.dispH) : (m.dispH || 0) / Math.max(1, m.dispW));
  if (!(nat >= 0.5 && nat <= 4)) nat = m.landscape ? 1 / FW_WIN_ASPECT_LAND : FW_WIN_ASPECT;
  let ch = m.landscape ? Math.round(cw / nat) : Math.round(cw * nat);
  ch = fwClamp(ch, 110, Math.max(110, H - 12));
  return [cw, ch];
}
function fwArcPath(cx, cy, rad, a0deg, a1deg) {
  const k = fwK("UIBezierPath"); if (!k) return null;
  const r0 = a0deg * Math.PI / 180, r1 = a1deg * Math.PI / 180;
  const p = fwTry(() => k.call("bezierPathWithArcCenter:radius:startAngle:endAngle:clockwise:", [cx, cy], rad, r0, r1, true), null);
  return p ? fwTry(() => p.call("CGPath"), null) : null;
}
function fwLayoutWin(st) {
  if (!st || !st.win) return;
  const f = fwTry(() => st.win.call("frame"), null);
  if (!f || f.length < 4) return;
  const W = f[2], H = f[3];
  const pad = FW_STAGE_PAD;
  const r = st.maxed ? Math.min(fwRadius(), 12) : fwRadius();
  fwTry(() => st.surface.call("setFrame:", [0, 0, W, H]));
  fwTry(() => st.surface.call("layer").call("setCornerRadius:", r));
  // 应用画面铺满整窗（上下不再留色块边）
  const stageH = Math.max(1, H - pad * 2);
  fwTry(() => st.stage.call("setFrame:", [0, pad, W, stageH]));
  fwTry(() => st.topBar.call("setFrame:", fwBarFrame(W, H, true)));
  fwTry(() => st.bottomBar.call("setFrame:", fwBarFrame(W, H, false)));
  if (st.topPill) fwTry(() => st.topPill.call("setFrame:", fwPillFrame(W, true)));
  if (st.bottomPill) fwTry(() => st.bottomPill.call("setFrame:", fwPillFrame(W, false)));
  // 左右下角弧形白条：与圆角同心、略靠外侧的一段圆弧（全屏时隐藏）
  const gt = FW_GRIP_TOUCH;
  fwTry(() => st.gripL.call("setFrame:", [0, H - gt, gt, gt]));
  fwTry(() => st.gripR.call("setFrame:", [W - gt, H - gt, gt, gt]));
  // 几何上不合适（全屏/太小）才隐藏；平时由 fwShowGrips / 自动隐藏控制显隐
  const geoOk = !st.maxed && W > gt * 1.3 && H > gt * 1.3;
  if (!geoOk) {
    st.gripsShown = false; st._gripFading = false;
    fwTry(() => st.gripL.call("setHidden:", true));
    fwTry(() => st.gripR.call("setHidden:", true));
    if (st.gripLShape) fwTry(() => st.gripLShape.call("setHidden:", true));
    if (st.gripRShape) fwTry(() => st.gripRShape.call("setHidden:", true));
  }
  if (geoOk) {
    const R = r + FW_GRIP_GAP, half = FW_GRIP_SPAN / 2;
    const pL = fwArcPath(r, gt - r, R, 135 - half, 135 + half);
    const pR = fwArcPath(gt - r, gt - r, R, 45 - half, 45 + half);
    if (pL) fwTry(() => st.gripLShape && st.gripLShape.call("setPath:", pL));
    if (pR) fwTry(() => st.gripRShape && st.gripRShape.call("setPath:", pR));
  }
  if (st.content) {
    const m = st.metrics || { refW: 1, refH: 1, dispW: 1, dispH: 1, angle: 0 };
    // 软件画面等比缩放完整显示（aspect fit）：整个界面全部落在窗口内，不裁切任何内容
    const sc = Math.min(W / Math.max(1, m.dispW), stageH / Math.max(1, m.dispH));
    const a = m.angle || 0, cos = Math.cos(a), sin = Math.sin(a);
    fwTry(() => st.content.call("setBounds:", [0, 0, m.refW, m.refH]));
    fwTry(() => st.content.call("setCenter:", [W / 2, stageH / 2]));
    fwTry(() => st.content.call("setTransform:", [sc * cos, sc * sin, -sc * sin, sc * cos, 0, 0]));
  }
  if (!st.mini && fwPref("shadowOn", true)) {
    const sk = Math.round(W) + "x" + Math.round(H) + "/" + r;
    if (st._shadowKey !== sk) {
      st._shadowKey = sk;
      fwTry(() => st.win.call("layer").call("setShadowPath:", fwK("UIBezierPath").call("bezierPathWithRoundedRect:cornerRadius:", [0, 0, W, H], r).call("CGPath")));
    }
  }
}
function fwToggleMax(st) {
  if (!st || !st.win) return;
  if (st.mini) { fwMiniRestore(st); return; }
  const sc = fwScreen();
  const f = fwTry(() => st.win.call("frame"), null);
  if (!f) return;
  fwBringToFront(st);
  let target = null;
  if (!st.maxed) {
    st.normal = [f[0], f[1], f[2], f[3]];
    st.maxed = true;
    const ins = fwSafeInsets();
    const x = 8, y = Math.round(ins[0]) + 8, w = sc[0] - 16, h = sc[1] - y - Math.round(ins[2]) - 8;
    target = [x, y, Math.max(120, w), Math.max(160, h)];
  } else {
    st.maxed = false;
    target = st.normal ? st.normal : [Math.round((sc[0] - f[2]) / 2), 102, f[2], f[3]];
  }
  fwShowGrips(st);
  fwAnimCancel(st, "bar"); fwAnimCancel(st, "fade"); fwAnimCancel(st, "pill");
  if (st.surface) fwTry(() => st.surface.call("setAlpha:", 1));
  if (st.bottomPill) fwTry(() => st.bottomPill.call("setTransform:", [1, 0, 0, 1, 0, 0]));
  fwApplyStyle(st);
  // 小窗内禁止触摸应用，全屏展开时恢复应用可交互
  fwTry(() => st.stage.call("setUserInteractionEnabled:", !!st.maxed));
  fwTry(() => st.content && st.content.call("setUserInteractionEnabled:", !!st.maxed));
  fwLayoutWin(st);
  fwAnimTo(st, "win", target, 0.48, 4);
  fwlog(st.maxed ? "全屏展开:" : "全屏还原:", st.bid, Math.round(target[2]) + "x" + Math.round(target[3]));
}
// 下角弧形白条显隐：触摸窗口时显示，3 秒不触摸自动淡出隐藏
// 只隐藏弧线图层（gripLShape/gripRShape），触摸视图保持响应——弧条隐藏后再触碰下角立即可显示并继续调整大小
function fwShowGrips(st) {
  if (!st || !st.win || st.mini || st.maxed || st._closing) return;
  st.gripHideLeft = FW_GRIP_AUTOHIDE;
  st.gripsShown = true;
  st._gripFading = false;
  if (!st.gripL || !st.gripR) return;
  const wasHidden = st.gripLShape ? fwTry(() => st.gripLShape.call("isHidden"), true) : fwTry(() => st.gripL.call("isHidden"), true);
  if (wasHidden) { fwTry(() => st.gripL.call("setAlpha:", 0)); fwTry(() => st.gripR.call("setAlpha:", 0)); }
  fwTry(() => st.gripL.call("setHidden:", false));
  fwTry(() => st.gripR.call("setHidden:", false));
  if (st.gripLShape) fwTry(() => st.gripLShape.call("setHidden:", false));
  if (st.gripRShape) fwTry(() => st.gripRShape.call("setHidden:", false));
  fwAnimTo(st, "grip", [1, 0, 0, 0], 0.30, 2);
}
// 每秒检查：倒计时到 0 且没有手势进行中 → 淡出隐藏
function fwGripAutoTick() {
  if (!fwEnabled()) return;
  for (const st of fwWins.slice()) {
    if (!st || !st.win || st.mini || st.maxed || !st.gripsShown) continue;
    if (st.tDrag || st.bDrag || st.gDrag) { st.gripHideLeft = FW_GRIP_AUTOHIDE; continue; }
    st.gripHideLeft = (st.gripHideLeft || 0) - 1;
    if (st.gripHideLeft > 0) continue;
    st.gripsShown = false;
    st._gripFading = true;
    fwAnimTo(st, "grip", [0, 0, 0, 0], 0.45, 2, () => {
      st._gripFading = false;
      if (!st.gripsShown) {
        // 只藏弧线图层，触摸视图留着：下角重新触碰就能再次显示并调整大小
        fwTry(() => st.gripLShape && st.gripLShape.call("setHidden:", true));
        fwTry(() => st.gripRShape && st.gripRShape.call("setHidden:", true));
      }
    });
  }
}
// 某个 frame 所在屏幕角："TL" / "TR" / "BL" / "BR"，不在四角返回 ""
function fwCornerOf(f, sc) {
  if (!f) return "";
  const nearX = f[0] <= FW_CORNER_DOCK ? "L" : ((f[0] + f[2]) >= sc[0] - FW_CORNER_DOCK ? "R" : "");
  const nearY = f[1] <= FW_CORNER_DOCK ? "T" : ((f[1] + f[3]) >= sc[1] - FW_CORNER_DOCK ? "B" : "");
  return nearY && nearX ? nearY + nearX : "";
}
function fwFrameNearCorner(f, sc) { return !!fwCornerOf(f, sc); }
function fwNearCorner(st, sc) {
  return fwFrameNearCorner(fwTry(() => st.win.call("frame"), null), sc);
}
// 按当前显示大小等比缩小，朝拖入的角悬挂（贴住该角，内容完整等比显示）
function fwCornerHangFrame(f, corner, base) {
  const sc = fwScreen();
  const bw = Math.max(1, Number(base ? (base[2] || base[0]) : 0) || f[2]);
  const bh = Math.max(1, Number(base ? (base[3] || base[1]) : 0) || f[3]);
  const aspect = bh / bw;
  let w = Math.round(bw * FW_HANG_SCALE);
  let h = Math.round(w * aspect);
  const maxW = Math.max(96, sc[0] - FW_HANG_EDGE * 2);
  const maxH = Math.max(120, sc[1] - FW_HANG_EDGE * 2);
  if (w > maxW) { w = maxW; h = Math.round(w * aspect); }
  if (h > maxH) { h = maxH; w = Math.round(h / aspect); }
  w = Math.max(96, w);
  h = Math.max(120, h);
  const x = corner.indexOf("L") >= 0 ? FW_HANG_EDGE : sc[0] - FW_HANG_EDGE - w;
  const y = corner.indexOf("T") >= 0 ? FW_HANG_EDGE : sc[1] - FW_HANG_EDGE - h;
  return [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
}
// 悬挂态禁用窗口内一切触摸（应用画面、白条、角落把手），只留整窗点击放大还原
function fwSetHangTouch(st, hung) {
  if (!st) return;
  fwTry(() => st.win && st.win.call("setUserInteractionEnabled:", true));
  fwTry(() => st.surface && st.surface.call("setUserInteractionEnabled:", !hung));
  fwTry(() => st.topBar && st.topBar.call("setUserInteractionEnabled:", !hung));
  fwTry(() => st.bottomBar && st.bottomBar.call("setUserInteractionEnabled:", !hung));
  fwTry(() => st.gripL && st.gripL.call("setUserInteractionEnabled:", !hung));
  fwTry(() => st.gripR && st.gripR.call("setUserInteractionEnabled:", !hung));
}
// 拖到上下左右四个角：朝那个角的方向缩小悬挂
function fwHangCorner(st, corner, dragFrom) {
  if (!st || !st.win || st.mini || st.maxed || !corner) return;
  const f = fwTry(() => st.win.call("frame"), null); if (!f) return;
  const base = st.hungCorner && st.hangBase ? st.hangBase : (dragFrom ? [dragFrom[2], dragFrom[3]] : [f[2], f[3]]);
  st.hangBase = base;
  st.hungCorner = corner;
  const target = fwCornerHangFrame(f, corner, base);
  fwBringToFront(st);
  fwShowGrips(st);
  fwSetHangTouch(st, true);
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", target, 0.28, 2);
  fwlog("角落悬挂:", st.bid, corner, target[2] + "x" + target[3]);
}
// 从角落拖离 / 点击悬挂小窗：按进入悬挂前显示的大小放大还原，并恢复小窗手势可触摸
function fwUnhang(st, atFrame) {
  if (!st || !st.hungCorner) return;
  const sc = fwScreen();
  const cur = fwTry(() => st.win.call("frame"), [0, 0, 140, 300]);
  const base = st.hangBase || [cur[2], cur[3]];
  const bw = Number(base[2] || base[0]) || cur[2];
  const bh = Number(base[3] || base[1]) || cur[3];
  const f = atFrame || cur;
  st.hungCorner = ""; st.hangBase = null;
  const target = [Math.round(fwClamp(f[0], 0, Math.max(0, sc[0] - bw))), Math.round(fwClamp(f[1], 0, Math.max(0, sc[1] - bh))), bw, bh];
  fwSetHangTouch(st, false);
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", target, 0.28, 2);
  fwlog("离开角落还原:", st.bid, target[2] + "x" + target[3]);
}
// 顶部小白条：按住拖动（无动画、实时跟手）；拖到四角松手 → 朝该角缩小悬挂；
// 拖向非角落屏幕边缘 → 贴边一半在屏外的小图标；已在角落上下推 → 按推动方向关闭小窗
function fwOnTopPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "topBar"); if (!st || st.hungCorner) return;
  const state = Number(fwTry(() => g.call("state"), 0));
  const sc = fwScreen();
  if (state === 1) {
    const f = fwTry(() => st.win.call("frame"), null); if (!f) return;
    if (st.maxed || st.mini) { st.tDrag = null; return; }
    const loc = fwTry(() => g.call("locationInView:", fwRoot), [0, 0]) || [0, 0];
    st.tDrag = { f: [f[0], f[1], f[2], f[3]], loc: [Number(loc[0]) || 0, Number(loc[1]) || 0], last: [f[0], f[1], f[2], f[3]], moved: false, startCorner: fwCornerOf(f, sc), corner: "" };
    fwBringToFront(st);
    fwShowGrips(st);
    fwAnimCancel(st, "win");
    return;
  }
  if (state === 2) {
    const d = st.tDrag; if (!d || st.maxed) return;
    const loc = fwTry(() => g.call("locationInView:", fwRoot), null); if (!loc) return;
    const lx = Number(loc[0]) || 0, ly = Number(loc[1]) || 0;
    const dx = lx - d.loc[0], dy = ly - d.loc[1];
    if (!d.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    d.moved = true;
    const maxX = Math.max(0, sc[0] - d.f[2]), maxY = Math.max(0, sc[1] - d.f[3]);
    const nx = fwClamp(d.f[0] + dx, 0, maxX), ny = fwClamp(d.f[1] + dy, 0, maxY);
    d.last = [Math.round(nx), Math.round(ny), d.f[2], d.f[3]];
    d.corner = fwCornerOf(d.last, sc);
    // 在同一角落内往上/下推直接关闭（方向性滑出）；跨角拖动只停靠、松手再缩小悬挂
    if (d.corner && d.startCorner === d.corner && Math.abs(dy) >= FW_SWIPE_CLOSE) {
      st.tDrag = null;
      fwCloseWinAnimated(st, dy < 0 ? "up" : "down");
      return;
    }
    // 拖到四角：停靠跟手，松手时朝该角缩小悬挂（不缩成贴边图标）
    if (d.corner) {
      fwTry(() => st.win.call("setFrame:", d.last));
      return;
    }
    // 明显朝左右边缘水平拖 → 立即缩成贴边一半在屏外的小图标；斜向拖向角落时保留到角落判定
    const towardCorner = Math.abs(dy) >= Math.abs(dx) * 0.45 && Math.abs(dy) >= 24;
    if (!towardCorner && (nx <= FW_EDGE_SNAP || nx >= maxX - FW_EDGE_SNAP || ny <= FW_EDGE_SNAP || ny >= maxY - FW_EDGE_SNAP)) {
      const side = nx <= FW_EDGE_SNAP ? "L" : nx >= maxX - FW_EDGE_SNAP ? "R" : ((nx + d.f[2] / 2) < sc[0] / 2 ? "L" : "R");
      fwTry(() => st.win.call("setFrame:", d.last));
      st.tDrag = null;
      fwMini(st, side, d.f);
      return;
    }
    fwTry(() => st.win.call("setFrame:", d.last));
    return;
  }
  if (state === 3 || state === 4) {
    const d = st.tDrag; st.tDrag = null;
    if (state === 4 || !d || !d.moved) return;
    const corner = fwCornerOf(d.last, sc);
    if (corner) { fwHangCorner(st, corner, d.f); return; }
    if (st.hungCorner) { fwUnhang(st, d.last); return; }
    const maxX = Math.max(0, sc[0] - d.f[2]), maxY = Math.max(0, sc[1] - d.f[3]);
    if (d.last[0] <= FW_EDGE_SNAP || d.last[0] >= maxX - FW_EDGE_SNAP || d.last[1] <= FW_EDGE_SNAP || d.last[1] >= maxY - FW_EDGE_SNAP) {
      const side = d.last[0] <= FW_EDGE_SNAP ? "L" : d.last[0] >= maxX - FW_EDGE_SNAP ? "R" : ((d.last[0] + d.f[2] / 2) < sc[0] / 2 ? "L" : "R");
      fwMini(st, side, d.f);
    }
  }
}
// 左右下角小白条：拖动按比例调整大小（右下角锚定左上，左下角锚定右上）
function fwOnGripPan(g) {
  const v = fwTry(() => g.call("view"), null); if (!v) return;
  const st = fwWinByView(v, "gripR") || fwWinByView(v, "gripL"); if (!st || st.hungCorner) return;
  const side = fwSame(st.gripR, v) ? "R" : "L";
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) {
    const f = fwTry(() => st.win.call("frame"), null); if (!f || st.maxed || st.mini) { st.gDrag = null; return; }
    const loc = fwTry(() => g.call("locationInView:", fwRoot), [0, 0]) || [0, 0];
    st.gDrag = { side, f: [f[0], f[1], f[2], f[3]], loc: [Number(loc[0]) || 0, Number(loc[1]) || 0], last: [f[0], f[1], f[2], f[3]] };
    fwBringToFront(st);
    fwShowGrips(st);
    fwAnimCancel(st, "win");
    return;
  }
  if (state === 2) {
    const d = st.gDrag; if (!d) return;
    const loc = fwTry(() => g.call("locationInView:", fwRoot), null); if (!loc) return;
    const dx = (Number(loc[0]) || 0) - d.loc[0], dy = (Number(loc[1]) || 0) - d.loc[1];
    const sc = fwScreen();
    const f0 = d.f, aspect = f0[3] / Math.max(1, f0[2]);
    const k = 1 + aspect * aspect;
    const proj = (d.side === "R" ? (dx + dy * aspect) / k : (-dx + dy * aspect) / k) * FW_GRIP_GAIN;
    let nw, nh, nx, ny;
    if (d.side === "R") {
      nx = f0[0]; ny = f0[1];
      const maxW = Math.max(FW_MIN_W, sc[0] - nx - 4), maxH = Math.max(90, sc[1] - ny - 4);
      nw = fwClamp(f0[2] + proj, FW_MIN_W, maxW);
      nh = nw * aspect;
      if (nh > maxH) { nh = maxH; nw = Math.max(FW_MIN_W, nh / aspect); }
    } else {
      const right = f0[0] + f0[2]; ny = f0[1];
      const maxW = Math.max(FW_MIN_W, right - 4), maxH = Math.max(90, sc[1] - ny - 4);
      nw = fwClamp(f0[2] + proj, FW_MIN_W, maxW);
      nh = nw * aspect;
      if (nh > maxH) { nh = maxH; nw = Math.max(FW_MIN_W, nh / aspect); }
      nx = right - nw;
    }
    const frame = [Math.round(nx), Math.round(ny), Math.round(nw), Math.round(nh)];
    fwTry(() => st.win.call("setFrame:", frame));
    fwLayoutWin(st);
    st.gDrag.last = frame;
    return;
  }
  if (state === 3 || state === 4) st.gDrag = null;
}
// 底部小白条：中心四周 6px 命中；按住往上拖 → 关闭小窗（向上滑出屏幕外，无白条动画）；
// 窗口贴近角落时往上/下推 → 按推动方向关闭
function fwOnBottomPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "bottomBar"); if (!st || st.hungCorner) return;
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) {
    const loc = fwTry(() => g.call("locationInView:", fwRoot), [0, 0]) || [0, 0];
    st.bDrag = true; st.bRaw = 0;
    st.bStart = [Number(loc[0]) || 0, Number(loc[1]) || 0];
    return;
  }
  // Changed / Ended 都判定，避免快速轻甩时只收到 Ended 而白条"没效果"
  if (state === 2 || state === 3) {
    if (!st.bDrag || st.maxed || st.mini || st._closing) return;
    const t = fwTry(() => g.call("translationInView:", fwRoot), [0, 0]) || [0, 0];
    let rawY = Number(t[1] || 0);
    if (Math.abs(rawY) < 0.5 && st.bStart) {
      const loc = fwTry(() => g.call("locationInView:", fwRoot), null);
      if (loc) rawY = (Number(loc[1]) || 0) - st.bStart[1];
    }
    st.bRaw = rawY;
    if (state === 3) st.bDrag = false;
    const sc = fwScreen();
    // 角落状态下往上/下推直接关闭
    if (fwNearCorner(st, sc) && Math.abs(rawY) >= FW_SWIPE_CLOSE) {
      st.bDrag = false;
      fwCloseWinAnimated(st, rawY < 0 ? "up" : "down");
      return;
    }
    // 按住往上拖动 → 关闭小窗（向上滑出屏幕外）
    if (rawY <= -FW_SWIPE_CLOSE) {
      st.bDrag = false;
      fwCloseWinAnimated(st, "up");
      return;
    }
    return;
  }
  if (state === 4) st.bDrag = false;
}
// 贴边小图标：松手靠边时把窗口收成应用图标，只露一半在屏幕内、另一半藏在屏幕外
function fwMini(st, side, restoreFrame) {
  if (!st || !st.win || st.mini || !fwEnabled()) return;
  const sc = fwScreen(), ins = fwSafeInsets();
  const f = fwTry(() => st.win.call("frame"), [0, 0, FW_MINI_SIZE, FW_MINI_SIZE]) || [0, 0, FW_MINI_SIZE, FW_MINI_SIZE];
  st.restore = restoreFrame ? restoreFrame.slice() : [f[0], f[1], f[2], f[3]];
  const mv = fwEnsureMini(st); if (!mv) return;
  const S = FW_MINI_SIZE, half = Math.round(S * FW_MINI_VISIBLE);
  const ix = side === "R" ? sc[0] - half : -half;
  const iy = fwClamp(Math.round(f[1] + f[3] / 2 - S / 2), Math.round(ins[0]) + 8, Math.max(Math.round(ins[0]) + 8, sc[1] - Math.round(ins[2]) - 8 - S));
  const target = [ix, iy, S, S];
  fwAnimCancel(st, "win");
  st.mini = true; st.miniSide = side; st.maxed = false;
  if (fwRoot) fwTry(() => fwRoot.call("addSubview:", mv));
  fwTry(() => mv.call("setAlpha:", 1));
  fwTry(() => mv.call("setHidden:", false));
  fwTry(() => mv.call("setFrame:", target));
  st.miniFrame = target.slice();
  fwTry(() => st.win.call("setHidden:", true));
  fwStyleMini(st);
  fwlog("贴边小图标:", st.bid, side === "R" ? "右" : "左", ix + "," + iy);
}
// 点小图标 / 再点：还原成原来的小窗
function fwMiniRestore(st) {
  if (!st || !st.mini) return;
  const mv = st.miniView, sc = fwScreen(), S = FW_MINI_SIZE;
  const cur = mv ? fwTry(() => mv.call("frame"), [0, 0, S, S]) : [0, 0, S, S];
  let target = st.restore;
  if (!target || !(target[2] > 0)) {
    const sz = fwWindowSize(st.metrics || fwSceneMetrics(st.scene), sc);
    target = [Math.round((sc[0] - sz[0]) / 2), 102, sz[0], sz[1]];
  }
  // 无动画：直接恢复原窗口大小位置
  st.mini = false; st.miniSide = ""; st.restore = null;
  if (mv) { fwTry(() => mv.call("setHidden:", true)); fwTry(() => mv.call("removeFromSuperview")); }
  fwAnimCancel(st, "mini"); fwAnimCancel(st, "win");
  fwTry(() => st.win.call("setHidden:", false));
  fwTry(() => st.win.call("setFrame:", target));
  fwTry(() => st.surface.call("setAlpha:", 1));
  fwBringToFront(st);
  fwApplyStyle(st);
  fwTry(() => st.stage.call("setUserInteractionEnabled:", false));
  fwTry(() => st.content && st.content.call("setUserInteractionEnabled:", false));
  fwLayoutWin(st);
  fwShowGrips(st);
  fwlog("恢复小窗:", st.bid, target[2] + "x" + target[3]);
}
// 贴边小图标：拖动换边，点击还原
function fwOnMiniPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "miniView"); if (!st || !st.mini || !st.miniView) return;
  const state = Number(fwTry(() => g.call("state"), 0));
  const sc = fwScreen(), ins = fwSafeInsets();
  const S = FW_MINI_SIZE, half = Math.round(S * FW_MINI_VISIBLE);
  if (state === 1) {
    const f = fwTry(() => st.miniView.call("frame"), [0, 0, S, S]) || [0, 0, S, S];
    const loc = fwTry(() => g.call("locationInView:", fwRoot), [0, 0]) || [0, 0];
    st.mDrag = { f: [f[0], f[1], f[2], f[3]], loc: [Number(loc[0]) || 0, Number(loc[1]) || 0], moved: false, last: [f[0], f[1], f[2], f[3]] };
    fwAnimCancel(st, "mini");
    return;
  }
  if (state === 2) {
    const d = st.mDrag; if (!d) return;
    const loc = fwTry(() => g.call("locationInView:", fwRoot), null); if (!loc) return;
    const dx = (Number(loc[0]) || 0) - d.loc[0], dy = (Number(loc[1]) || 0) - d.loc[1];
    if (!d.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    d.moved = true;
    const nx = fwClamp(d.f[0] + dx, -half, Math.max(-half, sc[0] - S + half));
    const ny = fwClamp(d.f[1] + dy, Math.round(ins[0]) + 4, Math.max(Math.round(ins[0]) + 4, sc[1] - Math.round(ins[2]) - 4 - S));
    fwTry(() => st.miniView.call("setFrame:", [nx, ny, S, S]));
    st.miniSide = (nx + S / 2) < sc[0] / 2 ? "L" : "R";
    d.last = [nx, ny, S, S];
    return;
  }
  if (state === 3 || state === 4) {
    const d = st.mDrag; if (!d) return;
    st.mDrag = null;
    if (!d.moved) { fwMiniRestore(st); return; }
    const side = (d.last[0] + S / 2) >= sc[0] / 2 ? "R" : "L";
    const ix = side === "R" ? sc[0] - half : -half;
    st.miniSide = side;
    fwTry(() => st.miniView.call("setFrame:", [ix, Math.round(d.last[1]), S, S]));
  }
}
// 托管期间应用自己转了方向（如游戏加载完切横屏）：同步窗口比例与内容旋转
function fwFollowOrientation(st) {
  try {
    if (!st || !st.scene || !st.metrics) return;
    const nm = fwSceneMetrics(st.scene);
    const om = st.metrics;
    if (nm.landscape === om.landscape && Math.abs(nm.angle - om.angle) < 0.01 && Math.abs(nm.refW - om.refW) < 0.5 && Math.abs(nm.refH - om.refH) < 0.5) return;
    st.metrics = nm;
    if (st.mini) {
      const szm = fwWindowSize(nm, fwScreen());
      if (st.restore) st.restore = [st.restore[0], st.restore[1], szm[0], szm[1]];
      return;
    }
    if (st.maxed) { fwLayoutWin(st); return; }
    const f = fwTry(() => st.win.call("frame"), null); if (!f) return;
    const sc = fwScreen(), ins = fwSafeInsets();
    const sz = fwWindowSize(nm, sc);
    const cx = f[0] + f[2] / 2, cy = f[1] + f[3] / 2;
    let nx = fwClamp(cx - sz[0] / 2, 0, Math.max(0, sc[0] - sz[0]));
    let ny = fwClamp(cy - sz[1] / 2, Math.round(ins[0]) + 4, Math.max(Math.round(ins[0]) + 4, sc[1] - sz[1] - 8));
    fwTry(() => st.win.call("setFrame:", [Math.round(nx), Math.round(ny), sz[0], sz[1]]));
    fwLayoutWin(st);
    fwlog("方向更新:", st.bid, nm.landscape ? "横屏" : "竖屏", sz[0] + "x" + sz[1]);
  } catch (e) {}
}
function fwReleaseKeep(st) {
  if (!st) return;
  if (st.bid && !fwFindWin(st.bid)) fwKeepBidDel(st.bid);
  if (st.sid) fwKeepSidDel(st.sid);
}
// 关闭动画：往哪个方向滑动关闭，整窗就往哪个方向的屏幕外滑出消失
function fwCloseWinAnimated(st, dir) {
  if (!st || st._closing) return;
  st._closing = true;
  st.gripsShown = false; st.gripHideLeft = 0;
  fwAnimCancel(st, "win"); fwAnimCancel(st, "bar"); fwAnimCancel(st, "pill"); fwAnimCancel(st, "grip"); fwAnimCancel(st, "shrink");
  const sc = fwScreen();
  const f = fwTry(() => st.win.call("frame"), [0, 0, 0, 0]) || [0, 0, 0, 0];
  const d = dir || "up";
  const to = [f[0], f[1], f[2], f[3]];
  if (d === "up") to[1] = -f[3] - 12;
  else if (d === "down") to[1] = sc[1] + 12;
  else if (d === "left") to[0] = -f[2] - 12;
  else if (d === "right") to[0] = sc[0] + 12;
  fwlog("方向关闭:", st.bid, d);
  fwAnimTo(st, "win", to, 0.36, 2, () => fwCloseWin(st));
  fwAnimTo(st, "fade", [0, 0, 0, 0], 0.36, 2);
}
function fwCloseWin(st) {
  if (!st) return;
  fwAnimCancel(st);
  st._closing = false;
  if (st.miniView) { fwTry(() => st.miniView.call("removeFromSuperview")); st.miniView = null; st.miniLabel = null; st.miniIcon = null; }
  const i = fwWins.indexOf(st);
  if (i >= 0) fwWins.splice(i, 1);
  fwKeepBidDel(st.bid);
  if (st.sid) fwKeepSidDel(st.sid);
  if (st.assertion) { fwTry(() => { if (fwCan(st.assertion, "invalidate")) st.assertion.call("invalidate"); }); st.assertion = null; }
  fwDetachKeyboard(st);
  if (st.controller) fwTry(() => { if (fwCan(st.controller, "invalidate")) st.controller.call("invalidate"); });
  if (st.mode === "container" && st.content) fwTry(() => { if (fwCan(st.content, "invalidate")) st.content.call("invalidate"); });
  fwTry(() => { if (st.content) st.content.call("removeFromSuperview"); });
  fwTry(() => { if (st.win) st.win.call("removeFromSuperview"); });
  try { if (st.scene && !fwKeepBids.length && !fwKeepSids.length) fwSetSceneForeground(st.scene, false); } catch (e) {}
  fwlog("已关闭", st.bid);
}
function fwCloseAll() { for (const st of fwWins.slice()) fwCloseWin(st); }
function fwCloseApp(bid) { const st = fwFindWin(bid); if (st) fwCloseWin(st); }

// ============================================================================
//  七、开窗流程
// ============================================================================
function fwDismissSwitcher() {
  try {
    const k = fwK("SBMainSwitcherViewController"), lk = fwK("SBAppLayout");
    if (!k || !lk) return;
    const sw = fwCan(k, "sharedInstance") ? k.call("sharedInstance") : null;
    if (!sw || !fwCan(sw, "_dismissSwitcherNoninteractivelyToAppLayout:dismissFloatingSwitcher:animated:")) return;
    if (!fwCan(lk, "homeScreenAppLayout")) return;
    const home = lk.call("homeScreenAppLayout");
    if (home) sw.call("_dismissSwitcherNoninteractivelyToAppLayout:dismissFloatingSwitcher:animated:", home, true, true);
  } catch (e) {}
}
function fwOpenApp(bid, sid) {
  if (!fwEnabled() || !bid) return;
  sid = sid ? String(sid) : "";
  const exist = fwFindWin(bid);
  if (exist) { fwBringToFront(exist); return; }
  const now = Date.now();
  if (now - fwOpenAt < 600) return;
  fwOpenAt = now;
  fwlog("开窗请求:", bid, sid || "-");
  fwKeepBidAdd(bid); fwKeepSidAdd(sid);
  // 应用没在运行：先挂起启动，等场景出来再开窗
  let running = false;
  try { const app = fwApp(bid); const ps = app && fwCan(app, "processState") ? app.call("processState") : null; running = !!(ps && fwCan(ps, "isRunning") && ps.call("isRunning")); } catch (e) {}
  if (!running) {
    try {
      const appObj = fwK("UIApplication").call("sharedApplication");
      if (appObj && fwCan(appObj, "launchApplicationWithIdentifier:suspended:")) {
        appObj.call("launchApplicationWithIdentifier:suspended:", bid, true);
        fwlog("后台启动应用:", bid);
      }
    } catch (e) { fwlog("启动应用失败:", String(e)); }
  }
  fwDismissSwitcher();
  fwAcquire(bid, sid, 0);
}
function fwAcquire(bid, sid, tries) {
  if (!fwActive) return;
  if (fwFindWin(bid)) return;
  let scene = fwFindScene(bid);
  if (!scene && sid) scene = fwFindScene(sid);
  if (!scene) {
    if (tries < 28) { after(0.25, () => fwAcquire(bid, sid, tries + 1)); return; }
    fwlog("找不到场景，放弃:", bid);
    fwKeepBidDel(bid); fwKeepSidDel(sid);
    return;
  }
  const realSid = fwSceneID(scene);
  if (realSid) fwKeepSidAdd(realSid);
  fwSetSceneForeground(scene, true);
  after(0.18, () => {
    if (!fwActive || fwFindWin(bid)) return;
    const sc = fwFindScene(bid) || scene;
    fwEnsureLandscape(sc, bid, 0, () => {
      if (!fwActive || fwFindWin(bid)) return;
      fwCreateWin(bid, fwFindScene(bid) || sc, realSid || sid);
    });
  });
}
function fwCreateWin(bid, scene, sid) {
  try {
    if (!fwEnsureHost()) return;
    const m = fwSceneMetrics(scene);
    const sc = fwScreen();
    const ins = fwSafeInsets();
    const sz = fwWindowSize(m, sc);
    const cw = sz[0], ch = sz[1];
    const x = Math.round((sc[0] - cw) / 2);
    let y = Math.max(Math.round(ins[0]) + 10, Math.round(sc[1] * 0.12));
    if (y + ch > sc[1] - 8) y = Math.max(Math.round(ins[0]) + 4, sc[1] - ch - 8);
    const frame = [x, y, cw, ch];

    const st = { bid, scene, sid: sid || fwSceneID(scene), name: bid, metrics: m, maxed: false, normal: null, hungCorner: "", hangBase: null, tDrag: null, bDrag: false, bStart: null, bBase: null, bTy: 0, bDir: "", gDrag: null, mDrag: null, mini: false, miniSide: "", miniView: null, miniLabel: null, miniIcon: null, miniFrame: null, restore: null, _closing: false, assertion: null, pathVC: null, mode: "", controller: null, content: null, handle: null, sceneHandle: null, mgr: null, win: null };
    try { const app = fwApp(bid); const dn = app ? fwTry(() => app.call("displayName"), null) : null; if (dn) st.name = String(dn); } catch (e) {}
    if (!fwBuildChrome(st, frame)) { fwlog("构建窗口失败"); fwReleaseKeep(st); return; }
    const made = fwMakeContent(st);
    if (!made) { fwlog("无法创建内容视图:", bid); fwTry(() => st.win.call("removeFromSuperview")); fwReleaseKeep(st); return; }
    st.mode = made.mode; st.content = made.content; st.controller = made.controller || null; st.sceneHandle = made.handle || null; st.mgr = made.mgr || null;
    fwTry(() => st.content.call("setUserInteractionEnabled:", false));
    fwTry(() => st.stage.call("addSubview:", st.content));
    if (st.mode === "container") fwRefreshLayers(st);
    if (!fwRoot || !fwTry(() => { fwRoot.call("addSubview:", st.win); return true; }, false)) { fwlog("加入根视图失败"); fwReleaseKeep(st); return; }
    fwWins.push(st);
    st.gripsShown = true; st.gripHideLeft = FW_GRIP_AUTOHIDE;
    fwApplyStyle(st);
    fwLayoutWin(st);
    if (fwPref("keepAlive", true)) st.assertion = fwAssert(bid);
    if (fwPref("keyboard", true)) fwAttachKeyboard(st);
    fwlog("窗口已开:", st.name, "(" + bid + ")", "尺寸 " + cw + "x" + ch, made.mode, m.landscape ? "横屏" : "竖屏");
  } catch (e) { fwlog("开窗异常:", String(e)); }
}

// ============================================================================
//  八、手势入口（多任务卡片长按 / 主屏图标菜单）
// ============================================================================
function fwLayoutIDs(layout) {
  let bid = "", sid = "";
  const eat = (item) => {
    if (!item) return;
    try { if (!bid && fwCan(item, "bundleIdentifier")) { const b = item.call("bundleIdentifier"); if (b) bid = String(b); } } catch (e) {}
    try { if (!sid && fwCan(item, "uniqueIdentifier")) { const u = item.call("uniqueIdentifier"); if (u) sid = String(u); } } catch (e) {}
  };
  try { if (fwCan(layout, "allItems")) for (const it of fwIter(layout.call("allItems"))) { eat(it); if (bid && sid) break; } } catch (e) {}
  if (!bid) { try { if (fwCan(layout, "centerItem")) eat(layout.call("centerItem")); } catch (e) {} }
  if (!bid) { try { if (fwCan(layout, "floatingItem")) eat(layout.call("floatingItem")); } catch (e) {} }
  if (!bid) { try { for (const it of fwIter(fwTry(() => layout.call("valueForKey:", "_rolesToLayoutItemsMap"), null))) { eat(it); if (bid) break; } } catch (e) {} }
  return { bid, sid };
}
function fwOpenFromGesture(g) {
  if (!fwEnabled() || !g || !fwPref("cardGesture", true)) return;
  if (Number(fwTry(() => g.call("state"), 0)) !== 1) return;
  const v = fwTry(() => g.call("view"), null); if (!v) return;
  let layout = null;
  try { if (fwCan(v, "appLayout")) layout = v.call("appLayout"); } catch (e) {}
  let cur = v;
  for (let i = 0; !layout && i < 14 && cur; i++) {
    if (fwCan(cur, "appLayout")) { layout = fwTry(() => cur.call("appLayout"), null); if (layout) break; }
    cur = fwTry(() => cur.call("superview"), null);
  }
  if (!layout) { fwlog("长按: 未找到 appLayout"); return; }
  const ids = fwLayoutIDs(layout);
  if (!ids.bid) { fwlog("长按: 未找到 bundleID"); return; }
  fwlog("卡片长按:", ids.bid, ids.sid || "");
  fwOpenApp(ids.bid, ids.sid);
}
let fwCardRefs = [];               // 最近挂过长按的卡片（gesture name 不可用时的兜底去重）
function fwCardRefsHas(view) {
  for (let i = fwCardRefs.length - 1; i >= 0; i--) {
    const r = fwCardRefs[i];
    if (!r) continue;
    if (r === view || fwSame(r, view)) return true;
  }
  return false;
}
function fwCardRefsAdd(view) {
  fwCardRefs = fwCardRefs.filter(r => fwTry(() => !!r.call("superview"), false));
  for (let i = fwCardRefs.length - 1; i >= 0; i--) if (fwCardRefs[i] === view) { fwCardRefs.splice(i, 1); break; }
  fwCardRefs.push(view);
  if (fwCardRefs.length > 16) fwCardRefs.shift();
}
function fwCardHasGesture(view) {
  if (fwCardRefsHas(view)) return true;
  for (const g of fwIter(fwTry(() => view.call("gestureRecognizers"), null))) {
    if (String(fwTry(() => g.call("name"), "") || "") === "fw.open") return true;
  }
  return false;
}
function fwAttachCard(view) {
  if (!view || !fwEnabled() || !fwPref("cardGesture", true)) return;
  if (fwCardHasGesture(view)) return;
  const k = fwK("UILongPressGestureRecognizer"); if (!k || !fwTarget) return;
  const g = fwTry(() => k.call("alloc").call("initWithTarget:action:", fwTarget, "fwOpenFromCard:"), null);
  if (!g) return;
  fwTry(() => g.call("setMinimumPressDuration:", 0.45));
  fwTry(() => g.call("setAllowableMovement:", 22));
  fwTry(() => g.call("setName:", "fw.open"));
  if (fwDelegate) fwTry(() => g.call("setDelegate:", fwDelegate));
  if (fwTry(() => { view.call("addGestureRecognizer:", g); return true; }, false)) fwCardRefsAdd(view);
}
function fwScanCards() {
  if (!fwEnabled() || !fwPref("cardGesture", true)) return;
  for (const cn of ["SBFluidSwitcherItemContainer", "SBAppSwitcherPageView"]) {
    for (const v of fwIter(fwTry(() => views(cn), []))) fwTry(() => fwAttachCard(v));
  }
}
function fwShortcutHandle(item, explicitBid) {
  if (!fwEnabled()) return false;
  let type = ""; try { type = String(item.call("type") || ""); } catch (e) {}
  if (type !== FW_SHORTCUT_TYPE && type !== FW_MW_SHORTCUT_TYPE) return false;
  let bid = explicitBid ? String(explicitBid) : "";
  if (!bid) { try { bid = String(item.call("bundleIdentifierToLaunch") || ""); } catch (e) {} }
  if (!bid) return false;
  fwlog("图标菜单开窗:", bid);
  after(0.2, () => fwOpenApp(bid, ""));
  return true;
}

// ============================================================================
//  九、钩子
// ============================================================================
function fwHook(clsName, sel, fn) { try { return hook(clsName, sel, fn); } catch (e) { return false; } }
function fwInstallHooks() {
  if (fwHooksOn) return; fwHooksOn = true;
  // --- 保持被托管场景在前台（避免转到后台后画面停住/被挂起） ---
  fwHook("UIMutableApplicationSceneSettings", "setDeactivationReasons:", (self, orig, reasons) => {
    if ((fwKeepBids.length || fwKeepSids.length) && Number(reasons) !== 0) {
      const id = fwSettingsIdentifier(self);
      if (id && fwShouldKeep(id)) return orig(0);
    }
    return orig(reasons);
  });
  fwHook("FBScene", "updateSettings:withTransitionContext:completion:", (self, orig, settings, ctx, completion) => {
    if (fwKeepBids.length || fwKeepSids.length) {
      const patched = fwPatchManagedSettings(self, settings);
      if (patched !== settings) return orig(patched, ctx, completion);
    }
    return orig(settings, ctx, completion);
  });
  fwHook("FBScene", "updateSettings:withTransitionContext:", (self, orig, settings, ctx) => {
    if (fwKeepBids.length || fwKeepSids.length) {
      const patched = fwPatchManagedSettings(self, settings);
      if (patched !== settings) return orig(patched, ctx);
    }
    return orig(settings, ctx);
  });
  fwHook("_UISceneHostingActivationStateHostComponent", "setForeground:", (self, orig, fg) => {
    if (!fg && (fwKeepBids.length || fwKeepSids.length)) {
      let sid = "";
      try {
        const hs = self.call("hostScene");
        if (hs) {
          const p = fwTry(() => hs.call("persistentIdentifier"), null); if (p && typeof p === "string") sid = p;
          if (!sid) { const t = fwTry(() => hs.call("identityToken"), null); if (t) { const v = fwTry(() => t.call("identifier"), null); if (v && typeof v === "string") sid = v; } }
        }
      } catch (e) {}
      if (sid ? fwShouldKeep(sid) : !!fwKeepBids.length) return orig(true);
    }
    return orig(fg);
  });
  // --- 宿主窗口不抢键盘焦点（键盘留给小窗里的应用） ---
  fwHook("SBKeyboardFocusCoordinator", "shouldAllowInteractionTrackingKeyboardFocusUpdateForWindow:", (self, orig, win) => {
    if (fwHost && fwSame(win, fwHost)) return false;
    return orig(win);
  });
  fwHook("SpringBoard", "_systemShellAllowsInteractionTrackingKeyboardFocusUpdateForWindow:", (self, orig, win) => {
    if (fwHost && fwSame(win, fwHost)) return false;
    return orig(win);
  });
  // --- 多任务卡片：补挂我们自己的长按；并接管 MilkyWay 自己的长按 ---
  for (const cname of ["SBFluidSwitcherItemContainer", "SBAppSwitcherPageView"]) {
    fwHook(cname, "didMoveToWindow", (self, orig) => { const r = orig(); fwTry(() => fwAttachCard(self)); return r; });
    fwHook(cname, "layoutSubviews", (self, orig) => { const r = orig(); if (fwEnabled() && fwPref("cardGesture", true) && !fwCardHasGesture(self)) fwTry(() => fwAttachCard(self)); return r; });
    fwHook(cname, "mw_longPressAction:", (self, orig, gesture) => {
      if (fwEnabled() && fwPref("cardGesture", true)) { fwTry(() => fwOpenFromGesture(gesture)); return; }
      return orig(gesture);
    });
  }
  // --- 图层变化时刷新（图层容器路线） ---
  fwHook("FBSceneLayerManager", "_setLayers:", (self, orig, layers) => {
    const r = orig();
    for (const st of fwWins.slice()) {
      if (st.mode !== "container") continue;
      const lm = fwTry(() => st.scene.call("layerManager"), null);
      if (fwSame(lm, self)) fwTry(() => fwRefreshLayers(st));
    }
    return r;
  });
  // --- 应用退出时清窗口 ---
  fwHook("SBApplication", "_didExitWithContext:", (self, orig, ctx) => {
    try { const bid = String(fwTry(() => self.call("bundleIdentifier"), "") || ""); if (bid) fwCloseApp(bid); } catch (e) {}
    return orig(ctx);
  });
  // --- 主屏图标菜单：新增“小窗打开”，并接管 MilkyWay 的“Open in Window” ---
  fwHook("SBIconView", "applicationShortcutItems", (self, orig) => {
    const o = orig();
    if (!fwEnabled() || !fwPref("iconMenu", true)) return o;
    try {
      let appID = "";
      if (fwCan(self, "applicationBundleIdentifier")) appID = String(self.call("applicationBundleIdentifier") || "");
      if (!appID && fwCan(self, "applicationBundleIdentifierForShortcuts")) appID = String(self.call("applicationBundleIdentifierForShortcuts") || "");
      if (!appID) return o;
      const ik = fwK("SBSApplicationShortcutItem"); if (!ik) return o;
      const item = fwTry(() => ik.call("alloc").call("init"), null); if (!item) return o;
      fwTry(() => item.call("setLocalizedTitle:", "小窗打开"));
      fwTry(() => item.call("setType:", FW_SHORTCUT_TYPE));
      fwTry(() => item.call("setBundleIdentifierToLaunch:", appID));
      const arr = fwIter(o).filter(it => String(fwTry(() => it.call("type"), "") || "") !== FW_MW_SHORTCUT_TYPE);
      arr.push(item);
      return arr;
    } catch (e) { return o; }
  });
  fwHook("SBHIconViewApplicationShortcutsContextMenuProvider", "shouldActivateApplicationShortcutItem:atIndex:forIconView:", (self, orig, item, idx, iconView) => {
    if (fwTry(() => fwShortcutHandle(item, ""), false)) return false;
    return orig(item, idx, iconView);
  });
  fwHook("+SBHIconViewApplicationShortcutsContextMenuProvider", "activateShortcut:withBundleIdentifier:forIconView:", (self, orig, item, bid, iconView) => {
    if (fwTry(() => fwShortcutHandle(item, bid), false)) return;
    return orig(item, bid, iconView);
  });
}

// ============================================================================
//  十、偏好变化 / 启动
// ============================================================================
function fwOnPrefsChanged() {
  try {
    if (!fwEnabled()) { fwCloseAll(); return; }
    if (!fwHost) fwEnsureHost();
    for (const st of fwWins.slice()) { fwApplyStyle(st); fwLayoutWin(st); }
    fwScanCards();
  } catch (e) { fwlog("偏好更新异常:", String(e)); }
}
function fwBoot() {
  if (fwBooted) return;
  fwBooted = true;
  fwActive = true;
  if (!fwBuildClasses()) { fwlog("自建类失败：本包需要 jinsb 常驻运行时"); return; }
  fwInstallHooks();
  try { onPrefs(() => fwOnPrefsChanged()); } catch (e) {}
  try { onSwitch(on => { fwActive = !!on; if (!on) fwCloseAll(); else { fwEnsureHost(); fwScanCards(); } }); } catch (e) {}
  after(0.12, () => { if (fwEnabled()) { fwEnsureHost(); fwScanCards(); } });
  // 下角弧形白条自动隐藏检查（每秒）
  every(1.0, () => fwGripAutoTick());
  // 保活：每秒把托管场景拉回前台
  every(1.0, () => {
    if (!fwEnabled() || !fwWins.length || !fwPref("keepAlive", true)) return;
    for (const st of fwWins.slice()) {
      try { const sc = fwFindScene(st.bid) || st.scene; if (sc) { st.scene = sc; fwSetSceneForeground(sc, true); } } catch (e) {}
      fwFollowOrientation(st);
    }
  });
  fwlog("小窗 Pro " + FW_VERSION + " 已加载（独立引擎 · 不依赖 MilkyWay）· iOS " + ((device && device.system) || "?") + " · " + ((device && device.model) || "?"));
  if (fwTry(() => !!cls("MWWindowView"), false)) fwlog("检测到内置 MilkyWay 仍启用：长按入口已被本包接管；建议到 Tweaks 关闭 MilkyWay 以免两套手势并存");
}

if (typeof newClass !== "function") {
  try { log("[小窗] 未检测到常驻运行时（缺少 newClass）。请在 jinsb 设置里保持“Stay without jinsb（离开 jinsb 仍运行）”开启后再 Inject。"); } catch (e) {}
} else {
  fwBoot();
}
