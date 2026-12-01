// 生涯（企劃 §13.5）：純資料和規則，不碰畫面
// 每場三顆星：w＝贏、m＝贏 5 分以上、t＝完成任務。要贏才算星；拿過的星不會不見。
// 任務種類 kind：smash／drop／net＝用這類球直接得分、ret＝接起對手的殺球、streak＝連續得分、keep＝對手不到 n 分
export const KEYS = {
  smash: new Set(['smash', 'stick', 'slicesmash', 'jumpsmash', 'kill']),
  drop: new Set(['fastdrop', 'slowdrop', 'slicedrop']),
  net: new Set(['net', 'spin', 'cross', 'push', 'kill']),
};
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
];
export const ALL = CHAPTERS.flatMap(c => c.ms);
export const stars = (S, id) => { const x = S[id] || {}; return (x.w ? 1 : 0) + (x.m ? 1 : 0) + (x.t ? 1 : 0); };
export const unlocked = (S, id) => { const i = ALL.findIndex(m => m.id === id); return i === 0 || !!(S[ALL[i - 1].id] || {}).w; };
export const nextMatch = (S, ch) => ch.ms.find(m => !(S[m.id] || {}).w) || null;
export const beat = (S, id) => !!(S[id] || {}).w;
// 任務做到了沒：c＝這一場數到的 { smash, drop, net, ret, streak }，sc＝[我, 對手]
export const taskDone = (task, c, sc) => (task.kind === 'keep' ? sc[1] < task.n : (c[task.kind] || 0) >= task.n);
export function result(m, won, c, sc) { return won ? { w: 1, ...(sc[0] - sc[1] >= 5 ? { m: 1 } : {}), ...(taskDone(m.task, c, sc) ? { t: 1 } : {}) } : {}; }
export function merge(a, b) { const o = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) o[k] = { ...((a || {})[k] || {}), ...((b || {})[k] || {}) }; return o; }
