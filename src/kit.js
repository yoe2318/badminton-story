// 運動套裝（2027-01-02 使用者：五套都放、男生也要有、生涯的正式比賽穿運動套裝、雙打同一配色）
// 模型（models/kit_<人>_<款>.vrm，tools/make_kit.py 做的）裡沒有衣服圖案；圖案是「比例圖」models/kit/*.webp：
// 左半 RGB＝這一點有多少主色、深色、點綴色（剩下是白），右半＝明暗。進遊戲才照配色畫成貼圖，所以一套衣服可以有任何顏色。
import * as THREE from 'three';
export const KITS = [[1, 'kit', '隊服'], [2, 'tee', '短袖短褲'], [3, 'track', '外套長褲'], [4, 'hoodie', '帽 T 短褲'], [5, 'dress', '無袖套裝']];
const CODE = { 0: 'P', 1: 'D', 2: 'E', 3: 'F', 4: 'G', 6: 'S2', 7: 'A', 8: 'H', 9: 'R1', 10: 'L2', 11: 'Y1' };
export const PEOPLE = Object.keys(CODE).map(Number);
export const kitId = (person, k) => 100 + person * 10 + k; // 模型編號：渋的隊服＝111、貓耳＝101～105、曜＝211～215
export const isKit = id => id >= 100, kitKind = id => (isKit(id) ? (id - 100) % 10 : 0), kitPerson = id => Math.floor((id - 100) / 10);
export const kitURL = id => `m2/kit_${CODE[kitPerson(id)]}_${KITS[kitKind(id) - 1][1]}.vrm`;
export const kindOf = url => KITS.find(K => url.includes('_' + K[1] + '.'))[0];
// 每個人自己的配色：[主色, 深色, 點綴]
const PAL = { 0: [0x2f8fe8, 0x1b2a55, 0xffc857], 1: [0xe8503f, 0x2a2f4a, 0xffc857], 2: [0x5fae6b, 0x3c5a45, 0xff9f6e], 3: [0x38b6d8, 0x2b2f63, 0xff7fa8], 4: [0xf08fb5, 0x6b4a86, 0xf4c04e],
  6: [0x1fa39a, 0x17394a, 0xffb347], 7: [0x6c86b8, 0x26304c, 0x9fe0e8], 8: [0x3a3d4a, 0x1a1b22, 0xe8483f], 9: [0x9a2540, 0x2c1a2c, 0xe8b84a], 10: [0x2f5fc4, 0x1e2750, 0xe8b23a], 11: [0xf0b030, 0x2c2b36, 0xe8603c] };
const rgb = h => [h >> 16 & 255, h >> 8 & 255, h & 255], hex = c => c.reduce((s, v) => s * 256 + Math.round(Math.min(255, Math.max(0, v))), 0);
// 只知道一個顏色（商店的染色、生涯對手的衣服色）時配出另外兩個：深色＝同色系壓暗、偏藍紫；點綴＝冷色配金、暖色配藍綠
export function palOf(person, col, kind) { // 無袖套裝整件一個顏色：自己的配色時用點綴色當主色（使用者看過的比較圖就是這樣）
  if (col === null || col === undefined) { const p = PAL[person] || PAL[1]; return kind === 5 ? [p[2], p[1], p[0]] : p; }
  const c = rgb(col), mx = Math.max(...c), mn = Math.min(...c), L = (mx + mn) / 510, sat = mx - mn;
  if (L > .82 && sat < 40) return [col, 0x34405e, 0x38a0d8]; // 白
  if (L < .25) return [hex(c.map(v => v + 14)), hex(c.map(v => v * .55)), 0xe8b23a]; // 黑
  const dark = hex(c.map((v, i) => v * .26 + [20, 22, 44][i])), warm = c[0] > c[2] + 20, gold = warm && c[1] > c[0] * .62;
  return [col, dark, gold ? 0xe8603c : warm ? 0xffd05c : 0xffc857];
}
const W = new Map(), T = new Map(); // 比例圖（解開的像素）、畫好的貼圖
const keyOf = name => { const m = /^Kit_([fmn]_\w+?_\d|[fm]_shoe)_/.exec(name); return m && m[1]; };
function weight(key) { // 同一張只抓一次；失敗就丟掉，下次再試
  if (!W.has(key)) W.set(key, (async () => { const im = new Image(); im.src = `models/kit/${key}.webp`; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return { n: im.height, d: x.getImageData(0, 0, c.width, c.height).data }; })().catch(e => { W.delete(key); throw e; }));
  return W.get(key);
}
function draw({ n, d }, pal) {
  const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), I = x.createImageData(n, n), o = I.data, [B, C, D] = pal.map(rgb), K = 1.25 / 255 / 255, WH = 246;
  for (let y = 0; y < n; y++) for (let i = (y * n * 2) * 4, s = i + n * 4, q = y * n * 4, e = q + n * 4; q < e; i += 4, s += 4, q += 4) {
    const b = d[i], k = d[i + 1], a = d[i + 2], w = Math.max(0, 255 - b - k - a), h = d[s] * K;
    for (let j = 0; j < 3; j++) o[q + j] = h * (b * B[j] + k * C[j] + a * D[j] + w * WH); o[q + 3] = 255; }
  x.putImageData(I, 0, 0); return c;
}
export async function prep(vrm) { // 載模型時先把比例圖抓好，之後換顏色就不用等
  const L = []; vrm.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { const k = keyOf(m.name); if (k) L.push(weight(k).then(w => { m.userData.kit = { k, w }; })); } }); await Promise.all(L); return L.length > 0;
}
export function paint(m, pal) { // 材質 m 換成這個配色；不是套裝的材質就不動
  const K = m.userData.kit; if (!K) return false; const key = K.k + pal.join(); let t = T.get(key);
  if (t) { T.delete(key); T.set(key, t); } else {
    t = new THREE.CanvasTexture(draw(K.w, pal)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; T.set(key, t);
    if (T.size > 30) { const [k0, t0] = T.entries().next().value; T.delete(k0); t0.dispose(); } } // dispose 之後還有人在用也沒關係：three.js 會自己重新上傳
  m.map = t; m.shadeMultiplyTexture = t; m.needsUpdate = true; m.uniformsNeedUpdate = true; return true;
}
