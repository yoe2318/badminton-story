// 雙打的防守值（2027-01-01 使用者：殺球要能破壞對手的防守值，殺穿他；隊友要過來補，漏洞就變大）
// 2027-01-02 改版（使用者定的）：只要是電腦都有（對手、隊友）；厚度看強度、回復看體力、扣多少看球速。
// 每接一次殺球就扣，扣光＝破防：那一球打完美直接殺穿，不完美就被震成半場高球；之後幾秒他動作慢、隊友要一個人顧全場。
import * as THREE from 'three';
export const BRK = 4, TIRE = 0.4; // 破防幾秒；接重球扣多少體力（扣的防守值 × 這個）
export const MINV = 30, BASEV = 15, MAXD = 45, AI = 0.6; // 飛到面前的球速（km/h）超過 MINV 才扣，扣（球速 − BASEV），一球最多 MAXD；電腦打的算六成，主要靠你
export const hpOf = lv => 40 + 6 * lv; // 厚度：1 級 46、5 級 70、8 級 88、10 級 100
export const dmgOf = (kmh, mine) => (kmh <= MINV ? 0 : Math.min(MAXD, kmh - BASEV) * (mine ? 1 : AI));
const mix = (s, a, b, c) => (s >= 0.5 ? b + (a - b) * (s - 0.5) * 2 : c + (b - c) * s * 2); // s：體力 0～1；滿、一半、沒有
export const regenOf = s => mix(s, 0.015, 0.01, 0.003), pointOf = s => mix(s, 0.3, 0.2, 0.05), backOf = s => mix(s, 0.7, 0.6, 0.35); // 每秒回、每分之間回、破防後剩多少
// 頭上的盾牌條
export function makeBar(scene) {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 40; const c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 20; s.visible = false; scene.add(s); let last = '';
  const nc = document.createElement('canvas'); nc.width = 128; nc.height = 64; const d = nc.getContext('2d'), nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace; // 扣了多少：盾牌上面的大字
  const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: nt, transparent: true, depthTest: false, depthWrite: false, fog: false })); n.renderOrder = 21; n.visible = false; scene.add(n); let ln = '';
  return { s, n, num(hit) { if (hit === ln) return; ln = hit; d.clearRect(0, 0, 128, 64); d.font = '900 50px system-ui, sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.lineJoin = 'round'; d.lineWidth = 11; d.strokeStyle = 'rgba(10,14,22,.95)'; d.strokeText('−' + hit, 64, 34); d.fillStyle = hit >= 30 ? '#ffc23d' : '#fff'; d.fillText('−' + hit, 64, 34); nt.needsUpdate = true; },
    draw(v, brk, lag, hp = 100) { // v：剩多少；brk：破防還剩幾成時間（0＝沒破）；lag：剛被扣掉的那一段（亮白）
    const key = [Math.round(v * 60), Math.round(brk * 30), Math.round(lag * 60), hp].join(); if (key === last) return; last = key;
    c.clearRect(0, 0, 160, 40); c.save(); c.translate(59 * 0.55 * (1 - Math.min(1, hp / 100)), 0); // 短的也置中
    const rr = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    const w = 118 * (0.45 + 0.55 * Math.min(1, hp / 100)); rr(30, 9, w + 8, 22, 11, 'rgba(10,14,22,.78)'); // 條越長＝越厚
    if (brk > 0) rr(34, 13, Math.max(14, w * (1 - brk)), 14, 7, '#8d97a8'); else { if (lag > v) rr(34, 13, Math.max(14, w * lag), 14, 7, '#ffffff'); if (v > 0.01) rr(34, 13, Math.max(14, w * v), 14, 7, v > 0.6 ? '#4cc3ff' : v > 0.3 ? '#ffc23d' : '#ff5a45'); }
    c.beginPath(); c.moveTo(20, 2); c.lineTo(36, 8); c.lineTo(36, 20); c.quadraticCurveTo(34, 32, 20, 38); c.quadraticCurveTo(6, 32, 4, 20); c.lineTo(4, 8); c.closePath(); c.fillStyle = brk > 0 ? '#ff5a45' : '#e9f4ff'; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(10,14,22,.85)'; c.stroke();
    if (brk > 0) { c.strokeStyle = '#2a0d0a'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(22, 3); c.lineTo(15, 14); c.lineTo(25, 21); c.lineTo(17, 36); c.stroke(); }
    c.restore(); t.needsUpdate = true; } };
}
