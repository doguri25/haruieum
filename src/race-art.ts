// ============================================================
// 달리기 시합 그림 (3.5.0) — 가을 운동회: 머리띠를 두른 동물 12종, 장애물, 만국기와 흙 운동장
//  - 캐릭터는 높이 100 칸에 그리고(발끝이 0,0) 크기·머리띠 색·자세별로 한 번만 그려 두었다가 붙임 (느린 PC 에서도 매끄럽게)
// ============================================================
type C = CanvasRenderingContext2D;
export type Pose = "run" | "hop" | "trip" | "happy" | "stand" | "pull" | "sleep";
export interface Char { id: string; name: string; fur: string; belly: string; dark: string }
export const CHARS: Char[] = [
  { id: "rabbit", name: "토끼", fur: "#fffdf9", belly: "#ffffff", dark: "#ffc3d2" },
  { id: "cat", name: "고양이", fur: "#f7ad52", belly: "#fff1dc", dark: "#d98326" },
  { id: "dog", name: "강아지", fur: "#e3b27a", belly: "#fff4e4", dark: "#9c6439" },
  { id: "bear", name: "곰", fur: "#b07a50", belly: "#efd8bb", dark: "#8a5a36" },
  { id: "panda", name: "판다", fur: "#ffffff", belly: "#ffffff", dark: "#3b3a44" },
  { id: "fox", name: "여우", fur: "#f08545", belly: "#fff6ec", dark: "#5b382a" },
  { id: "penguin", name: "펭귄", fur: "#466a94", belly: "#ffffff", dark: "#f7a531" },
  { id: "chick", name: "병아리", fur: "#ffdc55", belly: "#fff0a8", dark: "#f49a2c" },
  { id: "frog", name: "개구리", fur: "#83d164", belly: "#e6f8d2", dark: "#4d9a37" },
  { id: "dino", name: "공룡", fur: "#64ccb4", belly: "#ddf7ee", dark: "#f7a765" },
  { id: "tiger", name: "호랑이", fur: "#fbbd45", belly: "#fff6e2", dark: "#50372a" },
  { id: "pig", name: "돼지", fur: "#ffb9cb", belly: "#ffd5df", dark: "#f28aa6" },
];
export const charOf = (id: string | undefined) => CHARS.find((c) => c.id === id);
export const BANDS = ["#e5484d", "#2f6fde", "#f5b800", "#2f9e58", "#8b5cf6", "#f97316", "#ec5fa0", "#0d9aa5", "#7a5230", "#5b6b7b"];
const INK = "#4a3529";

function ell(c: C, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, line = true) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fillStyle = fill; c.fill(); if (line) c.stroke(); }
function poly(c: C, pts: number[], fill: string, line = true) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); if (line) c.stroke(); }
function curve(c: C, pts: number[], color: string, w: number) { c.save(); c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]); if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else c.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); c.stroke(); c.restore(); }
export function star(c: C, x: number, y: number, r: number, fill: string, line = true, rot = 0) { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.52 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.save(); c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.14); poly(c, p, fill, line); c.restore(); }

/** 줄다리기에서 뒤로 젖힌 각도. f: 0 바로 섬 ~ 1 힘껏 */
export const pullLean = (f: number) => 0.06 + f * 0.52;
/** 발끝 가운데가 (0,0), 키가 100 인 캐릭터. f: 0~1 걸음. "pull" 은 오른쪽을 보고 뒤로 젖힌 옆모습(f 는 힘), 팔은 줄에 맞춰 tug-art.ts 가 그림 */
export function drawChar(c: C, id: string, band: string, pose: Pose, f: number) {
  const k = charOf(id) ?? CHARS[0], a = f * Math.PI * 2, foot = k.id === "penguin" || k.id === "chick" ? k.dark : k.id === "panda" ? k.dark : k.fur, arm = k.id === "panda" ? k.dark : k.fur;
  const pull = pose === "pull", lean = pull ? pullLean(f) : 0, look = pull ? (k.id === "frog" ? 5 : 9) : 0;
  c.save(); c.lineWidth = 3; c.strokeStyle = INK; c.lineCap = "round"; c.lineJoin = "round";
  const bob = pose === "run" ? -Math.abs(Math.sin(a)) * 5 : pose === "happy" ? -Math.abs(Math.sin(a)) * 9 : 0;
  if (pose === "run") c.rotate(Math.sin(a) * 0.05); if (pose === "trip") { c.translate(4, 3); c.rotate(0.42); }
  // 발
  const feet = pose === "run" ? [[-9, -4 - Math.max(0, Math.sin(a)) * 15], [10, -4 - Math.max(0, -Math.sin(a)) * 15]] : pose === "hop" ? [[-13, -13], [14, -15]] : pose === "trip" ? [[-15, -8], [10, -4]] : pull ? [[-4 + f * 8, -4], [15 + f * 9, -5]] : [[-9, -4], [10, -4]];
  if (pose === "happy") feet.forEach((p) => { p[1] += bob * 0.6; });
  ell(c, feet[1][0] - 1, feet[1][1], 8.5, 5.5, foot, pull ? -0.35 * f : 0);
  // 발은 땅에 버티고 몸만 뒤로. 고개는 덜 젖혀 상대를 봄
  c.save(); if (pull) c.rotate(-lean); else c.translate(0, bob);
  // 꼬리 (젖혀도 땅에 묻히지 않게 들어 올림)
  c.save(); if (pull) { c.translate(-14, -24); c.rotate(lean * 0.95); c.translate(14, 24); }
  if (k.id === "rabbit") ell(c, -20, -20, 7.5, 7, k.fur); else if (k.id === "pig") curve(c, [-17, -22, -32, -30, -24, -14, -31, -20], k.dark, 4);
  else if (k.id === "fox") { c.save(); c.translate(-24, -28); c.rotate(-0.75); ell(c, -8, 0, 17, 9.5, k.fur); ell(c, -19, 0, 6.5, 6.5, k.belly, 0, false); c.restore(); }
  else if (k.id === "dino") poly(c, [-10, -32, -40, -14, -12, -9], k.fur); else if (k.id === "cat" || k.id === "tiger") { curve(c, [-16, -20, -36, -20, -30, -46], INK, 10.5); curve(c, [-16, -20, -36, -20, -30, -46], k.fur, 5.5); } else if (k.id === "dog") { curve(c, [-15, -24, -30, -28, -28, -42], INK, 11); curve(c, [-15, -24, -30, -28, -28, -42], k.fur, 6); } else if (k.id === "bear" || k.id === "panda") ell(c, -19, -17, 5, 5, k.id === "panda" ? k.dark : k.fur);
  c.restore();
  // 뒤쪽 팔 · 몸 · 배
  const swing = pose === "run" ? Math.sin(a) * 9 : 0, up = pose === "happy" || pose === "hop";
  if (!pull) ell(c, up ? 19 : 17, up ? -41 : -27 + swing, 5.5, 8.5, arm, up ? 0.7 : -0.5);
  ell(c, 0, -24, 19, 18.5, k.fur); ell(c, 4, -20, 12, 13, k.belly, 0, false);
  if (k.id === "dino") for (const [x, y] of [[-18, -34], [-20, -22]]) poly(c, [x, y - 5, x - 9, y - 2, x, y + 5], k.dark);
  if (pull) { c.restore(); ell(c, feet[0][0], feet[0][1], 8.5, 5.5, foot, -0.2 * f); c.save(); c.rotate(-lean); c.translate(4, -38); c.rotate(lean * 0.6); c.translate(-4, 38); } else ell(c, feet[0][0], feet[0][1] - bob * (pose === "happy" ? 0.4 : 1), 8.5, 5.5, foot);
  // 귀
  if (k.id === "rabbit") { const w = pose === "run" ? Math.sin(a) * 0.08 : 0; for (const [x, r] of [[-9, -0.28 + w], [13, 0.08 + w]]) { ell(c, x, -97, 8, 21, k.fur, r); ell(c, x, -95, 3.6, 13, k.dark, r, false); } }
  else if (["cat", "fox"].includes(k.id)) for (const s of [-1, 1]) { poly(c, [4 + s * 26, -68, 4 + s * 24, -101, 4 + s * 5, -83], k.id === "fox" ? k.fur : k.fur); poly(c, [4 + s * 21, -76, 4 + s * 21, -93, 4 + s * 10, -83], k.id === "fox" ? k.dark : "#ffc3c9", false); }
  else if (["bear", "panda", "tiger"].includes(k.id)) for (const s of [-1, 1]) { ell(c, 4 + s * 21, -83, 9.5, 9.5, k.id === "panda" ? k.dark : k.fur); if (k.id !== "panda") ell(c, 4 + s * 21, -82, 5, 5, k.belly, 0, false); }
  else if (k.id === "frog") for (const s of [-1, 1]) ell(c, 5 + s * 15, -83, 11, 11, k.fur);
  else if (k.id === "pig") for (const s of [-1, 1]) poly(c, [4 + s * 25, -72, 4 + s * 27, -92, 4 + s * 7, -84], k.dark);
  else if (k.id === "chick") for (const r of [-0.5, 0, 0.5]) ell(c, 3 + r * 13, -91 + Math.abs(r) * 5, 3.5, 8, k.fur, r);
  else if (k.id === "dino") for (const [x, y, r] of [[-20, -76, -0.9], [-8, -86, -0.4], [6, -88, 0.05]]) { c.save(); c.translate(x, y); c.rotate(r); poly(c, [-7, 4, 0, -11, 7, 4], k.dark); c.restore(); }
  // 머리
  const head = () => { c.beginPath(); c.ellipse(4, -60, 31, 27.5, 0, 0, 7); }; head(); c.fillStyle = k.fur; c.fill();
  c.save(); head(); c.clip();
  if (k.id === "penguin") { ell(c, -4 + look, -55, 16, 19, k.belly, 0, false); ell(c, 18 + look, -55, 16, 19, k.belly, 0, false); }
  if (k.id === "fox") { ell(c, -20, -44, 22, 15, k.belly, 0.4, false); ell(c, 32, -44, 22, 15, k.belly, -0.4, false); }
  if (["dog", "bear", "tiger", "cat"].includes(k.id)) ell(c, 9 + look * 1.2, -46, 14, 10, k.belly, 0, false);
  if (k.id === "tiger") for (const [x, y, x2, y2] of [[-27, -56, -18, -55], [-26, -47, -18, -48], [35, -56, 28, -55], [34, -47, 28, -48]]) curve(c, [x, y, (x + x2) / 2, y - 1, x2, y2], k.dark, 3.6);
  // 머리띠
  c.fillStyle = band; c.beginPath(); c.moveTo(-32, -73); c.quadraticCurveTo(5, -84, 40, -73); c.lineTo(40, -65); c.quadraticCurveTo(5, -76, -32, -65); c.closePath(); c.fill(); c.lineWidth = 2; c.stroke();
  c.restore(); c.lineWidth = 3; head(); c.stroke();
  const fl = pose === "run" ? Math.sin(a * 2) * 3 : 0; c.lineWidth = 2; if (pose === "run") { poly(c, [-25, -72, -42 - fl, -58, -33 - fl, -55], band); poly(c, [-25, -70, -34 + fl, -46, -26 + fl, -47], band); } else { poly(c, [-25, -72, -42, -80 + fl, -39, -70 + fl], band); poly(c, [-25, -70, -40, -64 - fl, -33, -59 - fl], band); } c.lineWidth = 3;
  if (k.id === "dog") for (const s of pull ? [-1] : [-1, 1]) ell(c, 4 + s * (pull ? 23 : 28), -60, 7.5, 16, k.dark, -s * 0.22);
  // 얼굴 (줄을 당길 때는 상대 쪽으로 돌림)
  c.translate(look, 0);
  const ex = [-6, 19], ey = k.id === "frog" ? -84 : -57;
  if (k.id === "panda") { ell(c, -7, -56, 8, 9.5, k.dark, 0.35, false); ell(c, 20, -56, 8, 9.5, k.dark, -0.35, false); }
  ex.forEach((x0, i) => {
    const x = k.id === "frog" ? (i ? 20 : -10) : x0;
    if (pose === "trip" || (pull && f > 0.6)) { c.lineWidth = 2.8; c.strokeStyle = k.id === "panda" ? "#fff" : INK; const s = i ? -1 : 1; c.beginPath(); c.moveTo(x - 4 * s, ey - 4); c.lineTo(x + 3 * s, ey); c.lineTo(x - 4 * s, ey + 4); c.stroke(); c.strokeStyle = INK; }
    else if (pose === "happy") { c.lineWidth = 3; c.strokeStyle = k.id === "panda" ? "#fff" : INK; c.beginPath(); c.arc(x, ey + 2.5, 4.6, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.strokeStyle = INK; }
    else if (pose === "sleep") { c.lineWidth = 3; c.strokeStyle = k.id === "panda" ? "#fff" : INK; c.beginPath(); c.arc(x, ey - 2, 4.8, Math.PI * 0.1, Math.PI * 0.9); c.stroke(); c.strokeStyle = INK; }
    else { if (k.id === "panda") ell(c, x, ey, 4.6, 5.4, "#fff", 0, false); ell(c, x + (k.id === "panda" ? 0.6 : 0), ey, k.id === "panda" ? 3.2 : 4.2, k.id === "panda" ? 4 : 5.4, "#33241c", 0, false); ell(c, x + 1.5, ey - 2, 1.5, 1.8, "#fff", 0, false); }
  });
  ell(c, -16, -47, 5.2, 3.4, "rgba(255,120,135,.55)", 0, false); if (!pull) ell(c, 28, -47, 4.6, 3.4, "rgba(255,120,135,.55)", 0, false);
  c.lineWidth = 2.4; const mx = 8, my = -46, open = pose === "happy" || pose === "run" || pose === "hop" || (pull && f > 0.6);
  if (k.id === "penguin" || k.id === "chick") { c.lineWidth = 2; ell(c, mx, my - 3, 6.6, 4.4, k.dark); c.beginPath(); c.moveTo(mx - 5.5, my - 3); c.lineTo(mx + 5.5, my - 3); c.stroke(); }
  else if (k.id === "pig") { ell(c, mx, my - 2, 8.6, 6.4, k.dark); ell(c, mx - 3, my - 2, 1.5, 2.2, INK, 0, false); ell(c, mx + 3, my - 2, 1.5, 2.2, INK, 0, false); }
  else if (k.id === "frog" || k.id === "dino") { c.beginPath(); c.arc(mx - 1, my - 8, 11, 0.35, Math.PI - 0.35); if (open) { c.closePath(); c.fillStyle = "#e4606d"; c.fill(); } c.stroke(); if (k.id === "dino") { ell(c, mx + 4, my - 10, 1.3, 1.6, INK, 0, false); ell(c, mx - 3, my - 10, 1.3, 1.6, INK, 0, false); } }
  else { ell(c, mx, my - 4.5, 3.6, 2.7, k.id === "rabbit" ? "#f58ba3" : INK, 0, false); c.beginPath(); if (open) { c.arc(mx, my - 0.5, 4.4, 0, Math.PI); c.closePath(); c.fillStyle = "#e4606d"; c.fill(); } else { c.arc(mx - 3, my - 1.5, 3, 0.1, Math.PI - 0.2); c.moveTo(mx + 6, my - 1); c.arc(mx + 3, my - 1.5, 3, 0.2, Math.PI - 0.1); } c.stroke(); }
  if (k.id === "cat") for (const s of pull ? [-1] : [-1, 1]) for (const d of [-1, 1]) curve(c, [4 + s * 22, -45 + d * 2, 4 + s * 30, -46 + d * 4, 4 + s * 37, -46 + d * 6], INK, 1.7);
  // 앞쪽 팔
  c.lineWidth = 3; if (!pull) ell(c, up ? -19 : pose === "run" ? -16 : -9, up ? -41 : -26 - swing, 5.5, 8.5, arm, up ? -0.7 : 0.35);
  if (pose === "trip") for (let i = 0; i < 3; i++) star(c, -12 + i * 17 + Math.cos(a + i) * 4, -100 + Math.sin(a + i * 2) * 4, 6, "#ffd43b");
  c.restore(); c.restore();
}

// ---------------------------------------------------------------- 미리 그려 두기
/** 줄다리기 힘의 단계 수 */
export const PULLS = 12;
const FRAMES = 8, cache = new Map<string, HTMLCanvasElement>();
/** (x, y) 에 발끝이 오게. h: 캐릭터 키(화면 점) */
export function putChar(c: C, id: string, band: string, pose: Pose, f: number, x: number, y: number, h: number, dpr = 1) {
  const n = pose === "stand" || pose === "hop" || pose === "sleep" ? 0 : pose === "pull" ? Math.round(Math.max(0, Math.min(1, f)) * PULLS) : Math.floor((((f % 1) + 1) % 1) * FRAMES), px = Math.max(16, Math.round((h * dpr) / 4) * 4), key = `${id}|${band}|${pose}|${n}|${px}`;
  let s = cache.get(key);
  if (!s) { if (cache.size > 900) cache.clear(); s = document.createElement("canvas"); s.width = Math.ceil(px * 1.7); s.height = Math.ceil(px * 1.5); const q = s.getContext("2d")!; q.translate(s.width / 2, s.height - px * 0.1); q.scale(px / 100, px / 100); drawChar(q, id, band, pose, n / (pose === "pull" ? PULLS : FRAMES)); cache.set(key, s); }
  const k = h / px; c.drawImage(s, x - (s.width * k) / 2, y - (s.height - px * 0.1) * k, s.width * k, s.height * k);
}
export function putItem(c: C, art: number, x: number, y: number, s: number, dpr = 1) {
  const px = Math.max(12, Math.round((s * dpr) / 2) * 2), key = `item${art}|${px}`; let t = cache.get(key);
  if (!t) { t = document.createElement("canvas"); t.width = Math.ceil(px * 1.3); t.height = Math.ceil(px * 1.2); const q = t.getContext("2d")!; drawItem(q, art, t.width / 2, px * 1.04, px); cache.set(key, t); }
  const k = s / px; c.drawImage(t, x - (t.width * k) / 2, y - px * 1.04 * k, t.width * k, t.height * k);
}
const urls = new Map<string, string>();
/** sharp: 학생 기기처럼 크게 보일 때 2 */
export function charURL(id: string, band = BANDS[0], pose: Pose = "stand", sharp = 1): string {
  const key = id + band + pose + sharp; let u = urls.get(key);
  if (!u) { const s = document.createElement("canvas"); const wide = pose === "trip" ? 60 : 0; s.width = (200 + wide) * sharp; s.height = 252 * sharp; const q = s.getContext("2d")!; q.scale(sharp, sharp); q.translate(100 + wide * 0.2, 238 - wide * 0.2); q.scale(1.8, 1.8); drawChar(q, id, band, pose, 0.25); u = s.toDataURL("image/png"); urls.set(key, u); }
  return u;
}

// ---------------------------------------------------------------- 장애물 (바닥 가운데가 x,y · s 는 높이)
export function drawItem(c: C, art: number, x: number, y: number, s: number) {
  c.save(); c.translate(x, y); c.scale(s / 50, s / 50); c.lineWidth = 2.6; c.strokeStyle = INK; c.lineJoin = "round"; c.lineCap = "round";
  ell(c, 0, 0, 25, 5, "rgba(80,50,30,.18)", 0, false);
  if (art === 0) { poly(c, [-20, 0, -17, -6, 17, -6, 20, 0], "#e8672c"); poly(c, [-12, -6, -3, -46, 3, -46, 12, -6], "#ff7f3f"); poly(c, [-8.6, -21, -6, -32.5, 6, -32.5, 8.6, -21], "#fff"); } // 고깔
  else if (art === 1) { c.fillStyle = "#fff"; for (const px of [-19, 15]) { c.fillRect(px, -36, 4, 36); c.strokeRect(px, -36, 4, 36); } for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "#fff" : "#e5484d"; c.fillRect(-23 + i * 9.2, -42, 9.2, 12); } c.strokeRect(-23, -42, 46, 12); } // 허들
  else if (art === 2) { poly(c, [-23, 0, -20, -14, 20, -14, 23, 0], "#e9b872"); poly(c, [-20, -14, -17, -28, 17, -28, 20, -14], "#f3cb8c"); c.beginPath(); c.roundRect(-18, -40, 36, 13, 6); c.fillStyle = "#fffaf0"; c.fill(); c.stroke(); } // 뜀틀
  else if (art === 3) { c.lineWidth = 2.2; ell(c, 0, -3, 27, 8.5, "#69bdea"); ell(c, -7, -5, 10, 2.6, "#c9ecfb", 0, false); for (const [px, py] of [[-14, -17], [2, -23], [16, -15]]) { c.beginPath(); c.moveTo(px, py - 8); c.quadraticCurveTo(px + 6, py + 2, px, py + 3); c.quadraticCurveTo(px - 6, py + 2, px, py - 8); c.fillStyle = "#8fd3f4"; c.fill(); c.stroke(); } } // 물웅덩이
  else { ell(c, -13, -11, 12, 11, "#e5484d"); ell(c, 13, -11, 12, 11, "#3b82f6"); ell(c, 0, -29, 12, 11, "#ffd43b"); c.lineWidth = 2; for (const [px, py] of [[-13, -11], [13, -11], [0, -29]]) { c.beginPath(); c.arc(px, py - 1, 5, 0.3, 2.6); c.stroke(); } } // 콩주머니
  c.restore();
}

// ---------------------------------------------------------------- 운동장
const FLAGS = ["#e5484d", "#ffd43b", "#2f6fde", "#ffffff", "#2f9e58", "#f97316", "#ec5fa0"];
export function drawSky(c: C, W: number, H: number) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#8ed3f3"); g.addColorStop(1, "#e2f6fb"); c.fillStyle = g; c.fillRect(0, 0, W, H);
  const cloud = (x: number, y: number, s: number) => { c.fillStyle = "rgba(255,255,255,.92)"; for (const [a, b, r] of [[0, 0, 1], [0.9, -0.35, 1.25], [1.9, -0.05, 0.95]]) { c.beginPath(); c.arc(x + a * s, y + b * s, r * s, 0, 7); c.fill(); } };
  cloud(W * 0.13, H * 0.5, H * 0.1); cloud(W * 0.46, H * 0.42, H * 0.075); cloud(W * 0.83, H * 0.52, H * 0.11);
  c.fillStyle = "#a5dba0"; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 40; i++) c.lineTo((W * i) / 40, H * (0.74 - 0.13 * Math.sin(i * 0.42) - 0.05 * Math.sin(i * 1.1))); c.lineTo(W, H); c.fill();
  c.fillStyle = "#7cc878"; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 40; i++) c.lineTo((W * i) / 40, H * (0.88 - 0.06 * Math.sin(i * 0.6 + 2))); c.lineTo(W, H); c.fill();
  garland(c, W, H);
}
/** 만국기 (나라 국기가 아닌 색 깃발) */
export function garland(c: C, W: number, H: number) {
  c.strokeStyle = "#8a6a50"; const fs = Math.max(12, H * 0.15);
  for (const [y0, sag, off] of [[-0.02, 0.4, 0], [0.02, 0.2, 3]]) { const n = Math.max(2, Math.round(W / (fs * 14))), w = W / n; for (let s = 0; s < n; s++) { const at = (t: number) => [s * w + t * w, H * (y0 + sag * 4 * t * (1 - t))]; c.lineWidth = 1.6; c.beginPath(); c.moveTo(...(at(0) as [number, number])); for (let t = 0.05; t <= 1.001; t += 0.05) c.lineTo(...(at(t) as [number, number])); c.stroke(); const m = Math.floor(w / (fs * 1.35)); for (let i = 0; i < m; i++) { const [x, y] = at((i + 0.5) / m); c.fillStyle = FLAGS[(i + s * 2 + off) % FLAGS.length]; c.beginPath(); c.moveTo(x - fs * 0.42, y); c.lineTo(x + fs * 0.42, y); c.lineTo(x, y + fs * 0.85); c.closePath(); c.fill(); } } }
}
export const CLAY = ["#eec189", "#e8b67a"];
export function limeLine(c: C, x1: number, y1: number, x2: number, y2: number, w: number, dash: number[] = []) { c.save(); c.setLineDash(dash); c.strokeStyle = "rgba(255,255,255,.88)"; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.restore(); }
export function checker(c: C, x: number, y: number, w: number, h: number, n = 2) { const s = w / n; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); for (let r = 0; r * s < h; r++) for (let q = 0; q < n; q++) { c.fillStyle = (r + q) % 2 ? "#33302e" : "#fff"; c.fillRect(x + q * s, y + r * s, s, s); } c.restore(); }
export function label(c: C, text: string, x: number, y: number, size: number, fg: string, bg: string, align: "left" | "center" | "right" = "center") {
  c.font = `${size}px Jua, "Nanum Gothic", sans-serif`; const w = c.measureText(text).width + size * 0.8, h = size * 1.32, l = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  c.fillStyle = bg; c.beginPath(); c.roundRect(l, y - h / 2, w, h, h / 2); c.fill(); c.fillStyle = fg; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(text, l + size * 0.4, y + size * 0.06); return w;
}
/** 세로로 쓴 이름표. 위쪽 가운데가 (x, y). 레인이 좁아도 옆 레인과 겹치지 않음 */
export function tallLabel(c: C, text: string, x: number, y: number, size: number, fg: string, bg: string) {
  const ch = [...text], s = ch.length > 4 ? (size * 4) / ch.length : size, w = size * 1.34, h = ch.length * s * 1.04 + size * 0.4;
  c.fillStyle = bg; c.beginPath(); c.roundRect(x - w / 2, y, w, h, size * 0.4); c.fill(); c.fillStyle = fg; c.font = `${s}px Jua, "Nanum Gothic", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; ch.forEach((t, i) => c.fillText(t, x, y + size * 0.24 + s * (0.52 + i * 1.04)));
}
export function bigText(c: C, text: string, x: number, y: number, size: number, fill: string) { c.font = `${size}px Jua, "Nanum Gothic", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.strokeStyle = "#fff"; c.lineWidth = size * 0.2; c.strokeText(text, x, y); c.strokeStyle = INK; c.lineWidth = size * 0.05; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y); }

/** 박 터뜨리기. open 0(다문 박) ~ 1(활짝) */
export function drawGourd(c: C, x: number, y: number, r: number, open: number, text: string) {
  c.save(); c.translate(x, y); c.strokeStyle = "#8a6a50"; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -y); c.lineTo(0, -r * 0.6); c.stroke();
  if (open > 0) { const h = r * 2.5 * open, w = r * 0.86; c.fillStyle = "#fffdf4"; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.rect(-w / 2, 0, w, h); c.fill(); c.stroke(); c.save(); c.beginPath(); c.rect(-w / 2, 0, w, h); c.clip(); c.fillStyle = "#e5484d"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `${r * 0.52}px Jua, sans-serif`; [...text].forEach((ch, i) => c.fillText(ch, 0, r * (0.4 + i * 0.54))); c.restore(); }
  for (const s of [-1, 1]) { c.save(); c.translate(0, -r * 0.6); c.rotate(-s * open * 0.95); c.translate(0, r * 0.6); c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, s < 0); c.closePath(); c.fillStyle = s < 0 ? "#e5484d" : "#3b82f6"; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.fillStyle = "rgba(255,255,255,.28)"; c.beginPath(); c.ellipse(s * r * 0.45, -r * 0.4, r * 0.2, r * 0.3, s * 0.5, 0, 7); c.fill(); c.restore(); }
  c.restore();
}
