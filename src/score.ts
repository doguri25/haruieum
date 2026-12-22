// ============================================================
// 점수판 (3.4.0) — 떠 있는 창 #floating-score. '모둠' 과 '개인' 두 칸
//  - 모둠 이름·모둠원은 모둠 짜기(sb.groups)에서, 학생은 명렬표에서. 모둠을 짜지 않았으면 모둠 수만 정해서 씀
//  - 카드를 누르면 더하고 − 를 누르면 뺌. 점수 단위 1·5·10. 되돌리기는 초기화도 되돌림 (앱을 켜 둔 동안 50번까지)
//  - 저장: "sb.scores" { g:{모둠 순서:점수}, p:{번호:점수}, step, tab, sort, gn }
// ============================================================
import { esc, icons, loadGroups, nameOf, roster } from "./groups";
import { storage } from "./storage";

const W = window as any;
const $ = (id: string) => document.getElementById(id);
const KEY = "sb.scores", STEPS = [1, 5, 10];
type Tab = "g" | "p";
interface State { g: Record<string, number>; p: Record<string, number>; step: number; tab: Tab; sort: "no" | "score"; gn: number }

function load(): State {
  let s: Partial<State> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const num = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as object).filter(([, v]) => Number.isFinite(v))) as Record<string, number>;
  return { g: num(s.g), p: num(s.p), step: STEPS.includes(s.step!) ? s.step! : 1, tab: s.tab === "p" ? "p" : "g", sort: s.sort === "score" ? "score" : "no", gn: Math.min(12, Math.max(2, Number(s.gn) || 6)) };
}
let st: State; const past: Array<Pick<State, "g" | "p">> = [];
const save = () => storage.setItem(KEY, JSON.stringify(st));
const remember = () => { past.push({ g: { ...st.g }, p: { ...st.p } }); if (past.length > 50) past.shift(); };

let bumped = "";
function render() {
  const box = $("score-body"); if (!box) return;
  const kids = roster(), by = new Map(kids.map((k) => [k.n, k])), groups = loadGroups().groups, isG = st.tab === "g";
  document.querySelectorAll<HTMLElement>("#floating-score [data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === st.tab)));
  document.querySelectorAll<HTMLElement>("#floating-score [data-step]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.step) === st.step)));
  ($("score-undo") as HTMLButtonElement).disabled = !past.length;
  $("score-race")!.hidden = isG;
  const sort = $("score-sort")!; sort.hidden = isG; sort.textContent = st.sort === "no" ? "점수순으로" : "번호순으로";
  $("score-gn")!.hidden = !isG || groups.length > 0; $("score-gn-val")!.textContent = String(st.gn);
  const rows = isG
    ? (groups.length ? groups : Array.from({ length: st.gn }, (_, i) => ({ name: `${i + 1}모둠`, m: [] as number[] }))).map((g, i) => ({ id: String(i), name: g.name, v: st.g[i] ?? 0, sub: g.m.map((n) => nameOf(by.get(n), n)).join(" "), own: g.m.reduce((a, n) => a + (st.p[n] ?? 0), 0) }))
    : kids.map((k) => ({ id: String(k.n), name: nameOf(k, k.n), v: st.p[k.n] ?? 0, sub: k.name ? `${k.n}번` : "", own: 0 }));
  if (!isG && st.sort === "score") rows.sort((a, b) => b.v - a.v || Number(a.id) - Number(b.id));
  const top = Math.max(...rows.map((r) => r.v), 0);
  box.className = `score-grid ${isG ? "is-group" : "is-person"}`;
  box.innerHTML = rows.map((r) => `<div class="score-card${top > 0 && r.v === top ? " is-top" : ""}${bumped === st.tab + r.id ? " is-bump" : ""}" data-id="${r.id}"><button type="button" class="score-add" data-d="1" aria-label="${esc(r.name)} ${st.step}점 더하기 (지금 ${r.v}점)"><b class="score-name">${esc(r.name)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ""}<span class="score-num sb-num">${r.v}</span>${r.own ? `<small class="score-own">개인 점수 합 ${r.own}</small>` : ""}</button><button type="button" class="score-sub" data-d="-1" aria-label="${esc(r.name)} ${st.step}점 빼기"><i data-lucide="minus"></i></button></div>`).join("");
  bumped = ""; icons();
}

/** 학생 번호 → 개인 점수 (달리기 시합에서 씀) */
export const personScore = (n: number) => st?.p[n] ?? 0;
/** 게임에서 얻은 점수를 한꺼번에 개인 점수에 (점수판의 되돌리기로 되돌릴 수 있음) */
export function addPerson(d: Record<number, number>) {
  remember(); for (const [n, v] of Object.entries(d)) { st.p[n] = (st.p[n] ?? 0) + v; if (!st.p[n]) delete st.p[n]; } save();
  if (!$("floating-score")?.classList.contains("hidden")) render();
}

export function toggleScore(force?: boolean) {
  const el = $("floating-score"); if (!el) return;
  const open = force ?? el.classList.contains("hidden");
  if (open) render();
  el.classList.toggle("hidden", !open); el.classList.toggle("flex", open);
}

export function initScore() {
  const el = $("floating-score"); if (!el) return;
  st = load();
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return;
    if (b.dataset.d) { const id = b.closest<HTMLElement>("[data-id]")!.dataset.id!; remember(); const o = st[st.tab]; o[id] = (o[id] ?? 0) + st.step * Number(b.dataset.d); if (!o[id]) delete o[id]; bumped = st.tab + id; }
    else if (b.dataset.tab) st.tab = b.dataset.tab as Tab;
    else if (b.dataset.step) st.step = Number(b.dataset.step);
    else if (b.dataset.gn) st.gn = Math.min(12, Math.max(2, st.gn + Number(b.dataset.gn)));
    else if (b.id === "score-sort") st.sort = st.sort === "no" ? "score" : "no";
    else if (b.id === "score-undo") { const p = past.pop(); if (p) { st.g = p.g; st.p = p.p; } }
    else if (b.id === "score-reset") { if (!Object.keys(st[st.tab]).length) return; remember(); st[st.tab] = {}; }
    else return;
    save(); render();
  });
  const again = () => { if (!el.classList.contains("hidden")) render(); };
  document.addEventListener("sb:groups", again); document.addEventListener("sb:roster", again);
}
declare global { interface Window { score: { toggle: typeof toggleScore } } }
window.score = { toggle: toggleScore };
void W;
