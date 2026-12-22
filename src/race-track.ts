// 세로 길 하나 그리기 (3.6.0) — 칠판의 '직접 달리기' 와 학생 기기 화면이 함께 씀
import { charOf, checker, CLAY, limeLine, putChar, putItem, star } from "./race-art";
import { COURSE, type DashRace } from "./race-sim";

export interface Lane { left: number; width: number; H: number; tw: number; ch: number }
export const feet = (v: Lane) => v.H - v.ch * 0.22;
export const perUnit = (v: Lane) => feet(v) / 2.75;
/** 풀밭 위의 흙길 (움직이지 않는 부분) */
export function paintLane(q: CanvasRenderingContext2D, v: Lane) {
  const l = v.left + (v.width - v.tw) / 2; q.fillStyle = CLAY[0]; q.fillRect(l, 0, v.tw, v.H); limeLine(q, l, 0, l, v.H, 6); limeLine(q, l + v.tw, 0, l + v.tw, v.H, 6);
}
export function drawLane(c: CanvasRenderingContext2D, d: DashRace, i: number, who: { char: string; band: string }, v: Lane, live: boolean, dpr: number) {
  const p = d.players[i], { ch, tw, H } = v, py = feet(v), unit = perUnit(v), mid = v.left + v.width / 2, Y = (x: number) => py - (x - p.x) * unit, X = (row: number) => mid + (row - 0.5) * tw * 0.5;
  c.save(); c.beginPath(); c.rect(v.left, 0, v.width, H); c.clip();
  for (let k = Math.floor(p.x - 1); k < p.x + 4; k++) if (((k % 2) + 2) % 2) { c.fillStyle = "rgba(190,125,65,.16)"; c.fillRect(mid - tw / 2 + 3, Y(k + 1), tw - 6, unit); }
  c.setLineDash([26, 22]); c.lineDashOffset = -((p.x * unit) % 48); c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 4; c.beginPath(); c.moveTo(mid, 0); c.lineTo(mid, H); c.stroke(); c.setLineDash([]);
  if (Y(0) < H + 10) limeLine(c, mid - tw / 2, Y(0) + 5, mid + tw / 2, Y(0) + 5, 8); if (Y(COURSE) > -30) checker(c, mid - tw / 2, Y(COURSE) - 14, tw, 28, 12);
  const items = (ahead: boolean) => d.course.forEach((it, k) => { const y = Y(it.x); if (y <= py !== ahead || y < -60 || y > H + 90) return; const hit = p.used.has(k); if (it.star) { if (!hit) star(c, X(it.row), y - ch * 0.3, ch * 0.27 * (1 + Math.sin(d.t * 6 + k) * 0.06), "#ffd43b"); } else { c.globalAlpha = hit ? 0.35 : 1; putItem(c, it.art, X(it.row), y, ch * 0.8, dpr); c.globalAlpha = 1; } });
  items(true);
  const x = X(p.y), moving = Math.abs(p.row - p.y) > 0.05 && !p.time;
  if (p.dash > 0 && !p.time) { c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 5; c.lineCap = "round"; for (let k = 0; k < 4; k++) { const lx = x + (k - 1.5) * ch * 0.2, ly = py + 4 + ((d.t * 300 + k * 13) % 14); c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx, ly + ch * 0.3); c.stroke(); } }
  c.fillStyle = "rgba(80,50,30,.2)"; c.beginPath(); c.ellipse(x, py - 2, ch * 0.25, ch * 0.07, 0, 0, 7); c.fill();
  putChar(c, charOf(who.char)?.id ?? "rabbit", who.band, p.time ? "happy" : p.stun > 0 ? "trip" : moving ? "hop" : live ? "run" : "stand", p.time || p.stun ? d.t * 1.4 : p.x * 2.6, x, py - (moving ? ch * 0.08 : 0), ch, dpr);
  items(false);
  // 얼마나 왔는지: 길 왼쪽 막대
  const bx = Math.max(v.left + 10, mid - tw / 2 - 8), by = H * 0.2, bh = H * 0.66, done = bh * Math.min(1, p.x / COURSE), size = Math.max(34, ch * 0.24);
  c.fillStyle = "rgba(255,255,255,.95)"; c.beginPath(); c.roundRect(bx - 4, by, 8, bh, 4); c.fill(); c.fillStyle = who.band; c.beginPath(); c.roundRect(bx - 4, by + bh - done, 8, done, 4); c.fill(); putChar(c, who.char, who.band, "stand", 0, bx + 3, by + bh - done + size * 0.38, size, dpr);
  c.restore();
}
