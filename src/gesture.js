// 滑動手勢
//   拉拍：先往下拉（引拍、蓄力）
//   往上滑：直直往上＝高球；最後往下一勾（∧）＝殺球／撲球
//   往下滑：小球
//   點一下：平抽（點左半邊打左邊、右半邊打右邊）
export function attachGesture(el, { onStart, onMove, onEnd }) {
  let pts = null, id = null;
  const add = e => {
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (list.length) for (const c of list) pts.push({ x: c.clientX, y: c.clientY, t: c.timeStamp || e.timeStamp });
    else pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  };
  el.addEventListener('pointerdown', e => {
    if (id !== null) return;
    id = e.pointerId;
    try { el.setPointerCapture(id); } catch (err) {}
    pts = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }];
    onStart && onStart();
    onMove && onMove(pts);
    e.preventDefault();
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { id = null; pts = null; onMove && onMove(null); return; } // 滑鼠早就放開了
    add(e);
    onMove && onMove(pts);
  });
  el.addEventListener('pointerup', e => {
    if (e.pointerId !== id) return;
    pts.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
    const r = el.getBoundingClientRect();
    const g = analyze(pts, r);
    id = null; pts = null;
    onEnd(g);
  });
  const cancel = e => { if (e.pointerId === id) { id = null; pts = null; onMove && onMove(null); } };
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('lostpointercapture', cancel);
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 目前拉拍的程度（0～1），給蓄力條和引拍動作用
export function chargeOf(pts, H) {
  if (!pts || pts.length < 2) return 0;
  let maxY = pts[0].y;
  for (const p of pts) maxY = Math.max(maxY, p.y);
  const last = pts[pts.length - 1];
  if (last.y < maxY - 0.03 * H) return 0; // 已經開始往上揮
  return clamp((maxY - pts[0].y) / (0.12 * H), 0, 1);
}

function maxDev(pts, i0, i1) {
  const a = pts[i0], b = pts[i1];
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (len < 10) return 0;
  let best = 0;
  for (let i = i0; i <= i1; i++) {
    const c = ((pts[i].x - a.x) * dy - (pts[i].y - a.y) * dx) / len;
    if (Math.abs(c) > Math.abs(best)) best = c;
  }
  return best / len;
}

function dwell(pts, i0) {
  const ps = pts[i0];
  let tIn = ps.t, tOut = ps.t;
  for (let i = i0; i >= 0 && Math.hypot(pts[i].x - ps.x, pts[i].y - ps.y) < 12; i--) tIn = pts[i].t;
  for (let i = i0; i < pts.length && Math.hypot(pts[i].x - ps.x, pts[i].y - ps.y) < 12; i++) tOut = pts[i].t;
  return tOut - tIn;
}

// 左右（2026-12-30 使用者：明明滑到最右邊，球卻不夠右）：以前只看滑動的斜度，要斜 34 度才算最邊邊；
// 現在「斜度」和「手指往那一邊滑了多遠（滑到螢幕邊＝滿）」取大的。最高點之後繼續往旁邊拉的那一段也算。
function sideAim(pts, i0, i1, fwdLen, rect, ahead) {
  const old = clamp(((pts[i1].x - pts[i0].x) / (Math.hypot(pts[i1].x - pts[i0].x, fwdLen) || 1)) * 1.8, -1, 1);
  if (globalThis.__v14811) return { aimX: old, aimA: old };
  const x0 = pts[i0].x, s0 = Math.sign(pts[i1].x - x0), W = rect.width; let xe = pts[i1].x;
  for (let i = i1; i < pts.length; i++) if ((pts[i].x - xe) * (Math.sign(xe - x0) || Math.sign(pts[i].x - x0)) > 0) xe = pts[i].x;
  if (ahead) { const b = pts[pts.length - 1]; let j = pts.length - 1; while (j > 0 && b.t - pts[j].t < 50) j--; const dt = b.t - pts[j].t; if (dt > 0 && dt < 150) { const vx = (b.x - pts[j].x) / dt; if (vx * (xe - x0) > 0) xe = b.x + vx * ahead; } } // 球已經到了、手指還在滑：把正要滑過去的那一點補上
  const dx = xe - x0, s = Math.sign(dx) || s0, room = Math.max(0.3 * W, (s > 0 ? rect.left + W - x0 : x0 - rect.left) - 0.08 * W); // 從起點到螢幕邊還有多遠（留 8% 邊，手指不用貼到底）
  const ang = Math.abs(dx) / (Math.hypot(dx, fwdLen) || 1) * 2.2, reach = Math.abs(dx) / room;
  return { aimX: s * clamp(Math.max(ang, reach), 0, 1), aimA: old };
}

// 滑動校正（2027-01-01 使用者：滑的長短、快慢感覺沒什麼變化）：每個人滑的長度差很多，滑超過螢幕高約 1/3 以前都算「最長」。
// 校正過就照他自己的短／長、慢／快換算成標準的長度和速度；沒校正＝照原本的。a、b＝短、長（佔螢幕高），s、f＝慢、快（每秒幾個螢幕高）
let CAL = null;
export const calOk = c => !!c && [c.a, c.b, c.s, c.f].every(v => Number.isFinite(v) && v > 0) && c.b > c.a * 1.2 && c.f > c.s * 1.2;
export const setCal = c => { CAL = calOk(c) ? { a: c.a, b: c.b, s: c.s, f: c.f } : null; };
const mapTo = (v, lo, hi, L, H) => (v <= lo ? L * v / lo : L + (H - L) * (v - lo) / (hi - lo));
export const calLen = (v, c = CAL) => (c ? Math.min(0.5, mapTo(v, c.a, c.b, 0.12, 0.36)) : v);
export const calSpd = (v, c = CAL) => (c ? Math.min(6, mapTo(v, c.s, c.f, 0.5, 3.8)) : v);
export function analyze(pts, rect, ahead = 0) {
  const g = analyzeRaw(pts, rect, ahead); g.rawL = g.lenN; g.rawV = g.speedN;
  if (!CAL || globalThis.__v14836 || g.type !== 'swipe') return g;
  g.lenN = calLen(g.rawL); g.speedN = calSpd(g.rawV);
  if (g.dir === 'up') { g.power = clamp(0.55 + 0.45 * g.speedN / 4, 0.55, 1); g.depthFrac = clamp(0.55 + (g.lenN - 0.15), 0.35, 1); }
  else g.depthFrac = clamp((g.lenN - 0.04) / 0.3, 0, 1);
  return g;
}
export function analyzeRaw(pts, rect, ahead = 0) {
  const W = rect.width, H = rect.height;
  const first = pts[0], last = pts[pts.length - 1];
  let path = 0;
  for (let i = 1; i < pts.length; i++) path += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (path < 0.03 * H) {
    const cx = ((first.x - rect.left) / W) * 2 - 1;
    return { type: 'tap', dir: 'tap', aimX: clamp(cx * 1.5, -1, 1), hook: false, curve: 0, hold: false,
             pullN: 0, noPull: false, power: 0.7, depthFrac: 0.6, lenN: 0, speedN: 0 };
  }
  // 最高點，以及最高點之前的最低點（拉拍的底）
  let iTop = 0;
  pts.forEach((p, i) => { if (p.y < pts[iTop].y) iTop = i; });
  let iBot = 0;
  for (let i = 0; i <= iTop; i++) if (pts[i].y > pts[iBot].y) iBot = i;
  const upLen = pts[iBot].y - pts[iTop].y;
  // 最低點，以及最低點之前的最高點（往下滑的起點）
  let iLow = 0;
  pts.forEach((p, i) => { if (p.y > pts[iLow].y) iLow = i; });
  let iHi = 0;
  for (let i = 0; i <= iLow; i++) if (pts[i].y < pts[iHi].y) iHi = i;
  const downLen = pts[iLow].y - pts[iHi].y;

  // 搓（2027-01-01 使用者：搓球用不太出來）：往旁邊舀（‿）、拱（⌒）、往下再勾一下（J）都算搓；以前只看最高點到最低點那段彎不彎，舀會變挑球、勾會變放網。
  // 跟「先往下拉再往上滑」分得開：那種最後會比起點高很多，而且左右移動很少
  const n = pts.length - 1, O31 = !!globalThis.__v14831, xs = pts.map(p => p.x), ys = pts.map(p => p.y), bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys), side = Math.abs(last.x - first.x);
  const rub = !O31 && bw > 0.05 * H && bh > 0.02 * H && side > 0.6 * bh && first.y - last.y < 0.3 * side && Math.abs(maxDev(pts, 0, n)) > 0.16;
  const isUp = !rub && upLen >= 0.05 * H && (upLen >= downLen * 0.8 || iTop > iLow);
  if (isUp) {
    const pullN = Math.max(0, pts[iBot].y - first.y) / H;
    const hookLen = last.y - pts[iTop].y;
    const hook = hookLen > Math.max(0.03 * H, 0.15 * upLen);
    const dx = pts[iTop].x - pts[iBot].x, len = Math.hypot(dx, upLen);
    const dt = Math.max(16, pts[iTop].t - pts[iBot].t);
    return {
      type: 'swipe', dir: 'up', hook, crouch: pullN >= 0.08, // 先往下滑（蹲低）再往上＝跳殺
      ...sideAim(pts, iBot, iTop, upLen, rect, ahead),
      curve: maxDev(pts, iBot, iTop),
      hold: dwell(pts, iBot) > 200,
      pullN, noPull: false,
      power: clamp(0.55 + 0.45 * ((len / H) / (dt / 1000)) / 4, 0.55, 1),
      depthFrac: clamp(0.55 + (len / H - 0.15), 0.35, 1),
      lenN: len / H, speedN: (len / H) / (dt / 1000),
    };
  }
  const cv = rub ? maxDev(pts, 0, n) : O31 ? maxDev(pts, iHi, iLow) : [maxDev(pts, iHi, iLow), maxDev(pts, iHi, n)].sort((a, b) => Math.abs(b) - Math.abs(a))[0]; // 往下之後勾的那一段也算
  if (rub) { iHi = 0; iLow = n; }
  const dx = pts[iLow].x - pts[iHi].x, len = Math.hypot(dx, rub ? bh : downLen);
  const dt = Math.max(16, pts[iLow].t - pts[iHi].t);
  const pullN = Math.max(0, first.y - pts[iHi].y) / H;
  return {
    type: 'swipe', dir: 'down', hook: false,
    ...sideAim(pts, iHi, iLow, rub ? bh : downLen, rect, ahead),
    curve: cv, rub,
    hold: dwell(pts, iHi) > 200,
    pullN, noPull: false, power: 0.5,
    depthFrac: clamp((len / H - 0.04) / 0.3, 0, 1),
    lenN: len / H, speedN: (len / H) / (dt / 1000),
  };
}
