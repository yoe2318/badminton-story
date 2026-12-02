// 能力值與等級（企劃 §13.6）：純邏輯，不碰畫面
// 每項 0～20 點，10 點＝快速比賽的手感（1 倍），0 點弱一點、20 點強一點
export const ABIL = [
  { k: 'spd', t: '速度', eff: g => pct(g * 7.5), what: '步子快慢' },
  { k: 'pow', t: '力量', eff: g => pct(g * 7.5), what: '殺球、平抽球速和高遠深度' },
  { k: 'tec', t: '技巧', eff: g => pct(g * 8 / 0.55), what: '完美的範圍、角度刁不刁' },
  { k: 'sta', t: '體力', eff: g => `${100 + g * 20}`.replace(/\.\d+/, ''), what: '體力上限，恢復也跟著變' },
  { k: 'rea', t: '反應', eff: g => `${Math.round(180 - 40 * g)} 毫秒`, what: '對手擊球後多久起動' },
  { k: 'jmp', t: '彈跳', eff: g => `${g > 0 ? '+' : g < 0 ? '−' : '±'}${Math.abs(g * 7.5).toFixed(1)} 公分`, what: '起跳高度' },
];
function pct(v) { return `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}%`; }
export const MAX = 20, MAX_LV = 50;
export const need = lv => 100 + 10 * lv;                         // 從 lv 升到 lv+1
export const pointsOf = lv => lv - 1 + 4 * Math.floor(lv / 5) + Math.floor(lv / 10) + (lv >= 50 ? 6 : 0); // 到這一級總共有幾點：每級 1，5 的倍數再 4、10 的倍數再 5、50 級再 11（滿級 100；2026-12-02 使用者要求，原本 85）
export const total = G => Object.values(G.xp).reduce((a, x) => a + (Number(x) || 0), 0);
export function levelOf(xp) {
  let lv = 1;
  while (lv < MAX_LV && xp >= need(lv)) { xp -= need(lv); lv++; }
  return { lv, into: lv === MAX_LV ? 0 : xp, need: lv === MAX_LV ? 0 : need(lv) };
}
export const used = p => ABIL.reduce((s, a) => s + (p[a.k] || 0), 0);
export function cleanPts(p, lv) { // 壞掉的或用超過的：全部退回來重分
  const o = {};
  for (const a of ABIL) o[a.k] = Math.max(0, Math.min(MAX, Math.floor(Number((p || {})[a.k]) || 0)));
  return used(o) > pointsOf(lv) ? Object.fromEntries(ABIL.map(a => [a.k, 0])) : o;
}
// 對手強度的倍數：1 級 0.3、5 級 1、10 級 2.5（2026-12-01 使用者要求拉大，免得一直打弱的比較划算）
export const lvK = lv => (lv < 5 ? 0.3 + 0.175 * (lv - 1) : 1 + 0.3 * (lv - 5));
// 一場的經驗：贏 100、輸 40 × 對手強度 × 長度；快速比賽一半。三局兩勝：每一局照那一局的輸贏算，整場贏再多 20%（gw、gl＝贏、輸幾局）
export function matchXp({ won, oppLv, target, bo3, gw = 0, gl = 0, quick, stars = 0 }) {
  const len = { 11: 1, 15: 1.3, 21: 1.8 }[target] || 1;
  return Math.round((bo3 ? (100 * gw + 40 * gl) * (won ? 1.2 : 1) : won ? 100 : 40) * lvK(oppLv) * len * (quick ? 0.5 : 1)) + 20 * stars;
}
// 錦標賽的名次獎勵（每場的經驗之外再給）：看人數和名次，再乘決賽對手強度和分數長度；第一輪就輸沒有
export const TOUR_BASE = { 8: { 四強: 30, 亞軍: 80, 冠軍: 200 }, 16: { 八強: 30, 四強: 80, 亞軍: 180, 冠軍: 400 } };
export const tourBonus = ({ n, place, topLv, target }) => Math.round(((TOUR_BASE[n] || {})[place] || 0) * lvK(topLv) * ({ 11: 1, 15: 1.3, 21: 1.8 }[target] || 1));
export function mergeXp(a, b) { // 每台裝置各記自己的累計：逐台取大的
  const o = { ...a };
  for (const k in b || {}) o[k] = Math.max(Number(o[k]) || 0, Number(b[k]) || 0);
  return o;
}
// 六角圖：外框 20 點，虛線 10 點
export function hexSvg(p) {
  const cx = 130, cy = 112, R = 78, n = ABIL.length, at = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  const poly = f => ABIL.map((a, i) => at(i, f(a)).map(v => v.toFixed(1)).join(',')).join(' ');
  const lab = ABIL.map((a, i) => { const [x, y] = at(i, R + 22); return `<text x="${x.toFixed(1)}" y="${(y - 1).toFixed(1)}" text-anchor="middle" class="ht">${a.t}</text><text x="${x.toFixed(1)}" y="${(y + 13).toFixed(1)}" text-anchor="middle" class="hv">${p[a.k] || 0}</text>`; }).join('');
  const spokes = ABIL.map((a, i) => { const [x, y] = at(i, R); return `<path class="hl" d="M${cx} ${cy}L${x.toFixed(1)} ${y.toFixed(1)}"/>`; }).join('');
  return `<svg class="hex" viewBox="0 0 260 228" role="img" aria-label="能力六角圖"><polygon class="ho" points="${poly(() => R)}"/>${spokes}<polygon class="h10" points="${poly(() => R / 2)}"/><polygon class="hp" points="${poly(a => R * Math.max(0.03, (p[a.k] || 0) / MAX))}"/>${lab}</svg>`;
}
