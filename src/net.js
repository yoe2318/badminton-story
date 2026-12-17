// 連線對打（企劃 §13.8，2026-12-10）：PeerJS 手機直連。只管連線、房號、ping、重連，不碰遊戲。
// 房主的 PeerJS id＝bmstory-房號；朋友連過去。PeerJS 內建免費的配對伺服器、Google STUN 和它自己的 TURN 中繼。
const PJ_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm';
const PREFIX = 'bmstory-';
let PeerCls = null;
async function loadPeer() {
  if (PeerCls) return PeerCls;
  const m = await import(PJ_URL);
  PeerCls = m.Peer || m.default;
  return PeerCls;
}
export const now = () => performance.now() / 1000;
// st：idle | opening | waiting（房主等人）| joining | open | lost（斷線、重連中）| closed | error
export const NET = { st: 'idle', host: false, code: '', peer: null, conn: null, offset: 0, rtt: 0, err: '', lostAt: 0, route: '', jitter: 0 }; // route：direct＝兩支手機直連、relay＝繞中繼伺服器（比較慢）
let H = { onMsg: () => {}, onStatus: () => {} }, pingTimer = 0, retryTimer = 0, samples = [], lastRx = 0;
const status = (st, err = '') => { NET.st = st; NET.err = err; H.onStatus(NET); };

function wire(conn) {
  if (NET.conn && NET.conn !== conn) { try { NET.conn.close(); } catch (e) {} }
  NET.conn = conn;
  conn.on('open', () => { samples = []; lastRx = now(); NET.route = ''; setTimeout(checkRoute, 1500); setTimeout(checkRoute, 6000); status('open'); clearInterval(pingTimer); pingTimer = setInterval(beat, 1000); ping(); });
  conn.on('data', d => onData(conn, d));
  conn.on('close', () => { if (NET.conn === conn) lost(); });
  conn.on('error', () => { if (NET.conn === conn) lost(); });
}
function onData(conn, d) {
  if (!d || typeof d !== 'object' || conn !== NET.conn) return;
  lastRx = now(); if (NET.st === 'lost') status('open'); // 短暫斷訊後又收到了：接著打
  if (d.type === '_ping') { raw({ type: '_pong', t: d.t, tb: now() }); return; }
  if (d.type === '_pong') { // 時鐘差：對方的時間＋單程延遲－我的時間；取最近幾次裡延遲最小的那一次（最準）
    const t2 = now(), rtt = t2 - d.t;
    samples.push({ rtt, off: d.tb + rtt / 2 - t2 }); if (samples.length > 8) samples.shift();
    const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    NET.rtt = best.rtt; NET.offset = best.off;
    const rs = samples.map(x => x.rtt), mean = rs.reduce((a, b) => a + b, 0) / rs.length; NET.jitter = Math.sqrt(rs.reduce((a, b) => a + (b - mean) ** 2, 0) / rs.length); // 延遲的抖動
    return;
  }
  H.onMsg(d);
}
let lastDue = 0;
const raw = d => { // __netLag／__netJit：測試用的人工延遲和抖動（毫秒）；抖動不會讓訊息亂序（可靠連線本來就不會亂序）
  const c = NET.conn; if (!c || !c.open || window.__netCut) return false;
  const lag = Number(window.__netLag) || 0, jit = Number(window.__netJit) || 0;
  if (lag > 0 || jit > 0) { const t = performance.now(), due = Math.max(lastDue, t + lag + Math.random() * jit); lastDue = due; setTimeout(() => { try { c.send(d); } catch (e) {} }, due - t); return true; }
  try { c.send(d); } catch (e) { return false; } return true;
};
const ping = () => raw({ type: '_ping', t: now() });
// 心跳：每秒互相 ping；5 秒都沒收到東西＝斷線（瀏覽器自己發現 WebRTC 斷掉要很久）
function beat() { ping(); if (NET.st === 'open' && now() - lastRx > 5) lost(); else if (NET.st === 'lost' && NET.host && now() - NET.lostAt > 10) status('closed', '連線中斷'); }
export const send = (type, data = {}) => raw({ ...data, type });
// 對方的時間換成我的時間
export const toLocal = t => t - NET.offset;

function lost() {
  if (NET.st === 'closed' || NET.st === 'idle') return;
  if (NET.st !== 'lost') { NET.lostAt = now(); status('lost'); }
  if (!NET.host) { // 朋友：每 1.5 秒試著連回房主，10 秒後放棄
    clearTimeout(retryTimer);
    const again = () => {
      if (NET.st !== 'lost') return;
      if (now() - NET.lostAt > 10) { status('closed', '連線中斷'); return; }
      try { if (NET.peer.disconnected) NET.peer.reconnect(); wire(NET.peer.connect(PREFIX + NET.code, { reliable: true, serialization: 'json' })); } catch (e) {}
      retryTimer = setTimeout(again, 1500);
    };
    retryTimer = setTimeout(again, 800);
  } else setTimeout(() => { if (NET.st === 'lost' && now() - NET.lostAt >= 10) status('closed', '連線中斷'); }, 10200); // 房主：等朋友連回來（心跳也會檢查）
}
function peerErr(e) {
  const t = (e && e.type) || '';
  if (t === 'unavailable-id') return; // 房號撞到：host() 自己換
  if (t === 'peer-unavailable') { if (NET.st === 'joining') status('error', '找不到這個房號（房主可能還沒開，或已經關掉）'); return; }
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') { if (NET.st === 'open' || NET.st === 'lost') { try { NET.peer.reconnect(); } catch (e2) {} return; } status('error', '連不上配對伺服器，檢查一下網路'); return; }
  if (NET.st !== 'open') status('error', '連線失敗：' + (t || '未知原因'));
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
  NET.peer.on('connection', c => { if (NET.conn && NET.conn.open && NET.st === 'open') { c.on('open', () => { c.send({ type: '_full' }); setTimeout(() => c.close(), 300); }); return; } wire(c); }); // 已經有人了：第三個人進不來；斷線的朋友連回來＝換成新的連線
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
  peer.once('open', () => wire(peer.connect(PREFIX + NET.code, { reliable: true, serialization: 'json' })));
  setTimeout(() => { if (NET.st === 'joining') status('error', '連不上房主：可能是網路擋住直連，試試改用手機網路'); }, 15000);
}
addEventListener('pagehide', () => { if (NET.conn && NET.conn.open) try { NET.conn.send({ type: 'bye' }); } catch (e) {} }); // 關掉頁面：先跟對方說一聲
// 目前走哪條路：兩邊直連，還是繞中繼伺服器（relay）
export async function checkRoute() {
  try {
    const pc = NET.conn && NET.conn.peerConnection; if (!pc) return;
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
  try { NET.peer && NET.peer.destroy(); } catch (e) {}
  Object.assign(NET, { conn: null, peer: null, code: '', offset: 0, rtt: 0, err: '' });
  if (!quiet) status('idle'); else NET.st = 'idle';
}
