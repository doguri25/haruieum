// ============================================================
// 캐릭터 키우기 (3.22.0) — 개인 점수를 받을 때마다 모아 두었다가, 정한 점수마다 꾸미개(wear.ts)를 하나씩 얻음. 화면은 grow-ui.ts
//  - 모은 점수는 지금 점수와 따로: 받은 점수만 더함. 점수를 빼거나 초기화해도 줄지 않고, 준 점수를 되돌리거나 기록에서 지우면 그만큼만 도로 뺌 (score.ts 의 "sb:score")
//  - 처음 켠 때는 남아 있는 점수 기록에서 받은 만큼으로 시작하고, 가장 많이 모은 학생이 서너 개쯤 되게 '몇 점마다' 를 정함 (한꺼번에 다 얻어 버리지 않게)
//  - 입은 것: 정한 적이 없으면 자리마다 가장 나중에 얻은 것. 새로 얻으면 바로 입음
//  - 저장(반마다): "sb.grow" { x:{번호:모은 점수}, w:{번호:입은 모습}, per 몇 점마다, tell 얻으면 화면에 알리기 }. 바뀌면 document 에 "sb:grow"
// ============================================================
import type { ScoreChange } from "./score";
import { type Entry, loadLog, points } from "./score-log";
import { storage } from "./storage";
import { type Outfit, packWear, type Slot, type Wear, wearIn, WEARS } from "./wear";

const KEY = "sb.grow";
interface State { x: Record<string, number>; w: Record<string, number>; per: number; tell: boolean }
/** k: 한꺼번에 얻은 개수 (보여 주는 것은 마지막 것) */
export interface Gain { n: number; wear: Wear; k: number }
let st: State = { x: {}, w: {}, per: 10, tell: true };

/** 개인 점수로 들어간 번호들 (모둠에 주면서 모둠원에게도 준 것까지) */
const whoGot = (e: Entry): Array<string | number> => (e.k === "p" ? e.ids : e.k === "g" ? e.m ?? [] : []);
const nums = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as object).filter(([, v]) => Number.isFinite(v) && v >= 0)) as Record<string, number>;
function load(): State {
  let s: Partial<State> | null = null; try { s = JSON.parse(storage.getItem(KEY) || "null"); } catch { /* 처음부터 */ }
  if (s && typeof s === "object") return { x: nums(s.x), w: nums(s.w), per: points(s.per ?? 10), tell: s.tell !== false };
  // 처음: 이미 받은 점수부터
  const x: Record<string, number> = {}; for (const e of loadLog()) if (e.v > 0) for (const n of whoGot(e)) x[n] = (x[n] ?? 0) + e.v;
  let now: Record<string, number> = {}; try { now = nums(JSON.parse(storage.getItem("sb.scores") || "{}")?.p); } catch { /* 없음 */ } for (const [n, v] of Object.entries(now)) x[n] = Math.max(x[n] ?? 0, v);
  const top = Math.max(0, ...Object.values(x)), per = [10, 20, 30, 50, 100, 150, 200, 300, 500].find((p) => top / p < 5) ?? 999;
  return { x, w: {}, per, tell: true };
}
const save = () => storage.setItem(KEY, JSON.stringify(st));
const changed = (got: Gain[] = []) => document.dispatchEvent(new CustomEvent("sb:grow", { detail: got }));

// ---------------------------------------------------------------- 얻은 것
export const per = () => st.per;
export const tells = () => st.tell;
export const gathered = (n: number) => st.x[n] ?? 0;
/** 얻은 개수 (모두 12개까지) */
export const countOwned = (n: number) => Math.min(WEARS.length, Math.floor(gathered(n) / st.per));
export const owned = (n: number) => WEARS.slice(0, countOwned(n));
/** 다음 것까지 남은 점수. 다 모았으면 0 */
export const toNext = (n: number) => (countOwned(n) >= WEARS.length ? 0 : st.per - (gathered(n) % st.per));

// ---------------------------------------------------------------- 입은 것
/** 지금 입은 모습 (wear.ts 의 수). 얻지 않은 것은 빠짐 */
export function wearOf(n: number): number {
  const mine = owned(n), o: Outfit = [0, 0, 0, 0]; if (!mine.length) return 0; const own = st.w[n];
  if (own === undefined) mine.forEach((w) => { o[w.slot] = w.no; }); else wearIn(own).forEach((no, s) => { if (mine.some((w) => w.slot === s && w.no === no)) o[s] = no; });
  return packWear(o);
}
/** 자리마다 얻은 것이 있는지 (비트). 학생 기기에 바꿔 입기 단추를 보일 때 */
export const slotsOf = (n: number) => owned(n).reduce((a, w) => a | (1 << w.slot), 0);
export function putOn(n: number, slot: Slot, no: number) { const o = wearIn(wearOf(n)); o[slot] = no; st.w[n] = packWear(o); save(); changed(); }
/** 그 자리의 다음 것으로 (마지막 다음은 벗음) */
export function nextWear(n: number, slot: Slot) { const a = [0, ...owned(n).filter((w) => w.slot === slot).map((w) => w.no)]; if (a.length > 1) putOn(n, slot, a[(a.indexOf(wearIn(wearOf(n))[slot]) + 1) % a.length]); }

// ---------------------------------------------------------------- 고치기
export function setPer(v: number) { st.per = points(v); save(); changed(); }
export function setTell(on: boolean) { st.tell = on; save(); }
export function startOver() { st.x = {}; st.w = {}; save(); changed(); }

export function initGrow() {
  st = load(); if (Object.keys(st.x).length && storage.getItem(KEY) === null) save();
  document.addEventListener("sb:score", (ev) => {
    const was = new Map<number, number>(), before = (n: number) => { if (!was.has(n)) was.set(n, countOwned(n)); };
    for (const { sign, e } of (ev as CustomEvent<ScoreChange[]>).detail) if (e.v > 0) for (const k of whoGot(e)) { const n = Number(k); before(n); st.x[n] = Math.max(0, gathered(n) + sign * e.v); if (!st.x[n]) delete st.x[n]; }
    if (!was.size) return; const got: Gain[] = [];
    for (const [n, k] of was) { const mine = owned(n); if (mine.length <= k) continue; got.push({ n, wear: mine[mine.length - 1], k: mine.length - k }); if (st.w[n] !== undefined) { const o = wearIn(st.w[n]); mine.slice(k).forEach((w) => { o[w.slot] = w.no; }); st.w[n] = packWear(o); } }
    save(); changed(got.sort((a, b) => a.n - b.n));
  });
}
