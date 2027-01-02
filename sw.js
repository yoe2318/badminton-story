// 羽球物語：離線也能玩。
// 第一次打開時把遊戲檔案和自己的角色存在手機裡；對手角色選到才下載、下載過就存著。
// 打開時：有網路就拿最新的（3 秒沒回應或沒網路才用存著的）；角色模型和外部程式庫存過就直接用。
// 改版：build_site.py 會換 VERSION，舊的存檔就清掉。
const VERSION = "badminton-1.59.0";
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'm2/player.vrm', 'src/acc.js?v=1590', 'src/account.js?v=1590', 'src/achieve.js?v=1590', 'src/arena.js?v=1590', 'src/arena2.js?v=1590', 'src/board.js?v=1590', 'src/bracket.js?v=1590', 'src/career.js?v=1590', 'src/character.js?v=1590', 'src/daily.js?v=1590', 'src/dye.js?v=1590', 'src/footwork.js?v=1590', 'src/gesture.js?v=1590', 'src/growth.js?v=1590', 'src/guard.js?v=1590', 'src/kit.js?v=1590', 'src/live.js?v=1590', 'src/main.js?v=1590', 'src/net.js?v=1590', 'src/netload.js?v=1590', 'src/physics.js?v=1590', 'src/sfx_data.js?v=1590', 'src/shop.js?v=1590', 'src/shots.js?v=1590', 'src/skill.js?v=1590', 'src/strokes_data.js?v=1590', 'src/tourney.js?v=1590', 'src/uiguide.js?v=1590', 'src/umpire.js?v=1590'];
const LIBS = ["https://cdn.jsdelivr.net/npm/three@0.160.0/", "https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@3.4.5/"];
const MODELS = "badminton-models2"; // 角色模型（m2/ 瘦身版）

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION && k !== MODELS) await caches.delete(k); // 舊的 badminton-models（完整版模型）也清掉
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const cacheFirst = (name) => e.respondWith(caches.open(name).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
  if (LIBS.some((p) => req.url.startsWith(p))) return cacheFirst(VERSION);                 // three.js 等程式庫：版本固定，存過就用
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith("/player.vrm")) return cacheFirst(VERSION);       // 自己的角色：安裝時就存好了，直接用（以前每次打開都重新下載、最多等 3 秒）
  if (url.pathname.endsWith(".vrm")) return cacheFirst(MODELS);               // 其他角色：很大、不常變，下載過就存著
  if (url.pathname.includes("/models/arena/") || url.pathname.includes("/models/kit/")) return cacheFirst(MODELS);     // 場館：同上（戶外場景選到才下載）
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const key = req.mode === "navigate" ? "./" : req;
    const fresh = fetch(req, { cache: "no-cache" }).then((r) => { if (r.ok) c.put(key, r.clone()); return r; });
    const late = new Promise((ok) => setTimeout(() => ok(null), 3000));
    const r = await Promise.race([fresh.catch(() => null), late]);
    if (r && r.ok) return r;
    const hit = await c.match(key);
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  })());
});
