// 主審：坐在裁判椅上的立體人物。坐姿、手勢照世界羽聯的裁判手冊（ITTO 5.3～5.8、Umpires' Manual Level 2 第 3.5、3.7 節）：
//   坐直、兩腿併攏、手放在桌板上；來回時頭只小幅跟球；得分先在平板記分再報分；開場右手、左手依序平伸（略朝下）介紹兩邊；有人挑戰＝左手高舉過頭
//   「換發球」照規定只用講的，沒有手勢。動作是照規定和手冊照片擺的，不是從影片抓的骨架。
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize(), cl = (v, a, b) => Math.min(b, Math.max(a, v));
// 手臂方向 [上臂, 前臂]：x＝往外、y＝往上、z＝往前
const ARM = { rest: [V(0.16, -1, 0.34), V(-0.34, 0.06, 1)], out: [V(1, -0.10, 0.32), V(1, -0.16, 0.22)], up: [V(0.22, 1, 0.06), V(-0.04, 1, 0.08)], tap: [V(0.08, -1, 0.62), V(-0.42, 0.02, 1)] };
const TAP = { start: 3.0, point: 1.9, challenge: 2.6, end: 2.4 };
export async function makeUmpire(load, toon) {
  const g = await load(), B = {}; let mesh = null; g.scene.traverse(o => { if (o.isBone || o.name.startsWith('J_Bip')) B[o.name.slice(6)] = o; if (o.isMesh) mesh = o; });
  const map = mesh.material.map; map.anisotropy = 4; mesh.material = toon(0xffffff); Object.assign(mesh.material, { map, alphaTest: 0.45, side: THREE.DoubleSide }); mesh.material.userData.outlineParameters = { visible: false }; mesh.frustumCulled = false; mesh.castShadow = true;
  const root = new THREE.Group(); root.add(g.scene); g.scene.updateMatrixWorld(true); const wp = n => B[n].getWorldPosition(new THREE.Vector3()), k = 1.43 / wp('C_Neck').y, hip = wp('C_Hips').multiplyScalar(k); g.scene.scale.setScalar(k); g.scene.position.set(-hip.x, -hip.y, -hip.z); // 原點＝髖
  const sx = Math.sign(B.L_LowerArm.position.x), rest = (n) => B[n].position.clone().normalize(), inv = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), d = new THREE.Vector3();
  const S = { L: { s: sx, u: ARM.rest[0].clone(), f: ARM.rest[1].clone() }, R: { s: -sx, u: ARM.rest[0].clone(), f: ARM.rest[1].clone() } };
  const fwd = Math.sign(-1); // 模型面向 -z
  B.L_UpperLeg.rotation.x = B.R_UpperLeg.rotation.x = 1.50; B.L_LowerLeg.rotation.x = B.R_LowerLeg.rotation.x = -1.42; B.L_UpperLeg.rotation.y = 0.05 * sx * -1; B.R_UpperLeg.rotation.y = 0.05 * sx;
  for (const s of ['L', 'R']) for (const f of ['Index', 'Middle', 'Ring', 'Little']) for (const i of [1, 2, 3]) { const b = B[`${s}_${f}${i}`]; if (b) b.rotation.z = -S[s].s * 0.16; }
  let ev = null, t0 = 0, last = 0, yaw = 0, pit = 0.05, side = 1;
  const api = { root, on(type, o = {}) { ev = { type, t: -1, ...o }; if (o.side) side = o.side; }, ev: () => ev,
    tick(t, ball) { const dt = cl(t - last, 0, 0.1); last = t; if (ev && ev.t < 0) ev.t = t; const e = ev && t - ev.t < TAP[ev.type] ? ev : (ev = null), a = e ? t - e.t : 0; let L = ARM.rest, R = ARM.rest, ty = null, tp = 0.04, tap = 0;
      if (e) { if (e.type === 'start') { if (a < 1.35) { R = ARM.out; ty = -0.75; tp = 0.12; } else if (a > 1.5 && a < 2.8) { L = ARM.out; ty = 0.75; tp = 0.12; } }
        else if (e.type === 'challenge') { L = ARM.up; ty = 0; tp = -0.02; }
        else if (a > 0.3 && a < 1.05) { R = ARM.tap; ty = -0.06; tp = 0.52; tap = Math.sin(cl((a - 0.55) / 0.28, 0, 1) * Math.PI) * 0.10; } // 先在平板記分
        else if (a >= 1.05) { ty = side * 0.5; tp = 0.10 + 0.07 * Math.sin(cl((a - 1.15) / 0.5, 0, 1) * Math.PI); } } // 抬頭看發球的那邊、報分
      if (ty === null && ball) { root.worldToLocal(d.copy(ball)); ty = cl(Math.atan2(d.x * sx, Math.max(0.6, -d.z)) * 0.62, -0.72, 0.72); tp = cl(Math.atan2(0.62 - d.y, Math.hypot(d.x, d.z)) * 0.5, -0.22, 0.34); } // 小幅度轉頭，其他靠眼角餘光
      const h = 1 - Math.exp(-dt * 6.5), m = 1 - Math.exp(-dt * 7.5); yaw += ((ty ?? 0) - yaw) * h; pit += (tp - pit) * h;
      const hy = yaw * sx * -1; B.C_Head.rotation.set(-pit * 0.65, hy * 0.62, 0); B.C_Neck.rotation.set(-pit * 0.35, hy * 0.30, 0); B.C_Spine.rotation.set(0.03 + 0.006 * Math.sin(t * 1.5), hy * 0.05, 0); B.C_UpperChest.rotation.set(0.008 * Math.sin(t * 1.5), hy * 0.06, 0);
      for (const [n, A] of [['L', L], ['R', R]]) { const s = S[n]; s.u.lerp(A[0], m).normalize(); s.f.lerp(A[1], m).normalize(); const w = v => d.set(v.x * s.s, v.y, -v.z).clone();
        const du = w(s.u), df = w(s.f); if (n === 'R' && tap) df.y -= tap; df.normalize(); q1.setFromUnitVectors(rest(n + '_LowerArm'), du); q2.setFromUnitVectors(rest(n + '_Hand'), df); inv.copy(q1).invert(); B[n + '_UpperArm'].quaternion.copy(q1); B[n + '_LowerArm'].quaternion.copy(inv.multiply(q2)); } } };
  return api;
}
