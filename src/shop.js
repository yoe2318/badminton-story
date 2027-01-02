// 商店（企劃 §13.7）：商品和遊戲幣的規則，不碰畫面
// 裝備效果 fx 跟能力值同一把尺：1＝能力值 10 點的差（力量 7.5%、反應 40 毫秒…），每一件都有好有壞
// 遊戲幣不另外存：賺到的＝從比賽經驗、生涯星星、成就、錦標賽名次算出來；餘額＝賺到的－買過的。兩支手機不會多算或少算
const racket = (id, t, col, price, fx, d, x = {}) => ({ id, kind: 'racket', t, col, price, fx, d, ...x });
export const KINDS = [['racket', '球拍'], ['string', '穿線'], ['shoes', '球鞋'], ['paint', '拍框塗裝'], ['face', '拍線顏色'], ['trail', '球路顏色'], ['land', '落地特效'], ['bg', '場館背景'], ['dye', '衣服顏色'], ['hat', '頭飾'], ['wrist', '護腕'], ['eye', '眼鏡'], ['neck', '毛巾']];
export const GROUPS = [
  // 跟「球員 → 角色」同樣三組、同樣順序（2027-01-02 商店整理）；n＝分類鈕上的短名字
  { id: 'gear', t: '裝備', d: '會改變手感', kinds: ['racket', 'string', 'shoes'], n: ['球拍', '穿線', '球鞋'] },
  { id: 'wear', t: '穿搭', d: '只換樣子', kinds: ['dye', 'hat', 'wrist', 'eye', 'neck'], n: ['衣服色', '頭飾', '護腕', '眼鏡', '毛巾'] },
  { id: 'look', t: '球拍與場地', d: '只換樣子', kinds: ['paint', 'face', 'trail', 'land', 'bg'], n: ['塗裝', '拍線', '球路', '落地', '場館'] },
];
export const ITEMS = [
  racket('r0', '標準', [0x1c1c1c, 0x1c1c1c, 0x8a2c2c], 0, {}, '平衡・中管，沒有偏向'),
  racket('rhm', '烈風', [0xb3261e, 0x2a2a2a, 0x1c1c1c], 500, { pow: 1.0, rea: -0.3 }, '頭重・中管，殺球重、揮拍慢'),
  racket('rlm', '飛燕', [0x2fa6c9, 0xe6eef2, 0x1f4f63], 500, { pow: -0.8, rea: 0.4 }, '頭輕・中管，反應快、殺球輕'),
  racket('rms', '快劍', [0x6b7280, 0x1c1c1c, 0xf0f0f0], 500, { pow: 0.4, tec: -0.4 }, '平衡・硬管，球速直接、難控制'),
  racket('rmf', '柳枝', [0x3f9b5b, 0xd8e8dc, 0x2c5a3a], 500, { pow: -0.4, tec: 0.5 }, '平衡・軟管，好控制、力量少一點'),
  racket('rhf', '長弓', [0x8a4fc9, 0x2a2a2a, 0xe8d8f5], 900, { pow: 0.6, tec: 0.5, rea: -0.5 }, '頭重・軟管，靠彈性，但轉拍慢'),
  racket('rlf', '羽扇', [0xf28fb1, 0xffffff, 0xf7d7e2], 900, { pow: -1.1, tec: 0.5, rea: 0.3 }, '頭輕・軟管，網前和防守用，殺不重'),
  racket('rhs', '重錘', [0x151515, 0xd8a53a, 0x151515], 1200, { pow: 1.2, tec: -0.4, rea: -0.3 }, '頭重・硬管，殺球最重，其他都要付代價', { need: '1-6' }),
  racket('rls', '銀針', [0xdfe5ec, 0x9aa7b8, 0x2f4a75], 1200, { pow: -0.5, tec: -0.4, rea: 0.6 }, '頭輕・硬管，平抽快打用', { need: '1-6' }),
  racket('cap', '隊長的球拍', [0x1f4fa8, 0xd8a53a, 0xf2f2f2], 0, { pow: 0.4, tec: 0.3, rea: -0.3 }, '凜用了三年的球拍，攻守都順手，稍微沉一點', { need: '1-6', gift: true }),
  racket('nat', '雷鳴', [0x1b2340, 0xffd23f, 0x5aa8ff], 0, { pow: 0.6, jmp: 0.4, tec: -0.5 }, '全國冠軍颯的球拍，跳殺最重，細膩的球難一點', { need: '3-7', gift: true }),
  racket('four', '四方', [0xa8202c, 0xf3e3b0, 0x2a2a2e], 0, { tec: 0.5, spd: 0.5, pow: -0.5 }, '國家隊一哥玲司的球拍，落點準、步子快，殺球輕一點', { need: '4-6', gift: true }),
  racket('sea', '海牆', [0x24408f, 0xf1e6c8, 0xc9a24a], 0, { rea: 0.5, sta: 0.5, pow: -0.5 }, '鐵壁琉璃的球拍，接得快、撐得久，殺球輕一點', { need: '5-6', gift: true }),
  racket('crown', '王座', [0xf4efe2, 0xd8a53a, 0x1b2340], 0, { tec: 0.4, spd: 0.4, rea: -0.3 }, '世界第一曜的球拍，落點準、步子快，轉拍慢一點', { need: '6-8', gift: true }),
  racket('cty', '花鏡', [0xe9e4f7, 0x7a5cc9, 0xf2a9c9], 0, { tec: 0.6, rea: 0.4, pow: -0.5 }, '縣市冠軍雫的球拍，網前手感最細，殺球輕一點', { need: '2-7', gift: true }),

  { id: 's0', kind: 'string', t: '中磅', price: 0, fx: {}, d: '沒有偏向' },
  { id: 's1', kind: 'string', t: '低磅', price: 200, fx: { pow: 0.5, tec: -0.4 }, d: '線比較軟，彈得出去、落點散' },
  { id: 's2', kind: 'string', t: '高磅', price: 200, fx: { pow: -0.4, tec: 0.5 }, d: '線比較緊，落點準、要自己出力（力量練高扣得少）' },
  { id: 's3', kind: 'string', t: '超高磅', price: 300, fx: { pow: -0.8, tec: 0.9 }, d: '非常緊，控制最好、力量最少（力量練高扣得少）', need: '1-6' },

  { id: 'h0', kind: 'shoes', t: '標準鞋', price: 0, fx: {}, d: '沒有偏向' },
  { id: 'h1', kind: 'shoes', t: '抓地型', price: 600, fx: { spd: 0.6, sta: -0.5 }, d: '起步快，比較耗體力' },
  { id: 'h2', kind: 'shoes', t: '輕量型', price: 600, fx: { sta: 0.6, jmp: -0.4 }, d: '省體力，支撐少、跳得低一點' },
  { id: 'h3', kind: 'shoes', t: '彈力型', price: 600, fx: { jmp: 0.7, spd: -0.4 }, d: '跳得高，橫向移動慢一點' },

  // 拍框塗裝：[拍框, 拍桿, 握把]；拍線顏色：拍面的線。都只有外觀，套在任何一支球拍上
  { id: 'p0', kind: 'paint', t: '原本的顏色', price: 0, d: '用球拍自己的顏色' },
  { id: 'p1', kind: 'paint', t: '純白', col: [0xf5f7fa, 0xdfe5ec, 0xf5f7fa], price: 250, d: '只有外觀' },
  { id: 'p2', kind: 'paint', t: '海藍', col: [0x1f6fd0, 0xe8f1fb, 0x1f3f78], price: 250, d: '只有外觀' },
  { id: 'p3', kind: 'paint', t: '櫻粉', col: [0xf48fb5, 0xffffff, 0xd9648f], price: 250, d: '只有外觀' },
  { id: 'p4', kind: 'paint', t: '薄荷', col: [0x4fc9a6, 0xf2fbf8, 0x2b7d68], price: 250, d: '只有外觀' },
  { id: 'p5', kind: 'paint', t: '紫羅蘭', col: [0x8757d6, 0x2a2140, 0xd8c8f5], price: 250, d: '只有外觀' },
  { id: 'p6', kind: 'paint', t: '火焰', col: [0xe8402a, 0xf2a628, 0x1c1c1c], price: 350, d: '紅框、橘桿' },
  { id: 'p7', kind: 'paint', t: '黑金', col: [0x161616, 0xd8a53a, 0xd8a53a], price: 500, d: '打贏隊長才開放', need: '1-6' },
  { id: 'p8', kind: 'paint', t: '鏡花', col: [0xb9a6f0, 0xfbf7ff, 0x6a4fb3], price: 0, d: '縣市冠軍的專屬塗裝：淡紫框、珍珠白桿', need: '2-7', gift: true },

  { id: 'f0', kind: 'face', t: '白線', col: 0xe8e8e8, price: 0, d: '標準' },
  { id: 'f1', kind: 'face', t: '黑線', col: 0x1a1a1a, price: 150, d: '只有外觀' },
  { id: 'f2', kind: 'face', t: '螢光黃', col: 0xe6f03a, price: 150, d: '只有外觀' },
  { id: 'f3', kind: 'face', t: '天藍線', col: 0x4fc3ff, price: 150, d: '只有外觀' },
  { id: 'f4', kind: 'face', t: '粉紅線', col: 0xff7fb0, price: 150, d: '只有外觀' },
  { id: 'f5', kind: 'face', t: '橘線', col: 0xff8a2b, price: 150, d: '只有外觀' },
  { id: 'f6', kind: 'face', t: '紫線', col: 0xa77bff, price: 150, d: '只有外觀' },
  { id: 'f7', kind: 'face', t: '金線', col: 0xffcf4a, price: 300, d: '打贏隊長才開放', need: '1-6' },

  { id: 't0', kind: 'trail', t: '白', col: 0xffffff, price: 0, d: '標準' },
  { id: 't1', kind: 'trail', t: '天藍', col: 0x5cc8ff, price: 300, d: '只有外觀' },
  { id: 't2', kind: 'trail', t: '櫻粉', col: 0xff9ec4, price: 300, d: '只有外觀' },
  { id: 't3', kind: 'trail', t: '萊姆', col: 0xb6f04a, price: 300, d: '只有外觀' },
  { id: 't4', kind: 'trail', t: '紫', col: 0xb58bff, price: 300, d: '只有外觀' },
  { id: 't5', kind: 'trail', t: '金', col: 0xffc93c, price: 500, d: '只有外觀', need: '1-6' },

  // 落地特效：你打的球落在對面地上時出現（fx 名稱在 main.js 的 landFx）
  { id: 'l0', kind: 'land', t: '沒有', price: 0, d: '標準' },
  { id: 'l1', kind: 'land', t: '漣漪', eff: 'ripple', col: 0x5cc8ff, price: 200, d: '一圈一圈往外擴' },
  { id: 'l2', kind: 'land', t: '星星', eff: 'star', col: 0xffd24a, price: 300, d: '彈出一把星星' },
  { id: 'l3', kind: 'land', t: '花瓣', eff: 'petal', col: 0xff9ec4, price: 350, d: '花瓣飛起來慢慢飄落' },
  { id: 'l4', kind: 'land', t: '水花', eff: 'splash', col: 0x7fd8ff, price: 400, d: '水柱和水珠' },
  { id: 'l5', kind: 'land', t: '火焰', eff: 'fire', col: 0xff7a2b, price: 500, d: '燒起一團火' },
  { id: 'l6', kind: 'land', t: '煙火', eff: 'firework', col: 0xb58bff, price: 600, d: '升空炸開三種顏色' },
  { id: 'l7', kind: 'land', t: '金幣雨', eff: 'coin', col: 0xffc93c, price: 800, d: '噴出一地金幣', need: '1-6' },

  // 衣服顏色（2026-12-23 使用者要求的變裝）：染上衣（洋裝整件），免費、全部一開始就能用（2026-12-23 使用者：改顏色不用賣錢）；染法在 dye.js
  ...[['d0', '原色', null, 0, '每個角色本來的衣服'], ['d1', '紅', 0xd63a3a, 0], ['d2', '橘', 0xf07f2a, 0], ['d3', '黃', 0xe9c22a, 0], ['d4', '綠', 0x2e9e5b, 0], ['d5', '青', 0x2fb3c9, 0], ['d6', '藍', 0x2f6fd8, 0],
    ['d7', '紫', 0x8a4fd0, 0], ['d8', '粉紅', 0xf07aa8, 0], ['d9', '黑', 0x262a33, 0], ['d10', '白', 0xf2f2f0, 0], ['d11', '金', 0xd9a530, 0]].map(([id, t, col, price, d]) => ({ id, kind: 'dye', t, col, price, d: d || '所有角色的上衣都換成這個顏色' })),

  // 配件（2026-12-23 使用者要求）：形狀在 acc.js，照每個角色的頭、手腕、脖子量好再做；頭帶和帽子都戴在頭上，同時只能一個
  { id: 'hd0', kind: 'hat', t: '沒有', price: 0, d: '不戴' },
  ...[['hd1', '紅頭帶', 0xd63a3a], ['hd2', '白頭帶', 0xf2f2f0], ['hd3', '黑頭帶', 0x22252b], ['hd4', '藍頭帶', 0x2f6fd8]].map(([id, t, col]) => ({ id, kind: 'hat', shape: 'headband', t, col, price: 250, d: '綁在額頭，擋汗' })),
  ...[['hd5', '海軍藍運動帽', 0x1f3a6e, 0xf2f2f0], ['hd6', '白色運動帽', 0xf2f2f0, 0x2f6fd8], ['hd7', '紅色運動帽', 0xd63a3a, 0x22252b], ['hd8', '黑色運動帽', 0x22252b, 0xd9a530]].map(([id, t, col, col2]) => ({ id, kind: 'hat', shape: 'cap', t, col, col2, price: 450, d: '帽簷朝前；帽子蓋住頭髮，貓耳會露出來' })),
  { id: 'wb0', kind: 'wrist', t: '沒有', price: 0, d: '不戴' },
  ...[['wb1', '紅護腕', 0xd63a3a], ['wb2', '白護腕', 0xf2f2f0], ['wb3', '黑護腕', 0x22252b], ['wb4', '藍護腕', 0x2f6fd8]].map(([id, t, col]) => ({ id, kind: 'wrist', shape: 'wrist', t, col, price: 200, d: '兩手手腕各一個' })),
  { id: 'gl0', kind: 'eye', t: '沒有', price: 0, d: '不戴' },
  ...[['gl1', '橘色運動眼鏡', 0x22252b, 0xff8a3a], ['gl2', '藍色運動眼鏡', 0xf2f2f0, 0x3fa8ff], ['gl3', '黑色運動眼鏡', 0x22252b, 0x30333a]].map(([id, t, col, col2]) => ({ id, kind: 'eye', shape: 'glasses', t, col, col2, price: 400, d: '包覆式鏡片' })),
  { id: 'tw0', kind: 'neck', t: '沒有', price: 0, d: '不戴' },
  ...[['tw1', '白毛巾', 0xf2f2f0], ['tw2', '藍毛巾', 0x2f6fd8], ['tw3', '粉紅毛巾', 0xf07aa8]].map(([id, t, col]) => ({ id, kind: 'neck', shape: 'towel', t, col, price: 300, d: '掛在脖子上，兩端垂在胸前' })),

  { id: 'b0', kind: 'bg', t: '體育館', theme: 'gym', sw: ['#3b4a66', '#2f5d8a', '#3f9e74'], price: 0, d: '標準' },
  { id: 'b1', kind: 'bg', t: '藍色球館', theme: 'blue', sw: ['#2a4a7a', '#23667a', '#3478b8'], price: 400, d: '藍色場地和看台' },
  { id: 'b2', kind: 'bg', t: '木造球館', theme: 'wood', sw: ['#8a6242', '#7a4f34', '#a8583f'], price: 400, d: '木牆、暖光、紅土色場地' },
  { id: 'b3', kind: 'bg', t: '霓虹夜場', theme: 'neon', sw: ['#271848', '#4a2f86', '#3d3478'], price: 600, d: '深紫場館、紫色燈' },
  { id: 'b4', kind: 'bg', t: '櫻花小鎮', theme: 'sakura', sw: ['#f2a07c', '#f5b3cd', '#46a077'], price: 900, d: '傍晚的山城，雪山、飄落的花瓣，還有電車經過' },
  { id: 'b5', kind: 'bg', t: '黃昏海邊', theme: 'beach', sw: ['#f08a5a', '#d9b283', '#3f87a8'], price: 900, d: '夕陽下的沙灘，海浪一直打上來，有時候會飛過海鷗' },
  { id: 'b6', kind: 'bg', t: '城市星空', theme: 'city', sw: ['#101a3a', '#ffd98a', '#2f5f8f'], price: 1200, d: '戶外，大樓夜景和星星', need: '1-6' },
];
export const BY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const BASE = { racket: 'r0', string: 's0', shoes: 'h0', trail: 't0', paint: 'p0', face: 'f0', land: 'l0', bg: 'b0', dye: 'd0', hat: 'hd0', wrist: 'wb0', eye: 'gl0', neck: 'tw0' };
export const beat = (career, it) => !it.need || !!(career[it.need] || {}).w;
export const owns = (own, career, it) => (it.gift ? beat(career, it) : it.price === 0 || !!own[it.id]);
export const TRIAL = {}; // 角色頁試穿中的（種類 → id）：只改畫面，不存、不上傳、不算擁有
export const equipped = (S, career, kind, real) => { if (!real && TRIAL[kind] && BY[TRIAL[kind]]) return BY[TRIAL[kind]]; const it = BY[(S.eq || {})[kind]]; return it && it.kind === kind && owns(S.own, career, it) ? it : BY[BASE[kind]]; };
// 高磅扣的力量：自己力量越高扣越少（10 點以下照扣、20 點只扣一半；2026-12-01 使用者要求，跟現實一樣揮拍快的人用高磅球速不太掉）
export const stringFx = (it, pow) => ((it.fx || {}).pow < 0 ? { ...it.fx, pow: it.fx.pow * (1 - 0.5 * Math.max(0, Math.min(1, ((pow || 0) - 10) / 10))) } : it.fx || {});
export const gear = (S, career, k, pow = 0) => ['racket', 'string', 'shoes'].reduce((s, kind) => { const it = equipped(S, career, kind); return s + ((kind === 'string' ? stringFx(it, pow) : it.fx || {})[k] || 0); }, 0);
export const look = (S, career) => ({ col: equipped(S, career, 'paint').col || equipped(S, career, 'racket').col, face: equipped(S, career, 'face').col }); // 球拍實際的顏色
export const spent = own => Object.keys(own || {}).reduce((s, id) => s + (BY[id] ? BY[id].price : 0), 0);
export const XP_PER_COIN = 4, STAR_COIN = 30;
export const tourCoin = (base, k) => Math.round(base * k / 2); // 名次獎勵的基本值 × 決賽對手強度 ÷ 2
export const earned = c => Math.floor(c.matchXp / XP_PER_COIN) + c.stars * STAR_COIN + c.achXp + c.tour;

const sg = (v, t) => `${v > 0 ? '+' : '−'}${t}`;
const TXT = {
  pow: g => `力量 ${sg(g, Math.abs(g * 7.5).toFixed(1) + '%')}`,
  tec: g => `技巧 ${sg(g, Math.abs(g * 8 / 0.55).toFixed(1) + '%')}`,
  rea: g => `反應${g > 0 ? '快' : '慢'} ${Math.round(Math.abs(g) * 40)} 毫秒`,
  spd: g => `速度 ${sg(g, Math.abs(g * 7.5).toFixed(1) + '%')}`,
  sta: g => `體力 ${sg(g, Math.round(Math.abs(g) * 20))}`,
  jmp: g => `彈跳 ${sg(g, Math.abs(g * 7.5).toFixed(1) + ' 公分')}`,
};
export const fxList = fx => Object.entries(fx || {}).filter(([, g]) => g).sort((a, b) => b[1] - a[1]).map(([k, g]) => ({ t: TXT[k](g), good: g > 0 }));
const hex = c => '#' + c.toString(16).padStart(6, '0');
export function thumb(it, L) { // L＝現在球拍的顏色（拍框、拍線的小圖畫在你現在的拍子上）
  if (it.kind === 'hat') return `<svg class="th" viewBox="0 0 40 40">${!it.shape ? '<circle cx="20" cy="20" r="11" fill="none" stroke="#b9c3d0" stroke-width="2"/><path d="M12 28L28 12" stroke="#b9c3d0" stroke-width="2"/>' : it.shape === 'headband' ? `<circle cx="20" cy="22" r="11" fill="#e9c9a8"/><path d="M8 19h24v6H8z" fill="${hex(it.col)}" stroke="#4b5a6b" stroke-width="1.2"/>` : `<path d="M8 24c0-9 5-14 12-14s12 5 12 14z" fill="${hex(it.col)}" stroke="#4b5a6b" stroke-width="1.2"/><path d="M20 24h16c0 2-3 3-6 3H20z" fill="${hex(it.col2)}" stroke="#4b5a6b" stroke-width="1.2"/>`}</svg>`;
  if (it.kind === 'wrist') return `<svg class="th" viewBox="0 0 40 40">${it.shape ? `<path d="M6 17h28v4H6z" fill="#e9c9a8"/><rect x="14" y="13" width="9" height="12" rx="2" fill="${hex(it.col)}" stroke="#4b5a6b" stroke-width="1.2"/>` : '<circle cx="20" cy="20" r="11" fill="none" stroke="#b9c3d0" stroke-width="2"/><path d="M12 28L28 12" stroke="#b9c3d0" stroke-width="2"/>'}</svg>`;
  if (it.kind === 'eye') return `<svg class="th" viewBox="0 0 40 40">${it.shape ? `<path d="M5 16c10-3 20-3 30 0v5c-3 5-9 6-13 3h-4c-4 3-10 2-13-3z" fill="${hex(it.col2)}" opacity=".8" stroke="${hex(it.col)}" stroke-width="2.2" stroke-linejoin="round"/>` : '<circle cx="20" cy="20" r="11" fill="none" stroke="#b9c3d0" stroke-width="2"/><path d="M12 28L28 12" stroke="#b9c3d0" stroke-width="2"/>'}</svg>`;
  if (it.kind === 'neck') return `<svg class="th" viewBox="0 0 40 40">${it.shape ? `<path d="M11 6c2 6 16 6 18 0l3 2c-1 4-3 6-5 7v20h-6V17h-2v18h-6V15c-2-1-4-3-5-7z" fill="${hex(it.col)}" stroke="#4b5a6b" stroke-width="1.2" stroke-linejoin="round"/>` : '<circle cx="20" cy="20" r="11" fill="none" stroke="#b9c3d0" stroke-width="2"/><path d="M12 28L28 12" stroke="#b9c3d0" stroke-width="2"/>'}</svg>`;
  if (it.kind === 'dye') return `<svg class="th" viewBox="0 0 40 40"><path d="M14 6l-9 6 4 7 4-2v17h14V17l4 2 4-7-9-6c-1 3-3.5 4.5-6 4.5S15 9 14 6z" fill="${it.col === null ? 'url(#dyeAll)' : hex(it.col)}" stroke="#4b5a6b" stroke-width="1.4" stroke-linejoin="round"/>${it.col === null ? '<defs><linearGradient id="dyeAll" x1="0" x2="1"><stop offset="0" stop-color="#d63a3a"/><stop offset=".5" stop-color="#e9c22a"/><stop offset="1" stop-color="#2f6fd8"/></linearGradient></defs>' : ''}</svg>`;
  if (it.kind === 'face') return `<svg class="th" viewBox="0 0 40 40"><ellipse cx="20" cy="20" rx="14" ry="17" fill="#3d7a5c"/><path d="M10 8v24M15 4v32M20 3v34M25 4v32M30 8v24M7 12h26M6 17h28M6 22h28M8 27h24M12 32h16M12 7h16" stroke="${hex(it.col)}" stroke-width="1.1"/><ellipse cx="20" cy="20" rx="14" ry="17" fill="none" stroke="${hex(L.col[0])}" stroke-width="3"/></svg>`;
  if (it.kind === 'bg') return `<svg class="th" viewBox="0 0 40 40"><rect width="40" height="17" fill="${it.sw[0]}"/><rect y="13" width="40" height="9" fill="${it.sw[1]}"/><path d="M8 22h24l8 18H0z" fill="${it.sw[2]}"/><path d="M11 22L4 40M29 22l7 18M20 22v18M5 33h30" stroke="#fff" stroke-width="1" opacity=".8"/></svg>`;
  if (it.kind === 'land') return `<svg class="th" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="8" fill="#2f6b4d"/>${it.eff ? `<ellipse cx="20" cy="28" rx="12" ry="5" fill="none" stroke="${hex(it.col)}" stroke-width="2"/><g fill="${hex(it.col)}"><circle cx="20" cy="12" r="2.4"/><circle cx="12" cy="16" r="2"/><circle cx="28" cy="16" r="2"/><circle cx="16" cy="21" r="1.6"/><circle cx="25" cy="21" r="1.6"/></g>` : ''}<circle cx="20" cy="28" r="2.5" fill="#fff"/></svg>`;
  if (it.kind === 'paint') it = { kind: 'racket', col: it.col || L.base };
  if (it.kind === 'racket') return `<svg class="th" viewBox="0 0 40 40"><g transform="rotate(38 20 20)"><ellipse cx="20" cy="11" rx="7" ry="9" fill="#f4f7fb" stroke="${hex(it.col[0])}" stroke-width="2.2"/><path d="M15 8h10M14 12h12M16 16h8M18 3v16M22 3v16" stroke="#c6cfda" stroke-width=".8"/><path d="M20 20v9" stroke="${hex(it.col[1])}" stroke-width="1.8"/><path d="M20 29v9" stroke="${hex(it.col[2])}" stroke-width="3.4" stroke-linecap="round"/><path d="M20 29v9" stroke="#0002" stroke-width="3.4" stroke-linecap="round"/></g></svg>`;
  if (it.kind === 'string') { const n = { s1: 3, s0: 4, s2: 5, s3: 7 }[it.id], p = []; for (let i = 0; i < n; i++) { const v = (8 + 24 * i / (n - 1)).toFixed(1); p.push(`M${v} 6V34M6 ${v}H34`); } return `<svg class="th" viewBox="0 0 40 40"><path d="${p.join('')}" stroke="#6b7c91" stroke-width="1.3" fill="none"/></svg>`; }
  if (it.kind === 'shoes') return `<svg class="th" viewBox="0 0 40 40"><path d="M5 14c3 2 6 2 9-1l4 1c3 5 7 8 15 9 2 .5 2 3 2 5H5z" fill="${{ h0: '#c9d1db', h1: '#e4503f', h2: '#7cc5ee', h3: '#f2b632' }[it.id]}" stroke="#4b5a6b" stroke-width="1.4" stroke-linejoin="round"/><path d="M4 28h31v3H4z" fill="#4b5a6b"/></svg>`;
  return `<svg class="th" viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="8" fill="#2f6b4d"/><path d="M6 31C13 10 24 8 34 18" fill="none" stroke="${hex(it.col)}" stroke-width="3" stroke-linecap="round"/><circle cx="34" cy="18" r="3" fill="#fff"/></svg>`;
}
