// ============================================================
// 쉬는 시간 화면 (3.20.0) — 수업이 끝나면 남은 시간과 다음 교시 과목·준비물이 화면 가득 떴다가, 다음 수업이 시작하면 저절로 닫힘
//  - 시간표(오늘 바꾼 과목 포함)로 앎. 수업일에만, 뒤에 수업이 남아 있을 때만. 점심시간은 고른 때만
//  - 수업이 조금 길어져 칠판을 쓰는 중이거나 방금 앱을 켰으면 손을 멈추고 QUIET 초가 지난 뒤에 뜸. 손으로 닫으면 그 쉬는 시간에는 다시 뜨지 않음
//  - 소리와 말은 내지 않음 (수업 종은 '교시 알람 상세 설정' 에서 정한 대로)
//  - 떠 있는 창·알람·게임보다 아래에 있음 (아침 활동 화면과 같은 자리)
//  - 정하는 창: #modal-recess.  저장: "sb.recess" { on, lunch, say, kit:{ 과목:["준비물"] }, skip:"닫은 쉬는 시간" }
// ============================================================
import { iso, isSchoolDay } from "./duty";
import { esc, icons } from "./groups";
import { storage } from "./storage";

const W = window as any, $ = (id: string) => document.getElementById(id);
const KEY = "sb.recess", QUIET = 15000, MAX = 6, SAY = "화장실에 다녀오고 물도 마셔요", SIT = "자리에 앉아 준비해요";
/** 처음에 들어 있는 준비물. 과목 이름에 이 말이 들어 있으면 씀 (예: '수학(5-1)') */
const KIT: Record<string, string[]> = { 국어: ["국어책", "필통"], 수학: ["수학책", "수학 익힘책", "자"], 사회: ["사회책", "필통"], 과학: ["과학책", "실험 관찰"], 영어: ["영어책", "필통"], 도덕: ["도덕책", "필통"], 실과: ["실과책", "필통"], 음악: ["음악책", "리코더"], 미술: ["미술책", "스케치북", "색연필"], 체육: ["운동화", "물통"], 점심: ["손 씻기"] };
/** 책 표지 색 (흰 글씨가 잘 보이는 색) */
const COVER: Array<[RegExp, string]> = [[/국어|한글/, "#c4404a"], [/수학/, "#2a63c4"], [/사회|역사/, "#a8590c"], [/과학|생물/, "#1c7a50"], [/영어/, "#6f49c2"], [/음악/, "#bb3a76"], [/미술/, "#c04f1b"], [/체육|스포츠|건강/, "#127486"], [/도덕|인성/, "#54701f"], [/실과|코딩|정보/, "#80512b"], [/점심/, "#2f7a3d"]];
/** 준비물에 든 말로 그림을 고름 */
const PICT: Array<[RegExp, string]> = [[/익힘|관찰|공책|활동/, "notebook-pen"], [/책/, "book-open"], [/^자$|삼각자|줄자|각도기|컴퍼스/, "ruler"], [/색연필|물감|붓|크레|사인펜/, "palette"], [/스케치북|도화지|색종이/, "image"], [/가위|풀/, "scissors"], [/리코더|단소|소고|악기/, "music"], [/운동화|줄넘기|체육복/, "footprints"], [/물/, "cup-soda"], [/씻/, "hand-heart"], [/태블릿|크롬북|노트북|컴퓨터/, "laptop"], [/안경|현미경|돋보기/, "search"], [/계산기/, "calculator"], [/필통|연필|지우개|볼펜/, "pencil-line"]];
const pict = (t: string) => PICT.find(([r]) => r.test(t))?.[1] ?? "backpack", cover = (t: string) => COVER.find(([r]) => r.test(t))?.[1] ?? "#4a5b76";

interface Recess { on: boolean; lunch: boolean; say: string; kit: Record<string, string[]>; skip: string }
interface Lesson { i: number; name: string; sub: string; at: number; end: number; lunch: boolean }
/** 다음 수업. from: 쉬는 시간이 시작한 때(분) */
interface Next extends Lesson { key: string; from: number; demo?: boolean }
const tidy = (v: unknown) => (Array.isArray(v) ? v : String(v ?? "").split(/[,，、\n]/)).map((x) => String(x).trim().slice(0, 14)).filter(Boolean).slice(0, MAX);
function load(): Recess {
  let s: Partial<Recess> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  return { on: s.on !== false, lunch: s.lunch === true, say: typeof s.say === "string" ? s.say.slice(0, 30) : SAY, kit: s.kit && typeof s.kit === "object" ? Object.fromEntries(Object.entries(s.kit).map(([k, v]) => [k, tidy(v)])) : {}, skip: String(s.skip ?? "") };
}
let st: Recess, cur: Next | null = null, byHand = false, touched = 0; const save = () => storage.setItem(KEY, JSON.stringify(st));

const mins = (s: string) => { const [h, m] = String(s).split(":").map(Number); return h * 60 + m; }, clock = (d: Date) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
/** 오늘 수업과 점심, 시간 차례로 */
function lessons(): Lesson[] {
  const t: { slots: Array<{ name: string; start: string; end: string }>; today: string[] } = W.getTimetable();
  return t.slots.map((s, i) => ({ i, name: s.name, sub: String(t.today[i] ?? "").trim(), at: mins(s.start), end: mins(s.end), lunch: s.name === "점심" })).filter((x) => (x.sub || x.lunch) && x.end > x.at).sort((a, b) => a.at - b.at);
}
const nextOf = (x: Lesson, start: number, now: Date): Next => ({ ...x, key: `${iso(now)}#${x.i}`, from: start });
/** 지금이 쉬는 시간이면 다음 수업, 아니면 null */
function breakNow(now = new Date()): Next | null {
  if (!isSchoolDay(now)) return null; const a = lessons(), t = clock(now), live = a.find((x) => t >= x.at && t < x.end);
  if (live) { const after = live.lunch && st.lunch ? a.find((x) => x.at >= live.end && !x.lunch) : undefined; return after ? nextOf(after, live.at, now) : null; }
  const was = [...a].reverse().find((x) => x.end <= t), to = a.find((x) => x.at > t); return was && to && a.some((x) => !x.lunch && x.at > t) ? nextOf(to, was.lunch && st.lunch ? was.at : was.end, now) : null;
}
/** 손으로 띄울 때: 다음 수업까지. 남은 수업이 없으면 보기로 */
function aim(now = new Date()): Next {
  const t = clock(now), b = breakNow(now); if (b) return b; const to = isSchoolDay(now) ? lessons().find((x) => x.at > t && !x.lunch) : undefined;
  return to ? nextOf(to, t, now) : { i: 2, name: "3교시", sub: "수학", at: t + 7, end: t + 47, lunch: false, key: "demo", from: t - 3, demo: true };
}
const kitOf = (sub: string): string[] => { if (st.kit[sub]) return st.kit[sub]; const all: Record<string, string[]> = { ...KIT, ...st.kit }, k = Object.keys(all).filter((x) => sub.includes(x)).sort((a, b) => b.length - a.length)[0]; return k ? all[k] : []; };
const titleOf = (x: Lesson) => (x.lunch ? "점심" : x.sub);

// ---------------------------------------------------------------- 화면
function draw(now = new Date()) {
  const el = $("recess"); if (!el || !cur) return; const t = clock(now), left = Math.max(0, cur.at - t), sec = Math.ceil(left * 60 - 0.01), soon = sec <= 60, put = (s: string, v: string) => { const e = el.querySelector(s)!; if (e.textContent !== v) e.textContent = v; };
  put(".rs-num", String(soon ? sec : Math.ceil(sec / 60))); put(".rs-unit", soon ? "초" : "분"); put(".rs-say", soon ? SIT : st.say); el.classList.toggle("is-soon", soon);
  el.querySelector<SVGElement>(".rs-wedge")!.style.strokeDasharray = `${(Math.min(1, left / Math.max(1, cur.at - cur.from)) * 100).toFixed(2)} 100`;
}
function show(next: Next, hand: boolean) {
  const el = $("recess"); if (!el) return; cur = next; byHand = hand; const sub = titleOf(next), kit = kitOf(sub), all = Math.max(1, Math.round(next.at - next.from)), marks = all <= 20 ? all : Math.round(all / 5), h24 = storage.getItem("smartBoardUse24HourClock") === "true", h = Math.floor(next.at / 60), at = `${h24 ? h : h % 12 || 12}:${String(Math.floor(next.at % 60)).padStart(2, "0")}`;
  el.querySelector(".rs-ticks")!.innerHTML = Array.from({ length: marks }, (_, i) => `<path d="M100 5v9" transform="rotate(${((i * 360) / marks).toFixed(2)} 100 100)"/>`).join("");
  el.querySelector(".rs-book")!.innerHTML = `<p>${esc(next.lunch ? "다음은" : next.name)}${next.demo ? " (보기)" : ""}</p><b>${esc(sub)}</b><p>${at} 시작</p>`;
  el.querySelector(".rs-kit")!.innerHTML = kit.map((x) => `<li><i data-lucide="${pict(x)}"></i><b>${esc(x)}</b></li>`).join(""); el.classList.toggle("is-bare", !kit.length);
  // 과목 글자 크기: 띄어쓰기가 있으면 두 줄까지
  const words = sub.split(/\s+/), long = Math.max(...words.map((x) => x.length)); el.style.setProperty("--len", String(Math.max(2, words.length > 1 ? Math.max(long, Math.ceil(sub.length / 2)) : long))); el.style.setProperty("--n", String(Math.max(3, kit.length))); el.style.setProperty("--kl", String(Math.max(4, ...kit.map((x) => x.length)))); el.style.setProperty("--cover", cover(sub));
  const f = document.activeElement as HTMLElement; if (f?.closest("#main-layout-container, .sb-board")) f.blur(); el.hidden = false; el.classList.remove("is-out"); draw(); icons();
}
/** 닫기. 손으로 닫으면 이 쉬는 시간에는 다시 뜨지 않음 */
export function hideRecess(hand = true) {
  const el = $("recess"); if (!el || !cur) return; cur = null; const b = hand ? breakNow() : null; if (b) { st.skip = b.key; save(); }
  el.classList.add("is-out"); window.setTimeout(() => { if (!cur) { el.hidden = true; el.classList.remove("is-out"); } }, 400);
}
export function tickRecess(now = new Date()) {
  if (!st) return; const b = breakNow(now);
  if (cur) {
    if (clock(now) >= cur.at || (!cur.demo && cur.key.slice(0, 10) !== iso(now)) || (!byHand && (!st.on || b?.key !== cur.key))) hideRecess(false); else draw(now);
  } else if (b && st.on && st.skip !== b.key && Date.now() - touched > QUIET && !W.morning?.on?.()) show(b, false);
}

// ---------------------------------------------------------------- 정하는 창
/** 이번 주 시간표에 있는 과목. 오늘 것을 먼저 */
function subjects(): Array<{ sub: string; when: string }> {
  const t: { slots: Array<{ name: string }>; week: Record<string, string[]>; today: string[] } = W.getTimetable(), out = new Map<string, string>(), put = (v: string, when: string) => { const s = String(v ?? "").trim(); if (s && s !== "점심") out.set(s, out.has(s) ? [out.get(s), when].filter(Boolean).join(", ") : when); };
  t.slots.forEach((s, i) => { if (s.name !== "점심") put(t.today[i], s.name); }); for (let d = 1; d <= 5; d++) (t.week[d] ?? []).forEach((v, i) => { if (t.slots[i]?.name !== "점심" && !out.has(String(v ?? "").trim())) put(v, ""); });
  return [...out].map(([sub, when]) => ({ sub, when }));
}
function renderEditor() {
  const m = $("recess-main"); if (!m || !$("modal-recess")?.classList.contains("active")) return; const f = (document.activeElement as HTMLElement)?.dataset?.act, list = subjects(), sw = (act: string, on: boolean, t: string) => `<button type="button" class="score-sw" data-act="${act}" role="switch" aria-checked="${on}"><i aria-hidden="true"></i>${t}</button>`;
  m.innerHTML = `<div class="gl-row mo-on">${sw("on", st.on, st.on ? "쉬는 시간마다 보여요" : "쉬는 시간마다 보이기")}${sw("lunch", st.lunch, "점심시간에도 보이기")}</div>
    <label class="gl-row" for="recess-say"><span>안내 글</span><input id="recess-say" maxlength="30" value="${esc(st.say)}" autocomplete="off"></label>
    <div class="gl-row mo-head"><span>준비물</span><small>쉼표로 나눠 여섯 가지까지. 한 번 적으면 그 과목마다 나와요</small></div>
    ${list.length ? `<ul class="rs-list">${list.map((x) => `<li><label for="rs-${esc(x.sub)}"><b style="--cover:${cover(x.sub)}">${esc(x.sub)}</b>${x.when ? `<small>오늘 ${esc(x.when)}</small>` : ""}</label><input id="rs-${esc(x.sub)}" data-sub="${esc(x.sub)}" value="${esc(kitOf(x.sub).join(", "))}" placeholder="예: 가위, 풀" autocomplete="off"></li>`).join("")}</ul>` : `<p class="sb-w-empty">시간표에 과목을 적으면 여기에 나와요.</p>`}`;
  icons(); if (f) m.querySelector<HTMLElement>(`[data-act="${f}"]`)?.focus();
}
export function openRecess() { const m = $("modal-recess"); if (!m) return; m.classList.remove("closing"); m.classList.add("active"); renderEditor(); }

export function initRecess() {
  const el = $("recess"), m = $("modal-recess"); if (!el || !m) return; st = load(); touched = Date.now(); // 켜자마자, 전담 모드에서 반을 바꾸자마자 덮지 않게
  el.addEventListener("click", (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.act; if (a === "edit") openRecess(); else if (a === "close") hideRecess(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && cur && !document.querySelector(".modal.active") && !(e.target as HTMLElement).closest?.(".sb-floating") && !e.defaultPrevented) { e.preventDefault(); hideRecess(); } });
  // 칠판을 쓰는 중인지. 종 알림을 닫는 것은 뺌
  for (const k of ["pointerdown", "keydown", "wheel"]) document.addEventListener(k, (e) => { if (!(e.target as HTMLElement)?.closest?.("#modal-alarm, #recess")) touched = Date.now(); }, { capture: true, passive: true });
  m.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.act; if (a === "on") { st.on = !st.on; if (st.on) st.skip = ""; } else if (a === "lunch") st.lunch = !st.lunch; else if (a === "now") { W.closeModal?.("modal-recess"); show(aim(), true); return; } else return;
    save(); renderEditor(); tickRecess();
  });
  m.addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t.id === "recess-say") st.say = t.value.trim(); else if (t.dataset.sub) st.kit[t.dataset.sub] = tidy(t.value); else return; save(); if (cur) show(cur, byHand); });
  window.setInterval(() => tickRecess(), 1000); window.setTimeout(() => tickRecess(), 1200);
}
declare global { interface Window { recess: { open: typeof openRecess; hide: typeof hideRecess; show: () => void; on: () => boolean; touch: () => void } } }
window.recess = { open: openRecess, hide: hideRecess, show: () => show(aim(), true), on: () => !!cur, touch: () => { touched = Date.now(); } };
