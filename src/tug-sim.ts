// 줄다리기 규칙 (3.8.0) — 화면과 상관없는 계산. 칠판과 학생 기기가 함께 씀
//  - 편의 힘 = 한 사람이 당긴 힘의 평균 → 두 편의 인원이 달라도 공평. 연결이 끊긴 학생은 평균에서 빠짐
//  - '영차!' 때(4초마다 1.4초) 누르면 두 배 → 내내 빨리 누르다 지치기보다 모두 함께 박자를 맞추는 편이 유리
export const LIMIT = 30, BEAT = 4, GOLD = 1.4;
/** 상대보다 한 사람당 이만큼 더 당기면 바로 이김. 칠판 앞에서는 몇 명이 두 손으로 누르므로 더 길게 */
export const WIN = { phone: 14, wall: 30 };
export const golden = (t: number) => t >= 0 && t < LIMIT && t % BEAT >= BEAT - GOLD;
export const worth = (t: number) => (golden(t) ? 2 : 1);
/** 손으로 낼 수 있는 힘 (1초에). 이보다 빠르면 여기까지만 */
export const MAX = 28;

export class Rope {
  /** -1 청군이 이김 ~ 1 백군이 이김 */
  pull = 0; y = 0; winner: -1 | 0 | 1 | null = null;
  constructor(private win: number) {}
  add(side: 0 | 1, force: number, members: number) { if (this.winner === null) { this.pull += ((side ? 1 : -1) * force) / Math.max(1, members) / this.win; if (Math.abs(this.pull) >= 1) this.winner = this.pull < 0 ? -1 : 1; } }
  /** 시간이 다 됨: 조금이라도 더 끌어온 편이 이김 */
  timeUp() { this.winner ??= Math.abs(this.pull) < 0.02 ? 0 : this.pull < 0 ? -1 : 1; }
  step(dt: number) { const to = this.winner ? this.winner * 1.25 : Math.max(-1, Math.min(1, this.pull)); this.y += (to - this.y) * Math.min(1, dt * (this.winner ? 4 : 6)); }
}
