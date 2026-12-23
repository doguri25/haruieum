// ============================================================
// OX 퀴즈 (3.8.0) — 화면 전체 창 #ox
//  - 학생 기기로(phone): QR 로 들어와 O·X 를 누름. 마감 전에는 누가 무엇을 골랐는지 보이지 않고, 마감하면 캐릭터가 O·X 쪽으로 달려감
//  - 칠판만으로(wall): 인터넷 없이 문제와 답만. 학생은 교실에서 몸으로 O·X 쪽에 섬
//  - 틀리면 탈락(out): 응원석에서도 계속 풀고, 패자부활전에서 맞히면 돌아옴. 남은 학생이 모두 틀리면 아무도 떨어지지 않음
//  - 문제와 답은 인터넷으로 보내지 않음 (답은 공개할 때 O 인지 X 인지만). 붙여넣기는 ox-bank.ts, 신호는 game-proto.ts
//  - 골고루 섞어 내기(3.19.0): cur 가 "bank". 문제 은행(ox-questions.ts)의 분야와 고른 내 묶음에서 할 때마다 새로 뽑음
//  - 저장: "sb.ox" { mode, out, mix, sec, cur, bank:{ off 뺀 분야, own 함께 섞을 내 묶음, n 문제 수, seen 나온 문제 }, sets:[{ id, name, q:[{ t 문제, a 0=O 1=X null=안 고름, w 풀이 }] }] }. 결과는 저장하지 않음
// ============================================================
import { copyText } from "./copy";
import { OX, packCount, packSide } from "./game-proto";
import { everyone, GameRoom, type Kid, quitButton } from "./game-room";
import { calm, held, play, Stage } from "./game-stage";
import { esc, icons } from "./groups";
import { ASK_AI, newId, parse, practice, type Q, type QSet, ready } from "./ox-bank";
import { bank, draw as pick, note, type Pile, shuffle, total } from "./ox-questions";
import { BANDS, bigText, CHARS, charURL, CLAY, garland, label, putChar, star } from "./race-art";
import { netReady } from "./race-config";
import { addPerson, giftBar, giftPoint } from "./score";
import { storage } from "./storage";

const W = window as any, KEY = "sb.ox", SECS = [10, 15, 20, 30, 0], COUNTS = [5, 10, 15, 20, 30], BANK = "bank";
interface Save { mode: "phone" | "wall"; out: boolean; mix: boolean; sec: number; cur: string; bank: { off: string[]; own: string[]; n: number; seen: string[] }; sets: QSet[] }
interface Man extends Kid { right: number; out: boolean; fell: number; pick: 0 | 1 | null; side: 0 | 1 | null; slot: number; of: number; trip: number; x: number; y: number; s: number }
type Phase = "setup" | "lobby" | "ask" | "shut" | "show" | "result";
interface Place { m: Man; rank: number }

let g: Stage, ui: HTMLElement, room: GameRoom, st: Save, phase: Phase = "setup", sure = "";
let list: Q[] = [], at = 0, round = 0, until = 0, all = 0, settle = 0, revive = false, saved = false, came = 0, men: Man[] = [], stats: Array<{ right: number; all: number }> = [], places: Place[] = [], since = 0, beeped = 0, scored = false;

function load(): Save {
  let s: Partial<Save> = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ }
  const sets = (Array.isArray(s.sets) ? s.sets : []).filter((x) => x && Array.isArray(x.q)).map((x) => ({ id: String(x.id || newId()), name: String(x.name ?? ""), q: x.q.map((q) => ({ t: String(q?.t ?? ""), a: q?.a === 0 || q?.a === 1 ? q.a : null, w: String(q?.w ?? "") })) as Q[] }));
  if (!sets.length) sets.push(practice());
  // 3.19.0 을 처음 켤 때 한 번은 '골고루 섞어 내기'와 순서 섞기로 시작 (만들어 둔 묶음은 바로 아래에 그대로 있음)
  const k = s.bank, texts = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []), own = { off: texts(k?.off), own: texts(k?.own), n: COUNTS.includes(k?.n as number) ? k!.n : 10, seen: texts(k?.seen) };
  return { mode: s.mode === "wall" || !netReady() ? "wall" : "phone", out: s.out !== false, mix: k ? s.mix === true : true, bank: own, sec: SECS.includes(s.sec!) ? s.sec! : 20, cur: k && sets.some((x) => x.id === s.cur) ? s.cur! : BANK, sets };
}
const save = () => storage.setItem(KEY, JSON.stringify(st));
/** 지금 고른 내 묶음. '골고루 섞어 내기'(isBank)일 때는 없음 */
const set = () => st.sets.find((x) => x.id === st.cur)!;
const isBank = () => st.cur === BANK;
/** 섞을 수 있는 내 묶음 (연습 문제는 뺌) 과 지금 섞기로 한 것 모두 */
const mine = (): Pile[] => st.sets.filter((x) => x.id !== "practice" && ready(x).length).map((x) => ({ id: x.id, name: x.name || "이름 없는 묶음", q: ready(x) }));
const piles = () => [...bank().filter((p) => !st.bank.off.includes(p.id)), ...mine().filter((p) => st.bank.own.includes(p.id))];
const wall = () => st.mode === "wall";
/** 밀리초. 칠판만으로 할 때는 알람이 떠 있는 동안 멈추는 시계 */
const now = () => (wall() ? g.clock * 1000 : room.net!.now());
const go = (p: Phase) => { phase = p; g.phase = p; since = 0; sure = ""; };
const MARK = ["O", "X"], BLUE = "#2560c9", RED = "#d6343f";
const mark = (a: 0 | 1) => `<i class="ox-mark is-${a ? "x" : "o"}" aria-label="${MARK[a]}">${a ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>` : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`}</i>`;

// ---------------------------------------------------------------- 준비 화면 · 문제 적기
function tally() {
  if (isBank()) { const p = piles(), n = Math.min(st.bank.n, total(p)); return { n, note: !n ? "섞을 분야를 하나 이상 골라요" : n < st.bank.n ? `고른 분야에는 ${n}문제가 있어요` : "" }; }
  const s = set(), n = ready(s).length, no = s.q.filter((q) => q.t.trim() && q.a === null).length; return { n, note: !n ? "문제를 적고 O·X를 골라요" : no ? `답을 고르지 않은 ${no}문제는 빼고 내요` : "" };
}
const row = (q: Q, i: number) => `<li class="ox-item${q.t.trim() && q.a === null ? " is-open" : ""}" data-i="${i}"><b class="ox-n">${i + 1}</b><div><textarea class="ox-qt" rows="1" maxlength="200" data-q="${i}" placeholder="문제를 적어요" aria-label="${i + 1}번 문제">${esc(q.t)}</textarea><input class="ox-qw" maxlength="120" data-w="${i}" value="${esc(q.w)}" placeholder="풀이 (없어도 돼요)" aria-label="${i + 1}번 풀이"></div>
  ${[0, 1].map((a) => `<button type="button" class="ox-pick is-${a ? "x" : "o"}" data-ans="${i}-${a}" aria-pressed="${q.a === a}" aria-label="${i + 1}번 답 ${MARK[a]}">${mark(a as 0 | 1)}</button>`).join("")}<button type="button" class="ox-del${sure === `q${i}` ? " is-sure" : ""}" data-delq="${i}" aria-label="${i + 1}번 문제 지우기">${sure === `q${i}` ? "지우기" : `<i data-lucide="trash-2"></i>`}</button></li>`;

/** '골고루 섞어 내기' 화면: 분야와 내 묶음 고르기, 문제 수 */
function mixer() {
  const b = st.bank, k = COUNTS.indexOf(b.n), own = mine(), every = !b.off.length, chip = (p: Pile, on: boolean) => `<button type="button" data-pile="${esc(p.id)}" aria-pressed="${on}"><i data-lucide="${on ? "check" : "plus"}"></i>${esc(p.name)}</button>`;
  return `<section class="ox-edit ox-mixer"><div class="ox-mix-in"><div class="ox-mix-top"><h3>어떤 문제를 섞을까요?</h3><button type="button" class="rc-btn" data-do="every">${every ? "모두 빼기" : "모두 고르기"}</button></div><div class="ox-chips" role="group" aria-label="분야">${bank().map((p) => chip(p, !b.off.includes(p.id))).join("")}</div>
    ${own.length ? `<h3>내가 만든 묶음도 섞기</h3><div class="ox-chips" role="group" aria-label="내 묶음">${own.map((p) => chip(p, b.own.includes(p.id))).join("")}</div>` : ""}</div>
    <div class="ox-mix-foot"><div class="rc-opt"><span>낼 문제</span><span class="rc-step"><button type="button" data-count="-1" aria-label="문제 줄이기"${k <= 0 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${b.n}문제</b><button type="button" data-count="1" aria-label="문제 늘리기"${k >= COUNTS.length - 1 ? " disabled" : ""}><i data-lucide="plus"></i></button></span></div>
    <p>할 때마다 새로 뽑아요. 한 번 나온 문제는 그 분야의 다른 문제가 다 나온 뒤에 다시 나와요.</p><button type="button" class="rc-btn" data-do="take"${piles().length ? "" : " disabled"}><i data-lucide="list-plus"></i>뽑아서 내 묶음으로</button></div></section>`;
}
function setup() {
  phase = "setup"; g.phase = phase; const here = room.code && !wall() ? room.joined().length : 0, s = set(), t = tally(), keep = ui.querySelector(".ox-list, .ox-mix-in")?.scrollTop ?? 0, k = SECS.indexOf(st.sec);
  ui.innerHTML = `<div class="rc-sheet">
    <div class="rc-head"><h2>OX 퀴즈</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="OX 퀴즈 닫기"><i data-lucide="x"></i></button></div>
    <div class="rc-modes" role="group" aria-label="하는 방법">${netReady() ? `
      <button type="button" data-mode="phone" aria-pressed="${!wall()}"><b>학생 기기로</b><span>QR로 들어와 자기 화면에서 O·X를 눌러요</span></button>` : ""}
      <button type="button" data-mode="wall" aria-pressed="${wall()}"><b>칠판만으로</b><span>문제만 띄우고 몸으로 O·X 쪽에 서요</span></button>
      <div class="rc-opts ox-opts">
        <div class="rc-opt"><span>생각할 시간</span><span class="rc-step"><button type="button" data-sec="-1" aria-label="생각할 시간 줄이기"${k <= 0 ? " disabled" : ""}><i data-lucide="minus"></i></button><b>${st.sec ? `${st.sec}초` : "넉넉히"}</b><button type="button" data-sec="1" aria-label="생각할 시간 늘리기"${k >= SECS.length - 1 ? " disabled" : ""}><i data-lucide="plus"></i></button></span></div>
        <button type="button" class="rc-opt" data-do="mix" role="switch" aria-checked="${isBank() || st.mix}"${isBank() ? " disabled" : ""}><span>문제 순서 섞기</span><i class="rc-sw" aria-hidden="true"></i></button>
        <button type="button" class="rc-opt${wall() ? " is-off" : ""}" data-do="out" role="switch" aria-checked="${st.out}"><span>틀리면 탈락</span><i class="rc-sw" aria-hidden="true"></i></button>
      </div>
    </div>
    <div class="ox-work">
      <nav class="ox-sets" aria-label="문제 묶음"><button type="button" data-set="${BANK}" aria-pressed="${isBank()}"><b>골고루 섞어 내기</b><small>${bank().length}가지 분야 ${total(bank())}문제</small></button>${st.sets.map((x) => `<button type="button" data-set="${x.id}" aria-pressed="${x.id === st.cur}"><b>${esc(x.name || "이름 없는 묶음")}</b><small>${ready(x).length}문제</small></button>`).join("")}<button type="button" class="ox-new" data-do="newset"><i data-lucide="plus"></i>새 묶음</button></nav>
      ${isBank() ? mixer() : `<section class="ox-edit">
        <div class="ox-bar"><input class="ox-name" maxlength="30" value="${esc(s.name)}" placeholder="묶음 이름 (사회 3단원)" aria-label="묶음 이름"><button type="button" class="rc-btn" data-do="paste"><i data-lucide="clipboard-paste"></i>붙여넣기</button><button type="button" class="rc-btn${sure === "set" ? " is-main" : ""}" data-do="delset">${sure === "set" ? "정말 지우기" : "묶음 지우기"}</button></div>
        <ol class="ox-list">${s.q.map(row).join("")}</ol>
        <button type="button" class="rc-btn ox-add" data-do="addq"><i data-lucide="plus"></i>문제 추가</button>
      </section>`}
    </div>
    <div class="rc-foot"><div class="rc-pick rc-tell"><p>${wall() ? "교실을 O 쪽과 X 쪽으로 나누고, 마감하면 정답을 보여 줘요." : st.out ? "틀린 학생은 응원석에서 계속 풀고, 패자부활전에서 돌아올 수 있어요." : "끝까지 모두 풀고, 맞힌 개수로 순위를 정해요."}</p><p class="ox-note" role="status">${t.note || (wall() ? "" : "문제와 이름은 이 칠판에만 보이고, 인터넷으로 보내지 않아요.")}</p></div>${here ? `<button type="button" class="rc-btn" data-do="lobby"><i data-lucide="qr-code"></i>QR 다시 보기</button>` : "<span></span>"}
      <button type="button" class="rc-go" data-do="${here ? "netgo" : "go"}"${t.n ? "" : " disabled"}><b>${wall() ? "시작" : here ? "퀴즈 시작!" : "QR 띄우기"}</b><small>${t.n}문제${here ? `, 학생 ${here}명` : ""}</small></button></div></div>`;
  ui.querySelector(".ox-list, .ox-mix-in")!.scrollTop = keep; icons(); ui.querySelector('.ox-sets [aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
}
/** 글을 고칠 때는 다시 그리지 않고 숫자만 고침 (쓰던 자리를 잃지 않게) */
function retally() { const t = tally(), b = ui.querySelector<HTMLButtonElement>(".rc-go"); if (!b) return; b.disabled = !t.n; b.querySelector("small")!.textContent = `${t.n}문제${b.dataset.do === "netgo" ? `, 학생 ${room.joined().length}명` : ""}`; ui.querySelector(".ox-note")!.textContent = t.note; const c = ui.querySelector('.ox-sets [aria-pressed="true"]'); if (c) { c.querySelector("b")!.textContent = set().name || "이름 없는 묶음"; c.querySelector("small")!.textContent = `${t.n}문제`; } }
function edit(e: Event) {
  const f = e.target as HTMLInputElement, s = set(); if (f.dataset.q) { const q = s.q[Number(f.dataset.q)]; q.t = f.value.replace(/\n/g, " "); f.closest("li")!.classList.toggle("is-open", !!q.t.trim() && q.a === null); } else if (f.dataset.w) s.q[Number(f.dataset.w)].w = f.value; else if (f.classList.contains("ox-name")) s.name = f.value; else return; save(); retally();
}
function addQ() { const s = set(); if (s.q.length >= 100) return; s.q.push({ t: "", a: null, w: "" }); save(); setup(); const f = ui.querySelector<HTMLElement>(`[data-q="${s.q.length - 1}"]`); f?.scrollIntoView({ block: "nearest" }); f?.focus(); }
function pasteBox() {
  ui.insertAdjacentHTML("beforeend", `<div class="ox-veil"><div class="ox-paste" role="dialog" aria-label="문제 붙여넣기"><h2>문제 붙여넣기</h2><p>한 줄에 한 문제씩, 답은 문제 뒤에 적어요. 엑셀이나 한글 표를 그대로 붙여 넣어도 돼요.</p><textarea class="ox-in" spellcheck="false" placeholder="고래는 물고기이다. | X | 포유류예요&#10;얼음은 물에 뜬다. (O)" aria-label="붙여 넣을 문제"></textarea><p class="ox-found" role="status"></p>
    <div class="rc-row"><button type="button" class="rc-btn" data-do="askai"><i data-lucide="copy"></i>AI에게 부탁할 글 복사</button><button type="button" class="rc-btn" data-do="unpaste">취소</button><button type="button" class="rc-btn is-main" data-do="putin" disabled>문제 넣기</button></div></div></div>`); icons();
  const a = ui.querySelector<HTMLTextAreaElement>(".ox-in")!, b = ui.querySelector<HTMLButtonElement>('[data-do="putin"]')!; a.focus();
  a.addEventListener("input", () => { const r = parse(a.value), no = r.q.filter((q) => q.a === null).length; b.disabled = !r.q.length; ui.querySelector(".ox-found")!.textContent = !a.value.trim() ? "" : !r.q.length ? "문제를 찾지 못했어요" : `${r.q.length}문제를 찾았어요${no ? ". 답은 넣은 뒤에 골라요" : r.lost ? `. 답을 찾지 못한 ${r.lost}줄은 빼요` : ""}`; });
}
function putIn() { const r = parse(ui.querySelector<HTMLTextAreaElement>(".ox-in")!.value), s = set(); s.q = [...s.q.filter((q) => q.t.trim()), ...r.q.map((q) => ({ ...q, t: q.t.slice(0, 200), w: q.w.slice(0, 120) }))].slice(0, 100); save(); setup(); const l = ui.querySelector(".ox-list")!; l.scrollTop = l.scrollHeight; }
async function copyAsk() {
  const ok = await copyText(ASK_AI);
  const p = ui.querySelector(".ox-found"), a = ui.querySelector<HTMLTextAreaElement>(".ox-in"); if (!p || !a) return; if (ok) p.textContent = "복사했어요. AI 채팅에 붙여 넣고, 받은 답을 여기에 붙여 넣어요"; else { a.value = ASK_AI; a.select(); p.textContent = "이 글을 복사해서 AI 채팅에 붙여 넣어요"; } a.focus();
}

// ---------------------------------------------------------------- 문제 내기
function begin() { if (isBank()) list = pick(piles(), st.bank.n, new Set(st.bank.seen)); else { list = ready(set()).map((q) => ({ ...q })); if (st.mix) shuffle(list); } men = []; stats = []; places = []; scored = false; ask(0); }
const signal = (seed: number) => { if (!wall()) void room.send({ r: round, p: "go", seed, go: until ? Math.round(until) : 0, b: Object.fromEntries(men.map((m) => [m.n, packSide(m.out ? 1 : 0)])) }).catch(() => undefined); };
function ask(k: number, again = false) {
  at = k; revive = again; saved = false; came = 0; all = 0; beeped = 0;
  if (!wall()) { for (const j of room.joined()) { const m = men.find((x) => x.n === j.n); if (m) { m.uid = j.uid; m.char = j.char; } else if (room.isOn(j)) men.push({ ...j, right: 0, out: false, fell: -1, pick: null, side: null, slot: 0, of: 1, trip: 0, x: NaN, y: 0, s: 0 }); } men.sort((a, b) => a.n - b.n); round = room.next(); }
  men.forEach((m) => { m.pick = m.side = null; m.trip = 0; }); until = st.sec ? now() + st.sec * 1000 + 600 : 0; go("ask"); signal(OX.ASK); play([[784, 0, 0.12], [1047, 0.12, 0.2]]);
  const q = list[at]; if (isBank()) { const seen = new Set(st.bank.seen); note([...bank(), ...mine()], q, seen); st.bank.seen = [...seen]; save(); }
  const alive = men.filter((m) => !m.out).length;
  ui.innerHTML = `<div class="ox-card"><div class="ox-top">${quitButton("quit")}<span class="ox-no">${at + 1} / ${list.length}</span>${q.c ? `<span class="ox-tag is-field">${esc(q.c)}</span>` : ""}${revive ? `<span class="ox-tag">패자부활전</span>` : ""}<span class="ox-say" role="status">${revive ? "응원석에서 맞히면 돌아와요" : st.out && alive < men.length ? `${alive}명 남았어요` : ""}</span><span class="ox-count"></span></div><div class="ox-body"><p class="ox-text">${esc(q.t.trim())}</p><p class="ox-why" hidden></p></div></div>
    <div class="ox-mid"><b class="ox-sec" aria-hidden="true"></b><div class="ox-acts"></div></div>`;
  acts(`<button type="button" class="rc-btn is-main" data-do="shut">마감하기</button>`); fit(); counted();
}
function acts(html: string) { ui.querySelector(".ox-acts")!.innerHTML = html; icons(); ui.querySelector<HTMLElement>(".ox-acts .is-main:not(:disabled)")?.focus({ preventScroll: true }); }
/** 문제 글을 칸에 꽉 차게 */
function fit() { const t = ui.querySelector<HTMLElement>(".ox-text"), b = t?.parentElement; if (!t || !b) return; for (let s = Math.min(g.h * 0.105, g.w * 0.062); s > 16; s *= 0.94) { t.style.fontSize = `${s}px`; if (b.scrollHeight <= b.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1) break; } }
function counted() { const c = ui.querySelector(".ox-count"); if (!c || wall()) return; const n = men.filter((m) => m.pick !== null).length; c.textContent = `${n} / ${men.length}명 골랐어요`; }
/** 학생이 누른 것을 받아 둠. 마감 뒤 잠깐(늦게 도착한 것)까지만 */
function absorb() { if (phase !== "ask" && !(phase === "shut" && settle > 0)) return; for (const m of men) { const r = room.data?.run?.[m.uid!]; if (r && r.r === round) m.pick = r.w; } if (phase === "ask") counted(); }
function shut() { if (phase !== "ask") return; go("shut"); settle = wall() ? 0.01 : 0.8; signal(OX.SHUT); play([[880, 0, 0.1], [880, 0.14, 0.1], [659, 0.28, 0.35]]); ui.querySelector(".ox-sec")!.textContent = ""; acts(`<button type="button" class="rc-btn is-main" disabled>마감!</button>`); }
/** 고른 쪽으로 달려감 */
function sorted() { for (const a of [0, 1] as const) { const v = men.filter((m) => m.pick === a); v.forEach((m, i) => { m.side = a; m.slot = i; m.of = v.length; }); } acts(`<button type="button" class="rc-btn is-main" data-do="show">정답 보기</button>`); }

function show() {
  if (phase !== "shut" || settle > 0) return; const q = list[at], a = q.a!, ok = (m: Man) => m.pick === a, live = men.filter((m) => !m.out); go("show");
  men.forEach((m) => { if (ok(m)) m.right++; else if (m.side !== null) m.trip = 1.1; }); stats[at] = { right: men.filter(ok).length, all: men.filter((m) => m.pick !== null || room.isOn(m)).length };
  if (st.out && men.length) { if (revive) men.forEach((m) => { if (m.out && ok(m)) { m.out = false; m.fell = -1; came++; } }); else if (!live.some(ok)) saved = true; else live.forEach((m) => { if (!ok(m)) { m.out = true; m.fell = at; } }); }
  signal(a ? OX.X : OX.O); play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]]);
  const left = men.filter((m) => !m.out).length, more = at < list.length - 1, end = !more || (!wall() && st.out && men.length > 1 && left <= 1), bench = men.length - left;
  ui.querySelector(".ox-say")!.innerHTML = wall() ? "" : saved ? "모두 틀려서 아무도 떨어지지 않아요" : revive ? (came ? `<b>${came}명</b>이 돌아왔어요` : "이번에는 아무도 돌아오지 못했어요") : `<b>${stats[at].right}명</b>이 맞혔어요${st.out ? `. ${left}명 남았어요` : ""}`; ui.querySelector(".ox-count")!.innerHTML = `정답 ${mark(a)}`;
  const w = ui.querySelector<HTMLElement>(".ox-why")!; if (q.w.trim()) { w.textContent = q.w.trim(); w.hidden = false; } fit();
  acts(`<button type="button" class="rc-btn is-main" data-do="${end ? "result" : "next"}">${end ? (wall() ? "마치기" : "결과 보기") : "다음 문제"}</button>${end && more ? `<button type="button" class="rc-btn" data-do="next">계속하기</button>` : ""}${st.out && bench && more ? `<button type="button" class="rc-btn" data-do="revive">패자부활전</button>` : ""}`);
}

// ---------------------------------------------------------------- 결과
function result() {
  const key = (m: Man) => (st.out ? (m.out ? m.fell : 1e4) * 1000 : 0) + m.right, asked = stats.filter(Boolean).length; go("result");
  const v = [...men].sort((a, b) => key(b) - key(a) || a.n - b.n); places = v.map((m) => ({ m, rank: v.findIndex((x) => key(x) === key(m)) + 1 }));
  if (!wall()) void room.send({ r: round, p: "end", seed: OX.SHUT, go: asked, b: Object.fromEntries(men.map((m) => [m.n, packCount(m.right)])) }, Object.fromEntries(places.map((x) => [x.m.n, Math.min(99, x.rank)]))).catch(() => undefined);
  play([[523, 0, 0.18], [659, 0.16, 0.18], [784, 0.32, 0.18], [1047, 0.48, 0.5]]);
  const hard = stats.map((s, i) => ({ s, i })).filter((x) => x.s?.all && x.s.right < x.s.all).sort((a, b) => a.s.right / a.s.all - b.s.right / b.s.all).slice(0, 3), pct = (s: { right: number; all: number }) => Math.round((s.right / s.all) * 100);
  const foot = `<button type="button" class="rc-btn" data-do="board">문제와 답 판서에 넣기</button><button type="button" class="rc-btn" data-do="setup">준비 화면으로</button><button type="button" class="rc-btn" data-do="close">닫기</button><button type="button" class="rc-btn is-main" data-do="again">한 번 더</button>`;
  ui.innerHTML = wall() ? `<div class="rc-card"><h2>퀴즈 끝!</h2><p>${asked}문제를 함께 풀었어요.</p><div class="rc-row">${foot}</div></div>`
    : `<div class="rc-result"><h2 class="sr-only">결과</h2><ol class="rc-list">${places.map((x) => `<li class="${x.rank === 1 ? "is-top" : ""}"><i>${x.rank}</i><img src="${charURL(x.m.char, x.m.band)}" alt=""><b>${esc(x.m.name)}</b><small>${x.m.right}문제 맞힘</small></li>`).join("")}</ol>
      ${hard.length ? `<div class="ox-hard"><h3>다시 볼 문제</h3>${hard.map(({ s, i }) => `<p>${mark(list[i].a!)}<span>${esc(list[i].t)}</span><small>${pct(s)}% 맞힘</small></p>`).join("")}</div>` : ""}
      ${giftBar("개인", [["gift-all", "맞힌 문제마다 #점"], ["gift-top", "1등만 #점"]])}<div class="rc-row">${foot}</div></div>`;
  icons(); ui.querySelector<HTMLElement>(".is-main")?.focus();
}
function gift(top: boolean) {
  if (scored) return; scored = true; const v = giftPoint(); addPerson(Object.fromEntries(places.filter((x) => (top ? x.rank === 1 && x.m.right : x.m.right)).map((x) => [x.m.n, top ? v : v * x.m.right])), "OX 퀴즈", "circle-question-mark");
  ui.querySelector(".ox-gift")!.innerHTML = `<span role="status">${top ? `1등에게 ${v}점씩` : `맞힌 문제마다 ${v}점씩`} 더했어요. 점수판에서 되돌릴 수 있어요</span>`;
}
function toBoard() {
  const name = isBank() ? "골고루 섞은 문제" : set().name, p = (t: string) => `<p>${t}</p>`, rows = stats.flatMap((s, i) => (s ? [`<tr><td>${p(String(i + 1))}</td><td>${p(esc(list[i].t))}</td><td>${p(`<strong>${MARK[list[i].a!]}</strong>`)}</td><td>${p(esc(list[i].w))}</td></tr>`] : [])).join("");
  const html = `<p><strong>OX 퀴즈${name ? ` (${esc(name)})` : ""}</strong></p><table><tbody><tr>${["번호", "문제", "답", "풀이"].map((x) => `<th>${p(x)}</th>`).join("")}</tr>${rows}</tbody></table>`; g.close(); W.boardEditor.appendHTML(html);
}

// ---------------------------------------------------------------- 그리기: 위는 문제, 가운데는 O 와 X 마당, 아래는 출발선(탈락하면 응원석)
const TOP = 0.39, MID = 0.755;
const zone = (a: 0 | 1) => ({ x: g.w * (a ? 0.57 : 0.015), y: g.h * TOP, w: g.w * 0.415, h: g.h * (MID - TOP) });
function letter(q: CanvasRenderingContext2D, a: 0 | 1, x: number, y: number, r: number, alpha: number) {
  q.save(); q.globalAlpha = alpha; q.lineCap = "round"; const line = (s: string, w: number) => { q.strokeStyle = s; q.lineWidth = w; q.beginPath(); if (a) { const d = r * 0.8; q.moveTo(x - d, y - d); q.lineTo(x + d, y + d); q.moveTo(x + d, y - d); q.lineTo(x - d, y + d); } else q.arc(x, y, r * 0.88, 0, 7); q.stroke(); }; line("#fff", r * 0.52); line(a ? RED : BLUE, r * 0.34); q.restore();
}
function ground(q: CanvasRenderingContext2D) {
  const { w, h } = g; q.fillStyle = "#86cc80"; q.fillRect(0, 0, w, h); q.fillStyle = "#7cc476"; for (let i = 0; i * h * 0.12 < h; i += 2) q.fillRect(0, i * h * 0.12, w, h * 0.12);
  for (const a of [0, 1] as const) { const z = zone(a); q.fillStyle = a ? "#fbd3cf" : "#cfe0fb"; q.beginPath(); q.roundRect(z.x, z.y, z.w, z.h, h * 0.03); q.fill(); q.strokeStyle = "#fff"; q.lineWidth = 7; q.stroke(); letter(q, a, z.x + z.w / 2, z.y + z.h / 2, z.h * 0.36, 0.92); }
  q.fillStyle = CLAY[1]; q.fillRect(0, h * (MID + 0.012), w, h); q.fillStyle = "rgba(255,255,255,.88)"; q.fillRect(0, h * (MID + 0.012), w, 5); garland(q, w, h * 0.13);
}
function draw(dt: number) {
  if (!g?.w) return; const { w, h, c } = g; since += dt;
  if (phase === "result" && !wall()) { g.cheer(places.filter((x) => x.rank === 1).slice(0, 24).map((x) => x.m), since); return; }
  g.backdrop(phase === "setup" || phase === "lobby" || phase === "result" ? (q) => g.field(q, h * 0.4) : ground); if (phase === "setup" || phase === "lobby" || phase === "result") return;
  tick(dt); const now = g.clock, still = calm();
  for (const a of [0, 1] as const) {
    const z = zone(a); if (phase === "show") { const good = list[at].a === a, k = Math.min(1, since * 3); c.beginPath(); c.roundRect(z.x, z.y, z.w, z.h, h * 0.03); c.fillStyle = good ? `rgba(255,220,90,${0.5 * k})` : `rgba(70,55,45,${0.42 * k})`; c.fill(); if (good) { c.strokeStyle = "#ffd43b"; c.lineWidth = 12 * k; c.stroke(); letter(c, a, z.x + z.w / 2, z.y + z.h / 2, z.h * 0.36 * (1 + 0.35 * Math.max(0, 1 - since * 3)), 1); } }
  }
  if (wall()) CHARS.forEach((k, i) => putChar(c, k.id, BANDS[i % 10], phase === "show" ? "happy" : "stand", still ? 0.25 : now * 1.2 + i * 0.17, (w * (i + 0.5)) / 12, h * 0.96, Math.min(h * 0.15, w / 14), g.dpr));
  const n = men.length, per = n > 15 ? Math.ceil(n / 2) : Math.max(n, 6), rows = n > 15 ? 2 : 1, cell = Math.min((w - 30) / per, h * 0.24), rh = (h * (1 - MID - 0.012)) / rows, fs = Math.max(14, Math.min(h * 0.03, cell * 0.23)), ch = Math.min(cell * 0.95, (rh - fs * 1.5) * 0.92, h * 0.15);
  const order = men.map((m, i) => {
    let tx: number, ty: number, ts = ch; const inZone = m.side !== null && !(phase === "show" && m.pick !== list[at].a && m.trip <= 0);
    if (inZone) { const z = zone(m.side!), cols = Math.max(Math.min(m.of, 4), Math.ceil(Math.sqrt(m.of * (z.w / z.h) * 1.5))), rr = Math.ceil(m.of / cols), r = Math.floor(m.slot / cols), k = Math.min(cols, m.of - r * cols), zh = z.h / rr; tx = z.x + z.w / 2 + (m.slot % cols - (k - 1) / 2) * Math.min(z.w / k, h * 0.2); ty = z.y + (r + 1) * zh - fs * 1.35 - (rr === 1 ? z.h * 0.18 : 0); ts = Math.min(h * 0.17, zh - fs * 1.7, (z.w / cols) * 0.95); }
    else { const r = Math.floor(i / per), k = Math.min(per, n - r * per); tx = w / 2 + (i % per - (k - 1) / 2) * cell; ty = h * (MID + 0.012) + (r + 1) * rh - fs * 1.45; }
    if (Number.isNaN(m.x)) { m.x = tx; m.y = ty; m.s = ts; } if (m.trip > 0) m.trip -= dt; const far = Math.hypot(tx - m.x, ty - m.y), e = m.trip > 0 ? 0 : Math.min(1, dt * 5); m.x += (tx - m.x) * e; m.y += (ty - m.y) * e; m.s += (ts - m.s) * e; return { m, i, far };
  }).sort((a, b) => a.m.y - b.m.y);
  for (const { m, i, far } of order) {
    const on = room.isOn(m), won = phase === "show" && m.pick === list[at].a, up = phase === "ask" && m.pick !== null, dim = m.out && !won; c.fillStyle = "rgba(80,50,30,.2)"; c.beginPath(); c.ellipse(m.x, m.y - 2, m.s * 0.24, m.s * 0.07, 0, 0, 7); c.fill();
    c.globalAlpha = !on ? 0.35 : dim ? 0.55 : 1; putChar(c, m.char, m.band, m.trip > 0 ? "trip" : far > 8 ? "run" : won ? "happy" : "stand", still ? 0.25 : now * (far > 8 ? 2.6 : 1.3) + i * 0.13, m.x, m.y, m.s, g.dpr); c.globalAlpha = 1;
    label(c, m.name, m.x, m.y + fs * 0.75, fs, dim ? "#6b5444" : "#3d2b20", dim ? "rgba(226,214,196,.95)" : won ? "#ffe27a" : "rgba(255,250,240,.96)"); if (up) tick2(c, m.x + m.s * 0.36, m.y - m.s * 0.92, m.s * 0.2);
  }
  if (phase === "shut" && settle <= 0 || phase === "show") if (!wall()) for (const a of [0, 1] as const) { const z = zone(a), k = men.filter((m) => m.pick === a).length; label(c, `${k}명`, w * (a ? 0.505 : 0.495), z.y + h * 0.03, h * 0.036, "#fff", a ? RED : BLUE, a ? "left" : "right"); }
  if (phase === "shut" && since < 0.9) bigText(c, "마감!", w / 2, h * 0.57, h * 0.16 * (1 + 0.4 * Math.max(0, 1 - since * 5)), "#ffd43b");
  if (phase === "show" && !still) { const z = zone(list[at].a!); for (let i = 0; i < 16; i++) { const u = (since * 0.7 + i * 0.37) % 1.6; if (u > 1 || since < 0.1) continue; star(c, z.x + z.w * (((i * 137) % 100) / 100), z.y + z.h * (1 - u * 1.05), h * 0.014 * (1 - u * 0.5), i % 3 ? "#ffd43b" : "#fff", true, u * 3); } }
}
/** 골랐다는 표시 */
function tick2(c: CanvasRenderingContext2D, x: number, y: number, r: number) { c.fillStyle = "#1f8a4c"; c.strokeStyle = "#fff"; c.lineWidth = r * 0.24; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.lineCap = "round"; c.beginPath(); c.moveTo(x - r * 0.45, y); c.lineTo(x - r * 0.1, y + r * 0.36); c.lineTo(x + r * 0.48, y - r * 0.34); c.stroke(); }
function tick(dt: number) {
  if (phase === "shut" && settle > 0) { settle -= dt; if (settle <= 0) sorted(); return; } if (phase !== "ask") return;
  const s = ui.querySelector(".ox-sec")!, left = until ? Math.max(0, Math.ceil((until - now() - 600) / 1000)) : 0, t = until ? String(left) : ""; if (s.textContent !== t) { s.textContent = t; s.classList.toggle("is-low", !!until && left <= 5); if (until && left <= 3 && left > 0 && beeped !== left) { beeped = left; play([[523, 0, 0.12]]); } }
  if (until && now() >= until) { shut(); return; }
  // 이어진 학생이 모두 고르면 잠깐 뒤에 마감
  const on = wall() ? [] : men.filter((m) => room.isOn(m)); if (on.length && on.every((m) => m.pick !== null)) { all += dt; if (all > 1.2) shut(); } else all = 0;
}

// ---------------------------------------------------------------- 단추 · 여닫기
const quit = () => { if (!wall() && stats.some(Boolean)) result(); else if (wall()) { setup(); } else room.back(); };
/** 준비 화면으로. 들어온 학생이 있으면 방을 그대로 두어, 다른 문제로 바꾼 뒤 QR 을 다시 찍지 않아도 됨 (3.20.1) */
function toSetup() { if (phase === "result") room.wait(); if (phase === "lobby" && !room.joined().length) room.drop(); setup(); }
function act(b: HTMLElement) {
  const d = b.dataset, s = set(), was = sure; sure = "";
  switch (d.do) {
    case "close": g.close(); return; case "setup": toSetup(); return; case "go": case "again": if (wall()) { room.drop(); begin(); } else if (d.do === "again") room.back(); else void room.open(); return;
    case "netgo": begin(); return; case "lobby": room.back(); return; case "quit": quit(); return; case "shut": shut(); return; case "show": show(); return; case "next": ask(at + 1); return; case "revive": ask(at + 1, true); return; case "result": result(); return;
    case "gift-all": gift(false); return; case "gift-top": gift(true); return; case "board": toBoard(); return;
    case "paste": pasteBox(); return; case "unpaste": ui.querySelector(".ox-veil")?.remove(); return; case "putin": putIn(); return; case "askai": void copyAsk(); return; case "addq": addQ(); return;
    case "every": st.bank.off = st.bank.off.length ? [] : bank().map((p) => p.id); break;
    case "take": { const q = pick(piles(), st.bank.n, new Set(st.bank.seen)).map(({ t, a, w }) => ({ t, a, w })); if (!q.length) return; const x = { id: newId(), name: "골고루 뽑은 문제", q }; st.sets.push(x); st.cur = x.id; save(); setup(); ui.querySelector(".ox-list")!.scrollTop = 0; return; }
    case "mix": st.mix = !st.mix; break; case "out": st.out = !st.out; break;
    case "newset": { const x = { id: newId(), name: "", q: [{ t: "", a: null, w: "" }] as Q[] }; st.sets.push(x); st.cur = x.id; save(); setup(); ui.querySelector<HTMLElement>(".ox-name")?.focus(); return; }
    case "delset": if (was !== "set" && s.q.some((q) => q.t.trim())) { sure = "set"; setup(); return; } st.sets = st.sets.filter((x) => x !== s); if (!st.sets.length) st.sets.push(practice()); st.cur = st.sets[0].id; break;
    default:
      if (d.kick) { room.tapKid(d.kick); return; }
      if (d.mode) st.mode = d.mode as Save["mode"]; else if (d.sec) st.sec = SECS[Math.min(SECS.length - 1, Math.max(0, SECS.indexOf(st.sec) + Number(d.sec)))]; else if (d.set) { st.cur = d.set; ui.querySelector(".ox-list, .ox-mix-in")!.scrollTop = 0; }
      else if (d.count) st.bank.n = COUNTS[Math.min(COUNTS.length - 1, Math.max(0, COUNTS.indexOf(st.bank.n) + Number(d.count)))];
      else if (d.pile) { const v = bank().some((p) => p.id === d.pile) ? st.bank.off : st.bank.own, i = v.indexOf(d.pile); if (i < 0) v.push(d.pile); else v.splice(i, 1); }
      else if (d.ans) { const [i, a] = d.ans.split("-").map(Number); s.q[i].a = s.q[i].a === a ? null : (a as 0 | 1); } else if (d.delq) { const i = Number(d.delq); if (was !== `q${i}` && s.q[i].t.trim()) sure = `q${i}`; else s.q.splice(i, 1); } else return;
  }
  const f = ["do", "mode", "sec", "set", "ans", "delq", "count", "pile"].find((k) => d[k]), v = f && d[f]; save(); setup(); if (f) ui.querySelector<HTMLElement>(`[data-${f}="${v}"]`)?.focus({ preventScroll: true });
}
function key(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement; if (t.matches("input, textarea")) { if (e.key !== "Enter" || e.isComposing || t.classList.contains("ox-in")) return false; const i = Number(t.dataset.q ?? t.dataset.w ?? NaN), next = Number.isNaN(i) ? 0 : i + 1; if (next >= set().q.length) addQ(); else ui.querySelector<HTMLElement>(`[data-q="${next}"]`)?.focus(); return true; }
  if (!["ask", "shut", "show"].includes(phase) || !["Enter", " ", "ArrowRight", "PageDown"].includes(e.key)) return false; const m = ui.querySelector<HTMLButtonElement>(".ox-acts .is-main"), f = document.activeElement;
  if (f && f !== m && f.matches("button") && ui.contains(f) && (e.key === "Enter" || e.key === " ")) return false; if (!e.repeat && m && !m.disabled) act(m); return true;
}

export function openOX() { g.open(); }
export function initOX() {
  g = new Stage("ox", "OX 퀴즈", {
    draw, act, key, still: () => phase === "setup" || phase === "lobby", close: () => { room.drop(); men = []; phase = "setup"; }, open: () => { st = load(); setup(); void document.fonts?.load("40px Jua", "OX마감!명1234567890" + everyone().map((k) => k.name).join("")).catch(() => undefined); },
    esc: () => { if (ui.querySelector(".ox-veil")) ui.querySelector(".ox-veil")!.remove(); else if (phase === "setup" || phase === "result") g.close(); else if (phase === "lobby") toSetup(); else quit(); },
  }); ui = g.ui; st = load(); ui.addEventListener("input", edit);
  room = new GameRoom(ui, { kids: () => everyone(), wait: OX.LOBBY, go: "퀴즈 시작!", phase: () => (phase === "lobby" ? "lobby" : ["ask", "shut", "show"].includes(phase) ? "play" : ""), lobby: () => go("lobby"), changed: absorb, small: (k) => `${k.n}번` });
  new ResizeObserver(() => { if (g.isOpen) fit(); }).observe(g.el);
}
declare global { interface Window { ox: { open: typeof openOX; close: () => void; peek: () => unknown } } }
window.ox = { open: openOX, close: () => g.close(), peek: () => ({ phase, at, total: list.length, list: list.map((q) => [q.c, q.a, q.t]), seen: st.bank.seen.length, truth: list[at]?.a, settled: settle <= 0, code: room.code, joined: room.joined().map((k) => [k.n, k.char, room.isOn(k)]), men: men.map((m) => ({ n: m.n, pick: m.pick, out: m.out, right: m.right })), stats, places: places.map((p) => [p.m.n, p.rank]), saved, came, held: held(), fine: g.fine }) };
