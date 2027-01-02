// 會動的戶外場景（2027-01-02 使用者：海灘的海和天空要會動、有時候有海鷗；櫻花場景要像傍晚的小鎮，後面有電車經過）
// 背景是算好的圖，分成好幾層貼在大球面上（blender/arena/build_live.py）；雲、海、椰子樹的搖晃、電車、海鷗在顯示卡上即時畫。
// 每一層都照「從中心看出去的角度」擺，鏡頭上下移動時跟著走；比賽鏡頭比較高，整個背景往下壓一點（uK），天空才露得出來。
import * as THREE from 'three';
const D = Math.PI / 180, VS = `varying vec2 vU; uniform float uK; void main() { vU = uv; vec3 p = position; p.y -= uK * length(p.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const END = `\n#include <colorspace_fragment>\n`, NOISE = `float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const rand = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export function makeLive(key, O, T) { // T＝貼圖；回傳每一格要呼叫的 tick(t)
  const K = { value: 0 }, MAXK = key === 'beach' ? 0.043 : 0.079, UT = { value: 0 }, ticks = [];
  const follow = m => { m.frustumCulled = false; m.onBeforeRender = (r, s, cam) => { const y = cam.matrixWorld.elements[13]; K.value = MAXK * Math.min(1, Math.max(0, (y - 2.5) / 4.5)); m.matrixWorld.makeTranslation(0, y, 4); m.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, m.matrixWorld); }; O.add(m); return m; };
  const mat = (o, frag, vs = VS) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, vertexShader: vs, fragmentShader: 'precision highp float; varying vec2 vU; uniform float uT;\n' + frag, ...o, uniforms: { uK: K, uT: UT, ...(o.uniforms || {}) } }); m.userData.outlineParameters = { visible: false }; return m; };
  const patch = (lo0, lo1, la0, la1, R, order, m, n = 40) => { const g = new THREE.SphereGeometry(R, n, Math.max(8, n >> 1), (270 + lo0) * D, (lo1 - lo0) * D, (90 - la1) * D, (la1 - la0) * D); g.scale(-1, 1, 1); const q = follow(new THREE.Mesh(g, m)); q.renderOrder = order; return q; };
  const fade = (x, y0, y1) => `vec2 fe = vec2(smoothstep(0.0, ${x}, min(vU.x, 1.0 - vU.x)), smoothstep(0.0, ${y0}, vU.y) * smoothstep(0.0, ${y1}, 1.0 - vU.y));`;
  if (key === 'beach') {
    for (const t of [T.base, T.objs]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    patch(-180, 180, -90, 90, 68, -1.95, mat({ uniforms: { map: { value: T.pano } } }, `uniform sampler2D map; void main() { gl_FragColor = texture2D(map, vU);${END}}`), 48); // 其他方向：原本那張整圈的照片
    // 天空（雲慢慢飄：兩張錯開的圖輪流淡入淡出）＋海（波浪、夕陽的反光、推上沙灘的浪花）
    patch(-50, 50, -12, 33, 67, -1.9, mat({ uniforms: { map: { value: T.base } } }, NOISE + `uniform sampler2D map;
      vec3 sky(vec2 u, float lat) { float w = smoothstep(0.0, 9.0, lat), a = fract(uT / 26.0), b = fract(a + 0.5); vec2 d = vec2(0.070, -0.012) * w; u.y = max(u.y, 0.270);
        return mix(texture2D(map, u - d * (a - 0.5)).rgb, texture2D(map, u - d * (b - 0.5)).rgb, abs(2.0 * a - 1.0)); }
      void main() { float lon = (vU.x * 100.0 - 50.0), lat = vU.y * 45.0 - 12.0; vec3 c = sky(vU, max(lat, 0.0));
        if (lat < 0.0) { float la = max(-lat, 0.02) * 0.0174533, dist = 7.0 / tan(la), lr = lon * 0.0174533; vec2 w = vec2(sin(lr), cos(lr)) * dist; // w＝海面上的位置（公尺）
          float shore = 77.0 + 1.6 * sin(w.x * 0.07) + 0.8 * sin(w.x * 0.19 + 1.0), wash = 1.9 * sin(uT * 0.55 + sin(w.x * 0.05) * 1.2) + 0.5 * sin(uT * 0.9 + w.x * 0.11), e = w.y - shore + wash; // e＞0＝海
          float fa = clamp(dist / 500.0, 0.0, 1.0);
          float n1 = vn(vec2(w.x * 0.16 + uT * 0.10, w.y * 0.42 + uT * 0.55)), n2 = vn(vec2(w.x * 0.5 - uT * 0.3, w.y * 1.15 + uT * 0.9)), n3 = vn(vec2(lon * 1.5 + uT * 0.08, log(dist) * 36.0 + uT * 0.8)), n4 = vn(vec2(lon * 5.0 - uT * 0.35, log(dist) * 74.0 + uT * 1.5));
          float wv = mix(n1 * 0.6 + n2 * 0.4, n3 * 0.6 + n4 * 0.4, smoothstep(0.1, 0.5, fa)) - 0.5;
          float la2 = clamp(-lat * 2.2 + 1.2 + wv * 7.0, 0.2, 24.0); vec3 re = sky(vec2(vU.x + wv * 0.03, (la2 + 12.0) / 45.0), la2);
          vec3 deep = mix(vec3(0.03, 0.22, 0.27), vec3(0.12, 0.24, 0.33), fa); vec3 sea = mix(deep, re * vec3(0.96, 0.93, 0.95), clamp(0.34 + 0.40 * fa + wv * 1.15, 0.06, 0.92));
          float sun = exp(-pow((lon - 1.5) / (4.0 + 1.1 * -lat), 2.0)), gl = smoothstep(0.60, 0.86, mix(n2, n4, smoothstep(0.05, 0.35, fa)) * 0.75 + 0.25 * n1); sea += vec3(1.0, 0.72, 0.42) * gl * (0.05 + 0.80 * sun); // 夕陽的碎光
          float fn = vn(w * vec2(0.55, 1.1) + vec2(0.0, uT * 0.3)) * 0.6 + vn(w * vec2(1.7, 2.3)) * 0.4; // 浪花：三道浪往岸邊推，越近越白，被雜訊打碎
          float x1 = tan(lr), cl = cos(lr), la1 = la; // 一道一道的大浪：從外海推進來、越來越高、翻白、碎掉（浪有高度，所以用角度算浪的正面）
          for (int i = 0; i < 4; i++) { float fi = float(i), ph = fract(uT * 0.040 + fi * 0.25), k = floor(uT * 0.040 + fi * 0.25) + fi * 7.0, at = mix(66.0, 2.0, pow(ph, 0.8)), xx = x1 * (77.0 + at), db = 77.0 + at + 3.2 * (vn(vec2(xx * 0.045 + k * 5.0, k)) - 0.5), up = 0.45 + 0.9 * vn(vec2(xx * 0.05 + k * 3.7, uT * 0.06 + k));
            float H = 1.45 * smoothstep(0.0, 0.45, ph) * (1.0 - smoothstep(0.84, 1.0, ph)) * up, lb = atan(7.0 * cl / db), hh = max(H * cl / db, 1e-5), q = (lb - la1) / hh, br = smoothstep(0.46, 0.80, ph + 0.34 * (vn(vec2(xx * 0.07 + k, 3.0)) - 0.5)); // q：0＝浪腳、1＝浪頂
            float on = smoothstep(-0.10, 0.02, q) * smoothstep(1.10, 0.96, q) * smoothstep(0.02, 0.18, H), st = vn(vec2(xx * 1.1, q * 3.0 - uT * 2.2)) * 0.6 + vn(vec2(xx * 3.1, q * 6.0 - uT * 3.0)) * 0.4;
            vec3 face = mix(vec3(0.05, 0.24, 0.27), vec3(0.34, 0.50, 0.46), smoothstep(0.1, 1.0, q)) + vec3(0.25, 0.13, 0.05) * sun * q; float wh = clamp(smoothstep(1.0 - 0.18 - 0.85 * br, 1.0 - 0.02 - 0.55 * br, q + 0.35 * (st - 0.5)) * (0.25 + 0.60 * br) + smoothstep(0.90, 1.0, q) * 0.35, 0.0, 1.0);
            float bk = clamp((w.y - db) / 13.0, 0.0, 1.0), ba = step(0.0, w.y - db) * (1.0 - bk) * br * smoothstep(0.40 + 0.22 * bk, 0.62, fn) * smoothstep(1.0, 0.93, ph); sea = mix(sea, vec3(0.93, 0.89, 0.88), ba * 0.36); // 浪後面留下的泡沫
            sea = mix(sea, mix(face, vec3(1.0, 0.95, 0.92) * (0.80 + 0.25 * st), wh), on); }
          float lace = smoothstep(4.5, 0.0, e) * smoothstep(0.30, 0.55, fn + 0.25 * smoothstep(0.9, 0.0, e)); sea = mix(sea, vec3(1.0, 0.95, 0.91), lace);
          vec3 sand = texture2D(map, vU).rgb * (1.0 - 0.13 * smoothstep(0.52, 0.75, vn(w * vec2(1.1, 0.7))) + 0.05 * vn(w * vec2(3.0, 1.6))); sand *= mix(vec3(1.0), vec3(0.62, 0.60, 0.66), smoothstep(-8.0, -0.6, w.y - shore)); sand = mix(sand, sky(vec2(vU.x, (min(-lat * 1.6, 20.0) + 12.0) / 45.0), 8.0), 0.34 * smoothstep(-5.5, -0.8, w.y - shore)); // 濕沙會反光； 剛被水泡過的沙比較深
          c = mix(sand, sea, smoothstep(-0.10, 0.12, e)); c = mix(c, sky(vec2(vU.x, 0.272), 0.0), smoothstep(-0.55, 0.0, lat) * 0.55); c = mix(texture2D(map, vU).rgb, c, smoothstep(0.07, 0.25, min(vU.x, 1.0 - vU.x))); } // 兩側漸漸變回照片裡的海
        ${fade('0.08', '0.02', '0.06')} gl_FragColor = vec4(c, fe.x * fe.y);${END}}`), 48);
    patch(-50, 50, -14, 20, 66, -1.5, mat({ uniforms: { map: { value: T.objs } } }, `uniform sampler2D map; void main() { float lat = vU.y * 34.0 - 14.0, k = smoothstep(-3.0, 9.0, lat), ph = vU.x * 37.0;
        vec2 u = vU + vec2((sin(uT * 0.9 + ph) + 0.5 * sin(uT * 2.1 + ph * 1.7)) * 0.0016 * k, sin(uT * 1.6 + vU.x * 190.0) * 0.0011 * smoothstep(1.0, 8.0, lat)); vec4 c = texture2D(map, u); ${fade('0.08', '0.02', '0.04')} gl_FragColor = vec4(c.rgb, c.a * fe.x * fe.y);${END}}`));
    ticks.push(gulls(O, mat));
  } else {
    T.clouds.wrapS = THREE.RepeatWrapping;
    const SKY = [[-20, 1, .80, .58], [0, 1, .84, .60], [3, 1, .76, .55], [7, .95, .64, .56], [12, .78, .55, .62], [19, .55, .47, .66], [30, .37, .39, .63], [45, .27, .32, .58], [90, .17, .22, .45]], n = 256, d = new Uint8Array(n * 4); // 跟 clouds.py 同一組
    for (let i = 0; i < n; i++) { const la = -20 + 110 * i / (n - 1); let j = 0; while (j < SKY.length - 2 && la > SKY[j + 1][0]) j++; const a = SKY[j], b = SKY[j + 1], t = (la - a[0]) / (b[0] - a[0]); d.set([1, 2, 3].map(q => 255 * (a[q] + (b[q] - a[q]) * t)).concat(255), i * 4); }
    const ramp = new THREE.DataTexture(d, 1, n); ramp.colorSpace = THREE.SRGBColorSpace; ramp.magFilter = ramp.minFilter = THREE.LinearFilter; ramp.needsUpdate = true;
    patch(-180, 180, -20, 90, 69, -1.95, mat({ uniforms: { ramp: { value: ramp }, map: { value: T.clouds } } }, `uniform sampler2D ramp, map; void main() { float lat = vU.y * 110.0 - 20.0, lon = vU.x * 4.0; vec3 c = texture2D(ramp, vec2(0.5, vU.y)).rgb;
        float s = exp(-pow((fract(vU.x) - 0.47) * 15.0, 2.0) - pow((lat - 1.0) / 7.0, 2.0)); c += vec3(0.50, 0.26, 0.06) * s; // 太陽剛下去的地方比較亮
        vec4 q = texture2D(map, vec2(lon + uT * 0.0026, clamp(lat / 34.0, 0.002, 0.998))); float a = q.a * smoothstep(0.2, 2.0, lat) * smoothstep(33.0, 26.0, lat); gl_FragColor = vec4(mix(c, q.rgb, a), 1.0);${END}}`), 64);
    patch(-180, 180, -90, 90, 68, -1.9, mat({ uniforms: { map: { value: T.all } } }, `uniform sampler2D map; void main() { vec4 c = texture2D(map, vU); gl_FragColor = c;${END}}`), 48);
    const lay = (t, R, order, sway) => patch(-50, 50, -14, 14, R, order, mat({ uniforms: { map: { value: t } } }, `uniform sampler2D map; bool pk(vec4 c) { return c.a > 0.5 && c.r > c.g * 1.35 && c.b > c.g * 1.12 && c.r > 0.22; }
        void main() { vec4 c = texture2D(map, vU); ${sway ? `vec4 b = texture2D(map, vU + vec2(sin(uT * 1.3 + vU.x * 46.0 + vU.y * 9.0) * 0.0011, sin(uT * 1.9 + vU.x * 80.0) * 0.0016)); if (pk(b) && (pk(c) || c.a < 0.5)) c = b;` : ''} ${fade('0.035', '0.02', '0.04')} gl_FragColor = vec4(c.rgb, c.a * fe.x * fe.y);${END}}`)); // sway：只有粉紅色的花會輕輕晃
    lay(T.back, 67, -1.8, 0); lay(T.front, 55, -1.5, 1); ticks.push(train(follow, mat));
  }
  return t => { t = globalThis.__liveT ?? t; UT.value = t % 3600; for (const f of ticks) f(t); };
}

// 電車（自己設計的配色：米白車身、珊瑚色腰帶）：四節，每 34 秒開過一次，輪流往左往右；兩端鑽進山裡
function train(follow, mat) {
  const W = 1024, H = 192, cv = document.createElement('canvas'); cv.width = W; cv.height = H * 2; const c = cv.getContext('2d'), rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); c.fill(); };
  for (const end of [0, 1]) { c.save(); c.translate(0, end * H); // 上半＝中間車廂，下半＝車頭那節（右邊是駕駛室）
    c.fillStyle = '#e3cdb2'; c.fillRect(0, 0, W, H); c.fillStyle = '#bd5346'; c.fillRect(0, 118, W, 46); c.fillStyle = '#fff1dc'; c.fillRect(0, 112, W, 6); c.fillStyle = '#6a2f35'; c.fillRect(0, 164, W, 28); c.fillStyle = '#8b6f62'; c.fillRect(0, 0, W, 10);
    const win = (x, w) => { const R = k => rand(x * 1.7 + k * 9.3 + end * 31); c.fillStyle = '#5b4038'; rr(x - 4, 28, w + 8, 72, 8); const g = c.createLinearGradient(0, 32, 0, 96); g.addColorStop(0, '#ffe3a0'); g.addColorStop(1, '#e8a04e'); c.fillStyle = g; rr(x, 32, w, 64, 5); c.fillStyle = 'rgba(120,70,40,.55)'; c.save(); c.beginPath(); c.rect(x, 32, w, 64); c.clip(); for (let k = 0; k < 3; k++) { if (R(k) > 0.62) continue; const px = x + w * (0.18 + 0.32 * k + 0.08 * (R(k + 4) - 0.5)), stand = R(k + 7) < 0.3, hy = stand ? 46 + 6 * R(k + 2) : 64 + 8 * R(k + 3); c.fillStyle = ['#5a3a30', '#3d3440', '#6b4a35', '#4a4450'][Math.floor(R(k + 11) * 4)]; c.globalAlpha = 0.78; c.beginPath(); c.ellipse(px, hy, 6.5, 8, 0, 0, 7); c.fill(); c.fillStyle = ['#7a4a40', '#4b5468', '#8a6a50', '#5d4a5c'][Math.floor(R(k + 15) * 4)]; rr(px - 11 - 2 * R(k + 5), hy + 8, 22 + 4 * R(k + 5), 60, 7); } c.globalAlpha = 1; if (R(20) < 0.35) { c.fillStyle = 'rgba(245,225,190,.8)'; c.fillRect(x, 32, w, 20 + 22 * R(21)); } c.restore(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 4, 34, w - 8, 4); };
    const door = x => { c.fillStyle = '#e6cbae'; c.fillRect(x, 20, 84, 144); c.strokeStyle = '#7a5a4c'; c.lineWidth = 3; c.strokeRect(x, 20, 84, 144); c.beginPath(); c.moveTo(x + 42, 20); c.lineTo(x + 42, 164); c.stroke(); for (const q of [8, 48]) { c.fillStyle = '#ffdc92'; rr(x + q, 32, 28, 62, 4); } };
    for (const x of [30, 128]) win(x, 84); door(232); for (const x of [336, 434, 532, 630]) win(x, 84); door(734); if (end) { c.fillStyle = '#3c3540'; rr(880, 26, 128, 74, 10); c.fillStyle = '#9fb3c8'; rr(888, 32, 112, 60, 6); c.fillStyle = '#fff6d0'; rr(996, 126, 24, 22, 8); } else for (const x of [838, 930]) win(x, 72); for (let k = 0; k < 90; k++) { const x = rand(k + end * 200) * W, y = 100 + rand(k + 50) * 60; c.fillStyle = `rgba(60,30,25,${0.03 + 0.07 * rand(k + 9)})`; c.fillRect(x, y, 1 + 3 * rand(k + 3), 14 + 40 * rand(k + 5)); } c.fillStyle = 'rgba(60,35,35,.35)'; for (const x of [0, 226, 322, 728, 824, W - 3]) c.fillRect(x, 14, 3, 150); c.restore(); } // 雨痕、鐵板接縫
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const P = [], U = [], C = [], quad = (a, b, d, e, u, k) => { for (const [v, q] of [[a, 0], [b, 1], [d, 2], [a, 0], [d, 2], [e, 3]]) { P.push(...v); U.push(...(u ? u[q] : [0, 0])); C.push(k[0], k[1], k[2], u ? 1 : 0); } };
  const L = 17.4, G = 0.7, Z = 1.4, y0 = 0.35, y1 = 3.35, N = 4, off = N * (L + G) / 2, rf = [0.30, 0.25, 0.29], dk = [0.10, 0.08, 0.10];
  for (let i = 0; i < N; i++) { const a = i * (L + G) - off, b = a + L, head = i === N - 1, tail = i === 0, v0 = head || tail ? 0 : 0.5, ul = tail ? 1 : 0, ur = tail ? 0 : 1;
    quad([a, y0, Z], [b, y0, Z], [b, y1, Z], [a, y1, Z], [[ul, v0], [ur, v0], [ur, v0 + 0.5], [ul, v0 + 0.5]], [1, 1, 1]); quad([a, y1, Z], [b, y1, Z], [b - 0.3, y1 + 0.34, Z * 0.55], [a + 0.3, y1 + 0.34, Z * 0.55], null, rf); quad([a + 0.3, y1 + 0.34, Z * 0.55], [b - 0.3, y1 + 0.34, Z * 0.55], [b - 0.3, y1 + 0.34, -Z], [a + 0.3, y1 + 0.34, -Z], null, [0.40, 0.33, 0.36]);
    quad([a + 3, y1 + 0.34, 0.5], [a + 6, y1 + 0.34, 0.5], [a + 6, y1 + 0.72, 0.5], [a + 3, y1 + 0.72, 0.5], null, rf); quad([b - 6, y1 + 0.34, 0.5], [b - 3, y1 + 0.34, 0.5], [b - 3, y1 + 0.72, 0.5], [b - 6, y1 + 0.72, 0.5], null, rf); // 冷氣
    for (const s of [0, 1]) quad([s ? b : a, y0, Z], [s ? b : a, y0, -Z], [s ? b : a, y1, -Z], [s ? b : a, y1, Z], null, [0.62, 0.40, 0.34]); quad([a + 1, 0, Z * 0.9], [b - 1, 0, Z * 0.9], [b - 1, y0, Z * 0.9], [a + 1, y0, Z * 0.9], null, dk); if (i < N - 1) quad([b, 0.6, Z * 0.7], [b + G, 0.6, Z * 0.7], [b + G, 3.1, Z * 0.7], [b, 3.1, Z * 0.7], null, dk);
    if (i % 2) { const m = a + L / 2, t = 0.05, w = (x0, yy0, x1, yy1) => quad([x0 - t, yy0, 0.3], [x0 + t, yy0, 0.3], [x1 + t, yy1, 0.3], [x1 - t, yy1, 0.3], null, dk); w(m, y1 + 0.34, m + 0.9, y1 + 0.95); w(m + 0.9, y1 + 0.95, m, y1 + 1.6); quad([m - 0.8, y1 + 1.58, 0.3], [m + 0.8, y1 + 1.58, 0.3], [m + 0.8, y1 + 1.66, 0.3], [m - 0.8, y1 + 1.66, 0.3], null, dk); } } // 集電弓
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 4));
  const X = { value: 0 }, F = { value: 1 }, m = follow(new THREE.Mesh(g, mat({ side: THREE.DoubleSide, depthWrite: true, uniforms: { map: { value: tx }, uX: X, uF: F } }, NOISE + `uniform sampler2D map; varying vec4 vC; varying float vX, vY; void main() { if (abs(vX) > 57.0) discard; vec3 c; float sh = smoothstep(0.42, 0.66, vn(vec2(vX * 0.10, 2.0)) * 0.7 + vn(vec2(vX * 0.6, vY * 0.5)) * 0.3); // 路過樹和電線桿時忽明忽暗
      if (vC.a > 0.5) { vec3 t = texture2D(map, vU).rgb; float lamp = smoothstep(0.52, 0.80, t.r) * smoothstep(0.12, 0.30, t.r - t.b) * step(1.0, vY) * step(vY, 3.0); vec3 day = t * vec3(0.80, 0.63, 0.62) * mix(0.50, 1.0, smoothstep(0.2, 2.9, vY)) * mix(0.72, 1.12, sh) * (1.0 - 0.45 * smoothstep(2.95, 3.35, vY)); c = mix(day, t * vec3(0.98, 0.84, 0.70), lamp); float gl = smoothstep(0.55, 0.75, vn(vec2(vX * 0.22 + vY * 0.35, 9.0))); c += vec3(0.30, 0.15, 0.12) * gl * lamp * 0.55; } // 車窗映著晚霞
      else c = vC.rgb * vC.rgb * (vY > 3.4 ? vec3(1.9, 1.15, 0.95) * mix(0.8, 1.25, sh) : vec3(1.0)); c = mix(c, vec3(0.66, 0.36, 0.36), 0.13); // 遠處的霧氣
      gl_FragColor = vec4(c, 1.0);${END}}`,
    `attribute vec4 c; varying vec4 vC; varying vec2 vU; varying float vX, vY; uniform float uK, uX, uF; void main() { vU = uv; vC = c; vY = position.y; vec3 p = vec3(position.x * uF + uX, position.y - 1.9, position.z - 59.4); vX = p.x; p.y -= uK * length(p.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`))); m.renderOrder = -1.6;
  return t => { const q = (t + 30) / 34, k = Math.floor(q), s = (q - k) * 34, x = -96 + s * 14.5; F.value = k % 2 ? -1 : 1; X.value = x * F.value; m.visible = Math.abs(x) < 95; };
}

// 海鷗：一群 2～5 隻，隔一陣子從海那邊飛過去；拍幾下翅膀、滑翔一段
function gulls(O, mat) {
  const P = [], C = [], tri = (a, b, c, k) => { for (const v of [a, b, c]) { P.push(...v); C.push(...k); } }, W = [0.95, 0.93, 0.94], S = [0.62, 0.62, 0.70], B = [0.12, 0.12, 0.16], Y = [0.95, 0.60, 0.15];
  const ring = [[-0.52, 0.03, 0.02], [-0.30, 0.09, 0], [0.05, 0.12, -0.01], [0.28, 0.085, 0.03], [0.40, 0.075, 0.05], [0.47, 0.02, 0.04]]; // 身體（x＝前）
  for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < 6; k++) { const p = (r, a) => [r[0], r[2] + r[1] * Math.sin(a * 1.0472), r[1] * 0.85 * Math.cos(a * 1.0472)], a = p(ring[i], k), b = p(ring[i + 1], k), c = p(ring[i + 1], k + 1), d = p(ring[i], k + 1), q = k >= 3 ? S : W; tri(a, b, c, q); tri(a, c, d, q); }
  tri([0.46, 0.055, 0.02], [0.46, 0.055, -0.02], [0.60, 0.02, 0], Y); tri([-0.45, 0.03, 0.03], [-0.45, 0.03, -0.03], [-0.74, 0.03, 0.15], W); tri([-0.45, 0.03, 0.03], [-0.74, 0.03, 0.15], [-0.74, 0.03, -0.15], W); tri([-0.45, 0.03, -0.03], [-0.74, 0.03, -0.15], [-0.45, 0.03, 0.03], W);
  const st = [0.04, 0.22, 0.42, 0.62, 0.80, 0.97, 1.12, 1.25, 1.36, 1.43], fr = [0.17, 0.22, 0.27, 0.285, 0.26, 0.19, 0.09, -0.02, -0.14, -0.24], bk = [-0.21, -0.17, -0.14, -0.125, -0.13, -0.16, -0.20, -0.25, -0.29, -0.27]; // 翅膀：離身體多遠、前緣、後緣（中間微微拱起，翼尖往後彎）
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const pt = (k, m) => [fr[k] + (bk[k] - fr[k]) * m, 0.07 + [0, 0.035, 0.03, -0.005][Math.round(m * 3)], s * st[k]], tip = i >= 7; for (let m = 0; m < 3; m++) { const a = pt(i, m / 3), b = pt(i + 1, m / 3), c = pt(i + 1, (m + 1) / 3), d = pt(i, (m + 1) / 3), k = tip ? B : m === 2 ? W : m === 0 ? [0.84, 0.85, 0.89] : [0.76, 0.78, 0.85]; tri(a, b, c, k); tri(a, c, d, k); } }
  const N = 5, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 3)); const A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), E = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('iA', A); g.setAttribute('iE', E); g.instanceCount = N;
  const M = mat({ transparent: false, depthWrite: true, side: THREE.DoubleSide }, `varying vec3 vC; varying float vY; void main() { gl_FragColor = vec4(vC * vC * mix(vec3(0.86, 0.76, 0.84), vec3(1.10, 1.02, 0.96), vY), 1.0);${END}}`,
    `attribute vec3 c; attribute vec4 iA, iE; varying vec3 vC; varying vec2 vU; varying float vY; void main() { vU = vec2(0.0); vC = c; vec3 p = position; float s = sign(p.z), z = abs(p.z), a = iE.x, b = iE.x * 0.55 + iE.y; // iE：翅膀根部角度、翼尖多彎多少、傾斜、大小
      if (z > 0.1) { float z1 = min(z, 0.85), z2 = max(0.0, z - 0.85); p.y += z1 * sin(a) + z2 * sin(b); p.z = s * (z1 * cos(a) + z2 * cos(b)); } vY = clamp(0.55 + p.y * 0.8 + 0.25 * s * sin(iE.z), 0.0, 1.0);
      float cr = cos(iE.z), sr = sin(iE.z); p.yz = vec2(p.y * cr - p.z * sr, p.y * sr + p.z * cr); p *= iE.w; float cy = cos(iA.w), sy = sin(iA.w); p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy); gl_Position = projectionMatrix * viewMatrix * vec4(p + iA.xyz, 1.0); }`);
  const mesh = new THREE.Mesh(g, M); mesh.frustumCulled = false; O.add(mesh); const PER = 24;
  return t => { const q = (t + 20) / PER, k = Math.floor(q), s = (q - k) * PER, dir = rand(k) < 0.5 ? 1 : -1, n = 2 + Math.floor(rand(k + 0.3) * 4), sp = 5.2 + rand(k + 0.6) * 1.4, zb = -33 - 14 * rand(k + 0.9), hb = 8.3 + 2.0 * rand(k + 0.2); mesh.visible = s < 15.5;
    if (mesh.visible) for (let i = 0; i < N; i++) { const r = j => rand(k * 7.7 + i * 3.1 + j), x = (-34 + s * sp - i * (1.3 + r(1) * 1.5)) * dir, on = i < n, cyc = (t * 0.23 + r(2)) % 1, fl = Math.min(1, Math.max(0, Math.min(cyc * 9, (0.55 - cyc) * 9))), w = Math.sin(t * 9.5 + r(3) * 6.3); // fl＝正在拍翅膀（其他時間滑翔）
        A.setXYZW(i, x, on ? hb + (r(4) - 0.5) * 1.5 + 0.35 * Math.sin(t * 0.8 + r(5) * 6) : -50, zb + (i % 2 ? 1 : -1) * i * 0.7 + Math.sin(t * 0.3 + i) * 0.8, (dir > 0 ? 0 : Math.PI) + 0.12 * Math.sin(t * 0.5 + i)); E.setXYZW(i, 0.16 + fl * (0.12 + 0.62 * w), -0.22 + fl * 0.35 * Math.sin(t * 9.5 + r(3) * 6.3 - 1.1), 0.16 * Math.sin(t * 0.6 + r(6) * 6), 0.82 + 0.2 * r(7)); }
    A.needsUpdate = E.needsUpdate = true; };
}
