// 連線「選配」（企劃 §13.8，2026-12-10）：純規則，不碰畫面
// load＝{ pts: 六項點數, sk: 帶的絕招（最多 2 個）, gear: { racket, string, shoes }, look: { paint, face, trail, land } }
// 公平模式只看 look 和 gear.racket（球拍顏色）；各自配模式才看 pts、sk、裝備效果。
import * as GR from './growth.js?v=1320';
import * as SK from './skill.js?v=1320';
import * as SH from './shop.js?v=1320';

export const POINTS = 100;                                   // 兩個人都當 50 級
export const GEAR = ['racket', 'string', 'shoes'], LOOK = ['paint', 'face', 'trail', 'land'];
const DEF_PTS = { spd: 15, pow: 20, tec: 20, sta: 15, rea: 15, jmp: 15 };
const pick = a => a[Math.floor(Math.random() * a.length)];
const byKind = kind => SH.ITEMS.filter(i => i.kind === kind);
export const used = p => GR.used(p);

// owned(kind)＝這個種類自己能選的外觀（買過的）
export function defaults(eq) { // eq＝現在身上裝備中的商品 id
  return { pts: { ...DEF_PTS }, sk: ['pow', 'tec'], gear: { racket: 'r0', string: 's0', shoes: 'h0' }, look: { paint: eq.paint, face: eq.face, trail: eq.trail, land: eq.land } };
}
// 檢查一份選配：點數不能超過、絕招要覺醒、裝備和外觀要存在；owns(item) 有給的話，外觀要是自己有的
export function clean(L, eq, owns) {
  const d = defaults(eq), x = L && typeof L === 'object' ? L : d; // 沒存過：用預設那一組（含絕招）
  let pts = {};
  for (const a of GR.ABIL) pts[a.k] = Math.max(0, Math.min(GR.MAX, Math.floor(Number((x.pts || d.pts)[a.k]) || 0)));
  if (GR.used(pts) > POINTS) pts = { ...DEF_PTS };
  const gear = {};
  for (const k of GEAR) { const it = SH.BY[(x.gear || {})[k]]; gear[k] = it && it.kind === k ? it.id : d.gear[k]; }
  const look = {};
  for (const k of LOOK) { const it = SH.BY[(x.look || {})[k]]; look[k] = it && it.kind === k && (!owns || owns(it)) ? it.id : (!owns || owns(SH.BY[d.look[k]]) ? d.look[k] : SH.BASE[k]); }
  return { pts, sk: SK.clean(x.sk, pts), gear, look };
}
// 裝備加成（跟能力值同一把尺）
export const gearFx = (L, k) => GEAR.reduce((s, kind) => { const it = SH.BY[L.gear[kind]] || {}; return s + ((kind === 'string' ? SH.stringFx(it, L.pts.pow) : it.fx || {})[k] || 0); }, 0);
// 畫面上看到的樣子：球拍和拍線顏色、球路顏色、落地特效
export function lookOf(L) {
  const paint = SH.BY[L.look.paint] || {}, racket = SH.BY[L.gear.racket] || SH.BY.r0;
  return { col: paint.col || racket.col, face: (SH.BY[L.look.face] || SH.BY.f0).col, trail: (SH.BY[L.look.trail] || SH.BY.t0).col, land: (SH.BY[L.look.land] || {}).eff || null };
}
// 隨機：兩項點滿（有絕招可帶），其他四項平分剩下的點
export function randomPts() {
  const keys = GR.ABIL.map(a => a.k).sort(() => Math.random() - 0.5), p = Object.fromEntries(keys.map(k => [k, GR.MAX]));
  let over = GR.used(p) - POINTS;
  const rest = keys.slice(2);
  while (over > 0) { const k = pick(rest.filter(r => p[r] > 6)); p[k]--; over--; }
  return p;
}
export const randomSk = pts => GR.ABIL.map(a => a.k).filter(k => SK.awake(pts, k)).sort(() => Math.random() - 0.5).slice(0, SK.SLOTS);
export const randomGear = () => Object.fromEntries(GEAR.map(k => [k, pick(byKind(k)).id]));
export const randomLook = owns => Object.fromEntries(LOOK.map(k => [k, pick(byKind(k).filter(owns)).id]));
