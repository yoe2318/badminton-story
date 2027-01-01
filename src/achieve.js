// 成就（2026-12-01 使用者要求）：清單和規則，不碰畫面
// tier 0 銅、1 銀、2 金；key＋n＝累計次數；hid＝達成前只顯示？？？
// 經驗不另外存：總經驗＝比賽經驗＋已達成成就的經驗，兩支手機都達成也不會重複給
export const TIER = ['銅', '銀', '金'], TIER_XP = [20, 50, 150];
export const CATS = ['起步', '殺球', '技巧', '花式', '比賽', '生涯與錦標賽', '隱藏'];
const A = (cat, tier, id, t, d, x = {}) => ({ cat, tier, id, t, d, ...x });
export const LIST = [
  A(0, 0, 'win1', '第一勝', '贏一場比賽', { key: 'win', n: 1 }),
  A(0, 0, 'les1', '開始練球', '上完一堂新手訓練'),
  A(0, 0, 'lv2', '升級了', '升到 2 級'),
  A(0, 1, 'lesall', '畢業', '完成全部新手訓練'),
  A(0, 0, 'day1', '每日一練', '每日練習三個任務都做完'),
  A(0, 2, 'day7', '一週不間斷', '每日練習連續 7 天都做完'),
  A(0, 1, 'mach', '發球機熟手', '發球機打 20 球以上，成功率 80%'),
  A(0, 1, 'awake', '覺醒', '任何一項能力點滿 20 點'),
  A(0, 2, 'win100', '百勝', '累計贏 100 場', { key: 'win', n: 100 }),

  A(1, 0, 'sm1', '第一記殺球', '殺球直接得分', { key: 'smash', n: 1 }),
  A(1, 0, 'jump', '飛起來了', '跳殺直接得分'),
  A(1, 1, 'sm100', '重砲手', '累計殺球得 100 分', { key: 'smash', n: 100 }),
  A(1, 1, 'v300', '三百俱樂部', '打出時速 300 公里'),
  A(1, 2, 'v335', '音速殺', '打出時速 335 公里'),
  A(1, 2, 'sm8', '殺球秀', '一場殺球得 8 分'),

  A(2, 0, 'net', '貼網', '放網或搓球直接得分'),
  A(2, 0, 'slice', '切一刀', '劈吊或劈殺直接得分'),
  A(2, 0, 'kill', '撲到了', '撲球直接得分'),
  A(2, 1, 'line10', '線上的人', '累計壓線得 10 分', { key: 'line', n: 10 }),
  A(2, 1, 'perf20', '手感正好', '一場打出 20 次完美'),
  A(2, 2, 'clean', '零失誤', '對 3 級以上，整場沒有自己失誤丟分並贏球'),

  A(3, 0, 'tweener', '胯下救球', '打出一次胯下球'),
  A(3, 0, 'behind', '背後接球', '打出一次背後接球'),
  A(3, 0, 'dive', '魚躍救球', '打出一次魚躍救球'),
  A(3, 1, 'fpt', '救回來還贏了', '用花式救球的那一分，最後由你拿下'),
  A(3, 1, 'sty', '風格派', '一場風格分 6,000'),
  A(3, 2, 'f3', '花式全套', '同一場用過胯下、背後、魚躍三種'),

  A(4, 0, 'r12', '你來我往', '打完 12 拍以上的來回'),
  A(4, 0, 'dbl', '好搭檔', '贏一場雙打'),
  A(4, 1, 'zero', '完封', '一局讓對手 0 分'),
  A(4, 1, 'back5', '大逆轉', '一局裡落後 5 分以上還贏下來'),
  A(4, 2, 'r30', '拉鋸戰', '打完 30 拍以上的來回'),
  A(4, 2, 'twin', '雙絕', '同一場兩個絕招都發動過'),
  A(4, 2, 'w10', '打敗最強', '贏 10 級的對手'),

  A(5, 0, 'c1', '生涯起步', '生涯贏第一場'),
  A(5, 0, 'tf', '決賽選手', '錦標賽打進決賽'),
  A(5, 1, 'cap', '加入校隊', '生涯打贏隊長'),
  A(5, 1, 'tw', '冠軍', '錦標賽拿冠軍'),
  A(5, 2, 'c18', '校隊滿分', '生涯第 1 章拿滿 18 顆星'),
  A(5, 1, 'cty', '縣市冠軍', '生涯打贏縣市冠軍'),
  A(5, 2, 'c21', '縣市滿分', '生涯第 2 章拿滿 21 顆星'),
  A(5, 2, 'nat', '全國冠軍', '生涯打贏全國冠軍'),
  A(5, 2, 'c3', '全國滿分', '生涯第 3 章拿滿 21 顆星'),
  A(5, 2, 'jpn', '國家隊一員', '生涯打贏國家隊一哥'),
  A(5, 2, 'c4', '集訓滿分', '生涯第 4 章拿滿 18 顆星'),
  A(5, 2, 'intl', '揚名國際', '生涯打贏鐵壁琉璃'),
  A(5, 2, 'c5', '公開賽滿分', '生涯第 5 章拿滿 18 顆星'),
  A(5, 2, 'world', '世界冠軍', '生涯打贏世界第一'),
  A(5, 2, 'c6', '世界滿分', '生涯第 6 章拿滿 24 顆星'),
  A(5, 1, 'camp', '集訓畢業', '訓練營三個菜單都過關'),
  A(5, 2, 't16', '最高領獎台', '高手難度、16 人錦標賽冠軍'),

  A(6, 0, 'z10', '當頭棒喝', '對 10 級，一局 0 分落敗', { hid: true }),
  A(6, 0, 'whiff', '空氣羽球', '同一分裡揮空 3 次', { hid: true }),
  A(6, 1, 'cap1', '最後一分', '打到分數上限才分出勝負', { hid: true }),
];
export const BY = Object.fromEntries(LIST.map(a => [a.id, a]));
export const xpOf = got => Object.keys(got || {}).reduce((s, id) => s + (BY[id] ? TIER_XP[BY[id].tier] : 0), 0);
export const count = (n, key) => Object.values(n || {}).reduce((s, d) => s + (Number(d[key]) || 0), 0); // 每台裝置的累計加起來
// 查得到的（以前做過的也算）：c = { lessons, lessonsAll, lv, career(S), stars, hist }
export function derived(c, n) {
  const out = [];
  if (c.lessons > 0) out.push('les1');
  if (c.lessons >= c.lessonsAll) out.push('lesall');
  if (c.lv >= 2) out.push('lv2');
  if (Object.values(c.career).some(x => x.w)) out.push('c1');
  if ((c.career['1-6'] || {}).w) out.push('cap');
  if (c.stars >= 18) out.push('c18');
  if (c.dFull >= 1) out.push('day1');
  if (c.dBest >= 7) out.push('day7');
  if ((c.career['2-7'] || {}).w) out.push('cty');
  if (c.stars2 >= 21) out.push('c21');
  if ((c.career['3-7'] || {}).w) out.push('nat');
  if (c.stars3 >= 21) out.push('c3');
  if ((c.career['4-6'] || {}).w) out.push('jpn');
  if (c.stars4 >= 18) out.push('c4');
  if ((c.career['5-6'] || {}).w) out.push('intl');
  if (c.stars5 >= 18) out.push('c5');
  if ((c.career['6-8'] || {}).w) out.push('world');
  if (c.stars6 >= 24) out.push('c6');
  if (['T4-1', 'T4-2', 'T4-3'].every(k => (c.career[k] || {}).w)) out.push('camp');
  if (c.hist.some(h => h.place === '冠軍' || h.place === '亞軍')) out.push('tf');
  if (c.hist.some(h => h.place === '冠軍')) out.push('tw');
  if (c.hist.some(h => h.place === '冠軍' && h.n === 16 && h.diff === 3)) out.push('t16');
  for (const a of LIST) if (a.key && count(n, a.key) >= a.n) out.push(a.id);
  return out;
}
export function mergeGot(a, b) { const o = { ...a }; for (const k in b || {}) o[k] = o[k] ? Math.min(o[k], b[k]) : b[k]; return o; }
export function mergeN(a, b) {
  const o = { ...a };
  for (const d in b || {}) { o[d] = { ...(o[d] || {}) }; for (const k in b[d]) o[d][k] = Math.max(Number(o[d][k]) || 0, Number(b[d][k]) || 0); }
  return o;
}
