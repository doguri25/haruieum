// ============================================================
// 점수판 (3.4.0, 사유·기록 3.9.0) — 떠 있는 창 #floating-score. '모둠' 과 '개인' 두 칸
//  - 모둠 이름·모둠원은 모둠 짜기(sb.groups)에서, 학생은 명렬표에서. 모둠을 짜지 않았으면 모둠 수만 정해서 씀
//  - 카드를 누르면 더하고 − 를 누르면 뺌. '사유 고르기'(ask)를 켜 두면 사유 창이 뜨고, 끄면 누르는 대로 step 점
//  - 점수는 1~999점 가운데 마음대로 (3.18.0): 사유마다 정해 둘 수 있고, 사유 창 위쪽에서 고르거나 적으면 이번에만 그 점수로. 사유 없이 줄 때는 step 점
//  - '여럿 고르기' 로 고른 카드에 한꺼번에. 모둠에 줄 때 모둠원 개인 점수도 함께(both) 줄 수 있음
//  - 준 점수는 모두 기록(score-log.ts). 되돌리기는 점수와 기록을 함께 되돌림 (앱을 켜 둔 동안 50번까지, 초기화도 되돌림)
//  - 저장: "sb.scores" { g:{모둠 순서:점수}, p:{번호:점수}, step, tab, sort, gn, ask, both, gift 놀이가 끝나고 줄 점수 }
// ============================================================
import { copyText } from "./copy";
import { POINT_MAX } from "./game-proto";
import { esc, icons, loadGroups, nameOf, roster } from "./groups";
import { baseWhys, type Entry, ICONS, loadLog, loadWhys, logHtml, logTable, type LogView, MAX_WHY, points, saveLog, saveWhys, type SideKey, signed, type Span, type Tab, trimmed, type Whys } from "./score-log";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id);
const KEY = "sb.scores", STEPS = [1, 5, 10], CHIPS = [1, 2, 3, 5, 10];
interface State { g: Record<string, number>; p: Record<string, number>; step: number; tab: Tab; sort: "no" | "score"; gn: number; ask: boolean; both: boolean; gift: number }
/** 점수가 바뀌면 document 에 "sb:score" 로 알림 (제출물·우리 반 목표에서 씀). 초기화와 기록 지우기는 준 점수를 무른 것이 아니라 알리지 않음 */
export interface ScoreChange { sign: 1 | -1; e: Entry }
interface Row { id: string; name: string; v: number; sub: string; own: number; m: number[] }

function load(): State {
  let s: Partial<State> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const num = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as object).filter(([, v]) => Number.isFinite(v))) as Record<string, number>;
  return { g: num(s.g), p: num(s.p), step: points(s.step), tab: s.tab === "p" ? "p" : "g", sort: s.sort === "score" ? "score" : "no", gn: Math.min(12, Math.max(2, Number(s.gn) || 6)), ask: s.ask !== false, both: s.both === true, gift: points(s.gift) };
}
let st: State, log: Entry[] = [], whys: Whys; /** ev: 그 일로 더하거나(1) 뺀(-1) 기록. 되돌릴 때 거꾸로 알림 */
const past: Array<{ g: State["g"]; p: State["p"]; log: Entry[]; ev: ScoreChange[] }> = [];
/** 여럿 고르는 중이면 고른 것들 */
let picked: Set<string> | null = null, view: "grid" | "log" = "grid", look: LogView = { who: "", span: "week", pages: 1, sure: "" };
let sheet: { ids: string[]; side: SideKey; edit: boolean; icon: number; sure: boolean; /** 이번에만 줄 점수. 0 이면 사유마다 정해 둔 점수 */ amt: number } | null = null;
let bumped = new Set<string>(), flash = "", flashUp = true;

const save = () => storage.setItem(KEY, JSON.stringify(st));
const remember = () => { past.push({ g: { ...st.g }, p: { ...st.p }, log, ev: [] }); if (past.length > 50) past.shift(); };
const tell = (ev: ScoreChange[]) => { document.dispatchEvent(new CustomEvent("sb:score", { detail: ev })); };
const told = (ev: ScoreChange[]) => { past[past.length - 1].ev = ev; tell(ev); };
const setLog = (l: Entry[]) => { log = trimmed(l); saveLog(log); };
const bump = (o: Record<string, number>, id: string | number, v: number) => { o[id] = (o[id] ?? 0) + v; if (!o[id]) delete o[id]; };
const say = (t: string) => { const s = $("score-say"); if (s) s.textContent = t; };

function rowsOf(tab: Tab): Row[] {
  const kids = roster(), by = new Map(kids.map((k) => [k.n, k])); if (tab === "p") return kids.map((k) => ({ id: String(k.n), name: nameOf(k, k.n), v: st.p[k.n] ?? 0, sub: k.name ? `${k.n}번` : "", own: 0, m: [] }));
  const groups = loadGroups().groups; return (groups.length ? groups : Array.from({ length: st.gn }, (_, i) => ({ name: `${i + 1}모둠`, m: [] as number[] }))).map((g, i) => ({ id: String(i), name: g.name, v: st.g[i] ?? 0, sub: g.m.map((n) => nameOf(by.get(n), n)).join(" "), own: g.m.reduce((a, n) => a + (st.p[n] ?? 0), 0), m: g.m }));
}
const namesOf = (ids: string[], most = 3) => { const by = new Map(rowsOf(st.tab).map((r) => [r.id, r.name])), a = ids.map((i) => by.get(i) ?? i); return a.length > most ? `${a.slice(0, most).join(", ")} 외 ${a.length - most}${st.tab === "g" ? "모둠" : "명"}` : a.join(", "); };

// ---------------------------------------------------------------- 점수 주기
/** 고른 모둠·학생에게 한꺼번에 v점. 사유 없이 잇달아 누른 것은 기록 한 줄로 모음 */
function give(ids: string[], v: number, r: string, i: string) {
  if (!ids.length || !v) return; remember(); const rows = rowsOf(st.tab), t = Date.now(), isG = st.tab === "g", got = isG ? rows.filter((x) => ids.includes(x.id)) : [], m = isG && st.both ? [...new Set(got.flatMap((x) => x.m))] : [];
  ids.forEach((id) => bump(st[st.tab], id, v)); m.forEach((n) => bump(st.p, n, v));
  const e: Entry = { t, k: st.tab, ids: [...ids], ...(isG ? { n: got.map((x) => x.name) } : {}), ...(m.length ? { m } : {}), r, i, v }, last = log[log.length - 1];
  const same = !r && last && !last.r && last.k === e.k && t - last.t < 10000 && last.v > 0 === v > 0 && last.ids.join() === e.ids.join() && (last.m ?? []).join() === m.join(); setLog(same ? [...log.slice(0, -1), { ...e, v: last.v + v }] : [...log, e]);
  bumped = new Set(ids); flash = `${r && isG ? `${r} ` : ""}${signed(v)}`; flashUp = v > 0; save(); told([{ sign: 1, e }]); say(`${namesOf(ids)} ${r} ${Math.abs(v)}점 ${v > 0 ? "더했어요" : "뺐어요"}`);
}
/** 기록 한 줄을 지우고 그 점수도 되돌림. 그 뒤에 초기화했으면 지금 점수에는 이미 없으므로 기록만 지움 */
function erase(at: number) {
  const e = log[at]; if (!e || e.k === "x") return; remember(); const reset = (k: Tab) => log.slice(at + 1).some((x) => x.k === "x" && x.ids.includes(k));
  if (e.k === "g" && !reset("g")) e.ids.forEach((id) => bump(st.g, id, -e.v)); if (!reset("p")) (e.k === "p" ? e.ids : e.m ?? []).forEach((n) => bump(st.p, n, -e.v)); setLog(log.filter((x) => x !== e)); save(); told([{ sign: -1, e }]);
}

// ---------------------------------------------------------------- 그리기
function render() {
  const el = $("floating-score"), box = $("score-body"); if (!el || !box) return; const f = document.activeElement as HTMLElement | null, card = f && el.contains(f) ? f.closest<HTMLElement>("[data-id]")?.dataset.id : undefined, minus = f?.classList.contains("score-sub");
  const isG = st.tab === "g", grid = view === "grid", grouped = loadGroups().groups.length > 0, press = (sel: string, on: (b: HTMLElement) => boolean) => el.querySelectorAll<HTMLElement>(sel).forEach((b) => b.setAttribute("aria-pressed", String(on(b))));
  press(".sb-win-head [data-tab]", (b) => b.dataset.tab === st.tab); press("[data-step]", (b) => Number(b.dataset.step) === st.step); const lb = $("score-logbtn")!; lb.setAttribute("aria-pressed", String(!grid)); lb.querySelector("span")!.textContent = grid ? "기록" : "점수판으로";
  ($("score-undo") as HTMLButtonElement).disabled = !past.length; $("score-race")!.hidden = $("score-grow")!.hidden = isG; $("score-ask")!.setAttribute("aria-checked", String(st.ask)); $("score-steps")!.hidden = st.ask;
  const own = $("score-step-in") as HTMLInputElement; if (own !== f) own.value = STEPS.includes(st.step) ? "" : String(st.step);
  const sort = $("score-sort")!; sort.hidden = isG; sort.textContent = st.sort === "no" ? "점수순으로" : "번호순으로"; $("score-gn")!.hidden = !isG || grouped; $("score-gn-val")!.textContent = String(st.gn);
  const rows = rowsOf(st.tab), ids = new Set(rows.map((r) => r.id)); if (picked) picked = new Set([...picked].filter((x) => ids.has(x)));
  $("score-foot")!.hidden = !grid || !!picked; foot2(rows, grouped); box.hidden = !grid; const lv = $("score-log")!; lv.hidden = grid;
  if (!grid) { const keep = [...lv.children].map((c) => c.scrollTop); if (look.who && !isG && !ids.has(look.who)) look.who = ""; lv.innerHTML = logHtml(log, st.tab, look, isG ? rows.map((r) => ({ id: r.name, name: r.name })) : rows); [...lv.children].forEach((c, i) => { c.scrollTop = keep[i] ?? 0; }); icons(); return; }
  if (!isG && st.sort === "score") rows.sort((a, b) => b.v - a.v || Number(a.id) - Number(b.id));
  const top = Math.max(...rows.map((r) => r.v), 0), act = st.ask ? "점수 주기" : `${st.step}점 더하기`; box.className = `score-grid ${isG ? "is-group" : "is-person"}${picked ? " is-picking" : ""}`;
  box.innerHTML = rows.map((r) => { const on = picked?.has(r.id), hit = bumped.has(r.id); return `<div class="score-card${top > 0 && r.v === top && !picked ? " is-top" : ""}${hit ? " is-bump" : ""}${on ? " is-picked" : ""}" data-id="${r.id}"><button type="button" class="score-add"${picked ? ` aria-pressed="${on}"` : ""} aria-label="${esc(r.name)} ${picked ? "고르기" : act} (지금 ${r.v}점)"><b class="score-name">${esc(r.name)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ""}<span class="score-num sb-num${String(r.v).length > 4 ? " is-long" : ""}">${r.v}</span>${r.own ? `<small class="score-own">개인 점수 합 ${r.own}</small>` : ""}</button>${picked ? `<i class="score-tick" aria-hidden="true">${on ? `<i data-lucide="check"></i>` : ""}</i>` : `<button type="button" class="score-sub" aria-label="${esc(r.name)} ${st.ask ? "점수 빼기" : `${st.step}점 빼기`}"><i data-lucide="minus"></i></button>`}${hit && flash ? `<span class="score-pop ${flashUp ? "is-plus" : "is-minus"}" aria-hidden="true">${esc(flash)}</span>` : ""}</div>`; }).join("");
  bumped.clear(); flash = ""; icons(); if (card !== undefined && !sheet) box.querySelector<HTMLElement>(`[data-id="${card}"] .score-${minus ? "sub" : "add"}`)?.focus({ preventScroll: true });
}
/** 아래쪽 줄: 여럿 고르는 중이거나 기록을 볼 때 */
function foot2(rows: Row[], grouped: boolean) {
  const f = $("score-foot2")!; f.hidden = view === "grid" && !picked; if (f.hidden) { f.innerHTML = ""; return; }
  if (view === "log") {
    const spans: Array<[Span, string]> = [["day", "오늘"], ["week", "이번 주"], ["month", "이번 달"], ["all", "전체"]];
    f.innerHTML = `<span class="sb-fs-seg" role="group" aria-label="기간">${spans.map(([k, t]) => `<button type="button" data-span="${k}" aria-pressed="${look.span === k}">${t}</button>`).join("")}</span><span class="score-gap"></span><button type="button" class="sb-w-btn" data-act="copy"${log.length ? "" : " disabled"}><i data-lucide="clipboard-copy"></i>엑셀용으로 복사</button><button type="button" class="sb-w-btn" data-act="undo"${past.length ? "" : " disabled"}>되돌리기</button><button type="button" class="sb-w-btn${look.sure === "all" ? " is-danger" : ""}" data-act="clearlog"${log.length ? "" : " disabled"}>${look.sure === "all" ? "점수는 두고 기록만 모두 지우기" : "기록 비우기"}</button>`; return;
  }
  const n = picked!.size, all = rows.length > 0 && n === rows.length, groups = st.tab === "p" && grouped ? loadGroups().groups : [], full = (m: number[]) => m.length > 0 && m.every((x) => picked!.has(String(x)));
  f.innerHTML = `<b class="score-count" role="status">${n ? `${n}${st.tab === "g" ? "모둠" : "명"} 골랐어요` : st.tab === "g" ? "모둠을 눌러 골라요" : "학생을 눌러 골라요"}</b><button type="button" class="sb-w-btn" data-act="all" aria-pressed="${all}">${all ? "모두 풀기" : "모두 고르기"}</button>${groups.map((g, i) => `<button type="button" class="sb-w-btn score-chip" data-team="${i}" aria-pressed="${full(g.m)}">${esc(g.name)}</button>`).join("")}<span class="score-acts">${st.ask ? "" : `<label class="score-nb">한 번에<input class="score-n" data-stepin inputmode="none" data-numpad maxlength="3" autocomplete="off" value="${st.step}" aria-label="한 번에 줄 점수">점</label>`}<button type="button" class="sb-w-btn" data-act="unpick">취소</button><button type="button" class="sb-w-btn" data-act="take"${n ? "" : " disabled"}>점수 빼기</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="give"${n ? "" : " disabled"}>점수 주기</button></span>`;
}

// ---------------------------------------------------------------- 사유 창
const sw = (act: string, on: boolean, text: string) => `<button type="button" class="score-sw" data-act="${act}" role="switch" aria-checked="${on}"><i aria-hidden="true"></i>${text}</button>`;
function openSheet(ids: string[], side: SideKey) { sheet = { ids, side, edit: false, icon: -1, sure: false, amt: 0 }; drawSheet(); $("score-sheet")!.querySelector<HTMLElement>("[data-why]")?.focus({ preventScroll: true }); }
function closeSheet(focus = true) { if (!sheet) return; const id = sheet.ids.length === 1 ? sheet.ids[0] : ""; if (sheet.edit) tidyWhys(); sheet = null; drawSheet(); if (focus && id) $("score-body")!.querySelector<HTMLElement>(`[data-id="${id}"] .score-add`)?.focus({ preventScroll: true }); }
function tidyWhys() { for (const k of ["plus", "minus"] as const) whys[k] = whys[k].map((w) => ({ ...w, r: w.r.trim() })).filter((w) => w.r); saveWhys(whys); }
function drawSheet() {
  const box = $("score-sheet")!; box.hidden = !sheet; for (const id of ["score-body", "score-foot", "score-foot2", "score-log"]) $(id)!.inert = !!sheet; ($("floating-score")!.querySelector(".sb-win-head") as HTMLElement).inert = !!sheet; if (!sheet) { box.innerHTML = ""; return; }
  const { ids, side, edit, icon } = sheet, plus = side === "plus", list = whys[side], has = st.tab === "g" && rowsOf("g").some((r) => ids.includes(r.id) && r.m.length), top = box.querySelector(".score-whys")?.scrollTop ?? 0, mark = (v: number) => signed((plus ? 1 : -1) * (sheet!.amt || v));
  const stepper = (i: number, v: number, name: string) => `<span class="cr-step score-nb"><button type="button" data-pt="${i}/-1" aria-label="${name} 점수 줄이기"${v <= 1 ? " disabled" : ""}><i data-lucide="minus"></i></button><input class="score-n" data-ptin="${i}" inputmode="none" data-numpad maxlength="3" autocomplete="off" value="${v}" aria-label="${name} 점수">점<button type="button" data-pt="${i}/1" aria-label="${name} 점수 늘리기"${v >= POINT_MAX ? " disabled" : ""}><i data-lucide="plus"></i></button></span>`;
  const chips = (now: number) => CHIPS.map((v) => `<button type="button" data-amt="${v}"${edit ? "" : ` aria-pressed="${now === v}"`}>${v}점</button>`).join("");
  const amount = `<div class="score-amt" role="group" aria-label="${edit ? "모든 사유의 점수를 한꺼번에" : "이번에 줄 점수"}">${edit ? `<b>모두 한꺼번에</b><span class="sb-fs-seg">${chips(0)}</span>` : `<span class="sb-fs-seg"><button type="button" data-amt="0" aria-pressed="${!sheet.amt}">사유대로</button>${chips(sheet.amt)}</span><span class="cr-step score-nb"><button type="button" data-by="-1" aria-label="점수 줄이기"><i data-lucide="minus"></i></button><input class="score-n" data-amtin inputmode="none" data-numpad maxlength="3" autocomplete="off" placeholder="직접" value="${sheet.amt || ""}" aria-label="이번에 줄 점수를 직접 적기">점<button type="button" data-by="1" aria-label="점수 늘리기"><i data-lucide="plus"></i></button></span>`}</div>`;
  const seg = `<span class="sb-fs-seg" role="group" aria-label="더하기와 빼기"><button type="button" data-side="plus" aria-pressed="${plus}">더하기</button><button type="button" data-side="minus" aria-pressed="${!plus}">빼기</button></span>`;
  const tiles = `${list.map((w, i) => `<button type="button" class="score-why" data-why="${i}"><i class="score-ico is-${side}" data-lucide="${w.i}"></i><b>${esc(w.r)}</b><span class="score-pt is-${side}">${mark(w.v)}</span></button>`).join("")}<button type="button" class="score-why is-plain" data-why="-1"><b>사유 없이</b><span class="score-pt is-${side}">${mark(st.step)}</span></button>`;
  const rows = `${list.map((w, i) => `<li><button type="button" class="score-icobtn" data-icon="${i}" aria-label="${esc(w.r || "새 사유")} 그림 바꾸기" aria-expanded="${icon === i}"><i class="score-ico is-${side}" data-lucide="${w.i}"></i></button><input class="score-in" data-name="${i}" maxlength="14" value="${esc(w.r)}" placeholder="사유를 적어요" aria-label="${i + 1}번째 사유">${stepper(i, w.v, esc(w.r || "새 사유"))}<button type="button" class="sb-win-btn" data-delwhy="${i}" aria-label="${esc(w.r || "새 사유")} 지우기"><i data-lucide="trash-2"></i></button>${icon === i ? `<div class="score-icons" role="group" aria-label="그림 고르기">${ICONS.map((k) => `<button type="button" data-seticon="${k}" aria-pressed="${k === w.i}" aria-label="${k}"><i data-lucide="${k}"></i></button>`).join("")}</div>` : ""}</li>`).join("")}<li class="is-plain"><b>사유 없이 줄 때</b>${stepper(-1, st.step, "사유 없이 줄 때")}</li>`;
  box.innerHTML = `<div class="score-dialog" role="dialog" aria-modal="true" aria-label="${edit ? "사유와 점수 고치기" : "점수와 사유 고르기"}">
    <div class="score-shead"><h4>${edit ? "사유와 점수 고치기" : esc(namesOf(ids))}</h4>${seg}<button type="button" class="sb-win-x" data-act="closesheet" title="닫기" aria-label="사유 창 닫기"><i data-lucide="x"></i></button></div>
    ${amount}
    ${edit ? `<ol class="score-whys is-edit">${rows}</ol>` : `<div class="score-whys">${tiles}</div>`}
    <div class="score-sfoot">${edit ? `<button type="button" class="sb-w-btn" data-act="addwhy"${list.length >= MAX_WHY ? " disabled" : ""}><i data-lucide="plus"></i>사유 추가</button><span class="score-gap"></span><button type="button" class="sb-w-btn${sheet.sure ? " is-danger" : ""}" data-act="basewhy">${sheet.sure ? "정말 처음 사유로" : "처음 사유로"}</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-act="editdone">다 고쳤어요</button>`
      : `${has ? sw("both", st.both, "모둠원 개인 점수도 함께") : ""}<span class="score-gap"></span>${ids.length === 1 ? `<button type="button" class="sb-w-btn" data-act="onelog"><i data-lucide="history"></i>기록 보기</button>` : ""}<button type="button" class="sb-w-btn" data-act="editwhy"><i data-lucide="pencil"></i>사유와 점수 고치기</button>`}</div></div>`;
  icons(); box.querySelector(".score-whys")!.scrollTop = top;
}
/** 이번에 줄 점수를 바꾸면 다시 그리지 않고 글자만 (적던 칸이 사라지지 않게) */
function paintAmt(typing = false) {
  const s = sheet!, box = $("score-sheet")!, sign = s.side === "plus" ? 1 : -1, f = box.querySelector<HTMLInputElement>("[data-amtin]")!; if (!typing) f.value = s.amt ? String(s.amt) : "";
  box.querySelectorAll<HTMLElement>("[data-amt]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.amt) === s.amt)));
  box.querySelectorAll<HTMLElement>("[data-why]").forEach((b) => { b.querySelector(".score-pt")!.textContent = signed(sign * (s.amt || (whys[s.side][Number(b.dataset.why)]?.v ?? st.step))); });
}
const inSheet = (sel: string) => $("score-sheet")!.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true });

/** 사유의 점수. i 가 -1 이면 사유 없이 줄 때 */
function setPoint(i: number, v: number) { if (i < 0) { st.step = points(v); save(); render(); } else { whys[sheet!.side][i].v = points(v); saveWhys(whys); } }

function sheetClick(d: DOMStringMap) {
  const s = sheet!, list = whys[s.side], sure = s.sure; s.sure = false;
  if (d.why) { const w = list[Number(d.why)], v = s.amt || (w?.v ?? st.step); give(s.ids, s.side === "plus" ? v : -v, w?.r ?? "", w?.i ?? ""); picked = null; closeSheet(false); render(); $("score-body")!.querySelector<HTMLElement>(`[data-id="${s.ids[0]}"] .score-add`)?.focus({ preventScroll: true }); return; }
  if (d.side) { if (s.edit) tidyWhys(); s.side = d.side as SideKey; s.icon = -1; drawSheet(); inSheet(`[data-side="${d.side}"]`); return; }
  if (d.icon) { s.icon = s.icon === Number(d.icon) ? -1 : Number(d.icon); drawSheet(); inSheet(`[data-icon="${d.icon}"]`); return; }
  if (d.seticon) { list[s.icon].i = d.seticon; const at = s.icon; s.icon = -1; saveWhys(whys); drawSheet(); inSheet(`[data-icon="${at}"]`); return; }
  if (d.amt) { const v = Number(d.amt); if (s.edit) { list.forEach((w) => { w.v = v; }); st.step = v; saveWhys(whys); save(); drawSheet(); inSheet(`[data-amt="${v}"]`); render(); } else { s.amt = v; paintAmt(); } return; }
  if (d.by) { s.amt = points(s.amt + Number(d.by)); paintAmt(); return; }
  if (d.pt) { const [i, k] = d.pt.split("/").map(Number); setPoint(i, (i < 0 ? st.step : list[i].v) + k); drawSheet(); inSheet(`[data-pt="${d.pt}"]:enabled, [data-ptin="${i}"]`); return; }
  if (d.delwhy) { list.splice(Number(d.delwhy), 1); s.icon = -1; saveWhys(whys); drawSheet(); inSheet('[data-act="addwhy"]'); return; }
  switch (d.act) {
    case "closesheet": closeSheet(); return;
    case "both": st.both = !st.both; save(); drawSheet(); inSheet('[data-act="both"]'); return;
    case "onelog": { const id = s.ids[0]; look = { ...look, who: st.tab === "g" ? rowsOf("g").find((r) => r.id === id)?.name ?? "" : id, pages: 1, sure: "" }; picked = null; view = "log"; closeSheet(false); render(); $("score-log")!.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); return; }
    case "editwhy": s.edit = true; s.amt = 0; drawSheet(); inSheet(".score-in, [data-act=addwhy]"); return;
    case "editdone": tidyWhys(); s.edit = false; s.icon = -1; drawSheet(); inSheet("[data-why]"); return;
    case "addwhy": if (list.length < MAX_WHY) { list.push({ r: "", i: s.side === "plus" ? "star" : "circle-alert", v: 1 }); s.icon = -1; drawSheet(); const f = $("score-sheet")!.querySelector<HTMLElement>(`[data-name="${list.length - 1}"]`); f?.scrollIntoView({ block: "nearest" }); f?.focus(); } return;
    case "basewhy": if (sure) { whys[s.side] = baseWhys()[s.side]; saveWhys(whys); } else s.sure = true; s.icon = -1; drawSheet(); inSheet('[data-act="basewhy"]'); return;
  }
}

/** 놀이가 끝나고 줄 점수 (3.18.0). 단추 글의 # 자리에 점수가 들어가고, ± 와 숫자 칸으로 바꾼 값은 다음에도 그대로 */
export const giftPoint = () => st?.gift ?? 1;
export const giftBar = (who: string, btns: Array<[act: string, text: string]>) => `<div class="ox-gift"><span>${who} 점수에 더하기</span><span class="sc-gift" role="group" aria-label="몇 점씩 줄까요"><button type="button" class="rc-btn" data-gift="-1" aria-label="점수 줄이기"><i data-lucide="minus"></i></button><input inputmode="none" data-numpad maxlength="3" autocomplete="off" value="${st.gift}" aria-label="줄 점수">점<button type="button" class="rc-btn" data-gift="1" aria-label="점수 늘리기"><i data-lucide="plus"></i></button></span>${btns.map(([a, t]) => `<button type="button" class="rc-btn" data-do="${a}" data-t="${t}">${t.replace("#", String(st.gift))}</button>`).join("")}</div>`;
function giftSet(bar: HTMLElement, v: number, typing = false) { st.gift = points(v); save(); if (!typing) bar.querySelector("input")!.value = String(st.gift); bar.querySelectorAll<HTMLElement>("[data-t]").forEach((b) => { b.textContent = b.dataset.t!.replace("#", String(st.gift)); }); }

/** 학생 번호 → 개인 점수 (달리기 시합에서 씀) */
export const personScore = (n: number) => st?.p[n] ?? 0;
/** 게임에서 얻은 점수를 한꺼번에 개인 점수에 (점수판의 되돌리기로 되돌릴 수 있고, 기록에도 남음) */
export function addPerson(d: Record<number, number>, r: string, i: string) {
  remember(); const by = new Map<number, string[]>(); for (const [n, v] of Object.entries(d)) { if (!v) continue; bump(st.p, n, v); by.set(v, [...(by.get(v) ?? []), n]); }
  const t = Date.now(), add = [...by].sort((a, b) => a[0] - b[0]).map(([v, ids]): Entry => ({ t, k: "p", ids, r, i, v })); setLog([...log, ...add]); save(); told(add.map((e) => ({ sign: 1, e }))); if (!$("floating-score")?.classList.contains("hidden")) render();
}
/** 모둠 차례(0부터) → 이름과 모둠원. 모둠을 짜지 않았으면 점수판에 정한 모둠 수만큼 (초성 퀴즈에서 씀, 3.12.0) */
export const teamList = () => (st ? rowsOf("g").map(({ id, name, m }) => ({ id, name, m })) : []);
/** 짜 둔 모둠이 없을 때 쓰는 모둠 수 (발표 순서에서도 바꿈, 3.14.0). 짜 두었으면 0 */
export const teamCount = () => (loadGroups().groups.length ? 0 : st?.gn ?? 0);
export function setTeamCount(n: number) { st.gn = Math.min(12, Math.max(2, n)); save(); if (!$("floating-score")?.classList.contains("hidden")) render(); }
/** 게임에서 얻은 점수를 한꺼번에 모둠 점수에. '모둠원 개인 점수도 함께' 를 켜 두었으면 개인에게도. 개인에게도 주었으면 true */
export function addGroup(d: Record<string, number>, r: string, i: string): boolean {
  const rows = rowsOf("g"), by = new Map<number, string[]>(); for (const x of rows) { const v = d[x.id]; if (v) by.set(v, [...(by.get(v) ?? []), x.id]); } if (!by.size) return false; remember();
  const t = Date.now(), add = [...by].sort((a, b) => a[0] - b[0]).map(([v, ids]): Entry => { const got = rows.filter((x) => ids.includes(x.id)), m = st.both ? [...new Set(got.flatMap((x) => x.m))] : []; ids.forEach((id) => bump(st.g, id, v)); m.forEach((n) => bump(st.p, n, v)); return { t, k: "g", ids, n: got.map((x) => x.name), ...(m.length ? { m } : {}), r, i, v }; });
  setLog([...log, ...add]); save(); told(add.map((e) => ({ sign: 1, e }))); if (!$("floating-score")?.classList.contains("hidden")) render(); return add.some((e) => e.m?.length);
}

let quick: (typeof past)[number] | null = null;
/** 휴대폰 리모컨에서 한 모둠·한 학생에게 (3.15.0). 잇달아 준 것은 기록 한 줄로. 이름을 돌려줌(없는 모둠·번호면 빈 글) */
export const quickScore = (k: Tab, id: string, v: number): string => quickMany(k, [id], v)[0] ?? "";
/** 여럿에게 한꺼번에 (3.16.0). 준 이름들을 돌려줌. 없는 모둠·번호가 섞여 있으면 있는 쪽에만 */
export function quickMany(k: Tab, ids: string[], v: number): string[] {
  const r = rowsOf(k).filter((x) => ids.includes(x.id)), was = st.tab; if (!r.length || !v) return []; st.tab = k; give(r.map((x) => x.id), v, "", ""); st.tab = was; quick = past[past.length - 1]; save(); if (was !== k) { bumped.clear(); flash = ""; }
  if (!$("floating-score")?.classList.contains("hidden")) render(); return r.map((x) => x.name);
}
/** 리모컨에서 방금 준 점수만 되돌림. 그 사이 칠판에서 다른 점수를 주었으면 하지 않음 */
export function quickUndo(): boolean { if (!quick || past[past.length - 1] !== quick) return false; quick = null; undo(); save(); if (!$("floating-score")?.classList.contains("hidden")) render(); return true; }

export function toggleScore(force?: boolean) {
  const el = $("floating-score"); if (!el) return;
  const open = force ?? el.classList.contains("hidden");
  if (open) { if (el.classList.contains("hidden")) { picked = null; view = "grid"; } render(); } else closeSheet(false);
  el.classList.toggle("hidden", !open); el.classList.toggle("flex", open);
}

function undo() { const p = past.pop(); if (!p) return; st.g = p.g; st.p = p.p; if (p.log !== log) setLog(p.log); tell(p.ev.map(({ sign, e }) => ({ sign: sign > 0 ? -1 : 1, e }))); say("되돌렸어요"); }
export function initScore() {
  const el = $("floating-score"); if (!el) return;
  st = load(); log = loadLog(); whys = loadWhys();
  el.addEventListener("click", (e) => {
    const t = e.target as HTMLElement, b = t.closest<HTMLElement>("button"); if (!b) { if (sheet && t.id === "score-sheet") closeSheet(); return; } const d = b.dataset; if (sheet && b.closest("#score-sheet")) { sheetClick(d); return; }
    const id = b.closest<HTMLElement>("[data-id]")?.dataset.id, sure = look.sure; look.sure = "";
    if (id !== undefined && b.matches(".score-add, .score-sub")) {
      const side: SideKey = b.classList.contains("score-add") ? "plus" : "minus";
      if (picked) { if (!picked.delete(id)) picked.add(id); } else if (st.ask) { openSheet([id], side); return; } else give([id], side === "plus" ? st.step : -st.step, "", "");
    }
    else if (d.tab) { if (st.tab !== d.tab) { st.tab = d.tab as Tab; look.who = ""; look.pages = 1; if (picked) picked = new Set(); } }
    else if (d.step) st.step = Number(d.step);
    else if (d.gn) st.gn = Math.min(12, Math.max(2, st.gn + Number(d.gn)));
    else if (d.span) { look.span = d.span as Span; look.pages = 1; } else if (d.who !== undefined) { look.who = d.who; look.pages = 1; $("score-log")!.querySelector(".slog-main")!.scrollTop = 0; }
    else if (d.dellog) { if (sure === `e${d.dellog}`) erase(Number(d.dellog)); else look.sure = `e${d.dellog}`; }
    else if (d.team) { const m = (loadGroups().groups[Number(d.team)]?.m ?? []).map(String), on = m.every((x) => picked!.has(x)); m.forEach((x) => (on ? picked!.delete(x) : picked!.add(x))); }
    else if (b.id === "score-logbtn") { view = view === "grid" ? "log" : "grid"; picked = null; look.pages = 1; }
    else if (b.id === "score-many") picked = new Set();
    else if (b.id === "score-ask") st.ask = !st.ask;
    else if (b.id === "score-sort") st.sort = st.sort === "no" ? "score" : "no";
    else if (b.id === "score-undo") undo();
    else if (b.id === "score-reset") { if (!Object.keys(st[st.tab]).length) return; remember(); st[st.tab] = {}; setLog([...log, { t: Date.now(), k: "x", ids: [st.tab], r: "", i: "", v: 0 }]); }
    else switch (d.act) {
      case "all": { const ids = rowsOf(st.tab).map((r) => r.id); picked = picked!.size === ids.length ? new Set() : new Set(ids); break; }
      case "unpick": picked = null; break;
      case "give": case "take": { const ids = rowsOf(st.tab).map((r) => r.id).filter((x) => picked!.has(x)), plus = d.act === "give"; if (st.ask) { openSheet(ids, plus ? "plus" : "minus"); return; } give(ids, plus ? st.step : -st.step, "", ""); picked = null; break; }
      case "more": look.pages++; break; case "undo": undo(); break;
      case "copy": void copyText(logTable(log, st.tab, look)).then((ok) => { b.lastChild!.textContent = ok ? "복사했어요" : "복사하지 못했어요"; say(ok ? "복사했어요. 엑셀에 붙여 넣어요" : "복사하지 못했어요"); }); return;
      case "clearlog": if (sure === "all") { remember(); setLog([]); } else look.sure = "all"; break;
      default: return;
    }
    save(); const again = b.id || !b.closest("#score-foot2, #score-log") ? "" : Object.entries(d).filter(([k]) => ["act", "team", "span", "who", "dellog"].includes(k)).map(([k, v]) => `[data-${k}="${CSS.escape(v!)}"]`)[0] ?? ""; render(); (again && el.querySelector<HTMLElement>(again) || (el.contains(document.activeElement) && document.activeElement!.getClientRects().length ? null : el.querySelector<HTMLElement>(picked ? "[data-act=all]" : view === "grid" ? "#score-many" : "#score-logbtn")))?.focus({ preventScroll: true });
  });
  el.addEventListener("input", (e) => {
    const f = e.target as HTMLInputElement, n = f.matches(".score-n"); if (n) { const v = f.value.replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10)).replace(/\D/g, "").replace(/^0+/, ""); if (f.value !== v) f.value = v; }
    if (f.dataset.stepin !== undefined) { st.step = points(f.value); save(); if (!picked) render(); } // 비워 두면 1점
    else if (sheet && f.dataset.amtin !== undefined) { sheet.amt = f.value ? points(f.value) : 0; paintAmt(true); }
    else if (sheet && f.dataset.ptin) { const v = points(f.value), box = f.closest(".cr-step")!.querySelectorAll("button"); setPoint(Number(f.dataset.ptin), v); box[0].disabled = v <= 1; box[1].disabled = v >= POINT_MAX; }
    if (sheet && f.dataset.name) { whys[sheet.side][Number(f.dataset.name)].r = f.value; saveWhys(whys); }
  });
  el.addEventListener("focusin", (e) => { const f = e.target as HTMLInputElement; if (f.matches(".score-n")) f.select(); });
  el.addEventListener("focusout", (e) => { const f = e.target as HTMLInputElement; if (f.value === "" && (f.dataset.ptin || (f.dataset.stepin !== undefined && picked))) f.value = "1"; });
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-gift]"); if (b) giftSet(b.closest<HTMLElement>(".ox-gift")!, st.gift + Number(b.dataset.gift)); });
  document.addEventListener("input", (e) => { const f = e.target as HTMLInputElement; if (!f.matches?.(".sc-gift input")) return; const v = f.value.replace(/\D/g, "").replace(/^0+/, ""); if (f.value !== v) f.value = v; giftSet(f.closest<HTMLElement>(".ox-gift")!, points(v), true); });
  document.addEventListener("focusout", (e) => { const f = e.target as HTMLInputElement; if (f.matches?.(".sc-gift input")) f.value = String(st.gift); });
  el.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (sheet || picked || view === "log")) { e.preventDefault(); e.stopPropagation(); if (sheet?.edit) { tidyWhys(); sheet.edit = false; drawSheet(); inSheet("[data-why]"); } else if (sheet) closeSheet(); else { picked = null; view = "grid"; render(); } }
    else if (e.key === "Enter" && (e.target as HTMLElement).matches(".score-n")) { e.preventDefault(); const t = e.target as HTMLElement; if ("amtin" in t.dataset) inSheet("[data-why]"); else if (t.dataset.ptin) inSheet('[data-act="editdone"]'); else t.blur(); }
    else if (e.key === "Enter" && !e.isComposing && (e.target as HTMLElement).matches(".score-in")) { e.preventDefault(); sheetClick({ act: "addwhy" }); }
  });
  const again = () => { if (!el.classList.contains("hidden")) { closeSheet(false); render(); } };
  document.addEventListener("sb:groups", again); document.addEventListener("sb:roster", again);
}
declare global { interface Window { score: { toggle: typeof toggleScore; teams: typeof teamList } } }
window.score = { toggle: toggleScore, teams: teamList };
