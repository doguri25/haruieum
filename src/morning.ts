// ============================================================
// 아침 활동 화면 (3.10.0) — 정한 시각이 되면 '책 읽기, 우유 마시기' 같은 할 일이 화면 가득 떴다가 1교시에 저절로 닫힘
//  - 켜 둔 때만, 수업일에만 (주말·휴업일·방학은 건너뜀). 손으로 닫으면 그날은 다시 뜨지 않음. 앱을 늦게 켜도 그 시간 안이면 뜸
//  - 해가 떠오르는 자리가 1교시까지 남은 시간
//  - 떠 있는 창·알람보다 아래에 있어서, 제출물 확인이나 타이머를 그 위에 띄울 수 있음. 오늘 걷는 제출물도 함께 보임
//  - 3.20.0: 생일인 학생이 있는 아침에는 축하 칸이 함께 보임. 아침 화면을 꺼 두었으면 축하 칸만 (birthday.ts 에서 끌 수 있음)
//  - 정하는 창: #modal-morning.  저장: "sb.morning" { on, from:"08:40", to:""(1교시) | "HH:MM", hi, each, mood 기분 출석 단추, list:{ d:[매일], 1..5:[월~금] }, skip:"닫은 날" }
// ============================================================
import { cakeHTML, openParty, partyKids } from "./birthday";
import { iso, isSchoolDay } from "./duty";
import { esc, icons } from "./groups";
import { openItems, toggleHandin } from "./handin";
import { hereToday, toggleMood } from "./mood";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id);
const KEY = "sb.morning", DAYS = ["월", "화", "수", "목", "금"], MAX = 6, QUICK = ["책 읽기", "우유 마시기", "숙제 내기", "가방 정리하기", "자리 정리하기", "알림장 확인하기", "아침 운동하기", "아침 글쓰기"];
/** 할 일에 든 말로 그림을 고름 */
const PICT: Array<[RegExp, string]> = [[/책|독서|읽/, "book-open"], [/우유|물|마시/, "milk"], [/숙제|과제|제출|내기/, "notebook-pen"], [/가방|옷|신발/, "backpack"], [/청소|자리|정리|책상/, "brush-cleaning"], [/알림장|확인|안내/, "clipboard-check"], [/운동|체조|달리/, "dumbbell"], [/글|쓰기|일기|시 /, "pencil-line"], [/인사|칭찬/, "hand"], [/노래|음악|리코더/, "music"], [/그림|그리/, "palette"], [/수학|계산|문제/, "calculator"], [/영어|단어/, "languages"], [/조용|명상|앉/, "leaf"], [/체온|손|씻/, "hand-heart"], [/모임|회의|이야기|발표/, "messages-square"]];
const pict = (t: string) => PICT.find(([r]) => r.test(t))?.[1] ?? "sun";
interface Morning { on: boolean; from: string; to: string; hi: string; each: boolean; mood: boolean; list: Record<string, string[]>; skip: string }
const isTime = (v: unknown): v is string => typeof v === "string" && /^\d{2}:\d{2}$/.test(v), mins = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; }, hhmm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const tidy = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, MAX) : []);
function load(): Morning {
  let s: Partial<Morning> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const l = (s.list ?? {}) as Record<string, unknown>; return { on: s.on === true, from: isTime(s.from) ? s.from : "08:40", to: isTime(s.to) ? s.to : "", hi: typeof s.hi === "string" ? s.hi : "좋은 아침이에요", each: s.each === true, mood: s.mood === true, list: Object.fromEntries(["d", "1", "2", "3", "4", "5"].map((k) => [k, k === "d" && !s.list ? ["책 읽기", "우유 마시기", "숙제 내기"] : tidy(l[k])])), skip: String(s.skip ?? "") };
}
let st: Morning, showing = false, byHand = false, tab = "d", began = 0, from: HTMLElement | null = null; const save = () => storage.setItem(KEY, JSON.stringify(st));

/** 1교시 시작 시각 (분). 과목을 적은 첫 칸, 없으면 첫 칸 */
function first(): { at: number; name: string } {
  const a = [...document.querySelectorAll<HTMLElement>("#timetable-container .timetable-slot")].map((e) => ({ at: isTime(e.dataset.start) ? mins(e.dataset.start) : NaN, name: e.querySelector(".slot-name")?.textContent?.trim() || "1교시", sub: e.querySelector<HTMLInputElement>(".slot-subject")?.value.trim() })).filter((x) => x.at >= 0 && x.name !== "점심");
  return a.find((x) => x.sub) ?? a[0] ?? { at: 540, name: "1교시" };
}
const ending = () => (st.to ? { at: mins(st.to), name: "수업" } : first());
const todo = (d = new Date()) => (st.each ? st.list[String(d.getDay())] ?? [] : st.list.d);
const clock = (d: Date) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

// ---------------------------------------------------------------- 화면
function draw(now = new Date()) {
  const el = $("morning"); if (!el || !showing) return; const end = ending(), t = clock(now), left = Math.ceil(end.at - t), start = Math.min(began, mins(st.from)), p = left > 0 ? Math.min(1, Math.max(0, (t - start) / Math.max(1, end.at - start))) : 1;
  const q = (s: string) => el.querySelector<HTMLElement>(s)!, put = (s: string, v: string) => { const e = q(s); if (e.textContent !== v) e.textContent = v; };
  el.style.setProperty("--p", p.toFixed(4)); const h24 = storage.getItem("smartBoardUse24HourClock") === "true", h = now.getHours(); put(".mo-time", `${h24 ? h : h % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`); put(".mo-date", now.toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" }));
  const cake = cakeHTML(now), cb = q(".mo-cake"); if (cb.dataset.html !== cake) { cb.dataset.html = cake; cb.innerHTML = cake; el.classList.toggle("has-cake", !!cake); icons(); }
  const l = q(".mo-left"), msg = left > 0 ? `<b>${left}</b>분 뒤 ${esc(end.name)}` : ""; if (l.innerHTML !== msg) l.innerHTML = msg;
  const here = st.mood ? hereToday() : null, items = openItems().slice(here ? -3 : -4), html = (here ? `<button type="button" data-hand="mood"><i data-lucide="smile-plus"></i><b>기분 출석</b><span>${here.all && !here.left.length ? "모두 왔어요" : `${here.all}명 중 ${here.here}명`}</span></button>` : "") + items.map((x) => `<button type="button" data-hand="${x.id}"><i data-lucide="inbox"></i><b>${esc(x.name)}</b><span>${x.done >= x.all && x.all ? "모두 냈어요" : `${x.all}명 중 ${x.done}명`}</span></button>`).join(""), box = q(".mo-hand"); if (box.dataset.html !== html) { const f = (document.activeElement as HTMLElement)?.dataset?.hand; box.dataset.html = html; box.innerHTML = html ? `<h3>${here ? "내 번호를 눌러요" : "번호를 누르고 내요"}</h3>${html}` : ""; icons(); if (f) box.querySelector<HTMLElement>(`[data-hand="${f}"]`)?.focus(); }
}
function show(hand: boolean) {
  const el = $("morning"); if (!el) return; showing = true; byHand = hand; began = clock(new Date()); const a = st.on || hand ? todo() : [], n = Math.max(1, a.length); el.classList.toggle("is-bare", !a.length);
  el.querySelector(".mo-hi")!.textContent = st.hi; el.querySelector(".mo-list")!.innerHTML = a.map((x) => `<li><span><i data-lucide="${pict(x)}"></i></span><b>${esc(x)}</b></li>`).join(""); el.style.setProperty("--n", String(n)); el.style.setProperty("--len", String(Math.max(6, ...a.map((x) => x.length))));
  from = document.activeElement as HTMLElement; if (from?.closest("#main-layout-container, .sb-board")) from.blur(); el.hidden = false; el.classList.remove("is-out"); draw(); icons();
}
/** 닫기. 손으로 닫으면 오늘은 다시 뜨지 않음 */
export function hideMorning(hand = true) {
  const el = $("morning"); if (!el || !showing) return; showing = false; if (hand && !byHand) { // 미리 본 것을 닫아도 오늘 아침에는 뜸
    st.skip = iso(new Date()); save(); }
  el.classList.add("is-out"); window.setTimeout(() => { if (!showing) { el.hidden = true; el.classList.remove("is-out"); } }, 400);
}
export function tickMorning(now = new Date()) {
  if (!st) return; const t = clock(now), end = ending().at, due = t >= mins(st.from) && t < end && ((st.on && todo(now).length > 0) || partyKids(now).length > 0) && isSchoolDay(now);
  if (showing) { if (byHand ? !due && began < end && t >= end : !due) hideMorning(false); else { if (due && byHand) byHand = false; draw(now); } } else if (due && st.skip !== iso(now)) show(false);
}

// ---------------------------------------------------------------- 정하는 창
/** 적는 동안에는 다시 그리지 않고 딸린 것만 고침 (적다가 바로 누른 단추가 사라지지 않게) */
function sync() {
  const m = $("morning-main")!, end = ending().at, warn = m.querySelector<HTMLElement>(".mo-warn"), l = st.list[st.each ? tab : "d"], late = mins(st.from) >= end; if (!warn) return;
  if (warn.hidden === late) { warn.hidden = !late; warn.textContent = late ? `끝나는 때(${hhmm(end)})보다 앞 시각으로 정해 주세요. 지금은 뜨지 않아요.` : ""; } m.querySelectorAll<HTMLButtonElement>("[data-put]").forEach((b) => (b.disabled = l.includes(b.dataset.put!) || l.length >= MAX));
}
function renderEditor() {
  const m = $("morning-main"); if (!m || !$("modal-morning")?.classList.contains("active")) return; const f = (document.activeElement as HTMLElement)?.dataset, key = st.each ? tab : "d", sw = (act: string, on: boolean, t: string) => `<button type="button" class="score-sw" data-act="${act}" role="switch" aria-checked="${on}"><i aria-hidden="true"></i>${t}</button>`;
  m.innerHTML = `<div class="gl-row mo-on">${sw("on", st.on, st.on ? "수업일 아침마다 보여요" : "아침마다 보이기")}</div>
    <div class="gl-row"><span>보이는 시간</span><span class="gl-in"><input type="time" id="morning-from" value="${st.from}" aria-label="시작 시각">부터</span><span class="sb-fs-seg" role="group" aria-label="끝나는 때"><button type="button" data-to="first" aria-pressed="${!st.to}">1교시까지</button><button type="button" data-to="time" aria-pressed="${!!st.to}">시각 정하기</button></span>${st.to ? `<span class="gl-in"><input type="time" id="morning-to" value="${st.to}" aria-label="끝나는 시각">까지</span>` : ""}</div>
    <p class="mo-warn" role="alert" hidden></p>
    <label class="gl-row" for="morning-hi"><span>인사말</span><input id="morning-hi" maxlength="24" value="${esc(st.hi)}" autocomplete="off"></label>
    <div class="gl-row"><span>기분 출석</span>${sw("mood", st.mood, "아침 화면에서 번호 누르고 기분 고르기")}</div>
    <div class="gl-row mo-head"><span>할 일</span>${sw("each", st.each, "요일마다 다르게")}${st.each ? `<span class="sb-fs-seg" role="group" aria-label="요일">${DAYS.map((d, i) => `<button type="button" data-day="${i + 1}" aria-pressed="${tab === String(i + 1)}">${d}</button>`).join("")}</span>` : ""}</div>
    <textarea id="morning-list" rows="4" placeholder="한 줄에 하나씩, 여섯 가지까지 적어요" aria-label="${st.each ? `${DAYS[Number(key) - 1]}요일 할 일` : "할 일"}, 한 줄에 하나씩">${esc(st.list[key].join("\n"))}</textarea>
    <div class="duty-add">${QUICK.map((q) => `<button type="button" class="cr-pick" data-put="${q}"><i data-lucide="plus"></i>${q}</button>`).join("")}</div>`;
  sync(); icons(); const k = f && ["act", "to", "day", "put"].find((n) => f[n] !== undefined); if (k) (m.querySelector<HTMLElement>(`[data-${k}="${f![k]}"]:not(:disabled)`) ?? $("morning-list"))?.focus();
}
export function openMorning() { const m = $("modal-morning"); if (!m) return; if (tab === "d") tab = String(Math.min(5, Math.max(1, new Date().getDay()))); m.classList.remove("closing"); m.classList.add("active"); renderEditor(); }
function changed(again = true) { save(); if (again) renderEditor(); if (showing) show(byHand); }

export function initMorning() {
  const el = $("morning"); if (!el) return; st = load();
  el.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return; if (b.dataset.hand === "mood") toggleMood(true); else if (b.dataset.hand) toggleHandin(true, b.dataset.hand); else if (b.dataset.act === "edit") openMorning(); else if (b.dataset.act === "party") openParty(partyKids().map((x) => x.n)); else hideMorning(); });
  document.addEventListener("sb:birthday", () => { if (showing) tickMorning(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && showing && !document.querySelector(".modal.active") && !(e.target as HTMLElement).closest?.(".sb-floating") && !e.defaultPrevented) { e.preventDefault(); hideMorning(); } });
  const m = $("modal-morning"); m?.addEventListener("click", (e) => {
    const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (!d) return; const key = st.each ? tab : "d";
    if (d.act === "on") { st.on = !st.on; if (st.on) st.skip = ""; } else if (d.act === "mood") st.mood = !st.mood; else if (d.act === "each") { st.each = !st.each; if (st.each) for (let i = 1; i <= 5; i++) if (!st.list[i].length) st.list[i] = [...st.list.d]; }
    else if (d.act === "now") { (window as any).closeModal?.("modal-morning"); save(); show(true); return; }
    else if (d.to) { if (d.to === "first") st.to = ""; else if (!st.to) st.to = hhmm(first().at); } else if (d.day) tab = d.day; else if (d.put) { if (st.list[key].length < MAX) st.list[key].push(d.put); } else return;
    changed();
  });
  m?.addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t.id === "morning-list") st.list[st.each ? tab : "d"] = tidy(t.value.split("\n")); else if (t.id === "morning-hi") st.hi = t.value.trim(); else if (t.id === "morning-from" && isTime(t.value)) st.from = t.value; else if (t.id === "morning-to" && isTime(t.value)) st.to = t.value; else return; changed(false); sync(); });
  window.setInterval(() => tickMorning(), 1000); window.setTimeout(() => tickMorning(), 1200);
}
declare global { interface Window { morning: { open: typeof openMorning; hide: typeof hideMorning; show: () => void; on: () => boolean } } }
window.morning = { open: openMorning, hide: hideMorning, show: () => show(true), on: () => showing };
