// 寫實一點的體育館（2027-01-01 使用者：場景太假）：看台、牆、屋頂、桁架和燈光在 Blender 做好（blender/arena/build.py），遊戲只貼「光影圖」，手機不用即時算光。
// 先顯示原本的場館（arena.js），這裡全部載好才換上；載入失敗就一直用原本的。戶外三個場景（build_out.py）選到才下載：看台即時畫、遠景是 Cycles 算好的環景照片。
import * as THREE from 'three';
import { makeBoard } from './board.js?v=1590';
import { makeLive } from './live.js?v=1590';
import { makeUmpire } from './umpire.js?v=1590';

const noOutline = m => { m.userData.outlineParameters = { visible: false }; return m; };
// 光影圖存的是平方根（0～1），乘回去再放大
function lit(m, gain) {
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec3 lmT = texture2D(map, vMapUv).rgb; diffuseColor.rgb *= lmT * lmT * ${gain.toFixed(3)};`); };
  m.customProgramCacheKey = () => 'lit' + gain; return noOutline(m);
}
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// mood：0＝明亮的館、1＝暗場聚光（觀眾席暗、球場亮，像轉播的決賽）
export async function upgradeArena(arena, scene, { renderer, court, theme, mood = 0 }, base = 'models/arena/') {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const TL = new THREE.TextureLoader(), pack = {}, emb = async (n, g) => (await (pack[g] ||= import(`./arena_${g}.js`))).default[n], // 私人版不能放圖檔、模型檔：嵌在 arena_*.js
    tex = async (n, srgb, g = 'gym') => { const t = await TL.loadAsync(base + n).catch(async () => TL.loadAsync(await emb(n, g))); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; },
    gltf = (n, g) => new GLTFLoader().loadAsync(base + n).catch(async () => { const b = atob((await emb(n, g)).split(',')[1]), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return new GLTFLoader().parseAsync(u8.buffer, ''); }),
    json = (n, g) => fetch(base + n).then(r => { if (!r.ok) throw r.status; return r.json(); }).catch(() => emb(n, g));
  const [glb, shellT, floorT, woodT, crowdT, panoT, D] = await Promise.all([gltf('arena1.glb', 'gym'), tex('shell1.jpg'), tex('floor1.jpg'), tex('laminate_floor_02.jpg', 1), tex('crowd2.webp', 1), tex('pano1.jpg', 1), json('dims.json', 'gym')]);
  shellT.flipY = false; const DIM = mood ? 0.36 : 1, G = new THREE.Group(), R = mulberry(7), rnd = (a, b) => a + R() * (b - a);
  // ---- 建築 ----
  const M = { concrete: lit(new THREE.MeshBasicMaterial({ map: shellT, color: 0x7c818c }), 1.9 * DIM), wall: lit(new THREE.MeshBasicMaterial({ map: shellT }), 2.0 * DIM), roof: lit(new THREE.MeshBasicMaterial({ map: shellT, color: 0x565c68 }), 2.4 * DIM),
    metal: noOutline(new THREE.MeshLambertMaterial({ color: 0x4b525e })), door: noOutline(new THREE.MeshBasicMaterial({ color: 0x07080b })), lamp: noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })) };
  glb.scene.traverse(o => { if (o.isMesh) { const k = Object.keys(M).find(k => o.material.name.startsWith(k)); o.material = M[k] || M.metal; } }); G.add(glb.scene);
  // ---- 地板：木地板＋燈光的亮暗＋一點倒影；球場是 PVC 地墊 ----
  const pm = new THREE.PMREMGenerator(renderer); panoT.mapping = THREE.EquirectangularReflectionMapping; const env = pm.fromEquirectangular(panoT).texture; pm.dispose(); panoT.dispose();
  woodT.wrapS = woodT.wrapT = THREE.RepeatWrapping;
  const FW = 2 * D.XW, FD = D.ZF + D.ZN, PU = { uPool: { value: floorT }, uPm: { value: new THREE.Vector4(D.XW, FW, D.ZF, FD) }, uPk: { value: 1 }, uSat: { value: 1 } }, POOL0 = [floorT, [D.XW, FW, D.ZF, FD]], pool = (m, gain, lo, own) => { // 照世界座標查地板的光影圖（陰影照樣看得到）
    const u = own || PU; m.onBeforeCompile = s => { Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool; uniform vec4 uPm;').replace('#include <project_vertex>', `#include <project_vertex>\nvec4 pw = modelMatrix * vec4(transformed, 1.0); vPool = vec2((pw.x + uPm.x) / uPm.y, 1.0 - (pw.z + uPm.z) / uPm.w);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uPool; uniform float uPk, uSat; varying vec2 vPool;').replace('#include <map_fragment>', `#include <map_fragment>\nvec3 pl = texture2D(uPool, vPool).rgb; diffuseColor.rgb *= ${lo.toFixed(2)} + ${gain.toFixed(2)} * uPk * pl * pl;${own ? ' diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, uSat); vec2 ed = smoothstep(vec2(0.0), vec2(0.09), min(vPool, 1.0 - vPool)); diffuseColor.a *= ed.x * ed.y;' : ''}`); };
    m.customProgramCacheKey = () => 'pool' + gain + lo + !!own; return noOutline(m); };
  woodT.repeat.set(FW / 3.2, FD / 3.2);
  const wood = pool(new THREE.MeshStandardMaterial({ map: woodT, color: 0xd9c0a0, roughness: 0.3, envMap: env, envMapIntensity: 0.7 }), 0.95, 0.14);
  const grain = (() => { const n = 128, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const a = 128 + (R() - 0.5) * 46, b = 128 + (R() - 0.5) * 46; d.set([a, b, 255, 255], i * 4); } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
  const wear = (w, h) => { // 地墊的接縫和很淡的使用痕跡
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 1024; const c = cv.getContext('2d'); c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 260; i++) { const x = 256 + (R() + R() - 1) * 210, y = 512 + (R() + R() - 1) * 470, l = rnd(6, 34), a = R() * 6.28; c.strokeStyle = R() < 0.5 ? `rgba(0,0,0,${rnd(0.02, 0.07)})` : `rgba(255,255,255,${rnd(0.1, 0.35)})`; c.lineWidth = rnd(0.5, 2); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    for (let i = 0; i < 40; i++) { const x = R() * 512, y = R() * 1024, q = rnd(30, 110), g = c.createRadialGradient(x, y, 0, x, y, q), d = R() < 0.5; g.addColorStop(0, d ? 'rgba(0,0,0,.018)' : 'rgba(255,255,255,.25)'); g.addColorStop(1, d ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); }
    c.fillStyle = 'rgba(0,0,0,.13)'; for (let k = 1; k < 4; k++) c.fillRect(k * 128 - 0.5, 0, 1, 1024);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const pvc = (c, w, h) => { const nm = grain.clone(); nm.repeat.set(w * 2.2, h * 2.2); nm.needsUpdate = true; return pool(new THREE.MeshStandardMaterial({ color: c, map: wear(w, h), roughness: 0.36, normalMap: nm, normalScale: new THREE.Vector2(0.3, 0.3), envMap: env, envMapIntensity: 0.85 }), 0.62 + 0.1 * mood, 0.42 - 0.14 * mood); };
  const plane = (w, h, y, z, m) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.rotation.x = -Math.PI / 2; p.position.set(0, y, z); p.receiveShadow = true; G.add(p); return p; };
  plane(FW, FD, -0.002, (D.ZN - D.ZF) / 2, wood); const matM = pvc(0x2f7357, 10.4, 18.6); const matP = plane(10.4, 18.6, 0.002, 0, matM);
  const courtM = pvc(0x3f9e74, 7.1, 14.6), courtOld = court.material;
  // ---- 座椅：一張椅子畫很多次；觀眾一起放（室內、戶外共用）----
  crowdT.generateMipmaps = true; crowdT.minFilter = THREE.LinearMipmapLinearFilter;
  const UT = { value: 0 }, UC = { value: 0 }, UF = [{ value: scene.fog.color }, { value: scene.fog.near }, { value: scene.fog.far }], crowds = [];
  const stand = (D, G, seatK, rowK, tint, pplK = 1) => { // pplK＝人比椅子亮幾倍（以前人跟椅子一樣暗，臉是灰的，看起來可怕）
  const seats = [], ppl = [];
  const spot = (x, h, z, face, r) => { const ry = [0, -Math.PI / 2, Math.PI / 2, Math.PI][face], k = seatK - r * rowK; seats.push([x, h, z, ry, k]); if (R() < 0.84) ppl.push([x, h, z, face, k * pplK * rnd(0.88, 1.05)]); };
  for (let r = 0; r < D.n; r++) {
    const o = (r + 0.55) * D.row, h = D.h0 + r * D.rise, e = 0.55;
    for (let x = -D.x - o + e; x <= D.x + o - e; x += 0.55) if (D.AX.every(a => Math.abs(x - a) > 0.72)) { spot(x, h, -D.zf - o, 0, r); spot(x, h, D.zn + o, 3, r); }
    for (let z = -D.zf - o + e; z <= D.zn + o - e; z += 0.55) if (D.AZ.every(a => Math.abs(z - a) > 0.72)) { spot(D.x + o, h, z, 1, r); spot(-D.x - o, h, z, 2, r); }
  }
  const seatG = (() => { // 椅面＋椅背（一體成型的塑膠椅），明暗直接畫在頂點上
    const P = [], C = [], I = [], sec = [[0.24, 0.40, 0.8], [0.22, 0.45, 1.05], [-0.12, 0.42, 0.72], [-0.19, 0.47, 0.6], [-0.24, 0.80, 0.9], [-0.235, 0.86, 1.15], [-0.275, 0.85, 0.75], [-0.27, 0.45, 0.28], [-0.22, 0.37, 0.2]];
    for (const s of [-1, 1]) for (const [z, y, c] of sec) { P.push(s * (y > 0.8 ? 0.19 : 0.225), y, z); C.push(c, c, c); }
    const n = sec.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, i + n, j, j + n, i + n); } for (const q of [0, n]) for (const t of [[0, 1, 2], [0, 2, 8], [2, 3, 7], [2, 7, 8], [3, 4, 6], [3, 6, 7], [4, 5, 6]]) I.push(...t.map(k => k + q));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; })();
  const seatM = noOutline(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })), sm = new THREE.InstancedMesh(seatG, seatM, seats.length), q = new THREE.Object3D(), col = new THREE.Color();
  seats.forEach(([x, y, z, ry, k], i) => { q.position.set(x, y, z); q.rotation.y = ry; q.updateMatrix(); sm.setMatrixAt(i, q.matrix); sm.setColorAt(i, col.setScalar(k * rnd(0.9, 1.05))); }); sm.frustumCulled = false; G.add(sm);
  // ---- 觀眾：遊戲裡拍好的小圖（crowd2，2027-01-01 重拍：會笑、手放腿上、膚色亮、女生蓋毯子；20 種人 × 坐著、鼓掌、舉手 × 正面、斜側面），動作在顯示卡上換，不花 CPU ----
  const pg = new THREE.InstancedBufferGeometry(); pg.index = null; pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  const A = [], B = []; ppl.forEach(([x, y, z, face, k]) => { const turn = (face === 0 || face === 3) && R() < 0.34 ? (R() < 0.72 ? -Math.sign(x || 1) : Math.sign(x || 1)) : 0; /* 有些人轉頭看球或跟旁邊的人講話，不要整排都一樣 */ A.push(x + (face === 0 || face === 3 ? rnd(-0.055, 0.055) : 0), y + 0.34, z + (face === 0 ? 0.05 : 0), k * rnd(0.9, 1.04)); B.push(Math.floor(R() * 20), face === 1 ? 1 : face === 2 ? -1 : turn, R(), R() < 0.5 ? 1 : -1); });
  const nP = A.length / 4; pg.instanceCount = nP; pg.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); pg.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  const U = { uT: UT, uCheer: UC, uTint: { value: new THREE.Color(...tint) }, map: { value: crowdT }, fogColor: UF[0], fogNear: UF[1], fogFar: UF[2] };
  const crowd = new THREE.Mesh(pg, noOutline(new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 iA, iB; uniform float uT, uCheer; varying vec2 vU; varying float vK, vD, vH;
      void main() { float ph = iB.z * 6.283, fan = iB.z < 0.0 ? 0.0 : fract(iB.z * 17.3), up = smoothstep(fan * 0.55, fan * 0.55 + 0.2, uCheer) * step(0.001, uCheer), pose = 0.0;
        if (iB.z >= 0.0) { float s = sin(uT * (3.0 + fan * 2.0) + ph); if (up > 0.3) pose = fan < 0.6 ? (s > -0.35 ? 2.0 : 1.0) : 1.0; else if (fract(iB.z * 31.7 + floor(uT * 0.13 + iB.z * 5.0) * 0.37) < 0.06) pose = 1.0; }
        float jump = up * (1.0 - fan) * 0.16 * abs(sin(uT * (7.0 + fan * 5.0) + ph)) + 0.006 * sin(uT * 1.3 + ph);
        float side = abs(iB.y), m = side > 0.5 ? iB.y : iB.w; vec3 r = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
        float tall = 0.92 + 0.13 * fract(iB.z * 53.1), lean = (fract(iB.z * 91.7) - 0.5) * 0.13 + 0.018 * sin(uT * 0.5 + ph); vH = position.y; vec3 p = iA.xyz + r * (position.x * 0.508 + lean * position.y) * mix(1.0, tall, 0.6) + vec3(0.0, position.y * 1.3 * tall + jump, 0.0);
        vec2 c = vec2((position.x * m + 1.0) * 0.5, position.y); c = mix(vec2(0.01), vec2(0.99), c);
        vU = vec2((iB.x + c.x) / 20.0, 1.0 - (pose * 2.0 + side + 1.0 - c.y) / 6.0); vK = iA.w; vec4 v = viewMatrix * vec4(p, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 fogColor, uTint; uniform float fogNear, fogFar; varying vec2 vU; varying float vK, vD, vH;
      void main() { vec4 t = texture2D(map, vU, -0.7); if (t.a < 0.42) discard; t.rgb = mix(vec3(dot(t.rgb, vec3(0.3, 0.59, 0.11))), t.rgb, 0.84) * mix(0.74, 1.05, smoothstep(0.05, 0.62, vH)); gl_FragColor = vec4(mix(t.rgb * vK * uTint, fogColor, smoothstep(fogNear, fogFar, vD)), 1.0);
      #include <colorspace_fragment>
      }` }))); crowd.frustumCulled = false; G.add(crowd); crowds.push(crowd); return { seatM, seats: seats.length, people: nP }; };
  const inS = stand(D, G, mood ? 0.35 : 0.84, mood ? 0.025 : 0.06, mood ? [1.05, 1.0, 0.95] : [1, 1, 1], mood ? 1.45 : 1.05), seatM = inS.seatM;
  // ---- 場邊的 LED 看板（會慢慢捲動）----
  const led = (segs, px) => { const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 96; const c = cv.getContext('2d'); let x = 0; const w = 2048 / segs.length;
    for (const [t, a, b, f] of segs) { const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(x, 0, w + 1, 96); c.fillStyle = f; let fs = 56; do { c.font = `900 ${fs}px "Noto Sans TC",sans-serif`; } while (c.measureText(t).width > w * 0.86 && --fs > 20); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, 51); x += w; }
    c.fillStyle = 'rgba(0,0,0,.16)'; for (let y = 0; y < 96; y += 3) c.fillRect(0, y, 2048, 1); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.repeat.x = px; return t; };
  const L1 = led([['羽球物語', '#0b2f6b', '#1557a8', '#ffffff'], ['BADMINTON STORY', '#1557a8', '#0b2f6b', '#dff1ff'], ['SMASH !', '#b4231a', '#dd4a2c', '#fff3dc'], ['一起來打球', '#0d5a4a', '#16806a', '#f2fff8']], 0.8);
  let LF = null; const finalLed = () => LF ||= led([['世界賽決賽', '#5a3c08', '#b98a22', '#fff8e0'], ['WORLD FINAL', '#0f1a3c', '#24407a', '#ffe9a8'], ['羽球物語', '#b98a22', '#5a3c08', '#fff8e0'], ['CHAMPION', '#24407a', '#0f1a3c', '#ffe9a8']], 0.8); // 決賽場地的看板
  const ledM = noOutline(new THREE.MeshBasicMaterial({ map: L1, color: 0xe8e8e8 })), frameM = noOutline(new THREE.MeshLambertMaterial({ color: 0x15181f }));
  const board = (w, x, z, ry) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.78, 0.14), frameM), f = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.68), ledM); b.position.set(0, 0.4, -0.08); f.position.set(0, 0.42, 0.001); b.castShadow = false; g.add(b, f); g.rotation.y = ry; g.position.set(x, 0, z); both.add(g); };
  const both = new THREE.Group(); scene.add(both); board(11, 0, -8.95, 0); board(13, -5.9, -1.4, Math.PI / 2); board(13, 5.9, -1.4, -Math.PI / 2);
  // ---- 裁判椅（梯子型高腳椅）----
  const chair = new THREE.Group(), tube = (a, b, r = 0.022) => { const A3 = new THREE.Vector3(...a), B3 = new THREE.Vector3(...b), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A3.distanceTo(B3), 8), frameM); m.position.copy(A3).add(B3).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B3.sub(A3).normalize()); m.castShadow = true; chair.add(m); };
  for (const z of [-0.3, 0.3]) { tube([-0.55, 0, z * 1.25], [-0.25, 1.45, z]); tube([0.55, 0, z * 1.25], [0.25, 1.45, z]); tube([0.25, 1.45, z], [0.3, 2.1, z]); tube([-0.28, 1.72, z], [0.27, 1.72, z]); tube([-0.28, 1.45, z], [-0.28, 1.72, z]); }
  for (const t of [0.22, 0.44, 0.66, 0.88]) tube([-0.55 + 0.3 * t, 1.45 * t, -0.37 + 0.07 * t], [-0.55 + 0.3 * t, 1.45 * t, 0.37 - 0.07 * t]);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.6), noOutline(new THREE.MeshLambertMaterial({ color: 0x1f4f86 }))); pad.position.y = 1.47; const bk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.6), pad.material); bk.position.set(0.3, 1.92, 0); chair.add(pad, bk); chair.position.set(4.15, 0, 0); both.add(chair);
  { // 前面的桌板＋平板（記分用）、踏板
    const dk = noOutline(new THREE.MeshLambertMaterial({ color: 0x2a2f38 })), bx = (w, h, d, x, y, z, m, rz = 0) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.rotation.z = rz; q.castShadow = true; chair.add(q); return q; };
    bx(0.24, 0.025, 0.66, -0.43, 1.80, 0, pad.material); for (const z of [-0.3, 0.3]) tube([-0.28, 1.72, z], [-0.43, 1.79, z], 0.016); bx(0.015, 0.17, 0.25, -0.50, 1.90, -0.02, dk, 0.42); const sc = bx(0.004, 0.145, 0.22, -0.489, 1.905, -0.02, noOutline(new THREE.MeshBasicMaterial({ color: 0x9fd4ff })), 0.42); sc.castShadow = false; bx(0.26, 0.03, 0.56, -0.50, 1.06, 0, dk); for (const z of [-0.26, 0.26]) tube([-0.62, 1.05, z], [-0.27, 1.38, z], 0.014);
    const tn = (c => new THREE.MeshToonMaterial({ color: c, gradientMap: (() => { const t = new THREE.DataTexture(new Uint8Array([150, 215, 255].flatMap(v => [v, v, v, 255])), 3, 1); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })() }));
    makeUmpire(() => gltf('ump1.glb', 'gym'), tn).then(u => { u.root.position.set(0.05, 1.60, 0); u.root.rotation.y = Math.PI / 2; chair.add(u.root); arena.ump = u; }).catch(e => console.warn('裁判', e)); }
  // ---- 燈的光暈 ----
  const glow = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(0.25, 'rgba(225,238,255,.22)'); g.addColorStop(1, 'rgba(200,220,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(D.LX.flatMap(x => D.LZ.flatMap(z => [x, 10.2, z])), 3)); const gl = new THREE.Points(gp, noOutline(new THREE.PointsMaterial({ map: glow, size: 4.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))); G.add(gl);
  // ---- 大記分板（board.js）----
  const sb = makeBoard(globalThis.__sb || 1); scene.add(sb.g); arena.onScore = sb.set;
  const bgFog = [scene.fog.near, scene.fog.far]; scene.add(G); both.add(matP);
  // ---- 戶外 ----
  const OUT = { // 每個場景：地面貼圖、顏色、幾公尺一張、光影圖放大、看台亮度、座椅顏色、觀眾色調、大螢幕旁的燈
    sakura: { live: { all: 'sakura_all3.webp', back: 'sakura_back3.webp', front: 'sakura_front3.webp', clouds: 'sakura_clouds3.webp' }, tex: 'leafy_grass.jpg', rep: 3.2, ground: 0x94f8b4, sat: 0.9, gain: 2.1, pk: 1.55, lo: 0, stand: 0xe2bfb2, sg: 0.92, seat: 0x6f86ae, seatK: 0.9, tint: [1.06, 0.92, 0.86], env: 0.5, lamp: 0x9aa4ae, glow: 0 },
    beach: { live: { base: 'beach_base3.webp', objs: 'beach_objs3.webp' }, tex: 'coast_sand_01.jpg', rep: 4, ground: 0xeec8bc, sat: 0.5, gain: 3.4, pk: 1.0, lo: 0, stand: 0xe6cdb8, sg: 1.0, seat: 0x3f7f9c, seatK: 0.72, tint: [1.06, 0.9, 0.8], env: 0.5, lamp: 0xfff3dc, glow: 0.5 },
    city: { tex: 'concrete_pavers.jpg', rep: 2.6, ground: 0x8c93a8, sat: 0.8, gain: 2.0, pk: 1.25, lo: 0, stand: 0x8f97aa, sg: 1.0, seat: 0x3c4f86, seatK: 0.52, tint: [0.92, 0.95, 1.08], env: 0.6, lamp: 0xffffff, glow: 1 },
  }, outs = {}; let outGeo = null, want = null;
  async function loadOut(key) {
    const C = OUT[key]; outGeo ||= Promise.all([gltf('out1.glb', 'out'), json('out1.json', 'out')]);
    const [[g0, E], sT, fT, frT, alT, grT] = await Promise.all([outGeo, tex(key + '_shell' + (C.live ? 2 : 1) + '.jpg', 0, key), tex(key + '_floor' + (C.live ? 2 : 1) + '.jpg', 0, key), C.live ? Promise.all(Object.entries(C.live).map(async ([k, f]) => [k, await tex(f, 1, key)])).then(Object.fromEntries) : tex(key + '_front1.webp', 1, key), tex(key === 'sakura' ? 'sakura_env3.jpg' : key + '_all1.webp', 1, key), tex(C.tex, 1, key)]);
    sT.flipY = false; const O = new THREE.Group(), sm = lit(new THREE.MeshBasicMaterial({ map: sT, color: C.stand, fog: false }), C.sg), lampM = noOutline(new THREE.MeshBasicMaterial({ color: C.lamp, fog: false })), metM = noOutline(new THREE.MeshLambertMaterial({ color: 0x5a626e, fog: false })), g = g0.scene.clone(true);
    g.traverse(o => { if (o.isMesh) o.material = o.material.name.startsWith('concrete') ? sm : o.material.name.startsWith('lamp') ? lampM : metM; }); O.add(g);
    const sky = (t, lo0, lo1, la0, la1, R, n) => { const d = Math.PI / 180, q = new THREE.SphereGeometry(R, n, n >> 1, (270 + lo0) * d, (lo1 - lo0) * d, (90 - la1) * d, (la1 - la0) * d); q.scale(-1, 1, 1); const m = new THREE.Mesh(q, noOutline(new THREE.MeshBasicMaterial({ map: t, fog: false, depthWrite: false, toneMapped: false })));
      m.renderOrder = -2; m.frustumCulled = false; m.position.set(0, 4.5, 4); m.onBeforeRender = (r, s, cam) => { m.matrixWorld.makeTranslation(0, cam.matrixWorld.elements[13], 4); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); }; O.add(m); return m; };
    if (!C.live) sky(alT, -180, 180, -90, 90, 68, 48); alT.wrapS = THREE.RepeatWrapping; let tick = null; if (C.live) tick = makeLive(key, O, { pano: alT, ...frT }); else { const fs = sky(frT, -50, 50, -12, 33, 67, 32); fs.renderOrder = -1; fs.material.transparent = true; // 前面這張比較細，邊緣淡出融進整圈那張
    fs.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\nvec2 fe = smoothstep(vec2(0.0), vec2(0.10, 0.06), min(vMapUv, 1.0 - vMapUv)); diffuseColor.a *= fe.x * fe.y;'); }; fs.material.customProgramCacheKey = () => 'skyfade'; }
    const p2 = new THREE.PMREMGenerator(renderer); const t2 = alT.clone(); t2.mapping = THREE.EquirectangularReflectionMapping; t2.needsUpdate = true; const env2 = p2.fromEquirectangular(t2).texture; p2.dispose(); t2.dispose();
    grT.wrapS = grT.wrapT = THREE.RepeatWrapping; grT.repeat.set(40 / C.rep, 49 / C.rep); const gm = pool(new THREE.MeshLambertMaterial({ map: grT, color: C.ground, transparent: true, fog: false }), C.gain, C.lo, { uPool: { value: fT }, uPm: { value: new THREE.Vector4(20, 40, 22, 49) }, uPk: { value: 1 }, uSat: { value: C.sat } }), gp2 = new THREE.Mesh(new THREE.PlaneGeometry(40, 49), gm); gp2.rotation.x = -Math.PI / 2; gp2.position.set(0, -0.004, 2.5); gp2.receiveShadow = true; gp2.renderOrder = -0.5; gm.depthWrite = false; O.add(gp2);
    const S2 = stand(E, O, C.seatK, 0.02, C.tint); S2.seatM.color.set(C.seat);
    if (C.glow) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(E.MAST.flatMap(([x, z]) => [-0.8, 0, 0.8].flatMap(k => [x - Math.sign(x) * 1.15, 9.05, z + k])), 3)); O.add(new THREE.Points(q, noOutline(new THREE.PointsMaterial({ map: glow, size: 3.6, opacity: C.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })))); }
    if (key === 'sakura') { // 飄落的花瓣（顯示卡上算）
      const n = 150, P = [], K = []; for (let i = 0; i < n; i++) { P.push(rnd(-12, 12), R() * 9, rnd(-16, 9)); K.push(R(), R()); }
      { const P2 = [], C2 = [], c = new THREE.Color(); for (let i = 0; i < 1500; i++) { const out = R() < 0.94, x = rnd(-11, 11), z = rnd(-13, 14); if (out ? Math.abs(x) < 5.25 && Math.abs(z) < 9.4 : Math.abs(x) < 3.5 && Math.abs(z) < 7.2) continue; if (!out && (Math.abs(x) > 5.2 || Math.abs(z) > 9.2)) continue; const a = R() * 6.28, s = rnd(0.025, 0.05), dx = Math.cos(a) * s, dz = Math.sin(a) * s, v = [[dx, dz], [-dz * 0.7, dx * 0.7], [-dx, -dz], [dz * 0.7, -dx * 0.7]].map(([p, q]) => [x + p, 0.012, z + q]); c.setHSL(0.94 + R() * 0.03, 0.75, rnd(0.70, 0.86)); for (const k of [0, 1, 2, 0, 2, 3]) { P2.push(...v[k]); C2.push(c.r, c.g, c.b); } } // 落在草地上的花瓣
        const q2 = new THREE.BufferGeometry(); q2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); q2.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3)); O.add(new THREE.Mesh(q2, noOutline(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xd8c0c0, side: THREE.DoubleSide, fog: false })))); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('k', new THREE.Float32BufferAttribute(K, 2));
      const pm2 = noOutline(new THREE.ShaderMaterial({ uniforms: { uT: UT }, transparent: true, depthWrite: false, vertexShader: `attribute vec2 k; uniform float uT; varying float vA; varying float vS; void main() { vec3 p = position; float t = uT * (0.35 + 0.35 * k.x); p.y = mod(p.y - t, 9.0); p.x += sin(uT * (0.5 + k.y) + k.x * 6.3) * 0.7 - mod(uT * 0.25, 3.0) * 0.0; p.z += cos(uT * 0.4 + k.y * 6.3) * 0.5; vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(70.0 / -v.z, 2.0, 12.0); vA = uT * (1.5 + 2.0 * k.x) + k.y * 6.3; vS = 0.35 + 0.65 * abs(sin(uT * (1.2 + k.y * 2.0) + k.x * 9.0)); }`,
        fragmentShader: `varying float vA, vS; void main() { vec2 c = gl_PointCoord - 0.5; float a = cos(vA), b = sin(vA); c = vec2(a * c.x - b * c.y, (b * c.x + a * c.y) / vS); float r = length(c * vec2(1.5, 1.0)); if (r > 0.45) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.72, 0.82), vec3(1.0, 0.93, 0.96), vS), 0.9); }` })), pts = new THREE.Points(q, pm2); pts.frustumCulled = false; O.add(pts); }
    O.visible = false; scene.add(O); return outs[key] = { O, tick, C, E, fT, env2, people: S2.people };
  }
  const set0 = arena.setTheme, upd0 = arena.update, vis0 = arena.setCrowdVisible;
  function apply(T) {
    const key = T.out ? arena.theme : null, o = key && outs[key], on = !T.out; want = key; if (key && !o && OUT[key]) loadOut(key).then(() => { if (want === key) apply(T); }).catch(e => { console.warn('戶外場景載入失敗，用原本的', e); delete OUT[key]; });
    for (const k in outs) outs[k].O.visible = k === key; G.visible = on; arena.group.visible = !on && !o; both.visible = on || !!o; arena.court2 = both.visible; court.material = both.visible ? courtM : courtOld; sb.g.visible = both.visible; sb.rods.visible = sb.halo.visible = on;
    scene.fog.near = both.visible ? 26 : bgFog[0]; scene.fog.far = both.visible ? 90 : bgFog[1]; if (o) { scene.fog.near = 60; scene.fog.far = 200; } UF[1].value = scene.fog.near; UF[2].value = scene.fog.far;
    { const t = arena.theme === 'final' ? finalLed() : L1; if (ledM.map !== t) ledM.map = t; }
    if (both.visible) { courtM.color.set(T.court); matM.color.set(T.mat); PU.uPool.value = o ? o.fT : POOL0[0]; PU.uPm.value.set(...(o ? [20, 40, 22, 49] : POOL0[1])); PU.uPk.value = o ? o.C.pk : 1; for (const m of [courtM, matM]) { m.envMap = o ? o.env2 : env; m.envMapIntensity = o ? o.C.env : 0.85; m.roughness = T.sunPos ? 0.74 : 0.36; } /* 夕陽低，太光滑會整片反白 */ }
    if (on) { sb.g.position.set(0, 7.0, -D.ZF + 0.5); M.wall.color.set(T.wall).multiplyScalar(1.25); M.roof.color.set(T.ceil).multiplyScalar(1.3); seatM.color.set(T.seat[1]).multiplyScalar(0.8); const bg = new THREE.Color(T.bg).multiplyScalar(0.35); scene.background.copy(bg); scene.fog.color.copy(bg); if (T.floor) wood.color.set(T.floor).multiplyScalar(2.2); else wood.color.set(0xd9c0a0); M.lamp.color.set(T.lamp); }
    else if (o) sb.g.position.set(0, 6.45, -o.E.ZF + 0.62); }
  arena.setTheme = k => { const T = set0(k); apply(T); return T; };
  arena.update = (t, cheer) => { if (both.visible) { if (arena.ump) arena.ump.tick(t, arena.ball); UT.value = t % 1000; UC.value = cheer; sb.tick(t); for (const k in outs) if (outs[k].O.visible && outs[k].tick) outs[k].tick(t); ledM.map.offset.x = (t * 0.018) % 1; } else upd0(t, cheer); };
  arena.setCrowdVisible = v => { vis0(v); for (const c of crowds) c.visible = v; };
  apply(theme); arena.v2 = { G, seats: inS.seats, people: inS.people, outs }; return arena.v2;
}
