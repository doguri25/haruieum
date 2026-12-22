// ============================================================
// 게임 신호 (3.8.0) — 칠판과 학생 기기가 같은 뜻으로 읽는 약속. 달리기 · OX 퀴즈 · 줄다리기 · 투표(3.10.0)가 방 하나를 함께 씀
//  게시된 보안 규칙(firebase/database.rules.json)을 바꾸지 않으려고 있는 칸에 담음:
//   s.seed  0 이상(또는 없음) = 달리기 코스 · -1xx = OX 퀴즈 단계 · -2xx = 줄다리기 단계 · -3xxxx = 투표 (단계·보기 묶음·여러 개·보기 수)
//   s.go    달리기·줄다리기 = 출발 시각 · OX = 마감 시각(0 이면 제한 없음), 끝났을 때는 낸 문제 수
//   s.b     달리기 = 빠르기 · OX = 1 살아 있음 / 1.1 응원석, 끝났을 때는 맞힌 개수 · 줄다리기 = 1 청군 / 1.1 백군
//   rank    달리기·OX = 등수 · 줄다리기 = 1 이김 / 2 짐 / 3 비김
//   run     OX: w 0=O 1=X · 줄다리기: x = 당긴 힘 / 50 · 투표: x = 고른 보기들(비트) / 2
//  문제·질문·보기 글과 이름은 보내지 않음 (칠판에서 읽음)
// ============================================================
export type Game = "race" | "ox" | "tug" | "poll";
export const OX = { LOBBY: -100, ASK: -101, SHUT: -102, O: -103, X: -104 } as const;
export const TUG = { LOBBY: -200, PULL: -201 } as const;
const POLL_BASE = -30000;
export const gameOf = (seed?: number): Game => (seed === undefined || seed >= 0 ? "race" : seed > TUG.LOBBY ? "ox" : seed > POLL_BASE ? "tug" : "poll");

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
