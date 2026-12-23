// ============================================================
// 게임 통신 (3.6.0) — 칠판(방 주인)과 학생 기기가 Firebase Realtime Database 의 방 하나로 이어짐. 칸마다 담는 뜻은 game-proto.ts
//  rooms/{방 번호} { host, at, nums:{번호:true}, s:{r 판, p wait|go|end, seed, go 출발 시각, b:{번호:빠르기}}, rank:{번호:등수},
//                    seat:{번호:uid}, p:{uid:{n,c}}, on:{uid:true}, run:{uid:{r,x,w,k,t}} }
//  - 이름은 보내지 않음 (번호와 캐릭터만. 이름은 칠판이 명렬표에서 찾아 칠판에만 보여 줌)
//  - 달리기 계산은 학생 기기에서 하고 1초에 4번 위치만 보냄 → 인터넷이 느려도 조종이 밀리지 않음
//  - 규칙: firebase/database.rules.json (시험: tests/rules.cjs)
// ============================================================
import { initializeApp } from "firebase/app";
import { browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth, inMemoryPersistence, signInAnonymously } from "firebase/auth";
import { child, connectDatabaseEmulator, type Database, type DatabaseReference, get, getDatabase, goOffline, goOnline, onDisconnect, onValue, ref, remove, serverTimestamp, set, update } from "firebase/database";
import { emulated, FIREBASE } from "./race-config";

export interface RoomState { r: number; p: "wait" | "go" | "end"; seed?: number; go?: number; b?: Record<string, number> }
export interface RunState { r: number; x: number; w: 0 | 1; k: 0 | 1 | 2; t: number }
export interface Room { host: string; at: number; nums: Record<string, true>; s: RoomState; rank?: Record<string, number>; seat?: Record<string, string>; p?: Record<string, { n: string; c: string }>; on?: Record<string, boolean>; run?: Record<string, RunState>; up?: string; mail?: Mail }
/** 휴대폰 리모컨이 올린 사진·글 (3.17.0). 규칙: up 에 적힌 휴대폰만 쓰고, 읽는 것은 칠판뿐 */
export interface Mail { id: number; k: number; n: number; at: number; d?: Record<string, string> | string[] }

let db: Database, uid = "", offset = 0, rooms = 0, resting = false, starting: Promise<string> | null = null;

export function connect(): Promise<string> {
  if (resting) { resting = false; goOnline(db); }
  // getAuth 는 쓰지 않는 팝업 로그인용 구글 스크립트까지 부르므로 initializeAuth
  return (starting ??= (async () => {
    const emu = emulated(), app = initializeApp(emu ? { apiKey: "demo", projectId: "demo-race", databaseURL: "http://127.0.0.1:9000?ns=demo-race-default-rtdb" } : FIREBASE), auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence] }); db = getDatabase(app);
    if (emu) { connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true }); connectDatabaseEmulator(db, "127.0.0.1", 9000); }
    await auth.authStateReady(); uid = (auth.currentUser ?? (await signInAnonymously(auth)).user).uid;
    onValue(ref(db, ".info/serverTimeOffset"), (s) => { offset = Number(s.val()) || 0; });
    return uid;
  })().catch((e) => { starting = null; throw e; }));
}
export const me = () => uid;
/** 서버 시각 (모든 기기가 같은 순간에 출발하도록) */
export const now = () => Date.now() + offset;
export const online = (cb: (on: boolean) => void) => onValue(ref(db, ".info/connected"), (s) => cb(s.val() === true));
/** 정해진 시간 안에 답이 없으면 실패로 (학교 인터넷이 막아 둔 경우 끝없이 기다리지 않게) */
export const within = <T>(p: Promise<T>, ms = 12000): Promise<T> => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

// 헷갈리는 0·O·1·I 는 빼고
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
const room = (code: string): DatabaseReference => ref(db, `rooms/${code}`);

// ---------------------------------------------------------------- 칠판
export async function openRoom(nums: number[], seed?: number, b?: Record<string, number>): Promise<string> {
  await within(connect());
  const code = Array.from(crypto.getRandomValues(new Uint32Array(6)), (v) => ABC[v % ABC.length]).join("");
  const made = set(room(code), { host: uid, at: serverTimestamp(), nums: Object.fromEntries(nums.map((n) => [n, true])), s: { r: 0, p: "wait", ...(seed === undefined ? {} : { seed }), ...(b ? { b } : {}) } });
  try { await within(made); } catch (e) { void remove(room(code)).catch(() => undefined); throw e; } return code; // 3.16.1: 만든 때는 서버가 적음 (전에는 교실 컴퓨터의 시계가 2초만 빨라도 켜고 나서 첫 방이 규칙에 막혔음). 3.16.0: 끊긴 채 만든 방이 이어진 뒤에 주인 없이 남지 않게
}
export function watchRoom(code: string, cb: (r: Room | null) => void) { rooms++; let on = true; const off = onValue(room(code), (s) => cb(s.val()), () => cb(null)); return () => { if (on) { on = false; rooms--; } off(); }; }
/** 쓰는 방이 하나도 없으면 인터넷 연결을 놓음 (무료 요금제는 한꺼번에 이어질 수 있는 기기 수가 정해져 있음). 다음 connect 때 다시 이음 */
export function rest() { if (db && !rooms && !resting) { resting = true; goOffline(db); } }
/** 칠판이 꺼지거나 인터넷이 끊기면 방의 단계가 저절로 'end' 로 (리모컨). 다시 이어질 때마다 새로 걸어야 함 */
export const endWhenGone = (code: string) => onDisconnect(child(room(code), "s/p")).set("end");
/** 이 PC 의 시각 → 서버 시각 */
export const toServer = (t: number) => t + offset;
export const setState = (code: string, s: RoomState, rank: Record<string, number> | null = null) => within(update(room(code), { s, rank }), 6000);
export function kick(code: string, n: string, who: string) { return update(room(code), { [`seat/${n}`]: null, [`p/${who}`]: null, [`on/${who}`]: null, [`run/${who}`]: null }); }
export const closeRoom = (code: string) => remove(room(code));
/** 이 휴대폰만 사진·글을 올릴 수 있게. 게시된 규칙에 이 칸이 없으면(3.16 까지의 규칙) "rules" */
export async function letUp(code: string, who: string): Promise<"ok" | "rules" | "no"> { try { await within(set(child(room(code), "up"), who), 6000); return "ok"; } catch (e) { return /PERMISSION_DENIED/i.test(`${(e as any)?.code} ${(e as any)?.message}`) ? "rules" : "no"; } }
export const dropMail = (code: string) => remove(child(room(code), "mail"));

// ---------------------------------------------------------------- 학생
export const roomExists = async (code: string) => (await within(get(child(room(code), "at")))).exists();
export const watch = <T>(code: string, path: string, cb: (v: T | null) => void, gone?: () => void) => onValue(child(room(code), path), (s) => cb(s.val()), gone);
export const myInfo = async (code: string) => (await within(get(child(room(code), `p/${uid}`)))).val() as { n: string; c: string } | null;
export const myRun = async (code: string) => (await within(get(child(room(code), `run/${uid}`)))).val() as RunState | null;
/** 번호 자리에 앉기. 이미 누가 앉았으면 실패(거절) */
export const sit = (code: string, n: string, c: string) => within(update(room(code), { [`seat/${n}`]: uid, [`p/${uid}`]: { n, c } }));
/** 자리 비우기 (달린 기록은 학생이 지울 수 없음 — 못 달린 기록을 지우고 다시 달리는 것을 막음) */
export const stand = (code: string, n: string) => within(update(room(code), { [`seat/${n}`]: null, [`p/${uid}`]: null, [`on/${uid}`]: null }));
export const setChar = (code: string, c: string) => set(child(room(code), `p/${uid}/c`), c);
export async function here(code: string) { const r = child(room(code), `on/${uid}`); await onDisconnect(r).set(false); await set(r, true); }
export const sendRun = (code: string, s: RunState) => set(child(room(code), `run/${uid}`), s);
/** 사진·글 올리기 (리모컨). 조각마다 서버가 받은 것을 세어 on(0~1) 에 알림. 15초 동안 한 조각도 못 가면 실패. 실패하거나 stop 이 그만두게 하면 올리던 것을 지움 */
export async function postMail(code: string, m: { id: number; k: number }, parts: string[], on: (v: number) => void, stop: AbortSignal): Promise<void> {
  const box = child(room(code), "mail");
  try {
    await within(onDisconnect(box).remove(), 10000); await within(set(box, { ...m, n: parts.length, at: serverTimestamp() }), 10000); let done = 0, last = Date.now();
    await new Promise<void>((ok, no) => {
      const t = setInterval(() => { if (stop.aborted) end(new Error("stop")); else if (Date.now() - last > 15000) end(new Error("timeout")); }, 200), end = (e?: unknown) => { clearInterval(t); if (e) no(e); else ok(); };
      parts.forEach((d, i) => { set(child(box, `d/${i}`), d).then(() => { last = Date.now(); on(++done / parts.length); if (done === parts.length) end(); }, end); });
    });
  } catch (e) { void remove(box).catch(() => undefined); throw e; }
}
