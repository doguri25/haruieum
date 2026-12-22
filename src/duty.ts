// ============================================================
// 당번 · 1인 1역 위젯과 D-day 위젯 (3.4.0)
//  - 당번: 일마다 몇 명씩, 매일·매주·매달 다음 번호로. 앱을 켠 '수업일'에만 넘어감 (주말·휴업일·방학은 건너뜀)
//    저장 "sb.duty" [{ id, name, count, every, pos:첫 사람 번호, last:마지막으로 넘긴 날·주·달 }]
//  - D-day: 저장 "sb.dday" [{ id, name, date:"YYYY-MM-DD" }]. 지난 것은 위젯에서만 숨김
//  - 정하는 창: #modal-duty · #modal-dday
// ============================================================
import { esc, icons, nameOf, roster } from "./groups";
import { storage } from "./storage";

const W = window as any;
const $ = (id: string) => document.getElementById(id);
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function read<T>(key: string): T[] { try { const v = JSON.parse(storage.getItem(key) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
const p2 = (n: number) => String(n).padStart(2, "0");
export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
/** 처음 저장할 때 위젯이 꺼져 있으면 켜 줌 */
export function showWidget(id: string) { const on: string[] = W.widgets?.get?.() ?? []; if (!on.includes(id)) W.widgets?.set?.([...on, id]); }

// ---------------------------------------------------------------- 당번
type Every = "day" | "week" | "month" | "none";
interface Duty { id: string; name: string; count: number; every: Every; pos: number; last: string }
const D_KEY = "sb.duty", EVERY: Record<Every, string> = { day: "매일", week: "매주", month: "매달", none: "그대로" };
const loadDuty = () => read<Duty>(D_KEY).filter((d) => d && typeof d.name === "string").map((d) => ({ ...d, count: Math.min(10, Math.max(1, Number(d.count) || 1)), every: d.every in EVERY ? d.every : "day" as Every }));
function saveDuty(list: Duty[]) { storage.setItem(D_KEY, JSON.stringify(list)); renderDuty(); renderDutyEditor(); }

function people(d: Duty, list = roster()) {
  if (!list.length) return [];
  let i = list.findIndex((s) => s.n >= d.pos); if (i < 0) i = 0;
  return Array.from({ length: Math.min(d.count, list.length) }, (_, k) => list[(i + k) % list.length]);
}
function step(d: Duty, dir: 1 | -1) {
  const list = roster(); if (!list.length) return;
  let i = list.findIndex((s) => s.n >= d.pos); if (i < 0) i = 0;
  d.pos = list[(((i + dir * d.count) % list.length) + list.length) % list.length].n;
}
function periodKey(every: Every, d: Date) {
  if (every === "month") return iso(d).slice(0, 7);
  if (every === "week") return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
  return iso(d);
}
export const isSchoolDay = (d: Date) => d.getDay() !== 0 && d.getDay() !== 6 && !W.schoolCalendar?.holidayOn?.(d);
/** 지금 정한 사람이 맡는 날(주·달). 쉬는 날에 정했으면 비워 둠 → 다음 수업일에 넘기지 않고 그 사람부터 시작 */
const startKey = (every: Every, now = new Date()) => (isSchoolDay(now) ? periodKey(every, now) : "");
/** 수업일이고 날(주·달)이 바뀌었으면 다음 사람으로. 며칠 꺼 두었어도 한 번만 */
export function tickDuty(now = new Date()) {
  if (!isSchoolDay(now)) return;
  const list = loadDuty(); let changed = false;
  for (const d of list) {
    if (d.every === "none") continue;
    const key = periodKey(d.every, now);
    if (d.last === key) continue;
    if (d.last && d.last.length === key.length && d.last < key) step(d, 1);
    d.last = key; changed = true;
  }
  if (changed) saveDuty(list);
}
/** 지금 이 학생이 맡은 당번·역할 (학생별 모아 보기에서 씀, 3.12.0) */
export const dutiesOf = (n: number) => { const kids = roster(); return loadDuty().filter((d) => people(d, kids).some((k) => k.n === n)).map((d) => d.name); };
export function renderDuty() {
  const body = $("sb-duty-body"); if (!body) return;
  const list = loadDuty(), kids = roster();
  if (!list.length) { body.innerHTML = `<p class="sb-w-empty">당번을 정하면 날마다 다음 학생으로 넘어가요.</p><button type="button" class="sb-w-cta" onclick="window.duty.open()">당번 정하기</button>`; return; }
  body.innerHTML = `<ul class="sb-duty">${list.slice(0, 7).map((d) => `<li data-id="${d.id}"><span>${esc(d.name)}</span><b>${people(d, kids).map((s) => esc(nameOf(s, s.n))).join(", ")}</b><button type="button" data-act="next" title="다음 사람으로" aria-label="${esc(d.name)} 다음 사람으로"><i data-lucide="chevron-right"></i></button></li>`).join("")}</ul>${list.length > 7 ? `<button type="button" class="sb-w-more" onclick="window.duty.open()">${list.length - 7}개 더 보기</button>` : ""}`;
  icons();
}
function renderDutyEditor() {
  const box = $("duty-list"); if (!box || !$("modal-duty")?.classList.contains("active")) return;
  const list = loadDuty(), kids = roster();
  box.innerHTML = list.length ? list.map((d) => `<li class="duty-row" data-id="${d.id}">
      <input class="duty-name" value="${esc(d.name)}" maxlength="20" aria-label="당번 이름">
      <span class="cr-step" role="group" aria-label="몇 명"><button type="button" data-act="count-" aria-label="사람 줄이기"><i data-lucide="minus"></i></button><b>${d.count}명</b><button type="button" data-act="count+" aria-label="사람 늘리기"><i data-lucide="plus"></i></button></span>
      <select class="duty-every" aria-label="바뀌는 때">${(Object.keys(EVERY) as Every[]).map((k) => `<option value="${k}"${k === d.every ? " selected" : ""}>${EVERY[k]}</option>`).join("")}</select>
      <span class="duty-who"><button type="button" data-act="prev" aria-label="이전 사람으로"><i data-lucide="chevron-left"></i></button><b>${people(d, kids).map((s) => esc(nameOf(s, s.n))).join(", ")}</b><button type="button" data-act="next" aria-label="다음 사람으로"><i data-lucide="chevron-right"></i></button></span>
      <button type="button" class="duty-del" data-act="del" aria-label="${esc(d.name)} 지우기"><i data-lucide="trash-2"></i></button></li>`).join("")
    : `<li class="cr-empty">아직 당번이 없어요. 아래에서 고르거나 직접 추가하세요.</li>`;
  icons();
}
function addDuty(items: Array<{ name: string; count: number; every: Every }>) {
  const list = loadDuty(), kids = roster();
  const busy = new Set(list.flatMap((d) => people(d, kids).map((s) => s.n)));
  for (const it of items) {
    if (kids.every((s) => busy.has(s.n))) busy.clear(); // 모두 하나씩 맡았으면 처음 학생부터 다시 (3.16.0: 예전엔 남는 일이 모두 첫 학생에게 갔음)
    const pos = kids.find((s) => !busy.has(s.n))?.n ?? kids[0]?.n ?? 1; // 아직 맡은 일이 없는 첫 학생부터
    const d: Duty = { id: uid(), ...it, pos, last: startKey(it.every) };
    people(d, kids).forEach((s) => busy.add(s.n)); list.push(d);
  }
  saveDuty(list); showWidget("duty");
}
function openDuty() { const m = $("modal-duty"); if (!m) return; m.classList.remove("closing"); m.classList.add("active"); renderDutyEditor(); }
function initDutyEvents() {
  const act = (e: Event) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    if (b.dataset.preset) { const [name, count, every] = b.dataset.preset.split("|"); addDuty([{ name, count: Number(count), every: every as Every }]); return; }
    const id = b.closest<HTMLElement>("[data-id]")?.dataset.id; if (!id || !b.dataset.act) return;
    let list = loadDuty(); const d = list.find((x) => x.id === id); if (!d) return;
    if (b.dataset.act === "next" || b.dataset.act === "prev") { step(d, b.dataset.act === "next" ? 1 : -1); d.last = startKey(d.every); }
    else if (b.dataset.act === "count+") d.count = Math.min(10, d.count + 1); else if (b.dataset.act === "count-") d.count = Math.max(1, d.count - 1);
    else if (b.dataset.act === "del") list = list.filter((x) => x !== d); else return;
    saveDuty(list);
  };
  $("sb-duty-body")?.addEventListener("click", act); $("modal-duty")?.addEventListener("click", act);
  $("modal-duty")?.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement, id = t.closest<HTMLElement>("[data-id]")?.dataset.id; if (!id) return;
    const list = loadDuty(), d = list.find((x) => x.id === id); if (!d) return;
    // 3.11.0: 이름만 고쳤으면 목록을 다시 그리지 않음 (예전엔 적다가 바로 누른 '빼기'·'지우기'가 듣지 않았음)
    if (t.classList.contains("duty-name")) { d.name = t.value.trim() || d.name; t.value = d.name; storage.setItem(D_KEY, JSON.stringify(list)); renderDuty(); return; }
    if (t.classList.contains("duty-every")) { d.every = t.value as Every; d.last = startKey(d.every); }
    saveDuty(list);
  });
  $("duty-roles-add")?.addEventListener("click", () => {
    const ta = $("duty-roles") as HTMLTextAreaElement, every = ($("duty-roles-every") as HTMLSelectElement).value as Every;
    const names = ta.value.split("\n").map((s) => s.trim().slice(0, 20)).filter(Boolean).slice(0, 40);
    if (names.length) { addDuty(names.map((name) => ({ name, count: 1, every }))); ta.value = ""; }
  });
}

// ---------------------------------------------------------------- D-day
interface Dday { id: string; name: string; date: string }
const Y_KEY = "sb.dday";
const loadDday = () => read<Dday>(Y_KEY).filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date)).sort((a, b) => a.date.localeCompare(b.date));
function saveDday(list: Dday[]) { storage.setItem(Y_KEY, JSON.stringify(list)); renderDday(); renderDdayEditor(); }
function daysTo(date: string) { const [y, m, d] = date.split("-").map(Number), n = new Date(); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); }
const dText = (n: number) => (n === 0 ? "D-DAY" : n > 0 ? `D-${n}` : "지남");
const when = (date: string) => { const [y, m, d] = date.split("-").map(Number); return `${m}월 ${d}일 (${"일월화수목금토"[new Date(y, m - 1, d).getDay()]})`; };
export function renderDday() {
  const body = $("sb-dday-body"); if (!body) return;
  const list = loadDday().filter((d) => daysTo(d.date) >= 0);
  if (!list.length) { body.innerHTML = `<p class="sb-w-empty">기다리는 날까지 며칠 남았는지 보여 줘요.</p><button type="button" class="sb-w-cta" onclick="window.dday.open()">날짜 정하기</button>`; return; }
  const [a, ...rest] = list;
  body.innerHTML = `<div class="sb-dday-main"><b class="sb-num">${dText(daysTo(a.date))}</b><span><strong>${esc(a.name)}</strong><small>${when(a.date)}</small></span></div>${rest.length ? `<ul class="sb-dday">${rest.slice(0, 4).map((d) => `<li><b class="sb-num">${dText(daysTo(d.date))}</b><span>${esc(d.name)}</span></li>`).join("")}</ul>` : ""}`;
}
function renderDdayEditor() {
  const box = $("dday-list"); if (!box || !$("modal-dday")?.classList.contains("active")) return;
  const list = loadDday();
  box.innerHTML = list.length ? list.map((d) => `<li class="dday-row${daysTo(d.date) < 0 ? " is-past" : ""}" data-id="${d.id}"><b class="sb-num">${dText(daysTo(d.date))}</b><span><strong>${esc(d.name)}</strong><small>${when(d.date)}</small></span><button type="button" class="duty-del" data-act="del" aria-label="${esc(d.name)} 지우기"><i data-lucide="trash-2"></i></button></li>`).join("") : `<li class="cr-empty">아직 정한 날이 없어요.</li>`;
  icons();
}
function addDday(name: string, date: string) { if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return; saveDday([...loadDday(), { id: uid(), name: name.slice(0, 30), date }]); showWidget("dday"); }
async function openDday() {
  const m = $("modal-dday"); if (!m) return;
  m.classList.remove("closing"); m.classList.add("active"); renderDdayEditor();
  ($("dday-date") as HTMLInputElement).min = iso(new Date());
  const pick = $("dday-pick"); if (!pick) return;
  pick.innerHTML = `<span class="cr-info">학사일정을 불러오는 중…</span>`;
  try {
    const ev = (await W.schoolCalendar?.upcomingEvents?.(100)) as Array<{ date: string; name: string }> | null;
    if (!ev) { pick.innerHTML = `<span class="cr-info">학교를 정하면(급식 창) 학사일정에서 고를 수 있어요.</span>`; return; }
    const seen = new Set<string>(), list = ev.filter((x) => !seen.has(x.name) && seen.add(x.name)).slice(0, 14); // 방학처럼 날마다 있는 일정은 첫날만
    pick.innerHTML = list.length ? list.map((x) => `<button type="button" class="cr-pick" data-name="${esc(x.name)}" data-date="${x.date.slice(0, 4)}-${x.date.slice(4, 6)}-${x.date.slice(6, 8)}">${esc(x.name)}<small>${Number(x.date.slice(4, 6))}/${Number(x.date.slice(6, 8))}</small></button>`).join("") : `<span class="cr-info">앞으로 석 달 안에 학사일정이 없어요.</span>`;
  } catch { pick.innerHTML = `<span class="cr-info">학사일정을 가져오지 못했어요. 아래에 직접 적어 주세요.</span>`; }
}
function initDdayEvents() {
  $("dday-form")?.addEventListener("submit", (e) => { e.preventDefault(); const n = $("dday-name") as HTMLInputElement, d = $("dday-date") as HTMLInputElement; if (!n.value.trim() || !d.value) { (n.value.trim() ? d : n).focus(); return; } addDday(n.value.trim(), d.value); n.value = ""; d.value = ""; n.focus(); });
  $("modal-dday")?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    if (b.dataset.date) { addDday(b.dataset.name!, b.dataset.date); b.remove(); }
    else if (b.dataset.act === "del") saveDday(loadDday().filter((x) => x.id !== b.closest<HTMLElement>("[data-id]")!.dataset.id));
  });
}

export function initDuty() {
  initDutyEvents(); initDdayEvents(); renderDuty(); renderDday();
  document.addEventListener("sb:roster", () => { renderDuty(); renderDutyEditor(); });
  // 휴업일인지 알아야 하므로 학사일정을 확인한 다음에. 켜 둔 채 날이 바뀔 때도 같음 (새 달 일정은 그때 받음)
  let day = "", busy = false;
  const newDay = async () => { day = iso(new Date()); busy = true; await Promise.race([Promise.resolve(W.schoolCalendar?.refreshToday?.()).catch(() => {}), new Promise((r) => setTimeout(r, 8000))]); busy = false; tickDuty(); };
  void newDay();
  window.setInterval(() => { if (iso(new Date()) !== day) { void newDay(); renderDuty(); renderDday(); } else if (!busy) tickDuty(); }, 60_000);
}
declare global { interface Window { duty: { open: typeof openDuty }; dday: { open: typeof openDday } } }
window.duty = { open: openDuty }; window.dday = { open: openDday };
