// ============================================================
// 초성·낱말 퀴즈 (3.12.0) — 화면 전체 창 #cho
//  - 낱말만 한 줄에 하나씩 적으면 초성(ㄱㅎㅅ), 글자 섞기, 빈칸 문제로 바꿔 냄. 문제로 바꾸는 일은 cho-bank.ts
//  - 글자판을 누르면 그 글자만 열리고, '한 글자 열기' 는 아무 칸이나 하나. 힌트를 적어 둔 낱말은 '힌트 보기'
//  - 맞힌 모둠(학생)을 누르면 한 문제를 맞힌 것으로 세고 답을 보여 줌. 한 번 더 누르면 취소. 점수는 끝나고 점수판에 한꺼번에
//  - 저장: "sb.cho" { mode:"cho"|"mix"|"gap", sec, mix 순서 섞기, who:"g" 모둠|"p" 학생|"n" 점수 없이, cur, sets:[{ id, name, text }] }. 결과는 저장하지 않음
// ============================================================
import { ASK_AI, type Cell, choText, makeCells, type Mode, openCell, parseWords, practice, shuffle, type Word, type WSet } from "./cho-bank";
import { copyText } from "./copy";
import { uid } from "./duty";
import { everyone, type Kid, quitButton } from "./game-room";
import { play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { addGroup, addPerson, teamList } from "./score";
import { storage } from "./storage";

const W = window as any, KEY = "sb.cho", SECS = [0, 10, 20, 30, 60], ICON = "spell-check", WHY = "초성 퀴즈";
type Who = "g" | "p" | "n";
interface Save { mode: Mode; sec: number; mix: boolean; who: Who; cur: string; sets: WSet[] }
const MODES: Array<[Mode, string]> = [["cho", "초성"], ["mix", "글자 섞기"], ["gap", "빈칸 채우기"]], WHOS: Array<[Who, string]> = [["g", "모둠"], ["p", "학생"], ["n", "점수 없음"]];
type Phase = "setup" | "ask" | "show" | "result";

let g: Stage, ui: HTMLElement, st: Save, phase: Phase = "setup", sure = false;
let list: Word[] = [], at = 0, cells: Cell[] = [], fresh = new Set<number>(), hint = false, until = 0, over = false, beeped = 0, got: Array<Set<string>> = [], win: Kid[] = [], since = 0, scored = false, teams: Array<{ id: string; name: string; m: number[] }> = [], kids: Kid[] = [];

function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const sets = (Array.isArray(s.sets) ? s.sets : []).filter((x) => x && typeof x.text === "string").map((x) => ({ id: String(x.id || uid()), name: String(x.name ?? ""), text: x.text })); if (!sets.length) sets.push(practice());
  return { mode: MODES.some(([k]) => k === s.mode) ? s.mode! : "cho", sec: SECS.includes(s.sec!) ? s.sec! : 0, mix: s.mix === true, who: WHOS.some(([k]) => k === s.who) ? s.who! : "g", cur: sets.some((x) => x.id === s.cur) ? s.cur! : sets[0].id, sets };
}
const save = () => storage.setItem(KEY, JSON.stringify(st)), set = () => st.sets.find((x) => x.id === st.cur)!;
const go = (p: Phase) => { phase = p; g.phase = p; since = 0; sure = false; };

// ---------------------------------------------------------------- 준비: 왼쪽에 낱말을 적으면 오른쪽에 문제로 보임
/** 방법 단추에 보여 줄 본보기. 적어 둔 첫 낱말로 */
function sample(mode: Mode) { const w = [...(parseWords(set().text).list.find((x) => [...x.w].length > 1 && [...x.w].length < 6)?.w ?? "무지개")]; return mode === "cho" ? choText(w.join("")) : mode === "mix" ? [...w.slice(1), w[0]].join("") : w.map((c, i) => (i === 1 ? "□" : c)).join(""); }
function preview() {
  const { list: l, lost } = parseWords(set().text), hints = l.filter((x) => x.h).length;
  return { n: l.length, html: l.map((x, i) => `<li><b class="ox-n">${i + 1}</b><span class="ch-cho">${esc(choText(x.w))}</span><span class="ch-w">${esc(x.w)}${x.h ? `<small>${esc(x.h)}</small>` : ""}</span></li>`).join("") || `<li class="ch-none">낱말을 적으면 여기에 초성으로 바뀌어 보여요</li>`, note: lost ? `한글이 없는 ${lost}줄은 빼요` : hints ? `힌트가 있는 낱말 ${hints}개` : "" };
}
function setup() {
  go("setup"); const s = set(), v = preview(), k = SECS.indexOf(st.sec), top = ui.querySelector(".ch-in")?.scrollTop ?? 0;
  ui.innerHTML = `<div class="rc-sheet">
    <div class="rc-head"><h2>초성·낱말 퀴즈</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="초성 퀴즈 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes ch-modes" role="group" aria-label="문제 내는 방법">${MODES.map(([m, t]) => `<button type="button" data-mode="${m}" aria-pressed="${st.mode === m}"><b>${t}</b><span>${esc(sample(m))}</span></button>`).join("")}
      <div class="rc-opts ox-opts"><div class="rc-opt"><span>생각할 시간</span><span class="rc-step"><button type="button" data-sec="-1" aria-label="생각할 시간 줄이기"${k <= 0 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${st.sec ? `${st.sec}초` : "넉넉히"}</b><button type="button" data-sec="1" aria-label="생각할 시간 늘리기"${k >= SECS.length - 1 ? " disabled" : ""}><i data-lucide="plus"></i></button></span></div>
        <button type="button" class="rc-opt" data-do="mix" role="switch" aria-checked="${st.mix}"><span>문제 순서 섞기</span><i class="rc-sw" aria-hidden="true"></i></button></div></div>
    <div class="ox-work">
      <nav class="ox-sets" aria-label="낱말 묶음">${st.sets.map((x) => `<button type="button" data-set="${x.id}" aria-pressed="${x.id === st.cur}"><b>${esc(x.name || "이름 없는 묶음")}</b><small>낱말 ${parseWords(x.text).list.length}개</small></button>`).join("")}<button type="button" class="ox-new" data-do="newset"><i data-lucide="plus"></i>새 묶음</button></nav>
      <section class="ox-edit"><div class="ox-bar"><input class="ox-name" maxlength="30" value="${esc(s.name)}" placeholder="묶음 이름 (과학 2단원)" aria-label="묶음 이름"><button type="button" class="rc-btn" data-do="askai"><i data-lucide="copy"></i>AI에게 부탁할 글 복사</button><button type="button" class="rc-btn${sure ? " is-main" : ""}" data-do="delset">묶음 지우기</button></div>
        <div class="ch-pair"><textarea class="ch-in" spellcheck="false" placeholder="한 줄에 낱말 하나씩 적어요&#10;광합성&#10;무지개 | 비가 그친 뒤 하늘에 떠요&#10;&#10;엑셀이나 한글 표를 붙여 넣어도 돼요" aria-label="낱말. 한 줄에 하나씩, 힌트는 세로줄 뒤에">${esc(s.text)}</textarea><ol class="ch-list" aria-label="바뀐 문제">${v.html}</ol></div></section></div>
    <div class="rc-foot"><div class="rc-pick rc-tell"><p class="ch-who"><span>맞히면 점수 받는 쪽</span>${WHOS.map(([w, t]) => `<button type="button" class="rc-btn" data-who="${w}" aria-pressed="${st.who === w}">${t}</button>`).join("")}</p><p class="ox-note" role="status">${v.note}</p></div><span></span><button type="button" class="rc-go" data-do="go"${v.n ? "" : " disabled"}><b>시작</b><small>${v.n}문제</small></button></div></div>`;
  icons(); ui.querySelector(".ch-in")!.scrollTop = top; ui.querySelector('.ox-sets [aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
}
/** 적는 동안에는 다시 그리지 않고 딸린 것만 고침 (쓰던 자리를 잃지 않게) */
function edit(e: Event) {
  const f = e.target as HTMLInputElement, s = set(); if (f.classList.contains("ch-in")) s.text = f.value.slice(0, 12000); else if (f.classList.contains("ox-name")) s.name = f.value; else return; save();
  const v = preview(), b = ui.querySelector<HTMLButtonElement>(".rc-go")!, c = ui.querySelector('.ox-sets [aria-pressed="true"]'); b.disabled = !v.n; b.querySelector("small")!.textContent = `${v.n}문제`; ui.querySelector(".ch-list")!.innerHTML = v.html; ui.querySelector(".ox-note")!.textContent = v.note;
  if (c) { c.querySelector("b")!.textContent = s.name || "이름 없는 묶음"; c.querySelector("small")!.textContent = `낱말 ${v.n}개`; } ui.querySelectorAll<HTMLElement>("[data-mode]").forEach((x) => (x.querySelector("span")!.textContent = sample(x.dataset.mode as Mode)));
}

// ---------------------------------------------------------------- 문제
function begin() { list = parseWords(set().text).list; if (!list.length) return; if (st.mix) list = shuffle(list); got = []; win = []; scored = false; teams = teamList(); kids = everyone(); ask(0); }
const closed = () => cells.flatMap((x, i) => (x.open ? [] : [i]));
const count = (id: string) => got.filter((s) => s?.has(id)).length;
function ask(k: number) {
  at = k; got[at] = new Set(); cells = makeCells(list[at].w, st.mode); fresh.clear(); hint = over = false; beeped = 0; until = st.sec ? g.clock + st.sec : 0; go("ask"); play([[784, 0, 0.12], [1047, 0.12, 0.2]]);
  ui.innerHTML = `<div class="rc-sheet ch-live"><div class="ox-top">${quitButton("quit")}<span class="ox-no">${at + 1} / ${list.length}</span><span class="ox-say" role="status"></span><span class="ox-count ch-sec"></span></div>
    <div class="ch-board"><div class="ch-word" role="group" aria-label="글자판. 누르면 그 글자가 열려요"></div></div><p class="ch-hint" role="status"></p><div class="ch-acts"></div>${st.who === "n" ? "" : `<div class="ch-teams is-${st.who}" role="group" aria-label="맞힌 ${st.who === "g" ? "모둠" : "학생"}"></div>`}</div>`;
  board(); acts(); bar(); fit(); tick();
}
/** 글자판. 낱말 사이에서만 줄을 바꿈 */
function board() {
  const box = ui.querySelector(".ch-word"); if (!box) return; const out: string[] = [""]; let no = 0;
  cells.forEach((x, i) => {
    if (x.c === " ") { out.push(""); return; } const plain = x.open && !/[가-힣]/.test(x.c); if (!plain) no++; const k = out.length - 1;
    out[k] += plain ? `<span class="ch-plain">${esc(x.c)}</span>` : x.open ? `<span class="ch-tile is-open${fresh.has(i) ? " is-now" : ""}" style="--i:${no}">${esc(x.s)}</span>` : `<button type="button" class="ch-tile${x.s ? "" : " is-gap"}" data-cell="${i}" aria-label="${no}번째 글자 ${x.s || "빈칸"}. 누르면 열려요">${esc(x.s)}</button>`;
  });
  box.innerHTML = out.filter(Boolean).map((t) => `<span class="ch-unit">${t}</span>`).join(""); fresh.clear();
}
function acts() {
  const box = ui.querySelector(".ch-acts"); if (!box) return; const last = at === list.length - 1, was = (document.activeElement as HTMLElement)?.dataset?.do;
  box.innerHTML = phase === "ask" ? `${list[at].h && !hint ? `<button type="button" class="rc-btn" data-do="hint"><i data-lucide="lightbulb"></i>힌트 보기</button>` : ""}<button type="button" class="rc-btn" data-do="one"><i data-lucide="square-asterisk"></i>한 글자 열기</button><button type="button" class="rc-btn is-main" data-do="show">정답 보기</button>`
    : `<button type="button" class="rc-btn is-main" data-do="${last ? "result" : "next"}">${last ? (st.who === "n" ? "마치기" : "결과 보기") : "다음 문제"}</button>`;
  icons(); (box.querySelector<HTMLElement>(was === "one" ? '[data-do="one"]' : ".is-main") ?? box.querySelector<HTMLElement>(".is-main"))?.focus({ preventScroll: true });
}
const nameOfId = (id: string) => (st.who === "g" ? teams.find((x) => x.id === id)?.name : kids.find((x) => String(x.n) === id)?.name) ?? id;
/** 맞힌 모둠(학생) 줄 */
function bar() {
  const box = ui.querySelector(".ch-teams"); if (!box) return; const now = got[at];
  box.innerHTML = st.who === "g" ? teams.map((t) => `<button type="button" data-got="${t.id}" aria-pressed="${now.has(t.id)}" aria-label="${esc(t.name)} 맞힘, 지금까지 ${count(t.id)}문제"><b>${esc(t.name)}</b><span>${count(t.id)}</span></button>`).join("")
    : `<button type="button" class="ch-pickbtn" data-do="pick"><i data-lucide="hand"></i>맞힌 학생 고르기</button><p>${[...now].map((id) => `<b>${esc(nameOfId(id))}</b>`).join("")}</p>`; icons();
}
const say = (t: string) => { const s = ui.querySelector(".ox-say"); if (s) s.innerHTML = t; };
function hintOn() { hint = true; ui.querySelector(".ch-hint")!.textContent = list[at].h; fit(); }
function open(i: number) { openCell(cells, i); fresh.add(i); play([[880, 0, 0.09], [1175, 0.07, 0.12]]); if (!closed().length) { show(false); return; } board(); }
function show(sound = true) {
  if (phase !== "ask") return; closed().forEach((i) => { openCell(cells, i); fresh.add(i); }); go("show"); if (sound) play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]]);
  ui.querySelector(".ch-sec")!.textContent = ""; board(); if (list[at].h) hintOn(); acts(); fit(); if (!got[at].size) say(st.who === "n" ? "" : `맞힌 ${st.who === "g" ? "모둠" : "학생"}이 있으면 눌러요`);
}
/** 맞혔다고 누름. 답을 보여 주고 셈. 한 번 더 누르면 취소 */
function hit(id: string) {
  const s = got[at], on = !s.has(id); if (on) s.add(id); else s.delete(id); show(); if (on && phase === "show") play([[784, 0, 0.1], [1047, 0.08, 0.1], [1319, 0.16, 0.26]]);
  say(s.size ? `<b>${[...s].map((x) => esc(nameOfId(x))).join(", ")}</b> 맞혔어요!` : "취소했어요"); bar();
}
function pick() {
  ui.querySelector(".ox-veil")?.remove(); ui.insertAdjacentHTML("beforeend", `<div class="ox-veil" data-out><div class="ch-pick" role="dialog" aria-modal="true" aria-label="맞힌 학생 고르기"><div class="rc-head"><h2>누가 맞혔나요?</h2><button type="button" class="rc-x" data-do="unpick" aria-label="닫기"><i data-lucide="x"></i></button></div><div class="ch-kids">${kids.map((k) => `<button type="button" data-got="${k.n}" aria-pressed="${got[at].has(String(k.n))}"><i>${k.n}</i><b>${k.name === `${k.n}번` ? "" : esc(k.name)}</b><small>${count(String(k.n)) || ""}</small></button>`).join("")}</div></div></div>`); icons(); ui.querySelector<HTMLElement>(".ch-kids button")?.focus({ preventScroll: true });
}
const unpick = () => { const v = ui.querySelector(".ox-veil"); if (!v) return false; v.remove(); ui.querySelector<HTMLElement>(".ch-acts .is-main")?.focus({ preventScroll: true }); return true; };
/** 글자판을 칸에 꽉 차게 */
function fit() { const w = ui.querySelector<HTMLElement>(".ch-word"), b = w?.parentElement; if (!w || !b) return; for (let s = Math.min(g.h * 0.3, g.w * 0.17); s > 18; s *= 0.94) { w.style.fontSize = `${s}px`; if (w.offsetHeight <= b.clientHeight && w.scrollWidth <= b.clientWidth) break; } }
function tick() {
  if (phase !== "ask" || !until || over) return; const left = Math.max(0, Math.ceil(until - g.clock)), s = ui.querySelector<HTMLElement>(".ch-sec"); if (!s) return; const t = left ? `${left}초` : "시간 끝!"; if (s.textContent !== t) { s.textContent = t; s.classList.toggle("is-low", left <= 5); }
  if (!left) { over = true; play([[880, 0, 0.1], [880, 0.14, 0.1], [659, 0.28, 0.35]]); } else if (left <= 3 && beeped !== left) { beeped = left; play([[523, 0, 0.12]]); }
}

// ---------------------------------------------------------------- 결과
function result() {
  go("result"); const asked = list.slice(0, at + 1), who = st.who, ids = who === "g" ? teams.map((x) => x.id) : who === "p" ? kids.map((k) => String(k.n)).filter(count) : [], rows = ids.map((id) => ({ id, v: count(id) })).sort((a, b) => b.v - a.v || Number(a.id) - Number(b.id)), best = rows[0]?.v ?? 0, missed = who === "n" ? [] : asked.filter((_, i) => !got[i]?.size);
  const top = rows.filter((r) => best && r.v === best); win = who === "p" ? kids.filter((k) => top.some((r) => r.id === String(k.n))) : kids.filter((k) => top.some((r) => teams.find((t) => t.id === r.id)?.m.includes(k.n))); play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5]]);
  const foot = `<button type="button" class="rc-btn" data-do="board">낱말 판서에 넣기</button><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn" data-do="close">닫기</button><button type="button" class="rc-btn is-main" data-do="go">한 번 더</button>`;
  ui.innerHTML = !best ? `<div class="rc-card ch-end"><h2>퀴즈 끝!</h2><p>낱말 ${asked.length}개를 함께 풀었어요.</p><div class="rc-row">${foot}</div></div>`
    : `<div class="rc-result"><h2 class="sr-only">결과</h2><ol class="rc-list ch-rank is-${who}">${rows.map((r) => { const k = rows.findIndex((x) => x.v === r.v) + 1; return `<li class="${r.v === best ? "is-top" : ""}"><i>${k}</i><b>${esc(nameOfId(r.id))}</b><small>${r.v}문제</small></li>`; }).join("")}</ol>
      ${missed.length ? `<div class="ox-hard"><h3>아무도 못 맞힌 낱말</h3><p class="ch-miss">${missed.slice(0, 12).map((x) => `<span>${esc(x.w)}</span>`).join("")}</p></div>` : ""}
      <div class="ox-gift"><span>${who === "g" ? "모둠" : "개인"} 점수에 더하기</span><button type="button" class="rc-btn" data-do="gift-all">맞힌 개수만큼</button><button type="button" class="rc-btn" data-do="gift-top">1등만 1점</button></div><div class="rc-row">${foot}</div></div>`;
  icons(); ui.querySelector<HTMLElement>(".is-main")?.focus({ preventScroll: true });
}
function gift(top: boolean) {
  if (scored) return; scored = true; const ids = st.who === "g" ? teams.map((x) => x.id) : kids.map((k) => String(k.n)), best = Math.max(...ids.map(count)), d = Object.fromEntries(ids.filter((id) => (top ? count(id) === best : count(id))).map((id) => [id, top ? 1 : count(id)])); let both = false; if (st.who === "g") both = addGroup(d, WHY, ICON); else addPerson(d, WHY, ICON);
  ui.querySelector(".ox-gift")!.innerHTML = `<span role="status">${top ? "1등에게 1점씩" : "맞힌 개수만큼"} 더했어요${both ? ". 모둠원 개인 점수도 함께요" : ""}. 점수판에서 되돌릴 수 있어요</span>`;
}
function toBoard() {
  const p = (t: string) => `<p>${t}</p>`, l = list.slice(0, at + 1), h = l.some((x) => x.h), html = `<p><strong>${esc(set().name || "낱말 퀴즈")}</strong></p><table><tbody><tr>${["번호", "초성", "낱말", ...(h ? ["힌트"] : [])].map((x) => `<th>${p(x)}</th>`).join("")}</tr>${l.map((x, i) => `<tr><td>${p(String(i + 1))}</td><td>${p(esc(choText(x.w)))}</td><td>${p(`<strong>${esc(x.w)}</strong>`)}</td>${h ? `<td>${p(esc(x.h))}</td>` : ""}</tr>`).join("")}</tbody></table>`; g.close(); W.boardEditor.appendHTML(html);
}
function draw(dt: number) {
  if (!g?.w) return; since += dt; if (phase === "result" && win.length) { g.cheer(win.slice(0, 24), since); return; } g.backdrop((q) => g.field(q, g.h * 0.4)); tick();
}

// ---------------------------------------------------------------- 단추 · 여닫기
const quit = () => { if (st.who === "n" ? at > 0 || phase === "show" : got.some((s) => s?.size)) { if (phase === "ask" && at > 0 && !got[at].size) at--; result(); } else setup(); };
function act(b: HTMLElement) {
  const d = b.dataset, s = set(), was = sure; sure = false; if (d.cell) { open(Number(d.cell)); return; } if (d.got) { hit(d.got); if (st.who === "p") unpick(); return; }
  switch (d.do) {
    case "close": g.close(); return; case "setup": setup(); return; case "go": begin(); return; case "quit": quit(); return; case "show": show(); return; case "next": ask(at + 1); return; case "result": result(); return;
    case "hint": hintOn(); acts(); return; case "one": { const c = closed(); if (c.length) open(c[Math.floor(Math.random() * c.length)]); return; } case "pick": pick(); return; case "unpick": unpick(); return;
    case "gift-all": gift(false); return; case "gift-top": gift(true); return; case "board": toBoard(); return;
    case "askai": void copyText(ASK_AI).then((ok) => { const n = ui.querySelector(".ox-note"); if (n) n.textContent = ok ? "복사했어요. AI 채팅에 붙여 넣고, 받은 답을 왼쪽 칸에 붙여 넣어요" : "복사하지 못했어요"; }); return;
    case "mix": st.mix = !st.mix; break;
    case "newset": { const x = { id: uid(), name: "", text: "" }; st.sets.push(x); st.cur = x.id; save(); setup(); ui.querySelector<HTMLElement>(".ox-name")?.focus(); return; }
    case "delset": if (!was && s.text.trim()) { sure = true; b.classList.add("is-main"); b.textContent = "정말 지우기"; return; } st.sets = st.sets.filter((x) => x !== s); if (!st.sets.length) st.sets.push(practice()); st.cur = st.sets[0].id; break;
    default: if (d.mode) st.mode = d.mode as Mode; else if (d.who) st.who = d.who as Who; else if (d.sec) st.sec = SECS[Math.min(SECS.length - 1, Math.max(0, SECS.indexOf(st.sec) + Number(d.sec)))]; else if (d.set) { st.cur = d.set; ui.querySelector(".ch-in")!.scrollTop = 0; } else return;
  }
  const f = ["do", "mode", "who", "sec", "set"].find((k) => d[k]), v = f && d[f]; save(); setup(); if (f) ui.querySelector<HTMLElement>(`[data-${f}="${v}"]`)?.focus({ preventScroll: true });
}
function key(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement; if (t.matches("input")) { if (e.key !== "Enter" || e.isComposing) return false; ui.querySelector<HTMLElement>(".ch-in")?.focus(); return true; } if (t.matches("textarea")) return false;
  if ((phase !== "ask" && phase !== "show") || ui.querySelector(".ox-veil") || !["Enter", " ", "ArrowRight", "PageDown"].includes(e.key)) return false; const m = ui.querySelector<HTMLButtonElement>(".ch-acts .is-main"), f = document.activeElement;
  if (f && f !== m && f.matches("button") && ui.contains(f) && (e.key === "Enter" || e.key === " ")) return false; if (!e.repeat && m) act(m); return true;
}
export function openCho() { g.open(); }
export function initCho() {
  g = new Stage("cho", "초성·낱말 퀴즈", {
    draw, act, key, still: () => phase === "setup", close: () => { phase = "setup"; list = []; }, open: () => { st = load(); setup(); void document.fonts?.load("40px Jua", "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ가" + set().text).catch(() => undefined); },
    esc: () => { if (unpick()) return; if (phase === "setup" || phase === "result") g.close(); else quit(); },
  }); ui = g.ui; st = load(); ui.addEventListener("input", edit); ui.addEventListener("click", (e) => { if ((e.target as HTMLElement).dataset.out !== undefined) unpick(); });
  new ResizeObserver(() => { if (g.isOpen) fit(); }).observe(g.el);
}
declare global { interface Window { cho: { open: typeof openCho; close: () => void; peek: () => unknown } } }
window.cho = { open: openCho, close: () => g.close(), peek: () => ({ phase, at, total: list.length, word: list[at]?.w, cells: cells.map((x) => ({ ...x })), got: got.map((s) => [...(s ?? [])]), over, win: win.map((k) => k.n) }) };
