// 雙打的防守值（2027-01-01 使用者：殺球要能破壞對手的防守值，殺穿他；隊友要過來補，漏洞就變大）
// 只有對面的電腦有。每接一次殺球就扣，扣光＝破防：那一球打完美直接殺穿，不完美就被震成半場高球；之後幾秒他動作慢、隊友要一個人顧全場。
import * as THREE from 'three';
export const BRK = 4, BACK = 0.6, REGEN = 0.01, PER_POINT = 0.2; // 破防幾秒、恢復後剩多少、每秒回多少、每分之間回多少
const Q = { perfect: 0.55, good: 0.42, poor: 0.24 }, K = { jumpsmash: 1.25, smash: 1, stick: 0.9, slicesmash: 0.8 };
export const hpOf = lv => 1 + 0.02 * lv; // 5 級＝1.1、9 級＝1.18：越強越耐殺一點（等級高本來就比較會接，差太多會變成殺不動）
export const dmgOf = (key, q, lv, mine) => (Q[q] || Q.good) * (K[key] || 0) * (mine ? 1 : 0.6) / hpOf(lv); // 隊友殺的算六成，主要靠你
// 頭上的盾牌條
export function makeBar(scene) {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 40; const c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 20; s.visible = false; scene.add(s); let last = '';
  return { s, draw(v, brk, lag) { // v：剩多少；brk：破防還剩幾成時間（0＝沒破）；lag：剛被扣掉的那一段（亮白）
    const key = [Math.round(v * 60), Math.round(brk * 30), Math.round(lag * 60)].join(); if (key === last) return; last = key;
    c.clearRect(0, 0, 160, 40); const rr = (x, y, w, h, r, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
    rr(30, 9, 126, 22, 11, 'rgba(10,14,22,.78)'); const w = 118;
    if (brk > 0) rr(34, 13, Math.max(14, w * (1 - brk)), 14, 7, '#8d97a8'); else { if (lag > v) rr(34, 13, Math.max(14, w * lag), 14, 7, '#ffffff'); if (v > 0.01) rr(34, 13, Math.max(14, w * v), 14, 7, v > 0.6 ? '#4cc3ff' : v > 0.3 ? '#ffc23d' : '#ff5a45'); }
    c.beginPath(); c.moveTo(20, 2); c.lineTo(36, 8); c.lineTo(36, 20); c.quadraticCurveTo(34, 32, 20, 38); c.quadraticCurveTo(6, 32, 4, 20); c.lineTo(4, 8); c.closePath(); c.fillStyle = brk > 0 ? '#ff5a45' : '#e9f4ff'; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(10,14,22,.85)'; c.stroke();
    if (brk > 0) { c.strokeStyle = '#2a0d0a'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(22, 3); c.lineTo(15, 14); c.lineTo(25, 21); c.lineTo(17, 36); c.stroke(); }
    t.needsUpdate = true; } };
}
