// 帳號與存檔（企劃 §13.2）：Firebase Google 登入＋Firestore，每人一份文件 players/{uid}
// 原則「畫面先動、雲端背景存」：所有變更先存手機（localStorage），再在背景上傳；連不上就留著，之後自動重送。
// 不登入也能玩（訪客）：進度只存這支手機；登入後把手機裡的進度和雲端合併。
// 合併規則：設定＝比「最後修改時間」，新的贏；新手訓練完成的課＝兩邊合起來（進度不會變少）。
// Firebase 從 gstatic 載入；載不到（離線、私人版的網頁限制）就只存手機，不影響玩。

import * as DY from './daily.js?v=14815';
const FB_VER = '10.12.2';
const FB_CONFIG = {
  apiKey: 'AIzaSyDluqz3gmHc9qhNcRxQTxtefGAR0fm0rpA',
  authDomain: 'badminton-story.firebaseapp.com',
  projectId: 'badminton-story',
  storageBucket: 'badminton-story.firebasestorage.app',
  messagingSenderId: '101378605413',
  appId: '1:101378605413:web:d1723ab90db43683c2a18c',
};
const META_KEY = 'bm-acct';
const NO_SYNC = new Set(['demo']); // 只在這次有意義的設定，不同步

// 能力與等級 grow＝{ xp: 每台裝置各自的累計經驗, pts: 六項點數, dev: 這台的代號 }
// 錦標賽 tour＝{ cur: 進行中的那一場, hist: 名次紀錄 }
let meta = (() => { try { return JSON.parse(localStorage.getItem(META_KEY) || '{}'); } catch (e) { return {}; } })();
meta.t = meta.t || {}; // 每個欄位最後修改的時間（毫秒）
meta.s = meta.s || {}; // 雲端上那一份的修改時間：自己沒改過的欄位不上傳，免得舊的蓋掉另一支手機的新的
const mineNewer = f => meta.s[f] === undefined || (meta.t[f] || 0) > meta.s[f];
const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {} };

let fb = null;        // { auth, db, fns }
let user = null;
let hooks = { getLocal: () => ({}), applyRemote: () => {}, replaceLocal: () => {}, onStatus: () => {} };
let status = 'guest'; // guest | loading | syncing | synced | pending | offline | unavailable
let pushTimer = 0, retryN = 0, pulling = false, pulledGen = -1, gen = 0; // gen：登入身分每換一次 +1，前一個帳號還沒回來的連線結果就作廢

function setStatus(s) { status = s; hooks.onStatus(info()); }
export function info() {
  return { status, signedIn: !!user, name: user ? (user.displayName || user.email || '玩家') : '', photo: user ? user.photoURL : '', dirty: !!meta.dirty, lastSync: meta.lastSync || 0, ready: !!fb };
}

// 本機有變更：記下時間、標成待上傳，稍後在背景上傳（連續改很多次只傳一次）
export function touch(field) {
  meta.t[field] = Date.now(); meta.dirty = true; saveMeta();
  if (user) { schedulePush(1500); setStatus('pending'); }
}

function schedulePush(ms) { clearTimeout(pushTimer); pushTimer = setTimeout(push, ms); }

function cleanSettings(s) { const o = {}; for (const k in s) if (!NO_SYNC.has(k)) o[k] = s[k]; return o; }

function withTimeout(p, ms) { return Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]); }

// 這支手機上的進度是誰的（meta.uid）。換成別的帳號登入：前一個人的收起來、換成這個人自己的，不合併
const stashKey = uid => 'bm-acct-' + uid;
function adopt(u) {
  gen++; pulling = false; clearTimeout(pushTimer);
  if (!u) return;
  if (meta.uid && meta.uid !== u.uid) {
    const L = hooks.getLocal();
    let back = null;
    try {
      localStorage.setItem(stashKey(meta.uid), JSON.stringify({ settings: L.settings, lessons: L.lessons, tour: L.tour, grow: L.grow, career: L.career, ach: L.ach, shop: L.shop, daily: L.daily, netCfg: L.netCfg, t: meta.t, dirty: !!meta.dirty }));
      back = JSON.parse(localStorage.getItem(stashKey(u.uid)) || 'null');
    } catch (e) {}
    meta = { t: (back && back.t) || {}, s: {}, dirty: !!(back && back.dirty), uid: u.uid };
    hooks.replaceLocal(back || {});
  } else meta.uid = u.uid; // 同一個人，或還沒登入過的訪客（訪客的進度併進來）
  saveMeta();
}

async function push() {
  if (!user || !fb) return;
  if (pulledGen !== gen) { pull(); return; } // 先看過雲端再上傳（pull 完會自己傳）
  const { db, fns } = fb, g = gen, sent = { settings: meta.t.settings || 0, tour: meta.t.tour || 0, grow: meta.t.grow || 0, shop: meta.t.shop || 0, netcfg: meta.t.netcfg || 0 };
  const L = hooks.getLocal();
  const data = {
    ...(mineNewer('settings') ? { settings: cleanSettings(L.settings || {}), settingsT: sent.settings } : {}),
    lessons: [...(L.lessons || [])].sort((a, b) => a - b), lessonsT: meta.t.lessons || 0,
    // 錦標賽：進行中的那一場存成字串（Firestore 不能存陣列裡的陣列），比最後修改時間；名次紀錄照編號合起來，不會變少
    ...(mineNewer('tour') ? { tourCur: JSON.stringify((L.tour && L.tour.cur) || null), tourT: sent.tour } : {}), tourHist: (L.tour && L.tour.hist) || [],
    // 等級：只寫這台裝置自己的經驗（別台的由別台寫，舊的值不會蓋過新的）；點數比最後修改時間
    ...(L.grow ? { growXp: { [L.grow.dev]: L.grow.xp[L.grow.dev] || 0 }, ...(mineNewer('grow') ? { growPts: L.grow.pts || {}, growSk: L.grow.sk || [], growT: sent.grow } : {}) } : {}),
    ...(Object.keys(L.career || {}).length ? { career: L.career } : {}), // 空的不傳（Firestore 會把空的 map 當成整個換掉）； 生涯的星星只會增加：雲端照每一顆星合起來
    ...(L.ach && Object.keys(L.ach.got).length ? { achGot: L.ach.got } : {}), ...(L.ach && L.ach.n[L.ach.dev] ? { achN: { [L.ach.dev]: L.ach.n[L.ach.dev] } } : {}), // 成就：達成的合起來；次數只寫這台的
    // 商店：買過的合起來，裝備中的比最後修改時間
    ...(L.shop && Object.keys(L.shop.own).length ? { shopOwn: L.shop.own } : {}), ...(L.shop && Object.keys(L.shop.eq).length && mineNewer('shop') ? { shopEq: L.shop.eq, shopT: sent.shop } : {}),
    ...(L.netCfg && mineNewer('netcfg') && meta.t.netcfg ? { netCfg: JSON.stringify(L.netCfg), netCfgT: sent.netcfg } : {}), // 連線配置：比最後修改時間（存成字串，裡面有陣列）
    ...(L.daily && Object.keys(L.daily).length ? { daily: L.daily } : {}), // 每日練習：逐天、逐個任務合起來
    name: user.displayName || '', updatedAt: Date.now(),
  };
  setStatus('syncing');
  try {
    await withTimeout(fns.setDoc(fns.doc(db, 'players', user.uid), data, { merge: true }), 10000);
    if (g !== gen) return;
    for (const f in sent) if (mineNewer(f)) meta.s[f] = sent[f];
    meta.dirty = Object.keys(sent).some(mineNewer); meta.lastSync = Date.now(); saveMeta(); retryN = 0; // 上傳途中又改了：留著再傳一次
    if (meta.dirty) schedulePush(1500);
    setStatus('synced');
  } catch (e) {
    if (g !== gen) return;
    if (e && e.code === 'permission-denied') { console.warn('雲端拒絕寫入', e); setStatus('pending'); return; }
    retryN++; setStatus(navigator.onLine === false ? 'offline' : 'pending');
    schedulePush(Math.min(60000, 5000 * retryN)); // 連不上：5 秒、10 秒…最多 1 分鐘後重送
  }
}

// 從雲端拿下來和手機的合併；有變就套用到遊戲，再把合併後的結果傳上去
async function pull() {
  if (!user || !fb || pulling) return;
  pulling = true;
  const { db, fns } = fb, g = gen;
  try {
    const snap = await withTimeout(fns.getDoc(fns.doc(db, 'players', user.uid)), 10000);
    if (g !== gen) return;
    const R = snap.exists() ? snap.data() : null;
    pulledGen = gen;
    if (R) for (const f of ['settings', 'tour', 'grow', 'shop']) if (R[f + 'T'] !== undefined) meta.s[f] = R[f + 'T'];
    if (R && R.netCfgT !== undefined) meta.s.netcfg = R.netCfgT;
    const L = hooks.getLocal();
    let changed = false, needPush = !R || !!meta.dirty;
    const out = {};
    if (R && R.settings && (R.settingsT || 0) > (meta.t.settings || 0)) { out.settings = cleanSettings(R.settings); meta.t.settings = R.settingsT; changed = true; }
    else if (R && (meta.t.settings || 0) > (R.settingsT || 0)) needPush = true;
    if (R && Array.isArray(R.lessons)) {
      const mine = new Set(L.lessons || []), union = new Set([...mine, ...R.lessons]);
      if (union.size > mine.size) { out.lessons = [...union]; changed = true; }
      if (union.size > R.lessons.length) needPush = true;
      meta.t.lessons = Math.max(meta.t.lessons || 0, R.lessonsT || 0);
    }
    if (R && (R.tourCur !== undefined || R.tourHist)) {
      const T = L.tour || { cur: null, hist: [] }, ids = new Set(T.hist.map(x => x.id)), add = (R.tourHist || []).filter(x => !ids.has(x.id));
      const newer = (R.tourT || 0) > (meta.t.tour || 0);
      if (add.length || newer) {
        out.tour = { hist: [...T.hist, ...add] };
        if (newer) { try { out.tour.cur = JSON.parse(R.tourCur || 'null'); } catch (e) { out.tour.cur = null; } meta.t.tour = R.tourT; }
        changed = true;
      }
      if (T.hist.length + add.length > (R.tourHist || []).length || (meta.t.tour || 0) > (R.tourT || 0)) needPush = true;
    } else if (R && L.tour && (L.tour.cur || L.tour.hist.length)) needPush = true;
    if (L.ach) {
      const g = { ...L.ach.got }, n = JSON.parse(JSON.stringify(L.ach.n)), d = L.ach.dev, rg = (R && R.achGot) || {}, rn = (R && R.achN) || {};
      let up = false;
      for (const k in rg) if (!g[k] || rg[k] < g[k]) { g[k] = rg[k]; up = true; }
      for (const v in rn) for (const k in rn[v]) if ((rn[v][k] || 0) > ((n[v] || {})[k] || 0)) { (n[v] ||= {})[k] = rn[v][k]; up = true; }
      if (up) { out.ach = { got: g, n }; changed = true; }
      if (Object.keys(g).some(k => !rg[k]) || Object.keys(n[d] || {}).some(k => n[d][k] > ((rn[d] || {})[k] || 0))) needPush = true;
    }
    if (L.shop) {
      const own = { ...((R && R.shopOwn) || {}), ...L.shop.own }, n = o => Object.keys(o || {}).length, newer = R && R.shopEq && (R.shopT || 0) > (meta.t.shop || 0);
      if (n(own) > n(L.shop.own) || newer) { out.shop = { own }; if (newer) { out.shop.eq = { ...R.shopEq }; meta.t.shop = R.shopT; } changed = true; }
      if (n(own) > n(R && R.shopOwn) || (meta.t.shop || 0) > ((R && R.shopT) || 0)) needPush = true;
    }
    if (L.career) {
      const size = o => Object.values(o || {}).reduce((s, x) => s + Object.keys(x).length, 0), o = {};
      for (const k of new Set([...Object.keys(L.career), ...Object.keys((R && R.career) || {})])) o[k] = { ...(L.career[k] || {}), ...(((R && R.career) || {})[k] || {}) };
      if (size(o) > size(L.career)) { out.career = o; changed = true; }
      if (size(o) > size(R && R.career)) needPush = true;
    }
    if (R && R.netCfg && (R.netCfgT || 0) > (meta.t.netcfg || 0)) { try { out.netCfg = JSON.parse(R.netCfg); meta.t.netcfg = R.netCfgT; changed = true; } catch (e) {} }
    else if ((meta.t.netcfg || 0) > ((R && R.netCfgT) || 0)) needPush = true;
    if (L.daily) {
      const o = DY.merge((R && R.daily) || {}, L.daily); // 任務以雲端先有的為準（兩支手機看到同一組）
      if (DY.sig(o) !== DY.sig(L.daily)) { out.daily = o; changed = true; }
      if (DY.sig(o) !== DY.sig((R && R.daily) || {})) needPush = true;
    }
    if (L.grow) {
      const xp = { ...L.grow.xp }; let up = false;
      for (const k in (R && R.growXp) || {}) if ((R.growXp[k] || 0) > (xp[k] || 0)) { xp[k] = R.growXp[k]; up = true; }
      const newer = R && R.growPts && (R.growT || 0) > (meta.t.grow || 0);
      if (up || newer) { out.grow = { xp }; if (newer) { out.grow.pts = { ...R.growPts }; out.grow.sk = R.growSk || []; meta.t.grow = R.growT; } changed = true; }
      const d = L.grow.dev;
      if ((xp[d] || 0) > ((R && R.growXp && R.growXp[d]) || 0) || (R && (meta.t.grow || 0) > (R.growT || 0))) needPush = true;
    }
    saveMeta();
    if (changed) hooks.applyRemote(out);
    if (needPush) await push(); else { meta.lastSync = Date.now(); saveMeta(); setStatus(meta.dirty ? 'pending' : 'synced'); }
  } catch (e) {
    if (g !== gen) return;
    setStatus(navigator.onLine === false ? 'offline' : 'pending');
    setTimeout(() => { if (g === gen) pull(); }, 15000);
  } finally { if (g === gen) pulling = false; }
}

export async function initAccount(h) {
  hooks = { ...hooks, ...h };
  setStatus('loading');
  try {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const [appM, authM, fsM] = await withTimeout(Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]), 15000);
    const app = appM.initializeApp(FB_CONFIG);
    const auth = authM.getAuth(app);
    const db = fsM.getFirestore(app);
    fb = { auth, db, fns: { ...authM, ...fsM } };
    authM.getRedirectResult(auth).catch(() => {}); // 從 Google 登入頁跳回來時接住結果
    authM.onAuthStateChanged(auth, u => {
      user = u || null; adopt(user);
      if (user) { setStatus('syncing'); pull(); } else setStatus('guest');
    });
  } catch (e) {
    console.warn('登入服務載入失敗，只存在這支手機', e);
    setStatus('unavailable');
    return;
  }
  addEventListener('online', () => { if (user) { retryN = 0; pull(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && user) pull(); }); // 回到遊戲時拿另一支手機的新進度
}

export async function signIn() {
  if (!fb) return;
  const { auth, fns } = fb;
  const provider = new fns.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try { await fns.signInWithPopup(auth, provider); }
  catch (e) {
    const code = e && e.code || '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/cancelled-popup-request') { await fns.signInWithRedirect(auth, provider); return; }
    if (code === 'auth/popup-closed-by-user') return;
    throw e;
  }
}
export async function signOut() {
  if (!fb) return;
  if (meta.dirty && user) { try { await push(); } catch (e) {} } // 登出前把還沒傳的傳上去
  await fb.fns.signOut(fb.auth);
}
// 測試用：模擬雲端（不碰真的資料）
export const __acct = { get meta() { return meta; }, push, pull, setFake(f, u) { fb = f; user = u; adopt(u); } };
