// 衣服換色（2026-12-23 使用者要求的變裝）：把衣服貼圖染成指定顏色，保留明暗和線條；白（襯衫、花邊）、黑（描線）、原本鮮紅的配件（領結）不動。純計算，不碰畫面
// prep 先把每個像素算一次（要染多少、亮度、飽和度），之後每換一種顏色只查表，100 萬像素約 10 毫秒
const hsl = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; if (mx === mn) return [0, 0, l]; const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; };
const rgb = (h, s, l) => { if (!s) return [l, l, l]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q, f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function prep(px, light = false) { // px＝ImageData.data（RGBA）；light＝衣服本來就很淺（白、粉）：淺色也要染
  const n = px.length / 4, W = new Uint8Array(n), L = new Uint8Array(n), S = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const [h, s, l] = hsl(px[4 * i] / 255, px[4 * i + 1] / 255, px[4 * i + 2] / 255);
    const red = s > 0.45 && (h < 0.06 || h > 0.94); // 領結、蝴蝶結這種原本的紅色配件
    W[i] = 255 * (light ? 0.85 * ss(0.995, 0.9, l) : ss(0.9, 0.7, l) * (1 - ss(0.55, 0.7, l) * ss(0.2, 0.08, s))) * ss(0.04, 0.14, l) * (red ? 0 : 1); // 白襯衫的淡灰陰影也不染
    L[i] = Math.round(l * 255); S[i] = Math.min(15, Math.round(s * 45)); // 飽和度只分 16 級（查表用）
  }
  return { W, L, S, src: px.slice(), light };
}
export function dye(P, out, hex) { // out＝要寫進去的 ImageData.data；hex＝0xRRGGBB
  const [th, ts0, tl] = hsl((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255), lut = new Uint8Array(16 * 256 * 3);
  for (let s = 0; s < 16; s++) for (let l = 0; l < 256; l++) {
    const v = l / 255, Lo = P.light ? Math.min(1, v * (0.45 + 0.55 * tl) + 0.06) : tl < 0.2 ? v * 0.55 : tl > 0.85 ? Math.min(1, 0.55 + v * 0.5) : Math.min(1, v * (0.55 + tl)); // 很深、很淺的顏色另外處理
    const ts = P.light ? ts0 * 0.7 : ts0, c = rgb(th, ts * (0.6 + 0.4 * Math.min(1, s / 45 * 3)), Lo), k = (s * 256 + l) * 3; lut[k] = c[0] * 255; lut[k + 1] = c[1] * 255; lut[k + 2] = c[2] * 255;
  }
  const { W, L, S, src } = P;
  for (let i = 0, n = W.length; i < n; i++) {
    const w = W[i], j = 4 * i; if (!w) { out[j] = src[j]; out[j + 1] = src[j + 1]; out[j + 2] = src[j + 2]; out[j + 3] = src[j + 3]; continue; }
    const k = (S[i] * 256 + L[i]) * 3, a = w / 255, b = 1 - a;
    out[j] = src[j] * b + lut[k] * a; out[j + 1] = src[j + 1] * b + lut[k + 1] * a; out[j + 2] = src[j + 2] * b + lut[k + 2] * a; out[j + 3] = src[j + 3];
  }
}
