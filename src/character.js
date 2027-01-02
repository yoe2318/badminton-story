// VRM 角色：讀檔＋用程式控制骨架做動作
// 姿勢用「肢體指向哪個方向」描述（身體座標：面向 +Z、右手在 -X、上方 +Y），再換算成骨頭旋轉。
// 全身的轉向（側身、背對網）由 root 的 yaw 處理，姿勢本身都相對於身體。
import { STROKES, JUMP, JARM, CLEAR, DROP, SMASH, DIVE_TRACK, DIVE_L, DIVE_R, TRK, TRK2, TRK3, TRK4, TRK5, SMASH4, WIDE, REACT, SCIS, WALK, READYUP, SERVEUP_B, SERVEUP_F } from './strokes_data.js?v=1590';
import { walkPos, walkYaw } from './footwork.js?v=1590';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const REST_R_ARM = new THREE.Vector3(-1, 0, 0);
const REST_L_ARM = new THREE.Vector3(1, 0, 0);
const REST_LEG = new THREE.Vector3(0, -1, 0);

const RO = () => !!globalThis.__rhythmOld; // 測試用：舊的動作（做比較頁用）
const FO = () => RO() || !!globalThis.__fwOld; // 測試用：照影片骨架改步伐之前
// ---------- 姿勢庫 ----------
// rU/rF 右上臂／右前臂；lU/lF 左手；rT/rS、lT/lS 大腿／小腿；lean 前傾；yaw 轉肩；tilt 側彎（負＝往左）；drop 重心下沉
const READY = { // 影片比對（2026-11-23）：拍子舉在胸前、拍頭朝上；非持拍手往側邊抬到胸口下（平衡）
  rU: V(-0.35, -0.72, 0.6), rF: V(0.22, 0.5, 0.84),
  lU: V(0.7, -0.5, 0.5), lF: V(0.45, 0.2, 0.87),
  rT: V(-0.22, -0.9, 0.35), rS: V(-0.12, -0.95, -0.25),
  lT: V(0.22, -0.92, 0.2), lS: V(0.12, -0.95, -0.28),
  lean: 0.2, yaw: 0, tilt: 0, drop: 0.13, wZ: -0.15, wY: 0, tw: 0.8, ltw: 0.6, ny: 0, // tw 0.8：握手式握拍、拍子直立拍頭朝上（不是手背朝下、拍子平放）；ltw：非持拍手手心朝內
};
// 回位走路：上身直、放鬆，拍子垂在身體旁邊
const RELAX = { ...READY, rU: V(-0.3, -0.85, 0.42), rF: V(0.15, 0.2, 0.97), lU: V(0.55, -0.7, 0.45), lF: V(0.35, -0.05, 0.94), lean: 0.12, drop: 0.07 };
// 對手要擊球的瞬間把拍子抬起來（平常放低）
const ALERT = { ...READY, rU: V(-0.45, -0.6, 0.66), rF: V(0.1, 0.6, 0.8), lU: V(0.45, -0.82, 0.35), lF: V(0.3, -0.4, 0.87), drop: 0.13 };
// 防守（預期對方殺球）：拍子在腰的高度、拍面平、偏反手邊，站得比較寬
const DEFENSE = { ...READY, rU: V(-0.35, -0.85, 0.4), rF: V(0.3, 0.3, 0.9), lU: V(0.42, -0.86, 0.28), lF: V(0.3, -0.45, 0.84),
  rT: V(-0.32, -0.88, 0.3), lT: V(0.32, -0.88, 0.25), lean: 0.24, drop: 0.15 };
// 雙打等球（2027-01-01，ShuttleRocks 雙打比賽 6TcqBzS4LLk，CC BY）：並排防守 21 次、前後站位的前面那個 5 次、後面那個 9 次，取中位數。鏡頭在後面，手往前伸多少看不準，那一項取大概
const DBL = {
  def: { ...READY, rU: V(-0.38, -0.88, 0.1), rF: V(-0.55, -0.45, 0.6), lU: V(0.51, -0.79, 0.16), lF: V(-0.21, -0.35, 0.82), rT: V(-0.32, -0.88, 0.3), lT: V(0.32, -0.88, 0.25), lean: 0.2, tilt: 0.12, yaw: 0, drop: 0.13 },
  net: { ...READY, rU: V(-0.8, -0.5, 0.2), rF: V(-0.56, 0.42, 0.6), lU: V(0.54, -0.6, 0.45), lF: V(-0.35, -0.05, 0.9), lean: 0.16, tilt: 0.07, yaw: -0.05, drop: 0.12 },
  base: { ...READY, rU: V(-0.2, -0.9, -0.2), rF: V(-0.28, -0.6, 0.6), lU: V(0.25, -0.93, 0), lF: V(-0.16, -0.7, 0.6), lean: 0.2, tilt: 0.15, yaw: -0.13, drop: 0.18 },
};
// 網前（可能撲球）：拍子舉高在身前
const NETUP = { ...READY, rU: V(-0.4, -0.2, 0.9), rF: V(-0.05, 0.85, 0.52), lU: V(0.5, -0.35, 0.8), lF: V(0.2, 0.3, 0.93), lean: 0.22, drop: 0.12 };
// 移動中：兩手跟著步伐抬高（不是慢跑那樣甩）
const MOVE_ARMS = { rU: V(-0.45, -0.6, 0.66), rF: V(0.05, 0.72, 0.69), lU: V(0.75, -0.55, 0.37), lF: V(0.45, 0.25, 0.86) }; // 拍子舉在身前、手肘彎；非持拍手彎著在身體旁邊平衡
// 跨步（右腳在前）
const LUNGE = {
  rT: V(-0.12, -0.35, 0.93), rS: V(-0.08, -0.97, 0.2),
  lT: V(0.18, -0.8, -0.57), lS: V(0.08, -0.35, -0.93),
  lean: 0.18, drop: 0.12, // 跨步再往下降多少由腳的距離自動算
};
const HALF = { rT: V(-0.25, -0.85, 0.45), rS: V(-0.12, -0.96, -0.2), lT: V(0.25, -0.88, 0.1), lS: V(0.12, -0.9, -0.4), drop: 0.2 };

// 正手頭頂：轉身引拍（手肘抬高、拍子舉起）→ 往上伸直擊球 → 往身體前下方收拍
const OVER = {
  prep: { ...READY, rU: V(-0.98, 0.08, -0.18), rF: V(-0.12, 0.97, -0.2), lU: V(0.3, 0.9, 0.3), lF: V(0.25, 0.95, 0.2), lean: -0.05, yaw: -0.8, drop: 0.1,
          rT: V(-0.2, -0.9, -0.3), lT: V(0.2, -0.9, 0.35) },
  hit: { ...READY, rU: V(-0.22, 0.88, 0.42), rF: V(-0.08, 0.86, 0.5), lU: V(0.3, -0.45, 0.84), lF: V(-0.35, 0.1, 0.93), lean: 0.1, yaw: 0.3, drop: 0.02 },
  follow: { ...READY, rU: V(0.55, -0.6, 0.58), rF: V(0.75, -0.55, 0.35), lU: V(0.25, -0.75, 0.6), lF: V(-0.3, -0.2, 0.93), lean: 0.35, yaw: 1.0, drop: 0.12,
            rT: V(-0.2, -0.85, 0.45), lT: V(0.2, -0.9, -0.3) },
};
OVER.drop = { ...OVER.prep, rU: V(-0.62, 0.62, 0.48), rF: V(0.12, -0.72, -0.68), lU: V(0.35, 0.3, 0.88), lF: V(0.1, -0.2, 0.97), yaw: -0.35, lean: 0, drop: 0.08 };
if (!globalThis.__hiOld && !globalThis.__rhythmOld) { // 照影片：準備時手肘在肩膀下面、手在頭旁邊，左手指球；揮之前手肘先帶上來、前臂往後倒平
  Object.assign(OVER.prep, { rU: V(-0.72, -0.62, 0), rF: V(-0.3, 0.92, 0.12), lU: V(0.5, 0.75, 0.42), lF: V(0.4, 0.87, 0.3) });
  Object.assign(OVER.drop, { rU: V(-0.66, 0.42, 0.55), rF: V(-0.15, -0.25, -0.95) });
}
// 頭頂（繞頭）：球在左上方，身體往左側彎
const RTH = {
  prep: { ...OVER.prep, tilt: -0.15 },
  hit: { ...OVER.hit, rU: V(0.15, 0.97, 0.12), rF: V(0.25, 0.95, 0.2), tilt: -0.4, yaw: 0.1 },
  follow: { ...OVER.follow, tilt: -0.2 },
  drop: { ...OVER.drop, tilt: -0.25 },
};
// 反手頭頂（背對網）：拍子從左肩前方往上、往網的方向（身體後方）打
const BOVER_LEGS = { rT: V(-0.12, -0.6, 0.79), rS: V(-0.08, -0.97, 0.15), lT: V(0.18, -0.88, -0.42), lS: V(0.08, -0.6, -0.8), drop: 0.22 };
const BOVER = {
  prep: { ...READY, ...BOVER_LEGS, rU: V(0.35, 0.55, 0.76), rF: V(0.3, -0.85, 0.42), lU: V(0.45, -0.75, -0.48), lF: V(0.25, -0.9, 0.1), lean: 0.1, yaw: 0.3 },
  hit: { ...READY, ...BOVER_LEGS, rU: V(-0.3, 0.95, -0.05), rF: V(-0.25, 0.96, -0.1), lU: V(0.5, -0.75, 0.3), lF: V(0.3, -0.9, 0.2), lean: -0.05, yaw: -0.2 },
  follow: { ...READY, ...BOVER_LEGS, rU: V(-0.38, 0.88, -0.28), rF: V(-0.32, 0.88, -0.35), lU: V(0.5, -0.75, 0.3), lF: V(0.3, -0.9, 0.2), lean: 0, yaw: -0.25 },
};
// 正手下手（挑球、放網）
const UNDER = {
  prep: { ...READY, ...LUNGE, rU: V(-0.55, -0.7, 0.45), rF: V(-0.25, -0.35, 0.9), lU: V(0.6, 0.0, -0.8), lF: V(0.45, 0.05, -0.89), yaw: -0.2 }, // 手肘彎、拍頭靠手腕後扣放低
  hit: { ...READY, ...LUNGE, rU: V(-0.35, -0.65, 0.68), rF: V(-0.15, -0.5, 0.85), lU: V(0.55, 0.08, -0.83), lF: V(0.4, 0.12, -0.91), yaw: 0.05 },
  follow: { ...READY, ...LUNGE, rU: V(-0.25, 0.2, 0.95), rF: V(-0.05, 0.75, 0.65), lU: V(0.5, -0.3, -0.8), lF: V(0.4, -0.4, -0.8), yaw: 0.2 },
};
// 反手下手：拍子在身體左前方
const BUNDER = {
  prep: { ...READY, ...LUNGE, rU: V(0.3, -0.65, 0.7), rF: V(0.45, -0.3, 0.84), lU: V(0.55, -0.05, -0.83), lF: V(0.4, 0.0, -0.92), yaw: 0.8 },
  hit: { ...READY, ...LUNGE, rU: V(0.15, -0.55, 0.82), rF: V(0.3, -0.45, 0.85), lU: V(0.5, -0.2, -0.8), lF: V(0.4, -0.3, -0.85), yaw: 0.15 },
  follow: { ...READY, ...LUNGE, rU: V(-0.05, 0.2, 0.98), rF: V(0.05, 0.75, 0.65), lU: V(0.5, -0.3, -0.8), lF: V(0.4, -0.4, -0.8), yaw: 0 },
};
// 挑球（下手往上挑）：引拍時手腕後扣、拍頭垂在身後下方 → 從下往上甩 → 收拍舉過頭、停一下
const LIFT = {
  prep: { ...READY, ...LUNGE, rU: V(-0.45, -0.75, 0.48), rF: V(-0.3, -0.9, -0.3), lU: V(0.6, 0.0, -0.8), lF: V(0.45, 0.05, -0.89), yaw: -0.3 }, // 手肘彎、拍頭靠手腕放到後下方（精簡）
  hit: { ...READY, ...LUNGE, rU: V(-0.3, -0.6, 0.74), rF: V(-0.12, -0.55, 0.83), lU: V(0.55, 0.08, -0.83), lF: V(0.4, 0.12, -0.91), yaw: 0.05 },
  follow: { ...READY, ...LUNGE, rU: V(-0.15, 0.55, 0.82), rF: V(0.0, 0.8, 0.6), lU: V(0.55, -0.4, -0.73), lF: V(0.4, -0.5, -0.77), yaw: 0.3, lean: (LUNGE.lean ?? 0.3) * 0.6 },
  prepT: -0.2, hold: 0.36, // 引拍短；收拍高舉多停一下，看得出是挑球
};
const BLIFT = {
  prep: { ...READY, ...LUNGE, rU: V(0.35, -0.7, 0.62), rF: V(0.45, -0.85, -0.25), lU: V(0.55, -0.05, -0.83), lF: V(0.4, 0.0, -0.92), yaw: 0.9 },
  hit: { ...READY, ...LUNGE, rU: V(0.15, -0.55, 0.82), rF: V(0.25, -0.5, 0.83), lU: V(0.5, -0.2, -0.8), lF: V(0.4, -0.3, -0.85), yaw: 0.2 },
  follow: { ...READY, ...LUNGE, rU: V(0.1, 0.55, 0.83), rF: V(-0.05, 0.8, 0.6), lU: V(0.5, -0.4, -0.77), lF: V(0.4, -0.5, -0.77), yaw: -0.1, lean: (LUNGE.lean ?? 0.3) * 0.6 },
  prepT: -0.2, hold: 0.36,
};
// 撲球：拍子先高舉在身前、手腕後扣 → 手腕往下一壓（短、快）→ 收拍很短停在身前；拿拍腳往前跨
const KILL = {
  prep: { ...READY, rU: V(-0.45, 0.45, 0.77), rF: V(-0.1, 0.95, 0.3), lU: V(0.8, 0.0, -0.6), lF: V(0.55, 0.15, -0.82), lean: 0.15, yaw: -0.2, drop: 0.03 },
  hit: { ...READY, rU: V(-0.3, 0.38, 0.87), rF: V(-0.05, 0.42, 0.91), lU: V(0.75, -0.05, -0.66), lF: V(0.5, 0.05, -0.86), lean: 0.18, yaw: 0.1, drop: 0.03 },
  follow: { ...READY, rU: V(-0.25, 0.05, 0.97), rF: V(0, -0.3, 0.95), lU: V(0.75, -0.3, -0.58), lF: V(0.5, -0.1, -0.86), lean: 0.2, yaw: 0.15, drop: 0.04 },
  prepT: -0.16,
};
const O15 = !!(globalThis.__rhythmOld || globalThis.__v14815); // 測試用：1.48.16 照影片骨架改反手撲球、背後、胯下、魚躍之前
// 反手撲球：拍子舉在身體左前方、手肘帶頭 → 反手往下一壓
const BKILL = {
  prep: { ...READY, rU: V(0.35, 0.45, 0.82), rF: V(0.5, 0.75, 0.43), lU: V(0.6, -0.45, -0.66), lF: V(0.4, -0.3, -0.87), lean: 0.15, yaw: 0.55, drop: 0.03 },
  hit: { ...READY, rU: V(0.15, 0.38, 0.91), rF: V(0.15, 0.38, 0.91), lU: V(0.6, -0.45, -0.66), lF: V(0.4, -0.3, -0.87), lean: 0.18, yaw: 0.2, drop: 0.03 },
  follow: { ...READY, rU: V(0.05, 0.05, 0.99), rF: V(-0.1, -0.25, 0.96), lU: V(0.6, -0.5, -0.62), lF: V(0.4, -0.35, -0.85), lean: 0.2, yaw: 0.1, drop: 0.04 },
  prepT: -0.16,
};
if (!O15) { // 影片骨架（Shuttle Life HzvG0Pdzwmg，經作者同意）：手肘抬到肩膀高、前臂立著等，往前輕輕一點、手臂伸直，身體往前傾約 18 度；動作很小
  Object.assign(BKILL.prep, { rU: V(-0.05, 0.1, 0.99), rF: V(0.36, 0.72, 0.6), lean: 0.22, yaw: 0.4 });
  Object.assign(BKILL.hit, { rU: V(-0.1, 0.3, 0.95), rF: V(-0.02, 0.44, 0.9), lean: 0.3, yaw: 0.22 });
  Object.assign(BKILL.follow, { rU: V(-0.12, 0.12, 0.98), rF: V(-0.05, 0.2, 0.98), lean: 0.32, yaw: 0.18 });
}
// 網前（放網、搓球、勾對角）：拿拍手伸到身前、拍面接近水平、動作很小；另一隻手往後平衡
const NET = {
  prep: { ...READY, ...LUNGE, rU: globalThis.__rhythmOld ? V(-0.4, -0.6, 0.69) : V(-0.5, -0.85, 0.12), rF: V(-0.15, 0.3, 0.94), lU: V(0.6, -0.1, -0.79), lF: V(0.45, 0.0, -0.89), yaw: -0.1 }, // 跑過去時拍子舉在身前，落地才伸出去
  hit: { ...READY, ...LUNGE, rU: V(-0.28, -0.22, 0.93), rF: V(-0.12, 0.02, 0.99), lU: V(0.55, 0.08, -0.83), lF: V(0.4, 0.12, -0.91), yaw: 0 },
  follow: { ...READY, ...LUNGE, rU: V(-0.25, -0.15, 0.96), rF: V(-0.08, 0.15, 0.98), lU: V(0.5, -0.3, -0.8), lF: V(0.35, -0.45, -0.82), yaw: 0.05 },
};
const BNET = {
  prep: { ...READY, ...LUNGE, rU: V(0.1, -0.6, 0.79), rF: V(0.35, 0.3, 0.89), lU: V(0.5, -0.5, -0.7), lF: V(0.35, -0.5, -0.79), yaw: 0.6 },
  hit: { ...READY, ...LUNGE, rU: V(0.18, -0.22, 0.96), rF: V(0.28, 0.02, 0.96), lU: V(0.5, -0.25, -0.83), lF: V(0.35, -0.4, -0.85), yaw: 0.15 },
  follow: { ...READY, ...LUNGE, rU: V(0.12, -0.15, 0.98), rF: V(0.18, 0.15, 0.97), lU: V(0.5, -0.3, -0.8), lF: V(0.35, -0.45, -0.82), yaw: 0.1 },
};
// 正手側身（平抽、擋網）
const SIDE = {
  prep: { ...READY, rU: V(-0.85, -0.3, 0.1), rF: V(-0.3, 0.85, -0.3), lU: V(0.75, -0.35, 0.45), lF: V(0.5, 0.2, 0.84), yaw: -0.55, drop: 0.14 }, // 手肘彎、拍子在肩旁（不是手臂打直往外伸）
  hit: { ...READY, rU: V(-0.7, 0, 0.7), rF: V(-0.2, 0.3, 0.93), yaw: 0.1, drop: 0.14 },
  follow: { ...READY, rU: V(0.2, 0, 0.97), rF: V(0.6, 0.2, 0.77), yaw: 0.45, drop: 0.12 },
};
// 反手側身：拍子在身體左邊
const BSIDE = {
  prep: { ...READY, rU: V(0.55, -0.2, 0.8), rF: V(0.7, 0.35, 0.6), lU: V(0.6, -0.6, -0.5), lF: V(0.4, -0.8, -0.4), yaw: 1.0, drop: 0.14 },
  hit: { ...READY, rU: V(0.2, -0.1, 0.97), rF: V(0.45, 0.25, 0.85), lU: V(0.6, -0.6, -0.5), lF: V(0.4, -0.8, -0.4), yaw: 0.1, drop: 0.14 },
  follow: { ...READY, rU: V(-0.45, 0, 0.9), rF: V(-0.6, 0.3, 0.75), lU: V(0.6, -0.6, -0.5), lF: V(0.4, -0.8, -0.4), yaw: -0.45, drop: 0.12 },
};
// 發球站姿
const SERVE_B = { // 反手發短球：右腳在前，拍子橫在身體前方，左手拿球在拍前
  ...READY, rT: V(-0.15, -0.88, 0.45), rS: V(-0.1, -0.97, -0.1), lT: V(0.18, -0.95, -0.25), lS: V(0.1, -0.95, -0.3),
  rU: V(-0.1, -0.75, 0.65), rF: V(0.55, -0.3, 0.78), lU: V(0.3, -0.45, 0.85), lF: V(0, 0.15, 0.99), lean: 0.22, drop: 0.06, tw: 0, ltw: 0,
};
const SERVE_F = { // 正手發高遠：左腳在前，拍子往後拉
  ...READY, lT: V(0.15, -0.88, 0.45), lS: V(0.1, -0.97, -0.1), rT: V(-0.2, -0.92, -0.3), rS: V(-0.1, -0.95, -0.3),
  rU: V(-0.6, -0.45, -0.6), rF: V(-0.4, 0.3, -0.85), lU: V(0.3, -0.2, 0.93), lF: V(0.1, 0, 1), lean: 0.1, yaw: -0.4, drop: 0.04, tw: 0, ltw: 0,
};
const RECEIVE = { // 接發球：左腳在前、拍子舉高、重心低
  ...READY, lT: V(0.18, -0.85, 0.5), lS: V(0.1, -0.97, -0.15), rT: V(-0.22, -0.9, -0.35), rS: V(-0.1, -0.9, -0.42),
  rU: V(-0.6, -0.3, 0.55), rF: V(-0.1, 0.92, 0.35), lU: V(0.6, -0.2, 0.6), lF: V(0.3, 0.3, 0.9), lean: 0.3, drop: 0.16,
};
const SERVEB = {
  prep: SERVE_B,
  hit: { ...SERVE_B, rU: V(0.05, -0.7, 0.7), rF: V(0.3, -0.1, 0.95) },
  follow: { ...SERVE_B, rU: V(0.05, -0.6, 0.8), rF: V(0.2, 0.3, 0.93) },
};
const SERVEF = {
  prep: SERVE_F,
  hit: { ...SERVE_F, rU: V(-0.3, -0.75, 0.6), rF: V(-0.1, -0.4, 0.9), yaw: 0 },
  follow: { ...SERVE_F, rU: V(0.2, 0.5, 0.85), rF: V(0.4, 0.8, 0.4), yaw: 0.4, rT: V(-0.2, -0.85, 0.45), lT: V(0.15, -0.95, -0.2) },
};
// 花式：背後接球（拍子繞到背後）、胯下球（彎腰從兩腿之間打）、魚躍救球（撲出去、趴一下）
const BEHIND = {
  prep: { ...READY, rU: V(-0.55, -0.5, -0.67), rF: V(0.5, -0.3, -0.81), lU: V(0.5, -0.4, 0.77), lF: V(0.2, 0, 0.98), yaw: -0.3, lean: 0.25, drop: 0.15 },
  hit: { ...READY, rU: V(-0.35, -0.55, -0.76), rF: V(0.85, -0.05, -0.52), lU: V(0.55, -0.3, 0.78), lF: V(0.2, 0.1, 0.97), yaw: 0.3, lean: 0.25, drop: 0.15 },
  follow: { ...READY, rU: V(-0.1, -0.6, -0.8), rF: V(0.9, 0.2, -0.38), lU: V(0.5, -0.4, 0.77), lF: V(0.2, 0, 0.98), yaw: 0.5, lean: 0.2, drop: 0.12 },
};
const TWEENER = {
  prep: { ...READY, rU: V(-0.15, -0.95, 0.25), rF: V(0.05, -0.7, 0.71), lU: V(0.5, -0.5, 0.7), lF: V(0.3, -0.2, 0.93), lean: 1.0, drop: 0.25 },
  hit: { ...READY, rU: V(-0.05, -0.9, -0.43), rF: V(0.05, -0.45, -0.89), lU: V(0.5, -0.4, 0.77), lF: V(0.3, -0.1, 0.95), lean: 1.15, drop: 0.28 },
  follow: { ...READY, rU: V(0, -0.7, -0.71), rF: V(0, -0.1, -0.99), lU: V(0.5, -0.4, 0.77), lF: V(0.3, 0, 0.95), lean: 0.9, drop: 0.22 },
};
if (!O15) { // 影片骨架。背後（shuttler studio -VwTahEl8Jo，經作者同意）：手臂先往右下甩開 → 貼著身體繞到背後、拍子從左邊伸出去；左前臂橫在肚子前；上身幾乎是直的
  Object.assign(BEHIND.prep, { rU: V(-0.7, -0.69, -0.18), rF: V(-0.64, -0.75, 0.16), lU: V(0.38, -0.91, 0.1), lF: V(-0.45, -0.8, 0.4), yaw: -0.15, lean: 0.17, drop: 0.12 });
  Object.assign(BEHIND.hit, { rU: V(-0.25, -0.7, -0.67), rF: V(0.87, 0.14, -0.47), lU: V(0.28, -0.91, 0.3), lF: V(-0.86, -0.42, 0.28), yaw: 0.3, lean: 0.12, drop: 0.08 });
  Object.assign(BEHIND.follow, { rU: V(-0.42, -0.87, -0.26), rF: V(-0.25, -0.95, 0.18), lU: V(0.32, -0.94, 0.1), lF: V(-0.7, -0.62, 0.35), yaw: 0.35, lean: 0.17, drop: 0.08 });
  // 胯下（Sweet Spot Badminton YJ8BNsu1xRQ，經作者同意）：拍子先舉高 → 沿著身體前面往下甩、手臂幾乎伸直從兩腿之間過；上身只彎約 28 度，不是整個折下去
  Object.assign(TWEENER.prep, { rU: V(-0.12, -0.6, 0.79), rF: V(0.12, 0.9, 0.42), lU: V(0.4, -0.9, 0.1), lF: V(0.5, -0.62, 0.6), lean: 0.42, drop: 0.14 });
  Object.assign(TWEENER.hit, { rU: V(-0.2, -0.88, -0.43), rF: V(0.12, -0.7, -0.7), lU: V(0.35, -0.92, -0.15), lF: V(0.42, -0.8, 0.42), lean: 0.52, drop: 0.16 });
  Object.assign(TWEENER.follow, { rU: V(-0.22, -0.86, -0.46), rF: V(0.1, -0.62, -0.78), lU: V(0.35, -0.9, -0.25), lF: V(0.36, -0.88, 0.3), lean: 0.52, drop: 0.14 });
}
const DIVE = {
  prep: { ...READY, ...LUNGE, rU: V(-0.3, -0.3, 0.9), rF: V(-0.1, -0.2, 0.97), lU: V(0.6, -0.1, 0.79), lF: V(0.4, 0, 0.92), lean: 0.6 },
  hit: { ...READY, rU: V(-0.2, 0.85, 0.48), rF: V(-0.1, 0.9, 0.42), lU: V(0.3, 0.75, 0.59), lF: V(0.2, 0.85, 0.49), lean: 0.1, drop: 0 },
  follow: { ...READY, rU: V(-0.25, 0.8, 0.55), rF: V(-0.1, 0.75, 0.65), lU: V(0.35, 0.6, 0.72), lF: V(0.2, 0.4, 0.89), lean: 0.15, drop: 0 },
  long: true, // 撲倒後要停一下才起來
};
// 每個動作的手腕和前臂：準備時扣腕、外旋 → 擊球時甩腕、內旋 → 收拍
// [wZ 手腕前後扣（屈／伸）, tw 前臂轉, wY 手腕往拇指側（＋，拍頭翹起）／小指側（－，拍頭往下壓）]
// 擊球那一瞬間的手腕另外由「拍頭找球」接手（見 update），這裡管的是準備和收拍
// 反手挑球、正反手放網的身體和左手（2026-12-31 照真人骨架）：[引拍, 擊球, 收拍]，數字＝影片量到的平均（弧度、方向）
//   反手挑球：KNSU「Rückhand Unterhand Clear (6)」5rWsYFAfdtM、黃嘉欣羽球小教室「反手拍挑球」Q4-yicel6WQ；放網：黃嘉欣羽球小教室「正反手網前放小球」so0MT8fTkMY（都是 CC BY）
// 重點：右腳跨出去時右肩也送出去（肩膀轉左 50～65 度），左手往後張開平衡；以前幾乎正對網子只伸手
const V88 = () => !(RO() || globalThis.__v1488);
if (V88()) for (const [K, yaw, lean, tilt, lU, lF] of [
  [NET, [0.75, 0.95, 0.9], [0.26, 0.34, 0.4], [0, -0.03, -0.1], [[0.5, -0.6, -0.5], [0.55, -0.28, -0.76], [0.55, -0.5, -0.65]], [[0.95, -0.1, 0.1], [0.83, -0.2, -0.5], [0.88, -0.3, -0.3]]],
  [BNET, [0.95, 0.95, 1.0], [0.16, 0.22, 0.32], [0.03, 0.04, 0.03], [[0.5, -0.65, -0.4], [0.35, -0.62, -0.68], [0.35, -0.76, -0.52]], [[0.8, -0.1, 0.2], [0.77, -0.42, -0.35], [0.5, -0.72, 0]]],
  [BLIFT, [0.77, 0.95, 0.66], [0.14, 0.2, 0.22], [-0.05, -0.08, -0.1], [[-0.05, -0.84, -0.52], [-0.02, -0.8, -0.59], [0.05, -0.8, -0.58]], [[0.05, -0.9, -0.42], [0, -0.87, -0.47], [0, -0.87, -0.45]]],
]) ['prep', 'hit', 'follow'].forEach((ph, i) => { K[ph] = { ...K[ph], yaw: yaw[i], lean: lean[i], tilt: tilt[i], lU: V(...lU[i]).normalize(), lF: V(...lF[i]).normalize() }; });
// 平抽、擋網、接殺（2026-12-30 照真人骨架，黃嘉欣羽球小教室，CC BY）：反手抽球 aHba-3B-c20、正手平球 e0c794hPlWg、防守 gjHBuG6P2Pc
// 肩膀轉向和手臂都是「相對球網」的方向（ny: 1＝算的時候扣掉身體已經轉的）；[引拍, 擊球, 收拍]；BY＝這種球身體轉多少（弧度）
// 重點：正手側身、手肘先彎 85 度再甩出去；反手右肩朝網、肩膀幾乎不轉，靠前臂把手臂打直；低手接殺身體往球那邊壓下去
const DBY = { side: -0.6, bside: 0.8, under: 0, bunder: 0.8 };
const nf = (v, y) => V(v[0] * Math.cos(y) + v[2] * Math.sin(y), v[1], -v[0] * Math.sin(y) + v[2] * Math.cos(y)); // 繞 Y 軸轉 y（相對球網 → 相對身體：y＝負的身體轉向）
const V14811 = () => !(RO() || globalThis.__v14810);
if (V14811()) {
  for (const [K, y, yaw, lean, tilt, rU, rF, lU, lF, rd] of [
    [SIDE, DBY.side, [-1.25, -0.9, -0.45], [0.02, 0.04, 0.08], [0.1, 0.15, 0.2], [[-0.4, -0.9, 0.0], [-0.42, -0.55, 0.72]], [[-0.8, 0.28, -0.5], [-0.45, 0, 0.89]], [[-0.1, -0.66, 0.7], [0, -0.66, 0.7], [0.15, -0.7, 0.65]], [[-0.5, 0.15, 0.8], [-0.55, 0.1, 0.8], [-0.4, 0, 0.9]], [-0.35, 0.85, -0.4]],
    [BSIDE, DBY.bside, [0.75, 0.8, 0.85], [0.08, 0.08, 0.1], [-0.18, -0.22, -0.26], [[0.3, -0.75, 0.58], [0.02, -0.45, 0.9]], [[0.9, 0, 0.42], [0.18, 0, 0.98]], [[0.2, -0.97, 0.05], [0.25, -0.96, -0.05], [0.28, -0.95, -0.08]], [[-0.3, -0.6, 0.74], [-0.12, -0.75, 0.65], [0, -0.8, 0.6]], [0.35, -0.75, 0.5]],
    [UNDER, DBY.under, [-0.2, 0.12, 0.65], [0.2, 0.18, 0.15], [0.08, 0.06, 0], [[-0.35, -0.93, 0.05], null], [[-0.5, -0.65, 0.55], null], [[0.57, -0.76, 0.32], [0.45, -0.84, 0.25], [0.42, -0.88, 0.2]], [[-0.3, -0.1, 0.9], [0.35, -0.4, 0.82], [0.7, 0, 0.7]], null],
    [BUNDER, DBY.bunder, [0.35, 0.8, 0.8], [0.4, 0.46, 0.4], [-0.2, -0.26, -0.22], [[-0.2, -0.95, 0.05], null], [[0.8, -0.5, 0.33], null], [[-0.1, -0.85, -0.4], [-0.3, -0.66, -0.68], [-0.1, -0.8, -0.55]], [[-0.1, -0.95, 0.1], [-0.12, -0.85, -0.5], [0.1, -0.98, 0]], null],
  ]) {
    ['prep', 'hit', 'follow'].forEach((ph, i) => { K[ph] = { ...K[ph], ny: 1, yaw: yaw[i], lean: lean[i], tilt: tilt[i], lU: nf(lU[i], -y), lF: nf(lF[i], -y) }; if (rU[i]) { K[ph].rU = nf(rU[i], -y); K[ph].rF = nf(rF[i], -y); } });
    if (rd) K.prepRd = nf(rd, -y);
    if (K === BUNDER) { K.prep.drop = 0.18; K.hit.drop = 0.21; K.follow.drop = 0.17; } // 往左壓低的同時要蹲低，不然右肩抬高就搆不到球
  }
  Object.assign(DEFENSE, { rU: V(-0.42, -0.88, 0.2), rF: V(0.12, -0.2, 0.95), lU: V(0.42, -0.87, 0.28), lF: V(0.45, -0.28, 0.85), lean: 0.32 }); // 等殺球：手肘在身體旁邊、前臂往前，上身前傾約 20 度
}
// 擊球前手肘先彎著帶頭、碰到球才打直（影片：反手挑球擊球前 0.1～0.2 秒彎 50 度、放網彎 45～60 度）：[最多再彎幾弧度, 從幾秒前開始放開, 上臂分到幾成]
// 反手高遠、撲球、發球（2026-12-30 照真人骨架）：[引拍, 擊球, 收拍]，手臂都是相對球網的方向；y＝那時候身體轉多少
//   反手高遠：黃嘉欣羽球小教室「反手後場長球」UW0ed-ymbKo（CC BY）；撲球：黃嘉欣「正手撲球及發力」PxzCYLpvhg8（經作者同意）；反手發球：黃嘉欣「反手發球」TZMJ6YBIri8（CC BY）；正手發高遠：KNSU「Hoher Aufschlag (1)」q8kLjvW1Nb4（CC BY）
// 重點：反手高遠準備時背對網、擊球時轉成右肩對網，打完手臂很快停住往前收；撲球手肘先在胸前、拍子倒到頭後面，最後一瞬間前臂甩出去，左手往後張開
const V14813 = () => !(RO() || globalThis.__v14812);
const V17 = () => !(RO() || globalThis.__v14816);
const V14815 = () => !(RO() || globalThis.__v14814);
const DROPS = new Set(['fastdrop', 'slowdrop', 'slicedrop']);
const V14814 = () => !(RO() || globalThis.__v14813);
// 接發球站姿（2026-12-31 照真人骨架：黃嘉欣「奇數位接發球」hcPacGMwBIo，經作者同意）：左腳在前蹲低、右腳拉到後面腳跟抬起，上身前傾約 22 度，拍子舉在身前、左手靠近拍子
if (V14814()) Object.assign(RECEIVE, { rU: V(-0.45, -0.82, 0.36).normalize(), rF: V(-0.2, 0.3, 0.93).normalize(), lU: V(0.3, -0.82, 0.48).normalize(), lF: V(-0.2, 0.25, 0.95).normalize(), lean: 0.38, yaw: -0.15, drop: 0.2 });
if (V14813()) {
  for (const [K, ys, yaw, lean, tilt, rU, rF, lU, lF, rd] of [
    [BOVER, [2.3, 2.2, 1.95], [2.6, 1.45, 1.1], [0.14, 0.04, 0], [0.03, 0.02, 0.02], [[0.95, -0.25, 0.05], [0.12, 0.85, 0.5], [0.08, 0.1, 0.99]], [[-0.3, 0.16, -0.93], [-0.12, 0.97, 0.2], [-0.02, 0.5, 0.87]], [[-0.1, -0.97, -0.15], [-0.08, -0.93, -0.36], [-0.05, -0.8, -0.6]], [[0.24, -0.85, -0.45], [0.2, -0.93, -0.3], [0.35, -0.7, -0.6]], [-0.8, 0.5, -0.25]],
    [KILL, [0, 0, 0], [-0.12, 0.3, 0.5], [0.3, 0.38, 0.42], [0.04, 0.03, 0.1], [[-0.52, -0.42, 0.7], [-0.2, 0.15, 0.97], [-0.34, -0.12, 0.93]], [[-0.03, 0.95, 0.28], [0.08, 0.4, 0.91], [0.1, 0.15, 0.98]], [[0.58, -0.45, 0.6], [0.6, 0.1, 0.55], [0.98, 0.08, -0.1]], [[0.4, 0.1, 0.9], [0.7, 0.1, 0.4], [0.96, 0.05, -0.25]], [0, 0.72, -0.7]],
    [SERVEB, [0, 0, 0], [-0.1, -0.08, -0.12], [0.1, 0.1, 0.1], [-0.03, -0.03, -0.04], [[-0.54, -0.79, 0.29], [-0.5, -0.76, 0.42], [-0.5, -0.76, 0.42]], [[0.02, -0.2, 0.98], [0.02, -0.1, 0.99], [-0.2, 0.0, 0.98]], [[0.34, -0.62, 0.71], [0.36, -0.62, 0.7], [0.6, -0.55, 0.58]], [[-0.45, -0.12, 0.88], [-0.42, -0.1, 0.9], [0.2, -0.3, 0.93]], [0.6, -0.5, 0.62]],
  ]) {
    ['prep', 'hit', 'follow'].forEach((ph, i) => { K[ph] = { ...K[ph], ny: 1, yaw: yaw[i], lean: lean[i], tilt: tilt[i], rU: nf(rU[i], -ys[i]).normalize(), rF: nf(rF[i], -ys[i]).normalize(), lU: nf(lU[i], -ys[i]).normalize(), lF: nf(lF[i], -ys[i]).normalize() }; });
    K.prepRd = nf(rd, -ys[0]).normalize();
  }
  Object.assign(SERVE_B, { ...SERVEB.prep, drop: 0.05 }); for (const ph of ['prep', 'hit', 'follow']) SERVEB[ph].drop = 0.05;
  BOVER.prep.drop = 0.16; BOVER.hit.drop = 0.03; BOVER.follow.drop = 0.08; // 影片：擊球時腿幾乎站直（以前蹲著打，搆不到球）
  // 繞頭頂：身體往左後方倒、左手收在胸前（黃嘉欣「繞頭拍」yCI84yaKA5M，經作者同意）
  RTH.prep.tilt = -0.2; RTH.hit.tilt = -0.5; RTH.follow.tilt = -0.45;
  const L = [V(0.2, -0.12, 0.97), V(-0.42, 0.15, 0.9)], A = [V(0.8, 0.25, 0.5), V(0.87, 0.35, 0.35)];
  Object.assign(SERVEF.prep, { ny: 0, yaw: -1.1, lean: -0.02, tilt: 0.09, drop: 0.05, rU: V(-0.2, -0.65, -0.73), rF: V(-0.47, -0.24, -0.85), lU: L[0], lF: L[1] });
  Object.assign(SERVEF.hit, { yaw: -0.55, lean: -0.19, tilt: 0.06, drop: 0.05, rU: V(-0.35, -0.72, 0.6), rF: V(-0.2, -0.35, 0.92), lU: V(0.45, -0.1, 0.89), lF: V(0.15, 0.2, 0.97) });
  Object.assign(SERVEF.follow, { yaw: 0.45, lean: -0.2, tilt: -0.03, drop: 0.03, rU: V(0.15, 0.2, 0.97), rF: V(0.85, 0.35, -0.35), lU: A[0], lF: A[1] });
  SERVEF.prepRd = V(-0.2, 0.35, -0.9); SERVEF.tk = true;
}
const LEAD = { blift: [0.85, 0.13, 0.5], bnet: [0.5, 0.2, 0.45], net: [0.5, 0.2, 0.45] }; if (V14811()) Object.assign(LEAD, { under: [0.8, 0.13, 0.5], bunder: [0.85, 0.13, 0.5] });
const WRIST = {
  OVER: [[-1.0, -0.5, 0.35], [0.05, 0.35, 0], [0.7, 0.9, -0.45]],
  RTH: [[-1.0, -0.5, 0.35], [0.05, 0.35, 0], [0.7, 0.9, -0.45]],
  BOVER: [[0.7, 0.6, 0.35], [0, 0, 0], [-0.6, -0.6, -0.35]],
  UNDER: [[-0.7, -0.3, -0.25], [0, 0.2, 0], [0.5, 0.6, 0.35]],
  LIFT: [[-1.1, -0.5, -0.25], [0, 0.25, 0], [0.9, 0.8, 0.4]],
  KILL: [[-0.4, -0.2, 0.45], [0.6, 0.3, 0], [0.95, 0.5, -0.5]],   // 撲球準備：手腕只微扣（拍頭朝上在身前）
  BKILL: [[0.4, 0.25, 0.45], [-0.5, 0, 0], [-0.85, -0.3, -0.5]],
  BLIFT: [[0.9, 0.6, -0.25], [0, 0, 0], [-0.8, -0.6, 0.35]],
  BUNDER: [[0.5, 0.4, -0.2], [0, 0, 0], [-0.4, -0.3, 0.3]],
  SIDE: [[-0.85, -0.4, 0.25], [0, 0.25, 0], [0.6, 0.75, -0.25]],
  BSIDE: [[0.7, 0.5, 0.25], [0, 0, 0], [-0.5, -0.5, -0.25]],
  SERVEB: [[0.35, 0], [-0.1, 0], [0, 0]],
  NET: [[-0.45, -0.7, 0.15], [-0.1, -0.5, 0], [0, -0.4, 0]],
  BNET: [[0.4, 0.6, 0.15], [0.05, 0.45, 0], [0, 0.4, 0]],
  BEHIND: [[0.5, 0.4], [0, 0.2], [-0.3, 0]],
  TWEENER: [[-0.5, 0], [0.3, 0], [0.4, 0]],
  DIVE: [[-0.6, -0.4], [0, 0], [0.2, 0.2]],
  SERVEF: [[-0.8, -0.3], [0, 0.2], [0.6, 0.6]],
};
// 拍頭方向修正（2026-12-30 使用者：在右邊挑球、放小球看起來像反手）：正手的前臂原本轉到跟反手同一邊，拍頭橫過身體倒向左邊。
// 數字是用模型的骨架反推的：正手擊球時拍頭朝右前方、挑球收拍時拍頭朝上（原本朝下，看不出往上挑）
if (!RO()) Object.assign(WRIST, {
  NET: [[-0.7, 2.0, -0.6], [-0.7, 2.3, -0.6], [-0.5, 2.1, -0.45]],
  UNDER: [[-0.9, 2.2, 0.2], [-0.5, 2.0, -0.45], [-0.1, 0.9, -0.6]],
  LIFT: [[-0.3, 1.0, -0.3], [-0.5, 1.9, -0.45], [-0.3, 1.3, -0.3]],
  SIDE: [[0.5, 1.2, -0.6], [-0.5, 2.2, -0.6], [-0.1, 1.0, -0.6]],
  BUNDER: [[0.5, -0.4, 0], [0.3, 0.2, -0.3], [-0.3, 2.2, -0.6]],
  BLIFT: [[0.1, -0.1, -0.6], [0.3, 0, -0.3], [-0.5, 2.2, -0.6]],
  BSIDE: [[-0.5, 0.6, 0.3], [0.3, 0.8, -0.45], [-0.1, 1.6, -0.6]],
});
// 引拍、收拍轉體大一點（網前小球不加：放網本來就要小）
if (!RO()) for (const K of V14811() ? [LIFT, BLIFT, OVER, RTH] : [UNDER, BUNDER, LIFT, BLIFT, SIDE, BSIDE, OVER, RTH]) { K.prep = { ...K.prep, yaw: K.prep.yaw * 1.3 }; K.follow = { ...K.follow, yaw: K.follow.yaw * 1.25 }; }
for (const [name, K] of Object.entries({ OVER, RTH, BOVER, UNDER, BUNDER, LIFT, BLIFT, KILL, BKILL, SIDE, BSIDE, SERVEB, SERVEF, NET, BNET, BEHIND, TWEENER, DIVE })) {
  ['prep', 'hit', 'follow'].forEach((ph, i) => { K[ph] = { ...K[ph], wZ: WRIST[name][i][0], tw: WRIST[name][i][1], wY: WRIST[name][i][2] || 0 }; });
  if (K.drop) K.drop = { ...K.drop, wZ: -1.25, tw: -0.75, wY: 0.3 }; // 拍子下垂：手腕往後扣、前臂外旋、拇指側翹起
}
const RECOVER = { ...READY, rT: V(-0.18, -0.85, 0.48), rS: V(-0.1, -0.97, 0.05), lT: V(0.2, -0.92, -0.05), lS: V(0.1, -0.97, -0.15),
  rU: V(-0.4, -0.5, 0.75), rF: V(0, 0.5, 0.86), lean: 0.12, drop: 0.18 };
// 側邊接殺的大跨步（WIDE，骨架見 strokes_data.js）：球在旁邊、要跨一大步、球不高時，身體和手照這兩條。WD＝這一格混多少（每個角色更新時先設好）
let WD = 0;
const WGAIN = 1.4; // 遊戲的骨盆不會倒，只有脊椎以上在倒：要多倒一點，「髖到肩」那條線才跟影片一樣斜
const WMAP = { side: 'fh', under: 'fh', lift: 'fh', push: 'fh', spin: 'fh', fcross: 'fh', bside: 'bh', bunder: 'bh', blift: 'bh', bpush: 'bh', bspin: 'bh', cross: 'bh' }, WKIND = new Set(['side', 'under', 'lift', 'bside', 'bunder', 'blift']);
const wideRow = (s, d) => { const T = WIDE[s], ms = d * 1000; let i = 0; while (i < T.length - 2 && ms > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], u = Math.max(0, Math.min(1, (ms - a[0]) / (b[0] - a[0]))); return a.map((v, j) => v + (b[j] - v) * u); };
export const wideHip = (bh, d) => wideRow(bh ? 'bh' : 'fh', d)[2] * Math.PI / 180;
export const wideOf = (a, t, kind, tc) => (!O31 && a.wide && WKIND.has(kind) && (kind[0] === 'b') === a.wide.bh && Math.abs(tc - a.wide.t) < 0.35 ? a.wide.w : 0);
const KINDS = { behind: BEHIND, tweener: TWEENER, dive: DIVE, net: NET, bnet: BNET, over: OVER, rth: RTH, bover: BOVER, under: UNDER, bunder: BUNDER, lift: LIFT, blift: BLIFT, kill: KILL, bkill: BKILL, side: SIDE, bside: BSIDE, serveB: SERVEB, serveF: SERVEF };
// 放網、正反手挑球、平抽：上半身（肩膀、前傾、兩隻手臂）逐格播影片骨架（strokes_data.js 的 TRK）。正手平抽的示範者整個人側站（肩膀轉到 110 度），遊戲裡人是面向網，肩膀只取 65%。以前只取引拍／擊球／收拍三個姿勢，中間是補的；
// 正手挑球雖然有軌，但拍子手擊球前被 PHI、擊球後被 FIN 蓋掉，等於沒播
const O23 = typeof window !== 'undefined' && !!(window.__rhythmOld || window.__v14810 || window.__v1488 || window.__noMocap || ['17', '18', '19', '20', '21', '22'].some(k => window['__v148' + k])); // 測試用：1.48.23 之前
const TKEY = { net: 'net', bnet: 'net', lift: 'lift', blift: 'lift', side: 'drive', bside: 'drive' }; // 收拍只給這種球用（推球、搓球、勾對角、擋網有自己量的收拍）
const TEND = { net: 0.5, bnet: 0.5, lift: 0.6, blift: 0.5, side: 0.34, bside: 0.2 }, THOLD = { net: 0.07, bnet: 0.07, lift: 0.09, blift: 0.1, side: 0.11, bside: 0.11 }; // 影片播到擊球後幾秒；球到了還沒滑：停在擊球前幾秒的姿勢等
const lowLean = y => (y == null ? 0 : (1 - WD) * 0.52 * smooth(clampN((0.75 - y) / 0.6, 0, 1))); // 球快落地才接到：上身多彎一點去撈（影片都是在胸口的高度打）
const O27 = O23 || (typeof window !== 'undefined' && ['23', '24', '25', '26'].some(k => window['__v148' + k])); // 測試用：1.48.27 之前
// 2027-01-01 使用者：全部都照骨架。其餘擊球也逐格播（TRK2）：名字是「球種」或「打出去的球路」，trkName 決定這一拍播哪一條
const O28 = O27 || (typeof window !== 'undefined' && !!window.__v14827); // 測試用：1.48.28 之前
const O29 = O28 || (typeof window !== 'undefined' && !!window.__v14828); // 測試用：1.48.29 之前
const O30 = O29 || (typeof window !== 'undefined' && !!window.__v14829); // 測試用：1.48.30 之前
const O31 = O30 || (typeof window !== 'undefined' && !!window.__v14831); // 測試用：1.48.32 之前
const PVM = typeof window !== 'undefined' && window.__pvm || 0.12; // 跑動時兩腳在骨盆左右方向至少差多少（公尺）
const O38 = typeof window !== 'undefined' && !!window.__v14838; // 測試用：1.48.39 之前
const O32 = O31 || (typeof window !== 'undefined' && !!window.__v14832); // 測試用：1.48.33 之前
const TK = O27 ? TRK : O28 ? { ...TRK, ...TRK2 } : O30 ? { ...TRK, ...TRK2, ...TRK3 } : O31 ? { ...TRK, ...TRK2, ...TRK3, ...TRK4 } : { ...TRK, ...TRK2, ...TRK3, ...TRK4, ...TRK5 }, // TRK4：1.48.30 又同意的 7 支； TRK3：2027-01-01 新得到同意的影片（真的擊球、左手看得到）
   HIK = new Set(['over', 'rth']);
if (!O27) { Object.assign(TEND, { push: 0.4, bpush: 0.34, spin: 0.4, cross: 0.45, under: 0.34, bunder: 0.34, kill: 0.4, bkill: 0.4, bover: 0.28, behind: 0.2, tweener: 0.4, serveB: 0.45, serveH: 0.4, serveF: 0.18, drop: 0.45, clear: 0.45, smash: 0.35, rth: 0.34 }); Object.assign(THOLD, { under: 0.1, bunder: 0.1, kill: 0.12, bkill: 0.1, bover: 0.12, behind: 0.12, tweener: 0.12, serveB: 0, serveH: 0, serveF: 0 }); }
if (!O28) { Object.assign(TEND, { serveD: 0.26, push: 0.25, bspin: 0.5, fcross: 0.07, kill: 0.32, bkill: 0.4, bover: 0.4, rth: 0.4, tweener: 0.5, behind: 0.4, bunder: 0.22 }); Object.assign(THOLD, { serveD: 0, bspin: 0.1, fcross: 0.1 }); }
if (!O30) TEND.fcross = 0.3;
const LOCAL = new Set(['behind', 'tweener']); // 這兩招的方向是相對胸口（影片裡的人背對或側對網，遊戲裡轉多少自己決定）
const NOLEFT = new Set(O27 ? [] : !O30 ? [] : !O28 ? ['spin'] : ['bunder', 'push', 'bpush', 'spin', 'kill', 'bkill', 'bover', 'tweener']); // 影片裡左手被身體擋住：左手照原本的姿勢，不用骨架猜的
const SIX = new Set(Object.keys(TRK));
function trkName(kind, key, post) { // post＝已經打到球（知道打出去的是什麼球）
  if (O23 || !kind) return null; if (O27) return TRK[kind] && (!post || key === TKEY[kind]) ? kind : null;
  if (HIK.has(kind)) return !post ? null : kind === 'rth' ? 'rth' : DROPS.has(key) ? 'drop' : SMASH_KEYS.has(key) ? 'smash' : 'clear'; // 還沒打到：手臂在 hiArm，身體在 overBody
  if (kind === 'serveB') return !key || key === 'sserve' ? 'serveB' : key === 'fserve' && !O28 ? 'serveD' : 'serveH';
  const net = kind === 'net' || kind === 'bnet', bk = kind === 'bnet' || kind === 'bunder';
  if (post && (net || kind === 'under' || bk)) { if (key === 'push') return bk ? 'bpush' : 'push'; if (key === 'spin' && (!bk || !O28)) return bk ? 'bspin' : 'spin'; if (key === 'cross' && (bk || !O28)) return bk ? 'cross' : 'fcross'; if (net && !['net', 'spin', 'cross'].includes(key)) return null; }
  if (post && (kind === 'lift' || kind === 'blift') && key !== 'lift') return null;
  return TK[kind] ? kind : null;
}
function trkAt(k, d, yaw) { // d＝離擊球幾秒；方向換成身體座標（yaw＝身體現在轉多少）
  const T = TK[k], loc = LOCAL.has(k), y0 = yaw, ms = Math.min(d, TEND[k]) * 1000; let i = 0; if (loc) yaw = 0; while (i < T.length - 2 && ms > T[i + 1][0]) i++;
  const a = T[i], b = T[i + 1], u = Math.max(0, Math.min(1, (ms - a[0]) / (b[0] - a[0]))), m = j => a[j] + (b[j] - a[j]) * u, r = Math.PI / 180, o = { ys: m(1) * r * (k === 'side' ? 0.65 : 1), lean: m(2) * r, tilt: m(3) * r };
  if (loc) o.ys += y0; // 呼叫的地方會扣掉身體轉的
  ['rU', 'rF', 'lU', 'lF'].forEach((n, j) => { o[n] = nf([m(4 + j * 3), m(5 + j * 3), m(6 + j * 3)], -yaw).normalize(); });
  if (WD > 0 && WMAP[k]) { // 大跨步：肩、身體往哪倒、兩隻手都往 WIDE 靠
    const q = wideRow(WMAP[k], d), ys = q[1] * r, y = clampN(ys - yaw, -1, 1), up = nf([q[3], q[4], q[5]], -yaw).normalize(), T = Math.asin(clampN(-up.x / Math.cos(y), -0.95, 0.95)), L = Math.atan2(up.z, up.y) - Math.atan2(Math.sin(T) * Math.sin(y), Math.cos(T)); // 先側傾再前傾，脊椎往上的方向剛好是影片量到的
    const ra = k === 'lift' || k === 'blift' ? WD * (1 - smooth(clampN(d / 0.12, 0, 1))) : WD; // 挑球：打完的收拍照挑球自己的
    o.ys += (ys - o.ys) * WD; o.lean += (L * WGAIN - o.lean) * WD; o.tilt += (T * WGAIN - o.tilt) * WD; ['rU', 'rF', 'lU', 'lF'].forEach((n, j) => { o[n] = dirMix(o[n], nf([q[6 + j * 3], q[7 + j * 3], q[8 + j * 3]], -yaw).normalize(), j < 2 ? ra : WD); });
  }
  return o;
}
if (!O28) { // 雙打防守站姿（2027-01-01，Jacobs Badminton QfBFWBwX4p4，經作者同意）：正面拍、比較低的那個人 38 格的中位數。以前是從背後拍的比賽，手往前伸多少只能取大概
  Object.assign(DBL.def, { rU: V(-0.5, -0.85, 0.1), rF: V(-0.06, -0.78, 0.58), lU: V(0.75, -0.51, 0.35), lF: V(0.51, -0.33, 0.77), lean: 0.24, tilt: 0 });
}
const NY = { kill: 0, bkill: O28 ? 0.8 : 0.4, bover: O28 ? 2.0 : 2.6, serveB: 0, serveF: 0 }; // 那時候身體大概轉多少
if (!O27) for (const k in TRK2) if (KINDS[k] && !HIK.has(k)) { const y = LOCAL.has(k) ? 0 : NY[k] ?? DBY[k] ?? 0.4, K = KINDS[k], arm = q => ({ ny: LOCAL.has(k) ? 0 : 1, yaw: q.ys, lean: q.lean, tilt: q.tilt, rU: q.rU, rF: q.rF, ...(NOLEFT.has(k) ? {} : { lU: q.lU, lF: q.lF }) });
  [['prep', -0.3], ['hit', 0], ['follow', Math.min(0.25, TEND[k])]].forEach(([ph, d]) => { K[ph] = { ...K[ph], ...arm(trkAt(k, d, y)) }; }); if (K.drop) K.drop = { ...K.drop, ...arm(trkAt(k, -0.12, y)) }; }
if (!O23) for (const k in TRK) { const y = DBY[k] ?? 0.4; [['prep', -0.3], ['hit', 0], ['follow', 0.25]].forEach(([ph, d]) => { const q = trkAt(k, d, y); KINDS[k][ph] = { ...KINDS[k][ph], ny: 1, yaw: q.ys, lean: q.lean, tilt: q.tilt, lU: q.lU, lF: q.lF, ...(ph === 'prep' && (k === 'side' || k === 'bside') ? (({ rU, rF }) => ({ rU, rF }))(trkAt(k, -0.15, y)) : {}) }; }); }
if (typeof window !== 'undefined') Object.assign(window, { __trkAt: trkAt, __trkName: trkName, __hiArm: hiArm, __TEND: TEND }); // 測試用
const O26 = typeof window !== 'undefined' && !!(window.__v14825 || window.__v14824 || window.__v14823 || window.__v14822); // 測試用：1.48.26 之前
const O25 = typeof window !== 'undefined' && !!(window.__v14824 || window.__v14823 || window.__v14822); // 測試用：1.48.25 之前
const O24 = typeof window !== 'undefined' && !!(window.__v14823 || window.__v14822); // 測試用：1.48.24 之前
const walkRow = (A, x) => { const n = A.length - 1, i = Math.min(n - 1, Math.floor(x)), u = x - i; return A[i].map((v, k) => v + (A[i + 1][k] - v) * u); };
const bodyOf = (q, o) => ({ yaw: q[0] * DEG1, lean: q[1] * DEG1, tilt: q[2] * DEG1, rU: V(q[o], q[o + 1], q[o + 2]), rF: V(q[o + 3], q[o + 4], q[o + 5]), lU: V(q[o + 6], q[o + 7], q[o + 8]), lF: V(q[o + 9], q[o + 10], q[o + 11]) });
const DEG1 = Math.PI / 180, wrapPI = x => Math.atan2(Math.sin(x), Math.cos(x));
let WTW = null; // 走路時拍子：手放鬆，拍頭朝前下方。每一格前臂要轉多少先算好
const walkTw = g => { if (!WTW) { const dir = V(0.12, -0.62, 0.78); WTW = WALK.body.map(q => twTo(V(q[10], q[11], q[12]), 0.1, WALKW, dir)); for (let i = 1; i < WTW.length; i++) WTW[i] = WTW[i - 1] + wrapPI(WTW[i] - WTW[i - 1]); } const x = g * 32, i = Math.min(31, Math.floor(x)); return WTW[i] + (WTW[i + 1] - WTW[i]) * (x - i); };
const WALKW = 0.2;
// 兩個方向之間沿著圓弧轉（直接平均的話，手從頭上放到身體旁邊會在半路翻一下）；差太多就從身體前面繞
const dirArc = (a, b, u) => { const g = a.angleTo(b); if (g < 0.02) return b.clone(); let x = new THREE.Vector3().crossVectors(a, b); if (g > 2.6) { const f = V(0, 0.1, 1), y = new THREE.Vector3().crossVectors(a, f); if (y.lengthSq() > 0.02) x.normalize().lerp(y.normalize(), smooth((g - 2.6) / 0.5)); if (u > 0.98) return b.clone(); } return x.lengthSq() < 1e-6 ? b.clone() : dirMix(a.clone().applyAxisAngle(x.normalize(), g * u), b, u * u); };
const SHOW = { ...READY, yaw: 0, tilt: 0, lean: 0.02, drop: 0.02, rU: V(-0.3, -0.94, 0.04), rF: V(-0.2, -0.85, 0.48), lU: V(0.26, -0.96, -0.02), lF: V(0.14, -0.96, 0.24), wZ: 0, wY: 0, tw: 0.9 }; // 「球員」分頁：自然站著，拍子垂在身側
// 展示姿勢（2027-01-01 使用者：背要直不直的、手臂怪怪的、想要有別的動作）：站直＋拍子垂在身側 → 左手叉腰 → 拍子扛在肩上，輪流換
const showOf = (rU, rF, lU, lF, dir, ltw = 0, x = {}) => { rU.normalize(); rF.normalize(); let b = -9, q = null; for (let wZ = -0.7; wZ < 0.71; wZ += 0.1) { const tw = twTo(rF, 0, wZ, dir), c = RACKET_AXIS.clone().applyQuaternion(handQ(rF, tw, 0, wZ)).dot(dir) - Math.abs(wZ) * 0.04; if (c > b) { b = c; q = { tw, wZ, wY: 0 }; } } return { rU, rF, lU: lU.normalize(), lF: lF.normalize(), yaw: 0, tilt: 0, lean: 0, ltw, ...q, ...x }; };
const SHOW_T = [7, 6, 6]; let SHOWS = null; const showPoses = () => SHOWS ||= [
  showOf(V(-0.24, -0.97, -0.03), V(-0.19, -0.96, 0.2), V(0.24, -0.97, -0.03), V(0.2, -0.97, 0.13), V(-0.16, -0.72, 0.67).normalize()),
  showOf(V(-0.24, -0.97, -0.03), V(-0.19, -0.96, 0.2), V(0.66, -0.72, -0.2), V(-0.72, -0.62, 0.32), V(-0.16, -0.72, 0.67).normalize(), 0.5, { tilt: 0.02 }),
  showOf(V(-0.26, -0.93, 0.24), V(0.1, 0.86, 0.5), V(0.24, -0.97, -0.03), V(0.2, -0.97, 0.13), V(-0.16, 0.5, -0.85).normalize()),
  showOf(V(-0.42, 0.88, 0.2), V(-0.1, 0.98, 0.16), V(0.66, -0.72, -0.2), V(-0.72, -0.62, 0.32), V(0.12, 0.97, 0.2).normalize(), 0.5), // 頒獎台：舉拍（只有指定時才用，不在輪流裡）
  showOf(V(-0.3, -0.94, 0.1), V(-0.55, 0.72, 0.42), V(0.24, -0.97, -0.03), V(0.2, -0.97, 0.13), V(0.1, 0.99, 0.05).normalize()), // 商店試看：把球拍舉在身旁、拍面朝鏡頭（量過朝鏡頭 0.98）
];
if (typeof window !== 'undefined') window.__shows = { of: (...q) => showOf(...q.slice(0, 5).map(v => V(...v)), ...q.slice(5)), L: showPoses }; // 測試用：試姿勢
const STANCES = { B: SERVE_B, F: SERVE_F, R: RECEIVE, Q: RECEIVE, show: SHOW };
const UPS = { R: READYUP, Q: READYUP, B: O25 ? null : SERVEUP_B, F: O25 ? null : SERVEUP_F };
if (typeof window !== 'undefined') window.__KINDS = KINDS; // 測試用
if (typeof window !== 'undefined') window.__POSE = { SHOW, READY, RELAX, ALERT, DEFENSE, NETUP, MOVE_ARMS, RECEIVE, SERVE_B, SERVE_F, RECOVER }; // 測試用：調姿勢

// ---------- 魚躍救球（照教學影片＋林丹的魚躍）----------
// 蹬地壓低 → 低低地平飛出去（超人姿勢、拍子伸直往前）→ 雙手彎著先著地緩衝、全身同時貼地 → 趴一下 → 撐起來（手和膝蓋著地）→ 右腳往前踩、站起來
// t：擊球後幾秒；p：身體往前倒的角度；l：抬高；f：往前飛了全程的幾成；A：手臂、L：腿（身體座標）
const DV = {
  REACH: { rU: V(-0.25, 0.15, 0.96), rF: V(-0.15, 0.2, 0.97), lU: V(0.35, 0.2, 0.92), lF: V(0.25, 0.35, 0.9) },
  SUPER: { rU: V(-0.2, 0.75, 0.63), rF: V(-0.1, 0.85, 0.5), lU: V(0.3, 0.6, 0.74), lF: V(0.25, 0.55, 0.8) },
  CUSH: { rU: V(-0.45, 0.1, 0.89), rF: V(-0.1, 0.97, 0.2), lU: V(0.45, 0.1, 0.89), lF: V(0.1, 0.97, 0.2) },
  PUSH: { rU: V(-0.25, -0.32, 0.92), rF: V(-0.22, -0.32, 0.92), lU: V(0.25, -0.32, 0.92), lF: V(0.22, -0.32, 0.92) },
  LAUNCH: { rT: V(-0.12, -0.7, 0.7), rS: V(-0.1, -0.97, -0.2), lT: V(0.12, -0.95, -0.3), lS: V(0.1, -0.9, -0.43) },
  FLY: { rT: V(-0.12, -0.99, -0.06), rS: V(-0.1, -0.99, -0.12), lT: V(0.12, -0.99, -0.02), lS: V(0.1, -0.98, -0.18) },
  KNEEL: { rT: V(-0.12, -0.32, 0.94), rS: V(-0.06, -0.95, -0.32), lT: V(0.12, -0.32, 0.94), lS: V(0.06, -0.95, -0.32) },
  RISE: { rT: V(-0.15, -0.45, 0.88), rS: V(-0.1, -0.97, 0.15), lT: V(0.12, -0.6, 0.8), lS: V(0.06, -0.9, -0.43) },
};
if (!O15) { // 影片骨架（Fat guy is not fat anymore o-3CgkktuO4，經作者同意）：飛出去時手臂是往前伸（跟身體約 60 度），不是舉過頭；右膝先收在身體下面、左腳蹬直，飛平之後兩腳才併直
  Object.assign(DV.SUPER, { rU: V(-0.2, 0.63, 0.75), rF: V(-0.1, 0.77, 0.63), lU: V(0.3, 0.5, 0.81), lF: V(0.2, 0.72, 0.66) });
  DV.KICK = { rT: V(-0.12, -0.45, 0.88), rS: V(-0.1, -0.98, 0.15), lT: V(0.12, -0.97, 0.2), lS: V(0.1, -0.99, -0.05) };
}
const O19 = typeof window !== 'undefined' && !!(window.__rhythmOld || window.__v14817 || window.__v14818); // 測試用：1.48.19 之前
const O18 = typeof window !== 'undefined' && !!(window.__rhythmOld || window.__v14817); // 測試用：1.48.18 之前
// 往前撲的起身（影片骨架，同一支 o-3CgkktuO4）：手撐直、胸口先抬起來 → 平板 → 屁股抬高、腳往前收 → 手還在地上、腳踩到身體下面 → 寬寬地蹲著 → 站起來（影片約 1.5 秒，遊戲快一倍）
Object.assign(DV, {
  COBRA: { rU: V(-0.4, -0.75, 0.5), rF: V(-0.15, 0, 0.98), lU: V(0.5, -0.75, 0.42), lF: V(0.15, -0.2, 0.97), rT: V(-0.1, -0.92, -0.38), rS: V(-0.12, -0.85, -0.5), lT: V(0.1, -0.92, -0.38), lS: V(0.12, -0.83, -0.54) },
  PLANK: { rU: V(-0.25, -0.35, 0.9), rF: V(-0.1, 0, 0.99), lU: V(0.35, -0.25, 0.9), lF: V(0, 0, 1), rT: V(-0.13, -0.95, 0.31), rS: V(-0.12, -0.96, 0.25), lT: V(0.13, -0.95, 0.31), lS: V(0.12, -0.96, 0.25) },
  PIKE: { rU: V(-0.1, 0.1, 0.99), rF: V(0.05, 0.4, 0.91), lU: V(0.3, 0.2, 0.93), lF: V(-0.1, 0.4, 0.91), rT: V(-0.3, -0.2, 0.93), rS: V(-0.2, -0.65, 0.73), lT: V(0.15, -0.5, 0.85), lS: V(0.1, -0.55, 0.83) },
  GATHER: { rU: V(-0.1, 0, 0.99), rF: V(0.05, 0.3, 0.95), lU: V(0.3, 0.1, 0.95), lF: V(-0.1, 0.3, 0.95), rT: V(-0.55, 0.55, 0.62), rS: V(-0.2, -0.5, 0.84), lT: V(0.5, 0.4, 0.76), lS: V(0.15, -0.55, 0.82) },
  SQUAT: { rU: V(-0.3, -0.75, 0.58), rF: V(-0.1, -0.2, 0.97), lU: V(0.45, -0.75, 0.48), lF: V(0.1, -0.3, 0.95), rT: V(-0.45, 0.4, 0.8), rS: V(-0.15, -0.75, 0.64), lT: V(0.45, 0.4, 0.8), lS: V(0.15, -0.75, 0.64) },
});
for (const k of ['COBRA', 'PLANK', 'PIKE', 'GATHER', 'SQUAT']) for (const n in DV[k]) DV[k][n].normalize();
DV.STAND = { rT: V(-0.24, -0.82, 0.5).normalize(), rS: V(-0.12, -0.9, -0.38).normalize(), lT: V(0.24, -0.82, 0.5).normalize(), lS: V(0.12, -0.9, -0.38).normalize() }; // 起身最後：直接接到膝蓋微彎的準備姿勢（以前先站直又蹲下去）
const DIVE_KEYS = !O18 ? [
  { t: 0, p: 0.35, l: -0.12, f: 0.08, A: 'REACH', L: 'LAUNCH' },
  { t: 0.1, p: 1.0, l: 0.22, f: 0.4, A: 'SUPER', L: 'KICK' },
  { t: 0.22, p: 1.42, l: 0.26, f: 0.78, A: 'SUPER', L: 'FLY' },
  { t: 0.32, p: 1.52, l: 0.1, f: 0.95, A: 'CUSH', L: 'FLY' },
  { t: 0.42, p: 1.52, l: 0.1, f: 1, A: 'CUSH', L: 'FLY' },
  { t: 0.56, p: 1.52, l: 0.1, f: 1, A: 'CUSH', L: 'FLY' },
  { t: 0.7, p: 1.13, l: -0.26, f: 1, A: 'COBRA', L: 'COBRA' },
  { t: 0.83, p: 1.4, l: 0.24, f: 1, A: 'PLANK', L: 'PLANK' },
  { t: 0.95, p: 1.92, l: 0.82, f: 1, A: 'PIKE', L: 'PIKE' },
  { t: 1.06, p: 1.55, l: 0.56, f: 1, A: 'GATHER', L: 'GATHER' },
  { t: 1.17, p: 0.96, l: 0.04, f: 1, A: 'SQUAT', L: 'SQUAT' },
  O19 ? { t: 1.3, p: 0, l: 0, f: 1, A: 'READY', L: 'READY' } : { t: 1.3, p: 0.15, l: -0.1, f: 1, A: 'READY', L: 'STAND' },
] : [
  { t: 0, p: 0.35, l: -0.12, f: 0.08, A: 'REACH', L: 'LAUNCH' },
  { t: 0.1, p: 1.0, l: 0.22, f: 0.4, A: 'SUPER', L: O15 ? 'FLY' : 'KICK' },
  { t: 0.22, p: 1.42, l: 0.26, f: 0.78, A: 'SUPER', L: 'FLY' },
  { t: 0.32, p: 1.52, l: 0.1, f: 0.95, A: 'CUSH', L: 'FLY' },
  { t: 0.42, p: 1.52, l: 0.1, f: 1, A: 'CUSH', L: 'FLY' },
  { t: 0.72, p: 1.52, l: 0.1, f: 1, A: 'CUSH', L: 'FLY' },
  { t: 0.9, p: 1.25, l: 0.17, f: 1, A: 'PUSH', L: 'KNEEL' },
  { t: 1.08, p: 0.6, l: 0.0, f: 1, A: 'READY', L: 'RISE' },
  { t: 1.3, p: 0, l: 0, f: 1, A: 'READY', L: 'READY' },
];
// 側撲（羽球最常見，使用者給的影片）：身體還是面向網、往球的那一側整個人倒過去（頭先往球那邊）、
// 拿拍手伸到底；下面那隻腳彎著擦地、上面那隻腳往後上踢；側身落地、順勢翻到背上、再撐起來站好
// 以下是往右（正手）撲的版本；往左撲時左右鏡像（mirrorSet）
const DS = {
  REACH: { rU: V(-0.55, 0.3, 0.78), rF: V(-0.45, 0.25, 0.86), lU: V(0.5, -0.4, 0.77), lF: V(0.3, 0.1, 0.95) },
  STRETCH: { rU: V(-0.25, 0.93, 0.27), rF: V(-0.15, 0.96, 0.24), lU: V(-0.15, -0.35, 0.92), lF: V(-0.45, 0.2, 0.87) },
  BRACE: { rU: V(-0.25, 0.93, 0.27), rF: V(-0.15, 0.96, 0.24), lU: V(-0.25, -0.2, 0.95), lF: V(-0.6, 0.35, 0.72) },
  TUCK: { rU: V(-0.5, 0.75, 0.43), rF: V(-0.3, 0.9, 0.3), lU: V(0.5, 0.2, 0.84), lF: V(0.3, 0.6, 0.74) },
  PUSH: { rU: V(-0.4, 0.5, 0.77), rF: V(-0.2, 0.7, 0.68), lU: V(-0.55, -0.55, 0.63), lF: V(-0.6, -0.55, 0.58) },
  LAUNCH: { rT: V(-0.3, -0.75, 0.6), rS: V(-0.15, -0.97, -0.2), lT: V(0.25, -0.92, -0.3), lS: V(0.15, -0.9, -0.4) },
  FLY: { rT: V(-0.15, -0.55, 0.82), rS: V(-0.1, -0.97, -0.22), lT: V(0.45, -0.8, -0.4), lS: V(0.4, -0.75, -0.53) }, // 下面（右）腳彎著擦地、上面（左）腳往後上踢
  ROLL: { rT: V(-0.2, -0.25, 0.95), rS: V(-0.12, -0.95, -0.28), lT: V(0.2, -0.15, 0.97), lS: V(0.12, -0.9, -0.42) },   // 翻到背上：兩膝縮起來
  TUCK2: { rT: V(-0.15, -0.1, 0.99), rS: V(-0.1, -0.93, -0.35), lT: V(0.12, -0.05, 0.99), lS: V(0.08, -0.9, -0.43) }, // 兩膝縮到胸前（準備起身）
  KNEEL1: { rT: V(-0.12, -0.99, 0.05), rS: V(-0.08, -0.12, -0.99), lT: V(0.15, -0.2, 0.97), lS: V(0.1, -0.99, 0.02) },   // 單膝跪：下面（右）膝著地、上面（左）腳踩在前面
  RISE: { rT: V(-0.15, -0.9, -0.3), rS: V(-0.1, -0.9, -0.42), lT: V(0.15, -0.6, 0.79), lS: V(0.1, -0.99, -0.05) },
};
const mirrorV = v => new THREE.Vector3(-v.x, v.y, v.z);
const mirrorSet = S => { const o = {}; for (const k in S) { const n = k[0] === 'r' ? 'l' + k.slice(1) : k[0] === 'l' ? 'r' + k.slice(1) : k; o[n] = mirrorV(S[k]); } return o; };
const DSL = {}; for (const k in DS) DSL[k] = mirrorSet(DS[k]);
// r：往球那側倒下去的角度；s：沿身體長軸翻（翻到背上）；l、f 同上
const SIDE_KEYS = [
  { t: 0, r: 0.3, s: 0, l: -0.1, f: 0.06, A: 'REACH', L: 'LAUNCH' },
  { t: 0.1, r: 0.95, s: 0, l: 0.26, f: 0.4, A: 'STRETCH', L: 'FLY' },
  { t: 0.22, r: 1.3, s: 0, l: 0.32, f: 0.78, A: 'STRETCH', L: 'FLY' },
  { t: 0.32, r: 1.5, s: 0.15, l: 0.13, f: 0.95, A: 'BRACE', L: 'FLY' },
  { t: 0.46, r: 1.55, s: 1.05, l: 0.15, f: 1.02, A: 'TUCK', L: 'ROLL' },
  { t: 0.6, r: 1.55, s: 1.2, l: 0.15, f: 1.04, A: 'TUCK', L: 'ROLL' },
  { t: 0.75, r: 1.5, s: 0.1, l: 0.13, f: 1.04, A: 'BRACE', L: 'TUCK2' },  // 翻回側躺、膝蓋縮起來
  { t: 0.9, r: 1.1, s: 0, l: -0.24, f: 1.04, A: 'PUSH', L: 'TUCK2' },    // 下面那隻手撐地、側坐起來
  { t: 1.04, r: 0.3, s: 0, l: -0.42, f: 1.04, A: 'PUSH', L: 'KNEEL1' },  // 單膝跪、另一腳踩在前面
  { t: 1.17, r: 0.08, s: 0, l: -0.2, f: 1.04, A: 'READY', L: 'RISE' },  // 踩著前腳站起來
  { t: 1.3, r: 0, s: 0, l: 0, f: 1.04, A: 'READY', L: 'READY' },
];
function sideFrame(d, S) {
  const tt = Math.max(0, d);
  let i = 0; while (i < SIDE_KEYS.length - 2 && tt > SIDE_KEYS[i + 1].t) i++;
  const a = SIDE_KEYS[i], b = SIDE_KEYS[i + 1], u = smooth(clampN((tt - a.t) / (b.t - a.t), 0, 1));
  const lib = S > 0 ? DS : DSL, set = n => (n === 'READY' ? READY : lib[n]);
  const mixV = (A, B, keys) => { const o = {}; for (const n of keys) o[n] = A[n].clone().lerp(B[n], u).normalize(); return o; };
  return {
    side: S, p: 0, r: a.r + (b.r - a.r) * u, s: a.s + (b.s - a.s) * u, l: a.l + (b.l - a.l) * u, f: a.f + (b.f - a.f) * u,
    arms: mixV(set(a.A), set(b.A), ['rU', 'rF', 'lU', 'lF']), legs: mixV(set(a.L), set(b.L), ['rT', 'rS', 'lT', 'lS']),
  };
}
const O21 = typeof window !== 'undefined' && !!(window.__rhythmOld || window.__v14817 || window.__v14818 || window.__v14819 || window.__v14820); // 測試用：1.48.21 之前
const O22 = O21 || (typeof window !== 'undefined' && !!window.__v14821); // 測試用：1.48.22 之前
export const DIVE_LEN = O21 ? 1.3 : 1.62;
// 魚躍（2026-12-31 使用者：很假）：以前只量幾個角度、手調 8 個姿勢；現在整段逐格骨架直接帶進來。遊戲時間 → 影片第幾格：
//   滑的那一刻＝右腳正要蹬直（74）→ 伸到最長、打到球（86）→ 左手先撐地、彎手肘放下來（100）→ 影片裡為了講解趴著不動的那段拿掉 → 撐起來（132）→ 右腳收到手旁邊（146）→ 轉回面向網、站起來（158）
const DT_KEYS = [[0, 74], [0, 86], [0.42, 100], [0.5, 117], [0.84, 132], [1.13, 146], [1.4, 158]];
export function diveFrameNo(t, tc = 0.2) {
  if (t <= tc) return 74 + 12 * clampN(t / tc, 0, 1);
  const s = (t - tc) * 1.4 / (DIVE_LEN - tc); let i = 1; while (i < DT_KEYS.length - 2 && s > DT_KEYS[i + 1][0]) i++;
  const a = DT_KEYS[i], b = DT_KEYS[i + 1]; return a[1] + (b[1] - a[1]) * clampN((s - a[0]) / (b[0] - a[0]), 0, 1);
}
export const diveTurn = (t, tc) => smooth(clampN((diveFrameNo(t, tc) - 143) / 13, 0, 1)); // 起身時轉回面向網：0→1
const DN = ['rU', 'rF', 'lU', 'lF', 'rT', 'rS', 'lT', 'lS'];
function diveTrack(t, tc) {
  const n = diveFrameNo(t, tc), D = DIVE_TRACK, x = clampN((n - D[0][0]) / 2, 0, D.length - 1.001), i = Math.floor(x), u = x - i, a = D[i], b = D[i + 1], m = k => a[k] + (b[k] - a[k]) * u, o = {};
  DN.forEach((k, j) => { o[k] = V(m(4 + j * 3), m(5 + j * 3), m(6 + j * 3)).normalize(); });
  const F = n > 138 ? 146 - 4 * smooth(clampN((n - 146) / 12, 0, 1)) : m(2);
  const up = ramp(n, 129, 136, 146, 152); // 屁股抬最高的那段：前傾最多 97 度（裙子不要翻起來），高度跟著低一點
  return { n, p: m(1) / 100 + (Math.min(m(1) / 100, 1.7) - m(1) / 100), f: F / 142, h: m(3) / 100 - 0.1 * up, arms: { rU: o.rU, rF: o.rF, lU: o.lU, lF: o.lF }, legs: { rT: o.rT, rS: o.rS, lT: o.lT, lS: o.lS } };
}
// 往左／往右撲（2026-12-31 使用者：往左很假）：以前是把往前撲整個人轉 75 度播。影片：面向網、靠撲的那側的腳踩住往旁邊倒，另一腳拖在後面，胸口邊倒邊轉朝下；往左用反手。趴下之後接回同一段起身
function diveSide(t, tc, L) {
  const o = diveTrack(t, tc), n = o.n, w = 1 - smooth(clampN((n - 92) / 8, 0, 1)); o.lr = L ? 1 : -1; o.hd = o.g = 1; o.cy = 0; if (w <= 0) return o;
  const D = L ? DIVE_L : DIVE_R, x = clampN((n - 74) / 2, 0, D.length - 1.001), i = Math.floor(x), u = x - i, m = k => (D[i][k] + (D[i + 1][k] - D[i][k]) * u) / 100, mix = (a, b) => a + (b - a) * w, wh = 1 - smooth(clampN((n - 87) / 9, 0, 1));
  o.p = mix(o.p, m(1)); o.hd = m(2); o.g = mix(1, m(3)); o.cy = m(4) * w; o.f = mix(o.f, m(5) * 1.077); o.h += (m(6) - o.h) * wh;
  DN.forEach((k, j) => { const S = j < 4 ? o.arms : o.legs, v = V(m(7 + j * 3), m(8 + j * 3), m(9 + j * 3)); S[k] = S[k].clone().lerp(v, w).normalize(); }); return o;
}
// 換前臂方向，前臂轉多少跟著帶過去（不是直接用同一個數字）
const rollTo = (P, rF) => { const q = new THREE.Quaternion().setFromUnitVectors(P.rF.clone().normalize(), rF).multiply(foreQ(P)).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, rF).invert()); return wrapA(2 * Math.atan2(q.x * rF.x + q.y * rF.y + q.z * rF.z, q.w)); };
// 高遠、殺球、吊球、繞頭頂擊球前的兩隻手（逐格）：sm 0＝高遠 1＝殺球、dr＝吊球
function hiArm(d, sm, dr, rth, yaw) {
  const A = trkAt('clear', d, yaw), o = {}, mix = (B, u, L) => { if (u > 0) for (const n of L) o[n] = dirMix(o[n], B[n], u); }, ALL = ['rU', 'rF', 'lU', 'lF']; for (const n of ALL) o[n] = A[n];
  if (sm > 0) mix(trkAt('smash', d, yaw), sm, ALL); if (dr > 0) mix(trkAt('drop', d, yaw), dr * (1 - sm), ALL);
  if (rth) mix(trkAt('rth', d, yaw), smooth(clampN((d + (O28 ? 0.26 : 0.44)) / 0.08, 0, 1)), ALL); // 繞頭頂：影片沒有的更早那段用高遠的引拍
  return o;
}
const lateW = (d, s0) => smooth(clampN((d - s0.d) / Math.max(0.02, Math.min(0.12, -s0.d * 0.6)), 0, 1)); // 玩家滑的那一刻：從當下的姿勢很快接到軌上
function scisAt(x) { let i = 0; while (i < SCIS.length - 2 && x > SCIS[i + 1][0]) i++; const a = SCIS[i], b = SCIS[i + 1], u = clampN((x - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, j) => v + (b[j] - v) * u); }
// 骨架的手臂 → 遊戲的手臂：擊球那一刻一定要是 C（拍心剛好打到球），所以整條軌跟著轉「C 和骨架擊球那格差多少」，離擊球越遠修正越小（g）
const QI = new THREE.Quaternion();
function trkArm(k, d, yaw, C, g, W) { // W＝原本算的手（拿它的手腕和前臂轉多少）
  const A = trkAt(k, d, yaw), Z = trkAt(k, 0, yaw), f = n => A[n].clone().applyQuaternion(QI.clone().slerp(new THREE.Quaternion().setFromUnitVectors(Z[n], C[n]), g)).normalize(), rU = f('rU'), rF = f('rF');
  const q = new THREE.Quaternion().setFromUnitVectors(W.rF.clone().normalize(), rF).multiply(foreQ(W)).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, rF).invert());
  return { rU, rF, tw: wrapA(2 * Math.atan2(q.x * rF.x + q.y * rF.y + q.z * rF.z, q.w)), wY: W.wY || 0, wZ: W.wZ || 0 };
}
// 兩節手腳：從 S 伸到 T，彎的方向照 d1（影片的方向）
function ik2(S, T, l1, l2, d1) {
  const v = T.clone().sub(S), L = clampN(v.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998); v.normalize();
  const c = clampN((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), pole = d1.clone().addScaledVector(v, -d1.dot(v)); if (pole.lengthSq() < 1e-4) pole.set(0.3, 0.2, 1).addScaledVector(v, -v.dot(V(0.3, 0.2, 1))); pole.normalize();
  const u1 = v.clone().multiplyScalar(c).addScaledVector(pole, Math.sqrt(1 - c * c)), u2 = v.clone().multiplyScalar(L).addScaledVector(u1, -l1).normalize(); return [u1.normalize(), u2];
}
// 魚躍起身的兩隻腳（2026-12-31 使用者：起來的時候腳拉長、彎得不自然）。影片 130～162 格：前腳那時被身體擋住，骨架抓錯；改用畫面上看得到的落腳點
// 每列：格、離撐地的手多遠（腿長的比例，負＝後面）、往外（公尺）、腳踝離地
const UP_TRAIL = [[122, -1.32, 0.12, 0.07], [130, -1.3, 0.12, 0.07], [142, -0.92, 0.14, 0.07], [149, -0.92, 0.15, 0.07], [156, -0.88, 0.16, 0], [170, -0.88, 0.16, 0]]; // 後腳：腳尖踩地，往前收一點就不動
const UP_LEAD = [[122, -1.32, 0.13, 0.07], [130, -1.25, 0.14, 0.08], [134, -1.02, 0.18, 0.13], [138, -0.5, 0.25, 0.16], [142, 0, 0.27, 0], [151, 0, 0.27, 0], [154.5, -0.12, 0.25, 0.07], [158, -0.3, 0.2, 0], [170, -0.3, 0.2, 0]]; // 前腳：膝蓋收到胸口下面，踩到手旁邊，站起來時收回來
// 1.48.28：新影片（Basicfeather Q5I01VCSQRE，經作者同意）整段起身腳都看得到，落腳點改用量的：前腳從胸口下面穿過去，踩到「手的前面」約 0.6 個腿長；髖部跟著移到手的上方，手離地之後才往後退、站起來
const UP_TRAIL2 = [[122, -1.32, 0.12, 0.07], [130, -1.17, 0.12, 0.1], [138, -1, 0.13, 0.1], [142, -0.76, 0.14, 0.07], [146, -0.66, 0.15, 0.05], [151, -0.66, 0.16, 0.05], [156, -0.74, 0.16, 0], [170, -0.74, 0.16, 0]];
const UP_LEAD2 = [[122, -1.32, 0.13, 0.07], [130, -1.08, 0.14, 0.26], [134, -0.6, 0.18, 0.28], [138, -0.02, 0.24, 0.08], [141.5, 0.5, 0.26, 0.03], [144, 0.6, 0.27, 0], [151, 0.6, 0.27, 0], [154.5, 0.25, 0.25, 0.07], [158, -0.1, 0.2, 0], [170, -0.1, 0.2, 0]];
const UP_HIP = [[122, 0], [130, 0], [138, 0.18], [142, 0.36], [146, 0.52], [151, 0.46], [154.5, 0.2], [158, 0], [170, 0]]; // 髖部多往前移多少（腿長的比例）
const UP_LEAN = [[122, 0], [130, 1.65], [142, 1.65], [146, 1.5], [151, 0.95], [154.5, 0.6], [158, 0.36], [170, 0.3]]; // 前傾（弧度）；影片最多 107 度，裙子的關係停在 95 度
const keyAt = (K, n) => { let i = 0; while (i < K.length - 2 && n > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], u = clampN((n - a[0]) / h, 0, 1), p = K[i - 1] || a, q = K[i + 2] || b; return a.map((_, j) => { if (!j) return n; const d = (b[j] - a[j]) / h, d0 = p === a ? d : (a[j] - p[j]) / (a[0] - p[0]), d1 = q === b ? d : (q[j] - b[j]) / (q[0] - b[0]), m = (x, y) => (x * y <= 0 ? 0 : 2 * x * y / (x + y)), m0 = m(d0, d) * h, m1 = m(d, d1) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[j] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[j] + (u3 - u2) * m1; }); }; // 平滑、不會衝過頭
const ramp = (n, a, b, c, d) => Math.min(smooth(clampN((n - a) / (b - a), 0, 1)), 1 - smooth(clampN((n - c) / (d - c), 0, 1))); // a～b 進、c～d 出
function diveFrame(d) {
  const tt = Math.max(0, d);
  let i = 0; while (i < DIVE_KEYS.length - 2 && tt > DIVE_KEYS[i + 1].t) i++;
  const a = DIVE_KEYS[i], b = DIVE_KEYS[i + 1], u = smooth(clampN((tt - a.t) / (b.t - a.t), 0, 1));
  const set = n => (n === 'READY' ? READY : DV[n]);
  const mixV = (A, B, k) => { const o = {}; for (const n in A) o[n] = A[n].clone().lerp(B[n], u).normalize(); return o; };
  const pick = (src, keys) => { const o = {}; for (const n of keys) o[n] = src[n]; return o; };
  return {
    p: a.p + (b.p - a.p) * u, l: a.l + (b.l - a.l) * u, f: a.f + (b.f - a.f) * u,
    arms: mixV(pick(set(a.A), ['rU', 'rF', 'lU', 'lF']), pick(set(b.A), ['rU', 'rF', 'lU', 'lF'])),
    legs: mixV(pick(set(a.L), ['rT', 'rS', 'lT', 'lS']), pick(set(b.L), ['rT', 'rS', 'lT', 'lS'])),
  };
}

function mixPose(a, b, t) {
  const o = {};
  for (const k in a) {
    if (a[k] instanceof THREE.Vector3) o[k] = a[k].clone().lerp(b[k] ?? a[k], t).normalize();
    else o[k] = a[k] + ((b[k] ?? a[k]) - a[k]) * t;
  }
  if (!RO() && a.rF && b.rF && a.tw != null) o.tw = twMix(a, b, t, o.rF);
  return o;
}
const smooth = t => t * t * (3 - 2 * t);
const armDelta = (P, x, w) => ({ ...P, rU: rotV(P.rU.clone(), new THREE.Vector3(x[0] * w, x[1] * w, x[2] * w)), rF: rotV(P.rF.clone(), new THREE.Vector3(x[3] * w, x[4] * w, x[5] * w)), tw: (P.tw || 0) + x[6] * w, wY: (P.wY || 0) + x[7] * w, wZ: (P.wZ || 0) + x[8] * w });
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = x => Math.atan2(Math.sin(x), Math.cos(x));

// 真人動作軌（strokes_data.js）：照時間取姿勢，格與格之間用曲線接（Catmull-Rom）。左手、腿的參考姿勢用手調的（影片裡左手拿著球）
const TRACK = {}; for (const k in STROKES) TRACK[k] = STROKES[k].map(o => ({ ...o, rU: V(...o.rU), rF: V(...o.rF) }));
const trackOf = kind => (globalThis.__noMocap || RO() ? null : TRACK[kind] || null);
function trackPose(T, K, d) {
  let i = 0; while (i < T.length - 2 && d > T[i + 1].d) i++;
  const p1 = T[i], p2 = T[i + 1], p0 = T[Math.max(0, i - 1)], p3 = T[Math.min(T.length - 1, i + 2)], h = p2.d - p1.d, u = clampN((d - p1.d) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  const w1 = 2 * u3 - 3 * u2 + 1, w2 = u3 - 2 * u2 + u, w3 = 3 * u2 - 2 * u3, w4 = u3 - u2, s1 = p2.d - p0.d || h, s2 = p3.d - p1.d || h;
  const f = (a, b, c, e) => w1 * b + w2 * h * (c - a) / s1 + w3 * c + w4 * h * (e - b) / s2, o = { ...(d < 0 ? mixPose(K.prep, K.hit, smooth(clampN((d + 0.2) / 0.2, 0, 1))) : mixPose(K.hit, K.follow, smooth(clampN(d / 0.25, 0, 1)))) };
  for (const k of ['lean', 'yaw', 'tilt', 'drop']) o[k] = f(p0[k], p1[k], p2[k], p3[k]);
  for (const k of ['rU', 'rF']) o[k] = V(f(p0[k].x, p1[k].x, p2[k].x, p3[k].x), f(p0[k].y, p1[k].y, p2[k].y, p3[k].y), f(p0[k].z, p1[k].z, p2[k].z, p3[k].z)).normalize();
  if (K.tk) { o.tw = twMix(p1, p2, u, o.rF); o.wY = p1.wY + (p2.wY - p1.wY) * u; o.wZ = p1.wZ + (p2.wZ - p1.wZ) * u; } // 自己帶手腕的動作軌（正手發球）
  return o;
}
// 跳殺（2026-12-30 使用者：動作怪怪的）：身體、骨盆、兩腿照真人影片的軌（strokes_data.js 的 JUMP），手臂和拍子照原本的
const JOLD = () => RO() || globalThis.__jumpOld;
export const hopH = h => (JOLD() || h <= 0.35 ? h : 0.35 + (h - 0.35) * 0.25); // 畫面上跳多高：遊戲裡的 0.6～0.75 → 0.41～0.45 公尺（影片約 0.4）；打不打得到、體力還是照原本的數字算
const HIP_W = 0.118; // 真人骨盆的一半寬是腿長的 0.118 倍（量影片），角色比較窄：腿多往外張一點，兩腳的距離才跟影片一樣
const JTAKE = -0.27; // 影片裡蹬離地面是擊球前 0.27 秒
const jTime = (tj, rise, hang) => (tj < -rise ? JTAKE + (tj + rise) : tj < 0 ? tj * -JTAKE / rise : (tj = Math.max(0, tj - hang)) < 0.32 ? tj * 0.78 : 0.25 + tj - 0.32); // 遊戲時間 → 影片時間（玩家起跳比較快，就照比例縮）
// 站著打的高遠、殺球（2026-12-30 使用者：也照真人骨架）：sm 0＝高遠、1＝殺球
const OOLD = () => RO() || globalThis.__hiOld, SMASH_KEYS = new Set(['smash', 'stick', 'slicesmash', 'jumpsmash']);
function overBody(d, sm, dr = 0) {
  const at = T => { let i = 0; while (i < T.length - 2 && d > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], c = T[Math.max(0, i - 1)], e = T[Math.min(T.length - 1, i + 2)], h = b[0] - a[0], u = clampN((d - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u; return [1, 2, 3, 4, 5].map(k => (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * (b[k] - c[k]) / (b[0] - c[0]) + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * h * (e[k] - a[k]) / (e[0] - a[0])); };
  const A = at(CLEAR), B = at(O30 ? SMASH : SMASH4), D = dr > 0 ? at(DROP) : A, m = A.map((v, k) => v + (B[k] - v) * sm + (D[k] - v) * dr * (1 - sm)), r = Math.PI / 180;
  return { ys: m[0] * r, yh: m[1] * r, lean: m[2] * r, tilt: m[3] * r, crouch: m[4], fly: 0 };
}
function jumpPose(d) {
  let i = 0; while (i < JUMP.length - 2 && d > JUMP[i + 1].d) i++;
  const a = JUMP[i], b = JUMP[i + 1], u = clampN((d - a.d) / (b.d - a.d), 0, 1), o = {};
  for (const k of ['ys', 'yh', 'lean', 'tilt']) o[k] = a[k] + (b[k] - a[k]) * u;
  for (const k of ['rT', 'rS', 'lT', 'lS']) o[k] = V(...a[k]).lerp(V(...b[k]), u).normalize();
  o.crouch = 0.15 * smooth(clampN((d + 0.68) / 0.2, 0, 1)) * (1 - smooth(clampN((d + 0.4) / 0.13, 0, 1))) + 0.15 * smooth(clampN((d - 0.1) / 0.16, 0, 1)) * (1 - smooth(clampN((d - 0.36) / 0.3, 0, 1))); // 起跳前蹲、落地緩衝
  o.fly = smooth(clampN((d + 0.3) / 0.14, 0, 1)) * (1 - smooth(clampN((d - 0.1) / 0.16, 0, 1))); // 人在空中：身體拉直
  return o;
}
// 跳殺的手臂照影片：手肘往後拉到肩膀高 → 繞到身體側面、前臂直立（拍子留在背後）→ 最後 0.1 秒才伸直打出去；左手先指球，擊球前收到胸前
const AOLD = () => JOLD() || globalThis.__v1489;
const armTime = (tj, rise, hang) => (tj > -rise && tj < 0 ? tj * (1 + (-JTAKE / rise - 1) * smooth(-tj / rise)) : jTime(tj, rise, hang)); // 越接近擊球越照真實時間（起跳那一段才壓縮）
const WOLD = () => RO() || globalThis.__v14810;
const WHIP = 0.1; // 最後 0.1 秒甩出去
// 像鞭子：上臂先走、前臂跟上、前臂旋轉和手腕最後才放開，拍頭碰到球那一刻最快（以前手臂提早到位，拍子在空中等球）
function whip(L, C, d, T = WHIP) {
  const q = clampN((d + T) / T, 0, 1), u1 = 1 - (1 - q) ** 1.5 * (1 - 0.35 * q), u2 = q ** 2.1, u3 = q ** 2.9, F = armMix(L, C, u3), rF = dirMix(L.rF, C.rF, u2);
  return { rU: dirMix(L.rU, C.rU, u1), rF, tw: twMix(L, C, u3, rF), wY: F.wY, wZ: F.wZ };
}
const JPSI = [[-0.4, -0.25], [-0.2, -0.8], [-0.15, -1.25], [-0.07, -1.25]]; // 前臂外旋（弧度）
const LOADT = -0.16;
function armAt(d, yaw) {
  let i = 0; while (i < JARM.length - 2 && d > JARM[i + 1].d) i++;
  const a = JARM[i], b = JARM[i + 1], u = clampN((d - a.d) / (b.d - a.d), 0, 1), o = {};
  for (const k of ['rU', 'rF', 'lU', 'lF']) { const v = V(...a[k]).lerp(V(...b[k]), u), r = rotY(v.x, v.z, -yaw); o[k] = V(r.x, v.y, r.z).normalize(); }
  return o;
}
function jumpArms(pose, d, w, yaw, hit) {
  const o = armAt(d, yaw);
  if (!WOLD() && d < 0 && d > LOADT) { const L = armAt(LOADT, yaw); o.rU = L.rU; o.rF = L.rF; } // 拿拍手停在引拍的位置，後面整段路都留給最後那一甩（whip）
  const P = { ...pose, lU: pose.lU.clone().lerp(o.lU, w).normalize(), lF: pose.lF.clone().lerp(o.lF, w).normalize() };
  if (d >= 0) return P; // 打到之後，拿拍手交給收拍（FIN.jump）
  let j = 0; while (j < JPSI.length - 2 && d > JPSI[j + 1][0]) j++;
  const s = smooth(clampN((d - JPSI[j][0]) / (JPSI[j + 1][0] - JPSI[j][0]), 0, 1)), psi = JPSI[j][1] + (JPSI[j + 1][1] - JPSI[j][1]) * s, c = smooth(clampN((d + 0.4) / 0.22, 0, 1));
  let A = { rU: o.rU, rF: o.rF, tw: twPron(o.rU, o.rF, psi), wY: -0.1 + 0.2 * c, wZ: -0.35 - 0.6 * c };
  const h = WOLD() ? clampN((d + 0.1) / 0.1, 0, 1) ** 1.7 : 0; if (h > 0) A = armMix(A, { rU: hit.rU, rF: hit.rF, tw: hit.tw || 0, wY: hit.wY || 0, wZ: hit.wZ || 0 }, h);
  const p0 = WOLD() || w >= 1 ? null : pronOf(pose); A = armMix({ rU: pose.rU, rF: pose.rF, tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 }, A, w);
  if (p0 !== null) A.tw = twPron(A.rU, A.rF, p0 + wrapA(psi - p0) * w); // 前臂照人轉得到的方向轉，不要繞一圈
  return Object.assign(P, { rU: A.rU, rF: A.rF, tw: A.tw, wY: A.wY, wZ: A.wZ });
}
function swingTrack(T, K, d, from, start) {
  const t0 = T[0].d, t1 = T[T.length - 1].d, end = t1 + 0.22;
  if (d >= end || (d < t0 - 0.1 && !start)) return null;
  if (d > t1) return mixPose(trackPose(T, K, t1), READY, smooth((d - t1) / (end - t1)));
  if (start && d < 0) return d < start.d ? start.pose : mixPose(start.pose, trackPose(T, K, d), smooth((d - start.d) / -start.d));
  return d < t0 + 0.12 ? mixPose(from, trackPose(T, K, Math.max(t0, d)), smooth(clampN((d - t0 + 0.1) / 0.22, 0, 1))) : trackPose(T, K, d);
}

// 揮拍時間軸：d＝離擊球那一刻幾秒
// 2026-12-30 重做：以前每個關鍵姿勢都先減速到停（連擊球那一刻拍子速度都是 0），看起來一頓一頓；
// 現在引拍 → 擊球一路加速、擊球瞬間最快 → 收拍慢慢減速。start＝玩家滑的時候身體當下的姿勢（滑完 0.05～0.08 秒就擊球，從當下的姿勢接過去，不跳格）
function swingPose(kind, d, from, lunge, start) {
  const K = KINDS[kind] || OVER; if (RO() || K.long) return swingPoseOld(kind, d, from, lunge);
  const T = trackOf(kind); if (T) return swingTrack(T, K, d, from, start);
  const h = Math.max(0, (K.hold || 0) - 0.2), end = 0.9 + h, back = lunge ? RECOVER : null;
  if (d >= end) return null;
  if (d >= 0) { // 收拍：順著擊球的力道出去、慢慢停
    if (d < 0.28) { const u = d / 0.28; return mixPose(K.hit, K.follow, 1 - (1 - u) * (1 - u)); }
    if (d < 0.32 + h) return mixPose(K.follow, K.follow, 0);
    const m = 0.55 + h; // 跨步打完：先蹬回來再回準備
    if (back) return d < m ? mixPose(K.follow, back, smooth((d - 0.32 - h) / (m - 0.32 - h))) : mixPose(back, READY, smooth((d - m) / (end - m)));
    return mixPose(K.follow, READY, smooth((d - 0.32 - h) / (end - 0.32 - h)));
  }
  const hold = !WOLD() && WHIPK.has(kind) && d < 0, keep = (P, L) => (hold ? { ...P, rU: L.rU, rF: L.rF, tw: L.tw, wY: L.wY, wZ: L.wZ } : P); // 頭頂球：拿拍手停在引拍的位置，最後那一甩交給 whip()
  if (start && K.drop && !globalThis.__v1487) { // 頭頂球：等球的時間拿來轉身、沉拍，最後固定 0.13 秒往前揮（高遠、殺球、跳殺一樣快）
    const T = Math.min(0.13, -start.d); if (d < start.d) return start.pose;
    if (start.d < -0.17) return d < -T ? mixPose(start.pose, K.drop, smooth((d - start.d) / (-T - start.d))) : keep(mixPose(K.drop, K.hit, ((d + T) / T) ** 1.7), K.drop);
    return keep(mixPose(start.pose, K.hit, ((d - start.d) / -start.d) ** 1.7), start.pose);
  }
  if (start && !WOLD() && WHIPK.has(kind)) { // 平抽、擋網：等球時已經引好拍，最後 0.1 秒甩出去
    const T = Math.min(0.11, -start.d); if (d < start.d) return start.pose;
    if (start.d < -0.15) return d < -T ? mixPose(start.pose, K.prep, smooth((d - start.d) / (-T - start.d))) : keep(mixPose(K.prep, K.hit, ((d + T) / T) ** 1.4), K.prep);
    return keep(mixPose(start.pose, K.hit, ((d - start.d) / -start.d) ** 1.4), start.pose);
  }
  if (start) return d < start.d ? start.pose : mixPose(start.pose, K.hit, ((d - start.d) / -start.d) ** 1.4);
  const load = K.drop || K.prep, t2 = K.drop ? -0.15 : -0.22, t1 = K.drop ? -0.32 : t2, t0 = K.drop ? -0.62 : -0.52;
  if (d < t0) return null;
  if (d < t1) return mixPose(from, K.prep, smooth((d - t0) / (t1 - t0)));
  if (d < t2) return mixPose(K.prep, load, smooth((d - t1) / (t2 - t1)));
  return keep(mixPose(load, K.hit, ((d - t2) / -t2) ** 1.7), load);
}
function swingPoseOld(kind, d, from, lunge) {
  const K = KINDS[kind] || OVER;
  const keys = K.drop ? [[-0.5, from], [-0.26, K.prep], [-0.11, K.drop], [-0.05, K.drop], [0, K.hit], [0.2, K.follow]] // 頭頂：準備 → 拍子下沉到背後（停一下）→ 往上甩擊球 → 收拍
                     : [[-0.4, from], [K.prepT ?? -0.14, K.prep], [0, K.hit], [0.2, K.follow]];
  if (K.hold) keys.push([K.hold, K.follow]); // 收拍停一下
  const h = K.hold ? K.hold - 0.2 : 0;
  if (K.long) keys.push([0.85, K.follow], [1.2, READY]); // 魚躍：趴一下再起來
  else if (lunge) keys.push([0.42 + h, RECOVER], [0.75 + h, READY]); // 跨步打完：先蹬回來再回準備
  else keys.push([0.7 + h, READY]);
  if (d <= keys[0][0] || d >= keys[keys.length - 1][0]) return null; // （花式動作從擊球那一刻開始）
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i], [t1, p1] = keys[i + 1];
    if (d >= t0 && d < t1) return mixPose(p0, p1, smooth((d - t0) / (t1 - t0)));
  }
  return null;
}

// ---------- 讀檔 ----------
// 短裙裡面的安全褲（真的羽球裙也有）：拿身體那層的大腿上半段再畫一次，往外 5 毫米、深色
function addShorts(vrm) {
  const B = n => vrm.humanoid.getRawBoneNode(n), y = o => o.getWorldPosition(new THREE.Vector3()).y, body = []; let skirt = false, kit = false; vrm.scene.updateMatrixWorld(true);
  vrm.scene.traverse(o => { if (/^J_Sec_[LR]_Skirt/.test(o.name)) skirt = true; if ([].concat(o.material || []).some(m => /^Kit_/.test(m.name))) kit = true;
    if (o.isSkinnedMesh && [].concat(o.material).some(m => /Body_\d+_SKIN/.test(m.name))) body.push(o); });
  if (!skirt) return; const knee = y(B('leftLowerLeg')), hi = y(B('hips')) + 0.09; let cr = hi; // 胯部高度直接量（每個角色腿長不一樣）
  for (const o of body) { const P = o.geometry.attributes.position, I = o.geometry.index, v = new THREE.Vector3(); if (I) for (let i = 0; i < I.count; i++) { v.fromBufferAttribute(P, I.getX(i)).applyMatrix4(o.matrixWorld); if (Math.abs(v.x) < 0.012 && v.y > knee && v.y < cr) cr = v.y; } }
  if (kit) cr = knee + (y(B('hips')) - knee) * 0.739; // 換裝的新衣服（2027-01-02）：個子小、大腿靠得近的人，上面的量法會量到膝蓋，安全褲變太長；五個人身體比例一樣，直接照比例
  const lo = cr - (cr - knee) * 0.25;
  for (const o of body) {
    const g = o.geometry, P = g.attributes.position, I = g.index, idx = [], v = new THREE.Vector3(), ok = i => { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); return v.y > lo && v.y < hi; };
    if (!I) continue; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (ok(a) || ok(b) || ok(c)) idx.push(a, b, c); } if (!idx.length) continue;
    const G = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) G.setAttribute(k, g.attributes[k]); G.setIndex(idx);
    const m = new THREE.MeshLambertMaterial({ color: 0x20242e, side: THREE.DoubleSide }); m.name = 'SafetyShorts';
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShY = position.y; transformed += normalize(normal) * 0.005;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShY;').replace('void main() {', `void main() {\n if (vShY < ${lo.toFixed(4)} || vShY > ${hi.toFixed(4)}) discard;`); };
    const S = new THREE.SkinnedMesh(G, m); S.name = 'SafetyShorts'; S.frustumCulled = false; S.bindMode = o.bindMode; o.parent.add(S); S.position.copy(o.position); S.quaternion.copy(o.quaternion); S.scale.copy(o.scale); S.bind(o.skeleton, o.bindMatrix);
    if (!O26 && (g.groups || []).every(q => q.start === 0 && q.count >= I.count)) { // 被褲子蓋住的皮膚不用畫：大腿收得很高時才不會從褲子穿出來
      const In = i => { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); return v.y > lo + 0.004 && v.y < hi - 0.004; }, keep = []; for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (!(In(a) && In(b) && In(c))) keep.push(a, b, c); }
      g.setIndex(keep); for (const q of g.groups) q.count = keep.length;
    }
  }
}
// 運動套裝的檔案（55 套）：正式版只存「跟本人原本的模型不一樣的部分」，壓縮過；這裡跟本人的模型拼回完整的檔案（打包：tools/pack_kit.py）
const bases = new Map();
async function kitBuf(url) {
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }, raw = await get(url), m = new Uint8Array(raw, 0, 4);
  if (m[0] === 103 && m[1] === 108) return raw; // 已經是完整的（開發時）
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js'), u8 = gunzipSync(new Uint8Array(raw)), n = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n))), own = u8.subarray(4 + n);
  const bu = url.replace(/[^/]+$/, H.base), base = new Uint8Array(bases.get(bu) || await get(bu)); bases.clear(); bases.set(bu, base.buffer); // 換衣服常常是同一個人：留一份
  const js = new TextEncoder().encode(H.json), jl = (js.length + 3) & ~3, out = new Uint8Array(28 + jl + H.len), D = new DataView(out.buffer);
  D.setUint32(0, 0x46546c67, true); D.setUint32(4, 2, true); D.setUint32(8, out.length, true); D.setUint32(12, jl, true); D.setUint32(16, 0x4e4f534a, true); out.fill(32, 20, 20 + jl); out.set(js, 20); D.setUint32(20 + jl, H.len, true); D.setUint32(24 + jl, 0x004e4942, true);
  let at = 0; for (const [to, len, from] of H.v) { if (from >= 0) out.set(base.subarray(from, from + len), 28 + jl + to); else { out.set(own.subarray(at, at + len), 28 + jl + to); at += len; } }
  return out.buffer;
}
export async function loadVRM(url) {
  const loader = new GLTFLoader();
  loader.register(parser => new VRMLoaderPlugin(parser));
  let gltf;
  if (url.startsWith('data:')) { // 手機版：資料直接嵌在程式裡（頁面不允許用 data: 網址讀取，所以自己解碼）
    const b64 = url.slice(url.indexOf(',') + 1), bin = atob(b64), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    gltf = await loader.parseAsync(buf.buffer, '');
  } else if (/\/kit_/.test(url)) gltf = await loader.parseAsync(await kitBuf(url), '');
  else gltf = await loader.loadAsync(url);
  const vrm = gltf.userData.vrm;
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  if (VRMUtils.combineSkeletons) VRMUtils.combineSkeletons(gltf.scene);
  vrm.scene.traverse(o => {
    if (o.isMesh) {
      o.castShadow = true; o.frustumCulled = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) m.userData.outlineParameters = { visible: false }; // MToon 自己有描邊
    }
  });
  addShorts(vrm);
  return vrm;
}

// ---------- 角色動作 ----------
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qT = new THREE.Quaternion(), qY = new THREE.Quaternion();
const ZAXIS = new THREE.Vector3(0, 0, 1), YAXIS = new THREE.Vector3(0, 1, 0), XAXIS = new THREE.Vector3(1, 0, 0);
const GRIP_ANGLE = 0.8; // 拍子和前臂的夾角（往拇指那側，約 46°）
const RACKET_AXIS = new THREE.Vector3(-Math.cos(GRIP_ANGLE), 0, Math.sin(GRIP_ANGLE)); // 拍子在手的座標裡的方向（新版 VRM 正規化骨架）
const AIM_KINDS = new Set(['lift', 'blift', 'net', 'bnet', 'under', 'bunder', 'side', 'bside', 'over', 'rth', 'bover', 'serveF']);
// 拍面中心找球（2026-12-30 使用者：球沒打在拍子上）：以前手腕只「朝向」球、沒算距離，實測差 15～70 公分。
// 現在：用擊球那一刻的姿勢反推整條手臂要改多少，拍面中心才剛好在球上；改的量在擊球前後慢慢加上去、退掉，揮拍本來的速度不變。
const RK = globalThis.__rk ?? 0.82, FACE_Y = 0.61 * RK, GUP = globalThis.__gup ?? 0.05, RKD = 0.61 * (0.9 - RK) + GUP; // RK＝球拍大小（0.9＝真實的 67 公分；0.82＝62 公分：角色手臂比真人短，拍子照比例縮一點，2026-12-30 使用者）；FACE_Y＝握把尾端到拍面中心（公尺）；GUP＝手往前握幾公尺（握把尾端露在手外面，2026-12-30 使用者：不會握在最後面）；RKD＝手到拍面比原本短多少，手和腳步要補回來
// 握拍（2026-12-30 使用者：手腕亂擺）：原本球拍裝轉了 90 度，拍面和手掌垂直（像拿平底鍋），手腕怎麼算都會擰。
// 真人握手式握拍：拍面和手掌平行，正手用手心那面打、反手用手背那面打。FACE_N＝手心那面朝的方向（手的座標）
const FACE_N = RO() ? new THREE.Vector3(Math.sin(GRIP_ANGLE), 0, Math.cos(GRIP_ANGLE)) : new THREE.Vector3(0, -1, 0);
const OUT_UP = { lift: 0.95, blift: 0.95, net: RO() ? 0.75 : 1.15, bnet: RO() ? 0.75 : 1.15, under: 0.35, bunder: 0.35, side: 0.05, bside: 0.05, over: 0.15, rth: 0.1, bover: 0.3, kill: -0.35, bkill: -0.35, serveB: 0.35, serveF: 0.9, ...(typeof window !== 'undefined' && (window.__rhythmOld || window.__v14817) ? {} : { behind: 0.6, tweener: 0.5 }) }; // 還沒打到之前，猜球會往上飛幾弧度（拍面要朝那邊）
const SHRUG = { over: 0.55, rth: 0.55, bover: 0.55, kill: 0.3, bkill: 0.3 }; // 舉高打的時候肩膀跟著往上提（真人不是只有手舉起來）
const HIT_KINDS = new Set(Object.keys(OUT_UP)), HOP_KINDS = new Set(['over', 'rth', 'bover', 'kill', 'bkill']);
// 手肘（2026-12-30 使用者：手臂一直是彎的；真人是彎著引拍 → 擊球打直 → 打完才彎）：擊球時最多彎 FLEX0，打完先伸直往前送 0.08 秒，再慢慢讓它彎回收拍姿勢
const FLEX0 = 0.17, FLEXMAX = 1.75, BENT_KINDS = new Set(['serveB', 'behind']);
const flexLim = (d, f0) => (d < -0.09 ? 9 : d < 0 ? f0 + (2.6 - f0) * smooth(-d / 0.09) : f0 + (FLEXMAX - f0) * smooth(clampN(d / 0.26, 0, 1))); // 碰到球就開始彎（2026-12-30 第二次修正）
// 低球（2026-12-30 使用者）：手早就伸直、放低、朝前等球 → 像鐘擺往前上帶 → 碰到球才開始彎著收。PHI＝擊球前手臂比擊球點低幾弧度
const PHI = { net: 0.42, bnet: 0.42, lift: 0.6, blift: 0.6, under: 0.55, bunder: 0.5 };
// 放網（2026-12-30 使用者：放小球怪怪的；對照真人影片）：手先在比球高一點的地方平平伸出去等，跟著球降下來、托到球下面，最後輕輕往上送（不是從下面撈上來）
const NETK = new Set(['net', 'bnet']);
const netPhi = tau => (tau > 0.12 ? 0.1 - 0.34 * smooth(clampN((tau - 0.12) / 0.26, 0, 1)) : 0.1 * (1 - (1 - tau / 0.12) ** 1.5));
const phiAt = (P, tau, wait) => { const v = tau > 0.16 ? P * smooth(clampN((0.55 - tau) / 0.3, 0, 1)) : P * (1 - (1 - tau / 0.16) ** 1.7); return wait && tau < 0.16 ? Math.max(P * 0.62, v) : v; }; // wait：玩家還沒滑，先往前帶一點、不要帶到底
const dirMix = (a, b, u) => { const an = a.angleTo(b), ax = a.clone().cross(b); return ax.lengthSq() < 1e-8 ? b.clone() : a.clone().applyAxisAngle(ax.normalize(), an * u); };
const armMix = (A, B, u) => { const rF = dirMix(A.rF, B.rF, u); return { rU: dirMix(A.rU, B.rU, u), rF, tw: twMix(A, B, u, rF), wY: A.wY + (B.wY - A.wY) * u, wZ: A.wZ + (B.wZ - A.wZ) * u }; };
// 前臂轉的角度：不能直接拿兩個數字補間（前臂方向一變，數字的基準也跟著變，會突然翻面）；改成整隻前臂一起平滑轉過去
const foreQ = P => new THREE.Quaternion().setFromAxisAngle(P.rF, P.tw || 0).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, P.rF));
const twMix = (A, B, u, rF) => { const q = foreQ(A).slerp(foreQ(B), u).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, rF).invert()); return wrapA(2 * Math.atan2(q.x * rF.x + q.y * rF.y + q.z * rF.z, q.w)); };
const limFlex = (rU, rF, lim) => { const an = rU.angleTo(rF); if (an <= lim) return rF; const ax = rU.clone().cross(rF); return ax.lengthSq() < 1e-8 ? rF : rU.clone().applyAxisAngle(ax.normalize(), lim); };
const bump = (d, a, b) => (d <= -a || d >= b ? 0 : d < 0 ? smooth((d + a) / a) : 1 - smooth(d / b));
const rotV = (v, r) => { const l = r.length(); return l < 1e-6 ? v : v.applyAxisAngle(r.clone().divideScalar(l), l); };
// 手腕：先決定手腕的樣子，再讓手臂和身體去配合它碰到球。[wY 拇指側＋／小指側－, wZ 手心側＋／手背側－]，真人範圍約 wY -0.6～0.3、wZ -1.1～0.9
const BACK = new Set(['bnet', 'blift', 'bunder', 'bover', 'bkill', 'bside', 'serveB']); // 反手：用手背那面打
const lowK = k => !WOLD() && (k === 'bunder' || k === 'under'); // 低手接殺：身體可以壓低一點去接（影片：前傾 36 度、髖高 0.84 腿長）
const OTURN = 0.12, oTurn = (O, T, d, m, dr) => { const e = overBody(OTURN, m, dr), u = smooth(clampN((d - T.d0) / (OTURN - T.d0), 0, 1)); O.ys = T.ys + (e.ys - T.ys) * u; O.yh = T.yh + (e.yh - T.yh) * u; return O; };
// 繞頭頂：身體往左後方倒過去打（影片：擊球時往後倒約 25 度、往左倒約 30 度；遊戲取一半多，才站得穩），打完再直起來
const rthBody = (O, k, d) => { if (k !== 'rth') return O; const w = smooth(clampN((d + 0.45) / 0.35, 0, 1)) * (1 - smooth(clampN((d - 0.2) / 0.3, 0, 1))); O.lean -= 0.16 * w; O.tilt += (-0.42 - O.tilt) * w; return O; };
const TURNK = new Set(['lift', 'blift']); // 放網不加：肩膀沒先轉到位會搆不到球
const WHIPK = new Set(['over', 'rth', 'side', 'bside']); if (V14813()) for (const k of ['kill', 'bover']) WHIPK.add(k);
const HITW = { lift: [-0.25, -0.15], under: [-0.25, -0.2], net: [-0.15, -0.3], side: [-0.3, -0.15], over: [-0.4, -0.1], rth: [-0.4, -0.1], kill: [-0.2, 0.25], serveF: [-0.25, -0.15],
  blift: [-0.2, 0.1], bunder: [-0.2, 0.1], bnet: [-0.15, 0.15], bside: [-0.25, 0.05], bover: [-0.35, 0.05], bkill: [-0.15, -0.25], serveB: [-0.3, 0.2] };
// 擊球前手腕先扣住（正手往手背扣、反手往手心扣）、前臂反轉，最後一瞬間放開：[wY, wZ, 前臂]
const COCK = { lift: [0.1, -0.75, 0.35], under: [0.1, -0.6, 0.25], net: [0, -0.2, 0], blift: [0.1, 0.6, -0.35], bunder: [0.1, 0.5, -0.25], bnet: [0, 0.15, 0] };
const WR_LIM = [-0.6, 0.3, -1.1, 0.9];
const handQ = (rF, tw, wY, wZ) => new THREE.Quaternion().setFromAxisAngle(rF, tw).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, rF)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, wY, wZ)));
// 手腕固定時，前臂要轉多少，拍頭（或手心）才最接近 dir
const twTo = (rF, wY, wZ, dir, ax = RACKET_AXIS) => { let b = -9, r = 0; for (let i = 0; i < 126; i++) { const w = i * 0.05 - Math.PI, s = ax.clone().applyQuaternion(handQ(rF, w, wY, wZ)).dot(dir); if (s > b) { b = s; r = w; } } return r; };
// 前臂內外旋（弧度，＋內旋、－外旋，0＝拇指朝手肘彎的方向）：檢查用，真人約 ±1.5
const pronOf = P => { const g = P.rU.clone().negate().addScaledVector(P.rF, P.rU.dot(P.rF)); if (g.length() < 0.35) return null; g.normalize(); const n = g.clone().cross(P.rF), T = new THREE.Vector3(0, 0, 1).applyQuaternion(handQ(P.rF, P.tw || 0, 0, 0)); return Math.atan2(T.dot(n), T.dot(g)); };
// 接發球站姿的上半身：同一局比賽的骨架。右邊那區兩手收在胸前、手肘往外；左邊那區身體往右斜、拍子在右前方
if (!O25) { const mk = (yaw, lean, tilt, rU, rF, lU, lF, drop, rd) => { const P = { ...RECEIVE, yaw, lean, tilt, drop, rU: V(...rU), rF: V(...rF), lU: V(...lU), lF: V(...lF), wY: 0.1, wZ: 0.1 }; P.tw = twTo(P.rF, P.wY, P.wZ, V(...rd)); return P; };
  STANCES.R = mk(0.15, 0.26, 0.07, [-0.6, -0.76, 0.12], [0.42, 0.3, 0.8], [0.82, -0.5, 0.1], [-0.4, 0.13, 0.9], 0.1, [-0.1, 0.85, 0.5]);
  STANCES.Q = mk(-0.27, 0.33, 0.26, [-0.66, -0.7, 0.2], [-0.25, 0.1, 0.95], [0.57, -0.5, 0.65], [-0.39, -0.05, 0.91], 0.1, [-0.05, 0.9, 0.42]); }
const twPron = (rU, rF, psi) => { const g = rU.clone().negate().addScaledVector(rF, rU.dot(rF)).normalize(), n = g.clone().cross(rF); return twTo(rF, 0, 0, g.multiplyScalar(Math.cos(psi)).addScaledVector(n, Math.sin(psi)), new THREE.Vector3(0, 0, 1)); };
// 頭頂球引拍的前臂：[舉拍, 拍子沉到背後]，負＝外旋
const PRON = { OVER: [-0.25, -1.2], RTH: [-0.25, -1.2], KILL: [0.8, 0], BKILL: [-1.0, 0] }; // 撲球：手心（反手＝手背）先朝網
// 收拍：從擊球那一刻的姿勢 → 經過 M → 收到 E，停到 hold，end 之前放下來。rd＝拍頭朝哪（身體座標：x 正＝左手邊、y 上、z 往網）
const fk = (rU, rF, rd, wY, wZ) => { const o = { rU: V(...rU), rF: V(...rF), wY, wZ }; o.tw = twTo(o.rF, wY, wZ, V(...rd)); return o; };
const BCARRY = { ...KINDS.bover.prep, lU: V(0.39, -0.9, -0.18), lF: V(-0.2, -0.75, 0.62), lean: 0.12, yaw: 0, drop: 0.1, ...fk([-0.12, -0.92, 0.36], [0.05, 0.12, 0.99], [0.12, 0.9, 0.42], 0.1, 0.1) }; // 影片骨架（kafyROtdvTc、8QMCAK3O7FU，經作者同意）：手肘彎約 75 度
const FIN = RO() ? {} : {
  // 挑球：手肘彎起來、手收到臉前，球拍越過頭收到左肩後上方，停一下（教練影片 53.7～54.1 秒）
  lift: { M: fk([-0.2, 0.05, 0.97], [-0.15, 0.7, 0.7], [-0.1, 0.95, 0.3], -0.1, 0.25), E: fk([-0.05, 0.3, 0.95], [0.22, 0.92, -0.32], [0.5, 0.6, -0.62], 0, 0.1), tE: 0.26, hold: 0.5, end: 0.85 },
  under: { M: fk([-0.25, -0.2, 0.95], [-0.1, 0.45, 0.89], [0, 0.8, 0.6], -0.15, 0.2), E: fk([-0.05, 0.05, 1], [0.3, 0.85, 0.42], [0.65, 0.75, -0.1], 0, 0.1), tE: 0.26, hold: 0.38, end: 0.72 },
  side: { M: fk([-0.35, 0, 0.94], [0.05, 0.25, 0.97], [0.35, 0.5, 0.79], -0.2, 0.2), E: fk([0.05, 0, 1], [0.6, 0.45, 0.66], [0.9, 0.4, -0.1], 0, 0.2), tE: 0.26, hold: 0.34, end: 0.68 },
  over: { M: fk([-0.1, 0.35, 0.93], [0.08, 0.1, 0.99], [0.25, -0.35, 0.9], -0.3, 0.45), E: fk([0.42, -0.62, 0.66], [0.62, -0.72, 0.3], [0.55, -0.8, -0.25], -0.2, 0.3), tE: 0.34, pw: 2.6, hold: 0.38, end: 0.75 },
  jump: { M: fk([-0.5, -0.35, 0.79], [-0.25, -0.1, 0.97], [-0.05, -0.5, 0.86], -0.3, 0.45), E: fk([-0.2, -0.97, 0.12], [0.4, -0.76, 0.5], [0.85, -0.42, 0.3], -0.2, 0.3), tE: 0.32, pw: 3.1, hold: 0.42, end: 0.8 }, // 跳殺（影片）：手肘收回身體右側，前臂和拍子揮到左下方
  kill: { M: fk([-0.25, 0.2, 0.95], [-0.05, 0.05, 1], [0.1, -0.35, 0.93], -0.3, 0.5), E: fk([-0.25, 0.02, 0.97], [0, -0.25, 0.97], [0.15, -0.7, 0.7], -0.3, 0.5), tE: 0.16, hold: 0.26, end: 0.6 },
  blift: globalThis.__v1488 ? { M: fk([-0.02, 0.05, 1], [-0.02, 0.25, 0.97], [0.1, 0.7, 0.7], -0.15, -0.15), E: fk([-0.2, 0.42, 0.88], [-0.22, 0.62, 0.75], [-0.3, 0.95, 0.02], -0.1, -0.25), tE: 0.26, hold: 0.48, end: 0.82 }
    : { M: fk([0.02, 0.05, 1], [0.2, 0.38, 0.9], [0.05, 0.6, 0.8], -0.15, -0.15), E: fk([0.05, 0.3, 0.95], [0.2, 0.58, 0.79], [-0.15, 0.9, 0.42], -0.1, -0.25), tE: 0.2, hold: 0.36, end: 0.78 }, // 影片：打完手臂往前上方伸直、停 0.3 秒左右，再放下來
  bunder: { M: fk([-0.05, -0.15, 0.99], [0, 0.4, 0.92], [0, 0.75, 0.66], -0.15, -0.2), E: fk([-0.35, 0.1, 0.93], [-0.35, 0.8, 0.48], [-0.65, 0.75, 0.1], 0, -0.15), tE: 0.26, hold: 0.36, end: 0.7 },
  bside: { M: fk([-0.1, 0, 0.99], [0, 0.3, 0.95], [-0.1, 0.6, 0.79], -0.2, -0.15), E: fk([-0.45, 0, 0.9], [-0.6, 0.45, 0.66], [-0.85, 0.5, 0.15], 0, -0.2), tE: 0.26, hold: 0.34, end: 0.68 },
  bkill: { M: fk([0.05, 0.2, 0.98], [0, 0.05, 1], [-0.1, -0.35, 0.93], -0.3, -0.5), E: fk([0, 0.02, 1], [-0.12, -0.25, 0.96], [-0.25, -0.7, 0.68], -0.3, -0.5), tE: 0.16, hold: 0.26, end: 0.6 },
  bover: { M: fk([-0.36, 0.9, -0.2], [-0.32, 0.9, -0.28], [-0.45, 0.65, -0.62], -0.3, -0.3), E: fk([-0.45, 0.72, -0.1], [-0.4, 0.75, -0.52], [-0.6, 0.35, -0.72], -0.2, -0.35), tE: 0.26, hold: 0.32, end: 0.68 },
  net: { rel: 0.09, tE: 0.22, hold: 0.34, end: 0.8 }, bnet: { rel: 0.09, tE: 0.22, hold: 0.34, end: 0.8 }, // 網前：手腕穩住，順著送一點點就停住，再慢慢放下來
  // 網前推球（教練影片：手臂往前伸直收尾、拍頭朝前上方）
  push: { M: fk([-0.22, -0.15, 0.96], [-0.12, 0.15, 0.98], [-0.1, 0.45, 0.89], -0.2, 0.15), E: fk([-0.15, 0.12, 0.98], [-0.02, 0.4, 0.92], [0.25, 0.75, 0.61], -0.15, 0.25), tE: 0.2, hold: 0.32, end: 0.68 },
  bpush: { M: fk([-0.05, -0.12, 0.99], [-0.05, 0.15, 0.99], [0.05, 0.45, 0.89], -0.2, -0.1), E: fk([-0.15, 0.15, 0.98], [-0.18, 0.35, 0.92], [-0.35, 0.72, 0.6], -0.15, -0.2), tE: 0.2, hold: 0.32, end: 0.68 },
};
if (V14811()) for (const [k, M, E, t] of [ // 收拍照影片：平抽往網子送、反手停在前面、正手低手接殺收到左肩（[上臂, 前臂, 拍頭]，相對球網）
  ['side', [[-0.18, -0.6, 0.78], [-0.1, 0, 1], [0.2, 0.15, 0.97]], [[0.02, -0.55, 0.83], [0.35, 0.15, 0.92], [0.85, 0.35, 0.4]], { hold: 0.3, end: 0.66 }],
  ['bside', [[0, -0.38, 0.92], [0.02, 0.05, 1], [-0.2, 0.3, 0.93]], [[-0.1, -0.36, 0.93], [-0.1, 0.12, 0.99], [-0.5, 0.45, 0.74]], { hold: 0.32, end: 0.68 }],
  ['under', [[0.05, -0.55, 0.83], [0.15, 0.25, 0.96], [0.1, 0.8, 0.6]], [[0.5, -0.5, 0.7], [0.62, 0.72, 0.3], [0.6, 0.78, -0.15]], { hold: 0.36, end: 0.72 }],
  ['bunder', [[-0.1, -0.5, 0.86], [0.1, 0, 1], [0, 0.5, 0.87]], [[-0.2, -0.35, 0.92], [0, 0.3, 0.95], [-0.25, 0.75, 0.6]], { hold: 0.28, end: 0.64 }],
]) { const r = v => nf(v, -DBY[k]).toArray(), f = FIN[k]; FIN[k] = { ...f, ...t, M: fk(r(M[0]), r(M[1]), r(M[2]), f.M.wY, f.M.wZ), E: fk(r(E[0]), r(E[1]), r(E[2]), f.E.wY, f.E.wZ) }; }
if (V14815()) FIN.drop = { M: fk([-0.42, 0, 0.91], [0.12, 0.6, 0.79], [0.1, 0.25, 0.96], -0.2, 0.25), E: fk([-0.17, -0.78, 0.6], [0.35, -0.5, 0.79], [0.3, -0.7, 0.65], -0.2, 0.25), tE: 0.42, hold: 0.46, end: 0.85 }; // 吊球、切球（KNSU GXjWemDLJO0，CC BY）：手臂往前慢慢放下，不是整個甩過去
if (V14814()) // 反手推球收拍（Yi Tai「反手推球」_HghCku-PjM，經作者同意）：拍子往前推出去就停，手臂跟著往前下方放，不往上收
  FIN.bpush = { M: fk([-0.12, -0.35, 0.93], [0.12, -0.1, 0.99], [0.08, 0.12, 0.99], -0.2, -0.1), E: fk([-0.1, -0.62, 0.78], [0.18, -0.4, 0.9], [0.02, -0.2, 0.98], -0.15, -0.15), tE: 0.2, hold: 0.27, end: 0.66 };
if (!RO()) { FIN.rth = FIN.over; FIN.serveF = FIN.lift; }
if (V14813()) { // 收拍照影片
  const r = (v, y) => nf(v, -y).toArray(), bo = v => r(v, 2.0);
  FIN.bover = { M: fk(bo([0.05, 0.6, 0.8]), bo([-0.14, 0.88, 0.46]), bo([-0.1, 0.45, 0.89]), -0.25, -0.15), E: fk(bo([0.08, 0.08, 0.99]), bo([0.02, 0.48, 0.88]), bo([0.1, 0.55, 0.83]), -0.15, -0.1), tE: 0.2, hold: 0.27, end: 0.62 }; // 打完很快停住、手臂往網子前面收，不會一直揮下去
  if (!O15) FIN.bkill = { M: fk([-0.1, 0.12, 0.99], [-0.05, 0.12, 0.99], [-0.05, -0.12, 0.99], -0.25, -0.35), E: fk([-0.15, -0.3, 0.94], [0.02, 0.12, 0.99], [0.05, 0.3, 0.95], -0.2, -0.2), tE: 0.3, hold: 0.36, end: 0.68 }; // 反手撲球收拍（Shuttle Life，經作者同意）：手肘不掉下去，輕輕收回來
  FIN.kill = { M: fk([-0.27, 0.05, 0.96], [0.08, 0.15, 0.99], [0.12, -0.3, 0.95], -0.25, 0.5), E: fk([-0.36, -0.12, 0.92], [0.08, 0.1, 0.99], [0.15, -0.6, 0.79], -0.25, 0.45), tE: 0.15, hold: 0.28, end: 0.62 }; // 手臂往前伸直停住，只有拍頭往下壓
  FIN.push = { M: fk([-0.45, -0.2, 0.87], [-0.2, 0.25, 0.95], [0, 0.4, 0.92], -0.2, 0.15), E: fk([-0.42, -0.08, 0.9], [-0.18, 0.3, 0.94], [0.05, 0, 1], -0.2, 0.3), tE: 0.16, hold: 0.32, end: 0.68 }; // 推球（黃嘉欣「正手拍網前推球」knqW1yr557c，CC BY）：手臂往前送直，拍頭指向對面後場，不往上收
  FIN.serveH = { M: fk([-0.38, -0.4, 0.83], [0, 0.4, 0.92], [-0.05, 0.7, 0.71], -0.1, -0.2), E: fk([-0.32, 0, 0.95], [-0.08, 0.72, 0.69], [-0.25, 0.95, 0.1], 0, -0.2), tE: 0.22, hold: 0.3, end: 0.66 }; // 反手發高遠、平快：短球只輕輕送，這兩種要往前上方揮出去
  FIN.serveF = { M: fk([-0.05, 0, 1], [0.5, 0.5, 0.7], [0.25, 0.95, 0.2], -0.1, 0.2), E: fk([0.15, 0.2, 0.97], [0.85, 0.36, -0.36], [0.55, 0.1, -0.83], 0, 0.15), tE: 0.24, hold: 0.36, end: 0.8 };
  if (O27) TRACK.serveF = [ // [離擊球幾秒, 肩膀, 前傾, 側傾, 蹲, 上臂, 前臂, 拍頭, 手腕]
    [-0.34, -1.1, -0.02, 0.09, 0.05, [-0.2, -0.65, -0.73], [-0.47, -0.24, -0.85], [-0.2, 0.35, -0.9], 0, -0.7],
    [-0.2, -1.1, -0.08, 0.08, 0.05, [-0.15, -0.86, -0.47], [-0.5, -0.66, -0.5], [-0.25, -0.1, -0.96], 0, -0.8],
    [-0.12, -1.05, -0.13, 0.04, 0.06, [-0.25, -0.95, -0.15], [-0.6, -0.75, -0.05], [-0.2, -0.7, -0.68], -0.05, -0.8],
    [-0.06, -0.9, -0.16, 0.02, 0.06, [-0.35, -0.9, 0.2], [-0.5, -0.7, 0.5], [-0.1, -0.97, -0.1], -0.15, -0.6],
    [0, -0.55, -0.19, 0.06, 0.05, [-0.35, -0.72, 0.6], [-0.2, -0.35, 0.92], [0, -0.55, 0.83], -0.25, -0.15],
    [0.05, -0.15, -0.2, 0.05, 0.04, [-0.2, -0.5, 0.84], [0.2, 0.3, 0.93], [0.1, 0.6, 0.79], -0.2, 0.1],
    [0.1, 0.1, -0.2, 0, 0.03, [0, -0.1, 0.99], [0.7, 0.5, 0.45], [0.3, 0.9, 0.1], -0.1, 0.2],
    [0.18, 0.5, -0.2, -0.03, 0.02, [0.15, 0.2, 0.97], [0.85, 0.35, -0.35], [0.55, 0.1, -0.83], 0, 0.15],
    [0.35, 0.45, -0.18, -0.03, 0.02, [0.15, 0.2, 0.97], [0.85, 0.35, -0.35], [0.55, 0.1, -0.83], 0, 0.15],
    [0.55, 0.2, -0.06, 0, 0.06, [-0.1, -0.4, 0.9], [0.5, 0.3, 0.8], [0.2, 0.9, 0.3], 0, 0.05],
  ].map(q => ({ d: q[0], yaw: q[1], lean: q[2], tilt: q[3], drop: q[4], ...fk(q[5], q[6], q[7], q[8], q[9]) })).map(q => (q.rU.normalize(), q.rF.normalize(), q));
}
// 引拍的手腕：拍頭方向照原本調好的，手腕換成真人做得到的角度，前臂轉多少用反推的
const LOADW = { OVER: [-0.1, -0.35], RTH: [-0.1, -0.35], BOVER: [0, 0.5], KILL: [0.1, -0.5], BKILL: [0.1, 0.5], SIDE: [0, -0.6], BSIDE: [0, 0.5], UNDER: [0, -0.7], LIFT: [0, -0.8], NET: [0, -0.4], BLIFT: [0, 0.6], BUNDER: [0, 0.5], BNET: [0, 0.3], SERVEB: [-0.2, 0.3], SERVEF: [0, -0.8] };
if (!RO()) {
  for (const [kind, K] of Object.entries(KINDS)) {
    if (!HITW[kind]) continue; const [y, z] = HITW[kind], L = LOADW[kind.toUpperCase()], sg = BACK.has(kind) ? -1 : 1, up = OUT_UP[kind], old = P => RACKET_AXIS.clone().applyQuaternion(handQ(P.rF, P.tw || 0, P.wY || 0, P.wZ || 0));
    for (const ph of ['prep', 'drop']) if (K[ph]) { const w = ph === 'drop' ? [0.1, -0.95] : L, dir = ph === 'prep' && K.prepRd ? K.prepRd : old(K[ph]); K[ph] = { ...K[ph], wY: w[0], wZ: w[1], tw: PRON[kind.toUpperCase()] && !(V14813() && K.prepRd) ? twPron(K[ph].rU, K[ph].rF, PRON[kind.toUpperCase()][ph === 'drop' ? 1 : 0]) : twTo(K[ph].rF, w[0], w[1], dir) }; }
    const F = FIN[kind], dirF = old(K.follow);
    K.hit = { ...K.hit, wY: y, wZ: z, tw: twTo(K.hit.rF, y, z, new THREE.Vector3(0, Math.sin(up) * sg, Math.cos(up) * sg), FACE_N) };
    if (K === SERVEB && V14813()) { for (const ph of ['hit', 'follow']) K[ph] = { ...K[ph], wY: K.prep.wY, wZ: ph === 'hit' ? K.prep.wZ : K.prep.wZ - 0.25, tw: K.prep.tw }; continue; } // 反手發球：手腕固定，只把拍子往前送
    K.follow = F && F.E ? { ...K.follow, ...F.E } : { ...K.follow, wY: y, wZ: z, tw: twTo(K.follow.rF, y, z, dirF) };
  }
  STANCES.B = { ...SERVE_B, tw: SERVEB.prep.tw, wY: SERVEB.prep.wY, wZ: SERVEB.prep.wZ }; STANCES.F = { ...SERVE_F, tw: SERVEF.prep.tw, wY: SERVEF.prep.wY, wZ: SERVEF.prep.wZ };
}
const add = (v, x, y, z) => v.add(new THREE.Vector3(x, y, z)).normalize();
// 給一根往下的骨頭：指向 down、正面朝 fwd（避免腿自己扭轉，膝蓋才會往前彎）
const _m4 = new THREE.Matrix4();
function basisQ(down, fwd, out) {
  const y = down.clone().negate().normalize();
  const z = fwd.clone().addScaledVector(y, -fwd.dot(y));
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
  z.normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.setFromRotationMatrix(_m4.makeBasis(x, y, z));
}
// 繞 Y 軸轉 th（身體座標 ↔ 世界座標）
const rotY = (x, z, th) => ({ x: x * Math.cos(th) + z * Math.sin(th), z: -x * Math.sin(th) + z * Math.cos(th) });
// 站姿：每隻腳在身體座標的位置 [往右, 往前]（公尺）
const TOE_OUT = 0.35, toeOut = (f, k = 1) => (RO() ? 0 : (f === 'R' ? -1 : 1) * TOE_OUT * k); // 腳尖、膝蓋朝外：角度加正值＝往左轉，所以右腳是負的（2026-12-30 使用者：雙腳往內縮，原本寫反了） // 測試用：舊的腳步節奏（做比較頁用）
const FEET = {
  base: { R: [0.27, 0.08], L: [-0.27, -0.06] }, // 比肩寬（影片比對）
  base2: { R: [0.35, 0.07], L: [-0.35, -0.05] }, // 腳步節奏（2026-12-30）：再寬一點、重心低（參考別人做的羽球遊戲：低又寬的準備姿勢）
  rest: { R: [0.15, -0.05], L: [-0.14, 0.0] }, // 休息時自然站（CMU 111_28：兩腳各離中線約 0.18 個腿長）
  B: { R: [0.17, 0.3], L: [-0.17, -0.22] },   // 反手發短球：右腳在前
  dD: { R: [0.29, 0.03], L: [-0.33, 0.05] }, dN: { R: [0.29, -0.08], L: [-0.32, 0.17] }, dB: { R: [0.22, -0.05], L: [-0.34, 0.17] }, // 雙打等球：並排防守、前面那個、後面那個（左腳在前）
  show: { R: [0.1, 0.02], L: [-0.1, -0.02], toe: { R: -0.26, L: 0.2 } }, // 「球員」分頁的站姿
  net: { R: [0.24, 0.24], L: [-0.24, -0.2] },  // 打完網前球／吊球：右腳在前（準備上網）
  F: { R: [0.22, -0.25], L: [-0.15, 0.25] },  // 正手發高遠：左腳在前
  R: V14814() ? { R: [0.2, -0.42], L: [-0.14, 0.34] } : { R: [0.2, -0.22], L: [-0.18, 0.3] },    // 接發球：左腳在前
};
if (!O28) FEET.dD = { R: [0.35, 0.03], L: [-0.37, 0.05] }; // 腳距＝腿長（影片 0.98～1.11 倍）
// 單打等球（2027-01-02 使用者：準備動作像在蹲馬桶）：同一場比賽骨架，對手擊球前後、自己幾乎不動的 123 格取中位數（mocap/rdst.py）：膝蓋約 163 度、髖高 0.92 倍腿長、兩腳左右差 0.70 倍腿長、右腳在前 0.14 倍。以前膝蓋 115 度、兩腳只差 0.37 倍
const SQ = !globalThis.__sqOld; if (SQ) FEET.base2 = { R: [0.29, 0.06], L: [-0.29, -0.06] };
const LUNGE_KINDS = new Set(['under', 'bunder', 'lift', 'blift', 'kill', 'bkill', 'side', 'bside', 'net', 'bnet', 'dive']);

// 站姿的腳（2026-12-31 使用者：準備動作的腳怪怪的）：整局比賽（shuttlesense 3E12cYJXZpo，CC BY）接發球 21 次、反手發球 6 次的中位數，左右發球區分開量
// 接發球：兩腳前後站、左右幾乎在一條線上，兩膝都微彎、後腳腳跟離地；站左邊那區身體往右斜。toe＝腳尖朝哪（正＝往左）、pelv＝骨盆轉、heel＝腳跟抬多高（弧度）
if (!O25) Object.assign(FEET, {
  R: { R: [0.05, -0.34], L: [-0.07, 0.29], toe: { R: -1.05, L: -0.14 }, pelv: -0.5, heel: 0.42 },
  Q: { R: [-0.05, -0.34], L: [0.05, 0.37], toe: { R: -1.1, L: -0.4 }, pelv: -0.8, heel: 0.42 },
  B: { R: [0.06, 0.12], L: [-0.12, -0.13], toe: { R: 0.15, L: 0.6 }, pelv: 0.14, heel: 0 },
});

export function disposeVRM(vrm) { VRMUtils.deepDispose(vrm.scene); } // 不用的角色：還給 GPU 記憶體
// 跨步的腿（2026-12-30）：骨架量自黃嘉欣羽球小教室兩支影片（CC BY，G96Jzvpd0-0、-LhCrnk7VYc；mocap/legs.py）。角度＝相對跨步方向，正＝往左（右腳在前時肚子轉向左邊）
// 影片中位數：骨盆 50～85°、前膝／前腳尖 10～45°、後膝 85～90°、後腳尖 50～80°、前膝彎 20～60°、後膝彎 13～44°、髖高＝腿長的 0.78～0.88、前腳在髖前 0.3～0.6 腿長、後腳在髖後 0.56～0.8 腿長
const LEG = { pelvis: 0.95, knee: 0.3, toe: 0.2, backKnee: 1.3, backToe: 1.1, hip: 0.82, hipLow: 0.68, front: 0.56, ext: 0.965 };
const legOld = () => RO() || !!globalThis.__knOld || !!globalThis.__legOld;
export class Rig {
  setRacket(r) { // 換球拍顏色：只換拍子，不用重新載入整個角色
    r.rotation.copy(this.racket.rotation); r.scale.copy(this.racket.scale); r.position.copy(this.racket.position);
    this.holder.remove(this.racket); this.racket.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.holder.add(r); this.racket = r;
  }
  constructor(vrm, racket, facing) {
    this.vrm = vrm;
    this.root = new THREE.Group();
    this.root.add(vrm.scene);
    // 舊版 VRM 0.x 的模型面朝 -Z、骨架座標是新版繞垂直軸轉 180°：模型多轉 180°，每格算完的骨頭旋轉再換成舊版方向（three-vrm 官方做法）
    this.v0 = vrm.meta?.metaVersion === '0';
    this.faceRot = facing < 0 ? Math.PI : 0; // 近端球員面向 -Z
    vrm.scene.rotation.y = this.faceRot + (this.v0 ? Math.PI : 0);
    this.allBones = Object.values(vrm.humanoid.normalizedHumanBones || {}).map(h => h && h.node).filter(Boolean);
    const b = n => vrm.humanoid.getNormalizedBoneNode(n);
    this.b = {
      hips: b('hips'), spine: b('spine'), chest: b('chest'), upperChest: b('upperChest'), neck: b('neck'), head: b('head'),
      rSh: b('rightShoulder'), rU: b('rightUpperArm'), rF: b('rightLowerArm'), rH: b('rightHand'),
      lSh: b('leftShoulder'), lU: b('leftUpperArm'), lF: b('leftLowerArm'), lH: b('leftHand'),
      rT: b('rightUpperLeg'), rS: b('rightLowerLeg'), rFt: b('rightFoot'),
      lT: b('leftUpperLeg'), lS: b('leftLowerLeg'), lFt: b('leftFoot'),
    };
    vrm.update(0);
    vrm.scene.updateMatrixWorld(true);
    const head = new THREE.Vector3(); this.b.neck.getWorldPosition(head);
    this.scale = 1.43 / Math.max(1, head.y); // 脖子約 1.43 m → 身高約 170 cm（真實選手身高；場地是正式尺寸）
    vrm.scene.scale.setScalar(this.scale);
    // 腿長、髖關節位置（腳踩地的 IK 要用）
    vrm.scene.updateMatrixWorld(true);
    const wp = n => { const v = new THREE.Vector3(); n.getWorldPosition(v); const r = rotY(v.x, v.z, -this.faceRot); return new THREE.Vector3(r.x, v.y, r.z); };
    const pRT = wp(this.b.rT), pRS = wp(this.b.rS), pRF = wp(this.b.rFt), pLT = wp(this.b.lT);
    this.hipOff = { R: pRT, L: pLT };
    this.L1 = pRT.distanceTo(pRS); this.L2 = pRS.distanceTo(pRF); this.ankleY = pRF.y;
    this.armU = wp(this.b.rU).distanceTo(wp(this.b.rF)); this.armF = wp(this.b.rF).distanceTo(wp(this.b.rH)); // 上臂、前臂長（拍頭找球要用）
    racket.rotation.set(RO() ? 0 : Math.PI / 2, 0, Math.PI / 2); // 拍面和手掌平行（握手式握拍）
    racket.scale.setScalar(RK / this.scale);
    // 握手式握拍：握把斜斜穿過手掌（從小指下的掌根到食指根部），握把尾端在小指下面一點點、手握住握把下段
    // （原本握把從指關節直直伸出去，像捏著棍子的尾端，看起來握把很長）
    const GA = GRIP_ANGLE, GS = 0.05 + GUP / this.scale; // 拍子和前臂的夾角（往拇指那側）、握把尾端往掌根移多少
    const holder = new THREE.Group(); holder.position.set(-0.06 + GS * Math.cos(GA), -0.015, -GS * Math.sin(GA)); holder.rotation.y = GA;
    holder.add(racket); this.holder = holder; this.racket = racket;
    if (this.v0) { const fix = new THREE.Group(); fix.rotation.y = Math.PI; fix.add(holder); this.b.rH.add(fix); } // 舊版手的座標轉 180°
    else this.b.rH.add(holder);
    this.yaw = 0;
    this.fingers = [];
    for (const side of ['right', 'left']) {
      for (const f of ['Index', 'Middle', 'Ring', 'Little']) {
        for (const seg of ['Proximal', 'Intermediate', 'Distal']) {
          const n = b(side + f + seg);
          if (n) this.fingers.push([n, side === 'right' ? 1.25 : -0.45]);
        }
      }
    }
    this.thumbs = [[b('rightThumbProximal'), 1], [b('rightThumbDistal'), 1], [b('leftThumbProximal'), -1]].filter(t => t[0]);
    // 腳是踩在地上算出來的，不做平滑（不然會滑）
    this.smoothBones = [this.b.spine, this.b.chest, this.b.neck, this.b.head, this.b.rU, this.b.rF, this.b.rH, this.b.lU, this.b.lF, this.b.lH].filter(Boolean);
    this.feet = null;
  }

  // ---------- 腳步：一步一步踩，踩著的腳不動 ----------
  footPos(f, t) {
    if (this.wkS && this.wkS.feet[f]) return { ...this.wkS.feet[f] };
    const F = this.feet[f];
    if (!F.sw) return { x: F.x, y: this.ankleY, z: F.z };
    const p = clampN((t - F.t0) / F.dur, 0, 1), s = p * p * (3 - 2 * p);
    const b = F.bow ? Math.sin(Math.PI * s) : 0;
    return { x: F.fx + (F.tx - F.fx) * s + (b ? F.bow.x * b : 0), y: this.ankleY + F.lift * Math.sin(Math.PI * p), z: F.fz + (F.tz - F.fz) * s + (b ? F.bow.z * b : 0) };
  }
  // 一步從 s 走到 e，路上會碰到另一隻踩著的腳（B）：往旁邊弧一下繞過去。順著走繞外側；橫著交叉繞身體前面
  bowOf(f, s, e, B, th) {
    const dx = e.x - s.x, dz = e.z - s.z, n = Math.hypot(dx, dz), CL = 0.18; if (n < 0.08) return null;
    const ux = dx / n, uz = dz / n, bx = B.x - s.x, bz = B.z - s.z, al = bx * ux + bz * uz, q = -bx * uz + bz * ux; if (al < -0.05 || al > n + 0.05 || Math.abs(q) >= CL) return null;
    const sg = f === 'R' ? 1 : -1, px = -Math.cos(th) * sg + Math.sin(th) * 0.6, pz = Math.sin(th) * sg + Math.cos(th) * 0.6, sd = Math.abs(q) > 0.05 ? -Math.sign(q) : Math.sign(-uz * px + ux * pz) || 1, am = Math.min(0.24, (CL - sd * -q) / Math.max(0.45, Math.sin(Math.PI * clampN(al / n, 0, 1))));
    return { x: -uz * sd * am, z: ux * sd * am };
  }
  step(f, tx, tz, t, dur, lift, toe) {
    const c = this.footPos(f, t); let bow = null;
    if (!O29 && this.feet[f === 'R' ? 'L' : 'R']) { // 落點離另一腳至少 18 公分，路上也不要穿過去
      const O = this.feet[f === 'R' ? 'L' : 'R'], B = O.sw ? { x: O.tx, z: O.tz } : O, ex = tx - B.x, ez = tz - B.z, h = Math.hypot(ex, ez), y = this.thL ?? toe, sg = f === 'R' ? 1 : -1;
      if (h < 0.18) { const k = h > 0.05 ? 1 / h : 0, vx = k ? ex * k : -Math.cos(y) * sg, vz = k ? ez * k : Math.sin(y) * sg; tx = B.x + vx * 0.18; tz = B.z + vz * 0.18; }
      if (!O.sw) bow = this.bowOf(f, c, { x: tx, z: tz }, B, y);
    }
    Object.assign(this.feet[f], { sw: true, fx: c.x, fz: c.z, tx, tz, t0: t, dur, lift, toe, bow });
  }
  // 走回發球位置：每隻腳照影片的週期（著地 → 踩實 → 腳跟離地 → 擺過去），踩著的時候釘在地上
  walkState(w, t) {
    const L = this.L1 + this.L2, h0 = this.faceRot;
    if (w.rig !== this) { // 第一格：記住現在的腳、姿勢，排好每一步踩哪裡
      w.rig = this; w.ts = t; w.y0 = this.yaw - walkYaw(w, t); w.p0 = this.lastPose; w.s0 = {}; for (const f of ['R', 'L']) { const p = this.feet ? this.footPos(f, t) : { x: w.from.x, z: w.from.z }; w.s0[f] = { x: p.x, z: p.z, y: p.y ?? this.ankleY, toe: this.feet ? this.feet[f].toe ?? h0 : h0, pitch: (this.footPitch || {})[f] || 0 }; }
      const set = FEET[w.st] || FEET.base2, rv = { x: -Math.cos(h0), z: Math.sin(h0) }, fv = { x: Math.sin(h0), z: Math.cos(h0) }; w.steps = { R: [], L: [] };
      for (let k = 1, f = w.first; k <= w.n; k++, f = f === 'R' ? 'L' : 'R') {
        const tk = w.t0 + 0.08 + k * w.Ts, y = h0 + walkYaw(w, tk + 0.08), sg = f === 'R' ? 1 : -1; let x, z, toe = y - sg * 0.12;
        if (!O29 && k <= w.n - 2) { // 落在「踩著那段時間中間」身體會在的地方，左右照那時候身體的方向分開；腳尖也朝那個方向
          const ym = h0 + walkYaw(w, tk + w.Ts * 0.45), p = walkPos(w, tk + w.Ts * (w.back ? 0.3 : 0.47)); x = p.x - Math.cos(ym) * 0.1 * sg; z = p.z + Math.sin(ym) * 0.1 * sg; toe = ym - sg * 0.12;
        } else if (k > w.n - 2) { const o = set[f], tt = set.toe ? set.toe[f] : toeOut(f); x = w.to.x + rv.x * o[0] + fv.x * o[1]; z = w.to.z + rv.z * o[0] + fv.z * o[1]; toe = k === w.n || !O29 ? h0 + tt : y + tt * 0.6; }
        else { const p = walkPos(w, tk), ah = (w.back ? 0.3 : 0.47) * w.v * w.Ts, lx = -Math.cos(y), lz = Math.sin(y); x = p.x + w.ux * ah + lx * 0.09 * sg; z = p.z + w.uz * ah + lz * 0.09 * sg; }
        w.steps[f].push({ t: tk, x, z, toe });
      }
      w.gt = w.first === 'R' ? 0 : 0.5; // 第一步著地時，整個人在週期的哪裡
    }
    const Tc = 2 * w.Ts, win = smooth(clampN((t - w.ts) / 0.3, 0, 1)), wout = smooth(clampN((t - (w.t1 - 0.1)) / 0.45, 0, 1)), S = { w: Math.min(1, win) * (1 - wout), feet: {}, pitch: {} };
    for (const f of ['R', 'L']) {
      const q = w.steps[f], i = q.findIndex(s => s.t > t), nx = i < 0 ? null : q[i], pv = i < 0 ? q[q.length - 1] : i > 0 ? q[i - 1] : null, A = pv || w.s0[f], C = v => walkRow(WALK.foot, clampN(v, 0, 1) * 32);
      if (!nx) { const u = clampN((t - pv.t) / Tc, 0, 0.2), c = C(u); S.feet[f] = { x: pv.x, z: pv.z, y: this.ankleY + Math.max(0, c[1] - 0.101) * L }; S.pitch[f] = c[2] * DEG1; this.setFoot(f, pv.x, pv.z, pv.toe); continue; }
      const ph = 1 - (nx.t - t) / Tc, p0 = pv ? 0 : clampN(1 - (nx.t - w.t0) / Tc, 0, 0.55), c0 = C(p0), c = C(Math.max(p0, ph)), u = clampN((c[0] - c0[0]) / (1 - c0[0]), 0, 1), k0 = pv ? 1 : smooth(clampN((t - w.ts) / 0.18, 0, 1));
      const lk = O29 ? 1 : 0.4 + 0.6 * clampN(Math.hypot(nx.x - A.x, nx.z - A.z) / 0.9, 0, 1); if (lk < 1) { c[1] = 0.101 + (c[1] - 0.101) * lk; c[2] *= lk; } // 小步（原地轉身）不用抬那麼高
      if (!O29 && u > 0.01 && nx.bow === undefined) nx.bow = this.bowOf(f, A, nx, this.feet[f === 'R' ? 'L' : 'R'], h0 + walkYaw(w, t + w.Ts * 0.5)); const bw = nx.bow ? Math.sin(Math.PI * u) : 0;
      const x = A.x + (nx.x - A.x) * u + (bw ? nx.bow.x * bw : 0), z = A.z + (nx.z - A.z) * u + (bw ? nx.bow.z * bw : 0), toe = A.toe + wrapPI(nx.toe - A.toe) * smooth(clampN((ph - 0.6) / 0.35, 0, 1));
      S.feet[f] = { x, z, y: A.y !== undefined ? A.y + (this.ankleY + (c[1] - 0.101) * L - A.y) * k0 : this.ankleY + (c[1] - 0.101) * L }; S.pitch[f] = (A.pitch || 0) * (1 - k0) + c[2] * DEG1 * k0; this.setFoot(f, x, z, toe);
    }
    let g = w.gt + ((t - w.steps[w.first][0].t) / Tc); if (t > w.t1) g -= (t - w.t1) / Tc * 0.8; if (w.back) g = -g; S.g = ((g % 1) + 1) % 1;
    const b = walkRow(WALK.body, S.g * 32); S.b = b; S.hip = this.ankleY + (b[4] / 1000 - 0.101) * L * 0.985; S.pelv = b[3] * DEG1; S.sx = b[5] / 1000 * L; S.sf = b[6] / 1000 * L; S.yaw = walkYaw(w, t) + w.y0 * (1 - win); return S;
  }
  setFoot(f, x, z, toe) { const F = this.feet[f]; F.sw = false; F.x = x; F.z = z; F.toe = toe; }
  walkPose(w, t, S, cur) {
    const M = P => ({ ...cur, ny: 0, tw: P.tw || 0, wY: P.wY || 0, wZ: P.wZ || 0, yaw: P.yaw, lean: P.lean, tilt: P.tilt, drop: P.drop || 0, rU: P.rU, rF: P.rF, lU: P.lU, lF: P.lF }), mix = (A, B, u) => { const q = mixPose(A, B, u); q.tw = A.tw + wrapPI(B.tw - A.tw) * u; return q; };
    const W = bodyOf(S.b, 7); W.lean += 0.17; W.tw = walkTw(S.g); W.wY = 0.1; W.wZ = WALKW; let P = M(W);
    if (w.p0 && t < w.ts + 0.4) { const u = smooth(clampN((t - w.ts) / 0.4, 0, 1)), Q = M(w.p0), N = P; P = mix(Q, N, u); for (const k of ['rU', 'rF', 'lU', 'lF']) P[k] = dirArc(Q[k], N[k], u); }
    const E = M(w.st && STANCES[w.st] ? STANCES[w.st] : cur), r0 = w.t1 - 0.3, x = t - r0; if (x <= 0) return P;
    if (UPS[w.st]) { // 照影片逐格：接發球把拍子從下面舉起來、發球把球拿到胸前舉拍，再接到站姿
      const U = UPS[w.st], m = clampN(x * 1000 + U[0][0], U[0][0], U[U.length - 1][0]), Lu = w.st === 'B' || w.st === 'F' ? (U[U.length - 1][0] - U[0][0]) / 1000 - 0.2 : 0.7, i = Math.min(U.length - 2, U.filter(q => q[0] <= m).length - 1), A = U[i], B = U[i + 1], u = clampN((m - A[0]) / (B[0] - A[0]), 0, 1), R = bodyOf(A.map((v, k) => v + (B[k] - v) * u), 4); for (const k of ['yaw', 'lean', 'tilt']) R[k] = (A[k === 'yaw' ? 1 : k === 'lean' ? 2 : 3] + (B[k === 'yaw' ? 1 : k === 'lean' ? 2 : 3] - A[k === 'yaw' ? 1 : k === 'lean' ? 2 : 3]) * u) * DEG1;
      const k = smooth(clampN(x / 0.9, 0, 1)); Object.assign(R, { drop: E.drop * k, tw: P.tw + wrapPI(E.tw - P.tw) * k, wY: P.wY + (E.wY - P.wY) * k, wZ: P.wZ + (E.wZ - P.wZ) * k });
      P = mix(P, M(R), smooth(clampN(x / 0.3, 0, 1))); return mix(P, E, smooth(clampN((x - Lu) / (O25 ? 0.6 : 0.5), 0, 1)));
    }
    return mix(P, E, smooth(clampN(x / 0.7, 0, 1)));
  }
  // 跑動的一步（2027-01-01 使用者：跑動的時候腳像要打結）：踩下去之前先想好骨盆要轉到哪，讓這一步和下一步右腳都在右邊、左腳都在左邊；
  // 轉骨盆還不夠，落點就往自己那一側挪（變成靠過去的並步，不硬跨過另一隻腳）。真人跑全場兩腳左右相反只有 0～5% 的時間
  legSide(a, m, th) {
    const F = this.feet, o = m.foot === 'R' ? 'L' : 'R', O = F[o]; if (!O) return null;
    const B = O.sw ? { x: O.tx, z: O.tz } : O, sg = m.foot === 'R' ? 1 : -1, MG = 0.17, HM = (this.L1 + this.L2) * 0.58, mv = a.fw.moves, nx = mv[mv.indexOf(m) + 1];
    const t1 = th + clampN(wrapA((a.side > 0 ? Math.PI : 0) + (m.y2 ?? m.yaw ?? 0) - th), -6 * m.dur, 6 * m.dur), c0 = th + (this.pelv || 0), R = 9 * m.dur;
    const gap = (A, C, f, y) => ((A.x - C.x) * -Math.cos(y) + (A.z - C.z) * Math.sin(y)) * f; // A 這隻腳在另一隻腳的外側多遠
    let best = null;
    for (let q = -1; q <= 1.2; q += 0.1) {
      const y = t1 + q; if (Math.abs(wrapA(y - c0)) > R) continue;
      const ho = rotY(this.hipOff[m.foot].x, this.hipOff[m.foot].z, y), far = (Q, b) => Math.hypot(Q.x - b.x - ho.x, Q.z - b.z - ho.z), G = { ...m.to };
      if (nx) { const h = far(G, nx.body); if (h > HM) { const k = Math.min(1 - HM / h, 0.5); G.x += (nx.body.x + ho.x - G.x) * k; G.z += (nx.body.z + ho.z - G.z) * k; const g = far(G, m.body); if (g > HM) { G.x += (m.body.x + ho.x - G.x) * (1 - HM / g); G.z += (m.body.z + ho.z - G.z) * (1 - HM / g); } } } // 下一步身體走過去的時候腳還搆得到：踩著的腳才不會被拖著滑
      const e = Math.max(0, MG - gap(G, B, sg, y)), T = { x: G.x - Math.cos(y) * sg * e, z: G.z + Math.sin(y) * sg * e }, sl = nx ? Math.max(0, far(T, nx.body) - HM) : 0, e2 = nx && nx.foot === o && !nx.lunge ? Math.max(0, MG - gap(nx.to, T, -sg, y)) : 0;
      const c = e * e + 0.8 * e2 * e2 + 0.8 * sl * sl + (m.turn && !O38 ? 0.25 : 0.05) * q * q; /* 往後場：骨盆要轉過去，腳去配合骨盆（以前反過來：腳不交叉最省事的就是正對網倒退） */ if (!best || c < best.c) best = { c, y, ...T };
    }
    if (!best) return null;
    this.pvT = { y: best.y, y0: c0, t0: m.t0, t1: m.t0 + m.dur };
    return { x: best.x, z: best.z, toe: m.toe ?? best.y - sg * 0.35 };
  }
  updateFeet(a, t, an, th, sp, d) {
    if (this.wkS) return;
    this.thL = th;
    const vel = a.vel || { x: 0, z: 0 }, p = a.pos;
    const set = FEET[an.stance] || (an.footSet && FEET[an.footSet]) || FEET[RO() ? 'base' : 'base2'];
    const wide = RO() ? 1 + 0.4 * (an.alert || 0) : 1 + (globalThis.__knOld ? (an.mode === 'def' ? 0.45 : 0.3) : (an.mode === 'def' && !(an.footSet && an.footSet[0] === 'd')) ? 0.22 : 0.08) * (an.alert || 0); // 對手要擊球：站開；預期殺球站更開
    const rv = { x: -Math.cos(th), z: Math.sin(th) }, fv = { x: Math.sin(th), z: Math.cos(th) };
    const W = (f, w = wide, ahead = 0.26) => {
      const o = set[f];
      return { x: p.x + vel.x * ahead + rv.x * o[0] * w + fv.x * o[1], z: p.z + vel.z * ahead + rv.z * o[0] * w + fv.z * o[1] };
    };
    if (!this.feet) {
      this.feet = {};
      for (const f of ['R', 'L']) { const w = W(f, 1, 0); this.feet[f] = { x: w.x, z: w.z, sw: false, toe: th + (set.toe && an.stance ? set.toe[f] : 0) }; }
    }
    for (const f of ['R', 'L']) { // 落地
      const F = this.feet[f];
      if (F.sw && t >= F.t0 + F.dur) { F.sw = false; F.x = F.tx; F.z = F.tz; }
    }
    // 啟動墊步：雙腳同時離地，落地站得稍寬
    if (an.split > 0 && an.split < 0.3 && this.splitFor !== a.splitT) {
      this.splitFor = a.splitT;
      for (const f of ['R', 'L']) { const w = W(f, RO() ? 1.45 : globalThis.__knOld ? 1.5 : O18 ? 1.18 : 1.27, 0.1); this.step(f, w.x, w.z, t, 0.2, RO() ? 0.06 : 0.09, th + toeOut(f)); } // 墊步落地兩腳張開
      return;
    }
    // 起動（Modu QB87_BwrKb8、Badminton Justin XSuJrxCd3jQ，都經作者同意）：知道球往哪裡之後，還在空中就把靠近球的那隻腳往那邊放、腳尖轉過去，另一隻腳先踩到地準備蹬
    if (!O38 && an.split > 0 && an.split < 0.75 && this.spDir !== a.splitT && a.plan && a.fw && !a.fw.recover && a.fw.moves.length && this.splitFor === a.splitT) {
      const e = a.fw.moves[a.fw.moves.length - 1].body, dx = e.x - p.x, dz = e.z - p.z, dd = Math.hypot(dx, dz); this.spDir = a.splitT;
      if (dd > 0.6) {
        const lt = dx * rv.x + dz * rv.z, nr = Math.abs(lt) > dd * 0.25 ? (lt > 0 ? 'R' : 'L') : 'R', N = this.feet[nr], Q = this.feet[nr === 'R' ? 'L' : 'R'], u = N.sw ? clampN((t - N.t0) / N.dur, 0, 1) : 1, k = smooth(u);
        if (N.sw && k < 0.8) { const mx = dx / dd * 0.1, mz = dz / dd * 0.1; N.tx += mx; N.tz += mz; N.fx -= mx * k / (1 - k); N.fz -= mz * k / (1 - k); N.toe = th + clampN(wrapA(Math.atan2(dx, dz) - th), -0.7, 0.7) * 0.8; }
        if (Q.sw) { const nd = Math.max(0.15, t - Q.t0 + 0.02); if (nd < Q.dur) { const k0 = smooth(clampN((t - Q.t0) / Q.dur, 0, 1)), k1 = smooth(clampN((t - Q.t0) / nd, 0, 1)); if (k1 < 0.85) { const cx = Q.fx + (Q.tx - Q.fx) * k0, cz = Q.fz + (Q.tz - Q.fz) * k0; Q.fx = (cx - Q.tx * k1) / (1 - k1); Q.fz = (cz - Q.tz * k1) / (1 - k1); Q.dur = nd; } } }
        this.spSink = { t: a.splitT + 0.19, k: clampN((dd - 0.6) / 0.8, 0, 1) };
      }
    }
    // 花式動作的腳步（優先於排好的步法）
    if (sp && (a.swingKind === 'behind' || a.swingKind === 'tweener') && this.fancyFor !== a.swingT && d > -0.15) {
      this.fancyFor = a.swingT;
      if (a.swingKind === 'tweener') { // 雙腳往兩側張開成大跨步，球從兩腿之間過
        for (const [f, sgn] of [['R', 1], ['L', -1]]) this.step(f, p.x + rv.x * 0.45 * sgn - fv.x * 0.05, p.z + rv.z * 0.45 * sgn - fv.z * 0.05, t, 0.1, 0.06, th);
      } else if (a.contactP) { // 右腳交叉往身後左側跨，身體轉過去
        const cx = a.contactP.x - p.x, cz = a.contactP.z - p.z, dl = Math.hypot(cx, cz) || 1, k = Math.min(0.7, dl);
        this.step('R', p.x + cx / dl * k, p.z + cz / dl * k, t, 0.12, 0.1, Math.atan2(cx, cz));
      }
      this.lungeHold = a.swingT + 0.5;
    }
    if (this.lungeHold && t < this.lungeHold && (a.swingKind === 'behind' || a.swingKind === 'tweener')) return;
    // 有排好的步法：照著踩（真實羽球步法），不自己補步
    if (a.fw && t <= a.fw.end + 0.12) {
      for (const m of a.fw.moves) if (!m.started && t >= (m.ft0 ?? m.t0)) {
        m.started = true; const LS = !O32 && !m.air && !m.lunge ? this.legSide(a, m, th) : null; if (m.lunge || m.air) this.pvT = null;
        if (LS) this.step(m.foot, LS.x, LS.z, m.t0, m.dur, m.lift, LS.toe); else this.step(m.foot, m.to.x, m.to.z, m.ft0 ?? m.t0, m.fd ?? m.dur, m.lift, m.toe ?? th + toeOut(m.foot, 0.6));
        if (m.lunge && m.foot === 'R') this.dragBack(m.to, m.body, m.ft0 ?? m.t0, m.fd ?? m.dur, a.side); // 跨步：後腳往後滑、伸直
      }
      this.lastStep = t;
      return;
    }
    // 跨步：拿拍腳（右腳）朝球跨出去，腳跟在擊球前一瞬間落地
    const netK = a.swingKind === 'net' || a.swingKind === 'bnet' || (['lift', 'blift', 'kill', 'bkill'].includes(a.swingKind) && a.contactP && Math.abs(a.contactP.z) < 2.6); // 網前一定是右腳在前
    if (sp && (a.lunge || netK) && a.contactP && LUNGE_KINDS.has(a.swingKind) && this.lungeFor !== a.swingT && d > -0.32 && d < 0.05) {
      this.lungeFor = a.swingT;
      const cx = a.contactP.x - p.x, cz = a.contactP.z - p.z, dist = Math.hypot(cx, cz) || 1;
      const reach = clampN(dist - (a.swingKind === 'kill' || a.swingKind === 'bkill' ? 0.3 : 0.55) + RKD, 0.4, a.swingKind === 'kill' || a.swingKind === 'bkill' ? 0.85 : 1.15); // 撲球最後一步大步跨、身體保持高
      this.step('R', p.x + (cx / dist) * reach, p.z + (cz / dist) * reach, t, Math.max(0.08, -0.03 - d), 0.1, Math.atan2(cx, cz));
      if (reach > 0.6 && !(a.swingKind === 'kill' || a.swingKind === 'bkill')) this.dragBack({ x: p.x + (cx / dist) * reach, z: p.z + (cz / dist) * reach }, p, t, Math.max(0.08, -0.03 - d), a.side);
      this.lungeHold = a.swingT + 0.42; // 打完才蹬回來
      this.lungeDist = reach;
    }
    // 腳快要被拉直了（身體走太遠）：這隻腳馬上踩過去，跨步的停留也提早結束
    const reachMax = (this.L1 + this.L2) * 0.82;
    for (const f of ['R', 'L']) {
      const F = this.feet[f];
      if (F.sw) continue;
      const off = this.hipOff[f], ho = rotY(off.x, off.z, th);
      const lim = f === 'R' && this.lungeHold && t < this.lungeHold ? Math.max(reachMax, this.lungeDist + 0.35) : reachMax; // 跨出去的腳本來就遠
      if (Math.hypot(F.x - (p.x + ho.x), F.z - (p.z + ho.z)) > lim) {
        this.lungeHold = 0;
        const w = W(f, wide, 0.2);
        this.step(f, w.x, w.z, t, 0.12, 0.08, th);
        this.lastStep = t;
      }
    }
    if (this.lungeHold && t < this.lungeHold) return;
    this.lungeHold = 0;
    if (this.feet.R.sw || this.feet.L.sw) return;
    // 一般步伐：哪隻腳離它該在的位置太遠就踩過去；側移時領頭的腳先動（並步，不交叉）
    const spd = Math.hypot(vel.x, vel.z);
    const sep = (this.feet.R.x - this.feet.L.x) * rv.x + (this.feet.R.z - this.feet.L.z) * rv.z, narrow = SQ && spd < 0.3 && !a.plan && !an.stance && sep < (set.R[0] - set.L[0]) * wide * 0.85; // 站定了兩腳還太近：踩開
    const thr = spd > 0.3 ? 0.11 : narrow ? 0.06 : 0.32;
    const movingRight = vel.x * rv.x + vel.z * rv.z > 0;
    let best = null, bd = thr;
    for (const f of ['R', 'L']) {
      const w = W(f);
      const dd = Math.hypot(this.feet[f].x - w.x, this.feet[f].z - w.z) + ((f === 'R') === movingRight ? 0.03 : 0);
      if (dd > bd) { bd = dd; best = f; }
    }
    if (best && t - (this.lastStep ?? -9) > 0.04) {
      let w = W(best, wide, 0.45);
      // 步幅上限：落腳點不能離髖關節太遠，腿才不會被拉直
      const dur = clampN(0.09 + Math.hypot(this.feet[best].x - w.x, this.feet[best].z - w.z) * 0.12, 0.1, 0.22);
      const off = this.hipOff[best], ho = rotY(off.x, off.z, th);
      const hx = p.x + vel.x * dur + ho.x, hz = p.z + vel.z * dur + ho.z, lim = (this.L1 + this.L2) * 0.62;
      const ex = w.x - hx, ez = w.z - hz, el = Math.hypot(ex, ez);
      if (el > lim) w = { x: hx + ex / el * lim, z: hz + ez / el * lim };
      this.step(best, w.x, w.z, t, dur, spd > 0.3 ? 0.07 + 0.035 * spd : 0.05, th + (set.toe && an.stance ? set.toe[best] : toeOut(best, spd > 0.6 ? 0.4 : 1))); // 站定時腳尖微微朝外（膝蓋跟著往外彎）
      this.lastStep = t;
    }
  }
  // 跨步時後腳（左腳）貼地往後滑：離身體約 0.55 m、在跨步方向的正後方偏左，後腿才會伸直、膝蓋不會跪到地上
  dragBack(front, body, t0, dur, side = 1) {
    const F = this.feet.L, dx = front.x - body.x, dz = front.z - body.z, dl = Math.hypot(dx, dz) || 1;
    if (-dz * side < -0.25 * dl) return; // 往後退的跨步（後場）：不滑，不然兩腳會劈開
    const ux = dx / dl, uz = dz / dl, lx = -uz, lz = ux; // 跨步方向、往左
    const KN = !RO() && !globalThis.__knOld, bk = KN ? 0.48 : 0.55; // 後腳離身體近一點、落地前就到位：身體才不用沉到膝蓋下面
    const tx = body.x - ux * bk + lx * 0.12, tz = body.z - uz * bk + lz * 0.12;
    if (Math.hypot(F.x - tx, F.z - tz) < 0.12) return;
    this.step('L', tx, tz, t0 + dur * (KN ? 0.2 : 0.3), dur * (KN ? 0.8 : 1.1), 0.0, Math.atan2(ux, uz) + 0.9); // 不抬腳（拖地）、腳尖朝側邊
  }
  // 兩段式 IK：給髖關節和腳踝位置，算出大腿、小腿方向（膝蓋朝腳尖方向彎）
  racketDir(pose, o = {}) { // 測試用：這個姿勢的拍頭朝哪（身體座標：x 負＝右手邊、y 上、z 往網）
    const B = this.b, q = [B.spine, B.chest, B.rU, B.rF, B.rH].map(n => n.quaternion.clone()), P = { ...pose, ...o };
    B.spine.rotation.set(P.lean * 0.6, P.yaw * 0.4, P.tilt * 0.5); B.chest.rotation.set(P.lean * 0.4, P.yaw * 0.6, P.tilt * 0.5);
    const c = new THREE.Quaternion().multiply(B.spine.quaternion).multiply(B.chest.quaternion);
    this.aimChain(B.rU, B.rF, B.rH, REST_R_ARM, P.rU.clone(), P.rF.clone(), c, false, P.tw || 0); B.rH.rotation.set(0, P.wY || 0, P.wZ || 0);
    const v = RACKET_AXIS.clone().applyQuaternion(c.clone().multiply(B.rU.quaternion).multiply(B.rF.quaternion).multiply(B.rH.quaternion));
    [B.spine, B.chest, B.rU, B.rF, B.rH].forEach((n, i) => n.quaternion.copy(q[i])); return v;
  }
  // 某個姿勢的拍面中心、拍面朝向、肩膀（身體座標、公尺，從 root 算起）
  // 撲球、撐地、起身時裙子順著大腿蓋好，不要翻起來（只在魚躍時，結束 0.3 秒內放回原本的物理）
  skirtGuard(dv, dt, legs) {
    const on = dv && !O21; this.skK = clampN((this.skK || 0) + (on ? dt / 0.06 : -dt / 0.3), 0, 1); if (!this.skK && !this.skOn) return;
    const M = this.vrm.springBoneManager; if (!M) return;
    if (!this.skJ) this.skJ = [...M.joints].filter(j => /skirt/i.test(j.bone.name)).map(j => ({ j, s: /_L_/.test(j.bone.name) ? 'l' : 'r', back: /back/i.test(j.bone.name), g: j.settings.gravityDir.clone(), p: j.settings.gravityPower, d: j.settings.dragForce }));
    this.skOn = this.skK > 0; this.root.updateMatrixWorld(true); const v = new THREE.Vector3(), o = new THREE.Vector3(); this.skT ||= { l: this.vrm.humanoid.getRawBoneNode('leftUpperLeg'), r: this.vrm.humanoid.getRawBoneNode('rightUpperLeg') };
    for (const q of this.skJ) { const S = q.j.settings; if (!this.skOn) { if (q.p0) q.j.bone.position.copy(q.p0); S.gravityDir.copy(q.g); S.gravityPower = q.p; S.dragForce = q.d; continue; }
      const B = this.b, T = q.s === 'l' ? B.lT : B.rT, C = q.s === 'l' ? B.lS : B.rS; C.getWorldPosition(v); T.getWorldPosition(o); v.sub(o).normalize(); S.gravityDir.copy(v); S.gravityPower = q.p + (3 - q.p) * this.skK; S.dragForce = q.d + (0.5 - q.d) * this.skK; }
  }
  // 短裙：物理算完之後，裙骨直接貼回大腿（光靠重力拉不住）
  skirtHold() {
    if (!this.skOn || !this.skJ) return; const k = smooth(this.skK);
    for (const q of this.skJ) { if (/coat/i.test(q.j.bone.name) || !q.j._initialLocalRotation) continue; const G0 = q.j.bone.parent;
      if (!O26 && !/front/i.test(q.j.bone.name) && G0 && (G0 === this.skT?.l || G0 === this.skT?.r)) { const lq = G0.quaternion, li = lq.clone().invert(), D = li.clone().multiply(new THREE.Quaternion().slerp(lq, 0.45)), Dp = li.multiply(new THREE.Quaternion().slerp(lq, 0.45)); q.j.bone.quaternion.slerp(D.clone().multiply(q.j._initialLocalRotation), k); q.p0 ||= q.j.bone.position.clone(); q.j.bone.position.copy(q.p0).lerp(q.p0.clone().applyQuaternion(Dp), k); } // 大腿收到胸口時，後面的裙子只跟一半，蓋在屁股上，不要被大腿帶進身體裡
      else q.j.bone.quaternion.slerp(q.j._initialLocalRotation, k); q.j.bone.updateMatrix(); q.j.bone.updateMatrixWorld(true); }
  }
  // 魚躍：髖部照影片走，撐地的手、踩地的腳釘在地上（手腳的角度重新算），其他照影片的角度
  diveBody(dv, a, t, rootPos, th) {
    const PT = (x, y, z) => new THREE.Vector3(x, y, z); // 位置（V 會縮成長度 1）
    const D = a.dive, n = dv.n, K = D.K || (D.K = {}), hy = this.hipOff.R.y, L = this.L1 + this.L2, sc = L / 0.8, face = this.faceRot > 1 ? -1 : 1;
    if (!K.L0) { K.L0 = this.legsG || dv.legs; K.th0 = th; } // 起跳前的腿：前 0.09 秒接過來
    const w0 = smooth(clampN((t - D.t0) / 0.09, 0, 1)), w1 = 1 - smooth(clampN((n - 150) / 8, 0, 1)); // 最後接回站姿
    if (w0 < 1) for (const k in dv.legs) if (K.L0[k]) dv.legs[k] = K.L0[k].clone().lerp(dv.legs[k], w0).normalize();
    let upF = 0; if (!O28) { const u = smooth(clampN((n - 128) / 5, 0, 1)); dv.p += (keyAt(UP_LEAN, n)[1] - dv.p) * u; dv.h = Math.max(dv.h, 0.62 * u); upF = keyAt(UP_HIP, n)[1] * L; } else if (!O26) { const u = smooth(clampN((n - 131) / 8, 0, 1)) * (1 - smooth(clampN((n - 150) / 8, 0, 1))); dv.p += (Math.min(dv.p, 1.25) - dv.p) * u; dv.h = Math.max(dv.h + 0.07 * u, 0.62 * u); } // 腳踩到手旁邊時上半身就開始抬起來
    dv.p = dv.p * w0 * (0.35 + 0.65 * w1); const h = (dv.h * sc) * w0 + hy * 0.86 * (1 - w0), hs = h + (hy * 0.86 - h) * (1 - w1);
    const hx = D.from.x + D.dir.x * (D.len * dv.f + upF), hz = D.from.z + D.dir.z * (D.len * dv.f + upF), sp = Math.sin(dv.p) * hy;
    const R0 = PT(hx - Math.sin(th) * sp, hs - Math.cos(dv.p) * hy, hz - Math.cos(th) * sp); Object.assign(rootPos, { x: R0.x, y: R0.y, z: R0.z });
    const E = new THREE.Quaternion().setFromEuler(new THREE.Euler(face * dv.p, this.yaw, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(YAXIS, this.faceRot + (dv.tw || 0))), Ei = E.clone().invert();
    const toB = p => p.clone().sub(R0).applyQuaternion(Ei), toW = p => p.clone().applyQuaternion(E).add(R0);
    const F = this.faceFK({ lean: 0, tilt: 0, yaw: dv.cyw || 0, rU: dv.arms.rU, rF: dv.arms.rF, tw: 0, wY: 0, wZ: 0 }), sh = { r: F.sh, l: PT(-F.sh.x, F.sh.y, F.sh.z) };
    // 撐地點：髖部最後停的地方往前 0.3 公尺左右（影片：左手 36 公分、右手 41 公分）、左右各約一個肩寬
    const up0 = Math.atan2(D.dir.x, D.dir.z), wx = (f, l, y) => { const q = rotY(l, f, up0); return PT(D.from.x + D.dir.x * D.len * 1.04 + q.x, y, D.from.z + D.dir.z * D.len * 1.04 + q.z); };
    const arm = (s, T, w) => { if (w <= 0) return; const U = s + 'U', G = s + 'F', S = sh[s], [u, f] = ik2(S, toB(T), this.armU, this.armF, dv.arms[U]); dv.arms[U] = dv.arms[U].clone().lerp(u, w).normalize(); dv.arms[G] = dv.arms[G].clone().lerp(f, w).normalize(); };
    const RCH = this.armU + this.armF; arm('l', wx(0.16 + RCH * 0.4, 0.23, 0.05), ramp(n, 86, 91, O26 ? 144 : 139, O26 ? 149 : 146)); arm('r', wx(0.2 + RCH * 0.4, -0.21, 0.06), ramp(n, 90, 97, O26 ? 147 : 140, O26 ? 152 : 147));
    { // 拍子：手撐在地上時，拍子貼著地板往前放（不要插進地板）；手腕轉的角度慢慢逼近
      const w = ramp(n, 87, 92, 147, 153); dv.wrist = null;
      if (w > 0) { const q = rotY(0.25, 1, up0), want = PT(q.x, 0.06, q.z).normalize().applyQuaternion(Ei), g = K.w || (K.w = [0, 0, 0]), er = v => RACKET_AXIS.clone().applyQuaternion(handQ(dv.arms.rF, v[0], v[1], v[2])).dot(want), lim = [2.6, 1.3, 1.5]; let b = er(g);
        for (const st of K.w1 ? [0.2, 0.06] : [0.8, 0.4, 0.2, 0.1, 0.05]) for (let r = 0; r < (K.w1 ? 2 : 6); r++) for (let i = 0; i < 3; i++) for (const sg of [-1, 1]) { const v = g.slice(); v[i] = clampN(v[i] + sg * st, -lim[i], lim[i]); const e = er(v) - 0.004 * Math.abs(v[0]); if (e > b) { b = e; g[i] = v[i]; } }
        K.w1 = 1; dv.wrist = { w, tw: g[0], wY: g[1], wZ: g[2] }; }
    }
    // 腳：先算影片的位置，該踩地的釘住，其他不要插到地板下面
    const hip = { r: this.hipOff.R, l: this.hipOff.L }, end = (s, k) => { const o = hip[s].clone().addScaledVector(dv.legs[s + 'T'], this.L1); return k ? toW(o) : toW(o.addScaledVector(dv.legs[s + 'S'], this.L2)); };
    const leg = (s, T) => { const [u, f] = ik2(hip[s], toB(T), this.L1, this.L2, dv.legs[s + 'T']); dv.legs[s + 'T'] = u; dv.legs[s + 'S'] = f; };
    const an = this.ankleY, G = { r: [[70, 73, 83, 86], [143, 146, 170, 171]], l: [[70, 73, 84, 88], [148, 151, 170, 171]] }; if (dv.lr > 0) { G.r[0] = [70, 73, 80, 84]; G.l[0] = [77, 80, 89, 93]; } else if (dv.lr < 0) { G.r[0] = [74, 77, 89, 93]; G.l[0] = [70, 73, 80, 84]; } // 側撲：靠撲的那側的腳跨出去踩住，另一腳拖著
    for (const s of ['r', 'l']) {
      let P = end(s), hold = 0;
      const wu = O26 ? 0 : smooth(clampN((n - 121) / 9, 0, 1)); // 開始撐起來：腳改照落腳點
      if (wu > 0) {
        const lead = s === (dv.lr > 0 ? 'l' : 'r'), q = keyAt(O28 ? (lead ? UP_LEAD : UP_TRAIL) : lead ? UP_LEAD2 : UP_TRAIL2, n), sg = s === 'l' ? 1 : -1, hf = 0.18 + RCH * 0.4, T = wx(hf + q[1] * L, sg * q[2], an + q[3]);
        const hw = toW(hip[s].clone()), dy = hw.y - T.y, R = L * 0.955, mh = Math.sqrt(Math.max(0.0025, R * R - dy * dy)), dx = T.x - hw.x, dz = T.z - hw.z, dh = Math.hypot(dx, dz); if (dh > mh) { T.x = hw.x + dx * mh / dh; T.z = hw.z + dz * mh / dh; } // 腿不要打直
        P.lerp(T, wu); const kd = rotY(sg * (lead ? 0.35 : 0.12), 1, th), kp = PT(kd.x, lead ? 0.25 * (1 - smooth(clampN((n - 142) / 8, 0, 1))) : 0, kd.z).normalize().applyQuaternion(Ei), [u, f] = ik2(hip[s], toB(P), this.L1, this.L2, dv.legs[s + 'T'].clone().lerp(kp, wu)); dv.legs[s + 'T'] = u; dv.legs[s + 'S'] = f; // 膝蓋朝前面彎
        const kn = end(s, 1); if (kn.y < 0.06) { const S = hip[s], kb = toB(PT(kn.x, 0.06, kn.z)); dv.legs[s + 'T'] = kb.sub(S).normalize(); dv.legs[s + 'S'] = toB(P).sub(S.clone().addScaledVector(dv.legs[s + 'T'], this.L1)).normalize(); }
        continue;
      }
      G[s].forEach((g, i) => { const w = ramp(n, ...g), key = s + i; if (w <= 0) return; if (!K[key] || (w < 0.98 && n < g[1])) K[key] = P.clone(); const T = K[key].clone(); T.y = i === 0 && (dv.lr ? (s === 'l') !== dv.lr > 0 : s === 'l') ? an + 0.06 : an; P = P.clone().lerp(T, w); hold = w; });
      const flo = n > 90 && n < 136 ? 0.07 : an; if (P.y < flo) { P.y = flo; hold = 1; } if (hold > 0) leg(s, P);
      const kn = end(s, 1); if (kn.y < 0.06) { const T = P.clone(), S = hip[s], kb = toB(PT(kn.x, 0.06, kn.z)); dv.legs[s + 'T'] = kb.sub(S).normalize(); dv.legs[s + 'S'] = toB(T).sub(S.clone().addScaledVector(dv.legs[s + 'T'], this.L1)).normalize(); }
    }
    const lie = ramp(n, 90, 97, 120, 128), flat = (a0, a1) => smooth(clampN((n - a0) / (a1 - a0), 0, 1)), st = 1 - smooth(clampN((n - 80) / 6, 0, 1)), pf = s => { const m = 0.5 + 0.8 * lie, u = s === 'r' ? Math.max(st, flat(139, 146)) : flat(146, 152); return m + (-dv.p - m) * u; };
    dv.pitch = { R: pf('r') * w0, L: pf('l') * w0 };
    if (!O26 && n > 121) { const wu = smooth(clampN((n - 121) / 9, 0, 1)), ln = (a0, a1) => smooth(clampN((n - a0) / (a1 - a0), 0, 1)), tr = 0.95 * (1 - ln(147, 156)), ld = 0.95 * (1 - ln(134, 142)) + 0.35 * ramp(n, 151, 154, 155, 158), Q = dv.lr > 0 ? { L: ld, R: tr } : { R: ld, L: tr }; for (const f of ['R', 'L']) dv.pitch[f] += (Q[f] - dv.p - dv.pitch[f]) * wu; } // 腳尖踩地、腳跟離地 → 踩平
  }
  faceFK(P) {
    const B = this.b, s0 = this.v0 ? -1 : 1, S = this.scale, L = n => new THREE.Vector3(n.position.x * s0, n.position.y, n.position.z * s0);
    const qS = new THREE.Quaternion().setFromEuler(new THREE.Euler(P.lean * 0.6, P.yaw * 0.4, P.tilt * 0.5)), qC = qS.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(P.lean * 0.4, P.yaw * 0.6, P.tilt * 0.5)));
    const p = L(B.hips).add(L(B.spine)), o = L(B.chest).applyQuaternion(qS), up = new THREE.Vector3(); // hips 不轉
    for (const n of [B.upperChest, B.rSh]) if (n) up.add(L(n));
    up.add(P.shr && B.rSh ? L(B.rU).applyAxisAngle(ZAXIS, -P.shr) : L(B.rU)); // shr：肩膀往上提
    const sh = p.add(o).add(up.applyQuaternion(qC)).multiplyScalar(S);
    return { sh, ...this.armFK(P, sh) };
  }
  armFK(P, sh) {
    const wF = new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, P.rF); wF.premultiply(new THREE.Quaternion().setFromAxisAngle(P.rF, P.tw || 0));
    const wH = wF.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, P.wY || 0, P.wZ || 0)));
    const hand = sh.clone().addScaledVector(P.rU, this.armU).addScaledVector(P.rF, this.armF), h = this.holder.position;
    const c = h.clone().multiplyScalar(this.scale).addScaledVector(RACKET_AXIS, FACE_Y).applyQuaternion(wH).add(hand);
    return { c, n: FACE_N.clone().applyQuaternion(wH), hand };
  }
  // 手臂要改多少，拍面中心才會到 tgt、拍面朝 out（身體座標）。x＝[上臂轉 3, 前臂轉 3, 前臂內外旋, 手腕 2]
  solveArm(P, sh, tgt, out, x0, bent, quick, sg0) { // 卡住（還差 2 公分以上）就換起點、換另一面、最後不管拍面朝向，取最準的
    if (quick && x0) { const r = this.solveArm1(P, sh, tgt, out, x0, sg0, 0.1, bent, true); if (this.armFK(armDelta(P, r, 1), sh).c.distanceTo(tgt) < 0.08) return r; } // 還沒打到：從上一格的答案接著修 2 次就夠（省手機的計算量）
    const s = sg0; let best = null; // 正手一定用手心那面、反手一定用手背那面
    for (const [x, sg, kn] of [[x0, s, 0.1], [null, s, 0.1], [null, s, 0.02], [[0, 0, 0, 0, 0, 0, 0.9, 0, 0], s, 0.02], [[0, 0, 0, 0, 0, 0, -0.9, 0, 0], s, 0.02]]) {
      if (best && !x && kn === 0.1 && !x0) continue;
      const r = this.solveArm1(P, sh, tgt, out, x, sg, kn, bent), e = this.armFK(armDelta(P, r, 1), sh).c.distanceTo(tgt);
      if (!best || e < best.e - 0.005) best = { x: r, e }; if (best.e < (quick ? 0.05 : 0.02)) break;
    }
    return best.x;
  }
  solveArm1(P, sh, tgt, out, x0, sN, kn0, bent, quick) {
    const W = [1, 1, 1, 1.2, 1.2, 1.2, 3, 1, 1], x = x0 ? x0.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0]; // sN：拍子兩面都能打，用哪一面
    const f = v => { const Q = armDelta(P, v, 1), r = this.armFK(Q, sh), ke = bent && !P.near ? 0 : ke0, e = [r.c.x - tgt.x, r.c.y - tgt.y, r.c.z - tgt.z], k = kn; e.push(k * (r.n.x * sN - out.x), k * (r.n.y * sN - out.y), k * (r.n.z * sN - out.z), ...(P.near ? [ke * P.near * (Q.rU.x - P.rU.x), ke * P.near * (Q.rU.y - P.rU.y), ke * P.near * (Q.rU.z - P.rU.z), ke * P.near * (Q.rF.x - P.rF.x), ke * P.near * (Q.rF.y - P.rF.y), ke * P.near * (Q.rF.z - P.rF.z)] : [ke * (Q.rF.x - Q.rU.x), ke * (Q.rF.y - Q.rU.y), ke * (Q.rF.z - Q.rU.z)]), kw * v[7], kw * v[8]); return e; }; // 後五項：手肘打直、手腕保持原本決定好的樣子
    let ke0 = 0.25, kn = 0.1, kw = 0.12; // 拍面朝向的份量：先一起算，最後幾次只管位置
    for (let it = quick ? 5 : 0; it < (quick ? 7 : 12); it++) {
      kn = it < 6 ? kn0 : kn0 / 4; ke0 = it < 6 ? 0.25 : 0.06; kw = it < 6 ? 0.12 : 0.05; const lam = it < 6 ? 1 : 0.12, e = f(x), J = x.map((_, i) => { const y = x.slice(); y[i] += 1e-3; const g = f(y); return g.map((v, k) => (v - e[k]) / 1e-3); });
      // 阻尼最小平方：位置優先，拍面朝向、少改姿勢其次
      const n = 9, A = [], b = []; for (let i = 0; i < n; i++) { A.push([]); for (let j = 0; j < n; j++) { let v = 0; for (let k = 0; k < e.length; k++) v += J[i][k] * J[j][k]; A[i].push(v); } A[i][i] += 0.0012 * lam / W[i]; b.push(-J[i].reduce((q, v, k) => q + v * e[k], 0) - 0.0002 * lam / W[i] * x[i]); }
      for (let i = 0; i < n; i++) { const pv = A[i][i]; for (let r = i + 1; r < n; r++) { const m = A[r][i] / pv; if (m) { for (let c = i; c < n; c++) A[r][c] -= m * A[i][c]; b[r] -= m * b[i]; } } }
      const dx = Array(n).fill(0); for (let i = n - 1; i >= 0; i--) { let v = b[i]; for (let c = i + 1; c < n; c++) v -= A[i][c] * dx[c]; dx[i] = v / A[i][i]; }
      const m = Math.max(...dx.map(Math.abs)), k = m > 0.5 ? 0.5 / m : 1; for (let i = 0; i < n; i++) x[i] += dx[i] * k;
      x[6] = clampN(x[6], -2.2, 2.2); x[7] = clampN(x[7] + (P.wY || 0), WR_LIM[0], WR_LIM[1]) - (P.wY || 0); x[8] = clampN(x[8] + (P.wZ || 0), WR_LIM[2], WR_LIM[3]) - (P.wZ || 0);
    }
    return x;
  }
  legIK(f, rootPos, th, foot, toe) {
    const off = this.hipOff[f], ho = rotY(off.x, off.z, th + (this.pelv || 0));
    const H = new THREE.Vector3(rootPos.x + ho.x, rootPos.y + off.y, rootPos.z + ho.z);
    const D = new THREE.Vector3(foot.x, foot.y, foot.z).sub(H);
    let d = D.length();
    const maxd = (this.L1 + this.L2) * 0.999;
    if (d > maxd) { D.multiplyScalar(maxd / d); d = maxd; }
    const dir = D.clone().divideScalar(d || 1);
    const bend = new THREE.Vector3(Math.sin(toe), 0, Math.cos(toe));
    bend.addScaledVector(dir, -bend.dot(dir));
    if (bend.lengthSq() < 1e-4) bend.set(Math.sin(th), 0, Math.cos(th));
    bend.normalize();
    const cosA = clampN((this.L1 * this.L1 + d * d - this.L2 * this.L2) / (2 * this.L1 * (d || 1)), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    const K = H.clone().addScaledVector(dir, this.L1 * cosA).addScaledVector(bend, this.L1 * sinA);
    const thigh = K.clone().sub(H).normalize(), shin = H.clone().add(D).sub(K).normalize();
    const toModel = v => { const r = rotY(v.x, v.z, -th); return new THREE.Vector3(r.x, v.y, r.z).normalize(); };
    return [toModel(thigh), toModel(shin), toModel(bend)];
  }

  // a：球員狀態（a.anim 由遊戲每格算好）；t：遊戲時間
  // 舊版 VRM：骨頭旋轉在「新版方向」和「舊版方向」之間換算（x、z 分量反號，換兩次＝還原）
  flipV0() { if (this.v0) for (const n of this.allBones) { n.quaternion.x = -n.quaternion.x; n.quaternion.z = -n.quaternion.z; } }
  update(a, t, dt, jumpY) {
    this.flipV0(); // 換回新版方向來算這一格
    const an = a.anim || {};
    const speed = an.speed || 0;
    let base = an.relax > 0 ? mixPose(READY, RELAX, an.relax) : READY;
    if (an.stance) base = STANCES[an.stance];
    else if (an.alert > 0) base = mixPose(base, an.dbl && !O27 ? DBL[an.mode] || DBL.base : an.mode === 'def' ? DEFENSE : an.mode === 'net' ? NETUP : ALERT, an.alert);
    if (!RO() && !an.stance) base = { ...base, drop: base.drop + (0.08 + (an.mode === 'def' ? 0.11 : 0.05) * (an.alert || 0)) * (1 - 0.8 * Math.min(1, speed / 1.8)) }; /* 跑起來就抬回來，不要蹲著跑 */ /* 腳張越開蹲越低：膝蓋才會彎（不是劈腿） */ // 重心再低一點；預期殺球蹲更低
    const antic = an.antic || 0, aKind = an.planKind;
    { const w0 = t - a.swingT < 0.9 && t - a.swingT > -0.3 ? wideOf(a, t, a.swingKind, a.swingT) : a.plan ? wideOf(a, t, aKind, a.plan.t) : 0; const rc = a.fw && a.fw.recover && t > a.swingT ? 1 - smooth(clampN((t - a.swingT - 0.18) / 0.22, 0, 1)) : 1; /* 開始回位：身體跟著腳轉回來 */ this.wd = clampN((this.wd || 0) + clampN(w0 * rc - (this.wd || 0), -dt / 0.2, dt / 0.15), 0, 1); WD = this.wd; }
    let kp = KINDS[aKind] && KINDS[aKind].prep; if (V17() && aKind === 'bover' && an.tPlan != null) kp = mixPose(BCARRY, kp, smooth(clampN((0.42 - an.tPlan) / 0.2, 0, 1))); // 反手後場：跑的時候手肘彎著、拍頭朝上，快打到才抬肘沉拍
    let from = antic > 0 && kp ? mixPose(base, kp, antic) : base;
    if (!RO() && !globalThis.__noFlow && antic > 0 && LUNGE_KINDS.has(aKind) && a.fw) { // 身體前傾、蹲低跟著跨出去的那隻腳一起做，不要腳還在後面重心就先往前
      const lm = a.fw.moves.find(m => m.lunge), g = lm ? smooth(clampN((t - lm.t0 + 0.06) / (lm.dur * 0.8), 0, 1)) : 1;
      if (g < 1) from = { ...from, lean: base.lean + (from.lean - base.lean) * g, drop: base.drop + (from.drop - base.drop) * g };
    }
    if (!RO() && antic > 0.9 && KINDS[aKind] && KINDS[aKind].drop && an.tPlan != null && an.tPlan < 0.36) { from = mixPose(from, KINDS[aKind].drop, 0.85 * smooth(clampN((0.36 - an.tPlan) / 0.26, 0, 1))); from = mixPose(from, KINDS[aKind].hit, 0.3 * smooth(clampN((0.1 - an.tPlan) / 0.12, 0, 1))); } // 拍子慢慢沉下去、快到時手肘先帶上來 // 頭頂球快到了：手肘先抬、拍子沉到背後，等著揮
    const from0 = from;
    let pose = from0;
    const d = t - a.swingT, kind = a.swingKind || 'over';
    const lg = (!!a.lunge || kind === 'net' || kind === 'bnet') && LUNGE_KINDS.has(kind);
    // 發力順序：腿和身體先轉（早 0.06 秒），手臂跟著，手腕最後（晚 0.03 秒）
    if (this.swT === undefined || Math.abs(a.swingT - this.swT) > 0.12 || (a.swRe !== this.swRe && d < 0)) this.sw0 = d > -0.3 && d < 0 && this.lastPose ? { d, pose: this.lastPose } : null; // 新的一拍、剩不到 0.3 秒就擊球（玩家滑的那一刻）：從當下的姿勢接
    this.swT = a.swingT; this.swRe = a.swRe;
    const s0 = this.sw0, real = s0 || trackOf(kind), body = real ? d : d + 0.06; // 真人動作本來就有「腿、身體、手」的先後，不用再錯開
    const spArm = swingPose(kind, d, from, lg, s0), spBody = swingPose(kind, body, from, lg, s0), spWrist = swingPose(kind, real || !RO() ? d : d - 0.03, from, lg, s0);
    const sp = spArm || spBody;
    if (sp) {
      const A = spArm || sp, Bd = spBody || sp, W = spWrist || sp;
      pose = { ...Bd, rU: A.rU, rF: A.rF, lU: A.lU, lF: A.lF, wZ: W.wZ, tw: W.tw, wY: W.wY };
    }
    else if (a.touching) pose = mixPose(from, (KINDS[a.prepKind] || OVER).prep, Math.max(antic, 0.35 + 0.6 * clampN(a.charge || 0, 0, 1))); // 按住蹲低：手先引拍
    if (a.charge > 0 && !sp && !AOLD() && !WOLD()) pose = jumpArms(pose, -0.32, 0.85 * Math.min(1, a.charge), this.yaw, OVER.hit); // 準備跳殺：手肘先往後拉，起跳後就不用趕
    if (a.charge > 0) pose = { ...pose, drop: pose.drop + (JOLD() ? 0.25 : 0.13) * a.charge, lean: pose.lean + 0.15 * a.charge };
    if (!sp && speed > 0.4) { // 移動中：重心壓低、上身往要去的方向傾
      const k = Math.min(1, speed / 3.5);
      pose = { ...pose, drop: pose.drop + (O30 ? 0.12 : 0.03) * k, lean: pose.lean + 0.34 * clampN((an.fwdV || 0) / 3.5, 0, 1) + 0.06 * k, tilt: pose.tilt - 0.14 * clampN((an.latV || 0) / 3.5, -1, 1) }; // 跑起來：重心壓低、往前衝時上身前傾；往後退上身保持直
    }
    if (an.footSet === 'rest' && !sp) pose = { ...pose, drop: 0.03, lean: 0.06, tilt: 0 }; // 休息：站直，不是準備接球的低姿勢
    if (!FO() && !sp && !an.stance && an.footSet !== 'rest') pose = { ...pose, lean: pose.lean + (SQ ? 0.34 : 0.24) * (1 - antic) * (1 - 0.8 * (an.relax || 0)) * clampN(1 - speed / 2.2, 0, 1) }; // 影片：準備、蹬出去之前上身前傾約 30°
    { // 逐格骨架：引拍（跑過去的時候就開始播）、擊球、收拍
      const k0 = sp ? kind : !a.letGo && antic > 0 && an.tPlan != null && an.tPlan > -0.3 ? aKind : null, hit0 = sp && d >= 0, k = HIK.has(k0) || a.swingKind === 'dive' ? null : trkName(k0, hit0 ? a.lastKey : a.swKey, hit0), on = !!k && (sp ? d > -0.55 && d < (WD > 0.3 && WMAP[k] ? 0.5 : TEND[k]) : an.tPlan < 0.6), late = sp && (s0 || (hit0 && k && k !== trkName(k0, null, false))), LF = !k || !NOLEFT.has(k);
      if (late && d < 0) { /* 玩家滑了：從當下的姿勢接到擊球（swingPose 已經在做） */ if (on) { this.tkw = 1; this.tk = { k, d: 0 };
        if (!O27 && !SIX.has(k)) { const q = trkAt(k, d, this.yaw), w = lateW(d, s0), W = dirMix(pose.rF, q.rF, w); pose = { ...pose, tw: rollTo(pose, W), rU: dirMix(pose.rU, q.rU, w), rF: W, ...(LF ? { lU: dirMix(pose.lU, q.lU, w), lF: dirMix(pose.lF, q.lF, w) } : {}) }; } } }
      else {
        if (on) { this.tk = { k, d: sp ? d : -Math.max(THOLD[k], an.tPlan) }; this.tkw = sp && d >= 0 ? 1 : Math.min(1, (this.tkw || 0) + dt / 0.2); } else this.tkw = sp && d >= 0 && (HIK.has(kind) || !trkName(kind, a.lastKey, true)) ? 0 : Math.max(0, (this.tkw || 0) - dt / 0.3);
        if (this.tkw > 0 && this.tk) {
          const cy = !sp || (d < 0 && a.plan) ? a.plan && a.plan.y : a.contactP && a.contactP.y, lt = lowLean(cy); this.tkl = (this.tkl || 0) + (lt - (this.tkl || 0)) * Math.min(1, dt * (sp ? 25 : 9));
          const w = smooth(this.tkw), q = trkAt(this.tk.k, this.tk.d, this.yaw), y0 = pose.ny > 0 ? pose.yaw + (clampN(pose.yaw - this.yaw, -1, 1) - pose.yaw) * Math.min(1, pose.ny) : pose.yaw, b = w * (late ? smooth(clampN(d / 0.12, 0, 1)) : 1), m = (x, y, v) => x + (y - x) * v;
          const W = dirMix(pose.rF, q.rF, w), tq = new THREE.Quaternion().setFromUnitVectors(pose.rF, W).multiply(foreQ(pose)).multiply(new THREE.Quaternion().setFromUnitVectors(REST_R_ARM, W).invert()), tw = wrapA(2 * Math.atan2(tq.x * W.x + tq.y * W.y + tq.z * W.z, tq.w));
          pose = { ...pose, ny: 0, tw, yaw: m(y0, clampN(q.ys - this.yaw, -1.3, 1.3), b), lean: m(pose.lean, q.lean + this.tkl, b), tilt: m(pose.tilt, q.tilt, b), rU: dirMix(pose.rU, q.rU, w), rF: dirMix(pose.rF, q.rF, w), ...(NOLEFT.has(this.tk.k) ? {} : { lU: dirMix(pose.lU, q.lU, b), lF: dirMix(pose.lF, q.lF, b) }) };
        }
      }
    }
    if (!O28) { // 擊球那一刻才知道是推、勾還是搓，換成另一條骨架：左手從剛剛的方向用 0.14 秒接過去（以前一格跳 20～40 公分）
      if (sp && d >= 0 && !HIK.has(kind)) { if (this.lhT !== a.swingT) { this.lhT = a.swingT; const Q = d < 0.05 && this.lastPose; this.lh0 = Q && Q.lU ? { U: Q.lU, F: Q.lF } : null; } const u = smooth(clampN(d / 0.14, 0, 1)); if (this.lh0 && u < 1) pose = { ...pose, lU: dirArc(this.lh0.U, pose.lU, u), lF: dirArc(this.lh0.F, pose.lF, u) }; }
    }
    { const w = !O24 && !(sp && d < 0.35) && a.walk && t >= a.walk.t0 && t < a.walk.end && this.feet && !this.stage ? a.walk : null; this.wkS = null; if (w) { this.wkS = this.walkState(w, t); pose = this.walkPose(w, t, this.wkS, pose); }
      if (!w && this.wkOn) { this.wkX = sp || !this.lastPose ? null : { t, p: this.lastPose }; const R = this.rootL; this.wOff = null; if (R) this.wCut = null; } this.wkOn = !!w; // 走到一半球就來了：姿勢用 0.25 秒接過去
      if (this.wkX && !w) { const u = smooth(clampN((t - this.wkX.t) / 0.25, 0, 1)), Q = this.wkX.p, N = pose; if (u >= 1 || sp) this.wkX = null; else { pose = { ...mixPose(Q, N, u), tw: (Q.tw || 0) + wrapPI((N.tw || 0) - (Q.tw || 0)) * u, ny: N.ny }; for (const k of ['rU', 'rF', 'lU', 'lF']) pose[k] = dirArc(Q[k], N[k], u); } } }
    { // 得分、失分、休息時的反應（CMU 動作捕捉，逐格）：只疊上半身，腳照樣走回去；快走到發球位置、或還在揮拍就收掉
      const r = !O29 && !this.stage ? a.react : null, T = r && REACT[r.k]; let w = 0;
      if (T && t >= r.t0) {
        const x = (t - r.t0) * 1000, E = T[T.length - 1][0], per = 2 * E, m = r.hold && x > E && r.next ? null : r.loop ? (x % per > E ? per - (x % per) : x % per) : Math.min(x, E);
        if (m === null) { a.react = { ...r.next, t0: t, from: 1 }; this.rP = this.rR; w = this.rw || 0; } else {
          const i = Math.min(T.length - 2, Math.floor(m / T[1][0])), u = clampN((m - T[i][0]) / (T[i + 1][0] - T[i][0]), 0, 1), v = T[i].map((q, k) => q + (T[i + 1][k] - q) * u), R = bodyOf(v.slice(1), 3);
          const end = r.loop || r.hold ? 1 : 1 - smooth(clampN((x - E + 150) / 350, 0, 1)), wk = a.walk && !r.loop && !r.hold ? 1 - smooth(clampN((t - (a.walk.t1 - 0.75)) / 0.35, 0, 1)) : 1;
          w = (r.from ? 1 : smooth(clampN(x / 220, 0, 1))) * end * wk * (r.off ? 1 - smooth(clampN((t - r.off) / 0.3, 0, 1)) : 1) * (sp && d < 0.45 ? 0 : 1); this.rw = (this.rw || 0) + clampN(w - (this.rw || 0), -dt / 0.22, dt / 0.16); w = this.rw;
          const nx = r.from && this.rP ? smooth(clampN(x / 350, 0, 1)) : 1; if (nx < 1) for (const k of ['rU', 'rF', 'lU', 'lF']) R[k] = dirArc(this.rP[k], R[k], nx); else this.rP = null;
          this.rR = R; this.rh = v[17]; this.rd = v[16];
        }
      } else if (this.rw > 0) { w = this.rw = Math.max(0, this.rw - dt / 0.25); }
      if (w > 0 && this.rR) { const R = this.rR, W = dirArc(pose.rF, R.rF, w), tw = (pose.tw || 0) * (1 - w), y = pose.ny > 0 ? 0 : pose.yaw;
        pose = { ...pose, ny: (pose.ny || 0) * (1 - w), tw, yaw: y + (y * 0.4 + R.yaw - y) * w, lean: pose.lean + (R.lean - pose.lean) * w, tilt: pose.tilt + (R.tilt - pose.tilt) * w, drop: pose.drop + (this.wkS ? 0 : (0.02 + this.rd / 1000 * 0.85 - pose.drop) * w), rU: dirArc(pose.rU, R.rU, w), rF: W, lU: dirArc(pose.lU, R.lU, w), lF: dirArc(pose.lF, R.lF, w) };
        const p = clampN(this.rh * DEG1, -0.6, 0.75), dd = 1.6, fx = Math.sin(this.yaw + this.faceRot), fz = Math.cos(this.yaw + this.faceRot), L = an.look || { x: a.pos.x + fx, y: 1.4, z: a.pos.z + fz }; an.look = { x: L.x + (a.pos.x + fx * dd - L.x) * w, y: L.y + (1.45 - Math.tan(p) * dd - L.y) * w, z: L.z + (a.pos.z + fz * dd - L.z) * w }; }
    }
    this.lastPose = pose;
    const rise = a.jumpRise || 0.275, tj = t - (a.jumpT ?? -9), hang = a.jumpHang || 0, J0 = !JOLD() && a.jumpH > 0.3 && (kind === 'over' || kind === 'rth') && tj > -rise - 0.45 && tj < 0.75 + hang;
    this.jw = clampN((this.jw || 0) + (J0 && tj < 0.45 + hang ? dt / (tj < 0 ? Math.min(0.14, Math.max(dt, -tj * 0.7)) : 0.05) : -dt / 0.25), 0, 1); // 接進去、接出來
    const J = J0 || (this.jw > 0 && this.jLast) ? jumpPose(jTime(tj, rise, hang)) : null, jw = J ? this.jw : 0; this.jLast = !!J;
    const jBody = (P, j, w) => ({ ...P, lean: P.lean + (j.lean - P.lean) * w, tilt: P.tilt + (Math.min(j.tilt, kind === 'rth' && tj < 0.2 ? P.tilt : 9) - P.tilt) * w, yaw: P.yaw + (clampN(j.ys - this.yaw, -1.2, 1.2) - P.yaw) * w, drop: (P.drop + j.crouch * w) * (1 - j.fly * w) + 0.02 * j.fly * w });
    if (!WOLD()) { const dv = !O19 && a.swingKind === 'dive' && a.dive && t - a.dive.t0 < 0.3, q = ((an.bodyYaw || 0) - this.yaw) * Math.min(1, dt * (dv ? 26 : 9)), m = O25 || dv ? 99 : (WD > 0.05 && d > 0.2 && !(a.fw && a.fw.recover) ? 5 : t - (this.wdT ?? -9) < 0.5 ? 9 : 13) * dt; if (WD > 0.05) this.wdT = t; this.yaw += clampN(q, -m, m); } /* 轉身最快每秒約 740 度，不會一瞬間轉過去 */ // 先更新身體朝向，再算肩膀和手（以前晚一格，擊球那刻會跳 5 度）
    if (this.wkS) this.yaw = this.wkS.yaw;
    if (!O22 && a.swingKind === 'dive' && a.dive && a.dive.lr && t >= a.dive.t0 - 0.01 && t - a.dive.t0 < DIVE_LEN) { // 側撲：頭先朝撲的方向倒，身體再跟著轉（tw＝身體和倒的方向差多少）
      const D = a.dive, q = diveSide(t - D.t0, D.tc, D.lr > 0); if (D.y0 == null) D.y0 = this.yaw; const dy = D.yaw - D.y0; if (q.n < 101) { this.yaw = D.y0 + dy * q.hd; D.tw = dy * (q.g - q.hd); D.cy = dy * q.cy; } else D.tw = D.cy = 0;
    }
    const nyaw = P => { if (P.ny > 0) P.yaw = P.yaw + (clampN(P.yaw - this.yaw, -1, 1) - P.yaw) * Math.min(1, P.ny); return P; };
    const nK = sp && s0 && !WOLD() && d < OTURN && KINDS[kind] && ((KINDS[kind].hit.ny && !NETK.has(kind)) || TURNK.has(kind)) ? KINDS[kind] : null; if (nK && (!this.nT || this.nT.t !== a.swingT)) this.nT = { t: a.swingT, d0: Math.min(d, -0.02), ys: this.chY ?? 0 }; // 肩膀從滑的那一刻一路轉過擊球點（不要最後一格才轉）
    const nTurn = (P, x) => { const T = this.nT, e = nK.hit.yaw + (nK.follow.yaw - nK.hit.yaw) * (1 - (1 - OTURN / 0.28) ** 2) + (nK.hit.ny ? 0 : this.yaw); P.yaw = clampN(T.ys + (e - T.ys) * smooth(clampN((x - T.d0) / (OTURN - T.d0), 0, 1)) - this.yaw, -1.15, 1.15); return P; };
    if (nK) pose = nTurn({ ...pose }, d); else if (pose.ny > 0) pose = nyaw({ ...pose }); // 肩膀轉多少是相對球網算的：扣掉身體已經轉的
    if (O27 && V14813() && sp && d >= 0 && a.lastKey === 'push' && (kind === 'net' || kind === 'under')) { // 推球打完：肩膀轉回來一點、上身直起來，左手垂在旁邊（不是放網那樣一直往前探）
      const w = smooth(clampN(d / 0.18, 0, 1)) * (1 - smooth(clampN((d - 0.35) / 0.3, 0, 1))); pose = { ...pose, yaw: pose.yaw + (0.35 - pose.yaw) * w, lean: pose.lean + (0.2 - pose.lean) * w, tilt: pose.tilt + (0.1 - pose.tilt) * w, lU: dirMix(pose.lU, V(0.9, -0.42, 0.05).normalize(), w), lF: dirMix(pose.lF, V(0.88, -0.45, 0.12).normalize(), w) };
    }
    if (O27 && V14814() && sp && d >= 0 && a.lastKey === 'push' && (kind === 'bnet' || kind === 'bunder')) { // 反手推球打完：身體跟著往前壓、肩膀轉過去，左手張在旁邊平衡
      const w = smooth(clampN(d / 0.18, 0, 1)) * (1 - smooth(clampN((d - 0.3) / 0.35, 0, 1))), ys = clampN(0.7 - this.yaw, -0.6, 0.9); pose = { ...pose, yaw: pose.yaw + (ys - pose.yaw) * w * 0.7, lean: pose.lean + (0.4 - pose.lean) * w, lU: dirMix(pose.lU, V(0.78, -0.6, -0.2).normalize(), w), lF: dirMix(pose.lF, V(0.82, -0.5, 0.2).normalize(), w) };
    }
    if (J) pose = jBody(pose, J, jw);
    if (J && !AOLD()) pose = jumpArms(pose, armTime(tj, rise, hang), WOLD() || tj > 0 ? jw : Math.max(jw, smooth(clampN((tj + rise) / Math.max(0.02, rise - WHIP), 0, 1))), this.yaw, (KINDS[kind] || OVER).hit);
    // 站著打的高遠、殺球：身體照影片的軌（準備階段也算）
    const oSw = sp && (kind === 'over' || kind === 'rth') && d < 0.5, oPre = !sp && !a.letGo && antic > 0 && (aKind === 'over' || aKind === 'rth') && an.tPlan != null, oOn = !OOLD() && !J0 && jw < 0.01 && (oSw || oPre), od = oSw ? d : oPre ? -Math.max(0.12, an.tPlan) : 0.5;
    this.ow = clampN((this.ow || 0) + (oOn ? dt / (oSw && d < 0 ? Math.min(0.2, Math.max(dt, -d * 0.7)) : 0.25) : -dt / 0.2), 0, 1); if (oSw && d >= 0 && d < 0.3 && oOn) this.ow = 1;
    const okey = oSw ? (d >= 0 ? a.lastKey : a.swKey) : a.swKey; if (WOLD() || !(oSw && d >= 0)) this.osm = clampN((this.osm ?? 0) + (SMASH_KEYS.has(okey) ? 1 : -1) * dt / 0.08, 0, 1); if (!(oSw && d >= 0)) this.odr = clampN((this.odr ?? 0) + (V14815() && DROPS.has(okey) ? 1 : -1) * dt / 0.08, 0, 1);
    const O = !J && this.ow > 0 ? overBody(oOn ? od : 0.5, oOn || !this.oLast ? this.osm : this.oLast, this.odr) : null, ow = O ? smooth(this.ow) : 0; if (O && oOn) this.oLast = this.osm;
    if (O && !WOLD()) { if (oSw && s0 && d < OTURN) { if (!this.oT || this.oT.t !== a.swingT) this.oT = { t: a.swingT, d0: Math.min(d, -0.02), ys: this.chY ?? O.ys, yh: this.oYh ?? O.yh }; oTurn(O, this.oT, d, this.osm, this.odr); } this.oYh = O.yh; } else this.oYh = null; // 上半身從滑的那一刻一路轉過擊球點，中間不停
    if (O && V14813()) rthBody(O, oOn ? (oSw ? kind : aKind) : this.oK, oOn ? od : 0.5); if (O && oOn) this.oK = oSw ? kind : aKind;
    if (O) pose = jBody(pose, O, ow);
    if (O && !O27 && oOn && !(a.charge > 0)) { // 頭頂球的兩隻手逐格照骨架（打到之後，拿拍手交給收拍那段）
      const q = hiArm(od, this.osm, this.odr, (oSw ? kind : aKind) === 'rth', this.yaw), w = oSw && s0 && d < 0 ? lateW(d, s0) : ow * (oSw ? 1 - smooth(clampN((d - 0.38) / 0.12, 0, 1)) : 1);
      pose = { ...pose, lU: dirMix(pose.lU, q.lU, w), lF: dirMix(pose.lF, q.lF, w) }; if (!(oSw && d >= 0)) { const W = dirMix(pose.rF, q.rF, w); pose.tw = rollTo(pose, W); pose.rU = dirMix(pose.rU, q.rU, w); pose.rF = W; }
    }
    this.chY = this.yaw + pose.yaw;
    { // 轉身跑到後場撈低球（How視頻 eiiYpbCJ3Nc 骨架，作者同意）：踩到時上身前傾約 25°、接著彎到 45～55°；肩膀跟骨盆同一個方向（差不到 10°）
      const f = a.rl, m = f && f.moves[f.moves.length - 1], g = m ? t - Math.min(m.t0 + m.dur, Math.abs(t - a.swingT) < 0.6 ? a.swingT + 0.03 : 1e9) : 0, low = m ? clampN((1.35 - (a.contactP && Math.abs(t - a.swingT) < 0.6 ? a.contactP.y : a.plan ? a.plan.y : 1)) / 0.7, 0, 1) : 0;
      this.rlW = clampN((this.rlW || 0) + (m && g > -0.35 ? 7 : -5) * dt, 0, 1); if (m) this.rlL = 0.42 + 0.38 * low * smooth(clampN((g + 0.05) / 0.25, 0, 1));
      if (this.rlW > 0) { const w = smooth(this.rlW); pose = { ...pose, lean: pose.lean + Math.max(0, (this.rlL || 0) - pose.lean) * w * (0.4 + 0.6 * low), yaw: pose.yaw * (1 - 0.8 * w) }; }
    }
    if (sp && LUNGE_KINDS.has(kind) && !a.lunge && !(WD > 0.3)) pose = { ...pose, drop: Math.min(pose.drop, lowK(kind) ? 0.22 : 0.12), lean: Math.min(pose.lean, lowK(kind) ? 0.5 : 0.3) }; // 球很近：小跨步就好

    if (this.stage) { // 展示：三個姿勢輪流，換的時候用 0.9 秒慢慢接
      const P = showPoses(), S = this.showP ||= { i: 0, t0: 0, T: 0, from: null }; S.T += dt; const pin = this.stage.pose ?? (typeof window !== 'undefined' ? window.__showPose : undefined);
      if (pin !== undefined ? S.i !== pin : S.T - S.t0 > SHOW_T[S.i]) { S.from = P[S.i]; S.i = pin ?? (S.i + 1) % SHOW_T.length; S.t0 = S.T; }
      const N = P[S.i], F = S.from, u = F ? smooth(clampN((S.T - S.t0) / 0.9, 0, 1)) : 1; let Q = N;
      if (u < 1) { Q = { ...mixPose({ ...pose, ...F }, { ...pose, ...N }, u), tw: F.tw + wrapPI(N.tw - F.tw) * u, ltw: F.ltw + (N.ltw - F.ltw) * u }; for (const k of ['rU', 'rF', 'lU', 'lF']) Q[k] = dirArc(F[k], N[k], u); }
      pose = { ...pose, ...Q, ny: 0, drop: 0 };
    } else this.showP = null;
    const prevQ = this.smoothBones.map(n => n.quaternion.clone());
    let arms = { rU: pose.rU.clone(), rF: pose.rF.clone(), lU: pose.lU.clone(), lF: pose.lF.clone() };
    if (!sp && speed > 0.4 && !this.wkS) {
      const kk = Math.min(1, speed / 3.2) * 0.8 * (1 - antic) * (WD > 0 ? 1 - smooth(this.tkw || 0) : 1); // 已經在準備擊球的話，手就維持準備姿勢
      for (const n of ['rU', 'rF', 'lU', 'lF']) arms[n].lerp(MOVE_ARMS[n], kk).normalize();
    }
    this.t = (this.t || 0) + dt;
    if (!sp && !a.touching) { // 呼吸：手和身體輕輕晃
      const td = an.tired || 0; // 累：喘得快又大、身體前傾、肩膀上下
      this.brT = (this.brT || 0) + dt * (2.2 + 4.2 * td);
      const br = Math.sin(this.brT), k = 1 + 2.2 * td;
      add(arms.lU, 0, 0, 0.04 * br * k); add(arms.rU, 0, 0, -0.03 * br * k);
      pose = { ...pose, lean: pose.lean + 0.015 * br * k + 0.16 * td * Math.max(0, 1 - speed / 1.2) };
    }
    // 全身轉向（側身退後場、背對網打反手、跨步朝向球）
    const ty = an.bodyYaw || 0;
    if (WOLD()) this.yaw += (ty - this.yaw) * Math.min(1, dt * 9);
    this.root.rotation.y = this.yaw;
    const th = this.yaw + this.faceRot;
    // 墊步時身體小跳
    let hop = an.split > 0 && an.split < 1 ? Math.sin(Math.PI * an.split) * (RO() ? 0.06 : 0.1) : 0;
    if (!sp && speed < 0.25 && an.tPlan != null && an.tPlan > 0.3 && !(jumpY > 0.02)) hop += (RO() ? 0.012 : 0.018) * Math.abs(Math.sin(t * 8.5)); // 到位等球：腳下輕輕彈、調整重心（不是定住）
    if (!RO() && !sp && speed < 0.25 && an.tPlan == null && !an.stance && !(jumpY > 0.02) && !(an.split > 0 && an.split < 1.6)) hop += 0.014 * Math.abs(Math.sin(t * 7.5)) * (an.footSet === 'rest' ? 0 : 1); // 等對手打：腳下一直輕跳，不定住
    if (!RO() && an.split >= 0.7 && an.split < 1.6) pose = { ...pose, drop: pose.drop + 0.05 * Math.sin(Math.PI * (an.split - 0.7) / 0.9) }; // 墊步落地：膝蓋一沉吸收
    if (!O38 && this.spSink && !sp) { const s = (t - this.spSink.t) / 0.26; if (s > 0 && s < 1) pose = { ...pose, drop: pose.drop + 0.1 * (this.L1 + this.L2) * this.spSink.k * Math.sin(Math.PI * s) * (jumpY > 0.02 ? 0 : 1) }; } // 起動：重心先往蹬地腳沉下去（影片約 0.1 個腿長、0.27 秒），再跨出去
    if (this.wkS) hop = 0;
    const rootPos = { x: a.pos.x, y: jumpY + hop + (an.bob || 0) - pose.drop * this.scale, z: a.pos.z };

    // 擊球點在哪：先讓身體去配合（重心往球移、伸直或蹲低、頭頂球小跳），手臂只補剩下的
    const preOn = !RO() && !sp && a.plan && !a.letGo && HIT_KINDS.has(an.planKind) && (PHI[an.planKind] ? an.tPlan > -0.3 && an.tPlan < 0.55 : an.tPlan > 0 && an.tPlan < 0.3); // 還沒揮，但球快到了：身體先往擊球點靠（不要等揮了才一下子移過去）
    const cb = preOn ? (an.tPlan < 0 && an.look ? { x: an.look.x, y: Math.max(0.2, an.look.y), z: an.look.z } : a.plan) : a.contactP, hk = preOn ? an.planKind : kind, hitOn = preOn || (!RO() && sp && a.swingKind !== 'dive' && cb && cb.y != null && HIT_KINDS.has(kind) && d > -0.3 && d < 0.45);
    const dh = preOn ? -Math.max(0.02, an.tPlan) : d, tHit = t - dh, SH = this.shift || (this.shift = new THREE.Vector3());
    let H = this.hitS; if (!hitOn) H = this.hitS = null;
    else {
      if (!H || H.kind !== hk || H.pre !== preOn || (!preOn && Math.abs(H.t - tHit) > 0.12)) H = this.hitS = { d0: Math.min(0.3, Math.max(0.05, -dh)), x: null, s: null, done: false, kind: hk, pre: preOn, phi0: this.phi || 0 };
      H.t = tHit;
      if (!H.done) {
        const lgH = preOn ? LUNGE_KINDS.has(hk) : lg, s1 = preOn ? null : s0, rl = preOn ? trackOf(hk) : real, K0 = swingPose(hk, 0, from, lgH, s1) || pose, KB = rl ? K0 : swingPose(hk, 0.06, from, lgH, null) || K0, KW = K0;
        const P0 = { ...KB, rU: K0.rU, rF: K0.rF, tw: KW.tw, wY: KW.wY, wZ: KW.wZ, shr: SHRUG[hk] || 0 }; if (nK && !preOn) nTurn(P0, 0); else { nyaw(P0); const nm = HIK.has(hk) ? null : trkName(hk, a.swKey, false); if (nm) { const q = trkAt(nm, 0, this.yaw); if (!O27 && !SIX.has(nm)) { P0.near = nm === 'bkill' ? 0.3 : 1; P0.tw = rollTo(P0, q.rF); P0.rU = q.rU.clone(); P0.rF = q.rF.clone(); } P0.ny = 0; P0.yaw = clampN(q.ys - this.yaw, -1.3, 1.3); P0.lean = q.lean + lowLean(cb.y); P0.tilt = q.tilt; } } if (LUNGE_KINDS.has(hk) && !a.lunge && !preOn && !(WD > 0.3)) { P0.drop = Math.min(P0.drop, lowK(hk) ? 0.22 : 0.12); P0.lean = Math.min(P0.lean, lowK(hk) ? 0.5 : 0.3); }
        const jh = jumpY > 0.02 || (a.jumpH > 0.05 && Math.abs((a.jumpT ?? -9) - tHit) < 0.02) ? Math.max(jumpY, hk === 'kill' || hk === 'bkill' ? a.jumpH || 0 : hopH(a.jumpH || 0)) : 0;
        const ln = P0.lean, k = Math.min(1, jh / 0.25); if (J0) Object.assign(P0, jBody(P0, jumpPose(0), 1)); else if (oOn) { const m0 = SMASH_KEYS.has(a.swKey) ? 1 : 0, d0r = V14815() && DROPS.has(a.swKey) ? 1 : 0, b0 = overBody(0, m0, d0r); if (!WOLD() && oSw && s0 && this.oT && this.oT.t === a.swingT) oTurn(b0, this.oT, 0, m0, d0r); if (V14813()) rthBody(b0, hk, 0); Object.assign(P0, jBody(P0, b0, 1)); } else if (jh > 0.05) P0.lean = ln * (1 - k) - 0.05 * k; /* 跳起來時上身比較直 */
        const at = dh < -0.004 && an.hitAt ? an.hitAt : a.pos, F = this.faceFK(P0), y0 = jh - P0.drop * this.scale - (this.xDrop || 0);
        const c = rotY(F.c.x, F.c.z, th), sh = rotY(F.sh.x, F.sh.z, th), B3 = new THREE.Vector3(cb.x - at.x, cb.y - y0, cb.z - at.z), e = B3.clone().sub(new THREE.Vector3(c.x, F.c.y, c.z)); // 球離「照原本動作」的拍面多遠
        const S3 = new THREE.Vector3(e.x * 0.3, e.y < 0 ? e.y * 0.3 : 0, e.z * 0.3), r = B3.clone().sub(new THREE.Vector3(sh.x, F.sh.y, sh.z)).sub(S3), l = r.length(), LO = (BENT_KINDS.has(hk) ? 0.72 : 0.93) - RKD, HI = this.armU + this.armF + (HOP_KINDS.has(hk) ? 0.53 : 0.42) - RKD; // 肩膀到球：太近就讓開、太遠就靠過去，其他交給手臂
        if (J0 && !AOLD()) { // 跳殺：身體停在「手臂伸直、拍心剛好打到球」的地方；先往後讓、不夠再少跳一點（以前跳太高又在球正下方，手肘彎著打）
          const b = r.clone().add(S3), R = HI - 0.03, f = rotY(0, 1, th), dx = b.x + f.x * 0.35, dz = b.z + f.z * 0.35, dl = Math.hypot(dx, dz) || 1, h2 = clampN(Math.sqrt(Math.max(0, R * R - b.y * b.y)), 0.3, 0.6);
          S3.set(b.x - dx / dl * h2, b.y - Math.sqrt(R * R - h2 * h2), b.z - dz / dl * h2);
        } else if (HOP_KINDS.has(hk)) { const hz = Math.hypot(r.x, r.z), m = hz > 0.45 ? 0.45 / hz : 1; S3.x += r.x * (1 - m); S3.z += r.z * (1 - m); const h2 = Math.min(hz, 0.45), need = r.y - Math.sqrt(HI * HI - h2 * h2); if (need > 0) S3.y += need; }
        else if (l > HI) S3.addScaledVector(r, (l - HI) / l); else if (l < LO) S3.addScaledVector(r, (l - LO) / Math.max(0.2, l));
        const hz = Math.hypot(S3.x, S3.z), cap = (!O18 && LUNGE_KINDS.has(hk) && l > HI ? clampN(hz, 0.42, hk === 'kill' || hk === 'bkill' ? 0.5 : 0.72) : a.lunge || l < LO ? 0.42 : hk === 'bover' ? (V14813() ? 0.62 : 0.5) : 0.3) + (HOP_KINDS.has(hk) ? RKD * 0.7 : 0) + (J0 && !AOLD() ? 0.15 : 0); if (hz > cap) { S3.x *= cap / hz; S3.z *= cap / hz; }
        S3.y = clampN(S3.y, -0.28, hk === 'bover' ? 0.54 + RKD : HOP_KINDS.has(hk) ? 0.42 + RKD * 0.7 : 0.12);
        if (!JOLD() && !globalThis.__hiOld && HOP_KINDS.has(hk) && !J0 && !(jh > 0.02)) S3.y = Math.min(S3.y, preOn && a.human ? 0.03 : hk === 'over' || hk === 'rth' || hk === 'bover' ? 0.14 : 9); // 沒跳：最多墊腳尖
        H.sh0 = { x: sh.x, y: F.sh.y, z: sh.z }; H.reach = HI; H.P0 = P0; H.y0 = y0; H.at = at; H.e = e; H.s = S3; if (!preOn && dh >= 0) H.done = true;
      }
    }
    if (!RO()) { // 身體位移：有速度上限（橫 2.2、直 3 公尺/秒），打完慢慢回來
      const on = H && dh < 0.02, soft = on && preOn ? 1 - smooth(clampN((an.tPlan - 0.05) / 0.25, 0, 1)) : 1, T = on ? H.s.clone().multiplyScalar(soft) : new THREE.Vector3(), D = T.sub(SH), back = 1 - Math.exp(-dt * 7);
      if (!on) { D.x *= back; D.z *= back; } if (J0 && !WOLD()) { const g = on ? 1 - Math.exp(-16 * dt) : smooth(clampN(d / 0.25, 0, 1)); D.x *= g; D.z *= g; } const h = Math.hypot(D.x, D.z), mh = (!O18 && H && dh < 0 && LUNGE_KINDS.has(hk) ? clampN(h / Math.max(0.03, -dh), 2.2, 6.5) : 2.2) * dt, /* 跨步搆球：身體跟著送出去，趕在擊球那一刻到 */ mv = (!O18 && H && dh < 0 && (hk === 'kill' || hk === 'bkill') ? 5 : 3) * dt; if (h > mh) { D.x *= mh / h; D.z *= mh / h; }
      if (!on && SH.y > 0.02) { this.shV = (this.shV || 0) + 9.8 * dt; D.y = Math.max(D.y, -this.shV * dt); } else { this.shV = 0; if (!on) D.y *= back; D.y = clampN(D.y, -mv, mv); }
      if (J0 && this.jUpT !== a.jumpT) { this.jUpT = a.jumpT; this.jUp = SH.y > 0.04; if (this.air) this.air0 = { t, L: this.legsL, yaw: { ...this.footYaw }, pitch: { ...this.footPitch } }; } // 起跳前身體已經浮起來了：不要先掉回去
      const jr = J0 && !(this.jUp && tj < 0) ? clampN(jumpY / Math.max(0.05, hopH(a.jumpH)), 0, 1) : 1; if (J0 && !on) { D.y = 0; if (tj > 0 && jr <= 0) SH.y = 0; } // 跳殺：多補的高度跟著同一條跳躍曲線上去、下來，不要還沒蹬地就先浮起來
      SH.add(D); rootPos.x += SH.x; rootPos.z += SH.z; rootPos.y += SH.y * jr;
      const up = SH.y - (JOLD() ? 0 : Math.max(0, pose.drop - 0.08) * this.scale); // 還蹲著的時候身體往上，是腿在伸直，不是離地
      if (!J0 && up > (oOn ? 0.17 : 0.1) && up > jumpY) { jumpY = up - 0.05; if (!(a.jumpH > 0)) an.jumpProg = on ? 0.45 : 0.5 + 0.5 * (1 - clampN(SH.y / 0.4, 0, 1)); }
    }
    // 魚躍：身體往前倒成水平、往球的方向滑出去，趴一下再起來
    const dv = a.swingKind === 'dive' && a.dive && (O18 ? d > -0.05 && d < DIVE_LEN : t >= a.dive.t0 - 0.01 && t - a.dive.t0 < DIVE_LEN) ? (a.dive.side ? sideFrame(O18 ? d : t - a.dive.t0, a.dive.side) : O21 ? diveFrame(O18 ? d : t - a.dive.t0) : a.dive.lr && !O22 ? diveSide(t - a.dive.t0, a.dive.tc, a.dive.lr > 0) : diveTrack(t - a.dive.t0, a.dive.tc)) : null;
    const dive = dv ? 1 : 0;
    if (dv && dv.lr) { dv.tw = a.dive.tw || 0; dv.cyw = a.dive.cy || 0; }
    if (dv && !O21) this.diveBody(dv, a, t, rootPos, th); else if (dv) {
      rootPos.x = a.dive.from.x + a.dive.dir.x * a.dive.len * dv.f;
      rootPos.z = a.dive.from.z + a.dive.dir.z * a.dive.len * dv.f;
      rootPos.y = dv.l;
      // 身體是繞腳底倒下去的：倒下時髖部離腳底約一個腿長。把整個人往回挪這段距離，髖部才會停在飛出去的那一點（起身時不會整個人往腳那邊滑回去）
      const tilt = Math.sin(Math.max(dv.r || 0, dv.p || 0)) * this.hipOff.R.y * (dv.r ? 0.9 : 0.75);
      if (O19) { rootPos.x -= a.dive.dir.x * tilt; rootPos.z -= a.dive.dir.z * tilt; } else { const h = this.yaw + this.faceRot; rootPos.x -= Math.sin(h) * tilt; rootPos.z -= Math.cos(h) * tilt; } // 起身轉回來時，以髖部為中心轉
    }
    if (dv) pose = { ...pose, lean: 0, tilt: 0, yaw: dv.cyw || 0 };
    if (jumpY > 0.05 && !J) { // 空中：上升時微微展腹蓄力，擊球那一下往前收
      const kj = Math.min(1, jumpY / 0.25), arch = d < -0.03 ? -0.14 : d < 0.12 ? -0.14 + (d + 0.03) / 0.15 * 0.44 : 0.3;
      pose = { ...pose, lean: pose.lean * (1 - kj) + arch * kj };
    }
    // 腿：在地上用 IK（腳真的踩地）；跳起來時用剪刀腳姿勢
    let legs, jAir = false, jLegs = null;
    if (J0 && !dv && tj > -rise && (jumpY > 0 || this.air) && this.jLand !== a.jumpT) { // 跳殺：腳蹬直了才離地，腳碰到地才算落地
      const hipAt = f => { const o = this.hipOff[f], h = rotY(o.x, o.z, th + (this.pelv || 0)); return new THREE.Vector3(rootPos.x + h.x, rootPos.y - (this.xDrop || 0) + o.y, rootPos.z + h.z); }, LL = this.L1 + this.L2;
      const toB = (v, n) => { const r = rotY(v.x, v.z, -this.yaw), sg = n[0] === 'r' ? 'R' : 'L', w = Math.max(0, HIP_W - Math.abs(this.hipOff[sg].x) / LL), o = rotY(sg === 'R' ? -w : w, 0, this.pelv || 0); return V(r.x + o.x, v.y, r.z + o.z).normalize(); }, footAt = (f, L) => { const k = f === 'R' ? 'r' : 'l', q = L[k + 'T'].clone().multiplyScalar(this.L1).addScaledVector(L[k + 'S'], this.L2), r = rotY(q.x, q.z, th), h = hipAt(f); return { x: h.x + r.x, y: h.y + q.y, z: h.z + r.z }; };
      if (!this.air) {
        const far = f => { const p = this.footPos(f, t), h = hipAt(f); return Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z); }, F = { rT: toB(J.rT, 'r'), rS: toB(J.rS, 'r'), lT: toB(J.lT, 'l'), lS: toB(J.lS, 'l') }; // 腿快蹬直、或身體已經夠高（空中的腿伸得下去不會插進地板）才離地
        if (Math.max(far('R'), far('L')) > LL * 0.985 || (jumpY > 0.05 && Math.min(footAt('R', F).y, footAt('L', F).y) > this.ankleY)) { this.air = true; this.air0 = { t, L: this.legsG, yaw: { ...this.footYaw }, pitch: { ...this.footPitch } }; }
      }
      if (this.air) {
        this.pelv = (this.pelv || 0) + clampN(clampN(J.yh - this.yaw, -1.2, 1.2) - (this.pelv || 0), -10 * dt, 10 * dt);
        const A0 = this.air0, u = A0 && A0.L ? smooth(clampN((t - A0.t) / 0.1, 0, 1)) : 1, fw = V(Math.sin(this.pelv), 0, Math.cos(this.pelv)); jLegs = {};
        for (const n of ['rT', 'rS', 'lT', 'lS']) { const v = toB(J[n], n); jLegs[n] = u < 1 ? A0.L[n].clone().lerp(v, u).normalize() : v; }
        for (const f of ['r', 'l']) { const b = jLegs[f + 'T'].clone().sub(jLegs[f + 'S']).addScaledVector(fw, 0.4), ax = jLegs[f + 'T']; jLegs[f + 'B'] = b.addScaledVector(ax, -b.dot(ax)).normalize(); }
        const pR = footAt('R', jLegs), pL = footAt('L', jLegs);
        const dn = clampN((tj - hang) / 0.32, 0, 1), to = (a, b) => a + (b - a) * u;
        this.footYaw = { R: to(A0?.yaw?.R ?? 0, this.pelv - 0.15), L: to(A0?.yaw?.L ?? 0, this.pelv + 0.15) }; this.footPitch = { R: to(A0?.pitch?.R ?? 0.3, 0.55 - 0.4 * dn), L: to(A0?.pitch?.L ?? 0.3, 0.55 - 0.4 * dn) };
        if (tj > 0.08 + hang && (jumpY <= 0 || Math.min(pR.y, pL.y) <= this.ankleY + 0.01)) { this.jLand = a.jumpT; if (this.feet) for (const [f, p] of [['R', pR], ['L', pL]]) Object.assign(this.feet[f], { sw: false, x: p.x, z: p.z, toe: th + this.footYaw[f] }); this.air = false; for (const m of a.fw ? a.fw.moves : []) if (m.air) m.started = true; } // 落在腳真的碰到的地方，不要跳格；步法裡「空中那一步」就不用再踩一次
        else jAir = true;
      }
    }
    if (dv) { // 魚躍：腿照時間軸（蹬地 → 往後伸直 → 跪起來 → 右腳往前踩）
      this.air = true;
      legs = dv.legs;
      this.footYaw = { R: 0, L: 0 }; this.footPitch = dv.pitch || { R: 0.6, L: 0.6 };
    } else if (jAir) {
      if (!WOLD()) { if (this.air0 && this.air0.t === t && this.lastY != null) this.airOff = clampN(rootPos.y - this.lastY - (this.lastVy || 0) * dt, -0.15, 0.15); this.airOff = (this.airOff || 0) * Math.exp(-14 * dt); rootPos.y -= this.airOff; }
      legs = jLegs; this.xDrop = (this.xDrop || 0) * Math.exp(-12 * dt); rootPos.y -= this.xDrop;
    } else if (jumpY > 0.05 && !J0) {
      if (!this.air) this.air0 = JOLD() ? null : { t, L: this.legsG, yaw: { ...this.footYaw }, pitch: { ...this.footPitch } };
      this.air = true;
      legs = { rT: pose.rT.clone(), rS: pose.rS.clone(), lT: pose.lT.clone(), lS: pose.lS.clone() };
      const k = Math.min(1, jumpY / 0.25), jp = an.jumpProg || 0;
      let R, L;
      if (jp < 0.4) { R = [V(-0.08, -0.86, 0.5), V(-0.05, -0.9, -0.43)]; L = [V(0.1, -0.9, 0.42), V(0.06, -0.86, -0.5)]; }        // 起跳：兩膝微彎收在身體下面
      else if (jp < 0.72) { R = [V(-0.08, -0.62, 0.78), V(-0.05, -0.95, -0.3)]; L = [V(0.1, -0.96, -0.25), V(0.06, -0.8, -0.6)]; } // 空中剪刀腳：右膝往前上帶、左腳往後微彎
      else { R = [V(-0.1, -0.82, 0.56), V(-0.06, -0.98, 0.05)]; L = [V(0.1, -0.98, -0.16), V(0.06, -0.99, -0.1)]; }                // 落地：左腳先伸直著地、右腳在前
      const sc = !O27 && (HIK.has(kind) || HIK.has(aKind)); if (sc) { const ju = t - (a.jumpT ?? -9), S = scisAt(-70 + ju * (ju < 0 ? 180 : 170) / Math.max(0.12, a.jumpRise || 0.2)), v = j => nf([S[j], S[j + 1], S[j + 2]], -this.yaw).normalize(); R = [v(2), v(5)]; L = [v(8), v(11)]; } // 後場小跳：兩腳在空中前後交換（逐格骨架）
      legs.rT.lerp(R[0], k).normalize(); legs.rS.lerp(R[1], k).normalize();
      legs.lT.lerp(L[0], k).normalize(); legs.lS.lerp(L[1], k).normalize();
      this.footYaw = { R: 0, L: 0 }; this.footPitch = { R: 0.3, L: 0.3 };
      const A0 = this.air0, u = A0 && A0.L ? smooth(clampN((t - A0.t) / 0.1, 0, 1)) : 1; // 小跳：也從離地那一刻的腿接過去，不跳格
      if (u < 1) { for (const n of ['rT', 'rS', 'lT', 'lS']) legs[n] = A0.L[n].clone().lerp(legs[n], u).normalize(); for (const n of ['rB', 'lB']) legs[n] = A0.L[n].clone().lerp(V(0, 0, 1), u).normalize(); for (const f of ['R', 'L']) { this.footYaw[f] = A0.yaw[f] * (1 - u); this.footPitch[f] = A0.pitch[f] + (0.3 - A0.pitch[f]) * u; } }
    } else {
      if (this.air && this.feet) { // 落地：左腳先著地在後、右腳在前
        this.air = false;
        const rv = { x: -Math.cos(th), z: Math.sin(th) }, fv = { x: Math.sin(th), z: Math.cos(th) };
        const put = (f, r, fw) => Object.assign(this.feet[f], { sw: false, x: a.pos.x + rv.x * r + fv.x * fw, z: a.pos.z + rv.z * r + fv.z * fw, toe: th });
        put('L', -0.25, -0.25); put('R', 0.25, 0.3);
      }
      this.updateFeet(a, t, an, th, sp, d);
      if (!FO() && !globalThis.__paoOld && oOn && oSw && d > -0.13 && d < 0 && this.ovStep !== a.swingT) { // 影片：擊球那一下兩腳前後交換——左腳往後落地、右腳往前踢出去
        this.ovStep = a.swingT; const p = an.hitAt || a.pos, s = a.side, y0 = s > 0 ? Math.PI : 0, sm = SMASH_KEYS.has(a.swKey);
        if (!this.feet.L.sw) this.step('L', p.x - 0.1 * s, p.z + 0.32 * s, t, -d + 0.05, 0.05, y0); if (!this.feet.R.sw) this.step('R', p.x + 0.16 * s, p.z - 0.3 * s, t, -d + (sm ? 0.16 : 0.1), sm ? 0.16 : 0.08, y0);
      }
      if (oOn && oSw && d > -0.12 && d < 0 && this.ovStep !== a.swingT && !this.feet.R.sw && !SMASH_KEYS.has(a.swKey)) { this.ovStep = a.swingT; const p = an.hitAt || a.pos, s = a.side; this.step('R', p.x + 0.17 * s, p.z - 0.12 * s, t, -d + 0.06, 0.06, s > 0 ? Math.PI : 0); }
      for (const [sw, st] of [['R', 'L'], ['L', 'R']]) {
        const F = this.feet[sw];
        if (F.sw && !this.feet[st].sw) {
          const pr = clampN((t - F.t0) / F.dur, 0, 1), S = this.feet[st];
          const sx = S.x - a.pos.x, sz = S.z - a.pos.z, sl = Math.hypot(sx, sz) || 1;
          const shift = 0.05 * Math.sin(Math.PI * pr);
          rootPos.x += sx / sl * shift; rootPos.z += sz / sl * shift;
          rootPos.y += 0.025 * Math.sin(Math.PI * pr);
        }
      }
      const fR = this.footPos('R', t), fL = this.footPos('L', t);
      if (!FO() && speed > 0.3 && !J && !O && !(jumpY > 0.02) && !a.dive) for (const [f, fp] of [['R', fR], ['L', fL]]) { // 後面那隻腳離身體太遠：腳尖拖著跟上（真人蹬完就離地），不要把身體拉低
        const F = this.feet[f]; if (F.sw || (f === 'R' && this.lungeHold && t < this.lungeHold && !(a.fw && a.fw.recover))) continue;
        const off = this.hipOff[f], ho = rotY(off.x, off.z, th), hx = rootPos.x + ho.x, hz = rootPos.z + ho.z, h = Math.hypot(fp.x - hx, fp.z - hz), mx = (this.L1 + this.L2) * 0.72;
        if (h > mx) { const k = 1 + (mx / h - 1) * Math.min(1, dt * 30); F.x = fp.x = hx + (fp.x - hx) * k; F.z = fp.z = hz + (fp.z - hz) * k; }
      }
      // 腳伸得越遠，髖關節要降得越低（膝蓋彎下去），腿才不會被抬成水平
      const cy = Math.abs(t - a.swingT) < 0.5 && a.contactP ? a.contactP.y : a.plan ? a.plan.y : 1, hiB = !RO() && !globalThis.__knOld && cy > 1.15; // 球高：身體不要壓低，不然搆不到
      const soft = !FO() && speed > 0.3 && !O && !J; let need = 0; const bendR = !RO() && !globalThis.__knOld && !hiB && this.lungeK > 0.5;
      for (const [f, fp] of [['R', fR], ['L', fL]]) {
        const off = this.hipOff[f], ho = rotY(off.x, off.z, th);
        const h = Math.hypot(fp.x - (rootPos.x + ho.x), fp.z - (rootPos.z + ho.z));
        const maxH = Math.sqrt(Math.max(0, ((f === 'R' && bendR ? 0.9 : soft ? 0.94 : 0.97) * (this.L1 + this.L2)) ** 2 - h * h)); // 跨步的前腳：膝蓋一定要彎
        need = Math.max(need, rootPos.y + off.y - (fp.y + maxH));
      }
      const lunging = (a.fw && a.fw.moves.some(m => m.lunge && t >= m.t0 - 0.05 && t <= m.t0 + m.dur + 0.45)) || (this.lungeHold && t < this.lungeHold);
      this.lungeK = clampN((this.lungeK || 0) + (lunging ? 1 : -1) * dt / 0.12, 0, 1); const lungeK = this.lungeK, yIn = rootPos.y + 0.3;
      const killK = (a.swingKind === 'kill' || a.swingKind === 'bkill') && Math.abs(t - a.swingT) < 0.8; // 撲球：快速一步，不蹲深
      const sideK = (a.swingKind === 'side' || a.swingKind === 'bside') && Math.abs(t - a.swingT) < 0.8; // 平抽：側跨一步、身體比較高（影片：中場兩點抽球）
      const lmN = !FO() && a.fw && a.fw.moves.find(m => m.lunge), early = lmN && t < lmN.t0 + lmN.dur * 0.35; const tgtDrop = clampN(need, 0, lunging && !early ? (killK || (hiB && cy > 1.5) ? 0.12 : sideK ? 0.15 : 0.3) : soft ? 0.05 : 0.06), xd = this.xDrop || 0; // 只有跨步才大幅降低（最多 30 公分：前腳大腿接近水平、後腳伸直），平常最多 6 公分
      this.xDrop = xd + (tgtDrop - xd) * Math.min(1, dt * (tgtDrop > xd ? 10 : 6)); // 蹲下跟著跨步的速度、站起來慢
      rootPos.y -= this.xDrop;
      if (!FO() && !(jumpY > 0.02) && !a.dive && a.swingKind !== 'behind' && a.swingKind !== 'tweener') { // 影片骨架：跑動時髖部約在腿長 0.9 的高度（膝蓋彎 45～75°），不是蹲著跑；起步前一沉約 0.8
        const L = this.L1 + this.L2, mv = clampN((speed - 0.3) / 1.2, 0, 1), lm = a.fw && a.fw.moves.find(m => m.lunge), u = lm ? (t - lm.t0) / lm.dur : 0, hold = lunging || (lm && u >= 0 && t < lm.t0 + lm.dur + 0.45) || (this.lungeHold && t < this.lungeHold);
        this.fwUp = clampN((this.fwUp ?? 0.78) + clampN((SQ && !(an.footSet && an.footSet[0] === 'd') ? 0.97 : 0.8) + (O30 ? 0.09 : 0.17) * mv * (1 - (O30 ? ow : ow * smooth(clampN((0.45 - (a.plan && a.swingT < t - 0.6 ? a.plan.t - t : a.swingT > t ? a.swingT - t : 0)) / 0.15, 0, 1)))) - (an.mode === 'def' ? 0.04 : 0) - 0.12 * (a.charge || 0) - (this.fwUp ?? 0.78), -1.6 * dt, 1.6 * dt), 0.6, O30 ? 0.92 : 0.97); // 1.48.30：以前這裡扣掉 0.05 之後只到 0.84，加上別處再壓低，實際量是 0.80；全場跑動的影片（羽球密碼 o81rR6M0jUI）是 0.91
        const w = (hold ? (lm && u < 1 ? 1 - smooth(clampN((u - 0.5) / 0.45, 0, 1)) : 0) : 1) * (1 - jw);
        let fl = this.ankleY + L * (this.fwUp - 0.05) - this.hipOff.R.y + hop + (an.bob || 0);
        for (const [f, fp] of [['R', fR], ['L', fL]]) { const off = this.hipOff[f], ho = rotY(off.x, off.z, th), h2 = (fp.x - rootPos.x - ho.x) ** 2 + (fp.z - rootPos.z - ho.z) ** 2; fl = Math.min(fl, fp.y + 0.15 + Math.sqrt(Math.max(0, (0.94 * L) ** 2 - h2)) - off.y); }
        if (rootPos.y < fl) rootPos.y += (fl - rootPos.y) * w;
      }
      if (this.wkS) { const S = this.wkS, w = a.walk, k = S.w, y1 = S.hip - this.hipOff.R.y; rootPos.y += (y1 - rootPos.y) * k; rootPos.x += (Math.cos(th) * S.sx + Math.sin(th) * S.sf) * k; rootPos.z += (-Math.sin(th) * S.sx + Math.cos(th) * S.sf) * k; }
      const lgS = this.wkS || an.stance, lgA = Math.abs(t - a.swingT) < 0.45 || (a.plan && !a.letGo && a.plan.t - t < 0.3 && a.plan.t - t > -0.3), lgF = !lgS && (lgA || lunging || a.dive && t - a.dive.t0 < DIVE_LEN + 0.05 || (a.fw && a.fw.moves.some(m => m.lunge && t >= m.t0 && t <= m.t0 + m.dur + 0.3))); // 對打時：揮拍、跨步那幾下腿本來就會伸直，不管；跑動、回位、站著才管
      this.legW = lgS ? 1 : clampN((this.legW || 0) + (lgF ? -1 : 1) * dt / 0.15, 0, 1);
      if (!O25 && this.legW > 0 && !J && !(jumpY > 0.02)) { // 2026-12-31 使用者：走路的時候腳會拉長。腿快打直就讓身體低一點；還是搆不到的腳跟著身體過來，不要釘在後面把腿拉直
        const L = this.L1 + this.L2, mx = L * (this.wkS ? 0.975 - 0.02 * (1 - this.wkS.w) : lgS ? 0.955 : 0.97); let top = 9;
        const heel = !this.wkS && FEET[an.stance] && FEET[an.stance].heel ? FEET[an.stance].heel : 0; if (heel) fR.y += 0.13 * Math.sin(heel); // 腳跟離地：腳踝跟著高
        for (const [f, F] of [['R', fR], ['L', fL]]) { const o = this.hipOff[f], ho = rotY(o.x, o.z, th + (this.pelv || 0)), dx = F.x - rootPos.x - ho.x, dz = F.z - rootPos.z - ho.z, h = Math.hypot(dx, dz), hm = L * (lgS ? 0.56 : 0.62), lw = this.legW; if (h > hm) { const k = 1 - (1 - hm / h) * lw; F.x = rootPos.x + ho.x + dx * k; F.z = rootPos.z + ho.z + dz * k; if (!this.feet[f].sw) { this.feet[f].x = F.x; this.feet[f].z = F.z; } } top = Math.min(top, F.y + Math.sqrt(mx * mx - Math.min(h, hm) ** 2) - o.y); }
        this.legTop = this.legTop == null || t - this.legTopT > 0.1 ? Math.max(top, rootPos.y - 0.02) : this.legTop + clampN(top - this.legTop, -2.2 * dt, 2.2 * dt); this.legTopT = t; if (rootPos.y > this.legTop) rootPos.y += (this.legTop - rootPos.y) * this.legW;
      }
      if (!O24) { // 開始走的那一格：身體本來往擊球點靠，從畫面上最後的位置慢慢接過去，不要彈回來
        const rel = a.dead && this.reachL && !preOn && !hitOn; this.reachL = preOn || hitOn; // 球落地了：身體從擊球點慢慢收回來
        if (rel || (a.walkCut !== undefined && this.wCut !== a.walkCut)) { this.wCut = a.walkCut; const R = this.rootL; this.wOff = R && t - R.t < 0.1 && Math.hypot(R.x - rootPos.x, R.z - rootPos.z) < 0.9 ? { t, x: R.x - rootPos.x, z: R.z - rootPos.z } : null; }
        if (this.wOff) { const k = 1 - smooth(clampN((t - this.wOff.t) / 0.4, 0, 1)); rootPos.x += this.wOff.x * k; rootPos.z += this.wOff.z * k; if (k <= 0) this.wOff = null; }
        this.rootL = a.swingKind === 'dive' && a.dive && t - a.dive.t0 < DIVE_LEN + 0.05 ? null : { x: rootPos.x, z: rootPos.z, t }; // 魚躍的位置另外算，不能拿來接
      }
      if (!RO() && this.lastY != null && dt < 0.1) rootPos.y = this.lastY + clampN(rootPos.y - this.lastY, -(J ? 3.5 : 3) * dt, (J ? 6 : 3) * dt); // 身體高低不要一格就跳（最快 3 公尺/秒）
      let toeR = this.feet.R.toe ?? th; const toeL = this.feet.L.toe ?? th;
      if (lunging && !RO() && !globalThis.__knOld) { // 跨步（2026-12-30 使用者：蹲下像青蛙）
        const lo = Math.max(fR.y, 0.1) + this.L2 + 0.03 - clampN((0.85 - cy) * 0.45, 0, 0.14) - this.hipOff.R.y; // 屁股最低跟膝蓋差不多高（大腿水平），不要沉到膝蓋下面
        if (legOld() && rootPos.y < lo) rootPos.y += (Math.min(lo, yIn) - rootPos.y) * lungeK;
        if (!legOld()) { const L = this.L1 + this.L2, upK = d > 0.03 && d < 1 ? smooth(clampN((d - 0.03) / 0.25, 0, 1)) : 0, hi = Math.max(fR.y, 0.1) + L * (LEG.hip - (LEG.hip - LEG.hipLow) * clampN((1 - cy) / 0.55, 0, 1) * (1 - upK)) - this.hipOff.R.y, flo = Math.max(fR.y, 0.1) + L * 0.56 - this.hipOff.R.y, rx = H ? Math.hypot(cb.x - rootPos.x - H.sh0.x, cb.z - rootPos.z - H.sh0.z) : 0, hr0 = H && (O25 ? upK < 0.01 : upK < 1) ? Math.max(flo, Math.min(hi, cb.y + Math.sqrt(Math.max(0, (H.reach - 0.03) ** 2 - rx * rx)) - H.sh0.y)) : hi, hr = O25 ? hr0 : hr0 + (hi - hr0) * upK; if (rootPos.y < hr) { const up = (Math.min(hr, yIn) - rootPos.y) * lungeK; rootPos.y += up; this.xDrop = Math.max(0, this.xDrop - up); } } // 真人沒有蹲那麼低：球越低才蹲越低
        const off = this.hipOff.R, ho = rotY(off.x, off.z, th), hx = fR.x - rootPos.x - ho.x, hz = fR.z - rootPos.z - ho.z, h = Math.hypot(hx, hz); // 膝蓋和腳尖對著前腳實際踩出去的方向
        toeR += wrapA(Math.atan2(hx, hz) - toeR) * 0.8 * clampN((h - 0.1) / 0.2, 0, 1) * lungeK;
      }
      const capOn = !FO() && !J && !(jumpY > 0.02) && d > 0.04 && d < 1 && (lunging || (a.fw && a.fw.recover)); this.capK = clampN((this.capK || 0) + (capOn ? 1 : -1) * dt / 0.12, 0, 1);
      if (this.capK > 0) { const L = this.L1 + this.L2, off = this.hipOff.R, ho = rotY(off.x, off.z, th), h = Math.hypot(fR.x - rootPos.x - ho.x, fR.z - rootPos.z - ho.z), top = Math.max(fR.y + L * 0.72, fR.y - (this.feet.R.sw ? 0.05 : 0) + Math.sqrt(Math.max(0, (0.945 * L) ** 2 - h * h))) - off.y; if (rootPos.y > top) rootPos.y += (top - rootPos.y) * this.capK; } // 影片：打完還蹲著（髖高約 0.75 腿長），前腿膝蓋彎著推回來，不是先把腿打直
      let toeLk = toeL, kneeR = toeR, kneeL = toeL, pv = 0;
      const lm = a.fw && a.fw.moves.find(m => m.lunge), stepped = lunging && ((lm && lm.started && t <= lm.t0 + lm.dur + 0.5) || (this.lungeHold && t < this.lungeHold)); // 右腳真的跨出去了才轉
      const legK = this.legK = clampN((this.legK || 0) + (stepped ? 1 : -1) * dt / 0.14, 0, 1);
      if (!legOld() && legK > 0) {
        const L = this.L1 + this.L2; if (stepped) { this.lungeDir = this.feet.R.toe ?? th; const b = WD > 0.3 && (Math.abs(t - a.swingT) < 0.5 ? a.contactP : a.plan); if (b && Math.hypot(b.x - rootPos.x, b.z - rootPos.z) > 0.25) this.lungeDir = Math.atan2(b.x - rootPos.x, b.z - rootPos.z); } // 跨步方向（步法排好的）；側跨步身體轉很多，一律朝球
        const D0 = this.lungeDir ?? th, dx = fR.x - rootPos.x, dz = fR.z - rootPos.z, h = Math.hypot(dx, dz), off0 = wrapA(Math.atan2(dx, dz) - D0);
        const D = Math.abs(off0) < 1 ? D0 + off0 * 0.6 * clampN((h - 0.12) / 0.2, 0, 1) : D0, rel = wrapA(D - th), w = legK;
        pv = clampN(Math.min(rel + LEG.pelvis, (pose.yaw || 0) + 0.85), -0.4, 1.15) * w; if (WD > 0) pv += (clampN((a.wide ? wideHip(a.wide.bh, d > -0.6 && d < 0.9 ? d : a.plan ? t - a.plan.t : 0.6) : this.yaw) - this.yaw, -0.6, 0.6) - pv) * WD;
        const to = (a0, b, k) => a0 + wrapA(b - a0) * k;
        toeR = to(this.feet.R.toe ?? th, D + LEG.toe, w); kneeR = to(this.feet.R.toe ?? th, D + LEG.knee, w); toeLk = to(toeL, D + LEG.backToe, w); kneeL = to(toeL, D + LEG.backKnee, w);
        // 前腳還在空中：落點跟著身體往前補，落地時一定在髖關節前面；不踩過網
        const F = this.feet.R; if (F.sw && lunging) { const ux = Math.sin(D), uz = Math.cos(D), al = (F.tx - rootPos.x) * ux + (F.tz - rootPos.z) * uz, mr = LEG.front * L - al, sz = Math.sign(a.pos.z) || 1; if (mr > 0 && (F.tz + uz * mr) * sz > 0.12) { F.tx += ux * mr; F.tz += uz * mr; } }
        // 後腳：太遠就拖著往前滑（腳尖拖地），後膝才會微彎，不是打直
        const B = this.feet.L, off = this.hipOff.L, ho = rotY(off.x, off.z, th + pv), hx = rootPos.x + ho.x, hz = rootPos.z + ho.z, v = rootPos.y + off.y - this.ankleY, mx = Math.sqrt(Math.max(0.01, (LEG.ext * L) ** 2 - v * v));
        const pull = (o, x, z) => { const bx = o[x] - hx, bz = o[z] - hz, bh = Math.hypot(bx, bz); if (bh > mx) { const k = 1 - (1 - mx / bh) * w; o[x] = hx + bx * k; o[z] = hz + bz * k; } };
        if (B.sw) pull(B, 'tx', 'tz'); else { pull(B, 'x', 'z'); fL.x = B.x; fL.z = B.z; }
      }
      if (J) pv += (clampN(J.yh - this.yaw, -1.2, 1.2) - pv) * jw; else if (O) pv += (clampN(O.yh - this.yaw, -0.9, 0.9) - pv) * ow;
      { const Sx = an.stance && FEET[an.stance]; if (Sx && Sx.pelv && !J) pv = Sx.pelv; }
      if (this.wkS) pv += (this.wkS.pelv - pv) * this.wkS.w;
      if (!O29 && !J && !(jumpY > 0.02)) { // 交叉步：兩腳左右對調的時候骨盆跟著轉過去（真人的做法），不是骨盆不動、兩腿硬交叉
        const vx = fR.x - fL.x, vz = fR.z - fL.z, l = -vx * Math.cos(th) + vz * Math.sin(th), f = vx * Math.sin(th) + vz * Math.cos(th), g = Math.atan2(Math.abs(f), l), w = (1 - legK) * clampN((Math.hypot(l, f) - 0.12) / 0.15, 0, 1);
        const al = clampN(g - 1.4, 0, 0.9) * w * Math.sign(f); if (al > 0) pv = Math.max(pv, pv * 0.5 + al); else if (al < 0) pv = Math.min(pv, pv * 0.5 + al);
      }
      if (!O32 && this.pvT && a.fw && !J && !this.wkS && !an.stance && !a.dive) { const q = this.pvT, w = (1 - legK) * (O ? 1 - ow : 1) * clampN(1 - (t - q.t1) / 0.25, 0, 1); const y = q.y0 + wrapA(q.y - q.y0) * smooth(clampN((t - q.t0) / (q.t1 - q.t0), 0, 1)); pv += (clampN(wrapA(y - th), -1.15, 1.35) - pv) * w; } // 骨盆跟著腳一起轉，不要腳還沒跨過去就先轉完
      if (!O30 && !J && !this.wkS && !an.stance && !a.dive && !(jumpY > 0.02)) { // 真人跑全場（羽球密碼 o81rR6M0jUI）：兩腳相對骨盆幾乎不交叉（超過 10 公分的只有 0.6%），因為骨盆跟著腳轉
        const y = th + pv, vx = fR.x - fL.x, vz = fR.z - fL.z, lt = vz * Math.sin(y) - vx * Math.cos(y), fd = vx * Math.sin(y) + vz * Math.cos(y), r = Math.hypot(lt, fd);
        if (!O32) { if (lt < PVM && r > 0.14) { const e = Math.asin(PVM / r), al = Math.atan2(lt, fd); pv = clampN(pv + clampN(wrapA((fd > 0 ? e : Math.PI - e) - al), -0.95, 0.95) * Math.min(1, Math.abs(fd) / 0.08), -1.15, 1.35); } }
        else if (lt < -0.04 && r > 0.1) { const e = Math.asin(Math.min(1, 0.04 / r)), al = Math.atan2(lt, fd); pv = clampN(pv + clampN((fd > 0 ? -e : e - Math.PI) - al, -0.95, 0.95) * Math.min(1, Math.abs(fd) / 0.08), -1.15, 1.35); }
      }
      this.pelv = (this.pelv || 0) + clampN(pv - (this.pelv || 0), -(O30 ? 7 : 11) * dt, (O30 ? 7 : 11) * dt); // 骨盆轉向側面：最快 7 弧度/秒
      const tip = { R: 0, L: 0 }; if ((O || (!FO() && speed > 0.3 && !J)) && (!lunging || early || (!FO() && a.fw && a.fw.recover))) for (const [f, F] of [['R', fR], ['L', fL]]) { // 腳跟抬多高
        if (!O && this.feet[f].sw) continue;
        const o = this.hipOff[f], ho = rotY(o.x, o.z, th + (this.pelv || 0)), h = Math.hypot(F.x - rootPos.x - ho.x, F.z - rootPos.z - ho.z), v = Math.sqrt(Math.max(0, ((this.L1 + this.L2) * (O ? 0.985 : 0.94)) ** 2 - h * h)), need = rootPos.y + o.y - v - F.y; if (need > 0) { const u = Math.min(need, O ? 0.12 : 0.17); F.y += u; tip[f] = Math.asin(clampN(u / 0.15, 0, 0.9)); } }
      if (!O29 && !J) { // 腳尖和膝蓋不會離骨盆的方向太遠：身體轉了，踩著的腳跟著在地上轉（膝蓋扭到側面、內八打結）
        const py = th + (this.pelv || 0), lim = (q, s, lo, hi) => { const r = wrapA(q - py) * s, c = clampN(r, -lo - 0.15 * legK, hi + 0.35 * legK); return q + (c - r) * s; }; // 跨步可以多張開一點
        toeR = lim(toeR, -1, 0.3, 0.85); toeLk = lim(toeLk, 1, 0.3, 0.85); kneeR = lim(kneeR, -1, 0.2, 0.75); kneeL = lim(kneeL, 1, 0.2, 0.75);
      }
      if (this.stage) { const L = (this.L1 + this.L2) * 0.997; let y = 9; for (const [f, F] of [['R', fR], ['L', fL]]) { const o = this.hipOff[f], ho = rotY(o.x, o.z, th + (this.pelv || 0)); y = Math.min(y, F.y + Math.sqrt(Math.max(0, L * L - (F.x - rootPos.x - ho.x) ** 2 - (F.z - rootPos.z - ho.z) ** 2)) - o.y); } rootPos.y = y; } // 展示：腿站直（比賽時膝蓋一直微彎）
      const [rT, rS, rB] = this.legIK('R', rootPos, th, fR, kneeR);
      const [lT, lS, lB] = this.legIK('L', rootPos, th, fL, kneeL);
      legs = this.legsG = { rT, rS, lT, lS, rB, lB };
      this.footYaw = { R: clampN(wrapA(toeR - th), -1.2, 1.2), L: clampN(wrapA(toeLk - th), -1.2, legOld() ? 1.2 : 2.2) };
      const vl = Math.hypot(a.vel?.x || 0, a.vel?.z || 0);
      const behind = f => { const F = this.feet[f]; if (F.sw || vl < 0.8) return 0; return -((F.x - a.pos.x) * a.vel.x + (F.z - a.pos.z) * a.vel.z) / vl; };
      this.footPitch = { R: clampN((behind('R') - 0.1) * 1.6, 0, 0.7), L: clampN((behind('L') - 0.1) * 1.6, 0, 0.7) };
      this.footPitch.R = Math.max(this.footPitch.R, tip.R); this.footPitch.L = Math.max(this.footPitch.L, tip.L);
      if (!an.stance && !this.feet.R.sw) this.footPitch.R = Math.max(this.footPitch.R, lunging ? 0 : 0.12); if ((an.stance === 'R' || an.stance === 'Q') && V14814() && !this.feet.R.sw) this.footPitch.R = Math.max(this.footPitch.R, O25 ? 0.5 : FEET[an.stance].heel); // 墊腳尖：腳跟微微離地（跨步的前腳腳跟著地）
      if (!an.stance && !this.feet.L.sw) this.footPitch.L = Math.max(this.footPitch.L, lunging ? 0.6 : 0.12); // 跨步的後腳：腳跟抬起、腳尖內側拖地
    }

    if (this.wkS) for (const f of ['R', 'L']) { const k = 1 - smooth(clampN((t - a.walk.t1 - 0.1) / 0.4, 0, 1)); this.footPitch[f] += (this.wkS.pitch[f] - this.footPitch[f]) * k; }
    if (!O22) this.diveJoin(dv, a, t, th, rootPos, legs);
    this.lastVy = this.lastY != null && dt > 0 ? (rootPos.y - this.lastY) / dt : 0; this.legsL = legs; this.lastY = dv && (O26 || !(dv.n > 156)) ? null : rootPos.y; // 魚躍起身接走路：高度慢慢接，不要一格跳上去
    const B = this.b;
    if (this.air && !jAir) this.pelv = (this.pelv || 0) * Math.max(0, 1 - 10 * dt);
    const pvY = this.pelv || 0; B.hips.rotation.set(0, pvY, 0);
    B.spine.rotation.set(pose.lean * 0.6, pose.yaw * 0.4, pose.tilt * 0.5);
    if (pvY) B.spine.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(YAXIS, -pvY)); // 骨盆轉、上半身不跟著轉（手臂的計算不變）
    B.chest.rotation.set(pose.lean * 0.4, pose.yaw * 0.6, pose.tilt * 0.5);
    if (B.upperChest) B.upperChest.rotation.set(0, 0, 0);
    if (B.neck) B.neck.rotation.set(-pose.lean * 0.6, -pose.yaw * 0.6, -pose.tilt * 0.5);
    if (B.rSh) B.rSh.rotation.set(0, 0, H && !H.pre ? -(SHRUG[kind] || 0) * bump(d, Math.min(0.24, H.d0), 0.3) : 0);
    if (B.lSh) B.lSh.rotation.set(0, 0, 0);
    const chestQ = new THREE.Quaternion();
    for (const n of [B.hips, B.spine, B.chest, B.upperChest, B.rSh]) if (n) chestQ.multiply(n.quaternion);
    // 撲球：手臂和拍子朝球的實際位置伸出去（拍頭要真的碰到球），手腕在擊球時伸直
    if (RO() && (kind === 'kill' || kind === 'bkill') && a.aimP && d > -0.3 && d < 0.15) {
      const w = d < 0 ? smooth(clampN((d + 0.3) / 0.25, 0, 1)) : 1 - smooth(clampN(d / 0.15, 0, 1));
      const sh = new THREE.Vector3(); B.rU.getWorldPosition(sh);
      const dir = new THREE.Vector3(a.aimP.x - sh.x, a.aimP.y - sh.y, a.aimP.z - sh.z);
      const sq = new THREE.Quaternion(); this.root.getWorldQuaternion(sq); sq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.faceRot)); // 身體座標（不含舊版模型多轉的 180°）
      dir.applyQuaternion(sq.invert()).normalize(); // 換成身體座標
      const up = dir.clone().add(new THREE.Vector3(0, -0.07, 0)).normalize(); // 手臂幾乎伸直（盡早在身前最遠的點擊球）
      arms.rU.lerp(up, w).normalize(); arms.rF.lerp(dir, w).normalize();
      pose = { ...pose, wZ: pose.wZ * (1 - w) + (kind === 'kill' ? 0.15 : -0.15) * w, tw: pose.tw * (1 - w) };
    }
    if ((kind === 'kill' || kind === 'bkill') && a.killBrush && d > -0.03 && d < 0.3) { // 刷撲：往側邊掃（不是往下壓）
      const w = smooth(clampN((d + 0.03) / 0.12, 0, 1)) * (d > 0.18 ? 1 - (d - 0.18) / 0.12 : 1);
      arms.rF.lerp(V(kind === 'kill' ? 0.6 : -0.6, 0.2, 0.78), 0.75 * w).normalize();
      pose = { ...pose, wZ: pose.wZ * (1 - w), tw: (kind === 'kill' ? 0.6 : -0.6) * w };
    }
    if (dv) arms = dv.arms; // 魚躍：伸手 → 超人 → 彎手緩衝 → 撐地
    if (dv && !O18 && a.contactP && a.contactP.y != null && d > -0.1 && d < 0.14) { // 伸到最長的那一刻：拍面中心對準球
      const fc = this.faceRot ? -1 : 1, E = new THREE.Quaternion().setFromEuler(new THREE.Euler(fc * (dv.p || 0), this.yaw, dv.r ? fc * dv.side * dv.r : 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(YAXIS, this.faceRot + (dv.tw || 0))).invert(), bh = dv.lr > 0 ? -1 : 1; // 往左＝反手（手背那面）
      const P0 = { ...pose, lean: 0, tilt: 0, yaw: dv.cyw || 0, rU: arms.rU.clone(), rF: arms.rF.clone(), tw: 0, wY: -0.5, wZ: 0 }, F = this.faceFK(P0), tgt = new THREE.Vector3(a.contactP.x - rootPos.x, a.contactP.y - rootPos.y, a.contactP.z - rootPos.z).applyQuaternion(E);
      const R = this.armU + this.armF + 0.52, dl = tgt.distanceTo(F.sh); if (dl > R) tgt.sub(F.sh).multiplyScalar(R / dl).add(F.sh);
      const out = new THREE.Vector3(0, 0.6, -0.8 * a.side).applyQuaternion(E).normalize(), D = armDelta(P0, this.solveArm(P0, F.sh, tgt, out, null, false, false, bh), 1), w = d < 0 ? smooth(clampN((d + 0.1) / 0.08, 0, 1)) : 1 - smooth(clampN(d / 0.14, 0, 1));
      arms.rU = arms.rU.clone().lerp(D.rU, w).normalize(); arms.rF = arms.rF.clone().lerp(D.rF, w).normalize(); pose = { ...pose, tw: D.tw * w, wY: D.wY * w, wZ: D.wZ * w };
    }
    if (dv && dv.wrist) { const q = dv.wrist, m = (x, y) => (x || 0) + (y - (x || 0)) * q.w; pose = { ...pose, tw: m(pose.tw, q.tw), wY: m(pose.wY, q.wY), wZ: m(pose.wZ, q.wZ) }; }
    // 手臂也往球的方向伸一點（擊球那一刻手不會離球太遠或太偏，手腕才轉得到）
    const cp = a.contactP;
    if (H && !dv && PHI[hk] && dh < 0) { // 低球、還沒打到：整隻手伸直，從下往前上帶
      const P0 = H.P0, F = this.faceFK(P0), px = H.at.x + SH.x, pz = H.at.z + SH.z, py = H.y0 + H.s.y, near = clampN(-dh / 0.1, 0, 1);
      const at = { x: rootPos.x + (px - rootPos.x) * near, y: rootPos.y + (py - rootPos.y) * near, z: rootPos.z + (pz - rootPos.z) * near }, g = rotY(cb.x - at.x, cb.z - at.z, -th), tgt = new THREE.Vector3(g.x, cb.y - at.y, g.z);
      const R = this.armU + this.armF + 0.52, dl = tgt.distanceTo(F.sh); if (dl > R) tgt.sub(F.sh).multiplyScalar(R / dl).add(F.sh);
      const up = OUT_UP[hk], q = rotY(0, -Math.cos(up) * a.side, -th); H.x = this.solveArm(P0, F.sh, tgt, new THREE.Vector3(q.x, Math.sin(up), q.z).normalize(), H.x, false, true, BACK.has(hk) ? -1 : 1);
      const C = armDelta(P0, H.x, 1), f = C.rU.clone().add(C.rF); f.y = 0; if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
      let phi = !preOn && H.d0 < 0.16 ? H.phi0 * (1 - (1 - clampN(-dh / H.d0, 0, 1)) ** 1.6) : NETK.has(hk) ? (preOn ? Math.min(0.1, netPhi(Math.max(0.1, -dh))) : netPhi(-dh)) : phiAt(PHI[hk], -dh, preOn && !a.contactAuto);
      const el = Math.asin(clampN((F.sh.y - tgt.y) / Math.max(0.3, tgt.distanceTo(F.sh)), -1, 1)), room = Math.asin(clampN((at.y + F.sh.y - 0.1) / 1.0, 0, 1)); phi = clampN(phi, NETK.has(hk) ? -0.3 : 0, Math.max(0, Math.min(1.25, room) - el)); this.phi = phi; // 不要戳到地上
      const ax = YAXIS.clone().cross(f), T = { rU: C.rU.clone().applyAxisAngle(ax, phi), rF: C.rF.clone().applyAxisAngle(ax, phi), tw: C.tw || 0, wY: C.wY || 0, wZ: C.wZ || 0 };
      const TN = trkName(hk, a.swKey, false); if (TN) Object.assign(T, trkArm(TN, preOn ? Math.min(dh, -THOLD[TN]) : dh, this.yaw, C, smooth(clampN(1 + dh / 0.3, 0, 1)), T)); // 引拍逐格照骨架
      { // 手腕先扣住，最後一瞬間才放開；拍頭不要戳到地上
        const ck = COCK[hk], wt = preOn ? 1 : clampN(-dh / Math.max(0.05, Math.min(0.1, H.d0)), 0, 1), low = c => at.y + F.sh.y + T.rU.y * this.armU + T.rF.y * this.armF + (0.62 - RKD) * RACKET_AXIS.clone().applyQuaternion(handQ(T.rF, T.tw + ck[2] * c, T.wY + ck[0] * c, T.wZ + ck[1] * c)).y;
        let c = wt * (2 - wt); if (low(c) < 0.1) { let a0 = 0, b0 = c; for (let i = 0; i < 5; i++) { const m = (a0 + b0) / 2; if (low(m) < 0.1) b0 = m; else a0 = m; } c = a0; }
        T.tw += ck[2] * c; T.wY += ck[0] * c; T.wZ += ck[1] * c;
      }
      const LD = V88() && !TN && LEAD[hk]; if (LD) { // 手肘帶頭
        const b = LD[0] * (NETK.has(hk) ? smooth(clampN(-dh / LD[1], 0, 1)) : Math.min(1, -dh / LD[1]) ** 0.8) * clampN((at.y + F.sh.y - 0.55) / 0.3, 0, 1); // 球很低就少彎一點（拍頭才不會戳地）
        T.rU.applyAxisAngle(ax, -b * LD[2]); T.rF.applyAxisAngle(ax, NETK.has(hk) ? -b * 0.9 : b * (1 - LD[2])); // 放網：前臂抬著、拍頭先舉高；挑球：前臂垂著、拍頭在下面
      }
      const k = Math.max(1 - Math.exp(-dt * 11), clampN(dt / Math.max(1e-3, -dh), 0, 1) * (preOn ? 0 : 1)), A = armMix(this.armS || { rU: arms.rU, rF: arms.rF, tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 }, T, k);
      arms.rU = A.rU; arms.rF = A.rF; pose = { ...pose, tw: A.tw, wY: A.wY, wZ: A.wZ };
    } else if (H && !dv && !H.pre) { // 手臂：拍面中心剛好在球上
      if (!H.xDone) {
        const P0 = H.P0, F = this.faceFK(P0), near = d >= 0 ? 0 : clampN(-d / 0.1, 0, 1), px = H.at.x + SH.x, pz = H.at.z + SH.z, py = H.y0 + H.s.y;
        const at = { x: rootPos.x + (px - rootPos.x) * near, y: rootPos.y + (py - rootPos.y) * near, z: rootPos.z + (pz - rootPos.z) * near }; if (d >= 0) { H.xDone = true; P0.lean = pose.lean; P0.yaw = pose.yaw; P0.tilt = pose.tilt; }
        const g = rotY(cb.x - at.x, cb.z - at.z, -th), F1 = d >= 0 ? this.faceFK(P0) : F, tgt = new THREE.Vector3(g.x, cb.y - at.y, g.z);
        const R = this.armU + this.armF + 0.52, dl = tgt.distanceTo(F1.sh); if (dl > R) tgt.sub(F1.sh).multiplyScalar(R / dl).add(F1.sh);
        const bent = BENT_KINDS.has(kind) || (!PHI[kind] && dl < 0.88 - RKD); // 球離身體很近（撲球、發球）：手肘自然彎著打，不要硬伸直把手腕折掉
        const up = OUT_UP[kind], o = a.outV && d >= 0 && !NETK.has(kind) ? a.outV : { x: 0, y: Math.sin(up), z: -Math.cos(up) * a.side }, q = rotY(o.x, o.z, -th);
        H.x = O27 && kind === 'serveB' && V14813() ? [0, 0, 0, 0, 0, 0, 0, 0, 0] : this.solveArm(P0, F1.sh, tgt, new THREE.Vector3(q.x, o.y, q.z).normalize(), H.x, bent, false, BACK.has(kind) ? -1 : 1); if (d >= 0 && !BENT_KINDS.has(kind)) { /* 擊球那一格：拍面還偏很多就從頭重算一次，挑比較正的 */ const N = new THREE.Vector3(q.x, o.y, q.z).normalize(), sc = x => { const r = this.armFK(armDelta(P0, x, 1), F1.sh); return r.c.distanceTo(tgt) * 10 + 1 - r.n.dot(N) * (BACK.has(kind) ? -1 : 1); }; for (const x0 of [null, [0, 0, 0, 0, 0, 0, 1, 0, 0], [0, 0, 0, 0, 0, 0, -1, 0, 0]]) { if (sc(H.x) < 0.1) break; const y = this.solveArm(P0, F1.sh, tgt, N, x0, bent, false, BACK.has(kind) ? -1 : 1); if (sc(y) < sc(H.x) - 0.05) H.x = y; } } { const Q = armDelta(P0, H.x, 1); H.flex = Q.rU.angleTo(Q.rF); } H.res = this.armFK(armDelta(P0, H.x, 1), F1.sh).c.distanceTo(tgt); H.far = dl - R; // 測試用：反推剩多少、球比手臂長多少
      }
      const wh = (J0 || WHIPK.has(kind)) && !WOLD() && d < 0, wT = J0 || !s0 ? WHIP : clampN(-s0.d, 0.03, 0.13); if (wh && d > -wT) { const A = whip({ rU: arms.rU, rF: arms.rF, tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 }, armDelta(H.P0, H.x, 1), d, wT); arms.rU = A.rU; arms.rF = A.rF; pose = { ...pose, tw: A.tw, wY: A.wY, wZ: A.wZ }; }
      const D = armDelta({ rU: arms.rU, rF: arms.rF, tw: pose.tw, wY: pose.wY, wZ: pose.wZ }, H.x, wh ? 0 : bump(d, Math.min(0.2, H.d0), 0.22));
      arms.rU = D.rU; arms.rF = BENT_KINDS.has(kind) ? D.rF : wh ? D.rF : limFlex(D.rU, D.rF, flexLim(d, Math.max(FLEX0, H.flex))); pose = { ...pose, tw: D.tw, wY: D.wY, wZ: D.wZ };
      const END = PHI[kind] ? 0.42 : 0.34; // 收拍：從擊球那一刻的姿勢一路帶到收拍位置（先快後慢、不回頭），拍子才不會打完晃一下
      const FH = kind === 'serveB' && V14813() && a.lastKey !== 'sserve' ? FIN.serveH : FIN[kind];
      if (H.xDone && !H.C && FH) { // 收拍：從真正擊球的姿勢出發，經過 M 收到 E
        const C = armDelta(H.P0, H.x, 1), Fn = a.lastKey === 'push' && ['net', 'bnet', 'under', 'bunder'].includes(kind) ? (BACK.has(kind) ? FIN.bpush : FIN.push) : J0 && !AOLD() ? FIN.jump : V14815() && FIN.drop && DROPS.has(a.lastKey) && (kind === 'over' || kind === 'rth') ? FIN.drop : FH; H.C = { rU: C.rU, rF: C.rF, tw: C.tw || 0, wY: C.wY || 0, wZ: C.wZ || 0 }; let M = Fn.M, E = Fn.E;
        if (Fn.rel) { const s = C.rU.clone().add(C.rF); s.y = 0; s.normalize(); const ax = s.cross(YAXIS).normalize(), up = (w, a, b) => ({ ...H.C, rU: C.rU.clone().applyAxisAngle(ax, w * a), rF: C.rF.clone().applyAxisAngle(ax, w * b) }); M = up(Fn.rel, 0.5, 0.8); E = up(Fn.rel, 0.8, 1.4);
          if (V14815() && a.lastKey === 'cross') { const s2 = BACK.has(kind) ? -1 : 1, sw = (w, f) => { const o = up(w, 0.3, 1); o.rF.applyAxisAngle(YAXIS, s2 * f); return o; }; M = sw(0.02, 0.3); E = sw(0.05, 0.55); } // 勾對角（黃嘉欣「反手拍勾對角」dmSvLV8I8FA，CC BY）：手臂伸直停在低的地方，只有拍子往對角橫著帶過去（正手左右相反）
          if (V14814() && a.lastKey === 'spin') { const s2 = BACK.has(kind) ? -1 : 1, cut = (w, f) => { const o = up(w, 0.4, 1.7); o.rF.applyAxisAngle(YAXIS, s2 * f); return o; }; M = cut(Fn.rel * 0.7, 0.35); E = cut(Fn.rel, 0.6); } // 搓球（葉師傅教羽球「正手搓球」P47m0wuRDRQ，經作者同意）：拍面放平，從球的下面橫著切過去（反手左右相反）
        }
        this.fin = { ...Fn, nt: !!FIN.jump && Fn === FIN.jump, kind, t: a.swingT, C: H.C, M, E };
      }
      if (H.xDone && !H.C) H.C = { rU: arms.rU.clone(), rF: arms.rF.clone(), tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 };
      if (H.C && !FIN[kind] && d > 0 && d < END) {
        const E = swingPose(kind, END, from, lg, s0), C = H.C, u = 1 - (1 - d / END) ** 1.8, sl = (a, b) => { const an = a.angleTo(b), ax = a.clone().cross(b); return ax.lengthSq() < 1e-8 ? b.clone() : a.clone().applyAxisAngle(ax.normalize(), an * u); };
        if (E) { arms.rU = sl(C.rU, E.rU); arms.rF = sl(C.rF, E.rF); if (!BENT_KINDS.has(kind)) arms.rF = limFlex(arms.rU, arms.rF, flexLim(d, Math.max(FLEX0, H.flex))); pose.tw = C.tw + wrapA((E.tw || 0) - C.tw) * u; pose.wY = C.wY + ((E.wY || 0) - C.wY) * u; pose.wZ = C.wZ + ((E.wZ || 0) - C.wZ) * u; }
        const nm = O27 ? null : trkName(kind, a.lastKey, true); if (nm) { const A0 = { rU: arms.rU, rF: arms.rF, tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 }, A = armMix(A0, trkArm(nm, d, this.yaw, C, 1 - 0.7 * smooth(clampN(d / 0.28, 0, 1)), A0), 1 - smooth(clampN((d - Math.min(TEND[nm], 0.24)) / (0.1 + 0.3 * WD), 0, 1))); arms.rU = A.rU; arms.rF = A.rF; pose.tw = A.tw; } // 背後、胯下、發短球：收拍逐格
      }
    }
    const fi = this.fin; if (fi && (fi.t !== a.swingT || d >= fi.end || dv || (H && H.pre))) this.fin = null;
    else if (fi && d >= 0) { // 一氣呵成：擊球 → 收拍（先快後慢）→ 停一下 → 慢慢放下來
      const u = 1 - (1 - clampN(d / fi.tE, 0, 1)) ** (fi.pw && !WOLD() ? fi.pw : 1.8); let A = armMix(armMix(fi.C, fi.M, u), armMix(fi.M, fi.E, u), u);
      const fn = fi.nt ? null : trkName(fi.kind, a.lastKey, true); if (fn) A = armMix(A, trkArm(fn, d, this.yaw, fi.C, 1 - 0.7 * smooth(clampN(d / 0.28, 0, 1)), A), 1 - smooth(clampN((d - TEND[fn]) / (0.15 + 0.3 * WD), 0, 1))); // 收拍逐格照骨架
      if (d > fi.hold) A = armMix(A, { rU: arms.rU, rF: arms.rF, tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 }, smooth((d - fi.hold) / (fi.end - fi.hold)));
      arms.rU = A.rU; arms.rF = A.rF; pose = { ...pose, tw: A.tw, wY: A.wY, wZ: A.wZ };
    }
    const aimOn = RO() && sp && !dv && cp && cp.y != null && AIM_KINDS.has(kind) && d > -0.17 && d < 0.09;
    const aimW = !aimOn ? 0 : d < -0.02 ? smooth(clampN((d + 0.17) / 0.15, 0, 1)) : 1 - smooth(clampN((d + 0.02) / 0.11, 0, 1));
    let qBody = null, shW = null;
    if (aimOn) {
      qBody = qY.setFromAxisAngle(YAXIS, this.yaw + this.faceRot).clone(); // 身體座標 → 世界
      shW = new THREE.Vector3(); B.rU.getWorldPosition(shW);
      const toBall = new THREE.Vector3(cp.x - shW.x, cp.y - shW.y, cp.z - shW.z).applyQuaternion(qBody.clone().invert()).normalize();
      arms.rU.lerp(toBall, 0.2 * aimW).normalize(); arms.rF.lerp(toBall, 0.35 * aimW).normalize();
    }
    this.wr = { kind: H ? H.kind : kind, d: H ? dh : d, wY: pose.wY || 0, wZ: pose.wZ || 0, tw: pose.tw || 0, pr: pronOf({ rU: arms.rU, rF: arms.rF, tw: pose.tw || 0 }) }; // 測試用
    this.armS = { rU: arms.rU.clone(), rF: arms.rF.clone(), tw: pose.tw || 0, wY: pose.wY || 0, wZ: pose.wZ || 0 };
    this.aimChain(B.rU, B.rF, B.rH, REST_R_ARM, arms.rU, arms.rF, chestQ, false, pose.tw || 0);
    B.rH.rotation.set(0, pose.wY || 0, pose.wZ || 0); // 手腕：扣腕／甩腕
    // 拍頭找球：擊球前後一瞬間，手腕轉向讓拍頭真的打到球（低球手腕往下壓、高球往上翹）
    // 原本手腕只照關鍵格擺，拍子和前臂的夾角整個揮拍都差不多（實測 41～47°），挑球時拍頭還停在球上方 30 公分
    if (aimOn) {
      const w = aimW, sh = shW;
      const hand = sh.clone().add(arms.rU.clone().multiplyScalar(this.armU).add(arms.rF.clone().multiplyScalar(this.armF)).applyQuaternion(qBody));
      const tgt = new THREE.Vector3(cp.x - hand.x, cp.y - hand.y, cp.z - hand.z).applyQuaternion(qBody.clone().invert());
      const near = clampN((tgt.length() - 0.15) / 0.25, 0, 1); // 球已經在手邊（站太近）：手腕不硬轉（不然拍子會翻起來）
      if (near > 0) {
        // 只用手腕真的會動的兩個方向：前後扣（wZ，約 ±75°）、往拇指側／小指側（wY，拇指側約 25°、小指側約 40°）
        // 拍子方向 a＝RACKET_AXIS；在前臂座標裡要 Ry(wY)·Rz(wZ)·a 指向球
        // 不夠的話前臂再內旋／外旋一點（dt，最多約 ±70°）：三個角度一起找「手腕最省力」的組合
        const armQ = chestQ.clone().multiply(B.rU.quaternion).multiply(B.rF.quaternion);
        const t0 = tgt.normalize().applyQuaternion(armQ.clone().invert()); // 前臂座標裡，球在手的哪個方向
        const c = -RACKET_AXIS.x, s = RACKET_AXIS.z;
        let best = null;
        for (let dt = -1.2; dt <= 1.21; dt += 0.1) {
          const cs = Math.cos(dt), sn = Math.sin(dt), ty = t0.y * cs - t0.z * sn, tz = t0.y * sn + t0.z * cs; // 前臂多轉 dt 之後，球的方向
          const r = -ty / c, over = Math.max(0, Math.abs(r) - 1);
          const wZ = Math.asin(clampN(r, -1, 1));
          let wY = Math.atan2(t0.x, tz) - Math.atan2(-c * Math.cos(wZ), s);
          wY = Math.atan2(Math.sin(wY), Math.cos(wY));
          const exY = Math.max(0, wY - 0.45, -0.7 - wY), exZ = Math.max(0, Math.abs(wZ) - 1.3);
          const cost = wY * wY + 0.6 * wZ * wZ + 0.5 * dt * dt + 12 * (exY * exY + exZ * exZ + over * over);
          if (!best || cost < best.cost) best = { cost, dt, wY: clampN(wY, -0.7, 0.45), wZ: clampN(wZ, -1.3, 1.3) };
        }
        this.__aim = { kind, d, ...best }; // 測試用
        const k = w * near;
        if (Math.abs(best.dt) > 0.01) this.aimChain(B.rU, B.rF, B.rH, REST_R_ARM, arms.rU, arms.rF, chestQ, false, (pose.tw || 0) + best.dt * k);
        B.rH.rotation.set(0, (pose.wY || 0) * (1 - k) + best.wY * k, (pose.wZ || 0) * (1 - k) + best.wZ * k);
      }
    }
    this.aimChain(B.lU, B.lF, B.lH, REST_L_ARM, arms.lU, arms.lF, chestQ, false, pose.ltw || 0); // ltw：非持拍手前臂轉（手心朝哪）
    B.lH.rotation.set(0, 0, -0.15);
    for (const [n, c] of this.fingers) n.rotation.set(0, 0, c);
    for (const [n, c] of this.thumbs) n.rotation.set(0, -0.6 * c, 0.25 * c);
    const hipsQ = B.hips.quaternion.clone();
    const fwdM = new THREE.Vector3(0, 0, 1);
    this.aimLeg(B.rT, B.rS, B.rFt, legs.rT, legs.rS, legs.rB || fwdM, hipsQ, this.footYaw.R - pvY, this.footPitch.R);
    this.aimLeg(B.lT, B.lS, B.lFt, legs.lT, legs.lS, legs.lB || fwdM, hipsQ, this.footYaw.L - pvY, this.footPitch.L);

    // 頭和眼睛一直看著球
    if (an.look && B.head) {
      const dx = an.look.x - a.pos.x, dz = an.look.z - a.pos.z, dy = an.look.y - 1.5;
      const m = rotY(dx, dz, -th);
      const hy = clampN(Math.atan2(m.x, m.z) - pose.yaw, -1.2, 1.2);
      const pitch = clampN(Math.atan2(dy, Math.hypot(m.x, m.z)), -0.5, 1.1);
      B.head.rotation.set(-pitch * 0.55, hy * 0.55, 0);
      if (B.neck) { B.neck.rotation.x -= pitch * 0.3; B.neck.rotation.y += hy * 0.4; }
    }
    if (dv && !O22 && !dv.r && B.neck && B.head) this.diveHead(dv, a, th);
    // 平滑：上半身姿勢之間不要用跳的；只有擊球前後一瞬間保持俐落
    const crisp = sp && (Math.abs(d) < 0.1 || (KINDS[kind] && KINDS[kind].drop && d > -0.16 && d < 0.1));
    const onP = H && PHI[hk] && !dv; this.pk = !onP ? 0 : dh >= 0 || O23 ? 1 : Math.min(1, (this.pk || 0) + dt / Math.min(0.12, Math.max(dt, -dh * 0.6))); // 開始對準球：慢慢跟緊（以前擊球前 0.3 秒一格就全部套用，拍頭會跳 20 公分）
    const k0 = 1 - Math.exp(-dt * 16), k = RO() ? (crisp || this.settled === undefined ? 1 : k0) : this.settled === undefined ? 1 : onP ? Math.max(k0, this.pk) : sp ? Math.max(k0, smooth(clampN((0.2 - Math.abs(d)) / 0.12, 0, 1))) : k0; // 慢慢變俐落（以前到擊球前 0.1 秒才一下子跟上，會跳）
    const kd = dv && !O22 && t - a.dive.t0 < 0.13 ? (() => { const S = x => smooth(clampN(x / 0.13, 0, 1)), e = t - a.dive.t0; return clampN((S(e) - S(e - dt)) / Math.max(1e-3, 1 - S(e - dt)), 0, 1); })() : k; // 魚躍起跳：0.13 秒慢慢接過去
    const headOn = V88() && an.look && B.head && B.neck && !dv; if (!headOn) this.hd = null;
    this.smoothBones.forEach((n, i) => { if (headOn && (n === B.neck || n === B.head)) return; const tgt = n.quaternion.clone(); n.quaternion.copy(prevQ[i]).slerp(tgt, kd); });
    if (headOn) this.headMove(an, a, d, sp, th, dt, pose);
    this.root.position.set(rootPos.x, rootPos.y, rootPos.z);
    // 魚躍：整個人往前倒（繞身體左右軸轉）
    const face = this.faceRot > 1 ? -1 : 1;
    this.root.rotation.set(face * (dv ? dv.p : 0), this.yaw, dv && dv.r ? face * dv.side * dv.r : 0, 'YXZ');
    this.vrm.scene.rotation.y = this.faceRot + (this.v0 ? Math.PI : 0) + (dv && dv.s ? dv.side * dv.s : 0) + ((dv && dv.tw) || 0); // 側撲落地後沿身體長軸翻到背上
    this.skirtGuard(dv, dt, legs);
    const G = this.stage; // 「球員」分頁的展示：站在固定位置、轉到指定角度（要在頭髮、裙子的物理之前轉，不然會甩歪）
    if (G) { this.root.position.set(G.x, rootPos.y + (G.y || 0), G.z); this.root.rotation.set(0, G.yaw, 0);
      const dy = (G.yaw - (this.stageYaw ?? G.yaw)) * 0.85; this.stageYaw = G.yaw; // 用手指轉的時候，頭髮跟著身體轉 85%，只留一點點甩動
      if (dy) for (const j of this.vrm.springBoneManager?.joints || []) for (const t of [j._currentTail, j._prevTail]) if (t) { const x = t.x - G.x, z = t.z - G.z, c = Math.cos(dy), s = Math.sin(dy); t.x = G.x + x * c + z * s; t.z = G.z - x * s + z * c; }
    } else this.stageYaw = undefined;
    this.flipV0(); // 算完換成舊版方向給模型用
    if (this.settled !== !!G) { // 第一次出現、切換展示：頭髮和裙子直接歸位，不要從反方向掉下來
      this.settled = !!G; this.vrm.humanoid.update(); this.root.updateMatrixWorld(true); this.vrm.springBoneManager?.reset();
      for (let i = 0; i < 30; i++) this.vrm.update(1 / 30);
    }
    this.vrm.update(dt); this.skirtHold();
  }

  // 腿：大腿、小腿都指向 IK 算出的方向，而且正面朝膝蓋彎的方向；腳掌平貼地面、腳尖朝 footYaw
  aimLeg(upper, lower, foot, dirT, dirS, bend, parentQ, footYaw, footPitch) {
    const wU = basisQ(dirT, bend, qA);
    upper.quaternion.copy(parentQ).invert().multiply(wU);
    const wF = basisQ(dirS, bend, qB);
    lower.quaternion.copy(wU).invert().multiply(wF);
    foot.quaternion.copy(wF).invert().multiply(qT.copy(parentQ)).multiply(qY.setFromAxisAngle(YAXIS, footYaw || 0));
    if (footPitch) foot.quaternion.multiply(qY.setFromAxisAngle(XAXIS, footPitch));
  }

  // 進、出魚躍：從上一格髖部和腳真正的位置接過來（以前站好的那一格腳會瞬間跳 30～40 公分）；出來時腳抬起來走一小步回去
  diveJoin(dv, a, t, th, rootPos, legs) {
    const on = !!dv; if (this.djOn === undefined) this.djOn = on; const hy = this.hipOff.R.y, W = (x, y, z) => new THREE.Vector3(x, y, z);
    const E = new THREE.Quaternion().setFromAxisAngle(YAXIS, th); if (dv) E.multiply(new THREE.Quaternion().setFromAxisAngle(XAXIS, dv.p)).multiply(new THREE.Quaternion().setFromAxisAngle(YAXIS, dv.tw || 0)); const Ei = E.clone().invert();
    const root = W(rootPos.x, rootPos.y, rootPos.z), hip = W(0, hy, 0).applyQuaternion(E).add(root), hs = { r: this.hipOff.R, l: this.hipOff.L }, foot = s => hs[s].clone().addScaledVector(legs[s + 'T'], this.L1).addScaledVector(legs[s + 'S'], this.L2).applyQuaternion(E).add(root), F = { r: foot('r'), l: foot('l') };
    const save = () => { const g = v => v.clone().applyQuaternion(E); this.djL = { t, hip: W(0, hy, 0).applyQuaternion(E).add(root), r: foot('r'), l: foot('l'), kr: g(legs.rT), kl: g(legs.lT) }; }, Z = this.djL;
    if (on && !globalThis.__v1560 && this.feet && dv.n > 121) for (const f of ['R', 'L']) { const q = F[f === 'R' ? 'r' : 'l']; this.setFoot(f, q.x, q.z, th); } // 起身時記住腳真的踩在哪：等一下走路、回位從這裡邁步（2027-01-02 使用者：救完球起來走路腳怪怪的；以前記的是撲之前的位置，交接時兩腳一起飄過去）
    if (on !== this.djOn) { this.djOn = on; const H = Z && Z.hip.clone().sub(hip); this.dj = Z && t - Z.t < 0.1 && H.length() < 0.7 && !this.stage ? { t: Z.t, T: on ? 0.12 : 0.3, up: on ? 0 : 1, H, r: Z.r.clone().sub(F.r), l: Z.l.clone().sub(F.l), kr: Z.kr, kl: Z.kl } : null; }
    const q = this.dj; if (!q) return save(); const u = (t - q.t) / q.T; if (u >= 1 || u < 0) { this.dj = null; return save(); }
    const k = 1 - smooth(u); rootPos.x += q.H.x * k; rootPos.y += q.H.y * k; rootPos.z += q.H.z * k; root.set(rootPos.x, rootPos.y, rootPos.z);
    for (const s of ['r', 'l']) { const O = q[s], T = F[s].clone().addScaledVector(O, k); if (q.up) T.y += Math.sin(Math.PI * u) * Math.min(0.09, Math.hypot(O.x, O.z) * 0.3); T.y = Math.max(T.y, this.ankleY); const [a1, a2] = ik2(hs[s], T.sub(root).applyQuaternion(Ei), this.L1, this.L2, q['k' + s].clone().applyQuaternion(Ei).lerp(legs[s + 'T'], 1 - k).normalize()); legs[s + 'T'] = a1; legs[s + 'S'] = a2; } // 膝蓋方向也慢慢換
    save();
  }
  // 魚躍的頭（影片）：脖子只跟著身體倒三成多，全程抬頭；臉從朝網慢慢轉到朝撲的方向，不是垂著看地板
  diveHead(dv, a, th) {
    const B = this.b, D = a.dive, ax = (v, r) => new THREE.Quaternion().setFromAxisAngle(v, r), n = dv.n, net = th - this.yaw, w = 1 - smooth(clampN((n - 146) / 10, 0, 1)); if (w <= 0) return;
    const y0 = D.y0 || 0, hy = dv.lr ? net + y0 + (D.yaw - y0) * 0.88 * smooth(clampN((n - 75) / 11, 0, 1)) : th;
    const X = new THREE.Vector3(1, 0, 0).applyQuaternion(ax(YAXIS, th)), want = ax(X, dv.p * 0.35).multiply(ax(YAXIS, hy)).multiply(ax(XAXIS, 0.05));
    const body = ax(YAXIS, th).multiply(ax(XAXIS, dv.p)).multiply(ax(YAXIS, dv.tw || 0)); for (const b of [B.hips, B.spine, B.chest, B.upperChest]) if (b) body.multiply(b.quaternion);
    const rel = body.invert().multiply(want), I = new THREE.Quaternion(), ang = I.angleTo(rel); if (ang > 1.2) rel.copy(I.clone().slerp(rel, 1.2 / ang));
    const nk = I.clone().slerp(rel, 0.45), hd = nk.clone().invert().multiply(rel); B.neck.quaternion.slerp(nk, w); B.head.quaternion.slerp(hd, w);
  }
  // 頭（2026-12-31 使用者：頭的擺動也很重要）：照影片量到的規律
  // 1. 身體轉，頭不跟著轉（臉一直朝球）；2. 擊球前後臉停在擊球點，打完約 0.15 秒才抬起來找球；3. 轉頭有慣性，不會一格就甩過去；4. 頭只負責大部分，剩下是眼睛
  headMove(an, a, d, sp, th, dt, pose) {
    const B = this.b, c = a.contactP, near = sp && c && c.y != null ? (d < 0 ? smooth(clampN((d + 0.12) / 0.12, 0, 1)) : 1 - smooth(clampN((d - 0.1) / 0.14, 0, 1))) : 0;
    const L = near > 0 ? { x: an.look.x + (c.x - an.look.x) * near, y: an.look.y + (c.y - an.look.y) * near, z: an.look.z + (c.z - an.look.z) * near } : an.look;
    const dx = L.x - a.pos.x, dz = L.z - a.pos.z, h = Math.hypot(dx, dz), ey = 1.5 - (pose.drop || 0);
    let ty = Math.atan2(dx, dz), tp = Math.atan2(L.y - ey, Math.max(0.45, h)); const S = this.hd || (this.hd = { y: ty, p: tp * 0.7, vy: 0, vp: 0 });
    if (h < 0.35) ty = S.y; // 球就在頭頂：不要左右亂轉
    ty = th + wrapA(ty - th) * 0.92; tp = clampN(tp * (tp > 0 ? 0.72 : 0.6), -0.5, 0.75);
    const w = sp && d > 0.05 ? 13 : 18, n = Math.max(1, Math.ceil(dt * 120)), h1 = dt / n; // 彈簧（不會過頭）
    for (let i = 0; i < n; i++) { S.vy += (w * w * wrapA(ty - S.y) - 2 * w * S.vy) * h1; S.y += S.vy * h1; S.vp += (w * w * (tp - S.p) - 2 * w * S.vp) * h1; S.p += S.vp * h1; }
    S.vy = clampN(S.vy, -9, 9); S.vp = clampN(S.vp, -7, 7);
    const Q = new THREE.Quaternion(); for (const n of [B.hips, B.spine, B.chest, B.upperChest]) if (n) Q.multiply(n.quaternion);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(Q), cy = Math.atan2(f.x, f.z), ry = clampN(wrapA(S.y - th - cy), -1.25, 1.25); // 脖子最多轉 70 度
    const roll = clampN(-(pose.tilt || 0) * 0.35 - S.vy * 0.02 - ry * 0.1, -0.2, 0.2); // 轉頭時頭微微歪過去
    const rel = Q.invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-S.p, cy + ry, roll, 'YXZ'))), I = new THREE.Quaternion();
    const nk = I.clone().slerp(rel, 0.42); B.neck.quaternion.copy(nk); B.head.quaternion.copy(nk.invert().multiply(rel));
  }
  aimChain(upper, lower, end, rest, dirU, dirF, parentQ, flatEnd, twist, footYaw, footPitch) {
    const wU = qA.setFromUnitVectors(rest, dirU);
    upper.quaternion.copy(parentQ).invert().multiply(wU);
    const wF = qB.setFromUnitVectors(rest, dirF);
    if (twist) wF.premultiply(qT.setFromAxisAngle(dirF, twist)); // 前臂內旋／外旋
    lower.quaternion.copy(wU).invert().multiply(wF);
    if (end && flatEnd) { // 腳掌平貼地面、腳尖朝 footYaw
      end.quaternion.copy(wF).invert().multiply(qT.copy(parentQ)).multiply(qY.setFromAxisAngle(YAXIS, footYaw || 0));
      if (footPitch) end.quaternion.multiply(qY.setFromAxisAngle(XAXIS, footPitch)); // 腳跟抬起（蹬地）
    }
  }
}
