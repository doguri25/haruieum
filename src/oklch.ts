// ============================================================
// 색 계산 (3.13.0) — OKLCH: 사람 눈에 보이는 밝기(L)·선명함(C)·색상(H)으로 색을 다룸
// 앱(강조색 직접 고르기, src/accent.ts)과 scripts/palette.mjs(테마의 도구 색·과목 색)가 함께 씀
// ============================================================
export type LCH = [l: number, c: number, h: number];
type RGB = [number, number, number];

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function toLinear([l, c, h]: LCH): RGB {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}
/** OKLCH → #rrggbb. 화면에 낼 수 없는 색이면 밝기와 색상은 두고 선명함만 줄임 */
export function hex([l, c, h]: LCH): string {
  const ok = (x: RGB) => x.every((v) => v >= -0.0005 && v <= 1.0005);
  let lo = 0, hi = c;
  if (!ok(toLinear([l, c, h]))) { for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (ok(toLinear([l, m, h]))) lo = m; else hi = m; } c = lo; }
  return "#" + toLinear([l, c, h]).map((v) => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, "0")).join("");
}
const rgb = (x: string): RGB => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255) as RGB;
export function lch(x: string): LCH {
  const [r, g, b] = rgb(x).map(lin);
  const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S, q = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S;
  return [0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S, Math.hypot(a, q), ((Math.atan2(q, a) * 180) / Math.PI + 360) % 360];
}
const lum = (x: string) => { const [r, g, b] = rgb(x).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** 두 색의 대비 (1~21). 글씨는 4.5 이상 */
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** want 를 채울 때까지 밝기만 어둡게(-1)·밝게(+1) 옮긴 색 */
export function reach([l, c, h]: LCH, against: string, want: number, dir: 1 | -1): string {
  for (let v = l; v > 0.05 && v < 0.995; v += dir * 0.005) { const x = hex([v, c, h]); if (contrast(x, against) >= want) return x; }
  return dir < 0 ? "#111111" : "#ffffff";
}
