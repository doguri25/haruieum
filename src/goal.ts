// ============================================================
// 우리 반 목표 온도계 (3.10.0) — '우리 반 목표' 위젯, 정하는 창 #modal-goal, 축하 화면 #goal-party
//  - 점수판에서 준 점수가 반 전체로 쌓여 온도계가 차오름. 누가 얼마나 모았는지는 보이지 않음
//  - 더한 점수만 셈: 뺀 점수로 온도가 내려가지 않고, 잘못 준 것을 되돌리거나 지우면 그만큼만 내려감. 점수판 초기화는 상관없음
//  - 모둠에 주면서 모둠원에게도 함께 준 점수는 한 번만 셈
//  - 저장: "sb.goal" { name 보상, target, got, src:"b"|"g"|"p", from 세기 시작한 때, past:[{ name, target, day }] }
// ============================================================
import { iso, showWidget } from "./duty";
import { everyone } from "./game-room";
import { play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import type { ScoreChange } from "./score";
import { storage } from "./storage";

const $ = (id: string) => document.getElementById(id);
const KEY = "sb.goal", MAX = 9990, PRIZE = ["자유 시간 10분", "운동장 놀이", "보드게임 시간", "영화 보기", "자리 마음대로 앉기", "숙제 없는 날"], TARGET = [50, 100, 200, 300, 500];
type Src = "b" | "g" | "p"; const SRC: Record<Src, string> = { b: "모둠과 개인 모두", g: "모둠 점수만", p: "개인 점수만" };
interface Goal { name: string; target: number; got: number; src: Src; from: number; past: Array<{ name: string; target: number; day: string }> }
const clamp = (v: unknown, a: number, b: number, or: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(b, Math.max(a, Math.round(Number(v)))) : or);
function load(): Goal {
  let s: Partial<Goal> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  return { name: typeof s.name === "string" ? s.name : "", target: clamp(s.target, 1, MAX, 100), got: clamp(s.got, 0, 99999, 0), from: Number(s.from) || 0, src: s.src && s.src in SRC ? s.src : "b", past: (Array.isArray(s.past) ? s.past : []).filter((x) => x && typeof x.name === "string").slice(-50) };
}
let st: Goal, party: Stage, since = 0;
const save = () => storage.setItem(KEY, JSON.stringify(st)), full = () => !!st.name && st.got >= st.target;

function add(v: number, hush = false) {
  if (!v || !st.name) return; const was = full(), half = st.got * 2 >= st.target; st.got = Math.max(0, st.got + v); save(); renderGoal(); renderEditor();
  if (hush) return; if (!was && full()) play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.14], [1319, 0.48, 0.45]]); else if (!half && st.got * 2 >= st.target) play([[659, 0, 0.12], [880, 0.12, 0.22]]);
}
/** 다른 활동(조용히 지키기)에서 온도계를 올림 (소리는 그 활동이). 목표를 정하지 않았으면 false (3.21.0) */
export function addGoal(v: number): boolean { if (!st?.name || v <= 0) return false; add(v, true); return true; }
export const goalName = () => st?.name ?? "";
/** 점수판의 바뀐 기록 한 줄이 온도계로는 몇 점인지 */
function worth({ sign, e }: ScoreChange) {
  if (e.v <= 0 || e.k === "x" || e.t < st.from) return 0; // 3.11.0: 목표를 정하기 전에 준 점수를 되돌려도 온도계는 그대로
  const who = e.k === "g" ? (st.src === "p" ? (e.m ?? []).length : e.ids.length) : st.src === "g" ? 0 : e.ids.length; return sign * who * e.v;
}

// ---------------------------------------------------------------- 위젯
export function renderGoal() {
  const body = $("sb-goal-body"); if (!body || !st) return;
  if (!st.name) { body.innerHTML = `<p class="sb-w-empty">점수가 모이면 온도계가 차오르고, 다 차면 함께 정한 보상을 받아요.</p><button type="button" class="sb-w-cta" data-act="open">목표 정하기</button>`; return; }
  const p = Math.min(1, st.got / st.target), left = st.target - st.got, done = full();
  // 다시 그리지 않고 고쳐야 차오르는 움직임이 이어짐
  if (!body.querySelector(".gl")) body.innerHTML = `<div class="gl"><p class="gl-name"><i data-lucide="gift"></i><b></b></p><div class="gl-tube" role="img"><i class="gl-bulb"></i><span class="gl-glass"><i class="gl-fill"></i><em></em><em></em><em></em></span></div><p class="gl-num"><b class="sb-num"></b><span></span><span></span></p><div class="gl-act"></div></div>`;
  const q = (s: string) => body.querySelector<HTMLElement>(s)!; q(".gl").classList.toggle("is-full", done); q(".gl-name b").textContent = st.name; q(".gl-fill").style.width = `${p * 100}%`; q(".gl-tube").setAttribute("aria-label", `목표 ${st.target}점 중 ${st.got}점`);
  q(".gl-num b").textContent = String(st.got); q(".gl-num span").textContent = `/ ${st.target}점`; q(".gl-num span + span").textContent = done ? "다 모았어요!" : `${left}점 남았어요`;
  const act = done ? "party" : "plus", box = q(".gl-act"); if (box.dataset.is !== act) { box.dataset.is = act; box.innerHTML = done ? `<button type="button" class="sb-w-btn sb-w-btn-primary" data-act="party"><i data-lucide="party-popper"></i>축하하기</button>` : [1, 5, 10].map((v) => `<button type="button" class="sb-w-btn" data-add="${v}" aria-label="반 전체에 ${v}점">+${v}</button>`).join(""); }
  icons();
}

// ---------------------------------------------------------------- 정하는 창
function renderEditor() {
  const m = $("modal-goal"), b = $("goal-main"); if (!m?.classList.contains("active") || !b) return; const f = (document.activeElement as HTMLElement)?.dataset;
  b.innerHTML = `<label class="gl-row" for="goal-name"><span>다 모으면</span><input id="goal-name" maxlength="24" value="${esc(st.name)}" placeholder="보상을 적거나 아래에서 골라요" autocomplete="off"></label>
    <div class="duty-add">${PRIZE.map((p) => `<button type="button" class="cr-pick" data-prize="${p}" aria-pressed="${p === st.name}">${p}</button>`).join("")}</div>
    <div class="gl-row"><span>목표 점수</span><span class="gl-in"><input id="goal-target" type="number" inputmode="numeric" min="1" max="${MAX}" value="${st.target}" aria-label="목표 점수">점</span><span class="duty-add">${TARGET.map((t) => `<button type="button" class="cr-pick" data-target="${t}" aria-pressed="${t === st.target}">${t}</button>`).join("")}</span></div>
    <div class="gl-row"><span>모으는 점수</span><span class="sb-fs-seg" role="group" aria-label="모으는 점수">${(Object.keys(SRC) as Src[]).map((k) => `<button type="button" data-src="${k}" aria-pressed="${k === st.src}">${SRC[k]}</button>`).join("")}</span></div>
    <div class="gl-row"><span>지금까지</span><span class="cr-step"><button type="button" data-fix="-10" aria-label="10점 빼기">−10</button><button type="button" data-fix="-1" aria-label="1점 빼기">−1</button><b>${st.got}점</b><button type="button" data-fix="1" aria-label="1점 더하기">+1</button><button type="button" data-fix="10" aria-label="10점 더하기">+10</button></span>${st.got ? `<button type="button" class="sb-w-btn" data-act="zero">처음부터</button>` : ""}</div>
    <p class="sb-we-help">점수판에서 주는 점수가 저절로 더해져요. 점수를 빼도 온도계는 내려가지 않아요.</p>
    ${st.past.length ? `<h3 class="cr-info">이룬 목표</h3><ul class="gl-past">${[...st.past].reverse().map((x) => `<li><b>${esc(x.name)}</b><span>${x.target}점</span><small>${(x.day ?? "").split("-").slice(1).map(Number).join("월 ")}일</small></li>`).join("")}</ul>` : ""}`;
  icons(); const k = f && ["prize", "target", "src", "fix", "act"].find((n) => f[n] !== undefined); if (k) b.querySelector<HTMLElement>(`[data-${k}="${f![k]}"]`)?.focus();
}
/** 글을 적는 동안에는 다시 그리지 않음 (적다가 바로 누른 단추가 사라지지 않게) */
const sync = () => $("goal-main")?.querySelectorAll<HTMLElement>("[data-prize], [data-target]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.prize ? b.dataset.prize === st.name : Number(b.dataset.target) === st.target)));
export function openGoal() { const m = $("modal-goal"); if (!m) return; m.classList.remove("closing"); m.classList.add("active"); renderEditor(); }
/** 정하는 창에서 고친 뒤: 처음 정했으면 위젯도 켬 */
function set(change: Partial<Goal>) { const first = !st.name; Object.assign(st, change); if ((first && st.name && !st.got) || change.src || change.got === 0) st.from = Date.now(); save(); if (first && st.name) showWidget("goal"); renderGoal(); renderEditor(); }

// ---------------------------------------------------------------- 축하
function cheer() { since = 0; party.open(); play([[523, 0, 0.16], [659, 0.14, 0.16], [784, 0.28, 0.16], [1047, 0.42, 0.2], [784, 0.62, 0.14], [1047, 0.76, 0.6]]); }
function finish(next: boolean) { if (full()) { st.past.push({ name: st.name, target: st.target, day: iso(new Date()) }); st.got = 0; st.from = Date.now(); st.name = next ? "" : st.name; save(); } party.close(); renderGoal(); if (next) openGoal(); }

export function initGoal() {
  st = load();
  party = new Stage("goal-party", "목표를 이뤘어요", {
    draw: (dt) => { since += dt; if (party.w) party.cheer(everyone().slice(0, 40), since); }, still: () => false, close: () => undefined, esc: () => party.close(), act: (b) => { if (b.dataset.do === "close") party.close(); else finish(b.dataset.do === "new"); },
    open: () => { party.ui.innerHTML = `<div class="gl-party"><p>${st.target}점을 다 모았어요!</p><h2>${esc(st.name)}</h2><div class="rc-row"><button type="button" class="rc-btn is-main" data-do="new">새 목표 정하기</button><button type="button" class="rc-btn" data-do="again">같은 목표로 한 번 더</button><button type="button" class="rc-btn" data-do="close">닫기</button></div></div>`; party.ui.querySelector<HTMLElement>("button")?.focus(); },
  });
  $("sb-goal-widget")?.addEventListener("click", (e) => { const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (!d) return; if (d.add) add(Number(d.add)); else if (d.act === "party") cheer(); else if (d.act === "open") openGoal(); });
  const m = $("goal-main"); m?.addEventListener("click", (e) => {
    const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (!d) return;
    if (d.prize) set({ name: d.prize }); else if (d.target) set({ target: Number(d.target) }); else if (d.src) set({ src: d.src as Src }); else if (d.fix) set({ got: Math.max(0, st.got + Number(d.fix)) }); else if (d.act === "zero") set({ got: 0 });
  });
  m?.addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t.id === "goal-name") { const first = !st.name; st.name = t.value.trim(); if (first && st.name && !st.got) st.from = Date.now(); save(); if (first && st.name) showWidget("goal"); renderGoal(); } else if (t.id === "goal-target" && Number(t.value) >= 1) { st.target = clamp(t.value, 1, MAX, st.target); save(); renderGoal(); } sync(); });
  m?.addEventListener("change", (e) => { const t = e.target as HTMLInputElement; if (t.id === "goal-target") t.value = String(st.target); });
  document.addEventListener("sb:score", (ev) => add((ev as CustomEvent<ScoreChange[]>).detail.reduce((a, c) => a + worth(c), 0)));
  renderGoal();
}
declare global { interface Window { goal: { open: typeof openGoal } } }
window.goal = { open: openGoal };
