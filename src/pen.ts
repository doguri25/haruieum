// 캐릭터·꾸미개·장애물 그림이 함께 쓰는 붓 (3.22.0 에 race-art.ts 에서 떼어 냄)
type C = CanvasRenderingContext2D;
export const INK = "#4a3529";
export function ell(c: C, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, line = true) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fillStyle = fill; c.fill(); if (line) c.stroke(); }
export function poly(c: C, pts: number[], fill: string, line = true) { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? "lineTo" : "moveTo"](pts[i], pts[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); if (line) c.stroke(); }
export function curve(c: C, pts: number[], color: string, w: number) { c.save(); c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]); if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else c.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]); c.stroke(); c.restore(); }
export function star(c: C, x: number, y: number, r: number, fill: string, line = true, rot = 0) { const p: number[] = []; for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.52 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.save(); c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.14); poly(c, p, fill, line); c.restore(); }
