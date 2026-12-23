// ============================================================
// 달리기 시합의 규칙 (3.5.0) — 화면과 상관없는 계산만. 1/60초씩 나눠 계산해 PC 가 느려도 결과가 같음
//  - 점수 힘: 참가자 중 가장 높은 점수가 +6%, 나머지는 비례, 0점 이하는 +0%
//  - AutoRace 모두 함께: 저절로 달림. 빠르기가 조금씩 흔들리고, 장애물에서 가끔 넘어짐
//  - DashRace 직접: 위로 달리며 왼쪽·오른쪽 두 줄을 오가 장애물은 피하고 별은 먹음 (row 0 왼쪽, 1 오른쪽). 조마다 길은 다르지만 장애물·별 개수가 같아 기록끼리 견줄 수 있음
//  - 학생 기기로(mash, 3.19.0): 가운데 버튼을 잇달아 누를수록 빨라지고, 멈추면 걷기만 함
// ============================================================
const POWER = 0.06; export const STEP = 1 / 60;

export function boosts(scores: number[], on = true): number[] {
  const max = Math.max(0, ...scores);
  return scores.map((s) => (on && max > 0 ? 1 + (POWER * Math.max(0, s)) / max : 1));
}
/** ' +6.0%'. 보일 만큼 되지 않으면 빈 글 (한 명만 점수가 아주 높으면 나머지가 '+0.0%' 로 보였음, 3.19.0) */
export const boostText = (b: number) => (b >= 1.0005 ? ` <em>+${((b - 1) * 100).toFixed(1)}%</em>` : "");
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- 모두 함께
export const HURDLES = [0.17, 0.33, 0.49, 0.65, 0.81];
const AUTO_SEC = 21, TRIP_P = 0.24, TRIP_SEC = 0.85;
export interface AutoRunner { x: number; boost: number; pace: number; aim: number; next: number; stun: number; hop: number; hit: number; fell: Set<number>; time: number }
export class AutoRace {
  t = 0; runners: AutoRunner[]; order: number[] = [];
  private r: () => number;
  constructor(b: number[], seed = Math.floor(Math.random() * 2 ** 32)) {
    this.r = rng(seed);
    this.runners = b.map((boost) => ({ x: 0, boost, pace: 1, aim: 1, next: 0, stun: 0, hop: 0, hit: 0, fell: new Set<number>(), time: 0 }));
  }
  get done() { return this.order.length === this.runners.length; }
  /** 이번 걸음에 결승선을 지난 사람들 */
  step(): number[] {
    const out: Array<[number, number]> = []; this.t += STEP;
    this.runners.forEach((a, i) => {
      if (a.time) return;
      if (this.t >= a.next) { a.next = this.t + 0.5 + this.r() * 0.5; a.aim = 1 + (this.r() + this.r() - 1) * 0.42; }
      a.pace += (a.aim - a.pace) * 0.05; a.stun = Math.max(0, a.stun - STEP); a.hop = Math.max(0, a.hop - STEP);
      const v = (a.boost * a.pace * (a.stun > 0 ? 0.12 : 1)) / AUTO_SEC, was = a.x; a.x += v * STEP;
      // 장애물 바로 앞에서 뛰어넘거나 걸려 넘어짐
      if (a.hit < HURDLES.length && a.x >= HURDLES[a.hit] - 0.022) { if (this.r() < TRIP_P) { a.stun = TRIP_SEC; a.fell.add(a.hit); } else a.hop = 0.5; a.hit++; }
      if (a.x >= 1) out.push([i, this.t - STEP + (STEP * (1 - was)) / (a.x - was)]);
    });
    return out.sort((p, q) => p[1] - q[1]).map(([i, time]) => { this.runners[i].time = time; this.order.push(i); return i; });
  }
}

// ---------------------------------------------------------------- 직접 달리기
export const COURSE = 30; // 1 = 보통 빠르기로 1초 거리
export interface Item { x: number; row: 0 | 1; star: boolean; art: number }
export const BLOCKS = 17, STARS = 7; // 장애물 사이는 평균 1.6 (3.19.0 에서 1.28 → 1.6: 너무 좁아 피하기 어려웠음)
export function makeCourse(seed: number): Item[] {
  const r = rng(seed), out: Item[] = [], gaps = Array.from({ length: BLOCKS - 1 }, () => 1 + r() * 0.4), sum = gaps.reduce((a, g) => a + g, 0), span = COURSE - 1.6 - 2.8;
  const starAt = new Set<number>(); while (starAt.size < STARS) starAt.add(Math.floor(r() * (BLOCKS - 3))); // 끝에 있으면 빨라질 시간이 모자라 불공평
  let row = r() < 0.5 ? 0 : 1, same = 0, x = 2.8;
  for (let i = 0; i < BLOCKS; i++) {
    if (i) { x += (gaps[i - 1] * span) / sum; if (same >= 2 || r() < 0.55) { row = 1 - row; same = 0; } else same++; } // 한 줄에만 머무르면 반드시 걸림
    out.push({ x, row: row as 0 | 1, star: false, art: Math.floor(r() * 5) });
    if (starAt.has(i)) out.push({ x: x + 0.05, row: (1 - row) as 0 | 1, star: true, art: 0 });
  }
  return out;
}
// 누를 때마다 1씩 차고 저절로 줄어듦(FADE초) → 1초에 누르는 횟수를 고르게 어림한 값. 많이 누를수록 덜 늘어서, 6번이면 이미 최고 빠르기의 8할 5푼. 최고는 저절로 달리던 때와 같아 기록 한계(25초)가 그대로 맞음
const WALK = 0.2, FADE = 0.7, FASTEST_TAP = 14;
export const pushed = (push: number) => push / FADE;
export const runSpeed = (push: number) => WALK + 0.85 * (1 - Math.exp(-pushed(push) / 4));
export interface Dasher { push: number; x: number; boost: number; row: 0 | 1; y: number; stun: number; dash: number; used: Map<number, number>; time: number; trips: number; stars: number }
export class DashRace {
  t = 0; players: Dasher[]; order: number[] = [];
  constructor(b: number[], public course: Item[], private mash = false) { this.players = b.map((boost) => ({ push: 0, x: 0, boost, row: 1, y: 1, stun: 0, dash: 0, used: new Map<number, number>(), time: 0, trips: 0, stars: 0 })); }
  get done() { return this.order.length === this.players.length; }
  /** row 를 안 주면 반대쪽 줄로 */
  tap(i: number, row?: 0 | 1) { const p = this.players[i]; if (p && !p.time) p.row = row ?? (p.row ? 0 : 1); }
  /** 달리기 버튼을 한 번 누름. 손으로 낼 수 있는 빠르기(1초 14번)까지만 셈 */
  press(i: number) { const p = this.players[i]; if (p && !p.time) p.push = Math.min(FASTEST_TAP * FADE, p.push + 1); }
  step(on?: (i: number, what: "trip" | "star" | "goal") => void) {
    const out: Array<[number, number]> = []; this.t += STEP;
    this.players.forEach((p, i) => {
      if (p.time) return;
      p.y += Math.sign(p.row - p.y) * Math.min(Math.abs(p.row - p.y), STEP / 0.13); // 줄을 옮기는 데 0.13초
      p.stun = Math.max(0, p.stun - STEP); p.dash = Math.max(0, p.dash - STEP);
      p.push *= 1 - STEP / FADE;
      const was = p.x; p.x += p.boost * (this.mash ? runSpeed(p.push) : 1) * (p.stun > 0 ? 0.3 : p.dash > 0 ? 1.3 : 1) * STEP;
      this.course.forEach((it, k) => {
        if (p.used.has(k) || Math.abs(it.x - p.x) > 0.1 || Math.abs(it.row - p.y) > 0.45) return;
        p.used.set(k, this.t);
        if (it.star) { p.dash += 1; p.stars++; on?.(i, "star"); } else { p.stun = 0.75; p.dash = 0; p.trips++; on?.(i, "trip"); }
      });
      if (p.x >= COURSE) out.push([i, this.t - STEP + (STEP * (COURSE - was)) / (p.x - was)]);
    });
    out.sort((a, b) => a[1] - b[1]).forEach(([i, time]) => { this.players[i].time = time; this.order.push(i); on?.(i, "goal"); });
  }
}
