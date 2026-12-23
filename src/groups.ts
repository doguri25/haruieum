// ============================================================
// 모둠 짜기 · 자리 바꾸기 (3.4.0) — 학생 명렬표(도구 설정)를 그대로 씀. 창: #modal-groups
//  - 섞을 때마다 여러 번 섞어 보고, 지난번 짝·모둠원·자리와 가장 덜 겹치는 것을 고름
//  - 두 사람을 차례로 누르면 서로 바뀜. 자리는 고정(움직이지 않음)·빈자리로 둘 수 있음
//  - 저장: "sb.groups" { count, groups:[{name, m:[번호]}] } · "sb.seats" { rows, cols, cells:[번호|0 빔|-1 안 씀], fixed:[칸] }
//    명렬표가 바뀌면 열 때 맞춤 (없어진 번호는 빼고, 새 번호는 빈 곳에)
// ============================================================
import { storage } from "./storage";

const W = window as any;
const $ = (id: string) => document.getElementById(id);
/** 이름이 차지하는 폭(글자 수). 칸보다 길 이름의 글자 크기를 정할 때 (3.19.3) */
export const wide = (s: string) => [...s].reduce((n, c) => n + (c.codePointAt(0)! > 0x2e7f ? 1 : 0.64), 0).toFixed(1);
export const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const icons = () => W.lucide?.createIcons();

export interface Student { n: number; name: string }
/** 명렬표에 이름이 있으면 이름 있는 번호만, 없으면 1번~인원수 (뽑기와 같은 규칙) */
export const roster = (): Student[] => W.getRoster?.() ?? [];
export const nameOf = (s: Student | undefined, n: number) => s?.name || `${n}번`;

function read<T>(key: string): T | null { try { return JSON.parse(storage.getItem(key) || "null") as T | null; } catch { return null; } }
const write = (key: string, v: unknown) => storage.setItem(key, JSON.stringify(v));
function shuffled<T>(a: T[]): T[] { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; }
/** 80번 만들어 보고 겹침(cost)이 가장 적은 것 */
function best<T>(make: () => T, cost: (t: T) => number): T {
  let out = make(), c = cost(out);
  for (let i = 0; i < 80 && c > 0; i++) { const t = make(), k = cost(t); if (k < c) { out = t; c = k; } }
  return out;
}

// ---------------------------------------------------------------- 모둠
export interface Group { name: string; m: number[] }
interface GroupState { count: number; groups: Group[] }
const G_KEY = "sb.groups", S_KEY = "sb.seats";

export function loadGroups(): GroupState {
  const list = roster().map((s) => s.n);
  const st = read<GroupState>(G_KEY);
  const count = Math.min(12, Math.max(2, Number(st?.count) || Math.ceil(list.length / 4) || 2));
  const groups = (Array.isArray(st?.groups) ? st!.groups : []).map((g, i) => ({ name: String(g?.name || `${i + 1}모둠`), m: (g?.m ?? []).filter((n) => list.includes(n)) }));
  // 새 학생은 가장 작은 모둠에. 정한 곳을 바로 적어 두어, 다른 학생이 전학 가도 옮겨 다니지 않게 (3.16.0). 지금 명렬표에 없는 번호도 지우지 않음
  let put = false; if (groups.length) for (const n of list) if (!groups.some((g) => g.m.includes(n))) { const at = groups.reduce((a, b, i) => (b.m.length < groups[a].m.length ? i : a), 0); groups[at].m.push(n); (st!.groups[at].m ??= []).push(n); put = true; }
  if (put && roster().some((s) => s.name)) write(G_KEY, st); // 이름 없이 번호만 쓸 때는 인원을 고치는 중일 수 있어 적지 않음
  return { count, groups };
}
const pairs = (gs: number[][]) => { const s = new Set<string>(); for (const g of gs) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) s.add([g[i], g[j]].sort((a, b) => a - b).join("-")); return s; };

export function shuffleGroups() {
  const st = loadGroups(), list = roster().map((s) => s.n), old = pairs(st.groups.map((g) => g.m));
  const made = best(() => { const g: number[][] = Array.from({ length: st.count }, () => []); shuffled(list).forEach((n, i) => g[i % st.count].push(n)); return g; },
    (g) => [...pairs(g)].filter((p) => old.has(p)).length);
  st.groups = made.map((m, i) => ({ name: st.groups[i]?.name || `${i + 1}모둠`, m: m.sort((a, b) => a - b) }));
  saveGroups(st);
}
function saveGroups(st: GroupState) { write(G_KEY, st); document.dispatchEvent(new CustomEvent("sb:groups")); }

// ---------------------------------------------------------------- 자리
interface Seats { rows: number; cols: number; cells: number[]; fixed: number[] }
const usable = (s: Seats) => s.cells.filter((c) => c !== -1).length;

function fitSeats(s: Seats, list: number[]): Seats {
  s.cells = s.cells.map((c) => (c > 0 && !list.includes(c) ? 0 : c)); s.fixed = s.fixed.filter((i) => s.cells[i] > 0); // 전학 간 학생의 고정은 풀어, 새로 앉는 학생이 고정되지 않게
  while (usable(s) < list.length) { s.cells.push(...Array(s.cols).fill(0)); s.rows++; }
  for (const n of list) if (!s.cells.includes(n)) s.cells[s.cells.indexOf(0)] = n;
  return s;
}
export function loadSeats(): Seats {
  const list = roster().map((s) => s.n), st = read<Seats>(S_KEY);
  const ok = st && st.rows > 0 && st.cols > 0 && Array.isArray(st.cells) && st.cells.length === st.rows * st.cols;
  const s: Seats = ok ? { ...st, fixed: Array.isArray(st.fixed) ? st.fixed : [] } : { cols: 6, rows: Math.max(1, Math.ceil(list.length / 6)), cells: [], fixed: [] };
  if (!ok) s.cells = Array(s.rows * s.cols).fill(0);
  const was = s.cells.join(); fitSeats(s, list);
  if (ok && s.cells.join() !== was && list.some((n) => !st!.cells.includes(n)) && roster().some((x) => x.name)) write(S_KEY, s); // 새 학생이 앉은 자리를 적어 둠
  return s;
}
function resizeSeats(dr: number, dc: number) {
  const s = loadSeats(), rows = Math.min(Math.max(10, s.rows), Math.max(1, s.rows + dr)), cols = Math.min(10, Math.max(2, s.cols + dc));
  const at = (r: number, c: number) => (r < s.rows && c < s.cols ? r * s.cols + c : -1);
  const n: Seats = { rows, cols, cells: [], fixed: [] };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = at(r, c); n.cells.push(i < 0 ? 0 : s.cells[i]); if (s.fixed.includes(i)) n.fixed.push(r * cols + c); }
  fitSeats(n, roster().map((x) => x.n)); if (dr < 0 && n.rows >= s.rows) return; // 3.11.0: 줄일 수 없을 때 자리와 고정이 흐트러지지 않게
  write(S_KEY, n);
}
const neighbours = (s: Seats) => { const o = new Set<string>(); s.cells.forEach((a, i) => { const b = s.cells[i + 1]; if ((i + 1) % s.cols && a > 0 && b > 0) o.add([a, b].sort((x, y) => x - y).join("-")); }); return o; };
export function shuffleSeats() {
  const s = loadSeats(), old = [...s.cells], oldN = neighbours(s);
  const free = s.cells.map((c, i) => (c !== -1 && !s.fixed.includes(i) ? i : -1)).filter((i) => i >= 0);
  const kids = free.map((i) => s.cells[i]).filter((c) => c > 0);
  const made = best(() => { const cells = [...s.cells]; const mix = shuffled(kids); free.forEach((i, k) => { cells[i] = mix[k] ?? 0; }); return { ...s, cells }; },
    (t) => t.cells.filter((c, i) => c > 0 && c === old[i] && !s.fixed.includes(i)).length * 3 + [...neighbours(t)].filter((p) => oldN.has(p)).length);
  write(S_KEY, made);
}

// ---------------------------------------------------------------- 창
let tab: "group" | "seat" = "group", sel = 0, mode: "swap" | "fix" | "off" = "swap", flip = false, pop = false;
const who = () => { const m = new Map(roster().map((s) => [s.n, s])); return (n: number) => `<small>${n}</small><b>${esc(nameOf(m.get(n), n))}</b>`; };
const stepper = (act: string, label: string, value: string | number) => `<span class="cr-step" role="group" aria-label="${label}"><span>${label}</span><button type="button" data-act="${act}-" aria-label="${label} 줄이기"><i data-lucide="minus"></i></button><b>${value}</b><button type="button" data-act="${act}+" aria-label="${label} 늘리기"><i data-lucide="plus"></i></button></span>`;
function note(t: string) { const n = $("cr-note"); if (n) n.textContent = t; }

function render() {
  const body = $("cr-body"), bar = $("cr-bar"); if (!body || !bar) return;
  document.querySelectorAll<HTMLElement>("#modal-groups [data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === tab)));
  const list = roster(), w = who(), anim = pop ? " is-pop" : ""; pop = false;
  if (tab === "group") {
    const st = loadGroups();
    bar.innerHTML = stepper("count", "모둠 수", st.count) + `<span class="cr-info">${list.length}명 · 한 모둠에 ${Math.floor(list.length / st.count)}${list.length % st.count ? `~${Math.ceil(list.length / st.count)}` : ""}명</span>`;
    body.innerHTML = !st.groups.length ? `<p class="cr-empty">모둠 수를 정하고 <b>섞기</b>를 누르면 모둠이 짜여요.<br>학생 이름은 도구 설정의 학생 명렬표에서 가져와요.</p>`
      : `<div class="cr-groups${anim}">${st.groups.map((g, i) => `<section class="cr-group" data-g="${i}"><input class="cr-gname" value="${esc(g.name)}" maxlength="12" aria-label="${i + 1}번째 모둠 이름"><div class="cr-chips">${g.m.map((n) => `<button type="button" class="cr-chip" data-n="${n}" aria-pressed="${n === sel}">${w(n)}</button>`).join("")}</div>${sel && !g.m.includes(sel) ? `<button type="button" class="cr-here" data-act="move">여기로 옮기기</button>` : ""}</section>`).join("")}</div>`;
    note(!st.groups.length ? "" : st.count !== st.groups.length ? `섞기를 누르면 ${st.count}모둠으로 다시 짜요.` : sel ? "바꿀 사람을 누르거나, 옮길 모둠의 '여기로 옮기기'를 누르세요." : "두 사람을 차례로 누르면 서로 바뀌어요.");
  } else {
    const s = loadSeats(); const seg = (m: string, t: string) => `<button type="button" data-mode="${m}" aria-pressed="${mode === m}">${t}</button>`;
    bar.innerHTML = stepper("cols", "가로", s.cols) + stepper("rows", "세로", s.rows) + `<span class="sb-fs-seg cr-mode" role="group" aria-label="자리를 누르면">${seg("swap", "바꾸기")}${seg("fix", "고정")}${seg("off", "빈자리")}</span><button type="button" class="sb-w-btn" data-act="flip" aria-pressed="${flip}"><i data-lucide="flip-vertical-2"></i>교탁에서 보기</button>`;
    const cells = s.cells.map((c, i) => c === -1 ? `<button type="button" class="cr-seat is-off" data-i="${i}" aria-label="안 쓰는 자리"></button>`
      : `<button type="button" class="cr-seat${c ? "" : " is-empty"}${s.fixed.includes(i) ? " is-fixed" : ""}" data-i="${i}" aria-pressed="${sel === i + 1}">${c ? w(c) : "<span>빈 자리</span>"}${s.fixed.includes(i) ? `<i data-lucide="pin" class="cr-pin" aria-label="고정"></i>` : ""}</button>`);
    body.innerHTML = `<div class="cr-room${flip ? " is-flip" : ""}"><div class="cr-front">칠판</div><div class="cr-seats${anim}" style="grid-template-columns:repeat(${s.cols},minmax(0,1fr))">${(flip ? cells.reverse() : cells).join("")}</div></div>`;
    note(mode === "fix" ? "누른 자리는 섞어도 움직이지 않아요." : mode === "off" ? "누른 자리는 쓰지 않아요. 다시 누르면 돌아와요." : "두 자리를 차례로 누르면 서로 바뀌어요.");
  }
  ($("cr-insert") as HTMLButtonElement).disabled = tab === "group" && !loadGroups().groups.length;
  icons();
}

function onClick(e: Event) {
  const t = e.target as HTMLElement, b = t.closest<HTMLElement>("button"); if (!b) return;
  const act = b.dataset.act;
  if (b.dataset.tab) { tab = b.dataset.tab as typeof tab; sel = 0; }
  else if (b.dataset.mode) { mode = b.dataset.mode as typeof mode; sel = 0; }
  else if (act === "count-" || act === "count+") { const st = loadGroups(); st.count = Math.min(12, Math.max(2, st.count + (act === "count+" ? 1 : -1))); saveGroups(st); }
  else if (act === "rows-" || act === "rows+") {
    const before = loadSeats().rows; resizeSeats(act === "rows+" ? 1 : -1, 0); sel = 0;
    if (act === "rows-" && loadSeats().rows === before) { render(); note(`${roster().length}명이 앉아야 해서 더 줄일 수 없어요.`); return; }
  }
  else if (act === "cols-" || act === "cols+") { resizeSeats(0, act === "cols+" ? 1 : -1); sel = 0; }
  else if (act === "flip") flip = !flip;
  else if (act === "shuffle") { sel = 0; pop = true; if (tab === "group") shuffleGroups(); else shuffleSeats(); }
  else if (act === "insert") { insertToBoard(); return; }
  else if (act === "move") { const st = loadGroups(), g = Number(b.closest<HTMLElement>("[data-g]")!.dataset.g); st.groups.forEach((x) => { x.m = x.m.filter((n) => n !== sel); }); st.groups[g].m.push(sel); st.groups[g].m.sort((x, y) => x - y); sel = 0; saveGroups(st); }
  else if (b.dataset.n) {
    const n = Number(b.dataset.n);
    if (!sel || sel === n) sel = sel === n ? 0 : n;
    else { const st = loadGroups(); st.groups.forEach((g) => { g.m = g.m.map((x) => (x === sel ? n : x === n ? sel : x)).sort((x, y) => x - y); }); sel = 0; saveGroups(st); }
  } else if (b.dataset.i) {
    const i = Number(b.dataset.i), s = loadSeats();
    if (mode === "fix") { if (s.cells[i] > 0) s.fixed = s.fixed.includes(i) ? s.fixed.filter((x) => x !== i) : [...s.fixed, i]; write(S_KEY, s); }
    else if (mode === "off") {
      if (s.cells[i] === -1) s.cells[i] = 0;
      else { const kid = s.cells[i], spare = s.cells.findIndex((c, k) => c === 0 && k !== i); if (kid && spare < 0) { note("앉을 자리가 모자라요. 가로나 세로를 먼저 늘려 주세요."); return; } s.cells[i] = -1; s.fixed = s.fixed.filter((x) => x !== i); if (kid) s.cells[spare] = kid; }
      write(S_KEY, s);
    } else if (s.cells[i] !== -1) {
      if (!sel || sel === i + 1) sel = sel === i + 1 ? 0 : i + 1;
      else { const j = sel - 1; [s.cells[i], s.cells[j]] = [s.cells[j], s.cells[i]]; s.fixed = s.fixed.filter((x) => s.cells[x] > 0); sel = 0; write(S_KEY, s); }
    }
  } else return;
  render();
}

function insertToBoard() {
  const w = new Map(roster().map((s) => [s.n, s])), nm = (n: number) => esc(nameOf(w.get(n), n));
  const cell = (h: string) => `<td><p>${h}</p></td>`; let html: string;
  if (tab === "group") { const g = loadGroups().groups; html = `<p><strong>모둠</strong></p><table><tbody>${g.map((x) => `<tr>${cell(`<strong>${esc(x.name)}</strong>`)}${`<td colspan="3"><p>${x.m.map(nm).join(", ")}</p></td>`}</tr>`).join("")}</tbody></table>`; }
  else { const s = loadSeats(); let cells = s.cells.map((c) => (c > 0 ? nm(c) : "")); if (flip) cells = cells.reverse(); const rows = Array.from({ length: s.rows }, (_, r) => `<tr>${cells.slice(r * s.cols, (r + 1) * s.cols).map(cell).join("")}</tr>`); html = `<p><strong>자리 배치 (${flip ? "아래쪽이" : "위쪽이"} 칠판)</strong></p><table><tbody>${rows.join("")}</tbody></table>`; }
  W.closeModal("modal-groups"); window.boardEditor.appendHTML(html);
}

export function openGroups(t: "group" | "seat" = tab) { tab = t; sel = 0; mode = "swap"; render(); const m = $("modal-groups"); m?.classList.remove("closing"); m?.classList.add("active"); }

export function initGroups() {
  const m = $("modal-groups"); if (!m) return;
  m.addEventListener("click", onClick);
  m.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (!i.classList.contains("cr-gname")) return; const st = loadGroups(), g = Number(i.closest<HTMLElement>("[data-g]")!.dataset.g); const base = i.value.trim() || `${g + 1}모둠`, used = st.groups.filter((_, k) => k !== g).map((x) => x.name); let v = base; for (let k = 2; used.includes(v); k++) v = `${base} ${k}`; // 같은 이름이 둘이면 점수 기록이 한 모둠으로 합쳐짐
    st.groups[g].name = v; i.value = st.groups[g].name; saveGroups(st); });
}
declare global { interface Window { classGroups: { open: typeof openGroups } } }
window.classGroups = { open: openGroups };
