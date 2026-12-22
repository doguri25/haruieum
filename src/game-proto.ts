// ============================================================
// 게임 신호 (3.8.0) — 칠판과 학생 기기가 같은 뜻으로 읽는 약속. 달리기 · OX 퀴즈 · 줄다리기 · 투표(3.10.0)가 방 하나를 함께 씀
//  게시된 보안 규칙(firebase/database.rules.json)을 바꾸지 않으려고 있는 칸에 담음:
//   s.seed  0 이상(또는 없음) = 달리기 코스 · -1xx = OX 퀴즈 단계 · -2xx = 줄다리기 단계 · -3xxxx = 투표 (단계·보기 묶음·여러 개·보기 수)
//   s.go    달리기·줄다리기 = 출발 시각 · OX = 마감 시각(0 이면 제한 없음), 끝났을 때는 낸 문제 수
//   s.b     달리기 = 빠르기 · OX = 1 살아 있음 / 1.1 응원석, 끝났을 때는 맞힌 개수 · 줄다리기 = 1 청군 / 1.1 백군
//   rank    달리기·OX = 등수 · 줄다리기 = 1 이김 / 2 짐 / 3 비김
//   리모컨(3.15.0): s.seed = -40000 이하이고 발표 끝나는 시각까지 담음 · s.go 타이머 끝나는 시각 · s.b 칸마다 작은 수 · run.x 누른 단추. 아래 packRemote · packCmd
//   run     OX: w 0=O 1=X · 줄다리기: x = 당긴 힘 / 50 · 투표: x = 고른 보기들(비트) / 2
//  문제·질문·보기 글과 이름은 보내지 않음 (칠판에서 읽음)
// ============================================================
export type Game = "race" | "ox" | "tug" | "poll" | "remote";
export const OX = { LOBBY: -100, ASK: -101, SHUT: -102, O: -103, X: -104 } as const;
export const TUG = { LOBBY: -200, PULL: -201 } as const;
const POLL_BASE = -30000, REMOTE_BASE = -40000;
export const gameOf = (seed?: number): Game => (seed === undefined || seed >= 0 ? "race" : seed > TUG.LOBBY ? "ox" : seed > POLL_BASE ? "tug" : seed > REMOTE_BASE ? "poll" : "remote");

/** 둘 중 하나를 s.b 에 (0 → 1, 1 → 1.1) */
export const packSide = (v: 0 | 1) => (v ? 1.1 : 1);
export const sideOf = (b: number | undefined): 0 | 1 => ((b ?? 1) > 1.05 ? 1 : 0);
/** 개수를 s.b 에 (199 까지) */
export const packCount = (k: number) => 1 + Math.min(199, Math.max(0, k)) / 1000;
export const countOf = (b: number | undefined) => Math.round(((b ?? 1) - 1) * 1000);
/** 줄다리기: 당긴 힘 ↔ run.x */
export const packPull = (k: number) => Math.min(40, Math.round(k) / 50);
export const pullOf = (x: number) => Math.round(x * 50);

// ---------------------------------------------------------------- 투표
/** 학생 기기에도 글이 나오는 보기 묶음. 0번은 직접 적은 보기 → 학생 기기에는 번호만, 글은 칠판에서 읽음 */
export const POLL_SETS: string[][] = [[], ["찬성", "반대"], ["찬성", "반대", "잘 모르겠어요"], ["잘 이해했어요", "조금 헷갈려요", "잘 모르겠어요"], ["아주 좋아요", "좋아요", "그냥 그래요", "힘들어요"], ["예", "아니요"]];
/** 보기 색과 그 위의 글자색. 색약이어도 옆 색과 구분되는 차례 (칠판의 막대와 학생 기기의 단추가 같은 색) */
export const POLL_COLOR = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"], POLL_INK = ["#fff", "#2a1a12", "#10261f", "#2a1a12", "#2a1a12", "#fff"], POLL_MAX = POLL_COLOR.length;
export interface PollSign { stage: "wait" | "open" | "shut"; kind: number; multi: boolean; n: number }
const STAGE = ["wait", "open", "shut"] as const;
export const packPoll = (p: PollSign) => POLL_BASE - (STAGE.indexOf(p.stage) * 1000 + p.kind * 100 + (p.multi ? 10 : 0) + p.n);
export function pollOf(seed: number): PollSign { const v = POLL_BASE - seed; return { stage: STAGE[Math.floor(v / 1000)] ?? "wait", kind: Math.floor(v / 100) % 10, multi: Math.floor(v / 10) % 10 === 1, n: v % 10 }; }
/** 고른 보기들(비트) ↔ run.x (40 까지만 되는 칸이라 반으로) */
export const packPick = (mask: number) => mask / 2;
/** 보기 밖의 것이나, 하나만 고르는 투표에 여럿이 오면 0 (안 고름) */
export const pickOf = (x: number, p: Pick<PollSign, "multi" | "n">) => { const m = Math.round(x * 2); return m > 0 && m < 1 << p.n && (p.multi || !(m & (m - 1))) ? m : 0; };

// ---------------------------------------------------------------- 선생님 휴대폰 리모컨 (3.15.0)
/** 휴대폰에서 누를 수 있는 일. 뒤의 수(arg)는 초·모둠 차례·번호 등 */
export const CMD = { BELL: 1, TIMER: 2, RUN: 3, ADD: 4, OFF: 5, PICK: 6, PICKED: 7, TEAM: 8, KID: 9, UNDO: 10, STEP: 11, TALK: 12, MORE: 13, NEXT: 14, PREV: 15, NOISE: 16 } as const;
export interface RemoteSign {
  /** 마지막으로 들어준 명령의 차례와, 그 일이 되었는지 */
  ack: number; ok: boolean;
  timer: { on: boolean; end: number; left: number } | null;
  pick: number; teams: number; kids: number[]; noise: boolean;
  talk: { part: 0 | 1 | 2; on: boolean; end: number; left: number; at: number; n: number; ask: boolean } | null;
  council: { at: number; over: boolean } | null;
}
/** 리모컨 방의 자리는 하나. 대기 중인 방의 신호 */
export const REMOTE_SEAT = "0", REMOTE_WAIT = REMOTE_BASE;
const LEFT = 50000, MASK = 17, put = (v: number) => 1 + Math.min(199999, Math.max(0, Math.round(v))) / 1e6, take = (b: number | undefined) => Math.round(((b ?? 1) - 1) * 1e6);
/** 시각은 seed·go 에, 나머지 작은 수는 b 의 두 자리 칸에. 이름·점수·글은 담지 않음. 시간이 가는 동안은 끝나는 시각만 담아 1초마다 보내지 않게 */
export function packRemote(r: RemoteSign): { seed: number; go: number; b: Record<string, number> } {
  const t = r.timer, k = r.talk, c = r.council, v: Record<number, number> = { 0: r.ack, 1: Number(r.ok), 2: t ? (t.on ? 1 : 2) : 0, 3: t && !t.on ? t.left : 0, 4: r.pick, 5: r.teams, 6: Number(r.noise), 7: k ? k.part + 1 : 0, 10: c ? c.at + 1 + (c.over ? 100 : 0) : 0 };
  if (k) { v[8] = Number(k.on) + (k.ask ? 2 : 0); v[9] = k.on ? 0 : Math.round(k.left) + LEFT; v[11] = k.at; v[12] = k.n; }
  for (const n of r.kids) { const i = Math.floor((n - 1) / MASK); if (n > 0 && i < 6) v[20 + i] = (v[20 + i] ?? 0) + (1 << (n - 1) % MASK); }
  return { seed: REMOTE_BASE - (k?.on ? Math.round(k.end) : 0), go: t?.on ? Math.round(t.end) : 0, b: Object.fromEntries(Object.entries(v).filter(([, x]) => x).map(([i, x]) => [i, put(x)])) };
}
export function remoteOf(s: { seed?: number; go?: number; b?: Record<string, number> }): RemoteSign {
  const g = (i: number) => take(s.b?.[i]), mode = g(2), part = g(7), c = g(10), k = (seed = REMOTE_BASE) => REMOTE_BASE - seed, kids: number[] = []; for (let i = 0; i < 6; i++) { const m = g(20 + i); for (let j = 0; j < MASK; j++) if (m & (1 << j)) kids.push(i * MASK + j + 1); }
  return { ack: g(0), ok: g(1) === 1, timer: mode ? { on: mode === 1, end: s.go ?? 0, left: g(3) } : null, pick: g(4), teams: g(5), kids, noise: g(6) === 1,
    talk: part ? { part: (part - 1) as 0 | 1 | 2, on: (g(8) & 1) === 1, end: k(s.seed), left: g(9) ? g(9) - LEFT : 0, at: g(11), n: g(12), ask: (g(8) & 2) === 2 } : null, council: c ? { at: (c % 100) - 1, over: c >= 100 } : null };
}
/** 누른 단추 ↔ run.x. 누른 때(초)도 담아, 인터넷이 끊겼다 이어지며 뒤늦게 온 명령은 하지 않음 */
export const packCmd = (seq: number, cmd: number, arg: number, at: number) => ((Math.floor(at / 1000) % 10000) * 1e9 + (seq % 1000) * 1e6 + cmd * 1e4 + Math.min(9999, Math.max(0, Math.round(arg)))) / 1e12;
export function cmdOf(x: number, now: number) { const v = Math.round(x * 1e12), sec = Math.floor(v / 1e9), age = (Math.floor(now / 1000) - sec + 20000) % 10000; return { seq: Math.floor(v / 1e6) % 1000, cmd: Math.floor(v / 1e4) % 100, arg: v % 1e4, late: age > 8 && age < 9990 }; }
/** 연결할 때 휴대폰과 칠판에 똑같이 나오는 네 자리 숫자 ↔ 캐릭터 칸(영어 소문자만 되는 칸)의 글자 */
export const packPin = (pin: string) => pin.replace(/\d/g, (d) => "abcdefghij"[Number(d)]);
export const pinOf = (c: string | undefined) => (/^[a-j]{4}$/.test(c ?? "") ? c!.replace(/./g, (x) => String(x.charCodeAt(0) - 97)) : "");
