// 선생님 휴대폰 리모컨 (3.15.0, 3.16.0 에 새로 짬) — 학생 화면과 같은 주소. 칠판이 리모컨 방이라고 알리면 이 화면이 나옴
//  - 하나뿐인 자리에 앉고 네 자리 숫자를 보여 줌 → 칠판에서 확인하면 단추가 나옴
//  - 누른 일은 하나씩 보내고, 칠판이 들어준 것을 본 뒤 다음 것을 보냄. 5초 동안 답이 없으면 버림 (뒤늦게 종이 울리지 않게)
//  - 이름과 점수는 오지 않음. 번호와 남은 시간, 지금 어느 차례인지만
//  - 이 화면은 늘 최신이고 칠판은 예전 버전일 수 있음: sign.more 가 없으면(3.15.0) 그때 있던 단추만 보여 줌
import { CMD, DECK, HUGE, LABELS, packCmd, packGive, packPin, packPoint, packSel, type Panel, PANELS, PICK_MAX, pinOf, POINT_MAX, REMOTE_SEAT, remoteOf, type RemoteMore, type RemoteSign, SCENES, SIGNAL_COLOR, SIGNAL_INK, SIGNAL_SHORT, WHY } from "../src/game-proto";
import * as net from "../src/race-net";
import { closeSend, endSend, type Link, openSend } from "./send";

type Tab = "deck" | "timer" | "pick" | "score" | "more";
type Who = "team" | "kid" | "hand";
const TIMES: Array<[number, string]> = [[60, "1분"], [120, "2분"], [180, "3분"], [300, "5분"], [600, "10분"], [900, "15분"]], STEPS = ["여는 말", "지난 약속", "안건", "의견", "투표", "결정", "정리"], RULES = ["침묵", "속삭임", "대화", "발표"];
const TABS: Array<[Tab, string, string]> = [["deck", "넘기기", "deck"], ["timer", "타이머", "timer"], ["pick", "뽑기", "dice"], ["score", "점수", "star"], ["more", "화면", "grid"]];
const NAME: Record<(typeof SCENES)[number], [string, string]> = { race: ["달리기", "조"], ox: ["OX 퀴즈", "문제"], tug: ["줄다리기", "판"], cho: ["초성 퀴즈", "문제"], poll: ["QR 투표", ""], talk: ["발표 순서", ""], council: ["학급 회의", ""], works: ["작품 사진", "장"], math: ["연산 대결", ""], signal: ["신호등", ""] };
const SHOW: Array<[Panel, string, string]> = [["lunch", "급식", "meal"], ["calendar", "일정", "cal"], ["weather", "날씨", "sun"], ["morning", "아침 활동", "rise"], ["note", "메모", "note"], ["score", "점수판", "star"], ["handin", "제출물", "inbox"], ["mood", "기분 출석", "smile"], ["works", "작품 사진", "photo"], ["recess", "쉬는 시간", "glass"], ["nap", "조용히", "moon"], ["signal", "신호등", "hand"]];
const PLAY: Array<[Panel, string, string]> = [["talk", "발표 순서", "mic"], ["council", "학급 회의", "chat"], ["poll", "QR 투표", "bars"], ["ox", "OX 퀴즈", "ox"], ["cho", "초성 퀴즈", "cho"], ["race", "달리기", "flag"], ["tug", "줄다리기", "rope"], ["math", "연산 대결", "calc"]];
/** 예전 칠판은 모르는 것 */
const SINCE: Partial<Record<Panel, number>> = { works: 3, math: 5, recess: 5, nap: 6, signal: 6 };
/** 끄면 하던 것이 없어지는 창: 한 번 더 눌러야 꺼짐 */
const ASKS = new Set<Panel>(["nap", "signal"]); let shut: Panel | "" = "", shutAt = 0, helped = "";
const IC: Record<string, string> = {
  bell: '<path d="M3 11l14-6v14L3 13z"/><path d="M7 14.5V19h3v-3.4"/><path d="M20 9.5a4 4 0 010 5"/>', timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>', dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01" stroke-width="3.2"/>',
  star: '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z"/>', wave: '<path d="M3 10v4M7.5 6v12M12 9v6M16.5 4v16M21 10v4"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>', play: '<path d="M7 4.5l12 7.5-12 7.5z"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', undo: '<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 010 11H9"/>',
  deck: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/>', grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>',
  dark: '<rect x="3" y="4" width="18" height="12" rx="2" fill="currentColor"/><path d="M12 16v4M8 20h8"/>', low: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 12h5"/>', high: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 12h5M18.5 9.5v5"/>', mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>', media: '<path d="M4 6l8 6-8 6z"/><path d="M16 6v12M20 6v12"/>',
  people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M3 19.5c.4-3.4 2.8-5.5 6-5.5s5.6 2.1 6 5.5"/><path d="M15.5 5.3a3.5 3.5 0 010 6.4M17.8 14.5c1.8.8 2.9 2.6 3.2 5"/>', board: '<rect x="3" y="4.5" width="18" height="13" rx="2"/><path d="M7 9h7M7 13h4"/>', list: '<path d="M8 6.5h12M8 12h12M8 17.5h12M4 6.5h.01M4 12h.01M4 17.5h.01"/>', focus: '<path d="M4 9V5.5A1.5 1.5 0 015.5 4H9M15 4h3.5A1.5 1.5 0 0120 5.5V9M20 15v3.5a1.5 1.5 0 01-1.5 1.5H15M9 20H5.5A1.5 1.5 0 014 18.5V15"/>',
  ring: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15zM10 20.5h4"/>', meal: '<path d="M6 3.5v6a2.5 2.5 0 005 0v-6M8.5 3.5v17M17 20.5v-7h-2.5c0-5 1-8.5 2.5-10z"/>', cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>', rise: '<path d="M3 18.5h18M6.5 18.5a5.5 5.5 0 0111 0M12 4v4.5M4.5 11l2 1.5M19.5 11l-2 1.5"/>',
  note: '<path d="M5 4h14v10.5L13.5 20H5z"/><path d="M13.5 20v-5.5H19M8.5 8.5h7"/>', inbox: '<path d="M4 13.5l2.5-8h11l2.5 8V19H4z"/><path d="M4 13.5h4.5a3.5 3.5 0 007 0H20"/>', smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1.8 2.6 5.2 2.6 7 0M9 9.5h.01M15 9.5h.01"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3"/>', chat: '<path d="M4 5h16v11h-8.5L7 20v-4H4z"/>', bars: '<path d="M5.5 20v-7M12 20V4.5M18.5 20v-10" stroke-width="3.4"/>',
  moon: '<path d="M19.5 14.500A8 8 0 119.500 4.500a6.500 6.500 0 0010 10z"/><path d="M16 4h4l-4 4.500h4"/>', hand: '<path d="M7.500 12.500V6.500a1.500 1.500 0 013 0V11M10.500 11V4.500a1.500 1.500 0 013 0V11M13.500 11V5.500a1.500 1.500 0 013 0V13M16.500 12V8.500a1.500 1.500 0 013 0V15c0 3.500-2.500 6-6 6-3 0-4.500-1.200-6-3.500L4.300 13.800c-.9-1.600 1.200-2.800 2.300-1.500z"/>', qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.500v2.500H14zM20 14v2.500M17.500 20H20v-1M14 20h1"/>',
  photo: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-3 5 4.5"/>', camera: '<path d="M4 7.5h3.5L9 5h6l1.5 2.5H20A1.5 1.5 0 0121.5 9v9A1.5 1.5 0 0120 19.5H4A1.5 1.5 0 012.5 18V9A1.5 1.5 0 014 7.5z"/><circle cx="12" cy="13.2" r="3.6"/>', turn: '<path d="M19.5 12a7.5 7.5 0 11-2.4-5.5"/><path d="M20 3.5v4h-4"/>', trash: '<path d="M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  ox: '<circle cx="7" cy="12" r="4"/><path d="M14 8l7 8M21 8l-7 8"/>', cho: '<path d="M5 5.5h6v6M14 5.5v6h6M5 19.5h15" /><circle cx="8" cy="15.5" r="0.5"/>', flag: '<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>', rope: '<path d="M3 12h18M12 8.5v7M6 9.5l-3 2.5 3 2.5M18 9.5l3 2.5-3 2.5"/>', glass: '<path d="M6.5 3.5h11M6.5 20.5h11M8 3.5c0 5 8 6 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 6-8 8.5s8 3.5 8 8.5"/>', calc: '<path d="M8 4v7M4.500 7.500h7M14.500 7.500h6M5 14.500l5.500 5.500M10.500 14.500L5 20M14.500 17.300h6M17.500 14.300h.01M17.500 20.300h.01"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
};
const ic = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
interface Job { cmd: number; arg: number; said: string; undo?: boolean; more?: boolean; back?: (r: { ok: boolean; why?: number }) => void }
let app: HTMLElement, code = "", mine = "", asked = false, line = true, sign: RemoteSign | null = null, stage = "", page = "", stops: Array<() => void> = [], beat = 0, r = 0;
let tab: Tab = "timer", who: Who = "team", amount = 1, own = false, less = false, size = 5, heads = 1, many = false, minutes = 7, seq = 0, busy = 0, wait = 0, hide = 0, sure = 0, q: Job[] = [];
const picked = new Set<number>();

const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* 진동 없음 */ } };
const time = (s: number) => { const v = Math.abs(s); return `${s < 0 ? "+" : ""}${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`; };
const until = (end: number) => Math.ceil((end - net.now()) / 1000), team = () => app.querySelector<HTMLElement>(".rm")!, signed = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v)}`;
function card(name: string, title: string, text: string, big = "", row = "") { if (page === name) return; page = name; app.innerHTML = `<div class="page mid rm-card">${big}<h1>${title}</h1><p>${text}</p>${row}</div>`; }
/** 이 휴대폰에만 남기는 것: 마지막에 보던 칸, 화면 켜 두기. 막혀 있어도 그냥 씀 */
const keep = (k: string, v?: string) => { try { if (v !== undefined) localStorage.setItem(`rm.${k}`, v); return localStorage.getItem(`rm.${k}`) ?? ""; } catch { return v ?? ""; } };

// ---------------------------------------------------------------- 휴대폰 화면 켜 두기
let lock: { release(): Promise<void> } | null = null, stay = false;
async function stayOn() { if (!stay || lock || document.hidden || !stage) return; try { lock = await (navigator as any).wakeLock.request("screen"); (lock as any).addEventListener("release", () => { lock = null; }); } catch { lock = null; } }
function letGo() { void lock?.release().catch(() => undefined); lock = null; }
document.addEventListener("visibilitychange", () => { if (!document.hidden) void stayOn(); });

export function stopRemote() { stops.forEach((f) => f()); stops = []; clearInterval(beat); clearTimeout(wait); clearTimeout(hide); clearTimeout(sure); mine = page = stage = ""; asked = false; sign = null; q = []; busy = seq = sure = 0; line = true; picked.clear(); many = false; endSend(); letGo(); }
export const isRemote = () => stage !== "";

/** 방의 상태나 자리가 바뀔 때마다 */
export function showRemote(s: net.RoomState, seats: Record<string, string> | null, at: { app: HTMLElement; code: string }) {
  if (stage === "") {
    app = at.app; code = at.code; document.title = "하루이음 리모컨"; document.body.classList.add("is-remote"); const bar = document.querySelector('meta[name="theme-color"]'), dark = matchMedia("(prefers-color-scheme: dark)"), tint = () => bar?.setAttribute("content", dark.matches ? "#18211d" : "#f3f5ef"); tint(); dark.addEventListener("change", tint); stops.push(() => dark.removeEventListener("change", tint));
    const was = keep("tab"); if (TABS.some(([k]) => k === was)) tab = was as Tab; stay = keep("stay") === "1";
    stops.push(net.online((on) => { line = on; if (on && mine) void net.here(code).catch(() => undefined); draw(); })); beat = window.setInterval(tick, 250);
  }
  stage = s.p; r = s.r; if (!seats) return; const has = seats[REMOTE_SEAT]; if (!has || has !== net.me()) closeSend();
  if (has && has !== net.me()) { mine = ""; card("full", "다른 휴대폰이 연결돼 있어요", "칠판의 ‘휴대폰 리모컨’ 창에서 연결을 끊은 뒤 새 QR을 찍어요."); return; }
  if (!has) { if (!asked) void sit(); return; }
  if (!mine) { mine = "?"; void net.myInfo(code).then((m) => { mine = pinOf(m?.c) || "?"; page = ""; draw(); }).catch(() => undefined); void net.here(code).catch(() => undefined); }
  sign = s.p === "wait" || !s.b ? null : remoteOf(s); if (!seq) seq = ((sign?.ack ?? 0) + 1 + Math.floor(Math.random() * 400)) % 999; // 새로 고치기 전에 보낸 것과 겹치지 않게
  const h = sign?.more?.signal?.help ?? [], was = helped.split(","); if (h.some((x) => !was.includes(String(x)))) buzz(80); helped = h.join(); // 도와 달라는 학생이 늘면 짧게 떨림
  if (sign && busy && sign.ack === busy) done(sign); if (sign) void stayOn(); draw();
}
async function sit() {
  asked = true; const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0"); card("sit", "연결하는 중이에요", "잠깐만 기다려요.");
  try { await net.sit(code, REMOTE_SEAT, packPin(pin)); mine = pin; page = ""; void net.here(code).catch(() => undefined); draw(); }
  catch { card("fail", "연결하지 못했어요", "인터넷을 확인하고 다시 눌러요.", "", `<button class="main">다시 연결</button>`); app.querySelector(".main")?.addEventListener("click", () => location.reload()); }
}

// ---------------------------------------------------------------- 보내기
const live = () => line && stage === "go" && !!sign;
function send(cmd: number, arg = 0, said = "", undo = false) { if (!live() || q.length > 7) return; buzz(18); q.push({ cmd, arg, said, undo }); pump(); }
/** 한 일의 결과를 기다림 (사진·글 보내기) */
const order = (cmd: number, arg: number) => new Promise<{ ok: boolean; why?: number }>((back) => { if (!live() || q.length > 7) { back({ ok: false }); return; } q.push({ cmd, arg, said: "", back }); pump(); });
const LINK: Link = { get code() { return code; }, live: () => live(), ver: () => sign?.more?.ver ?? 1, order, tell: (t) => tell(t) };
/** 줄 점수. '직접' 을 골랐으면 적은 수 (비워 두었으면 0) */
const point = () => (own ? (less ? -size : size) : amount);
/** 고른 여럿에게 한꺼번에: 번호를 나눠 보내고 마지막에 점수. 중간에 막히면 남은 것도 보내지 않음 */
function give(ids: number[], text: string, to = who, v = point()) { if (!live() || !ids.length || q.length) return; if (!v) { tell("몇 점인지 먼저 적어요", false, true); app.querySelector<HTMLElement>(".rm-own input")?.focus(); return; } buzz(18); q.push(...packSel(ids).map((arg) => ({ cmd: CMD.SEL as number, arg, said: "", more: true })), ...(Math.abs(v) > 5 ? [{ cmd: CMD.POINT as number, arg: packPoint(v), said: "", more: true }] : []), { cmd: CMD.GIVE, arg: packGive(to === "team" ? 0 : 1, Math.abs(v) > 5 ? HUGE : v, ids.length), said: `${text} ${signed(v)}점`, undo: true }); picked.clear(); pump(); }
function pump() {
  if (busy || !q.length) return; busy = seq = (seq % 999) + 1; team()?.classList.add("is-busy"); const c = q[0]; void net.sendRun(code, { r, x: packCmd(seq, c.cmd, c.arg, net.now()), w: 0, k: 0, t: 0 }).catch(() => lost());
  clearTimeout(wait); wait = window.setTimeout(lost, c.back ? 9000 : 5000);
}
function lost() { clearTimeout(wait); busy = 0; const left = q; q = []; team()?.classList.remove("is-busy"); const mail = left.filter((c) => c.back); mail.forEach((c) => c.back!({ ok: false })); if (mail.length < left.length) tell("칠판이 답하지 않아요. 다시 눌러 봐요", false, true); }
/** 안 된 까닭을 다음에 할 일로 */
const excuse = (c: Job | undefined, why = 0) => why === WHY.NO_DECK ? "칠판에 넘길 자료가 없어요. 파워포인트를 먼저 띄워요" : why === WHY.BUSY ? "칠판에서 하던 것을 먼저 마쳐요" : why === WHY.CHANGED ? "칠판 화면이 바뀌었어요. 다시 눌러요" : why === WHY.AGAIN ? "점수가 들어가지 않았어요. 다시 골라요"
  : c?.cmd === CMD.NEXT ? "칠판에서 먼저 적거나 고를 것이 있어요" : c?.cmd === CMD.UNDO ? "되돌릴 점수가 없어요" : c?.cmd === CMD.SUB ? "남은 시간이 1분보다 짧아요" : c?.cmd === CMD.PICK ? "칠판의 명렬표에 학생이 없어요" : c?.cmd === CMD.GROUP ? "칠판에 모둠이 없어요" : c?.cmd === CMD.HAND ? "빼 둔 번호예요" : "칠판에서 할 수 없었어요";
function done(s: RemoteSign) {
  clearTimeout(wait); busy = 0; const c = q.shift(); if (!s.ok && c?.more) { const left = q; q = []; left.forEach((x) => x.back?.({ ok: false })); } if (!q.length) team()?.classList.remove("is-busy");
  if (c?.back) c.back({ ok: s.ok, why: s.why }); else if (!s.ok) tell(excuse(c, s.why), false, true); else if (c?.said) tell(c.said, !!c.undo); pump();
}
/** 위쪽 한 줄 알림. 점수를 주면 되돌리기 단추도 */
function tell(text: string, undo = false, bad = false) {
  const b = app.querySelector<HTMLElement>(".rm-told"); if (!b) return; b.className = `rm-told is-on${bad ? " is-bad" : ""}`; b.innerHTML = `<span>${text}</span>${undo ? `<button type="button" data-undo>${ic("undo")}되돌리기</button>` : ""}`; clearTimeout(hide); hide = window.setTimeout(() => b.classList.remove("is-on"), undo ? 6000 : 3200); if (bad) buzz(120);
}

// ---------------------------------------------------------------- 그리기
/** 바뀐 칸만 새로 그림 (누르던 단추가 사라지지 않게) */
function part(sel: string, html: string) { const e = app.querySelector<HTMLElement>(sel)!; if (e.dataset.html === html) return; const f = e.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined, y = e.querySelector(".rm-roll, .rm-grid")?.scrollTop ?? 0; e.dataset.html = html; e.innerHTML = html; e.hidden = !html; if (y) { const l = e.querySelector(".rm-roll, .rm-grid"); if (l) l.scrollTop = y; } if (f) e.querySelector<HTMLElement>(`[data-k="${f}"]`)?.focus({ preventScroll: true }); }
const btn = (cmd: number, arg: number, text: string, icon = "", cls = "", off = false, on?: boolean) => `<button type="button" class="${cls}" data-k="${cmd}/${arg}"${off ? " disabled" : ""}${on === undefined ? "" : ` aria-pressed="${on}"`}>${icon ? ic(icon) : ""}<span>${text}</span></button>`;
/** 휴대폰 안에서만 바뀌는 단추 (칠판에 보내지 않음) */
const set = (k: string, text: string, on?: boolean, cls = "", off = false, name = "") => `<button type="button" class="${cls}" data-set="${k}" data-k="${k}"${off ? " disabled" : ""}${on === undefined ? "" : ` aria-pressed="${on}"`}${name ? ` aria-label="${name}"` : ""}>${text}</button>`;
const row = (...b: string[]) => `<div class="rm-row">${b.join("")}</div>`, seg = (name: string, ...b: string[]) => `<div class="rm-seg" role="group" aria-label="${name}">${b.join("")}</div>`;
const tabsOf = (m: RemoteMore | null) => TABS.filter(([k]) => k !== "deck" || !!m?.deck);

function draw() {
  if (!mine || !stage) return;
  if (stage === "wait" || !sign) { if (stage === "end") card("off", "칠판을 기다리고 있어요", "칠판에서 하루이음을 켜거나 ‘휴대폰 리모컨’ 창을 열면 이어져요."); else card(`pin${mine}`, "칠판에 같은 숫자가 보이나요?", "칠판에서 ‘연결하기’를 누르면 바로 쓸 수 있어요.", mine === "?" ? "" : `<b class="rm-pin">${mine}</b>`); return; }
  if (page !== "live") {
    page = "live"; app.innerHTML = `<div class="rm"><div class="rm-top"><p class="rm-when" role="status"></p><span class="rm-line" role="status"></span></div><section class="rm-now" aria-label="지금 칠판에서 하는 일"></section>
      <section class="rm-main" role="tabpanel"></section><p class="rm-told" role="status"></p><div class="rm-foot"><button type="button" class="rm-bell" data-k="${CMD.BELL}/0">${ic("bell")}<span>주목!</span></button><button type="button" class="rm-send" data-set="send" data-k="send">${ic("camera")}<span>보내기</span></button></div><nav class="rm-tabs" role="tablist" aria-label="할 일"></nav></div>`;
    team().addEventListener("click", press);
    // 적는 동안에는 다시 그리지 않음 (자판이 닫히지 않게)
    team().addEventListener("input", (e) => { const f = e.target as HTMLInputElement; if (f.dataset.k !== "size") return; const v = f.value.replace(/\D/g, "").replace(/^0+/, ""); if (f.value !== v) f.value = v; size = Math.min(POINT_MAX, Number(v)); });
    team().addEventListener("focusin", (e) => { const f = e.target as HTMLInputElement; if (f.dataset.k === "size") f.select(); });
    team().addEventListener("keydown", (e) => { const f = e.target as HTMLInputElement; if (f.dataset.k === "size" && e.key === "Enter") f.blur(); });
  }
  const s = sign, m = s.more, box = team(), l = box.querySelector<HTMLElement>(".rm-line")!, say = !line ? "인터넷이 끊겼어요" : stage === "end" ? "칠판을 기다리는 중" : "연결됨", tabs = tabsOf(m), at = tabs.some(([k]) => k === tab) ? tab : "timer"; if (l.textContent !== say) l.textContent = say; box.classList.toggle("is-off", !live());
  if (who === "hand" && !m) who = "team"; if (!m && Math.abs(amount) > 1) amount = 1; if ((m?.ver ?? 0) < 4) own = false; const all = who === "team" ? s.teams : 0; picked.forEach((v) => { if (who === "team" ? v >= all : !s.kids.includes(v)) picked.delete(v); }); // 그새 없어진 모둠·번호는 고른 것에서 뺌
  part(".rm-tabs", tabs.map(([k, t, i]) => `<button type="button" role="tab" data-tab="${k}" data-k="tab-${k}" aria-selected="${k === at}">${ic(i)}<span>${t}</span></button>`).join("")); const moved = box.dataset.tab !== at; box.dataset.tab = at;
  part(".rm-now", now(s)); part(".rm-main", at === "deck" ? slides(m!) : at === "timer" ? timer(s) : at === "pick" ? pick(s) : at === "score" ? score(s) : board(s)); const pt = box.querySelector<HTMLInputElement>(".rm-own input"); if (pt && !pt.dataset.on) { pt.dataset.on = "1"; pt.value = size ? String(size) : ""; } if (moved) { const roll = box.querySelector(".rm-roll, .rm-grid"); if (roll) roll.scrollTop = 0; }
  box.querySelectorAll<HTMLButtonElement>(".rm-now button, .rm-main button, .rm-foot button").forEach((b) => { if (!b.dataset.set || b.dataset.set === "send") b.setAttribute("aria-disabled", String(!live())); }); tick();
}

/** 칠판에 종·발표·회의·놀이가 떠 있으면 맨 위에. 칠판에 나와 있는 단추를 그대로 */
const now = (s: RemoteSign) => scene(s) + kept(s.more);
/** 칠판 구석에 떠 있으면서 계속 도는 것: 신호등, 조용히 지키기 (3.21.0) */
function kept(m: RemoteMore | null) {
  const l = m?.signal, z = m?.nap, left = z?.min ? `${z.min}분 남음` : "";
  return `${l ? `<div class="rm-keep"><p><b>${l.kind ? "이해도 신호등" : "다 했어요 신호등"}</b><small>${l.all}명 들어옴</small></p><div class="rm-lamps">${SIGNAL_SHORT[l.kind].map((t, i) => `<span style="--c:${SIGNAL_COLOR[i]};--i:${SIGNAL_INK[i]}"${l.n[i] ? "" : ' class="is-none"'}><b>${l.n[i]}</b>${t}</span>`).join("")}</div>${l.help.length ? `<p class="rm-help" role="status">${SIGNAL_SHORT[l.kind][2]} <b>${l.help.map((n) => `${n}번`).join(", ")}</b></p>` : ""}${row(btn(CMD.SIGNAL, 2, "칠판에 QR", "qr"), btn(CMD.SIGNAL, 1, l.kind ? "다시 묻기" : "다음 활동", "undo", "", !l.all))}</div>` : ""}${z ? `<div class="rm-keep"><p><b>${["", "조용히 지키기", "쉿, 자고 있어요", "앗, 깼어요!", "잠깐 멈췄어요", "끝까지 조용히 지켰어요"][z.at] ?? "조용히 지키기"}</b><small>${left}</small></p>${row(btn(CMD.NAP, 0, ["", "시작", "잠깐 멈춤", "잠깐 멈춤", "계속", "한 번 더"][z.at] ?? "시작", z.at === 2 || z.at === 3 ? "pause" : "play", z.at === 2 || z.at === 3 ? "" : "is-main"))}</div>` : ""}`;
}
function scene(s: RemoteSign) {
  const k = s.talk, c = s.council, m = s.more, w = m?.scene && SCENES[m.scene.kind] === "works" ? m.scene : null, bell = m?.alarm ? `<div class="rm-ring"><b>종이 울리고 있어요</b>${btn(CMD.HUSH, 0, "종 끄기", "", "is-main")}</div>` : "";
  if (w) return `${bell}${works(w)}`; // 발표나 놀이 위에 떠 있음
  if (k) {
    const end = k.at + 1 >= k.n, main = k.part === 0 ? "발표 시작" : k.part === 1 && k.ask ? "질문 받기" : end ? "모두 마치기" : "다음 차례";
    return `${bell}<p><b>발표 ${k.at + 1}번째</b><small>/ ${k.n}</small><span class="rm-talk" role="timer"></span></p>${row(k.part ? btn(CMD.TALK, Number(!k.on), k.on ? "멈춤" : "계속", k.on ? "pause" : "play") + btn(CMD.MORE, 0, "30초 더") : "", btn(CMD.STEP, 0, main, "", "is-main"))}`;
  }
  if (c) return `${bell}<p><b>회의 ${c.over ? "마침" : STEPS[c.at]}</b><small>${c.over ? "" : `${c.at + 1} / ${STEPS.length}`}</small></p>${row(btn(CMD.PREV, 0, "뒤로", "prev", "", !c.at || c.over), btn(CMD.NEXT, 0, c.over ? "회의록을 판서에" : c.at === 6 ? "회의 마치기" : "다음 차례", "", "is-main"))}`;
  const g = m?.scene; if (!g || !SCENES[g.kind]) return bell; const [name, unit] = NAME[SCENES[g.kind]], step = g.of ? `${g.at} / ${g.of}${unit}` : "", got = g.all ? `${g.n}명 / ${g.all}명` : g.n ? `${g.n}명 들어옴` : "", out = sure ? set("exit", "정말 그만하기", undefined, "rm-out is-sure") : set("exit", ic("x"), undefined, "rm-out", false, `${name} ${g.out === 2 ? "그만하기" : "닫기"}`);
  return `${bell}<p><b>${name}</b><small>${[step, got].filter(Boolean).join(", ")}</small>${out}</p>${g.acts.length ? `<div class="rm-acts">${g.acts.map((a) => (LABELS[a.label] ? btn(CMD.TAP, a.label, LABELS[a.label], "", a.main ? "is-main" : "") : "")).join("")}</div>` : `<p class="rm-hint">칠판에서 고르면 여기에 단추가 나와요</p>`}`;
}

/** 칠판에 띄운 작품 사진 */
function works(g: NonNullable<RemoteMore["scene"]>) {
  const tap = (label: (typeof LABELS)[number], text: string, icon = "", cls = "") => { const i = LABELS.indexOf(label); return g.acts.some((a) => a.label === i) ? btn(CMD.TAP, i, text, icon, cls) : ""; };
  const turn = tap("앞 사진", "앞 사진", "prev") + tap("다음 사진", "다음 사진", "next", "is-main"), rest = tap("나란히 보기", "나란히", "grid") + tap("한 장씩 보기", "한 장씩 보기", "photo") + tap("돌리기", "돌리기", "turn") + tap("판서에 넣기", "판서에", "board") + tap("알림장에 넣기", "알림장에", "list") + tap("이 사진 지우기", "지우기", "trash") + tap("정말 지우기", "정말?", "trash", "is-sure");
  return `<p><b>작품 사진</b><small>${g.at ? `${g.at} / ${g.of}` : g.of ? `${g.of}장` : ""}</small>${set("exit", ic("x"), undefined, "rm-out", false, "작품 사진 닫기")}</p>${turn ? row(turn) : ""}${rest ? row(rest).replace("rm-row", "rm-row is-small") : ""}`;
}

// ---------------------------------------------------------------- 넘기기
const key = (k: (typeof DECK)[number], text: string, icon: string, cls = "", off = false) => btn(CMD.DECK, DECK.indexOf(k), text, icon, cls, off);
function slides(m: RemoteMore) {
  const none = m.deck <= 1, show = m.deck === 4, edit = m.deck === 3, say = show ? "슬라이드 쇼를 넘기고 있어요" : edit ? "파워포인트가 열려 있어요" : none ? "" : "칠판에서 마지막으로 쓴 창을 넘겨요";
  return `${none ? `<div class="rm-none"><b>칠판에 띄운 자료가 없어요</b><p>칠판 컴퓨터에서 파워포인트, 한쇼, PDF나 인터넷 창을 열면 여기서 넘길 수 있어요.</p></div>` : `<p class="rm-hint">${say}</p><div class="rm-turn">${key("prev", "이전", "prev")}${key("next", "다음", "next", edit ? "" : "is-main")}</div>`}
    ${none ? "" : show ? row(key("black", "검은 화면", "dark"), key("end", "쇼 끝내기", "x")) : edit ? row(key("start", "슬라이드 쇼 시작", "play", "is-main")) : ""}
    ${row(key("down", "작게", "low"), key("mute", "소리 끔", "mute"), key("up", "크게", "high"), m.video ? btn(CMD.VIDEO, m.video === 2 ? 0 : 1, m.video === 2 ? "멈춤" : "재생", m.video === 2 ? "pause" : "play") : key("media", "재생·멈춤", "media")).replace("rm-row", "rm-row is-small")}`;
}

// ---------------------------------------------------------------- 타이머 · 뽑기
function timer(s: RemoteSign) {
  const t = s.timer, m = s.more; if (t) return `<div class="rm-time" role="timer"></div>${row(m ? btn(CMD.SUB, 60, "1분 빼기", "minus") : "", btn(CMD.ADD, 60, "1분 더하기", "plus"))}${row(btn(CMD.OFF, 0, "끄기"), btn(CMD.RUN, Number(!t.on), t.on ? "멈춤" : "계속", t.on ? "pause" : "play", "is-main"))}`;
  return `<div class="rm-grid is-time">${TIMES.map(([v, x]) => btn(CMD.TIMER, v, x)).join("")}</div><div class="rm-step">${set("less", ic("minus"), undefined, "", minutes <= 1, "시간 줄이기")}<b>${minutes}분</b>${set("plus", ic("plus"), undefined, "", minutes >= 90, "시간 늘리기")}${btn(CMD.TIMER, minutes * 60, "시작", "play", "is-main")}</div>`;
}
function pick(s: RemoteSign) {
  const m = s.more, g = m?.team ?? 0, all = s.pick ? [s.pick, ...(m?.also ?? [])] : [], n = all.length, on = n || g, max = Math.min(PICK_MAX, s.kids.length); if (heads > max) heads = Math.max(1, max);
  const ball = n > 1 ? all.map((v) => `<b>${v}</b>`).join("") : n ? `<b>${s.pick}</b>번` : g ? `<b>${g}</b>모둠` : "누르면 칠판에서 뽑아요", v = m ? Math.max(1, point()) : 1, plus = n > 1 || v > 1 ? set("reward", `${ic("star")}<span>${n > 1 ? `${n}명 모두` : n ? `${s.pick}번` : `${g}모둠`} +${v}점</span>`) : btn(n ? CMD.KID : CMD.TEAM, n ? s.pick * 2 : (g - 1) * 2, `${n ? `${s.pick}번` : `${g}모둠`} +1점`, "star");
  return `${(m?.ver ?? 0) >= 3 && max > 1 ? seg("몇 명", ...Array.from({ length: max }, (_, i) => set(`heads-${i + 1}`, `${i + 1}명`, heads === i + 1))) : ""}<div class="rm-ball${on ? "" : " is-none"}${n > 1 ? ` is-many${n === 4 ? " is-4" : ""}` : ""}" role="status">${ball}</div>${on ? row(btn(CMD.PICKED, 0, "칠판에서 닫기"), plus) : ""}${row(m ? btn(CMD.GROUP, 0, "모둠 뽑기", "people", g ? "is-main" : "") : "", btn(CMD.PICK, (m?.ver ?? 0) >= 3 ? heads : 0, heads > 1 ? `${heads}명 뽑기` : n ? "계속 뽑기" : "한 명 뽑기", "dice", g ? "" : "is-main"))}`;
}

// ---------------------------------------------------------------- 점수 · 제출물
function score(s: RemoteSign) {
  const m = s.more, w = (k: Who, t: string) => set(`who-${k}`, t, who === k), head = seg("누구에게", w("team", "모둠"), w("kid", "번호"), m ? w("hand", "제출물") : ""); if (who === "hand" && m) return head + hand(s, m);
  const list = who === "team" ? Array.from({ length: s.teams }, (_, i) => i) : s.kids, label = (v: number) => (who === "team" ? `<b>${v + 1}</b>모둠` : `<b>${v}</b>`), a = (v: number) => set(`amount-${v}`, `${signed(v)}`, !own && amount === v, v < 0 ? "is-less" : "", false, `${Math.abs(v)}점 ${v < 0 ? "빼기" : "더하기"}`), n = picked.size, minus = own ? less : amount < 0;
  return `<div class="rm-segs">${head}${seg("몇 점", ...(m ? [-1, 1, 2, 3] : [-1, 1]).map(a), ...((m?.ver ?? 0) >= 4 ? [set("own", "직접", own)] : []))}${own ? `<div class="rm-own">${seg("더하기와 빼기", set("sign-0", "더하기", !less), set("sign-1", "빼기", less, "is-less"))}<label><input inputmode="numeric" maxlength="3" autocomplete="off" enterkeyhint="done" data-k="size" aria-label="몇 점">점</label></div>` : ""}</div>${list.length ? `<div class="rm-grid is-${who}${minus ? " is-minus" : ""}${many ? " is-many" : ""}">${list.map((v) => (many ? set(`sel-${v}`, label(v), picked.has(v)) : own || Math.abs(amount) > 1 ? set(`one-${v}`, label(v)) : btn(who === "team" ? CMD.TEAM : CMD.KID, v * 2 + Number(amount < 0), label(v)))).join("")}</div>` : `<div class="rm-none"><b>${who === "team" ? "모둠" : "학생"}이 없어요</b><p>칠판의 ‘모둠’에서 먼저 만들어요.</p></div>`}
    ${m && list.length ? (many ? row(set("many", "그만"), set("all", n === list.length ? "비우기" : "모두"), set("give", n ? `${n}${who === "team" ? "모둠" : "명"}에게 ${own ? `점수 ${less ? "빼기" : "주기"}` : `${signed(amount)}점`}` : "골라요", undefined, "is-main", !n)) : row(set("many", `${ic("check")}여럿 골라 한꺼번에`))) : ""}`;
}
function hand(s: RemoteSign, m: RemoteMore) {
  const h = m.hand; if (!h) return `<div class="rm-none"><b>칠판에 제출물 창을 띄우면</b><p>교실을 돌면서 낸 번호를 여기서 눌러 둘 수 있어요.</p>${btn(CMD.OPEN, PANELS.indexOf("handin"), "제출물 창 띄우기", "inbox", "is-main")}</div>`;
  if (!h.of) return `<div class="rm-none"><b>걷고 있는 제출물이 없어요</b><p>칠판에서 이름을 적어 하나 만들어요.</p></div>`; const kids = s.kids.filter((n) => !h.off.includes(n)), got = kids.filter((n) => h.done.includes(n)).length;
  return `<div class="rm-hand">${btn(CMD.HANDAT, 0, "", "prev", "", h.of < 2).replace("<button", '<button aria-label="앞의 제출물"')}<p><b>${got}명 냈어요</b><small>${kids.length - got ? `${kids.length - got}명 남음` : "모두 냈어요"}${h.of > 1 ? `, ${h.at}번째 / ${h.of}개` : ""}</small></p>${btn(CMD.HANDAT, 1, "", "next", "", h.of < 2).replace("<button", '<button aria-label="다음 제출물"')}</div><div class="rm-grid is-kid is-hand">${s.kids.map((n) => btn(CMD.HAND, n, `<b>${n}</b>`, "", "", h.off.includes(n), h.done.includes(n))).join("")}</div>`;
}

// ---------------------------------------------------------------- 화면
function board(s: RemoteSign) {
  const m = s.more, sw = (cmd: number, on: boolean, text: string, icon: string) => btn(cmd, Number(!on), text, icon, "rm-sw", false, on), stayRow = `<button type="button" class="rm-sw is-wide" data-set="stay" data-k="stay" aria-pressed="${stay}">${ic("phone")}<span>휴대폰 화면 켜 두기</span></button>`, noise = sw(CMD.NOISE, s.noise, "소음 측정", "wave");
  if (!m) return `<div class="rm-roll"><div class="rm-tiles">${noise}</div>${stayRow}<p class="rm-hint">칠판의 하루이음을 새 버전으로 올리면 자료 넘기기, 여럿에게 점수 주기, 화면 바꾸기도 할 수 있어요.</p></div>`;
  const known = ([k]: [Panel, string, string]) => (m.ver ?? 2) >= (SINCE[k] ?? 0), tile = ([k, t, i]: [Panel, string, string]) => { const n = PANELS.indexOf(k), on = m.open.includes(n); if (on && ASKS.has(k) && shut !== k) return set(`shut-${k}`, `${ic(i)}<span>${t}</span>`, true); return btn(on ? CMD.SHUT : CMD.OPEN, n, on && shut === k ? "정말 끄기" : t, i, on && shut === k ? "is-less" : "", false, on); };
  return `<div class="rm-roll">${seg("칠판 화면", btn(CMD.MODE, 0, "판서", "board", "", false, !m.notice), btn(CMD.MODE, 1, "알림장", "list", "", false, m.notice))}
    <div class="rm-tiles is-sw">${sw(CMD.FOCUS, m.focus, "집중 모드", "focus")}${noise}${sw(CMD.BELLS, m.bells, "교시 종", "ring")}</div>
    ${m.rule < 0 ? "" : `<h2>학습 약속</h2>${seg("학습 약속", ...RULES.map((t, i) => btn(CMD.RULE, i, t, "", "", false, m.rule === i)))}`}
    <h2>칠판에 띄우기</h2><div class="rm-tiles">${SHOW.filter(known).map(tile).join("")}</div><h2>활동과 놀이</h2><div class="rm-tiles">${PLAY.filter(known).map(tile).join("")}</div>${stayRow}</div>`;
}

/** 지금 교시와 남은 분. 칠판과 휴대폰의 시계가 같은 나라에 있다고 보고 분만 셈 */
function when(m: RemoteMore | null) {
  if (!m?.period) return ["하루이음 리모컨", ""]; const d = new Date(net.now()), left = m.until - d.getHours() * 60 - d.getMinutes(), p = m.period, ok = left >= 0 && left <= 180; // 터무니없이 크면 칠판의 시계가 어긋난 것 (3.16.0 칠판) → 적지 않음
  return p === 20 ? ["점심시간", ok ? `${left}분 남음` : ""] : p === 21 ? ["쉬는 시간", ok ? `${left}분 남음` : ""] : p === 22 ? ["수업 전", ok && left <= 90 ? `${left}분 뒤 시작` : ""] : [`${p}교시`, ok ? `${left}분 남음` : ""];
}
function tick() {
  if (page !== "live" || !sign) return; const put = (sel: string, v: number, soon: boolean) => { const e = app.querySelector<HTMLElement>(sel); if (!e) return; const t = time(v); if (e.textContent !== t) e.textContent = t; e.classList.toggle("is-soon", soon); }, t = sign.timer, k = sign.talk;
  if (t) { const v = Math.max(0, t.on ? until(t.end) : t.left); put(".rm-time", v, v <= 10); } if (k) { const v = k.on ? until(k.end) : k.left; put(".rm-talk", v, v <= 0 && k.part > 0); }
  const [a, b] = when(sign.more); part(".rm-when", `<b>${a}</b>${b ? `<small>${b}</small>` : ""}`);
}

// ---------------------------------------------------------------- 누르기
function local(k: string) {
  const [name, v] = k.split("-", 2), n = Number(k.slice(name.length + 1)), list = !sign ? [] : who === "team" ? Array.from({ length: sign.teams }, (_, i) => i) : sign.kids; buzz(10);
  if (name === "send") { if (live()) openSend(LINK); else tell("칠판과 이어진 뒤에 보낼 수 있어요", false, true); return; }
  if (name === "heads") heads = n; else if (name === "reward") { const l = sign?.pick ? [sign.pick, ...(sign.more?.also ?? [])] : []; const v = Math.max(1, point()); if (l.length) give(l, l.length > 1 ? `${l.length}명` : `${l[0]}번`, "kid", v); else if (sign?.more?.team) give([sign.more.team - 1], `${sign.more.team}모둠`, "team", v); } else if (name === "who") { who = v as Who; picked.clear(); many = false; } else if (name === "amount") { amount = n; own = false; } else if (name === "own") own = true; else if (name === "sign") less = n === 1; else if (name === "many") { many = !many; picked.clear(); } else if (name === "all") { const full = picked.size === list.length; picked.clear(); if (!full) list.forEach((x) => picked.add(x)); }
  else if (name === "sel") { if (!picked.delete(n)) picked.add(n); } else if (name === "one") give([n], who === "team" ? `${n + 1}모둠` : `${n}번`); else if (name === "give") give([...picked], `${picked.size}${who === "team" ? "모둠" : "명"}`);
  else if (name === "less") minutes = Math.max(1, minutes - (minutes > 10 ? 5 : 1)); else if (name === "plus") minutes = Math.min(90, minutes + (minutes >= 10 ? 5 : 1)); // 10분까지는 1분씩, 그 위는 5분씩
  else if (name === "stay") { stay = !stay; keep("stay", stay ? "1" : "0"); if (stay) { if (!("wakeLock" in navigator)) { stay = false; tell("이 휴대폰에서는 할 수 없어요. 휴대폰 설정에서 화면 켜짐 시간을 늘려요", false, true); } else void stayOn(); } else letGo(); }
  else if (name === "shut") { shut = v as Panel; clearTimeout(shutAt); shutAt = window.setTimeout(() => { shut = ""; draw(); }, 3500); }
  else if (name === "exit") { if (sign?.more?.scene?.out === 2 && !sure) sure = window.setTimeout(() => { sure = 0; draw(); }, 3500); else { clearTimeout(sure); sure = 0; send(CMD.EXIT); } }
  draw(); if (name === "own") app.querySelector<HTMLInputElement>(".rm-own input")?.focus();
}
function press(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button"); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab as Tab; keep("tab", tab); picked.clear(); many = false; buzz(10); draw(); return; } if (d.set) { local(d.set); return; }
  if ("undo" in d) { app.querySelector(".rm-told")!.classList.remove("is-on"); send(CMD.UNDO, 0, "되돌렸어요"); return; } if (!d.k) return;
  const [cmd, arg] = d.k.split("/").map(Number), v = Math.floor(arg / 2), isTeam = cmd === CMD.TEAM; b.classList.remove("is-hit"); void b.offsetWidth; b.classList.add("is-hit");
  if (isTeam || cmd === CMD.KID) send(cmd, arg, `${isTeam ? `${v + 1}모둠` : `${v}번`} ${arg % 2 ? "−1점" : "+1점"}`, true); else send(cmd, arg, cmd === CMD.BELL ? "주목 종을 울렸어요" : "");
}
