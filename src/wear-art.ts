// 꾸미개 그림 (3.22.0). 자리는 race-art.ts 의 캐릭터(키 100, 발끝이 0,0)에 맞춤: 머리는 (4,-60) 을 가운데로 31×27.5, 몸은 (0,-24) 를 가운데로 19×18.5
//  - 머리띠는 편·학생을 알아보는 표시라 모자가 가리지 않게 그 위에 얹음. 망토는 머리띠와 같은 색
//  - 가장 높은 모자도 -121 까지 (그림 칸의 위 끝에 잘리지 않게)
import { curve, ell, INK, poly, star } from "./pen";
import { type Slot, WEARS } from "./wear";
type C = CanvasRenderingContext2D;

/** 몸 뒤. t: 펄럭임 -1~1 */
export function backWear(c: C, no: number, band: string, t = 0, gap = 0) {
  if (no === 1) { // 망토
    c.beginPath(); c.moveTo(-13, -44); c.bezierCurveTo(-24, -36, -32 - t * 3, -20, -37 - t * 5, -7 - Math.abs(t) * 3); c.quadraticCurveTo(-27 - t * 3, -9, -21, -4); c.quadraticCurveTo(-10, -9, 0, -4); c.quadraticCurveTo(11, -9, 22, -4); c.quadraticCurveTo(28 - t * 3, -9, 37 - t * 5, -7 - Math.abs(t) * 3); c.bezierCurveTo(33 - t * 3, -20, 26, -36, 16, -44); c.closePath(); c.fillStyle = band; c.fill(); c.stroke();
    curve(c, [-21, -30, -26 - t * 2, -20, -28 - t * 3, -13], "rgba(60,35,20,.28)", 2.4); curve(c, [22, -30, 27 - t * 2, -20, 29 - t * 3, -13], "rgba(60,35,20,.28)", 2.4);
  } else if (no === 2) { // 책가방
    c.beginPath(); c.roundRect(-31, -44, 50, 37, 10); c.fillStyle = "#c9743a"; c.fill(); c.stroke(); c.beginPath(); c.roundRect(-31, -44, 50, 17, 8); c.fillStyle = "#e39a57"; c.fill(); c.stroke(); c.beginPath(); c.roundRect(-29, -24, 10, 13, 3); c.fillStyle = "#e39a57"; c.fill(); c.lineWidth = 2; c.stroke(); c.lineWidth = 3;
  } else if (no === 3) { // 나비 날개
    const k = 1 - Math.abs(t) * 0.22; for (const s of [-1, 1]) { c.save(); c.translate(1, -30); c.scale(s * k, 1); c.translate(-gap, 0); ell(c, 24, 12, 13, 11, "#ffb3d1", 0.5); ell(c, 27, -11, 18, 15, "#a97bea", -0.5); ell(c, 30, -13, 8, 6.5, "#ffe27a", -0.5, false); ell(c, 25, 13, 5, 4, "#fff", 0.5, false); c.restore(); }
  }
}
/** 몸 위 (머리 아래) */
export function bodyWear(c: C, back: number, neck: number, t = 0) {
  if (back === 2) for (const pts of [[-11, -41, -15, -27, -12, -13], [16, -40, 19, -28, 15, -14]]) { curve(c, pts, INK, 8); curve(c, pts, "#e39a57", 3.4); }
  if (neck === 1) { // 목도리
    c.save(); c.lineCap = "round"; const tail = [-11, -27, -15 + t * 2, -17, -12 + t * 4, -7]; curve(c, tail, INK, 13); curve(c, tail, "#e5484d", 8); curve(c, [-15 + t * 3, -13, -13 + t * 3, -12.5, -10 + t * 3, -13], "#fff", 2.6); const wrap = [-18, -35, 3, -19, 22, -35]; curve(c, wrap, INK, 14); curve(c, wrap, "#e5484d", 8.6); for (const [x, y] of [[-9, -29.5], [3, -27], [15, -29.5]]) curve(c, [x - 0.6, y - 3.4, x, y, x + 0.6, y + 3.6], "#fff", 2.6); c.restore();
  } else if (neck === 2) { // 나비넥타이
    c.save(); c.translate(8.5, -25); c.lineWidth = 2.6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(s * 11.5, -6.5); c.quadraticCurveTo(s * 14, 0, s * 11.5, 7); c.closePath(); c.fillStyle = "#2f6fde"; c.fill(); c.stroke(); ell(c, s * 8.6, -2, 1.5, 1.5, "#fff", 0, false); ell(c, s * 8.6, 2.8, 1.5, 1.5, "#fff", 0, false); } ell(c, 0, 0, 3.6, 4, "#ffd43b"); c.restore();
  } else if (neck === 3) { // 금메달
    for (const pts of [[-10, -38, -5, -26, 3, -18], [18, -38, 13, -26, 5, -18]]) { curve(c, pts, INK, 7.6); curve(c, pts, "#2f6fde", 3.4); } ell(c, 4, -14.5, 9.6, 9.6, "#ffcf33"); c.lineWidth = 1.8; ell(c, 4, -14.5, 6.2, 6.2, "#ffe27a"); star(c, 4, -14.2, 4.6, "#f0a500", false); c.lineWidth = 3;
  } else if (back === 1) ell(c, 4, -29, 4.4, 4.4, "#ffd43b"); // 망토 단추
}
/** 머리 위. frog: 눈이 머리 위에 있어 그 위에 작게 얹음 */
export function hatWear(c: C, no: number, frog = false) {
  if (!no) return; c.save(); if (frog) { c.translate(5, -92); c.scale(0.7, 0.7); c.translate(-5, 78); c.lineWidth = 3.8; }
  if (no === 1) { // 야구 모자
    c.beginPath(); c.moveTo(-23, -76); c.bezierCurveTo(-23, -108, 32, -109, 32, -76); c.quadraticCurveTo(5, -86, -23, -76); c.closePath(); c.fillStyle = "#2f8fd6"; c.fill(); c.stroke();
    c.save(); c.clip(); ell(c, 13, -84, 13, 19, "#fff", 0.1, false); c.restore(); star(c, 13, -89, 5.6, "#ffd43b", false); c.beginPath(); c.moveTo(2, -81); c.bezierCurveTo(20, -86, 40, -82, 50, -72); c.bezierCurveTo(38, -73, 18, -74, 2, -81); c.closePath(); c.fillStyle = "#1c62a8"; c.fill(); c.stroke(); ell(c, 5, -100, 3, 2.4, "#1c62a8");
  } else if (no === 2) { // 고깔모자
    c.save(); c.beginPath(); c.moveTo(-13, -79); c.lineTo(6, -116); c.lineTo(24, -78); c.quadraticCurveTo(6, -86, -13, -79); c.closePath(); c.fillStyle = "#ff8fb4"; c.fill(); c.stroke(); c.clip(); for (const y of [-80, -93, -106]) curve(c, [-22, y + 1, 6, y - 12, 32, y + 6], "#fff3b0", 5); c.restore();
    c.beginPath(); c.moveTo(-13, -79); c.lineTo(6, -116); c.lineTo(24, -78); c.quadraticCurveTo(6, -86, -13, -79); c.closePath(); c.stroke(); ell(c, 6, -115.5, 5, 5, "#ffd43b");
  } else if (no === 3) { // 꽃 화관
    curve(c, [-24, -75, 5, -90, 33, -74], INK, 8); curve(c, [-24, -75, 5, -90, 33, -74], "#4d9a37", 3.6); c.lineWidth = 2;
    [[-20, -78, "#ff8fb4"], [-8, -84, "#fff"], [5, -86.5, "#ffb03b"], [18, -84, "#c9a4ff"], [30, -77, "#ff8fb4"]].forEach(([x, y, col]) => { for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 - 1.57; ell(c, (x as number) + Math.cos(a) * 4.3, (y as number) + Math.sin(a) * 4.3, 3.7, 3.7, col as string); } for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5 - 1.57; ell(c, (x as number) + Math.cos(a) * 3.6, (y as number) + Math.sin(a) * 3.6, 3.2, 3.2, col as string, 0, false); } ell(c, x as number, y as number, 2.6, 2.6, col === "#ffb03b" ? "#fff" : "#ffd43b", 0, false); });
  } else if (no === 4) { // 마법사 모자
    c.beginPath(); c.moveTo(-15, -80); c.bezierCurveTo(-8, -98, -2, -112, 20, -119); c.bezierCurveTo(16, -110, 22, -96, 26, -80); c.closePath(); c.fillStyle = "#6a4bc4"; c.fill(); c.stroke(); ell(c, 5, -79, 33, 7, "#6a4bc4", 0.02);
    c.beginPath(); c.moveTo(-14.5, -83); c.quadraticCurveTo(5, -76, 25, -82); c.lineTo(23.6, -89); c.quadraticCurveTo(5, -83, -11.5, -89.5); c.closePath(); c.fillStyle = "#ffd43b"; c.fill(); c.lineWidth = 2; c.stroke(); star(c, 2, -98, 4.4, "#ffe27a", false, 0.2); star(c, 15, -103, 3.2, "#ffe27a", false, -0.2);
  } else if (no === 5) { // 왕관
    poly(c, [-18, -78, -23, -101, -9, -91, 5, -108, 19, -91, 33, -101, 28, -78, 17, -82, 5, -83.5, -7, -82], "#ffcf33"); for (const [x, y] of [[-23, -102], [5, -109], [33, -102]]) ell(c, x, y, 3.6, 3.6, "#ffe27a"); c.lineWidth = 2; ell(c, 5, -90.5, 4.4, 4.8, "#e5484d"); ell(c, -9.5, -86.5, 3, 3.2, "#2f9e58"); ell(c, 19.5, -86.5, 3, 3.2, "#2f6fde");
  }
  c.restore();
}
/** 눈 위. xs: 두 눈의 가로 자리 */
export function faceWear(c: C, no: number, xs: number[], y: number) {
  if (no !== 1) return; c.save(); for (const [col, w] of [[INK, 5.4], ["#ff6b5e", 2.8]] as Array<[string, number]>) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const x of xs) { c.moveTo(x + 9.4, y); c.arc(x, y, 9.4, 0, 7); } c.moveTo(xs[0] + 9.2, y - 1.6); c.quadraticCurveTo((xs[0] + xs[1]) / 2, y - 5, xs[1] - 9.2, y - 1.6); c.stroke(); } c.fillStyle = "rgba(255,255,255,.22)"; for (const x of xs) { c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); } c.restore();
}

/** 모자를 쓰면 이름표·등수를 그만큼 위로 (키의 몇 배) */
export const HAT_TOP = [0, 1.12, 1.31, 1.04, 1.32, 1.24];

/** 등에 멘 모습은 옆만 보여서, 하나만 보여 줄 때는 앞에서 본 책가방으로 */
function bag(c: C) {
  c.beginPath(); c.arc(0, -46, 7, Math.PI, 0); c.lineWidth = 3.4; c.stroke(); c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.roundRect(s * 20 - 5, -30, 10, 20, 4); c.fillStyle = "#b5642e"; c.fill(); c.stroke(); }
  c.beginPath(); c.roundRect(-20, -47, 40, 41, [16, 16, 8, 8]); c.fillStyle = "#c9743a"; c.fill(); c.stroke(); c.beginPath(); c.roundRect(-20, -47, 40, 20, [16, 16, 9, 9]); c.fillStyle = "#e39a57"; c.fill(); c.stroke(); c.beginPath(); c.roundRect(-13, -22, 26, 12, 4); c.fillStyle = "#e39a57"; c.fill(); c.stroke(); c.beginPath(); c.roundRect(-3.5, -31, 7, 8, 2); c.fillStyle = "#ffd43b"; c.fill(); c.lineWidth = 2.2; c.stroke();
}
const pics = new Map<string, string>();
/** 꾸미개 하나만 그린 그림 (목록·알림) */
export function wearURL(slot: Slot, no: number, band = "#e5484d"): string {
  const key = `${slot}${no}${band}`; let u = pics.get(key); if (u) return u;
  const s = document.createElement("canvas"); s.width = s.height = 176; const c = s.getContext("2d")!; c.lineWidth = 3; c.strokeStyle = INK; c.lineCap = c.lineJoin = "round"; c.translate(88, 88);
  const [k, x, y] = slot === 0 ? ([[], [2, 13, -89], [2.9, 5.5, -98], [2.4, 5, -82], [2.3, 5, -99], [2.4, 5, -94]] as number[][])[no] : slot === 1 ? ([[], [2.9, 2, -22], [5, 8.5, -25], [3.5, 4, -22]] as number[][])[no] : slot === 2 ? ([[], [2.1, 0, -25], [2.7, 0, -27], [2, 1, -31]] as number[][])[no] : [2.9, 6.5, -57];
  c.scale(k, k); c.translate(-x, -y); if (slot === 0) hatWear(c, no); else if (slot === 1) bodyWear(c, 0, no); else if (slot === 2) { if (no === 2) bag(c); else backWear(c, no, band, 0, 13); if (no === 1) bodyWear(c, 1, 0); if (no === 3) { ell(c, 1, -28, 3.4, 15, "#7a5230"); for (const s of [-1, 1]) curve(c, [1, -43, 1 + s * 3, -51, 1 + s * 8, -54], INK, 2.6); } } else faceWear(c, no, [-6, 19], -57);
  u = s.toDataURL("image/png"); pics.set(key, u); return u;
}
export const nameOfWear = (slot: Slot, no: number) => WEARS.find((w) => w.slot === slot && w.no === no)?.name ?? "";
