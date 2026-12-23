// ============================================================
// 게임 신호 (3.8.0) — 칠판과 학생 기기가 같은 뜻으로 읽는 약속. 달리기 · OX 퀴즈 · 줄다리기 · 투표(3.10.0)가 방 하나를 함께 씀
//  게시된 보안 규칙(firebase/database.rules.json)을 바꾸지 않으려고 있는 칸에 담음:
//   s.seed  0 이상(또는 없음) = 달리기 코스 · -1xx = OX 퀴즈 단계 · -2xx = 줄다리기 단계 · -3xxxx = 투표 (단계·보기 묶음·여러 개·보기 수)
//           -300 · -1xxxx = 연산 대결 (대기실 · 푸는 시간) · -4xx = 신호등 (무엇을 묻는지)
//   s.go    달리기·줄다리기·연산 대결 = 출발 시각 · OX = 마감 시각(0 이면 제한 없음), 끝났을 때는 낸 문제 수
//   s.b     달리기 = 빠르기 · OX = 1 살아 있음 / 1.1 응원석, 끝났을 때는 맞힌 개수 · 줄다리기 = 1 청군 / 1.1 백군 · 연산 대결 = 1 + 난이도 번호/1000, 끝났을 때는 맞힌 개수
//   rank    달리기·OX = 등수 · 줄다리기 = 1 이김 / 2 짐 / 3 비김
//   사진·글(3.17.0): 칠판이 확인한 휴대폰의 uid 를 up 에 적으면 그 휴대폰만 mail 에 올릴 수 있음 → 칠판이 받는 즉시 지움. 이것만 규칙을 새로 더함
//   리모컨(3.15.0, 3.16.0): s.seed = -40000 이하이고 발표 끝나는 시각까지 담음 · s.go 타이머 끝나는 시각 · s.b 칸마다 작은 수 · run.x 누른 단추. 아래 packRemote · packCmd
//   run     OX: w 0=O 1=X · 줄다리기: x = 당긴 힘 / 50 · 연산 대결: x = 맞힌 개수 / 20, k 2 = 다섯 문제 넘게 잇달아 맞히는 중 · 투표: x = 고른 보기들(비트) / 2 · 신호등: x = 1 초록 2 노랑 3 빨강
//   꾸민 모습(3.22.0): s.b 의 소수 다섯째 자리 아래에 (packLook). 놀이가 쓰는 앞자리는 그대로라 예전 학생 화면도 문제없음 · 대기실에서는 s.b 에 이것만
//           학생이 대기실에서 꾸미개를 바꾸면 p.c 뒤에 "x + 자리(a~d) + 누른 차례(a~z)" 를 붙여 부탁하고, 칠판이 바꿔 입혀서 다시 보냄 (packAsk)
//  문제·질문·보기 글과 이름, 점수는 보내지 않음 (칠판에서 읽음)
// ============================================================
export type Game = "race" | "ox" | "tug" | "math" | "poll" | "signal" | "remote";
export const OX = { LOBBY: -100, ASK: -101, SHUT: -102, O: -103, X: -104 } as const;
export const TUG = { LOBBY: -200, PULL: -201 } as const;
/** 연산 대결 (3.20.0): 대기실 -300, 푸는 중·끝 = -(10000 + 푸는 시간(초)) */
export const MATH = { LOBBY: -300, BASE: -10000 } as const;
export const packLimit = (sec: number) => MATH.BASE - sec, limitOf = (seed: number) => MATH.BASE - seed;
/** 연산 대결: 맞힌 개수 ↔ run.x */
export const packHits = (k: number) => Math.min(40, k / 20), hitsOf = (x: number) => Math.round(x * 20);
/** 신호등 (3.21.0): -400 다 했어요, -401 이해도. 방을 막 열었을 때는 -499 */
export const SIGNAL = { BASE: -400, WAIT: -499 } as const;
export const packSignal = (kind: number) => SIGNAL.BASE - kind, signalOf = (seed: number): 0 | 1 => (seed === SIGNAL.BASE - 1 ? 1 : 0);
export const SIGNAL_WORDS = [["다 했어요", "하는 중이에요", "도와주세요"], ["이해했어요", "조금 헷갈려요", "잘 모르겠어요"]], SIGNAL_SHORT = [["다 했어요", "하는 중", "도와주세요"], ["이해했어요", "헷갈려요", "모르겠어요"]];
/** 칠판의 등과 학생 기기의 단추가 같은 색 */
export const SIGNAL_COLOR = ["#15803d", "#ffc52e", "#cf2e3a"], SIGNAL_INK = ["#fff", "#2f2107", "#fff"];
export interface SignalSign { kind: number; all: number; n: [number, number, number]; /** 도와 달라는(모르겠다는) 번호 */ help: number[] }
const POLL_BASE = -30000, REMOTE_BASE = -40000;
export const gameOf = (seed?: number): Game => (seed === undefined || seed >= 0 ? "race" : seed > TUG.LOBBY ? "ox" : seed > MATH.LOBBY ? "tug" : seed <= SIGNAL.BASE && seed >= SIGNAL.WAIT ? "signal" : seed > POLL_BASE ? "math" : seed > REMOTE_BASE ? "poll" : "remote");

/** 둘 중 하나를 s.b 에 (0 → 1, 1 → 1.1) */
export const packSide = (v: 0 | 1, away = false) => (v ? 1.1 : 1) + (away ? 0.02 : 0);
/** 시작할 때 끊겨 있던 학생 (줄다리기에서 인원을 셀 때 뺌, 3.19.0) */
export const awayOf = (b: number) => Math.round(b * 100) % 10 === 2;
export const sideOf = (b: number | undefined): 0 | 1 => ((b ?? 1) > 1.05 ? 1 : 0);
/** 개수를 s.b 에 (199 까지) */
export const packCount = (k: number) => 1 + Math.min(199, Math.max(0, k)) / 1000;
export const countOf = (b: number | undefined) => Math.round(((b ?? 1) - 1) * 1000);
/** 줄다리기: 당긴 힘 ↔ run.x */
export const packPull = (k: number) => Math.min(40, Math.round(k) / 50);
export const pullOf = (x: number) => Math.round(x * 50);

// ---------------------------------------------------------------- 꾸민 모습 (3.22.0)
/** wear 입은 모습(wear.ts), slots 자리마다 얻은 것이 있는지(비트), char 칠판에 정해 둔 캐릭터의 차례+1 (0 은 정한 적 없음) */
export interface Look { wear: number; slots: number; char: number }
export const packLook = (b: number, k: Look) => (Math.round(b * 1e4) * 1e6 + k.wear + k.slots * 4096 + k.char * 65536) / 1e10;
export function lookIn(b: number): Look { const k = Math.round(b * 1e10) % 1e6; return { wear: k % 4096, slots: (k >> 12) & 15, char: k >> 16 }; }
/** 꾸민 모습을 뺀 값 (달리기의 빠르기) */
export const baseOf = (b: number) => Math.floor(Math.round(b * 1e10) / 1e6) / 1e4;
/** 대기실의 학생 기기: 이 자리의 꾸미개를 다음 것으로 바꿔 달라. tick 은 잇달아 눌러도 글이 달라지게 */
export const packAsk = (id: string, slot: number, tick: number) => `${id}x${"abcd"[slot]}${String.fromCharCode(97 + (tick % 26))}`;
export function askOf(c: string) { const m = /^([a-z]{2,7})x([a-d])([a-z])$/.exec(c); return m ? { id: m[1], slot: m[2].charCodeAt(0) - 97, tick: m[3].charCodeAt(0) - 97 } : null; }
/** p.c 에서 캐릭터만 */
export const idOf = (c: string) => askOf(c)?.id ?? c;

// ---------------------------------------------------------------- 투표
/** 학생 기기에도 글이 나오는 보기 묶음. 0번은 직접 적은 보기 → 학생 기기에는 번호만, 글은 칠판에서 읽음 */
export const POLL_SETS: string[][] = [[], ["찬성", "반대"], ["찬성", "반대", "잘 모르겠어요"], ["잘 이해했어요", "조금 헷갈려요", "잘 모르겠어요"], ["아주 좋아요", "좋아요", "그냥 그래요", "힘들어요"], ["예", "아니요"]];
/** 보기 색과 그 위의 글자색. 색약이어도 옆 색과 구분되는 차례 (칠판의 막대와 학생 기기의 단추가 같은 색) */
export const POLL_COLOR = ["#1f74d4", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"], POLL_INK = ["#fff", "#2a1a12", "#10261f", "#2a1a12", "#2a1a12", "#fff"], POLL_MAX = POLL_COLOR.length;
export interface PollSign { stage: "wait" | "open" | "shut"; kind: number; multi: boolean; n: number }
const STAGE = ["wait", "open", "shut"] as const;
export const packPoll = (p: PollSign) => POLL_BASE - (STAGE.indexOf(p.stage) * 1000 + p.kind * 100 + (p.multi ? 10 : 0) + p.n);
export function pollOf(seed: number): PollSign { const v = POLL_BASE - seed; return { stage: STAGE[Math.floor(v / 1000)] ?? "wait", kind: Math.floor(v / 100) % 10, multi: Math.floor(v / 10) % 10 === 1, n: v % 10 }; }
/** 고른 보기들(비트) ↔ run.x (40 까지만 되는 칸이라 반으로) */
export const packPick = (mask: number) => mask / 2;
/** 보기 밖의 것이나, 하나만 고르는 투표에 여럿이 오면 0 (안 고름) */
export const pickOf = (x: number, p: Pick<PollSign, "multi" | "n">) => { const m = Math.round(x * 2); return m > 0 && m < 1 << p.n && (p.multi || !(m & (m - 1))) ? m : 0; };

// ---------------------------------------------------------------- 선생님 휴대폰 리모컨 (3.15.0, 3.16.0 에 할 수 있는 일을 늘림)
/** 휴대폰에서 누를 수 있는 일. 뒤의 수(arg)는 초·모둠 차례·번호 등. 번호는 바꾸지 말고 뒤에만 더함 (휴대폰 화면은 늘 최신이고 칠판은 예전 버전일 수 있음) */
export const CMD = {
  BELL: 1, TIMER: 2, RUN: 3, ADD: 4, OFF: 5, PICK: 6, PICKED: 7, TEAM: 8, KID: 9, UNDO: 10, STEP: 11, TALK: 12, MORE: 13, NEXT: 14, PREV: 15, NOISE: 16,
  SUB: 17, SEL: 18, GIVE: 19, GROUP: 20, OPEN: 21, SHUT: 22, MODE: 23, FOCUS: 24, RULE: 25, BELLS: 26, HUSH: 27, DECK: 28, TAP: 29, EXIT: 30, HAND: 31, HANDAT: 32, VIDEO: 33,
  /** 3.17.0: 사진·글을 받을 칸 열어 달라 · 다 올렸으니 가져가라 (arg = mail 의 id). PICK 의 arg 는 몇 명 */
  MAIL: 34, SHOW: 35,
  /** 3.18.0: 다음 GIVE 에서 줄 점수 (arg = 점수 + 1000). GIVE 의 점수 칸은 HUGE */
  POINT: 36,
  /** 3.21.0: 신호등 (1 다음 활동 2 QR 보이기) · 조용히 지키기 (시작·멈춤·계속·한 번 더 가운데 지금 할 것) */
  SIGNAL: 37, NAP: 38,
} as const;
/** 칠판이 아는 명령 (s.b 30). 없으면 3.15.0, 2 는 3.16.0, 3 은 3.17.0(여러 명 뽑기 · 사진과 글 받기), 4 는 3.18.0(원하는 만큼 점수), 5 는 3.20.0(연산 대결 · 쉬는 시간 화면) */
export const REMOTE_VER = 6;
/** 한 번에 주거나 뺄 수 있는 가장 큰 점수 */
export const POINT_MAX = 999;
/** 휴대폰이 올리는 것 (mail.k). 여럿을 한꺼번에 보낸 사진이면 나란히. 사진은 base64 를 PART 글자씩 나눠 16조각까지 */
export const MAIL = { PHOTO: 1, BOARD: 2, NOTICE: 3, PHOTOS: 4 } as const, PART = 60000, PARTS = 16, TEXT_MAX = 1000;
/** 한 번에 뽑을 수 있는 사람 수 */
export const PICK_MAX = 6;
/** 일이 안 된 까닭 (s.b 1). 1 은 됨, 0 은 그냥 안 됨 */
export const WHY = { NO_DECK: 2, BUSY: 3, CHANGED: 4, AGAIN: 5, RULES: 6, LOST: 7 } as const;
/** 큰 화면 도구 (s.b 36 에 차례+1). HTML 의 id 와 같음 */
export const SCENES = ["race", "ox", "tug", "cho", "poll", "talk", "council", "works", "math", "signal"] as const;
/** 휴대폰에서 열고 닫는 것 (OPEN·SHUT 의 arg, s.b 35 의 비트. 18째부터는 s.b 70). 뒤에만 더함 */
export const PANELS = ["talk", "council", "ox", "cho", "poll", "race", "tug", "score", "handin", "mood", "morning", "lunch", "calendar", "weather", "note", "works", "math", "recess", "nap", "signal"] as const;
export type Panel = (typeof PANELS)[number];
/** 자료 넘기기 (DECK 의 arg) */
export const DECK = ["next", "prev", "start", "black", "end", "up", "down", "mute", "media"] as const;
/** 큰 화면 도구에 나와 있는 단추 가운데 휴대폰에서도 누를 수 있는 것 (TAP 의 arg = 차례). 글은 오가지 않고 차례만. 뒤에만 더함 */
export const LABELS = ["시작", "QR 띄우기", "출발!", "다음 문제", "마감하기", "정답 보기", "결과 보기", "마치기", "힌트 보기", "한 글자 열기", "패자부활전", "계속하기", "한 번 더", "판서에 넣기", "더 받기", "다시 투표", "다음 질문", "결과를 가지고 회의로", "여기까지 순위 보기", "다음 조 준비", "이 조 다시", "순위 발표", "다시 달리기",
  "순서 뽑기", "번호 순서대로", "한꺼번에 열기", "발표 시작", "이어서 하기", "다시 뽑기", "하던 순서 이어서", "편 나누기", "시작!", "편 다시 나누기", "다음 판", "퀴즈 시작!", "투표 시작!", "대기실로", "준비 화면으로", "QR 다시 띄우기", "QR 다시 보기", "다시 연결", "다시 시작", "이긴 편 모두 1점", "맞힌 개수만큼 점수", "1등만 1점", "발표한 모둠 모두 1점", "발표한 학생 모두 1점", "골고루 섞기",
  "앞 사진", "다음 사진", "나란히 보기", "한 장씩 보기", "돌리기", "이 사진 지우기", "정말 지우기", "알림장에 넣기",
  "이긴 편 모두 점수 주기", "1등만 점수 주기", "발표한 모둠 모두 점수 주기", "발표한 학생 모두 점수 주기", "맞힌 문제마다 점수 주기",
  "모두 1점", "모두 점수 주기", "기록 깬 친구 1점", "기록 깬 친구 점수 주기", "칠판에 작게 띄우기"] as const;
/** 단추 글 → LABELS 의 차례 (없으면 -1). 숫자나 앞말이 바뀌는 것은 하나로 봄 */
export function labelOf(text: string): number {
  const t = text.replace(/\s+/g, " ").trim(), p = /^(.+) (\d+)점$/.exec(t), k = p ? (p[1] === "맞힌 문제마다" && p[2] === "1" ? "맞힌 개수만큼 점수" : p[2] === "1" ? t : `${p[1]} 점수 주기`) : /판서에 넣기$/.test(t) ? "판서에 넣기" : /^\d+조 준비$/.test(t) ? "다음 조 준비" : /^\d+조 다시$/.test(t) ? "이 조 다시" : t; return (LABELS as readonly string[]).indexOf(k);
}
export interface RemoteSign {
  /** 마지막으로 들어준 명령의 차례와, 그 일이 되었는지 (why: 안 된 까닭) */
  ack: number; ok: boolean; why?: number;
  timer: { on: boolean; end: number; left: number } | null; pick: number; teams: number; kids: number[]; noise: boolean;
  /** 발표: part 0=시작 전 1=발표 2=질문 · at/n 몇 번째 · 끝나는 시각 또는 멈춘 때 남은 초(넘으면 음수) */
  talk: { part: 0 | 1 | 2; on: boolean; end: number; left: number; at: number; n: number; ask: boolean } | null;
  council: { at: number; over: boolean } | null;
  /** 3.16.0 부터. 예전 칠판이면 null */
  more: RemoteMore | null;
}
export interface RemoteMore {
  /** REMOTE_VER */
  ver?: number;
  alarm: boolean; focus: boolean; notice: boolean; bells: boolean;
  /** 앱 안에서 틀어 둔 영상. 0 없음 1 멈춤 2 재생 */
  video: number;
  /** 학습 약속 0~3, 칠판에서 감춰 두었으면 -1 */
  rule: number;
  /** 지금 교시(1~), 20 점심, 21 쉬는 시간, 0 수업 없음 · 끝나는 때(0시부터 분) */
  period: number; until: number;
  /** 열려 있는 PANELS 의 차례 */
  open: number[];
  /** 큰 화면 도구: 몇 번째/모두, 고른 사람/모두, 누를 수 있는 단추, 나가기 0 없음 1 닫기 2 그만하기 */
  scene: { kind: number; at: number; of: number; n: number; all: number; acts: Array<{ label: number; main: boolean }>; out: number } | null;
  /** 넘길 자료 (deck.rs 의 state) */
  deck: number;
  /** 제출물 창이 열려 있을 때만: 몇 번째 목록(1부터)/모두, 낸 번호, 빼 둔 번호 */
  hand: { at: number; of: number; done: number[]; off: number[] } | null;
  /** 방금 뽑은 모둠 (1부터, 없으면 0) */
  team: number;
  /** 여러 명 뽑기: pick 말고 함께 뽑힌 번호 (다섯까지) */
  also?: number[];
  /** 3.21.0: 신호등이 켜져 있으면 인원수와 도와 달라는 번호 */
  signal?: SignalSign | null;
  /** 조용히 지키기: at 1 준비 2 자는 중 3 깸 4 멈춤 5 해냄 · min 남은 분(올림) */
  nap?: { at: number; min: number } | null;
}
/** 리모컨 방의 자리는 하나. 대기 중인 방의 신호 */
export const REMOTE_SEAT = "0", REMOTE_WAIT = REMOTE_BASE;
const LEFT = 50000, MASK = 17, put = (v: number) => 1 + Math.min(199999, Math.max(0, Math.round(v))) / 1e6, take = (b: number | undefined) => Math.round(((b ?? 1) - 1) * 1e6);
/** 번호 목록 ↔ 17명씩 비트로 (칸 from 부터 여섯 칸, 102번까지) */
const bits = (v: Record<number, number>, from: number, list: number[]) => list.forEach((n) => { const i = from + Math.floor((n - 1) / MASK); if (n > 0 && n <= MASK * 6) v[i] = (v[i] ?? 0) | (1 << ((n - 1) % MASK)); });
const unbits = (g: (i: number) => number, from: number) => { const out: number[] = []; for (let i = 0; i < 6; i++) { const m = g(from + i); for (let j = 0; j < MASK; j++) if (m & (1 << j)) out.push(i * MASK + j + 1); } return out; };
/** 시각은 seed·go 에, 나머지 작은 수는 b 의 두 자리 칸에. 이름·점수·글은 담지 않음. 시간이 가는 동안은 끝나는 시각만 담아 1초마다 보내지 않게 */
export function packRemote(r: RemoteSign): { seed: number; go: number; b: Record<string, number> } {
  const t = r.timer, k = r.talk, c = r.council, m = r.more, v: Record<number, number> = { 0: r.ack, 1: r.ok ? 1 : r.why ?? 0, 2: t ? (t.on ? 1 : 2) : 0, 3: t && !t.on ? t.left : 0, 4: r.pick, 5: r.teams, 6: Number(r.noise), 7: k ? k.part + 1 : 0, 8: k ? Number(k.on) + 2 * Number(k.ask) : 0, 9: k && !k.on ? k.left + LEFT : 0, 10: c ? c.at + 1 + (c.over ? 100 : 0) : 0, 11: k?.at ?? 0, 12: k?.n ?? 0 };
  bits(v, 20, r.kids);
  if (m) {
    const s = m.scene, h = m.hand; Object.assign(v, { 30: REMOTE_VER, 31: Number(m.alarm) + 2 * Number(m.focus) + 4 * Number(m.notice) + 8 * Number(m.bells) + 16 * m.video, 32: m.rule + 1, 33: m.period, 34: m.until, 35: m.open.reduce((a, i) => (i < MASK ? a | (1 << i) : a), 0), 70: m.open.reduce((a, i) => (i < MASK ? a : a | (1 << (i - MASK))), 0), 48: m.deck, 64: m.team });
    m.also?.slice(0, PICK_MAX - 1).forEach((n, i) => { v[65 + i] = n; });
    if (s) { Object.assign(v, { 36: s.kind + 1, 37: s.at, 38: s.of, 39: s.n, 40: s.all, 47: s.out }); s.acts.slice(0, 6).forEach((a, i) => { v[41 + i] = a.label * 2 + Number(a.main) + 1; }); }
    const l = m.signal, z = m.nap; if (l) { Object.assign(v, { 71: l.kind + 1, 72: l.all, 73: l.n[0], 74: l.n[1], 75: l.n[2] }); bits(v, 76, l.help); } if (z) { v[82] = z.at; v[83] = z.min; }
    if (h) { v[62] = h.of + 1; v[63] = h.at; bits(v, 50, h.done); bits(v, 56, h.off); }
  }
  return { seed: REMOTE_BASE - (k?.on ? Math.round(k.end) : 0), go: t?.on ? Math.round(t.end) : 0, b: Object.fromEntries(Object.entries(v).filter(([, x]) => x).map(([i, x]) => [i, put(x)])) };
}
export function remoteOf(s: { seed?: number; go?: number; b?: Record<string, number> }): RemoteSign {
  const g = (i: number) => take(s.b?.[i]), mode = g(2), part = g(7), c = g(10), k = (seed = REMOTE_BASE) => REMOTE_BASE - seed, f = g(31), kind = g(36);
  return {
    ack: g(0), ok: g(1) === 1, ...(g(1) > 1 ? { why: g(1) } : {}), timer: mode ? { on: mode === 1, end: s.go ?? 0, left: g(3) } : null, pick: g(4), teams: g(5), kids: unbits(g, 20), noise: g(6) === 1,
    talk: part ? { part: (part - 1) as 0 | 1 | 2, on: (g(8) & 1) === 1, end: k(s.seed), left: g(9) ? g(9) - LEFT : 0, at: g(11), n: g(12), ask: (g(8) & 2) === 2 } : null, council: c ? { at: (c % 100) - 1, over: c >= 100 } : null,
    more: g(30) < 2 ? null : {
      alarm: !!(f & 1), focus: !!(f & 2), notice: !!(f & 4), bells: !!(f & 8), video: (f >> 4) & 3, rule: g(32) - 1, period: g(33), until: g(34), open: PANELS.flatMap((_, i) => (g(i < MASK ? 35 : 70) & (1 << i % MASK) ? [i] : [])), deck: g(48), team: g(64), ver: g(30), also: [65, 66, 67, 68, 69].map(g).filter(Boolean),
      signal: g(71) ? { kind: g(71) - 1, all: g(72), n: [g(73), g(74), g(75)], help: unbits(g, 76) } : null, nap: g(82) ? { at: g(82), min: g(83) } : null,
      scene: kind ? { kind: kind - 1, at: g(37), of: g(38), n: g(39), all: g(40), out: g(47), acts: [41, 42, 43, 44, 45, 46].map(g).filter(Boolean).map((x) => ({ label: (x - 1) >> 1, main: (x - 1) % 2 === 1 })) } : null,
      hand: g(62) ? { of: g(62) - 1, at: g(63), done: unbits(g, 50), off: unbits(g, 56) } : null,
    },
  };
}
/** 여럿에게 한꺼번에: 고른 번호(모둠은 0부터)를 아홉씩 나눠 SEL 로 보내고 마지막에 GIVE. 첫 묶음이 앞서 고른 것을 비움. 89번까지 */
export const packSel = (list: number[]) => Array.from({ length: Math.floor(Math.max(0, ...list) / 9) + 1 }, (_, c) => c * 1000 + list.reduce((a, n) => (Math.floor(n / 9) === c ? a | (1 << n % 9) : a), 0));
export const selOf = (arg: number) => { const c = Math.floor(arg / 1000), m = arg % 1000; return { first: c === 0, list: [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((i) => m & (1 << i)).map((i) => c * 9 + i) }; };
/** who 0 모둠 1 학생 · v 점수(-5~5, 그보다 크면 HUGE 를 넣고 POINT 로 먼저 보냄) · n 고른 수 (칠판이 받은 수와 다르면 하지 않음) */
export const packGive = (who: 0 | 1, v: number, n: number) => who * 5000 + (v + 5) * 100 + (n % 100);
export const HUGE = 44, packPoint = (v: number) => v + 1000, pointOf = (arg: number) => { const v = arg - 1000; return v && Math.abs(v) <= POINT_MAX ? v : 0; };
export const giveOf = (arg: number) => ({ who: (arg >= 5000 ? 1 : 0) as 0 | 1, v: Math.floor((arg % 5000) / 100) - 5, n: arg % 100 });
/** 누른 단추 ↔ run.x. 누른 때(초)도 담아, 인터넷이 끊겼다 이어지며 뒤늦게 온 명령은 하지 않음 */
export const packCmd = (seq: number, cmd: number, arg: number, at: number) => ((Math.floor(at / 1000) % 10000) * 1e9 + (seq % 1000) * 1e6 + cmd * 1e4 + Math.min(9999, Math.max(0, Math.round(arg)))) / 1e12;
export function cmdOf(x: number, now: number) { const v = Math.round(x * 1e12), sec = Math.floor(v / 1e9), age = (Math.floor(now / 1000) - sec + 20000) % 10000; return { seq: Math.floor(v / 1e6) % 1000, cmd: Math.floor(v / 1e4) % 100, arg: v % 1e4, late: age > 8 && age < 9990 }; }
/** 연결할 때 휴대폰과 칠판에 똑같이 나오는 네 자리 숫자 ↔ 캐릭터 칸(영어 소문자만 되는 칸)의 글자 */
export const packPin = (pin: string) => pin.replace(/\d/g, (d) => "abcdefghij"[Number(d)]);
export const pinOf = (c: string | undefined) => (/^[a-j]{4}$/.test(c ?? "") ? c!.replace(/./g, (x) => String(x.charCodeAt(0) - 97)) : "");
