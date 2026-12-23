// 配件（2026-12-23 使用者要求的變裝）：頭帶、帽子、運動眼鏡、毛巾、護腕。純幾何，不碰畫面
// 每個角色的頭、手腕、脖子大小都不一樣：先在站好（T 字）的姿勢量模型的頂點，再把配件做成剛好貼合的形狀，掛在骨頭上跟著動
// 穿模（2026-12-23 使用者：配件都會穿模，上網查怎麼解決）：照 VRChat「帽子かぶれるヘア」那類工具的做法——
// 戴上配件時，把穿出配件的頭髮頂點收到配件裡面（帽簷、頭帶以下不動）；眼鏡、毛巾則把擋到的頭髮推到配件外面。拿掉配件就還原。
// 貓耳（ears）：帽子開兩個洞讓耳朵露出來，耳朵的頂點不收（2026-12-23 使用者決定）
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BINS = 48;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 收集某些材質的頂點：world＝世界座標（量尺寸用）；entries＝可以改的頂點（收頭髮用，記住原本的位置）
function scan(vrm, rx, keep) { // keep(o, i)：另外挑頂點（例如只要／不要帽 T 的帽子）
  const world = [], byAttr = new Map(), v = V();
  vrm.scene.traverse(o => {
    if (!o.isMesh) return;
    const mats = [].concat(o.material), pos = o.geometry.attributes.position, idx = o.geometry.index, groups = o.geometry.groups;
    const want = mats.map(m => rx.test(m.name || '') && !/Outline/.test(m.name || ''));
    if (!want.some(Boolean)) return;
    const take = new Uint8Array(pos.count);
    const G = mats.length > 1 && groups.length ? groups.filter(g => want[g.materialIndex]) : [{ start: 0, count: idx ? idx.count : pos.count }];
    for (const g of G) for (let i = g.start; i < g.start + g.count; i++) take[idx ? idx.getX(i) : i] = 1; // 好幾個物件共用同一份頂點：只取這個物件用到的（不然會重複算好幾十次）
    let e = byAttr.get(pos); if (!e) byAttr.set(pos, e = { attr: pos, geo: o.geometry, set: new Uint8Array(pos.count), mw: o.matrixWorld.clone(), inv: o.matrixWorld.clone().invert() });
    for (let i = 0; i < pos.count; i++) if (take[i] && !e.set[i] && (!keep || keep(o, i))) { e.set[i] = 1; world.push(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).clone()); }
  });
  const entries = [...byAttr.values()].map(e => ({ ...e, list: [...e.set.keys()].filter(i => e.set[i]) }));
  return { world, entries };
}
// 帽 T 的帽子（VRoid 的帽子綁在 J_Sec_C_Hood 這根會晃的骨頭上）：毛巾、圍巾掛在脖子上、在帽子裡面，量身體時不算帽子
function isHood(o, i) {
  if (!o.isSkinnedMesh || !o.skeleton) return false;
  const hb = o.userData.hoodB ??= o.skeleton.bones.map((b, k) => (/Hood(?!String)/.test(b.name) ? k : -1)).filter(k => k >= 0); if (!hb.length) return false;
  const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; if (!si || !sw) return false;
  let w = 0; for (let c = 0; c < 4; c++) if (hb.includes(si.getComponent(i, c))) w += sw.getComponent(i, c); return w > 0.25;
}
const box = P => { const b = new THREE.Box3(); for (const p of P) b.expandByPoint(p); return b; };
const qt = (a, t) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * t))]; };

// 某個高度的一圈：每個角度最外面的點有多遠（沒有點的角度用左右補）
function ring(P, c, y, dy, f, maxR = Infinity, skip, clamp = true) {
  const r = new Float32Array(BINS), a0 = Math.atan2(f.x, f.z);
  for (const p of P) {
    if (Math.abs(p.y - y) > dy || (skip && skip(p))) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > maxR) continue;
    const k = binOf(a0, dx, dz);
    if (d > r[k]) r[k] = d;
  }
  if (!r.some(x => x > 0)) return null;
  for (let k = 0; k < BINS; k++) if (!r[k]) { let a = 1; while (!r[(k + a) % BINS] && !r[(k - a + BINS) % BINS] && a < BINS) a++; r[k] = r[(k + a) % BINS] || r[(k - a + BINS) % BINS]; }
  const s = r.map((_, k) => (r[(k + BINS - 1) % BINS] + 2 * r[k] + r[(k + 1) % BINS]) / 4); // 平滑一點
  const med = [...s].sort((a, b) => a - b)[BINS >> 1];
  return { r: clamp ? s.map(x => Math.min(x, med * 1.3)) : r.map((x, k) => Math.max(x, s[k])), a0, med }; // 翹起來的髮尾不算（頭骨不裁：耳朵也要包住）
}
const binOf = (a0, dx, dz) => Math.floor((((Math.atan2(dx, dz) - a0) / (2 * Math.PI)) % 1 + 1) % 1 * BINS) % BINS;
const dirAt = (R, k) => { const a = R.a0 + k / BINS * 2 * Math.PI; return V(Math.sin(a), 0, Math.cos(a)); };
const rAt = (R, dx, dz) => { const t = (((Math.atan2(dx, dz) - R.a0) / (2 * Math.PI)) % 1 + 1) % 1 * BINS, k = Math.floor(t) % BINS, u = t - Math.floor(t); return R.r[k] * (1 - u) + R.r[(k + 1) % BINS] * u; };

// 量好各部位：頭的中心、前方、眼睛高度、頭皮頂、脖子、手腕；ears＝貓耳角色
export function measure(vrm, opts = {}) {
  const hb = n => vrm.humanoid.getNormalizedBoneNode(n), wp = n => { const b = hb(n); return b ? b.getWorldPosition(V()) : null; };
  vrm.scene.updateMatrixWorld(true);
  const H0 = scan(vrm, /HAIR/i), hair = H0.world, scalp = scan(vrm, /HairBack/i).world;
  const SK = scan(vrm, /Face_00_SKIN|FACE.*SKIN|Face.*SKIN|HairBack/i).world; // 頭骨＝臉的皮膚＋頭皮（帽子、頭帶照這個做，不照頭髮）
  const face = scan(vrm, /Face_00_SKIN|FACE.*SKIN|Face.*SKIN/i).world, eyes = scan(vrm, /EyeWhite|EyeIris/i).world, body = scan(vrm, /Body.*SKIN|SKIN.*Body|Tops|Onepice|Jersey|CLOTH/i, (o, i) => !isHood(o, i)).world, hood = scan(vrm, /Tops|CLOTH/i, isHood).world;
  const H = wp('head'), N = wp('neck'), E = box(eyes.length ? eyes : face), EC = E.getCenter(V()), F = box(face);
  const f = V(EC.x - H.x, 0, EC.z - H.z).normalize(), sd = V(f.z, 0, -f.x), c = V(H.x, 0, H.z).addScaledVector(f, (F.max.z - F.min.z) * 0.15); // 前方＝頭的骨頭往眼睛的方向
  const eyeY = EC.y, unit = (F.max.x - F.min.x) * 0.75; // unit＝臉寬（當尺）
  // 沒有 HairBack 的角色（玄）：後腦勺的頭皮在身體網格裡 → 頭骨骨頭以上的身體皮膚也算頭骨（不然帽子只量到臉、做太小，後面的頭髮被壓進頭裡像光頭）
  const headSkin = scalp.length ? [] : scan(vrm, /Body.*SKIN|SKIN.*Body/i).world.filter(p => p.y > H.y); for (const p of headSkin) SK.push(p);
  const skull = scalp.length ? box(scalp).max.y : headSkin.length > 20 ? box(headSkin).max.y : qt(hair.map(p => p.y), 0.85);
  // 貓耳：頭皮頂以上、偏左右兩邊的頭髮
  const lat = p => (p.x - c.x) * sd.x + (p.z - c.z) * sd.z, isEar = p => opts.ears && p.y > skull + unit * 0.12 && Math.abs(lat(p)) > unit * 0.12;
  const ears = [];
  if (opts.ears) for (const s of [-1, 1]) {
    const E2 = hair.filter(p => isEar(p) && Math.sign(lat(p)) === s); if (E2.length < 10) continue;
    const base = E2.filter(p => p.y < skull + unit * 0.45), B = base.length ? base : E2, cx = B.reduce((a, p) => a + p.x, 0) / B.length, cz = B.reduce((a, p) => a + p.z, 0) / B.length;
    ears.push({ x: cx, z: cz, r: qt(B.map(p => Math.hypot(p.x - cx, p.z - cz)), 0.95) + unit * 0.04 });
  }
  const inEar = p => isEar(p) || (p.y > skull - unit * 0.2 && ears.some(e => Math.hypot(p.x - e.x, p.z - e.z) < e.r)); // 耳朵根部（耳洞那一圈）也算耳朵，不收
  const top = qt(hair.filter(p => !inEar(p)).map(p => p.y), 0.995);
  const rest = new Map(); for (const n of ['head', 'upperChest', 'chest', 'leftLowerArm', 'rightLowerArm']) { const b = hb(n); if (b) rest.set(b, b.matrixWorld.clone()); } // 量的這一刻骨頭在哪（之後角色會走動，要用這個換算）
  for (const e of H0.entries) { const a = e.attr; e.orig = Float32Array.from(a.array); e.ear = Uint8Array.from(e.list.map(i => (inEar(V().fromBufferAttribute(a, i).applyMatrix4(e.mw)) ? 1 : 0))); }
  const joints = [...(vrm.springBoneManager?.joints || [])].map(j => { j.settings = { ...j.settings }; return { j, y: j.bone.getWorldPosition(V()).y, s: { ...j.settings } }; }); // 每個關節自己一份設定（原本可能共用，改一個會改到全部） // 頭髮的物理（戴帽子時，帽子底下的髮絲不晃）
  return { vrm, hb, rest, hair, face, eyes, body, hood, H, N, c, f, sd, eyeY, top, skull, unit, ears, skullPts: SK, isEar: inEar, edits: H0.entries, tucks: new Map(), joints, freezes: new Map(),
    arm: { L: wp('leftUpperArm'), R: wp('rightUpperArm') }, hand: { L: wp('leftHand'), R: wp('rightHand') }, low: { L: wp('leftLowerArm'), R: wp('rightLowerArm') } };
}

// 把所有戴著的配件對頭髮的修改重算一次（先還原，再照順序套）
function retuck(M) {
  const v = V(), fns = [...M.tucks.values()];
  for (const e of M.edits) {
    const a = e.attr; a.array.set(e.orig); // 同一份頂點只有一個 entry（scan 合併過），先還原再套
    if (fns.length) e.list.forEach((i, j) => { if (e.ear[j]) return; v.fromBufferAttribute(a, i).applyMatrix4(e.mw); let hit = false; for (const fn of fns) if (fn(v)) hit = true; if (hit) { v.applyMatrix4(e.inv); a.setXYZ(i, v.x, v.y, v.z); } });
    a.needsUpdate = true; e.geo.boundingSphere = null;
  }
}
// 帽子、頭帶底下的髮絲不要晃（不然收進去的頭髮一晃又穿出來）：y0 以上的關節變很硬、沒有重力
function refreeze(M) {
  const ys = [...M.freezes.values()], y0 = ys.length ? Math.min(...ys) : Infinity;
  for (const { j, y, s } of M.joints) { Object.assign(j.settings, s); if (y >= y0) { j.settings.stiffness = 6; j.settings.gravityPower = 0; j.settings.dragForce = 1; } }
}
// 往中心收／往外推：p 在 c 為中心的水平距離改成 d2（w＝0～1 混合）
const setR = (p, c, d2, w = 1) => { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-6, k = 1 + (d2 / d - 1) * w; p.x = c.x + dx * k; p.z = c.z + dz * k; };

// 一圈帶子（頭帶、眼鏡）：照每個角度的半徑做，ang＝只做前面幾度
function band(R, c, y, h, pad, ang = Math.PI * 2) {
  const pos = [], ix = [], n = Math.max(2, Math.round(BINS * ang / (2 * Math.PI))), k0 = ang < Math.PI * 2 ? -n / 2 : 0;
  for (let i = 0; i <= n; i++) {
    const k = ((Math.round(k0 + i) % BINS) + BINS) % BINS, d = dirAt(R, k), rr = R.r[k] + pad;
    for (const yy of [y - h / 2, y + h / 2]) pos.push(c.x + d.x * rr, yy, c.z + d.z * rr);
    if (i < n) { const a = 2 * i; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  return geo(pos, ix);
}
// 圓角長方形的剖面（寬 t、高 h，角的半徑 rr）：倒圓角邊緣才接得到光（全直角的邊一看就是假的 3D）
function roundRect(t, h, rr = Math.min(t, h) * 0.45, seg = 3) {
  const out = [], cs = [[t - rr, h / 2 - rr, 0], [rr, h / 2 - rr, Math.PI / 2], [rr, -h / 2 + rr, Math.PI], [t - rr, -h / 2 + rr, Math.PI * 1.5]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= seg; i++) { const a = a0 + i / seg * Math.PI / 2; out.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return out;
}
// 有厚度、圓角的一圈（頭帶、眼鏡框、帽沿）：每個角度一個圓角剖面，繞一圈；uRep＝花紋沿著圈重複幾次
function thickBand(R, c, y, h, pad, t, ang = Math.PI * 2, uRep = 1) {
  const pos = [], ix = [], uv = [], n = Math.max(2, Math.round(BINS * ang / (2 * Math.PI))), full = ang >= Math.PI * 2, k0 = full ? 0 : -n / 2, S = roundRect(t, h), NS = S.length;
  for (let i = 0; i <= n; i++) { const k = ((Math.round(k0 + i) % BINS) + BINS) % BINS, d = dirAt(R, k); S.forEach(([o, yy], j) => { const rr = R.r[k] + pad + o; pos.push(c.x + d.x * rr, y + yy, c.z + d.z * rr); uv.push(i / n * uRep, j / NS); }); }
  for (let i = 0; i < n; i++) for (let s = 0; s < NS; s++) { const a = i * NS + s, b = i * NS + (s + 1) % NS, a2 = a + NS, b2 = b + NS; ix.push(a, a2, b, b, a2, b2); }
  return geo(pos, ix, uv);
}
function geo(pos, ix, uv) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; }
// 布料花紋（灰階，乘上配件顏色）：rib＝羅紋（頭帶、護腕）、cap＝斜紋布＋六片縫線＋帽沿車縫、brim＝帽簷車縫、terry＝毛巾布、ends＝毛巾兩端（加兩條線）
const TEX = new Map();
function fabric(kind) {
  if (TEX.has(kind)) return TEX.get(kind);
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), d = x.createImageData(N, N), a = d.data;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let v = 0.9 + (rnd() - 0.5) * 0.06;
    if (kind === 'rib') v = 0.86 + 0.12 * Math.sin(i / N * 2 * Math.PI * 16) + (rnd() - 0.5) * 0.05;
    if (kind === 'cap') { v = 0.93 + 0.04 * Math.sin((i + j) / N * 2 * Math.PI * 40) + (rnd() - 0.5) * 0.04; const u = i / N * 6 % 1; if (u < 0.012 || u > 0.988) v = 0.45; else if ((u < 0.04 || u > 0.96) && j % 8 < 4) v = 0.6; if (j < 14 && j > 9 && i % 10 < 6) v = 0.55; }
    if (kind === 'brim') { v = 0.94 + (rnd() - 0.5) * 0.05; for (const r0 of [0.2, 0.4, 0.6, 0.8]) if (Math.abs(j / N - r0) < 0.008 && i % 10 < 6) v = 0.6; }
    if (kind === 'strip') { v = 0.95 + rnd() * 0.05; if (rnd() < 0.05) v -= 0.07; const e = Math.min(i, N - 1 - i) / N; if (e < 0.012) v *= 0.82; else if (Math.abs(e - 0.05) < 0.012 || Math.abs(e - 0.075) < 0.006) v *= 0.72; if (j < 5 || j > N - 6) v *= 0.88; } // 毛巾布＋兩端各兩條織線＋收邊
    if (kind === 'terry' || kind === 'ends') { v = 0.94 + rnd() * 0.06; if (rnd() < 0.06) v -= 0.08; /* 毛巾布：亮一點（白毛巾才不會變灰） */ if (kind === 'ends' && (Math.abs(j / N - 0.72) < 0.03 || Math.abs(j / N - 0.84) < 0.015)) v *= 0.7; }
    const k = 4 * (j * N + i), c = Math.max(0, Math.min(255, v * 255)); a[k] = a[k + 1] = a[k + 2] = c; a[k + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX.set(kind, t); return t;
}
const tagged = (mesh, tex) => { mesh.userData.tex = tex; return mesh; };
// Blender 做的範本（2026-12-23 使用者：在 Blender 一件一件手工建模）。範本在「標準頭型」上做：帽沿 y=0、帽頂 y=1、前方 +Z、帽沿前方半徑 1；遊戲裡照每個角色量到的頭型對應過去
const TPL = {};
// 帽子後面開口的邊 → 搬到最近的拱形上：半寬 18.6°、高 0.2（範本座標，帽身高 1）
// 帽身是有厚度的封閉殼，開口邊是一圈「牆」：面的方向朝側面、不朝外的那些三角形，它們的點就是開口邊（內外兩層都搬，保持厚度）
function archOpening(g) {
  const P = g.attributes.position, I = g.index.array, key = i => P.getX(i).toFixed(4) + ',' + P.getY(i).toFixed(4) + ',' + P.getZ(i).toFixed(4), edge = new Set(), a = V(), b = V(), c = V();
  for (let t = 0; t < I.length; t += 3) { a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]);
    const m = V().add(a).add(b).add(c).divideScalar(3); if (m.z >= 0 || m.y < 0.01 || m.y > 0.3) continue;
    const n = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize(), rr = V(m.x, 0, m.z).normalize(); if (Math.abs(n.dot(rr)) < 0.5) for (let q = 0; q < 3; q++) edge.add(key(I[t + q])); }
  const A = 18.6 * Math.PI / 180, Hh = 0.2, pw = 2.5, C = Array.from({ length: 241 }, (_, i) => { const t = i / 240 * Math.PI; return [A * Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 2 / pw), Hh * Math.pow(Math.sin(t), 2 / pw)]; });
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); if (z >= 0 || y < 0.02 || y > 0.3 || !edge.has(key(i))) continue;
    const r = Math.hypot(x, z), th = Math.atan2(x, -z); if (Math.abs(th) > A * 1.25) continue;
    let best = C[0], bd = Infinity; for (const c of C) { const d = (c[0] - th) ** 2 + (c[1] - y) ** 2; if (d < bd) { bd = d; best = c; } }
    P.setXYZ(i, r * Math.sin(best[0]), Math.max(0.03, best[1]), -r * Math.cos(best[0])); }
}
export const hasTemplate = k => !!TPL[k];
export function setTemplate(k, gltf) { // gltf＝GLTFLoader 讀到的；每個物件留幾何和貼圖（顏色由遊戲上）
  const parts = []; gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); const P = g.attributes.position; let d0 = Infinity;
    if (k === 'cap' && o.name === 'Crown' && g.index) archOpening(g); // 後面的開口：Blender 是整格刪面挖的，邊是階梯狀 → 拉成平滑的拱形
    for (let i = 0; i < P.count; i++) d0 = Math.min(d0, Math.hypot(P.getX(i), P.getZ(i)));
    let prof = null; if (k === 'cap' && /Brim/.test(o.name)) { // 帽簷底面的側面形狀（往外每 0.04 一格最低點）：範本的帽簷越往外越往下垂，之後換成一片直的
      prof = new Float32Array(24).fill(NaN); for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = Math.hypot(x, z) - capE(Math.atan2(x, z)), b = Math.max(0, Math.min(23, Math.round(e / 0.04))); prof[b] = Number.isNaN(prof[b]) ? P.getY(i) : Math.min(prof[b], P.getY(i)); }
      for (let b = 1; b < 24; b++) if (Number.isNaN(prof[b])) prof[b] = prof[b - 1]; }
    parts.push({ name: o.name, geo: g, map: o.material.map || null, normalMap: o.material.normalMap || null, d0, prof }); });
  TPL[k] = parts;
}
const capE = th => { const c = Math.cos(th), s = Math.sin(th), rf = c > 0 ? 1 : 1.05; return 1 / Math.sqrt((c / rf) ** 2 + (s / 0.92) ** 2); }; // 跟 Blender 的 bl_cap.py 一樣
const capDome = h => Math.pow(Math.max(0, 1 - h * h), 0.38);
const useTpl = k => TPL[k] && !globalThis.__noTpl; // __noTpl＝測試用：比較程式做的
// 範本每個點照 f(x, y, z, 範本) 搬到這個角色身上；matOf(名字)＝用哪個材質；keep(中心點)＝false 的三角形拿掉（貓耳開洞）
function tplMesh(k, matOf, f, keep) {
  return TPL[k].map(T => {
    const g = T.geo.clone(), P = g.attributes.position; if (g.attributes.tangent) g.deleteAttribute('tangent'); // 形狀變了，舊的切線不對：讓法線貼圖自己算
    for (let i = 0; i < P.count; i++) P.setXYZ(i, ...f(P.getX(i), P.getY(i), P.getZ(i), T));
    if (keep && g.index) { const I = g.index.array, o = [], c = V(); for (let t = 0; t < I.length; t += 3) { c.set(0, 0, 0); for (let q = 0; q < 3; q++) c.x += P.getX(I[t + q]) / 3, c.y += P.getY(I[t + q]) / 3, c.z += P.getZ(I[t + q]) / 3; if (keep(c)) o.push(I[t], I[t + 1], I[t + 2]); } g.setIndex(o); }
    g.computeVertexNormals();
    const m = matOf(T.name).clone(); if (T.map) m.map = T.map; if (T.normalMap) { m.normalMap = T.normalMap; m.normalScale = new THREE.Vector2(1, 1); } if (m.emissive && T.map) m.emissiveMap = T.map;
    const mesh = new THREE.Mesh(g, m); mesh.name = T.name; return mesh;
  });
}
// 掛到骨頭上：幾何是世界座標，用量的那一刻的骨頭位置換成骨頭自己的座標
function attach(M, bone, mesh) { const inv = (M.rest.get(bone) || bone.matrixWorld).clone().invert(); mesh.geometry.applyMatrix4(inv); bone.add(mesh); return mesh; }

const KIT = {
  headband(M, mat) { // 額頭一圈，有厚度；穿出頭帶的頭髮收到頭帶底下
    const y = M.eyeY + M.unit * 0.42, h = M.unit * 0.17, P = [...M.hair, ...M.face].filter(p => !M.isEar(p));
    const R = ring(M.skullPts, M.c, y, h * 0.7, M.f, Infinity, null, false) || ring(P, M.c, y, h * 0.7, M.f); if (!R) return {};
    R.r = R.r.map(x => x + M.unit * 0.1); // 貼著頭骨，留頭髮被壓扁的厚度
    const g = thickBand(R, M.c, y, h, 0, M.unit * 0.06, Math.PI * 2, 1), m = M.unit * 0.05;
    const tuck = p => { const dy = Math.abs(p.y - y), w = 1 - ss(h * 0.5, h * 0.5 + M.unit * 0.25, dy); if (w <= 0) return false; const dx = p.x - M.c.x, dz = p.z - M.c.z, d = Math.hypot(dx, dz), lim = rAt(R, dx, dz) - m; if (d <= lim) return false; setR(p, M.c, lim, w); return true; };
    const out = p => (Math.abs(p.y - y) > h * 0.5 ? 0 : Math.hypot(p.x - M.c.x, p.z - M.c.z) - rAt(R, p.x - M.c.x, p.z - M.c.z)); // 檢查用：在頭帶範圍裡、比頭帶外面還外面多少
    if (useTpl('band')) { const af = Math.atan2(M.f.x, M.f.z); // Blender 的頭帶：高 1 → h，厚度一樣比例；內圈貼著 R
      const ms = tplMesh('band', () => mat.main, (x, yy, z, T) => { const th = af + Math.atan2(x, z), dx = Math.sin(th), dz = Math.cos(th), d2 = rAt(R, dx, dz) + (Math.hypot(x, z) - T.d0) * h; return [M.c.x + dx * d2, y + yy * h, M.c.z + dz * d2]; });
      return { parts: ms.map(m => [M.hb('head'), m]), tuck, out, freeze: y - h * 0.5 }; }
    return { parts: [[M.hb('head'), tagged(new THREE.Mesh(g, mat.main), 'rib')]], tuck, out, freeze: y - h * 0.5 };
  },
  cap(M, mat) { // 帽身：照頭骨（臉＋頭皮）每一層、每個角度的外圈，加一層厚度（被壓扁的頭髮）；穿出帽子的頭髮收進去；貓耳開洞
    const CO = globalThis.__capOpt || {}, y0 = M.eyeY + M.unit * (CO.front ?? 0.62), yB = M.eyeY + M.unit * 0.02, thick = M.unit * (CO.thick ?? 0.06), yS = M.skull, NL = 7, L = []; // 帽沿前高後低：前面在額頭、後面壓到後腦勺下面（真的帽子是這樣戴的）
    const rimY = (dx, dz) => { const c = (dx * M.f.x + dz * M.f.z) / (Math.hypot(dx, dz) || 1); return y0 - (y0 - yB) * Math.pow(Math.min(1, Math.max(0, (1 - c) / 2)), 1.3); }; // 浮點誤差會讓 c 稍微超過 1，次方就變 NaN
    const fw = M.f, sdv = M.sd, a0r = Math.atan2(fw.x, fw.z);
    for (let i = 0; i <= NL; i++) { // 每一層：一個剛好包住整圈頭骨的平滑橢圓（前、後、兩側各自的半徑）——帽子是硬挺平滑的，不跟著頭骨的點高低不平
      const y = yB + (yS - yB) * i / NL * 0.97, S2 = M.skullPts.filter(p => Math.abs(p.y - y) < M.unit * 0.06); if (S2.length < 6) continue;
      const df = S2.map(p => (p.x - M.c.x) * fw.x + (p.z - M.c.z) * fw.z), dl = S2.map(p => (p.x - M.c.x) * sdv.x + (p.z - M.c.z) * sdv.z);
      let rf = Math.max(M.unit * 0.2, ...df), rb = Math.max(M.unit * 0.2, ...df.map(x => -x)), rs = Math.max(M.unit * 0.2, ...dl.map(Math.abs));
      let k = 1; df.forEach((x, q) => { k = Math.max(k, Math.hypot(x / (x > 0 ? rf : rb), dl[q] / rs)); }); rf *= k; rb *= k; rs *= k; // 斜角的點也要包住
      const r = new Float32Array(BINS); for (let b = 0; b < BINS; b++) { const a = b / BINS * 2 * Math.PI, c = Math.cos(a), sn = Math.sin(a); r[b] = 1 / Math.hypot(c / (c > 0 ? rf : rb), sn / rs); }
      L.push({ y, R: { r, a0: a0r, med: rs }, e: [rf, rb, rs] }); }
    for (let j = L.length - 2; j >= 0; j--) L[j].R.r = L[j].R.r.map((x, b) => Math.max(x, L[j + 1].R.r[b])); // 越往下越寬（不會中間凹進去）
    if (L.length < 2) return {};
    const last = L[L.length - 1], apexY = yS + thick * (CO.top ?? 1.5), f = M.f; // 頂端多留一點（頭皮最高那幾點才包得住）
    // 帽身（2026-12-23 使用者：帽頂要圓弧、不要凹凸；每個人頭型不同戴起來有的醜）：不再一層一層照頭骨疊（每層寬窄不同會凹凸），
    // 改成每個角色只量一次頭的前、後、兩側最寬多少，套同一個平滑的圓頂（超橢圓），再整個放大到剛好包住頭骨
    // 2026-12-24：只量帽子真的蓋住的那部分頭（帽沿以上、不含耳朵）——以前連眼睛高度的臉頰、耳朵都算進去，帽子兩側被撐寬快四成，像安全帽
    const O = globalThis.__capOpt || {}, rimFit = O.fit !== 'old', P = O.P || (rimFit ? 2.2 : 2.6), HB = apexY - yB;
    const prof = y => { const h = Math.min(1, Math.max(0, (y - yB) / HB)); return Math.pow(1 - Math.pow(h, P), 1 / P); };
    const under = M.skullPts.filter(p => p.y > yB && (p.y - yB) / HB <= 0.88 && !(M.isEar && M.isEar(p)) && p.y >= rimY(p.x - M.c.x, p.z - M.c.z) - M.unit * 0.04);
    { const D = under.map(p => (p.x - M.c.x) * fw.x + (p.z - M.c.z) * fw.z); var CC = M.c.clone().addScaledVector(fw, under.length ? (Math.max(...D) + Math.min(...D)) / 2 : 0); } // 帽子的中心＝帽子蓋住的頭前後的正中間（M.c 偏向臉，帽頂和鈕扣會跑到前面；2026-12-23 使用者）
    const E0 = rimFit ? [0, 1, 2].map(() => M.unit * 0.2) : [0, 1, 2].map(q => Math.max(...L.map(l => l.e[q])));
    if (rimFit) for (const p of under) { const dx = p.x - CC.x, dz = p.z - CC.z, w = prof(p.y), a = (dx * fw.x + dz * fw.z) / w, b = Math.abs(dx * sdv.x + dz * sdv.z) / w; if (a > 0) E0[0] = Math.max(E0[0], a); else E0[1] = Math.max(E0[1], -a); E0[2] = Math.max(E0[2], b); }
    const base = (dx, dz) => { const d = Math.hypot(dx, dz) || 1, c = (dx * fw.x + dz * fw.z) / d, sn = (dx * sdv.x + dz * sdv.z) / d; return 1 / Math.hypot(c / (c > 0 ? E0[0] : E0[1]), sn / E0[2]); };
    let K = 1; for (const p of (rimFit ? under : M.skullPts)) { if (p.y <= yB || (p.y - yB) / HB > 0.88) continue; const dx = p.x - CC.x, dz = p.z - CC.z; K = Math.max(K, (Math.hypot(dx, dz) + thick) / (base(dx, dz) * prof(p.y))); }
    // 後腦勺往下到脖子越來越窄：帽子後面下緣跟著往內收（不然像裙襬翹出去）；收多少＝不碰到頭骨的最大值（最多 2 成）
    const H0 = 0.45, back = (dx, dz) => { const d = Math.hypot(dx, dz) || 1; return Math.max(0, -(dx * fw.x + dz * fw.z) / d); }, qq = y => { const h = (y - yB) / HB; return h >= H0 ? 0 : ((H0 - Math.max(0, h)) / H0) ** 2; };
    let T = 0; if (CO.taper ?? true) { T = 0.2; for (const p of under) { const dx = p.x - CC.x, dz = p.z - CC.z, w = back(dx, dz) * qq(p.y); if (w <= 0) continue; T = Math.min(T, (1 - (Math.hypot(dx, dz) + thick) / (K * base(dx, dz) * prof(p.y))) / w); } T = Math.max(0, T); }
    const shellR = (y, dx, dz) => K * base(dx, dz) * prof(y) * (1 - T * back(dx, dz) * qq(y));
    if (globalThis.__capDbg) { const G = {}; for (const p of under) { const dx = p.x - CC.x, dz = p.z - CC.z, d = Math.hypot(dx, dz) || 1, c = (dx * fw.x + dz * fw.z) / d, s3 = c > 0.5 ? 'f' : c < -0.5 ? 'b' : 's', key = s3 + Math.round(Math.atan2(dz, dx) * 4) + '_' + Math.round((p.y - yB) / M.unit * 6), g = (shellR(p.y, dx, dz) - d) / M.unit; G[key] = Math.min(G[key] ?? 9, g); } // 檢查用：每一小格（角度×高度）帽子離頭最外面那點多遠，前／側／後各平均
      const S3 = {}; for (const [k, g] of Object.entries(G)) (S3[k[0]] ||= []).push(g); const ext = A => { const d = A.filter(p => p.y > yB).map(p => (p.x - CC.x) * fw.x + (p.z - CC.z) * fw.z), l = A.filter(p => p.y > yB).map(p => Math.abs((p.x - CC.x) * sdv.x + (p.z - CC.z) * sdv.z)); return [Math.max(...d), -Math.min(...d), Math.max(...l), Math.max(...A.map(p => p.y)) - M.eyeY].map(x => +(x / M.unit).toFixed(2)); };
      globalThis.__capDbg.push({ face: ext(M.face), sk: ext(M.skullPts), hair: ext(M.hair.filter(p => !M.isEar(p))), u: M.unit, K, E0: E0.map(x => x / M.unit), gap: Object.fromEntries(Object.entries(S3).map(([k, a]) => [k, [a.reduce((s, x) => s + x, 0) / a.length, Math.max(...a)]])) }); }
    const NY = 8, Ys = [...L.map(l => l.y), ...Array.from({ length: NY }, (_, i) => last.y + (apexY - last.y) * (i + 1) / (NY + 1))], pos = [], ix = [], uv = [];
    Ys.forEach((y, j) => { for (let k = 0; k <= BINS; k++) { const d = dirAt(L[0].R, k % BINS), r = shellR(y, d.x, d.z); pos.push(CC.x + d.x * r, y, CC.z + d.z * r); uv.push(k / BINS, j / (Ys.length - 1)); } });
    const inEar = (x, z) => M.ears.some(e => Math.hypot(x - e.x, z - e.z) < e.r);
    for (let j = 0; j < Ys.length - 1; j++) for (let k = 0; k < BINS; k++) { const a = j * (BINS + 1) + k, b = a + BINS + 1, cx = (pos[3 * a] + pos[3 * (b + 1)]) / 2, cz = (pos[3 * a + 2] + pos[3 * (b + 1) + 2]) / 2;
      if (inEar(cx, cz) && Ys[j + 1] > M.skull - M.unit * 0.25) continue; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const ti = pos.length / 3, lj = (Ys.length - 1) * (BINS + 1); pos.push(CC.x, apexY, CC.z); uv.push(0.5, 1); for (let k = 0; k < BINS; k++) if (!inEar(pos[3 * (lj + k)], pos[3 * (lj + k) + 2])) ix.push(lj + k, ti, lj + k + 1);
    const vp = [], vi = [], vu = [], VL = M.unit * 0.62, n = 20, NR = 6, th = M.unit * 0.035; // 帽簷：前面半圈，有厚度、邊緣圓的，中間微微往下彎
    const brimPt = (i, s) => { const a = Math.atan2(f.x, f.z) + (i / n - 0.5) * Math.PI * 0.95, w = Math.cos((i / n - 0.5) * Math.PI * 0.95), d = V(Math.sin(a), 0, Math.cos(a)), r = shellR(L[0].y, d.x, d.z);
      return [CC.x + d.x * r + f.x * VL * w * s, L[0].y - VL * 0.16 * w * s - VL * 0.06 * Math.sin(Math.PI * s) * w, CC.z + d.z * r + f.z * VL * w * s]; };
    const PR = [...Array.from({ length: NR + 1 }, (_, j) => [j / NR, th / 2]), ...[0.25, 0.5, 0.75].map(q => [1 + Math.sin(q * Math.PI) * 0.03, th / 2 * Math.cos(q * Math.PI)]), ...Array.from({ length: NR + 1 }, (_, j) => [1 - j / NR, -th / 2])]; // 剖面：上面→圓邊→下面
    for (let i = 0; i <= n; i++) PR.forEach(([s, oy], j) => { const p = brimPt(i, Math.min(s, 1)), q = brimPt(i, Math.min(1, s + 0.01)); vp.push(p[0] + (s > 1 ? f.x * (s - 1) * VL : 0), p[1] + oy, p[2] + (s > 1 ? f.z * (s - 1) * VL : 0)); vu.push(i / n, j / PR.length); });
    for (let i = 0; i < n; i++) for (let j = 0; j < PR.length - 1; j++) { const a = i * PR.length + j, b = a + PR.length; vi.push(a, b, a + 1, a + 1, b, b + 1); }
    const rimR = { r: L[0].R.r.map((x, k) => shellR(L[0].y, ...dirAt(L[0].R, k).toArray().filter((_, q) => q !== 1)) - M.unit * 0.005), a0: L[0].R.a0 }; // 帽沿捲邊
    const rim = thickBand(rimR, CC, L[0].y + M.unit * 0.03, M.unit * 0.07, 0, M.unit * 0.03, Math.PI * 2, 6);
    const btn = new THREE.SphereGeometry(M.unit * 0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); btn.translate(CC.x, apexY - M.unit * 0.01, CC.z); // 帽頂鈕扣
    const m = M.unit * 0.06; // 收深一點：太貼近帽子表面，遠看時頭髮會從帽子上一塊塊閃出來
    // 頭皮在每個方向、高度有多外面（2026-12-23 玄：沒有 HairBack 那層、頭皮就是臉的皮膚——頭髮被收到頭皮的高度就被皮膚蓋住，戴帽子後腦像光頭）
    const SKB = new Map(), skKey = (dx, dz, y) => Math.round(Math.atan2(dx, dz) / (Math.PI / 12)) + ':' + Math.round(y / (M.unit * 0.08));
    for (const p of M.skullPts) { const dx = p.x - CC.x, dz = p.z - CC.z, k = skKey(dx, dz, p.y); SKB.set(k, Math.max(SKB.get(k) || 0, Math.hypot(dx, dz))); }
    const skullAt = (dx, dz, y) => { let b = 0; const a = Math.round(Math.atan2(dx, dz) / (Math.PI / 12)), h = Math.round(y / (M.unit * 0.08)); for (const da of [-1, 0, 1]) for (const dh of [-1, 0, 1]) b = Math.max(b, SKB.get(((a + da + 12) % 24 + 24) % 24 - 12 + ':' + (h + dh)) || SKB.get((a + da) + ':' + (h + dh)) || 0); return b; };
    const hairLim = (y, dx, dz, sr) => Math.min(sr - M.unit * 0.01, Math.max(sr - m, skullAt(dx, dz, y) + M.unit * 0.025)); // 頭髮最少留在頭皮外 0.025 個單位
    const tuck = p => { const ry = rimY(p.x - CC.x, p.z - CC.z);
      if (p.y < ry - M.unit * 0.02) { // 帽沿以下的頭髮
        // 前面（瀏海）：帽簷正下方 0.3 個單位內收到帽身裡面（不然會從帽簷戳出來），越往下收得越少，不壓到臉
        // 兩側、後面（2026-12-23 使用者：頭髮在帽子邊緣突然鼓出來像香菇）：從帽沿底下貼著出來，往下才慢慢散開（每往下 1 散開 SL），回到原本的髮型
        const dx = p.x - CC.x, dz = p.z - CC.z, d = Math.hypot(dx, dz) || 1, cf = (dx * fw.x + dz * fw.z) / d, drop = ry - p.y, R0 = shellR(ry, dx, dz) - m, wf = ss(0.2, 0.5, cf);
        const SL = CO.flare ?? 0.35, lim = R0 + (1 - wf) * drop * SL; let w = wf * Math.max(0, 1 - drop / (M.unit * 0.3)) + (1 - wf);
        // 帽簷底下（前面左右各約 80° 內）：帽簷往外每 1 往下約 0.37；頭髮在帽簷底面以上、又在帽身外面 → 一定要收進來（不然會穿過帽簷，2026-12-23 ヴィクトリア臉旁那撮）
        if (cf > 0.15 && d > R0 && drop < (R0 + m) * 0.05 + 0.4 * (d - R0) + M.unit * 0.05) w = 1;
        if (w <= 0 || d <= lim) return false; setR(p, CC, cf > 0.15 && w === 1 ? Math.min(lim, R0) : lim, w); return true; }
      let hit = false; if (p.y > apexY - m) { p.y = apexY - m; hit = true; }
      const dx = p.x - CC.x, dz = p.z - CC.z, d = Math.hypot(dx, dz), sr0 = shellR(Math.max(p.y, L[0].y), dx, dz), lim = Math.max(0, hairLim(p.y, dx, dz, sr0)); if (d > lim) { setR(p, CC, lim); hit = true; } return hit; };
    const out = p => (p.y < rimY(p.x - CC.x, p.z - CC.z) ? 0 : p.y > apexY ? p.y - apexY : Math.hypot(p.x - CC.x, p.z - CC.z) - shellR(p.y, p.x - CC.x, p.z - CC.z));
    const fz = yB - M.unit * 0.05;
    if (TPL.cap && !globalThis.__noTpl) { // Blender 的帽子（__noTpl＝測試用：比較程式做的）：範本上每個點 → 這個角色帽子外形上同樣比例的位置（細節是相對帽子表面的位移，照比例放大縮小）
      const a0 = Math.atan2(f.x, f.z), s = shellR(L[0].y, f.x, f.z), H = apexY - L[0].y, parts = [];
      for (const T of TPL.cap) {
        const g = T.geo.clone(), P = g.attributes.position, keep = [];
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), y = P.getY(i), z = P.getZ(i), th = Math.atan2(x, z), d = Math.hypot(x, z), dx = Math.sin(a0 + th), dz = Math.cos(a0 + th);
          let y2, d2;
          const ry = rimY(dx, dz);
          if (y > 1) { y2 = apexY + (y - 1) * s; d2 = d * s; } // 鈕扣
          else if (y >= 0) { y2 = ry + y * (apexY - ry); d2 = shellR(y2, dx, dz) + (d - capE(th) * capDome(y)) * s; }
          else { const bk = /Brim/.test(T.name) ? 0.68 : 1; let yy = y;
            if (T.prof) { const e = Math.max(0, d - capE(th)), t = Math.min(23, e / 0.04), b = Math.floor(t), yb = T.prof[b] + (T.prof[Math.min(23, b + 1)] - T.prof[b]) * (t - b); yy = y - yb + T.prof[0] + (CO.brimSlope ?? -0.2) * e; } // 帽簷是硬的：側面看是一直線往前、微微朝下（2026-12-23 使用者：帽簷出去之後會彎，不像真的帽子）；左右的弧度不動
            y2 = ry + yy * s * (bk < 1 ? (CO.drop ?? 0.85) : 1); d2 = shellR(ry, dx, dz) + (d - capE(th)) * s * bk; } // 帽簷、帽沿以下（帽簷短一點：動漫角色頭大，照真實比例會太長；2026-12-23 使用者）
          P.setXYZ(i, CC.x + dx * d2, y2, CC.z + dz * d2);
        }
        if (M.ears.length && g.index) { const I = g.index.array, out2 = []; for (let t = 0; t < I.length; t += 3) { let cx = 0, cy = 0, cz = 0; for (let q = 0; q < 3; q++) { cx += P.getX(I[t + q]); cy += P.getY(I[t + q]); cz += P.getZ(I[t + q]); } cx /= 3; cy /= 3; cz /= 3;
          if (cy > M.skull - M.unit * 0.25 && inEar(cx, cz)) continue; out2.push(I[t], I[t + 1], I[t + 2]); } g.setIndex(out2); } // 貓耳開洞
        g.computeVertexNormals();
        const m = (/Brim/.test(T.name) ? mat.dark || mat.main : mat.main).clone(); if (T.map) m.map = T.map; if (T.normalMap) { m.normalMap = T.normalMap; m.normalScale = new THREE.Vector2(1, 1); } if (m.emissive && T.map) m.emissiveMap = T.map;
        parts.push([M.hb('head'), new THREE.Mesh(g, m)]);
      }
      return { parts, tuck, out, freeze: fz };
    }
    return { parts: [[M.hb('head'), tagged(new THREE.Mesh(geo(pos, ix, uv), mat.main), 'cap')], [M.hb('head'), tagged(new THREE.Mesh(geo(vp, vi, vu), mat.dark || mat.main), 'brim')], [M.hb('head'), tagged(new THREE.Mesh(rim, mat.main), 'cap')], [M.hb('head'), new THREE.Mesh(btn, mat.main)]], tuck, out, freeze: fz };
  },
  glasses(M, mat) { // 鏡片離臉一點；鏡片內側擋到的瀏海推到鏡片前面（瀏海自然蓋在眼鏡上）
    const y = M.eyeY, h = M.unit * 0.3, FR = ring([...M.face, ...M.eyes], M.c, y, h * 0.6, M.f, M.unit * 1.2, null, false); if (!FR) return {}; // 量整個鏡片的高度（臉頰比眼睛那一條鼓）
    const gap = M.unit * 0.08, ang = Math.PI * 0.6;
    const lens = new THREE.Mesh(band(FR, M.c, y, h, gap, ang), mat.lens);
    const frame = new THREE.Mesh(thickBand(FR, M.c, y + h / 2, M.unit * 0.06, gap - M.unit * 0.012, M.unit * 0.04, ang + 0.1), mat.main);
    const rimB = new THREE.Mesh(thickBand(FR, M.c, y - h / 2, M.unit * 0.03, gap - M.unit * 0.006, M.unit * 0.025, ang + 0.05), mat.main); // 下緣細框
    const side = new THREE.Mesh(thickBand(FR, M.c, y + h * 0.4, M.unit * 0.04, M.unit * 0.04, M.unit * 0.025, Math.PI * 1.3), mat.main);
    const a0 = Math.atan2(M.f.x, M.f.z), m = M.unit * 0.025;
    const tuck = p => { const dy = Math.abs(p.y - y), w = 1 - ss(h * 0.6, h * 0.6 + M.unit * 0.2, dy); if (w <= 0) return false; const dx = p.x - M.c.x, dz = p.z - M.c.z;
      let da = Math.atan2(dx, dz) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > ang * 0.6) return false;
      const d = Math.hypot(dx, dz), out = rAt(FR, dx, dz) + gap + m; if (d >= out || d < rAt(FR, dx, dz) - M.unit * 0.05) return false; setR(p, M.c, out, w); return true; };
    const inLens = p => { if (Math.abs(p.y - y) > h / 2) return null; const dx = p.x - M.c.x, dz = p.z - M.c.z; let da = Math.atan2(dx, dz) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); return Math.abs(da) > ang / 2 ? null : [Math.hypot(dx, dz), rAt(FR, dx, dz) + gap]; };
    const out = (p, kind) => { const q = inLens(p); if (!q) return 0; const [d, L] = q; return kind === 'skin' ? d - L : (d < L && d > L - gap * 0.6 ? Math.min(L - d, d - (L - gap)) : 0); };
    if (useTpl('glasses')) { const af = Math.atan2(M.f.x, M.f.z), Sy = M.unit * 0.8; // Blender 的眼鏡：範本的臉半徑 1 → 這個角色每個角度的臉；高度照臉的大小
      const ms = tplMesh('glasses', n => /Lens/.test(n) ? mat.lens : mat.main, (x, yy, z) => { const th = af + Math.atan2(x, z), dx = Math.sin(th), dz = Math.cos(th), d2 = rAt(FR, dx, dz) * Math.hypot(x, z); return [M.c.x + dx * d2, y + yy * Sy, M.c.z + dz * d2]; });
      return { parts: ms.map(m => [M.hb('head'), m]), tuck, out, skinPts: [...M.face, ...M.eyes] }; }
    return { parts: [[M.hb('head'), lens], [M.hb('head'), frame], [M.hb('head'), rimB], [M.hb('head'), side]], tuck, out, skinPts: [...M.face, ...M.eyes] };
  },
  towel(M, mat) { // 運動毛巾（2026-12-23 重做，照真的毛巾）：一整條平的布（有厚度），從左胸往上、貼著肩膀斜坡繞過脖子後面、再垂到右胸；喉嚨前面是空的。兩端照胸口的弧度往下掉、有一點縱向布紋，跟著身體晃
    const u = M.unit, C = V(M.N.x, 0, M.N.z), yN = M.N.y - u * 0.05, af = Math.atan2(M.f.x, M.f.z);
    const Rn = ring(M.body, C, yN, u * 0.06, M.f, u * 0.55, null, false); if (!Rn) return {};
    const W = u * 0.55, TH = u * 0.045, clr = u * 0.035, NW = 8, yCap = yN + u * 0.12, te = 0.62, NS = 30, NE = 14, Lh = u * 2.5;
    const cs = (A, h) => A.map((_, k) => { let t = 0, w = 0; for (let j = -h; j <= h; j++) { const q = Math.cos(j / (h + 1) * Math.PI / 2); t += A[(k + j + A.length) % A.length] * q; w += q; } return t / w; }); // 繞一圈平滑
    const rn = cs(Array.from(Rn.r), 4), rIn = rel => { const t = ((rel / (2 * Math.PI)) % 1 + 1) % 1 * BINS, k = Math.floor(t) % BINS, f = t - Math.floor(t); return rn[k] * (1 - f) + rn[(k + 1) % BINS] * f + u * 0.05; };
    const dirR = rel => V(Math.sin(af + rel), 0, Math.cos(af + rel));
    const latOf = (x, z) => Math.abs((x - C.x) * M.sd.x + (z - C.z) * M.sd.z), armLat = Math.min(...['L', 'R'].map(k => M.arm[k] ? latOf(M.arm[k].x, M.arm[k].z) : Infinity)) * 0.85; // 肩膀尖端（上臂關節）以外不算：模型是 T 字站姿時手臂是平的，布會一路鋪到手臂上
    const BP = Array.from({ length: BINS }, () => []); // 每個角度：身體上半部的點 [離脖子多遠, 高度]
    for (const p of M.body) { if (p.y > yCap + u * 0.3 || p.y < yN - u * 4 || latOf(p.x, p.z) > armLat) continue; const dx = p.x - C.x, dz = p.z - C.z, rel = Math.atan2(dx, dz) - af; BP[Math.floor((((rel / (2 * Math.PI)) % 1) + 1) % 1 * BINS) % BINS].push([Math.hypot(dx, dz), p.y]); }
    const near3 = k => [k, (k + 1) % BINS, (k + BINS - 1) % BINS];
    const topAt = (k, r, y0, y1) => { let y = -Infinity; for (const q of near3(k)) for (const [rr, yy] of BP[q]) if (Math.abs(rr - r) < u * 0.06 && yy <= y1 && yy >= y0 && yy > y) y = yy; return y; }; // r 那裡、y0～y1 之間身體最高的地方
    const radAt = (k, y) => { let r = 0; for (const q of near3(k)) for (const [rr, yy] of BP[q]) if (Math.abs(yy - y) < u * 0.06 && rr > r) r = rr; return r; }; // 那個高度身體最外面
    // 肩膀、脖子後面那一段：每個角度一個橫切面，像真的布一樣從脖子開始一小步一小步往外鋪（每步一樣長，總寬 W）：前面還有身體就貼著走，超出身體的邊緣就直直往下垂
    const SH = [], st = W / NW;
    for (let i = 0; i <= NS; i++) { const rel = te + (2 * Math.PI - 2 * te) * i / NS, k = Math.floor((((rel / (2 * Math.PI)) % 1) + 1) % 1 * BINS) % BINS, d = dirR(rel);
      let r = rIn(rel), y = Math.min(yCap + u * 0.08, Math.max(topAt(k, r, yN - u * 0.6, yCap + u * 0.3), yN - u * 0.2)); const row = [[r, y]];
      for (let j = 1; j <= NW; j++) { const y2 = topAt(k, r + st, y - st * 2.5, y + st * 0.3);
        const past = latOf(C.x + d.x * (r + st), C.z + d.z * (r + st)) >= armLat; if (past) { y -= st * 0.12; row.push([r, y]); continue; } // 到肩膀尖端就停（不越過手臂往下垂）
        if (y2 > -Infinity) { const dy = y2 - y, L = Math.hypot(st, dy), sc = st / L; r += st * sc; y += dy * sc; } // 還在肩膀上：沿著斜坡走一步
        else { y -= st; r = Math.max(r, radAt(k, y) + clr); } // 超出邊緣：往下垂（離衣服留整個間距：背心比較厚）
        row.push([r, y]); }
      SH.push({ d, row }); }
    for (let j = 0; j <= NW; j++) { const rs = cs(SH.map(s => s.row[j][0]), 3); SH.forEach((s, i) => { s.row[j][0] = Math.max(rs[i], s.row[j][0]); }); } // 平滑只往外推，不往內拉（不然會陷進衣服）
    for (let j = 0; j <= NW; j++) { const o = SH.map(s => s.row[j][1]), y1 = cs(o, 3).map((y, i) => Math.max(y, o[i])), y2 = cs(y1, 2); SH.forEach((s, i) => { s.row[j][1] = Math.max(y2[i], o[i]); }); } // 沿著繞的方向平滑；但不低於量到的高度（衣領、肩膀的小凸起才不會穿出來） // 沿著繞的方向平滑（不要一格一格高低不平）
    if (M.hood && M.hood.length) { // 帽 T 的帽子（VRoid）：後頸那段毛巾退到帽子內側（反正被帽子蓋住；就算貼進脖子也看不到），不然會從帽子穿出來
      const HB = Array.from({ length: BINS }, () => []); for (const p of M.hood) { const dx = p.x - C.x, dz = p.z - C.z, rel = Math.atan2(dx, dz) - af; HB[Math.floor((((rel / (2 * Math.PI)) % 1) + 1) % 1 * BINS) % BINS].push([Math.hypot(dx, dz), p.y]); }
      SH.forEach(({ row }, i) => { const rel = te + (2 * Math.PI - 2 * te) * i / NS, k = Math.floor((((rel / (2 * Math.PI)) % 1) + 1) % 1 * BINS) % BINS;
        for (const pt of row) { let hm = Infinity; for (const q of near3(k)) for (const [rr, yy] of HB[q]) if (Math.abs(yy - pt[1]) < u * 0.15 && rr < hm) hm = rr; if (hm < Infinity && pt[0] + TH > hm - u * 0.04) pt[0] = Math.max(u * 0.05, hm - u * 0.04 - TH); } });
    }
    const shoulder = SH.map(({ d, row }) => row.map(([r, y]) => V(C.x + d.x * r, y + clr, C.z + d.z * r)));
    // 兩端：從鎖骨那裡垂下來；寬度方向慢慢轉成左右（面向前），照胸口的弧度往外推、過了胸口就直直往下掉
    const hang = (rel, top) => { const lat = V(M.f.z, 0, -M.f.x); if (lat.dot(dirR(rel)) < 0) lat.negate(); const cen = top[NW >> 1].clone(), y0 = top.reduce((a, p) => a + p.y, 0) / top.length, out = [top], prev = top.map(p => Math.hypot(p.x - C.x, p.z - C.z));
      for (let i = 1; i <= NE; i++) { const t = i / NE, b = ss(0, 0.3, t), y = y0 - Lh * t, Rb = ring(M.body, C, y, u * 0.08, M.f, u * 1.8, null, false), row = [];
        for (let j = 0; j <= NW; j++) { const v = j / NW - 0.5, tp = top[j], tg = cen.clone().addScaledVector(lat, v * W * (1 + 0.1 * t)), p = V(tp.x + (tg.x - tp.x) * b, tp.y + (y - tp.y) * Math.min(1, t * 6), tp.z + (tg.z - tp.z) * b);
          const dx = p.x - C.x, dz = p.z - C.z, d = Math.hypot(dx, dz) || 1e-6, need = Math.max(Rb ? rAt(Rb, dx, dz) + clr : 0, prev[j] - u * 0.012), fold = u * 0.018 * Math.sin((v + 0.5) * Math.PI * 3 + 0.7) * ss(0.15, 0.7, t); // 縱向布紋
          const r2 = Math.max(d, need) + fold; prev[j] = r2 - fold; p.x = C.x + dx / d * r2; p.z = C.z + dz / d * r2; row.push(p); }
        out.push(row); }
      return out; };
    const hA = hang(te, shoulder[0]), hB = hang(2 * Math.PI - te, shoulder[NS]);
    const rows = [...hA.slice(1).reverse(), ...shoulder, ...hB.slice(1)], NR = rows.length, nA = NE; // 從 A 端底下 → 繞過脖子 → B 端底下
    const hW = rows.map((_, i) => (i < nA ? (nA - i) / NE : i >= NR - NE ? (i - (NR - NE - 1)) / NE : 0) * Lh); // 每一排在接點下面多深（晃的時候用）
    // 布的上面＝貼身那面＋法線×厚度；兩面加上邊緣，接成一整條有厚度的布
    const len = [0]; for (let i = 1; i < NR; i++) len.push(len[i - 1] + rows[i][NW >> 1].distanceTo(rows[i - 1][NW >> 1]));
    const pos = [], uv = [], ix = [], hh = [], ref = V(C.x, yN - u * 1.4, C.z), RW = 2 * (NW + 1);
    for (let i = 0; i < NR; i++) { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(NR - 1, i + 1)], ring2 = [];
      for (let j = 0; j <= NW; j++) { const du = b[j].clone().sub(a[j]), dv = rows[i][Math.min(NW, j + 1)].clone().sub(rows[i][Math.max(0, j - 1)]), n = du.cross(dv).normalize(); if (n.dot(rows[i][j].clone().sub(ref)) < 0) n.negate(); ring2.push([rows[i][j].clone().addScaledVector(n, TH), j]); }
      for (let j = NW; j >= 0; j--) ring2.push([rows[i][j].clone(), j]);
      for (const [p, j] of ring2) { pos.push(p.x, p.y, p.z); uv.push(len[i] / len[NR - 1], j / NW); hh.push(hW[i]); } }
    for (let i = 0; i < NR - 1; i++) for (let q = 0; q < RW; q++) { const a = i * RW + q, b = i * RW + (q + 1) % RW, a2 = a + RW, b2 = b + RW; ix.push(a, a2, b, b, a2, b2); }
    for (const i of [0, NR - 1]) for (let q = 1; q < RW - 1; q++) i ? ix.push(i * RW, i * RW + q, i * RW + q + 1) : ix.push(0, q + 1, q); // 兩端封起來
    const g = geo(pos, ix, uv), bone = M.hb('upperChest') || M.hb('chest');
    // 頭髮：壓在布底下的推到布外面；檢查：在布裡面多深（用貼身那面的點，空間格子加速）
    const B = [], cell = u * 0.12, HS = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (let i = 0; i < NR; i++) for (let j = 0; j <= NW; j++) { const o = (i * RW + (2 * NW + 1 - j)) * 3, t = (i * RW + j) * 3, p = V(pos[o], pos[o + 1], pos[o + 2]), n = V(pos[t] - pos[o], pos[t + 1] - pos[o + 1], pos[t + 2] - pos[o + 2]).divideScalar(TH); B.push([p, n]); const k2 = key(p.x, p.y, p.z); (HS.get(k2) || HS.set(k2, []).get(k2)).push(B.length - 1); }
    const near = p => { let best = null, bd = Infinity; const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const q of HS.get(`${cx + a},${cy + b},${cz + c}`) || []) { const d = B[q][0].distanceToSquared(p); if (d < bd) { bd = d; best = B[q]; } }
      if (!best) return null; const v = p.clone().sub(best[0]), h = v.dot(best[1]), side = v.addScaledVector(best[1], -h).length(); return side < u * 0.07 ? [best, h] : null; };
    const m = u * 0.03, tuck = p => { const q = near(p); if (!q) return false; const [[, n], h] = q; if (h < -u * 0.12 || h > TH + m) return false; p.addScaledVector(n, TH + m - h); return true; };
    const out = (p, kind) => { const q = near(p); if (!q) return 0; const h = q[1]; return kind === 'skin' ? (h > 0 ? Math.min(h, u * 0.3) : 0) : (h > 0 && h < TH ? Math.min(h, TH - h) : 0); };
    const mesh = tagged(new THREE.Mesh(g, mat.main), 'strip'); mesh.userData.hang = Float32Array.from(hh);
    return { parts: [[bone, mesh]], sway: { mesh, f: M.f.clone(), s: V(M.f.z, 0, -M.f.x) }, tuck, out, skinPts: M.body.filter(p => p.y > yN - u * 3) };
  },
  wrist(M, mat) { // 兩手手腕：照前臂靠手那一段的外圈做（有袖子就套在袖口外面）
    const parts = [], cyl = [];
    for (const s of ['L', 'R']) {
      const hnd = M.hand[s], l = M.low[s]; if (!hnd || !l) continue;
      const ax = hnd.clone().sub(l), len = ax.length(); ax.normalize();
      const c = hnd.clone().addScaledVector(ax, -len * 0.16);
      const ds = []; for (const p of M.body) { const v = p.clone().sub(c), t = v.dot(ax); if (Math.abs(t) > len * 0.1) continue; const d = v.addScaledVector(ax, -t).length(); if (d < len * 0.26) ds.push(d); } // 很寬的袖子（浴衣）不算：護腕戴在袖子裡面
      const r0 = ds.length > 5 ? qt(ds, 0.1) : len * 0.12, tight = ds.filter(d => d < r0 * 1.5), r = tight.length > 5 ? qt(tight, 0.98) : r0; // 手臂本身（最內圈）＋貼身的袖口；寬袖子不算（護腕戴在袖子裡面）
      const R2 = r * 1.06 + len * 0.012, H2 = len * 0.17, T2 = len * 0.03, g = new THREE.LatheGeometry(roundRect(T2, H2).map(([o, yy]) => new THREE.Vector2(R2 - T2 * 0.3 + o, yy)).reverse().concat([]), 28); // 圓角的厚環
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), ax)); g.translate(c.x, c.y, c.z);
      const bn = M.hb(s === 'L' ? 'leftLowerArm' : 'rightLowerArm'); cyl.push({ c, ax, R: R2, half: len * 0.085 });
      if (useTpl('band')) { const e1 = (Math.abs(ax.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).cross(ax).normalize(), e2 = ax.clone().cross(e1), rin = R2 - T2 * 0.3; // Blender 的護腕（跟頭帶同一個範本）：沿著前臂繞一圈
        tplMesh('band', () => mat.main, (x, yy, z, T) => { const th = Math.atan2(x, z), d2 = rin + (Math.hypot(x, z) - T.d0) * H2 * 0.6, q = c.clone().addScaledVector(ax, yy * H2).addScaledVector(e1, Math.sin(th) * d2).addScaledVector(e2, Math.cos(th) * d2); return [q.x, q.y, q.z]; }).forEach(m => parts.push([bn, m])); g.dispose(); continue; }
      g.attributes.uv.array.forEach((x, q, A) => { if (q % 2 === 0) A[q] = x * 8; }); parts.push([bn, tagged(new THREE.Mesh(g, mat.main), 'rib')]);
    }
    const out = (p, kind) => { if (kind !== 'skin') return 0; let w = 0; for (const q of cyl) { const v = p.clone().sub(q.c), t = v.dot(q.ax); if (Math.abs(t) > q.half) continue; const d = v.addScaledVector(q.ax, -t).length(); const k = d - q.R; if (k > 0 && k < q.R * 0.5) w = Math.max(w, k); } return w; }; // 剛好貼著護腕穿出去的（寬袖子整個蓋在外面不算）
    return { parts, out, skinPts: M.body };
  },
};

// 戴一件配件，回傳拿掉它的函式。mats＝{ main, dark, lens }（遊戲那邊做好材質傳進來）
let tid = 0;
export function wear(M, kind, mats) {
  const r = (KIT[kind] || (() => ({})))(M, mats), parts = (r.parts || []).filter(p => p[0]), id = ++tid;
  const prep = mesh => { mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; // 會投影子（帽簷底下的臉會暗）
    if (mesh.userData.tex) { mesh.material = mesh.material.clone(); mesh.material.map = fabric(mesh.userData.tex); if (mesh.material.emissive) mesh.material.emissiveMap = mesh.material.map; } // 自發光也照布紋（不然花紋會被洗掉）
    Object.assign(mesh.material, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); }; // 畫在前面一點，貼著的頭髮、衣服不會從配件上閃出來
  for (const [bone, mesh] of parts) { prep(mesh); attach(M, bone, mesh); }
  let sw = null;
  if (r.swing && r.swing.bone) { const S = r.swing, g = new THREE.Group(), inv = (M.rest.get(S.bone) || S.bone.matrixWorld).clone().invert(); g.position.copy(S.piv.clone().applyMatrix4(inv));
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(inv)); S.mesh.traverse(o => { if (o.isMesh) prep(o); }); g.add(S.mesh); S.bone.add(g); sw = { g, q0: g.quaternion.clone(), prev: null, ax: 0, az: 0, vx: 0, vz: 0 }; parts.push([S.bone, g]); }
  if (r.tuck) { M.tucks.set(id, r.tuck); retuck(M); }
  if (r.freeze !== undefined) { M.freezes.set(id, r.freeze); refreeze(M); }
  const off = () => { for (const [bone, mesh] of parts) { bone.remove(mesh); mesh.traverse(o => o.geometry && o.geometry.dispose()); } if (M.tucks.delete(id)) retuck(M); if (M.freezes.delete(id)) refreeze(M); };
  let sy = null;
  if (r.sway) { const S = r.sway, bone = parts.find(p => p[1] === S.mesh)[0], RM = (M.rest.get(bone) || bone.matrixWorld).clone().invert(), R = new THREE.Matrix4().extractRotation(RM);
    sy = { S, bone, k: RM.getMaxScaleOnAxis(), base: Float32Array.from(S.mesh.geometry.attributes.position.array), fL: S.f.clone().applyMatrix4(R).normalize(), sL: S.s.clone().applyMatrix4(R).normalize(), prev: null, a: 0, b: 0, va: 0, vb: 0 }; }
  off.update = sw ? dt => swing(sw, dt) : sy ? dt => sway(sy, dt) : null; // 每一格呼叫：毛巾兩端跟著身體晃
  return off;
}
// 毛巾兩端：像鐘擺一樣，身體往哪邊動就往反方向甩一點，慢慢擺回來（彈簧＋阻尼）
const _w = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function swing(S, dt) {
  if (!dt) return; dt = Math.min(dt, 0.05); S.g.parent.updateWorldMatrix(true, false); const p = S.g.getWorldPosition(_w).clone();
  if (S.prev) { const v = p.clone().sub(S.prev).divideScalar(dt), inv = S.g.parent.getWorldQuaternion(_q).invert(), lv = v.applyQuaternion(inv); // 支點的速度（在胸口自己的座標）
    const tx = Math.max(-0.6, Math.min(0.6, lv.z * 0.12)), tz = Math.max(-0.5, Math.min(0.5, -lv.x * 0.12));
    S.vx += ((tx - S.ax) * 60 - S.vx * 7) * dt; S.vz += ((tz - S.az) * 60 - S.vz * 7) * dt; S.ax += S.vx * dt; S.az += S.vz * dt;
    S.g.quaternion.copy(S.q0).multiply(_q.setFromEuler(_e.set(S.ax, 0, S.az))); }
  S.prev = p;
}
// 毛巾兩端：同一條布上、接點以下的頂點照「往下多深」移動（像鐘擺：身體往前就往後甩），整條布不會斷開
function sway(Y, dt) {
  if (!dt) return; dt = Math.min(dt, 0.05); const P = Y.bone.getWorldPosition(V()), q = Y.bone.getWorldQuaternion(new THREE.Quaternion());
  if (Y.prev) { const v = P.clone().sub(Y.prev).divideScalar(dt), vf = v.dot(Y.fL.clone().applyQuaternion(q)), vs = v.dot(Y.sL.clone().applyQuaternion(q)), cl = (x, a, b) => Math.max(a, Math.min(b, x));
    const ta = cl(-vf * 0.12, -0.04, 0.5), tb = cl(-vs * 0.12, -0.4, 0.4);
    Y.va += ((ta - Y.a) * 60 - Y.va * 7) * dt; Y.vb += ((tb - Y.b) * 60 - Y.vb * 7) * dt; Y.a += Y.va * dt; Y.b += Y.vb * dt;
    const A = Y.S.mesh.geometry.attributes.position, H = Y.S.mesh.userData.hang, ar = A.array, B = Y.base, k = Y.k;
    for (let i = 0; i < H.length; i++) { const h = H[i]; if (!h) continue; const o = 3 * i, w = h * k; ar[o] = B[o] + (Y.fL.x * Y.a + Y.sL.x * Y.b) * w; ar[o + 1] = B[o + 1] + (Y.fL.y * Y.a + Y.sL.y * Y.b) * w; ar[o + 2] = B[o + 2] + (Y.fL.z * Y.a + Y.sL.z * Y.b) * w; }
    A.needsUpdate = true; }
  Y.prev = P;
}
export const KINDS = Object.keys(KIT);
// 檢查用（測試）：某件配件戴著時，頭皮／臉、頭髮（收過以後）有幾個點在外面、最多出去幾公分
export function auditPts(M, kind) { // 檢查用：穿出來的皮膚點在哪（相對脖子：左右、高低、前後，單位＝臉寬）
  const r = KIT[kind](M, { main: new THREE.MeshBasicMaterial(), dark: new THREE.MeshBasicMaterial(), lens: new THREE.MeshBasicMaterial() }); const o = [];
  for (const p of r.skinPts || M.skullPts) { const d = r.out(p, 'skin'); if (d > 0.001) { const v = p.clone().sub(M.N); o.push([+(v.dot(M.sd) / M.unit).toFixed(2), +(v.y / M.unit).toFixed(2), +(v.dot(M.f) / M.unit).toFixed(2), +(d * 100).toFixed(1)]); } } return o;
}
export function audit(M, kind) {
  const r = KIT[kind](M, { main: new THREE.MeshBasicMaterial(), dark: new THREE.MeshBasicMaterial(), lens: new THREE.MeshBasicMaterial() });
  for (const [, mesh] of r.parts || []) mesh.geometry.dispose();
  if (!r.out) return null;
  const v = V(), res = { skin: [0, 0], hair: [0, 0] }, note = (k, d) => { if (d > 0.001) { res[k][0]++; res[k][1] = Math.max(res[k][1], d); } };
  for (const p of r.skinPts || M.skullPts) note('skin', r.out(p, 'skin'));
  for (const e of M.edits) { const a = e.attr; e.list.forEach((i, j) => { if (e.ear[j]) return; v.fromBufferAttribute(a, i).applyMatrix4(e.mw); note('hair', r.out(v, 'hair')); }); }
  res.skin[1] = +(res.skin[1] * 100).toFixed(1); res.hair[1] = +(res.hair[1] * 100).toFixed(1); return res;
}
