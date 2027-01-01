// 錦標賽（企劃 §13.4，快速版：8 人或 16 人單淘汰）：純邏輯，不碰畫面
// 籤表：players[0] 是玩家。rounds[r] = [{ a, b, w, score }]，a／b／w 是 players 的編號（w = null 還沒打）
// 對手越後面越強：每一輪「可能遇到的那一區」裡最強的是 LADDER[難度] 的那一級，其他人低一點（也可能爆冷）

export const DIFFS = ['簡單', '普通', '困難', '高手'];
const LADDER = { // 8 人＝後三個、16 人＝四個都用（第一輪 → 決賽）
  0: [1, 2, 3, 4], 1: [3, 4, 5, 7], 2: [5, 6, 7, 9], 3: [7, 8, 9, 10],
};
export const topLv = diff => LADDER[diff][3]; // 決賽那一區最強的級數
const NAMES = ['小澄', '阿岳', '蒼井', '千夏', '凜', '陽太', '沙羅', '柊', '美緒', '晴', '楓', '朔', '日和', '紗月', '律', '葵']; // 舊版（不分項目）
// 分項目（2026-12-23）：男、女各 32 個名字（16 人雙打最多要 30 個同性別的對手）
const NAMES_M = ['阿岳', '陽太', '蒼井', '柊', '晴', '朔', '律', '湊', '蓮', '悠真', '大和', '拓海', '健太', '翔', '隼人', '樹', '航', '陸', '奏', '誠', '亮', '海斗', '優斗', '慎吾', '達也', '一輝', '光', '涼', '圭', '駿', '直人', '宗介'];
const NAMES_F = ['小澄', '千夏', '沙羅', '美緒', '日和', '紗月', '葵', '結衣', '陽菜', '莉子', '七海', '楓', '雫', '彩花', '真央', '芽衣', '栞', '遥', '美咲', '花音', '詩織', '心春', '紬', '舞', '由佳', '若菜', '朱里', '杏', '琴音', '菜摘', '澪', '柚'];
export const EVENTS = ['男單', '女單', '男雙', '女雙', '混雙'];
export const isDbl = T => T.event >= 2;
export const shortName = p => (p.names ? p.names.map(n => n[0]).join('・') : p.name); // 對戰圖後面幾輪格子小：雙打每人取第一個字
export const PERS_NAME = ['', '全能型', '進攻型', '防守型', '網前型', '花招型', '控制型'];
export const roundName = left => (left === 2 ? '決賽' : left === 4 ? '四強' : left === 8 ? '八強' : `${left} 強`);

const shuffle = (a, rnd) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// event：0 男單、1 女單、2 男雙、3 女雙、4 混雙（沒給＝舊版：不分男女，對手 opp 0～3）
// pools：{ m: [...], f: [...] } 對手選單的值（照性別）；meG＝你的性別；avoid＝你自己是哪個選單值（隊友不要跟你撞）
export function create({ n = 8, diff = 1, target = 11, games = 'one', event, meG = 'm', pools, avoid }, rnd = Math.random) {
  const lad = LADDER[diff].slice(n === 8 ? 1 : 0), names = shuffle([...NAMES], rnd), ev = event ?? null;
  const NM = { m: shuffle([...NAMES_M], rnd), f: shuffle([...NAMES_F], rnd) }, pick = g => NM[g].pop();
  const pool = g => (pools && pools[g] && pools[g].length ? pools[g] : [0, 1, 2, 3]), oppOf = g => { const L = pool(g); return L[Math.floor(rnd() * L.length)]; };
  const sexes = ev === null ? null : ev === 4 ? ['m', 'f'] : ev === 0 || ev === 2 ? ['m', 'm'] : ['f', 'f']; // 每一組的性別（單打只看第一個）
  const dbl = ev !== null && ev >= 2, players = [];
  if (!dbl) players.push({ name: '你', me: true, lv: 0 });
  else { // 你的隊友：同性雙打同性別、混雙異性；強度＝決賽那一區少一級
    const mg = ev === 4 ? (meG === 'm' ? 'f' : 'm') : sexes[0], L = pool(mg).filter(v => v !== avoid), nm = pick(mg);
    players.push({ name: `你・${nm}`, names: ['你', nm], me: true, lv: 0, mate: { name: nm, opp: (L.length ? L : pool(mg))[Math.floor(rnd() * (L.length || pool(mg).length))], g: mg, lv: Math.max(1, LADDER[diff][3] - 1) } });
  }
  lad.forEach((top, r) => { // 第 r 輪的對手來自 2^r 人的一區：最強的是 top，同區其他人弱 1～2 級
    const size = 2 ** r, zone = [];
    for (let k = 0; k < size; k++) zone.push(k === 0 ? top : Math.max(lad[0], top - 1 - (k % 2)));
    for (const lv of zone) {
      const pers = 1 + Math.floor(rnd() * 5);
      if (ev === null) players.push({ name: names[players.length - 1], lv, opp: Math.floor(rnd() * 4), pers });
      else if (!dbl) players.push({ name: pick(sexes[0]), lv, opp: oppOf(sexes[0]), pers, g: sexes[0] });
      else { const lv2 = Math.max(1, lv - (rnd() < 0.5 ? 0 : 1)), a = pick(sexes[0]), b = pick(sexes[1]); // 一組兩個人：強度一樣或第二個人弱一級；擲別人的比賽用兩人平均
        players.push({ name: `${a}・${b}`, names: [a, b], lv: (lv + lv2) / 2, lvs: [lv, lv2], opp: [oppOf(sexes[0]), oppOf(sexes[1])], g: [...sexes], pers }); }
    }
  });
  const first = [];
  for (let i = 0; i < n; i += 2) first.push({ a: i, b: i + 1, w: null, score: '' });
  return { id: Date.now().toString(36) + Math.floor(rnd() * 1296).toString(36), n, diff, target, games, ...(ev === null ? {} : { event: ev }), players, rounds: [first], live: null, done: false, place: '' };
}

export const isFinal = T => T.rounds[T.rounds.length - 1].length === 1;
export const bestOf = T => (T.games === 'all' || (T.games === 'final' && isFinal(T)) ? 3 : 1); // 這一輪打幾局
export const myMatch = T => (T.done ? null : T.rounds[T.rounds.length - 1].find(m => m.w === null && (m.a === 0 || m.b === 0)) || null);
export const myFoe = T => { const m = myMatch(T); return m ? T.players[m.a === 0 ? m.b : m.a] : null; };

// 沒有玩家的比賽：一分一分擲。差一級的得分率是用遊戲快轉模擬量的（v1.15.0：差一級約 62:38、差兩級約 72:28）
export function ptProb(lvA, lvB) { return 1 / (1 + Math.exp(-0.47 * (lvA - lvB))); }
export function playGame(lvA, lvB, target, rnd = Math.random) {
  const p = ptProb(lvA, lvB), cap = target === 21 ? 30 : target + 9, s = [0, 0];
  for (;;) {
    const i = rnd() < p ? 0 : 1; s[i]++;
    if ((s[i] >= target && s[i] - s[1 - i] >= 2) || s[i] >= cap) return s;
  }
}
function autoMatch(T, m, rnd) {
  const A = T.players[m.a], B = T.players[m.b], need = bestOf(T) === 3 ? 2 : 1, g = [0, 0], log = [];
  while (g[0] < need && g[1] < need) { const s = playGame(A.lv, B.lv, T.target, rnd); g[s[0] > s[1] ? 0 : 1]++; log.push(s.join(':')); }
  m.w = g[0] > g[1] ? m.a : m.b; m.score = log.join('　');
}
// 玩家打完這一場：won、score（玩家在前）。同一輪其他場一起算出來，排下一輪；輸了就把剩下的打完
export function finishMine(T, won, score, rnd = Math.random) {
  const m = myMatch(T); if (!m) return T;
  const foe = m.a === 0 ? m.b : m.a, left = T.rounds[T.rounds.length - 1].length * 2;
  m.w = won ? 0 : foe; m.score = m.a === 0 ? score : score.split('　').map(s => s.split(':').reverse().join(':')).join('　');
  T.live = null;
  if (!won) T.place = left === 2 ? '亞軍' : roundName(left);
  for (;;) {
    const R = T.rounds[T.rounds.length - 1];
    for (const x of R) if (x.w === null) autoMatch(T, x, rnd);
    if (R.length === 1) { T.done = true; if (won) T.place = '冠軍'; break; }
    const next = [];
    for (let i = 0; i < R.length; i += 2) next.push({ a: R[i].w, b: R[i + 1].w, w: null, score: '' });
    T.rounds.push(next);
    if (won) break; // 還在比賽：等玩家打下一場
  }
  return T;
}
