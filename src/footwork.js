// 腳步規劃：照真實羽球步法（右手持拍）排好每一步的落腳點和時間，身體由每一步帶著走。
// 參考：研究_真實動作.md 的 4c 節（正手／反手網前、正手後場、頭頂、反手後場、側邊、回位）。
// 本地座標：lat＞0 往右（正手邊），fwd＞0 往網前。
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function frame(a, P) {
  const s = a.side;
  const W = (lat, fwd) => ({ x: P.x + lat * s, z: P.z - fwd * s });
  const L = (x, z) => ({ lat: (x - P.x) * s, fwd: (P.z - z) * s });
  return { W, L };
}
// 世界座標的方向角（給腳尖用）
const yawOf = (dx, dz) => Math.atan2(dx, dz);

// a：球員；S：要站的位置；o：{ contact, tStart, tHit, stroke, low, start }
export function planMove(a, S, o) {
  const P = o.start || { ...a.pos };
  const { W, L } = frame(a, P);
  const rel = L(S.x, S.z);
  const dist = Math.hypot(rel.lat, rel.fwd);
  const C = o.contact ? L(o.contact.x, o.contact.z) : null;
  const moves = [];
  const add = (foot, f, bodyFrac, dur, lift, yaw, lunge, weight) => moves.push({
    foot, to: W(f.lat, f.fwd), body: W(rel.lat * bodyFrac, rel.fwd * bodyFrac), dur, lift, yaw, lunge: !!lunge, weight: weight || 0,
  });
  // 右腳跨向擊球點（從最後站的位置出發）
  const lungeFoot = () => {
    if (!C) return { lat: rel.lat + 0.2, fwd: rel.fwd + 0.5 };
    const dx = C.lat - rel.lat, df = C.fwd - rel.fwd, dl = Math.hypot(dx, df) || 1;
    const reach = clamp(dl - (o.killStep ? 0.3 : 0.55), 0.4 + 0.15 * (o.wide || 0), o.killStep ? 0.85 : 1.2); // 前腳停在球前約 0.55 m：手臂＋拍子伸出去剛好打到（不是腳踩到球下面） // 撲球：最後一步爆發性大步跨出、身體保持高
    return { lat: rel.lat + (dx / dl) * reach, fwd: rel.fwd + (df / dl) * reach };
  };
  const stance = (foot, frac) => ({ lat: rel.lat * frac + (foot === 'R' ? 0.2 : -0.2), fwd: rel.fwd * frac + (foot === 'R' ? 0.04 : -0.04) });
  const at2 = (f, ld, ft) => ({ lat: rel.lat * f + rel.lat / dist * ld + (ft === 'R' ? 0.1 : -0.1), fwd: rel.fwd * f + rel.fwd / dist * ld }); // 腳落在身體前面 ld 公尺（跑步）
  const front = rel.fwd > 0.45 && rel.fwd >= Math.abs(rel.lat) * 0.6;
  const rear = !(o.wide > 0.3 && (O38() || rel.fwd > -1.3)) && rel.fwd < -0.45 && -rel.fwd >= Math.abs(rel.lat) * 0.6;
  const fh = rel.lat >= -0.2;
  // 從前面被打到後場（2027-01-01 使用者：會倒退走過去，現實是趕快轉身再看打不打得到）：時間不夠側身並步的，不管高球低球都轉身跑
  const avail0 = o.tHit != null ? o.tHit - 0.03 - o.tStart : 9, bkS = /^b(over|under|side|lift|net|kill)$/.test(o.stroke || '');
  const turnRun = !O38() && rear && dist > 1.6 && dist > avail0 * 2.9;
  const reachLow = o.low; // 低球、網前球：最後一步一定是右腳跨步

  if (dist < 0.3 && !reachLow) {
    if (dist > 0.12) add(rel.lat >= 0 ? 'R' : 'L', stance(rel.lat >= 0 ? 'R' : 'L', 1), 1, 0.18, 0.05, 0); // 小調整
  } else if (front || (reachLow && !rear)) {
    if (fh) { // 正手網前：（遠的話）左腳並步 → 右腳跨步
      // 遠：右腳先往球的方向踏一小步 → 左腳並步跟到右腳後面（不超過右腳）→ 右腳大跨步。重心一直跟著右腳走（不會變成左腳在前、身體壓在左腳上）
      if (dist > 1.0 && !FO()) { // 影片骨架（黃嘉欣 1 號點）：左腳先跨一大步到身體前面（約 0.23 秒）→ 右腳大跨步（騰空約 0.4 秒），身體在兩步各走約一半
        const f = clamp((dist - 1.55) / dist, 0.28, 0.42); add('L', { lat: rel.lat * f + rel.lat / dist * 0.36 - 0.1, fwd: rel.fwd * f + rel.fwd / dist * 0.36 }, f, 0.2, 0.09, -0.2); moves[moves.length - 1].big = true;
      } else if (dist > 1.6) {
        const r1 = { lat: rel.lat * 0.3 + 0.18, fwd: rel.fwd * 0.3 + 0.03 };
        add('R', r1, 0.3, 0.17, 0.07, -0.2);
        const ul = rel.lat / dist, uf = rel.fwd / dist; // 前進方向
        add('L', { lat: r1.lat - ul * 0.16 - 0.2, fwd: r1.fwd - uf * 0.16 }, 0.42, 0.14, 0.04, -0.2); // 左腳靠到右腳的左後方
      } else if (dist > 1.0) add('L', { lat: Math.min(rel.lat * 0.45 - 0.1, 0), fwd: Math.min(rel.fwd * 0.45 - 0.15, 0.3) }, 0.4, 0.18, 0.06, -0.15); // 近：左腳小並步（停在右腳左後方）→ 右腳跨步
      add('R', lungeFoot(), 1, 0.27, 0.13, -0.2, !o.kill); // 右腳跨出、落地那一刻擊球（撲球教學：Hit and Land）；高的跳撲不跨
    } else { // 反手網前：以左腳為軸轉身 → 右腳跨過去
      if (dist > (PO() ? 1.0 : 1.5) && !FO()) { const f = clamp((dist - 1.55) / dist, 0.28, 0.42); add('L', { lat: rel.lat * f + rel.lat / dist * 0.36 - 0.1, fwd: rel.fwd * f + rel.fwd / dist * 0.36 }, f, 0.2, 0.09, 0.6); moves[moves.length - 1].big = true; } // 影片骨架（2 號點）：左腳往球的方向跨一大步，不是原地轉
      else add('L', { lat: -0.28 + rel.lat * 0.2, fwd: 0.08 + rel.fwd * 0.2 }, 0.25, 0.16, 0.05, 0.6);
      add('R', lungeFoot(), 1, 0.29, 0.13, 0.85, !o.kill);
    }
  } else if (rear && dist > 1.6 && (turnRun || o.chase || (V16() && o.stroke === 'bover' && o.tHit != null && dist > (o.tHit - 0.03 - o.tStart) * 3.3))) { // 趕不上（例如從網前衝回左後角）：轉身交叉大步跑，不是小碎步
    // 轉身跑：前面沒打到、球從頭上過去 —— 先蹬地轉身，左右腳交叉大步跑向後場，最後一步踩定再揮
    const bk = O38() ? o.stroke === 'bover' : bkS, lowR = !O38() && reachLow, Y = bk ? 2.3 : lowR ? -2.0 : -1.4, ul = rel.lat / dist, uf = rel.fwd / dist;
    const px = -uf, pz = ul; // 跟跑步方向垂直（交叉步左右偏移用）
    const at = (f, off) => ({ lat: rel.lat * f + px * off, fwd: rel.fwd * f + pz * off });
    // 2027-01-01 照影片骨架（How視頻 eiiYpbCJ3Nc「被動步法」，作者同意；用場地線校正成公尺，左右各兩趟）：正手＝左腳當軸、右腳直接跨 1.5 m；反手＝左腳小步 0.3 m 轉到 75°、右腳繞一大步 2.1 m，踩到時骨盆 170～177°（幾乎背對網）
    const vid = !O39() && lowR, last = vid && bk ? 0.8 : 0.55, two = vid && dist < last + 1.25; // two：不遠，兩步就到，中間不用跑
    if (two && !bk) add('L', { lat: -0.16 + rel.lat * 0.08, fwd: rel.fwd * 0.08 }, 0.12, 0.17, 0.04, -1.05);
    else if (bk && !O35()) { const k = Math.min(0.42, 0.12 + 0.34 / dist); add('L', at(k, 0.16), 0.14, 0.16, 0.06, 1.4); } // 反手：左腳先往後踩遠一點，骨盆轉得過去，右腳再繞過來（以前左腳踩在原地，右腳繞到它後面，兩腳就交叉）
    else add(bk ? 'L' : 'R', at(0.12, bk ? -0.12 : 0.14), 0.12, 0.13, 0.06, bk ? 1.4 : -1.25); // 蹬地轉身
    const runEnd = Math.max(0.12, (dist - last) / dist), n = two ? 0 : Math.max(1, Math.ceil((runEnd - 0.12) * dist / 1.0));
    let foot = bk ? 'R' : 'L'; const sf = (bk || lowR) && !O35() ? -1.6 : 1; // 背對網跑：人轉過去了，右腳在場地的左邊、左腳在右邊（以前照面向網的擺，右腳從左腳外側繞，兩腿就交叉）
    for (let i = 1; i <= n; i++) {
      const f = 0.12 + (runEnd - 0.12) * i / n;
      add(foot, at(f, (foot === 'R' ? 0.07 : -0.07) * sf), f, 0.15, 0.1, Y); // 交叉跑：腳落在跑步線上（不是並步拉開），一步約 0.95 m
      foot = foot === 'R' ? 'L' : 'R';
    }
    // 影片左右兩邊同一個規律：踩到時，跨出去的方向（球）在身體正前方偏右約 33°（正手往右後 148° → 骨盆右轉 115°；反手往左後 135° → 左轉 170°）
    const vYaw = () => { const f0 = (dist - last) / dist, ph = C ? Math.atan2(-(C.lat - rel.lat * f0), C.fwd - rel.fwd * f0) : bk ? 2.36 : -2.58, t = bk ? (ph < -1.5 ? ph + 6.283 : ph) : ph > 1.5 ? ph - 6.283 : ph; return bk ? clamp(t + 0.58, two ? 1.5 : 1.9, 3.0) : clamp(t + 0.58, -2.1, two ? -1.05 : -1.6); };
    if (two) foot = 'R';
    if (foot === 'L') add('L', at(runEnd + 0.03, -0.12 * Math.sign(sf)), runEnd + 0.03, 0.14, 0.06, bk ? 2.3 : lowR ? -1.9 : -1.3); // 最後跑的是右腳：左腳再補一步，才換右腳（不會同一腳連踩）
    if (lowR) { add('R', lungeFoot(), 1, !vid ? 0.25 : two ? 0.36 : bk ? 0.3 : 0.27, 0.1, !vid ? (bk ? 1.9 : -1.6) : vYaw(), true); if (vid) moves[moves.length - 1].long = true; } // 低球：跑到旁邊，最後一步跨出去撈
    else if (bk) add('R', { lat: rel.lat - 0.2, fwd: rel.fwd - 0.3 }, 1, 0.24, 0.1, 2.3, true);
    else {
      add('R', { lat: rel.lat + 0.3, fwd: rel.fwd - 0.12 }, 1, 0.2, 0.08, -1.1, false, 0.3); // 右腳踩定、側身準備頭頂
    }
    moves.forEach(m => { m.run = true; }); // 衝刺：步子比平常快（2026-12-24 使用者：跑快一點）
  } else if (rear) {
    if (o.stroke === 'bover' && V17()) { // 影片骨架（小圆子羽毛球 kafyROtdvTc、Badminton Insight 8QMCAK3O7FU，都經作者同意）：身體跟著右腳跨步慢慢轉過去，不是一開始就轉完。近：左腳當軸 → 右腳一大步；遠：右腳先靠過來 → 左腳 → 右腳一大步
      if (dist > 1.75) { add('R', at2(0.28, 0.08, 'R'), 0.28, 0.19, 0.07, 0.75); add('L', at2(0.56, 0.28, O35() ? 'L' : 'R'), 0.57, 0.2, 0.08, 1.35); }
      else add('L', { lat: -0.2 + rel.lat * 0.1, fwd: rel.fwd * 0.1 - 0.04 }, 0.12, 0.17, 0.04, 0.95);
      add('R', { lat: rel.lat - 0.2, fwd: rel.fwd - 0.3 }, 1, 0.32, 0.12, 1.9, true);
    } else if (o.stroke === 'bover' && V16()) { // 影片骨架（黃嘉欣「後場反拍對角」pKJs97N0XPE，CC BY，104～121 秒）：左腳原地當軸轉身（約 0.17 秒就轉到側面）→ 右腳從身體前面跨一大步到角落，踩下去的同時擊球。路遠：中間多跑右、左兩步
      add('L', { lat: -0.2 + rel.lat * 0.1, fwd: rel.fwd * 0.1 - 0.04 }, 0.12, 0.17, 0.05, 1.35);
      if (dist > 1.75) { add('R', at2(0.42, 0.3, 'R'), 0.4, 0.2, 0.1, 1.7); add('L', at2(0.62, 0.25, 'L'), 0.62, 0.18, 0.08, 1.8); }
      add('R', { lat: rel.lat - 0.2, fwd: rel.fwd - 0.3 }, 1, 0.3, 0.12, 1.9, true);
    } else if (o.stroke === 'bover') { // 反手後場：左腳轉身、背對網 → 右腳大步跨到角落
      add('L', { lat: -0.25 + rel.lat * 0.25, fwd: rel.fwd * 0.25 }, 0.25, 0.18, 0.06, 1.4);
      if (dist > 1.8) add('R', stance('R', 0.62), 0.62, 0.22, 0.1, 2.3);
      add('R', { lat: rel.lat - 0.2, fwd: rel.fwd - 0.3 }, 1, 0.26, 0.1, 2.3, true);
    } else if (fh) { // 正手後場：側身並步 —— 右腳往後約 0.6 m → 左腳跟上（不超過右腳）→ 重複 → 右腳到位
      if (FO()) {
        const n = Math.max(1, Math.round(dist / 0.65));
        for (let i = 1; i <= n; i++) {
          const f = i / n, half = (i - 0.5) / n;
          add('R', { lat: rel.lat * f + 0.3, fwd: rel.fwd * f - 0.12 }, i === n ? 1 : half, 0.2, 0.08, -1.1, false, i === n ? 0.3 : 0); // 最後一步重心壓在右腳；側身約 63°
          if (i < n) add('L', { lat: rel.lat * f + 0.02, fwd: rel.fwd * f + 0.2 }, f, 0.16, 0.05, -1.1);
        }
      } else { // 影片骨架（黃嘉欣 後場步法）：並步比較大（一組約 0.9 m）、每一步身體走一樣遠，右腳落在身體前面、左腳靠到右腳旁邊不超過
        if (!PO()) { // 影片（後場兩點高遠）：右腳小步 → 左腳越過右腳 → 右腳踩定、側身約 80°；路遠就多一組。踩定時右腳在身體後面、左腳在前面
          const n = Math.max(1, Math.round((dist / 0.55 + 1) / 2)), N = 2 * n - 1, w = i => (i === 1 ? 0.7 : 1), T = N - 0.3 * (N > 1 ? 1 : 0); let c = 0;
          for (let i = 1; i <= N; i++) { c += N > 1 ? w(i) : 1; const f = c / T, ft = i % 2 ? 'R' : 'L', k = i === N; add(ft, k ? { lat: rel.lat + 0.18, fwd: rel.fwd - 0.36 } : at2(f, 0.3, ft), Math.min(1, f), k ? 0.22 : i === 1 ? 0.18 : 0.2, 0.09, i === 1 ? -0.9 : -1.3, false, k ? 0.2 : 0); }
        } else {
        const n = Math.max(1, Math.round((dist / 0.45 + 1) / 2)), N = 2 * n - 1, ul = rel.lat / dist, uf = rel.fwd / dist;
        for (let i = 1; i <= n; i++) {
          const fr = (2 * i - 1) / N, fl = 2 * i / N, r = { lat: rel.lat * fr + ul * 0.3 + 0.12, fwd: rel.fwd * fr + uf * 0.3 };
          add('R', i === n ? { lat: rel.lat + 0.3, fwd: rel.fwd - 0.12 } : r, fr, 0.23, 0.1, -1.1, false, i === n ? 0.3 : 0);
          if (i < n) add('L', { lat: r.lat - ul * 0.14 - 0.12, fwd: r.fwd - uf * 0.14 + 0.05 }, fl, 0.16, 0.06, -1.1);
        }
        }
      }
    } else if (V16() && dist > 1.3) { // 影片骨架（黃嘉欣「3 號點與 4 號點腳步跑法」GjTi9-1PIIQ，CC BY，46 秒、86 秒）：右腳先蹬過來靠到左腳旁邊、身體同時轉側 → 左腳往左後 → 右腳踩定、側身約 85°。路遠就多一組
      const n = Math.max(1, Math.round((dist - 0.6) / 1.5)), N = 2 * n + 1, w = i => (i === 1 ? 0.75 : i === N ? 1.15 : 1); let T = 0, c = 0; for (let i = 1; i <= N; i++) T += w(i);
      for (let i = 1; i <= N; i++) { c += w(i); const f = c / T, ft = i % 2 ? 'R' : 'L', k = i === N; add(ft, k ? { lat: rel.lat - 0.08, fwd: rel.fwd - 0.36 } : at2(f, i === 1 ? 0.2 : 0.3, ft), Math.min(1, f), k ? 0.24 : i === 1 ? 0.21 : 0.19, i === 1 ? 0.1 : 0.09, i === 1 ? -0.75 : k ? -1.48 : -1.35, false, k ? 0.2 : 0); }
    } else if (!PO()) { // 影片（左後場頭頂）：左腳小步 → 右腳往左後大步踩定、側身約 75°；路遠就先多一組
      const n = Math.max(1, Math.round(dist / 1.25)), N = 2 * n; let c = 0; const T = n * 2;
      for (let i = 1; i <= N; i++) { c += i % 2 ? 0.8 : 1.2; const f = c / T, ft = i % 2 ? 'L' : 'R', k = i === N; add(ft, k ? { lat: rel.lat - 0.12, fwd: rel.fwd - 0.36 } : at2(f, 0.3, ft), Math.min(1, f), k ? 0.24 : 0.19, 0.09, i === 1 ? -0.7 : -1.2, false, k ? 0.2 : 0); }
    } else { // 頭頂側（左後場）：右腳先往後蹬、轉身 → 左腳往左後方跨到位，重心壓在左腳
      add('R', { lat: rel.lat * 0.45 + 0.22, fwd: rel.fwd * 0.45 + 0.05 }, 0.45, 0.18, 0.07, -0.6);
      add('L', { lat: rel.lat - 0.25, fwd: rel.fwd - 0.12 }, 1, 0.24, 0.1, -0.7, false, 0.3);
    }
  } else if (rel.lat >= 0) { // 正手側邊：（遠的話）左腳並步 → 右腳側跨
    if (dist > 0.75 && !PO()) add('L', { lat: rel.lat * 0.4 + 0.06, fwd: rel.fwd * 0.4 }, 0.4, 0.17, 0.05, -0.3); // 影片（中場接殺、抽球）：左腳先靠過來 → 右腳跨出去
    else if (dist > 1.1) { // 並步：右腳先往右移 → 左腳靠過來（停在右腳左邊，不交叉）→ 右腳再跨出去
      add('R', { lat: rel.lat * 0.4 + 0.22, fwd: rel.fwd * 0.4 }, 0.4, 0.16, 0.06, -0.3);
      add('L', { lat: rel.lat * 0.4 - 0.12, fwd: rel.fwd * 0.4 }, 0.45, 0.15, 0.05, -0.3);
    }
    add('R', o.mid ? lungeFoot() : stance('R', 1), 1, 0.26, 0.1, -0.45, o.mid);
  } else { // 反手側邊：左腳轉 → 右腳交叉跨過去
    add('L', { lat: -0.15 + rel.lat * 0.25, fwd: rel.fwd * 0.25 }, 0.25, 0.16, 0.06, 0.8);
    add('R', o.mid ? lungeFoot() : { lat: rel.lat - 0.1, fwd: rel.fwd + 0.15 }, 1, 0.29, 0.12, 1.0, true);
  }
  // 來不及跑完小步（2026-12-30 使用者：網前雙腳在後、重心在前）：以前照樣先跑小步，球到了大步還沒跨出去。真人會省掉小步直接跨：球到的那一刻前腳剛好落地
  if (!RO() && !globalThis.__noFlow && reachLow && !rear && C && !o.killStep && !o.kill && !o.chase && dist > 0.3) {
    const spd = a.spdK || 1, avail = (o.tHit - 0.03 - o.tStart) * spd, need = splitSteps(moves.map(m => ({ ...m })), P, a.side).reduce((s, m) => s + m.dur, 0); // 補完小碎步的總時間
    if (avail < need * 0.85 - 0.02) {
      const A = Math.max(avail, 0.17), k = Math.min(1, 4.8 * Math.max(avail, 0.06) / dist); // 身體最快約 4.8 m/s（跟以前趕路時一樣）：到不了的部分靠跨步和伸手
      if (avail < 0.17 && o.now != null) o = { ...o, tStart: Math.min(o.tStart, Math.max(o.now, o.tHit - 0.2)) }; // 連反應都來不及：反射式跨一小步
      rel.lat *= k; rel.fwd *= k; moves.length = 0;
      const yw = fh ? -0.2 : 0.85, D = dist * k, pre = Math.max(0, D - 1.1), n = pre > 0.15 ? Math.ceil(pre / 0.95) : 0, ds = n ? Math.max(0.13, pre / n * 0.2) : 0, dl = Math.max(0.22, Math.min(1.1, D) * 0.29), g = Math.max(1, A / (n * ds + dl)); // 一、兩個大步衝＋跨步，時間剛好填滿
      for (let i = 1; i <= n; i++) { const f = pre * i / n / D, ft = (n - i) % 2 === 0 ? 'L' : 'R'; add(ft, { lat: rel.lat * f + (ft === 'L' ? -0.17 : 0.17), fwd: rel.fwd * f + 0.05 }, f, ds * g, 0.09, yw); moves[moves.length - 1].run = true; }
      add('R', lungeFoot(), 1, dl * g, 0.12, yw, true);
    }
  }
  if (!O38() && rear) moves.forEach(m => { m.turn = true; }); // 往後場：骨盆要真的轉過去（character.js 的 legSide）
  return schedule(moves, P, o.tStart, o.tHit, C ? o.contact : null, a.side, !!o.killStep, a.spdK || 1, a);
}

// 回位：跨步後右腳先蹬回，再用並步回到中間
export function planRecover(a, base, tStart, afterLunge, feet, pace = 1) { // pace：步子快慢（>1 走回去、<1 快速回位）
  const P = { ...a.pos };
  const { W, L } = frame(a, P);
  const rel = L(base.x, base.z);
  const dist = Math.hypot(rel.lat, rel.fwd);
  if (dist < 0.35) return null;
  const moves = [];
  let frac = 0;
  const bv = V16() && a.swingKind === 'bover' && afterLunge && Math.abs(tStart - (a.swingT ?? -9)) < 0.6; // 反手打完
  const ov = ['over', 'rth', 'bover'].includes(a.swingKind) && Math.abs(tStart - (a.swingT ?? -9)) < 0.5;
  const bs = !O38() && afterLunge && rel.lat > 0.45 && rel.lat > Math.abs(rel.fwd) * 0.45 && /^b(under|side|lift)$/.test(a.swingKind || '') && Math.abs(tStart - (a.swingT ?? -9)) < 0.6;
  if (!bs && !PO() && (bv || Math.abs(rel.fwd) > Math.abs(rel.lat) * 0.8) && dist > 0.6) { // 影片：前後回位是兩腳輪流跑（不是並步）。打完網前：右腳先往後大步蹬回；打完後場：兩腳剛交換、右腳在前，左腳先往前
    const n = Math.max(2, Math.round((dist + (afterLunge ? 0.2 : 0)) / 0.55)), ul = rel.lat / dist, uf = rel.fwd / dist; let ft = bv ? 'L' : afterLunge ? 'R' : ov ? 'L' : rel.fwd > 0 ? 'R' : 'L';
    for (let i = 1; i <= n; i++) {
      const f0 = afterLunge ? Math.min(0.35 / dist, 1 / n) : 1 / n, f = f0 + (1 - f0) * (i - 1) / (n - 1), k = i >= n - 1, sd = ft === 'R' ? 0.2 : -0.2, ld = k ? 0 : 0.28, g = k ? 1 : f; // 最後兩步：兩腳在位置上張開站好
      moves.push({ foot: ft, to: W(rel.lat * g + ul * ld + sd * (k ? 1 : 0.6), rel.fwd * g + uf * ld + (ft === 'R' ? 0.04 : -0.04)), body: W(rel.lat * f, rel.fwd * f), dur: (i === 1 && afterLunge ? 0.24 : 0.165) * pace, lift: 0.08, yaw: bv && i === 1 ? 0.75 : 0 }); // 反手（影片）：左腳先收到右腳旁邊、身體轉回來，再往中間跑
      ft = ft === 'R' ? 'L' : 'R';
    }
    const fw = schedule(moves, P, tStart, null, null, a.side, false, a.spdK || 1); if (fw) fw.recover = true; return fw;
  }
  if (bs) { // 反手側接完（羽球密碼 cefX-IpwqPs，作者同意，三趟）：左腳當軸不動，右腳從外面畫一大步繞回來（約 1.3 m），骨盆跟著從側面轉回正面；右腳踩定，左腳才跟上
    frac = Math.min(1, 0.4 / dist); const f2 = Math.min(1, 0.78 / dist);
    moves.push({ foot: 'R', to: W(rel.lat * frac + 0.34, rel.fwd * frac + 0.04), body: W(rel.lat * frac, rel.fwd * frac), dur: 0.36 * Math.min(pace, 1.2), lift: 0.07, yaw: 1.7, y2: 0.35 });
    moves.push({ foot: 'L', to: W(rel.lat * f2 - 0.18, rel.fwd * f2 - 0.04), body: W(rel.lat * f2, rel.fwd * f2), dur: 0.18 * pace, lift: 0.07, yaw: 0.2 }); frac = f2;
  } else if (afterLunge) { // 右腳蹬回、收到左腳旁
    frac = Math.min(1, 0.35 / dist);
    moves.push({ foot: 'R', to: W(rel.lat * frac + 0.2, rel.fwd * frac + 0.04), body: W(rel.lat * frac, rel.fwd * frac), dur: 0.24, lift: 0.08, yaw: 0 });
  }
  // 並步：一次約 0.75 公尺，左右交替（新版：真的並步——領頭腳先跨、另一腳跟上靠攏，身體一直面向網）
  const SL = RO() ? 0.75 : 0.58, n = Math.max(1, Math.ceil((dist * (1 - frac)) / SL)); // 回位：步子短、步頻快（速度不變）
  const sideways = Math.abs(rel.lat) > Math.abs(rel.fwd) * 0.8;
  let foot = afterLunge ? 'L' : sideways ? (rel.lat < 0 ? 'L' : 'R') : 'R'; // 側向回位：往哪邊移就那邊的腳先動（不交叉）；前後回位：右腳先（後場往前回時後面的右腳先上）
  if (bs && frac > 0.97) ; else if (!RO()) { // 並步：領頭的腳（往哪邊移就哪隻；往前後移時右腳領）跨出去、身體跟著到位，另一腳靠過來（不交叉）
    const lead = bs ? 'R' : sideways ? (rel.lat < 0 ? 'L' : 'R') : (rel.fwd > 0 ? 'R' : 'L'), trail = lead === 'R' ? 'L' : 'R', o = ft => (ft === 'R' ? 0.2 : -0.2);
    const m = Math.max(1, Math.ceil((dist * (1 - frac)) / (FO() ? 1.0 : 0.82))), kq = FO() ? 1 : 0.88; // 一組並步約 1 m、0.29 秒（約 3.5 m/s，跟以前回位一樣快；每一步都要看得到）
    for (let i = 1; i <= m; i++) {
      const f = frac + ((1 - frac) * i) / m, fm = frac + ((1 - frac) * (i - 0.4)) / m;
      moves.push({ foot: lead, to: W(rel.lat * f + o(lead) * 1.15, rel.fwd * f + (lead === 'R' ? 0.04 : -0.04)), body: W(rel.lat * fm, rel.fwd * fm), dur: 0.17 * kq * pace, lift: 0.1, yaw: 0 });
      moves.push({ foot: trail, to: W(rel.lat * f + o(trail) * 0.85, rel.fwd * f + (trail === 'R' ? 0.04 : -0.04)), body: W(rel.lat * f, rel.fwd * f), dur: 0.12 * kq * pace, lift: 0.07, yaw: 0 });
    }
  } else for (let i = 1; i <= n; i++) {
    const f = frac + ((1 - frac) * i) / n;
    moves.push({ foot, to: W(rel.lat * f + (foot === 'R' ? 0.2 : -0.2), rel.fwd * f + (foot === 'R' ? 0.04 : -0.04)), body: W(rel.lat * f, rel.fwd * f), dur: (RO() ? 0.21 : 0.21 * SL / 0.75) * pace, lift: 0.07, yaw: 0 });
    foot = foot === 'R' ? 'L' : 'R';
  }
  const fw = schedule(moves, P, tStart, null, null, a.side, false, a.spdK || 1);
  if (fw) fw.recover = true; // 回位：可以放鬆走
  return fw;
}

// 跳殺之後：空中身體帶著往前（剪刀腳、右腳在前落地），一落地馬上往前衝（殺上網，準備撲對手擋回來的球）
// fall＝擊球後還要多久落地；target＝衝到哪裡
export function planJumpFollow(a, target, tStart, fall) {
  const P = { ...a.pos };
  const { W, L } = frame(a, P);
  const rel = L(target.x, target.z);
  const drift = 0.45; // 空中往前帶的距離
  const moves = [{ foot: 'R', to: W(0.2, drift + 0.3), body: W(rel.lat * 0.1, drift), dur: fall, lift: 0, yaw: 0, air: true }];
  const left = { lat: rel.lat * 0.9, fwd: rel.fwd - drift };
  const dist = Math.hypot(left.lat, left.fwd);
  if (rel.fwd > drift + 0.3) { // 還要往前：左腳先蹬出去、大步衝
    const n = Math.max(1, Math.ceil(dist / 0.7));
    let foot = 'L';
    for (let i = 1; i <= n; i++) {
      const f = i / n, b = { lat: rel.lat * 0.1 + left.lat * f, fwd: drift + left.fwd * f };
      moves.push({ foot, to: W(b.lat + (foot === 'R' ? 0.18 : -0.18), b.fwd + 0.1), body: W(b.lat, b.fwd), dur: 0.17, lift: 0.1, yaw: 0 });
      foot = foot === 'R' ? 'L' : 'R';
    }
  }
  const fw = schedule(moves, P, tStart, null, null, a.side, false, a.spdK || 1);
  if (fw) { fw.recover = false; fw.rush = true; } // 衝刺：不是放鬆的回位
  return fw;
}

// 排時間：一步接一步；最後的跨步要在擊球前一瞬間落地；時間不夠就整體加快（最快到 55%）
// 一步身體最多移 0.7 m（跨步 1 m）；距離太遠就在前面補小碎步（左右腳交替），不讓一步跨太大、看起來像瞬移
const RO = () => !!globalThis.__rhythmOld; // 測試用：舊的腳步節奏
const O39 = () => !!globalThis.__v14839; // 測試用：1.48.40 之前
const O38 = () => !!globalThis.__v14838; // 測試用：1.48.39 之前
const O35 = () => !!globalThis.__v14835; // 測試用：1.48.36 之前
const V17 = () => !(RO() || globalThis.__v14816); // 測試用：1.48.17 照另外兩支影片再修反手後場之前
const V16 = () => !(RO() || globalThis.__v14815); // 測試用：1.48.16 照影片骨架改左後場之前
const PO = () => FO() || !!globalThis.__paoOld; // 測試用：2026-12-30 照包建邦影片（作者同意）改兩點步伐之前
const FO = () => !!globalThis.__fwOld || RO(); // 測試用：2026-12-30 照影片骨架改步伐之前
const LUNGE_LEG = 0.57; // 跨步落地時，前腳至少在身體前面多遠（公尺）
const STEP_CAP = 0.8, STEP_CAP2 = 0.8, LUNGE_CAP = 1.2; // 步子跟以前一樣大（2026-12-30 試過 0.62：太碎，看起來像在滑） // 步子大一點（影片比對：真人大步蹬地）
function splitSteps(moves, P, side) {
  const out = []; let from = { ...P };
  for (const m of moves) {
    const dx = m.body.x - from.x, dz = m.body.z - from.z, d = Math.hypot(dx, dz);
    const cap = m.lunge ? (out.length && out[out.length - 1].big ? 1.6 : LUNGE_CAP) : m.run || m.big ? 1.05 : RO() ? STEP_CAP : STEP_CAP2, sec = m.run ? 0.19 : 0.24; // 每公尺最少幾秒：衝刺約 5.3 m/s、平常約 4.2 m/s
    let extra = Math.ceil(d / cap) - 1;
    // 補的步要和前一步換腳：不然會出現同一隻腳連踩兩次（例如左、左、右跨步）
    const prevFoot = out.length ? out[out.length - 1].foot : null;
    if (extra > 0 && prevFoot && ((extra - 1) % 2 === 0 ? (m.foot === 'R' ? 'L' : 'R') : m.foot) === prevFoot) extra++;
    if (extra > 0) {
      const lastBody = m.lunge ? d - cap : d * extra / (extra + 1); // 補的步走到哪
      for (let i = 1; i <= extra; i++) {
        const f = (lastBody * i / extra) / d, bx = from.x + dx * f, bz = from.z + dz * f;
        const ld = FO() || m.run ? 0 : Math.min(0.36, lastBody / extra * 0.5); // 影片：腳落在身體前面，身體再從上面過去（後腿才不會被拖直）
        const foot = (extra - i) % 2 === 0 ? (m.foot === 'R' ? 'L' : 'R') : m.foot; // 交替，最後一步換回原本那隻腳
        out.push({ foot, to: { x: bx + dx / d * ld + (foot === 'R' ? 0.17 : -0.17) * side, z: bz + dz / d * ld }, body: { x: bx, z: bz }, dur: Math.max(m.run ? 0.14 : 0.17, (lastBody / extra) * sec), lift: 0.06, yaw: m.yaw, run: m.run, turn: m.turn });
      }
      const st = Math.hypot(m.body.x - (from.x + dx * lastBody / d), m.body.z - (from.z + dz * lastBody / d));
      m.dur = Math.max(m.dur, st * sec);
    } else m.dur = Math.max(m.dur, d * sec); // 一步的平均速度不超過約 4.2 m/s（短距離衝刺）
    out.push(m); from = m.body;
  }
  return out;
}
function schedule(moves, P, tStart, tHit, contact, side = 1, lateStart = false, spd = 1, a = {}) { // spd：步子快慢（1＝玩家的速度）
  if (!moves.length) return null;
  moves = splitSteps(moves, P, side);
  if (spd !== 1) moves.forEach(m => { if (!m.air) m.dur /= spd; });
  let total = moves.reduce((s, m) => s + m.dur, 0);
  if (tHit != null) {
    const avail = tHit - 0.03 - tStart;
    if (avail < total) { const k = clamp(avail / total, moves.some(m => m.run) ? 0.8 : 0.85, 1); moves.forEach(m => { m.dur *= k; }); total *= k; }
  }
  // 時間多（2026-12-30 使用者：網前會頓一下，雙腳在後、重心在前）：以前先跑完小步再停著等跨步。現在步子放慢、把時間走滿，一路走到跨出去；還有剩就晚一點起步（在準備姿勢看球）
  if (!RO() && !globalThis.__noFlow && !lateStart && tHit != null && moves[moves.length - 1].lunge && !moves.some(m => m.run)) {
    let slack = tHit - 0.03 - tStart - total;
    if (slack > 0.02) {
      const k = Math.min(1.35, 1 + slack / total); moves.forEach((m, i) => { m.dur *= i === moves.length - 1 ? Math.min(k, 1.2) : k; }); total = moves.reduce((s, m) => s + m.dur, 0);
      slack = tHit - 0.03 - tStart - total; const wait = Math.min(0.25, Math.max(0, slack)); tStart += wait; slack -= wait;
      if (slack > 0.02 && moves.length > 1) { const L = total - moves[moves.length - 1].dur, q = 1 + slack / L; for (let i = 0; i < moves.length - 1; i++) moves[i].dur *= q; total += slack; }
    }
  }
  // 撲球（搶網）：算好時間才起跑，一路衝到擊球那一刻（不提早到網前站著等）
  if (lateStart && tHit != null) tStart = Math.max(tStart, tHit - 0.03 - total);
  let cur = tStart, from = { ...P };
  moves.forEach((m, i) => {
    const last = i === moves.length - 1;
    m.t0 = last && m.lunge && tHit != null ? Math.max(cur, tHit - 0.03 - m.dur) : cur;
    // 跨步：重心跟著往前腳移（停在兩腳之間、偏前腳），不要身體留在原地、腳伸老遠
    if (m.lunge) m.body = { x: m.body.x + (m.to.x - m.body.x) * 0.42, z: m.body.z + (m.to.z - m.body.z) * 0.42 };
    else if (m.weight) m.body = { x: m.body.x + (m.to.x - m.body.x) * m.weight, z: m.body.z + (m.to.z - m.body.z) * m.weight }; // 重心壓在這隻腳
    m.stepLen = Math.hypot(m.body.x - from.x, m.body.z - from.z);
    if (!m.air) m.lift = Math.max(m.lift || 0, Math.min(0.17, 0.04 + m.stepLen * 0.15)); // 步子大就抬高（跑步的樣子）；空中那一段不算
    m.bodyFrom = from; from = m.body; cur = m.t0 + m.dur;
    if (m.lunge && contact) m.toe = yawOf(contact.x - m.to.x, contact.z - m.to.z);
    if (m.lunge && contact && !RO() && !globalThis.__knOld) { // 2026-12-30 使用者：蹲下像青蛙。前腳要踩在身體前面夠遠（小腿接近垂直、大腿接近水平），腳尖和膝蓋對著跨出去的方向；以前踩在屁股下面、腳尖又對著旁邊的球，膝蓋就往外頂
      const dx = m.to.x - m.body.x, dz = m.to.z - m.body.z, d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const ux = dx / d, uz = dz / d; const leg = a.rig && a.rig.L1 ? (a.rig.L1 + a.rig.L2) * 0.71 : LUNGE_LEG; let k = Math.max(d, leg); // 腿長的跨遠一點
        if (uz * side < 0) k = Math.max(d, Math.min(k, (m.body.z * side - 0.12) / (-uz * side))); // 腳不要踩過網
        m.to = { x: m.body.x + ux * k, z: m.body.z + uz * k }; m.toe = yawOf(ux, uz);
      }
    }
  });
  if (!RO()) spreadLunge(moves, P);
  if (tHit != null && !globalThis.__v14837) footFirst(moves, tHit, a);
  return { moves, end: cur };
}
// 趕的時候（2027-01-02）：前腳先踩到地再擊球。以前 36% 的跨步是球打出去了腳才落地（中位晚 0.11 秒）。
// 只有腳提早落地，身體照原來的時間走（踩到之後重心再跟上去），所以人到的位置、打不打得到球都不變
function footFirst(moves, tHit, a) {
  const m = moves[moves.length - 1]; if (!m.lunge || m.air) return;
  const end = m.t0 + m.dur, want = tHit - 0.015; if (end <= want + 0.005) return;
  const prev = moves[moves.length - 2], t0 = Math.max(prev ? prev.t0 + prev.dur * 0.6 : m.t0 - 0.06, Math.min(m.t0, want - 0.15)), d = Math.max(0.11, want - t0);
  m.ft0 = t0; m.fd = Math.min(d, end - t0);
  const u = clamp((t0 + m.fd - m.t0) / m.dur, 0, 1), F = m.bodyFrom || m.body, bx = F.x + (m.body.x - F.x) * u, bz = F.z + (m.body.z - F.z) * u; // 踩下去那一刻身體在哪：腳不能超過腿搆得到的地方
  const leg = (a.rig && a.rig.L1 ? a.rig.L1 + a.rig.L2 : LUNGE_LEG / 0.71) * 0.95, dx = m.to.x - bx, dz = m.to.z - bz, q = Math.hypot(dx, dz);
  if (q > leg) m.to = { x: bx + dx / q * leg, z: bz + dz / q * leg };
}
// 最後一步跨步不要自己滑一大段（以前前兩步原地踏、最後 0.29 秒移 1.37 m，看起來像順移）：多的距離分給前面幾步，時間都不變
function spreadLunge(moves, P) {
  const i = moves.length - 1, m = moves[i];
  if (i < 1 || !m.lunge || m.air || m.stepLen < 0.85 || moves[i - 1].big || m.long) return; // 影片的兩大步：跨步本來就帶著身體走大半的路
  const total = Math.hypot(m.body.x - P.x, m.body.z - P.z), before = moves[i - 1].t0 + moves[i - 1].dur - moves[0].t0;
  const want = Math.max(0.7, total * m.dur * 1.35 / (before + m.dur * 1.35)); // 照時間分配，跨步可以比小步快 1.35 倍
  if (m.stepLen <= want) return;
  const share = (total - want) / total, end = { ...m.body };
  for (let j = 0; j < i; j++) { // 前面每一步照時間平均走完剩下的路，腳跟著身體一起挪
    const f = (moves[j].t0 + moves[j].dur - moves[0].t0) / before * share, q = moves[j];
    const nx = P.x + (end.x - P.x) * f, nz = P.z + (end.z - P.z) * f, dx = nx - q.body.x, dz = nz - q.body.z;
    q.body = { x: nx, z: nz }; q.to = { x: q.to.x + dx, z: q.to.z + dz };
  }
  let from = { ...P };
  for (const q of moves) { q.bodyFrom = from; from = q.body; q.stepLen = Math.hypot(q.body.x - q.bodyFrom.x, q.body.z - q.bodyFrom.z); q.lift = Math.max(q.lift || 0, Math.min(0.17, 0.04 + q.stepLen * 0.15)); }
}

// 照時間算身體位置
export function bodyAt(fw, t) {
  let p = fw.moves[0].bodyFrom;
  for (const m of fw.moves) {
    if (t < m.t0) return { ...m.bodyFrom };
    if (t <= m.t0 + m.dur) { const u = (t - m.t0) / m.dur, s = 0.4 * u + 0.6 * u * u * (3 - 2 * u); /* 步與步之間不完全停下來，比較順 */ return { x: m.bodyFrom.x + (m.body.x - m.bodyFrom.x) * s, z: m.bodyFrom.z + (m.body.z - m.bodyFrom.z) * s }; }
    p = m.body;
  }
  return { ...p };
}
// 跑步時身體的上下起伏：每一步中間身體往上彈（騰空），步子越大彈越高
export function bobAt(fw, t) {
  for (const m of fw.moves) {
    if (t >= m.t0 && t <= m.t0 + m.dur) { if (m.air) return 0; const u = (t - m.t0) / m.dur; return Math.sin(Math.PI * u) * (RO() ? Math.min(0.07, (m.stepLen || 0) * 0.08) : Math.min(0.05, (m.stepLen || 0) * 0.08)); /* 重心壓低、身體不上下晃 */ }
  }
  return 0;
}
// 現在這一步要的身體轉向
export function yawAt(fw, t) {
  let y = null;
  for (const m of fw.moves) { if (t >= m.t0 - 0.05) y = m.y2 == null ? m.yaw : m.yaw + (m.y2 - m.yaw) * clamp((t - m.t0) / m.dur, 0, 1); }
  return y;
}

// 球跟球之間走回去（2026-12-31 使用者：角色都是螃蟹走過去的）：轉向要去的地方、正常走路，最後兩步轉回來面向網、站好、舉拍準備。
// 這裡只排路線和時間；腳步、手臂由 character.js 照骨架（strokes_data.js 的 WALK、READYUP）播
const WR = x => Math.atan2(Math.sin(x), Math.cos(x)), SM = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function planWalk(a, to, t0, st, tmax = 9) {
  const dx = to.x - a.pos.x, dz = to.z - a.pos.z, D = Math.hypot(dx, dz); if (D < 0.3) return null;
  const phi = WR(Math.atan2(dx, dz) - (a.side > 0 ? Math.PI : 0)), back = Math.abs(phi) > 2 && D < 1.3; // 往後退一兩步：不轉身，倒著走
  const O25 = !!globalThis.__v14824, n = Math.max(2, Math.ceil(D / (O25 ? 0.74 : 0.82) + (O25 ? 0.45 : 0.3))), Ts = Math.min(O25 ? 0.46 : 0.36, Math.max(0.29, (tmax - 0.25) / n)), T = n * Ts + 0.1, ta = Ts * 0.9, td = Ts * 1.3, v = D / (T - ta / 2 - td / 2); // 一步約 0.5 秒（影片 0.53）
  if (!globalThis.__v14828) { // 2027-01-01 使用者：走路腳開岔、打結。轉得多就多踩一步原地轉身，轉回來不要擠在最後兩步
    const bk = Math.abs(phi) > 2 && D < 1.9, amp = bk ? 0 : phi * (D < 0.8 ? 0.45 : 1), A = Math.abs(amp), di = Math.max(0.35, A / 3.3), dq = A < 0.05 ? 0 : Math.max(0.4, A / 3.1);
    let m = 0; while (m < 2 && (n + m + 1) * Ts + 0.1 <= tmax && (n + m) * Ts - 0.2 < di + dq) m++; // 轉回來要在踩最後兩步之前轉完大半，不然兩腳會在身體前面交叉
    const N = n + m, T1 = N * Ts + 0.1, q = Math.min(1, Math.max(0.5, (T1 - 0.3) / (di + dq)));
    return { t0, T: T1, Tm: T, t1: t0 + T1, ye: t0 + T1 - 0.2, end: t0 + T1 + 1.05, from: { ...a.pos }, to: { x: to.x, z: to.z }, ux: dx / D, uz: dz / D, D, n: N, Ts, ta, td, v, amp: amp * (q < 1 ? 0.4 + 0.6 * q : 1), din: di * q, dout: Math.max(0.4, dq) * q, back: bk, st, first: phi < 0 ? 'R' : 'L' };
  }
  let amp = back ? 0 : phi * (D < 0.8 ? 0.45 : 1), din = Math.min(0.95, Math.max(0.35, Math.abs(amp) / 2.7)), dout = Math.min(1, Math.max(0.4, Math.abs(amp) / 2.5)); // 影片：邊走邊轉 90 度約 0.75 秒
  const k = T * 0.95 / (din + dout); if (k < 1) { const q = Math.max(0.5, k); amp *= q + (1 - q) * 0.5; din *= k; dout *= k; }
  return { t0, T, t1: t0 + T, end: t0 + T + 1.05, from: { ...a.pos }, to: { x: to.x, z: to.z }, ux: dx / D, uz: dz / D, D, n, Ts, ta, td, v, amp, din, dout, back, st, first: phi < 0 ? 'R' : 'L' };
}
export function walkDist(w, t) { // 走了幾公尺：起步加速、最後減速
  const T = w.Tm || w.T, x = Math.min(T, Math.max(0, t - w.t0)); if (x < w.ta) return w.v * x * x / (2 * w.ta);
  const e = T - x; return e < w.td ? w.D - w.v * e * e / (2 * w.td) : w.v * (x - w.ta / 2);
}
export function walkPos(w, t) { const s = walkDist(w, t); return { x: w.from.x + w.ux * s, z: w.from.z + w.uz * s }; }
export function walkYaw(w, t) { return w.amp * SM((t - w.t0) / w.din) * (1 - SM((t - ((w.ye ?? w.t1 + 0.12) - w.dout)) / w.dout)); }

// 配速（2026-12-31 使用者：電腦突然走得很快）：整場比賽量到真人跑 2～5 公尺最高約每秒 4～5 公尺。太快的步子跟慢的步子借時間；借不夠就晚到（趕不到就是接不到），不要衝到每秒 7 公尺
export function paceFw(fw, now, cap) {
  if (!fw || !fw.moves || !(cap > 0)) return fw;
  const M = fw.moves.filter(m => m.t0 >= now - 1e-6 && !m.air); if (!M.length) return fw;
  const need = M.map(m => (m.stepLen || 0) / cap), ex = M.map((m, i) => need[i] - m.dur); let lack = ex.reduce((s, v) => s + Math.max(0, v), 0); if (lack < 0.005) return fw;
  const gaps = M.map((m, i) => i ? Math.max(0, m.t0 - (M[i - 1].t0 + M[i - 1].dur)) : 0);
  for (let i = 0; i < gaps.length; i++) { const g = Math.min(gaps[i], lack); gaps[i] -= g; lack -= g; } // 先用掉中間停著等的時間
  const room = M.map((m, i) => Math.max(0, m.dur - Math.max(need[i], 0.13))), R = room.reduce((s, v) => s + v, 0), q = R > 0 ? Math.min(1, lack / R) : 0;
  let t = M[0].t0; M.forEach((m, i) => { t += gaps[i]; m.t0 = t; m.dur = ex[i] > 0 ? need[i] : m.dur - room[i] * q; t += m.dur; });
  fw.end = Math.max(...fw.moves.map(m => m.t0 + m.dur)); return fw;
}
