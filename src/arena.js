// 體育館場景：木地板、廣告看板、看台＋觀眾（會跟著歡呼跳）、計分大螢幕、裁判椅、天花板燈
// 觀眾用 InstancedMesh（身體一組、頭一組），手機上也只多兩次繪製
import * as THREE from 'three';

const noOutline = m => { m.userData.outlineParameters = { visible: false }; return m; };

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 木地板：一條一條的木板，深淺不一、有木紋
function woodTex() {
  const t = canvasTex(512, 512, (c, w, h) => {
    const n = 8, pw = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 3; j++) { // 每條木板分三段，接縫錯開
        const y0 = ((j + (i % 3) * 0.33) % 3) / 3 * h, l = h / 3;
        const k = 0.86 + Math.random() * 0.2;
        c.fillStyle = `rgb(${Math.round(205 * k)},${Math.round(146 * k)},${Math.round(88 * k)})`;
        c.fillRect(i * pw, y0, pw, l); c.fillRect(i * pw, y0 - h, pw, l);
        c.strokeStyle = 'rgba(90,50,20,0.10)'; c.lineWidth = 1;
        for (let g = 0; g < 5; g++) { // 木紋
          const x = i * pw + 4 + Math.random() * (pw - 8);
          c.beginPath(); c.moveTo(x, y0); c.bezierCurveTo(x + 3, y0 + l * 0.3, x - 3, y0 + l * 0.6, x + 1, y0 + l); c.stroke();
        }
        c.fillStyle = 'rgba(70,40,15,0.35)'; c.fillRect(i * pw, (y0 + l) % h - 1, pw, 2);
      }
      c.fillStyle = 'rgba(70,40,15,0.45)'; c.fillRect(i * pw, 0, 1.5, h);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 10);
  return t;
}

// 看板：重複的字
function boardTex(text, bg, fg) {
  return canvasTex(1024, 64, (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = fg; c.font = '900 40px "Noto Sans TC",sans-serif'; c.textBaseline = 'middle';
    let x = 20; while (x < w) { c.fillText(text, x, h / 2 + 2); x += c.measureText(text).width + 60; }
  });
}

export function buildArena(scene, toon) {
  const group = new THREE.Group(); scene.add(group);
  scene.background = new THREE.Color(0x2b3447);
  scene.fog = new THREE.Fog(0x2b3447, 32, 75);

  // 地板（取代原本的素色地板）
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), noOutline(new THREE.MeshToonMaterial({ map: woodTex(), color: 0xffffff })));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.002; floor.receiveShadow = true; group.add(floor);
  // 球場外圍一圈深綠色的地墊（比賽場地的樣子）
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 18.6), noOutline(toon(0x2f7357)));
  mat.rotation.x = -Math.PI / 2; mat.position.y = 0.002; mat.receiveShadow = true; group.add(mat);

  // 牆、天花板
  const wallM = noOutline(toon(0x3b4a66)), lowM = noOutline(toon(0x24324d)), ceilM = noOutline(toon(0x2a303c));
  const indoor = []; // 戶外場景要收起來的：牆、天花板、燈
  const wall = (w, h, x, y, z, ry, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; group.add(p); indoor.push(p); };
  wall(30, 12, 0, 6, -17, 0, wallM); wall(30, 12, 0, 6, 21, Math.PI, wallM);
  wall(40, 12, -14.5, 6, 2, Math.PI / 2, wallM); wall(40, 12, 14.5, 6, 2, -Math.PI / 2, wallM);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), ceilM); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 12, 2); group.add(ceil); indoor.push(ceil);
  // 天花板燈：一排排亮白的燈
  const lampM = noOutline(new THREE.MeshBasicMaterial({ color: 0xfff8e8 }));
  const lampG = new THREE.BoxGeometry(1.6, 0.12, 0.5);
  for (const x of [-6, -2, 2, 6]) for (let z = -12; z <= 16; z += 4) { const l = new THREE.Mesh(lampG, lampM); l.position.set(x, 11.8, z); group.add(l); indoor.push(l); }

  // 看台：遠端（對手身後）7 排、左右兩側 6 排，一階一階往上
  const seatA = noOutline(toon(0x2f5d8a)), seatB = noOutline(toon(0x3d72a6));
  const seats = []; // 觀眾座位 {x, y, z}
  const ROW = 0.85, RISE = 0.45;
  for (let r = 0; r < 7; r++) {
    const h = 0.5 + r * RISE, z = -9.7 - r * ROW;
    const b = new THREE.Mesh(new THREE.BoxGeometry(22, h, ROW), r % 2 ? seatA : seatB); b.position.set(0, h / 2, z - ROW / 2); group.add(b);
    for (let x = -10.2; x <= 10.2; x += 0.62) seats.push({ x, y: h, z: z - ROW * 0.55, face: 0 });
  }
  for (const s of [-1, 1]) for (let r = 0; r < 6; r++) {
    const h = 0.5 + r * RISE, x = s * (8.2 + r * ROW);
    const b = new THREE.Mesh(new THREE.BoxGeometry(ROW, h, 26), r % 2 ? seatA : seatB); b.position.set(x + s * ROW / 2, h / 2, -2); group.add(b);
    for (let z = -14.5; z <= 10.5; z += 0.62) seats.push({ x: x + s * ROW * 0.55, y: h, z, face: s });
  }

  // 觀眾：身體＋頭，顏色隨機（衣服），大約七成的位子有人
  const people = seats.filter(() => Math.random() < 0.72);
  const bodyG = new THREE.CapsuleGeometry(0.2, 0.32, 2, 6), headG = new THREE.SphereGeometry(0.13, 8, 6);
  const bodyM = noOutline(new THREE.MeshLambertMaterial()), headM = noOutline(new THREE.MeshLambertMaterial());
  const bodies = new THREE.InstancedMesh(bodyG, bodyM, people.length), heads = new THREE.InstancedMesh(headG, headM, people.length);
  const SHIRT = [0xe85d4a, 0xf2c14e, 0x4a90d9, 0xffffff, 0x2d2d2d, 0x6cc070, 0xd96fb0, 0xf08a3c, 0x8a6fd9, 0x3fb8b0];
  const SKIN = [0xf3d2b3, 0xe6b991, 0xc98e66, 0xf6dcc6];
  const HAIR = [0x1d1a18, 0x3b2a20, 0x5a3b26, 0x1d1a18, 0x8a6a4a];
  const col = new THREE.Color();
  people.forEach((p, i) => {
    p.phase = Math.random() * 6.28; p.rate = 9 + Math.random() * 5; p.amp = 0.5 + Math.random() * 0.7; p.fan = Math.random() < 0.6;
    bodies.setColorAt(i, col.setHex(SHIRT[Math.floor(Math.random() * SHIRT.length)]));
    heads.setColorAt(i, col.setHex(Math.random() < 0.5 ? HAIR[Math.floor(Math.random() * HAIR.length)] : SKIN[Math.floor(Math.random() * SKIN.length)]));
  });
  group.add(bodies, heads);
  const m4 = new THREE.Matrix4();
  function placePeople(t, cheer) {
    people.forEach((p, i) => {
      const jump = cheer > 0.02 && p.fan ? cheer * p.amp * 0.28 * Math.abs(Math.sin(t * p.rate + p.phase)) : 0;
      const sway = 0.015 * Math.sin(t * 1.3 + p.phase); // 平常也會微微動
      m4.makeTranslation(p.x, p.y + 0.36 + jump + sway, p.z); bodies.setMatrixAt(i, m4);
      m4.makeTranslation(p.x, p.y + 0.78 + jump + sway, p.z); heads.setMatrixAt(i, m4);
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  }
  placePeople(0, 0);

  // 廣告看板：遠端底線後面一排、左右兩側各一排
  const boardM = noOutline(new THREE.MeshBasicMaterial({ map: boardTex('羽球物語　BADMINTON STORY　', '#1d3f7a', '#ffffff') }));
  const boardM2 = noOutline(new THREE.MeshBasicMaterial({ map: boardTex('一起來打球！　SMASH！　', '#e2573b', '#fff4d6') }));
  const bf = new THREE.Mesh(new THREE.BoxGeometry(14, 0.75, 0.08), [lowM, lowM, lowM, lowM, boardM, lowM]); bf.position.set(0, 0.375, -8.9); group.add(bf);
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 14), [s < 0 ? boardM2 : lowM, s < 0 ? lowM : boardM2, lowM, lowM, lowM, lowM]);
    b.position.set(s * 5.6, 0.375, -2); group.add(b);
  }

  // 計分大螢幕（遠端牆上）＋兩旁的布條
  const sbCv = document.createElement('canvas'); sbCv.width = 512; sbCv.height = 256;
  const sbTex = new THREE.CanvasTexture(sbCv); sbTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), noOutline(new THREE.MeshBasicMaterial({ map: sbTex })));
  screen.position.set(0, 5.75, -16.9); group.add(screen);
  const frameB = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 3.0), noOutline(toon(0x111111))); frameB.position.set(0, 5.75, -16.95); group.add(frameB);
  const banner = (text, bg, x) => {
    const m = noOutline(new THREE.MeshBasicMaterial({ map: canvasTex(512, 128, (c, w, h) => {
      c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '900 64px "Noto Sans TC",sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 4);
    }) }));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), m); p.position.set(x, 5.4, -16.9); group.add(p);
  };
  banner('加油！', '#c2410c', -6.4); banner('羽球物語', '#1e5aa8', 6.4);
  let onScore = null, lastInfo = null; // onScore：新場館的記分板（board.js）
  function setScore(names, s0, s1, extra, info) {
    lastInfo = info || lastInfo; if (onScore && info) onScore(info);
    const c = sbCv.getContext('2d');
    c.fillStyle = '#0b0f16'; c.fillRect(0, 0, 512, 256);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#9fb3d1'; c.font = '700 34px "Noto Sans TC",sans-serif';
    c.fillText(names[0], 128, 52); c.fillText(names[1], 384, 52);
    c.font = '900 120px "Noto Sans TC",sans-serif';
    c.fillStyle = '#ffd84d'; c.fillText(String(s0), 128, 150);
    c.fillStyle = '#9fd0ff'; c.fillText(String(s1), 384, 150);
    c.fillStyle = '#ffffff'; c.fillText(':', 256, 145);
    if (extra) { c.fillStyle = '#9fb3d1'; c.font = '700 26px "Noto Sans TC",sans-serif'; c.fillText(extra, 256, 230); }
    sbTex.needsUpdate = true;
  }

  // 裁判椅（網子右邊）＋主審
  const chair = new THREE.Group();
  const metal = noOutline(toon(0x555b66));
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.05), metal); leg.position.set(x, 0.75, z); chair.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.75), toon(0x2e3a50)); seat.position.y = 1.52; chair.add(seat);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.4, 2, 8), toon(0x1f2a44)); body.position.set(0.05, 2.05, 0); chair.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), toon(0xf0cfae)); head.position.set(0.05, 2.55, 0); chair.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(0x2a2220)); hair.position.copy(head.position); chair.add(hair);
  chair.position.set(4.1, 0, 0); group.add(chair);

  // ---------------- 場景（商店賣的背景）----------------
  const woodM = floor.material, plainM = noOutline(toon(0x888888));
  const skyCache = {}, extraCache = {};
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), noOutline(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }))); skyMesh.visible = false; skyMesh.renderOrder = -1; group.add(skyMesh);
  const sky = (key, stops, deco) => (skyCache[key] ||= canvasTex(1024, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach(([p, col]) => g.addColorStop(p, col)); c.fillStyle = g; c.fillRect(0, 0, w, h); if (deco) deco(c, w, h); }));
  const put = (g, geo, mat2, list) => { // 一種東西擺很多個：只畫一次
    const im = new THREE.InstancedMesh(geo, mat2, list.length), q = new THREE.Object3D();
    list.forEach(([x, y, z, sx = 1, sy = sx, sz = sx, ry = 0], i) => { q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(0, ry, 0); q.updateMatrix(); im.setMatrixAt(i, q.matrix); });
    im.frustumCulled = false; g.add(im); return im;
  };
  const rnd = (a, b) => a + Math.random() * (b - a), lam = c => noOutline(new THREE.MeshLambertMaterial({ color: c })), bas = c => noOutline(new THREE.MeshBasicMaterial({ color: c }));
  const EXTRA = {
    sakura(g) {
      const spots = []; for (let x = -24; x <= 24; x += 5.2) spots.push([x + rnd(-1, 1), -20 + rnd(-2, 1.5)]); for (const s of [-1, 1]) for (let z = -15; z < 14; z += 5.5) spots.push([s * (17 + rnd(0, 2)), z]);
      put(g, new THREE.CylinderGeometry(0.22, 0.38, 5, 7), lam(0x5b3d30), spots.map(([x, z]) => [x, 2.5, z]));
      const puffs = [], puffs2 = []; for (const [x, z] of spots) for (let i = 0; i < 7; i++) (i % 2 ? puffs : puffs2).push([x + rnd(-1.8, 1.8), rnd(4.6, 7.6), z + rnd(-1.4, 1.4), rnd(1, 1.7)]);
      put(g, new THREE.IcosahedronGeometry(1, 1), lam(0xf5b3cd), puffs); put(g, new THREE.IcosahedronGeometry(1, 1), lam(0xffd3e2), puffs2);
    },
    beach(g) {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 46), noOutline(new THREE.MeshBasicMaterial({ color: 0x2f7fa0, fog: false }))); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.35, -42); g.add(sea);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, 40), noOutline(new THREE.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.55, fog: false }))); glow.rotation.x = -Math.PI / 2; glow.position.set(5.5, 0.4, -42); g.add(glow);
      const spots = [[-4.2, -20], [-8.6, -19], [-13, -20], [9, -19.5], [4.4, -21], [14, -18], [-18, -8], [18, -9]];
      put(g, new THREE.CylinderGeometry(0.16, 0.3, 8, 7), lam(0x7a5a3c), spots.map(([x, z]) => [x, 4, z]));
      const leaf = new THREE.ConeGeometry(0.42, 3.4, 4); leaf.rotateZ(Math.PI / 2 + 0.35); leaf.translate(1.6, -0.35, 0); leaf.scale(1, 1, 0.45);
      const lv = []; for (const [x, z] of spots) for (let i = 0; i < 8; i++) lv.push([x, 8.1, z, 1, 1, 1, i / 8 * 6.28]);
      put(g, leaf, lam(0x3f7d4a), lv);
    },
    city(g) {
      const tx = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#141a2c'; c.fillRect(0, 0, w, h); for (let y = 8; y < h - 8; y += 16) for (let x = 8; x < w - 8; x += 16) { c.fillStyle = Math.random() < 0.45 ? ['#ffd98a', '#ffe9c2', '#9fd0ff'][Math.floor(Math.random() * 3)] : '#1d2640'; c.fillRect(x, y, 9, 9); } });
      const m = noOutline(new THREE.MeshBasicMaterial({ map: tx, fog: false })), L = [];
      for (let x = -46; x <= 46; x += 5) L.push([x + rnd(-1, 1), 0, -40 + rnd(-6, 6), rnd(3.2, 5), rnd(6, 15), 4]);
      for (const s of [-1, 1]) for (let z = -34; z < 20; z += 6) L.push([s * (34 + rnd(0, 6)), 0, z, 4, rnd(6, 13), 4]);
      const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0); put(g, box, m, L.map(([x, , z, sx, sy, sz]) => [x, 0, z, sx, sy, sz]));
    },
  };
  // 每個場景：天空或室內、牆、看台、地板、地墊；court＝球場、hemi/sun＝燈光（main.js 用）
  const THEMES = {
    gym: { bg: 0x2b3447, wall: 0x3b4a66, low: 0x24324d, ceil: 0x2a303c, lamp: 0xfff8e8, seat: [0x2f5d8a, 0x3d72a6], mat: 0x2f7357, court: 0x3f9e74, hemi: [0xffffff, 0x806040, 1.3], sun: [0xffffff, 1.6] },
    blue: { bg: 0x1d2a44, wall: 0x2a4a7a, low: 0x1a2f55, ceil: 0x1b2438, lamp: 0xf2f8ff, seat: [0x23667a, 0x2f8296], mat: 0x1f4f86, court: 0x3478b8, hemi: [0xffffff, 0x506080, 1.3], sun: [0xffffff, 1.6] },
    neon: { bg: 0x120c22, wall: 0x271848, low: 0x1a1030, ceil: 0x120c1e, lamp: 0xd07bff, seat: [0x3a2468, 0x4a2f86], mat: 0x221a44, court: 0x3d3478, floor: 0x1a1430, hemi: [0xd8c8ff, 0x40205a, 1.25], sun: [0xe8d8ff, 1.3] },
    wood: { bg: 0x3a2a1e, wall: 0x8a6242, low: 0x5a3d28, ceil: 0x4a3424, lamp: 0xffe2b0, seat: [0x7a4f34, 0x8d6042], mat: 0x6b3f30, court: 0xa8583f, hemi: [0xfff2dc, 0x805030, 1.35], sun: [0xfff0d8, 1.6] },
    final: { bg: 0x1a1626, wall: 0x4a3a2c, low: 0x2a2030, ceil: 0x1c1822, lamp: 0xffd98a, seat: [0x8a6a2a, 0xa88234], mat: 0x1a2340, court: 0x2a4a8a, hemi: [0xfff4e0, 0x806040, 1.3], sun: [0xfff0d0, 1.6] }, // 世界賽決賽（生涯 6-8）
    sakura: { out: 1, bg: 0xcfe6f7, seat: [0x5f86a8, 0x7299b8], mat: 0x3d7f5c, court: 0x46a077, floor: 0x7fae6a, extra: 'sakura', sky: [[0, '#6fb4ea'], [0.35, '#a9d6f5'], [0.5, '#fbe3ee'], [1, '#fbe3ee']], hemi: [0xf0d2dc, 0xb08a88, 1.45], sun: [0xffb47c, 3.3], sunPos: [-10.2, 6.6, 2.4] },
    beach: { out: 1, bg: 0xf2a877, seat: [0x8a5a52, 0xa06a5c], mat: 0x3a86a8, court: 0x4fa8d0, floor: 0xe0bc8c, extra: 'beach', sky: [[0, '#4a3f7a'], [0.22, '#a8577f'], [0.38, '#f08a5a'], [0.5, '#ffd08a'], [1, '#ffd08a']], sunDisc: 1, hemi: [0xe6cfe0, 0x9a7468, 1.3], sun: [0xffb27a, 2.4], sunPos: [3.4, 5.6, -10.4] },
    city: { out: 1, bg: 0x0d1226, seat: [0x2b3558, 0x36426c], mat: 0x1d3350, court: 0x2f5f8f, floor: 0x2a2f3c, extra: 'city', sky: [[0, '#050814'], [0.35, '#101a3a'], [0.5, '#34305e'], [1, '#34305e']], stars: 1, hemi: [0xd8e2ff, 0x303a58, 1.25], sun: [0xe6ecff, 1.4] },
  };
  let themeKey = 'gym';
  function setTheme(key) {
    const T = THEMES[key] || THEMES.gym; themeKey = THEMES[key] ? key : 'gym';
    scene.background.set(T.bg); scene.fog.color.set(T.bg);
    for (const o of indoor) o.visible = !T.out;
    if (!T.out) { wallM.color.set(T.wall); lowM.color.set(T.low); ceilM.color.set(T.ceil); lampM.color.set(T.lamp); } else lowM.color.set(0x24324d);
    seatA.color.set(T.seat[0]); seatB.color.set(T.seat[1]); mat.material.color.set(T.mat);
    if (T.floor) { plainM.color.set(T.floor); floor.material = plainM; } else floor.material = woodM;
    floor.scale.setScalar(T.out ? 2.2 : 1);
    skyMesh.visible = !!T.out;
    if (T.out) {
      skyMesh.material.map = sky(key, T.sky, (c, w, h) => {
        if (T.stars) for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(255,255,255,${Math.random()})`; const r = Math.random() * 1.4 + 0.3; c.fillRect(Math.random() * w, Math.random() * h * 0.46, r, r); }
        if (T.stars) { c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(w * 0.83, h * 0.27, 11, 0, 7); c.fill(); }
        if (T.sunDisc) { const g = c.createRadialGradient(w * 0.775, h * 0.43, 2, w * 0.775, h * 0.43, 34); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.28, '#fff0b8'); g.addColorStop(0.32, '#ffd98a88'); g.addColorStop(1, '#ffd98a00'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
        if (key === 'sakura') for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,255,255,.55)'; const x = Math.random() * w, y = h * (0.2 + Math.random() * 0.22); for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(x + k * 14, y + Math.random() * 6, 20, 8, 0, 0, 7); c.fill(); } }
      });
      skyMesh.material.needsUpdate = true;
    }
    for (const k in extraCache) extraCache[k].visible = false;
    if (T.extra) { if (!extraCache[T.extra]) { const g = extraCache[T.extra] = new THREE.Group(); EXTRA[T.extra](g); group.add(g); } extraCache[T.extra].visible = true; }
    return T;
  }

  return {
    group, setScore, setTheme, set onScore(f) { onScore = f; if (f && lastInfo) f(lastInfo); }, get theme() { return themeKey; },
    setCrowdVisible(v) { bodies.visible = heads.visible = v; },
    update(t, cheer) { placePeople(t, cheer); },
  };
}
