// 連線對打（企劃 §13.8）：PeerJS 手機直連。只管連線、房號、ping、重連、轉送，不碰遊戲。
// 2026-12-17 改成房主當中心（星狀）：最多 3 個客人都連房主；客人的訊息只送房主，房主再轉給其他人。
// 時間一律用房主的時鐘（hostNow）：客人對房主量時鐘差。房主的 PeerJS id＝bmstory-房號。
const PJ_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm';
const PREFIX = 'bmstory-', MAX_GUESTS = 3;
let PeerCls = null;
async function loadPeer() {
  if (PeerCls) return PeerCls;
  const m = await import(PJ_URL);
  PeerCls = m.Peer || m.default;
  return PeerCls;
}
export const now = () => performance.now() / 1000;
// 這支手機的固定代號：斷線重連時房主認得是誰（測試時同一個瀏覽器開好幾頁，可以用 sessionStorage 的 bm-netcid-test 蓋掉）
const CID = (() => { try { const t = sessionStorage.getItem('bm-netcid-test'); if (t) return t; let c = localStorage.getItem('bm-netcid'); if (!c) localStorage.setItem('bm-netcid', c = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36)); return c; } catch (e) { return 'c' + Math.random().toString(36).slice(2); } })();
// st：idle | opening | waiting（房主開好了）| joining | open（客人連上房主）| lost（客人斷線、重連中）| closed | error
// 房主的連線在 peers（id → { conn, lastRx, lost, lostAt, rtt, route, cid }）
export const NET = { st: 'idle', host: false, code: '', cid: CID, peer: null, conn: null, offset: 0, rtt: 0, err: '', lostAt: 0, route: '', jitter: 0, retryMax: 10, peers: new Map() };
let H = { onMsg: () => {}, onStatus: () => {}, onPeer: () => {} }, pingTimer = 0, retryTimer = 0, samples = [], lastRx = 0;
const status = (st, err = '') => { NET.st = st; NET.err = err; H.onStatus(NET); };
export const hostNow = () => (NET.host ? now() : now() + NET.offset);

// 測試用：__netLag／__netJit 人工延遲和抖動（毫秒；不會讓訊息亂序）、__netCut 假裝斷網
const due = new WeakMap();
function rawTo(c, d) {
  if (!c || !c.open || window.__netCut) return false;
  const lag = Number(window.__netLag) || 0, jit = Number(window.__netJit) || 0;
  if (lag > 0 || jit > 0) { const t = performance.now(), dt = Math.max(due.get(c) || 0, t + lag + Math.random() * jit); due.set(c, dt); setTimeout(() => { try { c.send(d); } catch (e) {} }, dt - t); return true; }
  try { c.send(d); } catch (e) { return false; } return true;
}
// 送出：客人→房主；房主→所有客人（except＝不要送回給誰）
export function send(type, data = {}, except) {
  const d = { ...data, type };
  if (!NET.host) return rawTo(NET.conn, d);
  for (const [id, p] of NET.peers) if (id !== except && !p.lost) rawTo(p.conn, d);
  return true;
}
export const sendTo = (id, type, data = {}) => { const p = NET.peers.get(id); return p ? rawTo(p.conn, { ...data, type }) : false; };

// ---------- 客人那一端 ----------
function wireGuest(conn) {
  if (NET.conn && NET.conn !== conn) { try { NET.conn.close(); } catch (e) {} }
  NET.conn = conn;
  conn.on('open', () => { samples = []; lastRx = now(); NET.route = ''; setTimeout(() => checkRoute(conn), 1500); setTimeout(() => checkRoute(conn), 6000); status('open'); clearInterval(pingTimer); pingTimer = setInterval(beatGuest, 1000); pingHost(); });
  conn.on('data', d => onGuestData(conn, d));
  conn.on('close', () => { if (NET.conn === conn) lostGuest(); });
  conn.on('error', () => { if (NET.conn === conn) lostGuest(); });
}
function onGuestData(conn, d) {
  if (!d || typeof d !== 'object' || conn !== NET.conn || window.__netCut) return; // __netCut：測試用，雙向都斷
  lastRx = now(); if (NET.st === 'lost') status('open'); // 短暫斷訊後又收到了：接著打
  if (d.type === '_pong') { // 時鐘差：房主的時間＋單程延遲－我的時間；取最近幾次裡延遲最小的那一次（最準）
    const t2 = now(), rtt = t2 - d.t;
    samples.push({ rtt, off: d.tb + rtt / 2 - t2 }); if (samples.length > 8) samples.shift();
    const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    NET.rtt = best.rtt; NET.offset = best.off;
    const rs = samples.map(x => x.rtt), mean = rs.reduce((a, b) => a + b, 0) / rs.length; NET.jitter = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length);
    return;
  }
  H.onMsg(d, null);
}
const pingHost = () => rawTo(NET.conn, { type: '_ping', t: now(), r: NET.rtt, route: NET.route });
// 心跳：每秒 ping 房主；5 秒都沒收到東西＝斷線（瀏覽器自己發現 WebRTC 斷掉要很久）
function beatGuest() { pingHost(); if (NET.st === 'open' && now() - lastRx > 5) lostGuest(); }
function lostGuest() {
  if (NET.st === 'closed' || NET.st === 'idle') return;
  if (NET.st !== 'lost') { NET.lostAt = now(); status('lost'); }
  clearTimeout(retryTimer);
  const again = () => { // 每 1.5 秒試著連回房主，retryMax 秒後放棄（比賽中電腦會先接手，所以可以等久一點）
    if (NET.st !== 'lost') return;
    if (now() - NET.lostAt > NET.retryMax) { status('closed', '連線中斷'); return; }
    if (!window.__netCut) try { if (NET.peer.disconnected) NET.peer.reconnect(); wireGuest(NET.peer.connect(PREFIX + NET.code, { reliable: true, serialization: 'json', metadata: { cid: CID } })); } catch (e) {}
    retryTimer = setTimeout(again, 1500);
  };
  retryTimer = setTimeout(again, 800);
}

// ---------- 房主那一端 ----------
function wireHost(conn) {
  const id = conn.peer;
  const P = { conn, lastRx: now(), lost: false, lostAt: 0, rtt: 0, route: '', cid: (conn.metadata && conn.metadata.cid) || '' };
  NET.peers.set(id, P);
  conn.on('data', d => {
    if (!d || typeof d !== 'object' || NET.peers.get(id) !== P) return;
    P.lastRx = now(); if (P.lost) { P.lost = false; H.onPeer('back', id); }
    if (d.type === '_ping') { P.rtt = d.r || 0; P.route = d.route || ''; rawTo(conn, { type: '_pong', t: d.t, tb: now() }); return; }
    H.onMsg(d, id);
  });
  const gone = () => { if (NET.peers.get(id) === P && !P.lost) { P.lost = true; P.lostAt = now(); H.onPeer('lost', id); } };
  conn.on('close', gone); conn.on('error', gone);
}
function beatHost() { // 每條連線：5 秒沒收到＝斷線；再 10 秒＝走了（比賽中由電腦接手）
  const t = now();
  for (const [id, P] of [...NET.peers]) {
    if (!P.lost && t - P.lastRx > 5) { P.lost = true; P.lostAt = t; H.onPeer('lost', id); }
    else if (P.lost && t - P.lostAt > 10) { NET.peers.delete(id); try { P.conn.close(); } catch (e) {} H.onPeer('gone', id); }
  }
}
export function dropPeer(id) { const P = NET.peers.get(id); if (!P) return; NET.peers.delete(id); try { P.conn.close(); } catch (e) {} }
export const peerInfo = id => NET.peers.get(id);
// 房主看自己的延遲：取客人裡最慢的那一個
export function hostRtt() { let r = 0, relay = false; for (const P of NET.peers.values()) { r = Math.max(r, P.rtt || 0); if (P.route === 'relay') relay = true; } return { rtt: r, route: NET.peers.size ? (relay ? 'relay' : 'direct') : '' }; }

function peerErr(e) {
  const t = (e && e.type) || '';
  if (t === 'unavailable-id') return; // 房號撞到：host() 自己換
  if (t === 'peer-unavailable') { if (NET.st === 'joining') status('error', '找不到這個房號（房主可能還沒開，或已經關掉）'); return; }
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') { if (NET.st === 'open' || NET.st === 'lost' || NET.st === 'waiting') { try { NET.peer.reconnect(); } catch (e2) {} return; } status('error', '連不上配對伺服器，檢查一下網路'); return; }
  if (NET.st !== 'open' && NET.st !== 'waiting' && NET.st !== 'lost') status('error', '連線失敗：' + (t || '未知原因'));
}

// 開房間：拿到 4 位數房號（撞到就換一個）
export async function host(handlers) {
  H = { ...H, ...handlers }; close(true);
  NET.host = true; status('opening');
  let P; try { P = await loadPeer(); } catch (e) { status('error', '載入連線元件失敗，檢查一下網路'); return; }
  for (let k = 0; k < 6; k++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    const ok = await new Promise(res => {
      const peer = new P(PREFIX + code, { debug: 0 });
      const fail = e => { if (e && e.type === 'unavailable-id') { peer.destroy(); res(false); } else { peerErr(e); res(null); } };
      peer.once('error', fail);
      peer.once('open', () => { peer.off('error', fail); NET.peer = peer; NET.code = code; res(true); });
    });
    if (ok === null) return;
    if (ok) break;
  }
  if (!NET.peer) { status('error', '拿不到房號，等一下再試'); return; }
  NET.peer.on('error', peerErr);
  NET.peer.on('disconnected', () => { try { NET.peer.reconnect(); } catch (e) {} });
  NET.peer.on('connection', c => {
    const cid = (c.metadata && c.metadata.cid) || '';
    const same = [...NET.peers].find(([, P]) => P.cid && P.cid === cid); // 同一支手機連回來：換成新的連線
    if (!same && NET.peers.size >= MAX_GUESTS) { c.on('open', () => { c.send({ type: '_full' }); setTimeout(() => c.close(), 300); }); return; } // 滿了：第 5 個人進不來
    c.on('open', () => {
      if (same) { NET.peers.delete(same[0]); try { same[1].conn.close(); } catch (e) {} H.onPeer('replaced', same[0], c.peer); }
      wireHost(c); H.onPeer('open', c.peer);
    });
  });
  clearInterval(pingTimer); pingTimer = setInterval(beatHost, 1000);
  status('waiting');
}
// 加入：連到房主
export async function join(code, handlers) {
  H = { ...H, ...handlers }; close(true);
  NET.host = false; NET.code = String(code); status('joining');
  let P; try { P = await loadPeer(); } catch (e) { status('error', '載入連線元件失敗，檢查一下網路'); return; }
  const peer = NET.peer = new P(undefined, { debug: 0 });
  peer.on('error', peerErr);
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
  peer.once('open', () => wireGuest(peer.connect(PREFIX + NET.code, { reliable: true, serialization: 'json', metadata: { cid: CID } })));
  setTimeout(() => { if (NET.st === 'joining') status('error', '連不上房主：可能是網路擋住直連，試試改用手機網路'); }, 15000);
}
addEventListener('pagehide', () => { try { if (NET.host) send('bye'); else if (NET.conn && NET.conn.open) NET.conn.send({ type: 'bye' }); } catch (e) {} }); // 關掉頁面：先說一聲
// 走哪條路：直連，還是繞中繼伺服器（relay）
export async function checkRoute(conn = NET.conn) {
  try {
    const pc = conn && conn.peerConnection; if (!pc) return;
    const st = await pc.getStats(); let pair = null;
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
    if (!pair) return;
    const l = st.get(pair.localCandidateId), r = st.get(pair.remoteCandidateId);
    NET.route = (l && l.candidateType === 'relay') || (r && r.candidateType === 'relay') ? 'relay' : 'direct';
  } catch (e) {}
}
export function close(quiet) {
  clearInterval(pingTimer); clearTimeout(retryTimer);
  try { NET.conn && NET.conn.close(); } catch (e) {}
  for (const P of NET.peers.values()) try { P.conn.close(); } catch (e) {}
  NET.peers.clear();
  try { NET.peer && NET.peer.destroy(); } catch (e) {}
  Object.assign(NET, { conn: null, peer: null, code: '', offset: 0, rtt: 0, err: '', retryMax: 10 });
  if (!quiet) status('idle'); else NET.st = 'idle';
}
