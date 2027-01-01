// 介面導覽＋「我想…」清單（2027-01-02 使用者：剛進來不知道要先看哪一個，要有人帶著看每個界面有什麼、什麼時候用）
// 導覽＝切到那一頁、把真的那一塊亮出來、其他變暗；看的時候底下點不到。清單＝每一頁右上的「？」，點一列直接帶過去。
export const STEPS = [ // tab、page（球員的哪一頁）、el＝亮哪一塊、t＝標題、p＝能做什麼、w＝什麼時候來
  { tab: 'match', el: '#qm', t: '比賽：馬上打一場', p: '按「開始比賽」就跟電腦打。想換對手或強度，點下面的「比賽設定」。', w: '想打球，就來這裡' },
  { tab: 'practice', el: '#pcont', t: '練習：一課學一種球', p: '照順序上就好，這個藍色大按鈕永遠是你的下一課。', w: '不知道球怎麼打的時候' },
  { tab: 'practice', el: '.ptwo', t: '練習：自己加強', p: '發球機會一直餵同一種球；電腦示範可以看別人怎麼打。', w: '某一種球老是打不好的時候' },
  { tab: 'events', el: '#evlist', t: '賽事：有目標的比賽', p: '生涯有劇情，一關一關打；錦標賽要連贏；也能跟朋友連線。', w: '會打了，想挑戰的時候' },
  { tab: 'shop', el: '#shopbody .shg', t: '商店：花遊戲幣', p: '打比賽會拿到遊戲幣。「裝備」會改變手感，「外觀」只換樣子。', w: '存了一些遊戲幣的時候' },
  { tab: 'mine', page: 'char', el: '#charbox', t: '球員：你的角色', p: '按左右箭頭換人，點下面的格子換衣服、球拍和場地。', w: '想換造型的時候' },
  { tab: 'mine', page: 'grow', el: '#growbox', t: '球員：能力', p: '打比賽會升級、拿到點數，來這裡加到速度、力量這些能力上。', w: '「球員」出現紅點，就是有點數沒用' },
  { tab: 'mine', page: 'set', el: '[data-pg="set"]', t: '球員：設定', p: '改視角、聲音和操作。用 Google 登入，換手機進度也不會不見。', w: '覺得畫面或操作不順的時候' },
];
export const GOALS = [ // 想做什麼 → 去哪裡
  ['學怎麼打球', '練習', 'practice'], ['馬上打一場', '比賽', 'match'], ['玩故事、一關一關挑戰', '賽事・生涯', 'career'], ['跟朋友對打', '賽事・連線對打', 'online'],
  ['把一種球練熟', '練習・發球機', 'machine'], ['換角色、換衣服', '球員・角色', 'mine', 'char'], ['讓角色變強', '球員・能力', 'mine', 'grow'], ['買球拍、球鞋', '商店', 'shop'], ['改視角、聲音，或登入', '球員・設定', 'mine', 'set'],
];
const X = '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const CSS = `
  #home .tabtitle { display:flex; align-items:center; } .qbtn { flex:none; order:9; margin-left:auto; width:36px; height:36px; font:inherit; font-size:17px; font-weight:800; border-radius:50%; border:1px solid var(--line); background:var(--panel); color:var(--accent); } .qbtn[aria-expanded="true"] { background:var(--accent); color:#fff; }
  #uig, #goals { position:absolute; inset:0; z-index:12; } #uig.hidden, #goals.hidden { display:none; } #uig { touch-action:none; } #uig > svg { position:absolute; inset:0; width:100%; height:100%; } #uig > svg path.sh { fill:#0f172ab8; fill-rule:evenodd; } #uig > svg rect { fill:none; stroke:#fff; stroke-width:2.5; }
  .ubox { position:absolute; left:14px; right:14px; max-width:460px; margin:0 auto; border-radius:16px; background:var(--panel); color:var(--ink); padding:14px 16px 12px; box-shadow:0 8px 30px #0005; } .ubox h3 { margin:0 0 4px; font-size:18px; color:var(--ink); } .ubox p { margin:0; font-size:15px; line-height:1.6; } .ubox .uw { margin-top:8px; padding-left:10px; border-left:3px solid var(--accent); font-size:13.5px; color:var(--dim); } .uw b { color:var(--ink); font-weight:700; }
  .ufoot { display:flex; align-items:center; gap:8px; margin-top:12px; } .ufoot span { flex:1; font-size:13px; color:var(--dim); font-variant-numeric:tabular-nums; } .ufoot button { font:inherit; font-size:15px; font-weight:700; min-height:42px; padding:0 14px; border-radius:11px; border:1px solid var(--line); background:var(--panel); color:var(--ink); } .ufoot button.main { border-color:var(--accent); background:var(--accent); color:#fff; padding:0 20px; } .ufoot button.skip { border:0; padding:0 4px; font-size:13px; font-weight:400; color:var(--dim); }
  #goals { top:60px; display:flex; align-items:flex-end; background:#0f172a66; } .gsheet { width:100%; max-height:100%; overflow:auto; border-radius:18px 18px 0 0; background:var(--panel); color:var(--ink); padding:14px 16px calc(14px + env(safe-area-inset-bottom)); } .ghd { display:flex; align-items:center; margin-bottom:4px; } .ghd h3 { flex:1; margin:0; font-size:19px; color:var(--ink); } .ghd button { width:40px; height:40px; margin-right:-8px; border:0; background:none; color:var(--dim); display:grid; place-items:center; }
  .grow1 { display:flex; align-items:center; gap:10px; width:100%; min-height:46px; font:inherit; font-size:15.5px; text-align:left; color:var(--ink); background:none; border:0; border-top:1px solid var(--line); padding:6px 0; } .grow1:first-of-type { border-top:0; } .grow1 span { flex:1; } .grow1 em { font-style:normal; font-size:13px; font-weight:700; color:var(--accent); white-space:nowrap; } .gft { display:flex; gap:8px; margin-top:10px; } .gft button { flex:1; font:inherit; font-size:14px; font-weight:700; min-height:44px; border-radius:11px; border:1px solid var(--line); background:var(--panel); color:var(--ink); }`;

export function initGuide({ home, go, onDone }) { // go(tab, page)＝切過去；onDone＝導覽看完或跳過
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const box = document.createElement('div'), sheet = document.createElement('div'); box.id = 'uig'; sheet.id = 'goals'; box.className = sheet.className = 'hidden'; home.append(box, sheet);
  const qs = ['match', 'practice', 'events', 'shop', 'mine'].map(t => { const b = document.createElement('button'); b.className = 'qbtn'; b.textContent = '？'; b.setAttribute('aria-label', '想做什麼、去哪裡'); b.setAttribute('aria-expanded', 'false'); home.querySelector(`.tab[data-tab="${t}"] .tabtitle`).appendChild(b); b.onclick = () => (sheet.classList.contains('hidden') ? goals() : close()); return b; });
  let i = -1, raf = 0, done = false;
  const visible = e => e && e.getBoundingClientRect().height > 4;

  function goals(end) { // end＝導覽走完後出現的那一次
    sheet.innerHTML = `<div class="gsheet" role="dialog" aria-label="我想做什麼"><div class="ghd"><h3>${end ? '看完了！先做哪一件？' : '我想…'}</h3><button data-x aria-label="關閉">${X}</button></div>${GOALS.map(([t, w], k) => `<button class="grow1" data-g="${k}"><span>${t}</span><em>${w} ›</em></button>`).join('')}<div class="gft"><button data-tour>${end ? '再看一次導覽' : '介面導覽（1 分鐘）'}</button></div></div>`;
    sheet.classList.remove('hidden'); qs.forEach(b => b.setAttribute('aria-expanded', 'true'));
  }
  function close() { sheet.classList.add('hidden'); qs.forEach(b => b.setAttribute('aria-expanded', 'false')); }
  sheet.addEventListener('click', e => {
    const g = e.target.closest('[data-g]');
    if (g) { const G = GOALS[+g.dataset.g]; close(); go(G[2], G[3]); } else if (e.target.closest('[data-tour]')) { close(); start(); } else if (e.target === sheet || e.target.closest('[data-x]')) close();
  });

  const path = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  let last = '';
  function place() { // 每一格都對一次位置：那一塊載入後變高、轉螢幕都跟得上
    raf = 0; if (i < 0) return; const S = STEPS[i], H = home.getBoundingClientRect(), k = H.width / home.offsetWidth || 1, tab = home.querySelector(`.tab[data-tab="${S.tab}"]`), el = tab.querySelector(S.el), nb = home.querySelector(`#nav [data-tab="${S.tab}"]`), b = box.querySelector('.ubox');
    if (!visible(el)) { raf = requestAnimationFrame(place); return; }
    const rel = e => { const r = e.getBoundingClientRect(); return { x: (r.left - H.left) / k, y: (r.top - H.top) / k, w: r.width / k, h: r.height / k }; }, R = rel(el), N = rel(nb), T = rel(tab), W = home.offsetWidth, Hh = home.offsetHeight, bh = b.offsetHeight, P = 6;
    let y0 = Math.max(R.y - P, T.y + 4), y1 = Math.min(R.y + R.h + P, T.y + T.h - 4), top;
    if (T.y + T.h - y1 >= bh + 20) top = y1 + 12; else if (y0 - T.y >= bh + 20) top = y0 - bh - 12; else { top = T.y + T.h - bh - 10; y1 = Math.min(y1, top - 12); }
    const key = [y0, y1, R.x, R.w, W, Hh, top].map(Math.round).join();
    if (key !== last) { last = key; const x = Math.max(4, R.x - P), w = Math.min(W - 8, R.w + 2 * P), h = Math.max(30, y1 - y0);
      box.querySelector('svg').innerHTML = `<path class="sh" d="M0 0H${W}V${Hh}H0z${path(x, y0, w, h, 16)}${path(N.x + 4, N.y - 2, N.w - 8, N.h + 4, 12)}"/><rect x="${x}" y="${y0}" width="${w}" height="${h}" rx="16"/><rect x="${N.x + 4}" y="${N.y - 2}" width="${N.w - 8}" height="${N.h + 4}" rx="12"/>`; b.style.top = top + 'px'; }
    raf = requestAnimationFrame(place);
  }
  function show(k) {
    i = k; last = ''; const S = STEPS[i]; go(S.tab, S.page); const tab = home.querySelector(`.tab[data-tab="${S.tab}"]`), el = tab.querySelector(S.el);
    if (!el) { if (i + 1 < STEPS.length) return show(i + 1); return end(true); } // 找不到那一塊：跳過，不要卡住
    box.innerHTML = `<svg aria-hidden="true"></svg><div class="ubox" role="dialog" aria-label="介面導覽"><h3>${S.t}</h3><p>${S.p}</p><p class="uw"><b>什麼時候來：</b>${S.w}</p><div class="ufoot"><span>${i + 1} / ${STEPS.length}</span><button class="skip" data-u="skip">跳過</button>${i ? '<button data-u="prev">上一步</button>' : ''}<button class="main" data-u="next">${i + 1 < STEPS.length ? '下一步' : '看完了'}</button></div></div>`;
    box.classList.remove('hidden');
    { const a = el.getBoundingClientRect(), t = tab.getBoundingClientRect(), b = box.querySelector('.ubox').getBoundingClientRect().height + 40; if (a.bottom + b > t.bottom && a.height + b <= t.height) tab.scrollTop += a.top - t.top - 14; } // 說明框放下面會擋到：先把那一塊捲到最上面；本來就太高的不捲（上面的分頁要看得到）
    if (!raf) place();
  }
  function end(all) { i = -1; cancelAnimationFrame(raf); raf = 0; box.classList.add('hidden'); if (done) return; done = true; go('match'); onDone(all); if (all) goals(true); }
  function start() { close(); done = false; show(0); }
  box.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; const u = b.dataset.u; if (u === 'skip') end(false); else if (u === 'prev') show(i - 1); else if (i + 1 < STEPS.length) show(i + 1); else end(true); });
  return { start, goals, close, stop() { if (i >= 0) { i = -1; cancelAnimationFrame(raf); raf = 0; box.classList.add('hidden'); } close(); }, get step() { return i; } };
}
