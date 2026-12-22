// 줄다리기 그림 (3.8.0) — 마주 보고 당기는 자세와 줄. 칠판과 학생 기기가 함께 씀
//  캐릭터 그림(race-art 의 "pull")은 오른쪽을 봄 → 청군(왼쪽 편)은 그대로, 백군(오른쪽 편)은 좌우를 뒤집어 서로 마주 보게 함
import { charOf, type Pose, pullLean, PULLS, putChar } from "./race-art";
type C = CanvasRenderingContext2D;
/** 두 손이 줄을 잡는 곳 (키 100 기준, 상대 쪽으로) */
const HANDS = [25, 39], INK = "#4a3529";
const armOf = (id: string) => { const k = charOf(id)!; return k.id === "panda" ? k.dark : k.fur; };

/** 자기 편 방향을 보는 캐릭터 */
export function facing(c: C, id: string, band: string, pose: Pose, side: number, f: number, x: number, y: number, h: number, dpr: number) { c.save(); c.translate(x, y); if (side) c.scale(-1, 1); putChar(c, id, band, pose, f, 0, 0, h, dpr); c.restore(); }
/** 뒤로 젖혀 줄을 당기는 캐릭터와 줄까지 뻗은 두 팔. f: 0~1 힘, ry: 줄의 높이. 손은 줄을 그린 다음 paws 로 */
export function puller(c: C, id: string, band: string, side: number, f: number, x: number, y: number, h: number, ry: number, dpr: number) {
  const q = Math.round(Math.max(0, Math.min(1, f)) * PULLS) / PULLS, u = h / 100, L = pullLean(q), hy = (ry - y) / u; facing(c, id, band, "pull", side, q, x, y, h, dpr);
  c.save(); c.translate(x, y); c.scale(side ? -u : u, u); c.lineCap = "round";
  HANDS.forEach((hx, i) => { const sx = 6 + i * 6, sy = -27, ax = sx * Math.cos(L) + sy * Math.sin(L), ay = sy * Math.cos(L) - sx * Math.sin(L), mx = (ax + hx) / 2, my = (ay + hy) / 2 + 7 * (1 - q); for (const [col, w] of [[INK, 11], [armOf(id), 5.6]] as Array<[string, number]>) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(mx, my, hx, hy); c.stroke(); } });
  c.restore();
}
/** 줄을 쥔 두 손 (줄 위에) */
export function paws(c: C, id: string, side: number, x: number, ry: number, h: number) { const u = h / 100; c.fillStyle = armOf(id); c.strokeStyle = INK; c.lineWidth = 3 * u; for (const hx of HANDS) { c.beginPath(); c.ellipse(x + (side ? -hx : hx) * u, ry, 5.6 * u, 6.8 * u, 0, 0, 7); c.fill(); c.stroke(); } }
/** 꼬인 줄과 가운데 깃발. shift: 줄무늬를 밀어 줄이 움직여 보이게 */
export function drawRope(c: C, x1: number, x2: number, y: number, size: number, flag: number | null, gold: boolean, wave = 0, shift = 0) {
  const mid = flag ?? (x1 + x2) / 2; c.save(); c.lineCap = "round";
  for (const [col, w] of [["#5d3b1d", size], [gold ? "#ffcf33" : "#d9a866", size * 0.66]] as Array<[string, number]>) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y); c.quadraticCurveTo(mid, y + wave, x2, y); c.stroke(); }
  c.strokeStyle = gold ? "#b9831b" : "#8a5c2e"; c.lineWidth = Math.max(1.5, size * 0.12); const gap = size * 1.1, off = (((flag ?? 0) + shift) % gap + gap) % gap; for (let x = x1 + off; x < x2 - size * 0.4; x += gap) { c.beginPath(); c.moveTo(x, y - size * 0.24); c.lineTo(x + size * 0.38, y + size * 0.24); c.stroke(); }
  if (flag !== null) { const s = size * 2.1; c.fillStyle = "#d6343f"; c.strokeStyle = "#3d2b20"; c.lineWidth = Math.max(2, size * 0.2); c.lineJoin = "round"; c.beginPath(); c.moveTo(flag - s * 0.35, y); c.lineTo(flag + s * 0.35, y); c.lineTo(flag + s * 0.8, y + s * 2.4); c.lineTo(flag, y + s * 1.85); c.lineTo(flag - s * 0.8, y + s * 2.4); c.closePath(); c.fill(); c.stroke(); }
  c.restore();
}
