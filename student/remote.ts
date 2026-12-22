// 선생님 휴대폰 리모컨 (3.15.0) — 학생 화면과 같은 주소. 칠판이 리모컨 방이라고 알리면 이 화면이 나옴
//  - 하나뿐인 자리에 앉고 네 자리 숫자를 보여 줌 → 칠판에서 확인하면 단추가 나옴
//  - 누른 일은 하나씩 보내고, 칠판이 들어준 것을 본 뒤 다음 것을 보냄. 5초 동안 답이 없으면 버림 (뒤늦게 종이 울리지 않게)
//  - 이름과 점수는 오지 않음. 번호와 남은 시간, 지금 어느 차례인지만
import { CMD, packCmd, packPin, pinOf, REMOTE_SEAT, remoteOf, type RemoteSign } from "../src/game-proto";
import * as net from "../src/race-net";

type Tab = "timer" | "pick" | "score";
const TIMES: Array<[number, string]> = [[60, "1분"], [120, "2분"], [180, "3분"], [300, "5분"], [600, "10분"], [900, "15분"]], STEPS = ["여는 말", "지난 약속", "안건", "의견", "투표", "결정", "정리"];
const IC: Record<string, string> = {
  bell: '<path d="M3 11l14-6v14L3 13z"/><path d="M7 14.5V19h3v-3.4"/><path d="M20 9.5a4 4 0 010 5"/>', timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01" stroke-width="3.2"/>',
  star: '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z"/>', wave: '<path d="M3 10v4M7.5 6v12M12 9v6M16.5 4v16M21 10v4"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', play: '<path d="M7 4.5l12 7.5-12 7.5z"/>', prev: '<path d="M15 5l-7 7 7 7"/>', undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 010 11H9"/>',
};
const ic = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
let app: HTMLElement, code = "", mine = "", asked = false, line = true, sign: RemoteSign | null = null, stage = "", page = "", stops: Array<() => void> = [], beat = 0, r = 0;
let tab: Tab = "timer", who: "team" | "kid" = "team", minus = false, seq = 0, busy = 0, wait = 0, hide = 0, q: Array<{ cmd: number; arg: number; said: string; undo?: boolean }> = [];

const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* 진동 없음 */ } };
const time = (s: number) => { const v = Math.abs(s); return `${s < 0 ? "+" : ""}${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`; };
const until = (end: number) => Math.ceil((end - net.now()) / 1000), team = () => app.querySelector<HTMLElement>(".rm")!;
function card(name: string, title: string, text: string, big = "", row = "") { if (page === name) return; page = name; app.innerHTML = `<div class="page mid rm-card">${big}<h1>${title}</h1><p>${text}</p>${row}</div>`; }

export function stopRemote() { stops.forEach((f) => f()); stops = []; clearInterval(beat); clearTimeout(wait); clearTimeout(hide); mine = page = stage = ""; asked = false; sign = null; q = []; busy = seq = 0; line = true; }
export const isRemote = () => stage !== "";

/** 방의 상태나 자리가 바뀔 때마다 */
export function showRemote(s: net.RoomState, seats: Record<string, string> | null, at: { app: HTMLElement; code: string }) {
  if (stage === "") {
    app = at.app; code = at.code; document.title = "하루이음 리모컨"; document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#fffaf0"); document.body.classList.add("is-remote");
    stops.push(net.online((on) => { line = on; if (on && mine) void net.here(code).catch(() => undefined); draw(); })); beat = window.setInterval(tick, 250);
  }
  stage = s.p; r = s.r; if (!seats) return; const has = seats[REMOTE_SEAT];
  if (has && has !== net.me()) { mine = ""; card("full", "다른 휴대폰이 연결돼 있어요", "칠판의 ‘휴대폰 리모컨’ 창에서 연결을 끊은 뒤 새 QR을 찍어요."); return; }
  if (!has) { if (!asked) void sit(); return; }
  if (!mine) { mine = "?"; void net.myInfo(code).then((m) => { mine = pinOf(m?.c) || "?"; page = ""; draw(); }).catch(() => undefined); void net.here(code).catch(() => undefined); }
  sign = s.p === "wait" || !s.b ? null : remoteOf(s); if (!seq) seq = ((sign?.ack ?? 0) + 1 + Math.floor(Math.random() * 400)) % 999; // 새로 고치기 전에 보낸 것과 겹치지 않게
  if (sign && busy && sign.ack === busy) done(sign.ok); draw();
}
async function sit() {
  asked = true; const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0"); card("sit", "연결하는 중이에요", "잠깐만 기다려요.");
  try { await net.sit(code, REMOTE_SEAT, packPin(pin)); mine = pin; page = ""; void net.here(code).catch(() => undefined); draw(); }
  catch { card("fail", "연결하지 못했어요", "인터넷을 확인하고 다시 눌러요.", "", `<button class="main">다시 연결</button>`); app.querySelector(".main")?.addEventListener("click", () => location.reload()); }
}

// ---------------------------------------------------------------- 보내기
const live = () => line && stage === "go" && !!sign;
function send(cmd: number, arg = 0, said = "", undo = false) { if (!live() || q.length > 7) return; buzz(18); q.push({ cmd, arg, said, undo }); pump(); }
function pump() {
  if (busy || !q.length) return; busy = seq = (seq % 999) + 1; team()?.classList.add("is-busy"); const c = q[0]; void net.sendRun(code, { r, x: packCmd(seq, c.cmd, c.arg, net.now()), w: 0, k: 0, t: 0 }).catch(() => lost());
  clearTimeout(wait); wait = window.setTimeout(lost, 5000);
}
function lost() { clearTimeout(wait); busy = 0; q = []; team()?.classList.remove("is-busy"); tell("칠판이 답하지 않아요. 다시 눌러 봐요", false, true); }
function done(ok: boolean) {
  clearTimeout(wait); busy = 0; const c = q.shift(); if (!q.length) team()?.classList.remove("is-busy");
  if (!ok) tell(c?.cmd === CMD.NEXT ? "칠판에서 먼저 적거나 고를 것이 있어요" : c?.cmd === CMD.UNDO ? "되돌릴 점수가 없어요" : "칠판에서 할 수 없었어요", false, true); else if (c?.said) tell(c.said, !!c.undo); pump();
}
/** 아래쪽 한 줄 알림. 점수를 주면 되돌리기 단추도 */
function tell(text: string, undo = false, bad = false) {
  const b = app.querySelector<HTMLElement>(".rm-told"); if (!b) return; b.className = `rm-told is-on${bad ? " is-bad" : ""}`; b.innerHTML = `<span>${text}</span>${undo ? `<button type="button" data-undo>${ic("undo")}되돌리기</button>` : ""}`; clearTimeout(hide); hide = window.setTimeout(() => b.classList.remove("is-on"), undo ? 6000 : 3200); if (bad) buzz(120);
}

// ---------------------------------------------------------------- 그리기
/** 바뀐 칸만 새로 그림 (누르던 단추가 사라지지 않게) */
function part(sel: string, html: string) { const e = app.querySelector<HTMLElement>(sel)!; if (e.dataset.html === html) return; const f = e.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined; e.dataset.html = html; e.innerHTML = html; e.hidden = !html; if (f) e.querySelector<HTMLElement>(`[data-k="${f}"]`)?.focus({ preventScroll: true }); }
const btn = (cmd: number, arg: number, text: string, icon = "", cls = "", off = false) => `<button type="button" class="${cls}" data-k="${cmd}/${arg}"${off ? " disabled" : ""}>${icon ? ic(icon) : ""}<span>${text}</span></button>`;
function draw() {
  if (!mine || !stage) return;
  if (stage === "wait" || !sign) { if (stage === "end") card("off", "칠판을 기다리고 있어요", "칠판에서 하루이음을 켜거나 ‘휴대폰 리모컨’ 창을 열면 이어져요."); else card(`pin${mine}`, "칠판에 같은 숫자가 보이나요?", "칠판에서 ‘연결하기’를 누르면 바로 쓸 수 있어요.", mine === "?" ? "" : `<b class="rm-pin">${mine}</b>`); return; }
  if (page !== "live") {
    page = "live"; app.innerHTML = `<div class="rm"><header><b>하루이음 리모컨</b><span class="rm-line" role="status"></span></header><section class="rm-now" aria-label="지금 칠판에서 하는 일"></section>
      <nav class="rm-tabs" role="tablist" aria-label="할 일">${([["timer", "타이머", "timer"], ["pick", "뽑기", "dice"], ["score", "점수", "star"]] as const).map(([k, t, i]) => `<button type="button" role="tab" data-tab="${k}">${ic(i)}<span>${t}</span></button>`).join("")}</nav>
      <section class="rm-main" role="tabpanel"></section><p class="rm-told" role="status"></p><footer><button type="button" class="rm-noise" data-k="${CMD.NOISE}">${ic("wave")}<span>소음 측정</span></button><button type="button" class="rm-bell" data-k="${CMD.BELL}/0">${ic("bell")}<span>주목!</span></button></footer></div>`;
    team().addEventListener("click", press);
  }
  const s = sign, box = team(), l = box.querySelector<HTMLElement>(".rm-line")!, say = !line ? "인터넷이 끊겼어요" : stage === "end" ? "칠판을 기다리는 중" : "연결됨"; if (l.textContent !== say) l.textContent = say; box.classList.toggle("is-off", !live()); (box as HTMLElement).inert = false;
  box.querySelectorAll<HTMLButtonElement>(".rm-now button, .rm-main button, footer button").forEach((b) => b.setAttribute("aria-disabled", String(!live())));
  box.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab))); const noise = box.querySelector<HTMLElement>(".rm-noise")!; noise.setAttribute("aria-pressed", String(s.noise)); noise.dataset.k = `${CMD.NOISE}/${Number(!s.noise)}`;
  part(".rm-now", now(s)); part(".rm-main", tab === "timer" ? timer(s) : tab === "pick" ? pick(s) : score(s)); tick();
}
/** 칠판에 발표나 회의가 떠 있으면 맨 위에 */
function now(s: RemoteSign) {
  const k = s.talk, c = s.council; if (k) {
    const end = k.at + 1 >= k.n, main = k.part === 0 ? "발표 시작" : k.part === 1 && k.ask ? "질문 받기" : end ? "모두 마치기" : "다음 차례";
    return `<p><b>발표 ${k.at + 1}번째</b><small>/ ${k.n}</small><span class="rm-talk" role="timer"></span></p><div class="rm-row">${k.part ? btn(CMD.TALK, Number(!k.on), k.on ? "멈춤" : "계속", k.on ? "pause" : "play") + btn(CMD.MORE, 0, "30초 더") : ""}${btn(CMD.STEP, 0, main, "", "is-main")}</div>`;
  }
  return c ? `<p><b>회의 ${c.over ? "마침" : STEPS[c.at]}</b><small>${c.over ? "" : `${c.at + 1} / ${STEPS.length}`}</small></p><div class="rm-row">${btn(CMD.PREV, 0, "뒤로", "prev", "", !c.at || c.over)}${btn(CMD.NEXT, 0, c.over ? "회의록을 판서에" : c.at === 6 ? "회의 마치기" : "다음 차례", "", "is-main")}</div>` : "";
}
const timer = (s: RemoteSign) => (s.timer ? `<div class="rm-time" role="timer"></div><div class="rm-row">${btn(CMD.RUN, Number(!s.timer.on), s.timer.on ? "멈춤" : "계속", s.timer.on ? "pause" : "play", "is-main")}${btn(CMD.ADD, 60, "1분 더")}${btn(CMD.OFF, 0, "끄기")}</div>` : `<div class="rm-grid is-time">${TIMES.map(([v, t]) => btn(CMD.TIMER, v, t)).join("")}</div>`);
const pick = (s: RemoteSign) => `<div class="rm-ball${s.pick ? "" : " is-none"}" role="status">${s.pick ? `<b>${s.pick}</b>번` : "누르면 칠판에서 한 명을 뽑아요"}</div><div class="rm-row">${s.pick ? btn(CMD.PICKED, 0, "칠판에서 닫기") : ""}${btn(CMD.PICK, 0, s.pick ? "계속 뽑기" : "한 명 뽑기", "dice", "is-main")}</div>`;
function score(s: RemoteSign) {
  const list = who === "team" ? Array.from({ length: s.teams }, (_, i) => i) : s.kids, seg = (on: boolean, set: string, text: string) => `<button type="button" data-set="${set}" data-k="${set}" aria-pressed="${on}">${text}</button>`;
  return `<div class="rm-segs"><span role="group" aria-label="누구에게">${seg(who === "team", "team", "모둠")}${seg(who === "kid", "kid", "번호")}</span><span role="group" aria-label="더하기와 빼기">${seg(!minus, "plus", "+1점")}${seg(minus, "minus", "−1점")}</span></div><div class="rm-grid is-${who}${minus ? " is-minus" : ""}">${list.map((v) => btn(who === "team" ? CMD.TEAM : CMD.KID, v * 2 + Number(minus), who === "team" ? `<b>${v + 1}</b>모둠` : `<b>${v}</b>`)).join("")}</div>`;
}
function tick() {
  if (page !== "live" || !sign) return; const set = (sel: string, v: number, soon: boolean) => { const e = app.querySelector<HTMLElement>(sel); if (!e) return; const t = time(v); if (e.textContent !== t) e.textContent = t; e.classList.toggle("is-soon", soon); }, t = sign.timer, k = sign.talk;
  if (t) { const v = Math.max(0, t.on ? until(t.end) : t.left); set(".rm-time", v, v <= 10); } if (k) { const v = k.on ? until(k.end) : k.left; set(".rm-talk", v, v <= 0 && k.part > 0); }
}
function press(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab as Tab; draw(); return; } if (d.set) { if (d.set === "team" || d.set === "kid") who = d.set; else minus = d.set === "minus"; draw(); return; }
  if ("undo" in d) { app.querySelector(".rm-told")!.classList.remove("is-on"); send(CMD.UNDO, 0, "되돌렸어요"); return; } if (!d.k) return;
  const [cmd, arg] = d.k.split("/").map(Number), v = Math.floor(arg / 2), isTeam = cmd === CMD.TEAM; b.classList.remove("is-hit"); void b.offsetWidth; b.classList.add("is-hit");
  if (isTeam || cmd === CMD.KID) send(cmd, arg, `${isTeam ? `${v + 1}모둠` : `${v}번`} ${arg % 2 ? "−1점" : "+1점"}`, true); else send(cmd, arg, cmd === CMD.BELL ? "주목 종을 울렸어요" : "");
}
