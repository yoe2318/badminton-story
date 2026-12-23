// 錦標賽對戰圖（左右兩半、決賽在中間；2026-12-01 使用者選 B）：只負責把賽事畫成 SVG 字串

// nodes[r][k]＝第 r 輪第 k 格坐著誰、他這一輪的比分（r＝最後一格是冠軍）
function model(T) {
  const L = Math.log2(T.n), N = [];
  for (let r = 0; r <= L; r++) {
    N[r] = [];
    for (let k = 0; k < T.n >> r; k++) {
      let id = null;
      if (r === 0) { const m = T.rounds[0][k >> 1]; id = k & 1 ? m.b : m.a; }
      else { const R = T.rounds[r - 1]; if (R && R[k].w !== null) id = R[k].w; }
      const m = r < L && T.rounds[r] ? T.rounds[r][k >> 1] : null;
      let sc = '';
      if (m && m.w !== null) {
        const g = m.score.split('　').map(s => s.split(':').map(Number));
        sc = g.length === 1 ? g[0][k & 1] : g.filter(x => x[k & 1] > x[1 - (k & 1)]).length; // 三局兩勝寫贏幾局
      }
      N[r][k] = { id, sc, won: m && m.w !== null ? m.w === id : null, m };
    }
  }
  return { L, N };
}
export function matchAt(T, r, k) { return model(T).N[r]?.[k]?.m || null; } // 點到的那一格是哪一場

export function drawBracket(T, esc) {
  const { L, N } = model(T), W = 360, half = T.n / 2, sp = T.n === 8 ? 62 : 46, top = 74, w0 = T.n === 8 ? 72 : 66, st = (W / 2 - 4 - w0) / (L - 1);
  const Y = (r, k) => top + sp * ((k % (half >> r) + 0.5) * 2 ** r), H = top + sp * half + 4;
  const XL = r => (r === 0 ? 4 : 4 + w0 + (r - 1) * st);
  const nm = id => { const p = T.players[id]; return esc(p.names ? p.names.map(n => n[0]).join('・') : p.name); }; // 雙打（兩個人一組）格子小：每人取第一個字
  const cls = n => (n.id === 0 && n.won !== false ? 'me' : n.won ? 'win' : '');
  const nc = n => (n.id === 0 ? 'me' : n.won === false ? 'out' : '');
  const next = n => n.m && n.m.w === null && (n.m.a === 0 || n.m.b === 0);
  const tx = (x, y, s, size, c = '', a = 'start') => `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${a}" class="${c}">${s}</text>`;
  const ln = []; let s = '';
  for (let r = 0; r < L; r++) N[r].forEach((n, k) => {
    const right = k >= half >> r, f = x => (right ? W - x : x), x0 = f(XL(r)), x1 = f(r === 0 ? 4 + w0 : XL(r) + st), y = Y(r, k), nx = next(n);
    ln.push([r < L - 1 ? `M${r === 0 ? x1 : x0} ${y}H${x1}V${Y(r + 1, k >> 1)}` : `M${x0} ${y}H${W / 2}V58`, cls(n)]);
    const a = Math.min(x0, x1), b = Math.abs(x1 - x0), mx = a + b / 2;
    if (r === 0) {
      s += `<rect x="${a}" y="${y - 15}" width="${b}" height="30" rx="6" class="bx ${n.id === 0 && n.won !== false ? 'me' : ''} ${nx ? 'nx' : ''}"/>`;
      const P = T.players[n.id];
      if (P.names) { const c2 = nc(n) + (n.won || n.id === 0 ? ' b' : ''); s += tx(a + 6, y - 2, esc(P.names[0]), 10.5, c2) + tx(a + 6, y + 10, esc(P.names[1]), 10.5, c2); } // 雙打：兩個名字上下排
      else s += tx(a + 6, y + 4.5, nm(n.id) + (n.id ? `<tspan font-size="9" dx="3" class="out">${P.lv}</tspan>` : ''), 12.5, nc(n) + (n.won || n.id === 0 ? ' b' : ''));
      if (n.sc !== '') s += tx(a + b - 5, y + 4.5, n.sc, 11, n.won ? 'b' : 'out', 'end');
    } else if (n.id !== null) {
      s += tx(mx, y - 5, nm(n.id), 11.5, 'b ' + (nx && n.id ? 'hl' : nc(n)), 'middle');
      if (n.sc !== '') s += tx(mx, y + 14, n.sc, 10.5, n.won ? '' : 'out', 'middle');
      else if (nx) s += tx(mx, y + 13, '下一場', 8.5, 'hl', 'middle');
    }
    s += `<rect class="hit" data-r="${r}" data-k="${k}" x="${a}" y="${y - 20}" width="${b}" height="40"/>`;
  });
  const ord = ['', 'win', 'me'];
  const wires = ln.sort((p, q) => ord.indexOf(p[1]) - ord.indexOf(q[1])).map(p => `<path class="w ${p[1]}" d="${p[0]}"/>`).join('');
  const c = N[L][0], cc = c.id === null ? '' : c.id === 0 ? 'me' : 'win';
  const cup = `<path class="cupi ${cc}" transform="translate(${W / 2 - 12},10)" d="M7 4h10v5a5 5 0 0 1-10 0zM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/>`;
  return `<svg class="bracket" viewBox="0 0 ${W} ${H}" role="img" aria-label="對戰圖">${wires}${cup}${tx(W / 2, 52, c.id === null ? '冠軍' : nm(c.id), c.id === null ? 11 : 15, c.id === null ? 'out' : 'b ' + cc, 'middle')}${s}</svg>`;
}
