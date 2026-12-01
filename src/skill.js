// 絕招（企劃 §13.6，2026-12-01 使用者要求）：能力自己的點數 15 有小特效、20 覺醒；覺醒的選 2 個帶上場。純邏輯，不碰畫面
// 氣：自動和手按共用，所以兩種發動方式一樣強
export const AWAKE = 20, SMALL = 15, SLOTS = 2;
export const SKILLS = { // d＝什麼時候發動、up＝自己加成、dn＝對手削減
  spd: { t: '疾風', cost: 40, col: '#7ad7f0', d: '這一球要跑 2.5 公尺以上時發動', up: '這一分步子 +9%', dn: '你救到球後，對手下一拍落點亂 40%' },
  pow: { t: '雷霆', cost: 50, col: '#5aa8ff', d: '完美的殺球或跳殺時發動', up: '這記殺球再快 8%', dn: '麻痺：回這一拍品質降一級，之後 2 拍步子 −12%' },
  tec: { t: '幻影', cost: 40, col: '#c79bff', d: '完美的吊球、放網、搓球、勾對角時發動', up: '接下來 2 拍落點誤差減半', dn: '迷惑：慢 0.16 秒起動，這一拍不能打假動作' },
  sta: { t: '不倒', cost: 75, col: '#5ad08a', d: '體力低於 20 時發動，每局一次（要開體力）', up: '體力回 25，3 分內消耗 −30%', dn: '焦躁：到下一分結束，體力多扣 30%' },
  rea: { t: '心眼', cost: 40, col: '#ffcf5a', d: '對手殺球時發動', up: '慢動作 0.2 秒、這一分反應快 40 毫秒、不受停頓騙', dn: '看穿：這記殺球慢 12%' },
  jmp: { t: '滯空', cost: 50, col: '#ffffff', d: '跳殺時發動', up: '空中多停 0.1 秒、落點淺 20 公分、打得到的高度 +10 公分', dn: '壓制：接這記殺球，伸拍短 18%' },
};
export const IDS = Object.keys(SKILLS);
export const QI = { hit: 4, perfect: 8, win: 5, lose: 10, max: 100 };
export const awake = (pts, k) => (Number((pts || {})[k]) || 0) >= AWAKE;
export const level = (pts, k) => { const v = Number((pts || {})[k]) || 0; return v >= AWAKE ? 2 : v >= SMALL ? 1 : 0; };
export const clean = (sk, pts) => [...new Set(Array.isArray(sk) ? sk : [])].filter(k => SKILLS[k] && awake(pts, k)).slice(0, SLOTS); // 沒覺醒、重複、超過 2 個的去掉
export const addQi = (q, d) => Math.max(0, Math.min(QI.max, q + d));
