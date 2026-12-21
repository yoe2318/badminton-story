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
      { id: '3-7', name: '颯', who: '全國冠軍・決賽', lv: 8, pers: 2, opp: 0, model: 'models/cc0_S2.vrm', boss: true, games: 3, jumpy: 1, skill: ['pow', 'jmp'], racket: 'nat', task: { kind: 'jret', n: 3, t: '接起 3 次跳殺' },
        before: [['颯', '你就是今年的黑馬？'], ['凜', '颯的跳殺從很高的地方砸下來，看到他起跳就要退。'], ['颯', '雷霆加滯空——「天雷」。接得起來再說。'], ['你', '三局兩勝，我會接到最後一球。']],
        win: [['颯', '……第一次有人接得住天雷。'], ['颯', '「雷鳴」給你。國家隊集訓見，下次我不會輸。'], ['凜', '全國冠軍！颯好像也想跟你搭檔看看。']],
        lose: [['颯', '看到我起跳才退，就太慢了。']] },
    ],
    reward: ['冠軍的球拍「雷鳴」', '新角色「颯」'],
  },
];
// 打贏哪一場才開放（商店用）
export const NEED_T = { '1-6': ['打贏生涯第 1 章的隊長', '打贏隊長'], '2-7': ['打贏生涯第 2 章的縣市冠軍', '打贏冠軍'], '3-7': ['打贏生涯第 3 章的全國冠軍', '打贏全國冠軍'] };
export const chOf = m => CHAPTERS.find(c => c.ms.includes(m));
export const skillsOf = m => (m.skill ? [].concat(m.skill) : []);
export const ALL = CHAPTERS.flatMap(c => c.ms);
export const stars = (S, id) => { const x = S[id] || {}; return (x.w ? 1 : 0) + (x.m ? 1 : 0) + (x.t ? 1 : 0); };
export const unlocked = (S, id) => { const i = ALL.findIndex(m => m.id === id); return i === 0 || !!(S[ALL[i - 1].id] || {}).w; };
export const nextMatch = (S, ch) => ch.ms.find(m => !(S[m.id] || {}).w) || null;
export const beat = (S, id) => !!(S[id] || {}).w;
// 任務做到了沒：c＝這一場數到的 { smash, drop, net, ret, jret（接起跳殺）, streak }，sc＝[我, 對手]
export const taskDone = (task, c, sc) => (task.kind === 'keep' ? sc[1] < task.n : (c[task.kind] || 0) >= task.n);
export function result(m, won, c, sc, gm) { return won ? { w: 1, ...((m.games === 3 ? gm && gm[1] === 0 : sc[0] - sc[1] >= 5) ? { m: 1 } : {}), ...(taskDone(m.task, c, sc) ? { t: 1 } : {}) } : {}; }
export function merge(a, b) { const o = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) o[k] = { ...((a || {})[k] || {}), ...((b || {})[k] || {}) }; return o; }
