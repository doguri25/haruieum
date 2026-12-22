// ============================================================
// 게임 신호 (3.8.0) — 칠판과 학생 기기가 같은 뜻으로 읽는 약속. 달리기 · OX 퀴즈 · 줄다리기가 방 하나를 함께 씀
//  게시된 보안 규칙(firebase/database.rules.json)을 바꾸지 않으려고 있는 칸에 담음:
//   s.seed  0 이상(또는 없음) = 달리기 코스 · -1xx = OX 퀴즈 단계 · -2xx = 줄다리기 단계
//   s.go    달리기·줄다리기 = 출발 시각 · OX = 마감 시각(0 이면 제한 없음), 끝났을 때는 낸 문제 수
//   s.b     달리기 = 빠르기 · OX = 1 살아 있음 / 1.1 응원석, 끝났을 때는 맞힌 개수 · 줄다리기 = 1 청군 / 1.1 백군
//   rank    달리기·OX = 등수 · 줄다리기 = 1 이김 / 2 짐 / 3 비김
//   run     OX: w 0=O 1=X · 줄다리기: x = 당긴 힘 / 50
//  문제 글과 이름은 보내지 않음 (문제는 칠판에서 읽음)
// ============================================================
export type Game = "race" | "ox" | "tug";
export const OX = { LOBBY: -100, ASK: -101, SHUT: -102, O: -103, X: -104 } as const;
export const TUG = { LOBBY: -200, PULL: -201 } as const;
export const gameOf = (seed?: number): Game => (seed === undefined || seed >= 0 ? "race" : seed > TUG.LOBBY ? "ox" : "tug");

/** 둘 중 하나를 s.b 에 (0 → 1, 1 → 1.1) */
export const packSide = (v: 0 | 1) => (v ? 1.1 : 1);
export const sideOf = (b: number | undefined): 0 | 1 => ((b ?? 1) > 1.05 ? 1 : 0);
/** 개수를 s.b 에 (199 까지) */
export const packCount = (k: number) => 1 + Math.min(199, Math.max(0, k)) / 1000;
export const countOf = (b: number | undefined) => Math.round(((b ?? 1) - 1) * 1000);
/** 줄다리기: 당긴 힘 ↔ run.x */
export const packPull = (k: number) => Math.min(40, Math.round(k) / 50);
export const pullOf = (x: number) => Math.round(x * 50);
