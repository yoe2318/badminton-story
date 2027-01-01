// 場館裡的大記分板（2027-01-01 使用者：記分板也做得真實好看一點）。畫面畫在 canvas，外殼是立體的
// style：1＝轉播電視牆（兩列：名字、局數、分數）、2＝傳統 LED 數字記分板（七段數字）、3＝左右對決大螢幕
import * as THREE from 'three';
const F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', W = 1024, H = 512;
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function seg7(c, ch, x, y, w, h, on, off) { // 一個七段數字（微微右斜，沒亮的段也看得到一點）
  const t = w * 0.19, g = t * 0.12, hw = w - t, m = h / 2;
  const bar = (x0, y0, horiz, L) => { c.beginPath(); const q = t / 2; if (horiz) { c.moveTo(x0 + g, y0); c.lineTo(x0 + g + q, y0 - q); c.lineTo(x0 + L - g - q, y0 - q); c.lineTo(x0 + L - g, y0); c.lineTo(x0 + L - g - q, y0 + q); c.lineTo(x0 + g + q, y0 + q); } else { c.moveTo(x0, y0 + g); c.lineTo(x0 + q, y0 + g + q); c.lineTo(x0 + q, y0 + L - g - q); c.lineTo(x0, y0 + L - g); c.lineTo(x0 - q, y0 + L - g - q); c.lineTo(x0 - q, y0 + g + q); } c.closePath(); c.fill(); };
  c.save(); c.translate(x, y); c.transform(1, 0, -0.07, 1, h * 0.035, 0); const a = t / 2, L = { a: [a, a, 1, hw], g: [a, m, 1, hw], d: [a, h - a, 1, hw], f: [a, a, 0, m - a], b: [w - a, a, 0, m - a], e: [a, m, 0, m - a], c: [w - a, m, 0, m - a] }, lit = SEG[ch] || '';
  for (const k in L) { const v = lit.includes(k); c.fillStyle = v ? on : off; c.shadowColor = on; c.shadowBlur = v ? t * 0.9 : 0; bar(...L[k]); } c.restore();
}
const num = (c, n, x, y, w, h, gap, on, off, two = true) => { const s = String(n); const d = two ? s.padStart(2, ' ') : s; [...d].forEach((ch, i) => seg7(c, ch, x + i * (w + gap), y, w, h, on, off)); };
const fit = (c, t, size, max, wt = 900) => { let s = size; do c.font = `${wt} ${s}px ${F}`; while (c.measureText(t).width > max && --s > 16); };
const grad = (c, x, y, x2, y2, ...st) => { const g = c.createLinearGradient(x, y, x2, y2); st.forEach((s, i) => g.addColorStop(i / (st.length - 1), s)); return g; };
const shut = (c, x, y, r, col) => { c.save(); c.translate(x, y); c.rotate(0.6); c.fillStyle = col; c.beginPath(); c.arc(0, r * 0.75, r * 0.34, 0, 7); c.fill(); c.beginPath(); c.moveTo(-r * 0.3, r * 0.4); c.lineTo(-r * 0.72, -r); c.lineTo(r * 0.72, -r); c.lineTo(r * 0.3, r * 0.4); c.closePath(); c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1; c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = r * 0.07; for (const k of [-0.35, 0, 0.35]) { c.beginPath(); c.moveTo(k * 0.8 * r, r * 0.35); c.lineTo(k * 1.4 * r, -r); c.stroke(); } c.restore(); }; // 發球的那邊：小羽球
const pt = d => { const [a, b] = d.s, T = d.target, cap = T === 21 ? 30 : T + 9, hi = Math.max(a, b); if (hi >= cap || (hi >= T && Math.abs(a - b) >= 2)) return null; if (a === b && a === cap - 1) return null; for (const i of [0, 1]) if (d.s[i] >= T - 1 && d.s[i] > d.s[1 - i]) return [i, d.games[i] >= (d.n === 3 ? 1 : 0) ? '賽點' : '局點']; return null; };
const DRAW = {
  1(c, d, fl) {
    c.fillStyle = grad(c, 0, 0, 0, H, '#0c1a33', '#060c1a'); c.fillRect(0, 0, W, H);
    c.fillStyle = grad(c, 0, 0, W, 0, '#1556b8', '#0f2f6b'); c.fillRect(0, 0, W, 92); c.fillStyle = '#ffb13d'; c.fillRect(0, 92, W, 5);
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; fit(c, d.label || '友誼賽', 52, 420); c.fillText(d.label || '友誼賽', 36, 49); c.textAlign = 'right'; c.fillStyle = '#cfe2ff'; c.font = `700 40px ${F}`; c.fillText(d.n === 3 ? `第 ${d.games[0] + d.games[1] + 1} 局` : `${d.target} 分制`, W - 36, 49);
    const P = pt(d); [['#39a0ff', '#1b6fd0'], ['#ff6a4d', '#c93620']].forEach(([a, b], i) => { const y = 106 + i * 203, h = 196; c.fillStyle = i ? '#101c36' : '#13223f'; c.fillRect(0, y, W, h); c.fillStyle = a; c.fillRect(0, y, 18, h);
      const nx = d.n === 3 ? 400 : 500; c.textAlign = 'left'; c.fillStyle = '#fff'; fit(c, d.names[i], 104, nx - 20); c.fillText(d.names[i], 52, y + h / 2 + (P && P[0] === i ? -24 : 4)); if (P && P[0] === i) { c.fillStyle = '#ffb13d'; c.font = `900 42px ${F}`; c.fillText(P[1], 54, y + h / 2 + 58); }
      if (d.server === i) shut(c, d.n === 3 ? 520 : 640, y + h / 2, 42, '#ffe08a');
      if (d.n === 3) { c.fillStyle = '#0a1326'; c.fillRect(596, y + 14, 126, h - 28); c.textAlign = 'center'; c.fillStyle = '#b9cbe8'; c.font = `900 110px ${F}`; c.fillText(d.games[i], 659, y + h / 2 + 8); }
      c.fillStyle = fl === i ? '#fff' : grad(c, 0, y, 0, y + h, a, b); c.fillRect(740, y + 6, W - 752, h - 12); c.textAlign = 'center'; c.fillStyle = fl === i ? b : '#fff'; c.font = `900 184px ${F}`; c.fillText(d.s[i], 740 + (W - 752) / 2, y + h / 2 + 14); });
  },
  2(c, d, fl) {
    c.fillStyle = grad(c, 0, 0, 0, H, '#181b20', '#0c0e12'); c.fillRect(0, 0, W, H); c.strokeStyle = '#e8e8e8'; c.lineWidth = 5; c.strokeRect(14, 14, W - 28, H - 28); c.textBaseline = 'middle'; c.textAlign = 'center';
    const P = pt(d); [0, 1].forEach(i => { const x = i ? 622 : 52, w = 350; c.fillStyle = '#f4f4f4'; fit(c, d.names[i], 62, w - 90); c.fillText(d.names[i], x + w / 2, 66); c.fillStyle = d.server === i ? '#3dff7a' : '#173322'; c.shadowColor = '#3dff7a'; c.shadowBlur = d.server === i ? 26 : 0; c.beginPath(); c.arc(i ? x + w - 8 : x + 8, 66, 17, 0, 7); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#050507'; c.fillRect(x, 112, w, 272); num(c, d.s[i], x + 32, 134, 128, 228, 30, fl === i ? '#ffe9a8' : '#ff3a24', '#22090a'); });
    c.fillStyle = '#d8d8d8'; c.font = `700 32px ${F}`; c.fillText(d.n === 3 ? '局數' : '分制', 512, 150); c.fillStyle = '#050507'; c.fillRect(426, 180, 172, 120); if (d.n === 3) { num(c, d.games[0], 436, 196, 52, 88, 0, '#ffb52e', '#221806', false); num(c, d.games[1], 536, 196, 52, 88, 0, '#ffb52e', '#221806', false); c.fillStyle = '#ffb52e'; c.fillRect(507, 220, 10, 10); c.fillRect(507, 250, 10, 10); } else num(c, d.target, 446, 196, 56, 88, 18, '#ffb52e', '#221806');
    for (const y of [330, 364]) { c.fillStyle = '#ff3a24'; c.shadowColor = '#ff3a24'; c.shadowBlur = 16; c.beginPath(); c.arc(512, y, 9, 0, 7); c.fill(); c.shadowBlur = 0; }
    c.fillStyle = '#050507'; c.fillRect(52, 404, W - 104, 74); const t = P ? `${d.names[P[0]]}　${P[1]}` : d.label || '羽球物語'; c.fillStyle = P ? '#ffb52e' : '#56e0ff'; c.shadowColor = c.fillStyle; c.shadowBlur = 14; fit(c, t, 50, W - 160); c.fillText(t, 512, 443); c.shadowBlur = 0;
  },
  3(c, d, fl) {
    c.fillStyle = grad(c, 0, 0, 500, H, '#0a3f9e', '#062052'); c.fillRect(0, 0, W, H); c.fillStyle = grad(c, 560, 0, W, H, '#b3261a', '#4d0b0c'); c.beginPath(); c.moveTo(560, 0); c.lineTo(W, 0); c.lineTo(W, H); c.lineTo(464, H); c.fill(); c.fillStyle = 'rgba(255,255,255,.05)'; for (let k = 0; k < 9; k++) { c.beginPath(); const x = k * 130 - 60; c.moveTo(x + 48, 0); c.lineTo(x + 92, 0); c.lineTo(x - 4, H); c.lineTo(x - 48, H); c.fill(); }
    c.strokeStyle = '#ffd27a'; c.lineWidth = 7; c.beginPath(); c.moveTo(560, 0); c.lineTo(464, H); c.stroke(); c.textBaseline = 'middle'; c.textAlign = 'center'; const P = pt(d);
    [0, 1].forEach(i => { const x = i ? 776 : 248; c.fillStyle = '#fff'; fit(c, d.names[i], 76, 330); c.fillText(d.names[i], x, 70); if (d.server === i) shut(c, i ? 964 : 60, 74, 34, '#ffe08a');
      c.font = `900 300px ${F}`; c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 18; c.shadowOffsetY = 8; c.fillStyle = fl === i ? '#ffe08a' : '#fff'; c.fillText(d.s[i], x, 268); c.shadowBlur = c.shadowOffsetY = 0;
      if (d.n === 3) for (let k = 0; k < 2; k++) { c.fillStyle = k < d.games[i] ? '#ffd27a' : 'rgba(255,255,255,.18)'; c.fillRect(x - 66 + k * 70, 420, 60, 16); } if (P && P[0] === i) { c.fillStyle = '#ffd27a'; c.font = `900 44px ${F}`; c.fillText(P[1], x + (i ? 160 : -160), 420); } });
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 456, W, 56); c.fillStyle = '#e9eefc'; c.font = `700 34px ${F}`; c.fillText([d.label, d.n === 3 ? `第 ${d.games[0] + d.games[1] + 1} 局` : '', `${d.target} 分制`].filter(Boolean).join('　·　'), 512, 486);
  },
};
export function makeBoard(style = 1) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const no = m => { m.userData.outlineParameters = { visible: false }; return m; }, g = new THREE.Group(), M = no(new THREE.MeshLambertMaterial({ color: 0x23272f })), M2 = no(new THREE.MeshLambertMaterial({ color: 0x3a404b })), bx = (w, h, d, x, y, z, m = M) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); g.add(q); return q; };
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.8), no(new THREE.MeshBasicMaterial({ map: tx, fog: false }))); scr.position.z = 0.02; g.add(scr);
  bx(5.64, 2.84, 0.3, 0, 0, -0.16); for (const s of [-1, 1]) { bx(5.96, 0.16, 0.44, 0, s * 1.49, -0.08, M2); bx(0.16, 3.14, 0.44, s * 2.9, 0, -0.08, M2); } // 外框比螢幕凸出來一點
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.13), no(new THREE.MeshBasicMaterial({ map: (() => { const k = document.createElement('canvas'); k.width = 384; k.height = 34; const q = k.getContext('2d'); q.fillStyle = '#3a404b'; q.fillRect(0, 0, 384, 34); q.fillStyle = '#c9d2e0'; q.font = `900 24px ${F}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('BADMINTON STORY', 192, 18); const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t; })(), fog: false }))); cap.position.set(0, -1.49, 0.145); g.add(cap);
  const gv = document.createElement('canvas'); gv.width = gv.height = 64; { const q = gv.getContext('2d'), r = q.createRadialGradient(32, 32, 6, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = r; q.fillRect(0, 0, 64, 64); }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(10, 6.4), no(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gv), color: [0, 0x2a62b8, 0x6a1c10, 0x6a4a80][style], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); halo.position.z = -0.33; g.add(halo); // 螢幕的光暈到後面的牆
  const rods = new THREE.Group(); for (const x of [-2, 2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), M2); r.position.set(x, 2.7, -0.15); rods.add(r); } g.add(rods);
  let last = null, fl = null, until = 0, now = 0;
  const paint = () => { if (!last) return; c.shadowBlur = 0; DRAW[style](c, last, fl); c.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1); for (let x = 0; x < W; x += 4) c.fillRect(x, 0, 1, H); c.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 1; k < 8; k++) c.fillRect(k * 128, 0, 1, H); for (let k = 1; k < 4; k++) c.fillRect(0, k * 128, W, 1); tx.needsUpdate = true; }; // LED 的點和一塊一塊模組的接縫
  return { g, halo, rods, set(d) { if (last && d.s[0] + d.s[1] === last.s[0] + last.s[1] + 1) { fl = d.s[0] > last.s[0] ? 0 : 1; until = now + 0.9; } else fl = null; last = d; paint(); }, // 得分的那一格亮一下
    tick(t) { now = t; if (fl !== null && t > until) { fl = null; paint(); } } };
}
