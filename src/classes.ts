// ============================================================
// 전담 모드 (3.15.0) — 여러 반을 가르치는 선생님. 명렬표·모둠·자리·점수·당번·제출물·판서를 반마다 따로 둠
//  - 반마다 따로 저장하는 일은 storage.ts. 여기서는 어느 반인지("sb.classes" 의 now)만 바꾸고 화면을 새로 읽음
//  - 시간표 칸에 반 이름(5-2, 5학년 2반)이 있으면 수업 3분 전부터 '곧 5-2 수업' 카드가 뜨고, 손을 쉬고 있으면 저절로 바뀜.
//    타이머·게임·열린 창이 있거나 무언가 하고 있으면 기다림. '그대로' 를 누르면 그 시간에는 다시 묻지 않음
//  - 함께 쓰는 것: 시간표, 종·알람, 디자인, 메모, 학사일정, 퀴즈 문제, 지난 기록(제목에 반 이름이 붙음)
//  - 창 #modal-classes, 위쪽 단추 #btn-class, 카드 #class-card
//  - 저장: "sb.classes" { on, now, next, auto, home 반 이름이 없는 과목은 첫 반으로, board:"each"|"all", skip:"그대로 둔 시간", list:[{ id 첫 반은 "", name, note 진도, at 적은 날 }] }
// ============================================================
import { askConfirm } from "./confirm";
import { iso, isSchoolDay } from "./duty";
import { esc, icons } from "./groups";
import { onTick } from "./host";
import { storage } from "./storage";

const W = window as any, $ = (id: string) => document.getElementById(id);
const KEY = "sb.classes", NAMES = "smartBoardStudentNames", HELLO = "sb.classHello", LEAD = 3, COUNT = 12, DAYS = ["월", "화", "수", "목", "금"], MAX = 30, SEATS = 35;
interface Cls { id: string; name: string; note: string; at: string }
interface Save { on: boolean; now: string; next: number; auto: boolean; home: boolean; board: "each" | "all"; skip: string; list: Cls[] }
interface Slot { name: string; start: string; end: string }

function load(): Save {
  let s: any = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const seen = new Set<string>(), list = (Array.isArray(s.list) ? s.list : []).map((x: any) => ({ id: String(x?.id ?? ""), name: String(x?.name ?? "").trim().slice(0, 12) || "우리 반", note: String(x?.note ?? "").slice(0, 80), at: String(x?.at ?? "") })).filter((x: Cls) => !seen.has(x.id) && !!seen.add(x.id));
  return { on: s.on === true && list.length > 0, now: String(s.now ?? ""), next: Math.max(Number(s.next) || 2, 2), auto: s.auto !== false, home: s.home === true, board: s.board === "all" ? "all" : "each", skip: String(s.skip ?? ""), list };
}
let st: Save, tab = "pick", open = "", bulk = false, brush = "", touched = 0, wait = COUNT, card: { cls: Cls; key: string; slot: Slot } | null = null, staged: string[] = [], grade = 5, from = 1, to = 6;
const save = () => storage.setItem(KEY, JSON.stringify(st));
/** 지금 화면의 반 (저장소가 시작할 때 정한 것) */
const cur = () => st.list.find((x) => x.id === storage.classId) ?? st.list[0];
const mins = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; }, nowMin = (d: Date) => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;

// ---------------------------------------------------------------- 반 이름 알아보기
const flat = (s: string) => s.toLowerCase().replace(/\s+/g, "");
/** '5학년 2반' · '5-2' · '5.2' → '5-2' */
const CODE = /(?<!\d)(\d)\s*(?:학년|[-–~_./])\s*(\d{1,2})(?!\d)/;
const code = (s: string) => { const m = s.match(CODE); return m ? `${m[1]}-${Number(m[2])}` : ""; };
/** 학년과 반만 적은 이름인지 ('5-1' · '5학년 1반'. '5-1 심화' 는 아님) */
const bare = (s: string) => !!code(s) && !s.replace(CODE, "").replace(/반|\s/g, "");
/** 시간표 칸에 적힌 반 */
export function classIn(cell: string, list = st.list): Cls | null {
  const c = flat(cell ?? ""), k = code(cell ?? ""); if (!c) return null;
  if (k) { const l = list.filter((x) => code(x.name) === k); return l.filter((x) => c.includes(flat(x.name))).sort((a, b) => b.name.length - a.name.length)[0] ?? l.find((x) => bare(x.name)) ?? l[0] ?? null; }
  return [...list].sort((a, b) => b.name.length - a.name.length).find((x) => { const n = flat(x.name), i = c.indexOf(n); return i >= 0 && !(/^\d/.test(n) && /\d/.test(c[i - 1] ?? "")) && !(/\d$/.test(n) && /\d/.test(c[i + n.length] ?? "")); }) ?? null;
}
const timetable = (): { slots: Slot[]; week: Record<string, string[]>; today: string[] } => W.getTimetable();
/** 그 반의 다음 수업 */
function nextLesson(c: Cls, now = new Date()): string {
  const t = timetable();
  for (let d = 0; d < 7; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d); if (!isSchoolDay(day)) continue; const cells = d ? t.week[day.getDay()] ?? [] : t.today;
    for (let i = 0; i < t.slots.length; i++) { const s = t.slots[i]; if (classIn(cells[i] ?? "")?.id !== c.id || (!d && mins(s.end) <= nowMin(now))) continue; return d ? `${d === 1 ? "내일" : `${DAYS[day.getDay() - 1]}요일`} ${s.name}` : mins(s.start) <= nowMin(now) ? `지금 ${s.name}` : `오늘 ${s.name}`; }
  }
  return "";
}
const namesOf = (id: string): string[] => { try { const a = JSON.parse(storage.peekItem(NAMES, id) || "[]"); return Array.from({ length: SEATS }, (_, i) => String(a?.[i] ?? "").trim()); } catch { return Array(SEATS).fill(""); } };
const sizeOf = (id: string) => { const n = namesOf(id).filter(Boolean).length; return n ? { n, named: true } : { n: Number(storage.peekItem("smartBoardMaxPicker", id)) || 25, named: false }; };
const when = (d: string) => { if (!d) return ""; const [, m, x] = d.split("-").map(Number); return d === iso(new Date()) ? "오늘" : `${m}/${x}`; };

// ---------------------------------------------------------------- 반 바꾸기
/** 반을 바꿈: 지금 반 내용을 파일에 다 쓴 뒤 화면을 새로 읽음 */
async function go(id: string, auto = false) {
  if (id === storage.classId) { shut(); return; } const was = st.now, back = storage.classId; (document.activeElement as HTMLElement)?.blur?.(); st.now = id;
  const slot = slotNow(); if (!auto && slot) st.skip = slot.key; // 손으로 고른 반을 그 시간에 다시 바꾸지 않게
  if (!(await flushed())) { st.now = was; save(); say("저장이 끝나지 않아 반을 바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요"); return; }
  reload({ back: auto ? back : null });
}
async function flushed() { save(); await storage.flushAll(); return !storage.hasUnsaved(); }
/** 화면만 새로 읽어도 이어져야 하는 것: 집중 모드, 항상 위, 알림장 */
function reload(more: object = {}) {
  try { sessionStorage.setItem(HELLO, JSON.stringify({ focus: document.body.classList.contains("sb-focus"), pin: document.body.classList.contains("sb-pinned"), notice: W.getBoardMode?.() === "notice", ...more })); } catch { /* 못 적어도 바뀜 */ }
  W.signal?.off?.(); // 앞 반의 신호등에 새 반 이름이 붙지 않게 방을 닫음 (3.21.1)
  document.body.classList.add("cl-leaving"); window.setTimeout(() => location.reload(), 60);
}
const shut = () => W.closeModal?.("modal-classes");

// ---------------------------------------------------------------- 카드: 바꾼 뒤 인사, 곧 시작할 수업
let cardTimer = 0;
function show(html: string, sec = 0) { const el = $("class-card"); if (!el) return; window.clearTimeout(cardTimer); el.innerHTML = html; el.hidden = false; icons(); if (sec) cardTimer = window.setTimeout(hide, sec * 1000); }
function hide() { const el = $("class-card"); if (el) { el.hidden = true; el.innerHTML = ""; } card = null; }
const say = (t: string) => show(`<p class="cl-say">${esc(t)}</p>`, 6);
const noteOf = (c: Cls) => (c.note ? `<span><i data-lucide="bookmark"></i><em>${when(c.at)}</em>${esc(c.note)}</span>` : "");
function hello(c: Cls, back: Cls | null) {
  const s = sizeOf(c.id); show(`<b class="cl-plate">${esc(c.name)}</b><p><strong>${back ? "수업 시간이 되어 바꿨어요" : "이 반으로 바꿨어요"}</strong>${noteOf(c) || `<span>${s.n}명${s.named ? "" : " · 이름 없이 번호로"}</span>`}</p>${back ? `<button type="button" data-card="back">${esc(back.name)}${josa(back.name)} 되돌리기</button>` : ""}`, back ? 14 : 7);
}
const josa = (s: string) => { const c = s.charCodeAt(s.length - 1), n = "0136780".includes(s.slice(-1)) ? !"178".includes(s.slice(-1)) : false; return c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 && (c - 0xac00) % 28 !== 8 ? "으로" : "로") : n ? "으로" : "로"; };

/** 지금이거나 3분 안에 시작할 칸 */
function slotNow(now = new Date()): { key: string; slot: Slot; cell: string } | null {
  if (!isSchoolDay(now)) return null; const t = timetable(), m = nowMin(now); let hit = -1;
  t.slots.forEach((s, i) => { const prev = i ? mins(t.slots[i - 1].end) : 0; if (m < mins(s.end) && m >= Math.max(mins(s.start) - LEAD, Math.min(prev, mins(s.start)))) hit = i; });
  return hit < 0 ? null : { key: `${iso(now)}#${hit}`, slot: t.slots[hit], cell: String(t.today[hit] ?? "").trim() };
}
/** 화면을 새로 읽으면 사라지는 것 (3.16.0): 돌아가거나 멈춰 둔 타이머, 틀어 둔 영상, 크게 보는 사진, 소음 신호등 */
const HOLDS = ["floating-youtube", "sb-image-viewer", "floating-noise-meter", "floating-nap", "floating-signal"], opened = (id: string) => { const e = $(id); return !!e && !e.classList.contains("hidden") && !e.hidden; };
const holding = () => !!W.getTimerState?.().running || (W.getTimerState?.().remaining ?? 0) > 0 || HOLDS.some(opened);
/** 무언가 하는 중: 위의 것, 열린 창·게임, 방금 누르거나 적음 (점수판·제출물·기분 출석을 펴 두었으면 1분) */
const busy = () => holding() || !!document.querySelector(".modal.active") || [...document.querySelectorAll<HTMLElement>(".rc-ui")].some((x) => !x.parentElement!.hidden) || W.talk?.peek?.()?.mini === true || Date.now() - touched < (["floating-score", "floating-handin", "floating-mood"].some(opened) ? 60000 : 5000);
export function tickClasses(now = new Date()) {
  if (!st?.on || !st.auto) { if (card) hide(); return; }
  const s = slotNow(now), want = s ? classIn(s.cell) ?? (st.home && s.cell && s.slot.name !== "점심" ? st.list[0] : null) : null;
  if (!s || !want || want.id === storage.classId || st.skip === s.key) { if (card) hide(); return; }
  if (!card || card.key !== s.key || card.cls.id !== want.id) { hide(); card = { cls: want, key: s.key, slot: s.slot }; wait = COUNT; const soon = mins(s.slot.start) > nowMin(now);
    show(`<b class="cl-plate">${esc(want.name)}</b><p><strong>${soon ? "곧" : "지금"} ${esc(s.slot.name)}, ${esc(want.name)} 수업이에요</strong>${noteOf(want) || `<span>명단과 점수를 이 반 것으로 바꿔요</span>`}</p><button type="button" class="is-main" data-card="go">지금 바꾸기<small></small></button><button type="button" data-card="stay">그대로</button>`); }
  if (busy()) wait = COUNT; else if (--wait <= 0) { void go(want.id, true); hide(); return; }
  const n = document.querySelector("#class-card small"), t = wait < COUNT ? String(wait) : ""; if (n && n.textContent !== t) n.textContent = t;
}

// ---------------------------------------------------------------- 명단 붙여넣기
const TITLE = /^(이름|성명|학생\s*이름|학생명)$/, HEAD = /^(이름|성명|학생\s*이름|학생명|번호|출석\s*번호|반|학반|학급|학년)$/, SEX = /^(남|여)(자|학생)?$/;
/** 한 줄에서 이름이 든 칸 (3.16.0: 성별·비고 칸이 뒤에 있어도 이름을 찾음. 예전엔 맨 뒤 칸을 이름으로 봤음) */
const nameAt = (cells: string[]) => cells.findIndex((x) => /[가-힣A-Za-z]{2,}/.test(x.replace(/\d+\s*(학년|반|번)|\s/g, "")) && !SEX.test(x) && !code(x));
/** 엑셀에서 복사한 '학년·반·번호·이름' 을 반별로 나눔. 학년과 반은 '5-2' 한 칸이어도, 두 칸이어도 됨 */
export function parseRosters(text: string): { map: Map<string, string[]>; bad: number } {
  const map = new Map<string, string[]>(); let bad = 0, head: string[] | null = null;
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const raw = line.split(/\t|,/).map((x) => x.trim()), cells = raw.filter(Boolean); if (!cells.length) continue; if (cells.some((x) => HEAD.test(x))) { head = raw; continue; }
    const col = head ? head.findIndex((x) => TITLE.test(x)) : -1, at = nameAt(cells), name = (col >= 0 ? raw[col] ?? "" : at >= 0 ? cells[at] : "").slice(0, 12); if (!name) { bad++; continue; }
    const rest = col >= 0 ? raw.filter((x, i) => i !== col && x && HEAD.test(head![i] ?? "")) : cells.filter((_, i) => i !== at), whole = rest.findIndex((x) => code(x)), nums = rest.filter((_, i) => i !== whole).map((x) => Number(x.match(/^\s*(\d{1,2})\s*(학년|반|번)?\s*$/)?.[1])).filter((x) => x > 0);
    let cls = whole >= 0 ? code(rest[whole]) : "", n = 0;
    const by = (re: RegExp) => Number((head ? raw[head.findIndex((x) => re.test(x))] : "")?.match(/^\s*(\d{1,2})/)?.[1] ?? 0), g = by(/^학년$/), k = by(/^(반|학반|학급)$/), no = by(/번호$/); // 제목 줄이 있으면 차례가 어떻든 그 칸에서
    if (cls) n = no || (nums[0] ?? 0); else if (g && k) { cls = `${g}-${k}`; n = no; } else if (nums.length >= 3) { cls = `${nums[0]}-${nums[1]}`; n = nums[2]; } else if (nums.length === 2) { cls = `${nums[0]}반`; n = nums[1]; } else { bad++; continue; }
    const list = map.get(cls) ?? map.set(cls, Array(SEATS).fill("")).get(cls)!; if (!n) n = list.findIndex((x) => !x) + 1; if (n < 1 || n > SEATS) { bad++; continue; } list[n - 1] = name;
  }
  return { map, bad };
}
const same = (name: string) => st.list.find((x) => flat(x.name) === flat(name)) ?? st.list.find((x) => bare(name) && bare(x.name) && code(x.name) === code(name)) ?? (/^\d+반$/.test(name) ? (() => { const n = name.replace("반", ""), l = st.list.filter((x) => code(x.name).endsWith("-" + n)); return l.length === 1 ? l[0] : undefined; })() : undefined);
function setNames(id: string, names: string[]) { if (id === storage.classId) W.setStudentNames(names); else storage.pokeItem(NAMES, id, JSON.stringify(Array.from({ length: SEATS }, (_, i) => names[i] ?? ""))); }
function add(name: string): Cls | null {
  const n = name.trim().slice(0, 12); if (!n || same(n) || st.list.length >= MAX) return null; const c: Cls = { id: `c${st.next++}`, name: n, note: "", at: "" }; st.list.push(c); return c;
}

// ---------------------------------------------------------------- 창
const sw = (act: string, on: boolean, t: string) => `<button type="button" class="score-sw" data-act="${act}" role="switch" aria-checked="${on}"><i aria-hidden="true"></i>${t}</button>`;
const make = () => `<div class="cl-make"><label><select id="cl-grade" aria-label="학년">${[1, 2, 3, 4, 5, 6].map((g) => `<option value="${g}"${g === grade ? " selected" : ""}>${g}</option>`).join("")}</select>학년</label><label><input id="cl-from" type="number" min="1" max="20" value="${from}" inputmode="numeric" aria-label="첫 반">반부터</label><label><input id="cl-to" type="number" min="1" max="20" value="${to}" inputmode="numeric" aria-label="마지막 반">반까지</label><button type="button" class="sb-w-btn" data-act="make"><i data-lucide="plus"></i>더하기</button><form data-form="one"><input id="cl-one" maxlength="12" placeholder="직접 적기 (예: 영어 심화반)" aria-label="반 이름 직접 적기" autocomplete="off"><button class="sb-w-btn">더하기</button></form></div>`;
/** 지금까지 쓴 자료가 있는지 (있으면 그것이 어느 반 것인지 물음) */
const hasData = () => namesOf("").some(Boolean) || ["smartBoardCurrentNotepad", "smartBoardCurrentNotice"].some((k) => /<img|<table/.test(storage.peekItem(k, "") ?? "") || !!(storage.peekItem(k, "") ?? "").replace(/<[^>]*>|&nbsp;|\s/g, "")) || ["sb.scores", "sb.groups", "sb.seats", "sb.handin", "sb.duty", "sb.goal", "sb.mood", "sb.birthday"].some((k) => { try { return filled(JSON.parse(storage.peekItem(k, "") || "null")); } catch { return false; } });
/** 목록에 무언가 들었거나, 이름표 있는 숫자·글이 있음 */
const filled = (v: unknown): boolean => (Array.isArray(v) ? v.length > 0 : !!v && typeof v === "object" ? Object.entries(v).some(([k, x]) => (typeof x === "object" ? filled(x) : k === "name" ? !!x : /^\d+$/.test(k) && !!x)) : false);
function renderSetup(m: HTMLElement) {
  if (st.list.length) { m.innerHTML = `<div class="cl-intro"><p>전에 만든 반이 있어요. 다시 켜면 그대로 이어집니다.</p><div class="cl-chips">${st.list.map((c) => `<span class="cl-plate">${esc(c.name)}</span>`).join("")}</div><button type="button" class="sb-w-btn sb-w-btn-primary cl-start" data-act="again"><i data-lucide="door-open"></i>전담 모드 다시 켜기</button></div>`; return; }
  const mine = hasData();
  m.innerHTML = `<div class="cl-intro"><p>여러 반을 가르치면 명렬표, 모둠, 자리, 점수, 제출물, 판서를 반마다 따로 둘 수 있어요. 시간표에 반 이름을 적어 두면 수업 시간에 맞춰 저절로 바뀝니다.</p></div>
    ${mine ? `<label class="gl-row" for="cl-mine"><span>지금까지 쓴 자료</span><input id="cl-mine" maxlength="12" value="우리 반" autocomplete="off"><small>이 이름의 반으로 남겨 둬요</small></label>` : ""}
    <div class="gl-row"><span>가르치는 반</span></div>${make()}
    <div class="cl-chips">${staged.map((n) => `<button type="button" class="cl-plate" data-unstage="${esc(n)}" aria-label="${esc(n)} 빼기">${esc(n)}<i data-lucide="x"></i></button>`).join("") || `<small>위에서 반을 더해 주세요</small>`}</div>
    <button type="button" class="sb-w-btn sb-w-btn-primary cl-start" data-act="start"${staged.length ? "" : " disabled"}><i data-lucide="door-open"></i>${staged.length ? `${staged.length + (mine ? 1 : 0)}개 반으로 시작` : "전담 모드 시작"}</button>`;
}
function renderPick(m: HTMLElement) {
  const c = cur(); m.innerHTML = `<div class="cl-tiles">${st.list.map((x) => { const s = sizeOf(x.id), n = nextLesson(x), on = x.id === c.id; return `<button type="button" class="cl-tile" data-go="${x.id}"${on ? ' aria-current="true"' : ""}><b class="cl-plate">${esc(x.name)}</b><span class="cl-sub">${on ? "<em>지금 이 반</em>" : ""}<span>${s.named ? `${s.n}명` : "명단 없음"}</span>${n ? `<span${n.startsWith("오늘") || n.startsWith("지금") ? ' class="is-today"' : ""}>${esc(n)}</span>` : ""}</span><span class="cl-note">${x.note ? `<small>${when(x.at)}</small>${esc(x.note)}` : "<i>진도를 적지 않았어요</i>"}</span></button>`; }).join("")}</div>
    <label class="cl-prog" for="cl-note"><span><b>${esc(c.name)}</b> 어디까지 했나요?</span><input id="cl-note" maxlength="80" value="${esc(c.note)}" placeholder="예: 2단원 3차시, 교과서 45쪽까지" autocomplete="off"></label>`;
}
function renderTime(m: HTMLElement) {
  const t = timetable(), pick = st.list.some((x) => x.id === brush) || brush === "x" ? brush : (brush = cur().id);
  m.innerHTML = `<p class="cl-help">반을 하나 고르고 그 반을 가르치는 칸을 누르세요. 과목 이름과 함께 적어도 알아봅니다 (예: 과학 5-2).</p><div class="cl-chips" role="group" aria-label="칠할 반">${st.list.map((x) => `<button type="button" class="cl-plate" data-brush="${x.id}" aria-pressed="${pick === x.id}">${esc(x.name)}</button>`).join("")}<button type="button" class="cl-plate is-erase" data-brush="x" aria-pressed="${pick === "x"}"><i data-lucide="eraser"></i>지우기</button></div>
    <table class="cl-week"><thead><tr><th></th>${DAYS.map((d) => `<th scope="col">${d}</th>`).join("")}</tr></thead><tbody>${t.slots.map((s, i) => (s.name === "점심" ? "" : `<tr><th scope="row">${esc(s.name)}</th>${DAYS.map((d, k) => { const v = String(t.week[k + 1]?.[i] ?? ""), c = classIn(v); return `<td><button type="button" data-cell="${k + 1}.${i}" class="${c ? "is-class" : ""}${c && c.id === pick ? " is-pick" : ""}" aria-label="${d}요일 ${esc(s.name)} ${esc(v || "비어 있음")}">${esc(v)}</button></td>`; }).join("")}</tr>`)).join("")}</tbody></table>
    <div class="cl-opts">${sw("auto", st.auto, "수업 시간에 맞춰 저절로 바꾸기")}${st.auto ? sw("home", st.home, `반 이름이 없는 과목 시간에는 ${esc(st.list[0].name)}${josa(st.list[0].name)}`) : ""}</div>`;
}
function renderList(m: HTMLElement) {
  m.innerHTML = `<ul class="cl-rows">${st.list.map((x) => { const s = sizeOf(x.id), on = open === "=" + x.id; return `<li><input data-name="${x.id}" maxlength="12" value="${esc(x.name)}" aria-label="반 이름"><button type="button" class="sb-w-btn" data-roster="${x.id}" aria-expanded="${on}"><i data-lucide="contact-round"></i>${s.named ? `명단 ${s.n}명` : "명단 넣기"}</button>${st.list.length > 1 ? `<button type="button" class="duty-del" data-del="${x.id}" aria-label="${esc(x.name)} 지우기" title="지우기"><i data-lucide="trash-2"></i></button>` : ""}${on ? `<div class="cl-roster"><textarea rows="8" data-names="${x.id}" placeholder="한 줄에 한 명씩, 번호 순서대로. 엑셀에서 이름 칸을 복사해 붙여넣어도 돼요" aria-label="${esc(x.name)} 명단">\n${esc(namesOf(x.id).join("\n").replace(/\n+$/, ""))}</textarea><label>이름 없이 번호만 쓸 때 <input type="number" min="1" max="35" data-size="${x.id}" value="${sizeOf(x.id).named ? "" : s.n}" placeholder="25" inputmode="numeric">명</label></div>` : ""}</li>`; }).join("")}</ul>
    <div class="gl-row"><span>반 더하기</span></div>${make()}
    <div class="cl-bulk"><button type="button" class="sb-w-btn" data-act="bulk" aria-expanded="${bulk}"><i data-lucide="clipboard-paste"></i>엑셀에서 여러 반 명단 한꺼번에</button>${bulk ? `<textarea id="cl-bulk" rows="6" placeholder="학년, 반, 번호, 이름 네 칸을 복사해 붙여넣으세요.&#10;5&#9;1&#9;1&#9;김하늘&#10;5&#9;1&#9;2&#9;이바다" aria-label="여러 반 명단"></textarea><div class="cl-bulk-foot"><p role="status">붙여넣으면 반별로 나눠 보여 줘요</p><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="put" disabled>넣기</button></div>` : ""}</div>
    <div class="cl-opts"><span class="cl-seg"><b>판서와 알림장</b><span class="sb-fs-seg" role="group" aria-label="판서와 알림장"><button type="button" data-board="each" aria-pressed="${st.board === "each"}">반마다 따로</button><button type="button" data-board="all" aria-pressed="${st.board === "all"}">모든 반이 함께</button></span></span><button type="button" class="sb-w-btn" data-act="off"><i data-lucide="power"></i>전담 모드 끄기</button></div>`;
}
function render(focus?: string) {
  const m = $("classes-main"), tabs = $("classes-tabs"); if (!m || !tabs) return; const y = m.scrollTop; tabs.hidden = !st.on; tabs.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === tab)));
  if (!st.on) renderSetup(m); else if (tab === "time") renderTime(m); else if (tab === "list") renderList(m); else renderPick(m); icons(); m.scrollTop = y; if (focus) m.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
}
function chip() { const b = $("btn-class"); if (!b) return; b.hidden = !st.on; document.body.classList.toggle("cl-on", st.on); if (!st.on) return; const c = cur(); b.querySelector("b")!.textContent = c.name; b.title = c.note ? `${c.name} · ${when(c.at)} ${c.note}` : "반 바꾸기"; }
function openClasses(which = "pick") { const m = $("modal-classes"); if (!m) return; tab = which; open = ""; bulk = false; if (!st.on && !st.list.length) staged = []; m.classList.remove("closing"); m.classList.add("active"); render(); const t = m.querySelector<HTMLElement>("#classes-main"); if (t) t.scrollTop = 0; }

async function act(d: DOMStringMap) {
  if (d.tab) { tab = d.tab; render(); return; }
  if (d.go !== undefined) { if (d.go === storage.classId) { shut(); return; } if (holding() && !(await askConfirm("반을 바꾸면 타이머, 영상처럼 켜 둔 것이 꺼져요.", { title: "그래도 바꿀까요?", ok: "바꾸기" }))) return; void go(d.go); return; }
  if (d.unstage) { staged = staged.filter((x) => x !== d.unstage); render(); return; }
  if (d.brush !== undefined) { brush = d.brush; render(`[data-brush="${brush}"]`); return; }
  if (d.cell) { const [day, i] = d.cell.split(".").map(Number), had = String(timetable().week[day]?.[i] ?? ""), b = st.list.find((x) => x.id === brush); W.setTimetableCell(day, i, brush === "x" || (b && classIn(had)?.id === b.id) ? "" : b?.name ?? had); render(`[data-cell="${d.cell}"]`); return; }
  if (d.roster !== undefined) { open = open === "=" + d.roster ? "" : "=" + d.roster; render(open ? `[data-names="${d.roster}"]` : `[data-roster="${d.roster}"]`); return; }
  if (d.board) { if (d.board === st.board) return; await setBoard(d.board as Save["board"]); return; }
  if (d.del !== undefined) { await remove(d.del); return; }
  if (d.act === "make") { const a = Math.min(from, to), z = Math.min(20, Math.max(from, to)); for (let i = Math.max(1, a); i <= z; i++) stage(`${grade}-${i}`); grown(); }
  else if (d.act === "start") await start();
  else if (d.act === "again") { st.on = true; st.now = storage.classId; save(); chip(); tab = "pick"; render(); }
  else if (d.act === "auto") { st.auto = !st.auto; save(); render('[data-act="auto"]'); } else if (d.act === "home") { st.home = !st.home; save(); render('[data-act="home"]'); }
  else if (d.act === "bulk") { bulk = !bulk; render(bulk ? "#cl-bulk" : '[data-act="bulk"]'); } else if (d.act === "put") putBulk(); else if (d.act === "off") await off();
}
function stage(name: string, tell = false) {
  const twin = st.on ? !!same(name) : staged.some((x) => flat(x) === flat(name)), full = st.on ? st.list.length >= MAX : staged.length >= MAX - 1;
  if (tell && (twin || full)) say(twin ? `${name}${iga(name)} 이미 있어요` : `반은 ${MAX}개까지 만들 수 있어요`); if (twin || full) return; if (st.on) add(name); else staged.push(name);
}
function grown() { if (st.on) save(); render(); }
async function start() {
  const mine = hasData(), first = mine ? ($("cl-mine") as HTMLInputElement | null)?.value.trim() || "우리 반" : staged.shift()!; st.list = [{ id: "", name: first.slice(0, 12), note: "", at: "" }]; for (const n of staged) add(n); staged = []; st.on = true; st.now = ""; save(); chip(); tab = "time"; render();
}
async function off() {
  const f = st.list[0]; if (!(await askConfirm(`${f.name} 자료로 돌아가요. 다른 반 자료는 지우지 않으니 다시 켜면 그대로 있어요.`, { title: "전담 모드를 끌까요?", ok: "끄기" }))) return;
  st.on = false; hide(); if (storage.classId === f.id) { save(); chip(); shut(); return; } if (await flushed()) reload(); else { st.on = true; save(); say("저장이 끝나지 않아 끄지 못했어요. 잠시 뒤 다시 눌러 주세요"); }
}
async function remove(id: string) {
  const c = st.list.find((x) => x.id === id); if (!c || st.list.length < 2) return; if (!(await askConfirm("이 반의 명단, 모둠, 점수, 제출물, 판서가 모두 지워져요. 되돌릴 수 없어요.", { title: `${c.name}${eul(c.name)} 지울까요?`, ok: "지우기", danger: true }))) return;
  st.list = st.list.filter((x) => x.id !== id); if (brush === id) brush = ""; if (storage.classId !== id) { storage.dropClass(id); save(); render(); return; }
  st.now = st.list[0].id; if (!(await flushed())) return; storage.dropClass(id); await storage.flushAll(); reload();
}
const iga = (s: string) => (eul(s) === "을" ? "이" : "가");
const eul = (s: string) => { const c = s.charCodeAt(s.length - 1); return c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? "을" : "를") : "013678".includes(s.slice(-1)) ? "을" : "를"; };
/** 함께 쓰는 판서는 따로 둔 자리에 있어서, 따로로 돌아와도 반마다의 판서가 그대로 있음. 처음 함께로 바꾸면 지금 판서에서 시작 */
async function setBoard(v: Save["board"]) {
  if (v === "all") for (const k of ["smartBoardCurrentNotepad", "smartBoardCurrentNotice"]) if (storage.peekItem(k, "all") === null) storage.pokeItem(k, "all", storage.getItem(k) ?? "");
  st.board = v; if (await flushed()) reload({ tab: "list" });
}
function putBulk() {
  const { map } = parseRosters(($("cl-bulk") as HTMLTextAreaElement).value); if (!map.size) return; let made = 0; for (const [name, names] of map) { let c = same(name); if (!c) { c = add(name) ?? undefined; if (!c) continue; made++; } setNames(c.id, names); }
  save(); bulk = false; render(); say(`${map.size}개 반 명단을 넣었어요${made ? ` (새로 만든 반 ${made}개)` : ""}`);
}
/** 적는 동안에는 다시 그리지 않음 */
function typed(t: HTMLInputElement | HTMLTextAreaElement) {
  const c = cur(), n = Number(t.value);
  if (t.id === "cl-note") { c.note = t.value.trim(); c.at = c.note ? iso(new Date()) : ""; save(); chip(); const e = document.querySelector(`.cl-tile[data-go="${c.id}"] .cl-note`); if (e) e.innerHTML = c.note ? `<small>오늘</small>${esc(c.note)}` : "<i>진도를 적지 않았어요</i>"; }
  else if (t.id === "cl-grade") grade = n; else if (t.id === "cl-from") from = n || 1; else if (t.id === "cl-to") to = n || 1;
  else if (t.dataset.names !== undefined) { setNames(t.dataset.names, t.value.split("\n").map((r) => { const c = r.split("\t").map((x) => x.trim()); return (c.length > 1 ? c[nameAt(c)] ?? c.filter(Boolean).pop() ?? "" : c[0]).slice(0, 12); })); const s = sizeOf(t.dataset.names), b = document.querySelector(`[data-roster="${t.dataset.names}"]`)?.lastChild; if (b) b.textContent = s.named ? `명단 ${s.n}명` : "명단 넣기"; }
  else if (t.dataset.size !== undefined) { if (n >= 1 && n <= SEATS) { if (t.dataset.size === storage.classId) W.setMaxPicker?.(n); else storage.pokeItem("smartBoardMaxPicker", t.dataset.size, String(n)); } }
  else if (t.id === "cl-bulk") { const { map, bad } = parseRosters(t.value), p = document.querySelector(".cl-bulk-foot p")!, b = document.querySelector<HTMLButtonElement>('[data-act="put"]')!; b.disabled = !map.size; p.textContent = map.size ? [...map].map(([k, v]) => `${same(k)?.name ?? k} ${v.filter(Boolean).length}명(${v.find(Boolean)}…)${same(k) ? (sizeOf(same(k)!.id).named ? " (바꿈)" : "") : " (새 반)"}`).join(", ") + (bad ? ` · 알아보지 못한 줄 ${bad}개` : "") : t.value.trim() ? "반과 이름을 찾지 못했어요. 학년, 반, 번호, 이름 칸이 함께 들어 있는지 봐 주세요" : "붙여넣으면 반별로 나눠 보여 줘요"; }
}
/** 이름을 바꾸면 시간표에 적힌 이름도 따라감 ('과학 5-2' 는 과목을 두고 반만). 다 적고 나서 한 번 (3.16.0: 예전엔 한 글자마다 바꿔서, 적는 도중 다른 반 이름과 같아지면 그 반 칸까지 바뀌었음) */
function rename(c: Cls, to: string) {
  const name = to.trim().slice(0, 12), other = name ? same(name) : null; if (!name || c.name === name) return; if (other && other.id !== c.id) { say(`${name}${iga(name)} 이미 있어요`); return; }
  const t = timetable(), was = c.name, cells: Array<[number, number, string]> = []; for (let d = 1; d <= 5; d++) (t.week[d] ?? []).forEach((v, i) => { if (classIn(v)?.id === c.id) cells.push([d, i, v]); });
  c.name = name; save(); chip(); for (const [d, i, v] of cells) { const put = flat(v) === flat(was) ? name : v.includes(was) ? v.replace(was, () => name) : bare(was) && CODE.test(v) ? v.replace(/(?<!\d)\d\s*(?:학년|[-–~_./])\s*\d{1,2}(?!\d)(\s*반)?/, () => name) : ""; if (put) W.setTimetableCell(d, i, put); }
}

export function initClasses() {
  st = load(); chip(); const m = $("modal-classes"), el = $("class-card"); if (!m || !el) return;
  m.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (b && !(b as HTMLButtonElement).disabled) void act(b.dataset); });
  m.addEventListener("input", (e) => typed(e.target as HTMLInputElement));
  m.addEventListener("change", (e) => { const t = e.target as HTMLInputElement, x = st.list.find((y) => y.id === t.dataset?.name); if (t.dataset?.name === undefined || !x) return; rename(x, t.value); t.value = x.name; });
  m.addEventListener("keydown", (e) => { const t = e.target as HTMLInputElement; if (e.key === "Enter" && !e.isComposing && t.dataset?.name !== undefined) t.blur(); });
  m.addEventListener("submit", (e) => { e.preventDefault(); const i = $("cl-one") as HTMLInputElement | null; if (i?.value.trim()) { stage(i.value.trim().slice(0, 12), true); grown(); $("cl-one")?.focus(); } });
  el.addEventListener("click", (e) => { const k = (e.target as HTMLElement).closest<HTMLElement>("[data-card]")?.dataset.card; if (k === "go" && card) { const c = card; hide(); void go(c.cls.id, true); } else if (k === "stay" && card) { st.skip = card.key; save(); hide(); } else if (k === "back") { const id = back; hide(); if (id !== null) void go(id); } });
  let back: string | null = null; for (const n of ["keydown", "pointerdown", "input"]) document.addEventListener(n, (e) => { if (!(e.target as HTMLElement).closest?.("#class-card")) touched = Date.now(); }, true);
  let h: any = null; try { h = JSON.parse(sessionStorage.getItem(HELLO) || "null"); sessionStorage.removeItem(HELLO); } catch { /* 처음 켬 */ }
  if (h) window.setTimeout(() => {
    if (h.focus) W.shell?.toggleFocus?.(true); if (h.pin) W.toggleAlwaysOnTop?.(); if (h.notice) W.shell?.setBoardMode?.("notice"); if (h.tab) openClasses(h.tab);
    if (st.on && !h.tab) { back = typeof h.back === "string" ? h.back : null; hello(cur(), st.list.find((x) => x.id === back) ?? null); }
  }, 60);
  document.addEventListener("sb:roster", () => { if (m.classList.contains("active") && tab === "pick") render(); }); onTick(() => tickClasses());
}
/** 기록 제목에 붙일 반 이름 */
const tag = () => (st?.on ? `${cur().name} ` : "");
declare global { interface Window { classes: { open: typeof openClasses; tag: typeof tag; tick: typeof tickClasses; touch: () => void; classIn: typeof classIn; parse: typeof parseRosters; peek: () => object } } }
window.classes = { open: openClasses, tag, tick: tickClasses, touch: () => { touched = Date.now(); }, classIn, parse: parseRosters, peek: () => ({ ...st, at: storage.classId, card: card?.cls.name ?? null, wait, busy: busy() }) };
