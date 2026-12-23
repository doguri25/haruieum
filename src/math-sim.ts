// ============================================================
// 연산 대결의 규칙 (3.20.0) — 칠판과 학생 기기가 함께 씀. 난이도 목록과 문제 만들기
//  - 문제는 학생 기기에서 그때그때 만듦. 인터넷으로는 난이도 번호와 맞힌 개수만 오감
//  - 틀린 문제는 몇 문제 뒤에 다시 나옴. 같은 문제가 잇달아 나오지 않음
// ============================================================
export interface Sum { text: string; answer: number }
export interface Level { name: string; group: 0 | 1 | 2; make(r: Dice): [number, "+" | "−" | "×" | "÷", number] }
/** a 부터 b 까지 (둘 다 넣어) */
type Dice = (a: number, b: number) => number;

export const GROUPS = ["더하기·빼기", "곱셈구구", "곱셈·나눗셈"];
const plus = (a: number, b: number) => [a, "+", b] as ReturnType<Level["make"]>, less = (a: number, b: number) => [a, "−", b] as ReturnType<Level["make"]>, by = (a: number, b: number) => [a, "×", b] as ReturnType<Level["make"]>;
const share = (r: Dice) => { const a = r(2, 9), b = r(2, 9); return [a * b, "÷", a] as ReturnType<Level["make"]>; };
const dan = (n: number): Level => ({ name: `${n}단`, group: 1, make: (r) => by(n, r(1, 9)) });
/** 번호가 인터넷으로 오가므로 차례를 바꾸거나 빼지 말고 뒤에만 더함 */
export const LEVELS: Level[] = [
  { name: "10까지 더하기", group: 0, make: (r) => { const a = r(1, 9); return plus(a, r(1, 10 - a)); } },
  { name: "받아올림 더하기", group: 0, make: (r) => { const a = r(2, 9); return plus(a, r(11 - a, 9)); } },
  { name: "10까지 빼기", group: 0, make: (r) => { const a = r(2, 10); return less(a, r(1, a - 1)); } },
  { name: "받아내림 빼기", group: 0, make: (r) => { const a = r(11, 18); return less(a, r(a - 9, 9)); } },
  { name: "두 자리 + 한 자리", group: 0, make: (r) => plus(r(11, 89), r(2, 9)) },
  { name: "두 자리 − 한 자리", group: 0, make: (r) => less(r(20, 99), r(2, 9)) },
  { name: "두 자리 + 두 자리", group: 0, make: (r) => plus(r(11, 89), r(11, 89)) },
  { name: "두 자리 − 두 자리", group: 0, make: (r) => { const b = r(11, 79); return less(r(b + 5, 99), b); } },
  { name: "2~5단", group: 1, make: (r) => by(r(2, 5), r(1, 9)) },
  { name: "6~9단", group: 1, make: (r) => by(r(6, 9), r(1, 9)) },
  { name: "2~9단", group: 1, make: (r) => by(r(2, 9), r(1, 9)) },
  { name: "구구단 나눗셈", group: 2, make: share },
  { name: "두 자리 × 한 자리", group: 2, make: (r) => by(r(11, 99), r(2, 9)) },
  { name: "세 자리 + 세 자리", group: 0, make: (r) => plus(r(101, 899), r(101, 899)) },
  { name: "세 자리 − 세 자리", group: 0, make: (r) => { const b = r(101, 799); return less(r(b + 21, 999), b); } },
  { name: "두 자리 ÷ 한 자리", group: 2, make: (r) => { const a = r(2, 9); return [a * r(Math.ceil(10 / a), Math.floor(99 / a)), "÷", a]; } },
  { name: "곱셈·나눗셈 섞기", group: 2, make: (r) => (r(0, 1) ? by(r(2, 9), r(2, 9)) : share(r)) },
  { name: "네 가지 섞기", group: 2, make: (r) => { const k = r(0, 3); if (k > 1) return k > 2 ? share(r) : by(r(2, 9), r(2, 9)); const b = r(11, 49); return k ? less(r(b + 5, 99), b) : plus(r(11, 50), b); } },
  dan(2), dan(3), dan(4), dan(5), dan(6), dan(7), dan(8), dan(9),
];
/** 고르는 화면의 차례 (쉬운 것부터) */
export const ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 13, 14, 18, 19, 20, 21, 22, 23, 24, 25, 8, 9, 10, 11, 12, 15, 16, 17];
export const levelOf = (i: unknown, or = 10) => { const n = Number(i); return Number.isInteger(n) && LEVELS[n] ? n : or; };
export const LIMITS = [60, 120, 180];
/** 손으로 낼 수 있는 빠르기 (1초에 맞히는 문제). 이보다 많이 왔으면 거기까지만 셈 */
export const FASTEST = 1.6;
/** 답을 틀리면 맞는 답을 보여 주는 시간 (ms). 아무 숫자나 마구 누르는 것이 손해가 되게 */
export const SHOW = 1700;

export function sum(level: number, rnd = Math.random): Sum {
  const [a, op, b] = LEVELS[levelOf(level)].make((x, y) => x + Math.floor(rnd() * (y - x + 1)));
  return { text: `${a} ${op} ${b}`, answer: op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b };
}
/** 한 학생이 푸는 문제들 */
export class Drill {
  right = 0; tried = 0; streak = 0; now: Sum; missed: Sum[] = []; private again: Array<{ q: Sum; at: number }> = []; private past: string[] = [];
  constructor(private level: number, private rnd = Math.random) { this.now = this.next(); }
  private next(): Sum {
    const i = this.again.findIndex((x) => x.at <= this.tried && x.q.text !== this.past[this.past.length - 1]); let q: Sum; if (i >= 0) q = this.again.splice(i, 1)[0].q;
    // 방금 푼 세 문제와 겹치지 않게. 종류가 적은 난이도여도 끝없이 찾지 않음
    else for (let t = 0; ; t++) { q = sum(this.level, this.rnd); if (t > 20 || !this.past.includes(q.text)) break; }
    this.past = [...this.past, q.text].slice(-3); return q;
  }
  /** @returns 맞았는지. 틀렸으면 now 는 그대로 두고, 맞는 답을 보여 준 뒤 skip */
  give(v: number): boolean {
    this.tried++; if (v !== this.now.answer) { this.streak = 0; if (!this.missed.some((q) => q.text === this.now.text)) this.missed.push(this.now); this.again.push({ q: this.now, at: this.tried + 2 }); return false; }
    this.right++; this.streak++; this.now = this.next(); return true;
  }
  skip() { this.now = this.next(); }
}
/** 순위: 맞힌 개수, 같으면 개인 점수가 높은 쪽 (한 문제도 못 풀었으면 점수로 앞서지 않음). 둘 다 같으면 같은 등수 */
export function ranks(v: Array<{ right: number; score: number }>): number[] { const up = (a: { right: number; score: number }, b: { right: number; score: number }) => a.right > b.right || (a.right === b.right && a.right > 0 && a.score > b.score); return v.map((x) => 1 + v.filter((y) => up(y, x)).length); }
