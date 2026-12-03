// 每日練習（企劃 §13.17，2026-12-04）：純規則，不碰畫面
// 存的東西：days＝{ '2026-12-04': { ids: [三個任務], sw: 1＝今天換過, d: { 任務 id: 1 } } }。遊戲幣、經驗都從這裡算，不另外存。
// 舊的日子不刪（一天幾十個字，一年也才十幾 KB），刪了會讓算出來的遊戲幣變少。
export const TASKS = [
  { id: 'game2', tier: 0, key: 'game', n: 2, t: '打完 2 局' },
  { id: 'lesson1', tier: 0, key: 'lesson', n: 1, t: '新手訓練上 1 課', need: 'lesson' },
  { id: 'mach30', tier: 0, key: 'mach', n: 30, t: '發球機打 30 球' },
  { id: 'fancy1', tier: 0, key: 'fancy', n: 1, t: '打出 1 次花式' },
  { id: 'win1', tier: 1, key: 'win', n: 1, t: '贏 1 場比賽' },
  { id: 'smash5', tier: 1, key: 'smash', n: 5, t: '殺球得 5 分' },
  { id: 'drop3', tier: 1, key: 'drop', n: 3, t: '吊球得 3 分' },
  { id: 'net3', tier: 1, key: 'net', n: 3, t: '網前得 3 分' },
  { id: 'perf10', tier: 1, key: 'perf', n: 10, t: '打出 10 次完美' },
  { id: 'ret5', tier: 2, key: 'ret', n: 5, t: '接起 5 次殺球' },
  { id: 'rally15', tier: 2, key: 'rally', n: 1, t: '打出 15 拍以上的來回' },
  { id: 'skill1', tier: 2, key: 'skill', n: 1, t: '發動 1 次絕招', need: 'skill' },
];
export const BY = Object.fromEntries(TASKS.map(x => [x.id, x]));
export const TIER_T = ['簡單', '普通', '稍難'];
export const COIN = 50, XP = 30, ALL_BONUS = 50, WEEK_BONUS = 300, WEEK = 7;
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // 手機當地時間
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pool = (tier, ok) => TASKS.filter(x => x.tier === tier && (!x.need || ok[x.need]));
// 今天的三個任務：用日期決定（兩支手機一樣）；ok＝{ lesson: 還有課沒上, skill: 有覺醒的絕招 }
export function pick(date, ok) { return [0, 1, 2].map(tier => { const P = pool(tier, ok); return P[hash(date + ':' + tier) % P.length].id; }); }
// 換一個：同難度的下一個（跳過今天已經有的）
export function swapTo(date, ids, slot, ok) {
  const P = pool(BY[ids[slot]].tier, ok).filter(x => !ids.includes(x.id));
  return P.length ? P[hash(date + ':sw' + slot) % P.length].id : ids[slot];
}
const doneN = D => Math.min(3, Object.keys((D && D.d) || {}).length); // 那天做完的（另一支手機做完、這支換掉的也算），最多 3 個
export const full = D => doneN(D) >= 3;
const prevDay = s => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() - 1); return today(d); };
// 從某天往回數，連續全部做完幾天（含那天）
export function streakAt(days, date) { let n = 0, s = date; while (full(days[s])) { n++; s = prevDay(s); } return n; }
// 現在的連續天數：今天做完就從今天算，還沒做完就從昨天算（今天還有機會）
export const streak = (days, date = today()) => (full(days[date]) ? streakAt(days, date) : streakAt(days, prevDay(date)));
export function totals(days) { // 全部日子給的遊戲幣、經驗
  let coin = 0, xp = 0, fullN = 0, best = 0;
  for (const s of Object.keys(days || {}).sort()) {
    const D = days[s], n = Math.min(3, doneN(D));
    coin += n * COIN; xp += n * XP;
    if (n >= 3) { coin += ALL_BONUS; fullN++; const k = streakAt(days, s); best = Math.max(best, k); if (k % WEEK === 0) coin += WEEK_BONUS; }
  }
  return { coin, xp, fullN, best };
}
// 兩邊合併（雲端）：做完的合起來；任務以換過的那邊為準，都沒換過就用先有的那邊（a）
export function merge(a, b) {
  const o = {};
  for (const s of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const A = (a || {})[s], B = (b || {})[s];
    if (!A || !B) { o[s] = JSON.parse(JSON.stringify(A || B)); continue; }
    const base = !A.sw && B.sw ? B : A;
    o[s] = { ids: [...(base.ids || A.ids || B.ids || [])], ...(A.sw || B.sw ? { sw: 1 } : {}), d: { ...(A.d || {}), ...(B.d || {}) } };
  }
  return o;
}
export const size = days => Object.values(days || {}).reduce((s, D) => s + Object.keys(D.d || {}).length + (D.sw ? 1 : 0) + 1, 0);
// 比較兩份是不是一樣（雲端合併用，不管欄位順序）
export const sig = days => JSON.stringify(Object.keys(days || {}).sort().map(s => [s, days[s].ids || [], days[s].sw ? 1 : 0, Object.keys(days[s].d || {}).sort()]));
