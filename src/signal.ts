// ============================================================
// 다 했어요 신호등 (3.21.0) — 준비·QR 은 화면 전체 창 #signal, 그 뒤로는 떠 있는 작은 창 #floating-signal
//  - 학생: QR 로 들어와 자기 기기에서 언제든 세 가지 가운데 하나를 누름 (방 game-room.ts, 신호 뜻 game-proto.ts, 학생 화면 student/signal.ts)
//    ① 다 했어요 · 하는 중 · 도와주세요 (누르지 않으면 하는 중)  ② 이해했어요 · 헷갈려요 · 모르겠어요 (누르지 않으면 '아직')
//  - 칠판에는 인원수만. 누가 눌렀는지는 '누구인지 보기' 를 눌렀을 때 20초 동안만, 휴대폰 리모컨에는 도와 달라는 번호만
//  - 방을 열자마자 누를 수 있고, 큰 창을 닫아도 방은 그대로. 다른 놀이를 해도 꺼지지 않게 방 번호를 따로 적어 둠("sb.signalRoom")
//  - 저장: "sb.signal" { kind 0 다 했어요 1 이해도 }
// ============================================================
import { askConfirm } from "./confirm";
import { packSignal, SIGNAL, SIGNAL_COLOR, SIGNAL_INK, SIGNAL_SHORT, type SignalSign } from "./game-proto";
import { everyone, GameRoom, type Kid } from "./game-room";
import { play, Stage } from "./game-stage";
import { esc, icons, roster } from "./groups";
import { storage } from "./storage";

const W = window as any, $ = (id: string) => document.getElementById(id), KEY = "sb.signal", SHOW = 20;
export const SIGNAL_NAME = ["다 했어요 신호등", "이해도 신호등"], WHEN = ["활동이나 과제를 하는 동안", "설명을 듣는 동안"], ICON = ["check", "pencil", "hand"], ICON2 = ["check", "circle-question-mark", "hand"];
type Phase = "" | "setup" | "lobby";
/** kind 준비 화면에서 고른 것 · live 지금 학생 화면에 나온 것 · rang 이번 판에 '모두' 소리를 냈는지 · named 이름을 보이는 남은 초 · small 작은 창으로 띄운 적이 있음 */
let g: Stage, ui: HTMLElement, room: GameRoom, kind = 0, live = 0, phase: Phase = "", gone = false, cut = false, rang = false, named = 0, clock = 0, small = false;
const load = () => { try { return JSON.parse(storage.getItem(KEY) || "{}")?.kind === 1 ? 1 : 0; } catch { return 0; } };
const go = (p: Phase) => { phase = p; if (p) g.phase = p; };

// ---------------------------------------------------------------- 세기
/** 1 초록 2 노랑 3 빨강, 0 아직 */
function stateOf(k: Kid): number { const r = room.data?.run?.[k.uid!], x = r && r.r === room.data!.s.r ? Math.round(r.x) : 0; return x >= 1 && x <= 3 ? x : live ? 0 : 2; }
function count() { const a = room.joined(), n = [0, 0, 0, 0]; a.forEach((k) => n[stateOf(k)]++); return { all: a.length, none: n[0], n: n.slice(1) }; }
/** 모두 초록이면 이번 판에 한 번만 소리. 몇 명만 들어왔을 때는 울리지 않게 반 절반이 넘어야 */
function ring() { const c = count(); if (rang || !c.all || c.n[0] < c.all || c.all * 2 < roster().length) return; rang = true; if (!W.soundBusy?.()) play([[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]]); }

// ---------------------------------------------------------------- 방
/** 새 판: 학생 화면을 모두 처음으로. 나중에 들어오는 학생도 바로 누를 수 있게 모든 번호를 켜 둠 */
function begin() { live = kind; rang = false; hideNames(); void room.send({ r: room.next(), p: "go", seed: packSignal(live), go: 0, b: Object.fromEntries(everyone().map((k) => [k.n, 1])) }).catch(() => undefined); }
async function launch() { gone = small = false; go("lobby"); await room.open(); if (room.code) begin(); }
function off() { room.drop(); gone = cut = small = false; hideNames(); if (g.isOpen) g.close(); else mini(); }
const outs = (n: number) => `들어와 있는 학생 ${n}명이 나가게 돼요. 다시 쓰려면 QR로 또 들어와야 해요.`;
async function quit() { const n = room.joined().length; if (n && !(await askConfirm(outs(n), { title: "신호등을 끌까요?", ok: "끄기" }))) return; off(); }
/** 모두 처음으로. 아직 하는 학생이 있으면 물어봄 */
async function next() {
  const c = count(), pressed = c.n[0] + c.n[2] + (live ? c.n[1] : 0); if (!room.code) return;
  if (pressed && c.n[0] < c.all && !(await askConfirm(live ? "고른 것이 모두 지워지고 다시 고르게 돼요." : "학생 화면이 모두 ‘하는 중이에요’로 돌아가요.", { title: live ? "다시 물어볼까요?" : "다음 활동으로 넘어갈까요?", ok: live ? "다시 묻기" : "넘어가기" }))) return; if (room.code) begin();
}

// ---------------------------------------------------------------- 큰 창: 준비 · QR
const lamps = (k: number, inside: (i: number) => string, cls = "") => `<div class="sg-lamps ${cls}">${SIGNAL_SHORT[k].map((t, i) => `<div class="sg-lamp" data-c="${i + 1}" style="--c:${SIGNAL_COLOR[i]};--i:${SIGNAL_INK[i]}">${inside(i)}<span>${t}</span></div>`).join("")}</div>`;
const face = (k: number, i: number) => `<i data-lucide="${(k ? ICON2 : ICON)[i]}" aria-hidden="true"></i>`;
function setup() {
  go("setup"); const on = !!room.code, n = on ? room.joined().length : 0;
  ui.innerHTML = `<div class="rc-sheet sg-setup"><div class="rc-head"><h2>신호등</h2><button type="button" class="rc-x" data-do="close" title="닫기" aria-label="신호등 창 닫기"><i data-lucide="x"></i></button></div>
    <p class="sg-lead">학생은 자기 기기에서 언제든 누르고 바꿀 수 있어요. 칠판에는 몇 명인지만 나와요.</p>
    <div class="sg-kinds" role="group" aria-label="무엇을 물어볼까요">${SIGNAL_NAME.map((t, k) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${lamps(k, (i) => `<b>${face(k, i)}</b>`)}<b class="sg-name">${t}</b><small>${WHEN[k]}</small></button>`).join("")}</div>
    <div class="sg-foot">${on ? `<button type="button" class="rc-btn" data-do="off">신호등 끄기</button><button type="button" class="rc-btn" data-do="qr"><i data-lucide="qr-code"></i>QR 다시 보기</button><button type="button" class="rc-go" data-do="close"><b>칠판에 작게 띄우기</b><small>${n}명이 들어와 있어요</small></button>` : `<button type="button" class="rc-go" data-do="go"><b>QR 띄우기</b><small>학생이 찍고 들어와요</small></button>`}</div></div>`; icons();
}
function qr() { go("lobby"); ui.innerHTML = ""; room.render(); }
async function pick(k: number) {
  if (k === kind) return; const c = count();
  if (room.code && c.n[0] + c.n[2] + (live ? c.n[1] : 0) && !(await askConfirm("학생들이 누른 것이 모두 지워져요.", { title: `${SIGNAL_NAME[k]}으로 바꿀까요?`, ok: "바꾸기" }))) return;
  kind = k; storage.setItem(KEY, JSON.stringify({ kind })); if (room.code) begin(); if (phase === "setup" && g.isOpen) { setup(); ui.querySelector<HTMLElement>(`[data-kind="${k}"]`)?.focus({ preventScroll: true }); }
}

// ---------------------------------------------------------------- 작은 창
/** 바뀐 칸만 새로 그림 (누르던 단추를 놓치지 않게) */
function part(sel: string, html: string) { const e = $("signal-mini")!.querySelector<HTMLElement>(sel)!; if (e.dataset.html === html) return false; e.dataset.html = html; e.innerHTML = html; e.hidden = !html; return true; }
function hideNames() { named = 0; window.clearInterval(clock); }
async function names() {
  if (named) { hideNames(); mini(); return; }
  if (!(await askConfirm(`이름이 칠판에 ${SHOW}초 동안 나와요. 도와 달라는 번호는 휴대폰 리모컨에서도 볼 수 있어요.`, { title: "누가 눌렀는지 볼까요?", ok: "보기" })) || !room.code) return;
  named = SHOW; window.clearInterval(clock); clock = window.setInterval(() => { if (--named <= 0) hideNames(); mini(); }, 1000); mini();
}
/** 이름이 많아도 창이 화면보다 길어지지 않게. 길어지면 창이 화면에 맞춰 줄어든 채 저장됨 (3.21.1) */
function roomy(el: HTMLElement) { const w = el.querySelector<HTMLElement>(".sg-who")!; w.style.maxHeight = ""; const s = el.getBoundingClientRect().height / el.offsetHeight || 1, max = window.innerHeight / s - (el.offsetHeight - w.offsetHeight) - 8; if (w.offsetHeight > max) w.style.maxHeight = `${Math.max(120, Math.floor(max))}px`; }
function mini() {
  const el = $("floating-signal"); if (!el) return; const want = !g.isOpen && (!!room.code || gone); if (want === el.classList.contains("hidden")) { el.classList.toggle("hidden", !want); el.classList.toggle("flex", want); if (want) W.raiseFloating?.("floating-signal"); } if (!want) { hideNames(); return; }
  const b = $("signal-mini")!, c = count(), left = c.all - c.n[0]; $("signal-title")!.textContent = SIGNAL_NAME[live];
  if (!b.firstElementChild) b.innerHTML = `<div class="sg-box"></div><p class="sg-say" role="status"></p><div class="sg-who"></div><div class="sg-act"></div>`;
  const say = gone ? "방이 닫혔어요. QR을 다시 띄우면 새로 들어올 수 있어요" : cut ? "칠판의 인터넷이 끊겼어요. 다시 잇고 있어요" : !c.all ? "학생이 들어오면 여기에 보여요" : !left ? (live ? "모두 이해했어요!" : "모두 다 했어요!") : live ? (c.none ? `${c.none}명은 아직 고르지 않았어요` : `${c.all}명이 모두 골랐어요`) : `${c.all}명 가운데 ${left}명 남았어요`;
  b.classList.toggle("is-all", !gone && c.all > 0 && !left);
  const box = part(".sg-box", gone ? "" : lamps(live, (i) => `<b>${c.n[i]}</b>`).replace(/data-c="(\d)"/g, (t, i) => `${t}${c.n[Number(i) - 1] ? "" : " data-off"}`)); part(".sg-say", say);
  const l = named ? room.joined().map((k) => ({ k, s: stateOf(k) })) : [], list = (s: number, t: string) => { const a = l.filter((x) => x.s === s); return a.length ? `<li><b${s ? ` style="--c:${SIGNAL_COLOR[s - 1]}"` : ""}>${t}</b><span>${a.map(({ k }) => `<i>${esc(k.name === `${k.n}번` ? k.name : `${k.n}번 ${k.name}`)}</i>`).join("")}</span></li>` : ""; };
  const who = part(".sg-who", named ? `<ul>${[3, 2, 1].map((s) => list(s, SIGNAL_SHORT[live][s - 1])).join("")}${list(0, "아직")}</ul>` : "");
  const act = part(".sg-act", gone ? `<button type="button" class="sb-w-btn" data-do="off">닫기</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="again">QR 다시 띄우기</button>` : `<button type="button" class="sb-w-btn" data-do="qr"><i data-lucide="qr-code"></i>QR</button><button type="button" class="sb-w-btn" data-do="names"${c.all ? "" : " disabled"}><i data-lucide="${named ? "eye-off" : "eye"}"></i>${named ? "가리기" : "누구인지"}</button><button type="button" class="sb-w-btn${c.all && !left ? " sb-w-btn-primary" : ""}" data-do="next"${c.all ? "" : " disabled"}><i data-lucide="rotate-ccw"></i>${live ? "다시 묻기" : "다음 활동"}</button>`);
  if (box || who || act) { icons(); if (named) roomy(el); W.refitFloating?.("floating-signal"); }
}

// ---------------------------------------------------------------- 단추 · 여닫기
function act(b: HTMLElement) {
  const d = b.dataset; if (d.kick) { room.tapKid(d.kick); return; } if (d.kind) { void pick(Number(d.kind)); return; }
  switch (d.do) {
    case "close": case "netgo": g.close(); return; case "go": void launch(); return; case "qr": qr(); return; case "off": void quit(); return;
    case "setup": if (!small && !room.joined().length) room.drop(); setup(); return;
  }
}
function tap(e: Event) {
  const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset.do;
  switch (d) { case "sigoff": void quit(); break; case "off": off(); break; case "qr": g.open(); break; case "again": gone = false; g.open(); void launch(); break; case "names": void names(); break; case "next": void next(); break; }
}
/** 켜져 있으면 QR 화면, 아니면 준비 화면 */
export function openSignal() { g.open(); }
/** 휴대폰 리모컨 (game-proto 의 signal). 도와 달라는 번호까지만 */
export function signalNow(): SignalSign | null { if (!room?.code) return null; const c = count(); return { kind: live, all: c.all, n: c.n as [number, number, number], help: room.joined().filter((k) => stateOf(k) === 3).map((k) => k.n) }; }
/** 1 다음 활동(다시 묻기) 2 QR 보이기 */
export function signalDo(what: number) { if (!room?.code) return false; if (what === 1) begin(); else if (what === 2) { if (g.isOpen) qr(); else g.open(); } else return false; return true; }

export function initSignal() {
  g = new Stage("signal", "신호등", {
    draw: () => { if (g?.w) g.backdrop((q) => g.field(q, g.h * 0.4)); }, still: () => true, act, esc: () => { if (phase === "lobby" && !small && !room.joined().length) { room.drop(); setup(); } else g.close(); },
    open: () => { kind = room.code ? live : load(); mini(); if (room.code) qr(); else if (!gone) setup(); else { gone = false; setup(); } },
    close: () => { go(""); if (room.code) small = true; else room.drop(); mini(); }, // 방을 만드는 중에 닫았으면 만들던 것을 버림
  }); ui = g.ui;
  room = new GameRoom(ui, {
    key: "sb.signalRoom", keep: true, kids: () => everyone(), wait: SIGNAL.WAIT, go: "칠판에 작게 띄우기", empty: "나중에 들어와도 돼요", phase: () => (phase === "lobby" ? "lobby" : room.code ? "play" : ""), lobby: () => go("lobby"), small: (k) => `${k.n}번`,
    changed: () => { mini(); ring(); }, offline: (on) => { cut = on; mini(); }, lost: () => { if (phase === "lobby") return false; gone = !g.isOpen; hideNames(); if (g.isOpen) setup(); else mini(); return true; },
  });
  $("floating-signal")?.addEventListener("click", tap);
}
declare global { interface Window { signal: { open: typeof openSignal; close: () => void; off: () => void; on: () => boolean; peek: () => unknown } } }
window.signal = { open: openSignal, close: () => g.close(), off, on: () => !!room?.code || gone || g.isOpen, peek: () => ({ phase, code: room.code, live, kind, gone, named, rang, joined: room.joined().map((k) => k.n), ...count() }) };
