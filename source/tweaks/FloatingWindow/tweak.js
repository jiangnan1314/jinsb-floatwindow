// ============================================================================
//  小窗 Pro 3.0 · 按 AOSPFreeForm（wushidia/AOSPFreeForm）HyperOS 原版核心逻辑适配 jinsb
//  运行在 jinsb 的常驻脚本运行时里（SpringBoard 进程），不依赖内置 MilkyWay。
// ============================================================================
const FW_VERSION = "3.0.0";
// AOSPFreeForm · HyperOS 原版窗口参数（Controls.kt / FloatingTask.kt，dp≈pt）
const FW_AF_CAPTION_H = 60;              // captionHeight = min(60dp, logical.height/3)
const FW_AF_TOP_RATIO = 26 / 42;         // topSpace = captionSpace * 26/42
const FW_AF_TOP_EXT = 6;                 // TOP 命中区向上外扩
const FW_AF_BOT_EXT = 11;                // BOTTOM 命中区向下外扩
const FW_AF_SIDE_EXT = 11;               // LEFT/RIGHT 命中区横向外扩
const FW_AF_SIDE_W = 40;                 // LEFT/RIGHT 命中区宽度
const FW_AF_PAD_MAX = 68;                // BOTTOM 命中区左右缩进上限
const FW_AF_PAD_MIN_W = 70;
const FW_AF_SLOP = 8;                    // 拖动判定 slop
const FW_AF_MINI_SCALE = 0.25;           // MINI 最大缩放比
const FW_AF_MINI_EDGE = 6;               // MINI 距安全区边缘
const FW_AF_MINI_GAP = 17;               // 多个 MINI 之间的纵向间距
const FW_AF_BUBBLE_D = 64;               // PINNED 贴边气泡尺寸
const FW_AF_BUBBLE_EXPOSE = 24;          // 气泡露在屏幕内的宽度（右 x=W-24，左 x=-40）
const FW_AF_PIN_INWARD = 28;             // 气泡向内拖超过此距离恢复
const FW_AF_FLING = 1000;                // 轻甩阈值 px/s
const FW_AF_MINI_FLING = 1500;           // MINI 上甩关闭阈值
const FW_AF_PIN_VEL = 363.63;            // 甩边收纳速度阈值
const FW_AF_MENU_TAP = 35;               // 顶栏中心 ±35 点击弹出菜单
const FW_AF_DOUBLE_MS = 220;             // MINI 双击判定窗口
const FW_AF_CORNER_SPAN = 80;            // 下角白色弧线角度
const FW_AF_CORNER_STROKE = 5;           // 下角白色弧线粗细
const FW_AF_CORNER_AUTOHIDE = 3;         // 弧线提示无触摸自动隐藏秒数
const FW_AF_RADIUS = 18;                 // NORMAL 小窗圆角
const FW_MIN_W = 140;                    // 窗口最小宽度
const FW_WIN_ASPECT = 2.1;               // 取不到自然 scene 尺寸时的回退竖屏比例
const FW_WIN_ASPECT_LAND = 2.0;          // 横屏回退比例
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
  if (kind === 6) return fwAfSpring(t, 0.95, 0.38);    // AOSPFreeForm 默认弹簧（秒）
  if (kind === 7) return fwAfSpring(t, 0.85, 0.55);    // AOSPFreeForm 位置弹簧（秒）
  if (kind === 8) return fwAfSine(t / 0.2);            // AOSPFreeForm 弧线淡入（秒）
  if (kind === 9) return fwAfSpring(t, 0.95, 0.25);    // AOSPFreeForm 按压弹簧（秒）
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
  } else if (kind === "grip") {
    const a = fwClamp(f[0], 0, 1);
    st.afCorner = a;
    if (st.arcL) fwTry(() => st.arcL.call("setOpacity:", a));
    if (st.arcR) fwTry(() => st.arcR.call("setOpacity:", a));
  } else if (kind === "cornerHold") {
    st.afHold = fwClamp(f[0], 0, 1);
    fwLayoutWin(st);
  } else if (kind === "preview") {
    const a = fwClamp(f[0], 0, 1);
    if (!st.previewView && fwRoot) {
      const v = fwNewView([0, 0, fwScreen()[0], fwScreen()[1]]);
      if (v) {
        fwTry(() => v.call("setBackgroundColor:", fwColor([196, 196, 196, 0.30])));
        fwTry(() => v.call("setUserInteractionEnabled:", false));
        fwTry(() => v.call("setHidden:", true));
        fwTry(() => fwRoot.call("addSubview:", v));
        st.previewView = v;
      }
    }
    if (st.previewView) {
      fwTry(() => st.previewView.call("setHidden:", a < 0.01));
      fwTry(() => st.previewView.call("setAlpha:", a));
      const sc = fwScreen(), inset = 24 * (1 - a);
      fwTry(() => st.previewView.call("setFrame:", [inset, inset * 1.5, sc[0] - inset * 2, sc[1] - inset * 3]));
      fwTry(() => st.previewView.call("layer").call("setCornerRadius:", 32));
    }
  } else if (kind === "fade") {
    if (st.surface) fwTry(() => st.surface.call("setAlpha:", fwClamp(f[0], 0, 1)));
  }
}
function fwAnimCurrent(st, kind) {
  if (kind === "mini" && st && st.miniView) return fwTry(() => st.miniView.call("frame"), [0, 0, FW_AF_BUBBLE_D, FW_AF_BUBBLE_D]);
  if (kind === "grip" && st && st.arcL) return [Number(fwTry(() => st.arcL.call("opacity"), st.afCorner || 0)) || 0, 0, 0, 0];
  if (kind === "cornerHold" && st) return [st.afHold || 0, 0, 0, 0];
  if (kind === "preview" && st && st.previewView) return [Number(fwTry(() => st.previewView.call("alpha"), 0)) || 0, 0, 0, 0];
  if (kind === "fade" && st && st.surface) return [Number(fwTry(() => st.surface.call("alpha"), 1)) || 0, 0, 0, 0];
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
    const q = p >= 1 ? 1 : (a.ease >= 6 ? fwEase(a.elapsed, a.ease) : fwEase(p, a.ease));
    const f = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) f[i] = a.from[i] + (a.to[i] - a.from[i]) * q;
    fwAnimApply(a.st, a.kind, f);
    if (p >= 1) {
      fwAnims.splice(fwAnims.indexOf(a), 1);
      if (a.onDone) fwTry(() => a.onDone());
    }
  }
  fwAfFollowTick(step);
  if (!fwAnims.length && !fwAfHasFollow()) {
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
  return fwAfHitTest(point, ev);
}

// ============================================================================
//  三、自建类（窗口 / 根视图 / 手势目标 / 手势代理）
// ============================================================================
function fwBuildClasses() {
  const tcls = fwTry(() => newClass("FWTarget", "NSObject", {
    "fwOpenFromCard:": ["v@:@", (self, orig, g) => { fwTry(() => fwOpenFromGesture(g)); }],
    "fwAfTopPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfOnTopPan(g)); }],
    "fwAfBottomPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfOnBottomPan(g)); }],
    "fwAfGripPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfOnGripPan(g)); }],
    "fwAfMiniPan:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfOnMiniPan(g)); }],
    "fwAfBubblePan:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfOnBubblePan(g)); }],
    "fwAfMenuFull:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfMenuAction("FULL")); }],
    "fwAfMenuMini:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfMenuAction("MINI")); }],
    "fwAfMenuPin:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfMenuAction("PIN")); }],
    "fwAfMenuClose:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfMenuAction("CLOSE")); }],
    "fwAfMenuDismiss:": ["v@:@", (self, orig, g) => { fwTry(() => fwAfMenuAction("DISMISS")); }],
    "fwDisplayTick:": ["v@:@", (self, orig, link) => { fwTry(() => fwDisplayTick(link)); }],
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

// AOSPFreeForm HyperOS：五类命中区 + 装饰视图（顶/底 caption 提示、下角弧线、预览高亮、MINI 覆盖）
function fwAfNewLayer() {
  const k = fwK("CAShapeLayer");
  let sh = fwTry(() => k.call("alloc").call("init"), null);
  if (!sh) sh = fwTry(() => k.call("layer"), null);
  if (!sh) return null;
  fwTry(() => sh.call("setFillColor:", fwColor([0, 0, 0, 0]).call("CGColor")));
  fwTry(() => sh.call("setStrokeColor:", fwColor([255, 255, 255, 0.97]).call("CGColor")));
  fwTry(() => sh.call("setLineWidth:", FW_AF_CORNER_STROKE));
  fwTry(() => sh.call("setLineCap:", "round"));
  fwTry(() => sh.call("setLineJoin:", "round"));
  fwTry(() => sh.call("setShadowOpacity:", 0.32));
  fwTry(() => sh.call("setShadowRadius:", 3));
  fwTry(() => sh.call("setShadowOffset:", [0, 1]));
  fwTry(() => sh.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
  return sh;
}
function fwBuildChrome(st, frame) {
  const W = frame[2], H = frame[3];
  const card = fwNewView(frame);
  if (!card) return null;
  fwTry(() => card.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => card.call("setClipsToBounds:", false));
  fwTry(() => card.call("setUserInteractionEnabled:", true));
  const surface = fwNewView([0, 0, W, H]);
  fwTry(() => surface.call("setClipsToBounds:", true));
  const stage = fwNewView([0, 0, W, H]);
  fwTry(() => stage.call("setClipsToBounds:", true));
  fwTry(() => stage.call("setUserInteractionEnabled:", true));
  // 装饰层（弧线、MINI 图标覆盖、MINI 白边）浮在画面上，不参与命中
  const decor = fwNewView([0, 0, W, H]);
  fwTry(() => decor.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => decor.call("setClipsToBounds:", false));
  fwTry(() => decor.call("setUserInteractionEnabled:", false));
  const arcL = fwAfNewLayer(), arcR = fwAfNewLayer();
  if (arcL) fwTry(() => decor.call("layer").call("addSublayer:", arcL));
  if (arcR) fwTry(() => decor.call("layer").call("addSublayer:", arcR));
  // MINI 态图标覆盖（白色圆角边框 + 真图标，禁触）
  const miniCover = fwNewView([0, 0, W, H]);
  fwTry(() => miniCover.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  fwTry(() => miniCover.call("setClipsToBounds:", true));
  fwTry(() => miniCover.call("setUserInteractionEnabled:", false));
  fwTry(() => miniCover.call("setHidden:", true));
  const miniIcon = null;
  // 五类命中视图（透明、随窗口几何更新 frame）
  function hitView(action) {
    const v = fwNewView([0, 0, 1, 1]);
    fwTry(() => v.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
    fwTry(() => v.call("setUserInteractionEnabled:", true));
    fwAddPan(v, action);
    return v;
  }
  const hitTop = hitView("fwAfTopPan:"), hitBottom = hitView("fwAfBottomPan:");
  const hitLeft = hitView("fwAfGripPan:"), hitRight = hitView("fwAfGripPan:");
  fwTry(() => surface.call("addSubview:", stage));
  fwTry(() => surface.call("addSubview:", decor));
  fwTry(() => decor.call("addSubview:", miniCover));
  fwTry(() => card.call("addSubview:", surface));
  fwTry(() => card.call("addSubview:", hitTop));
  fwTry(() => card.call("addSubview:", hitBottom));
  fwTry(() => card.call("addSubview:", hitLeft));
  fwTry(() => card.call("addSubview:", hitRight));
  // MINI 态整个窗口可点击/拖动（只有 MINI 态命中 card）
  fwAddPan(card, "fwAfMiniPan:");
  st.win = card; st.surface = surface; st.stage = stage; st.decor = decor;
  st.arcL = arcL; st.arcR = arcR; st.miniCover = miniCover; st.miniCoverIcon = miniIcon;
  st.hitTop = hitTop; st.hitBottom = hitBottom; st.hitLeft = hitLeft; st.hitRight = hitRight;
  st.winMode = "NORMAL"; st.fromMode = "NORMAL"; st.right = false;
  st.afNormal = frame.slice(); st.afGoal = frame.slice(); st.afOrigin = frame.slice();
  st.afDown = [0, 0]; st.afDragging = false; st.afVel = [0, 0];
  st.afBorder = 0; st.afCover = 0; st.afCorner = 0; st.afHold = 0;
  st.afCornerRight = true; st.afMiniCandidate = false; st.afHapticFull = 0;
  st.afDownAt = 0; st.afFollow = null; st.afMenu = null; st.previewView = null;
  st.gripsShown = true; st.gripHideLeft = FW_AF_CORNER_AUTOHIDE;
  return st.win;
}
let fwIconCache = {};
function fwIconImage(bid) {
  if (!bid) return null;
  if (Object.prototype.hasOwnProperty.call(fwIconCache, bid)) return fwIconCache[bid];
  let img = null;
  const S = FW_AF_BUBBLE_D;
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
// PINNED 贴边气泡（64x64 白色圆角 9pt，真实应用图标铺满）
function fwStyleMini(st) {
  if (!st || !st.miniView) return;
  const layer = fwTry(() => st.miniView.call("layer"), null);
  const sh = !!fwPref("shadowOn", true);
  const S = FW_AF_BUBBLE_D;
  fwTry(() => st.miniView.call("setBackgroundColor:", fwColor([0, 0, 0, 0])));
  if (layer) {
    fwTry(() => layer.call("setCornerRadius:", 9));
    fwTry(() => layer.call("setBorderWidth:", 0));
    fwTry(() => layer.call("setShadowOpacity:", sh ? 0.38 : 0));
    fwTry(() => layer.call("setShadowRadius:", 10));
    fwTry(() => layer.call("setShadowOffset:", [0, 4]));
    if (sh) fwTry(() => layer.call("setShadowColor:", fwK("UIColor").call("blackColor").call("CGColor")));
  }
  if (st.miniIcon) {
    fwTry(() => st.miniIcon.call("setFrame:", [0, 0, S, S]));
    fwTry(() => st.miniLabel && st.miniLabel.call("setHidden:", true));
    return;
  }
  const c = fwStyle();
  fwTry(() => st.miniView.call("setBackgroundColor:", fwColor(c.surface)));
  if (st.miniLabel) fwTry(() => st.miniLabel.call("setTextColor:", fwColor([255, 255, 255, 1])));
}
function fwEnsureMini(st) {
  if (st.miniView) return st.miniView;
  const S = FW_AF_BUBBLE_D;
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
  fwAddPan(v, "fwAfBubblePan:");
  st.miniView = v; st.miniIcon = icon; st.miniLabel = label;
  fwStyleMini(st);
  return v;
}
function fwApplyStyle(st) {
  if (!st || !st.win) return;
  const c = fwStyle();
  const r = st.winMode === "MINI" ? 12 : st.winMode === "PINNED" ? 9 : FW_AF_RADIUS;
  fwTry(() => st.surface.call("setBackgroundColor:", fwColor(c.surface)));
  fwTry(() => st.surface.call("layer").call("setCornerRadius:", r));
  fwTry(() => st.surface.call("layer").call("setBorderWidth:", st.afBorder > 0.01 ? 1 : 0));
  const bc = st.afBorder > 0.01 ? fwColor([255, 255, 255, 0.85]) : fwColor(c.border);
  if (bc) fwTry(() => st.surface.call("layer").call("setBorderColor:", bc.call("CGColor")));
  for (const sc of [st.arcL, st.arcR]) {
    if (!sc) continue;
    fwTry(() => sc.call("setStrokeColor:", fwColor([255, 255, 255, 0.97]).call("CGColor")));
    fwTry(() => sc.call("setLineWidth:", FW_AF_CORNER_STROKE + st.afHold));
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
  const sc = fwScreen();
  const r = st.winMode === "MINI" ? 12 : st.winMode === "PINNED" ? 9 : FW_AF_RADIUS;
  fwTry(() => st.surface.call("setFrame:", [0, 0, W, H]));
  fwTry(() => st.surface.call("layer").call("setCornerRadius:", r));
  fwTry(() => st.stage.call("setFrame:", [0, 0, W, H]));
  fwTry(() => st.decor.call("setFrame:", [0, 0, W, H]));
  // 命中区按 Controls.changed() 的 HyperOS 规则随当前可见框更新
  const hr = fwAfHitRects(st, [0, 0, W, H]);
  fwTry(() => st.hitTop.call("setFrame:", hr.TOP));
  fwTry(() => st.hitLeft.call("setFrame:", hr.LEFT));
  fwTry(() => st.hitRight.call("setFrame:", hr.RIGHT));
  fwTry(() => st.hitBottom.call("setFrame:", hr.BOTTOM));
  const active = st.winMode === "NORMAL" && !st.maxed && !st._closing;
  for (const v of [st.hitTop, st.hitLeft, st.hitRight, st.hitBottom]) {
    fwTry(() => v.call("setHidden:", !active));
    fwTry(() => v.call("setUserInteractionEnabled:", active));
  }
  // 下角白色弧线：与圆角同心、按住时半径与线宽略增
  const radius = r + 2 + st.afHold * 3, half = FW_AF_CORNER_SPAN / 2;
  const pL = fwArcPath(r, FW_AF_CORNER_STROKE - r, radius, 135 - half, 135 + half);
  const pR = fwArcPath(FW_AF_CORNER_STROKE - r, FW_AF_CORNER_STROKE - r, radius, 45 - half, 45 + half);
  if (pL) fwTry(() => st.arcL && st.arcL.call("setPath:", pL));
  if (pR) fwTry(() => st.arcR && st.arcR.call("setPath:", pR));
  const arcA = active ? fwClamp(st.afCorner, 0, 1) : 0;
  fwTry(() => st.arcL && st.arcL.call("setOpacity:", arcA));
  fwTry(() => st.arcR && st.arcR.call("setOpacity:", arcA));
  // MINI 覆盖层：白色圆角边框 + 真图标，禁触
  const cov = st.winMode === "MINI" ? 1 : fwClamp(st.afCover, 0, 1);
  fwTry(() => st.miniCover.call("setFrame:", [0, 0, W, H]));
  fwTry(() => st.miniCover.call("setAlpha:", cov));
  fwTry(() => st.miniCover.call("setHidden:", cov < 0.01));
  fwTry(() => st.miniCover.call("layer").call("setCornerRadius:", r));
  fwTry(() => st.miniCover.call("layer").call("setBorderWidth:", st.afBorder > 0.01 ? 2 : 0));
  if (st.afBorder > 0.01) fwTry(() => st.miniCover.call("layer").call("setBorderColor:", fwColor([255, 255, 255, 0.9]).call("CGColor")));
  if (st.miniCoverIcon) fwTry(() => st.miniCoverIcon.call("setFrame:", [(W - Math.min(56, W * 0.88)) / 2, (H - Math.min(56, H * 0.88)) / 2, Math.min(56, W * 0.88), Math.min(56, H * 0.88)]));
  // NORMAL/全屏允许应用内交互；MINI/PINNED 禁触
  const touch = st.winMode === "NORMAL";
  fwTry(() => st.stage.call("setUserInteractionEnabled:", touch));
  fwTry(() => st.content && st.content.call("setUserInteractionEnabled:", touch));
  if (st.content) {
    const m = st.metrics || { refW: 1, refH: 1, dispW: 1, dispH: 1, angle: 0 };
    // 等比缩放完整显示（aspect fit），不裁切界面
    const k = Math.min(W / Math.max(1, m.dispW), H / Math.max(1, m.dispH));
    const a = m.angle || 0, cos = Math.cos(a), sin = Math.sin(a);
    fwTry(() => st.content.call("setBounds:", [0, 0, m.refW, m.refH]));
    fwTry(() => st.content.call("setCenter:", [W / 2, H / 2]));
    fwTry(() => st.content.call("setTransform:", [k * cos, k * sin, -k * sin, k * cos, 0, 0]));
  }
  if (st.winMode !== "PINNED" && fwPref("shadowOn", true)) {
    const sk = Math.round(W) + "x" + Math.round(H) + "/" + r;
    if (st._shadowKey !== sk) {
      st._shadowKey = sk;
      const bp = fwK("UIBezierPath");
      if (bp) fwTry(() => st.win.call("layer").call("setShadowPath:", fwTry(() => bp.call("bezierPathWithRoundedRect:cornerRadius:", [0, 0, W, H], r).call("CGPath"), null)));
    }
  }
}
// ============================================================================
//  AOSPFreeForm · HyperOS 原版核心窗口逻辑（Controls.kt / Motion.kt / FloatingTask.kt）
//  NORMAL / MINI / PINNED 三态；五类命中区；弹簧跟手与过渡曲线全部对齐源码
// ============================================================================
function fwAfMix(a, b, f) { return a + (b - a) * f; }
function fwAfSine(t) { return Math.sin(fwClamp(t, 0, 1) * Math.PI * 0.5); }
function fwAfFriction(d, m) {
  const u = Math.min(Math.abs(d) / Math.max(1, m), 1);
  return (d < 0 ? -1 : d > 0 ? 1 : 0) * m * u * (1 - u + u * u / 3);
}
function fwAfSpring(sec, damping, response) {
  const x = sec * 2 * Math.PI / response;
  const b = Math.sqrt(Math.max(0, 1 - damping * damping));
  const tail = b === 0 ? 1 + x : Math.cos(x * b) + damping * Math.sin(x * b) / b;
  return 1 - Math.exp(-damping * x) * tail;
}
// Follow：response=0.15s、damping=0.86 弹簧跟手，按真实帧间隔子步积分（≤4ms）
function fwAfFollowMove(st, goal) {
  if (!st || !st.win) return;
  if (!st.afFollow) st.afFollow = { box: fwAfFrame(st).slice(), goal: goal.slice(), v: [0, 0, 0, 0] };
  st.afFollow.goal = goal.slice();
  if (!fwAnims.length) fwAnimStart();
}
function fwAfHasFollow() { return fwWins.some(st => !!st.afFollow); }
function fwAfFollowStop(st) { if (st) st.afFollow = null; }
function fwAfFollowTick(dt) {
  for (const st of fwWins) {
    const f = st.afFollow; if (!f) continue;
    const frequency = 2 * Math.PI / 0.15, stiffness = frequency * frequency, damping = 2 * 0.86 * frequency;
    let left = fwClamp(Number(dt) || 0.016, 0.001, 0.064);
    while (left > 0) {
      const h = Math.min(left, 0.004);
      for (let i = 0; i < 4; i++) {
        f.v[i] += h * (stiffness * (f.goal[i] - f.box[i]) - damping * f.v[i]);
        f.box[i] += h * f.v[i];
      }
      left -= h;
    }
    if (f.v.every(v => Math.abs(v) < 1) && f.goal.every((g, i) => Math.abs(g - f.box[i]) < 0.5)) {
      st.afFollow = null;
      fwTry(() => st.win.call("setFrame:", f.goal));
      fwLayoutWin(st);
    } else {
      fwTry(() => st.win.call("setFrame:", f.box));
      fwLayoutWin(st);
    }
  }
}
function fwAfFrame(st) {
  return fwTry(() => st.win.call("frame"), null) || (st.afNormal || [0, 0, 140, 300]).slice();
}
function fwAfSafe() {
  const sc = fwScreen(), ins = fwSafeInsets();
  const t = Math.round(ins[0] || 0), r = Math.round(ins[1] || 0), b = Math.round(ins[2] || 0), l = Math.round(ins[3] || 0);
  return [l, t, sc[0] - r, sc[1] - b];
}
function fwAfContentScale(st, W, H) {
  const m = st.metrics || {};
  return Math.min(W / Math.max(1, m.dispW || W), H / Math.max(1, m.dispH || H));
}
function fwAfCaption(st, f) {
  const m = st.metrics || {};
  const lh = Math.max(1, m.dispH || f[3]);
  const ch = Math.min(FW_AF_CAPTION_H, lh / 3);
  const space = ch * fwAfContentScale(st, f[2], f[3]) * (1 - st.afBorder);
  return [space * FW_AF_TOP_RATIO, space * (1 - FW_AF_TOP_RATIO)];
}
// Controls.changed()：TOP / LEFT / RIGHT / BOTTOM 命中区，后添加者减去已占区域
function fwAfHitRects(st, f, absolute) {
  const ox = absolute ? f[0] : 0, oy = absolute ? f[1] : 0;
  const W = f[2], H = f[3];
  const sp = fwAfCaption(st, f), topSpace = sp[0], bottomSpace = sp[1];
  const pad = Math.min(FW_AF_PAD_MAX, Math.max(0, (W - FW_AF_PAD_MIN_W) / 2));
  const cornerTop = H - bottomSpace;
  return {
    TOP: [ox, oy - FW_AF_TOP_EXT, W, FW_AF_TOP_EXT + topSpace],
    LEFT: [ox - FW_AF_SIDE_EXT, oy + cornerTop, FW_AF_SIDE_W + FW_AF_SIDE_EXT, bottomSpace + FW_AF_BOT_EXT],
    RIGHT: [ox + W - FW_AF_SIDE_W, oy + cornerTop, FW_AF_SIDE_W + FW_AF_SIDE_EXT, bottomSpace + FW_AF_BOT_EXT],
    BOTTOM: [ox + pad, oy + H - bottomSpace, Math.max(1, W - pad * 2), bottomSpace + FW_AF_BOT_EXT]
  };
}
function fwAfInRect(x, y, r) { return !!r && x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]; }
function fwAfMiniScale(st) {
  const m = st.metrics || {}, s = fwAfSafe();
  const lw = Math.max(1, m.dispW || st.afNormal[2]), lh = Math.max(1, m.dispH || st.afNormal[3]);
  return Math.min(FW_AF_MINI_SCALE, (s[2] - s[0]) * 0.46 / lw, (s[3] - s[1]) * 0.55 / lh);
}
function fwAfMiniBox(st, onRight, top) {
  const s = fwAfSafe(), m = st.metrics || {}, k = fwAfMiniScale(st);
  const w = Math.max(1, (m.dispW || st.afNormal[2]) * k), h = Math.max(1, (m.dispH || st.afNormal[3]) * k);
  const x = onRight ? s[2] - FW_AF_MINI_EDGE - w : s[0] + FW_AF_MINI_EDGE;
  const maxTop = Math.max(s[1], s[3] - FW_AF_MINI_GAP - h);
  let y = fwClamp(Number(top) || s[1], s[1], maxTop);
  for (const o of fwWins) {
    if (o === st || o.winMode !== "MINI") continue;
    const of = fwAfFrame(o);
    if (y < of[1] + of[3] && y + h > of[1]) y = of[1] + of[3] + FW_AF_MINI_GAP;
  }
  if (y > maxTop) y = fwClamp(Number(top) || s[1], s[1], maxTop);
  return [Math.round(x), Math.round(y), Math.round(w), Math.round(h)];
}
function fwAfBubbleBox(st, onRight, center) {
  const sc = fwScreen(), s = fwAfSafe(), D = FW_AF_BUBBLE_D;
  const x = onRight ? sc[0] - FW_AF_BUBBLE_EXPOSE : -(D - FW_AF_BUBBLE_EXPOSE);
  const y = fwClamp((Number(center) || s[1] + D / 2) - D / 2, s[1], Math.max(s[1], s[3] - D));
  return [Math.round(x), Math.round(y), D, D];
}
function fwAfShouldPin(st, x, y, vx, vy, mini) {
  if (!fwPref("edgePin", true)) return false;
  const sc = fwScreen(), px = x + vx / 5.04;
  const outside = px < 0 || px > sc[0];
  if (mini) return outside && Math.abs(vx) > Math.abs(vy);
  if (Math.hypot(vx, vy) < FW_AF_PIN_VEL) return false;
  const side = vx > 0 ? sc[0] - x : x;
  const edge = vy > 0 ? sc[1] - y : y;
  return Math.abs(vy) * side < Math.abs(vx) * edge && (vx > 0 ? sc[0] - px : px) < 145;
}
function fwAfLoc(g) {
  const l = fwTry(() => g.call("locationInView:", fwRoot), [0, 0]) || [0, 0];
  return [Number(l[0]) || 0, Number(l[1]) || 0];
}
function fwAfVelocity(g, st) {
  const v = fwTry(() => g.call("velocityInView:", fwRoot), null);
  if (v && v.length >= 2) return [Number(v[0]) || 0, Number(v[1]) || 0];
  return st.afVel || [0, 0];
}
function fwAfHitTest(point, ev) {
  try {
    const x = Number(point[0]), y = Number(point[1]);
    if (!isFinite(x) || !isFinite(y)) return null;
    if (fwAfMenuView && fwTry(() => fwAfMenuView.call("isHidden"), true) === false) {
      const mf = fwAfMenuFrame();
      if (fwAfInRect(x, y, mf)) {
        const btn = fwAfMenuButtons.find(b => fwAfInRect(x, y, b.frame));
        return btn ? btn.view : fwAfMenuView;
      }
      return null;
    }
    for (let i = fwWins.length - 1; i >= 0; i--) {
      const st = fwWins[i];
      if (!st.win || st._closing) continue;
      if (st.winMode === "PINNED") {
        const bf = fwAfBubbleBox(st, st.right, st.afBubbleCenter);
        if (fwAfInRect(x, y, bf) && st.miniView) return st.miniView;
        continue;
      }
      const f = fwAfFrame(st);
      if (st.winMode === "MINI") {
        if (fwAfInRect(x, y, f)) return st.win;
        continue;
      }
      if (st.maxed) {
        if (fwAfInRect(x, y, f)) {
          const h = fwTry(() => st.win.call("hitTest:withEvent:", [x - f[0], y - f[1]], ev), null);
          if (h) return h;
        }
        continue;
      }
      const hr = fwAfHitRects(st, f, true);
      // 差集优先级：TOP > LEFT > RIGHT > BOTTOM，与 Controls.changed() 一致
      if (fwAfInRect(x, y, hr.TOP)) return st.hitTop;
      if (fwAfInRect(x, y, hr.LEFT)) return st.hitLeft;
      if (fwAfInRect(x, y, hr.RIGHT)) return st.hitRight;
      if (fwAfInRect(x, y, hr.BOTTOM)) return st.hitBottom;
      if (fwAfInRect(x, y, f)) {
        const h = fwTry(() => st.win.call("hitTest:withEvent:", [x - f[0], y - f[1]], ev), null);
        if (h) return h;
      }
    }
  } catch (e) {}
  return null;
}
// 全屏预览高亮（Controls.preview）
function fwAfPreview(st, on) {
  if (!st) return;
  const want = !!on;
  if (st.afPreviewOn === want) return;
  st.afPreviewOn = want;
  const a = Number(fwTry(() => st.previewView.call("alpha"), 0)) || 0;
  fwAnimTo(st, "preview", [want ? 1 : 0, 0, 0, 0], 0.20, 8);
}
// 下角白色弧线显隐：触碰即显示并加粗，松手后 3 秒自动淡出
function fwAfCorner(st, show, pressed) {
  if (!st) return;
  st.gripsShown = !!show;
  st.gripHideLeft = show && !pressed ? FW_AF_CORNER_AUTOHIDE : 0;
  const a = Number(fwTry(() => st.arcL.call("opacity"), st.afCorner)) || 0;
  fwAnimTo(st, "grip", [show ? 1 : 0, 0, 0, 0], 0.32, 8);
  const h = st.afHold || 0;
  fwAnimTo(st, "cornerHold", [pressed ? 1 : 0, 0, 0, 0], 0.30, 9);
}
function fwGripAutoTick() {
  if (!fwEnabled()) return;
  for (const st of fwWins.slice()) {
    if (!st || st.winMode !== "NORMAL" || !st.gripsShown || st.maxed) continue;
    if (st.afDragging) { st.gripHideLeft = FW_AF_CORNER_AUTOHIDE; continue; }
    st.gripHideLeft = (st.gripHideLeft || 0) - 1;
    if (st.gripHideLeft <= 0) fwAfCorner(st, false, false);
  }
}
function fwAfBegin(st, g, part) {
  fwBringToFront(st);
  fwAnimCancel(st, "win"); fwAnimCancel(st, "grip"); fwAnimCancel(st, "cornerHold");
  fwAfFollowStop(st);
  st.afActivePart = part;
  st.afDragging = false; st.afMiniCandidate = false;
  const l = fwAfLoc(g);
  st.afDown = [l[0], l[1]];
  st.afVel = [0, 0];
  const f = fwAfFrame(st);
  st.afOrigin = (part === "TOP" || part === "LEFT" || part === "RIGHT" || part === "BOTTOM") ? (st.afNormal || f).slice() : f.slice();
  st.afGoal = st.afOrigin.slice();
}
function fwAfTrack(st, g) {
  const l = fwAfLoc(g);
  const dx = l[0] - st.afDown[0], dy = l[1] - st.afDown[1];
  if (g && g.vel && g.vel.length >= 2) st.afVel = [Number(g.vel[0]) || 0, Number(g.vel[1]) || 0];
  else st.afVel = fwAfVelocity(g, st);
  return [l, dx, dy];
}
// Controls.resize：左右下角弧线等比缩放，raw < low 时进入 MINI 候选
function fwAfResize(st, left, dx, dy, release) {
  const f = st.afOrigin, s = fwAfSafe(), m = st.metrics || {};
  const ratio = f[3] / Math.max(1, f[2]);
  const maxH = s[3] - f[1], maxW = left ? f[0] + f[2] - s[0] : s[2] - f[0];
  const locked = fwPref("aspectLock", true);
  const limit = locked ? Math.min(maxW, maxH / ratio) : maxW;
  const low = Math.min((fwAfMiniScale(st) + 0.10) * (m.dispW || f[2]), limit);
  const raw = f[2] + (left ? -dx : dx);
  const w = fwClamp(raw, low, limit);
  const width = release ? w : w + 0.52 * fwAfFriction(raw - w, w);
  const h = locked ? width * ratio : fwClamp(f[3] + dy, Math.min(104, maxH), maxH);
  const x = left ? f[0] + f[2] - width : f[0];
  st.afGoal = [Math.round(x), Math.round(f[1]), Math.round(width), Math.round(h)];
  st.afMiniCandidate = raw < low;
}
// Controls.bottom：底部白条上推缩小（迷你候选）/ 下拉放大（全屏预览）
function fwAfBottom(st, dx, dy) {
  const f = st.afOrigin, sc = fwScreen(), m = st.metrics || {};
  const lw = Math.max(1, m.dispW || f[2]), lh = Math.max(1, m.dispH || f[3]);
  const miniK = fwAfMiniScale(st);
  let x, y, k;
  if (dy < 0) {
    const p = 2 * fwAfFriction(-dy, f[3]) / f[3];
    const q = (1 + p) * 0.5;
    x = f[0] + f[2] / 2 + q * q * fwAfFriction(dx, sc[0] / 2);
    y = f[1] + f[3] / 2 - 400 * p;
    k = Math.max(miniK, f[2] * (1 - p) / lw);
  } else {
    const q = fwAfFriction(-dy / Math.max(1, f[1] + f[3]), 1) / 4;
    x = f[0] + f[2] / 2 + 0.25 * fwAfFriction(dx, sc[0] / 2);
    y = (f[1] + f[3] / 2) * (1 - q);
    k = Math.max(0.3, 2 * ((f[1] + f[3]) * (1 - q) - y) / lh);
  }
  const w = lw * k, h = lh * k;
  st.afGoal = [Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h)];
  st.afMiniCandidate = dy < 0 && k <= miniK + 0.30;
  fwAfPreview(st, dy > (lw > lh ? 25 : 300));
}
// Controls.onTouchEvent · Hit.TOP
function fwAfOnTopPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "hitTop");
  if (!st || st.winMode !== "NORMAL" || st.maxed) return;
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) { fwAfBegin(st, g, "TOP"); return; }
  if (state === 2) {
    const [l, dx, dy] = fwAfTrack(st, g);
    if (!st.afDragging && Math.hypot(dx, dy) > FW_AF_SLOP) {
      st.afDragging = true; st.afOrigin = fwAfFrame(st).slice(); st.afGoal = st.afOrigin.slice();
    }
    if (!st.afDragging) return;
    const o = st.afOrigin;
    st.afGoal = [o[0] + dx - o[2] * 0.01, o[1] + dy - o[3] * 0.01, o[2] * 1.02, o[3] * 1.02];
    fwAfFollowMove(st, st.afGoal);
    const sc = fwScreen(), ins = fwSafeInsets();
    fwAfPreview(st, l[1] < (ins[0] || 0) + 18 && l[0] > sc[0] * 0.3 && l[0] < sc[0] * 0.7);
    return;
  }
  if (state === 3 || state === 4) {
    fwAfFollowStop(st);
    const [l, dx, dy] = fwAfTrack(st, g);
    const vel = st.afVel, was = st.afDragging;
    st.afDragging = false;
    const maximize = !!st.afPreviewOn;
    fwAfPreview(st, false);
    if (state === 4) { if (was) fwAfRollback(st, st.afOrigin); return; }
    if (!was) {
      const o = st.afOrigin;
      if (Math.abs(l[0] - (o[0] + o[2] / 2)) <= FW_AF_MENU_TAP) fwAfMenuOpen(st);
      return;
    }
    const sc = fwScreen(), ins = fwSafeInsets();
    const right = l[0] + vel[0] / 5.04 >= sc[0] / 2;
    const py = l[1] + vel[1] / 5.04;
    if (maximize) fwAfExit(st, false);
    else if (fwAfShouldPin(st, l[0], l[1], vel[0], vel[1], false)) fwAfPin(st, right, py);
    else if (l[1] < (ins[0] || 0) + 24) fwAfMini(st, right, ins[0] || 0);
    else fwAfResizeTo(st, [st.afOrigin[0] + dx + vel[0] / 5.04, st.afOrigin[1] + dy + vel[1] / 5.04, st.afOrigin[2], st.afOrigin[3]], false);
  }
}
// Controls.onTouchEvent · Hit.BOTTOM
function fwAfOnBottomPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "hitBottom");
  if (!st || st.winMode !== "NORMAL" || st.maxed) return;
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) { fwAfBegin(st, g, "BOTTOM"); return; }
  if (state === 2) {
    const [, dx, dy] = fwAfTrack(st, g);
    if (!st.afDragging && Math.hypot(dx, dy) > FW_AF_SLOP) {
      st.afDragging = true; st.afOrigin = fwAfFrame(st).slice();
    }
    if (!st.afDragging) return;
    fwAfBottom(st, dx, dy);
    fwAfFollowMove(st, st.afGoal);
    return;
  }
  if (state === 3 || state === 4) {
    fwAfFollowStop(st);
    const [, dx, dy] = fwAfTrack(st, g);
    const vel = st.afVel, was = st.afDragging;
    st.afDragging = false;
    fwAfPreview(st, false);
    if (state === 4) { if (was) fwAfRollback(st, st.afOrigin); return; }
    if (!was) return;
    fwAfBottom(st, dx, dy);
    const sc = fwScreen(), m = st.metrics || {};
    const landscape = (m.dispW || 0) > (m.dispH || 0);
    const fullThreshold = landscape ? 25 : 300;
    if (dy < -80 && vel[1] < -FW_AF_FLING) fwAfExit(st, true);            // 上甩由外向里缩小消失
    else if (dy < 0 && Math.abs(vel[1]) < FW_AF_FLING && st.afMiniCandidate) fwAfMini(st, st.afGoal[0] + st.afGoal[2] / 2 > sc[0] / 2, st.afGoal[1]);
    else if ((dy > 80 && vel[1] > FW_AF_FLING) || dy > fullThreshold) fwAfExit(st, false); // 下拉展开全屏
    else fwAfRollback(st, st.afOrigin);
  }
}
// Controls.onTouchEvent · Hit.LEFT / Hit.RIGHT（下角弧线缩放）
function fwAfOnGripPan(g) {
  const v = fwTry(() => g.call("view"), null);
  const st = fwWinByView(v, "hitRight") || fwWinByView(v, "hitLeft");
  if (!st || st.winMode !== "NORMAL" || st.maxed) return;
  const left = !fwSame(st.hitRight, v);
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) {
    fwAfBegin(st, g, left ? "LEFT" : "RIGHT");
    st.afCornerRight = !left;
    fwAfCorner(st, true, true);
    return;
  }
  if (state === 2) {
    const [, dx, dy] = fwAfTrack(st, g);
    if (!st.afDragging && Math.hypot(dx, dy) > FW_AF_SLOP) {
      st.afDragging = true; st.afOrigin = fwAfFrame(st).slice();
    }
    if (!st.afDragging) return;
    fwAfResize(st, left, dx, dy, false);
    st.afGoal = [st.afGoal[0], st.afOrigin[1], st.afGoal[2], st.afGoal[3]];
    fwAfFollowMove(st, st.afGoal);
    return;
  }
  if (state === 3 || state === 4) {
    fwAfFollowStop(st);
    const [, dx, dy] = fwAfTrack(st, g);
    const was = st.afDragging;
    st.afDragging = false;
    fwAfCorner(st, true, false);
    if (state === 4) { if (was) fwAfRollback(st, st.afOrigin); return; }
    if (!was) return;
    fwAfResize(st, left, dx, dy, true);
    const sc = fwScreen();
    if (st.afMiniCandidate) fwAfMini(st, st.afGoal[0] + st.afGoal[2] / 2 > sc[0] / 2, st.afOrigin[1]);
    else fwAfResizeTo(st, st.afGoal, !fwPref("aspectLock", true));
  }
}
// Controls.onTouchEvent · Hit.MINI：单击还原小窗、双击全屏、上甩关闭、甩边收纳
function fwAfOnMiniPan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "win");
  if (!st || st.winMode !== "MINI") return;
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) { fwAfBegin(st, g, "MINI"); return; }
  if (state === 2) {
    const [, dx, dy] = fwAfTrack(st, g);
    if (!st.afDragging && Math.hypot(dx, dy) > FW_AF_SLOP) {
      st.afDragging = true; st.afOrigin = fwAfFrame(st).slice(); st.afGoal = st.afOrigin.slice(); st.afDownAt = 0;
    }
    if (!st.afDragging) return;
    const o = st.afOrigin;
    st.afGoal = [o[0] + dx, o[1] + dy, o[2], o[3]];
    fwAfFollowMove(st, st.afGoal);
    return;
  }
  if (state === 3 || state === 4) {
    fwAfFollowStop(st);
    const [l] = fwAfTrack(st, g);
    const vel = st.afVel, was = st.afDragging;
    st.afDragging = false;
    if (state === 4) { if (was) fwAfRollback(st, st.afOrigin); return; }
    const sc = fwScreen();
    if (!was) {
      // Controls.onTouchEvent · Hit.MINI：200ms 内单击还原，双击切换全屏
      if (st.afPendingRestore === st) { st.afPendingRestore = null; fwAfExit(st, false); }
      else {
        st.afPendingRestore = st;
        after(FW_AF_DOUBLE_MS / 1000, () => {
          if (st.afPendingRestore === st) { st.afPendingRestore = null; fwAfRestore(st); }
        });
      }
      return;
    }
    st.afPendingRestore = null;
    const right = l[0] + vel[0] / 5.04 >= sc[0] / 2;
    const py = l[1] + vel[1] / 5.04;
    if (py < 100 && vel[1] < -FW_AF_MINI_FLING) {
      fwAfExit(st, true, [st.afGoal[0], -sc[1] - 100, st.afGoal[2], st.afGoal[3]]);
    } else if (fwAfShouldPin(st, l[0], l[1], vel[0], vel[1], true)) fwAfPin(st, right, py);
    else fwAfMini(st, right, st.afGoal[1] + vel[1] / 5.04);
  }
}
// Controls.onTouchEvent · Hit.BUBBLE：单击沿原模式恢复、向内拖 >28 恢复、沿边移动气泡
function fwAfOnBubblePan(g) {
  const st = fwWinByView(fwTry(() => g.call("view"), null), "miniView");
  if (!st || st.winMode !== "PINNED") return;
  const state = Number(fwTry(() => g.call("state"), 0));
  if (state === 1) { fwAfBegin(st, g, "BUBBLE"); return; }
  if (state === 2) {
    const [, dx, dy] = fwAfTrack(st, g);
    if (!st.afDragging && Math.hypot(dx, dy) > FW_AF_SLOP) {
      st.afDragging = true; st.afOrigin = fwAfBubbleBox(st, st.right, st.afBubbleCenter);
    }
    if (!st.afDragging) return;
    const o = st.afOrigin;
    st.afGoal = [o[0] + dx, o[1] + dy, o[2], o[3]];
    fwAfFollowMove(st, st.afGoal);
    return;
  }
  if (state === 3 || state === 4) {
    fwAfFollowStop(st);
    const [l, dx, dy] = fwAfTrack(st, g);
    const vel = st.afVel, was = st.afDragging;
    st.afDragging = false;
    if (state === 4) { if (was) fwAfRollback(st, st.afOrigin); return; }
    st.afBubbleCenter = st.afGoal[1] + st.afGoal[3] / 2;
    if (!was) { fwAfRestore(st, true); return; }
    const inward = st.right ? -dx : dx;
    if (inward > Math.abs(dy) && inward > st.afOrigin[2]) fwAfRestore(st, true);
    else fwAfPin(st, st.right, l[1] + vel[1] / 5.04);
  }
}
// ---------------- 模式切换与动画（FloatingTask.kt） ----------------
function fwAfClampFrame(r) {
  const s = fwAfSafe(), W = r[2], H = r[3];
  return [Math.round(fwClamp(r[0], s[0], Math.max(s[0], s[2] - W))), Math.round(fwClamp(r[1], s[1], Math.max(s[1], s[3] - H))), Math.round(W), Math.round(H)];
}
function fwAfEnsureCoverIcon(st) {
  if (st.miniCoverIcon) return;
  const img = fwIconImage(st.bid);
  if (!img) return;
  const ik = fwK("UIImageView"); if (!ik) return;
  const v = fwTry(() => ik.call("alloc").call("initWithFrame:", [0, 0, 56, 56]), null);
  if (!v) return;
  fwTry(() => v.call("setImage:", img));
  fwTry(() => v.call("setContentMode:", 1));
  fwTry(() => v.call("setUserInteractionEnabled:", false));
  if (fwTry(() => { st.miniCover.call("addSubview:", v); return true; }, false)) st.miniCoverIcon = v;
}
function fwAfMini(st, onRight, top) {
  if (st) st.afPendingRestore = null;
  if (!st || !st.win || st._closing) return;
  st.winMode = "MINI"; st.right = !!onRight; st.afDownAt = 0;
  st.afFollow = null; fwAfFollowStop(st);
  st.afBorder = 1; st.afCover = 1; st.afCorner = 0; st.afHold = 0; st.afMiniCandidate = false;
  fwAfEnsureCoverIcon(st);
  fwTry(() => st.win.call("setHidden:", false));
  fwTry(() => st.miniView && st.miniView.call("setHidden:", true));
  const target = fwAfMiniBox(st, st.right, top);
  fwApplyStyle(st);
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", target, 0.51, 6, () => fwAfCorner(st, true, false));
  fwlog("迷你小窗:", st.bid, st.right ? "右" : "左", target[2] + "x" + target[3]);
}
function fwAfRestore(st, previous) {
  if (!st || !st.win) return;
  const old = st.winMode;
  st.winMode = (previous && st.fromMode) ? st.fromMode : "NORMAL";
  st.afDownAt = 0; st.afBorder = 0; st.afCover = 0; st.afMiniCandidate = false;
  fwAfFollowStop(st);
  if (old === "MINI" && st.winMode === "NORMAL") {
    // FloatingTask.restore：从迷你位置就地按原大小展开
    const f = fwAfFrame(st), nw = st.afNormal[2], nh = st.afNormal[3];
    st.afNormal = fwAfClampFrame([st.right ? f[0] + f[2] - nw : f[0], f[1] + f[3] / 2 - nh / 2, nw, nh]);
  }
  fwTry(() => st.win.call("setHidden:", false));
  fwTry(() => st.miniView && st.miniView.call("setHidden:", true));
  fwApplyStyle(st);
  const target = st.winMode === "NORMAL" ? st.afNormal : fwAfMiniBox(st, st.right, fwAfFrame(st)[1]);
  const dur = previous ? 0.54 : 0.39;
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", target, dur, 6);
  fwlog("恢复小窗:", st.bid, target[2] + "x" + target[3]);
}
function fwAfPin(st, onRight, center) {
  if (st) st.afPendingRestore = null;
  if (!st || !st.win || st._closing) return;
  if (!fwPref("edgePin", true) && st.winMode !== "PINNED") return;
  const was = st.winMode;
  st.fromMode = was === "PINNED" ? st.fromMode : was;
  st.winMode = "PINNED"; st.right = !!onRight;
  fwAfFollowStop(st);
  const target = fwAfBubbleBox(st, st.right, center == null ? (st.afBubbleCenter || fwAfFrame(st)[1] + FW_AF_BUBBLE_D / 2) : center);
  st.afBubbleCenter = target[1] + target[3] / 2;
  const mv = fwEnsureMini(st);
  if (mv) {
    if (fwRoot) fwTry(() => fwRoot.call("addSubview:", mv));
    fwTry(() => mv.call("setFrame:", target));
    fwTry(() => mv.call("setHidden:", false));
  }
  fwTry(() => st.win.call("setHidden:", true));
  st.afCover = 1; st.afCorner = 0;
  fwAnimCancel(st, "win"); fwAnimCancel(st, "mini");
  fwAnimTo(st, "mini", target, was === "MINI" ? 0.71 : 0.835, 6);
  fwlog("贴边收纳:", st.bid, st.right ? "右" : "左", Math.round(target[1]));
}
function fwAfRollback(st, origin) {
  if (!st || !origin) return;
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", origin.slice(), 0.345, 6);
}
function fwAfResizeTo(st, rect, reshape) {
  if (!st) return;
  const r = fwAfClampFrame(rect);
  st.afNormal = r.slice();
  st.afGoal = r.slice();
  fwAnimCancel(st, "win");
  fwAnimTo(st, "win", r, reshape ? 0.18 : 0.345, reshape ? 2 : 6);
  fwlog("调整大小:", st.bid, r[2] + "x" + r[3]);
}
// 全屏展开 / 还原（exit(false)）
function fwAfFullscreen(st) {
  if (!st || !st.win) return;
  const sc = fwScreen(), ins = fwSafeInsets();
  fwBringToFront(st);
  fwAfFollowStop(st);
  const f = fwAfFrame(st);
  if (!st.maxed) {
    st.normal = st.afNormal ? st.afNormal.slice() : f.slice();
    st.maxed = true;
    const y = Math.round(ins[0] || 0) + 8;
    const target = [8, y, Math.max(120, sc[0] - 16), Math.max(160, sc[1] - y - Math.round(ins[2] || 0) - 8)];
    st.afNormal = target.slice();
    fwTry(() => st.win.call("setHidden:", false));
    fwTry(() => st.miniView && st.miniView.call("setHidden:", true));
    st.afBorder = 0; st.afCover = 0; st.winMode = "NORMAL";
    fwApplyStyle(st);
    fwAnimCancel(st, "win");
    fwAnimTo(st, "win", target, 0.42, 7);
    fwlog("全屏展开:", st.bid);
  } else {
    st.maxed = false;
    const target = st.normal ? st.normal.slice() : fwAfClampFrame(f);
    st.afNormal = target.slice();
    fwApplyStyle(st);
    fwAnimCancel(st, "win");
    fwAnimTo(st, "win", target, 0.42, 7);
    fwlog("全屏还原:", st.bid);
  }
}
function fwAfExit(st, close, end) {
  if (st) st.afPendingRestore = null;
  if (!st || st._closing) return;
  if (!close) { fwAfFullscreen(st); return; }
  st._closing = true;
  st.gripsShown = false; st.gripHideLeft = 0;
  fwAfFollowStop(st);
  fwAnimCancel(st);
  const f = fwAfFrame(st);
  // exit(true)：非 Flyme 由外向里缩小 20% 并淡出（300ms, spring .95,.34）
  const target = end ? end.slice() : [f[0] + f[2] * 0.2, f[1] + f[3] * 0.2, f[2] * 0.6, f[3] * 0.6];
  fwTry(() => st.win.call("setHidden:", false));
  fwlog("关闭小窗:", st.bid, target[1] < 0 ? "up" : "shrink");
  fwAnimTo(st, "win", target, 0.30, 6, () => fwCloseWin(st));
  fwAnimTo(st, "fade", [0, 0, 0, 0], 0.30, 6);
}
// 顶栏中心点击菜单（CaptionMenu 的核心窗口操作）
let fwAfMenuView = null, fwAfMenuButtons = [], fwAfMenuSt = null;
function fwAfMenuFrame() {
  const sc = fwScreen(), W = 152, H = 4 * 44 + 8;
  const src = fwAfMenuSt ? fwAfFrame(fwAfMenuSt) : [sc[0] / 2 - 70, 120, 140, 300];
  return [Math.round(fwClamp(src[0] + src[2] / 2 - W / 2, 8, sc[0] - W - 8)), Math.round(fwClamp(src[1] - H - 8, 8, sc[1] - H - 8)), W, H];
}
function fwAfMenuClose() {
  if (fwAfMenuView) fwTry(() => fwAfMenuView.call("removeFromSuperview"));
  fwAfMenuView = null; fwAfMenuButtons = []; fwAfMenuSt = null;
}
function fwAfMenuOpen(st) {
  fwAfMenuClose();
  if (!st || !fwRoot) return;
  const mf = fwAfMenuFrame();
  const v = fwNewView(mf);
  if (!v) return;
  fwTry(() => v.call("setBackgroundColor:", fwColor([28, 28, 32, 0.96])));
  fwTry(() => v.call("setClipsToBounds:", true));
  fwTry(() => v.call("layer").call("setCornerRadius:", 12));
  fwTry(() => v.call("setUserInteractionEnabled:", true));
  const items = [
    ["全屏", "fwAfMenuFull:"], ["迷你小窗", "fwAfMenuMini:"],
    ["贴边收纳", "fwAfMenuPin:"], ["关闭", "fwAfMenuClose:"]
  ];
  fwAfMenuButtons = [];
  for (let i = 0; i < items.length; i++) {
    const bf = [0, 4 + i * 44, mf[2], 44];
    const btn = fwNewView(bf);
    if (!btn) continue;
    const lab = fwNewLabel([0, 0, mf[2], 44], items[i][0], 15, 0.5, fwColor([255, 255, 255, 1]), 1);
    if (lab) fwTry(() => btn.call("addSubview:", lab));
    fwAddTap(btn, items[i][1], 1);
    fwTry(() => v.call("addSubview:", btn));
    fwAfMenuButtons.push({ view: btn, frame: [mf[0] + bf[0], mf[1] + bf[1], bf[2], bf[3]] });
  }
  fwTry(() => fwRoot.call("addSubview:", v));
  fwAfMenuView = v; fwAfMenuSt = st;
  fwlog("窗口菜单:", st.bid);
}
function fwAfMenuAction(which) {
  const st = fwAfMenuSt;
  fwAfMenuClose();
  if (!st) return;
  const sc = fwScreen();
  if (which === "FULL") fwAfExit(st, false);
  else if (which === "MINI") fwAfMini(st, fwAfFrame(st)[0] + fwAfFrame(st)[2] / 2 >= sc[0] / 2, fwAfFrame(st)[1]);
  else if (which === "PIN") fwAfPin(st, fwAfFrame(st)[0] + fwAfFrame(st)[2] / 2 >= sc[0] / 2, fwAfFrame(st)[1] + fwAfFrame(st)[3] / 2);
  else if (which === "CLOSE") fwAfExit(st, true);
}
function fwFollowOrientation(st) {
  try {
    if (!st || !st.scene || !st.metrics) return;
    const nm = fwSceneMetrics(st.scene);
    const om = st.metrics;
    if (nm.landscape === om.landscape && Math.abs(nm.angle - om.angle) < 0.01 && Math.abs(nm.refW - om.refW) < 0.5 && Math.abs(nm.refH - om.refH) < 0.5) return;
    st.metrics = nm;
    if (st.winMode !== "NORMAL" || st.maxed) {
      const szm = fwWindowSize(nm, fwScreen());
      if (st.winMode === "NORMAL" && st.normal) st.normal = [st.normal[0], st.normal[1], szm[0], szm[1]];
      if (st.afNormal && !st.maxed) st.afNormal = [st.afNormal[0], st.afNormal[1], szm[0], szm[1]];
      fwLayoutWin(st);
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
/* AOSPFreeForm 不再使用方向性滑出关闭 */
function _fwUnusedCloseWinAnimated(st, dir) {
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
  st.afPendingRestore = null;
  if (fwAfMenuSt === st) fwAfMenuClose();
  if (st.previewView) { fwTry(() => st.previewView.call("removeFromSuperview")); st.previewView = null; }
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
    fwTry(() => st.content.call("setUserInteractionEnabled:", true));
    fwTry(() => st.stage.call("addSubview:", st.content));
    if (st.mode === "container") fwRefreshLayers(st);
    if (!fwRoot || !fwTry(() => { fwRoot.call("addSubview:", st.win); return true; }, false)) { fwlog("加入根视图失败"); fwReleaseKeep(st); return; }
    fwWins.push(st);
    st.gripsShown = true; st.gripHideLeft = FW_AF_CORNER_AUTOHIDE;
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
