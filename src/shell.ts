// ============================================================
// 3.0.0 하루이음 Aurora 화면 동작 (뼈대는 index.html, 모양은 src/aurora.css)
//  - 지금 수업 상태: 상단 바 가운데 알약 + 왼쪽 '지금' 카드 (몇 교시 · 몇 분 남음 · 진행 막대)
//  - 판서/알림장 전환 버튼 (기능 코드의 toggleBoardMode 를 그대로 씀)
//  - 빠른 설정: 음량 · 수업 종 · 항상 위 · 전체 화면 · PC 켜면 실행 · 디자인 테마
//  - 모든 도구 모아 보기: 열린 화면(판서·알림장·지난 기록) + 모든 도구 + 검색
//  - 집중 모드: 판서만 크게 (사이드바·위젯·Dock 숨김, '도구 모음' 버튼으로 잠깐 꺼내기)
//  - Dock: 열려 있는 도구 아래에 점 표시
//  - 오른쪽 위젯: 오늘 급식, 다가오는 학사일정
// 기능 코드(legacy-app.js)의 함수는 window 에 있으므로 이름으로 부름
// ============================================================
import { storage } from "./storage";
import { COLOR_SKINS, SHAPE_SKINS, currentSkin, skinThumb } from "./skins";
import { GROUPS, TOOLS, toolOf, type Tool } from "./tools";
import { DOCK_MAX, applyDock, canDock, dockKeys, dockName, isDefault, moveDock, resetDock, toggleDock, whenDocked } from "./dock";

const W = window as any;
const $ = (id: string) => document.getElementById(id);
const call = (name: string, ...args: unknown[]) => { const f = W[name]; if (typeof f === "function") return f(...args); console.warn(`${name} 함수가 없습니다`); };
const icons = () => W.lucide?.createIcons();
const esc = (v: string) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

// ---------------------------------------------------------------- 지금 수업 상태
interface Slot { name: string; subject: string; start: number; end: number; startStr: string; endStr: string }
const toMin = (s?: string) => { const [h, m] = String(s || "").split(":").map(Number); return h * 60 + m; };

function readSlots(): Slot[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#timetable-container .timetable-slot"))
    .map((el) => ({
      name: el.querySelector(".slot-name")?.textContent?.trim() || "",
      subject: (el.querySelector<HTMLInputElement>(".slot-subject")?.value || "").trim(),
      start: toMin(el.dataset.start), end: toMin(el.dataset.end),
      startStr: el.dataset.start || "", endStr: el.dataset.end || "",
    }))
    .filter((s) => !isNaN(s.start) && !isNaN(s.end));
}

/** 지금 하고 있는 수업 (발표 시간 계산, 3.14.0). 쉬는 시간·점심·쉬는 날이면 null */
export function lessonNow(now = new Date()): { name: string; end: number } | null {
  if (!computeStatus(now).live) return null; const t = now.getHours() * 60 + now.getMinutes(), s = readSlots().find((x) => x.subject && t >= x.start && t < x.end); return s ? { name: s.name, end: s.end } : null;
}

/** no: 지금 교시(1~), 20 점심, 21 쉬는 시간, 22 수업 전 · until: 끝나는 때(0시부터 분). 휴대폰 리모컨이 씀 (3.16.0) */
interface Status { badge: string; title: string; sub: string; progress: number; live: boolean; no?: number; until?: number }
const label = (s: Slot) => (s.name === "점심" ? "점심시간" : `${s.name}${s.subject ? " " + s.subject : ""}`);

export function computeStatus(now = new Date()): Status {
  const dow = now.getDay();
  if (dow === 0 || dow === 6) return { badge: "주말", title: "주말이에요", sub: "푹 쉬고 월요일에 만나요", progress: 0, live: false };
  const holiday = W.schoolCalendar?.holidayOn?.(now) as string | null | undefined;
  const all = readSlots();
  if (holiday && !all.length) return { badge: "쉬는 날", title: "오늘은 쉬는 날", sub: holiday, progress: 0, live: false };
  // 과목이 비어 있는 칸은 수업이 아님 (점심은 과목이 없어도 점심시간)
  const slots = all.filter((s) => s.subject || s.name === "점심");
  if (!slots.length) return { badge: "오늘", title: "오늘 수업이 없어요", sub: "시간표에서 과목을 적어 주세요", progress: 0, live: false };
  const t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const minute = Math.floor(t);
  // 기능 코드(updateTimetableHighlight)와 같게: 끝나는 분(예: 10:30)까지는 그 교시. 단 그 분에 시작하는 칸이 있으면 그 칸 (3.1.1)
  const cur = slots.find((s) => minute >= s.start && minute < s.end) ?? slots.find((s) => minute === s.end);
  if (cur) {
    const left = Math.ceil(cur.end - t);
    const span = Math.max(1, cur.end - cur.start);
    return {
      badge: cur.name === "점심" ? "점심" : "수업 중",
      title: label(cur),
      sub: left > 0 ? `${cur.endStr}까지 ${left}분` : "곧 끝나요",
      progress: Math.min(1, Math.max(0, (t - cur.start) / span)),
      live: true, no: cur.name === "점심" ? 20 : parseInt(cur.name) || 0, until: cur.end,
    };
  }
  const next = slots.find((s) => s.start > t);
  const prev = [...slots].reverse().find((s) => s.end < t);
  if (next && prev) {
    const left = Math.ceil(next.start - t);
    const span = Math.max(1, next.start - prev.end);
    return { badge: "쉬는 시간", title: "쉬는 시간", sub: `${label(next)} · ${left}분 뒤`, progress: Math.min(1, Math.max(0, (t - prev.end) / span)), live: true, no: 21, until: next.start };
  }
  if (next) {
    const left = Math.ceil(next.start - t);
    return { badge: "수업 전", title: "수업 전", sub: left <= 60 ? `${label(next)} · ${left}분 뒤` : `${label(next)} · ${next.startStr} 시작`, progress: 0, live: false, no: 22, until: next.start };
  }
  return { badge: "방과 후", title: "오늘 수업 끝", sub: "오늘도 수고하셨어요", progress: 1, live: false };
}

let lastStatusKey = "";
function renderStatus() {
  const st = computeStatus();
  const key = JSON.stringify(st);
  if (key === lastStatusKey) return;
  lastStatusKey = key;
  const set = (id: string, v: string) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
  set("sb-live-title", st.title);
  set("sb-live-sub", st.sub);
  const arc = $("sb-live-arc");
  if (arc) arc.setAttribute("stroke-dasharray", `${(56.55 * st.progress).toFixed(2)} 56.55`);
  $("sb-live")?.classList.toggle("is-live", st.live);
  document.body.dataset.classState = st.live ? "live" : "idle";
}

// ---------------------------------------------------------------- 판서 / 알림장
function syncBoardMode() {
  const mode = typeof W.getBoardMode === "function" ? W.getBoardMode() : "board";
  $("seg-board")?.setAttribute("aria-pressed", String(mode === "board"));
  $("seg-notice")?.setAttribute("aria-pressed", String(mode === "notice"));
  const b = $("sb-board");
  if (b) { b.dataset.mode = mode; b.setAttribute("aria-label", mode === "notice" ? "알림장" : "판서"); }
}
let wantedMode: "board" | "notice" = "board", modeRetry: number | undefined;
export function setBoardMode(mode: "board" | "notice") {
  // 3.1.1: 빠르게 여러 번 누르면 마지막에 누른 쪽으로 (기다리던 다시 시도는 취소)
  wantedMode = mode;
  window.clearTimeout(modeRetry);
  const ok = call("setBoardMode", mode);
  // 전환 효과 중이면 끝난 뒤 한 번 더
  if (ok === false) modeRetry = window.setTimeout(() => setBoardMode(wantedMode), 260);
  window.setTimeout(syncBoardMode, 200);
}

// ---------------------------------------------------------------- 빠른 설정
function setTile(id: string, on: boolean, stateId: string) {
  $(id)?.setAttribute("aria-pressed", String(on));
  const s = $(stateId); if (s) s.textContent = on ? "켜짐" : "꺼짐";
}
function syncBell() {
  const on = typeof W.isBellEnabled === "function" ? !!W.isBellEnabled() : true;
  setTile("qs-bell", on, "qs-bell-state");
  document.body.classList.toggle("sb-bell-off", !on);
}
function syncFullscreen() { setTile("qs-fullscreen", !!document.fullscreenElement, "qs-full-state"); }
async function syncAutostart() {
  try { setTile("qs-autostart", !!(await W.appAutostart?.isEnabled?.()), "qs-auto-state"); } catch { /* 브라우저 */ }
}
function renderSkinSwatches() {
  const box = $("qs-skins"); if (!box) return;
  const cur = currentSkin();
  const shapes = $("qs-shapes");
  if (shapes) shapes.innerHTML = SHAPE_SKINS.map((k) => `<button type="button" data-skin-id="${k.id}" aria-pressed="${k.id === cur}" title="${esc(k.desc)}">${skinThumb(k)}<span>${esc(k.name)}</span></button>`).join("");
  box.innerHTML = COLOR_SKINS.map((k) => `<button type="button" class="sb-swatch" data-skin-id="${k.id}" aria-pressed="${k.id === cur}" title="${esc(k.name)} — ${esc(k.desc)}" aria-label="${esc(k.name)}${k.id === cur ? " (사용 중)" : ""}"><span style="background:${k.preview.page};box-shadow:inset -0.55rem -0.55rem 0 ${k.preview.accent}"></span></button>`).join("");
}

export function toggleQuick(force?: boolean) {
  const box = $("sb-quick"); if (!box) return;
  const open = force ?? Boolean(box.hidden);
  if (open) { toggleOverview(false); syncBell(); syncFullscreen(); void syncAutostart(); renderSkinSwatches(); }
  box.hidden = !open;
  $("btn-quick-settings")?.setAttribute("aria-expanded", String(open));
}
export function toggleBell() { call("setBellEnabled", !(W.isBellEnabled?.() ?? true)); syncBell(); }
export async function toggleAutostart() {
  if (!W.appAutostart) return;
  const on = !!(await W.appAutostart.isEnabled().catch(() => false));
  await W.appAutostart.set(!on);
  await syncAutostart();
}

// ---------------------------------------------------------------- 모든 도구 모아 보기 (목록은 tools.ts, 아래 도구 모음은 dock.ts)
let editing = false, picked = "";
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");

function htmlLines(html: string, max = 4): string[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  // 3.1.1: <li><p>…</p></li>·<td><p> 처럼 겹친 것은 안쪽만 (예전엔 목록·표 줄이 두 번씩 나왔음)
  const SEL = "p, li, h1, h2, h3, td";
  const blocks = Array.from(doc.body.querySelectorAll(SEL)).filter((b) => !b.querySelector(SEL));
  const lines = (blocks.length ? blocks.map((b) => b.textContent || "") : [doc.body.textContent || ""])
    .map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  return lines.slice(0, max);
}

function renderWindows() {
  const box = $("sb-ov-windows"); if (!box) return;
  const mode = W.getBoardMode?.() || "board";
  const curHtml = W.boardEditor?.getHTML?.() || "";
  const boardHtml = mode === "board" ? curHtml : storage.getItem("smartBoardCurrentNotepad") || "";
  const noticeHtml = mode === "notice" ? curHtml : storage.getItem("smartBoardCurrentNotice") || "";
  let saved: Array<{ title?: string; date?: string }> = [];
  try { saved = JSON.parse(storage.getItem("smartBoardSavedData") || "[]") || []; } catch { saved = []; }
  // 판 배경색: 지금 보는 판은 실제 색, 다른 판은 저장된 색 ('inherit' = 테마 판 색)
  const bgOf = (m: "board" | "notice") => {
    const themed = getComputedStyle($("sb-board") || document.body).backgroundColor; // 3.3.0: '배경 동기화'면 테마의 판 색 (칠판·다크에서도 흰 종이로 보였음)
    if (m === mode) { const c = getComputedStyle($("notepad-editor") || document.body).backgroundColor; return c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent" ? c : themed; }
    const v = storage.getItem(m === "board" ? "smartBoardNotepadBg_board" : "smartBoardNotepadBg_notice") || (m === "board" ? "#064e3b" : "#ffffff");
    return v === "inherit" ? themed : v;
  };
  const isDark = (c: string) => {
    const m = c.match(/^#([0-9a-f]{6})$/i), r = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    const [R, G, B] = m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : r ? [r[1], r[2], r[3]].map(Number) : [255, 255, 255];
    return (0.299 * R + 0.587 * G + 0.114 * B) < 140;
  };
  const thumbStyle = (m: "board" | "notice") => { const c = bgOf(m); return c ? ` style="background:${esc(c)}"` : ""; };
  const thumbDark = (m: "board" | "notice") => { const c = bgOf(m); return c && isDark(c) ? " is-dark" : ""; };
  const lines = (arr: string[]) => arr.length ? arr.map((l) => `<span>${esc(l)}</span>`).join("") : `<span class="sb-ov-blank">비어 있어요</span>`;
  const card = (key: string, title: string, body: string, current: boolean) => {
    const k = key as "board" | "notice";
    const extra = key === "saved" ? "" : thumbDark(k), style = key === "saved" ? "" : thumbStyle(k);
    return `<button type="button" class="sb-ov-win${current ? " is-current" : ""}" data-win="${key}"><span class="sb-ov-thumb sb-ov-thumb-${key}${extra}"${style}>${body}</span><span class="sb-ov-win-title">${title}</span></button>`;
  };
  box.innerHTML =
    card("board", `판서${mode === "board" ? " · 지금 보는 화면" : ""}`, `<span class="sb-ov-bar"></span><span class="sb-ov-lines">${lines(htmlLines(boardHtml))}</span>`, mode === "board") +
    card("notice", `알림장${mode === "notice" ? " · 지금 보는 화면" : ""}`, `<span class="sb-ov-bar"></span><span class="sb-ov-lines">${lines(htmlLines(noticeHtml))}</span>`, mode === "notice") +
    card("saved", `지난 기록 · ${saved.length}개`, `<span class="sb-ov-list">${saved.length ? saved.slice(0, 3).map((b) => `<span><b>${esc(b.title || "제목 없음")}</b><i>${esc(shortDay(b.date))}</i></span>`).join("") : `<span class="sb-ov-blank">아직 보관한 기록이 없어요</span>`}</span>`, false);
}

/** 3.19.3: 작은 미리보기에는 월·일만. 날짜와 시각을 다 쓰면 정작 제목이 보이지 않았음 */
const shortDay = (v?: string) => { const m = String(v ?? "").match(/\d{4}\D+(\d{1,2})\D+(\d{1,2})/); return m ? `${+m[1]}/${+m[2]}` : ""; };
const tile = (t: Tool, on: boolean) => `<button type="button" class="sb-ov-tool" data-tool="${t.key}"${editing ? ` aria-pressed="${on}"` : ""}><span class="sb-tile sb-tone-${t.tone}"><i data-lucide="${t.icon}"></i>${editing ? `<span class="sb-ov-mark"><i data-lucide="${on ? "check" : "plus"}"></i></span>` : ""}</span><span class="sb-ov-tool-label">${esc(t.label)}</span></button>`;
function renderGrid(q = "") {
  const grid = $("sb-ov-grid"); if (!grid) return;
  const nq = norm(q), inDock = editing ? dockKeys() : [];
  const hits = TOOLS.filter((t) => (!editing || canDock(t.key)) && (!nq || norm(t.label + " " + (t.short || "") + " " + t.words).includes(nq)));
  // 3.11.0: 도구가 많아져 용도별로 묶음. 찾는 중에는 묶지 않고 맞는 것만
  grid.classList.toggle("is-found", !!nq);
  grid.innerHTML = nq ? hits.map((t) => tile(t, inDock.includes(t.key))).join("") : GROUPS.map((g) => `<section class="sb-ov-group" data-group="${g.id}"><h3>${g.name}</h3><div>${hits.filter((t) => t.group === g.id).map((t) => tile(t, inDock.includes(t.key))).join("")}</div></section>`).join("");
  const empty = $("sb-ov-empty");
  if (empty) { empty.hidden = hits.length > 0; empty.textContent = hits.length ? "" : `‘${q}’에 맞는 도구가 없어요. 다른 낱말로 찾아보세요.`; }
  // 검색 중에는 열린 화면 대신 결과만
  const wins = $("sb-ov-windows"); if (wins) wins.hidden = !!nq || editing;
  icons();
}

// ---- 도구 모음 고치기 (3.11.0)
function renderDockEdit(note = "") {
  const box = $("sb-ov-dock"), btn = $("sb-ov-edit"), hint = $("sb-ov-hint"); if (!box || !btn) return;
  $("sb-overview")?.classList.toggle("is-editing", editing); box.hidden = !editing; btn.hidden = editing;
  if (hint) hint.hidden = editing;
  if (!editing) { box.innerHTML = ""; return; }
  const keys = dockKeys(), at = keys.indexOf(picked); if (at < 0) picked = "";
  const btnOf = (act: string, icon: string, name: string, off = false) => `<button type="button" data-dock="${act}"${off ? " disabled" : ""}><i data-lucide="${icon}"></i>${name}</button>`;
  box.innerHTML = `<div class="sb-ov-dockhead"><h3>아래 도구 모음 <b>${keys.length}</b></h3><p role="status">${note || (picked ? `‘${esc(dockName(toolOf(picked)!))}’의 자리를 옮기거나 빼요` : "아래에서 누르면 넣거나 빠져요. 순서를 바꾸려면 여기 있는 도구를 먼저 눌러요")}</p>
    <div class="sb-ov-dockacts">${picked ? btnOf("left", "arrow-left", "앞으로", at === 0) + btnOf("right", "arrow-right", "뒤로", at === keys.length - 1) + btnOf("out", "minus", "빼기") : btnOf("reset", "rotate-ccw", "처음대로", isDefault())}${btnOf("done", "check", "다 했어요")}</div></div>
    <div class="sb-ov-strip">${keys.map((k) => { const t = toolOf(k)!; return `<button type="button" data-pick="${k}" aria-pressed="${k === picked}"><span class="sb-tile sb-tone-${t.tone}"><i data-lucide="${t.icon}"></i></span><span>${esc(dockName(t))}</span></button>`; }).join("") || `<span class="sb-ov-blank">비어 있어요. 아래에서 자주 쓰는 도구를 눌러 넣으세요</span>`}</div>`;
  icons();
}
function setEditing(on: boolean) { editing = on; picked = ""; renderDockEdit(); renderGrid(($("sb-ov-input") as HTMLInputElement | null)?.value || ""); }
/** 도구 설정 창의 단추에서: 모아 보기를 고치기 상태로 엶 */
export function editDock() { call("closeModal", "modal-tool-settings"); toggleOverview(true); setEditing(true); }
function pressTool(key: string) {
  if (!editing) { runTool(key); return; }
  const had = dockKeys().includes(key), ok = toggleDock(key); if (ok) picked = had ? "" : picked;
  renderDockEdit(ok ? "" : `도구 모음에는 ${DOCK_MAX}개까지 넣을 수 있어요. 하나를 먼저 빼 주세요`);
  // 누른 칸만 바꿈 (찾던 자리와 초점이 그대로 있게)
  if (ok) { const b = document.querySelector<HTMLElement>(`.sb-ov-tool[data-tool="${key}"]`), m = b?.querySelector(".sb-ov-mark"); b?.setAttribute("aria-pressed", String(!had)); if (m) m.innerHTML = `<i data-lucide="${had ? "plus" : "check"}"></i>`; icons(); }
}

function runTool(key: string) {
  const t = toolOf(key); if (!t) return;
  toggleOverview(false);
  window.setTimeout(() => t.run(), 0);
}

export function toggleOverview(force?: boolean) {
  const ov = $("sb-overview"); if (!ov) return;
  const open = force ?? Boolean(ov.hidden);
  if (open === !ov.hidden) return;
  if (open) {
    toggleQuick(false);
    const input = $("sb-ov-input") as HTMLInputElement | null;
    if (input) input.value = "";
    editing = false; renderDockEdit(); renderWindows(); renderGrid("");
    ov.hidden = false;
    document.body.classList.add("sb-ov-open");
    requestAnimationFrame(() => input?.focus({ preventScroll: true }));
  } else {
    ov.hidden = true;
    document.body.classList.remove("sb-ov-open");
  }
  $("btn-activities")?.setAttribute("aria-expanded", String(open));
  $("btn-dock-overview")?.classList.toggle("is-open", open);
}

function initOverview() {
  const ov = $("sb-overview"), input = $("sb-ov-input") as HTMLInputElement | null;
  if (!ov || !input) return;
  input.addEventListener("input", () => renderGrid(input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); const first = ov.querySelector<HTMLElement>(".sb-ov-tool"); if (first && input.value.trim()) pressTool(first.dataset.tool!); } // 아무것도 안 적고 Enter 는 무시 (뽑기가 바로 돌아가 버렸음)
    if (e.key === "Escape" && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; renderGrid(""); }
  });
  ov.addEventListener("click", (e) => {
    const tgt = e.target as HTMLElement;
    const tool = tgt.closest<HTMLElement>(".sb-ov-tool");
    if (tool) { pressTool(tool.dataset.tool!); return; }
    if (tgt.closest("#sb-ov-edit")) { setEditing(true); return; }
    const pick = tgt.closest<HTMLElement>("[data-pick]")?.dataset.pick, act = tgt.closest<HTMLElement>("[data-dock]")?.dataset.dock;
    if (pick) { picked = picked === pick ? "" : pick; renderDockEdit(); document.querySelector<HTMLElement>(`[data-pick="${pick}"]`)?.focus({ preventScroll: true }); return; }
    if (act) {
      if (act === "done") { toggleOverview(false); return; }
      if (act === "left" || act === "right") { moveDock(picked, act === "left" ? -1 : 1); renderDockEdit(); (document.querySelector<HTMLElement>(`[data-dock="${act}"]:not([disabled])`) ?? document.querySelector<HTMLElement>(`[data-pick="${picked}"]`))?.focus({ preventScroll: true }); return; }
      if (act === "out") pressTool(picked); else if (act === "reset") { resetDock(); setEditing(true); }
      return;
    }
    const win = tgt.closest<HTMLElement>(".sb-ov-win");
    if (win) {
      const k = win.dataset.win;
      toggleOverview(false);
      if (k === "board" || k === "notice") setBoardMode(k);
      else if (k === "saved") call("openSavedBoards");
      return;
    }
    // 빈 곳(검색창·버튼이 아닌 곳)을 누르면 닫힘
    if (!editing && e.detail < 2 && !tgt.closest(".sb-ov-search")) toggleOverview(false); // 두 번 눌러 열어도 바로 닫히지 않게
  });
}

// ---------------------------------------------------------------- 집중 모드
export function toggleFocus(force?: boolean) {
  const on = force ?? !document.body.classList.contains("sb-focus");
  document.body.classList.toggle("sb-focus", on);
  if (!on) document.body.classList.remove("sb-dock-open");
  $("btn-focus")?.setAttribute("aria-pressed", String(on));
  $("sb-dock-peek")?.setAttribute("aria-expanded", "false");
  const peekLbl = $("sb-dock-peek")?.querySelector("span"); if (peekLbl) peekLbl.textContent = "도구 모음"; // 3.1.1: 다시 들어와도 '숨기기'로 남지 않게
  // 판 크기가 바뀌었으므로 사진 도구 위치·떠 있는 창·Dock 맞춤을 다시
  window.setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
}
export function peekDock() {
  const open = !document.body.classList.contains("sb-dock-open");
  document.body.classList.toggle("sb-dock-open", open);
  $("sb-dock-peek")?.setAttribute("aria-expanded", String(open));
  const lbl = $("sb-dock-peek")?.querySelector("span"); if (lbl) lbl.textContent = open ? "도구 모음 숨기기" : "도구 모음";
}

// ---------------------------------------------------------------- Dock: 열려 있는 도구 표시
function watchRunning(panelId: string, key: string, openWhen: (el: HTMLElement) => boolean) {
  const panel = $(panelId); if (!panel) return;
  whenDocked(key, (btn) => {
    const sync = () => btn.classList.toggle("is-open", openWhen(panel));
    new MutationObserver(sync).observe(panel, { attributes: true, attributeFilter: ["class"] });
    sync();
  });
}

// ---------------------------------------------------------------- 환경 설정의 탭 (3.11.0)
/** 탭 이름(time·look·app·data) 또는 그 안에 있는 항목의 id */
export function settingsTab(id: string) {
  const m = $("modal-settings"); if (!m) return;
  const inside = $(id)?.closest<HTMLElement>("[data-set-panel]")?.dataset.setPanel, tab = inside || id;
  m.querySelectorAll<HTMLElement>("[data-set-tab]").forEach((b) => { const on = b.dataset.setTab === tab; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  m.querySelectorAll<HTMLElement>("[data-set-panel]").forEach((p) => { p.hidden = p.dataset.setPanel !== tab; });
  m.querySelector(".sb-set-body")?.scrollTo(0, 0); call("fitSubjects");
}
function initSettingsTabs() {
  const bar = document.querySelector<HTMLElement>("#modal-settings [role=tablist]"); if (!bar) return;
  bar.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-set-tab]"); if (b) settingsTab(b.dataset.setTab!); });
  bar.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return;
    const all = [...bar.querySelectorAll<HTMLElement>("[data-set-tab]")], i = all.findIndex((b) => b.getAttribute("aria-selected") === "true"), to = all[(i + step + all.length) % all.length];
    e.preventDefault(); settingsTab(to.dataset.setTab!); to.focus();
  });
}

// ---------------------------------------------------------------- 시작
export function initShell() {
  // 지금 수업 상태: 시간표가 다시 그려지거나 과목을 고치면 바로, 그 밖엔 2초마다
  const tt = $("timetable-container");
  if (tt) {
    new MutationObserver(() => { lastStatusKey = ""; renderStatus(); }).observe(tt, { childList: true });
    tt.addEventListener("change", () => { lastStatusKey = ""; renderStatus(); });
  }
  renderStatus();
  window.setInterval(renderStatus, 2000);

  // 판서/알림장 전환 버튼: 기능 코드가 바꾸는 이름(#board-mode-text)을 보고 맞춤
  const modeText = $("board-mode-text");
  if (modeText) new MutationObserver(syncBoardMode).observe(modeText, { childList: true, characterData: true, subtree: true });
  syncBoardMode();

  // 빠른 설정·개요: 바깥을 누르거나 Esc 로 닫기
  document.addEventListener("pointerdown", (e) => {
    const q = $("sb-quick");
    if (q && !q.hidden && !(e.target as HTMLElement).closest("#sb-quick, #btn-quick-settings")) toggleQuick(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("sb-overview")?.hidden) { e.preventDefault(); if (editing) setEditing(false); else toggleOverview(false); return; }
    if (!$("sb-quick")?.hidden) { e.preventDefault(); toggleQuick(false); return; }
    // 3.11.0: 열린 창도 Esc 로 닫힘 (맨 위 것부터)
    const top = [...document.querySelectorAll<HTMLElement>(".modal.active")].sort((a, b) => (Number(getComputedStyle(a).zIndex) || 0) - (Number(getComputedStyle(b).zIndex) || 0)).pop();
    if (top) { if (!e.isComposing && !e.defaultPrevented) { e.preventDefault(); W.closeModal(top.id); } return; }
    if (document.body.classList.contains("sb-focus")) toggleFocus(false);
  });
  document.addEventListener("fullscreenchange", syncFullscreen);
  initOverview(); initSettingsTabs(); applyDock();
  syncBell();
  $("sb-quick")?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-skin-id]");
    if (b?.dataset.skinId) { W.skins?.apply(b.dataset.skinId); renderSkinSwatches(); }
  });
  // 수업 종 스위치는 교시 알람 설정 창에서도 바뀜 → 그 창이 닫힐 때 다시 맞춤
  const alarmModal = $("modal-alarm-settings");
  if (alarmModal) new MutationObserver(syncBell).observe(alarmModal, { attributes: true, attributeFilter: ["class"] });
  // 테마를 바꾸면(환경 설정 카드 포함) 빠른 설정의 테마 동그라미도
  new MutationObserver(renderSkinSwatches).observe(document.documentElement, { attributes: true, attributeFilter: ["data-skin"] });

  // Dock: 열려 있는 떠 있는 창
  const shown = (el: HTMLElement) => !el.classList.contains("hidden");
  watchRunning("floating-timer", "timer", shown);
  watchRunning("floating-noise-meter", "noise", shown);
  watchRunning("floating-nap", "nap", shown);
  watchRunning("floating-signal", "signal", shown);
  watchRunning("floating-popup-note", "popupnote", shown);
  watchRunning("floating-youtube", "youtube", shown);
  watchRunning("floating-score", "score", shown);
  watchRunning("floating-handin", "handin", shown);
  watchRunning("floating-mood", "mood", shown);
  watchRunning("floating-talk", "talk", shown);
  watchRunning("modal-lunch", "lunch", (el) => el.classList.contains("active"));

}

declare global {
  interface Window {
    shell: {
      toggleOverview: typeof toggleOverview; toggleQuick: typeof toggleQuick; toggleFocus: typeof toggleFocus; peekDock: typeof peekDock;
      setBoardMode: typeof setBoardMode; editDock: typeof editDock; settingsTab: typeof settingsTab; toggleBell: typeof toggleBell; toggleAutostart: typeof toggleAutostart; status: typeof computeStatus;
    };
  }
}
window.shell = { editDock, settingsTab, toggleOverview, toggleQuick, toggleFocus, peekDock, setBoardMode, toggleBell, toggleAutostart, status: computeStatus };
