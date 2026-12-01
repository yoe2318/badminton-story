// 絕招（企劃 §13.6，2026-12-01 使用者要求）：能力自己的點數 15 有小特效、20 覺醒；覺醒的選 2 個帶上場。純邏輯，不碰畫面
// 氣：自動和手按共用，所以兩種發動方式一樣強
export const AWAKE = 20, SMALL = 15, SLOTS = 2;
export const SKILLS = {
  spd: { t: '疾風', cost: 30, col: '#7ad7f0', fx: '快跑時帶起風線和殘影', d: '這一球要跑 2.5 公尺以上：這一趟步子快 6%' },
  pow: { t: '雷霆', cost: 40, col: '#5aa8ff', fx: '殺球帶電光，落地有震波', d: '完美的殺球或跳殺：對手回這一拍的品質降一級' },
  tec: { t: '幻影', cost: 30, col: '#c79bff', fx: '球的尾巴閃亮點', d: '完美的吊球，或跑到位的放網、搓球、勾對角：對手慢 0.08 秒起動' },
  sta: { t: '不倒', cost: 60, col: '#5ad08a', fx: '身上升起一圈綠光', d: '體力低於 20：回 25，每局最多一次' },
  rea: { t: '心眼', cost: 30, col: '#ffcf5a', fx: '畫面邊緣暗一下，落點圈亮起來', d: '對手殺球：慢動作 0.15 秒，停頓假動作騙不到你' },
  jmp: { t: '滯空', cost: 40, col: '#ffffff', fx: '起跳有羽毛飄落', d: '跳殺：空中多停 0.1 秒，落點淺 20 公分' },
};
export const IDS = Object.keys(SKILLS);
export const QI = { hit: 4, perfect: 8, win: 5, lose: 10, max: 100 };
export const awake = (pts, k) => (Number((pts || {})[k]) || 0) >= AWAKE;
export const level = (pts, k) => { const v = Number((pts || {})[k]) || 0; return v >= AWAKE ? 2 : v >= SMALL ? 1 : 0; };
export const clean = (sk, pts) => [...new Set(Array.isArray(sk) ? sk : [])].filter(k => SKILLS[k] && awake(pts, k)).slice(0, SLOTS); // 沒覺醒、重複、超過 2 個的去掉
export const addQi = (q, d) => Math.max(0, Math.min(QI.max, q + d));
