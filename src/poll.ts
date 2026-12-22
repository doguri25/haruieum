// ============================================================
// 투표·의견 모으기 (3.10.0) — 화면 전체 창 #poll
//  - 학생: QR 로 들어와 자기 기기에서 보기를 고르면 칠판의 막대가 바로 자람 (방 game-room.ts, 신호 game-proto.ts, 학생 화면 student/poll.ts)
//  - 칠판에서: 인터넷 없이, 손 든 수만큼 막대를 눌러 셈
//  - 비밀 투표가 기본: 누가 무엇을 골랐는지는 '누가 골랐는지 보이기' 를 켰을 때만. 인터넷에는 번호와 고른 보기 번호만 오감
//  - 투표가 끝나도 방은 그대로 → 다음 질문을 QR 없이 이어서. 창을 닫으면 방도 닫음
//  - 저장: "sb.poll" { mode, hide, who, cur, list:[{ id, t 질문, o:[보기], multi }] }
// ============================================================
import { askConfirm } from "./confirm";
import { uid } from "./duty";
import { packPoll, pickOf, POLL_COLOR, POLL_INK, POLL_MAX, POLL_SETS } from "./game-proto";
import { everyone, GameRoom, type Kid, quitButton } from "./game-room";
import { play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { storage } from "./storage";

const W = window as any, KEY = "sb.poll", KEEP = 30;
interface Ask { id: string; t: string; o: string[]; multi: boolean }
interface Save { mode: "phone" | "wall"; hide: boolean; who: boolean; cur: string; list: Ask[] }
const PRESET: Array<[number, string]> = [[1, "찬성·반대"], [2, "찬성·반대·모름"], [3, "이해했나요"], [4, "오늘 기분"], [5, "예·아니요"]];
const fresh = (): Ask => ({ id: uid(), t: "", o: ["", ""], multi: false });
function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const list = (Array.isArray(s.list) ? s.list : []).filter((q) => q && q.id && q.id !== "council" && Array.isArray(q.o)).map((q) => ({ id: String(q.id), t: String(q.t ?? ""), o: q.o.map(String).slice(0, POLL_MAX), multi: q.multi === true })); list.forEach((q) => { while (q.o.length < 2) q.o.push(""); });
  if (!list.length) list.push({ id: uid(), t: "", o: [...POLL_SETS[1]], multi: false }); return { mode: s.mode === "wall" ? "wall" : "phone", hide: s.hide === true, who: s.who === true, cur: list.some((q) => q.id === s.cur) ? s.cur! : list[0].id, list };
}
/** 다른 화면(학급 회의)이 맡긴 투표: 끝나면 표 수를 돌려줌 */
let back: ((votes: number[] | null) => void) | null = null, /** 마감한 뒤 준비 화면으로 간 회의 투표의 표 */ told: number[] | null = null, mode0: Save["mode"] = "phone";
type Phase = "setup" | "lobby" | "open" | "shut";
let g: Stage, ui: HTMLElement, room: GameRoom, st: Save, phase: Phase = "setup", ask: Ask, voters: Kid[] = [], picks = new Map<number, number>(), seats = new Map<string, number>(), hands: number[] = [], round = 0, sure = "", shutAt = 0;
const wall = () => st.mode === "wall", cur = () => st.list.find((q) => q.id === st.cur)!, save = () => storage.setItem(KEY, JSON.stringify(st));
const go = (p: Phase) => { phase = p; g.phase = p; };
/** 학생 기기에도 글이 있는 보기 묶음이면 그 번호, 아니면 0 */
const kindOf = (q: Ask) => Math.max(0, POLL_SETS.findIndex((k, i) => i > 0 && k.length === q.o.length && k.every((t, j) => t === q.o[j].trim())));
const word = (q: Ask, i: number) => q.o[i].trim() || `${i + 1}번`;
const badge = (i: number) => `<i class="pl-no" style="background:${POLL_COLOR[i]};color:${POLL_INK[i]}" aria-hidden="true">${i + 1}</i>`;

// ---------------------------------------------------------------- 준비
function setup() {
  go("setup"); const q = cur(), n = room.code ? room.joined().length : 0, sw = (k: string, on: boolean, t: string) => `<button type="button" class="rc-opt" data-do="${k}" role="switch" aria-checked="${on}">${t}<i class="rc-sw" aria-hidden="true"></i></button>`, top = ui.querySelector(".ox-sets")?.scrollTop ?? 0;
  ui.innerHTML = `<div class="rc-sheet pl-setup"><div class="rc-head"><h2>투표·의견 모으기</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="투표 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes"><button type="button" data-mode="phone" aria-pressed="${!wall()}"><b>QR로 각자 투표</b><span>학생이 자기 기기로 골라요</span></button><button type="button" data-mode="wall" aria-pressed="${wall()}"><b>손 들어 투표</b><span>손 든 수만큼 칠판을 눌러요</span></button>
      <div class="rc-opts">${sw("multi", q.multi, "여러 개 고르기")}${wall() ? "" : sw("hide", st.hide, "마감할 때까지 결과 가리기") + sw("who", st.who, "누가 골랐는지 보이기")}</div></div>
    <div class="ox-work"><div class="ox-sets" role="group" aria-label="질문 고르기"><button type="button" class="ox-new" data-do="newask"><i data-lucide="plus"></i>새 질문</button>${st.list.map((x) => `<button type="button" data-ask="${x.id}" aria-pressed="${x === q}"><b>${esc(x.t.trim() || "(질문 없음)")}</b><small>${esc(x.o.map((_, i) => word(x, i)).join(", "))}</small></button>`).join("")}</div>
      <div class="ox-edit"><div class="ox-bar"><textarea class="pl-ask" rows="2" maxlength="120" placeholder="무엇을 물어볼까요? (예: 체험학습은 어디로 갈까요?)" aria-label="질문">${esc(q.t)}</textarea>${st.list.length > 1 || q.t.trim() ? `<button type="button" class="ox-del${sure === "ask" ? " is-sure" : ""}" data-do="delask" aria-label="이 질문 지우기">${sure === "ask" ? "지우기" : `<i data-lucide="trash-2"></i>`}</button>` : ""}</div>
        <ol class="pl-opts">${q.o.map((o, i) => `<li>${badge(i)}<input data-o="${i}" maxlength="40" value="${esc(o)}" placeholder="${i + 1}번 보기" aria-label="${i + 1}번 보기" autocomplete="off">${q.o.length > 2 ? `<button type="button" class="ox-del" data-delo="${i}" aria-label="${i + 1}번 보기 지우기"><i data-lucide="x"></i></button>` : ""}</li>`).join("")}${q.o.length < POLL_MAX ? `<li class="is-add"><button type="button" class="rc-btn" data-do="addo"><i data-lucide="plus"></i>보기 추가</button></li>` : ""}</ol>
        <div class="pl-foot"><div class="pl-sets"><span>자주 쓰는 보기</span>${PRESET.map(([k, t]) => `<button type="button" class="rc-btn" data-set="${k}" aria-pressed="${kindOf(q) === k}">${t}</button>`).join("")}</div>${n && !wall() ? `<button type="button" class="rc-btn" data-do="lobby"><i data-lucide="qr-code"></i>QR 다시 보기</button>` : ""}<button type="button" class="rc-go" data-do="${n && !wall() ? "netgo" : "go"}"><b>${wall() || n ? "투표 시작!" : "QR 띄우기"}</b><small>${wall() ? `보기 ${q.o.length}개` : n ? `${n}명이 들어와 있어요` : "학생이 찍고 들어와요"}</small></button></div></div></div></div>`;
  icons(); ui.querySelector(".ox-sets")!.scrollTop = top;
}
/** 글을 고치는 동안에는 다시 그리지 않고 딸린 것만 */
function typed(e: Event) {
  const t = e.target as HTMLInputElement, q = cur(); if (t.classList.contains("pl-ask")) q.t = t.value.replace(/\n/g, " "); else if (t.dataset.o) q.o[Number(t.dataset.o)] = t.value; else return; save();
  const b = ui.querySelector(`[data-ask="${q.id}"]`); if (b) { b.querySelector("b")!.textContent = q.t.trim() || "(질문 없음)"; b.querySelector("small")!.textContent = q.o.map((_, i) => word(q, i)).join(", "); } const k = kindOf(q); ui.querySelectorAll<HTMLElement>("[data-set]").forEach((x) => x.setAttribute("aria-pressed", String(Number(x.dataset.set) === k)));
}

// ---------------------------------------------------------------- 투표
const sign = (stage: "wait" | "open" | "shut") => packPoll({ stage, kind: kindOf(ask), multi: ask.multi, n: ask.o.length });
function signal() { if (!wall() && room.code) void room.send({ r: round, p: "go", seed: sign(phase === "open" ? "open" : "shut"), go: 0, b: Object.fromEntries(voters.map((v) => [v.n, 1])) }).catch(() => undefined); }
function begin() {
  const q = cur(); ask = { ...q, t: q.t.trim(), o: [...q.o] }; st.list = [q, ...st.list.filter((x) => x !== q)].slice(0, KEEP); save(); picks = new Map(); seats = new Map(); hands = ask.o.map(() => 0); voters = wall() ? [] : room.joined(); if (!wall()) round = room.next(); go("open"); signal(); play([[784, 0, 0.12], [1047, 0.12, 0.2]]);
  ui.innerHTML = `<div class="rc-sheet pl-live"><div class="pl-top">${quitButton("setup", "그만하기")}<span class="pl-say" role="status"></span>${wall() ? "" : `<span class="pl-code">방 번호 <b>${room.code.slice(0, 3)} ${room.code.slice(3)}</b></span>`}</div>
    <h2 class="pl-q">${esc(ask.t || "골라 주세요")}</h2>
    <ol class="pl-bars" style="--k:${ask.o.length}">${ask.o.map((_, i) => `<li data-i="${i}"><div class="pl-name">${badge(i)}<b>${esc(word(ask, i))}</b><em hidden><i data-lucide="crown"></i>가장 많아요</em></div><div class="pl-row">${wall() ? `<button type="button" class="pl-step" data-hand="-${i}" aria-label="${esc(word(ask, i))} 한 명 빼기"><i data-lucide="minus"></i></button>` : ""}<div class="pl-track"><i style="background:${POLL_COLOR[i]}"></i><span class="pl-val"></span></div>${wall() ? `<button type="button" class="pl-step is-plus" data-hand="+${i}" aria-label="${esc(word(ask, i))} 한 명 더하기"><i data-lucide="plus"></i></button>` : ""}</div><p class="pl-who"></p></li>`).join("")}</ol><div class="pl-acts"></div></div>`;
  acts(); count(); fit();
}
function acts() {
  ui.querySelector(".pl-acts")!.innerHTML = phase === "open" ? `<button type="button" class="rc-btn is-main" data-do="shut">마감하기</button>` : back ? `<button type="button" class="rc-btn" data-do="again">다시 투표</button>${wall() ? "" : `<button type="button" class="rc-btn" data-do="reopen">더 받기</button>`}<button type="button" class="rc-btn is-main" data-do="close">결과를 가지고 회의로</button>` : `<button type="button" class="rc-btn" data-do="board"><i data-lucide="clipboard-pen"></i>결과를 판서에 넣기</button><button type="button" class="rc-btn" data-do="again">다시 투표</button>${wall() ? "" : `<button type="button" class="rc-btn" data-do="reopen">더 받기</button>`}<button type="button" class="rc-btn is-main" data-do="setup">다음 질문</button>`;
  icons(); ui.querySelector<HTMLElement>(".pl-acts .is-main")?.focus({ preventScroll: true });
}
const tally = () => (wall() ? hands : ask.o.map((_, i) => [...picks.values()].filter((m) => m & (1 << i)).length));
/** 표를 낸 사람 수. 비율은 이것으로 나눔 (여러 개 고르기면 비율의 합이 100을 넘음) */
const cast = () => (wall() ? (ask.multi ? Math.max(1, ...hands) : hands.reduce((a, b) => a + b, 0)) : [...picks.values()].filter(Boolean).length);
function count() {
  const v = tally(), n = cast(), all = voters.length, most = Math.max(...v), shut = phase === "shut", veil = st.hide && !wall() && !shut, box = ui.querySelector(".pl-bars"); if (!box) return;
  // 막대 길이의 기준을 넉넉히 잡아, 한 명이 더 고를 때마다 다른 막대가 줄어 보이지 않게
  const full = Math.max(5, all * 0.6, most * 1.08); box.classList.toggle("is-veil", veil); box.classList.toggle("is-shut", shut);
  v.forEach((k, i) => {
    const li = box.children[i], val = li.querySelector<HTMLElement>(".pl-val")!, bar = li.querySelector<HTMLElement>(".pl-track > i")!, pct = n && !(wall() && ask.multi) ? ` <small>${Math.round((k / n) * 100)}%</small>` : ""; bar.style.width = veil ? "0" : `${(k / full) * 100}%`; val.innerHTML = veil ? "" : `${k}명${pct}`; val.style.left = veil ? "0" : `${(k / full) * 100}%`;
    li.classList.toggle("is-top", shut && k > 0 && k === most); (li.querySelector("em") as HTMLElement).hidden = !(shut && k > 0 && k === most); const minus = li.querySelector<HTMLButtonElement>('[data-hand^="-"]'); if (minus) minus.disabled = !k || shut; const plus = li.querySelector<HTMLButtonElement>('[data-hand^="+"]'); if (plus) plus.disabled = shut;
    li.querySelector(".pl-who")!.textContent = st.who && !wall() && !veil ? voters.filter((x) => (picks.get(x.n) ?? 0) & (1 << i)).map((x) => x.name).join(", ") : "";
  });
  const say = wall() ? (shut ? `모두 ${v.reduce((a, b) => a + b, 0)}표` : ask.multi ? "여러 번 손 들어도 돼요" : `지금까지 ${n}명`) : shut ? `${n}명이 골랐어요` : `${all}명 중 <b>${n}명</b> 골랐어요${ask.multi ? ". 여러 개 고를 수 있어요" : ""}`, s = ui.querySelector(".pl-say")!; if (s.innerHTML !== say) s.innerHTML = say; ui.querySelector(".pl-live")!.classList.toggle("is-all", !wall() && !shut && all > 0 && n === all);
}
/** 놀이 중에 방이 바뀜: 늦게 온 학생을 넣고, 고른 것을 받아 셈. 마감하고 잠깐(늦게 도착한 것)까지만 */
function absorb() {
  if (wall() || (phase !== "open" && !(phase === "shut" && Date.now() - shutAt < 1000))) return;
  const late = phase === "open" ? room.joined().filter((k) => !voters.some((v) => v.n === k.n)) : []; if (late.length) { voters = [...voters, ...late].sort((a, b) => a.n - b.n); signal(); }
  for (const j of room.joined()) { const was = seats.get(j.uid!); if (was && was !== j.n) picks.delete(was); seats.set(j.uid!, j.n); } // 번호를 바꿔 앉은 기기는 앞 번호의 표를 뺌 (3.16.0)
  for (const j of room.joined()) { const r = room.data?.run?.[j.uid!]; if (r && r.r === round) picks.set(j.n, pickOf(r.x, { multi: ask.multi, n: ask.o.length })); } count();
}
function shut() { if (phase !== "open") return; go("shut"); told = null; shutAt = Date.now(); signal(); play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]]); acts(); count(); }
/** 질문 글을 두 줄 안에 꽉 차게 */
function fit() { const q = ui.querySelector<HTMLElement>(".pl-q"); if (!q) return; for (let s = Math.min(g.h * 0.085, g.w * 0.048); s > 18; s *= 0.94) { q.style.fontSize = `${s}px`; if (q.scrollHeight <= s * 2.7 && q.scrollWidth <= q.clientWidth + 1) break; } }
function toBoard() {
  const p = (t: string) => `<p>${t}</p>`, v = tally(), n = cast(), pct = !(wall() && ask.multi), most = Math.max(...v), b = (on: boolean, t: string) => (on ? `<strong>${t}</strong>` : t);
  const html = `<p><strong>${esc(ask.t || "투표 결과")}</strong></p><table><tbody><tr>${["보기", "고른 수", ...(pct ? ["비율"] : [])].map((x) => `<th>${p(x)}</th>`).join("")}</tr>${v.map((k, i) => `<tr><td>${p(b(k > 0 && k === most, esc(word(ask, i))))}</td><td>${p(b(k > 0 && k === most, `${k}명`))}</td>${pct ? `<td>${p(n ? `${Math.round((k / n) * 100)}%` : "0%")}</td>` : ""}</tr>`).join("")}</tbody></table>`; g.close(); W.boardEditor.appendHTML(html);
}
/** 방은 두고 준비 화면으로 (학생은 기다리는 화면) */
function toSetup() { if (phase === "shut" && ask.id === "council") told = tally(); if (room.code && phase !== "lobby" && !wall()) void room.send({ r: room.data?.s.r ?? round, p: "wait", seed: packPoll({ stage: "wait", kind: 0, multi: false, n: 2 }) }).catch(() => undefined); setup(); }

// ---------------------------------------------------------------- 단추 · 여닫기
function act(b: HTMLElement) {
  const d = b.dataset, q = cur(), was = sure; sure = ""; if (d.kick) { room.tapKid(d.kick); return; }
  if (d.hand) { const i = Number(d.hand.slice(1)), up = d.hand[0] === "+"; hands[i] = Math.max(0, hands[i] + (up ? 1 : -1)); if (up) play([[660 + i * 90, 0, 0.09]]); count(); return; }
  switch (d.do) {
    case "close": g.close(); return; case "setup": if (phase === "lobby" && !room.joined().length) room.drop(); toSetup(); return; case "netgo": begin(); return; case "lobby": room.back(); return;
    case "go": if (wall()) begin(); else void room.open(); return; case "again": begin(); return; case "shut": shut(); return; case "reopen": go("open"); signal(); acts(); count(); return; case "board": toBoard(); return;
    case "multi": q.multi = !q.multi; break; case "hide": st.hide = !st.hide; break; case "who": st.who = !st.who; break;
    case "newask": { const x = fresh(); st.list = [x, ...st.list.filter((y) => y.t.trim() || y.o.some((o) => o.trim()))].slice(0, KEEP); st.cur = x.id; save(); setup(); ui.querySelector<HTMLElement>(".pl-ask")?.focus(); return; }
    case "delask": if (was !== "ask" && q.t.trim()) { sure = "ask"; break; } st.list = st.list.filter((x) => x !== q); if (!st.list.length) st.list.push(fresh()); st.cur = st.list[0].id; break;
    case "addo": q.o.push(""); save(); setup(); ui.querySelector<HTMLElement>(`[data-o="${q.o.length - 1}"]`)?.focus(); return;
    default: if (d.mode) {
      const to = d.mode as Save["mode"], in_ = room.joined().length;
      if (to === "wall" && !wall() && in_) { void askConfirm(`들어와 있는 학생 ${in_}명이 나가게 돼요. 다시 하려면 QR로 또 들어와야 해요.`, { title: "QR 방을 닫을까요?", ok: "방 닫기" }).then((yes) => { if (!yes || phase !== "setup") return; st.mode = to; room.drop(); save(); setup(); }); return; }
      st.mode = to; if (wall()) room.drop(); } else if (d.ask) st.cur = d.ask; else if (d.set) q.o = [...POLL_SETS[Number(d.set)]]; else if (d.delo) q.o.splice(Number(d.delo), 1); else return;
  }
  const f = ["do", "mode", "ask", "set", "delo"].find((k) => d[k]), v = f && d[f]; save(); setup(); if (f) ui.querySelector<HTMLElement>(`[data-${f}="${v}"]`)?.focus({ preventScroll: true });
}
function key(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement; if (!t.matches("input, textarea") || e.key !== "Enter" || e.isComposing) return false;
  const i = t.dataset.o === undefined ? 0 : Number(t.dataset.o) + 1, next = ui.querySelector<HTMLElement>(`[data-o="${i}"]`); if (next) next.focus(); else ui.querySelector<HTMLElement>('[data-do="addo"]')?.click(); return true;
}
export function openPoll() { g.open(); }
/** 질문과 보기를 정해 바로 QR 을 띄움. 창을 닫으면 done 에 표 수(마감하지 않았으면 null) */
export function askPoll(q: { t: string; o: string[]; multi: boolean }, done: (votes: number[] | null) => void) {
  g.open(); mode0 = st.mode; st.mode = "phone"; const x: Ask = { id: "council", t: q.t, o: q.o.slice(0, POLL_MAX), multi: q.multi }; st.list = [x, ...st.list.filter((y) => y.id !== "council")]; st.cur = x.id; back = done; setup(); void room.open();
}
export function initPoll() {
  g = new Stage("poll", "투표·의견 모으기", {
    draw: () => { if (g?.w) g.backdrop((q) => g.field(q, g.h * 0.4)); }, still: () => true, act, key, close: () => { const f = back, v = phase === "shut" && ask.id === "council" ? tally() : told; back = told = null; room.drop(); phase = "setup"; voters = []; if (f) { st.mode = mode0; st.list = st.list.filter((q) => q.id !== "council"); if (!st.list.length) st.list.push(fresh()); st.cur = st.list[0].id; save(); window.setTimeout(() => f(v), 0); } }, open: () => { st = load(); setup(); },
    esc: () => { if (phase === "setup") g.close(); else if (phase === "lobby") { if (!room.joined().length) room.drop(); toSetup(); } else if (phase === "open" && cast()) shut(); else toSetup(); },
  }); ui = g.ui; st = load(); ask = cur(); ui.addEventListener("input", typed);
  room = new GameRoom(ui, { kids: () => everyone(), wait: packPoll({ stage: "wait", kind: 0, multi: false, n: 2 }), go: "투표 시작!", phase: () => (phase === "lobby" ? "lobby" : phase === "setup" ? "" : "play"), lobby: () => go("lobby"), changed: absorb, small: (k) => `${k.n}번` });
  new ResizeObserver(() => { if (g.isOpen) fit(); }).observe(g.el);
}
declare global { interface Window { poll: { open: typeof openPoll; close: () => void; peek: () => unknown } } }
window.poll = { open: openPoll, close: () => g.close(), peek: () => ({ phase, code: room.code, joined: room.joined().map((k) => k.n), voters: voters.map((v) => v.n), votes: tally(), cast: cast() }) };
