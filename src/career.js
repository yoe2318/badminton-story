// 生涯（企劃 §13.5）：純資料和規則，不碰畫面
// 每場三顆星：w＝贏、m＝贏 5 分以上、t＝完成任務。要贏才算星；拿過的星不會不見。
// 任務種類 kind：smash／drop／net＝用這類球直接得分、ret＝接起對手的殺球、streak＝連續得分、keep＝對手不到 n 分
export const KEYS = {
  smash: new Set(['smash', 'stick', 'slicesmash', 'jumpsmash', 'kill']),
  drop: new Set(['fastdrop', 'slowdrop', 'slicedrop']),
  net: new Set(['net', 'spin', 'cross', 'push', 'kill']),
};
// 第 2 顆星：一局制＝贏 5 分以上；三局兩勝＝直落二（2:0）
export const midT = m => (m.games === 3 ? '直落二贏' : '贏 5 分以上');
export const CHAPTERS = [
  {
    t: '校隊選拔', target: 11,
    ms: [
      { id: '1-1', name: '小澄', who: '跟你同期的新生', lv: 2, pers: 1, opp: 0, task: { kind: 'smash', n: 2, t: '殺球得 2 分' } },
      { id: '1-2', name: '美緒', who: '二軍隊員', lv: 2, pers: 3, opp: 1, task: { kind: 'drop', n: 2, t: '吊球得 2 分' } },
      { id: '1-3', name: '千夏', who: '二軍隊員', lv: 3, pers: 4, opp: 2, task: { kind: 'net', n: 2, t: '網前得 2 分' } },
      { id: '1-4', name: '陽太', who: '正選隊員', lv: 3, pers: 2, opp: 0, task: { kind: 'ret', n: 3, t: '接起 3 次殺球' } },
      { id: '1-5', name: '紗月', who: '正選隊員', lv: 4, pers: 5, opp: 1, task: { kind: 'keep', n: 6, t: '讓對手不到 6 分' } },
      { id: '1-6', name: '凜', who: '校隊隊長', lv: 4, pers: 1, opp: 3, boss: true, skill: 'pow', task: { kind: 'streak', n: 4, t: '連得 4 分' },
        before: [['凜', '五場都贏了？看來不是運氣。'], ['凜', '校隊還缺一個人。打贏我，位子就是你的。'], ['你', '請多指教。']],
        win: [['凜', '輸得服氣。歡迎加入校隊。'], ['凜', '這支球拍跟了我三年，現在給你。'], ['凜', '縣市賽的雙打，我當你的隊友。']],
        lose: [['凜', '就差一點。練一練再來，我在這裡等你。']] },
    ],
    reward: ['隊長的球拍', '雙打可以選凜當隊友'],
  },
  { // 第 2 章（2026-12-04）：15 分一局；雙打的場次凜當你的隊友（dbl：對手兩個人 lv／lv2、pers／pers2）
    t: '縣市賽', target: 15, bossT: '冠軍',
    ms: [
      { id: '2-1', name: '健太', who: '他校新生・第一輪', lv: 4, pers: 2, opp: 1, task: { kind: 'smash', n: 3, t: '殺球得 3 分' },
        before: [['凜', '縣市賽開始了。單打你自己上，雙打我陪你。'], ['凜', '第一輪的健太是進攻型，別一直被他壓著打。']] },
      { id: '2-2', name: '葵・茜', who: '雙胞胎組合・雙打', dbl: true, mateLv: 5, lv: 4, lv2: 4, pers: 3, pers2: 4, opp: 2, task: { kind: 'net', n: 2, t: '網前得 2 分' },
        before: [['凜', '雙打第一場。我顧後場，你負責搶網前。'], ['你', '交給我。']] },
      { id: '2-3', name: '由紀', who: '第二輪', lv: 5, pers: 3, opp: 3, task: { kind: 'drop', n: 3, t: '吊球得 3 分' } },
      { id: '2-4', name: '大和・蓮', who: '進攻組合・雙打', dbl: true, mateLv: 6, lv: 5, lv2: 5, pers: 2, pers2: 2, opp: 0, task: { kind: 'ret', n: 3, t: '接起 3 次殺球' },
        before: [['凜', '這一組兩個人都只會殺球。'], ['凜', '接得起來，他們就沒招了。']] },
      { id: '2-5', name: '詩織', who: '八強', lv: 5, pers: 5, opp: 1, task: { kind: 'keep', n: 9, t: '讓對手不到 9 分' } },
      { id: '2-6', name: '翔', who: '去年亞軍・準決賽', lv: 5, pers: 1, opp: 2, skill: 'spd', task: { kind: 'streak', n: 4, t: '連得 4 分' },
        before: [['翔', '你就是打贏凜的新人？'], ['翔', '我也會絕招。追得到的球，我一顆都不會放過。']] },
      { id: '2-7', name: '雫', who: '縣市冠軍・決賽', lv: 6, pers: 4, opp: 3, boss: true, skill: ['tec', 'rea'], racket: 'cty', task: { kind: 'net', n: 3, t: '網前得 3 分' },
        before: [['雫', '連翔都輸了啊。'], ['凜', '小心，她的放網像花一樣，看得到卻碰不到。'], ['雫', '網前是我的地盤。兩個絕招一起用，你看過嗎？'], ['你', '那就讓我看看。']],
        win: [['雫', '……我的網前，被你看穿了。'], ['雫', '這支「花鏡」先給你。全國賽我會拿回來。'], ['凜', '縣市冠軍，恭喜。我們全國賽見。']],
        lose: [['雫', '網前不是用力的地方。想好了再來。']] },
    ],
    reward: ['冠軍的球拍「花鏡」', '專屬塗裝「鏡花」'],
  },
  { // 第 3 章（2026-12-18）：15 分一局、決賽三局兩勝（games: 3）；勁敵颯用新角色模型（model），打贏可以選颯當自己的角色
    t: '全國賽', target: 15, bossT: '冠軍',
    ms: [
      { id: '3-1', name: '隼人', who: '南區代表・第一輪', lv: 6, pers: 2, opp: 0, task: { kind: 'smash', n: 4, t: '殺球得 4 分' },
        before: [['凜', '全國賽。這裡每個人都是各縣市的冠軍。'], ['凜', '第一輪的隼人殺球很重，先把球接穩。']] },
      { id: '3-2', name: '光・望', who: '網前組合・雙打', dbl: true, mateLv: 7, lv: 6, lv2: 6, pers: 4, pers2: 5, opp: 1, task: { kind: 'net', n: 3, t: '網前得 3 分' },
        before: [['凜', '這一組很會在網前耍花招。'], ['凜', '你比他們更快上網就贏了。']] },
      { id: '3-3', name: '雫', who: '縣市冠軍・第二輪', lv: 7, pers: 4, opp: 3, skill: ['tec', 'rea'], task: { kind: 'drop', n: 3, t: '吊球得 3 分' },
        before: [['雫', '我說過，全國賽會把花鏡拿回來。'], ['雫', '這次我不會只守網前。'], ['你', '我也不是縣市賽的我了。']] },
      { id: '3-4', name: '小百合', who: '防守名將・十六強', lv: 7, pers: 3, opp: 2, task: { kind: 'keep', n: 10, t: '讓對手不到 10 分' } },
      { id: '3-5', name: '剛・猛', who: '兄弟殺球組合・雙打八強', dbl: true, mateLv: 7, lv: 7, lv2: 7, pers: 2, pers2: 2, opp: 0, task: { kind: 'ret', n: 4, t: '接起 4 次殺球' },
        before: [['凜', '剛和猛，全國殺球最重的兄弟。'], ['凜', '低一點、拍子先舉起來。']] },
      { id: '3-6', name: '翼', who: '去年全國亞軍・準決賽', lv: 7, pers: 1, opp: 1, skill: 'sta', task: { kind: 'streak', n: 5, t: '連得 5 分' },
        before: [['翼', '能打到準決賽，體力還剩多少？'], ['翼', '我會拖到你跑不動為止。']] },
      { id: '3-7', name: '颯', who: '全國冠軍・決賽', lv: 8, pers: 2, opp: 0, model: 'm2/cc0_S2.vrm', boss: true, games: 3, jumpy: 1, skill: ['pow', 'jmp'], racket: 'nat', task: { kind: 'jret', n: 3, t: '接起 3 次跳殺' },
        before: [['颯', '你就是今年的黑馬？'], ['凜', '颯的跳殺從很高的地方砸下來，看到他起跳就要退。'], ['颯', '雷霆加滯空——「天雷」。接得起來再說。'], ['你', '三局兩勝，我會接到最後一球。']],
        win: [['颯', '……第一次有人接得住天雷。'], ['颯', '「雷鳴」給你。國家隊集訓見，下次我不會輸。'], ['凜', '全國冠軍！颯好像也想跟你搭檔看看。']],
        lose: [['颯', '看到我起跳才退，就太慢了。']] },
    ],
    reward: ['冠軍的球拍「雷鳴」', '新角色「颯」'],
  },
  { // 第 4 章（2027-01-01）：15 分一局、決賽三局兩勝。對手都會兩種以上的打法；打贏颯（4-3）之後雙打可以找颯搭檔；訓練營三個菜單（不練也能往下打）
    t: '國家隊集訓', target: 15, bossT: '一哥',
    camp: [
      { id: 'T4-1', t: '網前腳步', d: '網前兩點輪流來', cfg: { preset: '', shots: ['net'], cells: [0, 2], iv: 1, sp: 1, n: 15 }, need: 12 },
      { id: 'T4-2', t: '四角跑動', d: '後場兩角、網前兩點，球來得比較密', cfg: { preset: '', shots: ['clear', 'net'], cells: [0, 2, 6, 8], iv: 1, sp: 1, n: 20 }, need: 15 },
      { id: 'T4-3', t: '重砲接殺', d: '全部都是快殺', cfg: { preset: '', shots: ['smash'], cells: [3, 4, 5], iv: 1.5, sp: 2, n: 20 }, need: 14 },
    ],
    ms: [
      { id: '4-1', name: '慎也', who: '集訓新人王・紅白賽', lv: 6, pers: 5, opp: 2, task: { kind: 'net', n: 4, t: '網前得 4 分' },
        before: [['凜', '國家隊集訓。能來的，全國只有十幾個人。'], ['凜', '先打紅白賽。慎也的假動作很多，看到球再動。']] },
      { id: '4-2', name: '隆・豪', who: '大學聯賽冠軍・雙打', dbl: true, mateLv: 8, lv: 7, lv2: 7, pers: 2, pers2: 4, opp: 0, task: { kind: 'ret', n: 6, t: '接起 6 次殺球' },
        before: [['凜', '這一組一個在後面殺，一個在前面等。'], ['凜', '接殺別接太高，會被前面那個撲掉。']] },
      { id: '4-3', name: '颯', who: '全國冠軍・再戰', lv: 8, pers: 2, opp: 0, model: 'm2/cc0_S2.vrm', racket: 'nat', jumpy: 1, skill: ['pow', 'jmp'], task: { kind: 'drop', n: 3, t: '吊球得 3 分' },
        before: [['颯', '集訓見，我說過的。'], ['颯', '天雷我又練得更重了。'], ['你', '那就再接一次。']],
        win: [['颯', '……又輸了。'], ['颯', '雙打缺人就找我。跟你同一邊，應該比較輕鬆。']],
        lose: [['颯', '這次換我贏。明天同一個時間，再來。']] },
      { id: '4-4', name: '陸斗', who: '國家隊二號・鐵壁', lv: 8, pers: 3, opp: 1, skill: 'sta', task: { kind: 'long', n: 4, t: '打 10 拍以上的來回拿 4 分' },
        before: [['陸斗', '殺球？我一天接五百顆。'], ['凜', '硬殺他沒有用。前後拉開，等他慢下來。']] },
      { id: '4-5', name: '要・巧', who: '國家隊雙打一號', dbl: true, mateLv: 8, lv: 8, lv2: 8, pers: 1, pers2: 5, opp: 2, task: { kind: 'streak', n: 4, t: '連得 4 分' },
        before: [['凜', '國家隊的雙打一號，打了六年的搭檔。'], ['凜', '他們不會自己失誤，要靠我們把洞打出來。']] },
      { id: '4-6', name: '玲司', who: '國家隊一哥', lv: 8, pers: 6, opp: 0, model: 'm2/cc0_R1.vrm', boss: true, games: 3, skill: ['spd', 'rea'], racket: 'four', task: { kind: 'long', n: 8, t: '打 10 拍以上的來回拿 8 分' },
        before: [['玲司', '你的比賽我都看過了。'], ['凜', '玲司不靠殺球。他會一直把球送到你最遠的角落。'], ['玲司', '「神行」。你殺的、你吊的，我都會先到。'], ['你', '那我就多打一拍。']],
        win: [['玲司', '……原來被拉著跑是這種感覺。'], ['玲司', '「四方」給你。下個月的國際公開賽，你跟我們一起去。'], ['颯', '等一下，那我呢？'], ['凜', '都去。這次是國家隊。']],
        lose: [['玲司', '你每次都回到正中間等，所以我知道球要放哪裡。'], ['玲司', '腳練快一點，再來。']] },
    ],
    reward: ['一哥的球拍「四方」', '新角色「玲司」'],
  },
];
// 打贏哪一場才開放（商店用）
export const NEED_T = { '1-6': ['打贏生涯第 1 章的隊長', '打贏隊長'], '2-7': ['打贏生涯第 2 章的縣市冠軍', '打贏冠軍'], '3-7': ['打贏生涯第 3 章的全國冠軍', '打贏全國冠軍'], '4-6': ['打贏生涯第 4 章的國家隊一哥', '打贏國家隊一哥'] };
// 你自己用颯的時候：4-3 換成他弟弟（不然會自己打自己），4-6 贏了之後少一句颯的話
export const AS_HAYATE = {
  '4-3': { name: '嵐', who: '颯的弟弟・全國亞軍', model: undefined, before: [['嵐', '哥，終於輪到我了。'], ['嵐', '你的天雷我從小看到大，我也會。'], ['你', '那就來試試看。']], win: [['嵐', '……還是你比較快。'], ['嵐', '下次換我贏。']], lose: [['嵐', '贏了！回家別說是你讓我的。']] },
  '4-6': { win: [['玲司', '……原來被拉著跑是這種感覺。'], ['玲司', '「四方」給你。下個月的國際公開賽，你跟我們一起去。'], ['凜', '都去。這次是國家隊。']] },
};
// 訓練營（2027-01-01）：發球機的指定菜單，達標一次就過關，第一次過關給經驗。跟星星存在同一份（id 用 T 開頭，不算星星）
export const CAMP_XP = 80, LONG = 10; // LONG＝幾拍以上算長的來回
export const campOk = (c, ok, k) => k >= c.cfg.n && ok >= c.need;
export const chOf = m => CHAPTERS.find(c => c.ms.some(x => x.id === m.id)); // 用 id 找（開打時用的是照性別換過名字的副本）
export const skillsOf = m => (m.skill ? [].concat(m.skill) : []);
export const ALL = CHAPTERS.flatMap(c => c.ms);
export const stars = (S, id) => { const x = S[id] || {}; return (x.w ? 1 : 0) + (x.m ? 1 : 0) + (x.t ? 1 : 0); };
export const unlocked = (S, id) => { const i = ALL.findIndex(m => m.id === id); return i === 0 || !!(S[ALL[i - 1].id] || {}).w; };
export const nextMatch = (S, ch) => ch.ms.find(m => !(S[m.id] || {}).w) || null;
export const beat = (S, id) => !!(S[id] || {}).w;
// 任務做到了沒：c＝這一場數到的 { smash, drop, net, ret, jret（接起跳殺）, long（10 拍以上的來回得分）, streak }，sc＝[我, 對手]
export const taskDone = (task, c, sc) => (task.kind === 'keep' ? sc[1] < task.n : (c[task.kind] || 0) >= task.n);
export function result(m, won, c, sc, gm) { return won ? { w: 1, ...((m.games === 3 ? gm && gm[1] === 0 : sc[0] - sc[1] >= 5) ? { m: 1 } : {}), ...(taskDone(m.task, c, sc) ? { t: 1 } : {}) } : {}; }
export function merge(a, b) { const o = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) o[k] = { ...((a || {})[k] || {}), ...((b || {})[k] || {}) }; return o; }

// ---------- 五個項目（2026-12-30）：一般對手跟著你的性別換男版／女版；劇情人物（凜、雫、颯）維持原樣 ----------
// 單打：f＝女版名字、m＝男版名字（opp 是女版的模型；男版的模型由 main.js 照 mOpp 挑，避開你自己的角色）
const SG = { '1-1': ['小澄', '小拓'], '1-2': ['美緒', '悠真'], '1-3': ['千夏', '夏樹'], '1-4': ['陽菜', '陽太'], '1-5': ['紗月', '朔'],
  '2-1': ['佳奈', '健太'], '2-3': ['由紀', '由樹'], '2-5': ['詩織', '志朗'], '2-6': ['翔子', '翔'],
  '3-1': ['隼', '隼人'], '3-4': ['小百合', '小次郎'], '3-6': ['翼', '翼'],
  '4-1': ['真琴', '慎也'], '4-4': ['涼香', '陸斗'] };
const STORY_G = { '1-6': 'f', '2-7': 'f', '3-3': 'f', '3-7': 'm', '4-3': 'm', '4-6': 'm' }; // 劇情人物：凜、雫、雫、颯、颯、玲司
// 雙打：兩隊同樣的組合——ff 女雙、mm 男雙、fm 混雙（第一個名字是男生）；who 裡要換的字
const DG = { '2-2': { ff: ['葵', '茜'], mm: ['蒼', '碧'], fm: ['蒼', '葵'] }, '2-4': { ff: ['晴美', '千里'], mm: ['大和', '蓮'], fm: ['大和', '晴美'] },
  '3-2': { ff: ['光', '望'], mm: ['光', '望'], fm: ['光', '望'] }, '3-5': { ff: ['桐', '楓'], mm: ['剛', '猛'], fm: ['剛', '楓'], who: { ff: ['兄弟', '姊妹'], fm: ['兄弟', '姊弟'] } },
  '4-2': { ff: ['鈴', '蘭'], mm: ['隆', '豪'], fm: ['隆', '蘭'] }, '4-5': { ff: ['奈央', '文'], mm: ['要', '巧'], fm: ['要', '文'] } };
const M_OPP = [17, 18, 10]; // 男版的模型輪流用：青、玄、貓耳
const swapTxt = (t, pairs) => pairs.reduce((x, [a, b]) => (a && a !== b ? x.split(a).join(b) : x), t);
// 照你的性別 g（'m'／'f'）和雙打搭檔的性別 mg、名字 mateName，做出這一場要用的樣子（不改原本的資料；id 一樣，星星照記）
// 回傳多了：ev（項目 0～4；魔王戰男女不同＝null）、oppG（單打對手的性別）、oppGs（雙打兩個對手的性別）、mOpp（男版模型候選）、mateName
export function variant(m, g, mg = 'f', mateName = '凜') {
  const v = { ...m, mateName };
  if (m.dbl) {
    const comp = g === mg ? (g === 'm' ? 'mm' : 'ff') : 'fm', D = DG[m.id], base = DG[m.id] ? D.mm[0] === m.name.split('・')[0] ? D.mm : D.ff : null;
    const now = D ? D[comp] : null, pairs = [...(base && now ? [[base[0], now[0]], [base[1], now[1]]] : []), ...(D && D.who && D.who[comp] ? [D.who[comp]] : [])];
    if (now) v.name = now.join('・');
    if (D && D.who && D.who[comp]) v.who = swapTxt(m.who, [D.who[comp]]);
    const line = ([who, t]) => [who === '凜' && mateName !== '凜' ? mateName : swapTxt(who, pairs), swapTxt(t, pairs)];
    for (const k of ['before', 'win', 'lose']) if (m[k]) v[k] = m[k].map(line);
    v.ev = comp === 'ff' ? 3 : comp === 'mm' ? 2 : 4; v.oppGs = comp === 'ff' ? ['f', 'f'] : comp === 'mm' ? ['m', 'm'] : ['m', 'f'];
    return v;
  }
  if (STORY_G[m.id]) { v.oppG = STORY_G[m.id]; v.ev = v.oppG === g ? (g === 'm' ? 0 : 1) : null; return v; }
  const nm = SG[m.id]; v.oppG = g; v.ev = g === 'm' ? 0 : 1;
  if (nm) { const nn = g === 'm' ? nm[1] : nm[0], baseM = m.name === nm[1] && nm[0] !== nm[1], pairs = [[m.name, nn], ...(baseM && g === 'f' ? [['他', '她']] : !baseM && g === 'm' ? [['她', '他']] : [])]; v.name = nn; for (const k of ['before', 'win', 'lose']) if (m[k]) v[k] = m[k].map(([w, t]) => [swapTxt(w, pairs), swapTxt(t, pairs)]); }
  if (g === 'm') { const i = ALL.findIndex(x => x.id === m.id); v.mOpp = [0, 1, 2].map(k => M_OPP[(i + k) % 3]); }
  return v;
}
