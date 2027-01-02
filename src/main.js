import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { DT, NET_H, COURT, step, simulate } from './physics.js?v=1590';
import { SHOTS, planShot, predictContact, classify, CURVE_MIN, TOP_Y } from './shots.js?v=1590';
import { attachGesture, chargeOf, analyze, setCal, calOk, calLen, calSpd, analyzeRaw } from './gesture.js?v=1590';
import * as KIT from './kit.js?v=1590';
import { loadVRM, Rig, DIVE_LEN, diveTurn, disposeVRM, hopH, wideHip, wideOf } from './character.js?v=1590';
import * as DYE from './dye.js?v=1590';
import * as ACCS from './acc.js?v=1590';
import { planMove, planRecover, planJumpFollow, bodyAt, yawAt, bobAt, planWalk, walkPos, paceFw } from './footwork.js?v=1590';
import { buildArena } from './arena.js?v=1590';
import * as GD from './guard.js?v=1590';
import { HIT_WAVS, SQUEAK_WAVS } from './sfx_data.js?v=1590';
import * as TN from './tourney.js?v=1590';
import { drawBracket, matchAt } from './bracket.js?v=1590';
import * as GR from './growth.js?v=1590';
import { initGuide } from './uiguide.js?v=1590';
import * as CR from './career.js?v=1590';
import * as AC from './achieve.js?v=1590';
import * as SH from './shop.js?v=1590';
import * as SK from './skill.js?v=1590';
import * as DY from './daily.js?v=1590';
import * as N from './net.js?v=1590';
import * as NL from './netload.js?v=1590';
import { initAccount, touch as acctTouch0, signIn, signOut, info as acctInfo } from './account.js?v=1590';

const $ = s => document.querySelector(s);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------- 設定 ----------------
const settings = { outfit7: 7, target: 11, diff: 1, slow: 0, ring: 1, demo: 0, assist: 1, cam: 0, pers: 0, opp: 0, games: 1, stamina: 0, growQ: 0, skMode: 0, skFx: 2, racket: 0, mateWho: 0, mode: 1, sound: 1, crowd: 1, call: 1, me: 0, outfit: 0, hawk: 1, vol: 3, squeak: 1, vib: 1, oSpd: 0, oRea: 0, oSta: 0, oAcc: 0, oAtk: 0 };
const DEFAULTS = JSON.parse(JSON.stringify(settings));
try { Object.assign(settings, JSON.parse(localStorage.getItem('bm-proto') || '{}')); } catch (e) {} normMe();
let carNow = null; // 正在打的生涯比賽 { m: 那一場, c: 任務計數, st: 連得幾分 }；這時 tourKeep 也有值（設定一樣先收著）
let tourKeep = null; // 打錦標賽時，比賽設定暫時換成這一場的；原本的先收在這裡，存檔和同步都用原本的
let gKeep = null; // 新手引導的小比賽：設定暫時換掉，原本的收在這裡（var 順序：存檔會先用到）
const ownSettings = () => (tourKeep ? { ...settings, ...tourKeep } : gKeep ? { ...settings, ...gKeep } : settings);
// 試用模式（2026-12-02 使用者要求）：全部解鎖、錢無限，不存檔、不連雲端；只在這個分頁有效，結束就重新載入回到真的進度
const SBX = (() => { try { return sessionStorage.getItem('bm-sbx') === '1'; } catch (e) { return false; } })();
const acctTouch = f => { if (!SBX) acctTouch0(f); };
const saveSettingsLocal = () => { if (SBX) return; try { localStorage.setItem('bm-proto', JSON.stringify(ownSettings())); } catch (e) {} };
const saveSettings = () => { saveSettingsLocal(); acctTouch('settings'); }; // 先存手機，登入的話背景上傳雲端
// 電腦難度：tactic＝多常照戰術出球（其餘隨機）、err＝落點誤差倍數、poor＝勉強擊球的機率
const DIFF = [
  { speed: 3.5, react: 0.31, perfect: 0.3, poor: 0.28, readOut: 0.6, tactic: 0.3, err: 0.9, backhand: 0.15, miss: 0.24, pow: 0.78, fit: 1.0 },
  { speed: 3.9, react: 0.24, perfect: 0.5, poor: 0.12, readOut: 0.85, tactic: 0.6, err: 0.7, backhand: 0.3, miss: 0.16, pow: 0.87, fit: 0.9 },
  { speed: 4.3, react: 0.18, perfect: 0.7, poor: 0.04, readOut: 0.97, tactic: 0.85, err: 0.5, backhand: 0.45, miss: 0.07, pow: 0.95, fit: 0.78 },
  { speed: 4.7, react: 0.13, perfect: 0.85, poor: 0, readOut: 1, tactic: 1, err: 0.35, backhand: 0.55, miss: 0.02, pow: 1, fit: 0.66 },
];
// 強度 1～10 級（§13.12）：3＝簡單、5＝普通、7＝困難、9＝高手（上面四列），1～2 比簡單更弱、10 比高手更強（往外延伸）
// 我方（雙打隊友、自動示範時的你）和對方分開設；雙打的第二個對手可以另外設；對手還能分項細調（每項 ±2 級）
const DIFF_KEYS = ['speed', 'react', 'perfect', 'poor', 'readOut', 'tactic', 'err', 'backhand', 'miss', 'pow', 'fit']; // fit＝體力消耗的倍數（強的電腦體能好）
const ADJ_OF = { speed: 'oSpd', react: 'oRea', readOut: 'oRea', perfect: 'oSta', poor: 'oSta', miss: 'oSta', pow: 'oAtk0', err: 'oAcc', backhand: 'oAcc', tactic: 'oAcc' };
const DIFF_LIM = { speed: [2.8, 5.0], react: [0.1, 0.46], perfect: [0, 0.95], poor: [0, 0.6], readOut: [0.1, 1], tactic: [0, 1], err: [0.28, 1.35], backhand: [0, 0.65], miss: [0, 0.45], pow: [0.65, 1], fit: [0.6, 1.1] };
function diffAt(k, t) { // t：0＝簡單 … 3＝高手，超出範圍就沿著兩端的斜率延伸
  const i = clamp(Math.floor(t), 0, 2), u = t - i, v = DIFF[i][k] + (DIFF[i + 1][k] - DIFF[i][k]) * u;
  return clamp(v, DIFF_LIM[k][0], DIFF_LIM[k][1]);
}
const lvT = lv => (lv - 3) / 2;
const diffCache = new Map();
function statsFor(who, lv0) { // lv0：測試用，直接指定強度
  const lv = lv0 ? lv0 : who === 'mate' ? settings.mateLv : who === 'opp2' && dbl() ? settings.opp2Lv : settings.oppLv;
  const adj = who === 'mate' ? null : ['oSpd', 'oRea', 'oSta', 'oAcc', 'oAtk'].map(k => settings[k] || 0);
  const key = lv + '|' + (adj ? adj.join(',') : '');
  let D = diffCache.get(key);
  if (!D) {
    D = {};
    for (const k of DIFF_KEYS) D[k] = diffAt(k, lvT(lv) + (adj ? (settings[ADJ_OF[k]] || 0) * (ADJ_OF[k] === 'oSta' ? 1.8 : 1) : 0)); // 穩定的效果比較小，加重一點
    D.atk = adj ? settings.oAtk || 0 : 0; // 進攻：+1 多殺、−1 少殺
    diffCache.set(key, D);
  }
  return D;
}
const dOf = a => (a === me && globalThis.__meLv ? statsFor('mate', globalThis.__meLv) : a === mate && globalThis.__mateLv2 ? statsFor('mate', globalThis.__mateLv2) : 0) || statsFor(a.side === me.side ? 'mate' : a === cpu2 ? 'opp2' : 'opp');
const LV_NAME = lv => lv <= 2 ? '入門' : lv <= 4 ? '簡單' : lv <= 6 ? '普通' : lv <= 8 ? '困難' : '高手';
// 舊版教學會把難度鎖成「簡單」，升級時改回普通
if (settings.v !== 2) { if (settings.diff === 0) settings.diff = 1; settings.v = 2; saveSettings(); }
// 舊的四級難度 → 1～10 級（隊友以前跟對手同一個難度）
if (settings.oppLv === undefined) { const lv = [3, 5, 7, 9][settings.diff ?? 1] ?? 5; Object.assign(settings, { oppLv: lv, opp2Lv: lv, mateLv: lv }); saveSettings(); }
const HUMAN = { speed: 4.2, react: 0.18 }; // 你的球員：對手擊球後先墊步 0.18 秒才起動
// 能力值（企劃 §13.6）：只有你自己、只在錦標賽（之後加生涯）有用；快速比賽、練習＝每項 10 點
const grow = { xp: {}, pts: {}, sk: [] }; // sk＝帶上場的絕招； // xp＝每台裝置各自的累計經驗；pts＝六項各加幾點
let growTest = null; // 測試用：強制套用一組點數
const growOn = () => netOwn() || !!growTest || (!settings.demo && !NETM && (!!tourKeep || (!!settings.growQ && !lesson && !drill))); // growQ＝快速比賽也用能力值（預設關）
const gv = (a, k) => netOwn() ? netGv(a, k) : (a === me && growOn() ? (((growTest || grow.pts)[k] || 0) - 10) / 10 + (growTest ? 0 : SH.gear(shop, career, k, grow.pts.pow)) : 0); // 加上裝備； −1（0 點）～ 0（10 點）～ +1（20 點）
const reactOf = a => (cpuLike(a) ? dOf(a).react : HUMAN.react) * (gOf(a) === 'f' ? 0.97 : 1) - 0.04 * gv(a, 'rea') - (st(a).eye || st(a).kagami ? 0.04 : 0) + (st(a).confuse ? 0.16 : 0) - (st(a).shinko ? 0.1 : 0) + (st(a).blind ? 0.1 : 0) + (dbl() && broken(mateOf(a)) ? 0.1 : 0); // 隊友破防：要一個人顧全場，慢一點
const st = a => (a.st ||= {}); // 身上的狀態（絕招的加成和削減）
const stamCap = a => 100 + 20 * gv(a, 'sta');
const ACC = 13; // 加速度 m/s²
const DIFF_ = [
];
const QUAL = { perfect: '完美', good: '不錯', poor: '勉強' };

// ---------------- 畫面 ----------------
const frame = $('#frame');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
frame.prepend(renderer.domElement);
const effect = new OutlineEffect(renderer, { defaultThickness: 0.0045, defaultColor: [0, 0, 0] });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf1e7d6);
scene.fog = new THREE.Fog(0xf1e7d6, 20, 45);
const camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 100); window.__cam = camera;
const swipeCv = $('#swipe'), sctx = swipeCv.getContext('2d');

function layout() {
  const vw = innerWidth, vh = innerHeight;
  let w, h;
  if (vw / vh < 0.75) { w = vw; h = vh; } else { h = vh; w = Math.round(vh * 9 / 16); }
  frame.style.width = w + 'px'; frame.style.height = h + 'px';
  renderer.setSize(w, h, false);
  const dpr = Math.min(devicePixelRatio, 2);
  swipeCv.width = w * dpr; swipeCv.height = h * dpr; sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // 固定水平視角，讓不同長寬比的手機都看得到整個寬度
  const hfov = 2 * Math.atan(Math.tan((58 * Math.PI / 180) / 2) * 9 / 16);
  camera.aspect = w / h;
  camera.fov = 2 * Math.atan(Math.tan(hfov / 2) / camera.aspect) * 180 / Math.PI;
  camera.updateProjectionMatrix();
}
addEventListener('resize', layout);
layout();

function grad(steps) {
  const t = new THREE.DataTexture(new Uint8Array(steps.map(v => Math.round(v * 255))), steps.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const G3 = grad([0.35, 0.7, 1]);
const GACC = grad([0.72, 0.9, 1]); // 配件用的明暗階
const toon = c => new THREE.MeshToonMaterial({ color: c, gradientMap: G3 });
const noOutline = m => { m.userData.outlineParameters = { visible: false }; return m; };

const hemi = new THREE.HemisphereLight(0xffffff, 0x806040, 1.3); scene.add(hemi);
let courtMat = null;
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(4, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 9, bottom: -9, near: 1, far: 30 });
scene.add(sun);

(function buildCourt() {
  const court = new THREE.Mesh(new THREE.PlaneGeometry(7.1, 14.6), noOutline(toon(0x3f9e74)));
  courtMat = court.material;
  court.rotation.x = -Math.PI / 2; court.position.y = 0.005; court.receiveShadow = true; scene.add(court);
  // 線貼著地板畫（高 6 mm，原本 1 cm 會蓋住躺在線上的羽毛球球頭，看起來球被線吃掉）；polygonOffset 避免和地板閃爍
  const lm = noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })), W = 0.04; // 線寬 4 公分
  const line = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1) + W;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 === x2 ? W : len, x1 === x2 ? len : W), lm);
    m.rotation.x = -Math.PI / 2; m.position.set((x1 + x2) / 2, 0.006, (z1 + z2) / 2); scene.add(m);
  };
  // 線寬算在場內（正式規則）：邊線、底線的外緣＝界線；前發球線的靠網那一邊＝界線；雙打後發球線的外緣＝界線
  const X = 3.05 - W / 2, Xs = 2.59 - W / 2, Z = 6.7 - W / 2;
  line(-X, -Z, X, -Z); line(-X, Z, X, Z); line(-X, -Z, -X, Z); line(X, -Z, X, Z);
  line(-Xs, -Z, -Xs, Z); line(Xs, -Z, Xs, Z);
  for (const s of [-1, 1]) { line(-X, s * (1.98 + W / 2), X, s * (1.98 + W / 2)); line(-X, s * (5.94 - W / 2), X, s * (5.94 - W / 2)); line(0, s * 1.98, 0, s * Z); }
  const pm = noOutline(toon(0x333333));
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 12), pm);
    p.position.set(s * 3.1, 0.775, 0); p.castShadow = true; scene.add(p);
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const cx = cv.getContext('2d'); cx.strokeStyle = 'rgba(20,20,20,0.85)'; cx.lineWidth = 3;
  cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(64, 0); cx.moveTo(0, 0); cx.lineTo(0, 64); cx.stroke();
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(80, 10);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.1, 0.76),
    noOutline(new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false })));
  net.position.set(0, NET_H - 0.38, 0); scene.add(net);
  const tape = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.075, 0.012), noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff })));
  tape.position.set(0, NET_H - 0.02, 0); scene.add(tape);
})();
const arena = window.__arena = buildArena(scene, toon);
let themeT = null, courtMesh = scene.children.find(o => o.material === courtMat);
if (globalThis.__arena2 !== 0) import('./arena2.js?v=1590').then(m => m.upgradeArena(arena, scene, { renderer, court: courtMesh, mood: (globalThis.__arena2 ?? 2) - 1, theme: themeT || arena.setTheme(arena.theme) })).catch(e => { console.warn('arena2', e); globalThis.__arena2err = String(e && e.stack || e); }); // 寫實的場館（2027-01-01 使用者選 B 暗場聚光）；載好才換上，失敗就用原本的
function applyTheme(key) { if (arena.theme === key) return; const T = themeT = arena.setTheme(key); courtMat.color.set(T.court); hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2]; sun.color.set(T.sun[0]); sun.intensity = T.sun[1]; sun.position.set(...(T.sunPos || [4, 12, 6])); { const c = sun.shadow.camera, q = T.sunPos ? 10.5 : 8; if (c.right !== q) { c.left = -q; c.right = q; c.updateProjectionMatrix(); } } } // sunPos＝夕陽低低地從哪邊照（影子會拉長）
const applyBg = () => applyTheme((carNow && carNow.m.theme) || SH.equipped(shop, career, 'bg').theme); // 生涯有指定場地的那幾場照那一場的
let crowdCheer = 0; // 觀眾歡呼的程度（0～1，慢慢退）

// 球拍（真實尺寸，整支再乘 0.9）：握把約 2.6 cm 粗、拍桿 7 mm、拍框寬 8 mm、拍面 22×28 cm、看得到拍線
function makeRacket([cFr, cSh, cGrip] = [0x1c1c1c, 0x1c1c1c, 0x8a2c2c], cFace = 0xe8e8e8) { // 拍框、拍桿、握把的顏色（商品在 shop.js）
  const g = new THREE.Group();
  const mat = c => noOutline(toon(c)); // 不加描邊（描邊會讓細的拍框看起來很粗）
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0135, 0.2, 10), mat(cGrip)); grip.position.y = 0.1; g.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), mat(0x1c1c1c)); cap.position.y = 0.006; g.add(cap);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0045, 0.27, 6), mat(cSh)); shaft.position.y = 0.335; g.add(shaft);
  const hy = 0.61, a = 0.112, b = 0.142; // 拍面中心、半寬、半長
  const fr = new THREE.Mesh(new THREE.TorusGeometry(1, 0.0042 / a, 6, 48), mat(cFr)); fr.scale.set(a, b, a); fr.position.y = hy; g.add(fr);
  // T 頭（拍框和拍桿接起來的地方）
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.05, 6), mat(cSh)); throat.position.y = hy - b - 0.015; g.add(throat);
  const pts = [];
  // 拍線：線比較疏、半透明（原本 21×25 條白線，遠一點就糊成一整片白色，看不出是拍線）
  for (let i = -6; i <= 6; i++) { const x = i / 6.6 * a, h = b * Math.sqrt(Math.max(0, 1 - (x / a) ** 2)); pts.push(x, hy - h, 0, x, hy + h, 0); }
  for (let j = -7; j <= 7; j++) { const y = j / 7.6 * b, w = a * Math.sqrt(Math.max(0, 1 - (y / b) ** 2)); pts.push(-w, hy + y, 0, w, hy + y, 0); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: cFace, transparent: true, opacity: cFace === 0xe8e8e8 ? 0.45 : 0.8 })));
  return g;
}

function makePlayerMesh(shirt, shorts) {
  const g = new THREE.Group(), seg = 18, skin = 0xf1c7a3;
  const legH = 0.85, torsoH = 0.62, headR = 0.13, armL = 0.6;
  for (const sx of [-0.1, 0.1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, legH, seg), toon(skin)); leg.position.set(sx, legH / 2, 0); g.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.26), toon(0xf5f5f5)); shoe.position.set(sx, 0.04, -0.04); g.add(shoe);
  }
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.22, seg), toon(shorts)); sh.position.y = legH + 0.04; g.add(sh);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, torsoH - 0.2, 4, seg), toon(shirt)); torso.position.y = legH + torsoH / 2 + 0.08; g.add(torso);
  const neckY = legH + torsoH + 0.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 18), toon(skin)); head.position.y = neckY + headR * 0.9; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.07, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), toon(0x2b1d14));
  hair.position.copy(head.position); hair.rotation.x = 0.25; g.add(hair);
  const shY = neckY - 0.06;
  const aL = new THREE.Group(); aL.position.set(-0.25, shY, 0);
  const al = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, armL, seg), toon(skin)); al.position.y = -armL / 2; aL.add(al);
  aL.rotation.set(-0.7, 0, -0.5); g.add(aL);
  const aR = new THREE.Group(); aR.position.set(0.25, shY, 0);
  const ar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, armL, seg), toon(skin)); ar.position.y = armL / 2; aR.add(ar);
  const rk = makeRacket(); rk.position.y = armL; aR.add(rk);
  aR.rotation.z = -0.25; g.add(aR);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.userData.aR = aR;
  return g;
}

// 羽毛球（真實尺寸 × 1.5 讓手機看得清楚）：+z＝球頭方向。球頭直徑 2.6 cm；羽毛 16 根、長 6.6 cm、尾端張開 6.4 cm
function makeShuttleMesh() {
  const g = new THREE.Group();
  const rc = 0.013;
  const cork = new THREE.Mesh(new THREE.SphereGeometry(rc, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon(0xf6f1e6));
  cork.rotation.x = Math.PI / 2; cork.position.z = 0.0; g.add(cork);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(rc, rc * 0.98, 0.009, 16, 1, true), noOutline(toon(0x2d5fa8))); // 球頭的色帶
  band.rotation.x = Math.PI / 2; band.position.z = -0.0045; g.add(band);
  const base = new THREE.Mesh(new THREE.CircleGeometry(rc * 0.98, 16), noOutline(new THREE.MeshLambertMaterial({ color: 0xe8e1d0, side: THREE.DoubleSide })));
  base.position.z = -0.009; g.add(base);
  // 16 根羽毛：從球頭邊緣往後張開，每根之間留一點縫
  const N = 16, z0 = -0.008, z1 = -0.074, r0 = rc * 0.95, r1 = 0.032, pos = [], rib = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, w0 = (Math.PI * 2 / N) * 0.34, w1 = (Math.PI * 2 / N) * 0.42;
    const P = (r, ang, z) => [Math.cos(ang) * r, Math.sin(ang) * r, z];
    const A = P(r0, a - w0, z0), B = P(r0, a + w0, z0), C = P(r1, a + w1, z1), D = P(r1, a - w1, z1), E = P(r1 * 1.02, a, z1 - 0.004); // E：羽毛尾端圓弧的尖
    pos.push(...A, ...B, ...C, ...A, ...C, ...D, ...D, ...C, ...E);
    rib.push(...P(r0, a, z0), ...P(r1 * 1.01, a, z1 - 0.003)); // 羽軸
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.computeVertexNormals();
  g.add(new THREE.Mesh(fg, noOutline(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.96 }))));
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rib, 3));
  g.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xcfcac0 })));
  // 兩圈綁羽毛的線
  for (const [z, c] of [[-0.024, 0x6a7f9a], [-0.036, 0x6a7f9a]]) {
    const t = (z - z0) / (z1 - z0), r = r0 + (r1 - r0) * t;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0007, 4, 32), noOutline(toon(c))); ring.position.z = z; g.add(ring);
  }
  g.scale.setScalar(1.5);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------- 遊戲狀態 ----------------
function makeActor(side, human, shirt, shorts) {
  const mesh = makePlayerMesh(shirt, shorts);
  if (side < 0) mesh.rotation.y = Math.PI;
  scene.add(mesh);
  return { side, human, mesh, pos: { x: 0, z: side * 3.6 }, base: { x: 0, z: side * 3.6 },
            plan: null, swingT: -9, low: false, reactAt: 0, letGo: false, coolUntil: 0, charge: 0,
           vel: { x: 0, z: 0 }, splitT: -9, stand: null, anim: {} };
}
const me = makeActor(1, true, 0xd8572a, 0x2a2a2a);
const cpu = makeActor(-1, false, 0x2a6fd8, 0xf0f0f0);
const mate = makeActor(1, false, 0x2aa36a, 0x2a2a2a); mate.isMate = true; // 雙打：你的電腦隊友
const cpu2 = makeActor(-1, false, 0x8a4fd8, 0xf0f0f0);                       // 雙打：第二個電腦
const actors = [me, cpu];
const dbl = () => settings.mode === 2 && !lesson;
const mateOf = a => actors.find(b => b !== a && b.side === a.side) || null;
const oppsOf = a => actors.filter(b => b.side !== a.side);
const other = a => oppsOf(a)[0];
// 單打／雙打切換：換球員名單、顯示或藏起隊友和第二個電腦
function applyMode() {
  actors.length = 0;
  if (dbl()) actors.push(me, mate, cpu, cpu2); else actors.push(me, cpu);
  for (const a of [mate, cpu2]) {
    const on = actors.includes(a);
    if (a.rig) a.rig.root.visible = on; else a.mesh.visible = on;
    if (!on) { a.plan = null; a.fw = null; }
  }
  if (dbl() && !online()) loadDoublesRigs();
}
const auto = a => !a.remote && (!a.human || settings.demo); // a.remote＝連線對打的對手：動作照人的規則在這支手機算，擊球從網路來
const kindOf = y => (y >= 2.0 ? 'over' : y >= 1.0 ? 'side' : 'under');
// 角色：自己＝models/player.vrm（私人手機版嵌在 model_data.js）；對手＝設定選的 CC0 角色（VRoid 官方 β 版範本，CC0），沒有檔案就跟自己同一個
const OPP_MODELS = ['m2/cc0_D.vrm', 'm2/cc0_E.vrm', 'm2/cc0_F.vrm', 'm2/cc0_G.vrm'];
let playerURL = 'm2/player.vrm';
// 角色編號：0＝自己捏的貓耳浴衣、1～4＝CC0 角色（渋、ビビ、ヴィータ、ヴィクトリア）
let SPORT_URL = 'm2/player_sport2_small.vrm', sportTried = false; // 5＝貓耳角色換運動服（Blender 做的，2026-11-27 試作）
const HAYATE_URL = 'm2/cc0_S2.vrm'; // 6＝颯（生涯第 3 章的全國冠軍，VRoid β 版 CC0 範本「桜田史利矢」；打贏他才能選）
// 7＝青（2026-12-23 照使用者的插圖做：白髮貓耳、圓框眼鏡；tools/make_ao.py）、8＝玄（VRoid β 版 CC0 範本 HairSample_Male，縮貼圖成 cc0_H.vrm）
// 模型編號（同一個人的不同衣服各有一個編號）：50～53＝貓耳穿青的那幾套；7、70～73＝青的五套
const MODELS = { 7: 'm2/ao_knit2.vrm', 70: 'm2/ao_jacket2.vrm', 71: 'm2/ao_xhood1.vrm', 72: 'm2/ao_xhood_s1.vrm', 73: 'm2/ao_plain1.vrm', 50: 'm2/cat_knit2.vrm', 51: 'm2/cat_jacket2.vrm', 52: 'm2/cat_xhood1.vrm', 53: 'm2/cat_xhood_s1.vrm', 8: 'm2/cc0_H.vrm', 9: 'm2/cc0_R1.vrm', 10: 'm2/cc0_L2.vrm', 11: 'm2/cc0_Y1.vrm' }; // 9＝玲司（生涯第 4 章的國家隊一哥；玄的身體＋颯的頭髮改的，tools/make_reiji.py；打贏他才能選）
const charURL = id => (globalThis.__aoURL && id === 7 ? globalThis.__aoURL : KIT.isKit(id) ? KIT.kitURL(id) : MODELS[id] || (id === 6 ? HAYATE_URL : id === 5 ? SPORT_URL : id > 0 && id <= 4 ? OPP_MODELS[id - 1] : playerURL));
// 同一個人的不同衣服（2026-12-23 使用者：衣服大家都能換——先做青＋貓耳；青預設高領麻花針織）
const OUTFITS = { 0: [[0, '浴衣'], [5, '運動服'], [50, '高領麻花針織'], [51, '運動外套'], [52, '帽 T（長袖）'], [53, '帽 T（短袖）']], 7: [[7, '高領麻花針織'], [70, '運動外套'], [71, '帽 T（長袖）'], [72, '帽 T（短袖）'], [73, '素面運動服']] };
for (const c of KIT.PEOPLE) { const L = OUTFITS[c] ||= [[c, '原本的衣服']]; for (const [k, , t] of KIT.KITS) L.push([KIT.kitId(c, k), t]); } // 運動套裝：每個人都有五套（2027-01-02）
const OUT_KEY = { 0: 'outfit' }; for (const c of KIT.PEOPLE) if (c) OUT_KEY[c] = 'outfit' + c; // 每個人穿哪一套記在哪個設定
const GENDER = { 0: 'm', 1: 'f', 2: 'f', 3: 'f', 4: 'f', 6: 'm', 7: 'm', 8: 'm', 9: 'm', 10: 'f', 11: 'm' }; // 性別（2026-12-23 使用者決定；五個比賽項目用）
const personOf = id => { for (const [c, L] of Object.entries(OUTFITS)) if (L.some(o => o[0] === id)) return +c; return id; }; // 模型編號 → 是哪個人
const outfitModel = c => { const k = OUT_KEY[c], L = OUTFITS[c]; if (!k) return c; const v = settings[k]; return L.some(o => o[0] === v) ? v : L[0][0]; };
function normMe() { if (settings.me === 5) { settings.me = 0; settings.outfit = 5; } } // 舊存檔的「貓耳運動服」＝貓耳＋運動服
// 五個比賽項目（2026-12-23，企劃 §13.16）：0 男單、1 女單、2 男雙、3 女雙、4 混雙。settings.mode（1 單打／2 雙打）跟著項目改，其他地方照舊看 mode
const EVENTS = ['男單', '女單', '男雙', '女雙', '混雙'];
const evNow = () => (lesson || online() ? null : carNow ? carNow.m.ev ?? null : tourKeep ? (tour.cur && tour.cur.event != null ? tour.cur.event : null) : settings.event ?? null); // 錦標賽照那一屆的項目；生涯、連線、練習不分（生涯之後的版本再做）
// 比分板上的項目名稱：連線不設項目，照實際上場的人的性別自動判斷（2026-12-23 使用者：連線不用那麼多設定）
function evLabel() {
  const ev = evNow(); if (ev !== null) return EVENTS[ev];
  if (!online()) return '';
  const gs = actors.map(gOf); if (gs.some(g => !g)) return '';
  if (actors.length === 2) return gs[0] === gs[1] ? EVENTS[gs[0] === 'm' ? 0 : 1] : '';
  const team = s => actors.filter(a => a.side === s).map(gOf).sort().join('');
  const t0 = team(1), t1 = team(-1);
  return t0 === 'mm' && t1 === 'mm' ? EVENTS[2] : t0 === 'ff' && t1 === 'ff' ? EVENTS[3] : t0 === 'fm' && t1 === 'fm' ? EVENTS[4] : '';
}
const oppVal = c => (c === 0 || c >= 6 ? c + 10 : c - 1); // 角色編號 → 對手選單的值（oppChar 反過來）
const OPP_POOL = () => ({ m: [17, 18, 10, ...[6, 9, 11].filter(c => !charLocked(c)).map(oppVal)], f: [0, 1, 2, 3, ...[10].filter(c => !charLocked(c)).map(oppVal)] });
const evG = ev => (ev === 0 || ev === 2 ? 'm' : ev === 1 || ev === 3 ? 'f' : null); // 這個項目要什麼性別（混雙＝不限）
const mixedNow = () => dbl() && evNow() === 4;
const oppChar = v => (v >= 10 ? v - 10 : (v || 0) + 1); // 對手選單的值 → 角色編號（0～3＝渋～ヴィクトリア；10 以上是男生：10 貓耳、16 颯、17 青、18 玄）
const CHAR_NEED = { 6: '3-7', 9: '4-6', 10: '5-6', 11: '6-8' }; // 角色 → 打贏生涯哪一場才開放
const charLocked = c => !!CHAR_NEED[c] && !CR.beat(career, CHAR_NEED[c]);
const gOf = a => GENDER[a.cid] || null; // a.cid＝這個球員現在是哪個人（載模型時記）
const NPC_OUT = { 0: [5, 52, 50, 51, 53, 0], 7: [7, 71, 70, 72, 73] }; // 電腦穿哪一套：跟別人撞衫就換下一套
const npcModel = (c, used) => { const L = NPC_OUT[c]; if (!L) return c; const F = L.filter(m => !used.includes(m)); return F.length ? F[Math.floor(Math.random() * F.length)] : L[0]; }; // 每次隨機挑一套沒人穿的（2026-12-24 使用者：對手不要每次都同一套）
// 電腦球員的造型（2026-12-24 使用者：對手要有不同造型；每場完全隨機，隊友也換，特效偶爾有）：衣服顏色、配件、球拍、拍線、球路、落地特效
const pickR = L => L[Math.floor(Math.random() * L.length)], ofKind = k => SH.ITEMS.filter(i => i.kind === k && !i.gift);
function rollNpcLook() {
  const P = (p, k, none = null) => (Math.random() < p ? pickR(ofKind(k).filter(i => i.id !== SH.BASE[k])).id : none);
  const hat = Math.random() < 0.38 ? pickR(ofKind('hat').filter(i => i.shape)).id : SH.BASE.hat;
  const rk = Math.random() < 0.3 ? SH.BY.r0 : pickR(ofKind('racket').filter(i => !['cap', 'nat', 'cty'].includes(i.id))), paint = Math.random() < 0.25 ? pickR(ofKind('paint').filter(i => i.col)) : null;
  return { dye: Math.random() < 0.65 ? pickR(ofKind('dye').filter(i => i.col !== null)).col : null,
    acc: { hat, wrist: P(0.3, 'wrist', SH.BASE.wrist), eye: P(0.12, 'eye', SH.BASE.eye), neck: P(0.12, 'neck', SH.BASE.neck) },
    col: (paint || rk).col, face: Math.random() < 0.4 ? pickR(ofKind('face')).col : undefined,
    trail: Math.random() < 0.33 ? pickR(ofKind('trail').filter(i => i.id !== 't0')).col : null, land: Math.random() < 0.25 ? pickR(ofKind('land').filter(i => i.eff)).eff : null };
}
// 生涯對手的固定造型（career.js 的 CAST）：每個人自己的身體、髮色、衣服、配件、球拍，重打、下次再打都一樣
const castLook = C => { if (!C) return null; const rk = SH.BY[C.r] || SH.BY.r0, A = {}; for (const id of C.a || []) A[SH.BY[id].kind] = id;
  return { dye: C.d ?? null, hair: C.h ?? null, acc: { hat: A.hat || SH.BASE.hat, wrist: A.wrist || SH.BASE.wrist, eye: A.eye || SH.BASE.eye, neck: A.neck || SH.BASE.neck }, col: rk.col, face: C.f ? SH.BY[C.f].col : undefined, trail: C.t ? SH.BY[C.t].col : null, land: C.l || null }; };
const castBody = (C, avoid) => [...C.b, ...(GENDER[personOf(C.b[0])] === 'f' ? [2, 3, 1, 4] : [8, 73, 53])].find(m => !avoid.includes(personOf(m))) ?? C.b[0]; // 身體：第一個跟你、你的搭檔、另一個對手不是同一個人的
const castFor = a => (carNow && (a === cpu || a === cpu2) ? CR.castOf(carNow.m, a === cpu ? 0 : 1) : null);
const npcLk = a => (a !== me && !online() && !lesson && a.npcLook) || null; // 這個電腦球員這一場的造型（連線、教學不用）
function rollNpcLooks() {
  if (online() || lesson) return;
  for (const a of [cpu, mate, cpu2]) {
    a.npcLook = carNow ? castLook(castFor(a)) : rollNpcLook(); // 生涯：固定造型；沒列在名單的（凜、颯、玲司、琉璃、你的搭檔）維持本來的樣子
    if (a.rig) { a.rig.setRacket(rackOf(a)); dyeRig(a); accRig(a); }
    if (a.npcLook && !carNow && NPC_OUT[a.cid] && a.rig && (a === cpu || actors.includes(a))) { // 有好幾套衣服的角色（貓耳、青）：再挑一套
      const used = [meId(), ...[cpu, mate, cpu2].filter(b => b !== a && b.mid != null && (b === cpu || actors.includes(b))).map(b => b.mid)], m = npcModel(a.cid, used);
      if (m !== a.mid) { a.mid = m; (async () => { if (m === 5) await sportReady(); try { await putRig(a, charURL(m)); } catch (e) {} })(); }
    }
  }
}
if (settings.event === undefined) { const c = settings.me === 5 ? 0 : settings.me || 0; settings.event = (settings.mode === 2 ? 2 : 0) + (GENDER[c] === 'f' ? 1 : 0); } // 舊存檔：照原本的單打／雙打和角色的性別
{ const og = evG(settings.event); if (og && GENDER[oppChar(settings.opp)] !== og) settings.opp = og === 'm' ? 17 : 0; } // 對手也要合項目（舊存檔的對手都是女生）
function swapMeTo(g) { // 換成這個性別上次用的角色（記在 meM／meF）
  const mg = GENDER[meChar()]; if (mg) settings[mg === 'm' ? 'meM' : 'meF'] = settings.me;
  const last = settings[g === 'm' ? 'meM' : 'meF']; settings.me = last !== undefined && GENDER[last] === g && !charLocked(last) ? last : g === 'm' ? 0 : 1;
}
// 換項目或換角色之後，讓角色、對手合這個項目；回傳 { me, opp } 有沒有換
function fitEvent(from) {
  const ev = settings.event, g = evG(ev), mg = GENDER[meChar()], out = { me: false, opp: false }, msg = [];
  const nameOf = (k, v) => { const b = document.querySelector(`.seg[data-k="${k}"] button[data-v="${v}"]`); return b ? b.textContent : ''; };
  if (g && mg && mg !== g) {
    if (from === 'me') { settings.event = ev ^ 1; msg.push(`項目換成${EVENTS[settings.event]}`); }
    else { swapMeTo(g); out.me = true; msg.push(`角色換成${nameOf('me', settings.me)}`); }
  }
  const og = evG(settings.event);
  if (!tourKeep && !carNow && og && (GENDER[oppChar(settings.opp)] !== og || charLocked(oppChar(settings.opp)))) {
    const L = (og === 'm' ? [17, 18, 10, 16, 19, 21] : [0, 1, 2, 3, 20]).filter(v => !charLocked(oppChar(v)));
    settings.opp = L.find(v => oppChar(v) !== meChar()) ?? L[0]; out.opp = true; msg.push(`對手換成${nameOf('opp', settings.opp)}`);
  }
  if (msg.length) { toastQ.push(`<div><small>${EVENTS[settings.event]}</small><b>${msg.join('、')}</b></div>`); toastNext(); }
  return out;
}
const meId = () => { normMe(); const c = charLocked(settings.me) ? 0 : settings.me || 0, m = outfitModel(c); return carKit() && !KIT.isKit(m) ? KIT.kitId(c, 1) : m; }; // 生涯的正式比賽：沒穿運動套裝就自動換上隊服（打完換回來）
// 生涯的穿著（2027-01-02 使用者：正式比賽穿運動套裝，校隊選拔、集訓照便服；雙打同一隊同一配色）
const carKit = () => !!carNow && CR.official(carNow.m);
const foeKit = () => CR.kitOf(carNow.m); // 對手穿哪一款：照名字固定，重打也一樣；雙打兩個人同一款
function dyeOf(a) {
  const own = b => (b === me ? SH.equipped(shop, career, 'dye').col : b.netDye ?? (npcLk(b) ? npcLk(b).dye : null));
  if (carNow && carNow.m.dbl && !carKit()) { if (a === cpu2) return own(cpu) ?? own(cpu2); if (a === mate) return own(me) ?? KIT.palOf(meChar(), null)[0]; } // 便服的雙打：搭檔的衣服染成同一個顏色
  return own(a);
}
const racketOf = a => (a === me ? myLook() : a !== me && NETM && a.netLook ? a.netLook : a === cpu && carNow && (carNow.m.boss || carNow.m.racket) ? SH.BY[carNow.m.racket || 'cap'] : a === cpu2 && carNow ? npcLk(a) || SH.BY.r0 : a === mate && settings.mateWho ? SH.BY.cap : npcLk(a) || SH.BY.r0).col;
var shop = { own: {}, eq: {} }; // 商店：own＝買過的（時間）、eq＝裝備中
var ach = { got: {}, n: {} }, mA = null; // 成就：got＝達成的時間、n＝每台裝置的累計次數；mA＝這一場的紀錄
var career = {}; // 生涯的星星 { '1-1': { w, m, t } }
var NETM = null, visOff = null; // 連線對打的狀態（企劃 §13.8）；visOff＝收到對手擊球後，球從原本看到的位置滑到新位置的畫面位移（300 毫秒）
const ROOM_Q = (() => { try { const r = new URLSearchParams(location.search).get('room'); return /^\d{4}$/.test(r || '') ? r : ''; } catch (e) { return ''; } })(); // 朋友的分享連結 ?room=1234
var daily = { days: {} }, dProg = { date: '', c: {} }; // 每日練習：days＝每天的任務和做完的（同步）；dProg＝今天的進度（只存這支手機）
// 衣服顏色：染上衣（洋裝整件）。原本的貼圖收在 userData，換回原色就放回去；同一張貼圖同一個顏色只染一次
const DYE_RX = /Tops|Onepice|Jersey_Shirt|Ao_(Knit|Rib|Jacket|JacketSleeve|Hoodie|HoodieRib|HoodiePocket|Plain)_CLOTH/, dyeCache = new Map();
function dyeTex(tex, col) {
  const k = tex.uuid + col; if (dyeCache.has(k)) return dyeCache.get(k);
  const im = tex.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  if (!tex.userData.dyeP) { let n = 0, L = 0; for (let i = 0; i < d.data.length; i += 64) if (d.data[i + 3] > 200) { n++; L += (Math.max(d.data[i], d.data[i + 1], d.data[i + 2]) + Math.min(d.data[i], d.data[i + 1], d.data[i + 2])) / 510; }
    tex.userData.dyeP = DYE.prep(d.data, n && L / n > 0.82); } // 衣服本來就很淺（ヴィクトリア）：淺色也要染
  DYE.dye(tex.userData.dyeP, d.data, col); x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); for (const p of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy']) t[p] = tex[p];
  if (dyeCache.size > 24) { const [k0, t0] = dyeCache.entries().next().value; dyeCache.delete(k0); t0.dispose(); }
  dyeCache.set(k, t); return t;
}
// 頭髮顏色（2027-01-01，生涯對手用）：照原本的明暗換成指定的顏色；原本的收著，換回 null 就放回去
function hairTex(tex, col) {
  const k = tex.uuid + 'h' + col; if (dyeCache.has(k)) return dyeCache.get(k);
  const im = tex.image, s = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, H = new Uint32Array(256); let n = 0; const lum = i => (p[i] * 77 + p[i + 1] * 151 + p[i + 2] * 28) >> 8;
  for (let i = 0; i < p.length; i += 16) if (p[i + 3] > 128) { H[lum(i)]++; n++; }
  let lo = 0, hi = 255; for (let q = 0, i = 0; i < 256; i++) { q += H[i]; if (q < n * 0.03) lo = i; if (q < n * 0.97) hi = i; } const R = Math.max(24, hi - lo), C = [col >> 16 & 255, col >> 8 & 255, col & 255], L = new Uint8Array(768);
  for (let i = 0; i < 256; i++) { const t = Math.min(1, Math.max(0, (i - lo) / R)); for (let j = 0; j < 3; j++) { const v = C[j] * (0.66 + 0.4 * t); L[i * 3 + j] = Math.min(255, v + (255 - v) * 0.14 * t * t); } }
  for (let i = 0; i < p.length; i += 4) { const v = lum(i) * 3; p[i] = L[v]; p[i + 1] = L[v + 1]; p[i + 2] = L[v + 2]; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); for (const q of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy']) t[q] = tex[q];
  if (dyeCache.size > 24) { const [k0, t0] = dyeCache.entries().next().value; dyeCache.delete(k0); t0.dispose(); } dyeCache.set(k, t); return t;
}
function hairRig(a, rig = a.rig) {
  if (!rig) return; const L = npcLk(a), col = (L && L.hair) ?? null; if ((rig.haired ?? null) === col) return; rig.haired = col;
  rig.vrm.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!/HAIR/.test(m.name) || !m.map || !m.map.image) continue;
    const U = m.userData.hairOrig ||= { map: m.map, shade: m.shadeMultiplyTexture, col: m.color.clone(), sc: m.shadeColorFactor && m.shadeColorFactor.clone() };
    if (col === null) { m.map = U.map; m.shadeMultiplyTexture = U.shade; m.color.copy(U.col); U.sc && m.shadeColorFactor.copy(U.sc); }
    else { const t = hairTex(U.map, col); m.map = t; m.shadeMultiplyTexture = t; m.color.set(0xffffff); m.shadeColorFactor && m.shadeColorFactor.setRGB(0.62, 0.58, 0.68); }
    m.needsUpdate = true; m.uniformsNeedUpdate = true; } });
}
function kitPalOf(a, rig = a.rig) { // 運動套裝的配色 [主色, 深色, 點綴]：照衣服顏色；沒有染色就是這個人自己的配色
  if (a.kitPal) return a.kitPal; // 測試用
  const lead = carNow && carNow.m.dbl && carKit() ? (a === mate ? me : a === cpu2 ? cpu : a) : a; // 雙打：跟同隊的第一個人同一組顏色
  return KIT.palOf(lead === me ? meChar() : lead.cid, dyeOf(lead), lead === me ? KIT.kitKind(meId()) : lead === a ? rig.kit : foeKit());
}
function dyeRig(a, rig = a.rig) {
  if (!rig) return; hairRig(a, rig); const kit = rig.kit, pal = kit && kitPalOf(a, rig), col = kit ? pal.join() : dyeOf(a); if (rig.dyed === col) return; rig.dyed = col;
  if (kit) { rig.vrm.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) KIT.paint(m, pal); }); return; }
  rig.vrm.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { if (!DYE_RX.test(m.name)) continue;
    const U = m.userData.dyeOrig ||= { map: m.map, shade: m.shadeMultiplyTexture, col: m.color.clone(), sc: m.shadeColorFactor && m.shadeColorFactor.clone() };
    if (/Jersey/.test(m.name)) { if (col === null) { m.color.copy(U.col); U.sc && m.shadeColorFactor.copy(U.sc); } else { m.color.set(col); m.shadeColorFactor && m.shadeColorFactor.set(col).multiplyScalar(0.55); } continue; } // 運動服本來就是單色
    if (!U.map || !U.map.image) continue;
    const t = col === null ? U.map : dyeTex(U.map, col); m.map = t; if (U.shade === U.map) m.shadeMultiplyTexture = t; m.needsUpdate = true; m.uniformsNeedUpdate = true; } });
}
// 配件：頭飾、護腕、眼鏡、毛巾。形狀在 acc.js；顏色照商品
const ACC_KINDS = ['hat', 'wrist', 'eye', 'neck'];
const accOf = (a, k) => (a === me ? SH.equipped(shop, career, k) : SH.BY[(a.netAcc || (npcLk(a) || {}).acc || {})[k]] || SH.BY[SH.BASE[k]]);
const ACC_TPL = { cap: ['cap', 'models/acc/cap1.glb'], headband: ['band', 'models/acc/band1.glb'], wrist: ['band', 'models/acc/band1.glb'], glasses: ['glasses', 'models/acc/glasses1.glb'] }, accLoading = {}; // Blender 做的配件範本：商品形狀 → [範本名, 檔案]（頭帶和護腕共用一個；改了要換檔名：手機會快取）
function accTpl(shape) { // 第一次戴到才下載；下載好再重新戴一次
  const [key, url] = ACC_TPL[shape] || []; if (!url || ACCS.hasTemplate(key) || window.__noTpl) return true; if (accLoading[key]) return false;
  accLoading[key] = (async () => { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), ld = new GLTFLoader();
    let g; try { g = await ld.loadAsync(url); } catch (e) { const n = /([\w]+)\.glb$/.exec(url)[1], d = (await import(`./acc_${n}.js`)).default, b = atob(d.slice(d.indexOf(',') + 1)), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); g = await ld.parseAsync(u8.buffer, ''); } // 私人版不能放 .glb：嵌在 acc_*.js
    ACCS.setTemplate(key, g); for (const x of [me, mate, cpu, cpu2]) if (x.rig) { for (const k of ACC_KINDS) if (x.rig.acc && x.rig.acc[k] && (ACC_TPL[(accOf(x, k) || {}).shape] || [])[0] === key) { x.rig.acc[k].off(); x.rig.acc[k] = null; } accRig(x); } })().catch(e => console.warn('配件範本', e));
  return false;
}
function accRig(a, rig = a.rig) {
  if (!rig || !rig.accM) return; rig.acc ||= {};
  { const g = rig.vrm && rig.vrm.scene.getObjectByName('AoGlasses'), e = accOf(a, 'eye'); if (g) g.visible = !(e && e.shape); } // 青自己的圓框眼鏡：戴商店的運動眼鏡時換成運動眼鏡
  for (const k of ACC_KINDS) { const it = accOf(a, k), cur = rig.acc[k]; if (cur && cur.id === it.id) continue;
    if (it && it.shape && !accTpl(it.shape)) continue; // 範本還在下載
    if (cur) cur.off(); rig.acc[k] = null; if (!it || !it.shape) continue;
    const line = m => { m.userData.outlineParameters = { thickness: 0.0032, color: [0.1, 0.1, 0.12], alpha: 1, visible: true }; return m; }; // 跟角色一樣有深色描邊（沒有描邊會像貼上去的貼紙）
    const acct = c => new THREE.MeshToonMaterial({ color: c, gradientMap: GACC, emissive: new THREE.Color(c).multiplyScalar(0.42) }); // 角色的 MToon 幾乎不吃場景燈光；配件加一點自發光，亮度才對得上（白毛巾不會變灰） // 明暗跟角色的 MToon 接近（亮面多、暗面不會太黑；白毛巾才不會變灰）
    const mats = { main: line(acct(it.col)), dark: line(acct(it.col2 ?? it.col)), lens: noOutline(new THREE.MeshToonMaterial({ color: it.col2 ?? 0x333333, gradientMap: G3, transparent: true, opacity: 0.55 })) };
    try { rig.acc[k] = { id: it.id, off: ACCS.wear(rig.accM, it.shape, mats) }; } catch (e) { console.warn('配件', it.id, e); } }
}
const RIG_KEEP = 2; // 每個人另外留幾個用過的角色在記憶體（換回去不用重新載入；手機記憶體有限，不多留）
const rackOf = a => makeRacket(racketOf(a), a === me ? myLook().face : NETM && a.netLook ? a.netLook.face : npcLk(a) ? npcLk(a).face : undefined);
async function rigFor(a, url) { // 拿這個角色：用過的直接拿，沒有才載入
  const C = a.rigCache ||= new Map(), P = a.rigLoad ||= new Map(), key = url + (a.side > 0 ? 'b' : 'f'), old = C.get(key);
  if (old) { C.delete(key); C.set(key, old); return old; }
  if (P.has(key)) return P.get(key); // 背景正在載這個：等它就好，不要載第二次
  const p = rigMake(a, url, key).finally(() => P.delete(key)); P.set(key, p); return p;
}
async function rigMake(a, url, key) {
  const C = a.rigCache;
  const lu = a.retry && !url.startsWith('data:') ? `${url}#r${a.retry}` : url; // 重試：網址後面加 #r（three.js 會把同一個網址合併成同一個請求，不加會接到卡住的那個；手機快取看的是 # 前面，不會重新下載）
  const vrm = await loadVRM(lu).catch(async e => { const n = /^models\/((?:cc0|ao|cat)_\w+)\.vrm$/.exec(url); if (!n) throw e; return loadVRM((await import(`./vrm_${n[1]}.js`)).default); }); // 私人版不能放 .vrm：模型嵌在 vrm_*.js
  const kit = /\/kit_/.test(url) && await KIT.prep(vrm);
  if (C.has(key)) return C.get(key); // 同時載了兩次
  const rig = new Rig(vrm, rackOf(a), a.side > 0 ? -1 : 1); rig.key = key; rig.kit = kit ? KIT.kindOf(url) : 0; C.set(key, rig);
  try { rig.accM = ACCS.measure(rig.vrm, { ears: !/cc0_|kit_(?![PA]_)/.test(url) }); } catch (e) { rig.accM = null; } // 量頭、手腕、脖子（還是站好的姿勢），配件照這個做
  dyeRig(a, rig); accRig(a, rig); // 衣服顏色、配件也在背景先做好（不然第一次換到這個角色又要等）
  try { const T = new Set(); rig.root.traverse(o => { if (o.material) for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v && v.isTexture) T.add(v); }); // 貼圖先送進顯示卡、著色器先編好，第一次出現才不會卡
    for (const t of T) renderer.initTexture(t); await Promise.race([renderer.compileAsync(rig.root, camera, scene), new Promise(ok => setTimeout(ok, 2500))]); // 有的手機顯示卡不回報「編好了」，最多等 2.5 秒（2026-12-23：自己的角色一直出不來）
    if (!rig.root.parent) { const rt = rigMake.rt ||= new THREE.WebGLRenderTarget(4, 4), prev = renderer.getRenderTarget(); scene.add(rig.root); renderer.setRenderTarget(rt); effect.render(scene, camera); renderer.setRenderTarget(prev); scene.remove(rig.root); } // 描邊也先建好（畫在看不到的小畫布上）
  } catch (e) {}
  const keep = a.rigKeep || new Set(); // 正在用的、剛載好的、左右兩個鄰居都不清
  for (const [k, r] of C) if (C.size > RIG_KEEP + 1 && r !== a.rig && r !== rig && !keep.has(k)) { C.delete(k); disposeVRM(r.vrm); }
  return rig;
}
function warmRig(a, url) { return rigFor(a, url).catch(() => {}); } // 先在背景準備好（不換上）
async function putRig(a, url) {
  const token = a.rigToken = (a.rigToken || 0) + 1; // 連續換角色時，只用最後一次選的
  if (a.rig && a.rigURL === url && a.rig.key === url + (a.side > 0 ? 'b' : 'f')) { a.rig.setRacket(rackOf(a)); dyeRig(a); accRig(a); return; } // 同一個角色：只換球拍
  const rig = await rigFor(a, url);
  if (token !== a.rigToken) return;
  rig.setRacket(rackOf(a)); rig.settled = undefined; rig.feet = null; // 球拍顏色可能換過；頭髮、腳步重新歸位
  dyeRig(a, rig); accRig(a, rig); if (a.rig === rig) { a.rigURL = url; return; } // 同一個模型（網址被清掉過）：記回網址
  if (a.rig) scene.remove(a.rig.root);
  scene.add(rig.root); a.mesh.visible = false; a.rig = rig; a.rigURL = url;
  if (a === mate || a === cpu2) rig.root.visible = actors.includes(a);
}
async function sportReady() {}
let meLoading = 0; // 自己的角色開始載的時間（0＝沒有在載）
async function loadMe() {
  const t = meLoading = Date.now();
  try { await loadMe0(); } finally { if (meLoading === t) meLoading = 0; try { if (!homeEl.querySelector('[data-tab="mine"].tab').hidden) buildHero(); } catch (e) {} }
}
setInterval(() => { // 保險：自己的角色還是空的（第一次載入失敗）就再載一次；卡住超過 12 秒就丟掉卡住的那次重來
  if (me.rig || (meLoading && Date.now() - meLoading < 12000)) return;
  if (me.rigLoad) me.rigLoad.clear(); me.retry = (me.retry || 0) + 1; loadMe();
}, 4000); // 保險：自己的角色還是空的（第一次載入失敗或卡住）就再載一次（2026-12-23 使用者：「球員」頁一直黑的，換角色才出來）
async function loadMe0() {
  me.cid = meChar();
  if (meId() === 5) await sportReady();
  try { await putRig(me, charURL(meId())); }
  catch (e) { try { await putRig(me, playerURL); } catch (e2) { console.error('角色載入失敗，先用方塊人', e2); } }
}
// 雙打的隊友和第二個電腦：用你和對手沒用到的角色（第一次切到雙打才下載；換角色後會重選）
let doublesLoading = false, doublesAgain = false;
async function loadDoublesRigs() {
  if (doublesLoading) { doublesAgain = true; return; } doublesLoading = true;
  cpu.cid ??= oppChar(settings.opp); // 剛啟動時對手可能還沒開始載，先認定是誰，隊友和第二個對手才配得對
  const ev = evNow(), rin = settings.mateWho && CR.beat(career, '1-6'), picks = [], T = tourKeep && !carNow && tour.cur && TN.isDbl(tour.cur) ? tour.cur : null, tf = T && TN.myFoe(T);
  if (T && tf) { // 錦標賽雙打：隊友、對手第二個人照籤表（撞衫就換一套）
    const mc = oppChar(T.players[0].mate.opp), c2 = oppChar(tf.opp[1]), usedM = [meId(), cpu.mid], mm = npcModel(mc, usedM); usedM.push(mm);
    picks.push([mate, mc, mm], [cpu2, c2, npcModel(c2, usedM)]);
  } else if (ev === null) { // 生涯、錦標賽：照舊（之後的版本再照項目配）
    const used = [meChar(), cpu.cid ?? oppChar(settings.opp)];
    const free = [1, 2, 3, 4, 0].filter(id => !used.includes(id));
    if (rin) { const i = free.indexOf(4); if (i > 0) { free.splice(i, 1); free.unshift(4); } else if (i < 0) free.unshift(4); } // 隊友選凜
    picks.push([mate, free[0], free[0]], [cpu2, free[1], free[1]]);
  } else { // 照項目的性別配：同性雙打四個人同性別、混雙每隊一男一女；人不夠就同一個人換一套衣服（放在另一隊）
    const opG = g => (g === 'm' ? 'f' : 'm'), usedP = [meChar(), cpu.cid], usedM = [meId(), cpu.mid];
    for (const [a, g, team] of [[mate, ev === 4 ? opG(GENDER[meChar()]) : evG(ev), [meChar()]], [cpu2, ev === 4 ? opG(GENDER[cpu.cid]) : evG(ev), [cpu.cid]]]) {
      const pool = (g === 'f' ? [1, 2, 3, 4, 10] : a === mate && carNow ? (carMateS() ? [6, 8, 7, 0] : [8, 7, 0, 6]) : [7, 8, 0, 6, 9, 11]).filter(c => !charLocked(c)); // 生涯的男隊友＝玄（你用玄就換青）
      if (a === cpu2 && carNow) { const C = castFor(cpu2); if (C) { const m = castBody(C, [meChar(), picks[0][1], cpu.cid]); picks.push([a, personOf(m), m]); continue; } }
      if (carNow) for (const x of a === cpu2 ? [4, 6, 9, 10, 11] : [10, 11]) { const i = pool.indexOf(x); if (i >= 0) pool.splice(i, 1); } // 生涯：凜、颯、玲司是劇情人物，不當路人對手
      if (a === mate && g === 'f' && rin) { pool.splice(pool.indexOf(4), 1); pool.unshift(4); } // 隊友選凜
      const c = pool.find(c => !usedP.includes(c)) ?? pool.find(c => NPC_OUT[c] && !team.includes(c)) ?? pool.find(c => NPC_OUT[c]) ?? pool[0];
      const m = carNow && NPC_OUT[c] ? NPC_OUT[c].find(x => !usedM.includes(x)) ?? NPC_OUT[c][0] : npcModel(c, usedM); usedP.push(c); usedM.push(m); picks.push([a, c, m]); // 生涯的搭檔也固定一套
    }
  }
  for (let [a, c, m] of picks) {
    if (carKit()) m = KIT.kitId(c, a === mate ? KIT.kitKind(meId()) : foeKit()); // 正式比賽：搭檔跟你穿同一款，第二個對手跟第一個同一款
    a.cid = c; a.mid = m; if (m === 5) await sportReady();
    if (a.rig && a.rigURL === charURL(m)) continue;
    try { await putRig(a, charURL(m)); } catch (e) { try { await putRig(a, playerURL); } catch (e2) {} }
  }
  doublesLoading = false;
  if (doublesAgain) { doublesAgain = false; if (dbl()) loadDoublesRigs(); }
}
let oppLoading = 0;
async function loadOpponent() {
  const t = oppLoading = Date.now(); try { await loadOpponent0(); } finally { if (oppLoading === t) oppLoading = 0; }
}
setInterval(() => { // 保險：對手還是空的（載入失敗或卡住超過 12 秒）就重來
  if (cpu.rig || online() || (oppLoading && Date.now() - oppLoading < 12000)) return;
  if (cpu.rigLoad) cpu.rigLoad.clear(); loadOpponent();
}, 4000);
async function loadOpponent0() {
  const boss = carNow && carNow.m.model, C = castFor(cpu), cm = C ? castBody(C, carAvoid(carNow.m)) : null, c = boss ? (boss === HAYATE_URL ? 6 : +Object.keys(MODELS).find(k => MODELS[k] === boss)) : C ? personOf(cm) : oppChar(settings.opp), m = boss ? null : C ? cm : npcModel(c, [meId()]), km = carKit() ? KIT.kitId(c, foeKit()) : null;
  cpu.cid = c; cpu.mid = km ?? m; if (m === 5) await sportReady();
  try { await putRig(cpu, km ? charURL(km) : boss || charURL(m)); }
  catch (e) { try { await putRig(cpu, playerURL); } catch (e2) { console.error('對手角色載入失敗', e2); } }
}
(async () => {
  try {
  } catch (e) {}
  await null; // 打包版沒有上面的 import，不等一下的話後面的程式還沒準備好、自己的角色第一次一定載入失敗（2027-01-01 抓到）
  await Promise.all([loadMe(), loadOpponent()]); // 自己和對手同時載（以前等自己載完才開始載對手）
  // 進遊戲後在背景先把自己角色的其他衣服下載好（存在手機裡，之後換衣服不用等）；省流量模式就不抓
  setTimeout(async () => {
    if (navigator.connection && navigator.connection.saveData) return;
    const c = meChar(), urls = [...new Set((OUTFITS[c] || [[c]]).map(o => o[0]).filter(v => !KIT.isKit(v) || KIT.kitKind(v) === 1 || v === meId()).map(charURL))].filter(u => /\.vrm$/.test(u));
    for (const u of urls) { try { await fetch(u); } catch (e) {} } // 一個一個抓，不搶正在玩的頻寬
  }, 6000);
})();

const shuttleMesh = makeShuttleMesh(); scene.add(shuttleMesh);
const shuttleTmp = new THREE.Object3D(); // 算羽毛球轉向用
const shuttle = { p: { x: 0, y: 1, z: 3 }, v: { x: 0, y: 0, z: 0 }, held: true, lastHitter: null, tumble: false, netFault: false, serve: false };

const TRAIL = 30, trailPos = new Float32Array(TRAIL * 3), trailHist = [];
const trailGeo = new THREE.BufferGeometry(); trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
trail.frustumCulled = false; scene.add(trail);

// 擊球提示：地上的落點圈＋會縮小的時機圈
const ringMat = c => noOutline(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
const groundMark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 32), ringMat(0xffd84d));
groundMark.rotation.x = -Math.PI / 2; groundMark.renderOrder = 5; scene.add(groundMark);
const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.28, 40), ringMat(0xffffff));
const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.31, 40), ringMat(0xffd84d));
innerRing.renderOrder = outerRing.renderOrder = 6;
scene.add(innerRing, outerRing);

let phase = 'serve', simT = 0, phaseT = 0, server = 0, pending = null, hitStop = 0, shake = 0;
let serverActor = me, receiverActor = cpu; // 發球員、接發球員（單打＝兩人；雙打＝四人中的兩個）
const rightCourt = { 1: me, '-1': cpu };   // 雙打：每隊誰站右區（自己面向網的右邊）
const sideIdx = s => (s === me.side ? 0 : 1);
const scores = [0, 0];

// 球相對於球員：lat＞0＝在右邊（正手），fwd＞0＝在前方（靠網）
function relOf(a, p) { return { lat: (p.x - a.pos.x) * a.side, fwd: (a.pos.z - p.z) * a.side }; }
// 打得到的距離跟高度有關：頭上要站到球下面；腰部手伸出去；低球可以跨步
function reachR(y) { return y >= 2.2 ? 0.95 : y >= 1.0 ? 1.25 : 1.6; }
function reachOf(a, p) {
  const pr = (st(a).press ? 0.82 : 1) * (st(a).swallow ? 1.25 : 1) * (st(a).shinko ? 1.3 : 1); // 壓制：伸拍短；飛燕、神行：搆得遠
  const fast = Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) > 15 && p.y < 2.2; // 接殺：重心壓低、跨一步伸拍，左右搆得比較遠
  const killable = !fast && p.y > 1.55 && p.y < 3.0 && Math.abs(p.z) < 2.3; // 網前比網高：右腳往前跨一步撲，搆得比較遠
  const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z), R = (reachR(p.y) + (fast ? 0.45 : 0) + (killable ? 0.5 : 0) + (!globalThis.__rhythmOld && p.y < 1.0 ? 0.12 : 0)) * pr, r = relOf(a, p);
  return { d, R, ok: d <= R && p.y <= TOP && p.y >= 0.08, ...r };
}
// 揮拍種類：看球在身體哪一邊、多高
// 單打回位：不是一律回中心，看剛打的是什麼球（單位：離網幾公尺）
//  高遠、挑球 → 中間偏後（對手在後場，時間多、要防下一拍的後場球）
//  吊球、殺球 → 中間偏前（對手多半擋網、挑球，要準備上網撲）
//  放網、搓球 → 留在前面封網（對手回高就撲）
// 左右：往球落點那一側偏——對手最容易打直線，站在「對手所有回球角度的中線」上；對手在後場時角度差比較大，偏多一點
const BASE_DEPTH = { net: 2.0, spin: 2.0, cross: 2.1, kill: 2.0, push: 2.6, stick: 2.6, sserve: 2.6, smash: 2.7, jumpsmash: 2.6, slicesmash: 2.7,
  block: 2.8, slowdrop: 2.9, slicedrop: 2.9, fastdrop: 3.0, drive: 3.1, aclear: 3.4, clear: 3.6, lserve: 3.6, fserve: 3.6, lift: 3.8 };
// 整局比賽的骨架（2026-12-31，「Larosh Khan vs Murad Ali」全國錦標賽，Muteeb S. Dar 拍攝、ShuttleSense 剪輯，CC BY；223 拍的中位數）：
//   打完高遠回到離網 3.9 m、推球 3.2、平抽 3.9、擋網 3.3（以前站太前面）；網前球打完留在球那一側（離中線約 0.9 m），不會馬上跑回正中間
const BASE_MATCH = { clear: 3.9, aclear: 3.7, push: 3.1, drive: 3.6, block: 3.1, net: 2.2, spin: 2.2, cross: 2.2 }, STAYK = new Set(['net', 'spin']);
function singlesBase(a, key, land) {
  if (!O18() && BASE_MATCH[key]) return { x: STAYK.has(key) ? clamp(land.x * 0.5, -0.8, 0.8) : clamp(land.x * (Math.abs(land.z) > 4.5 ? 0.24 : 0.18), -0.6, 0.6), z: a.side * BASE_MATCH[key] };
  const k = Math.abs(land.z) > 4.5 ? 0.24 : 0.18;
  return { x: clamp(land.x * k, -0.6, 0.6), z: a.side * (BASE_DEPTH[key] ?? 3.3) };
}
function strokeOf(a, p) {
  let { lat } = relOf(a, p);
  if (!v87() && p.y < 1.7 && Math.abs(p.z) < 2.8 && a.plan && a.stand && Math.abs(a.stand.lat || 0) < 0.8 && Math.abs(lat) < 0.45 && Math.abs(a.plan.z) < 2.8 && lat * a.stand.lat < 0) lat = a.stand.lat; // 網前：人還沒跑到位就滑，也照原本打算的正手／反手打，不臨時換手
  // 雙打後場：左後場也盡量繞頭頂用正手殺（力量大、看得清楚、殺完馬上往前），真的太偏才用反手
  if (p.y >= 2.2) return lat >= -0.15 ? 'over' : lat >= (dbl() ? -0.95 : -0.6) ? 'rth' : 'bover';
  if (p.y < 1.7 && Math.abs(p.z) < 2.8) return lat >= 0 ? 'net' : 'bnet'; // 網前
  if (p.y >= 1.0) return lat >= 0 ? 'side' : 'bside';
  return lat >= 0 ? 'under' : 'bunder';
}
// 要站哪裡：球在右邊用正手、在左邊用反手（選比較近的）；頭上的球盡量用正手或頭頂
const NEEDT = globalThis.__nt || 0.4; // 繞頭：起步加舉拍要的時間
const O23 = () => !!(globalThis.__rhythmOld || globalThis.__v14822); // 測試用：1.48.23 之前
// 接發球（2026-12-31 使用者：接發小球用正手接很彆扭）：人站在左邊或右邊的發球區，不是站在正中間，所以要看球在「身體」的哪一邊，不是場地的哪一半。右邊發球區接中線的球＝球在身體左邊＝反手；正對身體也用反手
const recvLat = (a, c) => (!O23() && shuttle.serve && !shuttle.held && a === receiverActor && a.base ? (c.x - a.base.x) * a.side : null);
window.__diveNow = a => { a.lungeAt = a.lungeAt || { lat: 1, fwd: 0.6 }; a.swingKind = 'dive'; a.swingT = simT; startDive(a); const D = a.dive; a.pos = { x: clamp(D.from.x + D.dir.x * D.len, -3.4, 3.4), z: D.from.z + D.dir.z * D.len }; a.vel = { x: 0, z: 0 }; a.lunge = true; a.fw = null; a.recoverUntil = a.pendingRecover = simT + DIVE_LEN; }; // 測試用：馬上魚躍
window.__phase = v => { phase = v; }; // 測試用
window.__brkTest = () => { pendingBreak = { title: '', sub: '', sec: 6, rec: 0 }; phase = 'point'; phaseT = simT + 0.3; walkAt = 0; }; // 測試用：馬上休息
window.__walkTest = (x, z, w, even, cut) => { window.__setServe(w, even); phase = 'point'; me.pos = { x, z }; me.base = { x, z }; me.vel = { x: 0, z: 0 }; me.walk = null; walkAt = simT + 0.7; phaseT = simT + 3.2; if (cut) __cutT = simT + cut; };
let __cutT = 0; // 測試用：站在 (x,z)，0.7 秒後走去發球／接發位置
window.__standFor = (a, c) => standFor(a, c); window.__setServe = (w, even) => { const m = w === 'me'; scores[0] = scores[1] = even ? 0 : 1; server = m ? 0 : 1; serverActor = m ? me : cpu; setupServe(); }; // 測試用
function standFor(a, c) {
  const rl = recvLat(a, c);
  if (c.y > 1.55 && c.y < 2.95 && Math.abs(c.z) < 2.3 && c.kind === 'mid') { // 撲球：往球的方向衝一步、拍子伸出去搆得到就好（不用跑到球下面）
    const dx = a.pos.x - c.x, dz = a.pos.z - c.z, d = Math.hypot(dx, dz) || 1, keep = Math.min(d, 0.95);
    const latNow = (c.x - a.pos.x) * a.side, lat = rl !== null ? (rl < 0.2 ? -0.35 : 0.3) : latNow < -0.6 ? -0.35 : 0.3; // 球在正前方或右邊：讓球在拿拍手那側（正手撲）；明顯在左邊才反手
    if (!O18()) { // 從側面衝過去時，以前會停在離球 1 公尺的旁邊（手伸到底也差 40 公分）：左右、前後都要停在手伸得到的範圍；球越高要站越近
      const hi = clamp((c.y - 2.0) / 0.5, 0, 1), L = clamp(-dx / d * keep * 0.85 * a.side + lat * 0.9, -(0.7 - 0.3 * hi), 0.7 - 0.25 * hi), Fz = clamp(dz / d * keep * a.side, 0.1, 0.95 - 0.5 * hi);
      return { x: c.x - L * a.side, z: c.z + Fz * a.side, lat: Math.abs(L) > 0.15 && L * lat < 0 ? L : lat };
    }
    return { x: c.x + dx / d * keep * 0.85 - lat * a.side * 0.9, z: c.z + dz / d * keep, lat };
  }
  const s = a.side, over = c.y >= 2.2, low = !over && (c.y < 1.0 || (c.y < 1.7 && Math.abs(c.z) < 2.8));
  const far = low && !globalThis.__rhythmOld; // 低球：停在「手伸直剛好打到」的地方，不要跑過頭（跑太近手會凹）
  const fwd = over ? 0.2 : far ? (c.y < 1.0 ? 1.06 : 0.95) : low ? 0.85 : 0.3;
  const mk = lat => ({ x: clamp(c.x - lat * s, -3.6, 3.6), z: clamp(c.z + fwd * s, -7.6, 7.6), lat });
  // 球離身體要有「手臂＋拍子」的距離（原本平抽站 0.55 m，手直接碰到球、拍頭沒地方伸）
  const F = mk(over ? 0.3 : far ? 0.6 : low ? 0.55 : 1.0), B = { x: clamp(c.x + (low ? 0.55 : 0.95) * s, -3.6, 3.6), z: clamp(c.z + (low ? 0.85 : fwd) * s, -7.6, 7.6), lat: low ? -0.55 : -0.95 };
  const dF = Math.hypot(F.x - a.pos.x, F.z - a.pos.z), dB = Math.hypot(B.x - a.pos.x, B.z - a.pos.z);
  // 來得及嗎：起動 0.2 秒＋平均約 3 m/s
  const tAvail = c.t !== undefined ? c.t - simT : 9, can = d => 0.2 + d / 3.0 <= tAvail;
  if (over) {
    if (!globalThis.__rhythmOld && !globalThis.__v14815 && !dbl() && c.x * s < -0.9 && Math.abs(c.z) > 3.4) { // 左後角（2026-12-31 使用者：都沒看到他轉身用反手打）：影片裡繞過去用正手，從起步到打到約 1.3 秒。來得及才繞，來不及就轉身反手
      const D = p => Math.hypot(p.x - a.pos.x, p.z - a.pos.z), R1 = mk(-0.35), Bk = mk(-0.72), ok = p => NEEDT + D(p) / (globalThis.__nv || 3.0) <= tAvail;
      if (ok(F)) return F; if (ok(R1)) return R1; return Bk;
    }
    if (!globalThis.__rhythmOld && !globalThis.__noFlow) { // 有時間就一定用正手：先看跑不跑得到，不比哪邊近（2026-12-30 使用者：時間很多還在原地等、用反手）
      const ok = p => 0.2 + Math.hypot(p.x - a.pos.x, p.z - a.pos.z) / 3.6 <= tAvail, R1 = mk(-0.35);
      if (ok(F)) return F; if (ok(R1)) return R1;
    }
    const R = mk(-0.35), dR = Math.hypot(R.x - a.pos.x, R.z - a.pos.z), Bo = mk(globalThis.__v14812 ? -0.85 : -0.72);
    if (dF <= dB + 0.6 && can(dF)) return F;      // 跑得到：正手
    if (dR <= dB + (dbl() ? 1.6 : 0.6) && can(dR)) return R; // 偏左一點：頭頂（雙打幾乎一律繞頭頂用正手）
    return Bo;                                    // 來不及繞過去：反手頭頂（背對網）
  }
  if (!globalThis.__rhythmOld && !globalThis.__noFlow && low && Math.abs(c.z) > 3.4 && tAvail > 0.75 && 0.2 + dF / 3.6 <= tAvail) return F; // 後場低球、時間夠：繞過去用正手
  if (!v87() && low && Math.abs(c.z) < 2.8) { // 網前：看球在場地哪一邊。左半邊用反手、右半邊用正手（2026-12-30 使用者：左後場打完往前接左前場，應該是反手）
    if (rl !== null) return rl < 0.2 ? B : F;
    const cx = c.x * s; if (cx < -0.3 && (can(dB) || dB <= dF + 0.7)) return B; if (cx > 0.3 && (can(dF) || dF <= dB + 0.7)) return F;
  }
  if (can(dF) && dF <= dB + 0.4) return F;
  return can(dB) || dB < dF ? B : F;
}

const O490 = () => !!globalThis.__v1490; // 測試用：1.49.1 之前
// 下一球每個人站哪裡（不改任何狀態，只算位置；單打順便決定誰接發）
function serveSpots() {
  const s = serverActor, ss = s.side;
  if (!dbl()) {
    const r = other(s), k = scores[server] % 2 === 0 ? 1 : -1;
    return { r, spots: [[s, { x: k * ss * 1.0, z: ss * (O490() ? 2.5 : 2.6) }], [r, { x: k * r.side * 1.0, z: r.side * 3.0 }]] };
  }
  // 發球員一定站在跟分數單雙對應的區：雙數＝右區
  const even = scores[sideIdx(ss)] % 2 === 0, rs = -ss, rc = { ...rightCourt, [ss]: even ? s : mateOf(s) };
  const r = even ? rc[rs] : mateOf(rc[rs]), cx = a => (rc[a.side] === a ? 1 : -1) * a.side; // 右區的 x 方向
  return { r, rc, spots: [[s, { x: cx(s) * 0.9, z: ss * (O490() ? 2.3 : 2.55) }],   // 發球員：靠前發球線（以前站 2.3，腳尖會踩過線；2027-01-01 使用者回報）
    [mateOf(s), { x: cx(mateOf(s)) * 0.6, z: ss * 4.0 }],         // 發球員的隊友：站後面
    [r, { x: cx(r) * 0.9, z: rs * (O490() ? 2.5 : 2.72) }],                         // 接發球員：對角、靠前
    [mateOf(r), { x: cx(mateOf(r)) * 1.0, z: rs * 3.8 }]] };
}
// 得分後自己走到下一球的位置（以前是 1.5 秒後直接換位置，看起來像瞬間移動；2026-12-30 使用者回報）
let walkAt = 0, nextServe = null;
const O24 = () => !!(globalThis.__rhythmOld || globalThis.__v14822 || globalThis.__v14823); // 測試用：1.48.24 之前
const O25 = () => O24() || !!globalThis.__v14824; // 測試用：1.48.25 之前
const recvSt = (a, p) => !O25() && p.x * a.side < 0 ? 'Q' : 'R'; // 接發球：站右邊、左邊那區的站法不一樣
function startWalk(a, p) {
  if (!O25() && a.jumpH > 0 && a.jumpT - (a.jumpRise || 0.275) > simT) a.jumpH = 0; /* 球已經死了：排好但還沒起跳的跳躍取消，不要走路走到一半跳起來 */ a.walkW = null; a.base = { ...p }; a.plan = null; a.stand = null; a.fw = null; a.vel = { x: 0, z: 0 }; a.walkCut = simT; a.walk = planWalk(a, p, simT, a.walkSt, online() ? Math.max(0.8, phaseT - simT - 0.05) : 3.2); if (a.walk && !online()) phaseT = Math.max(phaseT, simT + a.walk.T + 0.1); }
const pickServe = s => (s.human && !settings.demo ? 'sserve' : Math.random() < 0.55 ? 'sserve' : 'lserve');
function walkToServe() {
  walkAt = 0; if (lesson || pendingBreak || globalThis.__rhythmOld) return;
  let need = 0; const S = serveSpots(); if (!O24()) nextServe = { a: serverActor, k: pickServe(serverActor) };
  for (const [a, p] of S.spots) {
    a.base = { ...p }; a.walking = true; a.walkSt = a === serverActor ? (nextServe && nextServe.k === 'lserve' ? 'F' : 'B') : a === S.r ? recvSt(a, p) : null;
    if (a.pendingRecover) { need = Math.max(need, a.pendingRecover - simT + 0.3 + Math.hypot(p.x - a.pos.x, p.z - a.pos.z) * 0.3); continue; } // 魚躍還趴著：起來後會自己走去 base
    if (!O24()) { let w0 = simT; if (a.swingT > simT + 0.6) a.swingT = simT - 9; else if (a.swingT > simT - 0.35) w0 = a.swingT + 0.35; /* 球已經死了：還沒拉拍的不要揮；拍子已經拉起來的，揮完再走 */ if (!O29() && !online() && a.react) w0 = Math.max(w0, a.react.t0 + (REACT_T[a.react.k] || 0)); /* 有反應：做完再走 */ const W = planWalk(a, p, w0, a.walkSt, online() ? Math.max(0.8, phaseT - w0 - 0.05) : 3.2); if (W) need = Math.max(need, w0 - simT + W.T + 0.1); if (w0 > simT) { a.base = { ...a.pos }; a.walkW = { p, t: w0 }; } else startWalk(a, p); continue; }
    const room = Math.max(0.6, phaseT - simT - 0.1), t1 = planRecover(a, p, 0, false); if (!t1) { a.fw = null; continue; }
    a.fw = planRecover(a, p, simT, false, undefined, clamp(room / t1.end, 0.85, 1.5)); need = Math.max(need, a.fw.end - simT);
  }
  if (!online()) phaseT = Math.max(phaseT, simT + Math.min(need, O24() ? 2.2 : 4.2) + 0.1); // 走得比較遠：多等一下（連線不等，兩邊時間要一樣）
}
function setupServe() {
  phase = 'serve'; rallyHits = 0; walkAt = 0; for (const a of actors) a.react = null;
  const S0 = serveSpots(); receiverActor = S0.r; if (S0.rc) Object.assign(rightCourt, S0.rc);
  for (const [a, p] of S0.spots) {
    a.walkW = null; if (a.walk && simT < a.walk.t1 && Math.hypot(a.walk.to.x - p.x, a.walk.to.z - p.z) < 0.05) { a.walking = false; a.pendingRecover = 0; continue; } // 連線不能多等：還沒走到就繼續走完，不要拉過去
    const dx = a.pos.x - p.x, dz = a.pos.z - p.z, d = Math.hypot(dx, dz);
    if (a.walking && d > 0.05 && d < 2.5) a.posOff = { x: dx, z: dz, t: performance.now() }; // 還差一點沒走到：畫面上滑完最後一小段
    a.walking = false; a.pendingRecover = 0; a.pos = { ...p };
  }
  const s = serverActor;
  for (const a of actors) { a.base = a.walk && simT < a.walk.t1 ? { ...a.walk.to } : { ...a.pos }; a.plan = null; a.letGo = false; a.vel = { x: 0, z: 0 }; a.stand = null; a.fw = null; a.sv = null; if (a.walk && simT >= a.walk.t1 && Math.hypot(a.walk.to.x - a.pos.x, a.walk.to.z - a.pos.z) > 0.05) a.walk = null; }
  s.serveType = nextServe && nextServe.a === s ? nextServe.k : pickServe(s); nextServe = null;
  Object.assign(shuttle, { held: true, lastHitter: null, tumble: false, netFault: false, serve: false, bounces: 0, restT: 0, spin: 0 });
  trailHist.length = 0;
  phaseT = simT + 1.2;
  $('#banner').textContent = '';
  if (!lesson && (!settings.demo || online()) && scores[0] + scores[1] === 0) $('#ailabel').textContent = online() ? `對手：${foeName()}` : persLabel();
  updateScore();
  setHint();
}

function holdShuttle() {
  const s = serverActor;
  shuttle.p = globalThis.__rhythmOld ? { x: s.pos.x + 0.3 * s.side, y: 1.0, z: s.pos.z - 0.25 * s.side } : { x: s.pos.x + 0.12 * s.side, y: 1.0, z: s.pos.z - 0.6 * s.side }; // 球拿在身體前面、拍子的前方（以前太靠近身體，拍子打不到）
  if (!svOld()) { const c = svAt(svKind(s)); shuttle.p = { x: s.pos.x + c.x * s.side, y: c.y, z: s.pos.z - c.z * s.side }; }
  if (!svOld() && svKind(s) === 'serveF') shuttle.p.y += 4.9 * (SV_F ** 2 - (s.sv ? Math.max(0, SV_F - (s.sv.t - simT)) ** 2 : 0)); // 正手發球：球先拿高，開始揮拍才放手讓它掉下來
  shuttle.v = { x: 0, y: 0, z: 0 };
}

// ---------- 雙打 ----------
// 誰接：發球一定是接發球員；其他球兩人都算一次，看誰「到得了、離得近」，差不多時讓玩家打（你是來打球的）
function pickReceiver(hitter, pts, serve, key) {
  const team = oppsOf(hitter);
  if (team.length === 1) return team[0];
  if (serve) return receiverActor;
  let best = null, bestC = Infinity;
  for (const b of team) {
    const pl = predictContact(pts, b.side, simT, b.pos, reactK(b), { killFrom: killFrom(b) });
    const st = standFor(b, pl), d = Math.hypot(st.x - b.pos.x, st.z - b.pos.z);
    let c = d - Math.max(0, pl.t - simT) * 3.2 - (b === me && !settings.demo && !online() ? 0.35 : 0) + (b === me && globalThis.__dbBias ? globalThis.__dbBias : 0); // __dbBias：測試用，正數＝隊友多接
    if (mixedNow() && gOf(team[0]) !== gOf(team[1])) { const z = Math.abs(pl.z), f = gOf(b) === 'f'; c += (f ? 1 : -1) * (z < 2.6 ? -0.4 : z > 3.8 ? 0.4 : 0); } // 混雙：女生接前場、男生接後場
    if (broken(b)) { const p = key && GDK.has(key) && pts.find(p => p.z * b.side >= Math.abs(b.pos.z) - 0.3); c += p && Math.abs(p.x - b.pos.x) < 1.05 ? -3 : 2.6; } // 破防的人：直接殺他身上只能自己接（會被殺穿），其他球能讓隊友接就讓隊友接
    if (c < bestC) { bestC = c; best = b; }
  }
  return best;
}
// ---- 防守值（guard.js）：雙打裡只要是電腦都有（對手兩個＋你的隊友）；你自己沒有 ----
const gdOn = () => dbl() && !online() && !lesson && !globalThis.__noGuard, gdHas = a => gdOn() && a !== me, broken = a => gdHas(a) && (a.brkT || 0) > simT, gdAll = () => actors.filter(a => a !== me);
const gdLv = a => (a.side === me.side ? settings.mateLv : a === cpu2 ? settings.opp2Lv : settings.oppLv), GDK = new Set(['smash', 'jumpsmash', 'stick', 'slicesmash', 'kill']);
const gdStam = a => (stamOn() ? clamp((a.stam ?? 100) / stamCap(a), 0, 1) : 0.5); // 體力關掉的比賽：照體力一半的速度回（跟以前一樣）
const gdReset = v => { for (const a of actors) { a.gd = v === undefined ? 1 : Math.min(1, (broken(a) ? 0.3 : a.gd ?? 1) + GD.pointOf(gdStam(a))); a.gdLag = a.gd; a.brkT = 0; } };
function gdTick() { if (!gdOn() || phase !== 'rally') return; for (const a of gdAll()) { if (a.brkT) { if (simT >= a.brkT) { a.brkT = 0; a.gd = a.gdLag = GD.backOf(gdStam(a)); } } else a.gd = Math.min(1, (a.gd ?? 1) + GD.regenOf(gdStam(a)) * DT); } }
function gdCover() { // 有人破防：他留在原地喘，隊友往他那邊靠、一個人顧全場（另一邊就空出來）
  for (const b of gdAll()) { if (!broken(b)) continue; const m = mateOf(b); b.base = { x: clamp(b.pos.x, -2.2, 2.2), z: b.side * clamp(Math.abs(b.pos.z), 2.8, 4.6) };
    if (!m || m.plan || broken(m)) continue; m.base = { x: b.base.x * 0.45, z: m.side * 3.4 }; m.letGo = false; m.fw = planRecover(m, m.base, simT + 0.12, false); if (m.fw) m.fw.recover = false; }
}
// 電腦接到重球：回傳 ''＝照常接、'weak'＝被震成半場高球、'through'＝殺穿
function gdSmash(a) {
  const h = shuttle.lastHitter; if (!h || !gdHas(a) || h.side === a.side || !GDK.has(h.lastKey)) return '';
  const kmh = Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) * 3.6; if (window.__gdV) __gdV.push([h.lastKey, kmh, h === me ? 'me' : h === mate ? 'mate' : 'opp', gdLv(a)]); // 測試用
  const d = GD.dmgOf(kmh, h === me); if (!d) return ''; // 飛到面前已經太慢的球不算
  if (broken(a)) { gdLog(a.side === me.side ? 'mfollow' : 'follow'); return Math.random() < 0.85 ? 'through' : 'weak'; }
  a.gdLag = a.gd ?? 1; a.gdLagT = simT; a.gd = (a.gd ?? 1) - d / GD.hpOf(gdLv(a)); a.gdHit = Math.round(d); if (stamOn()) stamAdd(a, -d * GD.TIRE); gdLog(a.side === me.side ? 'mhit' : 'hit');
  if (a.gd > 0) return '';
  a.gd = 0; a.brkT = simT + GD.BRK; gdLog(a.side === me.side ? 'mbrk' : 'brk'); if (a.side === me.side) popup('隊友破防！', '他慢下來了，你多顧一點、先挑高球拖時間', '#ff8a7a'); else popup('破防！', '再殺他就會殺穿，或打隊友補不到的空檔', '#ffb13d'); shake = Math.max(shake, 0.3); if (actx) { noiseHit(0.09, 900, 1, 1.1); thump(90, 0.2, 0.8); }
  for (let i = 0; i < 26; i++) emit(a.pos.x + rand(-0.3, 0.3), rand(0.6, 1.7), a.pos.z + rand(-0.3, 0.3), rand(-2.4, 2.4), rand(0.5, 2.6), rand(-1.6, 1.6), 0.55, i % 2 ? 0xffb13d : 0xbfe6ff);
  ringFx(a.pos.x, 0.03, a.pos.z, 0xffb13d, 1.5, 0.6); crowdCheer = Math.max(crowdCheer, 0.7);
  return 'weak'; // 破防那一球先震成半場高球：隊友得過來補，再殺他才是殺穿
}
const gdLog = k => { if (window.__gdL) __gdL[k] = (__gdL[k] || 0) + 1; }; // 測試用
let gdBars = null;
function gdDraw() { // 頭上的盾牌條；破防的人身體晃
  const on = gdOn() && phase !== 'over' && homeEl.classList.contains('hidden'); if (!on && !gdBars) return; gdBars ||= [0, 1, 2].map(() => GD.makeBar(scene));
  [cpu, cpu2, mate].forEach((a, i) => { const B = gdBars[i], R = a && a.rig && a.rig.root; B.s.visible = !!(on && R && R.parent && R.visible); if (!B.s.visible) { B.n.visible = false; return; } const d = camera.position.distanceTo(R.position), k = clamp(d * 0.068, 0.5, 1.4), br = broken(a);
    if (a.gdLag > a.gd && simT - (a.gdLagT || 0) > 0.35) a.gdLag = Math.max(a.gd, a.gdLag - 0.012); B.s.position.set(R.position.x, R.position.y + 1.95 + 0.12 * k, R.position.z); B.s.scale.set(1.15 * k, 0.29 * k, 1);
    B.draw(a.gd ?? 1, br ? (a.brkT - simT) / GD.BRK : 0, a.gdLag ?? 1, GD.hpOf(gdLv(a)));
    { const u = simT - (a.gdLagT ?? -9), on2 = u >= 0 && u < 0.9 && a.gdHit > 0; B.n.visible = on2; if (on2) { B.num(a.gdHit); B.n.material.opacity = clamp((0.9 - u) / 0.3, 0, 1); B.n.scale.set(1.1 * k, 0.55 * k, 1); B.n.position.set(B.s.position.x, B.s.position.y + (0.3 + 0.25 * Math.min(1, u * 3)) * k, B.s.position.z); } }
    if (br && !a.plan) { const T = simT * 7; R.rotation.z += 0.05 * Math.sin(T); R.rotation.x += 0.07 * -a.side; } });
}
// 站位：自己隊打進攻球（殺、吊、放網、平抽、推）→ 前後站；打高球（高遠、挑）→ 左右站。接球的人去接，另一個補位
const ATTACK_SHOTS = new Set(['smash', 'jumpsmash', 'slicesmash', 'stick', 'kill', 'fastdrop', 'slowdrop', 'slicedrop', 'drive', 'push', 'net', 'spin', 'cross', 'block', 'sserve', 'fserve']);
function doublesPositions(hitter, key, receiver) {
  const FZ = O28() ? 1.9 : 2.4, slow = m => (!O28() && Math.abs(m.base.z) - Math.abs(m.pos.z) > 0.8 ? 1.35 : 1); // 前面的人站離網約 2.4 m（影片 2.8～3.4，留一點給撲球）；前面的人往後退慢一點（影片每秒 1.2～2 m）
  const s = hitter.side, m = mateOf(hitter);
  if (m) {
    if (ATTACK_SHOTS.has(key)) { // 前後站：打的人在後場就留後面，隊友上網；打的人在前面就封網，隊友補後場
      const back = mixedNow() && gOf(hitter) !== gOf(m) ? gOf(hitter) === 'm' : Math.abs(hitter.pos.z) >= 2.8; // 混雙：女前男後，誰打的都一樣
      hitter.base = { x: clamp(hitter.pos.x * 0.4, -1.2, 1.2), z: s * (back ? 4.2 : FZ) };
      m.base = { x: clamp(-hitter.pos.x * 0.3, -1, 1), z: s * (back ? FZ : 4.2) };
    } else { // 左右站：各守一半
      const hs = Math.sign(hitter.pos.x || 1);
      hitter.base = { x: hs * 1.3, z: s * 3.4 }; m.base = { x: -hs * 1.3, z: s * 3.4 };
    }
    if (!m.plan) { m.letGo = false; m.fw = planRecover(m, m.base, simT + 0.1, false, undefined, slow(m)); if (m.fw) m.fw.recover = false; }
    if (!(lesson && hitter === cpu)) hitter.fw = planRecover(hitter, hitter.base, simT + (key === 'jumpsmash' ? 0.4 : 0.1), hitter.lunge);
  }
  // 接球方：沒接的那個人補位（接的人在後場 → 補前面；在前面 → 補後場；中場 → 補另一邊）
  const rm = mateOf(receiver);
  if (rm && receiver.plan) {
    const pz = Math.abs(receiver.plan.z), rs = receiver.side;
    rm.base = pz > 3.6 ? { x: clamp(-receiver.plan.x * 0.3, -1, 1), z: rs * (O28() ? 2.0 : FZ) }
      : pz < 2.2 ? { x: 0, z: rs * 4.2 } : { x: -Math.sign(receiver.plan.x || 1) * 1.3, z: rs * 3.3 };
    rm.plan = null; rm.letGo = true;
    rm.fw = planRecover(rm, rm.base, simT + reactOf(rm), false); if (rm.fw) rm.fw.recover = false;
  }
  gdCover();
}
// 電腦看對手：單打＝那一個人；雙打＝兩人位置綜合（平均位置、誰在前誰在後）
function oppView(a) {
  const os = oppsOf(a);
  if (os.length === 1) return os[0];
  const [p, q] = os;
  return { pos: { x: (p.pos.x + q.pos.x) / 2, z: (p.pos.z + q.pos.z) / 2 }, vel: { x: Math.max(Math.abs(p.vel.x), Math.abs(q.vel.x)), z: Math.max(Math.abs(p.vel.z), Math.abs(q.vel.z)) }, recoverUntil: Math.max(p.recoverUntil || 0, q.recoverUntil || 0), side: p.side };
}
const halfW = () => (dbl() ? 3.05 : COURT.halfW);          // 雙打邊線比較寬
const serveLong = () => (dbl() ? COURT.halfL - 0.76 : COURT.halfL); // 雙打發球不能超過雙打後發球線

// 界內：單打邊線、底線；發球還要過前發球線、落在對角的發球區（serveX＝發球的人站的 x；中線壓線算界內）
// 球頭（軟木）底部半徑約 1.4 cm：只要碰到線就算界內（壓線＝好球）
const BASE_R = 0.014;
function inBounds(x, z, side, serve, serveX) {
  if (!(Math.abs(x) - BASE_R <= halfW() && Math.abs(z) - BASE_R <= COURT.halfL && z * side > 0)) return false;
  if (!serve) return true;
  return Math.abs(z) + BASE_R >= COURT.shortLine && Math.abs(z) - BASE_R <= serveLong() && (serveX === undefined || x * Math.sign(serveX || 1) - BASE_R <= 0.02);
}
// 離最近的界線多遠（鷹眼用）：正＝在界內那一側、負＝界外；單位公尺（球頭邊緣到界線）
function lineCall(x, z, serve, serveX, isIn) {
  const ax = Math.abs(x), az = Math.abs(z), c = [];
  c.push({ m: halfW() - (ax - BASE_R), axis: 'x', v: Math.sign(x || 1) * halfW(), name: '邊線' });
  c.push({ m: COURT.halfL - (az - BASE_R), axis: 'z', v: Math.sign(z || 1) * COURT.halfL, name: '底線' });
  if (serve) {
    c.push({ m: (az + BASE_R) - COURT.shortLine, axis: 'z', v: Math.sign(z || 1) * COURT.shortLine, name: '前發球線' });
    if (dbl()) c.push({ m: serveLong() - (az - BASE_R), axis: 'z', v: Math.sign(z || 1) * serveLong(), name: '後發球線' });
    if (serveX !== undefined) c.push({ m: 0.02 - (x * Math.sign(serveX || 1) - BASE_R), axis: 'x', v: 0, name: '中線' });
  }
  const use = isIn ? c : c.filter(q => q.m < 0); // 出界：只看「真的出去的那條線」（不是剛好離另一條線很近）
  return (use.length ? use : c).reduce((a, b) => (Math.abs(b.m) < Math.abs(a.m) ? b : a));
}

// 回位步子的快慢：打很高的球有時間（走回去），網前、吊球、平抽要馬上回
const RECOVER_PACE = { clear: 1.4, lift: 1.4, lserve: 1.4, aclear: 1.1, net: 0.85, spin: 0.85, cross: 0.85, slowdrop: 0.85, fastdrop: 0.85, slicedrop: 0.85, block: 0.85, push: 0.85, drive: 0.8, stick: 0.85, kill: 0.85 };
// 後場頭頂球（高遠、吊、殺）：小跳＋剪刀腳（影片：後場兩點高遠球每一拍都有起跳）
const rearScissor = p => (p.y >= 2.3 && Math.abs(p.z) > 4.6 ? 0.2 : 0);
const SMLEN = { smash: [2.8, 6.1, 0.09, 0.28], slicesmash: [2.6, 5.7, 0.09, 0.28], jumpsmash: [2.6, 6.0, 0.14, 0.3] }; // 最近、最遠（離網公尺）、滑多短算最短、再滑多長算滿（螢幕高的比例；跳殺是從拉到最低點開始算）
// 高遠、挑球（2027-01-01 使用者：滑的快慢決定速度，長短決定距離）：[最近, 最遠]（離網公尺）；滑快＝又平又快、滑慢＝又高又慢，距離不受快慢影響
const HILEN = { clear: [4.9, 6.35], lift: [4.8, 6.3] }, O34 = () => O33() || !!globalThis.__v14834; // 測試用：1.48.35 之前
// 借力（2027-01-01 使用者：對手殺過來的球比較快，回球應該比較輕鬆）：球離開拍子的速度＝揮拍的力＋來球彈回去的力。來球每秒 9 公尺以下（高遠、挑球、吊球掉下來最多約 7）沒有，殺球、平抽飛到面前約 12～25，越快借得越多
const O33 = () => !!(globalThis.__rhythmOld || globalThis.__v14833); // 測試用：1.48.34 之前
const borrowOf = (a, vin) => (O33() || !shuttle.lastHitter || shuttle.lastHitter.side === a.side ? 0 : clamp((vin - 9) / 13, 0, 1));
const DROP_KEYS = new Set(['fastdrop', 'slowdrop', 'slicedrop']), NET3 = new Set(['net', 'spin', 'cross']);
// 對手看出吊球要多久（2027-01-02 使用者：吊球任務怎麼吊都得不了分；要照真人「看到球、進到眼睛」的時間，不要憑機率）
// 起步時間＝① 看出球路不一樣的時間 ＋ ② 眼睛看到到身體動 ＋ ③ 準備錯邊、墊步白費的時間。全部用算的，沒有擲骰子
//   ② 羽球選手平均 0.235 秒、一般人 0.260 秒（Hülsdünker 2016）；以前 8 級是 0.155 秒，比真人快
//   ③ 有墊步比沒墊步早 0.104 秒到（模擬網球接球：764 對 868 毫秒）；預判錯就少掉這一段。看你最近的頭頂球吊了幾成：越常吊他越有準備（這個比例的算法是自己訂的）
const LOW_Y = 0.7; // 接吊球時球低於這個高度（公尺）就開始勉強（自己訂的；網子 1.55）
const SEE_T = lv => 0.26 - 0.0031 * clamp(lv - 1, 0, 9), STEP_T = 0.104, SEE_DEG = 2; // SEE_DEG：兩種球路在他眼裡差幾度才分得出來（自己訂的）
const dropShare = a => { let n = 0.6, w = 2; (a.ohLog || []).slice().reverse().forEach((k, i) => { const u = 0.75 ** i; w += u; if (DROP_KEYS.has(k)) n += u; }); return n / w; }; // 他心裡覺得你會吊的比例；沒看過你打＝三成
function seeApart(opp, pts, p0, tx) { // ①：從對手眼睛看，這一球跟「同一個動作打出來的殺球」差到 SEE_DEG 度是第幾秒
  const e = { x: opp.pos.x, y: 1.55, z: opp.pos.z }, q = planShot({ ...p0 }, tx, opp.side * 4.2, SHOTS.smash, 0.5).sim.pts, c = Math.cos(SEE_DEG * Math.PI / 180);
  for (let i = 1; i < pts.length && i < q.length; i++) { const a = [pts[i].x - e.x, pts[i].y - e.y, pts[i].z - e.z], b = [q[i].x - e.x, q[i].y - e.y, q[i].z - e.z]; if ((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)) < c) return pts[i].t; }
  return 0.1;
}
function readDrop(a, opp, key, sim) { // 比原本的反應時間多幾秒（原本的能力、絕招加減照算）
  opp.readT = 0; if (window.__dd !== undefined) return window.__dd;
  if (a !== me || (settings.demo && !window.__readSim) || online() || lesson || SHOTS[key].serve || sim.pts[0].y < 2.0) return 0;
  const share = dropShare(a); a.ohLog = [...(a.ohLog || []), key].slice(-5); if (!DROP_KEYS.has(key)) return 0;
  const lv = opp === cpu2 && dbl() ? settings.opp2Lv : settings.oppLv, s = seeApart(opp, sim.pts, sim.pts[0], sim.land.x), t = s + SEE_T(lv) + STEP_T * (1 - share); opp.readT = t; opp.readS = [s, share]; return Math.max(0, t - dOf(opp).react);
}
// 小球的擊球高度（2027-01-02 使用者：低球回貼網不是沒有，是看運氣；高度也會影響小球品質）：腰以下越低，過網平均冒得越高；每次 0～2 倍看運氣，所以很低也偶爾會貼網。你和電腦都一樣，新手課不算
const NETLOW = { perfect: 0.12, good: 0.26, poor: 0.4 }, netLowK = y => clamp((1.15 - y) / 0.85, 0, 1); // 1.15 m 以上不影響、0.3 m 以下最多（自己訂的）
const lowNet = (y, q) => (lesson || globalThis.__v1550 ? 0 : NETLOW[q || 'good'] * netLowK(y) * 2 * Math.random());
const lateNet = (late, lv) => (globalThis.__v1550 ? 0 : (1 - late) * (0.3 + 0.04 * lv)); // 電腦勉強接吊球時，還敢放網的機會：越低、越趕越小；強的比較敢
function hit(a, key, o) {
  if (st(a).jinrai && !SHOTS[key].serve && !SMASHES.has(key) && key !== 'kill') key = 'drive'; // 迅雷：救起來直接平抽
  const cnt = st(a).counter, kag = st(a).kagami2;
  { const s = st(a); if (s.counter || (s.hawkeye && SMASHES.has(key)) || (s.kagami2 && (NET3.has(key) || DROP_KEYS.has(key)))) o = { ...o, quality: 'perfect' }; } // 反雷、鷹眼、鏡花：必定完美
  const spec = SHOTS[key], vin = Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z), bor = spec.serve ? 0 : borrowOf(a, vin); // 借來球多少力（0～1）
  const inTumble = !!shuttle.tumble; // 來球在翻滾（對手放網）：撲的話用刷的
  let opp = other(a);
  const mine = !spec.serve && !!skS(a), perf = o.quality === 'perfect', foeS = oppsOf(a), SM = SMASHES.has(key);
  shuttle.stun = false; if (mine) qiAdd(a, SK.QI.hit + (perf ? SK.QI.perfect : 0)); skStamina(a);
  let comboDelay = 0, cOpp = null; // 對手接這一拍時的聯合技
  if (!lesson && !spec.serve) for (const b of foeS) {
    if (!skS(b)) continue;
    const ck = (SM && (fireCombo(b, 'oppSmash') || fireCombo(b, 'oppAtk'))) || (DROP_KEYS.has(key) && fireCombo(b, 'oppAtk')) || (['clear', 'aclear', 'lift', 'push'].includes(key) && fireCombo(b, 'oppHigh'));
    if (!ck) continue; cOpp = b; const s = st(b);
    if (ck === 'pow+rea') s.counter = 1; if (ck === 'tec+rea') { s.kagami = 1; s.kagami2 = 1; } if (ck === 'spd+rea') s.shinko = 1; if (ck === 'spd+jmp') s.swallow = 1;
    if (ck === 'rea+jmp') { s.hawkeye = 1; if (b === me) fancySlowUntil = Math.max(fancySlowUntil, performance.now() + 400); }
    break;
  }
  const eyeBy = SM && !lesson && !cOpp ? foeS.find(b => skS(b) && fire(b, 'rea')) : null; // 心眼：對手殺球
  if (eyeBy) st(eyeBy).eye = 1;
  if (st(a).gale === 2) { for (const b of foeS) st(b).rattle = 1; st(a).gale = 1; } // 疾風救到遠球：對手下一拍亂
  const errSt = (st(a).phantom ? 0.5 : 1) * (st(a).rattle ? 1.4 : 1);
  if (st(a).confuse && o.hold) o = { ...o, hold: false }; // 迷惑：打不出停頓假動作
  hitStates(a);
  const tenrai = st(a).tenrai; st(a).tenrai = 0; st(a).tenraiNow = tenrai;
  const ckHit = mine && ((perf && SM && fireCombo(a, 'smash')) || (key === 'jumpsmash' && comboOf(a) === 'tec+jmp' && fireCombo(a, 'jump')));
  if (kag && (NET3.has(key) || DROP_KEYS.has(key))) comboDelay += 0.25;
  if (ckHit === 'pow+tec') { shuttle.vanish = simT + (a === me ? 0.35 : 0.2); comboDelay += a === me ? 0.35 : 0.2; for (const b of foeS) st(b).numb = 3; }
  if (ckHit === 'tec+jmp') { comboDelay += 0.25; for (const b of foeS) st(b).fakeX = -Math.sign(o.aimX || 0.5); }
  const skPow = mine && perf && SM && !ckHit && fire(a, 'pow');
  const skTec = mine && perf && (DROP_KEYS.has(key) || NET3.has(key)) && fire(a, 'tec');
  const skJmp = mine && key === 'jumpsmash' && !ckHit && !tenrai && fire(a, 'jmp');
  const gTec = clamp(gv(a, 'tec'), -2, 2), edge = 0.3 - 0.08 * gTec; // 技巧：角度刁不刁（最貼邊線幾公尺、斜線多斜、殺球和小球多淺、劈球弧度）
  let depth = spec.depth[0] + (spec.depth[1] - spec.depth[0]) * (o.depthFrac ?? 0.5);
  const smL = !o.net && o.lenN != null && !O33() && SMLEN[key]; // 玩家殺球：滑的長短＝落點遠近（2027-01-01 使用者：不管怎麼滑，殺球都落在同一條線）
  if (smL) depth = smL[0] + (smL[1] - smL[0]) * clamp((o.lenN - smL[2]) / smL[3], 0, 1);
  const hiL = !o.net && !o.fancy && o.lenN != null && !O34() && HILEN[key], fastN = hiL ? clamp((o.fastN != null ? o.fastN : ((o.power ?? 0.75) - 0.55) / 0.45) + 0.3 * bor, 0, 1) : 0; // fastN：滑多快（0～1）
  if (hiL) depth = hiL[0] + (hiL[1] - hiL[0]) * clamp((o.lenN - 0.09) / 0.23 + 0.4 * bor, 0, 1) - (o.quality === 'poor' ? 0.5 : 0) - 0.5 * tiredOf(a);
  let tx = o.tx ?? clamp(o.aimX ?? 0, -1, 1) * 2.2;
  const mineAim = a === me && !settings.demo && o.tx === undefined && !spec.serve && !globalThis.__v14811;
  if (mineAim && !o.tap) { // 玩家（2026-12-30）：滑滿＝瞄到那一側的邊線、直直滑＝直直打，中間照比例；不管球在哪、對手在哪都到得了邊
    const dz0 = key === 'kill' ? 0.3 : 0.15, m = Math.abs(o.aimX || 0), ax = m < dz0 ? 0 : Math.min(1, (m - dz0) / (0.95 - dz0)), sd = Math.sign(o.aimX || 0);
    const travel = Math.abs(-a.side * depth - shuttle.p.z), lim = halfW() - edge, x0 = clamp(shuttle.p.x, -lim, lim), want = (sd * lim - x0) * ax;
    tx = x0 + clamp(want, -travel, travel); // 網前最多斜 45 度
  }
  else if (key === 'kill' && a === me && !settings.demo && o.tx === undefined) { // 玩家撲球：直直滑＝從擊球點直直往前壓（不是往球場中間斜飛）；稍微歪一點不算斜滑
    const ax = Math.abs(o.aimX || 0) < 0.3 ? 0 : (o.aimX - Math.sign(o.aimX) * 0.3) / 0.7;
    tx = clamp(shuttle.p.x + ax * 1.6 * (1 + 0.12 * gTec), -halfW() + edge, halfW() - edge);
  }
  else if (a === me && !settings.demo && o.tx === undefined && !o.tap && !spec.serve) { // 玩家：滑的方向＝球飛的方向（以擊球點為準，直直滑＝直直打，不是打向對面中間）
    const ax = Math.abs(o.aimX || 0) < 0.15 ? 0 : (o.aimX - Math.sign(o.aimX) * 0.15) / 0.85; // 稍微歪一點不算斜滑
    const travel = Math.abs(-a.side * depth - shuttle.p.z);                                  // 球要飛的前後距離：越遠，同樣的角度橫移越多
    tx = clamp(shuttle.p.x + ax * travel * 0.32 * (1 + 0.12 * gTec), -halfW() + edge, halfW() - edge);
  }
  if (spec.cross) tx = (Math.sign(o.aimX || 1)) * ((mineAim ? 2.2 : 2.0) + 0.08 * gTec);
  if (spec.slice) tx += clamp(o.curve ?? 0, -0.5, 0.5) * 2 * (1 + 0.15 * gTec) + (key === 'slicedrop' && !O33() ? Math.sign(o.curve || 0) * 0.5 : 0); // 劈吊：切得更斜
  if (skJmp) depth -= 0.2;
  if (gTec && !spec.serve) { if (spec.big && key !== 'kill') depth -= 0.25 * Math.max(0, gTec); else if (DROP_KEYS.has(key)) depth = Math.max(Math.min(depth, 0.2), depth - 0.1 * gTec); }
  if (o.noPull) depth -= 1.8; // 沒拉拍：打不深
  const gPow = gv(a, 'pow'); // 力量：高遠深一點（最深到底線前 45 公分），殺球類快一點
  if (gPow && key === 'clear') depth = gPow < 0 ? depth + 0.5 * gPow : Math.max(depth, Math.min(depth + 0.5 * gPow, COURT.halfL - 0.45));
  if (o.backhand && !spec.serve) depth -= key === 'clear' ? (O33() ? 1.2 : 0.35) : 0.3 * (1 - bor); // 反手頭頂高遠比正手短一點（2027-01-01 使用者：打得不夠遠。以前扣 1.2 公尺，多半只到中場；反手下手挑球照樣挑得到底）
  let pn = 1; // 高球的力道（0＝很輕、1＝全力）：高遠、挑球的高度和深度跟著走（2026-12-30 使用者：力道大才打得又高又遠）
  if ((key === 'clear' || key === 'lift') && !o.net && !hiL && !globalThis.__rhythmOld) {
    const pw = (o.power ?? (auto(a) ? 0.78 + 0.22 * Math.random() : 0.75)) * (o.quality === 'poor' ? 0.8 : o.quality === 'good' ? 0.93 : 1) * (o.backhand && (key === 'clear' || v88()) ? (O33() ? 0.85 : 0.95) : 1) * (1 - 0.18 * tiredOf(a)) + 0.4 * bor; // 來球快：輕輕滑也送得回後場； 反手下手挑球跟正手一樣有力，不扣
    pn = clamp((pw - 0.5) / 0.45, 0, 1); depth -= (key === 'clear' ? 1.0 : 0.8) * (1 - pn); // 輕輕打：落在中後場
  }
  if (bor && (key === 'drive' || key === 'push')) depth = Math.max(depth, Math.min(6.0, depth + 0.9 * bor)); // 平抽、推球：借力比較深、比較快
  if (bor && spec.tight) depth += bor * { perfect: 0.05, good: 0.3, poor: 0.65 }[o.quality || 'good']; // 擋網、放網：球快就容易彈深，打得準才卸得掉力
  const err = ({ perfect: 0.08, good: 0.4, poor: 1.0 }[o.quality || 'good'] + (o.backhand ? 0.15 : 0)) * (o.errK ?? 1) * (1 + 0.8 * tiredOf(a)) * errSt;
  if (mineAim) { const m = Math.max(edge, Math.min(0.75, err * 0.75)); tx = clamp(tx, -halfW() + m, halfW() - m); } // 打得不夠準時自動離邊線遠一點，滑滿也不會一直出界
  if (o.safe) { const m = err * o.safe; tx = clamp(tx, -halfW() + m, halfW() - m); if (!spec.serve) depth = Math.min(depth, COURT.halfL - m); else depth = clamp(depth, COURT.shortLine + m, serveLong() - m); } // 電腦發短球：瞄前發球線後面一點 // 電腦：瞄準線內留邊界
  const ang = Math.random() * Math.PI * 2, rr = err * Math.sqrt(Math.random());
  tx += Math.cos(ang) * rr; depth = Math.max(0.15, depth + Math.sin(ang) * rr);
  if (a === me && !auto(a) && !o.net && !spec.serve && !O33()) { // 玩家瞄底角（2027-01-01 使用者：想打右邊底線的角落很容易出界）：瞄的點已經貼線，誤差再往外推就出界。現在誤差碰到線就往場內彈回來；只有很勉強的球（差 35 公分以上）才會真的出去
    const fold = (v, L) => { const ov = v - L, sl = o.quality === 'poor' ? 0.35 : 9; return ov <= 0 ? v : ov > sl ? L + ov : L - Math.min(0.4, ov * 0.6); };
    tx = Math.sign(tx) * fold(Math.abs(tx), halfW() - 0.08); depth = fold(depth, COURT.halfL - 0.12);
  }
  if (key === 'sserve' && !auto(a) && !o.net && !svOld()) { const lo = COURT.shortLine + 0.06; if (depth < lo) depth = lo + (lo - depth) * 0.5; } // 玩家發短球：誤差只會讓球深一點，不會短到不過發球線（以前點一下有一半發失誤）
  const tired = tiredOf(a);
  let power = (o.power ?? 0.6) * (o.quality === 'poor' ? 0.8 : o.quality === 'good' ? 0.93 : 1) * (o.backhand ? 0.75 : 1) * (1 - 0.18 * tired);
  if (spec.big && key !== 'kill' && !spec.jump && o.y !== undefined) power *= clamp((o.y - 2.0) / 1.0, 0.6, 1); // 擊球點越高殺越快
  if (key === 'kill' && inTumble) power *= 0.88; // 刷撲：從側面刷過羽毛，力量小一點（但比較不會掛網）
  if (spec.serve && !auto(a) && !o.net && !O18()) { // 玩家發球：誤差只會讓球往區裡面偏，不會自己飄過中線、邊線或底線（以前往中線瞄，大約 8 球有 1 球發錯區）
    const sx = -Math.sign(a.pos.x || 1), fold = (v, lo, hi) => (v < lo ? lo + Math.min(0.3, (lo - v) * 0.5) : v > hi ? hi - Math.min(0.3, (v - hi) * 0.5) : v);
    tx = sx * fold(tx * sx, 0.1, halfW() - 0.1); if (key !== 'sserve') depth = fold(depth, 5.2, serveLong() - 0.12);
  }
  let sp2 = spec;
  if (o.serveAng !== undefined) sp2 = { ...spec, angle: o.serveAng, name: `發${svName(o.serveAng)}` };
  if (spec.tight && !spec.serve) sp2 = { ...spec, margin: { perfect: 0.05, good: 0.2, poor: 0.4 }[o.quality || 'good'] * (1 - 0.2 * gTec) + bor * { perfect: 0, good: 0.05, poor: 0.12 }[o.quality || 'good'] + lowNet(shuttle.p.y, o.quality) }; // 小球貼不貼網看擊球品質：不夠好就冒高，對手可以搶網
  if (key === 'lift') { // 挑球：越遠角度越低，最高點大約固定 4.3 m（不會越挑越高）
    const dist = Math.hypot(tx - shuttle.p.x, -a.side * depth - shuttle.p.z);
    let ang = clamp(51 - (dist - 6.8) * 4.8, 38, 51);
    if (shuttle.p.y > 1.0) ang = Math.min(ang, 51 - (shuttle.p.y - 1.0) * 30); // 高點挑：又平又快（進攻挑），過不了網會自己往上調
    sp2 = { ...spec, angle: Math.max(36, ang - 7 * (1 - pn)) }; // 力道小：挑得低
  }
  if (key === 'clear' && !globalThis.__rhythmOld) sp2 = { ...spec, angle: hiL ? 37 - 19 * fastN : 28 + 8 * pn }; // 高遠：力道小 28°（約 5 m 高）、全力 36°（約 6.8 m）；以前固定 40°（7～8 m，太高）
  if (gPow && spec.mode === 'speed' && !spec.serve) sp2 = { ...sp2, speed: sp2.speed.map(v => v * (1 + 0.075 * gPow)) };
  if (bor && spec.mode === 'speed') sp2 = { ...sp2, speed: sp2.speed.map(v => v + 5 * bor) }; // 攻擊快球：球速多一點（最多每秒 5 公尺）
  { const k = (gOf(a) === 'm' && CR.KEYS.smash.has(key) && key !== 'kill' ? 1.06 : 1) * (eyeBy ? 0.88 : 1) * (tenrai ? 1.1 : 1) * (ckHit === 'pow+tec' ? 1.08 : 1) * (cnt ? 1.2 : 1) * (st(a).armor && SM ? 1.1 : 1); if (k !== 1 && spec.mode === 'speed') sp2 = { ...sp2, speed: sp2.speed.map(v => v * k) }; }
  if (cnt) for (const b of foeS) st(b).numb = 3;
  if (st(a).jinrai) { for (const b of foeS) { st(b).numb = 3; st(b).numbHard = 1; } st(a).jinrai = 0; } // 雷霆更快、被看穿變慢
  if ((gTec > 0 || skJmp) && spec.big && key !== 'kill') sp2 = { ...sp2, step: 0.12 }; // 技巧高：過不了網時一點一點拉深，留在最陡的角度
  if (window.__netL && spec.tight && !spec.serve && shuttle.p.y < 1.5) window.__netTmp = [shuttle.p.y, o.quality, a === me ? 0 : 1, a.lateK || 0]; // 測試用
  if (window.__ptLog) a.lastAim = [+tx.toFixed(2), +depth.toFixed(2), o.quality, +shuttle.p.y.toFixed(1)]; // 測試用
  let res = o.net ? { v: { ...o.net.v }, sim: simulate({ ...shuttle.p }, o.net.v) } : planShot({ ...shuttle.p }, tx, -a.side * depth, sp2, clamp(power, 0, 1)); // 連線：對手的手機已經算好球速
  if (smL) { // 全力殺一定會飛很遠才過得了網，所以以前瞄多近都落在同一條線。要落得近就收力、球比較陡（跟真人一樣），收到剛好落在瞄的地方
    let v = sp2.speed[0] + (sp2.speed[1] - sp2.speed[0]) * clamp(power, 0, 1);
    for (let i = 0; i < 40 && Math.abs(res.sim.land.z) > depth + 0.1 && v > 20; i++) { v *= 0.96; res = planShot({ ...shuttle.p }, tx, -a.side * depth, { ...sp2, speed: [v, v], step: 0.12 }, 0); }
    if (!auto(a) && !lesson && !O36()) { // 玩家殺球：滑得快＝殺得快（2027-01-01）。以前收力收到剛好落在瞄的地方，快滑、慢滑最後都一樣快。落點不變，慢滑就是比較軟、比較好接的殺球
      const f = clamp(((o.power ?? 0.75) - 0.55) / 0.45, 0, 1); v *= 1 - 0.3 * (1 - f) ** 1.5; res = planShot({ ...shuttle.p }, tx, -a.side * depth, { ...sp2, speed: [v, v], step: 0.12 }, 0);
    }
  }
  if (!o.net && !smL && gTec < 0 && spec.big && key !== 'kill') res = planShot({ ...shuttle.p }, tx, -a.side * Math.min(6.2, Math.abs(res.sim.land.z) - 0.25 * gTec), sp2, clamp(power, 0, 1)); // 技巧低：比標準深一點（不夠陡）
  if (!o.net && spec.mode === 'speed' && auto(a) && !lesson) { // 電腦的攻擊球：算出來會出界就收力、收角度再打（越強越懂得控制；弱的常常照樣打出去）
    const bad = r => !inBounds(r.sim.land.x, r.sim.land.z, -a.side) || Math.abs(r.sim.land.x) > halfW() - 0.12 || Math.abs(r.sim.land.z) > COURT.halfL - 0.15;
    if (bad(res) && Math.random() < 0.25 + 0.75 * dOf(a).tactic) {
      let k = 1, x = tx;
      for (let i = 0; i < 14 && bad(res); i++) {
        k *= 0.88; x *= 0.9;
        res = planShot({ ...shuttle.p }, x, -a.side * depth, { ...sp2, speed: [sp2.speed[0] * k, sp2.speed[1] * k] }, clamp(power, 0, 1));
      }
    }
  }
  if (!o.net && key === 'kill' && !auto(a)) { // 玩家撲球：球只比網高一點，用全力會直直飛出界 → 自動收力輕壓，收到剛好落在界內為止（球夠高就照樣全力）；方向照滑的
    const out = r => Math.abs(r.sim.land.x) > halfW() - 0.05 || Math.abs(r.sim.land.z) > COURT.halfL - 0.1;
    let k = 1, x = tx;
    for (let i = 0; i < 26 && out(res); i++) {
      k *= 0.94; x *= 0.985;
      res = planShot({ ...shuttle.p }, x, -a.side * depth, { ...sp2, speed: [sp2.speed[0] * k, sp2.speed[1] * k] }, clamp(power, 0, 1));
    }
  }
  if (!o.net && spec.tight && !spec.serve && shuttle.p.y < 1.5) { // 網前小球：從很低、很貼網的地方放，算出來會變成高球 → 落點縮短，最高不超過 2.4 m（頭頂的吊球不適用）
    const apexOf = r => r.sim.pts.reduce((m, q) => Math.max(m, q.y), 0);
    if (apexOf(res) > 2.4) { // 太高（會變成沖天球）：試「貼網一點」和不同落點，挑過得了網、最低的那一個
      let best = res, bestA = apexOf(res);
      for (const mg of [sp2.margin ?? 0.05, 0.05]) for (const dd of [depth, depth + 0.4, depth + 0.8, depth - 0.2, 0.3]) {
        if (dd < 0.15) continue;
        const r = planShot({ ...shuttle.p }, tx, -a.side * dd, { ...sp2, margin: mg }, clamp(power, 0, 1)), ap = apexOf(r);
        if (r.sim.netY !== null && r.sim.netY > NET_H && ap < bestA) { best = r; bestA = ap; }
      }
      res = best;
    }
  }
  if (hiL && key === 'lift') { // 玩家挑球：慢慢滑最高約 4.7 m、滑快約 3.1 m（又平又快）；取剛好到那個高度、過得了網的最低角度
    const want = 4.7 - 1.6 * fastN, top = r => r.sim.pts.reduce((m, q) => Math.max(m, q.y), 0);
    for (let g = 20; g <= 74; g += 2) { const r = planShot({ ...shuttle.p }, tx, -a.side * depth, { ...sp2, angle: g }, 0); res = r; if (top(r) >= want) break; }
  }
  if (!o.net && key === 'lift' && !hiL && !v88()) { // 挑球直接看最高點：輕 4.0 m、用力 4.7 m（2026-12-30 使用者：有時候會挑得很低；以前只給角度，離網遠、球低、反手都會只剩 3.4 m）
    const want = 4.0 + 0.65 * pn - 0.4 * clamp((shuttle.p.y - 1.1) / 0.5, 0, 1), top = r => r.sim.pts.reduce((m, q) => Math.max(m, q.y), 0); // 高點搶到的可以平一點
    for (let g = 38; g <= 74 && top(res) < want; g++) { const r = planShot({ ...shuttle.p }, tx, -a.side * depth, { ...sp2, angle: g }, clamp(power, 0, 1)); if (top(r) > top(res)) res = r; }
  }
  if (!o.net && (key === 'lift' || (key === 'push' && !globalThis.__rhythmOld))) { // 貼網挑球要很陡才過得了網：最高約 4.7 m（以前允許到 7 m；2026-12-30 使用者：挑太高），太高就讓球落淺一點，但一定要過網
    const APEX = globalThis.__rhythmOld ? 7 : 4.7, apex = r => r.sim.pts.reduce((m, q) => Math.max(m, q.y), 0);
    for (let i = 0; i < 6 && apex(res) > APEX && depth > 5.6; i++) { depth -= 0.3; res = planShot({ ...shuttle.p }, tx, -a.side * depth, sp2, clamp(power, 0, 1)); }
    for (let i = 0; i < 40 && apex(res) > APEX; i++) { // 還是太高（太貼網、太低才挑）：出手速度一點一點壓下來，變成比較短的挑球
      const v = { x: res.v.x * 0.97, y: res.v.y * 0.97, z: res.v.z * 0.97 }, sim = simulate({ ...shuttle.p }, v);
      if (!(sim.netY > NET_H + 0.04)) break; // 再壓就掛網了
      res = { v, sim };
    }
    if (!globalThis.__rhythmOld && apex(res) > APEX + 0.6) { // 球就在網子旁邊、又比網低：以前會用離譜的速度打到 9～11 m 高。改成陡陡地輕輕挑過去，落在前場（真人在這裡也只能這樣）
      const h = Math.hypot(res.v.x, res.v.z) || 1, zd = -a.side * Math.max(0.75, Math.abs(res.v.z) / h), xd = Math.sign(res.v.x) * Math.sqrt(1 - zd * zd); let best = null;
      for (let deg = 60; deg <= 86; deg += 2) for (let sp = 7; sp <= (v88() ? 15 : 18); sp += 1) {
        const c = sp * Math.cos(deg / 57.3), v = { x: xd * c, y: sp * Math.sin(deg / 57.3), z: zd * c }, sim = simulate({ ...shuttle.p }, v);
        if (!(sim.netY > NET_H + 0.05)) continue;
        const r = { v, sim }, top = apex(r), e = sim.pts[sim.pts.length - 1], sc = Math.abs(e.z) - Math.max(0, top - (v88() ? 4 : 4.6)) * 3; // 越深越好，但不要高過 4 m
        if (!best || sc > best.sc) best = { ...r, sc };
      }
      if (best) res = { v: best.v, sim: best.sim };
    }
  }
  shuttle.v = { ...res.v }; a.outV = { ...res.v }; // 拍面要朝球飛出去的方向
  if (skPow) { shuttle.stun = true; for (const b of foeS) st(b).numb = 3; }
  if (skTec) { st(a).phantom = 2; for (const b of foeS) st(b).confuse = 1; }
  if (skJmp) { st(a).hang = 1; for (const b of foeS) st(b).press = 1; }
  a.jumpHang = tenrai ? 0.15 : skJmp ? 0.1 : 0;
  if (a === me && shuttle.lastHitter && shuttle.lastHitter.side !== me.side && CR.KEYS.smash.has(shuttle.lastHitter.lastKey)) { if (carNow) { carCount('ret'); if (shuttle.lastHitter.lastKey === 'jumpsmash') carCount('jret'); } if (!achOff()) dailyAdd('ret'); } // 生涯任務：接起殺球、跳殺
  for (const b of actors) b.chase = false;
  Object.assign(shuttle, { held: false, hitT: simT, prev2: spec.serve ? null : shuttle.prevHitter, prevHitter: spec.serve ? null : shuttle.lastHitter, lastHitter: a, tumble: !!spec.tumble, serve: !!spec.serve, serveX: a.pos.x, netFault: false, bounces: 0, restT: 0, spin: 0 });
  if (spec.jump) a.recoverUntil = simT + 0.45; // 跳殺落地要時間，回位比較慢
  const kind0 = a.swingKind, fresh = Math.abs(simT - (a.swingT ?? -9)) < 0.12;
  a.plan = null; a.swingT = simT; a.low = shuttle.p.y < 1.6; a.swingKind = o.fancy || (!v88() && !spec.serve && fresh && (kind0 === 'over' || kind0 === 'rth') && shuttle.p.y >= (key === 'jumpsmash' ? 1.5 : 1.85) && shuttle.p.y < 2.2 ? kind0 : null) || /* 已經在做頭頂揮拍，擊球那一刻不要改成側身平抽（跳殺的收拍、腿、落地會整個斷掉） */ (spec.serve ? (!svOld() && phase === 'serve' ? svKind(a) : key === 'sserve' || key === 'fserve' ? 'serveB' : 'serveF') : strokeOf(a, shuttle.p));
  if (a === me) { const P = shuttle.prevHitter, ok = P && P.side !== a.side && shuttle.prev2 === a; // 吊球吊出來的機會：吊完下一拍都算；他是勉強撈回來的，再下一拍也算
    a.dropN = DROP_KEYS.has(key) ? 0 : ok && a.dropN < 2 ? (a.dropN ? (a.dropF ? 2 : 9) : (a.dropF = P.lateK > 0.3, 1)) : 9; }
  a.lastKey = key; a.lastQ = o.quality;
  if (window.__hitLog) window.__hitLog.push({ len: o.lenN, pw: o.power, lz: res.sim.land ? +Math.abs(res.sim.land.z).toFixed(2) : null, v: Math.hypot(res.v.x, res.v.y, res.v.z) * 3.6, top: res.sim.pts ? Math.max(...res.sim.pts.map(q => q.y)) : 0, g: gOf(a), side: a.side, z: Math.abs(shuttle.p.z), key, toW: o.toW || 0, mx: mixedNow(), kind: a.swingKind, x: +(shuttle.p.x * a.side).toFixed(2), px: +(a.pos.x * a.side).toFixed(2), lat: +relOf(a, shuttle.p).lat.toFixed(2), y: +shuttle.p.y.toFixed(2), me: a === me }); // 測試用：混雙誰在前場打
  if (!ATTACK_KEYS.has(key) && !(key === 'kill' && !o.fancy && shuttle.p.y > 2.3 && !O18()) /* 跳起來撲高球：打到那一刻不要瞬間掉回地上 */ && !(rearScissor(shuttle.p) && ['clear', 'aclear', 'fastdrop', 'slowdrop', 'slicedrop'].includes(key))) a.jumpH = 0; // 不是殺球就不跳（後場頭頂球的小跳例外）
  a.lunge = !spec.serve && shuttle.p.y < 2.2 && Math.hypot(shuttle.p.x - a.pos.x, shuttle.p.z - a.pos.z) > 0.8;
  a.lungeAt = relOf(a, shuttle.p);
  a.contactP = { x: shuttle.p.x, y: shuttle.p.y, z: shuttle.p.z };
  if (key === 'lift' && ['net', 'bnet', 'under', 'bunder', 'side', 'bside'].includes(a.swingKind)) a.swingKind = a.swingKind[0] === 'b' ? 'blift' : 'lift'; // 挑球：專用動作（下手往上甩、收拍舉過頭）
  if (key === 'kill' && !o.fancy) { a.swingKind = relOf(a, shuttle.p).lat >= -0.15 ? 'kill' : 'bkill'; a.aimP = { ...shuttle.p }; } // 撲球：專用動作、手臂對準球
  a.killBrush = key === 'kill' && inTumble; // 刷撲
  const smartBase = !lesson && (!auto(a) || dOf(a).tactic > 0);
  a.base = smartBase ? singlesBase(a, key, res.sim.land) : { x: 0, z: a.side * 3.4 }; a.coolUntil = simT + 0.25;
  // 打完回位：跨步的話先蹬回來；跳殺要等落地
  if (o.fancy === 'dive' && !O18() && a.dive && a.dive.pre && simT - a.dive.t0 < 0.34) { // 已經撲出去了：接著飛完
    const D = a.dive; D.pre = 0; a.pos = { x: clamp(D.from.x + D.dir.x * D.len, -3.4, 3.4), z: D.from.z + D.dir.z * D.len }; a.vel = { x: 0, z: 0 };
    a.lunge = true; a.fw = null; a.recoverUntil = a.pendingRecover = D.t0 + DIVE_LEN;
  }
  else if (o.fancy === 'dive' && !O19()) { startDive(a); const D = a.dive; a.pos = { x: clamp(D.from.x + D.dir.x * D.len, -3.4, 3.4), z: D.from.z + D.dir.z * D.len }; a.vel = { x: 0, z: 0 }; a.lunge = true; a.fw = null; a.recoverUntil = a.pendingRecover = simT + DIVE_LEN; }
  else if (o.fancy === 'dive') { // 魚躍：朝球的方向低低地飛出去，趴一下、撐起來站好（停在落地的地方，不會回到原地）
    const L = a.lungeAt, yawD = clamp(Math.atan2(-L.lat, Math.max(0.2, L.fwd)), -1.3, 1.3), s = a.side;
    const dir = { x: -Math.sin(yawD) * s, z: -Math.cos(yawD) * s }, len = clamp(Math.hypot(L.lat, L.fwd) - 0.45, 0.6, 1.3);
    const sideD = Math.abs(L.lat) > Math.max(0.25, L.fwd) * 0.8; // 球在旁邊：側撲（身體面向網、往旁邊倒）；球在正前方：往前撲
    if (sideD) { const dl = Math.hypot(L.lat, L.fwd) || 1; dir.x = L.lat / dl * s; dir.z = -L.fwd / dl * s; }
    a.dive = { from: { ...a.pos }, dir, len, yaw: sideD ? clamp(yawD * 0.25, -0.35, 0.35) : yawD, t0: simT, side: sideD ? Math.sign(L.lat) : 0 };
    a.pos = { x: clamp(a.pos.x + dir.x * len, -3.4, 3.4), z: a.pos.z + dir.z * len }; a.vel = { x: 0, z: 0 };
    a.lunge = true; a.fw = null; a.recoverUntil = simT + DIVE_LEN; a.pendingRecover = simT + DIVE_LEN;
  }
  else if (spec.jump && !(lesson && a === cpu)) { // 跳殺：空中往前帶、落地馬上衝上網（單打；雙打的殺球員留在後場，下面 doublesPositions 會改掉）
    a.base = { x: clamp(res.sim.land.x * 0.5, -1.2, 1.2), z: a.side * 2.2 }; // 往殺過去的那一邊上網（對手多半擋直線）
    a.fw = planJumpFollow(a, a.base, simT, Math.max(0.05, 0.32 - Math.max(0, simT - (a.jumpT ?? simT)))); a.recoverUntil = 0;
  }
  else if (!(lesson && a === cpu) && netWait(a, key, o)) {
    const z0 = Math.abs(a.pos.z); a.base = { x: a.pos.x + clamp(a.base.x - a.pos.x, -0.25, 0.25), z: a.side * (z0 + clamp(2.6 - z0, 0.4, 0.5)) };
    let w = NET_WAIT, pc = 1.15;
    if (!O20()) { // 跟著球移（2026-12-31 使用者：小球放反角，人卻停在原地很怪）。整局比賽骨架：放直線幾乎不動；放到對角，擊球後 0.2 秒就往球那邊並步，0.4 秒移 0.34 m、0.9 秒移 0.74 m，對手接球時站在 0.28×原本位置＋0.46×球的位置
      const lx = res.sim.land.x, gap = Math.abs(lx - shuttle.p.x), u = smooth01((gap - 0.7) / 0.7), x = clamp(0.28 * a.pos.x + 0.46 * lx, -1.2, 1.2);
      a.base.x += (x - a.base.x) * u; a.base.z = a.side * (z0 + clamp(2.6 - z0, 0.4 - 0.2 * u, 0.5 - 0.1 * u)); w += (0.17 - w) * u; pc += (PACE_X - pc) * u;
    }
    a.fw = planRecover(a, a.base, simT + w, true, undefined, pc); a.waitT = simT + w;
  }
  else if (!(lesson && a === cpu)) a.fw = planRecover(a, a.base, simT + (o.fancy ? 0.5 : rlHold(a) ? 0.3 : a.lunge ? 0.14 : 0.06), a.lunge, undefined, (globalThis.__rhythmOld ? RECOVER_PACE[key] || 1 : 1 + ((RECOVER_PACE[key] || 1) - 1) * 0.4)); // 回位快慢看剛打的球（李宗偉：高球走回去、網前快回）
  if (ATTACK_KEYS.has(key) && a.jumpH < 0.05 && shuttle.p.y >= 2.2 && a.fw && a.fw.moves[0] && a.fw.moves[0].foot === 'R' && !hiOld()) a.fw.moves[0].lift = 0.24; // 殺球：右腳先往後勾起來再跨上去
  opp.swKey = null;
  if (o.net && o.net.sk) comboDelay = netSkApply(o.net.sk);
  if (dbl()) opp = pickReceiver(a, res.sim.pts, spec.serve, key);
  { const m = mateOf(a); if (m) { m.plan = null; } } // 自己隊友不用再打
  if (key === 'kill') a.killT = simT;
  opp.plan = predictContact(res.sim.pts, opp.side, simT, opp.pos, reactK(opp), { killFrom: killFrom(opp) });
  opp.letGo = false;
  opp.stand = standFor(opp, opp.plan); if (simT - (opp.splitT ?? -9) > 0.4) opp.splitT = simT; // 已經提早墊步就不再跳一次
  staminaHit(a, key, o);
  if (!auto(opp)) lowerPlan(opp);
  if (!auto(opp)) opp.reactAt = simT + reactOf(opp) + (o.hold && eyeBy !== opp ? 0.15 : 0) + (st(opp).calm ? 0 : 0.1) * tiredOf(opp) + (NETM ? comboDelay : 0); // 對手停頓假動作：慢一拍；累了也慢
  if (lesson && opp === cpu) { opp.plan = null; opp.letGo = true; }
  else if (auto(opp)) {
    const D = dOf(opp);
    opp.reactAt = simT + reactOf(opp) + (o.hold ? 0.26 * (1 - 0.6 * D.tactic) : 0) + (spec.tumble ? 0.1 : 0) + (st(opp).calm ? 0 : 0.1) * tiredOf(opp) + comboDelay + readDrop(a, opp, key, res.sim);
    const out = !inBounds(res.sim.land.x, res.sim.land.z, opp.side, spec.serve, a.pos.x);
    opp.letGo = out && Math.random() < D.readOut;
    if (!opp.letGo) aiTakeBall(opp);
  }
  if (eyeBy) { if (eyeBy === me) fancySlowUntil = Math.max(fancySlowUntil, performance.now() + 200); fxPlay('rea', fxOf(eyeBy, 'rea'), null, eyeBy); } else if (SM && opp === me && fxOf(me, 'rea') === 1) fxPlay('rea', 1);
  skGale(opp);
  const netFake = st(opp).fakeX || 0;
  if (st(opp).fakeX && opp.plan && !opp.letGo) { const fx0 = st(opp).fakeX; st(opp).fakeX = 0; opp.fw = planRecover(opp, { x: clamp(opp.pos.x + fx0 * 1.2, -2.8, 2.8), z: opp.pos.z }, simT + 0.05, false, undefined, 0.8); } // 月影：先往反方向
  else if (opp.plan && !opp.letGo) planFootwork(opp);
  if (dbl()) doublesPositions(a, key, opp);
  phase = 'rally';
  if (window.__netL && window.__netTmp) { __netL.push([...__netTmp, res.sim.netY - 1.55]); window.__netTmp = null; }
  const kmh = Math.round(Math.hypot(res.v.x, res.v.y, res.v.z) * 3.6);
  const feel = feelOf(key);
  sfx(key, a, kmh, o.quality); hitFlash(shuttle.p, feel); rallyHits++; if (window.__ptLog) (window.__keys ||= [{}, {}])[a.side === me.side ? 0 : 1][key] = ((window.__keys[a.side === me.side ? 0 : 1][key]) || 0) + 1; // 測試用
  if (a === me) achHit(key, o, kmh);
  trail.material.color.set(a === me ? (netLookMe() ? netLookMe().trail : SH.equipped(shop, career, 'trail').col) : online() && a.netLook ? a.netLook.trail : npcLk(a) && npcLk(a).trail != null ? npcLk(a).trail : 0xffffff);
  fxHit(a, key, res.sim);
  if (o.fancy === 'dive') squeak(a, 0.3, 1.1); // 魚躍：撲出去落地滑一下
  else if (spec.jump) squeak(a, 0.42); // 跳殺落地
  else if (a.lunge) squeak(a, 0, 0.9); // 跨步：前腳腳跟煞住
  if (kmh >= 300 && !lesson) roar(0.35, 380); // 很快的殺球：觀眾「喔～」
  hitStop = spec.jump ? (globalThis.__v14810 ? 0.02 : 0) : feel === 'heavy' ? (globalThis.__v14810 ? 0.045 : 0.02) : feel === 'solid' ? 0.02 : 0.006; // 擊球瞬間的停頓：重擊停一下、輕球幾乎不停
  shake = Math.max(shake, feel === 'heavy' ? (spec.jump ? 0.38 : 0.28) : feel === 'solid' ? 0.06 : 0);
  if (a === me) {
    const tags = [o.quality ? QUAL[o.quality] : '', o.noPull ? '沒拉拍' : '', Math.abs(o.curve || 0) > CURVE_MIN ? '弧線' : '', o.hold ? '停頓' : '', bor > 0.25 && !spec.tight ? '借力' : ''].filter(Boolean).join('・');
    const sp = styleHit(key, o);
    if (o.fancy || key === 'jumpsmash') fancyFX(o.fancy ? FANCY[o.fancy][0] : '跳殺', sp, !o.fancy); // 跳殺不放慢（球要直接衝過去）
    else popup(`${o.backhand && !spec.serve ? '反手' : o.rth ? '頭頂' : ''}${o.serveAng !== undefined ? sp2.name : spec.name}`, `${tags}${spec.big || key === 'drive' ? `　${kmh} km/h` : ''}　+${sp}`, o.quality === 'perfect' ? '#ff8a7a' : '#fff'); // 只有殺球、平抽這類攻擊球顯示球速
  }
  // 中間這行：誰打就顯示誰的球路和球速（使用者：要看得到自己的球速，不是只有電腦的）
  const who = a === me ? '你' : lesson ? '教練' : online() ? netNameOf(a) : a.side === me.side ? '隊友' : foeName();
  $('#ailabel').textContent = `${who}：${o.backhand && !spec.serve ? '反手' : o.rth ? '頭頂' : ''}${spec.name}${spec.big || key === 'drive' ? `　${kmh} km/h` : ''}`;
  if (a === me && lesson) { if (lesson.L) machineHit(o, res.sim.land); else lessonCheck(key, o, res.sim.land); }
  if (online() && !o.net && netMine(a)) netSendHit(a, key, o, res, comboDelay, netFake);
  setHint();
}

// 發球先揮拍、再打到球（2026-12-30 照真人骨架；以前一滑球就飛走，沒有揮拍的過程）。站反手站姿就用反手發，站正手站姿就用正手發
const O20 = () => !!(globalThis.__rhythmOld || globalThis.__v14817 || globalThis.__v14818 || globalThis.__v14819); // 測試用：1.48.20 之前
const O22 = () => O21() || !!globalThis.__v14821; // 測試用：1.48.22 之前
const O21 = () => !!(globalThis.__rhythmOld || globalThis.__v14817 || globalThis.__v14818 || globalThis.__v14819 || globalThis.__v14820); // 測試用：1.48.21 之前
const O19 = () => !!(globalThis.__rhythmOld || globalThis.__v14817 || globalThis.__v14818); // 測試用：1.48.19 之前
// 電腦連續撲球（2026-12-31 使用者：撲球也要拉拍，連續撲變成瞬間的事）：整局比賽骨架裡同一個人連續兩拍最快隔 1.1 秒。撲完 1.1 秒內不能再撲、不能在網前殺；任何球都至少要 0.55 秒收拍再引拍
const KILL_GAP = 1.1, killFrom = a => (O19() || !auto(a) ? 0 : (a.killT ?? -9) + KILL_GAP), reactK = a => Math.max(reactOf(a), O19() || !auto(a) ? 0 : (a.killT ?? -9) + 0.43 - simT);
const noRekill = (a, key, y, t = simT) => (t < killFrom(a) && (key === 'kill' || (Math.abs(a.pos.z) < 2.8 && SHOTS[key].big && y > 1.55)) ? 'push' : key);
// 放完網前小球（整局比賽骨架：前腳停 0.38 秒才離地、後腳 0.5 秒，到對手擊球前幾乎沒往後退）：跨步停住 → 右腳收一小步 → 原地等對手出手
const PACE_X = 1.6, NET_WAIT = 0.36, NETDROP = new Set(['net', 'spin', 'cross', 'block']), netWait = (a, key, o) => !O19() && !dbl() && !o.fancy && NETDROP.has(key) && Math.abs(a.pos.z) < 2.9;
const O18 = () => !!(globalThis.__rhythmOld || globalThis.__v14817); // 測試用：1.48.18 之前
// 往上滑發球（2026-12-31 使用者：想發後場但不要那麼高，發不太出來）：以前要一秒滑超過 3.2 個螢幕高才會變平快，中間高度也沒有。現在看滑多長：短＝平快、中＝平高、長＝高遠；很快一甩還是平快
const svAng = g => ((g.speedN || 0) > 3.2 ? 20 : 20 + 30 * clamp(((g.lenN || 0) - 0.1) / 0.24, 0, 1));
const svName = a => (a < 27 ? '平快球' : a < 41 ? '平高球' : '高遠球');
const svOld = () => globalThis.__rhythmOld || globalThis.__v14812;
const svKind = a => (a.serveType === 'lserve' ? 'serveF' : 'serveB'), SV_F = 0.3, SV_B = 0.12;
const svAt = k => (k === 'serveF' ? { x: 0.14, y: 0.95, z: 0.62 } : O27() ? { x: 0.01, y: 0.87, z: 0.68 } : { x: -0.19, y: 0.79, z: 0.64 }); /* 反手發：照骨架，拍面在身體前面偏左、比較低 */ // 球在身體的哪裡被打到：反手發＝拍子前面、手臂幾乎不用動；正手發＝右前方
function doServe(a, key, o) {
  if (svOld()) return hit(a, key, o);
  if (a.sv) return;
  const k = svKind(a), T = k === 'serveF' ? SV_F : key === 'sserve' ? SV_B : SV_B + 0.04, s = a.side;
  a.sv = { t: simT + T, key, o }; a.swingT = a.sv.t; a.swingKind = k; a.lunge = false; a.jumpH = 0; a.swKey = key; { const c = svAt(k); a.contactP = { x: a.pos.x + c.x * s, y: c.y, z: a.pos.z - c.z * s }; }
}
function aiServe(a) {
  const D = dOf(a), key = a.serveType || (Math.random() < D.tactic * 0.2 ? 'lserve' : 'sserve');
  doServe(a, key, { tx: -Math.sign(a.pos.x) * rand(0.5, 2.0), depthFrac: key === 'sserve' ? rand(0, 0.5 + D.err * 0.5) : Math.random(), quality: 'good', errK: D.err, safe: 0.5 });
}

function aiChoose(a) {
  const y = shuttle.p.y, front = Math.abs(a.pos.z) < 2.6, r = Math.random();
  if (Math.abs(a.pos.z) < 2.2 && y > 1.55) return 'kill'; // 在網前、球比網高：撲
  if (y >= 2.0) {
    if (Math.abs(a.pos.z) > 5.6) return r < 0.6 ? 'clear' : r < 0.8 ? 'fastdrop' : 'slowdrop';
    return r < 0.12 ? 'jumpsmash' : r < 0.4 ? 'smash' : r < 0.5 ? 'stick' : r < 0.75 ? 'aclear' : 'fastdrop';
  }
  if (y >= 1.0) {
    if (front && y > 1.6) return 'kill';
    if (front) return r < 0.35 ? 'net' : r < 0.5 ? 'spin' : r < 0.75 ? 'push' : 'lift';
    return r < 0.45 ? 'drive' : r < 0.7 ? 'block' : 'lift';
  }
  if (front) return r < 0.4 ? 'net' : r < 0.55 ? 'spin' : r < 0.65 ? 'cross' : 'lift';
  return r < 0.6 ? 'lift' : 'block';
}

// 電腦個性：在戰術選好的球路上再加自己的習慣
const PERS = [null,
  { name: '全能型', desc: '什麼都打、很均衡' },
  { name: '進攻型', desc: '有機會就殺、愛跳殺' },
  { name: '防守型', desc: '高遠球拉底線、很穩' },
  { name: '網前型', desc: '愛放網、搓球、吊網前' },
  { name: '花招型', desc: '假動作、勾對角、劈殺劈吊' },
  { name: '控制型', desc: '落點很準、把你拉到四個角落' }, // 生涯的玲司、景吾用
];
function pickPers() { cpu.pers = carNow ? CR.persAt(carNow.m, 0) : settings.pers > 0 ? settings.pers : 1 + Math.floor(Math.random() * 5); cpu2.pers = (carNow && carNow.m.pers2) || 1 + Math.floor(Math.random() * 5); mate.pers = 1; } // 雙打：第二個電腦隨機、隊友全能型
function persLabel() { const P = PERS[cpu.pers]; return P ? `對手：${P.name}${settings.stamina ? '' : `（${P.desc}）`}` : ''; } // 有體力條時只寫類型，免得疊到
function personalize(a, t) {
  const p = a.pers || 1, y = shuttle.p.y, myD = Math.abs(a.pos.z), r = Math.random(), k = t.key;
  const deep = () => rand(0.65, 1), short = () => rand(0, 0.45);
  if (p === 2) { // 進攻型
    if (['clear', 'aclear', 'fastdrop', 'slowdrop'].includes(k) && y >= 2.2 && myD < 5.6 && r < 0.45) return { ...t, key: y > 2.5 && r < 0.18 ? 'jumpsmash' : 'smash', depthFrac: rand(0.3, 1) };
    if (k === 'smash' && y > 2.5 && myD < 5 && r < (a === cpu && carNow && carNow.m.jumpy ? 0.65 : 0.3)) return { ...t, key: 'jumpsmash' }; /* 颯：愛跳殺 */
    if (k === 'lift' && myD < 2.6 && r < 0.4) return { ...t, key: 'push', depthFrac: deep() };
  } else if (p === 3) { // 防守型
    if (['smash', 'stick', 'jumpsmash'].includes(k) && r < 0.3) return { ...t, key: 'clear', depthFrac: deep() };
    if (['net', 'spin', 'cross'].includes(k) && r < 0.45) return { ...t, key: 'lift', depthFrac: deep() };
    return { ...t, errMul: 0.75 }; // 很穩：落點誤差小
  } else if (p === 4) { // 網前型
    if (['clear', 'aclear'].includes(k) && y >= 2.0 && r < 0.5) return { ...t, key: r < 0.25 ? 'slicedrop' : 'slowdrop', depthFrac: short() };
    if (['lift', 'push'].includes(k) && myD < 2.6 && y < 1.4 && r < 0.55) return { ...t, key: r < 0.25 ? 'spin' : 'net', depthFrac: short() };
  } else if (p === 5) { // 花招型
    const hold = r < 0.35;
    if (k === 'smash' && r < 0.5) return { ...t, key: 'slicesmash', hold, curve: rand(-0.4, 0.4) };
    if ((k === 'fastdrop' || k === 'slowdrop') && r < 0.55) return { ...t, key: 'slicedrop', hold, curve: rand(-0.4, 0.4) };
    if (k === 'net' && r < 0.45) return { ...t, key: 'cross', hold };
    return { ...t, hold };
  } else if (p === 6) { // 控制型（玲司）：球都送到離對手最遠的角落，很少失誤；少硬殺，對手被拉開了才出手
    const o = oppsOf(a)[0], oD = Math.abs(o.pos.z), ax = -Math.sign(o.pos.x || rand(-1, 1)) * rand(0.6, 0.95), out = Math.abs(o.pos.x) > 1.1 || oD > 4.6 || oD < 1.8, u = { ...t, aimX: ax, errMul: 0.95 };
    if (rand(0, 1) < 0.4) return t; // 不是每一球都拉到最遠（每球都拉，同級的對手一局都拿不到）
    if (['smash', 'jumpsmash', 'stick'].includes(k) && !out && r < 0.6) return { ...u, key: oD < 3.4 ? 'aclear' : 'fastdrop', depthFrac: oD < 3.4 ? deep() : short() };
    if (['clear', 'aclear', 'fastdrop', 'slowdrop'].includes(k)) return oD > 3.4 ? { ...u, key: r < 0.6 ? 'fastdrop' : 'slicedrop', depthFrac: short() } : { ...u, key: r < 0.6 ? 'aclear' : 'clear', depthFrac: deep() };
    return u;
  }
  return t;
}

// 戰術：看對手站哪裡，打空檔；對手在前就打後、在後就打前；有機會就殺
const FLAT = () => !globalThis.__rhythmOld; // 電腦多打平快球（2026-12-30：參考別人的羽球遊戲，來回比較緊湊）
function aiTactic(a, D) {
  const o = oppView(a), y = shuttle.p.y, r = Math.random();
  const myD = Math.abs(a.pos.z), oD = Math.abs(o.pos.z); // 離網距離
  const open = -Math.sign(o.pos.x || rand(-1, 1)); // 對手不在的那一邊
  const offX = Math.abs(o.pos.x) > 0.7; // 對手被拉開了
  const late = simT < (o.recoverUntil || 0) || Math.hypot(o.vel.x, o.vel.z) > 2; // 對手還在跑／剛落地
  const side = k => open * rand(k, 1);
  const deep = () => rand(0.65, 1), short = () => rand(0, 0.45);
  if (myD < 2.2 && y > 1.55) return { key: 'kill', aimX: side(0.3), depthFrac: Math.random() }; // 在網前、球比網高：撲
  if (y >= 2.0) {
    if (myD > 5.6) { // 自己在底線：殺不痛，打高遠或吊
      if (oD < 3.0) return { key: r < (FLAT() ? 0.5 : 0.7) ? 'clear' : 'aclear', aimX: side(0.5), depthFrac: deep() };
      if (oD > 4.2) return { key: r < 0.55 ? 'fastdrop' : 'slowdrop', aimX: side(0.4), depthFrac: short() };
      return { key: r < 0.45 ? 'clear' : r < 0.75 ? 'fastdrop' : 'slowdrop', aimX: side(0.5), depthFrac: r < 0.45 ? deep() : short() };
    }
    const chance = (y > 2.4 ? 0.45 : 0.25) + (offX || late ? 0.3 : 0) + (myD < 4 ? 0.15 : 0);
    if (r < chance) {
      if (y > 2.5 && myD < 5 && Math.random() < 0.3 * D.tactic) return { key: 'jumpsmash', aimX: side(0.5), depthFrac: rand(0.3, 1) };
      if (oD > 4.3) return { key: 'stick', aimX: side(0.4), depthFrac: rand(0.2, 0.8) }; // 對手在後場：點殺到他前面
      return { key: 'smash', aimX: offX ? side(0.6) : (Math.random() < 0.4 ? o.pos.x / 2.2 : side(0.5)), depthFrac: rand(0.3, 1) };
    }
    if (FLAT() && y < 2.5 && myD < 5 && r < 0.35) return { key: 'drive', aimX: side(0.5), depthFrac: Math.random() }; // 肩膀高度的球：平抽過去（來回緊湊一點）
    if (oD < 3.0) return { key: r < (FLAT() ? 0.65 : 0.5) ? 'aclear' : 'clear', aimX: side(0.5), depthFrac: deep() };
    if (oD > 4.2) return { key: r < 0.6 ? 'fastdrop' : 'slowdrop', aimX: side(0.4), depthFrac: short() };
    return { key: r < 0.4 ? 'fastdrop' : r < 0.7 ? 'aclear' : 'slowdrop', aimX: side(0.5), depthFrac: Math.random() };
  }
  if (y >= 1.0) {
    if (myD < 2.6 && y > 1.55) return { key: 'kill', aimX: side(0.3), depthFrac: Math.random() };
    if (myD < 2.6) { // 網前搶到高點：對手在後就回放網／搓球，對手在前就推或挑後場
      if (oD > 3.6 || late) return { key: r < 0.35 ? 'spin' : r < 0.75 ? 'net' : 'cross', aimX: side(0.4), depthFrac: short() };
      return { key: r < 0.5 ? 'push' : 'lift', aimX: side(0.5), depthFrac: deep() };
    }
    if (oD < 2.8) return { key: r < 0.5 ? 'push' : 'drive', aimX: side(0.5), depthFrac: deep() };
    if (oD > 4.2) return { key: 'block', aimX: side(0.4), depthFrac: short() };
    return { key: r < (FLAT() ? 0.75 : 0.6) ? 'drive' : 'block', aimX: side(0.5), depthFrac: Math.random() };
  }
  if (myD < 2.6) { // 網前低球
    const tight = shuttle.p.y > 0.6 && Math.abs(shuttle.p.z) < 1.0; // 球還貼著網：可以搓、勾
    if (oD > 3.8 || (late && oD > 3.2)) return { key: tight && r < 0.4 ? 'spin' : r < 0.75 ? 'net' : 'cross', aimX: side(0.4), depthFrac: short() };
    if (oD < 3.0) return { key: FLAT() && r < 0.4 && shuttle.p.y > 0.5 ? 'push' : 'lift', aimX: side(0.5), depthFrac: deep() }; // 對手在前：有時平推到後場
    return { key: r < 0.5 ? 'net' : 'lift', aimX: side(0.5), depthFrac: r < 0.5 ? short() : deep() };
  }
  return { key: oD > 4.0 ? 'block' : 'lift', aimX: side(0.5), depthFrac: oD > 4.0 ? short() : deep() };
}

// 電腦在起動時就決定這球要打什麼（真人也是先想好）；起跳只給殺球，挑球用挑球動作
function aiPreChoose(a) {
  const D = dOf(a), c = a.plan, pos = a.stand || a.pos;
  const saved = { y: shuttle.p.y, x: shuttle.p.x, z: shuttle.p.z }, savedPos = { ...a.pos };
  shuttle.p.y = c.y; shuttle.p.x = c.x; shuttle.p.z = c.z; a.pos.x = pos.x; a.pos.z = pos.z; // 用預測的擊球點和站位來想
  try { let t = !lesson && Math.random() < D.tactic ? aiTactic(a, D) : { key: aiChoose(a) }; if (!lesson) t = personalize(a, t); if (!lesson && D.atk) t = attackBias(a, t, D.atk); { const k = noRekill(a, t.key, c.y, c.t); if (k !== t.key) t = { ...t, key: k }; } a.preT = t; a.preKey = t.key; }
  finally { Object.assign(shuttle.p, saved); a.pos.x = savedPos.x; a.pos.z = savedPos.z; }
  if (Math.abs(c.z) < 0.6 && c.y < 0.9 && (a.preKey === 'lift' || a.preKey === 'push')) a.preKey = 'net'; // 貼網低球：放網
  if (a.preKey === 'jumpsmash' && skS(a) && SK.COMBOS[comboOf(a)]?.on === 'jump' && comboOf(a) === 'pow+jmp' && fireCombo(a, 'jump')) st(a).tenrai = 1;
  a.jumpH = a.preKey === 'jumpsmash' ? 0.6 + (st(a).tenrai ? 0.3 : 0) : Math.max(ATTACK_KEYS.has(a.preKey) ? clamp((c.y - 2.6) * 0.8, 0, 0.4) : 0, rearScissor(c));
  a.jumpH *= 1 - 0.25 * tiredOf(a); // 累了跳不高
  if (a.preKey === 'jumpsmash' && gOf(a) === 'm') a.jumpH += 0.05; // 男生跳得高一點
  if (a.jumpH > 0 && growTest) a.jumpH = Math.max(0.04, a.jumpH + 0.075 * gv(a, 'jmp'));
  if (a.preKey === 'lift' && ['net', 'bnet', 'under', 'bunder', 'side', 'bside'].includes(a.swingKind)) a.swingKind = a.swingKind[0] === 'b' ? 'blift' : 'lift';
  if (a.preKey === 'kill') { a.swingKind = relOf({ pos: a.stand || a.pos, side: a.side }, c).lat >= -0.15 ? 'kill' : 'bkill'; a.aimP = { x: c.x, y: c.y, z: c.z }; if (c.y > 2.3) { a.jumpH = clamp(c.y - 2.15, 0.12, 0.45); a.jumpRise = 0.2; } }
}
// 電腦也照「長短＝距離、快慢＝速度」打（2027-01-01 使用者同意）：對手退在後場就短殺、站前面就殺深；對手在前面就打又平又快的高遠，自己被拉開就打又高又慢的爭取回位。會不會看情況照級數
// 轉身跑到後場撈低球：踩到、撈完再蹬回來（影片 0.45～0.75 秒，遊戲 0.3 秒）
const rlHold = a => { const f = a.fw; if (O39() || !f || f.recover || !f.moves[f.moves.length - 1].long || !/^b?(under|side|lift|net)$/.test(a.swingKind || '')) return false; a.rlF = { f, until: simT + 0.34, fw0: null }; return true; };
const O39 = () => !!globalThis.__v14839; // 測試用：1.48.40 之前
const O38 = () => !!globalThis.__v14838; // 測試用：1.48.39 之前
const O37 = () => !!globalThis.__v14837; // 測試用：1.48.38 之前
const O36 = () => !!globalThis.__v14836; // 測試用：1.48.37 之前
const O35 = a => O34() || !!globalThis.__v14835 || globalThis.__ai35old === a.side; // 測試用：1.48.36 之前（__ai35old＝只有那一邊用舊的）
function aiSwipe(a, t, D, far) {
  if (lesson || O35(a)) return null;
  const S = SMLEN[t.key], oD = Math.abs(oppView(a).pos.z), smart = Math.random() < D.tactic;
  if (S) return { lenN: S[2] + S[3] * (!smart ? rand(0.4, 1) : oD > 4.2 ? rand(0.25, 0.55) : oD < 3.4 ? rand(0.75, 1) : rand(0.5, 1)) };
  if (!HILEN[t.key]) return null;
  const push = far > 0.65 || Math.abs(a.pos.x) > 1.5 || Math.abs(a.pos.z) > 5.9; // 自己被拉開
  return { lenN: 0.09 + 0.23 * clamp(0.25 + 0.75 * (t.depthFrac ?? 0.6) - 1.2 * (1 - D.pow), 0, 1), fastN: !smart ? rand(0.2, 0.6) : push ? rand(0, 0.25) : oD < 3.2 ? rand(0.65, 1) : rand(0.2, 0.7) };
}
const SHORT_KEYS = new Set(['fastdrop', 'slowdrop', 'slicedrop', 'block', 'net', 'spin', 'cross', 'stick', 'kill']);

// 進攻細調：+1 有機會就多殺（高遠、吊球改殺球），−1 少殺（殺球改高遠）
function attackBias(a, t, atk) {
  const y = shuttle.p.y, myD = Math.abs(a.pos.z), r = Math.random();
  if (atk > 0 && ['clear', 'aclear', 'fastdrop', 'slowdrop', 'slicedrop'].includes(t.key) && y >= 2.2 && myD < 5.6 && r < 0.35) return { ...t, key: 'smash', depthFrac: rand(0.3, 1) };
  if (atk < 0 && ['smash', 'jumpsmash', 'slicesmash'].includes(t.key) && r < 0.45) return { ...t, key: 'clear', depthFrac: rand(0.65, 1) };
  return t;
}
// 電腦要接這一球：先決定揮拍的種類、時間、要不要跨步
function aiTakeBall(b) {
  b.swingT = b.plan.t; b.low = b.plan.kind !== 'high'; b.jumpT = b.plan.t; b.jumpRise = 0.275; b.swingKind = strokeOf({ pos: b.stand, side: b.side }, b.plan); aiPreChoose(b);
  b.swKey = b.preKey;
  if (b.preKey !== 'jumpsmash' && !hiOld()) { const t0 = b.plan.t; lowerPlan(b); if (b.plan.t !== t0) { b.swingT = b.jumpT = b.plan.t; if (b.preKey !== 'kill') { b.swingKind = strokeOf({ pos: b.stand, side: b.side }, b.plan); b.jumpH = 0; } } } // 先照高點想好打什麼，再等球掉到打得到的高度
  b.contactP = { x: b.plan.x, y: b.plan.y, z: b.plan.z }; b.lungeAt = relOf({ pos: b.stand, side: b.side }, b.plan); b.lunge = b.plan.y < 2.2 && Math.hypot(b.plan.x - b.stand.x, b.plan.z - b.stand.z) > 0.8;
}
function aiTryHit(a) {
  a.plan = null;
  if (a.letGo || shuttle.lastHitter === a || (shuttle.lastHitter && shuttle.lastHitter.side === a.side)) return;
  const rc = reachOf(a, shuttle.p);
  if (!rc.ok) return; // 跑不到
  const late = a.lateK = a.readT ? Math.max(clamp((rc.d / rc.R - 0.72) / 0.28, 0, 1), globalThis.__noLow ? 0 : clamp((LOW_Y - shuttle.p.y) / 0.6, 0, 1)) : 0; if (a.readT) a.lateR = rc.d / rc.R; // 接吊球：站到位大約用到 0.7 倍的手長；越趕越要伸到極限（1＝指尖才搆到）；或是球已經掉很低才碰到（小腿高以下只能往上撈）
  const D = dOf(a), r = Math.random();
  let slip = false;
  let quality = r < D.perfect ? 'perfect' : r < 1 - D.poor ? 'good' : 'poor';
  if (shuttle.stun) quality = quality === 'perfect' ? 'good' : 'poor'; // 雷霆：震手
  if (rc.d / rc.R > 0.8 && quality === 'perfect') quality = 'good';
  if (window.__humanQ && a === me) quality = window.__humanQ === 'old' ? (rc.d / rc.R < 0.55 ? 'perfect' : rc.d / rc.R < 0.8 ? 'good' : 'poor') : humanQuality(rc.d, rc.R, shuttle.p.y); // 測試用：代打照玩家的品質規則
  if (late > 0.66) quality = 'poor'; else if (late > 0.2 && quality === 'perfect') quality = 'good';
  const gs = gdSmash(a); // 防守值
  if (gs === 'through') { a.preKey = a.preT = null; a.coolUntil = simT + 0.5; return; }
  if (gs === 'weak') { a.preKey = a.preT = null; const d = SHOTS.lift.depth; hit(a, 'lift', { quality: 'poor', aimX: clamp(-a.pos.x / 2.2, -0.5, 0.5) * 0.6, depthFrac: (rand(3.4, 4.3) - d[0]) / (d[1] - d[0]), power: 0.5, backhand: strokeOf(a, shuttle.p)[0] === 'b', errK: 0.3 }); gdCover(); return; }
  // 失手（§13.12）：球越快、伸得越遠越容易；級數越低越常發生
  if (!lesson) {
    const far = clamp((rc.d / rc.R - 0.5) / 0.5, 0, 1), vin = clamp((Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) - 10) / 18, 0, 1);
    if (Math.random() < D.miss * (0.32 + 0.8 * far + 1.1 * vin)) {
      if (Math.random() < 0.35 + 0.4 * vin) { a.preKey = a.preT = null; return; } // 揮空
      quality = 'poor'; slip = true;                                              // 打到框：勉強、亂飛
    }
  }
  const opp0 = oppView(a), dc = st(a).decoy, opp = dc ? { ...opp0, pos: { x: dc.x, z: dc.z } } : opp0; // 分身：以為你在殘影那裡
  const smart = Math.random() < D.tactic; // 打空檔的機率照級數（以前 4 級以上每球都打空檔）
  let aimX = smart ? -Math.sign(opp.pos.x || rand(-1, 1)) * rand(0.45, 1) : rand(-0.6, 0.6);
  if (Math.random() < D.backhand) aimX = -opp.side * rand(0.7, 1); // 打對手的反手邊
  const stroke = strokeOf(a, shuttle.p);
  let t = !lesson && Math.random() < D.tactic ? aiTactic(a, D) : { key: aiChoose(a), aimX, depthFrac: Math.random() };
  const pk = a.preKey, pt = a.preT; a.preKey = a.preT = null;
  const tightLow = Math.abs(shuttle.p.z) < 0.6 && shuttle.p.y < 0.9; // 球貼網又低：挑不深，改放網
  // 用起動時想好的球路（高度對得上才用），落點照現在對手的位置瞄
  if (pk && (SHOTS[pk].big && pk !== 'kill' ? shuttle.p.y >= 2.0 : true) && !(pk === 'kill' && shuttle.p.y < 1.0)) {
    t = { ...(pt && pt.key === pk ? pt : {}), key: pk, aimX, depthFrac: SHORT_KEYS.has(pk) ? rand(0, 0.45) : smart ? rand(0.55, 1) : rand(0.1, 1) };
  }
  if (dc) { const spec2 = SHOTS[t.key]; t = { ...t, aimX: clamp(dc.x / 2.2, -1, 1), depthFrac: spec2 ? clamp((Math.abs(dc.z) - spec2.depth[0]) / Math.max(0.1, spec2.depth[1] - spec2.depth[0]), 0, 1) : t.depthFrac }; }
  if (!lesson && mixedNow()) { // 混雙：高球多打到女生那一邊的後場、殺球常殺女生
    const w = oppsOf(a).find(b => gOf(b) === 'f'), mm = oppsOf(a).find(b => gOf(b) === 'm');
    if (w && mm) { if (['clear', 'aclear', 'lift'].includes(t.key) && Math.random() < 0.55) t = { ...t, aimX: Math.sign(w.pos.x || rand(-1, 1)) * rand(0.4, 0.9), depthFrac: rand(0.7, 1), toW: 1 };
      else if (['smash', 'jumpsmash', 'stick', 'slicesmash'].includes(t.key) && Math.random() < 0.4) t = { ...t, aimX: clamp(w.pos.x / 2.2, -1, 1), toW: 1 }; }
  }
  if (!lesson && !pk) t = personalize(a, t);
  if (!lesson && !pk && D.atk) t = attackBias(a, t, D.atk);
  if (tightLow && (t.key === 'lift' || t.key === 'push')) t = { ...t, key: Math.random() < 0.3 ? 'spin' : 'net', depthFrac: rand(0, 0.4) };
  { const k = noRekill(a, t.key, shuttle.p.y); if (k !== t.key) t = { ...t, key: k, depthFrac: rand(0.5, 1) }; }
  if (gdOn() && (a.side === me.side || Math.random() < D.tactic * 0.6)) { const b = oppsOf(a).find(broken), m = b && mateOf(b); if (m) { t = { ...t, aimX: -Math.sign(m.pos.x || rand(-1, 1)) * rand(0.6, 0.95) }; if (shuttle.p.y >= 2.2 && Math.random() < 0.8) t = { ...t, key: 'smash', ...(Math.random() < 0.5 ? { aimX: clamp(b.pos.x / halfW(), -0.9, 0.9) } : {}) }; } } // 對面破防：往空的那邊打（對手打你們這邊看級數，不是每次都抓得到）
  if (window.__dropMore && a === me && !DROP_KEYS.has(a.lastKey) && shuttle.p.y >= 2.2 && Math.random() < window.__dropMore) { const x = -Math.sign(opp.pos.x || rand(-1, 1)); t = { key: ['fastdrop', 'slicedrop', 'slowdrop'][Math.random() * 3 | 0], aimX: x * 0.8, depthFrac: 0.3 }; } // 測試用：代打多吊球
  if (late > 0.3 && !((NET3.has(t.key) || t.key === 'block') && Math.random() < lateNet(late, gdLv(a)))) t = { ...t, key: 'lift', depthFrac: 1 - 2.5 * late, lateK: late }; // 趕到才撈起來：多半只能挑高（偶爾硬放網），越趕、球越低挑得越淺（最短大約落在中場），給你進攻的機會
  const hold = !st(a).confuse && (t.hold ?? (a.pers === 5 && Math.random() < 0.3));
  hit(a, t.key, { ...aiSwipe(a, t, D, rc.d / rc.R), toW: t.toW, aimX: t.aimX, depthFrac: t.depthFrac, power: rand(0.6 + D.tactic * 0.25, 1) * D.pow, quality, backhand: stroke[0] === 'b', rth: stroke === 'rth', errK: D.err * (t.errMul || (a.pers === 3 ? 0.75 : 1)) * (slip ? 2.2 : 1), safe: slip ? 0 : 0.6 * Math.min(1, D.tactic / 0.6), hold, curve: t.curve });
}

const O29 = () => O28() || !!globalThis.__v14828; // 測試用：1.48.29 之前
const O28 = () => O27() || !!globalThis.__v14827; // 測試用：1.48.28 之前
const O27 = () => O26() || !!globalThis.__v14826; // 測試用：1.48.27 之前
const O26 = () => O25() || !!globalThis.__v14825; // 測試用：1.48.26 之前
// 反手頭頂往上滑＝反手高遠（2026-12-31 使用者：打不出反手高遠，都變成殺球）。以前只看高度，低於 2.8 公尺一律當殺球；反手頭頂都是來不及才打的，球幾乎都比那個低
const bhUp = (k, bh) => !O26() && !lesson && bh && (k === 'smash' || k === 'slicesmash') ? 'clear' : k;
function humanSwing(g, early) {
  if (phase === 'break' || simT < me.coolUntil) return;
  me.coolUntil = simT + 0.3;
  if (phase === 'serve' && serverActor === me && !settings.demo) {
    // 發球：往下滑＝短球（滑越長越深、斜滑選內外角）；點一下＝最短的貼線小球；往上滑＝高遠（快速一甩＝平快球）
    const sx = -Math.sign(me.pos.x || 1), short = g.dir === 'down' || g.type === 'tap';
    const ang = short || O18() ? undefined : svAng(g), key = short ? 'sserve' : ang !== undefined ? (ang < 41 ? 'fserve' : 'lserve') : (g.speedN || 0) > 3.2 ? 'fserve' : 'lserve';
    const tx = sx * clamp(1.3 + g.aimX * sx * 1.1, 0.25, 2.35); // 往右滑＝落點往右（發球一定要發到對角的發球區，所以只能在那一區裡左右調）
    const depthFrac = g.type === 'tap' ? 0 : short ? clamp(((g.lenN || 0) - 0.06) / 0.3, 0, 1) : g.depthFrac;
    doServe(me, key, { tx, depthFrac: ang !== undefined ? 0.6 : depthFrac, quality: 'good', serveAng: ang });
    return;
  }
  let lead = globalThis.__rhythmOld || Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) > 12 ? 0.05 : 0.08; // 滑完到擊球：快球 0.05 秒、慢球 0.08 秒（揮拍看得到、球只多飛十幾公分）
  const slow = lead === 0.08; me.swingT = simT + lead;
  me.low = shuttle.p.y < 1.6;
  me.swingKind = strokeOf(me, shuttle.p);
  me.contactP = { x: shuttle.p.x, y: shuttle.p.y, z: shuttle.p.z };
  me.lungeAt = relOf(me, shuttle.p);
  me.lunge = shuttle.p.y < 2.2 && Math.hypot(shuttle.p.x - me.pos.x, shuttle.p.z - me.pos.z) > 0.8;
  // 起跳＝要殺球：先用手勢判斷會打出什麼球，不是殺球就不跳
  const y0 = shuttle.p.y, zone0 = y0 >= TOP_Y ? 'top' : y0 >= 2.2 ? 'high' : y0 >= 1.0 ? 'mid' : 'low';
  let k0 = bhUp(classify(g, zone0, Math.abs(shuttle.p.z) < 2.6, y0), me.swingKind === 'bover');
  me.jumpH = Math.max(ATTACK_KEYS.has(k0) ? clamp((y0 - 2.6) * 0.8, 0, 0.4) : 0, y0 >= 2.3 && g.dir === 'up' ? rearScissor(shuttle.p) : 0);
  if (k0 === 'jumpsmash') me.jumpH = 0.75; // 跳殺
  me.swKey = k0; const r0 = reachInfo();
  if (k0 === 'lift' && !globalThis.__rhythmOld && ['net', 'bnet', 'under', 'bunder', 'side', 'bside'].includes(me.swingKind)) { me.swingKind = me.swingKind[0] === 'b' ? 'blift' : 'lift'; if (slow && me.swingKind === 'lift' && !globalThis.__noMocap) lead = 0.12; } // 挑球：真人從後引到擊球要 0.1 秒，慢球多留一點；一滑就用挑球的動作（以前先做放網的動作，擊球後才換）
  if (k0 === 'kill') me.swingKind = me.lungeAt.lat >= -0.15 ? 'kill' : 'bkill'; // 撲球動作
  const kp = me.plan && me.plan.kind === 'mid' && me.plan.y > 1.55 && Math.abs(me.plan.z) < 2.3 && shuttle.lastHitter !== me;
  let waitKill = 0;
  if (kp && g.dir === 'up' && !g.crouch) { // 撲球機會、提早往上滑：等球到撲球點再出手
    const early = me.plan.t - simT;
    if (early > 0.05 && early < 0.8) { waitKill = early; k0 = 'kill'; me.contactP = { x: me.plan.x, y: me.plan.y, z: me.plan.z }; me.lungeAt = relOf(me, me.plan); me.swingKind = me.lungeAt.lat >= -0.15 ? 'kill' : 'bkill'; me.lunge = true; }
  }
  if (k0 === 'kill') me.aimP = waitKill ? { x: me.plan.x, y: me.plan.y, z: me.plan.z } : { ...shuttle.p }; // 手臂和拍子要對準的點
  const killJump = k0 === 'kill' && me.aimP && me.aimP.y > 2.3; // 高的撲球：往前小跳、在最高點撲
  if (g.dir === 'up' && g.crouch && k0 !== 'jumpsmash') { // 先下再上＝起跳＝要殺：不管球在哪都跳（球不在就揮空）
    k0 = 'jumpsmash'; me.jumpH = 0.6; me.swingKind = 'over';
  }
  // 起跳要時間：手指放開才蹬地，升到最高點時才擊球（跳殺 0.18 秒、一般殺球小跳 0.1 秒）
  me.jumpH *= 1 - 0.25 * tiredOf(me); // 累了跳不高
  if (k0 === 'jumpsmash' && gOf(me) === 'm') me.jumpH += 0.05; // 男生跳得高一點
  if (killJump) me.jumpH = clamp(me.aimP.y - 2.15, 0.12, 0.45);
  if (me.jumpH > 0) me.jumpH = Math.max(0.04, me.jumpH + 0.075 * gv(me, 'jmp')); // 彈跳能力
  if (k0 === 'jumpsmash' && fireCombo(me, 'jump') === 'pow+jmp') { me.jumpH += 0.3; st(me).tenrai = 1; } // 天雷
  const rise = killJump ? Math.max(0.15, waitKill) : me.jumpH > 0 ? (k0 === 'jumpsmash' ? 0.18 : 0.1) : lead;
  me.jumpRise = Math.max(0.05, rise); me.jumpT = simT + rise; me.swingT = simT + Math.max(rise, waitKill);
  pending = { t: simT + Math.max(0.05, rise, waitKill), g, k0, st: mvS && mvS.over ? 1 : 0 };
  if (!hiOld() && !waitKill && k0 !== 'jumpsmash' && k0 !== 'kill' && ['over', 'rth', 'bover'].includes(me.swingKind)) {
    const pts = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.6).pts, q0 = pts.find(q => simT + q.t >= pending.t), q1 = q0 && q0.y > HIT_Y && q0.y <= TOP + me.jumpH + (st(me).hang ? 0.1 : 0) && pts.find(q => q.t >= q0.t && q.y <= HIT_Y);
    if (q1 && q1.t <= 0.32 && reachOf(me, q1).ok) { pending.y0 = q0.y; pending.t = simT + q1.t; me.swingT = pending.t; }
    if (!q0 || q0.y <= TOP) me.jumpH = 0; // 沒有先下拉再上滑（跳殺），腳就不離地
  }
  if (!v87() && !waitKill && k0 !== 'kill' && ['over', 'rth', 'bover'].includes(me.swingKind)) planOver(k0, early);
  if (!waitKill && !globalThis.__rhythmOld && !(pending.warp && !globalThis.__v1489)) { /* planOver 已經算好（球會掉快一點），不要用原速再蓋掉 */ // 球還會再飛 0.05～0.18 秒才打到：手臂要對準「那時候」的球，不是現在的球（以前擊球那一刻會跳一下）
    const q = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.5).pts.find(q => simT + q.t >= pending.t);
    if (q) { me.contactP = { x: q.x, y: q.y, z: q.z }; me.lungeAt = relOf(me, q); me.lunge = q.y < 2.2 && Math.hypot(q.x - me.pos.x, q.z - me.pos.z) > 0.8; }
    if (q && q.y < 2.2 && !globalThis.__v14810 && me.jumpH <= 0 && LOWKINDS.has(me.swingKind)) { // 平快球：滑的當下球可能還在網前，用「打到那一刻」的位置決定動作，不要擊球那格才從放網換成接殺
      const k = classify(g, zoneOf(q.y), Math.abs(q.z) < 2.6, q.y), s = strokeOf(me, q); if (k !== 'kill' && LOWKINDS.has(s)) { me.swKey = k; me.swingKind = k === 'lift' ? (s[0] === 'b' ? 'blift' : 'lift') : s; }
    }
  }
  if (!O18() && k0 !== 'jumpsmash' && k0 !== 'kill' && !(me.jumpH > 0.05) && phase === 'rally' && me.contactP) { // 會打出花式：從滑的那一刻就做花式的動作
    const rc = reachOf(me, me.contactP), f = fancyOf({ dh: rc.d, R: rc.R, y: me.contactP.y, lat: rc.lat, fwd: rc.fwd }); if (f) { me.swingKind = f; me.dive = null; }
    const near = f === 'dive' && !O26() ? noDive() : null; // 很近的球不要撲（2026-12-31 使用者）
    if (near) { const { q, pos } = near, s = strokeOf({ pos, side: me.side }, q), k = classify(g, zoneOf(q.y), Math.abs(q.z) < 2.6, q.y); pending.t = me.swingT = simT + q.t; me.swKey = k; me.swingKind = k === 'lift' && LOWKINDS.has(s) ? (s[0] === 'b' ? 'blift' : 'lift') : s; me.contactP = { x: q.x, y: q.y, z: q.z }; me.lungeAt = relOf({ pos, side: me.side }, q); me.lunge = q.y < 2.2 && Math.hypot(q.x - pos.x, q.z - pos.z) > 0.8; }
    else if (f === 'dive' && !me.pendingRecover) { // 魚躍：手指一滑就撲出去，伸到最長的那一刻打到球（以前先打到球、人才飛出去，拍子離球 1 公尺多）
      const q = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.4).pts.find(q => q.t >= (O21() ? 0.16 : 0.24) || q.y < (O21() ? 0.18 : 0.32) && q.t >= (O21() ? 0 : 0.14) || q.y < 0.12);
      if (q && q.y > 0.08) { pending.t = me.swingT = simT + Math.max(0.05, q.t); pending.dive = 1; me.contactP = { x: q.x, y: q.y, z: q.z }; me.lungeAt = relOf(me, q); me.lunge = true; me.fw = null; me.vel = { x: 0, z: 0 }; me.recoverUntil = pending.t; startDive(me); me.dive.pre = 1; me.dive.tc = pending.t - simT; }
    }
  }
  if (online() && me.jumpH > 0) N.send('pre', { slot: me.slot, pn: NETM.pn, t: N.hostNow(), rise: me.jumpRise, jumpH: me.jumpH });
  netSendSk();
}

// 頭上的球（2026-12-30 使用者：為甚麼不是我手指滑的時候就打）：手指一往上滑就開始揮、放開後最多約 0.12 秒擊球。
// 球要掉到拍子搆得到的高度才打（HIT_Y），差的那一點時間讓球稍微掉快一些（pending.warp），不讓人空等
const LOWKINDS = new Set(['net', 'bnet', 'under', 'bunder', 'side', 'bside', 'lift', 'blift']);
const v88 = () => globalThis.__rhythmOld || globalThis.__v1488;
const v87 = () => globalThis.__rhythmOld || globalThis.__v1487;
let earlyUsed = false;
const HIT_J = 2.7; // 跳殺：跳起來打得到的高度
const zoneOf = y => (y >= TOP_Y ? 'top' : y >= 2.2 ? 'high' : y >= 1.0 ? 'mid' : 'low');
const ptAt = (pts, t) => pts.find(q => q.t >= t) || pts[pts.length - 1];
function setContact(w, R, q) { // w＝照原本的速度還要多久、R＝實際幾秒後打
  pending.t = simT + R; pending.warp = w / R; me.swingT = me.jumpT = pending.t; me.swRe = (me.swRe || 0) + 1;
  me.contactP = { x: q.x, y: q.y, z: q.z }; me.lungeAt = relOf(me, q); me.lunge = false;
}
function planOver(k0, early) {
  const j = k0 === 'jumpsmash', pts = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.7).pts, top = TOP + me.jumpH + (st(me).hang ? 0.1 : 0);
  const min = j ? 0.18 : early ? 0.1 : Math.min(0.1, pending.t - simT), y0 = ptAt(pts, 0.08).y;
  pending.over = shuttle.p.y >= 2.2; pending.y0 = Math.max(y0, 2.2);
  if (!early && y0 > top) { pending.y0 = undefined; return; } // 球還太高就滑：照舊揮空
  const q = pts.find(q => q.t >= min && (q.vy >= 0 ? false : q.y <= (j ? HIT_J : HIT_Y))) || ptAt(pts, min), w0 = j && pending.st && q.t <= min && q.y < 2.3 ? [...pts].reverse().find(p => p.t <= min && p.y >= 2.3) || ptAt(pts, min * 0.45) : null, w = w0 ? Math.max(min * 0.45, w0.t) : q.t; // 跳殺起跳要 0.18 秒：開始滑的時候球還在頭上，就讓球掉慢一點（最慢約一半）等人跳到，不會變成平抽
  if (!reachOf(me, q).ok) { if (!pending.over || !reachOf(me, ptAt(pts, min)).ok) return; }
  const cap = early ? 0.2 : 0.1, R = Math.max(min, w <= cap ? w : cap + (w - cap) * (early ? 0.5 : 0.25));
  if (early) { pending.early = 1; pending.pts = pts; pending.t0 = simT; }
  if (!j) me.jumpH = 0;
  if (!j && !early && !globalThis.__v14810 && pending.g && pending.g.dir === 'up') me.swKey = bhUp(classify(pending.g, zoneOf(pending.y0), Math.abs(shuttle.p.z) < 2.6, pending.y0), me.swingKind === 'bover'); // 身體照最後真的會打出去的球種擺（以前打到那一刻才從高遠換成殺球）
  setContact(w, R, w0 ? ptAt(pts, w) : q); pending.wT = w; me.jumpRise = Math.max(0.05, j ? 0.18 : R);
}
// 手指「開始動」那一刻的球（2027-01-02）：滑得慢的時候，滑完球已經掉低了，殺球會變挑球、跳殺會變平抽。球種改看開始滑的時候
let mvS = null; // { t, y, over }
function mvTrack(pts) {
  if (!pts || O37()) { mvS = null; return; }
  const a = pts[0], b = pts[pts.length - 1]; if (mvS || Math.hypot(b.x - a.x, b.y - a.y) < 10) return;
  const on = phase === 'rally' && !shuttle.held && shuttle.lastHitter && shuttle.lastHitter.side !== me.side && shuttle.p.z > 0.02 && !shuttle.netFault;
  mvS = { t: simT, y: shuttle.p.y, over: on && shuttle.p.y >= 2.2 };
}
// 球到了、手指還沒滑完：照手指的速度（先加快、再慢下來）推算本來會滑多長、多久
function restOf(pts) {
  const n = pts.length - 1; let i0 = 0; for (let i = 0; i <= n; i++) if (pts[i].y >= pts[i0].y) i0 = i;
  const L = pts[i0].y - pts[n].y, T = pts[n].t - pts[i0].t; if (L <= 0 || T < 24) return null;
  const vAt = i => { let j = i; while (j > i0 && pts[i].t - pts[j].t < 24) j--; const dt = pts[i].t - pts[j].t; return dt > 0 ? (pts[j].y - pts[i].y) / dt : 0; };
  let vp = 0; for (let i = i0 + 1; i <= n; i++) vp = Math.max(vp, vAt(i)); const r = clamp(vAt(n) / (vp || 1), 0, 1);
  const u = r > 0.96 ? 0.5 : 0.5 + 0.5 * Math.sqrt(1 - Math.sqrt(r)), s = u * u * u * (10 - 15 * u + 6 * u * u); return { k: Math.min(2, 1 / s), t: Math.min(2, 1 / u) };
}
// 手指還在滑：已經看得出是往上、球也快到了，就先開始揮
function tryEarly(pts) {
  if (v87() || hiOld() || settings.demo || drill || phase !== 'rally' || pending || simT < me.coolUntil || pts.length < 3) return;
  const H = swipeCv.clientHeight; let g = analyze(pts, swipeCv.getBoundingClientRect()); const last = pts[pts.length - 1], p2 = pts[pts.length - 3];
  if (mvS && mvS.over && H && !(g.dir === 'up' && g.crouch)) { // 先往下拉、手指一往回滑就起跳（不用等滑出一段），跳起來要時間
    let q = pts[0]; for (const p of pts) if (p.y >= q.y) q = p; const lo = q.y; if (lo - pts[0].y >= 0.08 * H && lo - last.y >= 0.03 * H && Math.abs(last.x - q.x) < lo - last.y /* 吊球結尾的小回彈、往旁邊勾都不算 */) g = { ...g, type: 'swipe', dir: 'up', crouch: true, hook: false, curve: 0, lenN: 0.15, rawL: 0.15, power: 0.75, depthFrac: 0.6 };
  }
  if (g.type !== 'swipe' || g.dir !== 'up' || (g.rawL ?? g.lenN) < (mvS && mvS.over ? 0.035 : 0.07) || last.y > p2.y || !H) return;
  const lo = mvS && mvS.over ? (g.crouch ? 1.45 : 1.75) : 2.2; // 開始滑的時候球還在頭上：現在掉到胸口以上都還算頭上的球
  if (shuttle.held || shuttle.lastHitter === me || !shuttle.lastHitter || shuttle.lastHitter.side === me.side || shuttle.p.z <= 0.02 || shuttle.netFault || shuttle.p.y < lo) return;
  const f = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.7).pts, a = ptAt(f, 0.1), b = ptAt(f, 0.2), c = ptAt(f, g.crouch ? 0.18 : 0.1);
  if (a.y < lo || a.vy >= 0 || b.y > TOP + (g.crouch ? 0.4 : 0) || !['over', 'rth', 'bover'].includes(strokeOf(me, { ...a, y: Math.max(a.y, lo < 2.2 ? 2.2 : 0) }))) return; // 太低的、還太高的：等手指放開照原本的方式判斷
  if (Math.abs(a.z) < 2.6 && !g.crouch) return; // 網前撲球照原本的
  if (!reachOf(me, { ...c, y: Math.min(c.y, TOP) }).ok) return;
  humanSwing(g, 1); if (pending && pending.early) earlyUsed = true;
}
// 手指放開（g）或球已經到了（g＝null，用滑到現在的軌跡）：定下方向、力道、球種
function endEarly(g) {
  const P = pending, at = simT - P.t0, R0 = P.t - simT;
  if (!g && swipePts && swipePts.length > 1) { g = analyze(swipePts, swipeCv.getBoundingClientRect(), 60); const R = O37() || g.type !== 'swipe' || g.dir !== 'up' ? null : restOf(swipePts); if (g.type !== 'swipe') g = P.g; else if (R) { const L = calLen((g.rawL ?? g.lenN) * R.k), V = calSpd((g.rawV ?? g.speedN) * R.k / R.t); g = { ...g, lenN: L, speedN: V, power: clamp(0.55 + 0.45 * V / 4, 0.55, 1), depthFrac: clamp(0.55 + (L - 0.15), 0.35, 1) }; } else if (g.dir === 'up') g = { ...g, depthFrac: clamp(g.depthFrac + Math.min(0.15, g.speedN * 0.05), 0.35, 1), lenN: g.lenN + Math.min(0.08, g.speedN * 0.03) }; } // 還在滑：把還沒滑完的那一點補上
  if (g) P.g = P.k0 === 'jumpsmash' ? { ...g, crouch: true } : { ...g, crouch: false };
  P.early = 0;
  if (P.k0 === 'jumpsmash') return;
  P.y0 = Math.max(2.2, Math.min(3.39, ptAt(P.pts, (mvS ? Math.max(0, Math.min(at, mvS.t + 0.12 - P.t0)) : at) + 0.08).y)); P.k0 = me.swKey = bhUp(classify(P.g, zoneOf(P.y0), Math.abs(shuttle.p.z) < 2.6, P.y0), me.swingKind === 'bover');
  const w = R0 * P.warp, R = Math.min(R0, w <= 0.1 ? w : 0.1 + (w - 0.1) * 0.25);
  if (R0 - R > 0.008) setContact(w, Math.max(0.02, R), me.contactP);
}

// 球在打得到的範圍內就能打；擊球那一刻球的高度決定是哪一類球
const REACH = 1.0, TOP = 3.4; // 3.4 m＝170 cm 選手跳起來打得到的高度
function reachInfo() {
  if (phase !== 'rally' || shuttle.lastHitter === me || (shuttle.lastHitter && shuttle.lastHitter.side === me.side) || shuttle.held || shuttle.p.z <= 0.02 || shuttle.netFault) return null;
  const y = shuttle.p.y, rc = reachOf(me, shuttle.p);
  return { dh: rc.d, R: rc.R, y, ok: rc.ok, lat: rc.lat, fwd: rc.fwd, zone: y >= TOP_Y ? 'top' : y >= 2.2 ? 'high' : y >= 1.0 ? 'mid' : 'low' };
}
// 擊球品質：頭上的球看離身體多近；腰部以下要伸拍跨步，球本來就在 1 公尺外，所以看有沒有跑到位（2026-12-02 使用者要求：網前和低球也打得出完美）
function humanQuality(dh, R, y, g = 0) {
  const q = Math.min(1, dh / R);
  if (y >= 2.2) return q < 0.55 + 0.08 * g ? 'perfect' : q < 0.8 ? 'good' : 'poor';
  const ex = globalThis.__rhythmOld ? 0 : 0.2; // 站得比較遠了，標準跟著放寬
  return dh < PERF_LOW + ex + 0.08 * g ? 'perfect' : q < 0.8 || dh < 1.2 + ex ? 'good' : 'poor';
}
const PERF_LOW = 1.05;
const ATTACK_KEYS = new Set(['smash', 'jumpsmash', 'stick', 'slicesmash']);
const NOPULL_KEYS = new Set(['clear', 'lift', 'smash', 'stick', 'slicesmash']);
// 花式（背後、胯下、魚躍）：同一套判斷，擊球時用、球還沒到之前也用（2026-12-31：以前擊球那一刻才決定，動作會突然變）
function startDive(a) {
  if (!O19()) { // 影片（o-3CgkktuO4）往旁邊救球：整個人轉向球、胸口朝下撲出去，不是側躺；起身時再轉回面向網
    const L = a.lungeAt, s = a.side, dl = Math.hypot(L.lat, L.fwd) || 1, yaw = clamp(Math.atan2(-L.lat, L.fwd), -1.75, 1.75), lr = O22() || Math.abs(yaw) < 0.6 ? 0 : Math.sign(yaw); // lr：1＝往左（反手）、-1＝往右
    a.dive = { from: { ...a.pos }, dir: { x: L.lat / dl * s, z: -L.fwd / dl * s }, len: O21() ? clamp((dl - 1.3) / 0.59, 0.7, 1.9) : lr ? clamp((dl - (globalThis.__dg ?? (lr > 0 ? 1.12 : 1.05))) / (lr > 0 ? 0.5 : 0.45), 0.7, 2.3) : clamp((dl - (globalThis.__dg ?? 1.2)) / 0.54, 0.7, 2.0), yaw, lr, t0: simT, side: 0 }; return;
  }
  const L = a.lungeAt, yawD = clamp(Math.atan2(-L.lat, Math.max(0.2, L.fwd)), -1.3, 1.3), s = a.side, dir = { x: -Math.sin(yawD) * s, z: -Math.cos(yawD) * s }; let len = clamp(Math.hypot(L.lat, L.fwd) - 0.45, 0.6, 1.3);
  const sideD = Math.abs(L.lat) > Math.max(0.25, L.fwd) * 0.8; if (sideD) { len = clamp(Math.hypot(L.lat, L.fwd) - 0.3, 0.6, 1.9); const dl = Math.hypot(L.lat, L.fwd) || 1; dir.x = L.lat / dl * s; dir.z = -L.fwd / dl * s; }
  a.dive = { from: { ...a.pos }, dir, len, yaw: sideD ? clamp(yawD * 0.25, -0.35, 0.35) : yawD, t0: simT, side: sideD ? Math.sign(L.lat) : 0 };
}
// 手指滑的時候人可能還在跑：照現在的步伐，球落地前（最多 0.4 秒內）搆不搆得到？搆得到就等一下正常打，不用撲
const DIVE_GAP = 0.15; // 差不到 15 公分：手伸長一點就好
const diveR = r => (r.y < 1.4 ? Math.max(r.R, 1.6) : r.R) + DIVE_GAP; // 腰部以下 1.75 公尺內：跨步就打得到
function noDive() {
  for (const q of simulate({ ...shuttle.p }, { ...shuttle.v }, 0.45).pts) { if (simT + q.t < pending.t) continue; if (q.t > 0.4 || q.y < 0.15) break; if (q.z * me.side < 0.02) continue;
    const pos = (me.fw && bodyAt(me.fw, Math.min(simT + q.t, me.fw.end))) || me.pos, rc = reachOf({ ...me, pos }, q); if (q.y <= TOP && rc.d <= diveR({ R: rc.R, y: q.y }) - 0.06) return { q, pos: { x: pos.x, z: pos.z } }; }
  return null;
}
function fancyOf(r) {
  if (!O26() && r.dh > r.R && r.dh <= diveR(r)) return null;
  if (r.dh > r.R) return r.dh <= r.R + 0.9 && r.y < 1.4 ? 'dive' : null;
  if (r.y < 0.75 && r.fwd < 0.05 && Math.abs(r.lat) < 0.45) return 'tweener';
  return r.lat < -0.2 && r.fwd < -0.05 && r.y > 0.6 && r.y < 1.9 ? 'behind' : null;
}
// 球大約什麼時候、在身體的哪裡打到：照現在的跑法看會不會用到花式
function fancyAhead(a) {
  if (O18() || auto(a) || lesson || phase !== 'rally' || !a.plan || a.letGo || (a.jumpH || 0) > 0.05 || shuttle.held || !shuttle.lastHitter || shuttle.lastHitter.side === a.side || a.plan.t - simT > 0.5 || a.plan.t - simT < -0.6) return (a.fcy = null);
  const F = a.fcy; if (F && simT - F.at < 0.033) return F.k;
  const t = Math.max(a.plan.t, simT + 0.12), q = simulate({ ...shuttle.p }, { ...shuttle.v }, 0.7).pts.find(p => simT + p.t >= t); let k = null;
  if (!O25() && a.plan.t - simT < 0.12 && !(F && (F.k || F.want))) return null; // 球都到了（或已經過去）才發現在胯下、背後：來不及轉身了，不要突然轉一圈又轉回來
  if (q && q.y > 0.1) { const b = (a.fw && bodyAt(a.fw, Math.min(t, a.fw.end))) || a.pos, rc = reachOf({ ...a, pos: b }, q); k = fancyOf({ dh: rc.d, R: rc.R, y: q.y, lat: rc.lat, fwd: rc.fwd }); }
  const c = F && F.want === k ? F.c + 1 : 1; a.fcy = { at: simT, want: k, c, k: c >= 2 ? k : F ? F.k : null }; // 連續兩次都一樣才換，不要來回跳
  return a.fcy.k;
}
function humanTryHit(sw) {
  const r = reachInfo();
  if (!r) { popup('揮空', '球還沒過來', '#ddd'); return; }
  if (r.y > TOP + (me.jumpH || 0) + (st(me).hang ? 0.1 : 0)) { popup('揮空', '球還太高，等它掉下來', '#ddd'); return; }
  if (r.y < 0.08) { popup('揮空', '球已經落地', '#ddd'); return; }
  // 花式：魚躍救球（比打得到的範圍再遠一點、而且是低球）
  let fancy = null;
  const jumped = sw.k0 === 'jumpsmash' && me.jumpH > 0.05; // 起跳了：一定是進攻球，不做花式救球
  if (r.dh > r.R && (O26() || sw.dive || r.dh > diveR(r))) {
    if (!jumped && r.dh <= r.R + 0.9 + (sw.dive ? 0.3 : 0) && r.y < 1.4 + (sw.dive ? 0.2 : 0)) fancy = 'dive';
    else { popup('揮空', '球離你太遠', '#ddd'); return; }
  }
  if (!O18()) { if (sw.dive) fancy = 'dive'; else if (!jumped && !fancy) fancy = fancyOf(r); }
  else if (jumped) { /* 起跳中不觸發胯下、背後 */ }
  else if (!fancy && r.y < 0.75 && r.fwd < 0.05 && Math.abs(r.lat) < 0.45) fancy = 'tweener'; // 胯下球：很低、球已在身體正下方或身後
  else if (!fancy && r.lat < -0.2 && r.fwd < -0.05 && r.y > 0.6 && r.y < 1.9) fancy = 'behind'; // 背後接球：球跑到身後左側
  let quality = humanQuality(r.dh, r.R, r.y, gv(me, 'tec'));
  if (fancy) quality = fancy === 'dive' ? 'poor' : quality === 'perfect' ? 'good' : quality;
  if (r.zone !== 'low' && r.zone !== 'mid' && r.fwd < -0.35 && quality === 'perfect') quality = 'good'; // 球跑到身後：被壓了
  const stroke = strokeOf(me, shuttle.p);
  if (shuttle.tumble && quality === 'perfect') quality = 'good';
  if (shuttle.stun) quality = quality === 'perfect' ? 'good' : 'poor'; // 對手的雷霆
  const yK = sw.y0 ?? r.y, zoneK = yK >= TOP_Y ? 'top' : yK >= 2.2 ? 'high' : yK >= 1.0 ? 'mid' : 'low'; // 等球掉下來才打的：照滑的那一刻的高度決定球路（手感跟以前一樣）
  let key = classify(sw.g, zoneK, Math.abs(shuttle.p.z) < 2.6, yK); // 網前與否看球的位置（人可能還在跑）
  if (!fancy && ATTACK_KEYS.has(sw.k0) && me.jumpH > 0.05 && r.y >= 1.8) key = sw.k0; // 人在空中：照起跳時的殺球打
  if ((sw.over || sw.st) && !fancy && key === 'lift' && r.y >= (sw.st ? 1.35 : 1.5)) key = 'smash'; if (!fancy) key = bhUp(key, stroke === 'bover' || me.swingKind === 'bover'); // 滑的時候球還在頭上：打出去就是殺球，不會因為晚了一點變成挑球
  if (jumped) key = r.y >= (sw.st ? 1.35 : 1.5) ? 'jumpsmash' : 'drive'; // 起跳＝殺：球夠高就跳殺，太低就平快抽過去（絕不變挑球）
  if (!fancy && sw.k0 === 'kill' && r.y >= 1.3 && sw.g.dir === 'up') key = 'kill'; // 滑的那一刻球比網高＝撲球（不因為晚 0.05 秒變挑球）
  if (!fancy && key === 'kill' && r.y < 1.56 && !v88()) key = r.y < 1.42 ? 'lift' : 'push'; // 已經掉到網帶以下：壓不下去（以前會變成不高不低的怪球），改成推後場；再低就挑
  if (fancy) key = sw.g.dir === 'down' || sw.g.type === 'tap' ? (r.y < 1.0 ? 'net' : 'block') : 'lift'; // 花式只能救回去：放小球或挑高
  hit(me, key, { aimX: sw.g.aimX, tap: sw.g.type === 'tap', depthFrac: sw.g.depthFrac, lenN: sw.g.lenN, power: sw.g.power, quality, hold: sw.g.hold,
                 curve: sw.g.curve, y: r.y, backhand: stroke[0] === 'b', rth: stroke === 'rth', fancy });
}

const flight = []; // 鷹眼重播用：最近 1.5 秒的球路
function resolveLanding() {
  const s = shuttle, h = s.lastHitter;
  if (!h) return;
  if (h === me && !s.netFault && s.p.z < 0 && !window.__recording && !(NETM && NETM.force)) landFx(netLookMe() ? netLookMe().land : SH.equipped(shop, career, 'land').eff, s.p.x, s.p.z);
  else if (h !== me && online() && h.netLook && h.netLook.land && !s.netFault && (s.p.z >= 0 ? 1 : -1) !== h.side && !NETM.force) landFx(h.netLook.land, s.p.x, s.p.z); // 別人的落地特效
  else if (h !== me && npcLk(h) && npcLk(h).land && !s.netFault && (s.p.z >= 0 ? 1 : -1) !== h.side && !window.__recording) landFx(npcLk(h).land, s.p.x, s.p.z); // 電腦球員的落地特效

  if (lesson) { if (lesson.L) machineLanded(); else lessonLanded(); return; }
  const landSide = s.p.z >= 0 ? 1 : -1;
  if (online() && landSide !== me.side && !NETM.force && !s.netFault && landSide !== h.side) { phase = 'netwait'; phaseT = simT + 1.5; return; } // 連線：只有球落地那一邊知道最後有沒有打到
  let winner, reason;
  if (s.netFault) { winner = other(h); reason = '掛網'; }
  else if (landSide === h.side) { winner = other(h); reason = '沒過網'; }
  else if (inBounds(s.p.x, s.p.z, landSide, s.serve, s.serveX)) { winner = h; reason = '落地得分'; }
  else if (s.serve && Math.abs(s.p.z) < COURT.shortLine && Math.abs(s.p.x) <= halfW()) { winner = other(h); reason = '發球沒過前發球線'; }
  else if (s.serve && Math.abs(s.p.x) <= halfW() && Math.abs(s.p.z) > serveLong() && Math.abs(s.p.z) <= COURT.halfL) { winner = other(h); reason = '發球太長（超過雙打後發球線）'; }
  else if (s.serve && Math.abs(s.p.x) <= halfW() && Math.abs(s.p.z) <= COURT.halfL) { winner = other(h); reason = '發球發錯區（要發到對角）'; }
  else { winner = other(h); reason = '出界'; }
  const lc = !s.netFault ? lineCall(s.p.x, s.p.z, s.serve, s.serveX, reason === '落地得分') : null;
  // 挑戰制：很近的球先由線審喊（偶爾看錯），輸的一方可以挑戰、看鷹眼
  if (lc && landSide !== h.side && Math.abs(lc.m) < 0.08 && settings.hawk === 2) { lineJudge(lc, h, winner, reason); return; }
  point(winner, reason);
  // 鷹眼：落在對面場、離線 8 公分以內（很近的界內球或界外球）→ 鏡頭切過去看
  if (lc && landSide !== h.side && Math.abs(lc.m) < 0.08 && settings.hawk === 1 && phase === 'point') startHawk(lc, reason === '落地得分');
}

// ---------------- 挑戰制（線審＋鷹眼）----------------
// 正式規則：每局每邊挑戰「失敗」2 次就不能再挑戰（成功不扣）；換局重算
let call = null;
const chFail = { 0: 0, 1: 0 };
const chBtn = document.createElement('button');
chBtn.id = 'challenge';
chBtn.style.cssText = 'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);z-index:30;padding:14px 30px;border:0;border-radius:999px;background:#ff6f61;color:#fff;font-size:20px;font-weight:900;box-shadow:0 4px 14px #0008;display:none';
document.body.appendChild(chBtn);
chBtn.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (call && !call.challenged) challenge(0); });
function lineJudge(lc, h, winner, reason) {
  const truthIn = reason === '落地得分';
  const m = Math.abs(lc.m), pErr = m < 0.05 ? 0.35 * (1 - m / 0.05) : 0; // 越貼線越容易看錯（最多約 1/3）
  const wrong = Math.random() < pErr;
  const callIn = wrong ? !truthIn : truthIn;
  const callWinner = callIn ? h : other(h);
  const callReason = callIn ? '落地得分' : (truthIn ? '出界' : reason);
  const loser = other(callWinner), li = sideIdx(loser.side);
  call = { snap: snapFlight(), lc, h, truthIn, truthWinner: winner, truthReason: reason, callIn, callWinner, callReason, wrong, li, t: simT, challenged: false };
  phase = 'review'; phaseT = simT + 3.2; // 3 秒內決定要不要挑戰
  $('#banner').innerHTML = `線審：${callIn ? '界內！' : '出界！'}`; $('#banner').style.color = '#fff';
  const left = 2 - chFail[li];
  if (left > 0 && !auto(li === 0 ? me : cpu)) { chBtn.textContent = `挑戰（剩 ${left} 次）`; chBtn.style.display = 'block'; }
  else if (left > 0) call.aiAt = simT + 0.9 + Math.random() * 0.8; // 電腦想一下
}
function challenge(li) {
  if (arena.ump) arena.ump.on('challenge'); // 主審左手高舉
  call.challenged = true; chBtn.style.display = 'none';
  $('#banner').innerHTML = `${li === 0 ? (dbl() ? '你們' : '你') : '電腦'}提出挑戰！`; $('#banner').style.color = '#ff8a7a';
  phaseT = simT + 99; // 等鷹眼看完
  startHawk(call.lc, call.truthIn, () => finishCall(), call.snap);
}
function reviewTick() {
  if (!call) return;
  if (!call.challenged && call.aiAt && simT >= call.aiAt) { // 電腦要不要挑戰：線審真的判錯時多半會挑戰，判對時偶爾也賭一下
    call.aiAt = 0;
    if (Math.random() < (call.wrong ? 0.75 : 0.15)) challenge(call.li);
  }
  if (call && !call.challenged && simT >= phaseT) { chBtn.style.display = 'none'; finishCall(); }
}
function finishCall() {
  const c = call; call = null; chBtn.style.display = 'none';
  if (!c) return;
  let pre = '';
  if (c.challenged) {
    if (c.wrong) pre = '挑戰成功・改判　';
    else { chFail[c.li]++; pre = `挑戰失敗（剩 ${Math.max(0, 2 - chFail[c.li])} 次）　`; }
  }
  phase = 'rally'; // point() 會再設定
  const useTruth = c.challenged && c.wrong;
  point(useTruth ? c.truthWinner : c.callWinner, useTruth ? c.truthReason : c.callReason);
  if (pre) $('#banner').textContent = pre + $('#banner').textContent;
}
window.__call = () => call; // 測試用

// ---------------- 鷹眼重播 ----------------
let hawk = null;
const hawkTrail = new THREE.Line(new THREE.BufferGeometry(), noOutline(new THREE.LineBasicMaterial({ color: 0xffe14d })));
hawkTrail.visible = false; scene.add(hawkTrail);
const hawkMark = new THREE.Mesh(new THREE.CircleGeometry(BASE_R, 24), noOutline(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false })));
hawkMark.renderOrder = 10; // 從正上方看時，印子畫在球的上面（不會被羽毛蓋住）
hawkMark.rotation.x = -Math.PI / 2; hawkMark.visible = false; scene.add(hawkMark);
const hawkRing = new THREE.Mesh(new THREE.RingGeometry(BASE_R * 1.8, BASE_R * 2.8, 32), noOutline(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false })));
hawkRing.renderOrder = 9;
hawkRing.rotation.x = -Math.PI / 2; hawkRing.visible = false; scene.add(hawkRing);
// 落地那一刻的球路＋落點（挑戰制可能過 1～2 秒才看，要先存起來）
function snapFlight() { const t = flight.length ? flight[flight.length - 1].t : simT; return { land: { x: shuttle.p.x, z: shuttle.p.z }, pts: flight.filter(q => q.t >= t - 0.9).map(q => ({ ...q })) }; }
function startHawk(lc, isIn, onDone, snap) {
  const { land, pts } = snap || snapFlight();
  if (pts.length < 2) { if (onDone) onDone(); return; }
  hawk = { el: 0, onDone, lc, isIn, land, pts, banner: $('#banner').textContent, color: $('#banner').style.color };
  if (!onDone) phaseT = Math.max(phaseT, simT + HAWK_END + 0.4); // 鷹眼看完（含正上方的畫面）才發下一球
  $('#banner').textContent = '鷹眼重播…'; $('#banner').style.color = '#fff'; $('#banner').style.top = '18%'; // 字放上面，不擋住落點
  hawkMark.material.color.set(isIn ? 0x34c759 : 0xff3b30);
}
const HAWK_PLAY = 1.8, HAWK_END = 5.2; // 球路慢動作 1.8 秒 → 鏡頭升到正上方約 1 秒 → 判定停一下
const smooth01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }; // 球路慢動作重播 1.8 秒，判定結果停到 4 秒
function renderHawk(rdt) {
  if (!hawk) return;
  const el = (hawk.el += rdt);
  const showActors = v => { for (const a of actors) { if (a.rig) a.rig.root.visible = v; else if (a.mesh) a.mesh.visible = v; } };
  if (el > HAWK_END || (phase !== 'point' && phase !== 'review')) {
    if (phase === 'point') { $('#banner').textContent = hawk.banner; $('#banner').style.color = hawk.color; }
    $('#banner').style.top = '';
    camera.up.set(0, 1, 0);
    const done = hawk.onDone; hawk = null; hawkTrail.visible = hawkMark.visible = hawkRing.visible = false;
    showActors(true); if (!drill) shuttleMesh.visible = true;
    if (done && phase === 'review') done();
    return;
  }
  showActors(false); // 跟真的鷹眼一樣：只看球和線（人不會擋住鏡頭）
  const { land, lc, pts } = hawk;
  // 鏡頭：低低地沿著那條線看過去（看得出球頭和線的關係）
  const zIn = Math.sign(land.z || 1); // 落點那一半場
  let pos, at = new THREE.Vector3(land.x, 0, land.z);
  if (lc.axis === 'x') pos = new THREE.Vector3(lc.v + Math.sign(lc.v || 1) * 0.12, 0.32, land.z + zIn * 0.75); // 邊線：沿著線、從落點後面低低地看
  else pos = new THREE.Vector3(land.x + (land.x > 0 ? -0.75 : 0.75), 0.32, lc.v + Math.sign(lc.v) * 0.12);       // 底線／發球線：從旁邊沿著線看
  // 球落地後：鏡頭升到落點正上方往下看（線和球頭印子的距離一目了然）
  const k2 = smooth01((el - HAWK_PLAY - 0.25) / 1.0);
  const top = new THREE.Vector3(land.x, 0.6, land.z);
  const lineUp = lc.axis === 'x' ? new THREE.Vector3(0, 0, -zIn) : new THREE.Vector3(land.x > 0 ? -1 : 1, 0, 0); // 正上方時畫面的「上」沿著線（線在畫面上是直的）
  if (k2 <= 0) {
    const zoom = Math.min(1, el / 0.6); // 先拉近
    camera.up.set(0, 1, 0);
    camera.position.lerp(pos, 0.25 + 0.75 * zoom);
  } else {
    const p2 = pos.clone().lerp(top, k2); p2.y += Math.sin(Math.PI * k2) * 0.15; // 弧線升上去
    camera.position.copy(p2);
    camera.up.set(0, 1, 0).lerp(lineUp, k2).normalize();
  }
  camera.lookAt(at);
  // 球路：慢動作畫出最後一段，球跟著走
  const u = Math.min(1, el / HAWK_PLAY), n = Math.max(2, Math.ceil(pts.length * u));
  const sub = pts.slice(0, n), last = sub[sub.length - 1];
  hawkTrail.geometry.setFromPoints(sub.map(q => new THREE.Vector3(q.x, Math.max(0.004, q.y), q.z)));
  hawkTrail.visible = true;
  shuttleMesh.position.set(last.x, Math.max(0.02, last.y), last.z);
  shuttleMesh.visible = true;
  if (u < 1) {
    const prev = sub[Math.max(0, sub.length - 2)];
    shuttleMesh.lookAt(last.x + (last.x - prev.x), last.y + (last.y - prev.y) - 0.001, last.z + (last.z - prev.z));
  } else {
    // 落地：在球頭碰地的地方畫出印子＋判定
    hawkMark.position.set(land.x, 0.013, land.z); hawkRing.position.set(land.x, 0.012, land.z);
    hawkMark.visible = hawkRing.visible = true;
    // 球停在碰地那一刻的樣子：球頭朝下點在印子上、羽毛朝來的方向（球不會消失，印子的外圈露在球頭外面）
    const prev = pts[Math.max(0, pts.length - 4)];
    shuttleMesh.position.set(land.x, 0.03, land.z);
    shuttleMesh.lookAt(land.x + (land.x - prev.x) * 0.3, 0.03 - Math.max(0.05, prev.y - last.y), land.z + (land.z - prev.z) * 0.3);
    const mm = Math.round(Math.abs(lc.m) * 1000);
    // 線寬 4 cm 算在場內：球頭有碰到線＝壓線；完全在線內側＝界內（離線多少）；整個在線外＝出界
    const LW = 0.04, onLine = hawk.isIn && lc.m <= LW + 2 * BASE_R;
    const detail = !hawk.isIn ? `球頭離${lc.name} ${mm} mm` : onLine ? `球頭壓到${lc.name}` : `離${lc.name}內緣 ${Math.round((lc.m - LW - 2 * BASE_R) * 1000)} mm`;
    if (k2 > 0.8) $('#banner').innerHTML = `鷹眼・${hawk.isIn ? (onLine ? '壓線 IN' : '界內 IN') : '出界 OUT'}<br><small style="font-size:16px">${detail}</small>`;
    if (k2 > 0.8) $('#banner').style.color = hawk.isIn ? '#7dff9a' : '#ff8a80';
    if (el > HAWK_END - 0.5 && !hawk.onDone) { $('#banner').textContent = hawk.banner; $('#banner').style.color = hawk.color; $('#banner').style.top = ''; }
  }
}
window.__hawk = (x, z) => { Object.assign(shuttle.p, { x, y: 0.001, z }); }; // 測試用

// ---------------- 風格分 ----------------
const style = { total: 0, combo: 0, best: 0 };
const STYLE_BASE = { clear: 50, aclear: 60, smash: 100, stick: 110, slicesmash: 150, jumpsmash: 200, fastdrop: 60, slowdrop: 70, slicedrop: 90,
  drive: 60, block: 50, lift: 40, net: 60, spin: 80, cross: 90, push: 60, kill: 120, sserve: 20, lserve: 20 };
const FANCY = { behind: ['背後接球', 600], tweener: ['胯下球', 800], dive: ['魚躍救球', 500] };
let fancySlowUntil = 0;
function styleHit(key, o) {
  const good = o.quality === 'perfect' || o.fancy || key === 'jumpsmash';
  style.combo = good ? style.combo + 1 : 0;
  style.best = Math.max(style.best, style.combo);
  let pts = (STYLE_BASE[key] || 40) * ({ perfect: 1.5, good: 1, poor: 0.6 }[o.quality] || 1);
  if (o.fancy) pts += FANCY[o.fancy][1];
  if (key === 'jumpsmash') pts += 200;
  if (o.hold) pts += 100;
  pts = Math.round(pts * (1 + Math.min(1.5, 0.1 * style.combo)));
  style.total += pts;
  updateStyle();
  return pts;
}
function styleBonus(pts, label) {
  style.total += pts; updateStyle();
  const el = $('#fancy'); el.innerHTML = `${label}<small>+${pts}</small>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function updateStyle() {
  $('#style').innerHTML = `風格分 <b>${style.total.toLocaleString()}</b>${style.combo >= 2 ? `<span>連擊 ×${(1 + Math.min(1.5, 0.1 * style.combo)).toFixed(1)}</span>` : ''}`;
}
// 花式特效：慢動作、金色大字、鏡頭輕震
function fancyFX(name, pts, fast) {
  if (fast) shake = Math.max(shake, 0.35); // 攻擊型花式：不放慢，鏡頭震大一點
  else { fancySlowUntil = performance.now() + 550; shake = Math.max(shake, 0.12); } // 防守型花式：慢動作看清楚動作
  const el = $('#fancy'); el.innerHTML = `花式・${name}<small>+${pts}</small>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}

function point(w, reason) {
  if (online() && !NETM.fromNet) { if (!N.NET.host) { netPropose(w, reason); return; } netBroadcastPt(w, reason); } // 連線：客人提出、房主決定再廣播
  const i = w.side === me.side ? 0 : 1;
  if (!lesson) {
    if (w === me && reason === '落地得分') {
      const x = Math.abs(shuttle.p.x), z = Math.abs(shuttle.p.z);
      if (Math.min(COURT.halfW - x, COURT.halfL - z) < 0.15) styleBonus(400, '壓線！');
      else if (['smash', 'stick', 'slicesmash', 'jumpsmash', 'kill'].includes(me.lastKey)) styleBonus(300, '殺球得分');
    }
    if (w !== me) { style.combo = 0; updateStyle(); }
  }
  if (window.__ptLog) window.__ptLog.push({ w: i, reason, hits: rallyHits, key: shuttle.lastHitter?.lastKey, by: shuttle.lastHitter === me ? 0 : 1, x: +shuttle.p.x.toFixed(2), z: +shuttle.p.z.toFixed(2), aim: shuttle.lastHitter?.lastAim }); // 測試用
  reactPt(w, reason); if (window.__dropStat) __dropStat.cb = carBy(i, w, reason); // 測試用
  scores[i]++;
  if (NETM && NETM.landAt) { (NETM.ptDelay ||= []).push(Math.round(performance.now() - NETM.landAt)); NETM.landAt = 0; } // 測試用
  if (NETM) { NETM.pn++; NETM.lastHit = null; (window.__netLog ||= []).push([i, reason, scores[0], scores[1], games[0], games[1], +shuttle.p.x.toFixed(2), +shuttle.p.z.toFixed(2), !!shuttle.serve, +(shuttle.serveX || 0).toFixed(2), shuttle.lastHitter === me ? 'me' : 'foe', shuttle.lastHitter && shuttle.lastHitter.lastKey]); }
  xpWatch(); achPoint(i, w, reason); qiAdd(me, i === 0 ? SK.QI.win : SK.QI.lose); qiAdd(cpu, i === 1 ? SK.QI.win : SK.QI.lose); pointStates();
  const prevServer = server;
  if (dbl()) { // 雙打發球輪轉
    if (serverActor.side === w.side) rightCourt[w.side] = rightCourt[w.side] === serverActor ? mateOf(serverActor) : serverActor; // 發球方得分：發球員換區、繼續發
    else serverActor = scores[i] % 2 === 0 ? rightCourt[w.side] : mateOf(rightCourt[w.side]);                                 // 換對方發：站在對的區的人發
  } else serverActor = w;
  server = i;
  if (!lesson) staminaPoint();
  for (const a of actors) { a.plan = null; a.letGo = false; }
  pending = null;
  updateScore();
  if (gKeep && guidePoint(i)) return;
  if (carNow) carPoint(i, w, reason); else if (tourKeep && !NETM) tourLive();
  const T = settings.target, cap = T === 21 ? 30 : T + 9;
  const gameWon = (scores[i] >= T && scores[i] - scores[1 - i] >= 2) || scores[i] >= cap;
  $('#banner').textContent = `${i === 0 ? (dbl() ? '你們得分' : '你得分') : foeName() + '得分'}・${reason}`;
  $('#banner').style.color = i === 0 ? '#ff8a7a' : '#9fd0ff';
  const need = settings.games === 3 ? 2 : 1;
  if (gameWon) { mSk.sta = cSk.sta = false; for (const a of actors) { const s = st(a); s.light = s.march = s.calm = 0; } achGame(i, cap); if (!achOff()) dailyAdd('game'); games[i]++; gameLog.push(`${scores[0]}:${scores[1]}`); }
  const won = gameWon && games[i] >= need;
  if (gameWon && !won) { // 這局結束、比賽還沒結束：換場、勝方下一局先發
    const n = games[0] + games[1];
    $('#banner').textContent = `第 ${n} 局 ${i === 0 ? '你贏' : foeName() + '贏'}　${scores[0]}:${scores[1]}　（局數 ${games[0]}:${games[1]}）・換場`;
    if (carNow && carNow.m.persBy) { cpu.pers = CR.persAt(carNow.m, n); setTimeout(() => { if (carNow && phase !== 'over') popup(`${carNow.m.name}換打法了`, `第 ${n + 1} 局：${TN.PERS_NAME[cpu.pers]}`, '#ffd98a'); }, 1200); } // 曜：每局換一種打法
    gdReset(); scores[0] = scores[1] = 0; server = i; midSwitched = false; chFail[0] = chFail[1] = 0; // 換局：挑戰次數重算
    if (dbl()) serverActor = rightCourt[w.side]; // 新的一局：勝方右區的人先發
    midBreak = false;
    if (stamOn()) pendingBreak = { title: `第 ${n} 局結束`, sub: `局數 ${games[0]}:${games[1]}・局間休息${carNow && carNow.m.persBy ? `・${carNow.m.name}改打${TN.PERS_NAME[cpu.pers]}` : ''}`, rec: STAM.game, sec: 8 };
    if (tourKeep && !carNow && !NETM) tourLive();
    phase = 'point'; phaseT = simT + (pendingBreak ? 2.2 : 3.2); walkAt = simT + 0.6; updateScore(); setHint();
    return;
  }
  const atMid = !gameWon && Math.max(scores[0], scores[1]) === midScore(T);
  if (atMid && settings.games === 3 && games[0] + games[1] === 2 && !midSwitched) { // 決勝局到局中分數換場（21 分制 11、15 分制 8、11 分制 6）
    midSwitched = true;
    $('#banner').textContent += `　・決勝局 ${midScore(T)} 分，換場`;
    phaseT = simT + 2.6;
  }
  if (atMid && !midBreak && stamOn()) { // 中場休息：領先的一方先到局中分數
    midBreak = true;
    pendingBreak = { title: `中場休息　${scores[0]}:${scores[1]}`, sub: `先到 ${midScore(T)} 分，休息一下`, rec: STAM.mid, sec: 6 };
  }
  if (tourKeep && !carNow && !gameWon && !NETM) tourLive();
  crowdReact(w, reason, gameWon, won);
  umpireCall(i, prevServer, gameWon, won, T, cap);
  if (won) {
    phase = 'over'; reactEnd(i); if (!settings.demo) nbMark('match');
    if (i === 0 && !achOff()) dailyAdd('win');
    achMatch(i === 0);
    const gain = NETM ? '<p class="dim">連線對打：不算經驗和遊戲幣</p>' : xpFinish(i === 0, carNow ? carFinish(i === 0) : tourKeep ? tourFinish(i === 0) : 0);
    const wasTour = tourOver, C = carNow, foe = foeName(); // 名字先記下來：對手可能下一秒就離開
    $('#again').textContent = C ? (i === 0 ? '回地圖' : '再打一次') : wasTour ? '看籤表' : NETM ? '再來一場' : '再來一局';
    setTimeout(() => {
      if (!homeEl.classList.contains('hidden') || (NETM && NETM.ended)) return; // 已經回主選單了，或對手已經離開（顯示「離開了」）
      const lines = C && (i === 0 ? (C.first ? C.m.win : null) : C.m.lose);
      $('#overtext').textContent = C ? (i === 0 ? `贏了${C.m.name}！` : `輸給${C.m.name}`) : wasTour ? wasTour : i === 0 ? (dbl() ? '你們贏了！' : '你贏了！') : foe + '贏了';
      $('#overscore').innerHTML = `${need > 1 ? `局數 ${games[0]} : ${games[1]}<br><small>${gameLog.join('・')}</small>` : `${scores[0]} : ${scores[1]}`}<br>風格分 ${style.total.toLocaleString()}・最高連擊 ${style.best}${C ? starRow(C) : ''}${gain}`;
      const show = () => { if (homeEl.classList.contains('hidden')) $('#over').classList.remove('hidden'); };
      const next = C && i === 0 && C.first && C.m.ceremony ? () => ceremony(show) : show; // 打贏曜：先頒獎
      if (lines) sayLines(lines, next); else next();
    }, 900);
  } else { phase = 'point'; phaseT = Math.max(phaseT || 0, simT + 1.5); walkAt = simT + 0.3; }
  setHint();
}
const games = [0, 0], gameLog = [];
let midSwitched = false;

// ---------- 3. 體力（設定開了才有；企劃 §13.14，2026-12-01 重做）----------
// 扣：揮拍、起跳、跨步深淺、急停換方向、魚躍，移動看速度（衝刺扣多、慢慢走回位扣很少）
// 回：回合中站定一點點、每分之間一些、中場休息和局間休息多一點
// 累（低於 50 開始）：反應慢、落點不準、力量小、步子慢（最多 8%）、跳不高、看得到喘。見底也打得到球，只是變差
const STAM_COST = { smash: 1.8, slicesmash: 1.6, stick: 1.1, jumpsmash: 2.6, kill: 1.1, clear: 0.9, aclear: 0.8, lift: 0.6, drive: 0.7, push: 0.6 };
const STAM = { base: 0.35, jump: 2.6, lunge: 0.9, stop: 0.45, dive: 5, fancy: 1.2, mv0: 0.2, mv2: 0.058, rest: 0.9, point: 0, hit: 0.3, long: 1.0, pk: 0.1, me: 0.8, mid: 16, game: 34 };
window.__STAM = STAM; // 測試用
const stamOn = () => settings.stamina && !lesson;
const stamAdd = (a, d) => { if (d < 0) d *= (cpuLike(a) ? dOf(a).fit : STAM.me) * (st(a).iron ? 0.7 : 1) * (st(a).panic ? 1.3 : 1); else d *= 1 + 0.1 * gv(a, 'sta'); a.stam = clamp((a.stam ?? 100) + d, 0, stamCap(a)); };
function tiredOf(a) { return settings.stamina ? clamp((50 - (a.stam ?? 100)) / 50, 0, 1) : 0; } // 0＝有力、1＝很累
function staminaHit(a, key, o) {
  if (!stamOn()) return;
  const L = a.lungeAt, deep = a.lunge && L ? clamp(Math.hypot(L.lat, L.fwd) - 0.6, 0.3, 1.2) : 0; // 跨多深
  if (st(a).armor || st(a).tenraiNow) return; // 雷甲、天雷：這拍不扣
  stamAdd(a, -(STAM_COST[key] ?? STAM.base) - (st(a).light ? 0 : Math.min(0.8, a.jumpH || 0) * STAM.jump) - deep * STAM.lunge - (o.fancy === 'dive' ? STAM.dive : o.fancy ? STAM.fancy : 0));
}
function staminaMove(a, dist) { // 每公尺扣的跟速度平方成正比
  if (!stamOn()) return;
  const v = dist / DT / Math.max(0.8, a.spdK || 1); // 跑得快的人（強度高）體能也好：照自己的速度比
  stamAdd(a, v < 0.5 ? STAM.rest * DT : -dist * (STAM.mv0 + STAM.mv2 * v * v) * (st(a).march ? 0.5 : 1));
}
function staminaPoint() { if (stamOn()) for (const a of actors) stamAdd(a, STAM.point + STAM.hit * Math.min(rallyHits, 40) + STAM.long * clamp(rallyHits - 8, 0, 25) + STAM.pk * (stamCap(a) - (a.stam ?? 100))); } // 越累回得越多

// 休息（正式規則：領先方先到局中分數休息 60 秒、局間 120 秒；這裡縮短，體力看著回上來，可以跳過）
const midScore = T => (T === 21 ? 11 : T === 15 ? 8 : 6);
let pendingBreak = null, brk = null, midBreak = false;
const brkEl = document.createElement('div'); // 休息面板
brkEl.id = 'brk'; brkEl.className = 'hidden';
brkEl.innerHTML = '<b id="brktitle"></b><div class="dim" id="brksub"></div><div class="brow"><span id="brkn0">你</span><div class="bar"><i id="brk0"></i></div></div><div class="brow"><span id="brkn1">電腦</span><div class="bar"><i id="brk1"></i></div></div><button class="btn main" id="brkgo">繼續比賽</button>';
frame.appendChild(brkEl);
function startBreak() {
  const B = pendingBreak; pendingBreak = null;
  brk = { ...B, t0: simT, from: actors.map(a => a.stam ?? 100), to: actors.map(a => Math.min(stamCap(a), (a.stam ?? 100) + B.rec * (1 + 0.1 * gv(a, 'sta')))) };
  phase = 'break'; phaseT = simT + B.sec;
  $('#banner').textContent = ''; $('#hint').textContent = '';
  $('#brktitle').textContent = B.title; $('#brksub').textContent = B.sub;
  $('#brkn0').textContent = dbl() ? '你們' : '你'; $('#brkn1').textContent = dbl() && !online() ? '電腦隊' : foeName();
  brkEl.classList.remove('hidden');
  for (const a of actors) { a.plan = null; a.base = { x: -2.2 * a.side + (a === mate || a === cpu2 ? 0.8 * a.side : 0), z: a.side * 2.6 }; if (O24()) a.fw = planRecover(a, a.base, simT + 0.2, false, undefined, 1.7); else { a.walkSt = O29() ? null : 'rest'; startWalk(a, a.base); if (!O29()) a.react = { k: 'hips', t0: Math.max(simT + 0.8, a.walk ? a.walk.t1 : 0), hold: 1, next: { k: 'sway', loop: 1 } }; } } // 慢慢走到場邊，手插腰喘口氣
}
function breakTick() {
  const u = clamp((simT - brk.t0) / (brk.sec * 0.85), 0, 1);
  actors.forEach((a, i) => { a.stam = brk.from[i] + (brk.to[i] - brk.from[i]) * u; });
  if (simT >= phaseT) endBreak();
}
function endBreak() {
  if (!brk) return;
  actors.forEach((a, i) => { if (brk.to[i] !== undefined) a.stam = brk.to[i]; });
  brk = null; hideBreak(); for (const a of actors) a.react = null;
  if (online() || globalThis.__rhythmOld) setupServe(); else { phase = 'point'; phaseT = simT + 0.8; walkAt = simT; } // 休息完從場邊走回來
  setHint();
}
function hideBreak() { brkEl.classList.add('hidden'); }
function dropBreak() { pendingBreak = null; brk = null; hideBreak(); }
$('#brkgo').addEventListener('pointerdown', e => e.stopPropagation());
$('#brkgo').addEventListener('click', e => { e.stopPropagation(); if (phase === 'break') endBreak(); });
function breakUI() {
  if (!brk) return;
  const avg = side => { const t = actors.filter(a => a.side === side); return t.reduce((x, a) => x + (a.stam ?? 100) / stamCap(a) * 100, 0) / t.length; };
  for (const [k, sd] of [['#brk0', me.side], ['#brk1', -me.side]]) { const v = avg(sd); $(k).style.width = v + '%'; $(k).style.background = v > 50 ? '#24a46b' : v > 20 ? '#e0a31a' : '#e4503f'; }
}
function staminaUI() {
  const el = $('#stam'); if (!el) return;
  el.style.display = settings.stamina && !lesson ? 'flex' : 'none';
  if (!settings.stamina) return;
  for (const [k, a] of [['st0', me], ['st1', cpu]]) {
    const v = (a.stam ?? 100) / stamCap(a) * 100, b = $('#' + k);
    b.style.width = v + '%'; b.style.background = v > 50 ? '#7ee2a8' : v > 20 ? '#ffd84d' : '#ff6b5a';
  }
}

// 搶網：玩家按「搶網」→ 角色往網前衝
//  球正飛過來：從網前的位置重新找最早、最高接得到的點（比網高就撲）
//  球飛向對手：先站到網前封網，對手回不好就撲得到（對手挑後場就要退回去）
let rushCool = 0;
function rush() {
  if (phase !== 'rally' || settings.demo || lesson || simT < rushCool) return;
  rushCool = simT + 0.6;
  const s = shuttle, coming = s.lastHitter && s.lastHitter !== me && !s.held;
  const tgt = { x: clamp((coming ? s.p.x : me.pos.x) * 0.6, -1.8, 1.8), z: me.side * 1.3 };
  popup('搶網！', '', '#9fd0ff');
  if (coming) {
    const sim = simulate({ ...s.p }, { ...s.v }, 3);
    const pl = predictContact(sim.pts, me.side, simT, me.pos, 0); // 從現在的位置、不等反應，找最早最高接得到的點
    if (pl && pl.y > 0.15) {
      me.plan = pl; me.letGo = false; me.reactAt = simT; me.stand = standFor(me, pl);
      planFootwork(me); me.rushUntil = simT + 0.7;
      return;
    }
  }
  me.base = { ...tgt }; me.reactAt = simT;
  const fw = planRecover(me, tgt, simT, false);
  if (fw) { fw.recover = false; me.fw = fw; }
  me.rushUntil = simT + 0.7;
}
// （搶網按鈕已移除：使用者覺得沒什麼用，改成自動撲球更積極）

// 球飛過來的途中重新判斷：本來打算等球掉下來，但現在衝上去撲得到 → 改成撲（不在網前遲疑）
// 角色站著（墊腳尖）只搆得到約 2.4 公尺。以前每顆高球都訂在 2.8 公尺擊球，程式只好把人抬高半公尺——沒跳也像自己跳起來（2026-12-30 使用者）
const HIT_Y = 2.33, hiOld = () => globalThis.__rhythmOld || globalThis.__hiOld;
function lowerPlan(a) {
  const pl = a.plan; if (hiOld() || !pl || pl.kind !== 'high' || pl.y <= HIT_Y + 0.02 || Math.abs(pl.z) < 2.6) return;
  const q = simulate({ ...shuttle.p }, { ...shuttle.v }, pl.t - simT + 0.6).pts.find(q => simT + q.t >= pl.t && q.y <= HIT_Y);
  if (!q || q.z * a.side < 0.4) return;
  a.plan = { ...pl, t: simT + q.t, x: q.x, y: q.y, z: q.z }; a.stand = standFor(a, a.plan);
}
let replanAt = 0;
function replanKill(a) {
  if (lesson && a === cpu) return;
  const s = shuttle;
  if (!a.plan || a.letGo || s.lastHitter === a || !s.lastHitter || s.held || s.netFault) return;
  if (a.plan.kind === 'mid' && a.plan.y > 1.55) return; // 已經要撲了
  if (a.chase) return; // 前面沒打到、正在追後場：不再改回撲球
  if (a.plan.t - simT < 0.12) return; // 快打到了，不換
  const sim = simulate({ ...s.p }, { ...s.v }, 1.5), wait = a === me && simT < (me.rushUntil || 0) ? 0 : Math.max(0, (a.reactAt || 0) - simT);
  for (const q of sim.pts) {
    const zz = q.z * a.side;
    if (zz <= 0.06 || zz > 2.2 || q.y < 1.58 || q.y > 2.9) continue;
    if (Math.hypot(q.vx, q.vz) > 12) break;
    if (simT + q.t < killFrom(a)) continue;
    const need = wait + 0.08 + Math.max(0, Math.hypot(q.x - a.pos.x, q.z - a.pos.z) - 0.8) / 3.8;
    if (q.t < need) continue;
    a.plan = { t: simT + q.t, x: q.x, y: q.y, z: q.z, kind: 'mid' };
    a.stand = standFor(a, a.plan);
    if (auto(a)) {
      a.swingT = a.plan.t; a.low = false; a.jumpT = a.plan.t; a.jumpRise = 0.275;
      a.contactP = { x: q.x, y: q.y, z: q.z }; a.lungeAt = relOf({ pos: a.stand, side: a.side }, a.plan); a.lunge = false;
      a.swingKind = strokeOf({ pos: a.stand, side: a.side }, a.plan); aiPreChoose(a);
    }
    planFootwork(a);
    return;
  }
}

// 追球：從還沒飛完的球路裡，挑最早「跑得到」的點（轉身跑約 4 m/s、起步 0.15 秒），不死等球掉到最低
function chasePoint(b, pts) {
  const v = (cpuLike(b) ? dOf(b).speed : HUMAN.speed) / HUMAN.speed * 4.8; // 轉身衝刺（footwork 的 run 步）
  for (const q of pts) {
    if (q.z * b.side < 2.4 || q.y < 0.35 || q.y > TOP - 0.2) continue;
    const c = { t: simT + q.t, x: q.x, y: q.y, z: q.z, kind: q.y >= 2.2 ? 'high' : q.y >= 1.0 ? 'mid' : 'low' };
    const st0 = standFor(b, c), d = Math.hypot(st0.x - b.pos.x, st0.z - b.pos.z);
    if (q.t >= 0.15 + d / v) return c;
  }
  return null;
}
// 前場沒打到（撲球點、網前點已經過了、球從頭上飛過去）：馬上轉身追去後場的新擊球點（2026-12-24 使用者要求）
function chaseMissed(a) {
  const s = shuttle;
  if (a !== me || auto(me) || lesson || !a.plan || a.letGo || pending || simT <= a.plan.t + 0.05) return;
  if (!s.lastHitter || s.lastHitter.side === a.side || s.held || s.netFault || s.p.y < 0.3 || s.p.z * a.side <= 0.1) return;
  if (a.chasedFor === s.hitT) return; // 一球只追一次
  if (NETM) (NETM.chase ||= []).push({ late: +(simT - a.plan.t).toFixed(2), d: +Math.hypot(s.p.x - a.plan.x, s.p.y - a.plan.y, s.p.z - a.plan.z).toFixed(2), past: (a.plan.z - s.p.z) * a.side < 0 }); // 測試用：追球時球離原本的擊球點多遠（還沒到＝誤判）
  a.chasedFor = s.hitT;
  const pts = simulate({ ...s.p }, { ...s.v }, 3).pts;
  let b = a;
  const m = mateOf(a);
  if (m && !online()) { // 雙打：隊友在後面、比較近就讓隊友接
    const cost = x => { const pl = predictContact(pts, x.side, simT, x.pos, x === a ? 0 : reactOf(x), { noKill: true }); const st0 = standFor(x, pl); return Math.hypot(st0.x - x.pos.x, st0.z - x.pos.z) - Math.max(0, pl.t - simT) * 3.2; };
    if (cost(m) < cost(a)) b = m;
  }
  const pl = chasePoint(b, pts) || predictContact(pts, b.side, simT, b.pos, b === a ? 0 : reactOf(b), { noKill: true });
  if (!pl || pl.t - simT < 0.2 || pl.z * b.side < 0.4) return;
  if (b !== a) { a.plan = null; a.letGo = true; }
  b.plan = pl; b.letGo = false; b.reactAt = simT + (b === a ? 0 : reactOf(b) * 0.5); b.stand = standFor(b, pl); b.chase = true;
  if (auto(b)) aiTakeBall(b); else lowerPlan(b);
  planFootwork(b);
  if (window.__chaseLog) window.__chaseLog.push({ t: simT, who: b === me ? 'me' : 'mate', z: pl.z, y: pl.y, kind: pl.kind, run: b.fw ? +(b.fw.end - simT).toFixed(2) : null, mv: b.fw ? b.fw.moves.map(m => (m.t0 - simT).toFixed(2) + "/" + m.dur.toFixed(2) + (m.run ? "r" : "")).join(" ") : "", dist: +Math.hypot(b.stand.x - b.pos.x, b.stand.z - b.pos.z).toFixed(2) });
}

function setWide(a, pl, S) { // 球在旁邊、要跨一大步、球不高：用側跨步的骨架（WIDE）。上身會往球倒 40 度，人不用跑那麼近
  if (S.wd) return S; const lat = (pl.x - a.pos.x) * a.side, fwd = Math.abs(pl.z - a.pos.z), w = smooth01((Math.abs(lat) - 1.0) / 0.6) * smooth01((Math.abs(lat) - fwd * 0.9) / 0.5) * (1 - smooth01((pl.y - 1.1) / 0.45)) * (Math.abs(pl.z) > 2.2 ? 1 : 0);
  a.wide = w > 0.05 && pl.kind !== 'dive' ? { w, bh: S.lat < 0, t: pl.t } : null; if (!a.wide || lat * S.lat < 0) { a.wide = null; return S; }
  const L = clamp(1.0 + (pl.y - 0.4) * 0.7, 0.95, 1.35), m = (p, q) => p + (q - p) * w; // 真人是往正側邊跨：球在身體旁邊，不是身體前面 1 公尺
  return (a.stand = { ...S, x: clamp(m(S.x, pl.x - Math.sign(lat) * a.side * L), -3.6, 3.6), z: clamp(m(S.z, pl.z + 0.4 * a.side), -7.6, 7.6), wd: 1 });
}
function planFootwork(a) {
  const pl = a.plan, S = globalThis.__v14831 ? a.stand : setWide(a, pl, a.stand);
  // 魚躍還趴在地上：等撐起來再出發，而且直接去追球（不先回中間）
  if (a.pendingRecover && simT < a.pendingRecover) { a.reactAt = Math.max(a.reactAt || simT, a.pendingRecover); a.pendingRecover = 0; a.fw = null; }
  // 正在踩的那一步要保留，新的步法從那一步結束後接上
  let keep = null;
  if (a.fw) keep = a.fw.moves.find(m => simT >= m.t0 && simT < m.t0 + m.dur) || null;
  const tStart = Math.max(a.reactAt || simT, keep ? keep.t0 + keep.dur : simT);
  const low = pl.y < 1.0 || (pl.y < 1.7 && Math.abs(pl.z) < 2.8);
  const killStep = pl.kind === 'mid' && pl.y > 1.55 && Math.abs(pl.z) < 2.3;
  const from0 = keep ? keep.body : { ...a.pos };
  if (killStep && pl.t - tStart > 0.9) { // 球還要飛很久（高球從網前落下）：先往前移到準備位置，不站在原地等
    const dx = from0.x - pl.x, dz = from0.z - pl.z, d = Math.hypot(dx, dz) || 1;
    if (d > 1.9) {
      const stage = { x: pl.x + dx / d * 1.5, z: pl.z + dz / d * 1.5 };
      const pre = planRecover({ pos: from0, side: a.side }, stage, tStart, false);
      if (pre) {
        pre.recover = false;
        const rest = planMove(a, S, { contact: pl, tStart: pre.end, tHit: pl.t, stroke: strokeOf({ pos: S, side: a.side }, pl), low, mid: !low && pl.y < 2.2, kill: pl.y > 2.3, killStep: true, start: stage });
        const moves = [...(keep ? [keep] : []), ...pre.moves, ...(rest ? rest.moves : [])];
        a.fw = { moves, end: rest ? rest.end : pre.end };
        return;
      }
    }
  }
  const fw = planMove(a, S, { wide: a.wide ? a.wide.w : 0, now: keep ? keep.t0 + keep.dur : simT, chase: !!a.chase, contact: pl, tStart, tHit: pl.t, stroke: strokeOf({ pos: S, side: a.side }, pl), low, mid: !low && pl.y < 2.2, kill: pl.kind === 'mid' && pl.y > 2.3 && Math.abs(pl.z) < 2.3, killStep: pl.kind === 'mid' && pl.y > 1.55 && Math.abs(pl.z) < 2.3, start: keep ? keep.body : { ...a.pos } });
  if (fw && keep) fw.moves.unshift(keep);
  a.fw = fw || (keep ? { moves: [keep], end: keep.t0 + keep.dur } : null); pace(a);
}
const pace = a => { if (!O25() && a.fw) paceFw(a.fw, simT, vTop(a)); }; // 每一步的平均速度上限
const vTop = a => cpuLike(a) ? 3.3 + 0.35 * (dOf(a).speed - 3.5) + (st(a).gale ? 0.4 : 0) : 4.2; // 步子中間最快約 1.3 倍：電腦最高約 4.0～4.8 公尺/秒

// 快到擊球了，步法還差一點沒走完（多半是接撲球、殺球）：剩下的步子加快，讓人剛好在擊球那一刻跨到位，手才搆得到球（以前差 0.1～0.9 秒，拍子離球最多 70 公分）
function hurry(a) {
  const pl = a.plan, F = a.fw; if (O18() || !pl || !F || F.recover || a.letGo || a.hurryT === pl.t || pl.t - simT > 0.45 || pl.t <= simT) return;
  a.hurryT = pl.t; if (F.end <= pl.t + 0.01) return;
  const p = bodyAt(F, pl.t) || a.pos; if (!reachOf({ ...a, pos: p }, pl).ok) return; // 本來就打不到的不幫忙
  const cur = F.moves.find(m => simT >= m.t0 && simT < m.t0 + m.dur), T0 = cur ? cur.t0 + cur.dur : simT; let k = clamp((pl.t + 0.01 - T0) / Math.max(0.01, F.end - T0), 0.6, 1);
  if (!O20()) { let d = 0, q = cur ? cur.body : a.pos, v = 0; for (const m of F.moves) if (m !== cur && m.t0 >= T0 - 1e-6) { const e = Math.hypot(m.body.x - q.x, m.body.z - q.z); d += e; v = Math.max(v, e / Math.max(0.02, m.dur)); q = m.body; } k = Math.min(1, Math.max(k, d / Math.max(0.01, F.end - T0) / 6, v / 7.5)); } // 再趕也不超過真人衝刺的速度（以前偶爾一秒 10 公尺，像瞬移）
  for (const m of F.moves) if (m !== cur && m.t0 >= T0 - 1e-6) { m.t0 = T0 + (m.t0 - T0) * k; m.dur *= k; }
  F.end = T0 + (F.end - T0) * k; pace(a);
}
const spdK = a => (cpuLike(a) ? dOf(a).speed / HUMAN.speed : 1) * (gOf(a) === 'f' ? 1.03 : 1) * (1 + 0.075 * gv(a, 'spd')) * (st(a).gale ? 1.09 : 1) * (st(a).numb ? (st(a).numbHard ? 0.85 : 0.88) : 1) * (st(a).swallow || st(a).shinko ? 1.15 : 1) * (1 - 0.08 * tiredOf(a)) * (broken(a) ? 0.6 : 1); // 步子快慢的倍數：電腦照強度，玩家＝1（footwork.js 排步時用）
function moveActors() {
  for (const a of actors) {
    a.spdK = spdK(a); hurry(a);
    if (a.dive && !globalThis.__v1560 && simT - a.dive.t0 > DIVE_LEN + 0.08) a.dive = null; // 起身做完就清掉（2027-01-02：以前一直留著，撲過一次之後跑步、等球都用錯的腿部算法，會深蹲、腳拖著）
    if (a.pendingRecover && simT >= a.pendingRecover) { // 魚躍起來：球已經回來了就直接去追球，還沒回來才回中間
      a.pendingRecover = 0;
      if (a.plan && !a.letGo && phase === 'rally') { a.stand = standFor(a, a.plan); planFootwork(a); }
      else if (!O24() && a.walking && phase === 'point') startWalk(a, a.base);
      else a.fw = planRecover(a, a.base, simT, true);
    }
    if (a.walkW && phase !== 'point') a.walkW = null;
    if (a.walkW && simT >= a.walkW.t) startWalk(a, a.walkW.p);
    if (a.walk && phase === 'rally') a.walk = null;
    if (a.walk) { // 走回發球位置
      const p = walkPos(a.walk, simT); a.vel = { x: (p.x - a.pos.x) / DT, z: (p.z - a.pos.z) / DT }; a.pos.x = p.x; a.pos.z = p.z; a.anim.bob = 0; if (phase === 'point') a.walk.end = Math.max(a.walk.end, simT + 0.1); else if (simT > a.walk.end) a.walk = null; continue;
    }
    if (a.fw) { // 照排好的步法走：身體由每一步帶著
      const px = a.pos.x, pz = a.pos.z, b = bodyAt(a.fw, simT);
      if (phase === 'rally') staminaMove(a, Math.hypot(b.x - px, b.z - pz));
      a.anim.bob = bobAt(a.fw, simT);
      a.pos.x = b.x; a.pos.z = b.z;
      a.vel = { x: (a.pos.x - px) / DT, z: (a.pos.z - pz) / DT };
      // 急停換方向（0.15 秒前還在快跑、現在往反方向）：球鞋「吱」一聲
      if (!a.vRef || simT - a.vRef.t > 0.15) {
        const pv = a.vRef || { x: 0, z: 0 }, ps = Math.hypot(pv.x, pv.z), ns = Math.hypot(a.vel.x, a.vel.z);
        if (phase === 'rally' && ps > 2.8 && ns > 1.2 && (pv.x * a.vel.x + pv.z * a.vel.z) / (ps * ns) < -0.2) { squeak(a, 0, 0.8); if (stamOn()) stamAdd(a, -STAM.stop); }
        a.vRef = { x: a.vel.x, z: a.vel.z, t: simT };
      }
      continue;
    }
    a.anim.bob = 0;
    if (simT < (a.recoverUntil || 0)) { a.vel.x *= 0.9; a.vel.z *= 0.9; continue; } // 跳殺落地
    let tgt = a.base;
    if (a.plan && !a.letGo && simT >= (a.reactAt || 0)) tgt = a.stand || standFor(a, a.plan);
    const vmax = (!cpuLike(a) ? HUMAN.speed : dOf(a).speed) * (1 + 0.075 * gv(a, 'spd')) * (gOf(a) === 'f' ? 1.03 : 1);
    const dx = tgt.x - a.pos.x, dz = tgt.z - a.pos.z, d = Math.hypot(dx, dz);
    const want = Math.min(vmax, Math.sqrt(2 * ACC * Math.max(0, d - 0.03)));
    const tvx = d > 1e-3 ? (dx / d) * want : 0, tvz = d > 1e-3 ? (dz / d) * want : 0;
    const ax = tvx - a.vel.x, az = tvz - a.vel.z, am = Math.hypot(ax, az), dv = ACC * DT;
    if (am > dv) { a.vel.x += (ax / am) * dv; a.vel.z += (az / am) * dv; } else { a.vel.x = tvx; a.vel.z = tvz; }
    a.pos.x += a.vel.x * DT; a.pos.z += a.vel.z * DT;
  }
}

// 每格算好角色要做的腳步動作，交給 character.js
function updateAnim(a) {
  const an = a.anim, s = a.side;
  const sp = Math.hypot(a.vel.x, a.vel.z);
  const fwdV = -a.vel.z * s, latV = a.vel.x * s;
  an.tired = lesson ? 0 : tiredOf(a);
  an.speed = sp; an.fwdV = fwdV; an.latV = latV;
  an.gait = sp < 0.4 ? 'idle' : fwdV < -Math.abs(latV) * 0.8 ? 'back' : Math.abs(latV) > Math.abs(fwdV) ? 'chasse' : 'run';
  an.latDir = latV >= 0 ? 1 : -1;
  { // 分腿墊步：對手快打到球時（約 0.16 秒前）先跳起來，擊球那一刻落地
    const hitter = oppsOf(a).find(b => b.plan && !b.letGo && shuttle.lastHitter && shuttle.lastHitter.side === a.side && !shuttle.held);
    if (hitter && phase === 'rally' && simT >= hitter.plan.t - (O18() ? 0.16 : 0.09) /* 整局骨架：對手擊球那一刻人還在空中，約 0.12 秒後才落地 */ && a.splitFor !== hitter.plan.t) { a.splitFor = hitter.plan.t; a.splitT = simT; }
  }
  an.split = (simT - a.splitT) / 0.22;
  an.footSet = !a.plan && ['net', 'spin', 'cross', 'slowdrop', 'fastdrop', 'slicedrop', 'block', 'kill', 'push', 'stick'].includes(a.lastKey) && Math.abs(a.pos.z) < 3.4 ? 'net' : null; // 打完網前／吊球：右腳在前
  // 離擊球還有多久：0.9 秒前開始準備、0.4 秒前準備到位，之後直接接揮拍
  an.tPlan = a.plan && !a.letGo ? a.plan.t - simT : null;
  const killPl = a.plan && a.plan.kind === 'mid' && a.plan.y > 1.55 && Math.abs(a.plan.z) < 2.3;
  an.planKind = an.tPlan !== null && a.stand ? (killPl ? (relOf({ pos: a.stand, side: a.side }, a.plan).lat >= -0.15 ? 'kill' : 'bkill') : strokeOf({ pos: a.stand, side: a.side }, a.plan)) : null;
  { const f = an.planKind !== null ? fancyAhead(a) : null; if (f) an.planKind = f; }
  const overK = an.planKind === 'over' || an.planKind === 'rth' || an.planKind === 'bover';
  an.antic = an.tPlan !== null && an.tPlan > -0.35 ? clamp(((killPl ? 1.0 : a.chase ? 0.45 : overK ? (globalThis.__v14815 || globalThis.__rhythmOld || an.planKind === 'bover' ? 0.8 : 1.2) : 0.48) - an.tPlan) / (overK && !a.chase ? 0.45 : 0.3), 0, 1) : 0; // 撲球早一點舉拍；頭頂球邊退邊側身引拍（影片比對：真人一退就側身舉拍）
  an.relax = (an.relax || 0) + ((a.fw && a.fw.recover && !a.plan ? (globalThis.__rhythmOld ? 1 : 0.35) : 0) - (an.relax || 0)) * 0.08; // 回位：新版拍子還是舉著（只放鬆一點） // 回位時放鬆（慢慢變）
  an.jumpProg = jumpOf(a).prog;
  an.stance = phase === 'serve' ? (a === serverActor ? (a.serveType === 'lserve' ? 'F' : 'B') : a === receiverActor || O25() ? recvSt(a, a.base || a.pos) : null) : null;
  // 全身轉向
  let yaw = 0;
  const swinging = Math.abs(simT - a.swingT) < 0.6 && !(simT - a.swingT > 0.22 && a.fw && a.fw.recover); // 打完開始回位：身體跟著轉回來（不然回位的腳步對著轉開的身體看起來會交叉）
  const kind = a.swingKind;
  const tgt = a.plan && a.stand ? a.stand : null;
  const rl = !O39() && a.fw && !a.fw.recover && a.fw.moves[a.fw.moves.length - 1].long && simT < a.fw.end + 0.35 && /^b?(under|side|lift|net)$/.test((swinging ? kind : an.planKind) || ''); a.rl = rl ? a.fw : a.rlF && simT < a.rlF.until && a.fw === a.rlF.fw0 ? a.rlF.f : null; if (a.rlF && !a.rlF.fw0 && a.fw && a.fw.recover) { a.rlF.fw0 = a.fw; a.rl = a.rlF.f; } // 轉身跑到後場撈低球：身體照跑步、跨步的方向，不要揮拍時又轉回來面對網
  if (a.rl) yaw = yawAt(a.rl, a.rl === a.fw ? simT : 1e9) ?? 0;
  else if (swinging && kind === 'bover') yaw = globalThis.__v14812 || simT < a.swingT - 0.1 ? 2.3 : 1.75; // 反手頭頂：背對網
  else if (!O18() && ((swinging && kind === 'tweener') || (!swinging && an.planKind === 'tweener'))) { // 胯下：背對網（影片：追到球後面、背對網從兩腿之間打）；往比較近的那一邊轉
    if (!(a.twS && simT - a.twAt < 0.3)) a.twS = (an.bodyYaw || 0) < 0 ? -1 : 1; a.twAt = simT; yaw = a.twS * 3.0;
  }
  else if (swinging && kind === 'behind') yaw = 0.9; // 背後接球：身體往左轉過去
  else if (!swinging && an.planKind === 'behind') yaw = 0.9 * an.antic;
  else if (kind === 'dive' && a.dive && simT - a.dive.t0 < DIVE_LEN) yaw = O19() ? a.dive.yaw : a.dive.yaw * (1 - (O21() ? smooth01((simT - a.dive.t0 - 0.93) / 0.27) : diveTurn(simT - a.dive.t0, a.dive.tc)));
  else if (!O19() && !swinging && an.planKind === 'dive' && a.plan) { const L = relOf(a, a.plan); yaw = clamp(Math.atan2(-L.lat, Math.max(0.05, L.fwd)), -1.75, 1.75) * (O22() ? 0.7 : 0.15) * an.antic; } // 還沒撲之前就先轉向球 // 魚躍：整個過程都朝撲出去的方向（趴著時身體不會轉）
  else if (swinging && a.lunge && a.lungeAt) yaw = clamp(Math.atan2(-a.lungeAt.lat, Math.max(0.2, a.lungeAt.fwd)), -1.1, 1.1); // 跨步朝向球
  else if (an.planKind === 'bover' && an.tPlan < 0.35) yaw = 2.3; // 反手頭頂：球過頭頂時才轉身背對網
  else if ((an.planKind === 'over' || an.planKind === 'rth') && an.antic > 0) { // 頭頂：側身（退後場時步法已經側過來的話，不要先轉回正面再轉過去）
    const fy = a.fw && simT < a.fw.end + 0.3 ? (yawAt(a.fw, simT) ?? 0) : 0;
    yaw = !O38() && Math.abs(fy) > 1.2 && an.tPlan > 0.35 && a.fw.moves.some(m => m.run) ? fy : Math.min(-1.0 * an.antic, fy < 0 ? Math.max(fy, -1.15) : 0); // 側身：肩膀對網（影片：幾乎轉 90°）
  }
  else if (swinging && (kind === 'bside' || kind === 'bunder' || kind === 'bnet' || kind === 'blift' || kind === 'bkill')) yaw = 0.8; // 反手：身體轉向左、右肩對著球
  else if (!globalThis.__v14810 && !globalThis.__rhythmOld && ((swinging && kind === 'side') || an.planKind === 'side') && (swinging || an.antic > 0)) { const f = a.fw && simT < a.fw.end + 0.3 ? yawAt(a.fw, simT) || 0 : 0, u = swinging ? 1 : an.antic; yaw = f + (Math.min(f, -0.6) - f) * u; } // 正手平抽：側身（影片：骨盆轉 60～70 度）
  else if (!globalThis.__v14810 && !globalThis.__rhythmOld && !swinging && an.planKind === 'bside' && an.antic > 0) { const f = a.fw && simT < a.fw.end + 0.3 ? yawAt(a.fw, simT) || 0 : 0; yaw = f + (0.8 - f) * an.antic; } // 反手：等球時右肩就先朝網，不要揮了才轉
  else if (a.fw && yawAt(a.fw, simT) !== null && simT < a.fw.end + 0.3) yaw = yawAt(a.fw, simT); // 照步法轉身
  else if (an.gait === 'back') yaw = -0.6; // 退後場：側身
  if (!O28() && dbl() && phase === 'rally' && a.fw && !a.plan && !swinging && kind !== 'dive' && simT < a.fw.end - 0.12) { // 雙打補位往前跑：身體轉向跑的方向（A-fGBSWH4tY：後排打完從邊線往前繞，最多轉約 70 度）；往後退一直面對網
    const f = -a.vel.z * a.side, l = a.vel.x * a.side, v = Math.hypot(f, l); if (f > 0.5 && v > 1.2) yaw = clamp(Math.atan2(-l, f) * 1.5, -1.2, 1.2) * smooth01((v - 1.2) / 1.2);
  }
  if (a.wide && phase === 'rally') { // 側跨步：骨盆照骨架轉（反手約 130 度、正手約 35 度），打完再轉回來
    const sw = swinging || simT - a.swingT < 0.6 && simT > a.swingT, k = sw ? kind : an.planKind, tc = sw ? a.swingT : a.plan ? a.plan.t : -9, w = wideOf(a, simT, k, tc), d = simT - tc; if (w > 0 && d > -0.6 && d < 0.6) yaw += (wideHip(a.wide.bh, d + 0.08) - yaw) * w * smooth01((d + 0.6) / 0.2) * (1 - (sw && a.fw && a.fw.recover ? smooth01((d - 0.16) / 0.2) : smooth01((d - 0.4) / 0.2)));
  }
  an.bodyYaw = yaw;
  { const tc = simT < a.swingT ? a.swingT : a.plan ? a.plan.t : 0; an.hitAt = a.fw && tc > simT ? bodyAt(a.fw, Math.min(tc, a.fw.end)) || a.pos : a.pos; } // 擊球那一刻人會在哪
  // 對手要擊球了嗎？（快打的瞬間才把拍子抬起來）
  const o = oppsOf(a).find(b => b.plan && !b.letGo) || other(a);
  const oT = o.plan && !o.letGo && shuttle.lastHitter && shuttle.lastHitter.side === a.side ? o.plan.t - simT : 9;
  an.alert = phase === 'rally' && oT < 0.45 && oT > -0.15 ? clamp(1 - (oT - 0.1) / 0.35, 0, 1) : 0;
  an.mode = o.plan && o.plan.y >= 2.2 && Math.abs(o.plan.z) < 5.4 ? 'def' : Math.abs(a.pos.z) < 2.6 ? 'net' : 'base';
  if (!O29() && phase === 'break') an.footSet = 'rest'; // 休息：腳自然站（照 CMU）
  an.dbl = !O27() && dbl(); if (an.dbl && phase === 'rally' && !a.plan && !an.footSet) an.footSet = { def: 'dD', net: 'dN', base: 'dB' }[an.mode]; // 雙打等球的站姿（照比賽骨架）
  // 移動時提早準備：要退後場打頭頂就先引拍；要上網打低球就先把拍子伸出去
  a.dead = phase === 'point' || phase === 'over'; an.look = shuttle.p;
  if (a.walk && simT < a.walk.t1 - 0.3) { const o = other(a); an.look = simT < a.walk.t1 - a.walk.dout || a.walk.D < 0.8 ? { x: a.walk.to.x + a.walk.ux * 2, y: 1.2, z: a.walk.to.z + a.walk.uz * 2 } : { x: o.pos.x, y: 1.4, z: o.pos.z }; } // 走路：看前面；快到了抬頭看對手
  if (window.__poseTest && a === me) Object.assign(an, window.__poseTest); // 測試用：固定姿勢（檢查站姿、穿模）
}

function fixed() {
  simT += DT;
  if (skPrev) { prevStep(); return; } // 試看絕招
  if (lesson && lesson.L && mach) machineTick();
  if (phase === 'feed') { floorTick(); moveActors(); if (simT >= phaseT) doFeed(); return; }
  if (phase === 'lessonwait') { floorTick(); return; }
  if (phase === 'drill') { moveActors(); if (drill) drillTick(); return; }
  if (phase === 'serve') {
    for (const a of actors) if (a.walk && simT < a.walk.t1 + DT) { const p = walkPos(a.walk, simT); a.vel = { x: (p.x - a.pos.x) / DT, z: (p.z - a.pos.z) / DT }; a.pos.x = p.x; a.pos.z = p.z; } else if (a.walk) a.vel = { x: 0, z: 0 }; // 連線：還沒走到的人把路走完
    holdShuttle();
    if (serverActor.sv) { const s = serverActor, q = s.sv; if (simT >= q.t) { s.sv = null; hit(s, q.key, q.o); } return; }
    if (auto(serverActor) && simT >= phaseT) {
      const s = serverActor;
      aiServe(s);
    }
    return;
  }
  if (phase === 'break') { floorTick(); moveActors(); breakTick(); return; }
  if (phase === 'review') { floorTick(); moveActors(); reviewTick(); return; } // 線審喊完、等挑戰
  if (phase === 'point' || phase === 'over') {
    floorTick();
    moveActors();
    if (phase === 'point' && walkAt && simT >= walkAt) walkToServe();
    if (phase === 'point' && (simT >= phaseT || (__cutT && simT >= __cutT && !(__cutT = 0)))) { if (pendingBreak) startBreak(); else setupServe(); }
    return;
  }
  if (phase === 'netwait') { floorTick(); moveActors(); if (!NETM) phase = 'point'; else if (simT >= phaseT && N.NET.host) { NETM.fallbacks = (NETM.fallbacks || 0) + 1; NETM.force = true; try { resolveLanding(); } finally { NETM.force = false; } } return; } // 連線：等對手判分（房主等 1.5 秒就自己判）
  const pPrev = { ...shuttle.p };
  if (!netHold()) { let go = true; if (pending && pending.warp > 0 && pending.warp < 1) { pending.acc = (pending.acc || 0) + pending.warp; if (pending.acc >= 1) pending.acc--; else go = false; } if (go) ballStep(); if (pending && pending.warp > 1) for (pending.acc = (pending.acc || 0) + pending.warp - 1; pending.acc >= 1; pending.acc--) ballStep(); }
  moveActors();
  if (simT >= (replanAt || 0)) { replanAt = simT + 0.08; for (const a of actors) replanKill(a); chaseMissed(me); }
  gdTick();
  for (const a of actors) if (auto(a) && a.plan && simT >= a.plan.t) aiTryHit(a);
  if (pending && simT >= pending.t) { if (pending.early) endEarly(null); const p = pending; pending = null; humanTryHit(p);
    if (p.dive && me.dive && me.dive.pre) { const D = me.dive; D.pre = 0; me.pos = { x: clamp(D.from.x + D.dir.x * D.len, -3.4, 3.4), z: D.from.z + D.dir.z * D.len }; me.vel = { x: 0, z: 0 }; me.fw = null; me.recoverUntil = me.pendingRecover = D.t0 + DIVE_LEN; } } // 撲了空：還是趴在撲出去的地方再起來
  if (shuttle.p.y <= 0) {
    // 落點用內插算到碰地的那一瞬間（一格之內球還會水平移幾公分，鷹眼要準到毫米）
    const f = pPrev.y > 0 ? pPrev.y / (pPrev.y - shuttle.p.y) : 1;
    shuttle.p.x = pPrev.x + (shuttle.p.x - pPrev.x) * f; shuttle.p.z = pPrev.z + (shuttle.p.z - pPrev.z) * f; shuttle.p.y = 0;
    if (flight.length) Object.assign(flight[flight.length - 1], { x: shuttle.p.x, y: 0, z: shuttle.p.z });
    if (NETM) NETM.landAt = performance.now(); // 測試用：落地到記分隔多久
    resolveLanding(); floorHit();
  }
}

// 球往前飛一格（鷹眼記錄、掛網）；連線快轉也用這個
// 連線：球飛到對面（別支手機控制的人）預定的擊球點，他的擊球訊息還沒到 → 球先停在拍子前面等一下（最多 0.45 秒），
// 不讓球飛過頭、訊息到了再整顆拉回來快轉（2026-12-25 iPhone：球突然出現在面前打不到）
const NET_HOLD = 0.45;
function netHold() {
  if (!NETM || !NETM.playing || phase !== 'rally' || shuttle.held || !shuttle.lastHitter || shuttle.netFault) return false;
  const r = actors.find(a => a.remote && a.plan && !a.letGo && a.side !== shuttle.lastHitter.side);
  if (!r || simT < r.plan.t) return false;
  const h = NETM.bhold && NETM.bhold.hitT === shuttle.hitT ? NETM.bhold : (NETM.bhold = { hitT: shuttle.hitT, t: simT });
  return simT - h.t < NET_HOLD;
}
function ballStep() {
  const zPrev = shuttle.p.z;
  step(shuttle);
  flight.push({ t: simT, x: shuttle.p.x, y: Math.max(0, shuttle.p.y), z: shuttle.p.z }); // 鷹眼重播用：最近 1.5 秒的球路
  while (flight.length && flight[0].t < simT - 1.5) flight.shift();
  if (!shuttle.netFault && Math.sign(zPrev) !== Math.sign(shuttle.p.z) && shuttle.p.y < NET_H) {
    shuttle.netFault = true; netSound();
    shuttle.p.z = zPrev > 0 ? 0.06 : -0.06;
    shuttle.v = { x: 0, y: Math.min(shuttle.v.y, 0), z: 0 };
    for (const a of actors) a.plan = null;
  }
}
// 羽毛球碰到地板：球頭（軟木）先著地 → 小小彈起來、往前滑一點、翻一下 → 最後側躺（球頭和羽毛邊緣都碰地）
function floorHit() {
  const v = shuttle.v, sp = Math.hypot(v.x, v.z);
  shuttle.lieDir = sp > 0.05 ? { x: v.x / sp, z: v.z / sp } : (shuttle.lieDir || { x: 0, z: -1 });
  shuttle.bounces = (shuttle.bounces || 0) + 1;
  floorSound(Math.min(1, -v.y / 6) * (shuttle.bounces === 1 ? 1 : 0.4));
  if (v.y < -1.5 && shuttle.bounces <= 2) { // 彈起來：軟木有彈性，羽毛很快把速度吃掉
    v.y = -v.y * (shuttle.bounces === 1 ? 0.3 : 0.18); v.x *= 0.45; v.z *= 0.45;
    shuttle.p.y = 0.001; shuttle.spin = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6);
  } else { shuttle.v = { x: 0, y: 0, z: 0 }; shuttle.restT = simT; shuttle.spin = 0; }
}
function floorTick() {
  if (shuttle.held || shuttle.restT) return;
  if (shuttle.p.y > 0) { step(shuttle); if (shuttle.p.y <= 0) { shuttle.p.y = 0; floorHit(); } }
  else if (!shuttle.restT) { shuttle.restT = simT; shuttle.v = { x: 0, y: 0, z: 0 }; }
}

// ---------------- 介面 ----------------
function updateScore() {
  $('#s0').textContent = scores[0]; $('#s1').textContent = scores[1];
  { const w = document.querySelectorAll('#score .who'); if (w.length >= 2) { w[0].textContent = dbl() ? '你們' : '你'; w[1].textContent = dbl() && !online() ? '電腦隊' : foeName(); } }
  $('#d0').classList.toggle('on', server === 0); $('#d1').classList.toggle('on', server === 1);
  arena.setScore(dbl() ? ['你們', online() ? '對手' : '電腦隊'] : ['你', foeName()], scores[0], scores[1], (evLabel() ? evLabel() + '・' : '') + (settings.games === 3 ? `局數 ${games[0]} : ${games[1]}` : `${settings.target} 分制`), { names: dbl() ? ['你們', online() ? '對手' : '電腦隊'] : ['你', foeName()], s: [...scores], games: [...games], n: settings.games, server, target: settings.target, label: evLabel() || (carNow ? (CR.CHAPTERS.find(c => c.ms.some(m => m.id === carNow.m.id)) || {}).t || '' : '') });
  $('#target').textContent = `${evLabel() ? evLabel() + '・' : ''}${settings.target} 分制${settings.games === 3 ? `・局數 ${games[0]}:${games[1]}` : ''}${settings.demo ? '・自動示範' : ''}`;
  staminaUI();
}
let popTimer;
function popup(main, sub, color) {
  if (main === '揮空') achWhiff();
  const el = $('#popup');
  el.innerHTML = `${main}<small>${sub}</small>`; el.style.color = color;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
}
function setHint() {
  lastZoneHint = '';
  if (lesson) { $('#hint').textContent = curL().hint; return; }
  let t = '';
  if (settings.demo) t = '自動示範中（按右上暫停可以回主選單）';
  else if (phase === 'serve' && serverActor === me) t = O18() ? '發球：往下滑＝短球（越長越深、斜滑換角度）｜往上滑＝高遠（快甩＝平快）' : '發球：往下滑＝短球（越長越深）｜往上滑＝後場：短＝平快、中＝平高、長＝高遠｜斜滑換角度';
  else if (phase === 'rally' && me.plan) t = '球進到打得到的範圍時，球旁邊的圈會亮起來';
  $('#hint').textContent = t;
}
const ZONE_HINT = {
  top: '高處（橘）｜往上＝高遠　先下再上＝跳殺　往下＝吊球',
  bh: '反手頭頂｜往上＝反手高遠　先下再上＝跳殺　往下＝吊球',
  high: '殺球點（紅）｜往上＝殺球　先下再上＝跳殺　往下＝吊球',
  mid: '腰部快球｜點一下＝平抽　往上滑＝挑球　往下滑＝擋網',
  low: '低球｜往上滑＝挑球　往下滑＝放網（勾一下＝搓球）　點一下＝推球',
  front: '網前高球｜往上滑＝撲球　往下滑＝放網',
  kill: '撲球機會！球比網高時往上滑＝撲球',
};
let lastZoneHint = '';
function zoneHint(r) {
  if (lesson || settings.demo) return;
  const killPlan = phase === 'rally' && me.plan && me.plan.kind === 'mid' && me.plan.y > 1.55 && Math.abs(me.plan.z) < 2.3 && shuttle.lastHitter !== me;
  const key = r && r.ok ? (r.zone !== 'low' && Math.abs(shuttle.p.z) < 2.6 && r.y > 1.55 ? 'front' : !O26() && (r.zone === 'high' || r.zone === 'top') && strokeOf(me, shuttle.p) === 'bover' ? 'bh' : r.zone) : killPlan ? 'kill' : '';
  if (key === lastZoneHint) return;
  lastZoneHint = key;
  if (key) $('#hint').textContent = ZONE_HINT[key]; else setHint();
}

let actx = null, master = null, crowdBed = null, rallyHits = 0;
const EXTRA_SFX = false; // 觀眾聲、球鞋、掛網、落地、裁判報分：使用者說先不要（2026-11-21），留著之後要再打開
function ensureAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
  if (actx.state === 'suspended') actx.resume();
  if (EXTRA_SFX && !crowdBed) startCrowdBed();
  loadHitSounds();
  applySound();
}
// ---------- 擊球聲：真實錄音＋球館回音 ----------
// 錄音：Freesound #497962（CC0），6 個乾淨的擊球；球館的回音用 ConvolverNode 加（體育館殘響約 1.5 秒、高頻衰減比較快）
let hitBufs = null, sqBufs = [], gymVerb = null;
function loadHitSounds() {
  if (hitBufs || !actx) return;
  hitBufs = {}; sqBufs = [];
  const dec = (b64, done) => {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    actx.decodeAudioData(u.buffer).then(done).catch(() => {});
  };
  for (const [k, b64] of Object.entries(HIT_WAVS)) dec(b64, b => { hitBufs[k] = b; });
  for (const b64 of Object.values(SQUEAK_WAVS)) dec(b64, b => sqBufs.push(b));
  // 球館的殘響：前面幾個早期反射（地板、牆、天花板）＋往後慢慢衰減、越來越悶的尾巴
  const sr = actx.sampleRate, len = Math.floor(1.6 * sr), ir = actx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr, a = Math.min(1, i / (sr * 0.012)) * Math.exp(-t / 0.33); // 約 1.5 秒衰減 60 dB
      const k = 0.15 + 0.8 * Math.exp(-t / 0.25); // 越後面高頻越少
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * a * 0.5;
    }
    for (const [ms, g] of [[11, 0.5], [23, 0.35], [41, 0.28], [67, 0.2], [93, 0.14]]) { const i = Math.floor(ms / 1000 * sr) + ch * 7; if (i < len) d[i] += g * (ch ? -1 : 1); }
  }
  gymVerb = actx.createConvolver(); gymVerb.buffer = ir;
  const wet = actx.createGain(); wet.gain.value = 0.55; gymVerb.connect(wet).connect(audioOut());
}
// 每種球的聲音：用哪幾個錄音、音量、音高（播放速度）、濾波、回音多寡
// gain＝這種球打到最用力（球速到 v[1]）時的音量；越輕越小聲，最小到 floor 倍（先定最大聲、往下調；輸出有限幅不會破音）
const HIT_SND = {
  heavy: { bank: ['b1', 'b2', 'b3'], gain: 1.0, rate: [0.9, 0.97], wet: 0.85, v: [150, 420], floor: 0.45 },    // 殺球：最響最脆、回音大（另外疊重擊層，見 smashLayers）
  clear: { bank: ['m1', 'b3', 'b2'], gain: 0.8, rate: [0.88, 0.95], wet: 0.55, thump: [150, 0.06, 0.14], v: [90, 230], floor: 0.5 }, // 高遠：紮實、比殺球悶一點
  drive: { bank: ['b1', 'b2', 'b3'], gain: 0.7, rate: [1.06, 1.14], wet: 0.3, v: [70, 220], floor: 0.45 },     // 平抽、撲球、推球：短、脆
  lift: { bank: ['m1', 'd1'], gain: 0.6, rate: [0.95, 1.02], wet: 0.45, v: [50, 170], floor: 0.45 },           // 挑球
  drop: { bank: ['d1', 'd2'], gain: 0.42, rate: [1.0, 1.08], wet: 0.4, lp: 3800, v: [40, 160], floor: 0.45 },  // 吊球：輕、悶
  net: { bank: ['d1', 'd2', 'm1'], gain: 0.24, rate: [1.25, 1.38], wet: 0.25, hp: 1200, v: [5, 60], floor: 0.4 }, // 網前小球：很輕的「噠」
};
// 殺球的震撼感：在錄音之外再疊三層
//  1. 擊中瞬間更脆的「啪」（高頻爆音 15 ms）  2. 胸口感受到的低頻「碰」（110→45 Hz）  3. 球飛出去的「咻」（風切聲由高往低掃）
function smashLayers(pf, far, jump) {
  const t = actx.currentTime, k = far ? 0.4 : 1;
  noiseHit(0.016, 4500, 0.7, 0.75 * pf * k, 'highpass', 5);
  if (!far) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.85 * pf * (jump ? 1.2 : 1), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(audioOut()); o.start(t); o.stop(t + 0.25);
  }
  const n = Math.floor(0.38 * actx.sampleRate), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const u = i / n; d[i] = (Math.random() * 2 - 1) * Math.min(1, u * 25) * Math.pow(1 - u, 2.2); }
  const s = actx.createBufferSource(); s.buffer = b;
  const f = bq('bandpass', 5200, 1.4); f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.38);
  const g = actx.createGain(); g.gain.value = 0.32 * pf * k;
  s.connect(f).connect(g).connect(audioOut());
  if (gymVerb) { const w = actx.createGain(); w.gain.value = 0.4; g.connect(w).connect(gymVerb); }
  s.start(t + 0.02);
}
const SND_OF = { smash: 'heavy', jumpsmash: 'heavy', slicesmash: 'heavy', stick: 'heavy', kill: 'heavy', clear: 'clear', aclear: 'clear', lserve: 'clear',
  drive: 'drive', push: 'drive', lift: 'lift', fserve: 'lift', fastdrop: 'drop', slowdrop: 'drop', slicedrop: 'drop', block: 'net', net: 'net', spin: 'net', cross: 'net', sserve: 'net' };
// 每種球「輕～最用力」的球速範圍（km/h，照自動示範實測：殺球 266～301、跳殺 335、突擊約 205、撲球 134～151、高遠 127～228、挑球 59～162、網前 20～36…）
const SND_V = { smash: [220, 360], jumpsmash: [280, 420], slicesmash: [200, 320], stick: [160, 250], kill: [100, 175],
  clear: [110, 230], aclear: [120, 200], lserve: [90, 140], drive: [80, 200], push: [40, 90], lift: [50, 170], fserve: [60, 130],
  fastdrop: [70, 120], slicedrop: [55, 110], slowdrop: [28, 60], block: [22, 50], net: [15, 40], spin: [15, 40], cross: [15, 40], sserve: [32, 50] };
function hitSample(key, far, kmh, quality) {
  const S = HIT_SND[SND_OF[key] || 'drive'], names = S.bank.filter(n => hitBufs && hitBufs[n]);
  if (!names.length) return false;
  const src = actx.createBufferSource(); src.buffer = hitBufs[names[Math.floor(Math.random() * names.length)]];
  src.playbackRate.value = rand(S.rate[0], S.rate[1]);
  let node = src;
  if (S.lp) node = node.connect(bq('lowpass', S.lp, 0.7));
  if (S.hp) node = node.connect(bq('highpass', S.hp, 0.7));
  if (far) node = node.connect(bq('lowpass', 5200, 0.7)); // 對面場：遠一點、悶一點
  // 力道：這一拍的球速在這種球的範圍裡算多用力（0～1）；打得勉強的（poor）再小聲一點
  const V = SND_V[key] || S.v, pf = clamp((kmh - V[0]) / (V[1] - V[0]), 0, 1) * (quality === 'poor' ? 0.7 : 1);
  const speedK = S.floor + (1 - S.floor) * pf;
  const g = actx.createGain(); g.gain.value = S.gain * speedK * (far ? 0.55 : 1) * rand(0.94, 1.03);
  node.connect(g); g.connect(audioOut());
  if (gymVerb) { const w = actx.createGain(); w.gain.value = Math.min(1, S.wet + (far ? 0.2 : 0)); g.connect(w).connect(gymVerb); }
  src.start();
  if (S.thump && !far) thump(S.thump[0], S.thump[1], S.thump[2] * speedK);
  if (S === HIT_SND.heavy) smashLayers(0.35 + 0.65 * pf, far, key === 'jumpsmash');
  if (key === 'slicesmash' || key === 'slicedrop') noiseHit(0.07, 6500, 1.2, 0.12 * (far ? 0.5 : 1), 'bandpass', 2); // 切：拍面擦過的「嘶」
  if (key === 'spin') noiseHit(0.08, 5200, 3, 0.08, 'bandpass', 1); // 搓球
  return true;
}
function audioOut() {
  if (!master) {
    master = actx.createGain(); master.gain.value = VOLS[settings.vol] ?? 1;
    const lim = actx.createDynamicsCompressor(); // 限幅：殺球＋回音疊在一起也不會破音
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.15;
    master.connect(lim).connect(actx.destination);
  }
  return master;
}
const VOLS = [0, 0.4, 0.7, 1]; // 音量：關／小／中／大
function applySound() {
  if (master) master.gain.value = VOLS[settings.vol] ?? 1;
  if (crowdBed) crowdBed.gain.value = settings.crowd ? 0.05 : 0;
  arena.setCrowdVisible(true);
}
// 雜訊緩衝（env(i/n) 決定音量變化）
function noiseBuf(sec, env) {
  const n = Math.floor(sec * actx.sampleRate), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * env(i / n, i);
  return b;
}
function play(buf, chain, gain, when = 0) {
  const s = actx.createBufferSource(); s.buffer = buf;
  let node = s; for (const f of chain) node = node.connect(f);
  const g = actx.createGain(); g.gain.value = gain; node.connect(g).connect(audioOut());
  s.start(actx.currentTime + when); return s;
}
const bq = (type, freq, q = 1) => { const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
// 觀眾的背景人聲：一直循環、很小聲
function startCrowdBed() {
  const sr = actx.sampleRate, k = [0.31, 0.53, 0.87, 1.37].map(f => [f, Math.random() * 6.28]);
  const buf = noiseBuf(6, (u, i) => { const t = i / sr; return 0.55 + 0.45 * k.reduce((a, [f, p]) => a + Math.sin(t * f * 6.28 + p) / 4, 0); });
  const s = actx.createBufferSource(); s.buffer = buf; s.loop = true;
  crowdBed = actx.createGain(); crowdBed.gain.value = 0;
  s.connect(bq('bandpass', 520, 0.7)).connect(bq('lowpass', 1400)).connect(crowdBed).connect(audioOut()); s.start();
}
// 觀眾吶喊（「喔～」「耶～」）：雜訊通過人聲的共振峰
function roar(level, f1 = 650) {
  if (!EXTRA_SFX || !actx || !settings.crowd) return;
  const len = 1.2 + level * 1.2;
  const buf = noiseBuf(len, u => Math.min(1, u * 12) * Math.pow(1 - u, 1.6));
  play(buf, [bq('bandpass', f1, 1.6)], 0.9 * level);
  play(buf, [bq('bandpass', f1 * 1.75, 2.2)], 0.45 * level);
  crowdCheer = Math.max(crowdCheer, level * 0.6);
}
// 掌聲：很多個短短的「啪」，隨機時間點
function applause(level) {
  if (!EXTRA_SFX || !actx || !settings.crowd) return;
  const sr = actx.sampleRate, len = 1.6 + level * 2.2, n = Math.floor(len * sr), b = actx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const claps = Math.floor((120 + 520 * level) * len);
  for (let c = 0; c < claps; c++) {
    const u = Math.pow(Math.random(), 1.4), i0 = Math.floor(u * n), amp = (0.3 + Math.random() * 0.7) * Math.pow(1 - u, 0.8), L = Math.floor(sr * (0.004 + Math.random() * 0.006));
    for (let i = 0; i < L && i0 + i < n; i++) d[i0 + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / (L * 0.3));
  }
  for (let i = 0; i < Math.min(n, sr * 0.05); i++) d[i] *= i / (sr * 0.05);
  play(b, [bq('highpass', 700), bq('peaking', 2200, 1)], 0.16 + 0.1 * level);
}
// 球鞋摩擦聲（跨步、急停、跳起落地）
// 球鞋摩擦地板的「吱」：真實錄音、小小聲（跨步、急停、跳殺落地、蹬回）；k＝這一下多用力
function squeak(a, delay = 0, k = 1) {
  if (!actx || !sqBufs.length || !settings.squeak || Math.random() < 0.55) return; // 不是每一步都吱（使用者：再少一點，約一半不響）
  if (simT - (a.lastSq || -9) < 1.0) return; a.lastSq = simT; // 同一人 1 秒內最多一聲
  const near = a.side === me.side ? 1 : 0.5;
  const src = actx.createBufferSource(); src.buffer = sqBufs[Math.floor(Math.random() * sqBufs.length)];
  src.playbackRate.value = rand(0.9, 1.15);
  const g = actx.createGain(); g.gain.value = 0.055 * near * k * rand(0.8, 1.1); // 使用者：再小聲一點（0.11 → 0.055，約擊球聲的 1/12）
  let node = src.connect(bq('highpass', 700, 0.7));
  if (near < 1) node = node.connect(bq('lowpass', 4500, 0.7));
  node.connect(g).connect(audioOut());
  if (gymVerb) { const w = actx.createGain(); w.gain.value = 0.25; g.connect(w).connect(gymVerb); }
  src.start(actx.currentTime + delay);
  if (window.__sqLog) window.__sqLog.push(k); // 測試用
}
// 球打到網子：網子晃動的悶聲
function netSound() { if (EXTRA_SFX && actx) { noiseHit(0.16, 260, 0.7, 0.55, 'lowpass', 2); noiseHit(0.05, 1300, 1, 0.12); } }
// 球落地：軟木頭敲到地板的「叩」
function floorSound(k) { if (EXTRA_SFX && actx && k > 0.05) { noiseHit(0.025, 1700, 2.2, 0.45 * k, 'bandpass', 4); thump(420, 0.04, 0.12 * k); } }
// 得分時觀眾的反應：來回越多拍、殺球、壓線越熱烈；你（你們）得分比電腦得分熱烈
// 得分、失分的反應（2027-01-01，CMU 動作捕捉）：不是每一分都有，漂亮的得分和長回合比較大
const REACT_T = { cheer: 0.95, argh: 1.15, fist: 0.95, shrug: 0.8 }; // 反應做到幾秒才開始走
function reactPt(w, reason) {
  if (O29() || lesson || drill) return;
  const k = shuttle.lastHitter?.lastKey, nice = reason === '落地得分' && ['smash', 'stick', 'slicesmash', 'jumpsmash', 'kill'].includes(k), big = (nice ? 0.45 : 0.1) + Math.min(0.4, Math.max(0, rallyHits - 5) * 0.05);
  for (const a of actors) {
    const won = a.side === w.side, r = Math.random(), mine = a === shuttle.lastHitter || !dbl(), K = r < big * (mine ? 1 : 0.6) ? (won ? 'cheer' : 'argh') : r < big + 0.35 ? (won ? 'fist' : 'shrug') : null;
    const free = Math.max(simT + (won ? 0.15 : 0.3) + Math.random() * 0.15, (a.swingT ?? -9) + 0.6, a.dive && simT - a.dive.t0 < DIVE_LEN ? a.dive.t0 + DIVE_LEN : 0); a.react = K && free < simT + 1 ? { k: K, t0: free } : null;
  }
}
function reactEnd(i) { // 比賽結束：贏的舉手再握拳，輸的懊惱，最後手插腰
  if (O29()) return; for (const a of actors) { const won = (a.side === me.side) === (i === 0), t0 = Math.max(simT + 0.25, (a.swingT ?? -9) + 0.6, a.dive && simT - a.dive.t0 < DIVE_LEN ? a.dive.t0 + DIVE_LEN : 0), rest = { k: 'hips', hold: 1, next: { k: 'sway', loop: 1 } }; a.react = won ? { k: 'cheer', t0, hold: 1, next: { k: 'fist', hold: 1, next: rest } } : { k: 'argh', t0, hold: 1, next: rest }; }
}
function crowdReact(w, reason, gameWon, won) {
  if (lesson || !actx) return;
  const mine = w.side === me.side;
  let lv = 0.3 + Math.min(0.35, rallyHits * 0.03);
  const nearLine = reason === '落地得分' && Math.min(halfW() - Math.abs(shuttle.p.x), COURT.halfL - Math.abs(shuttle.p.z)) < 0.15;
  if (nearLine || ['smash', 'stick', 'slicesmash', 'jumpsmash', 'kill'].includes(shuttle.lastHitter?.lastKey)) lv += 0.15;
  if (reason !== '落地得分') lv *= 0.55; // 對方失誤：掌聲比較小
  if (!mine) lv *= 0.6;
  if (gameWon) lv = won ? 1 : 0.85;
  applause(Math.min(1, lv));
  if (lv > 0.45) roar(lv * (mine ? 1 : 0.7));
  crowdCheer = Math.max(crowdCheer, lv);
}
// 裁判報分（瀏覽器的語音）：發球方的分數先講；換發球、局點、賽點也會講
function say(text) {
  if (!EXTRA_SFX || !settings.call || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = 1.05; u.volume = settings.sound ? 1 : 0;
    const v = speechSynthesis.getVoices().find(v => /zh[-_]TW/i.test(v.lang)) || speechSynthesis.getVoices().find(v => /^zh/i.test(v.lang));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) {}
}
function umpireCall(i, prevServer, gameWon, won, T, cap) {
  if (lesson) return; if (arena.ump) arena.ump.on(won ? 'end' : 'point', { side: (won ? i : server) === 0 ? 1 : -1 }); // 主審：記分、抬頭報分
  if (won) { setTimeout(() => say('比賽結束'), 400); return; }
  if (gameWon) { setTimeout(() => say(`第${games[0] + games[1]}局，${i === 0 ? (dbl() ? '你們' : '你') : '電腦'}勝`), 400); return; }
  const a = scores[server], b = scores[1 - server];
  let t = a === b ? `${a}平` : `${a}比${b}`;
  if (server !== prevServer) t = '換發球，' + t;
  const hi = Math.max(a, b), lo = Math.min(a, b);
  if (hi !== lo && ((hi >= T - 1 && hi - lo >= 1) || hi === cap - 1)) {
    const lead = a > b ? server : 1 - server, need = settings.games === 3 ? 2 : 1;
    t += games[lead] + 1 >= need ? '，賽點' : '，局點';
  }
  setTimeout(() => say(t), 450);
}
// 擊球聲：noise＝拍線打到球的「啪」；thump＝低音的力量感
function noiseHit(len, freq, q, gain, type = 'bandpass', decay = 3) {
  const n = Math.floor(len * actx.sampleRate), b = actx.createBuffer(1, n, actx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
  const s = actx.createBufferSource(); s.buffer = b;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = actx.createGain(); g.gain.value = gain;
  s.connect(f).connect(g).connect(audioOut()); s.start();
}
function thump(freq, len, gain) {
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audioOut()); o.start(t); o.stop(t + len);
}
// 擊球的三種感覺：heavy（殺、撲）、solid（高遠、挑、抽、推）、soft（放網、搓、吊、擋）
const FEEL = { smash: 'heavy', jumpsmash: 'heavy', slicesmash: 'heavy', stick: 'heavy', kill: 'heavy',
  clear: 'solid', aclear: 'solid', lift: 'solid', lserve: 'solid', fserve: 'solid', drive: 'solid', push: 'solid', fastdrop: 'solid' };
const feelOf = key => FEEL[key] || 'soft';
// 測試用：播某一種擊球聲，量 0.4 秒內輸出的最大音量
window.__sfx = async (key, far = false, kmh = 300) => {
  ensureAudio(); await new Promise(r => setTimeout(r, 300));
  const an = actx.createAnalyser(); an.fftSize = 2048; audioOut().connect(an);
  const d = new Float32Array(an.fftSize); let pk = 0, ss = 0, n = 0;
  const ok = hitSample(key, far, kmh, 'good'), t0 = performance.now();
  while (performance.now() - t0 < 400) { an.getFloatTimeDomainData(d); for (const v of d) { pk = Math.max(pk, Math.abs(v)); ss += v * v; n++; } await new Promise(r => setTimeout(r, 20)); }
  audioOut().disconnect(an);
  return { ok, bufs: Object.keys(hitBufs || {}).length, peak: +pk.toFixed(3), rms: +Math.sqrt(ss / n).toFixed(4) };
};
function sfx(key, a, kmh = 0, quality) {
  const feel = feelOf(key);
  const mine = !a || a.side === me.side;
  try { if (mine && settings.vib && navigator.vibrate) navigator.vibrate(feel === 'heavy' ? 35 : feel === 'solid' ? 15 : 5); } catch (e) {} // 手機震動（Android）：只有自己這邊擊球才震
  if (!actx) return;
  if (window.__sfxLog) window.__sfxLog.push([key, kmh, quality]); // 測試用
  if (hitSample(key, !mine, kmh, quality)) return; // 有錄音就用錄音；還沒載入好才用下面的合成聲
  if (feel === 'heavy') { noiseHit(0.035, 4200, 0.7, 1.4, 'highpass', 2); noiseHit(0.07, 1100, 1, 0.9); thump(130, 0.12, 0.7); }
  else if (feel === 'solid') { noiseHit(0.05, 1500, 1.1, 0.85); thump(170, 0.07, 0.3); }
  else { noiseHit(0.025, 2800, 2.2, 0.28, 'bandpass', 4); if (key === 'spin') noiseHit(0.08, 5200, 3, 0.12, 'bandpass', 1); }
}
// 擊球閃光：打到的那一點亮一圈（重擊大又亮、輕球幾乎沒有）
const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
const flash = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.12, 24), flashMat); flash.visible = false; scene.add(flash);
let flashT = 0, flashMax = 0;
function hitFlash(p, feel) {
  if (feel === 'soft') return;
  flash.position.set(p.x, p.y, p.z); flash.visible = true; flashT = 0; flashMax = feel === 'heavy' ? 1 : 0.5;
  flashMat.color.set(feel === 'heavy' ? 0xffe08a : 0xffffff);
}
function updateFlash(dt) {
  if (!flash.visible) return;
  flashT += dt; const u = flashT / 0.16;
  if (u >= 1) { flash.visible = false; return; }
  flash.scale.setScalar((1 + u * 5) * (flashMax > 0.7 ? 1.6 : 1)); flash.quaternion.copy(camera.quaternion); flashMat.opacity = (1 - u) * flashMax;
}

// 滑動軌跡
let swipePts = null, swipeFade = 0;
attachGesture(swipeCv, {
  onStart: () => {
    ensureAudio();
    me.touching = true; earlyUsed = false; mvS = null;
    const r = reachInfo();
    me.prepKind = strokeOf(me, r ? shuttle.p : me.plan ? me.plan : { x: me.pos.x, y: 2.5, z: me.pos.z });
  },
  onMove: pts => {
    if (!pts) { me.charge = 0; me.touching = false; if (pending && pending.early) endEarly(null); earlyUsed = false; return; } // 手勢被取消
    swipePts = pts.slice(); swipeFade = 1; me.charge = chargeOf(pts, swipeCv.clientHeight); mvTrack(pts); guideTouch(); if (!earlyUsed && !guideFreeze()) tryEarly(pts);
    if (!O18() && phase === 'serve' && serverActor === me && !settings.demo && !me.sv) { // 還在滑就先告訴你現在放開會發什麼球
      const g = analyze(pts, swipeCv.getBoundingClientRect()); $('#hint').textContent = g.type === 'tap' || g.dir === 'down' ? '現在放開：發短球' : `現在放開：發${svName(svAng(g))}（滑越長越高）`;
    }
  },
  onEnd: g => { me.charge = 0; me.touching = false; if (guideSwipe(g)) { earlyUsed = false; swipeFade = 1; return; } if (drill) { openHome('practice'); return; } if (earlyUsed) { earlyUsed = false; if (pending && pending.early) endEarly(g); swipeFade = 1; return; } if (!settings.demo && phase !== 'over') humanSwing(g); swipeFade = 1; },
});
function drawSwipe(rdt) {
  const w = swipeCv.clientWidth, h = swipeCv.clientHeight;
  sctx.clearRect(0, 0, w, h);
  if (!swipePts || swipeFade <= 0) return;
  const r = swipeCv.getBoundingClientRect();
  sctx.lineCap = 'round'; sctx.lineJoin = 'round';
  sctx.strokeStyle = `rgba(255,255,255,${0.75 * swipeFade})`; sctx.lineWidth = 6;
  sctx.beginPath();
  swipePts.forEach((p, i) => { const x = p.x - r.left, y = p.y - r.top; i ? sctx.lineTo(x, y) : sctx.moveTo(x, y); });
  sctx.stroke();
  swipeFade -= rdt * 2.2;
  if (me.charge > 0) { // 蓄力條
    const bh = h * 0.3, bx = w - 22, by = h * 0.62;
    sctx.fillStyle = 'rgba(0,0,0,0.45)'; sctx.fillRect(bx, by - bh, 10, bh);
    sctx.fillStyle = me.charge >= 1 ? '#ff6f61' : '#2f8fe8'; sctx.fillRect(bx, by - bh * me.charge, 10, bh * me.charge);
    sctx.fillStyle = '#fff'; sctx.font = '700 12px "Noto Sans TC",sans-serif'; sctx.fillText('蹲低', bx - 8, by + 16);
  }
}

// 設定面板（B 版介面：主選單底部分頁＋比賽中暫停；設定分成操作／畫面／聲音三類）
const SET_GROUPS = `
<details><summary><span>操作</span><span class="val v-op"></span></summary>
  <div class="row"><span>擊球提示圈<small>球進到打得到的範圍時亮圈</small></span><div class="seg" data-k="ring"><button data-v="0">關</button><button data-v="1">開</button></div></div>
  <div class="row"><span>擊球慢動作輔助<small>球快到時稍微放慢，比較好抓時機</small></span><div class="seg" data-k="assist"><button data-v="0">關</button><button data-v="1">開</button></div></div>
  <div class="row"><span>慢動作<small>整場都放慢一半，練習用</small></span><div class="seg" data-k="slow"><button data-v="0">關</button><button data-v="1">開</button></div></div>
  <div class="row"><span>絕招發動<small>能力練到 20 點覺醒；手按＝按右邊的圓鈕</small></span><div class="seg" data-k="skMode"><button data-v="0">自動</button><button data-v="1">手按</button></div></div>
  <div class="row"><span>滑動校正<small>照你的手調整：短滑、長滑、慢滑、快滑</small></span><button class="onbre" data-cal="1">校正</button></div>
  <div class="row lvrow"><span>電腦示範的強度<small>電腦替你打的時候有多強</small></span><div class="lvbox"><input type="range" class="lv" data-k="mateLv" min="1" max="10" step="1" aria-label="電腦示範的強度"><output></output></div></div>
  <div class="row"><span>新手引導<small>邊打邊學三種滑法，約 3 分鐘</small></span><button class="onbre" data-onb="1">重新跑一次</button></div>
</details>
<details><summary><span>畫面</span><span class="val v-view"></span></summary>
  <div class="row"><span>視角</span><div class="seg" data-k="cam"><button data-v="0">標準</button><button data-v="1">近距離</button><button data-v="2">肩後</button><button data-v="3">球員</button></div></div>
  <div class="row"><span>鷹眼<small>壓線球重播落點；挑戰制＝你決定要不要挑戰</small></span><div class="seg" data-k="hawk"><button data-v="0">關</button><button data-v="1">自動重播</button><button data-v="2">挑戰制</button></div></div>
  <div class="row"><span>絕招特效</span><div class="seg" data-k="skFx"><button data-v="0">關</button><button data-v="1">小</button><button data-v="2">標準</button></div></div>
</details>
<details><summary><span>聲音</span><span class="val v-snd"></span></summary>
  <div class="row"><span>音量</span><div class="seg" data-k="vol"><button data-v="0">關</button><button data-v="1">小</button><button data-v="2">中</button><button data-v="3">大</button></div></div>
  <div class="row"><span>球鞋摩擦聲</span><div class="seg" data-k="squeak"><button data-v="0">關</button><button data-v="1">開</button></div></div>
  <div class="row"><span>震動<small>自己擊球時手機震一下（Android）</small></span><div class="seg" data-k="vib"><button data-v="0">關</button><button data-v="1">開</button></div></div>
</details>`;
document.querySelectorAll('.setgroups').forEach(el => { el.innerHTML = SET_GROUPS; });
// ---------- 滑動校正（2027-01-01）：照每個人的手，量短滑、長滑、慢滑、快滑 ----------
let swCal = null; try { swCal = JSON.parse(localStorage.getItem('bm-swcal') || 'null'); } catch (e) {} // 跟手機大小、拿法有關，只存這支手機，不跟著帳號走
setCal(swCal); if (!calOk(swCal)) swCal = null;
const CAL_STEPS = [['a', '短短滑', '放小一點、收力時你會滑多短？就滑那麼短。'], ['b', '長長滑', '想打到底線時，滑你覺得最順、最長的那一下。不用滑到頂。'], ['s', '慢慢滑', '長度隨意，照你想打「又高又慢」的感覺慢慢滑。'], ['f', '快快滑', '長度隨意，照你想打「又平又快」的感覺甩過去。']];
const calEl = document.createElement('div'); calEl.id = 'swcal'; calEl.className = 'overlay hidden'; $('#help').after(calEl);
{ const st = document.createElement('style'); st.textContent = `
  #swcal { display:flex; flex-direction:column; gap:8px; overflow:hidden; z-index:9; padding-bottom:calc(16px + env(safe-area-inset-bottom)); } #swcal.hidden { display:none; }
  #swcal .ctop { display:flex; align-items:center; justify-content:space-between; } #swcal .ctop b { font-size:20px; color:var(--ink); } #swcal p { margin:0; font-size:15px; min-height:48px; }
  #calpad { position:relative; flex:1; min-height:240px; border:1px solid var(--line); border-radius:16px; background:var(--panel); touch-action:none; user-select:none; -webkit-user-select:none; overflow:hidden; } #calpad canvas { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
  #calpad .cmid { position:absolute; left:0; right:0; top:16px; text-align:center; font-size:15px; color:var(--dim); pointer-events:none; padding:0 14px; } #calpad .cnum { display:block; font-size:34px; font-weight:800; color:var(--accent); font-variant-numeric:tabular-nums; }
  .cbar { display:grid; grid-template-columns:44px 1fr 64px; align-items:center; gap:10px; font-size:15px; } .cbar i { display:block; height:12px; border-radius:6px; background:var(--line); overflow:hidden; } .cbar i u { display:block; height:100%; width:0; background:var(--accent); } .cbar em { font-style:normal; font-weight:700; text-align:right; }
  #swcal .cbtn { display:flex; gap:8px; } #swcal .cbtn .btn { flex:1; margin:4px 0 0; } #swcal .cbtn .btn:not(.main) { background:var(--panel); color:var(--ink); border:1px solid var(--line); box-shadow:none; font-weight:600; }`; document.head.appendChild(st); }
const calS = { step: 0, got: [], v: {}, msg: '', last: null };
const calMed = A => [...A].sort((x, y) => x - y)[A.length >> 1];
function calShow() {
  const n = calS.step, done = n >= CAL_STEPS.length, S = CAL_STEPS[n];
  calEl.innerHTML = `<div class="ctop"><b>滑動校正</b><button class="onbre" data-c="x">關閉</button></div>
    ${done ? `<p>校正好了。在下面試滑看看：<b>長短＝打多遠，快慢＝球多快</b>。</p>` : `<div class="odots">${CAL_STEPS.map((_, i) => `<i class="${i === n ? 'on' : i < n ? 'done' : ''}"></i>`).join('')}</div><p><b>${S[1]}，往上滑 3 次。</b>${S[2]}</p>`}
    <div id="calpad"><canvas></canvas><div class="cmid">${calS.msg ? `${calS.msg}` : done ? '在這裡試滑' : '在這裡滑'}${done ? '' : `<span class="cnum">${calS.got.length} / 3</span>`}</div></div>
    ${done ? `<div class="cbar"><span>距離</span><i><u id="cbl"></u></i><em id="cbt">–</em></div><div class="cbar"><span>速度</span><i><u id="cbv"></u></i><em id="cbw">–</em></div>` : ''}
    <div class="cbtn">${done ? '<button class="btn" data-c="off">恢復預設</button><button class="btn" data-c="re">重新校正</button><button class="btn main" data-c="x">完成</button>' : n || calS.got.length ? '<button class="btn" data-c="re">從頭來</button>' : ''}</div>`;
  if (done && calS.last) calBars(calS.last);
}
function calBars(g) { const l = clamp((calLen(g.lenN) - 0.09) / 0.27, 0, 1), v = clamp(calSpd(g.speedN) / 4, 0, 1); $('#cbl').style.width = `${Math.round(l * 100)}%`; $('#cbv').style.width = `${Math.round(v * 100)}%`; $('#cbt').textContent = l < 0.33 ? '近' : l < 0.7 ? '中' : '遠'; $('#cbw').textContent = v < 0.35 ? '慢' : v < 0.7 ? '中' : '快'; }
function calOpen() { Object.assign(calS, { step: swCal ? 4 : 0, got: [], v: {}, msg: '', last: null }); calEl.classList.remove('hidden'); calShow(); }
function calSave(c) { swCal = c; setCal(c); if (!SBX) try { c ? localStorage.setItem('bm-swcal', JSON.stringify(c)) : localStorage.removeItem('bm-swcal'); } catch (e) {} calRow(); }
function calRow() { document.querySelectorAll('[data-cal]').forEach(b => { const t = b.classList.contains('item') ? b.querySelector('.val') : b; t.textContent = swCal ? '已校正 ›' : '校正 ›'; }); }
function calSwipe(pts) {
  const g = analyzeRaw(pts, swipeCv.getBoundingClientRect()); calS.msg = '';
  if (calS.step >= 4) { if (g.type === 'swipe') { calS.last = g; calBars(g); } return; }
  if (g.type !== 'swipe') calS.msg = '太短了，像點一下。再滑一次';
  else if (g.dir !== 'up') calS.msg = '這裡請往上滑';
  else {
    const k = CAL_STEPS[calS.step][0]; calS.got.push(k === 'a' || k === 'b' ? g.lenN : g.speedN);
    if (calS.got.length >= 3) {
      const m = calS.v[k] = calMed(calS.got), V = calS.v; calS.got = [];
      if (k === 'b' && m < Math.max(V.a * 1.5, V.a + 0.06)) calS.msg = '跟短滑差不多長，再滑長一點';
      else if (k === 'f' && m < V.s * 1.5) calS.msg = '跟慢滑差不多快，再甩快一點';
      else if (++calS.step === 4) calSave({ a: V.a, b: V.b, s: V.s, f: V.f });
    }
  }
  calShow();
}
{ let pts = null, id = null;
  const P = e => ({ x: e.clientX, y: e.clientY, t: e.timeStamp }), draw = () => { const c = calEl.querySelector('canvas'); if (!c || !pts) return; const r = c.getBoundingClientRect(); if (c.width !== Math.round(r.width) || c.height !== Math.round(r.height)) { c.width = Math.round(r.width); c.height = Math.round(r.height); } const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.strokeStyle = '#2f8fe8'; x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.beginPath(); pts.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p.x - r.left, p.y - r.top)); x.stroke(); };
  calEl.addEventListener('pointerdown', e => { const pad = e.target.closest('#calpad'); if (!pad || id !== null) return; id = e.pointerId; try { pad.setPointerCapture(id); } catch (x) {} pts = [P(e)]; e.preventDefault(); });
  calEl.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const L = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of L.length ? L : [e]) pts.push({ x: c.clientX, y: c.clientY, t: c.timeStamp || e.timeStamp }); draw(); });
  calEl.addEventListener('pointerup', e => { if (e.pointerId !== id) return; pts.push(P(e)); const q = pts; id = pts = null; calSwipe(q); });
  calEl.addEventListener('pointercancel', e => { if (e.pointerId === id) id = pts = null; });
  calEl.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c; if (c === 'x' || c === 'off') { if (c === 'off') calSave(null); calEl.classList.add('hidden'); if (calS.back) { const f = calS.back; calS.back = null; f(); } else if (window.__onb) nbBuild(); return; } Object.assign(calS, { step: 0, got: [], v: {}, msg: '', last: null }); calShow(); });
}
document.querySelector('.tab[data-tab="practice"] .ptwo').insertAdjacentHTML('afterend', '<div class="list" style="margin-top:10px"><button class="item" data-cal="1"><span>滑動校正<small>怎麼滑都差不多？照你的手調整長短和快慢</small></span><span class="val"></span></button></div>');
document.addEventListener('click', e => { if (e.target.closest('[data-cal]')) calOpen(); }); calRow();
window.__cal = { set: calSave, get v() { return swCal; }, open: calOpen };
const lvText = k => `${settings[k]}・${LV_NAME(settings[k])}`;
const ADJ_ROWS = [['oSpd', '跑速'], ['oRea', '反應'], ['oSta', '穩定', '完美擊球多、勉強擊球少'], ['oAcc', '落點', '準度、會不會打你的空檔和反手'], ['oAtk', '進攻', '多殺球或多拉高遠']];
document.querySelectorAll('.adjrows').forEach(el => { el.innerHTML = ADJ_ROWS.map(([k, t, d]) => `<div class="row"><span>${t}${d ? `<small>${d}</small>` : ''}</span><div class="seg" data-k="${k}"><button data-v="-1">弱</button><button data-v="0">標準</button><button data-v="1">強</button></div></div>`).join(''); });
document.addEventListener('input', e => {
  const r = e.target.closest('input.lv'); if (!r) return;
  settings[r.dataset.k] = Number(r.value); saveSettings(); syncSettingsUI();
});
const segText = k => { const b = document.querySelector(`.seg[data-k="${k}"] button.on`); return b ? b.textContent : ''; };
function syncSettingsUI() {
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.k; if (!k) return; // 不是設定的按鈕組（例如生涯選搭檔）不要動
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(settings[k]) === b.dataset.v));
  });
  document.querySelectorAll('.seg[data-k="mateWho"] button').forEach(b => { if (b.dataset.v === '1') b.disabled = !CR.beat(career, '1-6'); });
  for (const c in CHAR_NEED) document.querySelectorAll(`.seg[data-k="me"] button[data-v="${c}"]`).forEach(b => { b.disabled = charLocked(+c); b.title = b.disabled ? CR.NEED_T[CHAR_NEED[c]][0] + '才能選' : ''; });
  // 收起來時，右邊顯示目前的值（先看再改）
  const rule = `${segText('event')}・${settings.target} 分・${segText('games')}${settings.stamina ? '・體力' : ''}${settings.growQ ? '・能力值' : ''}`;
  document.querySelectorAll('input.lv').forEach(r => { r.value = settings[r.dataset.k]; const o = r.parentElement.querySelector('output'); if (o) o.textContent = lvText(r.dataset.k); });
  document.querySelectorAll('.dblonly').forEach(e => { e.style.display = settings.mode === 2 ? '' : 'none'; });
  { const og = evG(settings.event); document.querySelectorAll('.seg[data-k="opp"] button').forEach(b => { const c = oppChar(+b.dataset.v); b.hidden = !!og && GENDER[c] !== og; b.disabled = charLocked(c); b.title = b.disabled ? CR.NEED_T[CHAR_NEED[c]][0] + '才能選' : ''; }); } // 對手只列這個項目合的性別
  const adjN = ['oSpd', 'oRea', 'oSta', 'oAcc', 'oAtk'].filter(k => settings[k]).length;
  const opp = `${segText('opp')}・${settings.oppLv} 級${dbl() && settings.opp2Lv !== settings.oppLv ? `／${settings.opp2Lv} 級` : ''}・${segText('pers')}${adjN ? `・細調 ${adjN} 項` : ''}`;
  document.querySelectorAll('#v-adj').forEach(e => { e.textContent = adjN ? `改了 ${adjN} 項` : '全部標準'; });
  document.querySelectorAll('#v-mate').forEach(e => { e.textContent = lvText('mateLv'); });
  const put = (sel, t) => document.querySelectorAll(sel).forEach(e => { e.textContent = t; });
  put('#v-rule', rule); put('#v-me', segText('me')); put('#v-opp', opp);
  put('#qmr', rule); put('#qmo', `對手：${opp}`);
  put('.v-op', `提示圈${settings.ring ? '開' : '關'}・輔助${settings.assist ? '開' : '關'}`);
  put('.v-view', `${segText('cam')}・鷹眼${segText('hawk')}`);
  put('.v-snd', `音量${segText('vol')}`);
}
document.addEventListener('click', e => {
  const b = e.target.closest('.seg button'); if (!b) return;
  const seg = b.closest('.seg');
  const k = seg.dataset.k, v = Number(b.dataset.v), changedTarget = k === 'target' && v !== settings.target;
  const mode0 = settings.mode; settings[k] = v;
  let fit = { me: false, opp: false };
  if (k === 'event') { settings.mode = v >= 2 ? 2 : 1; fit = fitEvent('event'); }
  if (k === 'me') fit = fitEvent('me');
  saveSettings(); syncSettingsUI(); updateScore(); setHint();
  if (fit.me) loadMe(); if (fit.opp) loadOpponent();
  if (k === 'event') { if (settings.mode !== mode0) applyMode(); else if (dbl()) loadDoublesRigs(); }
  if (k === 'pers') { pickPers(); $('#ailabel').textContent = persLabel(); }
  if (k === 'opp') { loadOpponent(); if (dbl()) loadDoublesRigs(); }
  if (k === 'mateWho' && dbl()) { mate.rigURL = ''; loadDoublesRigs(); }
  if (k === 'me') { loadMe(); if (dbl()) loadDoublesRigs(); }
  if ((changedTarget || k === 'games' || (k === 'event' && settings.mode !== mode0)) && homeEl.classList.contains('hidden')) restart(); // 主選單裡改的話，按「開始比賽」才重開
  if (k === 'skMode' || k === 'growQ') skUI(true);
  if (k === 'stamina' || k === 'growQ') { for (const a of actors) a.stam = stamCap(a); staminaUI(); }
  if (k === 'sound' || k === 'crowd' || k === 'vol') { ensureAudio(); applySound(); }
  if (k === 'call' && v) { ensureAudio(); say('報分開啟'); }
});
function restart() { if (arena.ump && !settings.demo) arena.ump.on('start'); // 主審介紹兩邊
  cerEnd(); gdReset(); rollNpcLooks(); stopDrill(); dropBreak(); midBreak = false; chFail[0] = chFail[1] = 0; if (call) { call = null; chBtn.style.display = 'none'; } serverActor = me; rightCourt[1] = me; rightCourt[-1] = cpu; games[0] = games[1] = 0; gameLog.length = 0; midSwitched = false; mRec = null; mA = null; skReset(); if (carNow) carReset(); for (const a of actors) a.stam = stamCap(a); pickPers(); endLesson(); applyMode(); Object.assign(style, { total: 0, combo: 0, best: 0 }); updateStyle(); scores[0] = scores[1] = 0; server = 0; $('#over').classList.add('hidden'); setupServe(); }
const homeEl = $('#home'), pauseEl = $('#pause');
function openHome(tab = 'match') {
  if (window.__uig) window.__uig.stop();
  cerEnd(); const wasTour = tourKeep; leaveTourMatch(); closeDlg();
  hideOverlays(); stopDrill(); guideOff(); endLesson(); hideBreak();
  if (wasTour) { loadOpponent(); restart(); }
  if (settings.demo) { settings.demo = 0; saveSettings(); updateScore(); setHint(); }
  buildPracticeLists(); syncSettingsUI();
  $('#firsttip').style.display = doneSet.size ? 'none' : '';
  showTab(tab); homeEl.classList.remove('hidden'); skUI(true);
}
let netFrom = 'match'; // 連線對打從哪一頁進來的：返回、底部亮哪一格都照這個
function goTab(tab, page) { if (tab === 'mine' && page) { heroUntry(); hero.page = page; } if (tab === 'online') netFrom = 'events'; showTab(tab); }
function showTab(tab) {
  if (typeof hero !== 'undefined' && Object.keys(SH.TRIAL).length) heroUntry(); // 離開角色頁：試穿的換回來
  homeEl.querySelectorAll('.tab').forEach(t => { t.hidden = t.dataset.tab !== tab; });
  homeEl.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === (tab === 'online' ? netFrom : tab === 'machine' ? 'practice' : tab === 'tour' || tab === 'career' ? 'events' : tab === 'ach' ? 'mine' : tab)));
  if (tab === 'machine') buildMachineUI();
  if (tab === 'online' && window.__net) buildOnline();
  if (tab === 'match' && window.__daily) buildDaily(); // 開場時每日練習那一段還沒跑到就先跳過
  if (window.__onb) { if (tab === 'career') nbMark('career'); nbBuild(); }
  if (tab === 'tour') buildTour();
  if (tab === 'career') buildCareer();
  if (tab === 'ach') buildAch();
  if (tab === 'shop') { shopSel = shopAsk = null; buildShop(); }
  if (window.__career && (tab === 'match' || tab === 'events')) { const t = carBrief(); $('#hcsub').textContent = t; $('#cval').textContent = t; }
  if (tab === 'events') { $('#tval').textContent = tour.cur && !tour.cur.done ? '進行中，接著打' : ''; $('#nval').textContent = NETM && NETM.room ? '房間還開著' : ''; }
  if (tab === 'mine') { growEdit = null; skEdit = null; cfgEdit = null; hero.kind = null; buildGrow(); buildHero(); setTimeout(heroWarm, 1200); buildCfg(); buildTrophies(); $('#achval').textContent = `${Object.keys(ach.got).filter(k => AC.BY[k]).length} / ${AC.LIST.length} ›`; }
  growDot();
  homeEl.querySelectorAll('.tab').forEach(t => { if (!t.hidden) t.scrollTop = 0; });
}
homeEl.addEventListener('click', () => ensureAudio()); // 第一次點畫面時才能開聲音
$('#nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });
$('#play').onclick = () => { settings.demo = 0; saveSettings(); hideOverlays(); restart(); ensureAudio(); };
$('#firsttip').onclick = () => showTab('practice');
$('#qmset').onclick = () => { const b = $('#setbox'); b.hidden = !b.hidden; $('#qmset').setAttribute('aria-expanded', String(!b.hidden)); };
$('#hcareer').onclick = () => { carPick = null; carCh = null; showTab('career'); };
$('#demostart').onclick = () => { settings.demo = 1; saveSettings(); hideOverlays(); restart(); updateScore(); setHint(); };
$('#showhelp').onclick = () => $('#help').classList.remove('hidden');
$('#helpclose').onclick = () => $('#help').classList.add('hidden');
$('#pausebtn').onclick = () => { syncSettingsUI(); $('#restart').style.display = tourKeep && !carNow ? 'none' : ''; pauseEl.querySelectorAll('details').forEach(d => { d.open = false; }); pauseEl.classList.remove('hidden'); };
$('#resume').onclick = () => pauseEl.classList.add('hidden');
$('#restart').onclick = () => { pauseEl.classList.add('hidden'); if (lesson && lesson.L) startMachine(); else if (lesson) startLesson(lesson.i); else restart(); };
$('#tohome').onclick = () => openHome(carNow ? 'career' : tourKeep ? 'tour' : lesson ? 'practice' : 'match');
$('#again').onclick = () => { if (carNow) { if (carNow.res && carNow.res.w) openHome('career'); else startCareer(carNow.m); } else if (tourKeep || tourOver) { tourOver = false; openHome('tour'); } else restart(); };
$('#overhome').onclick = () => { tourOver = false; openHome('match'); };

// ---------------- 新手訓練 ----------------
// 球速跟比賽一樣，不放慢（2027-01-02 使用者：放慢了實戰會有問題）
const LESSONS = [
  { t: '擊球範圍', feed: 'lift', need: 3, ok: () => true,
    intro: '球飛到你這邊、進到<b>打得到的範圍</b>時，球旁邊會亮一個圈，這時放開手指就能打到。圈的顏色代表高度：<b>橘＝高處</b>、<b>紅＝殺球點</b>、<b>黃＝腰部</b>、<b>藍＝低處</b>。球會一路往下掉，所以圈會依序變色；在不同顏色時打，會變成不同的球。這一課先往上滑，把球打回去。',
    hint: '球旁邊的圈亮起來時放開手指' },
  { t: '高遠球', feed: 'lift', need: 3, ok: k => k === 'clear',
    intro: '球在<b>高處（橘色圈）</b>時<b>往上滑</b>＝高遠球，把球送到對方底線。不用很大力，球就會飛到底線附近。',
    hint: '橘色圈時往上滑＝高遠球' },
  { t: '殺球', feed: 'lift', need: 3, ok: k => k === 'smash' || k === 'slicesmash',
    intro: '等球掉低一點、圈變成<b>紅色</b>時<b>往上滑</b>＝殺球。紅圈一出現就打，擊球點比較高，殺得比較快。<b>滑得短</b>＝收力，球陡、落得近；<b>滑得長</b>＝全力，落到後場。太早打（還是橘圈）會變成高遠球；太晚打（變黃圈）就變成腰部的球。',
    hint: '紅色圈時往上滑＝殺球' },
  { t: '吊球', feed: 'lift', need: 3, ok: k => k === 'slowdrop' || k === 'fastdrop' || k === 'slicedrop',
    intro: '頭上的球，<b>往下滑</b>＝吊球，讓球落在對方網前。慢慢滑＝輕吊（貼網），快速滑＝快吊（落點較遠、較快）。',
    hint: '頭上球：往下滑＝吊球' },
  { t: '放網', feed: 'net', need: 3, ok: k => k === 'net' || k === 'spin' || k === 'cross',
    intro: '教練會放一個網前小球給你。網前的低球，<b>往下滑</b>＝放網，讓球貼網過去。',
    hint: '網前低球：往下滑＝放網' },
  { t: '挑球', feed: 'net', need: 3, ok: k => k === 'lift' || k === 'push',
    intro: '網前的低球（藍色圈），<b>往上滑</b>＝挑球，把球挑到對方後場。<b>長短</b>決定多深，<b>快慢</b>決定速度：滑快＝又平又快，滑慢＝又高又慢、你有時間回位。',
    hint: '網前低球：往上滑＝挑球' },
  { t: '擋網', feed: 'smash', need: 3, ok: k => k === 'block' || k === 'net' || k === 'cross' || k === 'spin', // 殺球很快，到身邊常常已經低於腰部：往下滑擋回去就算
    intro: '教練會殺球過來！對方殺球時，<b>往下滑</b>＝擋網，輕輕把球擋到對方網前。殺球很快，要提早準備。',
    hint: '被殺球：往下滑＝擋網' },
  { t: '平抽', feed: 'smash', need: 3, ok: (k, o) => k === 'drive' || !!o.tap,
    intro: '對方殺球或平球過來、球在腰部（黃色圈）時，<b>點一下</b>＝平抽，用平快的球直接打回去。點螢幕<b>左半邊</b>打左邊、<b>右半邊</b>打右邊。',
    hint: '腰部快球：點一下＝平抽' },
  { t: '打右邊', feed: 'lift', need: 3, ok: (k, o, land) => land.x > 0.6,
    intro: '滑的方向＝球飛的方向：<b>直直滑</b>＝從你打到球的地方直直飛過去；<b>往右上滑</b>＝往右斜，斜越多越往右（你看過去的右邊）。用任何球路都可以。',
    hint: '往右上方滑，把球打到右邊' },
  { t: '打左邊', feed: 'lift', need: 3, ok: (k, o, land) => land.x < -0.6,
    intro: '<b>往左上滑</b>，球就會飛到對方場地的左邊。高遠球、殺球、吊球都可以加方向。',
    hint: '往左上方滑，把球打到左邊' },
  { t: '發短球', serve: true, need: 2, ok: (k, o, land) => k === 'sserve' && Math.abs(land.z) >= 1.98 && Math.abs(land.z) < 3.2,
    intro: '輪到你發球時，<b>往下滑</b>＝發短球，讓球剛好過前發球線、貼網落下。',
    hint: '發球：往下滑＝發短球' },
  { t: '發高遠球', serve: true, need: 2, ok: k => k === 'lserve',
    intro: '發球時<b>往上滑</b>＝發後場。滑得<b>長</b>＝高遠球，又高又深，把對方逼到底線；滑得<b>短</b>＝平快球，又低又快。這裡先練滑長一點。',
    hint: '發球：往上滑長一點＝發高遠球' },
  { t: '進階：搓球', feed: 'net', need: 2, ok: k => k === 'spin',
    intro: '網前的低球，<b>畫一個弧</b>＝搓球：往下滑成弧形、往下再<b>勾一下</b>（像 J）、或往旁邊<b>舀一下</b>（像 U）都可以。球會在空中翻滾，對方很難回好。畫成功時，擊球文字會出現「弧線」。',
    hint: '網前低球：往下勾一下、或往旁邊舀一下＝搓球' },
  { t: '進階：劈殺', feed: 'lift', need: 2, ok: k => k === 'slicesmash',
    intro: '紅色圈時往上滑，<b>把路線畫成弧形</b>（像半個圓）＝劈殺。球會帶側旋飛向斜線。畫成功時，擊球文字會出現「弧線」。',
    hint: '紅色圈時，往上滑成弧形' },
  { t: '進階：停頓假動作', feed: 'lift', need: 2, ok: (k, o) => !!o.hold,
    intro: '手指<b>按下去先停住一下</b>（約 0.2 秒），再滑出去。這是停頓假動作，對手會慢一拍才起步。任何球路都可以加停頓。',
    hint: '按住先停一下，再滑' },
  { t: '進階：跳殺', feed: 'lift', need: 2, ok: k => k === 'jumpsmash',
    intro: '球在頭上（橘圈或紅圈）時，<b>先往下滑（蹲低準備），再往上滑</b>＝跳殺。人物會跳起來，殺得比一般殺球更快、更陡。代價是落地要一點時間，回位比較慢。只往下滑不往上，還是吊球。',
    hint: '先往下滑蹲低，再往上滑＝跳殺' },
  { t: '進階：撲球', feed: 'pop', need: 3, ok: k => k === 'kill',
    intro: '教練的放網沒放好，球<b>冒得比網高</b>。這時不要等球掉下來，衝上去在<b>比網高的時候往上滑</b>＝撲球，把球往下壓死。角色會自己衝上網、先把拍子舉高；畫面出現「撲球機會」時就可以滑，早一點滑也沒關係，角色會等球到最好的位置再撲。等球掉到網下才滑，就只能挑或放網了。',
    hint: '球比網高時往上滑＝撲球（早一點滑沒關係）' },
  { t: '畢業賽', match: true, need: 0, ok: () => false,
    intro: '學會了！最後跟簡單電腦打一局 11 分的比賽。忘記怎麼打的話，畫面下方會提示這顆球可以怎麼滑。',
    hint: '' },
];
const FEEDS = {
  lift:  { cz: -1.9, y: 0.85, key: 'lift',  tx: 0.5, d: 0.35 },
  net:   { cz: -1.9, y: 0.85, key: 'net',   tx: 0.3, d: 0.7 },
  smash: { cz: -4.6, y: 2.7,  key: 'smash', tx: 0.5, d: 1, power: 0 },
  pop:   { cz: -1.0, y: 1.1,  key: 'net',   tx: 0, spread: 1.0, d: 1.0, q: 'poor', mz: 2.2 }, // 撲球練習：放網沒放好、冒高
};
let lesson = null;
const doneSet = (() => { try { return new Set(JSON.parse(localStorage.getItem('bm-lessons') || '[]')); } catch (e) { return new Set(); } })();
const saveDoneLocal = () => { if (SBX) return; try { localStorage.setItem('bm-lessons', JSON.stringify([...doneSet])); } catch (e) {} };
const saveDone = () => { saveDoneLocal(); acctTouch('lessons'); achCheck(); dailyAdd('lesson'); };

function lessonBar() {
  const L = LESSONS[lesson.i];
  $('#lessontitle').textContent = `第 ${lesson.i + 1} 課・${L.t}`;
  $('#lessoncount').textContent = `${lesson.count} / ${L.need}`;
}
function hideOverlays() { document.querySelectorAll('.overlay').forEach(o => o.classList.add('hidden')); }
function openLessonIntro(i) {
  const L = LESSONS[i];
  hideOverlays();
  $('#introtitle').textContent = `第 ${i + 1} 課・${L.t}`;
  $('#introtext').innerHTML = L.intro;
  $('#intro').dataset.i = i;
  $('#intro').classList.remove('hidden');
}
function startLesson(i) {
  const L = LESSONS[i];
  hideOverlays();
  settings.demo = 0;
  if (L.match) {
    settings.target = 11; saveSettings(); syncSettingsUI(); // 難度照設定，不再強制改成簡單
    doneSet.add(i); saveDone(); restart(); return;
  }
  dropBreak(); lesson = { i, count: 0 }; applyMode(); // 教學只有單打
  $('#score').style.display = 'none'; $('#lessonbar').style.display = 'flex';
  $('#banner').textContent = ''; $('#ailabel').textContent = ''; $('#lessonmsg').textContent = '';
  lessonBar(); setHint();
  if (L.serve) { server = 0; scores[0] = scores[1] = 0; setupServe(); }
  else { phase = 'feed'; phaseT = simT + 1.0; me.plan = cpu.plan = null; pending = null; }
}
function endLesson() {
  lesson = null;
  if (phase === 'feed' || phase === 'lessonwait') { phase = 'point'; phaseT = simT + 0.3; }
  $('#score').style.display = ''; $('#lessonbar').style.display = 'none'; $('#lessonmsg').textContent = '';
  applyMode(); // 回到設定的單打／雙打
}
function doFeed() {
  if (!lesson) { setupServe(); return; }
  if (lesson.L) return; // 發球機自己排時間（machineTick）
  const L = curL();
  if (L.serve) { server = 0; setupServe(); return; }
  const F = FEEDS[L.feed];
  me.pos = { x: 0.3, z: F.mz ?? 3.6 }; me.base = { ...me.pos }; me.plan = null; me.fw = null; cpu.fw = null;
  cpu.pos = { x: F.spread ? rand(-1.1, 1.1) : -0.4, z: F.cz }; cpu.base = { ...cpu.pos }; // 撲球練習：教練左右換位置（正手、反手都練到）
  shuttle.p = { x: cpu.pos.x - 0.45, y: F.y, z: F.cz + 0.35 };
  trailHist.length = 0;
  hit(cpu, F.key, { tx: F.tx + rand(-(F.spread ?? 0.3), F.spread ?? 0.3), depthFrac: F.d, quality: F.q || 'perfect', power: F.power ?? 0.5, errK: F.q ? 0.3 : 1 });
}
function lessonCheck(key, o, land) {
  if (lesson.G) { guideHit(key, o, land); return; }
  const L = LESSONS[lesson.i];
  if (L.ok(key, o, land)) {
    lesson.count++;
    $('#lessonmsg').textContent = '✓ 對了！';
    $('#lessonmsg').style.color = '#7ee2a8';
  } else {
    $('#lessonmsg').textContent = `這球打成「${SHOTS[key].name}」，再試一次`;
    $('#lessonmsg').style.color = '#ffc2b8';
  }
  lessonBar();
}
function lessonLanded() {
  if (lesson.G) { guideLanded(); return; }
  const L = LESSONS[lesson.i];
  if (lesson.count >= L.need) {
    phase = 'lessonwait';
    doneSet.add(lesson.i); saveDone();
    setTimeout(() => {
      $('#donetitle').textContent = `第 ${lesson.i + 1} 課・${L.t}　完成！`;
      $('#donenext').style.display = lesson.i + 1 < LESSONS.length ? '' : 'none';
      $('#done').classList.remove('hidden');
    }, 500);
    return;
  }
  phase = 'feed'; phaseT = simT + 1.0;
}
// ---------- 步法示範：照影片「14 種必學羽毛球兩點連貫步伐」（https://youtu.be/o4leIIsgEmY）----------
// 不用球：角色在兩個點之間連續移動＋空揮；用的是比賽同一套步法（footwork.js），所以這裡改好、比賽裡也一起變好
const DP = (x, z, y, key, jump) => ({ x, z, y, key, jump: !!jump });
const R_FH = DP(2.0, 5.9, 2.6, 'clear'), R_BH = DP(-2.0, 5.9, 2.6, 'clear'), F_FH = DP(1.9, 1.0, 0.45, 'lift'), F_BH = DP(-1.9, 1.0, 0.45, 'lift');
const M_FH = DP(2.4, 3.4, 0.6, 'block'), M_BH = DP(-2.4, 3.4, 0.6, 'block');
const DRILLS = [
  { t: '前場兩點被動挑球', pts: [F_FH, F_BH], v: 2 },
  { t: '前場兩點主動放網', pts: [DP(1.8, 0.9, 0.95, 'net'), DP(-1.8, 0.9, 0.95, 'net')], base: { x: 0, z: 2.5 }, v: 12 },
  { t: '中場兩點主動抽球', pts: [DP(2.3, 3.3, 1.3, 'drive'), DP(-2.3, 3.3, 1.3, 'drive')], v: 22 },
  { t: '中場兩點被動接殺', pts: [M_FH, M_BH], v: 28 },
  { t: '正手中前場挑球防守', pts: [M_FH, F_FH], v: 34 },
  { t: '反手中前場挑球防守', pts: [M_BH, F_BH], v: 42 },
  { t: '後場兩點直線高遠球', pts: [R_FH, R_BH], base: { x: 0, z: 3.7 }, v: 48 },
  { t: '後場兩點斜線高遠球', pts: [R_FH, R_BH], base: { x: 0, z: 3.7 }, v: 60 },
  { t: '正手前後場被動上網', pts: [R_FH, F_FH], v: 70 },
  { t: '反手前後場被動上網', pts: [R_BH, F_BH], v: 78 },
  { t: '後場兩點突擊', pts: [DP(1.8, 5.3, 2.9, 'jumpsmash', true), DP(-1.8, 5.3, 2.9, 'jumpsmash', true)], base: { x: 0, z: 3.6 }, v: 88 },
  { t: '前後場殺上網', pts: [DP(0.9, 5.4, 2.7, 'smash'), DP(0.9, 1.2, 0.95, 'net')], v: 96 },
  { t: '正手後場高遠球防守', pts: [R_FH, M_FH], v: 104 },
  { t: '反手後場高遠球防守', pts: [R_BH, M_BH], v: 112 },
];
let drill = null;
function startDrill(i) {
  hideOverlays(); endLesson(); dropBreak();
  drill = { i, k: 0, nextAt: simT + 0.6, base: DRILLS[i].base || { x: 0, z: 3.3 } };
  phase = 'drill'; shuttle.held = true; shuttleMesh.visible = false;
  const a = me; a.pos = { ...drill.base }; a.base = { ...drill.base }; a.fw = null; a.plan = null; a.vel = { x: 0, z: 0 };
  $('#hint').textContent = `步法示範 ${i + 1}. ${DRILLS[i].t}（點一下畫面結束）`;
}
function stopDrill() { if (!drill) return; drill = null; shuttleMesh.visible = true; me.plan = null; phase = 'point'; phaseT = simT + 0.3; setHint(); }
function drillTick() {
  const a = me, D = DRILLS[drill.i];
  if (!a.plan && simT >= drill.nextAt) { // 出發去下一個點
    const pt = D.pts[drill.k % D.pts.length];
    const pl = { x: pt.x, y: pt.y, z: pt.z, kind: pt.y >= 2.2 ? 'high' : pt.y >= 1.0 ? 'mid' : 'low' };
    pl.t = simT; a.stand = standFor(a, { ...pl, t: simT + 9 });
    pl.t = simT + clamp(0.35 + Math.hypot(a.stand.x - a.pos.x, a.stand.z - a.pos.z) / 3.6, 0.6, 1.6);
    a.plan = pl; a.letGo = false; a.reactAt = simT; a.splitT = simT - 0.05;
    a.swingKind = strokeOf({ pos: a.stand, side: a.side }, pl); a.contactP = { x: pl.x, y: pl.y, z: pl.z }; a.swingT = pl.t; // 跟電腦一樣：出發時就知道什麼時候、用什麼動作打
    if (pt.key === 'lift' && ['net', 'bnet', 'under', 'bunder', 'side', 'bside'].includes(a.swingKind)) a.swingKind = a.swingKind[0] === 'b' ? 'blift' : 'lift'; // 一開始就用挑球的準備動作（手腕先往下壓）
    a.jumpH = pt.jump ? 0.6 : Math.max(SHOTS[pt.key].big ? clamp((pt.y - 2.6) * 0.8, 0, 0.4) : 0, rearScissor(pt)); a.jumpT = pl.t; a.jumpRise = 0.275;
    planFootwork(a);
  }
  if (a.plan && simT >= a.plan.t) { // 到點：空揮（動作跟真的擊球一樣）
    const pt = D.pts[drill.k % D.pts.length], pl = a.plan;
    a.plan = null; a.swingT = simT; a.low = pt.y < 1.6; a.lastKey = pt.key;
    a.swingKind = strokeOf(a, pl);
    if (pt.key === 'lift' && ['net', 'bnet', 'under', 'bunder', 'side', 'bside'].includes(a.swingKind)) a.swingKind = a.swingKind[0] === 'b' ? 'blift' : 'lift';
    a.lunge = pt.y < 2.2 && Math.hypot(pl.x - a.pos.x, pl.z - a.pos.z) > 0.8; a.lungeAt = relOf(a, pl); a.contactP = { x: pl.x, y: pl.y, z: pl.z };
    if (!SHOTS[pt.key].big && !rearScissor(pt)) a.jumpH = 0;
    a.base = { ...drill.base };
    if (pt.jump) { a.fw = planJumpFollow(a, a.base, simT, 0.32); }
    else a.fw = planRecover(a, a.base, simT + (rlHold(a) ? 0.3 : a.lunge ? 0.14 : 0.06), a.lunge, undefined, 0.85);
    drill.k++; drill.nextAt = simT + (pt.jump ? 0.75 : a.lunge ? 0.55 : 0.4); // 回位一部分就出發去另一個點（兩點連貫）
  }
}
window.__drill = i => startDrill(i); window.__drillStop = () => stopDrill();

// 練習頁（2026-12-04 使用者選 A）：最上面「接著上」、新手訓練分 5 組只展開正在上的那組；步法示範只在試用模式
const LGROUPS = [['基本擊球', 0, 8, '每種球怎麼滑'], ['控制方向', 8, 10, '把球打到左右'], ['發球', 10, 12, '發短球、發高遠球'], ['進階技巧', 12, 17, '搓、劈、假動作、跳殺、撲'], ['畢業賽', 17, 18, '跟簡單電腦打一局']];
const DGROUPS = [['前場', [0, 1]], ['中場', [2, 3, 4, 5]], ['後場', [6, 7, 10, 12, 13]], ['前後場', [8, 9, 11]]];
const pOpen = new Set(); // 自己點開的組
function buildPracticeLists() {
  const next = LESSONS.findIndex((L, i) => !doneSet.has(i)), CH = '<span class="chev">›</span>';
  const nm = L => L.t.replace('進階：', '');
  const pc = $('#pcont');
  if (next < 0) { pc.className = 'pcont done'; pc.innerHTML = `<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span class="grow"><b>新手訓練全部完成</b><small>想複習的話，從下面點任何一課</small></span>`; pc.onclick = null; }
  else { pc.className = 'pcont'; pc.innerHTML = `<svg class="i" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg><span class="grow"><small>${doneSet.size ? '接著上' : '從這裡開始'}</small><b>第 ${next + 1} 課・${nm(LESSONS[next])}</b><small>新手訓練 ${LESSONS.filter((L, i) => doneSet.has(i)).length} / ${LESSONS.length} 完成</small></span>${CH}`; pc.onclick = () => openLessonIntro(next); }
  const box = $('#lessonlist'); box.innerHTML = '';
  LGROUPS.forEach(([t, a, b, d], g) => {
    const n = LESSONS.slice(a, b).filter((L, k) => doneSet.has(a + k)).length;
    const el = document.createElement('details'); el.className = 'pgrp'; el.open = pOpen.has(g);
    el.innerHTML = `<summary><span class="grow"><b>${t}</b><small>${d}</small><span class="pbar"><i style="width:${n / (b - a) * 100}%"></i></span></span><span class="cnt">${n} / ${b - a}</span>${CH}</summary>` +
      LESSONS.slice(a, b).map((L, k) => { const i = a + k; return `<button class="prow" data-l="${i}"><span class="pnum ${doneSet.has(i) ? 'done' : i === next ? 'next' : ''}">${doneSet.has(i) ? '✓' : i + 1}</span><span class="grow">${nm(L)}</span>${CH}</button>`; }).join('');
    el.addEventListener('toggle', () => { if (el.open) pOpen.add(g); else pOpen.delete(g); });
    el.querySelectorAll('.prow').forEach(r => { r.onclick = () => openLessonIntro(+r.dataset.l); });
    box.appendChild(el);
  });
  $('#drillbox').hidden = !SBX;
  const dbox = $('#drilllist'); dbox.innerHTML = '';
  if (SBX) for (const [t, ids] of DGROUPS) {
    const g = document.createElement('div'); g.className = 'dgrp'; g.innerHTML = `<span>${t}</span><div class="dchips">${ids.map(i => `<button class="dchip" data-d="${i}">${DRILLS[i].t}</button>`).join('')}</div>`;
    g.querySelectorAll('.dchip').forEach(c => { c.onclick = () => startDrill(+c.dataset.d); });
    dbox.appendChild(g);
  }
}
const openLessonMenu = () => openHome('practice');

// ---------------- 錦標賽（企劃 §13.4，籤表規則在 tourney.js） ----------------
const tour = { cur: null, hist: [] }; // cur＝進行中（或剛結束）的那一場；hist＝名次紀錄
try { Object.assign(tour, JSON.parse(localStorage.getItem('bm-tour') || '{}')); } catch (e) {}
const tcfg = { n: 8, diff: 1, target: 11, games: 'final', event: settings.event ?? 0 };
let tourOver = false, tourAsk = false;
const saveTourLocal = () => { if (SBX) return; try { localStorage.setItem('bm-tour', JSON.stringify(tour)); } catch (e) {} };
const saveTour = () => { saveTourLocal(); acctTouch('tour'); };
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CUP = '<svg class="i" viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';
const gamesName = { one: '每場一局', final: '決賽三局兩勝', all: '每場三局兩勝' };

let tourPick = null; // 對戰圖上點到哪一格 [第幾輪, 第幾格]
const bonusText = C => Object.keys(GR.TOUR_BASE[C.n]).map(place => `${place} ${GR.tourBonus({ n: C.n, place, topLv: TN.topLv(C.diff), target: C.target })}`).join('・');
function buildTour() {
  const T = tour.cur, box = $('#tbody');
  if (!T) {
    const seg = (k, arr) => `<div class="mseg" data-tk="${k}">${arr.map(([v, t]) => `<button data-v="${v}" class="${String(tcfg[k]) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    const row = (t, s, last) => `<div class="row" style="padding:10px 14px${last ? ';border-bottom:0' : ''}"><span>${t}</span>${s}</div>`;
    box.innerHTML = `<div class="list">${row('項目<small>雙打會配一個隊友；單打、同性雙打照你的角色的性別</small>', seg('event', TN.EVENTS.map((t, i) => [i, t])))}${row('人數<small>8 人打 3 場、16 人打 4 場，輸一場就結束</small>', seg('n', [[8, '8 人'], [16, '16 人']]))}${row('難度<small>越後面的對手越強</small>', seg('diff', TN.DIFFS.map((t, i) => [i, t])))}${row('分數', seg('target', [[11, 11], [15, 15], [21, 21]]))}${row('局數', seg('games', [['one', '一局'], ['final', '決賽三局'], ['all', '都三局']]), true)}</div>
      <p class="dim" style="margin:10px 2px 0">名次獎勵（經驗）：${bonusText(tcfg)}<br>每一場打完另外照一般的算。</p>
      <button class="btn main" data-ta="new" style="margin-top:16px">抽籤開始</button>`;
    return;
  }
  const foe = TN.myFoe(T), R = T.rounds[T.rounds.length - 1];
  const lvT = p => (p.lvs ? `${p.lvs.join('／')} 級` : `${p.lv} 級`), evT = T.event != null ? TN.EVENTS[T.event] + '・' : '', mt = T.players[0].mate;
  let top = `<div class="dim">${evT}${T.n} 人・${TN.DIFFS[T.diff]}・${T.target} 分・${gamesName[T.games]}<br>名次獎勵（經驗）：${bonusText(T)}</div><div class="tnext">`;
  if (T.done) top += `<b>${T.place === '冠軍' ? '冠軍！' : `止步 ${T.place}`}</b><p class="dim">冠軍：${esc(T.players[T.rounds[T.rounds.length - 1][0].w].name)}</p><button class="btn main" data-ta="clear">再辦一場</button>`;
  else {
    const L = T.live, sc = L ? `${L.games[0] + L.games[1] ? `局數 ${L.games.join(':')}，` : ''}${L.scores.join(':')}` : '';
    top += `<b>${TN.roundName(R.length * 2)}：對 ${esc(foe.name)}</b><p class="dim">${lvT(foe)}・${TN.PERS_NAME[foe.pers]}・${mt ? `隊友 ${esc(mt.name)}（${mt.lv} 級）・` : ''}${TN.bestOf(T) === 3 ? '三局兩勝' : '一局'}${TN.isFinal(T) && foe.lv >= 8 ? `・絕招「${SK.SKILLS[BOSS_OF[foe.pers] || 'pow'].t}」` : ''}${sc ? `・打到 ${sc}` : ''}</p><button class="btn main" data-ta="play"><svg class="i" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>${L ? '接著打' : '開打'}</button>`;
  }
  top += '</div>';
  const m = tourPick ? matchAt(T, ...tourPick) : TN.myMatch(T); // 點到的那一場；沒點過就是下一場
  const who = id => `<b>${esc(T.players[id].name)}</b>${id ? `（${lvT(T.players[id])}・${TN.PERS_NAME[T.players[id].pers]}）` : ''}`;
  const left = m ? 2 * T.rounds.find(R => R.includes(m)).length : 0;
  const info = m ? `<span class="dim">${TN.roundName(left)}</span>　${who(m.a)} 對 ${who(m.b)}<br>${m.w === null ? '還沒打' : `${m.score}　${esc(T.players[m.w].name)} 勝`}` : '點任何一格看那一場的對手和比分';
  const rounds = `<div class="brwrap">${drawBracket(T, esc)}<div class="brinfo">${info}</div></div>`;
  const quit = T.done ? '' : `<button class="btn sub" data-ta="quit" style="width:100%">${tourAsk ? '確定放棄？再按一次' : '放棄這次賽事'}</button>`;
  box.innerHTML = top + rounds + quit;
}
$('#tour-tab').addEventListener('click', e => {
  const hit = e.target.closest('.hit');
  if (hit && tour.cur) { const p = [+hit.dataset.r, +hit.dataset.k]; tourPick = matchAt(tour.cur, ...p) ? p : null; buildTour(); return; }
  const b = e.target.closest('button'); if (!b) return;
  const seg = b.closest('[data-tk]');
  if (seg) { const k = seg.dataset.tk; tcfg[k] = k === 'games' ? b.dataset.v : Number(b.dataset.v); buildTour(); return; } // 按鈕互斥：選一個
  const act = b.dataset.ta; if (!act) return;
  if (act === 'quit' && !tourAsk) { tourAsk = true; buildTour(); return; }
  tourAsk = false;
  tourPick = null;
  if (act === 'new') { // 單打、同性雙打：角色不合這個項目的性別就換一個（跟快速比賽一樣記住上次用誰）
    const g = evG(tcfg.event);
    if (g && GENDER[meChar()] !== g) { swapMeTo(g); saveSettings(); syncSettingsUI(); loadMe(); toastQ.push(`<div><small>${TN.EVENTS[tcfg.event]}</small><b>角色換成${segText('me')}</b></div>`); toastNext(); }
    tour.cur = TN.create({ ...tcfg, meG: GENDER[meChar()], pools: OPP_POOL(), avoid: oppVal(meChar()) }); saveTour(); buildTour(); }
  else if (act === 'clear') { tour.cur = null; saveTour(); buildTour(); }
  else if (act === 'quit') { tour.cur = null; saveTour(); buildTour(); }
  else if (act === 'play') startTourMatch();
});
$('#topen').onclick = () => { tourAsk = false; tourPick = null; showTab('tour'); };
$('#tback').onclick = () => showTab('events');

function startTourMatch() {
  const T = tour.cur, foe = T && TN.myFoe(T); if (!foe) return;
  ensureAudio(); hideOverlays(); stopDrill(); endLesson();
  const D2 = TN.isDbl(T), ov = { mode: D2 ? 2 : 1, target: T.target, games: TN.bestOf(T), opp: D2 ? foe.opp[0] : foe.opp, oppLv: D2 ? foe.lvs[0] : foe.lv, pers: foe.pers, demo: 0, stamina: 1, oSpd: 0, oRea: 0, oSta: 0, oAcc: 0, oAtk: 0 };
  if (D2) Object.assign(ov, { opp2Lv: foe.lvs[1], mateLv: T.players[0].mate.lv }); // 雙打：第二個對手、隊友的強度照籤表
  tourKeep = {}; for (const k in ov) tourKeep[k] = k === 'demo' ? 0 : settings[k];
  const live = T.live; // restart() 會把比分歸零，先拿出來
  Object.assign(settings, ov); tourOver = false; loadOpponent(); restart();
  if (live) { // 接著上次的比分打：那一分重來，由同一邊發球
    scores[0] = live.scores[0]; scores[1] = live.scores[1]; games[0] = live.games[0]; games[1] = live.games[1];
    gameLog.length = 0; gameLog.push(...live.log); server = live.server; midSwitched = live.mid; midBreak = !!live.mb;
    if (live.stam) { me.stam = live.stam[0]; cpu.stam = live.stam[1]; }
    setupServe();
  }
  updateScore(); setHint(); syncSettingsUI();
  $('#ailabel').textContent = `${TN.roundName(T.rounds[T.rounds.length - 1].length * 2)}・對手 ${foe.name}（${foe.lvs ? foe.lvs.join('／') : foe.lv} 級）`;
}
function tourLive() { // 每一分先存手機（離開時才通知雲端）
  if (!tour.cur) return;
  const st = a => Math.round(Math.min(stamCap(a), (a.stam ?? 100) + (pendingBreak ? pendingBreak.rec : 0))); // 休息還沒開始就離開：該回的也算進去
  tour.cur.live = { scores: [...scores], games: [...games], log: [...gameLog], server, mid: midSwitched, mb: midBreak, stam: [st(me), st(cpu)] }; saveTourLocal();
}
function tourFinish(won) { // 回傳名次獎勵的經驗（整個賽事結束才有）
  tourPick = null;
  const T = tour.cur; if (!T) return 0;
  TN.finishMine(T, won, gameLog.join('　'));
  let bonus = 0;
  if (T.done && !tour.hist.some(x => x.id === T.id)) bonus = GR.tourBonus({ n: T.n, place: T.place, topLv: TN.topLv(T.diff), target: T.target }), tour.hist.push({ id: T.id, n: T.n, diff: T.diff, place: T.place, d: new Date().toLocaleDateString('sv'), ...(T.event != null ? { event: T.event } : {}) });
  tourOver = T.done ? (T.place === '冠軍' ? '冠軍！' : `止步 ${T.place}`) : `晉級${TN.roundName(T.rounds[T.rounds.length - 1].length * 2)}！`;
  saveTour(); achCheck();
  return bonus;
}
function leaveTourMatch() { // 比賽設定換回自己的
  if (!tourKeep) return;
  const m0 = settings.mode; Object.assign(settings, tourKeep); tourKeep = null; diffCache.clear(); saveSettingsLocal(); if (!carNow && !NETM) acctTouch('tour'); const hadModel = carNow && carNow.m.model; carNow = null; applyBg(); loadMe(); loadOpponent(); /* 換回設定的對手（颯、錦標賽的對手；項目分男女後一定要換回來） */ void hadModel; taskUI(); updateScore(); if (settings.mode !== m0) applyMode();
}
function buildTrophies() {
  const win = tour.hist.filter(x => x.place === '冠軍'), box = $('#trophies');
  if (!tour.hist.length) { box.innerHTML = '<div class="item off"><span>還沒有獎盃<small>到「賽事」打錦標賽</small></span></div>'; return; }
  const list = [...win].reverse().slice(0, 12).map(x => `<div class="cup">${CUP}<div><b>${x.event != null ? TN.EVENTS[x.event] + '・' : ''}${x.n} 人錦標賽・${TN.DIFFS[x.diff]}</b><small>冠軍・${x.d}</small></div></div>`).join('');
  const best = {}; for (const x of tour.hist) best[x.place] = (best[x.place] || 0) + 1;
  box.innerHTML = list + `<div class="item"><span>參賽 ${tour.hist.length} 次<small>${Object.entries(best).map(([k, v]) => `${k} ${v} 次`).join('、')}</small></span></div>`;
}
// ---------------- 能力值與等級（企劃 §13.6，規則在 growth.js） ----------------
try { const g = JSON.parse(localStorage.getItem('bm-grow') || '{}'); grow.xp = g.xp || {}; grow.pts = g.pts || {}; grow.sk = g.sk || []; } catch (e) {}
const DEV = (() => { try { let d = localStorage.getItem('bm-dev'); if (!d) localStorage.setItem('bm-dev', d = 'd' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36)); return d; } catch (e) { return 'd0'; } })(); // 這台裝置的代號（隨機，經驗要分裝置記）
const growLv = () => GR.levelOf(SBX ? 17150 : GR.total(grow) + AC.xpOf(ach.got) + DY.totals(daily.days).xp); // 比賽經驗＋成就的經驗＋每日練習的經驗
const saveGrowLocal = () => { if (SBX) return; try { localStorage.setItem('bm-grow', JSON.stringify(grow)); } catch (e) {} };
function saveGrow(pts) { saveGrowLocal(); acctTouch(pts ? 'grow' : 'growXp'); } // 點數比最後修改時間、經驗逐台取大的
const oppLvNow = () => (dbl() ? (settings.oppLv + settings.opp2Lv) / 2 : settings.oppLv);
var mRec = null; // 這一場：對手最低的級數（打到一半調高不算）、有沒有開過自動示範
function xpWatch() { if (lesson) return; mRec ||= { lv: 10, demo: false, coin: earnedCoins() }; mRec.lv = Math.min(mRec.lv, oppLvNow()); if (settings.demo || window.__recording) mRec.demo = true; }
function xpFinish(won, bonus = 0) { if (SBX) { mRec = null; return '<p class="dim">試用模式：不算經驗和遊戲幣</p>'; } const bName = carNow ? '新的星星' : '名次獎勵'; // 回傳賽後畫面要多寫的字
  const M = mRec; mRec = null;
  if (!M || M.demo || lesson) return '';
  const n = GR.matchXp({ won, oppLv: M.lv, target: settings.target, bo3: settings.games === 3, gw: games[0], gl: games[1], quick: !tourKeep });
  const a = growLv(); grow.xp[DEV] = (Number(grow.xp[DEV]) || 0) + n + bonus; const b = growLv(); saveGrow(false); achCheck();
  const pt = GR.pointsOf(b.lv) - GR.pointsOf(a.lv);
  return `<div class="xpgain"><div class="lvrow"><b>${b.lv} 級</b><span>+${n + bonus} 經驗</span></div><div class="bar"><i style="width:${b.need ? b.into / b.need * 100 : 100}%"></i></div>${bonus ? `<small class="dim">這一場 ${n}・${bName} ${bonus}</small>` : ''}${earnedCoins() > M.coin ? `<small class="dim coinline">${COIN}+${earnedCoins() - M.coin}</small>` : ''}${pt ? `<p>升級！得到 ${pt} 點能力點，到「球員」分頁加</p>` : ''}</div>`;
}
let growEdit = null; // 編輯中的點數（null＝閱讀畫面）
function growDot() { const b = homeEl.querySelector('#nav [data-tab="mine"]'), L = growLv(); if (b) b.classList.toggle('dot', GR.pointsOf(L.lv) > GR.used(GR.cleanPts(grow.pts, L.lv))); }
function buildGrow() {
  const L = growLv(); grow.pts = GR.cleanPts(grow.pts, L.lv);
  const P = growEdit || grow.pts, left = GR.pointsOf(L.lv) - GR.used(P);
  const dk = SBX ? 0 : DY.streak(daily.days), head = `<div class="lvrow"><b>${L.lv} 級</b><span>${L.need ? `${L.into} / ${L.need}` : '滿級'}</span></div><div class="bar"><i style="width:${L.need ? L.into / L.need * 100 : 100}%"></i></div>${dk ? `<div class="dstk">每日練習連續 <b>${dk}</b> 天</div>` : ''}`;
  const row = a => {
    const v = P[a.k] || 0, g = (v - 10) / 10;
    return `<div class="abrow"><span><b>${a.t}</b><small>${a.what}　${a.eff(g)}</small></span>${growEdit ? `<span class="step"><button data-g="-" data-k="${a.k}" ${v <= 0 ? 'disabled' : ''} aria-label="${a.t}減 1">−</button><i>${v}</i><button data-g="+" data-k="${a.k}" ${v >= GR.MAX || left <= 0 ? 'disabled' : ''} aria-label="${a.t}加 1">＋</button></span>` : `<i>${v}</i>`}</div>`;
  };
  $('#growbox').innerHTML = head + GR.hexSvg(P) + (growEdit
    ? `<div class="left">還有 <b>${left}</b> 點</div>${GR.ABIL.map(row).join('')}<div class="btnrow2"><button class="btn sub" data-g="cancel">取消</button><button class="btn sub" data-g="zero">全部歸零</button><button class="btn main" data-g="save">儲存</button></div>`
    : `<div class="left">${left ? `還有 <b>${left}</b> 點可以加` : GR.pointsOf(L.lv) ? `共 ${GR.pointsOf(L.lv)} 點，都加完了` : '打比賽、上課會升級，升級就有點數可以加'}</div><details><summary>每一項現在的效果</summary>${GR.ABIL.map(row).join('')}</details><p class="dim">虛線是 10 點，等於標準手感。能力值用在錦標賽和生涯；快速比賽要到「比賽設定 → 項目與規則」打開才有用。</p>${GR.pointsOf(L.lv) ? '<button class="btn sub" data-g="edit" style="width:100%">編輯</button>' : ''}`);
  growDot(); buildSk();
}
$('#growbox').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const g = b.dataset.g, k = b.dataset.k, L = growLv();
  if (g === 'edit') growEdit = { ...grow.pts };
  else if (g === 'cancel') growEdit = null;
  else if (g === 'zero') for (const a of GR.ABIL) growEdit[a.k] = 0;
  else if (g === 'save') { const old = { ...grow.pts }; grow.pts = GR.cleanPts(growEdit, L.lv); growEdit = null; grow.sk = SK.clean(grow.sk, grow.pts); skNotice(old); saveGrow(true); }
  else if (g === '+' && GR.used(growEdit) < GR.pointsOf(L.lv)) growEdit[k] = Math.min(GR.MAX, (growEdit[k] || 0) + 1);
  else if (g === '-') growEdit[k] = Math.max(0, (growEdit[k] || 0) - 1);
  buildGrow();
});
window.__grow = { data: grow, GR, dev: DEV, test: p => { growTest = p; }, build: () => buildGrow(), xpFinish, xpWatch }; // 測試用
// ---------------- 絕招（規則在 skill.js） ----------------
const newSk = () => ({ qi: 0, armed: new Set(), used: new Set(), sta: false, n: {} });
var mSk = newSk(), cSk = newSk(), bossSk = [], eyeT = 0; // mSk＝你、cSk＝對手；bossSk＝對手會的絕招（生涯隊長、8 級以上的錦標賽決賽對手）
const skPts = () => (netOwn() ? NETM.load.pts : growTest || grow.pts), skSel = () => (netOwn() ? (dbl() ? [] : SK.clean(NETM.load.sk, NETM.load.pts)) : growTest ? growTest.sk || [] : SK.clean(grow.sk, grow.pts));
const skOn = k => growOn() && SK.awake(skPts(), k) && skSel().includes(k);
const skManual = () => !!settings.skMode && !settings.demo;
const SMASHES = new Set(['smash', 'jumpsmash', 'stick', 'slicesmash']);
const BOSS_OF = { 1: 'jmp', 2: 'pow', 3: 'sta', 4: 'tec', 5: 'rea' }; // 錦標賽決賽對手的個性 → 絕招
function bossList() {
  if (NETM) return netSkills() && cpu.netLoad ? SK.clean(cpu.netLoad.sk, cpu.netLoad.pts) : []; // 連線：單打才有絕招
  if (carNow) return CR.skillsOf(carNow.m);
  if (tourKeep && tour.cur && !tour.cur.done) { const f = TN.myFoe(tour.cur); if (f && TN.isFinal(tour.cur) && f.lv >= 8) return [BOSS_OF[f.pers] || 'pow']; }
  return window.__bossTest || [];
}
function skReset() { mSk = newSk(); cSk = newSk(); bossSk = bossList(); if (!NETM && SK.comboKey(bossSk)) cSk.qi = 50; /* 會聯合技的勁敵：一開場就有半條氣 */ for (const a of [me, cpu, mate, cpu2]) { a.st = {}; a.jumpHang = 0; } skUI(true); }
const skS = a => (NETM && NETM.rx ? null : a === me ? (growOn() ? mSk : null) : a === cpu && bossSk.length ? cSk : null); // 這個人有沒有氣
const skHas = (a, k) => (a === me ? skOn(k) : a === cpu && bossSk.includes(k));
function qiAdd(a, d) { const S = skS(a); if (!S) return; S.qi = SK.addQi(S.qi, d); if (a === me) skUI(); }
function fire(a, k) { // 條件已經到了：看有沒有帶、氣夠不夠（你選手按的話要先預備）
  const S = skS(a); if (!S || !skHas(a, k) || S.qi < SK.SKILLS[k].cost) return false;
  if (a !== me && !a.remote && comboOf(a) && !S.combo) return false; // 會聯合技的勁敵：先存氣放聯合技，放過才用單一絕招
  if (netManual(a) && !S.armed.has(k)) return false;
  S.qi -= SK.SKILLS[k].cost; S.armed.delete(k); S.used.add(k); S.n[k] = (S.n[k] || 0) + 1;
  if (netOwn()) (NETM.fired ||= []).push({ foe: a !== me, k });
  if (a === me && S.used.size >= 2 && !achOff()) achUnlock('twin');
  if (a === me && !achOff()) dailyAdd('skill');
  if (!window.__recording || window.__skShow) showName(k, a !== me);
  skUI(); return true;
}
const comboOf = a => (window.__noCombo ? null : a === me ? (growOn() ? SK.comboKey(skSel().filter(k => SK.awake(skPts(), k))) : null) : a === cpu ? SK.comboKey(bossSk) : null);
function fireCombo(a, on) { // 條件到了：看這組是不是這種條件、氣有沒有滿（手按要先按「合」）
  const S = skS(a), key = comboOf(a); if (!S || !key || SK.COMBOS[key].on !== on || S.qi < SK.COMBO_COST) return null;
  if (netManual(a) && !S.armed.has('combo')) return null;
  S.qi = 0; S.armed.delete('combo'); S.combo = (S.combo || 0) + 1; if (a === me && !achOff()) dailyAdd('skill'); if (a !== me) window.__cpuCombo = (window.__cpuCombo || 0) + 1; // 測試用
  const [k1, k2] = key.split('+');
  if (netOwn()) (NETM.fired ||= []).push({ foe: a !== me, combo: key });
  if (!window.__recording || window.__skShow) {
    showCombo(key, a !== me);
    if (settings.skFx ?? 2) { ringFx(a.pos.x, 0.03, a.pos.z, SK.SKILLS[k1].col, 1.8, 0.7); ringFx(a.pos.x, 0.03, a.pos.z, SK.SKILLS[k2].col, 1.3, 0.7, 0, 0.12); for (let i = 0; i < 26; i++) { const an = Math.random() * 6.28; emit(a.pos.x + Math.cos(an) * 0.6, rand(0.1, 1.8), a.pos.z + Math.sin(an) * 0.6, Math.cos(an) * 1.2, rand(0.5, 1.5), Math.sin(an) * 1.2, rand(0.5, 0.9), i % 2 ? SK.SKILLS[k1].col : SK.SKILLS[k2].col); } }
    if (a === me) fancySlowUntil = Math.max(fancySlowUntil, performance.now() + 260);
  }
  skUI(true); return key;
}
function showCombo(key, foe) {
  const [k1, k2] = key.split('+'), C = SK.COMBOS[key];
  skName.innerHTML = `${foe ? '對手・' : ''}<span style="color:${SK.SKILLS[k1].col}">${C.t[0]}</span><span style="color:${SK.SKILLS[k2].col}">${C.t[1]}</span><small>聯合技</small>`;
  skName.classList.remove('show'); void skName.offsetWidth; skName.classList.add('show');
}
function skStamina(a) { // 不倒：體力低於 20（手按預備後一樣等到低於 20）
  const S0 = skS(a);
  if (S0 && stamOn() && !S0.sta && (a.stam ?? 100) < 20) { // 聯合技先
    const ck = fireCombo(a, 'tired');
    if (ck) { S0.sta = true; const heal = { 'pow+sta': 40, 'sta+jmp': 35 }[ck] || 30; a.stam = Math.min(stamCap(a), a.stam + heal); const s = st(a); if (ck === 'pow+sta') s.armor = 1; if (ck === 'sta+jmp') s.light = 1; if (ck === 'spd+sta') s.march = 1; if (ck === 'sta+rea') s.calm = 1; if (ck === 'tec+sta') for (const b of oppsOf(a)) st(b).blind = 3; fxPlay('sta', 2, null, a); return true; }
  }
  const S = skS(a); if (!S || !stamOn() || S.sta || !skHas(a, 'sta') || (a.stam ?? 100) >= 20 || !fire(a, 'sta')) return false;
  S.sta = true; a.stam = Math.min(stamCap(a), a.stam + 25); st(a).iron = 3; for (const b of oppsOf(a)) st(b).panic = 1;
  fxPlay('sta', fxOf(a, 'sta'), null, a); return true;
}
function skGale(a) { // 疾風：這一球要跑很遠（先記 2，救到才擾亂對手）
  if (!skS(a) || !a.plan || a.letGo || !a.stand || st(a).gale) return;
  if (Math.hypot(a.stand.x - a.pos.x, a.stand.z - a.pos.z) < 2.5) return;
  const ck = fireCombo(a, 'run');
  if (ck === 'spd+pow') st(a).jinrai = 1;
  if (ck === 'spd+tec') { for (const b of oppsOf(a)) st(b).decoy = { ...a.stand }; decoyFx(a); }
  if (!ck && !fire(a, 'spd')) return;
  st(a).gale = 2; a.spdK = spdK(a);
}
// 狀態：照「自己打幾拍」或「幾分」消掉
function hitStates(a) { // 這個人打了一拍
  const s = st(a); s.confuse = s.rattle = s.press = s.decoy = s.swallow = s.shinko = s.counter = s.hawkeye = s.kagami2 = 0;
  if (s.numb) s.numb--; else s.numbHard = 0; if (s.phantom) s.phantom--; if (s.blind) s.blind--;
  if (!s.decoy) decoyMesh.visible = false;
  for (const b of oppsOf(a)) st(b).hang = 0; // 跳殺被接起來：滯空的加成結束
}
function pointStates() { gdReset(1); for (const a of actors) { const s = st(a); a.st = { iron: Math.max(0, (s.iron || 0) - 1), panic: s.panic === 1 ? 2 : 0, numb: 0, light: s.light, march: s.march, calm: s.calm }; } decoyMesh.visible = false; shuttle.vanish = 0; } // panic：觸發的那一分剩下＋下一分
const ST_TXT = { gale: ['疾風', 1], phantom: ['幻影', 1], iron: ['不倒', 1], eye: ['心眼', 1], hang: ['滯空', 1], numb: ['麻痺', 0], confuse: ['迷惑', 0], rattle: ['擾亂', 0], panic: ['焦躁', 0], press: ['壓制', 0] };
const stChips = a => Object.entries(ST_TXT).filter(([k]) => st(a)[k]).map(([k, [t, g]]) => `<i class="${g ? 'up' : 'dn'}">${t}${k === 'numb' || k === 'phantom' ? ' ' + st(a)[k] : ''}</i>`).join('');
let stSig = '';
function stUI() {
  const on = phase !== 'over' && !lesson && !drill, a = on ? stChips(me) : '', b = on ? stChips(cpu) : ''; if (a + '|' + b === stSig) return; stSig = a + '|' + b;
  stMe.innerHTML = a; stFoe.innerHTML = b ? `<span>${foeName()}</span>${b}` : '';
}
const stMe = document.createElement('div'), stFoe = document.createElement('div'); stMe.id = 'stme'; stFoe.id = 'stfoe'; stMe.className = stFoe.className = 'layer chips2'; frame.append(stMe, stFoe);
// 畫面：氣條、手按鈕、招名
const skName = document.createElement('div'); skName.id = 'skname'; skName.className = 'layer'; frame.appendChild(skName);
const skBar = document.createElement('div'); skBar.id = 'skqi'; skBar.className = 'layer'; skBar.style.display = 'none'; skBar.innerHTML = '<span>氣</span><div class="bar"><i></i></div>'; frame.appendChild(skBar);
const skBtns = document.createElement('div'); skBtns.id = 'skbtns'; frame.appendChild(skBtns);
let skSig = '';
function skUI(force) {
  if (!mSk) return;
  const on = growOn() && !lesson && !drill && homeEl.classList.contains('hidden') ? skSel().filter(k => SK.awake(skPts(), k)) : [], man = skManual();
  const sig = (mSk.armed.has('combo') ? 'C' : '') + on.map(k => `${k}${mSk.armed.has(k) ? 1 : 0}${mSk.qi >= SK.SKILLS[k].cost ? 1 : 0}`).join() + Math.round(mSk.qi) + man;
  if (!force && sig === skSig) return; skSig = sig;
  skBar.style.display = on.length ? '' : 'none'; skBar.querySelector('i').style.width = mSk.qi + '%';
  skBtns.style.display = on.length && man ? '' : 'none';
  const ck = comboOf(me), cu = Math.min(1, mSk.qi / SK.COMBO_COST);
  if (on.length && man) skBtns.innerHTML = (ck ? `<button data-k="combo" class="cb ${mSk.armed.has('combo') ? 'on' : ''}" ${cu < 1 && !mSk.armed.has('combo') ? 'disabled' : ''} style="--c:#ffcf5a;--u:${Math.round(cu * 360)}deg"><span>合</span></button>` : '') + on.map(k => { const S = SK.SKILLS[k], u = Math.min(1, mSk.qi / S.cost); return `<button data-k="${k}" class="${mSk.armed.has(k) ? 'on' : ''}" ${u < 1 && !mSk.armed.has(k) ? 'disabled' : ''} style="--c:${S.col};--u:${Math.round(u * 360)}deg"><span>${S.t}</span></button>`; }).join('');
}
for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove']) skBtns.addEventListener(ev, e => e.stopPropagation());
skBtns.addEventListener('click', e => {
  e.stopPropagation(); const b = e.target.closest('button'); if (!b || b.disabled) return;
  const k = b.dataset.k, cost = k === 'combo' ? SK.COMBO_COST : SK.SKILLS[k].cost; if (mSk.armed.has(k)) mSk.armed.delete(k); else if (mSk.qi >= cost) mSk.armed.add(k);
  if (k === 'combo') skStamina(me);
  if (k === 'sta') skStamina(me);
  skUI(true); netSendSk();
});
// ---- 特效（點、圈、電光都先做好重複用）----
const fxOf = (a, k) => (a === me ? fxLv(k) : skHas(a, k) ? settings.skFx ?? 2 : 0); // 對手的絕招也有特效
const fxLv = k => Math.min(settings.skFx ?? 2, growOn() ? SK.level(skPts(), k) : 0); // 0 沒有、1 小、2 大
// 點：圓光點和羽毛兩池；條：面向鏡頭的細長片（閃電、風、光尾），WebGL 的線只有 1 像素、手機看不到
const fxC = new THREE.Color();
const tex = draw => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); };
const dotTex = tex(g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#fffd'); r.addColorStop(1, '#fff0'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const featherTex = tex(g => { g.translate(32, 32); g.rotate(0.6); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -28); g.quadraticCurveTo(13, -8, 5, 18); g.lineTo(0, 22); g.lineTo(-5, 18); g.quadraticCurveTo(-13, -8, 0, -28); g.fill(); g.strokeStyle = '#b8c4d2'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -24); g.lineTo(0, 30); g.stroke(); });
function pool(n, size, map, add) {
  const pos = new Float32Array(n * 3).fill(-99), col = new Float32Array(n * 3), geo = new THREE.BufferGeometry(), list = Array.from({ length: n }, () => ({ l: 0 })); let k = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Points(geo, new THREE.PointsMaterial({ size, map, vertexColors: true, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 7; scene.add(mesh);
  return {
    list,
    emit(x, y, z, vx, vy, vz, life, c, g = 0, sway = 0) { Object.assign(list[k], { x, y, z, vx, vy, vz, l: life, m: life, g, sway, c, s: Math.random() * 6 }); k = (k + 1) % n; },
    tick(dt) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const p = list[i]; if (p.l <= 0) continue;
        any = true; p.l -= dt; p.vy -= p.g * dt; if (p.sway) p.vy = Math.max(p.vy, -0.5);
        p.x += p.vx * dt + (p.sway ? Math.sin(p.s + p.l * 6) * 0.6 * dt : 0); p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt;
        const f = add ? Math.min(1, p.l / p.m * 1.4) : 1; fxC.set(p.c);
        col[i * 3] = fxC.r * f; col[i * 3 + 1] = fxC.g * f; col[i * 3 + 2] = fxC.b * f;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.l <= 0 ? -99 : p.y; pos[i * 3 + 2] = p.z;
      }
      mesh.visible = any; if (any) geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
  };
}
const starTex = tex(g => { g.translate(32, 33); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 12 : 29, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
const coinTex = tex(g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill(); g.strokeStyle = '#9a6a10'; g.lineWidth = 4; g.stroke(); g.beginPath(); g.arc(32, 32, 18, 0, 7); g.stroke(); });
const petalTex = tex(g => { g.translate(32, 32); g.rotate(0.5); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 24); g.bezierCurveTo(-26, 6, -16, -26, 0, -16); g.bezierCurveTo(16, -26, 26, 6, 0, 24); g.fill(); });
const fxDots = pool(150, 0.17, dotTex, true), fxFeathers = pool(30, 0.4, featherTex, false), fxStars = pool(40, 0.3, starTex, false), fxCoins = pool(40, 0.24, coinTex, false), fxPetals = pool(70, 0.24, petalTex, false), fxFlame = pool(70, 0.42, dotTex, true);
// 落地特效（商店）：你打的球落在對面地上
const landLater = [];
function landFx(eff, x, z) {
  if (!eff) return;
  if (eff === 'ripple') for (let i = 0; i < 3; i++) ringFx(x, 0.03, z, i === 1 ? 0xffffff : 0x5cc8ff, 1.1 + i * 0.35, 0.7, 0, i * 0.16);
  else if (eff === 'star') { for (let i = 0; i < 18; i++) fxStars.emit(x, 0.15, z, rand(-1.8, 1.8), rand(1.5, 4.2), rand(-1.8, 1.8), rand(0.7, 1.2), [0xffd24a, 0xfff0a8, 0xffa93a][i % 3], 6); ringFx(x, 0.03, z, 0xffd24a, 0.9, 0.4); }
  else if (eff === 'petal') for (let i = 0; i < 24; i++) fxPetals.emit(x + rand(-0.2, 0.2), 0.1, z + rand(-0.2, 0.2), rand(-1.1, 1.1), rand(1, 3), rand(-1.1, 1.1), rand(1.4, 2.4), [0xff9ec4, 0xffc4da, 0xff7fb0][i % 3], 2.2, 1);
  else if (eff === 'splash') { for (let i = 0; i < 36; i++) { const a = Math.random() * 6.28, r = rand(0.3, 1.5); emit(x, 0.08, z, Math.cos(a) * r, rand(2, 4.6), Math.sin(a) * r, rand(0.6, 1), i % 3 ? 0x2f8fd0 : 0xd8f2ff, 9); } for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; streak([x + Math.cos(a) * 0.2, 0.03, z + Math.sin(a) * 0.2], [x + Math.cos(a) * 0.55, rand(0.5, 1), z + Math.sin(a) * 0.55], 0.06, 0x3f9fd8, 0.35); } ringFx(x, 0.03, z, 0x9fe0ff, 1.2, 0.6); ringFx(x, 0.03, z, 0xffffff, 0.8, 0.5, 0, 0.12); }
  else if (eff === 'fire') { for (let k = 0; k < 8; k++) landLater.push([k * 0.07, () => { for (let i = 0; i < 6; i++) fxFlame.emit(x + rand(-0.28, 0.28), rand(0, 0.15), z + rand(-0.28, 0.28), rand(-0.25, 0.25), rand(1, 2.4), rand(-0.25, 0.25), rand(0.35, 0.65), [0xff5a10, 0xff8a1a, 0xc43008][i % 3]); }]); ringFx(x, 0.03, z, 0xff7a2b, 1.1, 0.5); }
  else if (eff === 'firework') { const top = 2.6; for (let i = 0; i < 6; i++) streak([x, i * top / 6, z], [x, (i + 1) * top / 6, z], 0.05, 0xffe2a8, 0.25, i * 0.04); [[0.28, 0, 0, 0x5aa8ff], [0.5, -0.8, 0.4, 0xff6a9a], [0.7, 0.8, -0.2, 0xffd24a]].forEach(([t, dx, dy, c]) => landLater.push([t, () => { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, b = Math.acos(rand(-1, 1)), v = rand(1.4, 2.2); emit(x + dx, top + dy, z, Math.sin(b) * Math.cos(a) * v, Math.cos(b) * v, Math.sin(b) * Math.sin(a) * v, rand(0.6, 1), i % 4 ? c : 0xffffff, 1.2); } }])); }
  else if (eff === 'coin') { for (let i = 0; i < 24; i++) fxCoins.emit(x, 0.15, z, rand(-1.6, 1.6), rand(2, 5), rand(-1.6, 1.6), rand(0.9, 1.5), i % 3 ? 0xffc93c : 0xffe9a0, 8); ringFx(x, 0.03, z, 0xffc93c, 1, 0.5); }
}
const emit = (...a) => fxDots.emit(...a);
function makeStreaks(QN, add) { // 面向鏡頭的細長片；add＝加亮（閃電、光）、否則照原色（球路顏色）
  const qPos = new Float32Array(QN * 12).fill(-99), qCol = new Float32Array(QN * 16), qGeo = new THREE.BufferGeometry(), qList = Array.from({ length: QN }, () => ({ l: 0 })); let qI = 0;
  qGeo.setAttribute('position', new THREE.BufferAttribute(qPos, 3)); qGeo.setAttribute('color', new THREE.BufferAttribute(qCol, 4));
  qGeo.setIndex(Array.from({ length: QN }, (_, i) => [0, 1, 2, 2, 1, 3].map(v => v + i * 4)).flat());
  const qMesh = new THREE.Mesh(qGeo, noOutline(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }))); qMesh.frustumCulled = false; qMesh.visible = false; qMesh.renderOrder = 7; scene.add(qMesh);
  return {
    add(a, b, w, c, life, delay = 0) { Object.assign(qList[qI], { a, b, w, c, l: life, m: life, d: delay }); qI = (qI + 1) % QN; },
    tick(dt) {
      let any = false;
      for (let i = 0; i < QN; i++) {
        const q = qList[i]; if (q.l <= 0) continue;
        any = true; const o = i * 12;
        if (q.d > 0) { q.d -= dt; qPos.fill(-99, o, o + 12); continue; }
        q.l -= dt; if (q.l <= 0) { qPos.fill(-99, o, o + 12); continue; }
        va.set(...q.a); vb.set(...q.b); vn.copy(camera.position).sub(va).cross(vb.clone().sub(va)).normalize().multiplyScalar(q.w / 2);
        qPos.set([va.x + vn.x, va.y + vn.y, va.z + vn.z, va.x - vn.x, va.y - vn.y, va.z - vn.z, vb.x + vn.x, vb.y + vn.y, vb.z + vn.z, vb.x - vn.x, vb.y - vn.y, vb.z - vn.z], o);
        fxC.set(q.c); const f = q.l / q.m; for (let k = 0; k < 4; k++) qCol.set(add ? [fxC.r * f, fxC.g * f, fxC.b * f, 1] : [fxC.r, fxC.g, fxC.b, 0.9 * f], i * 16 + k * 4);
      }
      qMesh.visible = any; if (any) qGeo.attributes.position.needsUpdate = qGeo.attributes.color.needsUpdate = true;
    },
  };
}
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vn = new THREE.Vector3();
const glowS = makeStreaks(200, true), trailS = makeStreaks(90, false);
const streak = (...a) => glowS.add(...a), streakTick = dt => { glowS.tick(dt); trailS.tick(dt); };
const fxMat = (c, o = 0) => noOutline(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false }));
const fxRings = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 48), fxMat(0xffffff)); m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 6; scene.add(m); return m; });
let fxR = 0;
function ringFx(x, y, z, col, size, dur, rise = 0, delay = 0) { const m = fxRings[fxR++ % fxRings.length]; m.material.color.set(col); m.position.set(x, y, z); m.material.opacity = 0; m.visible = true; Object.assign(m.userData, { t: -delay, dur, size, rise, y }); }
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 2.4, 28, 1, true), noOutline(new THREE.MeshBasicMaterial({ color: 0x6cf0a0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))); pillar.visible = false; scene.add(pillar);
let trailPrev = null, pillarT = 0, waveAt = null, sparkT = 0, tailT = 0, tailFrom = null, galeT = 0, galeLv = 0;
function boltFx(x, y, z, n, size, delay = 0, up = false) { // 幾道鋸齒閃電：白芯＋藍光
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.28, b = up ? rand(0.8, 1.6) : rand(-0.9, 0.9); let p = [x, y, z];
    for (let s1 = 1; s1 <= 5; s1++) {
      const q = [x + Math.cos(a) * size * s1 / 5 + rand(-0.1, 0.1), y + b * size * s1 / 5 + rand(-0.1, 0.1), z + Math.sin(a) * size * s1 / 5 + rand(-0.1, 0.1)];
      streak(p, q, 0.1, 0x1a4fb0, 0.36, delay); streak(p, q, 0.028, 0xd8ebff, 0.3, delay); p = q;
    }
  }
}
const rate = (dt, n) => { const v = dt * n; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }; // 每秒 n 個（跟螢幕更新率無關）
function flashFx(p, col, k) { flash.position.set(p.x, p.y, p.z); flash.visible = true; flashT = 0; flashMax = k; flashMat.color.set(col); }
const decoyMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 10), noOutline(new THREE.MeshBasicMaterial({ color: 0xc79bff, transparent: true, opacity: 0.35, depthWrite: false }))); decoyMesh.visible = false; scene.add(decoyMesh);
function decoyFx(a) { decoyMesh.position.set(a.stand.x, 0.85, a.stand.z); decoyMesh.visible = (settings.skFx ?? 2) > 0; for (let i = 0; i < 16; i++) emit(a.pos.x, rand(0.2, 1.6), a.pos.z, rand(-0.6, 0.6), rand(0, 0.6), rand(-0.6, 0.6), 0.6, 0xc79bff); }
const eyeEl = document.createElement('div'); eyeEl.id = 'eyefx'; frame.appendChild(eyeEl);
function fxPlay(k, lv, at, who = me) {
  if (!lv) return;
  const big = lv === 2, p = at || { x: who.pos.x, y: 0, z: who.pos.z };
  if (k === 'pow') {
    const q = { x: p.x, y: p.y || 2.4, z: p.z };
    boltFx(q.x, q.y, q.z, big ? 6 : 3, big ? 1.1 : 0.55); if (big) boltFx(q.x, q.y, q.z, 3, 0.8, 0.12);
    for (let i = 0; i < (big ? 30 : 8); i++) emit(q.x, q.y, q.z, rand(-3, 3), rand(-1.5, 3), rand(-3, 3), rand(0.3, 0.7), i % 4 ? 0x2f6fd8 : 0xd8ebff, 5);
    flashFx(q, 0x6fb6ff, big ? 1 : 0.6); if (big) { tailT = 0.7; tailFrom = null; }
  } else if (k === 'tec') {
    const q = { x: p.x, y: p.y || 1.2, z: p.z };
    sparkT = big ? 1.1 : 0.4; for (let i = 0; i < (big ? 22 : 6); i++) emit(q.x, q.y, q.z, rand(-1.1, 1.1), rand(-0.7, 1.3), rand(-1.1, 1.1), rand(0.4, 0.9), i % 3 ? 0x7a3fd0 : 0xe6d6ff, 1);
    if (big) flashFx(q, 0xd2b0ff, 1);
  } else if (k === 'sta') {
    ringFx(p.x, 0.03, p.z, 0x5ad08a, 0.9, 0.8, big ? 1.8 : 0);
    if (big) { ringFx(p.x, 0.03, p.z, 0x9ff0bf, 0.8, 0.9, 1.8, 0.25); ringFx(p.x, 0.03, p.z, 0x5ad08a, 1.6, 0.8); pillar.position.set(p.x, 1.2, p.z); pillarT = 1.1; for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28; emit(p.x + Math.cos(a) * 0.55, rand(0, 0.8), p.z + Math.sin(a) * 0.55, 0, rand(0.9, 2), 0, rand(0.7, 1.3), i % 3 ? 0x1fa85c : 0xb8f5d0); } }
  } else if (k === 'rea') {
    eyeT = big ? 1 : 0.5;
    if (who !== me) eyeT = 0;
    if (big) { if (who === me) { eyeEl.classList.remove('show'); void eyeEl.offsetWidth; eyeEl.classList.add('show'); } const y = 1.5; streak([p.x - 0.9, y, p.z], [p.x + 0.9, y, p.z], 0.045, 0xd9a52e, 0.5); streak([p.x, y - 0.45, p.z], [p.x, y + 0.45, p.z], 0.03, 0xd9c48a, 0.5); ringFx(p.x, 0.03, p.z, 0xffcf5a, 1.3, 0.6); }
  } else if (k === 'jmp') {
    for (let i = 0; i < (big ? 20 : 4); i++) fxFeathers.emit(p.x + rand(-0.8, 0.8), rand(1, 2.9), p.z + rand(-0.6, 0.6), rand(-0.3, 0.3), rand(-0.1, 0.7), rand(-0.3, 0.3), rand(1.3, 2.2), 0xffffff, 0.7, 1);
    if (big) { ringFx(p.x, 0.03, p.z, 0xffffff, 1.3, 0.5); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, x = p.x + Math.cos(a) * 0.5, z = p.z + Math.sin(a) * 0.5; streak([x, 0.1, z], [x, rand(0.8, 1.6), z], 0.028, 0x86aec4, 0.5); } }
  } else if (k === 'spd') { galeT = big ? 0.9 : 0.4; galeLv = lv; }
}
function fxHit(a, key, sim) { // 打到球的特效（你 15 點就有、20 點大；對手要會那一招）
  if (window.__recording && !window.__skShow) return;
  const lv = k => fxOf(a, k);
  if (SMASHES.has(key) && lv('pow')) { fxPlay('pow', lv('pow'), shuttle.p, a); if (lv('pow') === 2) { trail.material.color.set(0x5aa8ff); waveAt = { x: sim.land.x, z: sim.land.z, h: a }; } }
  if ((DROP_KEYS.has(key) || NET3.has(key)) && lv('tec')) fxPlay('tec', lv('tec'), shuttle.p, a);
  if (key === 'jumpsmash' && lv('jmp')) fxPlay('jmp', lv('jmp'), null, a);
}
function stFx(dt) { // 身上的狀態看得到：麻痺電光、迷惑紫點繞頭、壓制灰圈、擾亂橘點、焦躁汗滴
  stUI();
  if (!(settings.skFx ?? 2) || (phase !== 'rally' && phase !== 'point' && phase !== 'serve') || (!skPrev && !growOn() && !bossSk.length)) return;
  for (const a of actors) {
    const s = st(a), { x, z } = a.pos, T = performance.now() / 1000;
    if (s.numb && rate(dt, 5)) { const an = Math.random() * 6.28; let p = [x + Math.cos(an) * 0.35, rand(0.3, 1.5), z + Math.sin(an) * 0.35]; for (let i = 0; i < 4; i++) { const q = [p[0] + rand(-0.18, 0.18), p[1] + rand(-0.2, 0.2), p[2] + rand(-0.18, 0.18)]; streak(p, q, 0.06, 0x1a4fb0, 0.25); streak(p, q, 0.02, 0xd8ebff, 0.2); p = q; } }
    if (s.confuse) for (let i = 0, n = rate(dt, 40); i < n; i++) { const an = T * 5 + i * 2.1 + Math.floor(Math.random() * 3) * 2.09; emit(x + Math.cos(an) * 0.35, 1.78, z + Math.sin(an) * 0.35, 0, 0, 0, 0.35, 0x8a4fe0); }
    if (s.press && rate(dt, 3)) ringFx(x, 0.03, z, 0x9aa3ad, 0.8, 0.5);
    if (s.rattle && rate(dt, 22)) emit(x + rand(-0.35, 0.35), rand(0.6, 1.7), z + rand(-0.35, 0.35), rand(-1.2, 1.2), 0.2, rand(-0.6, 0.6), 0.35, 0xc46a1e);
    if (s.panic && rate(dt, 9)) emit(x + rand(-0.15, 0.15), 1.75, z + rand(-0.15, 0.15), rand(-0.6, 0.6), 1, rand(-0.6, 0.6), 0.5, 0x4a9fd0, 5);
    if (s.iron && rate(dt, 8)) emit(x + rand(-0.3, 0.3), 0.1, z + rand(-0.3, 0.3), 0, rand(0.6, 1.2), 0, 0.7, 0x1fa85c);
    if (s.phantom && rate(dt, 8)) emit(x + rand(-0.3, 0.3), rand(0.4, 1.6), z + rand(-0.3, 0.3), 0, 0.3, 0, 0.5, 0x7a3fd0);
  }
}
function waveFx(x, z) { ringFx(x, 0.03, z, 0x5aa8ff, 1.9, 0.7); ringFx(x, 0.03, z, 0xffffff, 1.2, 0.6, 0, 0.1); boltFx(x, 0.05, z, 4, 0.7, 0, true); for (let i = 0; i < 18; i++) emit(x, 0.1, z, rand(-2, 2), rand(0.8, 3), rand(-2, 2), rand(0.4, 0.8), i % 3 ? 0x2f6fd8 : 0xd8ebff, 5); }
function fxTick(dt) {
  if (waveAt) { if (shuttle.lastHitter !== waveAt.h) waveAt = null; else if (shuttle.p.y <= 0.03) { waveFx(waveAt.x, waveAt.z); waveAt = null; } }
  const fly = phase === 'rally' && !shuttle.held, B = shuttle.p;
  if (sparkT > 0 && fly) { sparkT -= dt; for (let i = 0, n = rate(dt, 60); i < n; i++) emit(B.x + rand(-0.09, 0.09), B.y + rand(-0.09, 0.09), B.z + rand(-0.09, 0.09), 0, rand(-0.25, 0.1), 0, rand(0.35, 0.8), Math.random() < 0.7 ? 0x7a3fd0 : 0xd9c2ff); }
  { // 買的球路顏色：你打的球拖一條粗一點、久一點的光（白色＝標準細線）
    const it = skPrev && skPrev.k === 'shop' && skPrev.it.kind === 'trail' ? skPrev.it : !skPrev && shuttle.lastHitter === me ? (netLookMe() ? SH.BY[NETM.load.look.trail] : SH.equipped(shop, career, 'trail')) : null;
    if (it && it.id !== 't0' && fly && B.y > 0.04) { const n = [B.x, B.y, B.z], L = trailPrev && Math.hypot(n[0] - trailPrev[0], n[1] - trailPrev[1], n[2] - trailPrev[2]); if (trailPrev && L < 2 && L > 0.03) { trailS.add(trailPrev, n, 0.085, it.col, 0.55); trailPrev = n; } else if (!trailPrev || L >= 2) trailPrev = n; } else trailPrev = null;
  }
  if (tailT > 0 && fly) { tailT -= dt; const n = [B.x, B.y, B.z]; if (tailFrom) { streak(tailFrom, n, 0.15, 0x1a4fb0, 0.4); streak(tailFrom, n, 0.045, 0xbfe0ff, 0.3); } tailFrom = n; }
  const gl = skPrev && skPrev.k === 'spd' ? 2 : fxLv('spd');
  const gA = st(cpu).gale && settings.skFx && !st(me).gale ? cpu : me, sp = Math.hypot(gA.vel.x, gA.vel.z);
  if (phase === 'rally' && (gl || gA === cpu) && (st(gA).gale || sp > 3.4)) { galeT = Math.max(galeT, st(gA).gale ? 0.3 : 0.12); galeLv = st(gA).gale ? 2 : 1; }
  if (galeT > 0) {
    galeT -= dt;
    if (sp > 0.8) {
      const dx = gA.vel.x / sp, dz = gA.vel.z / sp;
      for (let i = 0, n = rate(dt, galeLv === 2 ? 42 : 16); i < n; i++) { const ox = rand(-0.45, 0.45), oz = rand(-0.45, 0.45), y = rand(0.1, 1.6), L = rand(0.6, galeLv === 2 ? 1.6 : 0.9), a = [gA.pos.x + ox - dx * 0.2, y, gA.pos.z + oz - dz * 0.2]; streak(a, [a[0] - dx * L, y, a[2] - dz * L], galeLv === 2 ? 0.035 : 0.025, Math.random() < 0.75 ? 0x2a86a6 : 0xa8e6f5, 0.34); }
      if (galeLv === 2 && rate(dt, 14)) emit(gA.pos.x, 0.06, gA.pos.z, -dx + rand(-0.5, 0.5), rand(0.2, 0.7), -dz + rand(-0.5, 0.5), 0.5, 0x5fb0c4, 1);
    }
  }
  stFx(dt);
  for (let i = landLater.length - 1; i >= 0; i--) if ((landLater[i][0] -= dt) <= 0) landLater.splice(i, 1)[0][1]();
  if (arena.theme === 'sakura' && rate(dt, 5)) fxPetals.emit(rand(-6, 6), rand(4, 6.5), rand(-10, 5), rand(-0.4, 0.4), -0.4, rand(-0.2, 0.2), rand(5, 8), Math.random() < 0.5 ? 0xffc4da : 0xffa8c8, 0.4, 1);
  for (const P of [fxDots, fxFeathers, fxStars, fxCoins, fxPetals, fxFlame]) P.tick(dt); streakTick(dt);
  for (const m of fxRings) { if (!m.visible) continue; const d = m.userData; d.t += dt; if (d.t < 0) continue; const u = d.t / d.dur; if (u >= 1) { m.visible = false; continue; } m.scale.setScalar(d.size * (d.rise ? 1 : 0.15 + 0.85 * Math.sqrt(u))); m.position.y = d.y + d.rise * u; m.material.opacity = (1 - u) * 0.95; }
  if (pillarT > 0) { pillarT -= dt; pillar.visible = pillarT > 0; pillar.material.opacity = Math.max(0, Math.min(1, pillarT * 1.6)) * 0.16; }
  if (eyeT > 0) eyeT = Math.max(0, eyeT - dt * 1.2);
  if (skPrev) prevTick(dt);
}
function showName(k, foe) { skName.textContent = (foe ? '對手・' : '') + SK.SKILLS[k].t; skName.style.color = SK.SKILLS[k].col; skName.classList.remove('show'); void skName.offsetWidth; skName.classList.add('show'); }
// 試看：角色真的打一次（鏡頭拉近、放慢），點一下可以提早結束；不算分、不影響比賽
var skPrev = null;
const prevCover = document.createElement('div'); prevCover.id = 'prevcover'; prevCover.className = 'hidden'; prevCover.innerHTML = '<span>點一下結束</span><div class="rkbar" hidden><p>拖著轉，兩指放大縮小</p><div class="rkseg"><button data-rk="0">只看球拍</button><button data-rk="1">拿在手上</button></div><button class="rkback">回商店</button></div><button class="rkreset" hidden>回正</button>'; frame.appendChild(prevCover); if (matchMedia('(pointer:fine)').matches) prevCover.querySelector('p').textContent = '拖著轉，滾輪放大縮小';
for (const ev of ['pointerdown', 'pointermove', 'pointerup']) prevCover.addEventListener(ev, e => e.stopPropagation());
prevCover.addEventListener('click', e => { e.stopPropagation(); if (!showRk) { prevEnd(); return; } const b = e.target.closest('[data-rk]'); if (b) { rkPick = +b.dataset.rk; rkMode(rkPick); } else if (e.target.closest('.rkreset')) rkMode(rkView); else if (e.target.closest('.rkback')) prevEnd(); }); // 看球拍時可以拖著轉，所以點畫面不會關掉，要按「回商店」
// 360 度看（2027-01-02 使用者：要能放大縮小、轉一圈看）：一指拖＝轉（球拍任何方向都能翻；角色左右轉一圈、上下從平視到頭頂）、兩指＝放大縮小＋移動、滾輪也可以
const rkPt = new Map(); let rkPick = 0; // rkPick＝上次選「只看球拍」還是「拿在手上」
const RK_X = new THREE.Vector3(1, 0, 0), RK_Y = new THREE.Vector3(0, 1, 0), rkQ = new THREE.Quaternion();
function rkTurn(dx, dy) { const V = skPrev.v; V.on = true; if (rkView) { hero.yaw += dx * 0.012; V.pitch = clamp(V.pitch + dy * 0.008, 0, 1.4); } else for (const g of [showRk, showSh.userData.in]) { g.quaternion.premultiply(rkQ.setFromAxisAngle(RK_Y, dx * 0.012)); g.quaternion.premultiply(rkQ.setFromAxisAngle(RK_X, dy * 0.012)); } }
function rkZoom(k, x0, y0, x1 = x0, y1 = y0) { // 放大 k 倍，手指底下的東西跟著手指走（x0,y0 → x1,y1，畫面座標）
  const V = skPrev.v, B = skPrev.base, R = frame.getBoundingClientRect(), m = B.h / (R.height || 1), cx = R.left + R.width / 2, cy = R.top + R.height / 2, a = V.z, z = clamp(a * k, 1, 4), f = 1 - 1 / z;
  V.px = clamp(V.px + (x0 - cx) * m / a - (x1 - cx) * m / z, -B.rx * f, B.rx * f); V.py = clamp(V.py - (y0 - cy) * m / a + (y1 - cy) * m / z, -B.ry * f, B.ry * f); V.z = z; V.on = true;
}
const rkMid = () => { const [a, b] = [...rkPt.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
prevCover.addEventListener('pointerdown', e => { if (!showRk || e.target.closest('button') || rkPt.size > 1) return; rkPt.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { prevCover.setPointerCapture(e.pointerId); } catch (x) {} });
prevCover.addEventListener('pointermove', e => { const q = rkPt.get(e.pointerId); if (!q || !skPrev || !skPrev.v) return;
  if (rkPt.size > 1) { const a = rkMid(); q.x = e.clientX; q.y = e.clientY; const b = rkMid(); rkZoom(b.d / a.d, a.x, a.y, b.x, b.y); } else { rkTurn(e.clientX - q.x, e.clientY - q.y); q.x = e.clientX; q.y = e.clientY; } });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) prevCover.addEventListener(ev, e => { rkPt.delete(e.pointerId); });
prevCover.addEventListener('wheel', e => { if (!showRk) return; e.preventDefault(); e.stopPropagation(); rkZoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0025), e.clientX, e.clientY); }, { passive: false });
function rkCam() { // 每一格畫之前：照現在的角度和倍率放鏡頭；背板和影子跟著鏡頭走
  const P = skPrev && skPrev.v ? skPrev : null, zm = P ? P.v.z * P.base.K : 1; if (camera.zoom !== zm) { camera.zoom = zm; camera.updateProjectionMatrix(); } if (!P) return;
  const V = P.v, B = P.base, c = Math.cos(V.pitch), n = Math.sin(V.pitch), at = [V.px, B.y + V.py * c, B.z - V.py * n];
  P.cam = { pos: [at[0], at[1] + B.d * n, at[2] + B.d * c], at }; prevCover.querySelector('.rkreset').hidden = !V.on;
  if (!rkView) { const k = (B.d + 0.95) / B.d, [x, y] = at; showBack.position.set(x, y, B.z - 1); showSh.position.set(x + (0.035 - x) * k, y + (2.37 - y) * k, B.z - 0.95); showSh.scale.set(k, k, 0.001); }
}
function preview(k) {
  homeEl.classList.add('hidden'); prevCover.classList.remove('hidden'); frame.classList.add('prev');
  const hitShot = k === 'pow' || k === 'tec' || k === 'jmp', C = hitShot ? { x: 0.36, y: k === 'tec' ? 2.35 : 2.85, z: 3.55 } : { x: 0.3, y: 2.85, z: -4.1 };
  phase = 'rally'; pending = null; hawk = null; shuttle.held = false; shuttle.lastHitter = null; shuttle.restT = 0; shuttle.bounces = 0; trailHist.length = 0;
  for (const a of actors) { a.plan = null; a.fw = null; a.vel = { x: 0, z: 0 }; a.recoverUntil = 0; a.dive = null; a.jumpH = 0; }
  cpu.pos = { x: 0, z: -4.3 }; me.pos = k === 'spd' ? { x: -2.1, z: 5.8 } : { x: 0, z: 3.9 }; me.base = { ...me.pos }; cpu.base = { ...cpu.pos };
  const tc = simT + 0.85;
  skPrev = { k, t: 0, t0: simT, tc, C, A: hitShot ? { x: -0.5, y: 1, z: -3 } : { x: 0.2, y: 1, z: 3 }, hit: false, out: null, landed: false, speed: 0.55, mark: null,
    cam: k === 'spd' ? { pos: [0.6, 4.4, 10.6], at: [0, 0.4, 3.2] } : k === 'rea' ? { pos: [0.5, 2.7, 8.6], at: [0, 0.9, 0.5] } : k === 'sta' ? { pos: [1.5, 1.9, 7.6], at: [0, 1.05, 3.9] } : { pos: [2.3, 2.5, 8.3], at: [0, 1.5, 1.4] } };
  if (hitShot) { me.swingT = tc; me.swingKind = 'over'; me.low = false; me.lunge = false; me.contactP = { ...C }; if (k !== 'tec') { me.jumpH = 0.6; me.jumpRise = 0.22; me.jumpT = tc; me.jumpHang = k === 'jmp' ? 0.16 : 0; } }
  if (k === 'rea') { cpu.swingT = tc; cpu.swingKind = 'over'; cpu.low = false; cpu.lunge = false; cpu.contactP = { ...C }; }
  if (k === 'spd') { me.st = { gale: 1 }; me.spdK = spdK(me); me.fw = planRecover(me, { x: 1.9, z: 1.9 }, simT + 0.35, false, undefined, 0.75); shuttle.p = { x: 1.9, y: 0.6, z: 1.2 }; }
  skUI(true);
}
// 試看球拍的背板：漸層（中間亮、四周暗），大小剛好蓋滿畫面；[中間, 四周]
const RK_BG = { iv1: ['#faf7f0', '#e6dfd0'], iv2: ['#f3eee3', '#d6ccb9'], iv3: ['#ece5d6', '#c4b79f'] };
const showBack = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), noOutline(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }))); showBack.visible = false; scene.add(showBack);
function rkPaint(id) {
  const [a, b] = RK_BG[id], cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const c = cv.getContext('2d'); c.scale(1, 2); const g = c.createRadialGradient(128, 104, 10, 128, 120, 190); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  const m = showBack.material; if (m.map) m.map.dispose(); m.map = new THREE.CanvasTexture(cv); m.map.colorSpace = THREE.SRGBColorSpace; m.needsUpdate = true;
}
rkPaint('iv1'); window.__rkPaint = rkPaint;
let showRk = null, showSh = null, rkView = 0; // 試看球拍：拿一支在鏡頭前面轉；rkView＝0 只看球拍、1 角色拿在手上（2027-01-02 使用者要求；記住上次選的）
function rkMode(v) {
  rkView = v && me.rig ? 1 : 0; rkPt.clear(); const P = skPrev; P.heroYaw ??= hero.yaw; if (rkView) hero.yaw = -0.4; // 一開始拍面正對鏡頭；結束時還原「球員」頁的角度
  showRk.visible = showSh.visible = showBack.visible = !rkView; if (me.rig) me.rig.root.visible = !!rkView;
  const H = frame.clientHeight || 800, [lo, tall, z] = rkView ? [0, 2.14, 4.2] : [1.78, 1.24, 5.9], K = rkView ? 1 : 2.2, h = tall * H / (H - 206), d = K * h / (2 * Math.tan(camera.fov * Math.PI / 360)), y = lo + h / 2 - 150 / H * h; // 上面 56、下面 150 像素留給名稱和按鈕，中間剛好放得下整個人／整支拍
  P.base = { K, h, d, y, z, rx: rkView ? 0.7 : 0.6, ry: rkView ? 1.05 : 0.75 }; P.v = { z: 1, px: 0, py: 0, pitch: 0, on: false }; if (!rkView) { P.t0 = simT; for (const g of [showRk, showSh.userData.in]) g.rotation.set(0, 0, -0.35); }
  { const q = h * (d + 1) / d * 1.03; showBack.scale.set(q * camera.aspect, q, 1); }
  prevCover.classList.toggle('lite', !rkView); prevCover.querySelectorAll('[data-rk]').forEach(b => { b.classList.toggle('on', +b.dataset.rk === rkView); b.setAttribute('aria-pressed', String(+b.dataset.rk === rkView)); });
}
const RK_C = 0.06; // 球拍中心往下移多少（公尺，放大前）
const rkHold = () => !!(skPrev && showRk && rkView && me.rig);
function rkStage() { // 拿在手上：畫之前把別人和球藏起來，畫完放回去
  const keep = [shuttleMesh, trail, groundMark, innerRing, outerRing, ...[cpu, mate, cpu2].map(a => (a.rig ? a.rig.root : a.mesh))].filter(Boolean).map(o => [o, o.visible]);
  for (const [o] of keep) o.visible = false; return () => { for (const [o, v] of keep) o.visible = v; };
}
function tryOn(it) { // 商店試看：場館＝換上看幾秒；落地特效＝球掉下來三次；球拍、塗裝、拍線＝拿到鏡頭前轉；球路＝打一球高遠
  preview('shop'); prevCover.querySelector('span').textContent = `${SH.KINDS.find(k => k[0] === it.kind)[1]}・${it.t}　點一下回商店`;
  if (['racket', 'paint', 'face'].includes(it.kind)) {
    const L = SH.look(shop, career), col = it.kind === 'racket' ? it.col : it.kind === 'paint' ? it.col || SH.equipped(shop, career, 'racket').col : L.col, face = it.kind === 'face' ? it.col : L.face;
    showRk = new THREE.Group(); const r = makeRacket(col, face); r.position.y = -0.4 + RK_C; r.traverse(o => { if (o.isLine && o.material.color.getHSL({}).l > 0.7) { o.material.color.multiplyScalar(0.42); o.material.opacity = 0.85; } }); showRk.add(r); /* 淺色拍線在米白底上會不見，只在這裡壓深一點 */ showRk.scale.setScalar(1.7); showRk.position.set(0, 2.4, 5.9); showRk.rotation.z = -0.35; scene.add(showRk);
    showSh = new THREE.Group(); const q = makeRacket(col, face), qi = new THREE.Group(); q.position.y = -0.4 + RK_C; q.traverse(o => { if (o.material) o.material = o.isLine ? new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.1, depthWrite: false }) : noOutline(new THREE.MeshBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.16, depthWrite: false, toneMapped: false })); }); // 影子：白色的拍框、拍線在米白底上也看得清楚
    qi.add(q); qi.scale.setScalar(1.7); qi.rotation.z = -0.35; showSh.userData.in = qi; showSh.add(qi); scene.add(showSh); // 壓扁在背板上，球拍怎麼轉影子都對
    if (me.rig) me.rig.setRacket(makeRacket(col, face));
  }
  prevCover.classList.toggle('rk', !!showRk); prevCover.querySelector('.rkbar').hidden = !showRk; if (showRk) prevCover.querySelector('span').textContent = `${SH.KINDS.find(k => k[0] === it.kind)[1]}・${it.t}`;
  Object.assign(skPrev, { it, cam: it.kind === 'land' ? { pos: [0, 2.6, 2.6], at: [0, 0.7, -3.2] } : it.kind === 'trail' ? { pos: [2.6, 3.4, 9.6], at: [0, 2.2, 0] } : null, speed: 1, n: 0 });
  if (it.kind === 'trail') { skPrev.A = { x: 0.4, y: 2.6, z: 4 }; skPrev.out = planShot({ ...skPrev.A }, -0.6, -5.6, SHOTS.clear, 0.8).sim; skPrev.speed = 0.8; trailHist.length = 0; }
  me.pos = { x: 0.4, z: 4.2 }; shuttle.p = { x: 0, y: 2.4, z: -3.2 }; if (it.kind === 'bg') applyTheme(it.theme);
  if (showRk) rkMode(rkPick);
}
function heroBig() { // 「球員」頁：放大看自己的角色（跟試看用同一個畫面，沒有切換鈕）
  preview('shop'); showRk = new THREE.Group(); showSh = new THREE.Group(); showSh.userData.in = new THREE.Group(); scene.add(showRk, showSh);
  prevCover.classList.add('rk', 'solo'); prevCover.querySelector('.rkbar').hidden = false; prevCover.querySelector('.rkback').textContent = '回球員頁'; prevCover.querySelector('span').textContent = $('#heroname').textContent;
  Object.assign(skPrev, { it: { kind: 'hero' }, speed: 1, n: 0 }); rkMode(1);
}

function prevStep() { // 在 fixed() 裡跑：球照排好的路線飛
  const P = skPrev; moveActors();
  if (P.k === 'shop') {
    if (showRk) { if (!P.v.on && !rkView) showSh.userData.in.rotation.y = showRk.rotation.y = Math.sin((simT - P.t0) * 1.6) * 1.0; return; }
    if (P.it.kind === 'trail') { const T = P.out.pts.length * DT + 0.5, t = (simT - P.t0) % T, n = Math.round(t / DT), a = P.out.pts[Math.min(n, P.out.pts.length - 1)], b = P.out.pts[Math.min(n + 1, P.out.pts.length - 1)]; if (t < DT * 1.5) { trailHist.length = 0; me.swingT = simT; me.swingKind = 'over'; me.contactP = { ...P.A }; } trail.material.color.set(P.it.col); shuttle.p = { x: a.x, y: Math.max(0.02, a.y), z: a.z }; shuttle.v = { x: (b.x - a.x) / DT, y: (b.y - a.y) / DT || -1, z: (b.z - a.z) / DT }; return; }
    if (P.it.kind !== 'land') return;
    const t = simT - P.t0 - 0.4, n = Math.floor(t / 1.35), u = t - n * 1.35, x = [0, -1.1, 1.1][n % 3] || 0, z = -3.2 - 0.5 * (n % 2);
    shuttle.v = { x: 0, y: -3, z: 0 }; shuttle.p = { x, y: t < 0 ? 2.4 : Math.max(0.02, 2.4 - 8 * u * u), z };
    if (t >= 0 && n < 3 && P.n === n && u > 0.54) { P.n = n + 1; landFx(P.it.eff, x, z); }
    return;
  }
  if (P.k === 'spd' || P.k === 'sta') { if (!P.hit && simT > P.t0 + 0.4) { P.hit = true; showName(P.k); cpu.st = P.k === 'sta' ? { panic: 1 } : { rattle: 1 }; if (P.k === 'sta') { fxPlay('sta', 2); me.st = { iron: 3 }; } } return; }
  if (simT < P.tc) { const u = (simT - P.t0) / (P.tc - P.t0); shuttle.p = { x: P.A.x + (P.C.x - P.A.x) * u, y: P.A.y + (P.C.y - P.A.y) * u + Math.sin(Math.PI * u) * 2.2, z: P.A.z + (P.C.z - P.A.z) * u }; return; }
  if (!P.hit) {
    P.hit = true; shuttle.p = { ...P.C }; showName(P.k);
    P.out = P.k === 'rea' ? planShot({ ...P.C }, 0.9, 3.5, SHOTS.smash, 0.8).sim : planShot({ ...P.C }, P.k === 'tec' ? -1.2 : -0.9, P.k === 'tec' ? -0.8 : -3.9, P.k === 'tec' ? SHOTS.slowdrop : SHOTS.jumpsmash, 0.9).sim;
    trailHist.length = 0; flashFx(P.C, 0xffffff, 0.6); shake = Math.max(shake, P.k === 'pow' ? 0.35 : 0.1);
    cpu.st = { pow: { numb: 3 }, tec: { confuse: 1 }, jmp: { press: 1 } }[P.k] || {};
    if (P.k === 'rea') { P.mark = P.out.land; P.speed = 0.18; fxPlay('rea', 2); } else fxPlay(P.k, 2, P.k === 'jmp' ? { x: me.pos.x, y: 0, z: me.pos.z } : P.C);
  }
  const n = Math.round((simT - P.tc) / DT), pts = P.out.pts;
  if (n < pts.length) { const a = pts[n], b = pts[Math.min(n + 1, pts.length - 1)]; shuttle.p = { x: a.x, y: Math.max(0.02, a.y), z: a.z }; shuttle.v = { x: (b.x - a.x) / DT, y: (b.y - a.y) / DT, z: (b.z - a.z) / DT }; }
  else if (!P.landed) { P.landed = true; if (P.k === 'pow') waveFx(P.out.land.x, P.out.land.z); }
}
function prevTick(dt) { const P = skPrev; P.t += dt; if (P.k === 'spd' && me.fw && simT < me.fw.end) galeT = 0.2; if (!showRk && P.t > (P.k === 'shop' ? 5 : P.k === 'rea' ? 4.2 : 4)) prevEnd(); }
function prevEnd() {
  if (!skPrev) return;
  if (skPrev.heroYaw !== undefined) hero.yaw = skPrev.heroYaw;
  skPrev = null; if (showRk) { scene.remove(showRk, showSh); showRk = showSh = null; showBack.visible = false; rkPt.clear(); prevCover.querySelector('.rkreset').hidden = true; prevCover.querySelector('.rkback').textContent = '回商店'; prevCover.classList.remove('rk', 'solo'); prevCover.querySelector('.rkbar').hidden = true; if (me.rig) { me.rig.root.visible = true; me.rig.setRacket(rackOf(me)); } } prevCover.querySelector('span').textContent = '點一下結束'; applyBg(); prevCover.classList.add('hidden'); frame.classList.remove('prev'); me.jumpHang = 0; me.jumpH = 0; for (const a of actors) a.st = {}; galeT = tailT = sparkT = 0; eyeEl.classList.remove('show');
  for (const a of actors) a.swingT = -9;
  restart(); homeEl.classList.remove('hidden'); skUI(true);
}
// 「球員」分頁
var skEdit = null, skOpen = ''; // skOpen：展開看詳細的那一個
function buildSk() {
  const P = grow.pts, sel = skEdit || SK.clean(grow.sk, P), any = SK.IDS.some(k => SK.awake(P, k));
  $('#skbox').innerHTML = SK.IDS.map(k => {
    const S = SK.SKILLS[k], v = P[k] || 0, lv = SK.level(P, k), on = sel.includes(k), nm = GR.ABIL.find(a => a.k === k).t;
    const right = skEdit ? (lv === 2 ? `<button class="btn sub" data-sk="${k}" ${!on && sel.length >= SK.SLOTS ? 'disabled' : ''}>${on ? '取消' : '帶上'}</button>` : `<span class="tag">${v} / 20</span>`) : `<span class="tag ${on ? 'on' : ''}">${on ? '帶上場' : lv === 2 ? '已覺醒' : lv === 1 ? `小特效・${v} / 20` : `${v} / 20`}</span><button class="btn sub" data-try="${k}">試看</button>`;
    return `<div class="sk ${lv === 2 ? '' : 'off'} ${skOpen === k ? 'open' : ''}" data-sko="${k}"><i style="background:${S.col}"></i><div class="grow"><b>${S.t}<small>${nm}・氣 ${S.cost}</small></b><small class="up">自己：${S.up}</small><small class="dn">對手：${S.dn}</small><small>${S.d}</small></div>${right}</div>`;
  }).join('') + (() => { const ck = SK.comboKey(sel), C = ck && SK.COMBOS[ck], [c1, c2] = ck ? ck.split('+') : []; return `<div class="cbox">${C ? `<b><span style="color:${SK.SKILLS[c1].col}">${C.t[0]}</span><span style="color:${SK.SKILLS[c2].col}">${C.t[1]}</span>　聯合技</b><small>${SK.SKILLS[c1].t}＋${SK.SKILLS[c2].t}・氣 100・${C.when}</small><small>${C.d}</small>` : '<b>聯合技</b><small>帶上兩個絕招就有那一組的聯合技，氣要滿 100</small>'}<details><summary>15 組一覽</summary>${Object.entries(SK.COMBOS).map(([k, c]) => { const [x, y] = k.split('+'); return `<div class="crow"><b>${c.t}</b><span>${SK.SKILLS[x].t}＋${SK.SKILLS[y].t}・${c.when}</span><small>${c.d}</small></div>`; }).join('')}</details></div>`; })() + `<p class="dim">能力點到 15 有小特效，點滿 20 覺醒；裝備的加成不算。覺醒的選 2 個帶上場，氣從打球累積。</p>` + (skEdit ? '<div class="btnrow2"><button class="btn sub" data-sks="cancel">取消</button><button class="btn main" data-sks="save">儲存</button></div>' : any ? '<button class="btn sub" data-sks="edit" style="width:100%">編輯</button>' : '');
}
$('#skbox').addEventListener('click', e => {
  const b = e.target.closest('button'), o = e.target.closest('[data-sko]'); if (!b && o) { skOpen = skOpen === o.dataset.sko ? '' : o.dataset.sko; buildSk(); return; } if (!b || b.disabled) return;
  if (b.dataset.try) { preview(b.dataset.try); return; }
  if (b.dataset.sks === 'edit') skEdit = SK.clean(grow.sk, grow.pts);
  else if (b.dataset.sks === 'cancel') skEdit = null;
  else if (b.dataset.sks === 'save') { grow.sk = SK.clean(skEdit, grow.pts); skEdit = null; saveGrow(true); }
  else if (b.dataset.sk) { const k = b.dataset.sk; skEdit = skEdit.includes(k) ? skEdit.filter(x => x !== k) : [...skEdit, k].slice(0, SK.SLOTS); }
  buildSk();
});
function skNotice(old) { // 點數存檔時：到 15、20 的提示；覺醒了而且還有空位就自動帶上
  for (const k of SK.IDS) {
    const a = SK.level(old, k), b = SK.level(grow.pts, k), S = SK.SKILLS[k]; if (b <= a) continue;
    toastQ.push(`${MEDAL(b === 2 ? 2 : 1)}<div><small>${b === 2 ? '絕招覺醒' : '小特效'}</small><b>${S.t}</b></div>`);
    if (b === 2 && grow.sk.length < SK.SLOTS && !grow.sk.includes(k)) grow.sk.push(k);
  }
  toastNext();
  if (SK.IDS.some(k => SK.awake(grow.pts, k))) achUnlock('awake');
}
window.__skill = { comboOf, fireCombo, SK, fire: k => fire(me, k), get s() { return mSk; }, get c() { return cSk; }, st, boss: l => { bossSk = l; }, fxOf, fxPlay, fxLv, preview, skStamina: () => skStamina(me), skOn, skUI, fxTick, emitN: () => fxDots.list.filter(p => p.l > 0).length + fxFeathers.list.filter(p => p.l > 0).length }; // 測試用

// ---------------- 商店（企劃 §13.7，商品和規則在 shop.js） ----------------
try { const s = JSON.parse(localStorage.getItem('bm-shop') || '{}'); shop.own = s.own || {}; shop.eq = s.eq || {}; } catch (e) {}
const saveShopLocal = () => { if (SBX) return; try { localStorage.setItem('bm-shop', JSON.stringify(shop)); } catch (e) {} };
const saveShop = () => { saveShopLocal(); acctTouch('shop'); };
if (settings.racket === 1 && !shop.eq.racket) { shop.eq.racket = 'cap'; saveShopLocal(); } // 舊設定「隊長的球拍」搬到裝備
const COIN = '<svg class="coin" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8.5"/><path d="M10 5.2v9.6M7 7.4c2-1.2 4-1.2 6 0M7 12.6c2 1.2 4 1.2 6 0"/></svg>';
const earnedCoins = () => SH.earned({
  matchXp: GR.total(grow), achXp: AC.xpOf(ach.got), stars: CR.ALL.reduce((s, m) => s + CR.stars(career, m.id), 0),
  tour: tour.hist.reduce((s, h) => s + SH.tourCoin((GR.TOUR_BASE[h.n] || {})[h.place] || 0, GR.lvK(TN.topLv(h.diff))), 0),
}) + DY.totals(daily.days).coin; // 每日練習的遊戲幣
const coins = () => (SBX ? 999999 : Math.max(0, earnedCoins() - SH.spent(shop.own)));
let shopKind = 'racket', shopSel = null, shopAsk = null;
const canTry = it => ['racket', 'paint', 'face', 'trail', 'bg'].includes(it.kind) || !!it.eff;
function gearDiff(it) { // 換上後整套裝備的效果怎麼變（只列有變的）；跟「真的穿著的」比（試穿的不算）
  const T = { ...SH.TRIAL }; for (const k in T) delete SH.TRIAL[k]; try { return gearDiff0(it); } finally { Object.assign(SH.TRIAL, T); } }
function gearDiff0(it) {
  if (!['racket', 'string', 'shoes'].includes(it.kind) || SH.equipped(shop, career, it.kind) === it) return '';
  const own = { ...shop.own, [it.id]: 1 }, car = it.need ? { ...career, [it.need]: { w: 1 } } : career, S2 = { own, eq: { ...shop.eq, [it.kind]: it.id } };
  const rows = ['pow', 'tec', 'rea', 'spd', 'sta', 'jmp'].map(k => [k, SH.gear(shop, career, k, grow.pts.pow), SH.gear(S2, car, k, grow.pts.pow)]).filter(([, a, b]) => Math.abs(a - b) > 0.005);
  if (!rows.length) return '';
  const one = (k, g) => (Math.abs(g) < 0.005 ? '標準' : SH.fxList({ [k]: Math.round(g * 100) / 100 })[0].t.replace(/^(力量|技巧|速度|體力|彈跳) |^反應/, ''));
  const nm = { pow: '力量', tec: '技巧', rea: '反應', spd: '速度', sta: '體力', jmp: '彈跳' };
  return `<div class="cmp"><small>換上後（整套裝備）</small>${rows.map(([k, a, b]) => `<div><span>${nm[k]}</span><span>${one(k, a)}</span><b class="${b > a ? 'up' : 'dn'}">→ ${one(k, b)}</b></div>`).join('')}</div>`;
}
let shopEarn = false; // 「怎麼賺？」有沒有打開
const lockT = it => (CR.NEED_T[it.need] || ['打贏隊長', '打贏隊長']);
function buildShop() { // 三欄小卡；點一件，下面固定一張說明卡（價格、效果、試看、購買都在那裡）
  const eq = SH.equipped(shop, career, shopKind), c = coins(), lk = { ...SH.look(shop, career), base: SH.equipped(shop, career, 'racket').col }, G = SH.GROUPS.find(g => g.kinds.includes(shopKind));
  const own = it => SH.owns(shop.own, career, it), open = it => SH.beat(career, it), L = SH.ITEMS.filter(i => i.kind === shopKind);
  const price = it => `<span class="pr ${c < it.price ? 'no' : ''}">${COIN}${it.price.toLocaleString()}</span>`;
  const card = it => `<button class="si ${shopSel === it.id ? 'sel' : ''} ${it === eq ? 'use' : ''} ${own(it) || open(it) ? '' : 'lock'}" data-id="${it.id}" aria-pressed="${shopSel === it.id}">${SH.thumb(it, lk)}<b>${it.t}</b>${it === eq ? '<span class="tag on">使用中</span>' : own(it) ? '<span class="tag">已擁有</span>' : !open(it) ? `<span class="tag">${lockT(it)[1]}</span>` : price(it)}</button>`;
  const secs = [['你有的', L.filter(own)], ['可以買', L.filter(i => !own(i) && open(i))], ['打生涯就能拿到或開放', L.filter(i => !own(i) && !open(i))]].filter(x => x[1].length);
  const fxOf = f => f.map(x => `<i class="${x.good ? 'up' : 'dn'}">${x.t}</i>`).join('');
  const panel = it => {
    const fx = fxOf(SH.fxList(it.kind === 'string' ? SH.stringFx(it, grow.pts.pow) : it.fx)), ask = shopAsk === it.id, short = it.price - c;
    const state = it === eq ? '<span class="tag on">使用中</span>' : own(it) ? '<span class="tag">已擁有</span>' : it.gift ? '<span class="tag">非賣品</span>' : price(it);
    const btn = it === eq ? '' : own(it) ? '<button class="btn main" data-s="use">換上</button>' : !open(it) ? `<button class="btn main" disabled>${lockT(it)[0]}才${it.gift ? '拿到' : '能買'}</button>` : short > 0 ? `<button class="btn main" disabled>還差 ${short.toLocaleString()} 遊戲幣</button>` : `<button class="btn main" data-s="buy">${ask ? '確定買？再按一次' : '買下並換上'}</button>`;
    const tr = canTry(it) ? '<button class="btn sub" data-s="try">試看</button>' : G.id === 'wear' && it !== eq ? '<button class="btn sub" data-s="fit">去試穿</button>' : '';
    return `<div class="spanel" data-id="${it.id}"><div class="sphd">${SH.thumb(it, lk)}<div class="grow"><b>${it.t}</b><small>${it.d}</small></div>${state}<button class="spx" data-s="close" aria-label="關閉"><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${gearDiff(it) || (fx ? `<div class="fx">${fx}</div>` : '')}${ask ? `<p class="dim spask">現在有 ${c.toLocaleString()}，買完剩 ${(c - it.price).toLocaleString()}</p>` : ''}${tr || btn ? `<div class="spbt">${tr}${btn}</div>` : ''}</div>`;
  };
  const sum = {}; for (const k of ['pow', 'tec', 'rea', 'spd', 'sta', 'jmp']) sum[k] = Math.round(SH.gear(shop, career, k, grow.pts.pow) * 100) / 100;
  const sel = shopSel && SH.BY[shopSel];
  $('#shopbody').innerHTML = `<div class="wallet">${COIN}<b>${SBX ? '無限（試用模式）' : c.toLocaleString()}</b><button class="earn" data-earn aria-expanded="${shopEarn}">怎麼賺？</button></div>${shopEarn ? '<p class="earnp">打比賽、生涯的星星、成就、錦標賽名次、每日練習都會給遊戲幣，以前打的也算。</p>' : ''}
    <div class="shg">${SH.GROUPS.map(g => `<button data-grp="${g.id}" class="${g === G ? 'on' : ''}">${g.t}<small>${g.d}</small></button>`).join('')}</div>
    <div class="shk2" style="--n:${G.kinds.length}">${G.kinds.map((k, i) => `<button data-kind="${k}" class="${k === shopKind ? 'on' : ''}">${G.n[i]}</button>`).join('')}</div>
    ${secs.map(([t, a]) => `<div class="glabel">${t}</div><div class="sgrid">${a.map(card).join('')}</div>`).join('')}
    ${G.id === 'gear' ? `<div class="glabel">現在整套裝備的效果</div><div class="growbox"><div class="fx">${fxOf(SH.fxList(sum)) || '<span class="dim">沒有偏向</span>'}</div><p class="dim" style="margin:8px 0 0">用在錦標賽和生涯；快速比賽要打開「使用能力值」。</p></div>` : ''}${sel ? panel(sel) : ''}`;
}
function shopShow() { const T = $('#shop-tab'), P = T.querySelector('.spanel'), C = T.querySelector('.si.sel'); if (P && C) { const d = C.getBoundingClientRect().bottom + 8 - P.getBoundingClientRect().top; if (d > 0) T.scrollTop += d; } } // 說明卡不要蓋住剛點的那一件
$('#shop-tab').addEventListener('click', e => {
  const k = e.target.closest('[data-kind]'), b = e.target.closest('[data-s]'), r = e.target.closest('[data-id]'), gp = e.target.closest('[data-grp]');
  if (e.target.closest('[data-earn]')) { shopEarn = !shopEarn; buildShop(); return; }
  if (gp || k) { shopKind = k ? k.dataset.kind : SH.GROUPS.find(g => g.id === gp.dataset.grp).kinds[0]; shopSel = shopAsk = null; buildShop(); return; }
  if (!r) return;
  const it = SH.BY[r.dataset.id], act = b && b.dataset.s;
  if (r.classList.contains('si')) { // 點小卡＝看說明，再點一次收起來
    shopSel = shopSel === it.id ? null : it.id; shopAsk = null; buildShop();
    shopShow();
    return;
  }
  if (!act) return;
  if (act === 'close') { shopSel = shopAsk = null; buildShop(); return; }
  if (act === 'try') { tryOn(it); return; }
  if (act === 'fit') { goTab('mine', 'char'); hero.kind = it.kind; buildHero(); return; }
  if (act === 'buy') {
    if (shopAsk !== it.id) { shopAsk = it.id; buildShop(); shopShow(); return; }
    shopAsk = null;
    if (SH.owns(shop.own, career, it) || !SH.beat(career, it) || coins() < it.price) { buildShop(); return; }
    shop.own[it.id] = Date.now(); popup('買到了', it.t, '#2f8fe8');
  }
  shop.eq[it.kind] = it.id; saveShop(); buildShop(); heroApply(it.kind);
});
window.__shop = { landFx, applyTheme, tryOn, SH, data: shop, coins, earnedCoins, build: () => buildShop() }; // 測試用

// ---------------- 我的角色（「球員」分頁最上面，2026-12-22 使用者要求） ----------------
// 不另外開 3D 畫面：主選單蓋住比賽畫面時，鏡頭改拍自己的角色，再把畫好的圖貼到卡片裡（場館、球拍都是真的裝備中的）
var hero = { page: 'char', yaw: -0.4, kind: null, busy: 0, ask: null }; // kind＝正在換哪一種（null＝只看；'me'＝角色）
const HERO_TABS = [['wear', '穿搭', ['outfit', 'dye', 'hat', 'wrist', 'eye', 'neck']], ['gear', '裝備', ['racket', 'string', 'shoes']], ['look', '球拍與場地', ['paint', 'face', 'trail', 'land', 'bg']]];
const heroApply = k => { if (['racket', 'paint', 'face'].includes(k)) loadMe(); if (k === 'bg') applyBg(); if (k === 'dye') dyeRig(me); if (ACC_KINDS.includes(k)) accRig(me); }; // 換了某一種之後，角色和場館跟著變
function heroUntry() { hero.ask = null; for (const k of Object.keys(SH.TRIAL)) { delete SH.TRIAL[k]; heroApply(k); } } // 試穿的換回原本的（沒買就不留）
const outfitsOf = c => OUTFITS[c] || [[c, '原本的衣服']]; // [模型編號, 名字]
const OUTFIT_TH = v => { // 衣服的小圖：形狀＋顏色
  const tee = (c, sl) => `<path d="M14 6l-9 6 4 7 4-2v17h14V17l4 2 4-7-9-6c-1 3-3.5 4.5-6 4.5S15 9 14 6z" fill="${c}" stroke="#4b5a6b" stroke-width="1.4" stroke-linejoin="round"/>${sl || ''}`;
  const long = (c, ex) => `<path d="M14 6l-8 4-3 20 5 1 3-15v18h18V16l3 15 5-1-3-20-8-4c-1 3-3.5 4.5-6 4.5S15 9 14 6z" fill="${c}" stroke="#4b5a6b" stroke-width="1.4" stroke-linejoin="round"/>${ex || ''}`;
  const T = { 5: tee('#2f8fe8'), 73: tee('#8fa1b8'), 50: long('#8a919c', '<path d="M15 5h10v4H15z" fill="#8a919c" stroke="#4b5a6b" stroke-width="1.2"/><path d="M20 12v20M16 14c2 3-2 6 0 9M24 14c-2 3 2 6 0 9" stroke="#b7bec8" stroke-width="1.3" fill="none"/>'), 51: long('#b4bcc8', '<path d="M20 9v25" stroke="#1b2a55" stroke-width="2"/><path d="M5 14l2 12M35 14l-2 12" stroke="#1b2a55" stroke-width="1.4"/>'), 52: long('#e4e1ec', '<path d="M13 7c2-4 12-4 14 0l-3 3c-2-2-6-2-8 0z" fill="#56657f" stroke="#4b5a6b" stroke-width="1.2"/><path d="M18 11v7M22 11v7" stroke="#fff" stroke-width="1.3"/><path d="M14 24h12v6H14z" fill="#5d6d88"/>'), 53: tee('#e4e1ec', '<path d="M18 11v7M22 11v7" stroke="#fff" stroke-width="1.3"/><path d="M14 24h12v6H14z" fill="#5d6d88"/>') };
  if (KIT.isKit(v)) { const [b, c, d] = KIT.palOf(KIT.kitPerson(v), SH.equipped(shop, career, 'dye').col, KIT.kitKind(v)).map(h => '#' + h.toString(16).padStart(6, '0')), f = GENDER[KIT.kitPerson(v)] === 'f', W = '#f6f6f6', sk = 'stroke="#4b5a6b" stroke-width="1.3" stroke-linejoin="round"';
    const top = (col, ex = '') => `<path d="M15 4l-9 5 3 6 4-2v11h14V13l4 2 3-6-9-5c-1 2-3 3-5 3s-4-1-5-3z" fill="${col}" ${sk}/>${ex}`, sleeve = (col, ex = '') => `<path d="M15 4l-8 4-3 15 4 1 4-11v11h16V13l4 11 4-1-3-15-8-4c-1 2-3 3-5 3s-4-1-5-3z" fill="${col}" ${sk}/>${ex}`;
    const shorts = col => `<path d="M12.5 24h15l1.5 11h-7.5L20 29l-1.5 6H11z" fill="${col}" ${sk}/>`, skirt = col => `<path d="M13 24h14l4 11H9z" fill="${col}" ${sk}/><path d="M17 25l-2 9M23 25l2 9" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`, pants = col => `<path d="M12.5 24h15l1 14h-6L20 29l-2.5 9h-6z" fill="${col}" ${sk}/>`;
    const X = { 1: top(W, `<path d="M13 13l14 6v4L13 17z" fill="${b}"/>`) + (f ? skirt(c) : shorts(c)), 2: top(b, `<path d="M13 24l3-4 4 4 4-4 3 4z" fill="${c}"/>`) + shorts(c), 3: sleeve(W, `<path d="M15 4l-3 2v7l8 4 8-4V6l-3-2c-1 2-3 3-5 3s-4-1-5-3z" fill="${b}"/><path d="M20 7v17" stroke="${c}" stroke-width="1.5"/>`) + pants(c), 4: sleeve(b, `<path d="M14 5c2-3 10-3 12 0l-3 4c-2-1-4-1-6 0z" fill="${c}"/><path d="M16 18h8v4h-8z" fill="#fff" fill-opacity=".45"/>`) + shorts(c), 5: `<path d="M15 4l-2 1c1 4 0 6-1 8v11h16V13c-1-2-2-4-1-8l-2-1c-1 3-3 4-5 4s-4-1-5-4z" fill="${b}" ${sk}/>` + (f ? skirt(b) : shorts(b)) };
    return `<svg class="th" viewBox="0 0 40 40">${X[KIT.kitKind(v)]}</svg>`; }
  T[7] = T[50]; T[70] = T[51]; T[71] = T[52]; T[72] = T[53];
  return `<svg class="th" viewBox="0 0 40 40">${T[v] || '<path d="M13 5l-8 7 4 6 4-3v20h14V15l4 3 4-6-8-7-7 9z" fill="#8b8f99" stroke="#4b5a6b" stroke-width="1.4" stroke-linejoin="round"/><path d="M13 23h14" stroke="#2a2d34" stroke-width="3"/>'}</svg>`; };
const heroCv = $('#herocv'), heroCtx = heroCv.getContext('2d'), kindName = k => SH.KINDS.find(x => x[0] === k)[1];
const heroOn = () => hero.page === 'char' && !skPrev && !homeEl.classList.contains('hidden') && !homeEl.querySelector('[data-tab="mine"].tab').hidden && !!me.rig;
const meBtns = () => [...document.querySelector('.seg[data-k="me"]').querySelectorAll('button')];
const meChar = () => personOf(meId()); // 現在是哪個人（同一個人的不同衣服算同一個）
const urlOfChar = v => charURL(outfitModel(v));
// 「球員」分頁的站姿（2027-01-01 使用者：姿勢怪怪的）：以前直接用比賽停在那一刻的動作（發球預備、揮到一半、撲球），現在換成一個什麼都沒在做的替身，自然站著、拍子垂在身側
const showLook = a => { const q = -Math.atan2(Math.sin(hero.yaw), Math.cos(hero.yaw)), f = Math.abs(q) < 1.9 ? clamp(q, -0.8, 0.8) : 0, t = (a.side > 0 ? Math.PI : 0) + f; return { x: Math.sin(t) * 2.5, y: 1.45, z: a.side * 4.2 + Math.cos(t) * 2.5 }; }; // 看鏡頭（以前是看球，球停在旁邊就撇頭）；轉到背面就看前面
const showActor = a => ({ side: a.side, pos: { x: 0, z: a.side * 4.2 }, vel: { x: 0, z: 0 }, base: { x: 0, z: a.side * 4.2 }, swingT: -9, jumpT: -9, splitT: -9, jumpH: 0, charge: 0, plan: null, fw: null, walk: null, react: null, dive: null, wide: null, swingKind: 'over', anim: { look: showLook(a), stance: 'show', footSet: 'rest', bodyYaw: 0, speed: 0, antic: 0, alert: 0, relax: 0, tired: 0, mode: 'base', gait: 'idle', split: 99, tPlan: null, planKind: null } });
function heroStage() { // render() 裡、畫之前：只留自己，站在中場面向鏡頭
  const keep = [[shuttleMesh, shuttleMesh.visible], [trail, trail.visible], [groundMark, groundMark.visible], [innerRing, innerRing.visible], [outerRing, outerRing.visible]];
  for (const a of [cpu, mate, cpu2]) { const o = a.rig ? a.rig.root : a.mesh; if (o) keep.push([o, o.visible]); }
  for (const [o] of keep) o.visible = false;
  const r = heroCv.getBoundingClientRect(), S = renderer.domElement, dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (w && h && (heroCv.width !== w || heroCv.height !== h)) { heroCv.width = w; heroCv.height = h; }
  const sw = Math.min(S.width, S.height * r.width / r.height), sh = sw * r.height / r.width; // 從比賽畫面中間裁一塊跟卡片一樣比例的
  const Z = window.__heroZoom, d = (Z ? Z.h : 2.2) / (2 * Math.tan(camera.fov * Math.PI / 360) * (sh / S.height)); // 裁下來的那塊剛好 2.2 公尺高（__heroZoom＝測試用拉近）
  camera.up.set(0, 1, 0); camera.position.set(0, Z ? Z.y : 1.2, 4.2 + d); camera.lookAt(0, Z ? Z.y : 0.88, 4.2);
  return () => { heroCtx.drawImage(S, (S.width - sw) / 2, (S.height - sh) / 2, sw, sh, 0, 0, heroCv.width, heroCv.height); for (const [o, v] of keep) o.visible = v; };
}
// ---------------- 頒獎台（生涯 6-8 打贏曜，2027-01-02）----------------
// 第一名是你，第二名是對手（曜），第三名是準決賽的琉璃（你自己用琉璃就是珊瑚）；離開這一場（回地圖、再打、回主選單）就收起來
var cer = null, cerG = null; // cer＝進行中 { t0, L: [[球員, 名次]] }；cerG＝做好的台子（只做一次）
const CER_Z = 3.4, CER_P = { 1: [0, 0.6, 3], 2: [-0.92, 0.38, 0], 3: [0.92, 0.24, 1] }; // 名次 → [左右, 台子多高, 站姿]
function cerBuild() {
  const g = new THREE.Group(), no = m => { m.userData.outlineParameters = { visible: false }; return m; }, gold = no(new THREE.MeshStandardMaterial({ color: 0xe8b64a, metalness: 0.75, roughness: 0.28, emissive: 0x6a4410, emissiveIntensity: 0.55 })), side = no(new THREE.MeshLambertMaterial({ color: 0xf3efe6 }));
  for (const k in CER_P) { const [x, h] = CER_P[k], cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * h / 0.9); const c = cv.getContext('2d'), gr = c.createLinearGradient(0, 0, 0, cv.height); gr.addColorStop(0, '#24407a'); gr.addColorStop(1, '#101c40'); c.fillStyle = gr; c.fillRect(0, 0, 256, cv.height); c.fillStyle = ['', '#ffd76a', '#dfe6ee', '#e0a070'][k]; c.fillRect(0, 0, 256, 8); c.font = `900 ${Math.min(110, cv.height * 0.72)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k, 128, cv.height / 2 + 7);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, h, 0.9), [side, side, side, side, no(new THREE.MeshLambertMaterial({ map: t })), side]); b.position.set(x, h / 2, 0); b.castShadow = b.receiveShadow = true; g.add(b); }
  const P = [[0, 0], [0.085, 0], [0.085, 0.03], [0.03, 0.05], [0.018, 0.1], [0.03, 0.13], [0.085, 0.19], [0.1, 0.27], [0.105, 0.31], [0.09, 0.31], [0, 0.2]].map(q => new THREE.Vector2(...q)), cup = new THREE.Mesh(new THREE.LatheGeometry(P, 24), gold); gold.side = THREE.DoubleSide; cup.position.set(0.31, 0.6, 0.27); cup.castShadow = true; g.add(cup); // 獎盃
  for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.01, 8, 16), gold); q.position.set(0.31 + s * 0.115, 0.84, 0.27); g.add(q); }
  const n = 320, A = [], K = [], C = [], cs = [0xffd76a, 0xffffff, 0x5a8ae8, 0xffb13d, 0xf2a0b8].map(x => new THREE.Color(x)); for (let i = 0; i < n; i++) { A.push(rand(-4.5, 4.5), Math.random() * 7, rand(-5, 3.2)); K.push(Math.random(), Math.random()); const c = cs[i % cs.length]; C.push(c.r, c.g, c.b); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(A, 3)); q.setAttribute('k', new THREE.Float32BufferAttribute(K, 2)); q.setAttribute('c', new THREE.Float32BufferAttribute(C, 3)); // 彩帶紙片（在顯示卡上飄）
  const pm = no(new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uH: { value: 800 } }, transparent: true, depthWrite: false, vertexShader: `attribute vec2 k; attribute vec3 c; uniform float uT, uH; varying vec3 vC; varying float vA, vS; void main() { vec3 p = position; p.y = mod(p.y + 7.0 - uT * (0.7 + 0.6 * k.x), 7.0); p.x += sin(uT * (0.8 + k.y) + k.x * 6.3) * 0.35; vC = c; vA = uT * (1.5 + 3.0 * k.y) + k.x * 6.3; vS = 0.25 + 0.75 * abs(sin(uT * (2.0 + 3.0 * k.x) + k.y * 6.3)); vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = 0.075 * uH / max(0.5, -v.z); }`,
    fragmentShader: `varying vec3 vC; varying float vA, vS; void main() { vec2 d = gl_PointCoord - 0.5; float a = cos(vA), b = sin(vA); d = vec2(a * d.x - b * d.y, (b * d.x + a * d.y) / vS); if (abs(d.x) > 0.22 || abs(d.y) > 0.38) discard; gl_FragColor = vec4(vC * (0.75 + 0.25 * vS), 1.0); }` })), pts = new THREE.Points(q, pm); pts.frustumCulled = false; g.add(pts); g.userData.pm = pm;
  g.position.set(0, 0, CER_Z); return g;
}
function ceremony(done) {
  if (!me.rig || !cpu.rig || !homeEl.classList.contains('hidden')) { done(); return; }
  if (!cerG) cerG = cerBuild(); if (!cerG.parent) scene.add(cerG); cerG.visible = true;
  const C = cer = { t0: performance.now(), L: [[me, 1], [cpu, 2]] }; frame.classList.add('cer'); applause(1); roar(1);
  const ru = meChar() !== 10; cpu2.npcLook = ru ? null : castLook(CR.castOf({ name: '珊瑚', oppG: 'f' }, 0)); cpu2.cid = ru ? 10 : 4; cpu2.mid = cpu2.cid;
  putRig(cpu2, charURL(cpu2.cid)).then(() => { if (cer === C && cpu2.rig) C.L.push([cpu2, 3]); }).catch(() => {}); // 第三名載好才站上去
  const mine = { 4: '凜', 6: '颯', 8: '玄', 9: '玲司', 10: '琉璃' }[meChar()];
  sayLines(CR.CEREMONY.filter(([w]) => w !== mine || w === '凜'), done);
}
const cerReset = (a, on) => { const r = a.rig; if (r && r.showOn !== on) Object.assign(r, { showOn: on, feet: null, pvT: null, pelv: 0, yaw: 0, wd: 0, tkw: 0, rw: 0, jw: 0, sw0: null, lastPose: null, wkOn: false, wkX: null }); };
function cerPlace() { // render() 一開始：三個人站到台上
  for (const [a, k] of cer.L) { const [x, h, pose] = CER_P[k]; if (!a.rig) continue; a.rig.stage = { x, y: h, z: CER_Z, yaw: (a.side > 0 ? Math.PI : 0) - x * 0.22, pose }; cerReset(a, true); }
}
function cerView(rdt) { // 畫之前：鏡頭慢慢推近，球和提示圈藏起來
  const T = (performance.now() - cer.t0) / 1000, u = 1 - Math.pow(1 - clamp(T / 5, 0, 1), 3), D = camera.aspect < 0.8 ? 5.7 : 4.4;
  for (const [a] of cer.L) { if (a.rig) a.rig.root.visible = true; if (!actors.includes(a) && a.rig) a.rig.update(showActor(a), simT, rdt, 0); }
  camera.up.set(0, 1, 0); camera.position.set((1 - u) * 1.6 + Math.sin(T * 0.25) * 0.18, 1.55 + (1 - u) * 0.9, CER_Z + D + (1 - u) * 2); camera.lookAt(0, 1.02, CER_Z);
  const pm = cerG.userData.pm; pm.uniforms.uT.value = T; pm.uniforms.uH.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); crowdCheer = Math.max(crowdCheer, 0.75);
  const keep = [shuttleMesh, trail, groundMark, innerRing, outerRing].map(o => [o, o.visible]); for (const [o] of keep) o.visible = false;
  return () => { for (const [o, v] of keep) o.visible = v; };
}
function cerEnd() {
  if (!cer) return; const L = cer.L; cer = null; frame.classList.remove('cer'); cerG.visible = false;
  for (const [a] of L) { if (!a.rig) continue; a.rig.stage = null; cerReset(a, false); if (!actors.includes(a)) a.rig.root.visible = false; }
}
{ let px = null; // 手指左右拖＝轉角色；上下還是捲頁面（touch-action: pan-y）
  heroCv.addEventListener('pointerdown', e => { px = e.clientX; try { heroCv.setPointerCapture(e.pointerId); } catch (x) {} });
  heroCv.addEventListener('pointermove', e => { if (px === null) return; hero.yaw += (e.clientX - px) * 0.012; px = e.clientX; });
  for (const ev of ['pointerup', 'pointercancel']) heroCv.addEventListener(ev, () => { px = null; }); }
function heroBuy(it) { // 試穿中那一件：價錢和「買下」
  const c = coins(), open = SH.beat(career, it);
  const btn = !open ? `<button class="btn main" disabled>${(CR.NEED_T[it.need] || ['打贏生涯第 1 章的隊長'])[0]}才${it.gift ? '拿到' : '能買'}</button>` : c < it.price ? `<button class="btn main" disabled>還差 ${(it.price - c).toLocaleString()}</button>` : `<button class="btn main" data-hbuy="${it.id}">${hero.ask === it.id ? '確定買？再按一次' : `買下　${COIN}${it.price.toLocaleString()}`}</button>`;
  return `<div class="hbuy"><span>試穿中・沒買的話，按「完成」或離開就換回原本的</span>${btn}${gearDiff(it)}</div>`;
}
function buildHero() {
  const lk = { ...SH.look(shop, career), base: SH.equipped(shop, career, 'racket').col }, left = GR.pointsOf(growLv().lv) - GR.used(grow.pts);
  document.querySelectorAll('#ptabs [data-p]').forEach(b => { b.classList.toggle('on', b.dataset.p === hero.page); if (b.dataset.p === 'grow') b.classList.toggle('dot', left > 0); });
  $('#charbox').hidden = hero.page !== 'char'; homeEl.querySelectorAll('[data-pg]').forEach(e => { e.hidden = e.dataset.pg !== hero.page; });
  const id = meChar(), nm = meBtns().find(b => +b.dataset.v === id), K = hero.kind;
  $('#heroname').textContent = hero.busy ? '換角色中…' : !me.rig ? '載入中…' : nm ? nm.textContent : '';
  if (CR.beat(career, CR.TITLE.need) && !hero.busy && me.rig) $('#heroname').insertAdjacentHTML('beforeend', `<span class="ttl">${CR.TITLE.t}</span>`); // 稱號
  const OF = outfitsOf(id), oNow = OF.find(o => o[0] === meId()) || OF[0];
  if (!K) { // 只看：分三組，點哪一格就換哪一格
    const T = HERO_TABS.find(t => t[0] === hero.tab) || HERO_TABS[0];
    const cell = k => { if (k === 'outfit') return `<button class="hs" data-hk="outfit" aria-label="換衣服，現在是${oNow[1]}">${OUTFIT_TH(oNow[0])}<small>衣服</small><b>${oNow[1]}</b></button>`; const it = SH.equipped(shop, career, k); return `<button class="hs" data-hk="${k}" aria-label="換${kindName(k)}，現在是${it.t}">${SH.thumb(it, lk)}<small>${kindName(k)}</small><b>${it.t}</b></button>`; };
    $('#heroslots').innerHTML = `<div class="htabs">${HERO_TABS.map(t => `<button data-ht="${t[0]}" class="${t === T ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div class="hgrid">${T[2].map(cell).join('')}</div><p class="dim htip">點一格就能換</p>`;
    return;
  }
  const sp = K === 'me' || K === 'outfit', eq = sp ? null : SH.equipped(shop, career, K), real = sp ? null : SH.equipped(shop, career, K, true), tri = !sp && SH.TRIAL[K] ? SH.BY[SH.TRIAL[K]] : null, items = sp ? [] : SH.ITEMS.filter(i => i.kind === K), has = i => SH.owns(shop.own, career, i);
  const cards = K === 'outfit' ? OF.map(([v, t]) => `<button class="hc ${v === oNow[0] ? 'on' : ''}" data-hof="${v}">${OUTFIT_TH(v)}<b>${t}</b><small>${v === oNow[0] ? '使用中' : '已擁有'}</small></button>`) : K === 'me'
    ? meBtns().map(b => `<button class="hc tx ${+b.dataset.v === id ? 'on' : ''}" data-hme="${b.dataset.v}" ${b.disabled ? 'disabled' : ''}><b>${b.textContent}</b>${b.disabled ? `<small>${(CR.NEED_T[CHAR_NEED[+b.dataset.v]] || ['', '還沒開放'])[1]}</small>` : +b.dataset.v === id ? '<small>使用中</small>' : ''}</button>`)
    : [...items.filter(has), ...items.filter(i => !has(i))].map(i => `<button class="hc ${i === eq ? 'on' : ''} ${has(i) ? '' : 'lock'}" data-hit="${i.id}">${SH.thumb(i, lk)}<b>${i.t}</b><small>${i === tri ? '試穿中' : i === real ? '使用中' : has(i) ? '已擁有' : !SH.beat(career, i) ? (CR.NEED_T[i.need] || ['', '打贏隊長'])[1] : `${COIN}${i.price.toLocaleString()}`}</small></button>`);
  const fx = eq ? SH.fxList(K === 'string' ? SH.stringFx(eq, grow.pts.pow) : eq.fx).map(f => `<i class="${f.good ? 'up' : 'dn'}">${f.t}</i>`).join('') : '';
  const old = $('#heroslots .hstrip'), x = old && old.dataset.k === K ? old.scrollLeft : null;
  $('#heroslots').innerHTML = `<div class="hhead"><b>換${K === 'me' ? '角色' : K === 'outfit' ? '衣服' : kindName(K)}</b><button data-hx="1">完成</button></div><div class="hstrip ${K === 'me' ? 'all' : ''}" data-k="${K}">${cards.join('')}</div><div class="hinfo">${K === 'me' ? '' : K === 'outfit' ? `<span class="dim">衣服顏色照「衣服顏色」那一格。生涯的正式比賽會穿運動套裝，沒選就穿隊服</span>` : `<span class="dim">${eq.d}</span>${fx ? `<div class="fx">${fx}</div>` : ''}${tri ? heroBuy(tri) : ''}`}</div>`;
  const st = $('#heroslots .hstrip'), on = st.querySelector('.on'); // 換了之後停在原來的位置；剛打開時捲到使用中的那個
  st.scrollLeft = x !== null ? x : on ? on.offsetLeft - st.clientWidth / 2 + on.offsetWidth / 2 : 0;
}
async function heroMe(v) { // 換角色（跟「比賽」分頁的「我的角色」同一個設定）
  const b = meBtns().find(x => +x.dataset.v === v); if (!b || b.disabled) return;
  const n = hero.busy = Date.now(); settings.me = v; const fit = fitEvent('me'); saveSettings(); syncSettingsUI(); buildHero(); if (fit.opp) loadOpponent(); await loadMe(); if (dbl()) loadDoublesRigs();
  if (hero.busy === n) { hero.busy = 0; buildHero(); }
  setTimeout(heroWarm, 400);
}
async function heroWarm() { // 換好之後，在背景把左右兩個角色先準備好（按 ‹ › 就不用等）
  if (hero.busy || !heroOn()) return;
  const L = meBtns().filter(x => !x.disabled).map(x => +x.dataset.v), i = L.indexOf(meChar());
  const nb = [L[(i + 1) % L.length], L[(i - 1 + L.length) % L.length]].map(urlOfChar); me.rigKeep = new Set(nb.map(u => u + (me.side > 0 ? 'b' : 'f')));
  for (const u of nb) { if (hero.busy || !heroOn()) return; await warmRig(me, u); }
}
$('#ptabs').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; heroUntry(); hero.page = b.dataset.p; hero.kind = null; growEdit = null; buildGrow(); buildHero(); });
$('#charbox').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
  if (D.hbig) { if (me.rig && !hero.busy) heroBig(); return; }
  if (D.hstep) { const L = meBtns().filter(x => !x.disabled).map(x => +x.dataset.v), i = L.indexOf(hero.busy ? settings.me : meChar()); heroMe(L[(i + +D.hstep + L.length) % L.length]); return; }
  if (D.hme) { heroMe(+D.hme); return; }
  if (D.hof) { settings[OUT_KEY[meChar()]] = +D.hof; saveSettings(); syncSettingsUI(); buildHero(); loadMe().then(buildHero); return; } // 換衣服（貓耳：浴衣／運動服）
  if (D.hbuy) { // 試穿中的直接買（按兩次確定，跟商店一樣）
    const it = SH.BY[D.hbuy]; if (!it || SH.owns(shop.own, career, it) || !SH.beat(career, it) || coins() < it.price) { buildHero(); return; }
    if (hero.ask !== it.id) { hero.ask = it.id; buildHero(); return; }
    hero.ask = null; shop.own[it.id] = Date.now(); shop.eq[it.kind] = it.id; delete SH.TRIAL[it.kind]; saveShop(); popup('買到了', it.t, '#2f8fe8'); buildHero(); return; }
  if (D.ht) { heroUntry(); hero.tab = D.ht; hero.kind = null; buildHero(); return; }
  if (D.hx) { heroUntry(); hero.kind = null; }
  else if (D.hk) { heroUntry(); hero.kind = hero.kind === D.hk ? null : D.hk; }
  else if (D.hit) {
    const it = SH.BY[D.hit]; hero.ask = null;
    if (!SH.owns(shop.own, career, it)) { if (SH.TRIAL[it.kind] === it.id) delete SH.TRIAL[it.kind]; else SH.TRIAL[it.kind] = it.id; heroApply(it.kind); buildHero(); return; } // 還沒有的：直接穿上去試（再按一次脫掉）；要買在下面按
    delete SH.TRIAL[it.kind]; shop.eq[it.kind] = it.id; saveShop(); heroApply(it.kind);
  }
  buildHero();
  if (D.hk && hero.kind) { const T = homeEl.querySelector('.tab[data-tab="mine"]'), a = $('#charbox').getBoundingClientRect(), t = T.getBoundingClientRect(); if (a.bottom > t.bottom || a.top < t.top) T.scrollTop += a.top - t.top - 8; } // 角色和選項一起留在畫面裡
});
{ let d = null, moved = false; const box = $('#heroslots'); // 電腦：裝備那排用滑鼠拖、滾輪也能滑（手機本來就能滑）
  box.addEventListener('pointerdown', e => { moved = false; const s = e.pointerType === 'mouse' && e.target.closest('.hstrip'); d = s ? { s, x: e.clientX, l: s.scrollLeft } : null; });
  window.addEventListener('pointermove', e => { if (!d) return; if (Math.abs(e.clientX - d.x) > 5) moved = true; if (moved) d.s.scrollLeft = d.l - (e.clientX - d.x); });
  window.addEventListener('pointerup', () => { d = null; });
  box.addEventListener('click', e => { if (moved) { e.stopPropagation(); moved = false; } }, true); // 拖完放開不算點
  box.addEventListener('wheel', e => { const s = e.target.closest('.hstrip'); if (!s || s.scrollWidth <= s.clientWidth || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; e.preventDefault(); s.scrollLeft += e.deltaY; }, { passive: false }); }
window.__acc = { pts: k => ACCS.auditPts(me.rig.accM, k), audit: k => me.rig && me.rig.accM ? ACCS.audit(me.rig.accM, k) : null, n: () => me.rig && me.rig.accM ? [me.rig.accM.hair.length, me.rig.accM.edits.map(e => e.list.length)] : null }; // 測試用
window.__hero = { s: hero, on: heroOn, build: buildHero }; // 測試用

// ---------------- 成就（內容和規則在 achieve.js） ----------------
try { const a = JSON.parse(localStorage.getItem('bm-ach') || '{}'); ach.got = a.got || {}; ach.n = a.n || {}; } catch (e) {}
const saveAchLocal = () => { if (SBX) return; try { localStorage.setItem('bm-ach', JSON.stringify(ach)); } catch (e) {} };
const toastEl = document.createElement('div'); toastEl.id = 'toast'; frame.appendChild(toastEl);
const toastQ = []; let toastT = 0;
function toastNext() {
  if (toastT || !toastQ.length) return;
  toastEl.innerHTML = toastQ.shift(); toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
  toastT = setTimeout(() => { toastT = 0; toastEl.classList.remove('show'); toastNext(); }, 2800);
}
const MEDAL = (tier, on = true) => `<svg class="medal t${tier}${on ? '' : ' off'}" viewBox="0 0 24 24"><path d="M8 2h8l-2 6h-4z"/><circle cx="12" cy="15" r="7"/><path class="in" d="M12 11.2l1.2 2.5 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4z"/></svg>`;
function achUnlock(...ids) { // 已經有的不會重複
  if (SBX) return;
  const fresh = [...new Set(ids)].filter(id => AC.BY[id] && !ach.got[id]);
  if (!fresh.length) return;
  for (const id of fresh) ach.got[id] = Date.now();
  saveAchLocal(); acctTouch('ach'); growDot();
  if (fresh.length > 3) toastQ.push(`${MEDAL(1)}<div><b>達成 ${fresh.length} 個成就</b><small>到「球員」分頁看</small></div>`); // 一次補很多個：合成一則
  else for (const id of fresh) { const a = AC.BY[id]; toastQ.push(`${MEDAL(a.tier)}<div><small>成就達成・+${AC.TIER_XP[a.tier]} 經驗</small><b>${a.t}</b></div>`); }
  toastNext();
  if (!$('#ach-tab').hidden && !homeEl.classList.contains('hidden')) buildAch();
}
function achCheck() {
  const c = { lessons: doneSet.size, lessonsAll: LESSONS.length, career, stars: CR.CHAPTERS[0].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), stars2: CR.CHAPTERS[1].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), stars3: CR.CHAPTERS[2].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), stars4: CR.CHAPTERS[3].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), stars5: CR.CHAPTERS[4].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), stars6: CR.CHAPTERS[5].ms.reduce((s, m) => s + CR.stars(career, m.id), 0), hist: tour.hist, ...(t => ({ dFull: t.fullN, dBest: t.best }))(DY.totals(daily.days)) };
  if (SK.IDS.some(k => SK.awake(grow.pts, k))) achUnlock('awake');
  for (let k = 0; k < 2; k++) achUnlock(...AC.derived({ ...c, lv: growLv().lv }, ach.n)); // 成就的經驗可能剛好讓人升級，再查一次
}
function achAdd(key, d = 1) { const me_ = ach.n[DEV] ||= {}; me_[key] = (Number(me_[key]) || 0) + d; saveAchLocal(); acctTouch('achN'); achCheck(); }
const achOff = () => !!lesson || !!drill || settings.demo || window.__recording || !!NETM; // 這些時候不算
const achRec = () => (mA ||= { sm: 0, perf: 0, own: 0, fan: new Set(), back: 0, fpt: false, miss: 0, part: !!(scores[0] + scores[1] + games[0] + games[1] > 0), bad: false });
function achHit(key, o, kmh) {
  if (achOff()) { if (mA) mA.bad = true; return; }
  const M = achRec();
  if (o.quality === 'perfect') dailyAdd('perf'); if (o.fancy) dailyAdd('fancy');
  if (o.quality === 'perfect') { M.perf++; if (M.perf === 20) achUnlock('perf20'); }
  if (kmh >= 300) achUnlock('v300', ...(kmh >= 335 ? ['v335'] : []));
  if (o.fancy) { M.fan.add(o.fancy); M.fpt = true; achUnlock(o.fancy, ...(M.fan.size === 3 ? ['f3'] : [])); }
}
function achWhiff() { if (achOff()) return; if (++achRec().miss === 3) achUnlock('whiff'); }
function achPoint(i, w, reason) { // scores 已經加了這一分
  if (achOff()) { (mA || achRec()).bad = true; return; }
  if (!mA) { achRec(); mA.part = scores[0] + scores[1] + games[0] + games[1] > 1; }
  const M = mA, k = me.lastKey, win = w === me && reason === '落地得分';
  if (rallyHits >= 12) achUnlock('r12', ...(rallyHits >= 30 ? ['r30'] : []));
  if (rallyHits >= 15) dailyAdd('rally');
  for (const kk of carBy(i, w, reason)) dailyAdd(kk); // 跟生涯任務同一套算法
  if (win) {
    if (['smash', 'stick', 'slicesmash', 'jumpsmash'].includes(k)) { M.sm++; achAdd('smash'); if (M.sm === 8) achUnlock('sm8'); }
    if (k === 'jumpsmash') achUnlock('jump');
    if (k === 'net' || k === 'spin') achUnlock('net');
    if (k === 'slicedrop' || k === 'slicesmash') achUnlock('slice');
    if (k === 'kill') achUnlock('kill');
    if (Math.min(COURT.halfW - Math.abs(shuttle.p.x), COURT.halfL - Math.abs(shuttle.p.z)) < 0.15) achAdd('line');
  }
  if (i === 0 && M.fpt) achUnlock('fpt');
  if (i === 1 && shuttle.lastHitter === me) M.own++; // 自己打出界、掛網
  M.fpt = false; M.miss = 0; M.back = Math.max(M.back, scores[1] - scores[0]);
  if (style.total >= 6000) achUnlock('sty');
}
function achGame(i, cap) {
  if (achOff() || !mA || mA.bad) return;
  if (i === 0 && scores[1] === 0) achUnlock('zero');
  if (i === 0 && mA.back >= 5) achUnlock('back5');
  if (i === 1 && scores[0] === 0 && mRec && mRec.lv >= 10) achUnlock('z10');
  if (scores[i] >= cap) achUnlock('cap1');
  mA.back = 0;
}
function achMatch(won) {
  const M = mA, lv = mRec ? mRec.lv : 0; mA = null;
  if (achOff() || !M || M.bad || !won) return;
  achAdd('win');
  if (dbl()) achUnlock('dbl');
  if (lv >= 10) achUnlock('w10');
  if (!M.part && M.own === 0 && lv >= 3 && !dbl()) achUnlock('clean');
}
function buildAch() {
  const n = Object.keys(ach.got).filter(k => AC.BY[k]).length;
  const row = a => {
    const on = !!ach.got[a.id], hide = a.hid && !on, pr = a.key && a.n > 1 && !on ? `${Math.min(a.n, AC.count(ach.n, a.key))} / ${a.n}` : on ? new Date(ach.got[a.id]).toLocaleDateString('sv') : '';
    return `<div class="ac ${on ? '' : 'off'}">${MEDAL(a.tier, on)}<div class="grow"><b>${hide ? '？？？' : a.t}</b><small>${hide ? '達成才知道' : a.d}</small></div><span>${pr}</span></div>`;
  };
  $('#achbody').innerHTML = `<div class="dim">達成 ${n} / ${AC.LIST.length}・銅 +20、銀 +50、金 +150 經驗</div>` + AC.CATS.map((t, c) => { const L = AC.LIST.filter(a => a.cat === c); return `<div class="glabel">${t}　${L.filter(a => ach.got[a.id]).length} / ${L.length}</div><div class="list">${L.map(row).join('')}</div>`; }).join('');
}
$('#achopen').onclick = () => showTab('ach');
$('#achback').onclick = () => showTab('mine');
window.__ach = { AC, data: ach, unlock: achUnlock, check: achCheck, get m() { return mA; }, achPoint, achGame, achMatch, achHit, achWhiff }; // 測試用

// ---------------- 連線對打（企劃 §13.8；連線在 net.js） ----------------
// 2026-12-17 雙打版：房主當中心，最多 4 人（甲隊 0、1 號，乙隊 2、3 號），空位可以放電腦——電腦只在房主的手機算。
// 每支手機都把自己看成下面那一邊（me）：座標用甲隊的視角傳，乙隊的手機送出前和收到後轉 180 度（W）。
// 跑位在每支手機照規則各自算，只同步擊球；房主決定擊球和得分的先後：同一拍兩個人都揮，先到房主的算，
// 輸的那一方會收到房主收下的那一拍、照它蓋掉。得分：球落在哪一隊，那一隊的手機提出，房主收第一個再廣播（連提出的人都等廣播）。
function online() { return !!(NETM && NETM.playing); }
function mir(p) { return { x: -p.x, y: p.y, z: -p.z }; }
function W(p) { return NETM && NETM.team === 1 ? mir(p) : { ...p }; } // 自己的座標 ↔ 甲隊視角（轉兩次＝不變，收送都用這個）
function Wp(p) { return NETM && NETM.team === 1 ? { x: -p.x, z: -p.z } : { x: p.x, z: p.z }; }
function netLag(t) { return N.NET.host || N.NET.rtt > 0 ? clamp(N.hostNow() - t, 0, 0.3) : 0.03; } // 對方送出到現在過了幾秒（時間都用房主的時鐘）
const teamOf = s => (s < 2 ? 0 : 1);
function netNameOf(a) { return a === me ? '你' : (a && a.netName) || '電腦'; }
function foeName() {
  if (!online()) return '電腦';
  const f = actors.filter(a => a.side !== me.side);
  return f.map(netNameOf).join('・');
}
const netMyName = () => { const i = acctInfo(); return (i && i.signedIn && i.name) ? i.name.slice(0, 12) : '訪客'; };
const netMyLook = () => { const L = SH.look(shop, career); return { col: L.col, face: L.face, trail: SH.equipped(shop, career, 'trail').col, land: SH.equipped(shop, career, 'land').eff || null, dye: SH.equipped(shop, career, 'dye').col, acc: Object.fromEntries(ACC_KINDS.map(k => [k, SH.equipped(shop, career, k).id])) }; };
// 各自配：這場用選好的能力、裝備（單打才有絕招）
function netOwn() { return !!(online() && NETM.room && NETM.room.rules.mode === 'own' && NETM.load); }
function netGv(a, k) { const L = a === me ? NETM.load : a.netLoad; return L ? ((L.pts[k] || 0) - 10) / 10 + NL.gearFx(L, k) : 0; }
function netLookMe() { return NETM && NETM.playing && NETM.load ? NL.lookOf(NETM.load) : null; }
function myLook() { return netLookMe() || SH.look(shop, career); }
function netManual(a) { return a === me ? skManual() : !!(a.remote && a.netMan); } // 手按：要先預備才會發（對手的預備狀態他會傳過來）
function netMine(a) { return a === me || (N.NET.host && a.netCpu && !a.remote); } // 這一拍是不是我這支手機打的（房主也打電腦的拍）
const cpuLike = a => auto(a) || !!a.netCpu; // 電腦的速度、反應、體力（連線時別支手機的電腦也一樣）
const netEq = () => Object.fromEntries(['racket', 'paint', 'face', 'trail', 'land'].map(k => [k, SH.equipped(shop, career, k).id]));
const netOwns = it => SH.owns(shop.own, career, it);
function netLoadSaved() { // 上次的選配（v1.32 只存這支手機；現在只用來轉成「我的配置」）
  let x = null; try { x = JSON.parse(localStorage.getItem('bm-netload') || 'null'); } catch (e) {}
  return NL.clean(x, netEq(), netOwns);
}
// 連線配置（2026-12-17）：「球員」分頁先存好幾組，連線選配時帶入預設那組；跟帳號同步（比最後修改時間）
var netCfg = null;
const NETCFG_MAX = 8;
function netCfgClean(x) {
  if (!x || !Array.isArray(x.list) || !x.list.length) x = { list: [{ name: '我的配置', load: netLoadSaved() }], def: 0 }; // 第一次：把 v1.32 存的「上次選的」轉成「我的配置」
  const list = x.list.slice(0, NETCFG_MAX).map((c, i) => ({ name: String((c && c.name) || `配置 ${i + 1}`).slice(0, 12), load: NL.clean(c && c.load, netEq(), netOwns) }));
  return { list, def: Math.min(Math.max(0, Number(x.def) | 0), list.length - 1) };
}
function cfg() { if (!netCfg) { let x = null; try { x = JSON.parse(localStorage.getItem('bm-netloads') || 'null'); } catch (e) {} netCfg = netCfgClean(x); } return netCfg; }
function netCfgSave() { if (SBX) return; try { localStorage.setItem('bm-netloads', JSON.stringify(netCfg)); } catch (e) {} acctTouch('netcfg'); }
const cloneLoad = L => JSON.parse(JSON.stringify(L));
const escH = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function cfgSum(L) { // 一組配置的摘要
  const p = L.pts, sk = L.sk.length ? L.sk.map(k => SK.SKILLS[k].t).join('＋') : '不帶絕招';
  return `速${p.spd} 力${p.pow} 技${p.tec} 體${p.sta} 反${p.rea} 跳${p.jmp}・${sk}・${NL.GEAR.map(k => SH.BY[L.gear[k]].t).join('／')}`;
}
// 絕招（只有單打）：狀態的打包和套用（座標、方向要轉 180 度）
const skPack = S => ({ qi: S.qi, armed: [...S.armed], used: [...S.used], sta: S.sta, n: { ...S.n }, combo: S.combo || 0 });
const skUnpack = p => ({ qi: p.qi, armed: new Set(p.armed), used: new Set(p.used), sta: p.sta, n: { ...p.n }, combo: p.combo });
const stMir = o => { const c = { ...(o || {}) }; if (c.fakeX) c.fakeX = -c.fakeX; if (c.decoy && typeof c.decoy === 'object') c.decoy = { x: -c.decoy.x, z: -c.decoy.z }; return c; };
function netTakeFired() { const f = NETM.fired || []; NETM.fired = []; return f; }
function netShowFired(list) { for (const f of list || []) { const foe = !f.foe; if (f.combo) { showCombo(f.combo, foe); NETM.skSeen = (NETM.skSeen || 0) + 1; } else if (SK.SKILLS[f.k]) { showName(f.k, foe); NETM.skSeen = (NETM.skSeen || 0) + 1; } } }
function netSkApply(k) { // 收到擊球時：擊球的人那支手機已經決定好誰發了什麼絕招，照他的
  const fired = k.fired || [];
  const mineArmed = new Set([...mSk.armed].filter(x => !fired.some(f => f.foe && (f.k === x || (x === 'combo' && f.combo)))));
  mSk = skUnpack(k.foe); mSk.armed = mineArmed; cSk = skUnpack(k.me);
  me.st = stMir(k.stFoe); cpu.st = stMir(k.stMe);
  shuttle.stun = !!k.stun; shuttle.vanish = k.vanish ? simT + k.vanish : 0; cpu.jumpHang = k.hang || 0;
  netShowFired(fired); skUI(true);
  return k.delay || 0;
}
function netSkSnap(delay, fake) {
  const stFoe = { ...(cpu.st || {}) }; if (fake) stFoe.fakeX = fake;
  return { me: skPack(mSk), foe: skPack(cSk), stMe: { ...(me.st || {}) }, stFoe, delay, stun: !!shuttle.stun, vanish: shuttle.vanish > simT ? shuttle.vanish - simT : 0, hang: me.jumpHang || 0, fired: netTakeFired() };
}
const netSkills = () => netOwn() && !dbl();
function netSendSk() { if (!netSkills()) return; N.send('sk', { pn: NETM.pn, S: skPack(mSk), st: { ...(me.st || {}) }, fired: netTakeFired().filter(f => !f.foe) }); }
function netSk(m) { if (!netSkills() || m.pn !== NETM.pn) return; cSk = skUnpack(m.S); cpu.st = stMir(m.st); netShowFired(m.fired); }

// ---------- 房間（房主說了算） ----------
const NRULE0 = { target: 11, games: 1, stamina: 1, mode: 'fair' };
function netNew() { return { room: null, slot: -1, team: 0, load: null, step: 0, cfgI: 0, playing: false, picking: false, pn: 0, fromNet: false, force: false, frozen: false, leaveAsk: 0, actors: {}, err: '', code: '', cidOf: {}, pidOf: {}, holds: new Map(), rejoin: null, lastHit: null }; }
const N_HANDLERS = { onMsg: (m, from) => netMsg(m, from), onStatus: () => netStatus(), onPeer: (ev, id, id2) => netPeer(ev, id, id2) };
const meSlot = () => ({ k: 'h', cid: N.NET.cid, name: netMyName(), me: meId(), look: netMyLook(), ready: 0, done: 0, again: 0, load: null, man: false });
function roomNew() { return { rules: { ...NRULE0 }, cpuLv: 5, cpuSame: 1, phase: 'lobby', slots: [meSlot(), null, null, null] }; }
const mySlotOf = R => R.slots.findIndex(s => s && s.k === 'h' && s.cid === N.NET.cid);
const roomHumans = R => R.slots.filter(s => s && s.k === 'h');
function roomKind(R) { const n = [0, 1].map(t => R.slots.filter((s, i) => s && teamOf(i) === t).length); return n[0] === 1 && n[1] === 1 ? 'single' : n[0] === 2 && n[1] === 2 ? 'double' : null; }
function roomWhyNot(R) { // 不能開打的原因（空字串＝可以）
  const n = [0, 1].map(t => R.slots.filter((s, i) => s && teamOf(i) === t).length);
  if (roomHumans(R).length < 2) return '至少要兩個真人';
  if (n[0] !== n[1]) return `${n[0] < n[1] ? '甲' : '乙'}隊還缺一個人，可以放電腦`;
  return roomKind(R) ? '' : '兩隊人數要一樣（各 1 人＝單打、各 2 人＝雙打）';
}
const resetReady = R => { for (const s of roomHumans(R)) { s.ready = 0; s.done = 0; } };
function roomPush() { if (!N.NET.host) return; N.send('room', { room: NETM.room }); roomApply(NETM.room); }
function roomApply(R) {
  NETM.room = R; NETM.slot = mySlotOf(R); NETM.team = NETM.slot >= 0 ? teamOf(NETM.slot) : 0;
  if (R.phase === 'pick' && !NETM.picking && !NETM.playing) netPickStart();
  if (R.phase === 'lobby' && NETM.picking) NETM.picking = false;
  if (!homeEl.classList.contains('hidden') && !$('[data-tab="online"]').hidden) buildOnline();
}
// 自己的要求：房主直接處理，客人送給房主
function netReq(type, data = {}) { if (N.NET.host) hostMsg({ ...data, type }, null); else N.send(type, data); }
// 房主：處理客人（或自己）的要求；pid＝null 是房主自己
function hostMsg(m, pid) {
  const R = NETM.room, cid = pid ? NETM.cidOf[pid] : N.NET.cid, si = R.slots.findIndex(s => s && s.k === 'h' && s.cid === cid), S = R.slots[si];
  switch (m.type) {
    case 'hello': hostHello(m, pid); break;
    case 'seat': if (R.phase === 'lobby' && S && m.slot >= 0 && m.slot < 4 && !R.slots[m.slot]) { R.slots[m.slot] = S; R.slots[si] = null; resetReady(R); roomPush(); } break;
    case 'ready': if (S && R.phase === 'lobby') { S.ready = m.on ? 1 : 0; roomPush(); netGoCheck(); } break;
    case 'done': if (S && R.phase === 'pick') { S.done = m.on ? 1 : 0; if (m.on) { S.load = NL.clean(m.load, netEq()); S.man = !!m.man; } roomPush(); netGoCheck(); } break;
    case 'unpick': if (R.phase === 'pick') { R.phase = 'lobby'; resetReady(R); roomPush(); } break;
    case 'again': if (S) { S.again = m.on ? 1 : 0; roomPush(); netAgainCheck(); } break;
    case 'hit': if (hostAcceptHit(m) && netHit(m)) N.send('hit', m, pid); else NETM.rejected = (NETM.rejected || 0) + 1; break; // 收下：自己套用，再轉給其他人（不轉回給他）
    case 'pre': N.send('pre', m, pid); netPre(m); break;
    case 'sk': N.send('sk', m, pid); netSk(m); break;
    case 'ptp': netPoint(m); break; // 房主收第一個：point() 會廣播給所有人
    case 'brk': if (online() && phase === 'break') { endBreak(); N.send('brk', {}, pid); } break;
    case 'away': if (online() && S) hostHold(cid, `${S.name}暫時離開了`, '回來就會接著打'); break;
    case 'back': hostRelease(cid); break;
    case 'bye': hostGone(pid); break;
  }
}
function hostHello(m, pid) {
  const R = NETM.room, cid = m.cid || pid; NETM.cidOf[pid] = cid; NETM.pidOf[cid] = pid;
  const info = { name: String(m.name || '朋友').slice(0, 12), me: Number(m.me) || 0, look: m.look || {} };
  const si = R.slots.findIndex(s => s && s.k === 'h' && s.cid === cid);
  if (si >= 0) { Object.assign(R.slots[si], info); hostRelease(cid); roomPush(); if (online()) netLet(); return; } // 斷一下又連回來（新的連線：斷線那幾秒的訊息可能掉了 → 這一分重打）
  const sub = R.slots.findIndex(s => s && s.k === 'c' && s.sub && s.sub.cid === cid);
  if (sub >= 0) { // 電腦正在代打他的位置：這一分打完就接回
    if (online()) { NETM.rejoin = { slot: sub, pid }; N.sendTo(pid, 'room', { room: R }); N.sendTo(pid, 'wait', {}); }
    else { R.slots[sub] = { ...R.slots[sub].sub, k: 'h', cid, ...info, ready: 0, done: 0, again: 0 }; roomPush(); }
    return;
  }
  if (R.phase !== 'lobby') { N.sendTo(pid, 'full', { why: '比賽已經開始了，等這場打完再加入' }); setTimeout(() => N.dropPeer(pid), 300); return; }
  let free = [2, 0, 3, 1].find(i => !R.slots[i]); // 第一個朋友先放到對面那一隊（單打）
  if (free === undefined) free = [3, 2, 1, 0].find(i => R.slots[i] && R.slots[i].k === 'c'); // 都滿了：換掉一個電腦
  if (free === undefined) { N.sendTo(pid, 'full', { why: '這個房間已經有四個人了' }); setTimeout(() => N.dropPeer(pid), 300); return; }
  R.slots[free] = { k: 'h', cid, ...info, ready: 0, done: 0, again: 0, load: null, man: false };
  resetReady(R); roomPush();
}
// 房主：連線狀態
function netPeer(ev, pid, pid2) {
  if (!NETM || !N.NET.host) return;
  if (ev === 'replaced') { const c = NETM.cidOf[pid]; if (c) { NETM.cidOf[pid2] = c; NETM.pidOf[c] = pid2; } return; }
  const cid = NETM.cidOf[pid], R = NETM.room, S = R && R.slots.find(s => s && s.k === 'h' && s.cid === cid);
  if (ev === 'lost' && S && online()) hostHold(cid, `等 ${S.name} 連回來…`, '10 秒內沒回來就由電腦接手', true);
  if (ev === 'back') hostRelease(cid);
  if (ev === 'gone') hostGone(pid);
}
function hostGone(pid) { // 走了：比賽中由電腦接手；還沒開打就空出位置
  const R = NETM.room, cid = NETM.cidOf[pid], si = R.slots.findIndex(s => s && s.k === 'h' && s.cid === cid);
  N.dropPeer(pid);
  if (si < 0) return;
  if (online()) { netTakeoverHost(si); hostRelease(cid); return; }
  R.slots[si] = null; if (R.phase === 'pick') R.phase = 'lobby'; resetReady(R); roomPush();
}
// 停住（等人）：房主記著是誰讓大家停的，都回來了才放開
function hostHold(cid, title, sub, count) { NETM.holds.set(cid, { title, sub, count }); N.send('freeze', { title, sub, count }); netFreeze(true, title, sub, count); }
function hostRelease(cid) { if (!NETM.holds.delete(cid)) return; if (NETM.holds.size) { const h = [...NETM.holds.values()].pop(); N.send('freeze', h); netFreeze(true, h.title, h.sub, h.count); } else { N.send('unfreeze'); netFreeze(false); } }
// 電腦接手、接回來
function netTakeoverHost(si) {
  const R = NETM.room, S = R.slots[si], lv = R.cpuLv;
  R.slots[si] = { k: 'c', lv, sub: { cid: S.cid, name: S.name, me: S.me, look: S.look, load: S.load, man: S.man } };
  roomPush(); N.send('takeover', { slot: si, lv }); netTakeover(si, lv);
}
function netTakeover(si, lv) {
  const a = NETM.actors[si]; if (!a || a === me) return;
  a.netCpu = true; a.netLoad = null; a.netMan = false; a.remote = !N.NET.host; a.human = !N.NET.host;
  const S = NETM.room.slots[si]; a.netName = `${S && S.sub ? S.sub.name : '電腦'}（電腦代打）`;
  netLvFor(a, lv); updateScore();
}
function netHandback(si) {
  const a = NETM.actors[si], S = NETM.room.slots[si]; if (!a || a === me || !S || S.k !== 'h') return;
  a.netCpu = false; a.remote = true; a.human = true; a.netName = S.name; a.netMan = !!S.man;
  a.netLoad = S.load && NETM.room.rules.mode === 'own' ? NL.clean(S.load, netEq()) : null; if (a.netLoad && dbl()) a.netLoad.sk = [];
  updateScore();
}
const netLvFor = (a, lv) => { const k = a === mate ? 'mateLv' : a === cpu2 ? 'opp2Lv' : 'oppLv'; settings[k] = lv; diffCache.clear(); };
setInterval(() => { // 房主：斷線的人連回來了，等這一分打完（下一次發球前）把位置還給他
  if (!NETM || !N.NET.host || !online() || !NETM.rejoin || phase !== 'serve') return;
  const { slot, pid } = NETM.rejoin; NETM.rejoin = null;
  const R = NETM.room, S = R.slots[slot]; if (!S || S.k !== 'c' || !S.sub) return;
  R.slots[slot] = { ...S.sub, k: 'h', ready: 1, done: 1, again: 0 };
  roomPush(); N.sendTo(pid, 'sync', { ...netSyncState(), handback: 1 }); N.send('handback', { slot }, pid); netHandback(slot);
}, 300);
function netLet() { // 房主：這一分重打（大家照房主現在的比分、發球的人重新發球）
  const st = netSyncState(); N.send('sync', st); netStart(st); NETM.lets = (NETM.lets || 0) + 1;
  $('#banner').textContent = '有人重新連線・這一分重打'; $('#banner').style.color = '#fff';
}
function netSyncState() { // 接回來的人要的：比分、局數、發球的人、右區的人、第幾分（都用甲隊的視角）
  const sideOfTeam = t => (t === NETM.team ? me.side : -me.side);
  return { room: NETM.room, sc: worldPair(scores), g: worldPair(games), pn: NETM.pn, srv: serverActor.slot, rc: [0, 1].map(t => (rightCourt[sideOfTeam(t)] || {}).slot), mid: midSwitched };
}
const worldPair = a => (NETM.team === 0 ? [a[0], a[1]] : [a[1], a[0]]); // 自己的 [我方, 對方] ↔ [甲隊, 乙隊]（互為反函數）

// ---------- 擊球 ----------
function hostAcceptHit(m) { return online() && m.pn === NETM.pn && phase !== 'over' && (SHOTS[m.key] && SHOTS[m.key].serve ? m.hn === 0 : m.hn === rallyHits); }
function netSendHit(a, key, o, res, delay = 0, fake = 0) {
  const hn = rallyHits - 1; NETM.lastHit = { hn, slot: a.slot };
  N.send('hit', { slot: a.slot, hn, pn: NETM.pn, t: N.hostNow(), key, p: W(shuttle.p), v: W(res.v), q: o.quality || 'good', hold: !!o.hold, fancy: o.fancy || null, pos: Wp(a.pos), jumpH: a.jumpH || 0, stam: a.stam ?? 100, sk: netSkills() && a === me ? netSkSnap(delay, fake) : null });
}
// 收到別人的擊球：在「他打的那一刻」把球打出去，再快轉到現在；同一拍我也打了而房主收的是他的＝照他的蓋掉
function netHit(m) {
  if (!online() || m.pn !== NETM.pn || phase === 'over') return false; // 舊的（上一分的）不要
  const a = NETM.actors[m.slot]; if (!a || a === me) return false;
  const serve = SHOTS[m.key] && SHOTS[m.key].serve;
  if (phase === 'break') endBreak();
  else if (phase === 'point') { if (pendingBreak) { startBreak(); endBreak(); } else setupServe(); }
  if (serve) {
    if (m.hn !== 0) return false;
    if (serverActor !== a) { serverActor = a; if (!dbl()) server = a.side === me.side ? 0 : 1; setupServe(); } // 對不上：照他（他在發球）
  } else {
    if (phase !== 'rally' && phase !== 'netwait') return false;
    if (m.hn === rallyHits) { /* 正常的下一拍 */ }
    else if (m.hn === rallyHits - 1 && NETM.lastHit && NETM.lastHit.hn === m.hn && NETM.lastHit.slot !== m.slot) { rallyHits--; NETM.overrides = (NETM.overrides || 0) + 1; } // 覆蓋
    else return false;
  }
  if (phase === 'netwait') phase = 'rally';
  if (NETM.landAt) { (NETM.unland ||= []).push(Math.round(performance.now() - NETM.landAt)); NETM.landAt = 0; } // 測試用：這邊球先落地、對方其實有打到（計時要歸零）
  const held = NETM.bhold && NETM.bhold.hitT === shuttle.hitT ? simT - NETM.bhold.t : 0; NETM.bhold = null; // 球在拍子前面停了多久
  if (held > 0) (NETM.held ||= []).push(Math.round(held * 1000)); // 測試用
  const lag = netLag(m.t), t0 = simT, oldBall = { ...shuttle.p }, oldPos = { x: a.pos.x, z: a.pos.z }; // 目前畫面上的球和那個人：新位置只能從這裡慢慢滑過去，不能倒退跳回去
  simT = t0 - lag;
  const before = new Map(actors.map(b => [b, { plan: b.plan, fw: b.fw, react: b.reactAt, swing: b.swingT, jump: b.jumpT, split: b.splitT }]));
  try {
    const np = Wp(m.pos);
    (NETM.posErr ||= []).push(Math.round(Math.hypot(np.x - a.pos.x, np.z - a.pos.z) * 100)); // 測試用
    a.pos = np; a.jumpH = m.jumpH || 0; a.stam = m.stam;
    a.posOff = window.__netNoSmooth ? null : { x: oldPos.x - a.pos.x, z: oldPos.z - a.pos.z, t: performance.now() };
    shuttle.p = W(m.p);
    NETM.rx = true;
    hit(a, m.key, { net: { v: W(m.v), sk: m.sk }, quality: m.q, hold: m.hold, fancy: m.fancy, y: shuttle.p.y });
  } finally { simT = t0; NETM.rx = false; }
  const n = held > 0 ? 0 : Math.round(lag * (window.__netFF ?? 0.5) / DT); // 補時間：只補一半（2026-12-17 量過最順）；球已經在拍子前面等過了就不補（從拍子直接出去，不跳）
  let ff = 0; for (let i = 0; i < n && shuttle.p.y > 0; i++) { ballStep(); ff++; }
  netShiftTimes(before, lag - ff * DT); // 球只快轉一部分：hit() 在「他打的那一刻」排好的擊球時間、步法要往後挪剩下的時間（不然擊球時間會早到，追球誤判、步法太早）
  trailHist.length = 0;
  visOff = window.__netNoSmooth ? null : { x: oldBall.x - shuttle.p.x, y: oldBall.y - shuttle.p.y, z: oldBall.z - shuttle.p.z, t: performance.now() };
  (NETM.vo ||= []).push(Math.round(Math.hypot(visOff ? visOff.x : 0, visOff ? visOff.y : 0, visOff ? visOff.z : 0) * 100)); // 測試用：球被拉多遠（公分）
  NETM.lastHit = { hn: m.hn, slot: m.slot };
  if (netSkills() && (NETM.fired || []).some(f => !f.foe)) netSendSk(); // 接球時自己放了絕招（疾風、迅雷…）：馬上告訴對方
  NETM.ff = Math.max(NETM.ff || 0, lag); NETM.hits = (NETM.hits || 0) + 1; (NETM.lags ||= []).push(Math.round(lag * 1000)); // 測試用
  return true;
}
function netShiftTimes(before, d) {
  if (!(d > 0)) return;
  for (const [b, o] of before) {
    if (b.plan && b.plan !== o.plan) b.plan.t += d;
    if (b.fw && b.fw !== o.fw) { for (const m of b.fw.moves) m.t0 += d; b.fw.end += d; }
    if (b.reactAt !== o.react && b.reactAt != null) b.reactAt += d;
    if (b.swingT !== o.swing && b.swingT != null && b !== shuttle.lastHitter) b.swingT += d;
    if (b.jumpT !== o.jump && b.jumpT != null && b !== shuttle.lastHitter) b.jumpT += d;
    if (b.splitT !== o.split && b.splitT != null) b.splitT += d;
  }
}
function netPre(m) { // 別人起跳：先讓他跳起來（擊球訊息還在路上）
  if (!online() || m.pn !== NETM.pn) return;
  const a = NETM.actors[m.slot]; if (!a || a === me) return;
  const lag = netLag(m.t);
  a.jumpH = m.jumpH; a.jumpRise = m.rise; a.jumpT = simT - lag + m.rise; a.swingT = a.jumpT;
}
// ---------- 得分 ----------
const worldTeamOf = side => (side === me.side ? NETM.team : 1 - NETM.team);
function netPropose(w, reason) { // 客人：提出得分，等房主決定
  N.send('ptp', { pn: NETM.pn, wt: worldTeamOf(w.side), reason, land: W(shuttle.p) });
  phase = 'netwait'; phaseT = simT + 999;
  const i = w.side === me.side ? 0 : 1; $('#banner').textContent = `${i === 0 ? (dbl() ? '你們得分' : '你得分') : foeName() + '得分'}・${reason}`; $('#banner').style.color = i === 0 ? '#ff8a7a' : '#9fd0ff'; // 先把結果顯示出來（比分等房主確認，通常不到半秒）
}
function netBroadcastPt(w, reason) { N.send('pt', { pn: NETM.pn, wt: worldTeamOf(w.side), reason, land: W(shuttle.p), sc: worldPair(scores), g: worldPair(games) }); }
function netPoint(m) {
  if (!online() || phase === 'over') return;
  if (m.pn !== NETM.pn) { NETM.stale = (NETM.stale || 0) + 1; return; } // 同一分有人先判了
  if (!N.NET.host && m.sc) { // 比分對不上：房主的算
    const s = worldPair(m.sc), g = worldPair(m.g);
    if (s[0] !== scores[0] || s[1] !== scores[1] || g[0] !== games[0] || g[1] !== games[1]) { NETM.mismatch = (NETM.mismatch || 0) + 1; scores[0] = s[0]; scores[1] = s[1]; games[0] = g[0]; games[1] = g[1]; }
  }
  let keepBall = null, dropBall = false; // 球的樣子：已經在這邊落地彈跳了就照原本的彈跳，不要拉回落點、速度歸零（2026-12-25：落地直接卡在地板）
  if (m.land) { const p = W(m.land);
    if (shuttle.bounces > 0 || shuttle.restT) keepBall = { p: { ...shuttle.p }, v: { ...shuttle.v }, bounces: shuttle.bounces, restT: shuttle.restT, spin: shuttle.spin, lieDir: shuttle.lieDir };
    else { dropBall = shuttle.p.y > 0.02; shuttle.v = { x: shuttle.v.x, y: Math.min(shuttle.v.y, -2), z: shuttle.v.z }; }
    shuttle.p = { ...p, y: Math.max(0, p.y) }; }
  if (phase === 'netwait') phase = 'rally';
  phaseT = simT; // 等判分時設的長時間要清掉，不然下一分不會開始
  const w = m.wt === NETM.team ? me : actors.find(a => a.side !== me.side) || cpu; // 只看是哪一隊
  NETM.fromNet = !N.NET.host; // 房主：point() 會再廣播給所有人
  try { point(w, m.reason); } finally { NETM.fromNet = false; }
  if (keepBall) Object.assign(shuttle, keepBall); else if (dropBall || (m.land && !shuttle.restT && !shuttle.bounces)) { shuttle.p.y = 0; floorHit(); }
}

// ---------- 收訊息 ----------
function netMsg(m, from) {
  if (!NETM) return;
  if (N.NET.host) { if (from && NETM.room) hostMsg(m, from); return; }
  switch (m.type) { // 客人：房主送來的
    case '_full': case 'full': N.close(true); NETM.err = m.why || '這個房間已經滿了'; NETM.room = null; buildOnline(); break;
    case 'room': roomApply(m.room); break;
    case 'go': netStart(); break;
    case 'restart': netRestart(); break;
    case 'hit': netHit(m); break;
    case 'pre': netPre(m); break;
    case 'sk': netSk(m); break;
    case 'pt': netPoint(m); break;
    case 'brk': if (online() && phase === 'break') endBreak(); break;
    case 'freeze': if (online()) netFreeze(true, m.title, m.sub, m.count); break;
    case 'unfreeze': if (online()) netFreeze(false); break;
    case 'takeover': if (online()) netTakeover(m.slot, m.lv); break;
    case 'handback': if (online()) netHandback(m.slot); break;
    case 'wait': NETM.waitBack = true; if (online()) netFreeze(true, '重新連上了', '這一分打完就接回你的位置'); else buildOnline(); break;
    case 'sync': NETM.waitBack = false; netFreeze(false); roomApply(m.room); netStart(m); if (!m.handback) { $('#banner').textContent = '有人重新連線・這一分重打'; $('#banner').style.color = '#fff'; } break;
    case 'bye': netEnd('房主離開了'); break;
  }
}
function netStatus() { // 客人：跟房主的連線
  if (!NETM) return;
  const st = N.NET.st;
  if (st === 'open' && !N.NET.host) {
    N.send('hello', { cid: N.NET.cid, name: netMyName(), me: meId(), look: netMyLook() });
    if (NETM.reconnecting) { NETM.reconnecting = false; if (!NETM.waitBack) netFreeze(false); }
  }
  if (st === 'lost' && online()) { NETM.reconnecting = true; N.NET.retryMax = 120; netFreeze(true, '跟房主的連線斷了，重新連線中…', '超過 10 秒會先由電腦代打，連回來之後接回'); }
  if (st === 'closed' && online()) netEnd('跟房主的連線斷了');
  else if (st === 'closed' && !NETM.ended && !N.NET.host) { NETM.room = null; NETM.err = NETM.err || '跟房主的連線斷了'; }
  if (!homeEl.classList.contains('hidden') && !$('[data-tab="online"]').hidden) buildOnline();
}
// 斷線、有人切出去：畫面停住
const nwEl = document.createElement('div'); nwEl.id = 'netwait'; nwEl.className = 'hidden'; frame.appendChild(nwEl);
let nwTimer = 0;
function netFreeze(on, title = '', sub = '', count = false) {
  if (!NETM) return;
  NETM.frozen = on; nwEl.classList.toggle('hidden', !on); clearInterval(nwTimer);
  if (!on) return;
  const t0 = performance.now();
  const draw = () => { const left = Math.max(0, 10 - Math.floor((performance.now() - t0) / 1000)); nwEl.innerHTML = `<div><b>${escH(title)}</b><span>${escH(sub)}${count || N.NET.st === 'lost' ? `（${left}）` : ''}</span></div>`; };
  draw(); nwTimer = setInterval(draw, 500);
}
// ---------- 開打 ----------
function netGoCheck() { // 房主：大家都準備好 → 選配；大家都選完 → 開打
  if (!N.NET.host || !NETM.room || NETM.playing) return;
  const R = NETM.room, H = roomHumans(R);
  if (R.phase === 'lobby') { if (!roomWhyNot(R) && H.every(s => s.ready)) { R.phase = 'pick'; for (const s of H) s.done = 0; roomPush(); } return; }
  if (R.phase === 'pick' && H.every(s => s.done)) { R.phase = 'play'; roomPush(); N.send('go'); netStart(); }
}
function netPickStart() {
  NETM.picking = true; NETM.step = NETM.room.rules.mode === 'own' ? 0 : 2;
  netUseCfg(cfg().def); buildOnline();
}
function netUseCfg(i) { // 帶入「我的配置」第 i 組（連線當場改的不會寫回去）
  const C = cfg(); NETM.cfgI = Math.min(i, C.list.length - 1);
  const L = cloneLoad(C.list[NETM.cfgI].load);
  if (NETM.room.rules.mode !== 'own') L.gear.racket = SH.equipped(shop, career, 'racket').id; // 公平：球拍只看顏色，用自己現在的
  if (roomKind(NETM.room) === 'double') L.sk = []; // 雙打先不開絕招
  NETM.load = L;
}
function netPlace(a, i, R) { // 第 i 格放在這支手機的哪個角色
  const S = R.slots[i]; a.slot = i; NETM.actors[i] = a; a.posOff = null;
  if (a === me) { a.remote = false; a.netCpu = false; a.human = true; a.netName = '你'; return; }
  const isCpu = S.k === 'c', info = isCpu ? S.sub : S;
  a.netCpu = isCpu; a.remote = !(N.NET.host && isCpu); a.human = a.remote; a.netMan = !isCpu && !!S.man;
  a.netName = isCpu ? (S.sub ? `${S.sub.name}（電腦代打）` : `電腦 ${S.lv} 級`) : S.name;
  const load = !isCpu && S.load ? NL.clean(S.load, netEq()) : null;
  a.netLoad = load && R.rules.mode === 'own' ? load : null; if (a.netLoad && roomKind(R) === 'double') a.netLoad.sk = [];
  a.netLook = load ? NL.lookOf(load) : info && info.look && info.look.col ? info.look : null;
  a.netChar = info ? info.me : null; a.netDye = info && info.look ? info.look.dye ?? null : null; a.netAcc = info && info.look ? info.look.acc || null : null; // 衣服顏色：外觀只用自己買的，所以照房間裡報的
}
function netStart(sync) {
  const R = NETM.room, D = roomKind(R) === 'double';
  NETM.slot = mySlotOf(R); NETM.team = teamOf(NETM.slot);
  if (!NETM.load) NETM.load = R.slots[NETM.slot].load ? NL.clean(R.slots[NETM.slot].load, netEq(), netOwns) : null; // 接回來的人：用房主記著的選配
  const mine = [0, 1].map(k => NETM.team * 2 + k).filter(i => R.slots[i]), mateSlot = mine.find(i => i !== NETM.slot);
  const foes = [0, 1].map(k => (1 - NETM.team) * 2 + k).filter(i => R.slots[i]);
  const lvOf = i => (i !== undefined && R.slots[i] && R.slots[i].k === 'c' ? R.slots[i].lv : 5);
  ensureAudio(); hideOverlays(); stopDrill(); endLesson(); tourOver = false; if (carNow) { carNow = null; loadMe(); } applyBg(); taskUI();
  const ov = { mode: D ? 2 : 1, target: R.rules.target, games: R.rules.games, stamina: R.rules.stamina ? 1 : 0, demo: window.__netAuto ? 1 : 0, hawk: settings.hawk === 2 ? 1 : settings.hawk, growQ: 0, slow: 0, pers: 1, oSpd: 0, oRea: 0, oSta: 0, oAcc: 0, oAtk: 0, mateLv: lvOf(mateSlot), oppLv: lvOf(foes[0]), opp2Lv: lvOf(foes[1]), mateWho: 0 };
  if (!tourKeep) { tourKeep = {}; for (const k in ov) tourKeep[k] = k === 'demo' ? 0 : settings[k]; } else for (const k in ov) if (!(k in tourKeep)) tourKeep[k] = settings[k];
  Object.assign(settings, ov); diffCache.clear();
  NETM.actors = {};
  for (const a of [me, mate, cpu, cpu2]) { a.slot = -1; a.remote = false; a.netCpu = false; a.netName = null; a.netLoad = null; a.netLook = null; a.netDye = null; a.netAcc = null; a.human = a === me; }
  netPlace(me, NETM.slot, R); netPlace(cpu, foes[0], R);
  if (D) { netPlace(mate, mateSlot, R); netPlace(cpu2, foes[1], R); }
  NETM.playing = true; NETM.picking = false; NETM.leaveAsk = 0; NETM.fired = []; NETM.ended = false;
  netRigs(); loadMe(); // 我的球拍換成選的顏色（場館：各看自己買的，2026-12-17 使用者要求）
  homeEl.classList.add('hidden'); netRestart(sync);
}
function netRigs() { // 每個人的角色模型（電腦用 CC0 角色）
  for (const a of Object.values(NETM.actors)) {
    if (a === me) continue;
    const url = a.netChar !== null && a.netChar !== undefined ? charURL(a.netChar) : OPP_MODELS[a.slot % OPP_MODELS.length];
    a.cid = a.netChar !== null && a.netChar !== undefined ? personOf(a.netChar) : (a.slot % OPP_MODELS.length) + 1; // 電腦補位＝CC0 角色（比分板的項目名稱照性別判斷）
    if (a.rigURL !== url) putRig(a, url).catch(() => putRig(a, playerURL).catch(() => {}));
  }
}
function netRestart(sync) {
  NETM.pn = 0; NETM.lastHit = null; NETM.ff = 0; NETM.hits = 0; window.__netLog = [];
  if (NETM.room) for (const s of roomHumans(NETM.room)) s.again = 0;
  restart();
  netServeInit(sync);
  updateScore(); setHint();
}
function netServeInit(sync) { // 發球的人、右區的人：照位置號碼統一（甲隊號碼最小的先發）；接回來的人照房主傳來的
  const R = NETM.room, A = NETM.actors, firstOf = t => [t * 2, t * 2 + 1].find(i => R.slots[i]);
  if (sync) {
    const s = worldPair(sync.sc), g = worldPair(sync.g);
    scores[0] = s[0]; scores[1] = s[1]; games[0] = g[0]; games[1] = g[1]; NETM.pn = sync.pn; midSwitched = !!sync.mid; gameLog.length = 0;
  }
  const srv = A[sync ? sync.srv : firstOf(0)] || me, rc = sync ? sync.rc : [firstOf(0), firstOf(1)];
  serverActor = srv; server = srv.side === me.side ? 0 : 1;
  if (dbl()) { rightCourt[me.side] = A[rc[NETM.team]] || me; rightCourt[-me.side] = A[rc[1 - NETM.team]] || cpu; }
  setupServe();
}
function netAgainCheck() { // 房主：大家都按「再來一場」
  if (!N.NET.host || !online()) return;
  if (roomHumans(NETM.room).every(s => s.again)) { N.send('restart'); netRestart(); roomPush(); }
}
// 比賽中斷（房主離開、斷線）：停在結算畫面
function netEnd(why) {
  if (!NETM) return;
  const was = online();
  netFreeze(false);
  if (!was) { NETM.room = null; NETM.picking = false; NETM.err = why; N.close(true); buildOnline(); return; }
  NETM.playing = false; NETM.ended = true; phase = 'over'; pending = null;
  N.close(true);
  $('#overtext').textContent = why; $('#overscore').innerHTML = `${scores[0]} : ${scores[1]}<p class="dim">比賽中斷，不算輸贏</p>`;
  $('#again').style.display = 'none'; $('#over').classList.remove('hidden');
}
function netLeave() { // 回主選單：斷線、角色換回電腦
  if (!NETM) return;
  N.send('bye');
  setTimeout(() => N.close(), 150);
  const wasPlay = NETM.playing || NETM.ended; NETM.playing = false; NETM = null; netFreeze(false); if (phase === 'netwait') phase = 'point';
  for (const a of [me, mate, cpu, cpu2]) { a.remote = false; a.netCpu = false; a.netName = null; a.netLoad = null; a.netLook = null; a.netDye = null; a.netAcc = null; a.posOff = null; a.slot = -1; a.human = a === me; }
  $('#again').style.display = '';
  if (wasPlay) { loadMe(); applyBg(); skReset(); }
  loadOpponent(); mate.rigURL = cpu2.rigURL = ''; // 對手和雙打的角色換回電腦的
}
// 原本的按鈕：連線時改成連線的做法
{
  const pause0 = $('#pausebtn').onclick, again0 = $('#again').onclick, home0 = $('#overhome').onclick, tohome0 = $('#tohome').onclick;
  $('#pausebtn').onclick = e => { // 連線不能暫停：按兩次離開
    if (!online()) return pause0(e);
    if (performance.now() - NETM.leaveAsk < 3000) { netLeave(); openHome('match'); return; }
    NETM.leaveAsk = performance.now(); $('#banner').textContent = '連線中不能暫停・3 秒內再按一次就離開比賽'; $('#banner').style.color = '#fff';
  };
  $('#again').onclick = e => {
    if (!NETM) return again0(e);
    if (!online()) return;
    const S = NETM.room.slots[NETM.slot], on = S && S.again ? 0 : 1;
    netReq('again', { on }); // 再按一次＝取消
    $('#again').textContent = on ? '等大家…（再按取消）' : '再來一場';
  };
  $('#overhome').onclick = e => { if (NETM) { netLeave(); openHome('match'); return; } home0(e); };
  $('#tohome').onclick = e => { if (NETM) { netLeave(); openHome('match'); return; } tohome0(e); };
}
$('#brkgo').addEventListener('click', () => { if (online()) netReq('brk'); });
document.addEventListener('visibilitychange', () => {
  if (!online()) return;
  const away = document.visibilityState === 'hidden';
  if (N.NET.host) { if (away) hostHold(N.NET.cid, '房主暫時離開了', '回來就會接著打'); else hostRelease(N.NET.cid); }
  else N.send(away ? 'away' : 'back');
});

// 比賽中頂端的連線狀態：延遲（毫秒）、直連或中繼；延遲高會變紅（房主看最慢的那個客人）
const pingEl = document.createElement('div'); pingEl.id = 'netping'; pingEl.className = 'layer'; pingEl.style.display = 'none'; frame.appendChild(pingEl);
setInterval(() => {
  if (!online() || NETM.frozen) { pingEl.style.display = 'none'; return; }
  const h = N.NET.host ? N.hostRtt() : { rtt: N.NET.rtt, route: N.NET.route };
  const ms = Math.round(h.rtt * 1000), jt = N.NET.host ? 0 : Math.round(N.NET.jitter * 1000), rt = h.route === 'relay' ? '・中繼' : h.route === 'direct' ? '・直連' : '';
  pingEl.style.display = ''; pingEl.className = 'layer ' + (ms > 250 || h.route === 'relay' ? 'bad' : ms > 120 ? 'mid' : 'ok');
  pingEl.textContent = ms ? `延遲 ${ms} 毫秒${jt > 30 ? `（抖動 ${jt}）` : ''}${rt}` : '量延遲中…';
}, 1000);
// ---------- 大廳：兩隊四格 ----------
const NR = { target: [[11, '11 分'], [15, '15 分'], [21, '21 分']], games: [[1, '一局'], [3, '三戰兩勝']], stamina: [[1, '開'], [0, '關']], mode: [['fair', '公平'], ['own', '各自配']] };
const NR_T = { target: '分數', games: '局數', stamina: '體力', mode: '能力' };
function buildOnline() {
  const el = $('#nbody'); if (!el) return;
  const st = N.NET.st, M = NETM;
  const err = M && M.err ? `<p class="nerr">${escH(M.err)}</p>` : st === 'error' ? `<p class="nerr">${escH(N.NET.err)}</p>` : '';
  if (!M || st === 'idle' || st === 'error' || (st === 'closed' && !M.room)) {
    el.innerHTML = `<div class="ncard"><h4>開房間</h4><p>拿到一個 4 位數房號，傳連結給朋友（LINE 也可以），他點了就會進來。最多 4 個人，可以打雙打。</p><button class="btn main" data-n="host">開房間</button></div>
<div class="ncard"><h4>加入朋友的房間</h4><p>輸入朋友給你的房號。</p><div class="njoin"><input id="ncode" inputmode="numeric" maxlength="4" placeholder="0000" value="${escH((M && M.code) || ROOM_Q || '')}"><button class="btn main" data-n="join">加入</button></div>${err}</div>
<p class="nst">每支手機都要連網路。連不上的話，試試改用手機網路（有些學校、公司的 Wi-Fi 會擋）。<br>連線時沒有慢動作輔助（大家的時間要一樣快），也不能暫停。<br>連線對打不算經驗和遊戲幣，純粹跟朋友打著玩。</p>`;
    return;
  }
  if (st === 'opening' || st === 'joining' || !M.room) { el.innerHTML = `<div class="ncard"><h4>${st === 'opening' ? '開房間中…' : `連到房間 ${escH(N.NET.code)}…`}</h4><p>${M.waitBack ? '重新連上了，這一分打完就接回你的位置。' : '大約幾秒鐘。'}</p><button class="btn" data-n="cancel">取消</button>${err}</div>`; return; }
  if (M.picking) { buildPick(el); return; }
  const R = M.room, host = N.NET.host, why = roomWhyNot(R), kind = roomKind(R);
  const me0 = R.slots[M.slot] || {};
  const card = i => {
    const S = R.slots[i];
    if (!S) return `<div class="nslot empty"><span class="nnm">空位</span><div class="nact">${M.slot !== i ? `<button data-seat="${i}">坐這裡</button>` : ''}${host ? `<button data-addcpu="${i}">放電腦</button>` : ''}</div></div>`;
    if (S.k === 'c') return `<div class="nslot cpu"><span class="nnm">電腦 ${S.lv} 級</span>${host ? `<div class="nact">${R.cpuSame ? '' : `<button data-lv="${i}" data-d="-1" ${S.lv <= 1 ? 'disabled' : ''}>−</button><button data-lv="${i}" data-d="1" ${S.lv >= 10 ? 'disabled' : ''}>＋</button>`}<button data-rmcpu="${i}">拿掉</button></div>` : ''}</div>`;
    return `<div class="nslot ${S.ready ? 'ok' : ''} ${i === M.slot ? 'me' : ''}"><span class="nnm">${escH(S.name)}${i === M.slot ? '（你）' : ''}</span><span class="tag2">${S.ready ? '準備好了' : '還沒準備'}</span></div>`;
  };
  const teams = [0, 1].map(t => `<div class="nteam"><b>${t ? '乙隊' : '甲隊'}</b>${card(t * 2)}${card(t * 2 + 1)}</div>`).join('<span class="nvs">VS</span>');
  const seg = k => `<div class="nseg">${NR[k].map(([v, t]) => `<button data-nr="${k}" data-v="${v}" class="${R.rules[k] === v ? 'on' : ''}" ${!host ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;
  const hasCpu = R.slots.some(s => s && s.k === 'c');
  const cpuRow = host ? `<div class="nrow"><span>電腦等級<small>${R.cpuSame ? '全部電腦同一個等級' : '每個電腦各自設（在上面的格子調）'}</small></span><div class="nseg">${R.cpuSame ? `<button data-cpulv="-1" ${R.cpuLv <= 1 ? 'disabled' : ''}>−</button><button disabled class="on">${R.cpuLv} 級</button><button data-cpulv="1" ${R.cpuLv >= 10 ? 'disabled' : ''}>＋</button>` : ''}<button data-cpusame="1" class="${R.cpuSame ? 'on' : ''}">都一樣</button></div></div>` : hasCpu ? `<div class="nrow"><span>電腦等級<small>房主決定</small></span><span>${R.cpuSame ? `${R.cpuLv} 級` : '各自設'}</span></div>` : '';
  el.innerHTML = `<div class="ncard ncode-row"><div><small>房號</small><b class="ncode s">${escH(N.NET.code)}</b></div>${host ? '<button class="btn main" data-n="share">分享連結</button>' : ''}</div>
<div class="nkind ${why ? 'bad' : ''}">${why || (kind === 'double' ? '雙打 2 對 2' : '單打 1 對 1')}</div>
<div class="nteams">${teams}</div>
<p class="nst">點空位就可以換邊${host ? '；沒人的位置可以放電腦' : ''}。</p>
<div class="ncard"><h4>規則${host ? '' : '（房主決定）'}</h4>${['target', 'games', 'stamina', 'mode'].map(k => `<div class="nrow"><span>${NR_T[k]}${k === 'mode' ? `<small>公平＝標準手感；各自配＝都 50 級，各自選${kind === 'double' ? '（雙打沒有絕招）' : ''}</small>` : ''}</span>${seg(k)}</div>`).join('')}${cpuRow}</div>
<button class="btn main" data-n="ready" style="width:100%">${me0.ready ? '已準備（再按取消）' : '準備'}</button>
<p class="nst">所有人都按「準備」就進到選配。${N.NET.rtt && !host ? `延遲 ${Math.round(N.NET.rtt * 1000)} 毫秒${N.NET.route === 'relay' ? '・繞中繼（較慢）' : N.NET.route === 'direct' ? '・直連' : ''}` : ''}</p>
<button class="btn" data-n="cancel" style="width:100%;margin-top:8px">${host ? '關掉房間' : '離開房間'}</button>${err}`;
}
$('#nbody').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (NETM && NETM.picking && netPickClick(b)) return;
  const d = b.dataset, R = NETM && NETM.room, host = N.NET.host;
  if (R && host) { // 房主管房間
    if (d.nr) { const k = d.nr; R.rules[k] = k === 'mode' ? d.v : Number(d.v); resetReady(R); roomPush(); return; }
    if (d.addcpu !== undefined) { R.slots[+d.addcpu] = { k: 'c', lv: R.cpuLv }; resetReady(R); roomPush(); return; }
    if (d.rmcpu !== undefined) { R.slots[+d.rmcpu] = null; resetReady(R); roomPush(); return; }
    if (d.cpulv) { R.cpuLv = clamp(R.cpuLv + Number(d.cpulv), 1, 10); for (const s of R.slots) if (s && s.k === 'c') s.lv = R.cpuLv; roomPush(); return; }
    if (d.cpusame) { R.cpuSame = R.cpuSame ? 0 : 1; if (R.cpuSame) for (const s of R.slots) if (s && s.k === 'c') s.lv = R.cpuLv; roomPush(); return; }
    if (d.lv !== undefined) { const s = R.slots[+d.lv]; if (s && s.k === 'c') s.lv = clamp(s.lv + Number(d.d), 1, 10); roomPush(); return; }
  }
  if (R && d.seat !== undefined) { netReq('seat', { slot: +d.seat }); return; }
  const n = d.n; if (!n) return;
  if (n === 'host') { NETM = netNew(); buildOnline(); await N.host(N_HANDLERS); if (N.NET.st === 'waiting') { NETM.room = roomNew(); roomApply(NETM.room); } buildOnline(); }
  if (n === 'join') {
    const code = ($('#ncode').value || '').replace(/\D/g, '');
    if (code.length !== 4) { NETM = netNew(); NETM.err = '房號是 4 個數字'; buildOnline(); return; }
    NETM = netNew(); NETM.code = code; buildOnline(); await N.join(code, N_HANDLERS); buildOnline();
  }
  if (n === 'cancel') { N.send('bye'); setTimeout(() => N.close(), 100); NETM = null; for (const a of [cpu, mate, cpu2]) { a.netLook = null; a.netDye = null; a.netAcc = null; } loadOpponent(); mate.rigURL = cpu2.rigURL = ''; buildOnline(); }
  if (n === 'share') {
    const url = `${/github\.io$/.test(location.hostname) ? location.origin + location.pathname : 'https://yoe2318.github.io/badminton-story/'}?room=${N.NET.code}`, text = `來跟我打羽球物語！房號 ${N.NET.code}`; // 私人版開的房間：朋友用正式版的網址加入
    try { if (navigator.share) await navigator.share({ title: '羽球物語', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); b.textContent = '已複製連結'; } } catch (e2) {}
  }
  if (n === 'ready' && R) { const S = R.slots[NETM.slot]; netReq('ready', { on: S && S.ready ? 0 : 1 }); }
});
// ---------------- 選配（開打前；公平只有外觀，各自配多能力和裝備） ----------------
const PICK_T = ['能力', '裝備和絕招', '外觀'];
const PICK_ICON = '<svg class="i" viewBox="0 0 24 24"><path d="M4 7h4l8 10h4M16 7h4M4 17h4l2.5-3M17 4l3 3-3 3M17 14l3 3-3 3"/></svg>';
// 一頁選配的內容（連線選配和「球員」分頁編輯共用）：step 0＝能力、1＝裝備和絕招、2＝外觀
function pickBodyHTML(L, step, own, locked, noSk) {
  const rnd = `<button class="nrnd" data-rnd="step" ${locked ? 'disabled' : ''}>${PICK_ICON}這頁隨機</button>`;
  const pre = `<div class="nsec">推薦配法（按了套用點數、${noSk ? '' : '絕招、'}裝備）</div><div class="npre">${NL.PRESETS.map(p => `<button data-pre="${p.id}" ${locked ? 'disabled' : ''}><b>${p.t}</b><small>${p.d}</small></button>`).join('')}</div>`;
  if (step === 0) {
    const left = NL.POINTS - NL.used(L.pts);
    return `<div class="ncard"><div class="npick-h"><h4>能力點數　<span class="nleft">還有 ${left} 點</span></h4>${rnd}</div><p>每項 0～20，10 點＝快速比賽的手感。${noSk ? '' : '點到 20 才能帶那項的絕招。'}</p>${pre}${GR.ABIL.map(a => `<div class="nab"><span>${a.t}<small>${a.what}</small></span><button data-pt="${a.k}" data-d="-1" ${locked || L.pts[a.k] <= 0 ? 'disabled' : ''}>−</button><b class="${L.pts[a.k] >= 20 ? 'full' : ''}">${L.pts[a.k]}</b><button data-pt="${a.k}" data-d="1" ${locked || L.pts[a.k] >= 20 || left <= 0 ? 'disabled' : ''}>＋</button></div>`).join('')}</div>`;
  }
  if (step === 1) {
    const gear = NL.GEAR.map(kind => `<div class="nsec">${SH.KINDS.find(x => x[0] === kind)[1]}</div><div class="ngrid">${SH.ITEMS.filter(i => i.kind === kind).map(i => `<button data-gear="${kind}" data-id="${i.id}" class="${L.gear[kind] === i.id ? 'on' : ''}" ${locked ? 'disabled' : ''}>${SH.thumb(i, { col: NL.lookOf(L).col, face: NL.lookOf(L).face, base: NL.lookOf(L).col })}<span>${i.t}</span></button>`).join('')}</div><div class="nfx">${SH.fxList(kind === 'string' ? SH.stringFx(SH.BY[L.gear[kind]], L.pts.pow) : SH.BY[L.gear[kind]].fx).map(f => `<i class="${f.good ? 'up' : 'dn'}">${f.t}</i>`).join('') || '<i>沒有偏向</i>'}</div>`).join('');
    const ck = SK.comboKey(L.sk);
    const sk = noSk ? '<div class="nsec">絕招：雙打先不開</div>' : `<div class="nsec">絕招（選 ${SK.SLOTS} 個；要把那一項點到 20）</div><div class="nsk">${SK.IDS.map(k => { const S = SK.SKILLS[k], ok = SK.awake(L.pts, k); return `<button data-sk="${k}" class="${L.sk.includes(k) ? 'on' : ''}" ${locked || !ok ? 'disabled' : ''} style="--c:${S.col}"><b>${S.t}</b><small>${ok ? S.d : `${GR.ABIL.find(a => a.k === k).t} 要 20 點`}</small></button>`; }).join('')}</div>${ck ? `<div class="ncombo">聯合技「${SK.COMBOS[ck].t}」（${SK.COMBOS[ck].when}）：${SK.COMBOS[ck].d}</div>` : ''}`;
    return `<div class="ncard"><div class="npick-h"><h4>裝備和絕招</h4>${rnd}</div><p>全部開放，大家條件一樣。</p>${gear}${sk}</div>`;
  }
  const racket = own ? '' : `<div class="nsec">球拍（只看顏色）</div><div class="ngrid">${SH.ITEMS.filter(i => i.kind === 'racket' && netOwns(i)).map(i => `<button data-gear="racket" data-id="${i.id}" class="${L.gear.racket === i.id ? 'on' : ''}" ${locked ? 'disabled' : ''}>${SH.thumb(i, { col: i.col, face: 0xe8e8e8, base: i.col })}<span>${i.t}</span></button>`).join('')}</div>`;
  const parts = NL.LOOK.map(kind => `<div class="nsec">${SH.KINDS.find(x => x[0] === kind)[1]}</div><div class="ngrid">${SH.ITEMS.filter(i => i.kind === kind && netOwns(i)).map(i => `<button data-look="${kind}" data-id="${i.id}" class="${L.look[kind] === i.id ? 'on' : ''}" ${locked ? 'disabled' : ''}>${SH.thumb(i, { col: NL.lookOf(L).col, face: NL.lookOf(L).face, base: NL.lookOf(L).col })}<span>${i.t}</span></button>`).join('')}</div>`).join('');
  return `<div class="ncard"><div class="npick-h"><h4>外觀</h4>${rnd}</div><p>只能選自己買過的。外觀不影響能力。</p>${racket}${parts}</div>`;
}
// 選配上的按鈕：改 L（能力、裝備、絕招、外觀、推薦、隨機）；有處理到就回傳 true
function loadClick(L, d, own, step, noSk) {
  if (d.pt) { const v = L.pts[d.pt] + Number(d.d); if (v >= 0 && v <= 20 && NL.used(L.pts) + Number(d.d) <= NL.POINTS) { L.pts[d.pt] = v; L.sk = noSk ? [] : SK.clean(L.sk, L.pts); } return true; }
  if (d.gear) { L.gear[d.gear] = d.id; return true; }
  if (d.look) { L.look[d.look] = d.id; return true; }
  if (d.sk) { if (L.sk.includes(d.sk)) L.sk = L.sk.filter(k => k !== d.sk); else L.sk = [...L.sk, d.sk].slice(-SK.SLOTS); return true; }
  if (d.pre) { NL.applyPreset(L, d.pre, noSk); return true; }
  if (d.rnd || d.n === 'allrnd') {
    const all = d.n === 'allrnd';
    if (own && (all || step === 0)) { L.pts = NL.randomPts(); L.sk = noSk ? [] : NL.randomSk(L.pts); }
    if (own && (all || step === 1)) { L.gear = NL.randomGear(); L.sk = noSk ? [] : NL.randomSk(L.pts); }
    if (all || step === 2) { L.look = NL.randomLook(netOwns); if (!own) { const rs = SH.ITEMS.filter(i => i.kind === 'racket' && netOwns(i)); L.gear.racket = rs[Math.floor(Math.random() * rs.length)].id; } }
    return true;
  }
  return false;
}
function buildPick(el) {
  const M = NETM, L = M.load, R = M.room, own = R.rules.mode === 'own', locked = !!(R.slots[M.slot] || {}).done, C = cfg(), noSk = roomKind(R) === 'double';
  const steps = own ? [0, 1, 2] : [2];
  const head = `<div class="npick-top">${steps.map((s, i) => `<button data-step="${s}" class="${M.step === s ? 'on' : ''}">${own ? i + 1 + '. ' : ''}${PICK_T[s]}</button>`).join('')}</div>`;
  const who = `<div class="npickwho">${roomHumans(R).map(h => `<span class="${h.done ? 'ok' : ''}">${escH(h.cid === N.NET.cid ? '你' : h.name)}・${h.done ? '選好了' : '選配中'}</span>`).join('')}</div>`;
  const cfgRow = `<div class="ncfg"><span>我的配置</span>${C.list.map((c, i) => `<button data-cfg="${i}" class="${M.cfgI === i ? 'on' : ''}" ${locked ? 'disabled' : ''}>${escH(c.name)}</button>`).join('')}<button class="nsave" data-n="savecfg" ${locked ? 'disabled' : ''}>存回「${escH(C.list[M.cfgI] ? C.list[M.cfgI].name : '')}」</button></div>`;
  const at = steps.indexOf(M.step), nextS = steps[at + 1];
  el.innerHTML = `${who}${cfgRow}${head}${pickBodyHTML(L, M.step, own, locked, noSk)}<div class="npick-foot"><button class="btn" data-n="allrnd" ${locked ? 'disabled' : ''}>全部隨機</button>${nextS !== undefined ? `<button class="btn main" data-step="${nextS}">下一步：${PICK_T[nextS]}</button>` : ''}<button class="btn main" data-n="done">${locked ? '已完成（再按取消）' : '完成'}</button></div><p class="nst">已經帶入「${escH(C.list[M.cfgI] ? C.list[M.cfgI].name : '')}」，不想改直接按「完成」。</p><button class="btn" data-n="unpick" style="width:100%;margin-top:8px">回到房間</button>`;
}
function netPickClick(b) {
  const M = NETM, L = M.load, R = M.room, own = R.rules.mode === 'own', d = b.dataset, S = R.slots[M.slot] || {}, noSk = roomKind(R) === 'double';
  if (d.step !== undefined) { M.step = +d.step; buildOnline(); return true; }
  if (d.cfg !== undefined) { if (!S.done) netUseCfg(+d.cfg); buildOnline(); return true; }
  if (d.n === 'savecfg') { const C = cfg(); if (C.list[M.cfgI]) { C.list[M.cfgI].load = cloneLoad(L); netCfgSave(); b.textContent = '已存回'; } return true; }
  if (d.n === 'done') { netReq('done', { on: S.done ? 0 : 1, load: L, man: !!settings.skMode && !window.__netAuto }); return true; } // 手按還是自動：對手的反應型絕招是在擊球那一方的手機決定的
  if (d.n === 'unpick') { netReq('unpick'); return true; }
  if (S.done || !loadClick(L, d, own, M.step, noSk)) return false;
  buildOnline(); return true;
}
// ---------------- 「球員」分頁：連線配置（先看再編輯） ----------------
let cfgEdit = null; // { i, L, step, name, isNew }
function buildCfg() {
  const el = $('#cfgbox'); if (!el) return;
  const C = cfg();
  if (!cfgEdit) {
    el.innerHTML = C.list.map((c, i) => `<div class="cfgrow"><div class="grow"><b>${escH(c.name)}${i === C.def ? '<span class="cdef">預設</span>' : ''}</b><small>${cfgSum(c.load)}</small></div><button class="btn sub" data-cf="edit" data-i="${i}">編輯</button></div>`).join('')
      + (C.list.length < NETCFG_MAX ? '<button class="cfgadd" data-cf="add">＋ 新增一組</button>' : '')
      + '<p class="dim" style="margin:8px 0 0">連線「各自配」時一進選配就帶入預設那組，直接按「完成」就能開打；公平模式只用外觀。</p>';
    return;
  }
  const E = cfgEdit;
  el.innerHTML = `<div class="cfgname"><input id="cfgname" maxlength="12" value="${escH(E.name)}" aria-label="配置名稱"><button class="btn sub" data-cf="def" ${C.def === E.i && !E.isNew ? 'disabled' : ''}>${C.def === E.i && !E.isNew ? '已是預設' : '設為預設'}</button></div>`
    + `<div class="npick-top">${[0, 1, 2].map(s => `<button data-cf="step" data-s="${s}" class="${E.step === s ? 'on' : ''}">${s + 1}. ${PICK_T[s]}</button>`).join('')}</div>`
    + pickBodyHTML(E.L, E.step, true, false)
    + `<div class="npick-foot"><button class="btn" data-cf="cancel">取消</button>${C.list.length > 1 && !E.isNew ? '<button class="btn" data-cf="del">刪除</button>' : ''}<button class="btn main" data-cf="save">儲存</button></div>`;
}
$('#cfgbox').addEventListener('input', e => { if (e.target.id === 'cfgname' && cfgEdit) cfgEdit.name = e.target.value.slice(0, 12); });
$('#cfgbox').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const C = cfg(), d = b.dataset, E = cfgEdit;
  if (d.cf === 'edit') cfgEdit = { i: +d.i, L: cloneLoad(C.list[+d.i].load), step: 0, name: C.list[+d.i].name };
  else if (d.cf === 'add') cfgEdit = { i: C.list.length, L: cloneLoad(C.list[C.def].load), step: 0, name: `配置 ${C.list.length + 1}`, isNew: true };
  else if (!E) return;
  else if (d.cf === 'step') E.step = +d.s;
  else if (d.cf === 'cancel') cfgEdit = null;
  else if (d.cf === 'def') { E.makeDef = true; b.disabled = true; b.textContent = '儲存後設為預設'; return; }
  else if (d.cf === 'del') { if (b.dataset.sure) { C.list.splice(E.i, 1); if (C.def >= C.list.length || C.def === E.i) C.def = 0; else if (C.def > E.i) C.def--; netCfgSave(); cfgEdit = null; } else { b.dataset.sure = 1; b.textContent = '確定刪除？'; return; } }
  else if (d.cf === 'save') {
    const item = { name: (E.name || '').trim().slice(0, 12) || `配置 ${E.i + 1}`, load: NL.clean(E.L, netEq(), netOwns) };
    if (E.isNew) C.list.push(item); else C.list[E.i] = item;
    if (E.makeDef) C.def = E.isNew ? C.list.length - 1 : E.i;
    netCfgSave(); cfgEdit = null;
  }
  else if (!loadClick(E.L, d, true, E.step)) return;
  buildCfg();
});
// ---------------- 作弊碼（2026-12-17 使用者要求）：LV50＝真的把經驗加到 50 級 ----------------
let cheatAsk = 0;
$('#cheatgo').onclick = () => {
  const msg = $('#cheatmsg'), code = ($('#cheatin').value || '').trim().toUpperCase(), L = growLv();
  const say = (t, bad) => { msg.textContent = t; msg.style.color = bad ? 'var(--hl)' : ''; };
  if (SBX) return say('試用模式裡不能用（試用本來就是 50 級）', 1);
  if (code !== 'LV50') { cheatAsk = 0; $('#cheatgo').textContent = '使用'; return say(code ? '沒有這個作弊碼' : '先輸入作弊碼', 1); }
  if (L.lv >= GR.MAX_LV) return say('已經滿級了');
  if (!cheatAsk || performance.now() - cheatAsk > 5000) { cheatAsk = performance.now(); $('#cheatgo').textContent = '確定？'; return say('經驗和遊戲幣會真的加上去、收不回來。5 秒內再按一次「確定？」', 1); }
  cheatAsk = 0; $('#cheatgo').textContent = '使用';
  let full = 0; for (let lv = 1; lv < GR.MAX_LV; lv++) full += GR.need(lv); // 升到 50 級總共要的經驗
  const cur = GR.total(grow) + AC.xpOf(ach.got) + DY.totals(daily.days).xp, add = Math.max(0, full - cur);
  grow.xp[DEV] = (Number(grow.xp[DEV]) || 0) + add; saveGrow(false); achCheck(); growDot(); buildGrow();
  $('#cheatin').value = ''; say(`升到 50 級！加了 ${add.toLocaleString()} 經驗，到「能力」分配 100 點`);
  toastQ.push(`<svg class="medal t2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg><div><small>作弊碼 LV50</small><b>升到 50 級</b></div>`); toastNext();
};
$('#nopen').onclick = () => { netFrom = 'match'; showTab('online'); };
$('#nopen2').onclick = () => { netFrom = 'events'; showTab('online'); };
$('#nback').onclick = () => showTab(netFrom);
if (ROOM_Q) { try { history.replaceState(null, '', location.pathname); } catch (e) {} setTimeout(() => { showTab('online'); NETM = netNew(); NETM.code = ROOM_Q; buildOnline(); N.join(ROOM_Q, N_HANDLERS).then(buildOnline); }, 300); } // 點朋友的連結進來：直接加入
// 測試用：畫面上看到的球和對手的位置（跟 render 一樣算）
const dispBall = () => { const p = shuttle.p; if (!visOff) return { x: p.x, y: p.y, z: p.z }; const k = Math.max(0, 1 - (performance.now() - visOff.t) / (window.__netSm || 300)); return { x: p.x + visOff.x * k, y: p.y + visOff.y * k, z: p.z + visOff.z * k }; };
const dispFoe = () => { const p = cpu.pos, o = cpu.posOff; if (!o) return { x: p.x, z: p.z }; const k = Math.max(0, 1 - (performance.now() - o.t) / (window.__netSm || 300)); return { x: p.x + o.x * k, z: p.z + o.z * k }; };
let jmpPrev = null;
function jumpSample(dt) { // 這一格看到的位移比正常的飛行／跑步多出多少（公尺）
  if (!online() || (phase !== 'rally' && phase !== 'netwait')) { jmpPrev = null; return; }
  const b = dispBall(), f = dispFoe(), J = (NETM.jmp ||= { ball: [], foe: [] });
  if (jmpPrev) {
    const sp = Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z);
    J.ball.push(Math.max(0, Math.hypot(b.x - jmpPrev.b.x, b.y - jmpPrev.b.y, b.z - jmpPrev.b.z) - sp * dt - 0.03));
    J.foe.push(Math.max(0, Math.hypot(f.x - jmpPrev.f.x, f.z - jmpPrev.f.z) - 9 * dt - 0.02));
  }
  jmpPrev = { b, f };
}
let pumpT = 0;
window.__net = { N, NL, cfg, get cfgEdit() { return cfgEdit; }, get sk() { return { mine: mSk, foe: cSk, gv: k => [gv(me, k), gv(cpu, k)], boss: bossSk, own: netOwn() }; }, get m() { return NETM; }, get who() { return actors.map(a => ({ slot: a.slot, name: netNameOf(a), side: a.side, remote: !!a.remote, cpu: !!a.netCpu, auto: auto(a) })); }, build: buildOnline, start: netStart, leave: netLeave, pump: on => { pumpT = on ? 1 : 0; window.__recording = !!on; if (!on) return; let lastP = performance.now(), acc2 = 0; const ch = new MessageChannel(); ch.port1.onmessage = () => { if (!pumpT) return; const t = performance.now(); if (t - lastP >= 8) { const dt = Math.min(0.25, (t - lastP) / 1000); lastP = t; if (!(NETM && NETM.frozen)) { acc2 += dt; let g = 0; while (acc2 >= DT && g++ < 240) { fixed(); acc2 -= DT; } jumpSample(dt); } } ch.port2.postMessage(0); }; ch.port2.postMessage(0); } }; // 測試用（pump：背景分頁的 requestAnimationFrame 和計時器都會被壓慢，測試改用 MessageChannel 推）

// ---------------- 新手引導（企劃 §13.11，2026-12-04）：第一次開遊戲時，從下方一步一步把操作設好，最後接到新手訓練第 1 課 ----------------
// 第二版（2027-01-02 使用者：希望新手引導做得完善一點）：一開始就打球。球飛到打得到的地方會停住等你，旁邊的手指示範怎麼滑，滑對了才飛出去；
// 然後照你的手校正、選視角，跟教練打一場先拿 3 分的小比賽。回主選單後還有「新手任務」接著帶。
const onbEl = document.createElement('div'); onbEl.id = 'onb'; onbEl.className = 'hidden'; frame.appendChild(onbEl);
const gTalk = document.createElement('div'); gTalk.id = 'gtalk'; gTalk.className = 'hidden'; frame.appendChild(gTalk);
const gHand = document.createElement('div'); gHand.id = 'ghand'; gHand.className = 'hidden'; frame.appendChild(gHand);
gHand.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 11V5.5a1.6 1.6 0 0 1 3.2 0V10l5.6 1.1c1.2.3 2 1.3 1.9 2.5l-.5 4.6c-.2 1.7-1.6 2.9-3.3 2.9h-3.4c-1 0-2-.5-2.6-1.3L5.6 14.700c-.5-.7-.3-1.700.4-2.1.6-.400 1.300-.3 1.800.200z"/></svg>';
{ const st = document.createElement('style'); st.textContent = `
  #gtalk { position:absolute; z-index:9; left:10px; right:10px; top:calc(10px + env(safe-area-inset-top)); background:var(--panel); color:var(--ink); border-radius:16px; padding:12px 14px; box-shadow:0 6px 24px #0004; pointer-events:none; } #gtalk.hidden, #ghand.hidden { display:none; }
  #gtalk .gt { display:flex; align-items:center; justify-content:space-between; font-size:13px; color:var(--dim); } #gtalk .gt button { font:inherit; font-size:13px; color:var(--dim); background:transparent; border:0; padding:6px 0 6px 16px; pointer-events:auto; }
  #gtalk p { margin:2px 0 0; font-size:18px; line-height:1.5; font-weight:700; } #gtalk p b { color:var(--accent); } #gtalk.ok { background:#eefaf3; } #gtalk.ok p { color:var(--good); } #gtalk.no p { color:var(--hl); }
  #gtalk .gd { display:flex; gap:8px; margin-top:8px; } #gtalk .gd i { width:22px; height:6px; border-radius:3px; background:#dfe5ec; } #gtalk .gd i.on { background:var(--good); }
  #ghand { position:absolute; z-index:8; left:50%; top:80%; width:66px; height:66px; margin:-10px 0 0 -26px; pointer-events:none; } #ghand svg { width:100%; height:100%; fill:#fff; stroke:#1b2430; stroke-width:1.1; stroke-linejoin:round; filter:drop-shadow(0 3px 5px #0006); }
  #ghand::before { content:""; position:absolute; left:14px; top:4px; width:22px; height:22px; margin:-4px; border-radius:50%; background:#fff9; }
  @keyframes gup { 0% { transform:translateY(40px); opacity:0; } 15% { opacity:1; } 60% { transform:translate(var(--gx,0),-110px); opacity:1; } 80%,100% { transform:translate(var(--gx,0),-120px); opacity:0; } }
  @keyframes gdown { 0% { transform:translateY(-110px); opacity:0; } 15% { opacity:1; } 60% { transform:translateY(40px); opacity:1; } 80%,100% { transform:translateY(46px); opacity:0; } }
  @keyframes gtap { 0%,100% { transform:translateY(-20px) scale(1); opacity:1; } 45% { transform:translateY(-20px) scale(.78); } 60% { transform:translateY(-20px) scale(1); } }
  #ghand.up { animation:gup 1.3s ease-in-out infinite; } #ghand.fast { animation-duration:.9s; } #ghand.down { animation:gdown 1.3s ease-in-out infinite; } #ghand.tap { animation:gtap .9s ease-in-out infinite; }
  @media (prefers-reduced-motion:reduce) { #ghand { animation-duration:3s !important; } }
  .nbcard { border:1px solid var(--line); border-radius:14px; background:var(--panel); padding:12px 14px 6px; margin-bottom:10px; } .nbhead { display:flex; align-items:center; gap:10px; } .nbhead b { flex:1; font-size:16px; } .nbhead span { font-size:13px; color:var(--dim); font-variant-numeric:tabular-nums; } .nbhead button { font:inherit; font-size:13px; color:var(--dim); background:transparent; border:0; padding:6px 0 6px 8px; }
  .nbbar { height:5px; border-radius:3px; background:var(--line); margin:8px 0 4px; overflow:hidden; } .nbbar i { display:block; height:100%; background:var(--good); }
  .nbrow { display:flex; align-items:center; gap:10px; width:100%; min-height:44px; font:inherit; font-size:15px; text-align:left; color:var(--ink); background:transparent; border:0; border-top:1px solid var(--line); padding:8px 0; } .nbrow:first-of-type { border-top:0; } .nbrow .k { flex:none; width:20px; height:20px; border-radius:50%; border:2px solid var(--line); display:grid; place-items:center; font-size:12px; color:#fff; } .nbrow.ok .k { background:var(--good); border-color:var(--good); } .nbrow.ok { color:var(--dim); } .nbrow .g { flex:1; } .nbrow small { display:block; font-size:12px; color:var(--dim); }
  #dcard:empty { display:none; } body:has(#pause:not(.hidden)) :is(#gtalk, #ghand) { display:none; }
  .nbrow + .nboff { border-top:1px solid var(--line); } .nboff { width:100%; min-height:42px; font:inherit; font-size:13px; color:var(--dim); background:none; border:0; }`; document.head.appendChild(st); }
const GS = { // 邊打邊學的五關。dir＝要怎麼滑、y＝球掉到多高時停住、ok＝打對了沒
  up: { t: '往上滑', say: '球停住等你了。<b>手指往上滑</b>，把球打到對面後場。', live: '這次球不停。圈亮起來就<b>往上滑</b>。', dir: 'up', feed: 'lift', y: 3.25, n: 2 },
  down: { t: '往下滑', say: '換<b>往下滑</b>：輕輕放到對面網前，讓對手跑。', live: '再一次。圈亮起來就<b>往下滑</b>。', dir: 'down', feed: 'lift', y: 3.0, n: 2 },
  tap: { t: '點一下', say: '這球又快又低，來不及滑。<b>點一下</b>就擋回去。', live: '再一次，球到身邊就<b>點一下</b>。', dir: 'tap', feed: 'smash', y: 1.7, n: 2 },
  side: { t: '打左右', say: ['往哪邊滑，球就飛哪邊。<b>往右上滑</b>。', '換<b>往左上滑</b>。'], dir: 'up', side: [1, -1], feed: 'lift', y: 3.0, n: 2 },
  smash: { t: '殺球', say: '圈變<b>紅色</b>就是殺球點。<b>往上快快滑</b>！', live: '自己抓時機：等圈變<b>紅色</b>，再往上快快滑。', dir: 'up', feed: 'lift', y: 2.62, n: 2, smash: 1 },
};
const ONB = ['hi', 'up', 'down', 'tap', 'side', 'smash', 'cal', 'view', 'match', 'end'], ONB_T = ['打個招呼', '往上滑', '往下滑', '點一下', '打左右', '殺球', '照你的手', '視角聲音', '小比賽', '完成'];
let onbStep = 0, gOn = false, gTouched = false, gWaitAt = 0, gMini = null, gHold = false, gTimer = 0;
const onbGet = () => { try { return JSON.parse(localStorage.getItem('bm-guide') || 'null') || {}; } catch (e) { return {}; } };
const onbPut = o => { nb = { ...nb, ...o }; if (!SBX) try { localStorage.setItem('bm-guide', JSON.stringify(nb)); } catch (e) {} };
let nb = onbGet(); // { step：引導做到哪、on：要不要顯示新手任務、done：{…}、tips：{…} }
const onbNeed = () => { try { if (localStorage.getItem('bm-onb')) return false; } catch (e) {} return !SBX && doneSet.size === 0 && GR.total(grow) === 0; };
const inG = () => !!(lesson && lesson.G);
function onbStart() {
  openHome('match'); homeEl.classList.add('hidden');
  gOn = true; onbGo(0);
}
function guideOff() { clearTimeout(gTimer); gHold = false; gMini = null; gTalk.classList.add('hidden'); gHand.classList.add('hidden'); onbEl.classList.add('hidden'); gOn = false; if (gKeep) { Object.assign(settings, gKeep); gKeep = null; diffCache.clear(); applyMode(); syncSettingsUI(); setTimeout(() => { if (!gOn) restart(); }, 0); } }
function onbEnd(to) {
  try { if (!SBX) localStorage.setItem('bm-onb', String(Date.now())); } catch (e) {}
  onbPut({ step: 0, on: nb.off ? 0 : 1 }); openHome(to || 'match'); nbBuild();
}
function onbGo(k) { // 換到第幾步
  clearTimeout(gTimer); onbStep = clamp(k, 0, ONB.length - 1); const id = ONB[onbStep]; gHold = false; gHand.classList.add('hidden'); gTalk.classList.add('hidden');
  if (onbStep) onbPut({ step: onbStep });
  if (GS[id]) { onbEl.classList.add('hidden'); guidePlay(id); return; }
  if (id === 'match' && gMini && gMini.on) return;
  endLesson(); if (gKeep && id === 'end') { Object.assign(settings, gKeep); gKeep = null; diffCache.clear(); applyMode(); syncSettingsUI(); }
  settings.demo = 1; restart(); updateScore(); setHint(); // 卡片後面放電腦示範：換視角時看得到
  onbEl.classList.remove('hidden'); onbShow();
}
function guidePlay(id) { // 開始一關
  settings.demo = 0; if (!lesson) dropBreak(); lesson = { i: -2, count: 0, miss: 0, G: { ...GS[id], id, hint: '' } }; applyMode();
  $('#score').style.display = 'none'; $('#lessonbar').style.display = 'none'; $('#banner').textContent = ''; $('#ailabel').textContent = ''; $('#lessonmsg').textContent = ''; setHint();
  phase = 'feed'; phaseT = simT + 0.9; me.plan = cpu.plan = null; pending = null; me.coolUntil = 0; gTouched = false; guideSay();
}
const gCold = () => inG() && (lesson.count === 0 || lesson.miss >= 2 || !!lesson.G.side); // 這一球要不要停住等：第一球、打左右、連兩球沒打好時
function guideSay(msg, cls) {
  const G = lesson.G, t = msg || (Array.isArray(G.say) ? G.say[Math.min(lesson.count, G.say.length - 1)] : gCold() ? G.say : G.live);
  gTalk.className = cls || ''; gTalk.innerHTML = `<div class="gt"><span>${onbStep} / ${ONB.length - 1}・${G.t}</span><button data-o="skip">跳過引導</button></div><p>${t}</p><div class="gd">${Array.from({ length: G.n }, (_, i) => `<i class="${i < lesson.count ? 'on' : ''}"></i>`).join('')}</div>`;
}
function guideFreeze() { // 球停住：進到打得到的範圍、掉到剛好的高度，還沒滑
  if (gHold) return true;
  if (!inG() || phase !== 'rally' || pending || simT < me.coolUntil) return false;
  if (!gCold()) return false; const r = reachInfo(); if (!r || !r.ok || r.y > lesson.G.y || r.y < 0.35) return false;
  if (!gWaitAt) { gWaitAt = performance.now(); guideHand(true); } return true;
}
function guideHand(on) {
  const G = lesson && lesson.G; if (!on || !G) { gHand.classList.add('hidden'); return; }
  const s = G.side ? G.side[Math.min(lesson.count, 1)] : 0; gHand.style.setProperty('--gx', `${s * 80}px`); gHand.className = `${G.dir}${G.smash ? ' fast' : ''}`;
}
function guideTouch() { if (gOn) gHand.classList.add('hidden'); }
function guideSwipe(g) { // 手指放開：停住的時候滑錯方向不算，直接告訴他；回傳 true＝這一下吃掉
  if (!gOn || !inG()) return false; if (!guideFreeze()) return false;
  const G = lesson.G, d = g.type === 'tap' ? 'tap' : g.dir, s = G.side ? G.side[Math.min(lesson.count, 1)] : 0;
  const no = d !== G.dir ? { up: '要<b>往上</b>滑喔，再試一次。', down: '要<b>往下</b>滑喔，再試一次。', tap: '不用滑，<b>點一下</b>就好。' }[G.dir] : s && g.aimX * s < 0.3 ? `再往<b>${s > 0 ? '右' : '左'}</b>斜一點。` : '';
  if (no) { guideSay(no, 'no'); guideHand(true); return true; }
  gWaitAt = 0; return false;
}
function guideHit(key, o, land) { // 打到了：對不對
  const G = lesson.G; gWaitAt = 0; gHand.classList.add('hidden');
  const up = ['clear', 'aclear', 'smash', 'jumpsmash', 'slicesmash', 'lift', 'kill', 'push', 'drive'].includes(key) && !o.tap, dn = ['slowdrop', 'fastdrop', 'slicedrop', 'net', 'spin', 'cross', 'block'].includes(key), s = G.side ? G.side[Math.min(lesson.count, 1)] : 0;
  const ok = G.smash ? CR.KEYS.smash.has(key) : G.dir === 'tap' ? !!o.tap : G.dir === 'down' ? dn : up && (!s || land.x * s > 0.3);
  lesson.hit = true;
  if (ok) { lesson.count++; lesson.miss = 0; guideSay({ up: '漂亮！這樣打又高又遠。', down: '很好，球輕輕落在網前。', tap: '擋回去了，就是這麼快。', side: '對，球跟著你的手走。', smash: '殺得好！' }[G.id], 'ok'); if (settings.vib && navigator.vibrate) navigator.vibrate(15); }
  else { lesson.miss++; guideSay(G.smash ? (key === 'clear' ? '太早了，那是高遠球。<b>等圈變紅</b>再滑。' : '慢了一點。圈<b>一變紅</b>就滑。') : `這球打成「${SHOTS[key].name}」，再來一球。`, 'no'); }
}
function guideLanded() { // 球落地：夠了就下一關，不夠再餵一球
  const L = lesson, G = L.G; if (!L.hit) { L.miss++; guideSay('沒打到沒關係，<b>再來一球</b>。', 'no'); } L.hit = false; gWaitAt = 0;
  if (L.count >= G.n) { phase = 'lessonwait'; gTimer = setTimeout(() => { if (gOn && lesson === L) onbGo(onbStep + 1); }, 700); return; }
  phase = 'feed'; phaseT = simT + 1.0; gTimer = setTimeout(() => { if (gOn && lesson === L && phase !== 'lessonwait') guideSay(); }, 900);
}
function guideMatch() { // 跟教練的小比賽：先拿 3 分
  onbEl.classList.add('hidden'); const ov = { ring: 1, mode: 1, target: 11, games: 1, oppLv: 1, pers: 1, stamina: 0, growQ: 0, hawk: 0, oSpd: 0, oRea: 0, oSta: 0, oAcc: 0, oAtk: 0 };
  settings.demo = 0; if (!gKeep) { gKeep = {}; for (const k in ov) gKeep[k] = settings[k]; } Object.assign(settings, ov); diffCache.clear(); applyMode(); gMini = { on: 1 }; restart(); updateScore(); setHint();
  guideMini('輪到你發球：<b>往下滑</b>發短球，往上滑發遠球。'); gHand.style.setProperty('--gx', '0px'); gHand.className = 'down';
}
function guideMini(t) { gTalk.className = ''; gTalk.innerHTML = `<div class="gt"><span>小比賽・先拿 3 分</span><button data-o="skip">跳過引導</button></div><p>${t}</p>`; clearTimeout(gTimer); gTimer = setTimeout(() => gTalk.classList.add('hidden'), 6000); }
function guidePoint(i) { // 小比賽每一分；回傳 true＝打完了
  if (!gMini) return false; const [a, b] = scores; gHand.classList.add('hidden');
  if (a >= 3 || b >= 3) { gMini = { a, b }; phase = 'lessonwait'; $('#banner').textContent = a > b ? '你贏了！' : '教練贏了這一場'; gTimer = setTimeout(() => { if (gOn) onbGo(ONB.length - 1); }, 1400); return true; }
  guideMini(i === 0 ? ['拿到第一分了！下面會寫這顆球<b>可以怎麼滑</b>。', '再一分就贏了。'][a - 1] || '好球！' : '沒關係。球旁邊的<b>圈亮起來</b>再滑，不用急。'); return false;
}
const onbDots = () => `<div class="odots" aria-label="第 ${onbStep + 1} 步，共 ${ONB.length} 步">${ONB.map((_, i) => `<i class="${i === onbStep ? 'on' : i < onbStep ? 'done' : ''}"></i>`).join('')}</div>`;
function onbShow() {
  const id = ONB[onbStep], skip = onbStep > 0 && id !== 'end' ? '<button class="oskip" data-o="skip">跳過引導</button>' : ''; let b = '';
  if (id === 'hi') { const ready = !!(me.rig && cpu.rig), r = nb.step > 0 && nb.step < ONB.length - 1;
    b = `<h3>歡迎來到羽球物語</h3><p>用<b>一根手指滑動</b>就能打羽球，跑步交給角色。先打幾球試試看，大約 3 分鐘。</p>${r ? `<button class="btn main" data-o="resume" ${ready ? '' : 'disabled'}>${ready ? `接著上次：${ONB_T[nb.step]}` : '角色準備中…'}</button><button class="btn" data-o="next" ${ready ? '' : 'disabled'}>從頭開始</button>` : `<button class="btn main" data-o="next" ${ready ? '' : 'disabled'}>${ready ? '開始打第一球' : '角色準備中…'}</button>`}<button class="btn" data-o="skip">我玩過了，跳過</button><p class="osm">已經有帳號：之後到「球員」分頁登入，進度會合併過來。</p>`;
    if (!ready) gTimer = setTimeout(() => { if (gOn && ONB[onbStep] === 'hi') onbShow(); }, 400); }
  if (id === 'cal') b = swCal ? `<h3>已經照你的手校正好了</h3><p>滑的<b>長短</b>決定打多遠，<b>快慢</b>決定球多快。</p><button class="btn main" data-o="next">下一步</button><button class="btn" data-o="cal">重新校正</button>` : `<h3>照你的手調整</h3><p>滑的<b>長短</b>決定打多遠，<b>快慢</b>決定球多快。每個人滑的都不一樣，量一下會準很多，大約 30 秒。</p><button class="btn main" data-o="cal">開始量</button><button class="btn" data-o="next">之後再說</button>`;
  if (id === 'view') b = `<h3>選你喜歡的看法</h3><p>上面是電腦在示範，按了馬上看得到。不確定就用「標準」。</p><div class="orow col"><span>視角</span><div class="seg" data-k="cam"><button data-v="0">標準</button><button data-v="1">近距離</button><button data-v="2">肩後</button><button data-v="3">球員</button></div></div><div class="orow"><span>擊球慢動作輔助<small>球快到時稍微放慢，新手建議開</small></span><div class="seg" data-k="assist"><button data-v="0">關</button><button data-v="1">開</button></div></div><div class="orow"><span>音量</span><div class="seg" data-k="vol"><button data-v="0">關</button><button data-v="1">小</button><button data-v="2">中</button><button data-v="3">大</button></div></div><button class="btn main" data-o="next">下一步</button>`;
  if (id === 'match') b = `<h3>來一場小比賽</h3><p>對手是 1 級的電腦，<b>先拿 3 分</b>就贏。忘記怎麼打的話，畫面下面會寫這顆球可以怎麼滑。</p><button class="btn main" data-o="mini">開始</button><button class="btn" data-o="next">先不比</button>`;
  if (id === 'end') { const w = gMini && gMini.a != null ? (gMini.a > gMini.b ? `你 ${gMini.a}：${gMini.b} 贏了第一場。` : `第一場 ${gMini.a}：${gMini.b}，已經打得有模有樣了。`) : '基本動作你都會了。';
    b = `<h3>準備好了！</h3><p>${w}最後花 1 分鐘，帶你看每一頁能做什麼。</p><button class="btn main" data-o="tour">帶我看看</button><button class="btn" data-o="lesson">先學更多球路</button><button class="btn" data-o="home">不用，直接開始</button>`; }
  onbEl.innerHTML = `<div class="obox">${onbDots()}${skip}${b}</div>`; syncSettingsUI();
}
for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'touchstart']) onbEl.addEventListener(ev, e => e.stopPropagation());
function onbClick(e) {
  const b = e.target.closest('[data-o]'); if (!b || b.disabled) return; // 不擋 click：裡面的 .seg 要靠全域的設定按鈕處理
  const o = b.dataset.o; ensureAudio();
  if (o === 'next') onbGo(onbStep + 1); else if (o === 'resume') onbGo(nb.step);
  else if (o === 'cal') { onbEl.classList.add('hidden'); calOpen(); calS.back = () => { if (!gOn) return; if (swCal) onbGo(onbStep + 1); else { onbEl.classList.remove('hidden'); onbShow(); } }; }
  else if (o === 'mini') guideMatch();
  else if (o === 'skip' || o === 'home') { if (o === 'home') nbMark('guide'); onbEnd('match'); if (o === 'skip' && !(nb.done && nb.done.tour)) uig.start(); } // 跳過打球引導的人更需要認路
  else if (o === 'tour') { nbMark('guide'); onbEnd('match'); uig.start(); }
  else if (o === 'lesson') { nbMark('guide'); onbEnd('practice'); openLessonIntro(Math.max(0, LESSONS.findIndex((L, i) => !doneSet.has(i)))); }
  else if (o === 'career') { nbMark('guide'); onbEnd('career'); }
}
onbEl.addEventListener('click', onbClick); gTalk.addEventListener('click', onbClick);
document.addEventListener('click', e => { if (e.target.closest('[data-onb]')) { hideOverlays(); onbStart(); } });
// ---------- 新手任務（主選單「比賽」分頁最上面）：跑過引導的人才有，六件都做完、或按「收起來」就不見 ----------
const NB = [['tour', '認識介面', '一分鐘看完每一頁能做什麼'], ['guide', '跑完新手引導', '認識三種滑法'], ['cal', '做滑動校正', '照你的手調整長短和快慢'], ['lesson', '上 3 堂新手訓練', '學高遠、殺球、吊球'], ['match', '打完一場比賽', '輸贏都算'], ['look', '幫角色換個造型', '「球員」分頁點一格就能換'], ['career', '看看生涯故事', '一關一關往上打']];
let nbAll = false; // 新手任務：平常只列下一件，點「全部」才列完
const nbHas = k => (k === 'cal' ? !!swCal : k === 'lesson' ? doneSet.size >= 3 : !!(nb.done && nb.done[k]));
function nbMark(k) { if (nb.done && nb.done[k]) return; onbPut({ done: { ...(nb.done || {}), [k]: 1 } }); if (!homeEl.classList.contains('hidden')) nbBuild(); }
function nbBuild() {
  const on = !!nb.on, n = NB.filter(q => nbHas(q[0])).length; homeEl.querySelectorAll('.nbcard').forEach(e => e.remove());
  if (!on) return; if (n === NB.length) { onbPut({ on: 0, off: 1 }); popup('新手任務完成', '接下來照自己的步調玩', '#24a46b'); return; }
  const T = homeEl.querySelector('.tab[data-tab="match"] .tabtitle'); $('#firsttip').style.display = 'none';
  const row = ([k, t, d]) => `<button class="nbrow ${nbHas(k) ? 'ok' : ''}" data-nb="${k}"><span class="k">${nbHas(k) ? '✓' : ''}</span><span class="g">${t}<small>${d}</small></span><span class="chev">›</span></button>`;
  T.insertAdjacentHTML('afterend', `<div class="nbcard"><div class="nbhead"><b>${nbAll ? '新手任務' : '接下來做這件'}</b><button data-nb="all">${nbAll ? '只看下一件' : `全部 ${n} / ${NB.length}`}</button></div><div class="nbbar"><i style="width:${n / NB.length * 100}%"></i></div>${(nbAll ? NB : NB.filter(q => !nbHas(q[0])).slice(0, 1)).map(row).join('')}${nbAll ? '<button class="nboff" data-nb="off">不需要新手任務，收起來</button>' : ''}</div>`);
}
homeEl.addEventListener('click', e => {
  if (e.target.closest('[data-hme],[data-hof],[data-hit],[data-hstep]')) nbMark('look');
  const b = e.target.closest('[data-nb]'); if (!b) return; const k = b.dataset.nb;
  if (k === 'all') { nbAll = !nbAll; nbBuild(); }
  else if (k === 'tour') uig.start();
  else if (k === 'off') { onbPut({ on: 0, off: 1 }); nbBuild(); $('#firsttip').style.display = doneSet.size ? 'none' : ''; }
  else if (k === 'guide') onbStart(); else if (k === 'cal') calOpen(); else if (k === 'lesson') showTab('practice'); else if (k === 'match') $('#play').click(); else if (k === 'look') goTab('mine', 'char'); else if (k === 'career') showTab('career');
});
const uig = initGuide({ home: homeEl, go: goTab, onDone: () => nbMark('tour') });
$('#tourgo').onclick = () => uig.start();
window.__uig = uig;
window.__onb = { start: onbStart, end: onbEnd, need: onbNeed, go: onbGo, get step() { return onbStep; }, get id() { return ONB[onbStep]; }, get nb() { return nb; }, frozen: () => inG() && guideFreeze(), get on() { return gOn; }, get L() { return lesson; } }; // 測試用

// ---------------- 每日練習（企劃 §13.17，規則在 daily.js） ----------------
try { daily.days = JSON.parse(localStorage.getItem('bm-daily') || '{}') || {}; } catch (e) {}
try { dProg = JSON.parse(localStorage.getItem('bm-dprog') || 'null') || dProg; } catch (e) {}
const saveDailyLocal = () => { if (SBX) return; try { localStorage.setItem('bm-daily', JSON.stringify(daily.days)); } catch (e) {} };
const saveDProg = () => { if (SBX) return; try { localStorage.setItem('bm-dprog', JSON.stringify(dProg)); } catch (e) {} };
const dOk = () => ({ lesson: doneSet.size < LESSONS.length, skill: SK.IDS.some(k => SK.awake(grow.pts, k)) });
let dOpen = false;
function dToday() { // 今天的那一筆（換日自動換新）
  const s = DY.today(); let D = daily.days[s];
  if (!D) { D = daily.days[s] = { ids: DY.pick(s, dOk()), d: {} }; saveDailyLocal(); }
  if (dProg.date !== s) { dProg = { date: s, c: {} }; saveDProg(); }
  return D;
}
function dailyAdd(key, d = 1) { // 做了一件事：加進度，有任務剛好做完就給獎勵
  if (SBX || window.__recording || settings.demo || NETM) return;
  const D = dToday(); dProg.c[key] = (dProg.c[key] || 0) + d; saveDProg();
  const fresh = D.ids.filter(id => { const T = DY.BY[id]; return T.key === key && !D.d[id] && dProg.c[key] >= T.n; });
  if (!fresh.length) return;
  for (const id of fresh) { D.d[id] = 1; toastQ.push(`<svg class="medal t1" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path class="in" d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2"/></svg><div><small>每日練習完成・+${DY.COIN} 幣 +${DY.XP} 經驗</small><b>${DY.BY[id].t}</b></div>`); }
  if (DY.full(D)) { const k = DY.streakAt(daily.days, DY.today()); toastQ.push(`<svg class="medal t2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path class="in" d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2"/></svg><div><small>今天三個都做完・+${DY.ALL_BONUS} 幣${k % DY.WEEK === 0 ? `・連續 ${k} 天 +${DY.WEEK_BONUS} 幣` : ''}</small><b>每日練習連續 ${k} 天</b></div>`); }
  toastNext(); saveDailyLocal(); acctTouch('daily'); achCheck(); growDot();
  if (!homeEl.classList.contains('hidden')) buildDaily();
}
const CAL = '<svg class="i" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8.5 14.5l2.2 2.2 4.5-4.5"/></svg>';
function buildDaily() {
  const card = $('#dcard'), box = $('#dlist'); if (!card) return;
  card.hidden = SBX; if (SBX) { box.hidden = true; return; }
  const D = dToday(), n = Math.min(3, Object.keys(D.d).length), k = DY.streak(daily.days);
  card.classList.toggle('done', n >= 3); card.classList.toggle('open', dOpen);
  card.innerHTML = `${CAL}<span class="grow"><b>今日練習　${n} / 3</b><small>${n >= 3 ? '今天都做完了，明天 0 點換新' : `每個 +${DY.COIN} 幣、+${DY.XP} 經驗；三個都做完再 +${DY.ALL_BONUS} 幣`}</small></span>${k ? `<span class="dk">連續 ${k} 天</span>` : ''}<span class="chev">›</span>`;
  box.hidden = !dOpen; if (!dOpen) return;
  box.innerHTML = D.ids.map((id, slot) => {
    const T = DY.BY[id], ok = !!D.d[id], p = ok ? T.n : Math.min(T.n, dProg.c[T.key] || 0);
    return `<div class="drow ${ok ? 'ok' : ''}"><span class="dt">${DY.TIER_T[T.tier]}</span><div class="grow"><b>${T.t}</b><span class="pbar"><i style="width:${p / T.n * 100}%"></i></span></div><span class="dn">${ok ? '完成' : `${p} / ${T.n}`}</span>${!ok && !D.sw ? `<button class="dsw" data-sw="${slot}">換一個</button>` : ''}</div>`;
  }).join('') + `<p class="dfoot">${D.sw ? '今天已經換過一個了。' : '不想做的可以換一個（一天一次）。'}連續 ${DY.WEEK} 天三個都做完，第 ${DY.WEEK} 天再 +${DY.WEEK_BONUS} 幣${k ? `（現在連續 ${k} 天）` : ''}。快速比賽、錦標賽、生涯都算；自動示範不算。</p>`;
}
$('#dcard').onclick = () => { dOpen = !dOpen; buildDaily(); };
$('#dlist').addEventListener('click', e => {
  const b = e.target.closest('[data-sw]'); if (!b) return;
  const D = dToday(), slot = +b.dataset.sw; if (D.sw || D.d[D.ids[slot]]) return;
  D.ids[slot] = DY.swapTo(DY.today(), D.ids, slot, dOk()); D.sw = 1; saveDailyLocal(); acctTouch('daily');
  dailyAdd(DY.BY[D.ids[slot]].key, 0); buildDaily(); // 換到的任務今天已經做到了：直接算完成
});
window.__daily = { DY, get data() { return daily; }, set data(v) { daily = v; }, get prog() { return dProg; }, add: dailyAdd, build: buildDaily }; // 測試用

// ---------------- 生涯（企劃 §13.5，內容和規則在 career.js） ----------------
try { career = JSON.parse(localStorage.getItem('bm-career') || '{}') || {}; } catch (e) {}
const saveCareerLocal = () => { if (SBX) return; try { localStorage.setItem('bm-career', JSON.stringify(career)); } catch (e) {} };
let carPick = null; // 地圖上點到的那一場
const STAR = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z"/></svg>`;
const taskEl = document.createElement('div'); taskEl.id = 'ctask'; taskEl.className = 'layer'; taskEl.style.display = 'none'; frame.appendChild(taskEl);
function taskUI() {
  taskEl.style.display = carNow ? '' : 'none'; if (!carNow) return;
  const { m, c } = carNow, t = m.task, n = t.kind === 'streak' ? c.streak || 0 : Math.min(t.n, c[t.kind] || 0);
  const done = t.kind === 'keep' ? false : n >= t.n;
  taskEl.textContent = `任務：${t.t}　${t.kind === 'keep' ? `對手 ${scores[1]} 分` : done ? '完成' : `${n} / ${t.n}`}`;
  taskEl.classList.toggle('ok', done); taskEl.classList.toggle('no', t.kind === 'keep' && scores[1] >= t.n);
}
function carReset() { carNow.c = {}; carNow.st = 0; carNow.res = null; taskUI(); }
function carCount(kind) { const t = carNow.m.task, was = CR.taskDone(t, carNow.c, scores); carNow.c[kind] = (carNow.c[kind] || 0) + 1; taskUI(); if (t.kind === kind && !was && CR.taskDone(t, carNow.c, scores)) popup('任務完成', t.t, '#7ee2a8'); }
// 這一分算哪幾種球拿的（2027-01-02 使用者：吊球任務怎麼吊都得不了分）：直接落地、對手勉強救回卻掛網或出界，都算你那一球；吊球吊出機會、接下來一兩拍就打死，也算吊球
function carBy(i, w, reason) {
  if (i !== 0) return []; const L = shuttle.lastHitter, land = w === me && L === me && reason === '落地得分', forced = L && L.side !== me.side && shuttle.prevHitter === me;
  if (!land && !forced) return []; const R = ['smash', 'drop', 'net'].filter(k => CR.KEYS[k].has(me.lastKey)); if (!R.includes('drop') && me.dropN <= 2) R.push('drop'); return R;
}
function carPoint(i, w, reason) {
  const C = carNow, t = C.m.task;
  const B = carBy(i, w, reason); for (const k of B) carCount(k);
  if (i === 0 && rallyHits >= CR.LONG) carCount('long'); // 長的來回拿到的分
  C.st = i === 0 ? C.st + 1 : 0;
  const was = (C.c.streak || 0) >= t.n; C.c.streak = Math.max(C.c.streak || 0, C.st);
  if (t.kind === 'streak' && !was && C.c.streak >= t.n) popup('任務完成', t.t, '#7ee2a8');
  taskUI();
}
function carFinish(won) { // 記星星，回傳新拿到的星星給的經驗
  const C = carNow; if (settings.demo || (mRec && mRec.demo)) return 0;
  C.res = CR.result(C.m, won, C.c, scores, games);
  const old = career[C.m.id] || {}; C.first = won && !old.w;
  if (SBX) { C.add = 0; return 0; }
  const add = ['w', 'm', 't'].filter(k => C.res[k] && !old[k]).length;
  if (add) { career = CR.merge(career, { [C.m.id]: C.res }); saveCareerLocal(); acctTouch('career'); achCheck(); }
  C.add = add; return add * 20;
}
function starRow(C) {
  const r = C.res || {}; if (!r.w) return '';
  return `<div class="sr">${[['w', '贏球'], ['m', CR.midT(C.m)], ['t', C.m.task.t]].map(([k, t]) => `<span class="${r[k] ? '' : 'off'}">${STAR(r[k])}${t}</span>`).join('')}</div>${C.m.boss && C.first ? `<p class="dim">得到：${CR.chOf(C.m).reward.join('、')}</p>` : ''}`;
}
// 對話框：點一下下一句
const dlgEl = document.createElement('div'); dlgEl.id = 'dlg'; dlgEl.className = 'hidden'; dlgEl.innerHTML = '<div class="box"><b></b><p></p><span class="dim">點一下繼續</span></div><button>跳過</button>'; frame.appendChild(dlgEl);
let dlg = null;
function sayLines(lines, done) { dlg = { lines, i: 0, done }; dlgEl.classList.remove('hidden'); dlgShow(); }
function dlgShow() { const [who, t] = dlg.lines[dlg.i]; dlgEl.querySelector('b').textContent = who; dlgEl.querySelector('p').textContent = t; }
function closeDlg() { dlg = null; dlgEl.classList.add('hidden'); }
dlgEl.addEventListener('pointerdown', e => e.stopPropagation());
dlgEl.addEventListener('click', e => {
  e.stopPropagation(); if (!dlg) return;
  if (e.target.tagName !== 'BUTTON' && ++dlg.i < dlg.lines.length) { dlgShow(); return; }
  const f = dlg.done; closeDlg(); f && f();
});
// 生涯的五個項目（2026-12-30）：一般對手照你的性別換男版／女版，劇情人物（凜、雫、颯）不換；雙打開打前選搭檔（凜或玄），組合決定項目
const hasHayate = () => CR.beat(career, '4-3') && meChar() !== 6; // 第 4 章打贏颯之後，可以找他搭檔（你自己用颯就不行）
const carMateS = () => settings.carMate === 's' && hasHayate();
const carMateM = () => settings.carMate === 'm' || settings.carMate === 's'; // 男生搭檔
const carMateName = () => (carMateS() ? '颯' : carMateM() ? (meChar() === 8 ? '青' : '玄') : '凜'); // 你自己用玄：男隊友換成青
const carV = m => (m.mateName ? m : CR.variant(CR.asMe(m, meChar()), GENDER[meChar()] || 'f', carMateM() ? 'm' : 'f', carMateName()));
const carAvoid = v => [meChar(), v.dbl ? (carMateM() ? (carMateS() ? 6 : meChar() === 8 ? 7 : 8) : 4) : -1]; // 對手不要跟你、你的搭檔同一個人
function carOpp(v) { const C = CR.castOf(v, 0); return v.model || !C ? v.opp : oppVal(personOf(castBody(C, carAvoid(v)))); } // 這一場第一個對手（對手選單的值）
function startCareer(m) {
  ensureAudio(); hideOverlays(); stopDrill(); endLesson(); tourOver = false;
  m = carV(m);
  const ch = CR.chOf(m), ov = { mode: m.dbl ? 2 : 1, target: ch.target, games: m.games || 1, opp: carOpp(m), oppLv: m.lv, pers: m.pers, demo: 0, stamina: 1, oSpd: 0, oRea: 0, oSta: 0, oAcc: 0, oAtk: 0 };
  if (m.dbl) Object.assign(ov, { opp2Lv: m.lv2 || m.lv, mateLv: m.mateLv || 5, mateWho: carMateM() ? 0 : 1 }); // 隊友凜才用凜的球拍
  if (!tourKeep) { tourKeep = {}; for (const k in ov) tourKeep[k] = k === 'demo' ? 0 : settings[k]; } else for (const k in ov) if (!(k in tourKeep)) tourKeep[k] = settings[k]; // 單打接雙打：多出來的設定也要收著
  carNow = { m, c: {}, st: 0, res: null }; applyBg();
  Object.assign(settings, ov); diffCache.clear(); loadMe(); loadOpponent(); applyMode(); if (m.dbl) { mate.rigURL = ''; loadDoublesRigs(); } restart();
  updateScore(); setHint(); syncSettingsUI();
  $('#ailabel').textContent = `${m.boss ? `${ch.bossT || '隊長'}戰` : `第 ${m.id.slice(2)} 場`}・${m.name}${m.dbl ? `・隊友 ${m.mateName}` : `（${m.lv} 級）`}`;
}
function playCareer(m) { m = carV(m); if (m.before && !CR.beat(career, m.id)) { hideOverlays(); sayLines(m.before, () => startCareer(m)); } else startCareer(m); }
let carCh = null; // 正在看第幾章（null＝自動：還沒打完的那一章）
const chOpen = i => i === 0 || CR.beat(career, CR.CHAPTERS[i - 1].ms[CR.CHAPTERS[i - 1].ms.length - 1].id);
const chNow = () => { if (carCh !== null && chOpen(carCh)) return carCh; let i = 0; while (i + 1 < CR.CHAPTERS.length && chOpen(i + 1)) i++; return i; };
function carBrief() { // 生涯打到哪（比賽、賽事兩頁的入口上寫的）
  for (const [i, c] of CR.CHAPTERS.entries()) { const m = CR.nextMatch(career, c); if (m) return `第 ${i + 1} 章・下一場 ${carV(m).name}`; }
  return `全部打完・${CR.ALL.reduce((s, m) => s + CR.stars(career, m.id), 0)} 星`;
}
const mapPos = n => { const r1 = Math.ceil(n / 2), r2 = n - r1, xs = k => Array.from({ length: k }, (_, j) => Math.round(60 + (k > 1 ? j * 240 / (r1 - 1) : 0))); const top = xs(r1), bot = xs(r2).map(x => x + (r1 - r2) * 240 / (r1 - 1)).reverse(); return [...top.map(x => [x, 50]), ...bot.map(x => [Math.round(x), 168])]; };
function buildCareer() {
  const ci = chNow(), ch = CR.CHAPTERS[ci], next = CR.nextMatch(career, ch), sum = ch.ms.reduce((s, m) => s + CR.stars(career, m.id), 0), BT = ch.bossT || '隊長';
  const m = carV(ch.ms.find(x => x.id === carPick) || next || ch.ms[ch.ms.length - 1]), open = CR.unlocked(career, m.id), st = career[m.id] || {};
  const li = (k, t) => `<div class="cs ${st[k] ? '' : 'off'}">${STAR(st[k])}<span>${t}</span></div>`;
  const sk = CR.skillsOf(m), ck = SK.comboKey(sk);
  const skT = sk.length ? `・絕招「${sk.map(k => SK.SKILLS[k].t).join('」「')}」${ck ? `、聯合技「${SK.COMBOS[ck].t}」` : ''}` : '';
  const card = `<div class="tnext"><b>${m.boss ? `${BT}戰` : `第 ${m.id.slice(2)} 場`}　${m.name}</b><p class="dim">${m.who}・${m.dbl ? `${m.lv}／${m.lv2 || m.lv} 級・隊友 ${m.mateName}（${m.mateLv || 5} 級）` : `${m.lv} 級・${m.persBy ? '每局換打法' : TN.PERS_NAME[m.pers]}`}・${ch.target} 分${m.games === 3 ? '、三局兩勝' : '一局'}${skT}</p><div class="cstars">${li('w', '贏球')}${li('m', CR.midT(m))}${li('t', m.task.t)}</div>${m.task.kind === 'drop' ? '<p class="dim">吊球得分：直接落地、逼他失誤，或吊完接下來一兩拍打死都算。先把他壓到後場角落，他還沒跑回來時吊到遠的那一邊；一直吊會被看穿。</p>' : ''}${m.boss ? `<p class="dim">打贏得到：${ch.reward.join('、')}</p>` : ''}${m.dbl ? `<div class="cmate"><span>搭檔</span><div class="seg"><button data-cm="f" class="${carMateM() ? '' : 'on'}">凜</button><button data-cm="m" class="${carMateM() && !carMateS() ? 'on' : ''}">${meChar() === 8 ? '青' : '玄'}</button>${hasHayate() ? `<button data-cm="s" class="${carMateS() ? 'on' : ''}">颯</button>` : ''}</div><small class="dim">${EVENTS[m.ev]}</small></div>` : m.ev != null ? `<p class="dim">${EVENTS[m.ev]}</p>` : ''}<button class="btn main" data-c="play" ${open ? '' : 'disabled'}>${open ? `<svg class="i" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>${st.w ? '再打一次' : '開打'}` : '先打贏前一場'}</button></div>`;
  const P = mapPos(ch.ms.length); // 兩排來回的路線
  const line = P.slice(1).map((p, i) => `<path class="w ${CR.beat(career, ch.ms[i].id) ? 'me' : ''}" d="M${P[i][0]} ${P[i][1] + (p[0] === P[i][0] ? 64 : 0)}L${p[0]} ${p[1] - (p[0] === P[i][0] ? 24 : 0)}"/>`).join('');
  const node = ch.ms.map((x, i) => {
    const [a, b] = P[i], n = CR.stars(career, x.id), op = CR.unlocked(career, x.id);
    const s = [0, 1, 2].map(k => `<path class="mst ${k < n ? 'on' : ''}" transform="translate(${a - 24 + k * 17},${b + 43}) scale(.62)" d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z"/>`).join('');
    return `<g class="cn ${op ? '' : 'lock'} ${n ? 'won' : ''} ${x.id === m.id ? 'sel' : ''} ${x === next ? 'nx' : ''}"><circle cx="${a}" cy="${b}" r="${x.boss ? 27 : 23}"/><text x="${a}" y="${b + 6}" text-anchor="middle" class="no">${x.boss ? BT : x.dbl ? '雙' + (i + 1) : i + 1}</text><text x="${a}" y="${b + 40}" text-anchor="middle" class="nm">${carV(x).name}</text>${s}<rect class="hit" data-m="${x.id}" x="${a - 40}" y="${b - 30}" width="80" height="92"/></g>`;
  }).join('');
  const tabs = `<div class="chstrip">${CR.CHAPTERS.map((c, i) => `<button data-ch="${i}" class="${i === ci ? 'on' : ''}" ${chOpen(i) ? '' : 'disabled'}>${i + 1}　${c.t}<small>${chOpen(i) ? `${c.ms.reduce((s, x) => s + CR.stars(career, x.id), 0)} / ${c.ms.length * 3} 星` : '還沒開放'}</small></button>`).join('')}</div>`;
  const end = next ? '' : ci + 1 < CR.CHAPTERS.length ? `<p class="dim" style="margin:12px 2px">${ch.t}過關！可以往第 ${ci + 2} 章「${CR.CHAPTERS[ci + 1].t}」了。沒拿滿的星星可以回來補。</p>` : `<p class="dim" style="margin:12px 2px">六個章節都打完了，你是世界第一！沒拿滿的星星可以回來補。</p>`;
  const camp = !ch.camp ? '' : `<div class="camp"><div class="glabel">訓練營<small>用發球機練指定的菜單，第一次過關給 ${CR.CAMP_XP} 經驗；不練也可以往下打</small></div>${ch.camp.map(c => { const ok = CR.beat(career, c.id); return `<div class="citem"><div><b>${c.t}${ok ? '<span class="tag">過關</span>' : ''}</b><p class="dim">${c.d}・${c.cfg.n} 球成功 ${c.need} 球</p></div><button class="btn ${ok ? 'sub' : 'main'}" data-camp="${c.id}">${ok ? '再練' : '開始'}</button></div>`; }).join('')}</div>`;
  $('#ctitle').textContent = `生涯・${ch.t}`;
  $('#cbody').innerHTML = `${tabs}<div class="dim">第 ${ci + 1} 章　${sum} / ${ch.ms.length * 3} 星</div>${card}<div class="brwrap"><svg class="bracket cmap" viewBox="0 0 360 240" role="img" aria-label="生涯地圖">${line}${node}</svg></div>${end}${camp}`;
  { const S = $('#cbody .chstrip'), o = S.querySelector('.on'); S.scrollLeft = o.offsetLeft - S.offsetLeft - S.clientWidth / 2 + o.offsetWidth / 2; }
}
$('#career-tab').addEventListener('click', e => {
  const t = e.target.closest('[data-ch]');
  if (t) { carCh = +t.dataset.ch; carPick = null; buildCareer(); return; }
  const h = e.target.closest('.hit');
  if (h) { carPick = h.dataset.m; buildCareer(); return; }
  const cm = e.target.closest('[data-cm]'); if (cm) { settings.carMate = cm.dataset.cm; saveSettings(); buildCareer(); return; } // 雙打搭檔：凜／玄（二選一）
  const cp = e.target.closest('[data-camp]'); if (cp) { ensureAudio(); startMachine(CR.CHAPTERS.flatMap(c => c.camp || []).find(c => c.id === cp.dataset.camp)); return; }
  if (!e.target.closest('[data-c="play"]')) return;
  const ch = CR.CHAPTERS[chNow()], m = ch.ms.find(x => x.id === carPick) || CR.nextMatch(career, ch) || ch.ms[ch.ms.length - 1];
  if (CR.unlocked(career, m.id)) { carPick = null; playCareer(m); }
});
$('#copen').onclick = () => { carPick = null; carCh = null; showTab('career'); };
$('#cback').onclick = () => showTab('events');
window.__career = { CR, get data() { return career; }, set data(v) { career = v; }, start: id => startCareer(CR.ALL.find(m => m.id === id)), get now() { return carNow; }, carCount, carPoint, carFinish, point: (w, r) => point(w, r) }; // 測試用
const curL = () => lesson.G || lesson.L || LESSONS[lesson.i]; // 新手訓練的課，或發球機（lesson.L）

// ---------------- 練習模式・發球機（企劃 §13.3） ----------------
// 對面的電腦當發球機：照選的球路和落點打過來；你回的球落在對面場內＝成功。
// 用新手訓練同一套流程（lesson）：教練不追球、只打單打、不算比分；差別是發球機自己排下一球的時間（machineTick）。
const M_SHOTS = { // 機器站哪（cz）、從多高打（y）、用什麼球；rows＝這種球會落在哪幾排（0 網前、1 中場、2 後場）
  clear: { t: '高遠', cz: -4.8, y: 2.6, key: 'clear', rows: [2] },
  smash: { t: '殺球', cz: -4.6, y: 2.7, key: 'smash', rows: [1, 2] },
  drop:  { t: '吊球', cz: -4.6, y: 2.6, key: 'fastdrop', rows: [0, 1] },
  net:   { t: '放網', cz: -1.9, y: 0.85, key: 'net', rows: [0] },
  drive: { t: '平抽', cz: -3.0, y: 1.3, key: 'drive', rows: [1, 2] },
  lift:  { t: '挑球', cz: -1.9, y: 0.85, key: 'lift', rows: [2] },
  serve: { t: '接發球', cz: -2.4, y: 1.0, key: 'sserve', rows: [0, 2] },
};
const M_ROW_D = [1.3, 3.3, 5.7], M_COL_X = [-1.85, 0, 1.85]; // 每格中心：離網幾公尺；左右（從自己這邊看，右＝正手邊）
const M_ROW_N = ['網前', '中場', '後場'], M_COL_N = ['左', '中', '右'];
const M_PRESETS = [
  { id: 'corners', t: '四角', shots: ['clear', 'net'], cells: [0, 2, 6, 8], iv: 1.5, sp: 1 },
  { id: 'rear', t: '後場兩角', shots: ['clear'], cells: [6, 8], iv: 1.5, sp: 1 },
  { id: 'net2', t: '網前兩點', shots: ['net'], cells: [0, 2], iv: 1, sp: 1 },
  { id: 'defend', t: '接殺防守', shots: ['smash'], cells: [3, 4, 5], iv: 1.5, sp: 1 },
  { id: 'drive', t: '平抽對抗', shots: ['drive'], cells: [3, 5], iv: 1, sp: 2 },
  { id: 'random', t: '全場隨機', shots: ['clear', 'smash', 'drop', 'net', 'drive', 'lift'], cells: [], iv: 1.5, sp: 1 },
];
if (!settings.mc || !Array.isArray(settings.mc.shots)) settings.mc = { preset: 'corners', shots: ['clear', 'net'], cells: [0, 2, 6, 8], iv: 1.5, sp: 1, n: 20 };
const MC = () => settings.mc;
let mach = null; // 進行中的一組：k＝發了幾球、ok／perfect、cells＝每格 {n, ok}、rec＝每球回位秒數

function buildMachineUI() {
  const c = MC();
  $('#mpresets').innerHTML = M_PRESETS.map(p => `<button class="chip${c.preset === p.id ? ' on' : ''}" data-p="${p.id}">${p.t}</button>`).join('');
  $('#mshots').innerHTML = Object.entries(M_SHOTS).map(([k, S]) => `<button class="chip${c.shots.includes(k) ? ' on' : ''}" data-s="${k}">${S.t}</button>`).join('');
  $('#mcells').innerHTML = [...Array(9)].map((_, i) => `<button class="cell${c.cells.includes(i) ? ' on' : ''}" data-c="${i}" aria-label="${M_ROW_N[Math.floor(i / 3)]}${M_COL_N[i % 3]}"></button>`).join('');
  document.querySelectorAll('#machine-tab .mseg').forEach(seg => seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', String(c[seg.dataset.mk]) === b.dataset.v)));
  $('#msum').textContent = `${c.shots.map(k => M_SHOTS[k].t).join('、')}・${c.cells.length ? `${c.cells.length} 個落點` : '全場隨機'}・每 ${c.iv} 秒・${['慢', '中', '快'][c.sp]}速・${c.n ? `${c.n} 球` : '不限球數'}`;
  $('#mcellnote').textContent = c.cells.length ? `現在選了 ${c.cells.length} 格` : '現在是全場隨機';
}
$('#machine-tab').addEventListener('click', e => {
  const c = MC(), b = e.target.closest('button'); if (!b) return;
  if (b.dataset.p) { const P = M_PRESETS.find(p => p.id === b.dataset.p); Object.assign(c, { preset: P.id, shots: [...P.shots], cells: [...P.cells], iv: P.iv, sp: P.sp }); }
  else if (b.dataset.s) { const k = b.dataset.s, i = c.shots.indexOf(k); if (i >= 0) { if (c.shots.length > 1) c.shots.splice(i, 1); } else c.shots.push(k); c.preset = ''; }
  else if (b.dataset.c !== undefined) { const k = Number(b.dataset.c), i = c.cells.indexOf(k); if (i >= 0) c.cells.splice(i, 1); else c.cells.push(k); c.preset = ''; }
  else if (b.closest('.mseg')) { c[b.closest('.mseg').dataset.mk] = Number(b.dataset.v); }
  else return;
  saveSettings(); buildMachineUI();
});
$('#mopen').onclick = () => showTab('machine');
$('#mback').onclick = () => showTab('practice');
$('#mstart').onclick = () => { ensureAudio(); startMachine(); };
$('#mretry').onclick = () => startMachine(lastCamp);
$('#mhome').onclick = () => { if (lastCamp) { openHome('events'); showTab('career'); return; } openHome('practice'); showTab('machine'); };
let lastCamp = null; // 剛練的是訓練營的哪一個菜單（null＝自己選的）

function startMachine(camp = null) {
  lastCamp = camp;
  hideOverlays(); stopDrill(); dropBreak();
  if (settings.demo) { settings.demo = 0; saveSettings(); }
  const c = JSON.parse(JSON.stringify(camp ? camp.cfg : MC()));
  mach = { camp, cfg: c, k: 0, ok: 0, perfect: 0, cells: [...Array(9)].map(() => ({ n: 0, ok: 0 })), rec: [], cell: -1, await: false, nextAt: simT + 1.0, recT0: 0 };
  const P = M_PRESETS.find(p => p.id === c.preset);
  lesson = { i: -1, count: 0, L: { t: camp ? camp.t : P ? P.t : '自訂', hint: camp ? `把球打回對面場內，${camp.cfg.n} 球成功 ${camp.need} 球過關` : '把球打回對面場內就算成功（上方「離開」看結果）', slow: false } };
  applyMode(); // 發球機只打單打
  $('#score').style.display = 'none'; $('#lessonbar').style.display = 'flex';
  $('#banner').textContent = ''; $('#ailabel').textContent = ''; $('#lessonmsg').textContent = '';
  me.pos = { x: 0, z: 3.4 }; me.base = { ...me.pos }; me.plan = null; me.fw = null; me.vel = { x: 0, z: 0 };
  cpu.fw = null; cpu.plan = null; pending = null;
  phase = 'feed'; phaseT = 1e9; // 等機器打第一球（人可以走動）
  machBar(); setHint();
}
function machBar() {
  const n = mach.cfg.n;
  $('#lessontitle').textContent = mach.camp ? `訓練營・${lesson.L.t}　成功 ${mach.ok} / ${mach.camp.need}` : `發球機・${lesson.L.t}　成功 ${mach.ok}`;
  $('#lessoncount').textContent = n ? `${mach.k} / ${n}` : `${mach.k}`;
}
function machineFeed() {
  const c = mach.cfg;
  if (c.n && mach.k >= c.n) { finishMachine(); return; }
  const sk = c.shots[Math.floor(Math.random() * c.shots.length)] || 'clear', S = M_SHOTS[sk];
  // 落點：選的格子裡這種球打得到的；都打不到（例如只選了網前卻選高遠）就用這種球自然的那排、選的那幾欄
  let cand = c.cells.filter(i => S.rows.includes(Math.floor(i / 3)));
  if (!cand.length) { const cols = c.cells.length ? [...new Set(c.cells.map(i => i % 3))] : [0, 1, 2]; cand = S.rows.flatMap(r => cols.map(cc => r * 3 + cc)); }
  const cell = cand[Math.floor(Math.random() * cand.length)], r = Math.floor(cell / 3), col = cell % 3;
  const key = sk === 'serve' ? (r === 0 ? 'sserve' : 'lserve') : sk === 'drop' ? (r === 0 ? 'slowdrop' : 'fastdrop') : S.key;
  const spec = SHOTS[key], D = M_ROW_D[r] + rand(-0.3, 0.3), X = M_COL_X[col] + rand(-0.3, 0.3);
  cpu.pos = { x: sk === 'serve' ? -0.6 : rand(-1.0, 1.0), z: S.cz }; cpu.base = { ...cpu.pos }; cpu.fw = null; cpu.plan = null;
  shuttle.p = { x: cpu.pos.x - 0.45, y: S.y, z: S.cz + 0.35 };
  trailHist.length = 0; me.plan = null; pending = null;
  mach.k++; mach.cell = cell; mach.await = true; mach.recT0 = 0; mach.nextAt = 0; mach.cells[cell].n++;
  $('#lessonmsg').textContent = '';
  hit(cpu, key, { tx: X, depthFrac: (D - spec.depth[0]) / Math.max(0.01, spec.depth[1] - spec.depth[0]), quality: 'perfect', power: [0.35, 0.6, 0.9][c.sp] ?? 0.6, errK: 0.3 });
  machBar();
}
function machineHit(o, land) { // 你打到了：看預測落點在不在對面場內
  if (!mach || !mach.await) return;
  mach.await = false; dailyAdd('mach');
  const ok = !!land && inBounds(land.x, land.z, cpu.side);
  if (ok) { mach.ok++; mach.cells[mach.cell].ok++; if (o.quality === 'perfect') mach.perfect++; }
  $('#lessonmsg').textContent = ok ? (o.quality === 'perfect' ? '✓ 完美' : '✓ 成功') : '✗ 沒進';
  $('#lessonmsg').style.color = ok ? '#7ee2a8' : '#ffc2b8';
  mach.recT0 = simT; mach.nextAt = simT + Math.max(0.8, mach.cfg.iv);
  machBar();
}
function machineLanded() { // 球落地：還在等你接的話＝沒接到
  if (mach && mach.await) {
    mach.await = false;
    $('#lessonmsg').textContent = '✗ 沒接到'; $('#lessonmsg').style.color = '#ffc2b8';
    mach.nextAt = simT + 0.8; machBar();
  }
  phase = 'feed'; phaseT = 1e9;
}
window.__mach = () => mach; // 測試用
function machineTick() {
  if (mach.recT0 && simT - mach.recT0 > 0.25 && Math.hypot(me.pos.x - me.base.x, me.pos.z - me.base.z) < 0.5) { mach.rec.push(simT - mach.recT0); mach.recT0 = 0; } // 回位時間：擊球到回到中間 0.5 m 內
  if (mach.nextAt && simT >= mach.nextAt) machineFeed();
}
function finishMachine() {
  const m = mach;
  if (m.await) { m.cells[m.cell].n--; m.k--; m.await = false; } // 中途離開：還沒結果的那球不算
  m.nextAt = 0;
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  const rec = m.rec.length ? (m.rec.reduce((x, y) => x + y, 0) / m.rec.length).toFixed(2) + ' 秒' : '—';
  $('#msub').textContent = `${lesson.L.t}・${m.cfg.shots.map(k => M_SHOTS[k].t).join('、')}・${['慢', '中', '快'][m.cfg.sp]}`;
  $('#mtiles').innerHTML = [['成功率', pct(m.ok, m.k)], ['完美率', pct(m.perfect, m.k)], ['平均回位', rec], ['球數', `${m.ok} / ${m.k}`]].map(([t, v]) => `<div><span>${t}</span><b>${v}</b></div>`).join('');
  $('#mheat').innerHTML = m.cells.map((c, i) => {
    if (!c.n) return `<div style="background:#ffffff26"><small>${M_ROW_N[Math.floor(i / 3)]}${M_COL_N[i % 3]}</small></div>`;
    const p = c.ok / c.n;
    return `<div style="background:hsl(${Math.round(p * 130)},62%,48%)">${Math.round(p * 100)}%<small>${c.ok}/${c.n}</small></div>`;
  }).join('');
  if (m.k >= 20 && m.ok / m.k >= 0.8) achUnlock('mach');
  { // 訓練營：達標就過關，第一次給經驗
    const c = m.camp, el = $('#mpass'), ok = c && CR.campOk(c, m.ok, m.k); el.hidden = !c; $('#mhome').textContent = c ? '回生涯' : '回練習';
    if (c) {
      const first = ok && !CR.beat(career, c.id) && (!SBX || window.__campT);
      if (first) { career = CR.merge(career, { [c.id]: { w: 1 } }); saveCareerLocal(); acctTouch('career'); grow.xp[DEV] = (Number(grow.xp[DEV]) || 0) + CR.CAMP_XP; saveGrow(false); achCheck(); growDot(); }
      el.className = ok ? 'ok' : ''; el.textContent = ok ? `過關！${first ? `+${CR.CAMP_XP} 經驗` : ''}` : m.k < c.cfg.n ? `還沒打完 ${c.cfg.n} 球，這次不算` : `差 ${c.need - m.ok} 球過關，再試一次`;
    }
  }
  endLesson(); hideOverlays();
  $('#mstats').classList.remove('hidden');
}
$('#introgo').onclick = () => startLesson(Number($('#intro').dataset.i));
$('#introback').onclick = openLessonMenu;
$('#donenext').onclick = () => { const i = lesson.i + 1; endLesson(); openLessonIntro(i); };
$('#doneretry').onclick = () => { const i = lesson.i; startLesson(i); };
$('#donemenu').onclick = () => { endLesson(); openLessonMenu(); };
$('#lessonquit').onclick = () => { if (lesson && lesson.L) { finishMachine(); return; } endLesson(); openLessonMenu(); };

// ---------------- 動畫 ----------------
function swingAnim(a) {
  const d = simT - a.swingT, low = a.low;
  const rest = low ? -1.2 : 0.5, back = low ? 0.2 : 2.3, thru = low ? -2.0 : -0.7, end = low ? -2.2 : -1.1;
  const L = (x, y, t) => x + (y - x) * clamp(t, 0, 1);
  let r;
  if (d < -0.3) r = rest;
  else if (d < -0.05) r = L(rest, back, (d + 0.3) / 0.25);
  else if (d < 0.06) r = L(back, thru, (d + 0.05) / 0.11);
  else if (d < 0.3) r = L(thru, end, (d - 0.06) / 0.24);
  else if (d < 0.8) r = L(end, rest, (d - 0.3) / 0.5);
  else r = rest;
  if (a.charge > 0 && d > 0.8) r = L(0.5, 2.4, a.charge); // 拉拍：拍子往後引
  a.mesh.userData.aR.rotation.x = r;
}

const tmpV = new THREE.Vector3();
const CAM = { y: 7.2, z: 12.8, ay: 0.3, az: -0.6 }; // 鏡頭：高度、距離、看向的高度和位置
// 跳躍：jumpT＝最高點（擊球），之前 jumpRise 秒蹬地，之後 0.32 秒落地；prog 0→0.5 上升、0.5→1 下降
function jumpOf(a) {
  const rise = a.jumpRise || 0.275, fall = 0.32, t0 = simT - (a.jumpT ?? -9), t = t0 > 0 ? Math.max(0, t0 - (a.jumpHang || 0)) : t0; // jumpHang：滯空
  const jH = a.swingKind === 'kill' || a.swingKind === 'bkill' ? a.jumpH : hopH(a.jumpH || 0);
  if (!a.jumpH || t < -rise) return { y: 0, prog: -1 };
  if (t > fall) return { y: 0, prog: 2 };
  if (t < 0) { const u = (t + rise) / rise; return { y: jH * Math.sin(u * Math.PI / 2), prog: u * 0.5 }; }
  const u = t / fall; return { y: jH * Math.cos(u * Math.PI / 2), prog: 0.5 + u * 0.5 };
}
// 視角：0 標準（看全場）、1 近距離、2 肩後（跟在球員後面）、3 球員視角（眼睛高度，看著球）
const camPos = new THREE.Vector3(0, 7.2, 12.8), camAt = new THREE.Vector3(0, 0.3, -0.6);
const camWant = new THREE.Vector3(), atWant = new THREE.Vector3();
let camLift = 0; // 鏡頭因為高球抬了多少（公尺，慢慢變）
function placeCamera(rdt) {
  const m = settings.cam || 0, p = me.pos, s = shuttle.p;
  if (m === 0) { const CP = window.__camP || CAM; camWant.set(p.x * 0.35, CP.y, CP.z); atWant.set(p.x * 0.2, CP.ay, CP.az); }
  else if (m === 1) { camWant.set(p.x * 0.6, 4.3, p.z + 5.6); atWant.set(p.x * 0.35, 1.0, p.z - 4.5); }
  else if (m === 2) { camWant.set(p.x + 0.55, 2.35, p.z + 2.7); atWant.set(p.x * 0.45 + s.x * 0.15, 1.5, p.z - 6); }
  else { // 球員視角：在頭後上方一點，視線往球的方向帶
    const by = clamp(s.y, 0.5, 4), bz = Math.min(s.z, p.z - 1.5);
    camWant.set(p.x + 0.03, 1.62 + jumpOf(me).y, p.z - 0.32); // 眼睛前方一點（不會被自己的頭擋住）
    atWant.set(p.x * 0.5 + s.x * 0.5, 1.2 + (by - 1.2) * 0.35, p.z - 5 + (bz - p.z + 5) * 0.3);
  }
  if (!globalThis.__rhythmOld && m !== 3) { // 高球：鏡頭跟著抬高、球落下來再跟著降（2026-12-30 使用者）
    const fly = phase === 'rally' && !shuttle.held, h = fly ? clamp(s.y - 3, 0, 5) : 0;
    camLift += (h - camLift) * (1 - Math.exp(-rdt * 3.5)); camWant.y += camLift * 0.25; atWant.y += camLift * (m === 0 ? 0.45 : 0.55);
  }
  const k = 1 - Math.exp(-rdt * (m === 0 ? 30 : m === 3 ? 14 : 7)); // 近的視角慢慢跟，不會晃
  camPos.lerp(camWant, k); camAt.lerp(atWant, k);
  camera.position.copy(camPos); camera.lookAt(camAt);
}
// 揮拍殘影：擊球前後 0.1～0.2 秒，拍頭掃過的地方留一道淡淡的弧（真人揮拍太快，光看拍子看不清楚）
const ARC_N = 24;
function arcTick(a) {
  const d = simT - a.swingT, on = !globalThis.__rhythmOld && a.rig && a.rig.root.visible && !a.rig.stage && d > -0.12 && d < 0.2 && !['net', 'bnet', 'serveB', 'dive'].includes(a.swingKind);
  let A = a.arc; if (!A && !on) return;
  if (!A) {
    const g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < ARC_N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC_N * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ARC_N * 8).fill(1), 4)); g.setIndex(ix);
    const m = new THREE.Mesh(g, noOutline(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }))); m.frustumCulled = false; scene.add(m);
    A = a.arc = { m, h: [] };
  }
  if (!on && !A.h.length) { A.m.visible = false; return; }
  if (on && a.rig.racket) { a.rig.racket.updateWorldMatrix(true, false); A.h.push({ t: simT, p: a.rig.racket.localToWorld(new THREE.Vector3(0, 0.74, 0)), q: a.rig.racket.localToWorld(new THREE.Vector3(0, 0.5, 0)) }); }
  while (A.h.length && (simT - A.h[0].t > 0.11 || simT < A.h[0].t)) A.h.shift();
  A.m.visible = A.h.length > 2; if (!A.m.visible) return;
  const P = new THREE.CatmullRomCurve3(A.h.map(x => x.p)).getPoints(ARC_N - 1), Q = new THREE.CatmullRomCurve3(A.h.map(x => x.q)).getPoints(ARC_N - 1);
  const gp = A.m.geometry.attributes.position, gc = A.m.geometry.attributes.color;
  for (let i = 0; i < ARC_N; i++) { gp.setXYZ(i * 2, P[i].x, P[i].y, P[i].z); gp.setXYZ(i * 2 + 1, Q[i].x, Q[i].y, Q[i].z); const f = (i / (ARC_N - 1)) ** 1.5; gc.setW(i * 2, 0.42 * f); gc.setW(i * 2 + 1, 0.08 * f); }
  gp.needsUpdate = gc.needsUpdate = true;
}
function render(rdt) {
  let hitFrame = null;
  if (cer) cerPlace(); else if (me.rig) me.rig.stage = window.__hero && (heroOn() || rkHold()) ? { x: 0, z: 4.2, yaw: Math.PI + hero.yaw, pose: rkHold() && skPrev.it.kind !== 'hero' ? 4 : undefined } : null;
  if (me.rig && !O35(me)) { const on = !!me.rig.stage; if (me.rig.showOn !== on) { Object.assign(me.rig, { showOn: on, feet: null, pvT: null, pelv: 0, yaw: 0, wd: 0, tkw: 0, rw: 0, jw: 0, sw0: null, lastPose: null, wkOn: false, wkX: null }); } } // 進出「球員」分頁：姿勢從頭算，不要帶著比賽停下來那一刻的動作
  for (const a of actors) {
    const jy = jumpOf(a).y;
    updateAnim(a);
    let real = null; // 連線：對手位置剛被校正過，畫面上從原本看到的位置滑過去（不直接跳）
    if (a.posOff) { const k = 1 - (performance.now() - a.posOff.t) / (window.__netSm || 300); if (k <= 0) a.posOff = null; else { real = a.pos; a.pos = { x: real.x + a.posOff.x * k, z: real.z + a.posOff.z * k }; } }
    const hitNow = !globalThis.__rhythmOld && a.drawnHit !== a.swingT && a.contactP && shuttle.lastHitter === a && shuttle.hitT === a.swingT && simT - a.swingT < 0.05; // 擊球那一瞬間一定畫一格（不然球飛太快，看到的是還沒打到、下一格已經飛走）
    if (hitNow) { a.drawnHit = a.swingT; hitFrame = a.contactP; }
    if (a.rig) { a.rig.update(a.rig.showOn ? showActor(a) : a, hitNow ? a.swingT : simT, rdt, jy); if (a.rig.acc) for (const k in a.rig.acc) { const x = a.rig.acc[k]; if (x && x.off.update) x.off.update(rdt || 1 / 60); } arcTick(a); if (real) a.pos = real; continue; } // 配件的擺動（毛巾兩端）
    a.mesh.position.set(a.pos.x, jy, a.pos.z); swingAnim(a);
    a.mesh.scale.y = 1 - 0.12 * (a.charge || 0); // 蹲低
    if (real) a.pos = real;
  }
  const p = hitFrame || shuttle.p;
  shuttleMesh.position.set(p.x, p.y, p.z);
  if (visOff) { const k = 1 - (performance.now() - visOff.t) / (window.__netSm || 300); if (k <= 0) visOff = null; else shuttleMesh.position.set(p.x + visOff.x * k, p.y + visOff.y * k, p.z + visOff.z * k); }
  const hidden = shuttle.vanish && simT < shuttle.vanish; shuttleMesh.visible = !hidden && !drill; trail.visible = !hidden; if (hidden && !shuttle.wasHidden && (settings.skFx ?? 2)) for (let i = 0; i < 18; i++) emit(p.x, p.y, p.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), rand(0.3, 0.6), i % 2 ? 0xc79bff : 0x5aa8ff); shuttle.wasHidden = hidden;
  if (shuttle.restT && !shuttle.held) { // 側躺：球頭朝前、往下壓到地，羽毛尾端翹起約 15°（球頭半徑 2 cm、羽毛尾端碰地）
    const d = shuttle.lieDir || { x: 0, z: -1 }, k = Math.min(1, (simT - shuttle.restT) / 0.22), tilt = 0.27;
    shuttleMesh.position.y = 0.022;
    shuttleTmp.position.copy(shuttleMesh.position); shuttleTmp.lookAt(p.x + d.x * Math.cos(tilt), 0.022 - Math.sin(tilt), p.z + d.z * Math.cos(tilt));
    shuttleMesh.quaternion.slerp(shuttleTmp.quaternion, k < 1 ? 0.25 : 1);
  } else if (shuttle.bounces && !shuttle.held) { // 彈跳中：翻滾
    shuttleTmp.position.copy(shuttleMesh.position); shuttleTmp.lookAt(p.x + shuttle.v.x, p.y + shuttle.v.y, p.z + shuttle.v.z);
    shuttleTmp.rotateX(simT * (shuttle.spin || 8));
    shuttleMesh.quaternion.slerp(shuttleTmp.quaternion, 0.35);
    shuttleMesh.position.y = Math.max(p.y, 0.018);
  } else {
    if (shuttle.held || Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) < 0.05) shuttleMesh.lookAt(p.x, p.y - 1, p.z);
    else shuttleMesh.lookAt(p.x + shuttle.v.x, p.y + shuttle.v.y, p.z + shuttle.v.z);
    if (shuttle.tumble && !shuttle.held && phase === 'rally') shuttleMesh.rotateX(simT * 30);
  }
  if (!shuttle.held) { trailHist.unshift({ ...p }); if (trailHist.length > TRAIL) trailHist.pop(); }
  for (let i = 0; i < TRAIL; i++) {
    const h = trailHist[Math.min(i, trailHist.length - 1)] || p;
    trailPos[i * 3] = h.x; trailPos[i * 3 + 1] = h.y; trailPos[i * 3 + 2] = h.z;
  }
  trailGeo.attributes.position.needsUpdate = true;

  // 提示：地上標出球會落到哪裡；球進到打得到的範圍時，球旁邊亮一個圈（顏色＝高／腰／低）
  const showAid = (settings.ring || inG()) && !settings.demo && phase === 'rally' && me.plan && shuttle.lastHitter !== me;
  groundMark.visible = !!showAid;
  if (showAid) groundMark.position.set(me.plan.x, 0.02, me.plan.z);
  if (skPrev) { groundMark.visible = !!skPrev.mark; if (skPrev.mark) groundMark.position.set(skPrev.mark.x, 0.02, skPrev.mark.z); }
  if (shuttle.vanish && simT < shuttle.vanish) groundMark.visible = false;
  groundMark.scale.setScalar(1 + eyeT * 0.9);
  innerRing.visible = false;
  const reach = settings.demo ? null : reachInfo();
  outerRing.visible = !!((settings.ring || inG()) && reach && reach.ok && !skPrev);
  if (outerRing.visible) {
    outerRing.position.set(p.x, p.y, p.z);
    outerRing.quaternion.copy(camera.quaternion);
    outerRing.scale.setScalar(1.1);
    outerRing.material.color.set({ top: 0xff9a3d, high: 0xff3b3b, mid: 0xffd84d, low: 0x6fc3ff }[reach.zone]);
  }
  const killPlan = !settings.demo && phase === 'rally' && me.plan && me.plan.kind === 'mid' && me.plan.y > 1.55 && Math.abs(me.plan.z) < 2.3 && shuttle.lastHitter !== me;
  if ((settings.ring || inG()) && killPlan && !outerRing.visible) { // 還搆不到：在撲球點先亮紫色預告圈
    outerRing.visible = true;
    outerRing.position.set(me.plan.x, me.plan.y, me.plan.z); outerRing.quaternion.copy(camera.quaternion);
    outerRing.scale.setScalar(1.25 + 0.15 * Math.sin(performance.now() / 120));
    outerRing.material.color.set(0xb98cff);
  }
  zoneHint(reach);

  placeCamera(rdt);
  updateFlash(rdt);
  { arena.ball = shuttle.p; arena.update(performance.now() / 1000, crowdCheer); crowdCheer = Math.max(0, crowdCheer - rdt * 0.35); }
  if (settings.stamina) staminaUI();
  breakUI();
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.3; camera.position.y += rand(-1, 1) * shake * 0.3; shake -= rdt; }
  gdDraw();
  renderHawk(rdt);
  rkCam(); const co = window.__camOverride || (skPrev && skPrev.cam); // 測試用特寫鏡頭
  if (co) { camera.position.set(...co.pos); camera.lookAt(...co.at); }
  const shot = window.__hero && heroOn() ? heroStage() : rkHold() ? rkStage() : null; // 「球員」分頁：改拍自己的角色
  const cs = cer ? cerView(rdt) : null; // 頒獎台
  effect.render(scene, camera); if (shot) shot(); if (cs) cs();
  drawSwipe(rdt);
}

let acc = 0, last = performance.now(), assistS = 1;
function loop(now) {
  const raw = (now - last) / 1000; let rdt = Math.min(raw, 0.05); last = now;
  const realDt = rdt;
  const netLost = NETM && NETM.playing && !NETM.frozen ? Math.min(raw, 0.25) - rdt : 0; // 連線：手機卡一下（超過 0.05 秒）的時間要補回來，不然自己的球會一直落後、下一拍跳很遠（2026-12-25 iPhone 跳針）
  if (NETM && NETM.playing) { hitStop = 0; if (NETM.frozen) rdt = 0; } // 連線：兩邊的時間要一樣快（不放慢、不停頓）；斷線等待時停住
  if (hitStop > 0) { hitStop -= rdt; rdt = 0; }
  if (window.__freeze) rdt = 0; // 測試用：暫停
  if (guideFreeze()) rdt = 0; // 新手引導：球停住等你滑
  if (!homeEl.classList.contains('hidden') || !pauseEl.classList.contains('hidden') || !$('#mstats').classList.contains('hidden')) rdt = 0; // 主選單、暫停中、看練習結果
  const rr = settings.assist && !settings.demo ? reachInfo() : null;
  // 慢動作輔助：球進到打得到的範圍才慢慢變慢；很快的球（殺球、平抽）不放慢
  const fastBall = Math.hypot(shuttle.v.x, shuttle.v.y, shuttle.v.z) > 14;
  const assistTgt = rr && rr.ok && !fastBall ? 0.5 : 1;
  assistS += (assistTgt - assistS) * Math.min(1, realDt * 7);
  acc += NETM && NETM.playing ? rdt + Math.max(0, netLost) : rdt * (settings.slow ? 0.5 : 1) * assistS * (performance.now() < fancySlowUntil ? 0.3 : 1) * (skPrev ? skPrev.speed : 1);
  fxTick(realDt);
  let guard = 0;
  requestAnimationFrame(loop);
  if (window.__recording) { last = now; return; } // 錄連續格時暫停
  try {
    while (acc >= DT && guard++ < 70) { fixed(); acc -= DT; }
    render(realDt);
  } catch (e) { console.error(e); acc = 0; }
}

syncSettingsUI();
pickPers();
applyMode();
applySound();
updateScore();
setupServe();
openHome('match');
if (onbNeed() && !ROOM_Q) setTimeout(onbStart, 400); // 第一次開遊戲：新手引導

// ---------------- 帳號與雲端存檔（§13.2） ----------------
const STATUS_TXT = {
  guest: '進度存在這支手機・登入後可以換手機接著玩', loading: '連線中…', syncing: '同步中…',
  synced: '已同步到雲端', pending: '有變更等著上傳，連上後自動傳', offline: '離線中，進度先存在手機，連上後自動上傳',
  unavailable: '現在連不上登入服務，進度先存在這支手機',
};
function renderAccount(I) {
  const signed = I.signedIn;
  $('#acctname').textContent = signed ? I.name : '訪客';
  $('#acctstatus').textContent = STATUS_TXT[I.status] || '';
  const av = $('#acctavatar');
  av.style.backgroundImage = signed && I.photo ? `url("${I.photo}")` : '';
  av.classList.toggle('photo', !!(signed && I.photo));
  const b = $('#acctbtn');
  b.textContent = signed ? '登出' : '用 Google 登入';
  b.disabled = !I.ready && !signed;
  b.classList.toggle('ghost', signed);
}
if (SBX) { $('#acctstatus').textContent = '試用模式：不連雲端，你的真進度沒有動'; $('#acctbtn').disabled = true; }
$('#acctbtn').onclick = async () => {
  const I = acctInfo();
  try { if (I.signedIn) await signOut(); else await signIn(); }
  catch (e) { console.warn(e); $('#acctstatus').textContent = '登入沒有成功，可以再按一次'; }
};
// 試用模式：記憶體裡換成全部都有（不會存回手機或雲端）
const sbxEl = document.createElement('div'); sbxEl.id = 'sbxtag'; sbxEl.textContent = '試用模式・不存檔'; if (SBX) document.body.appendChild(sbxEl);
if (SBX) {
  grow.pts = { spd: 14, pow: 15, tec: 14, sta: 14, rea: 14, jmp: 14 }; grow.sk = []; settings.growQ = 1;
  for (const it of SH.ITEMS) shop.own[it.id] = 1;
  career = Object.fromEntries(CR.ALL.map(m => [m.id, { w: 1, m: 1, t: 1 }]));
  for (const a of AC.LIST) ach.got[a.id] = 1;
  syncSettingsUI(); loadMe();
}
$('#sbxbtn').querySelector('span').innerHTML = SBX ? '結束試用模式<small>回到你自己的進度（會重新載入）</small>' : '試用模式<small>全部解鎖、遊戲幣無限，用來試東西；不存檔、不連雲端</small>';
let sbxAsk = false;
$('#sbxbtn').onclick = () => {
  if (!SBX && !sbxAsk) { sbxAsk = true; $('#sbxbtn').querySelector('.val').textContent = '確定？再按一次'; return; }
  try { if (SBX) sessionStorage.removeItem('bm-sbx'); else sessionStorage.setItem('bm-sbx', '1'); } catch (e) {}
  location.reload();
};
applyBg(); buildDaily();
if (!SBX) setTimeout(achCheck, 1500); // 以前做過、查得到的補上
if (!SBX) initAccount({
  getLocal: () => ({ settings: ownSettings(), lessons: [...doneSet], tour, grow: { xp: grow.xp, pts: grow.pts, sk: grow.sk, dev: DEV }, career, ach: { got: ach.got, n: ach.n, dev: DEV }, shop, daily: daily.days, netCfg: cfg() }),
  applyRemote: R => { // 另一支手機的進度比較新：套用到這裡（只存手機，不再觸發上傳）
    if (SBX) return;
    if (R.settings) {
      const prevMe = settings.me, prevOpp = settings.opp, prevMode = settings.mode;
      if (tourKeep) for (const k in tourKeep) if (k in R.settings) { tourKeep[k] = R.settings[k]; delete R.settings[k]; } // 正在打錦標賽：比賽設定先不動
      Object.assign(settings, R.settings); normMe(); settings.demo = 0; saveSettingsLocal();
      diffCache.clear(); syncSettingsUI(); updateScore(); applySound(); setHint();
      loadMe(); // 角色或衣服可能換了（同一個角色只換拍子，很快）
      if (settings.opp !== prevOpp) loadOpponent();
      if (dbl()) loadDoublesRigs(); // 項目可能換了：隊友、第二個對手照性別重配（一樣的話不會重下載）
      if (settings.mode !== prevMode && homeEl.classList.contains('hidden')) restart();
    }
    if (R.tour) { tour.hist = R.tour.hist; if ('cur' in R.tour && !tourKeep) tour.cur = R.tour.cur; saveTourLocal(); if (!homeEl.classList.contains('hidden')) { buildTrophies(); if (!$('#tour-tab').hidden) buildTour(); } }
    if (R.shop) { if (R.shop.own) shop.own = R.shop.own; if (R.shop.eq) shop.eq = R.shop.eq; saveShopLocal(); loadMe(); applyBg(); if (!$('#shop-tab').hidden) buildShop(); }
    if (R.ach) { ach.got = R.ach.got; ach.n = R.ach.n; saveAchLocal(); if (!$('#ach-tab').hidden) buildAch(); }
    if (R.daily) { daily.days = R.daily; saveDailyLocal(); buildDaily(); }
    if (R.netCfg) { netCfg = netCfgClean(R.netCfg); try { localStorage.setItem('bm-netloads', JSON.stringify(netCfg)); } catch (e) {} cfgEdit = null; buildCfg(); }
    if (R.career) { career = R.career; saveCareerLocal(); syncSettingsUI(); if (!$('#career-tab').hidden) buildCareer(); }
    if (R.grow) { if (R.grow.xp) grow.xp = R.grow.xp; if (R.grow.pts) { grow.pts = R.grow.pts; grow.sk = R.grow.sk || []; growEdit = skEdit = null; } grow.pts = GR.cleanPts(grow.pts, growLv().lv); saveGrowLocal(); if (!growEdit) buildGrow(); growDot(); }
    setTimeout(() => { achCheck(); growDot(); }, 0);
    if (R.lessons) { for (const i of R.lessons) doneSet.add(i); saveDoneLocal(); buildPracticeLists(); $('#firsttip').style.display = doneSet.size ? 'none' : ''; }
  },
  replaceLocal: R => { // 換了別的帳號：這支手機的設定和進度換成那個人的（沒有就回到預設）
    for (const k of Object.keys(settings)) delete settings[k];
    Object.assign(settings, JSON.parse(JSON.stringify(DEFAULTS)), { v: 2, oppLv: 5, opp2Lv: 5, mateLv: 5, mc: { preset: 'corners', shots: ['clear', 'net'], cells: [0, 2, 6, 8], iv: 1.5, sp: 1, n: 20 } }, R.settings || {}, { demo: 0 });
    shop.own = (R.shop && R.shop.own) || {}; shop.eq = (R.shop && R.shop.eq) || {}; saveShopLocal();
    ach.got = (R.ach && R.ach.got) || {}; ach.n = (R.ach && R.ach.n) || {}; mA = null; saveAchLocal(); toastQ.length = 0;
    career = R.career || {}; saveCareerLocal(); if (carNow) { carNow = null; loadMe(); } applyBg(); closeDlg(); taskUI();
    daily.days = R.daily || {}; dProg = { date: '', c: {} }; saveDailyLocal(); saveDProg(); buildDaily();
    netCfg = netCfgClean(R.netCfg || null); try { localStorage.setItem('bm-netloads', JSON.stringify(netCfg)); } catch (e) {} cfgEdit = null;
    tourKeep = null; tour.cur = null; tour.hist = []; Object.assign(tour, R.tour || {}); saveTourLocal();
    grow.xp = (R.grow && R.grow.xp) || {}; grow.pts = (R.grow && R.grow.pts) || {}; grow.sk = (R.grow && R.grow.sk) || []; growEdit = skEdit = null; saveGrowLocal();
    doneSet.clear(); for (const i of R.lessons || []) doneSet.add(i);
    saveSettingsLocal(); saveDoneLocal(); diffCache.clear();
    syncSettingsUI(); updateScore(); applySound(); setHint(); buildPracticeLists(); buildMachineUI();
    $('#firsttip').style.display = doneSet.size ? 'none' : '';
    loadMe(); loadOpponent(); if (dbl()) loadDoublesRigs();
    openHome('mine');
  },
  onStatus: renderAccount,
});
requestAnimationFrame(loop);
window.__testThrow = (p, v) => { // 測試用：直接丟一顆電腦打過來的球（玩家照正常流程判斷）
  Object.assign(shuttle, { p: { ...p }, v: { ...v }, held: false, lastHitter: cpu, tumble: false, serve: false, netFault: false });
  phase = 'rally'; cpu.swingT = simT; me.plan = predictContact(simulate({ ...p }, { ...v }).pts, me.side, simT, me.pos, HUMAN.react);
  me.letGo = false; me.stand = standFor(me, me.plan); me.splitT = simT; me.reactAt = simT + HUMAN.react; planFootwork(me);
};
window.__testHit = (key, o, at, by) => { const h = by || cpu; if (at) { Object.assign(shuttle.p, at); h.pos.x = at.x; h.pos.z = at.z + 0.4 * h.side; } shuttle.held = false; hit(h, key, o || {}); }; // 測試用：讓電腦打指定的球
window.__serveMe = even => { scores[0] = even ? 0 : 1; scores[1] = 0; server = 0; serverActor = me; setupServe(); }; // 測試用：輪到我在右區（雙數）或左區發球
window.__testMeHit = (key, o, at, mp) => { Object.assign(shuttle.p, at); me.pos.x = mp ? mp.x : at.x; me.pos.z = mp ? mp.z : at.z + 0.4; me.lungeAt = relOf(me, at); shuttle.held = false; phase = 'rally'; hit(me, key, o || {}); const s = simulate({ ...shuttle.p }, { ...shuttle.v }); return s.land; }; // 測試用：玩家打指定的球，回傳落點
window.__leaveMatch = () => leaveTourMatch(); window.__startCareer = id => startCareer(CR.ALL.find(m => m.id === id)); window.__kitPal = (c, p) => { __game[c].kitPal = p; dyeRig(__game[c]); }; window.__npcLooks = () => [cpu, mate, cpu2].map(a => ({ mid: a.mid, look: a.npcLook, url: a.rigURL })); window.__loadMe = async (c, o) => { settings.me = c; if (o != null) { settings[OUT_KEY[c]] = o; } await loadMe(); return me.rigURL; }; // 測試用：換自己的角色、衣服
window.__hideStands = on => { const v = new THREE.Vector3(); scene.traverse(o => { if (!o.isMesh || o.isSkinnedMesh) return; if (o.isInstancedMesh || Math.abs(o.getWorldPosition(v).x) > 7.2 || Math.abs(v.z) > 9.4) o.visible = !on; }); }; // 測試用：側面錄影時把看台、觀眾藏起來
window.__putMe = async url => { await putRig(me, url); return me.rigURL; }; // 測試用：直接換模型檔
window.__rigTick = dt => { for (const a of actors) { updateAnim(a); a.rig && a.rig.update(a, simT, dt, jumpOf(a).y); } }; // 測試用：只算姿勢、不畫圖
window.__rackGap = (a, b = shuttle.p) => { const r = a.rig; r.root.updateMatrixWorld(true); const c = r.racket.localToWorld(new THREE.Vector3(0, 0.61, 0)), g = r.racket.localToWorld(new THREE.Vector3(0, 0.05, 0)), sh = r.vrm.humanoid.getRawBoneNode('rightUpperArm').getWorldPosition(new THREE.Vector3()), q = new THREE.Vector3(b.x, b.y, b.z); return { gap: c.distanceTo(q), dx: (b.x - c.x) * a.side, dy: b.y - c.y, dz: (c.z - b.z) * a.side, sh: sh.distanceTo(q), shRk: sh.distanceTo(c), hand: g.distanceTo(q), max: r.armU + r.armF + 0.55 }; }; // 測試用：拍面中心離球多遠（dx 往右、dy 往上、dz 往網）
window.__planFw = a => planFootwork(a); window.__reach = () => reachInfo(); window.__swing = g => humanSwing(g); // 測試用：球現在打不打得到、模擬玩家滑一下
window.__game = { settings, scores, games, me, cpu, mate, cpu2, actors, shuttle, get serverActor() { return serverActor; }, get receiverActor() { return receiverActor; }, get phase() { return phase; }, get simT() { return simT; } };

// 測試用：不畫畫面、快轉打 n 分（兩邊都由電腦打），回傳得分和失分原因；量電腦強度用
window.__sim = (n = 100, mateLv = 5, oppLv = 5, maxSec = 20000, mode = 1) => {
  const keep = { ...settings };
  Object.assign(settings, { demo: 1, mateLv, oppLv, target: 1e6, games: 1, hawk: 0, mode, stamina: 0, pers: settings.pers });
  diffCache.clear(); window.__recording = true; restart();
  cpu.pers = keep.pers || 1; me.pers = 1;
  const log = window.__ptLog = []; const t0 = simT;
  const DS = window.__dropStat; let lh = null, tr = null, px = null;
  while (log.length < n && simT - t0 < maxSec) { const ln = log.length; fixed(); if (!DS) continue; const h = shuttle.lastHitter; // 測試用：每種球直接得分幾次、對手接吊球跑多快
    if (tr) { const d = Math.hypot(cpu.pos.x - px.x, cpu.pos.z - px.z) / DT; px = { ...cpu.pos }; if (d < 15) { tr.len += d * DT; tr.h.push(d); } }
    if (h !== lh && phase === 'rally') { if (tr && h === cpu) { const T = simT - tr.t - reactOf(cpu), w = Math.round(0.1 / DT); let pk = 0; for (let i = w; i < tr.h.length; i++) { let q = 0; for (let j = i - w; j < i; j++) q += tr.h[j]; pk = Math.max(pk, q / w); } DS.pos.push([tr.len, tr.len / T, pk, tr.z, tr.x, cpu.lateK || 0, shuttle.p.y, cpu.lateR || 0, tr.k, cpu.lastKey, Math.abs(shuttle.p.z), simT - tr.t]); } tr = null; if (h === me) { DS.n[me.lastKey] = (DS.n[me.lastKey] || 0) + 1; if (DROP_KEYS.has(me.lastKey)) { tr = { k: me.lastKey, t: simT, len: 0, h: [], z: Math.abs(cpu.pos.z), x: Math.abs(cpu.pos.x) }; px = { ...cpu.pos }; } } lh = h; }
    if (log.length > ln) { if (log[ln].w === 0 && log[ln].reason === '落地得分') DS.w[me.lastKey] = (DS.w[me.lastKey] || 0) + 1; else if (log[ln].w === 0 && shuttle.prevHitter === me && shuttle.lastHitter === cpu) (DS.f ||= {})[me.lastKey] = (DS.f[me.lastKey] || 0) + 1; { const B = DS.by ||= {}; for (const k of DS.cb || []) B[k] = (B[k] || 0) + 1; DS.cb = null; } lh = null; tr = null; } }
  const sec = simT - t0; window.__ptLog = null; Object.assign(settings, keep); diffCache.clear(); restart(); window.__recording = false;
  const me1 = log.filter(p => p.w === 0).length, why = {};
  for (const p of log) { const k = (p.w === 0 ? '我得' : '對得') + '・' + p.reason; why[k] = (why[k] || 0) + 1; }
  window.__lastLog = log;
  return { pts: log.length, mate: me1, opp: log.length - me1, pct: Math.round(me1 / log.length * 100), hits: +(log.reduce((a, p) => a + p.hits, 0) / log.length).toFixed(1), secPerPt: +(sec / log.length).toFixed(1), why };
};

// 測試用：吊球實驗。對手站在 C（離網、左右），我從 P 打一顆吊球，看對手接不接得到；回傳比例和時間
window.__dropLab = (key, lv, C, P, tx, n = 60, o = {}) => {
  const keep = { ...settings }; Object.assign(settings, { demo: 1, oppLv: lv, mateLv: 8, target: 1e6, games: 1, hawk: 0, mode: 1, stamina: 0, pers: 1 }); diffCache.clear(); window.__recording = true;
  const R = { land: 0, back: 0, net: 0, out: 0, self: 0, air: 0, plan: 0, d: 0, v: 0, over: 0, n: 0 };
  for (let k = 0; k < n; k++) {
    restart(); cpu.pers = 1; phase = 'rally'; pending = null; for (const a of actors) { a.plan = null; a.fw = null; a.vel = { x: 0, z: 0 }; a.recoverUntil = 0; a.st = {}; a.walk = null; a.pendingRecover = 0; a.letGo = false; }
    me.pos = { x: P[0], z: P[1] + 0.2 }; me.base = { ...me.pos }; cpu.pos = { x: C[0], z: -C[1] }; cpu.base = o.base ? { x: o.base[0], z: -o.base[1] } : { ...cpu.pos }; if (o.base) cpu.fw = planRecover(cpu, cpu.base, simT - (o.run || 0), false); cpu.splitT = -9;
    Object.assign(shuttle, { held: false, lastHitter: cpu, tumble: false, netFault: false, serve: false, bounces: 0, restT: 0, p: { x: P[0], y: o.y || 2.7, z: P[1] }, v: { x: 0, y: -5, z: 3 } }); cpu.lastKey = 'lift';
    const s0 = scores[0], s1 = scores[1]; hit(me, key, { tx, depthFrac: o.df ?? 0.3, power: 0.8, quality: o.q || 'good', aimX: 0, curve: key === 'slicedrop' ? 0.3 : 0, hold: o.hold });
    const t0 = simT, pl = cpu.plan, x0 = { ...cpu.pos }; if (pl) { R.plan += pl.t - t0; R.d += Math.hypot(cpu.stand.x - x0.x, cpu.stand.z - x0.z); }
    let g = 0, vm = 0; while (phase === 'rally' && shuttle.lastHitter === me && g++ < 1200) fixed(); R.air += simT - t0; R.n++;
    if (shuttle.lastHitter === cpu) { let g2 = 0; while (phase === 'rally' && shuttle.lastHitter === cpu && !shuttle.netFault && g2++ < 120) fixed(); if (shuttle.netFault) R.net++; else R.back++; } else if (scores[0] > s0) R.land++; else R.self++;
  }
  window.__recording = false; Object.assign(settings, keep); diffCache.clear(); restart(); for (const k of ['air', 'plan', 'd']) R[k] = +(R[k] / R.n).toFixed(2); return R;
};

// 測試用：體力打開、完整打 n 場，回傳每局結束／中場時雙方的體力平均和累的時間比例
window.__simStam = (n = 10, target = 11, gamesN = 1, lvA = 5, lvB = 5, pers = 1, fitA) => {
  const keep = { ...settings }; const out = { end: [], low: [], win: 0, pts: 0, tired: 0, t: 0, breaks: 0 };
  Object.assign(settings, { demo: 1, mateLv: lvA, oppLv: lvB, target, games: gamesN, hawk: 0, mode: 1, stamina: 1, pers });
  diffCache.clear(); if (fitA) statsFor('mate').fit = fitA; window.__recording = true;
  for (let k = 0; k < n; k++) {
    restart(); cpu.pers = pers; let low = [100, 100], prev = phase, guard = 0;
    while (phase !== 'over' && guard++ < 3e6) { fixed(); if (phase === 'break' && prev !== 'break') out.breaks++; prev = phase; if (phase === 'rally') { out.t++; if (tiredOf(me) > 0.1) out.tired++; } low = [Math.min(low[0], me.stam), Math.min(low[1], cpu.stam)]; }
    out.end.push([Math.round(me.stam), Math.round(cpu.stam)]); out.low.push(low.map(Math.round)); if (games[0] > games[1]) out.win++; out.pts += scores[0] + scores[1];
  }
  Object.assign(settings, keep); diffCache.clear(); restart(); window.__recording = false; $('#over').classList.add('hidden');
  const avg = (arr, i) => Math.round(arr.reduce((a, x) => a + x[i], 0) / arr.length);
  return { 結束: [avg(out.end, 0), avg(out.end, 1)], 最低: [avg(out.low, 0), avg(out.low, 1)], 贏: out.win + '/' + n, 累的時間: Math.round(out.tired / out.t * 100) + '%', 休息次數: out.breaks / n };
};

// 測試用：生涯某一場自動打完 n 次（我＝lv 級的電腦），回傳贏幾場、局數、任務計數、對手放聯合技次數
window.__ceremony = f => ceremony(f || (() => {})); window.__restart = () => restart(); window.__leave = () => { leaveTourMatch(); restart(); }; window.__putCpu = u => putRig(cpu, u); window.__theme = k => applyTheme(k); window.__crowd = v => { crowdCheer = v; }; // 測試用
window.__perf = () => { const gl = renderer.getContext(), px = new Uint8Array(4), r = []; window.__recording = true; renderer.info.autoReset = false; for (let j = 0; j < 4; j++) { renderer.info.reset(); const t = performance.now(); for (let i = 0; i < 40; i++) render(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); r.push(+((performance.now() - t) / 40).toFixed(2)); } const o = { ms: r, calls: renderer.info.render.calls / 40, tris: renderer.info.render.triangles / 40 | 0, tex: renderer.info.memory.textures }; renderer.info.autoReset = true; window.__recording = false; return o; }; // 測試用：畫一格要多久
window.__simCarA = async (id, lv = 7, n = 4, ms = 50000) => { // 同 __simCar，但分段跑（瀏覽器一次最多讓程式跑 14 秒）；結果放在 window.__simR
  const m = CR.ALL.find(x => x.id === id), t0 = performance.now(), R = window.__simR = { done: 0, r: [] }; window.__recording = true;
  for (let k = 0; k < n && performance.now() - t0 < ms; k++) {
    startCareer(m); settings.demo = 1; settings.mateLv = lv; diffCache.clear(); restart(); me.pers = 1; window.__cpuCombo = 0;
    while (phase !== 'over') { const a = performance.now(); while (phase !== 'over' && performance.now() - a < 2000) fixed(); await new Promise(q => setTimeout(q, 0)); }
    R.r.push([games[0] > games[1] ? 1 : 0, m.games === 3 ? games.join(':') : scores.join(':'), JSON.stringify(carNow.c), window.__cpuCombo || 0, Math.round(performance.now() - t0)]);
  }
  window.__recording = false; $('#over').classList.add('hidden'); R.done = 1;
};
window.__simCar = (id, lv = 7, n = 4) => {
  const m = CR.ALL.find(x => x.id === id), out = { win: 0, g: [], c: [], combo: 0 }; window.__recording = true;
  for (let k = 0; k < n; k++) {
    startCareer(m); settings.demo = 1; settings.mateLv = lv; if (m.dbl) settings.mateLv = lv; diffCache.clear(); restart(); me.pers = 1; window.__cpuCombo = 0;
    let guard = 0; while (phase !== 'over' && guard++ < 4e6) fixed();
    if (games[0] > games[1]) out.win++; out.g.push(m.games === 3 ? `${games[0]}:${games[1]}` : `${scores[0]}:${scores[1]}`); out.c.push({ ...carNow.c }); out.combo += window.__cpuCombo || 0;
  }
  window.__recording = false; $('#over').classList.add('hidden'); return out;
};

// 測試用：把動作錄成連續格（一張圖排成格子），方便和真人影片逐格比對
// o = { frames: 12, step: 0.1, cols: 6, cellW: 200, cam: { pos: [x,y,z], at: [x,y,z] } }
window.__frames = (o = {}) => { // 測試用：一格一格推進、回傳每格的圖（做比較影片）
  const n = o.n || 30, step = o.step || 1 / 30, w = o.w || 540, out = [];
  window.__recording = true; const src = renderer.domElement, h = Math.round(w * src.height / src.width);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c2 = cv.getContext('2d');
  for (let i = 0; i < n; i++) {
    let k = Math.round(step / DT); while (k-- > 0) fixed();
    if (o.sim) { o.sim(i); continue; } // 只跑比賽、不畫圖（量數字用）
    if (o.follow) { const f = o.follow, p = window.__folP ||= { ...me.pos }, q = 1 - Math.exp(-step * 2.5); p.x += (me.pos.x - p.x) * q; p.z += (me.pos.z - p.z) * q; window.__camOverride = { pos: [p.x + f[0], f[1], p.z + f[2]], at: [p.x, f[3] ?? 0.9, p.z] }; }
    render(step); c2.drawImage(src, 0, 0, w, h); out.push(cv.toDataURL('image/jpeg', 0.82));
  }
  window.__recording = false; return out;
};
window.__record = (o = {}) => {
  const frames = o.frames || 12, step = o.step || 0.1, cols = o.cols || 6, cw = o.cellW || 200;
  window.__recording = true;
  if (o.cam) window.__camOverride = o.cam;
  const src = renderer.domElement, ch = Math.round(cw * src.height / src.width), rows = Math.ceil(frames / cols);
  const cv = document.createElement('canvas'); cv.width = cw * cols; cv.height = ch * rows;
  const c2 = cv.getContext('2d');
  for (let i = 0; i < frames; i++) {
    if (i > 0) { let n = Math.round(step / DT); while (n-- > 0) fixed(); }
    if (o.follow) { const f = o.follow, p = me.pos; window.__camOverride = { pos: [p.x + f[0], f[1], p.z + f[2]], at: [p.x, f[3] ?? 0.9, p.z] }; } // 測試用：鏡頭跟著角色
    render(step);
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    c2.drawImage(src, x, y, cw, ch);
    c2.fillStyle = '#000a'; c2.fillRect(x, y, 70, 22);
    c2.fillStyle = '#fff'; c2.font = 'bold 14px sans-serif'; c2.fillText(`${(i * step).toFixed(2)}s`, x + 6, y + 16);
  }
  window.__recording = false;
  let img = document.getElementById('__sheet');
  if (!img) { img = document.createElement('img'); img.id = '__sheet'; img.style.cssText = 'position:fixed;left:0;top:0;z-index:99;background:#000'; document.body.appendChild(img); }
  img.src = cv.toDataURL('image/jpeg', 0.88); img.style.width = cv.width + 'px';
  return { w: cv.width, h: cv.height };
};
