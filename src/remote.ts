// ============================================================
// 선생님 휴대폰 리모컨 (3.15.0) — 휴대폰으로 QR 을 찍으면 교실 어디서나 칠판을 움직임
//  - 3.16.0: 발표 자료 넘기기(host.ts 의 deck), 여럿에게 점수, 모둠 뽑기, 제출물, 화면 바꾸기와 창 여닫기, 학습 약속, 종 끄기,
//    큰 화면 도구(달리기·OX·줄다리기·초성·투표·발표·회의)에 나와 있는 단추를 휴대폰에서도 (scene: 글이 LABELS 에 있는 단추만)
//  - 3.17.0: 작품 사진과 글 받기 (CMD.MAIL · SHOW). 확인한 휴대폰의 uid 를 up 에 적어 주면 그 휴대폰만 mail 칸에 올릴 수 있고, 받는 즉시 지움
//  - 자리는 하나뿐이고, 휴대폰에 나온 네 자리 숫자를 칠판에서 확인하고 '연결하기' 를 눌러야 움직임. 그 전에 온 명령과 다른 기기의 명령은 듣지 않음
//    '아니요' 를 누르면 방을 새로 만들어, 먼저 찍은 기기는 다시 들어올 수 없음
//  - 게시된 보안 규칙을 바꾸지 않고 게임 방의 칸을 빌려 씀 (뜻은 game-proto.ts 의 packRemote · packCmd). 칠판에서는 이름·점수·글을 보내지 않고 번호만
//  - 명령마다 차례가 있어 두 번 하지 않고, 8초가 지나 뒤늦게 온 명령은 하지 않음
//  - 연결은 기억함: 앱을 다시 켜거나 반을 바꿔도 같은 휴대폰이면 저절로 이어짐. 다섯 시간 동안 휴대폰이 안 보이면 인터넷 연결을 놓음
//  - 저장: "sb.remote" { code 방 번호, uid 확인한 휴대폰(아직이면 "") } (전담 모드에서도 모든 반이 함께)
// ============================================================
import { councilDo, councilNow } from "./council";
import { CMD, cmdOf, DECK, giveOf, HUGE, labelOf, LABELS, MAIL, packRemote, type Panel, PANELS, pinOf, pointOf, REMOTE_SEAT, REMOTE_WAIT, type RemoteMore, remoteOf, type RemoteSign, SCENES, selOf, WHY } from "./game-proto";
import { esc, icons, roster } from "./groups";
import { handNow, handTap, handTurn } from "./handin";
import { bringToFront, deck, onTick } from "./host";
import { napDo, napNow } from "./nap";
import { qrSvg } from "./qr";
import { joinPage, netReady } from "./race-config";
import type { Room } from "./race-net";
import { quickMany, quickScore, quickUndo, teamList } from "./score";
import { computeStatus } from "./shell";
import { signalDo, signalNow } from "./signal";
import { storage } from "./storage";
import { talkDo, talkNow } from "./talk";
import { addWork, worksNow } from "./works";
import { videoDo, videoNow } from "./youtube";

const W = window as any, $ = (id: string) => document.getElementById(id), KEY = "sb.remote", SLEEP = 5 * 3600000;
type View = "load" | "fail" | "pair" | "ask" | "on";
let st = { code: "", uid: "" }, net: typeof import("./race-net") | null = null, room: Room | null = null, ticket = 0, failed = false, off: Array<() => void> = [];
let ack = 0, ok = true, why = 0, acting = false, sentAs = "", seen = 0, drawn = "", hide = 0, line = true, asking = "", sent = 0;
/** 넘길 자료의 상태 (host.ts 의 deck) · 여럿 고르기로 받아 둔 차례 */
let slides = 0, picks: number[] = [], points = 0;

function load() { let s: any = {}; try { s = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { /* 처음부터 */ } return { code: /^[A-Z2-9]{6}$/.test(s.code) ? s.code : "", uid: typeof s.uid === "string" ? s.uid : "" }; }
const save = () => (st.code ? storage.setItem(KEY, JSON.stringify(st)) : storage.removeItem(KEY));
const shown = () => !!$("modal-remote")?.classList.contains("active");
/** 지금 자리에 앉은 휴대폰 */
const guest = () => room?.seat?.[REMOTE_SEAT] ?? "";
const paired = () => !!st.uid && guest() === st.uid;
const awake = () => paired() && room?.on?.[st.uid] === true;

// ---------------------------------------------------------------- 방
function drop() { ticket++; off.forEach((f) => f()); off = []; room = null; sentAs = ""; }
/** 방을 닫고 잊음. 휴대폰에는 '연결을 끊었어요' 가 나옴 */
function forget() { const k = st.code; drop(); st = { code: "", uid: "" }; save(); if (k) void net?.closeRoom(k).catch(() => undefined); }
async function start() {
  drop(); failed = false; const mine = ticket; render();
  try {
    net = await import("./race-net"); await net.within(net.connect()); if (mine !== ticket) return;
    if (!st.uid) { if (st.code) void net.closeRoom(st.code).catch(() => undefined); const k = await net.openRoom([Number(REMOTE_SEAT)], REMOTE_WAIT); if (mine !== ticket) { void net.closeRoom(k); return; } st = { code: k, uid: "" }; save(); }
    const k = st.code; seen = Date.now(); let first = true;
    off.push(net.watchRoom(k, (r) => {
      if (!r) { const again = shown(); drop(); st = { code: "", uid: "" }; save(); if (again) void start(); return; } // 방이 없어졌거나 이 칠판의 방이 아님
      room = r; if (first) { first = false; ack = remoteOf(r.s).ack; } listen(); render(); push();
    }), net.online((on) => { line = on; if (on) { void net!.endWhenGone(k).catch(() => undefined); push(true); } render(); }));
  } catch (e) { console.warn("리모컨", e); if (mine === ticket) { failed = true; render(); if (st.uid) window.setTimeout(() => { if (mine === ticket && failed) void start(); }, 60000); } } // 켤 때 인터넷이 늦게 잡혀도 이어지게
}
/** 휴대폰에서 온 명령. 확인한 휴대폰의 것만, 한 번씩만. 하는 동안(acting)에는 알리지 않음: 방을 고치면 그 자리에서 push 가 불려 '못 했다' 가 먼저 나감 */
function listen() {
  const x = paired() ? room?.run?.[st.uid]?.x : undefined; if (!x) return; const c = cmdOf(x, net!.now()); if (!c.seq || c.seq === ack) return;
  ack = c.seq; ok = false; why = 0; const mine = ticket, end = (r: number | boolean) => { acting = false; ok = r === true; why = typeof r === "number" ? r : 0; if (mine !== ticket) return; push(true); [350, 1000].forEach((ms) => window.setTimeout(() => push(), ms)); }; // 창이 열리거나 방이 만들어지는 일은 조금 뒤에 한 번 더 알림
  if (c.late) { end(false); return; } if (shown()) W.closeModal("modal-remote"); // 연결 창이 방금 시킨 일을 가리지 않게
  let r: Done = false; acting = true; try { r = run(c.cmd, c.arg); } catch (e) { console.error("리모컨", e); }
  if (r instanceof Promise) { r.then(end, (e) => { console.error("리모컨", e); end(false); }); } else end(r);
}
/** 바뀐 것이 있을 때만 휴대폰에 알림. 일을 하는 중이면(acting) 끝난 뒤에 */
function push(force = false) {
  if (!room || !net || !line || acting) return; const s = { r: 0, p: paired() ? ("go" as const) : ("wait" as const), ...(paired() ? packRemote(sign()) : { seed: REMOTE_WAIT }) }, as = JSON.stringify(s);
  if (as === sentAs && !force) return; sentAs = as; sent++; void net.setState(st.code, s).catch(() => { sentAs = ""; });
}
function sign(): RemoteSign {
  const t = W.getTimerState(), k = talkNow();
  return { ack, ok, ...(why ? { why } : {}), more: more(), timer: t.remaining > 0 ? { on: t.running, end: t.running ? net!.toServer(t.end) : 0, left: t.remaining } : null, pick: W.pickedNow(), teams: teamList().length, kids: roster().map((x) => x.n), noise: noiseOn(), talk: k && { ...k, end: k.on ? net!.toServer(k.end) : 0 }, council: councilNow() };
}

// ---------------------------------------------------------------- 하는 일
const noiseOn = () => !$("floating-noise-meter")?.classList.contains("hidden"), timerOn = () => !$("floating-timer")?.classList.contains("hidden");
/** 한 일을 칠판에도 잠깐 보여 줌 */
function note(text: string, icon: string) {
  const b = $("remote-note"); if (!b) return; b.innerHTML = `<i data-lucide="${icon}"></i><b>${esc(text)}</b>`; icons(); b.hidden = false; b.classList.remove("is-in"); void b.offsetWidth; b.classList.add("is-in"); window.clearTimeout(hide); hide = window.setTimeout(() => { b.hidden = true; }, 2200);
}
/** 발표·회의 같은 큰 화면이 떠 있어도 그 위에 보이게. 창이 닫히면 원래대로 */
const OVER = ["modal-picker-result", "floating-timer", "floating-noise-meter", "floating-nap", "floating-signal", "floating-score", "floating-handin", "floating-mood", "floating-popup-note", "modal-lunch", "modal-calendar", "modal-weather"], raise = (id: string) => $(id)?.classList.add("is-remote");
/** 칠판에 보여 주려고 누른 것이면, 파워포인트 같은 다른 창 밑에 있어도 하루이음을 앞으로 */
const front = () => { if (!document.hasFocus()) void bringToFront(); };

/** 휴대폰에서 여닫는 창. 큰 화면 도구(SCENES)는 한 번에 하나만 */
const visible = (id: string) => { const e = $(id); return !!e && !e.hidden && !e.classList.contains("hidden") && (!e.classList.contains("modal") || e.classList.contains("active")); };
const float = (id: string, set: (on: boolean) => void) => ({ id, on: () => visible(id), set: (on: boolean) => { set(on); if (on) { raise(id); W.raiseFloating?.(id); } } });
const modal = (id: string, open: () => void) => ({ id, on: () => visible(id), set: (on: boolean) => { if (on) { open(); raise(id); } else W.closeModal(id); } });
const stage = (id: string) => ({ id, on: () => visible(id), set: (on: boolean) => (on ? W[id].open() : W[id].close()) });
const PANEL: Record<Panel, { id: string; on: () => boolean; set: (on: boolean) => void }> = {
  talk: stage("talk"), council: stage("council"), ox: stage("ox"), cho: stage("cho"), poll: stage("poll"), race: stage("race"), tug: stage("tug"), math: stage("math"), works: stage("works"),
  nap: float("floating-nap", (on) => W.nap.toggle(on)), signal: { id: "signal", on: () => W.signal.on(), set: (on) => { if (on) W.signal.open(); else W.signal.off(); } },
  score: float("floating-score", (on) => W.score.toggle(on)), handin: float("floating-handin", (on) => W.handin.toggle(on)), mood: float("floating-mood", (on) => W.mood.toggle(on)), note: float("floating-popup-note", (on) => { if (on !== visible("floating-popup-note")) W.togglePopupNote(); }),
  morning: { id: "morning", on: () => W.morning.on(), set: (on) => { if (on) { W.recess.hide(); W.morning.show(); } else W.morning.hide(); } },
  recess: { id: "recess", on: () => W.recess.on(), set: (on) => { if (on) { if (W.morning.on()) W.morning.hide(); W.recess.show(); } else W.recess.hide(); } },
  lunch: modal("modal-lunch", () => W.openLunchModal()), calendar: modal("modal-calendar", () => W.openCalendar()), weather: modal("modal-weather", () => W.openWeather()),
};
/** 하던 놀이·발표 (작품 사진은 그 위에 잠깐 뜨는 것이라 뺌) */
const under = () => SCENES.find((id) => id !== "works" && visible(id));
const big = () => (visible("works") ? "works" : under());
/** 큰 화면 도구에 지금 보이는 단추 (가려 놓은 창이 위에 있으면 그 안의 것만) */
function buttons(id: string) {
  const el = $(id)!, box = [...el.querySelectorAll<HTMLElement>(".ox-veil")].pop() ?? el, out: Array<{ b: HTMLButtonElement; label: number; main: boolean }> = [];
  box.querySelectorAll<HTMLButtonElement>("button[data-do], button[data-split]").forEach((b) => { if (b.disabled || !b.getClientRects().length || b.matches(".rc-x, .rc-quit:not(.rc-end)")) return; const label = labelOf((b.querySelector("b") ?? b).textContent ?? ""); if (label >= 0 && !out.some((o) => o.label === label)) out.push({ b, label, main: b.matches(".is-main, .rc-go") }); });
  return out.sort((a, b) => Number(b.main) - Number(a.main)).slice(0, 6);
}
const quitOf = (id: string) => [...$(id)!.querySelectorAll<HTMLElement>(".rc-quit:not(.tk-min):not(.rc-end)")].find((b) => b.getClientRects().length);
const num = (id: string, sel: string) => ($(id)!.querySelector(sel)?.textContent?.match(/\d+/g) ?? []).map(Number);
function scene(): RemoteMore["scene"] {
  const id = big(); if (!id || id === "council" || (id === "talk" && talkNow())) return null; // 회의와 발표 무대는 따로 알림
  if (id === "works") return { kind: SCENES.indexOf(id), ...worksNow(), n: 0, all: 0, acts: buttons(id).map(({ label, main }) => ({ label, main })), out: 1 };
  const no = num(id, ".ox-no"), lobby = num(id, ".rc-lobby .rc-go small"), votes = id === "poll" ? W.poll.peek() : null, n = votes ? (votes.phase === "open" || votes.phase === "shut" ? [votes.cast, votes.voters.length] : lobby) : num(id, ".ox-count").length === 2 ? num(id, ".ox-count") : lobby;
  return { kind: SCENES.indexOf(id), at: no[0] ?? 0, of: no[1] ?? 0, n: n[0] ?? 0, all: n[1] ?? 0, acts: buttons(id).map(({ label, main }) => ({ label, main })), out: quitOf(id) ? 2 : 1 };
}
/** 교시가 끝나는 때(0시부터 분)를 진짜 시각으로 (3.16.1). 교실 컴퓨터의 시계가 몇 분 빠르거나 늦어도 휴대폰의 남은 시간이 칠판과 같게 */
function realEnd(m: number) { if (!m || !net) return m; const d = new Date(); d.setHours(0, m, 0, 0); const e = new Date(net.toServer(d.getTime())); return e.getHours() * 60 + e.getMinutes(); }
function more(): RemoteMore {
  const s = computeStatus(); return { alarm: visible("modal-alarm"), focus: document.body.classList.contains("sb-focus"), notice: W.getBoardMode() === "notice", bells: W.isBellEnabled(), video: videoNow(), rule: W.getActivityMode(), period: s.no ?? 0, until: realEnd(s.until ?? 0), open: PANELS.flatMap((k, i) => (PANEL[k].on() ? [i] : [])), scene: scene(), deck: slides, hand: handNow(), team: W.pickedTeamNow(), also: W.pickedAlso(), signal: signalNow(), nap: napNow() };
}
function openPanel(k: Panel): number | boolean {
  const p = PANEL[k], now = under(); if (!p) return false; front(); if (p.on() && k !== "talk") return true;
  if (k !== "works" && (SCENES as readonly string[]).includes(k) && visible("works")) W.works.close();
  if (k !== "works" && (SCENES as readonly string[]).includes(k) && now && now !== k) { if (quitOf(now) || now === "council" || talkNow()) return WHY.BUSY; W[now].close(); } // 하던 놀이를 휴대폰에서 실수로 덮지 않게
  if ((SCENES as readonly string[]).includes(k)) W.grow?.close(); // 캐릭터 키우기 화면 뒤에 가리지 않게 (3.22.0)
  p.set(true); return p.on();
}
const signed = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v)}점`;

type Done = number | boolean | Promise<number | boolean>;
/** 되면 true, 안 되면 false 나 까닭(WHY) */
function run(cmd: number, arg: number): Done {
  W.classes?.touch?.(); // 휴대폰으로 무언가 하는 중에는 전담 모드가 저절로 반을 바꾸지 않게
  W.recess?.touch?.(); if (cmd === CMD.MODE || cmd === CMD.FOCUS) W.recess?.hide?.(); // 칠판을 쓰는 중이면 쉬는 시간 화면이 덮지 않게 (3.20.0)
  const t = () => W.getTimerState(), minus = arg % 2 === 1, id = Math.floor(arg / 2);
  switch (cmd) {
    case CMD.BELL: W.playAttentionBell(); note("주목!", "megaphone"); return true;
    case CMD.TIMER: if (arg < 5 || arg > 7200) return false; W.resetTimer(); W.addTimerTime(arg); W.toggleTimer(); if (!timerOn()) W.toggleTimerPopup(); raise("floating-timer"); front(); return true;
    case CMD.RUN: if (!t().remaining) return false; if (t().running !== (arg === 1)) W.toggleTimer(); return true;
    case CMD.ADD: if (!t().remaining || arg > 3600) return false; W.addTimerTime(arg); return true;
    case CMD.OFF: W.resetTimer(); if (timerOn()) W.toggleTimerPopup(); return true;
    case CMD.SUB: if (t().remaining <= arg) return false; W.adjustTimerTime(-arg); return true;
    case CMD.PICK: raise("modal-picker-result"); front(); W.pickRandomNumber(arg || 1); return W.pickedNow() > 0;
    case CMD.GROUP: raise("modal-picker-result"); front(); W.pickTeam(); return W.pickedTeamNow() > 0;
    case CMD.PICKED: W.closeModal("modal-picker-result"); return true;
    case CMD.TEAM: case CMD.KID: { const k = cmd === CMD.TEAM ? "g" : "p", name = quickScore(k, String(id), minus ? -1 : 1); if (!name) return false; note(`${name} ${minus ? "−1점" : "+1점"}`, minus ? "circle-minus" : "star"); return true; }
    case CMD.SEL: { const s = selOf(arg); picks = s.first ? s.list : [...picks, ...s.list]; return true; }
    case CMD.POINT: points = pointOf(arg); return points ? true : WHY.AGAIN;
    case CMD.GIVE: {
      const g = giveOf(arg), ids = picks; if (g.v === HUGE) g.v = points; picks = []; points = 0; if (!ids.length || ids.length % 100 !== g.n || !g.v) return WHY.AGAIN; const got = quickMany(g.who ? "p" : "g", ids.map(String), g.v); if (!got.length) return false;
      note(`${got.length > 3 ? `${got.slice(0, 2).join(", ")} 외 ${got.length - 2}${g.who ? "명" : "모둠"}` : got.join(", ")} ${signed(g.v)}`, g.v < 0 ? "circle-minus" : "star"); return true;
    }
    case CMD.UNDO: if (!quickUndo()) return false; note("방금 준 점수를 되돌렸어요", "undo-2"); return true;
    case CMD.STEP: return talkDo("step"); case CMD.TALK: return talkDo(arg === 1 ? "play" : "pause"); case CMD.MORE: return talkDo("more");
    case CMD.NEXT: return councilDo(true); case CMD.PREV: return councilDo(false);
    case CMD.NOISE: if (noiseOn() !== (arg === 1)) void W.toggleNoiseMeter(); if (arg === 1) { raise("floating-noise-meter"); front(); } return true;
    case CMD.OPEN: return openPanel(PANELS[arg]);
    case CMD.SHUT: { const p = PANEL[PANELS[arg]]; if (!p) return false; if (p.on()) p.set(false); return true; }
    case CMD.MODE: W.shell.setBoardMode(arg === 1 ? "notice" : "board"); front(); return true;
    case CMD.FOCUS: W.shell.toggleFocus(arg === 1); front(); return true;
    case CMD.RULE: if (arg > 3 || W.getActivityMode() < 0) return false; W.setActivityMode(arg); note(["0단계: 침묵", "1단계: 속삭임", "2단계: 대화", "3단계: 발표"][arg], ["volume-x", "message-square", "users", "megaphone"][arg]); return true;
    case CMD.BELLS: if (W.isBellEnabled() !== (arg === 1)) W.shell.toggleBell(); note(arg === 1 ? "교시 종을 켰어요" : "교시 종을 껐어요", arg === 1 ? "bell-ring" : "bell-off"); return true;
    case CMD.HUSH: if (!visible("modal-alarm")) return WHY.CHANGED; W.closeModal("modal-alarm"); return true;
    case CMD.DECK: { const k = DECK[arg]; if (!k) return false; return deck.press(k).then(async (r) => { slides = await deck.state(); return r === "ok" ? true : r === "none" ? WHY.NO_DECK : false; }); }
    case CMD.TAP: { const id = big(), b = id && LABELS[arg] ? buttons(id).find((x) => x.label === arg)?.b : undefined; if (!b) return WHY.CHANGED; front(); b.click(); return true; }
    case CMD.EXIT: { const id = big(); if (!id) return WHY.CHANGED; const q = quitOf(id); if (q) q.click(); else W[id].close(); return true; }
    case CMD.HAND: return handTap(arg); case CMD.HANDAT: return handTurn(arg === 1 ? 1 : -1); case CMD.VIDEO: return videoDo(arg === 1);
    case CMD.MAIL: return room?.up === st.uid ? true : net!.letUp(st.code, st.uid).then((r) => (r === "ok" ? true : r === "rules" ? WHY.RULES : false));
    case CMD.SHOW: return receive(arg);
    case CMD.SIGNAL: if (arg === 2) { const now = under(); if (now && now !== "signal" && (quitOf(now) || now === "council" || talkNow())) return WHY.BUSY; front(); } return signalDo(arg) || WHY.CHANGED;
    case CMD.NAP: return napDo() || WHY.CHANGED;
    default: return false;
  }
}

// ---------------------------------------------------------------- 사진·글 받기 (3.17.0)
const nap = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
/** 다 온 것이면 한 줄로 이어서 */
function whole(id: number) { const m = room?.mail; if (!m || m.id !== id) return null; let s = ""; for (let i = 0; i < m.n; i++) { const d = (m.d as Record<number, string> | undefined)?.[i]; if (typeof d !== "string") return null; s += d; } return { k: m.k, s }; }
async function receive(id: number): Promise<number | boolean> {
  const code = st.code; let m = whole(id); for (let i = 0; !m && i < 30; i++) { await nap(100); m = whole(id); } void net!.dropMail(code).catch(() => undefined); // 인터넷에는 받을 때까지만
  if (!m || code !== st.code) return WHY.LOST;
  if (m.k === MAIL.BOARD || m.k === MAIL.NOTICE) return write(m.s, m.k === MAIL.NOTICE);
  if (m.k !== MAIL.PHOTO && m.k !== MAIL.PHOTOS) return false; let b: Blob; try { b = new Blob([Uint8Array.from(atob(m.s), (c) => c.charCodeAt(0))], { type: "image/jpeg" }); } catch { return WHY.LOST; }
  front(); return (await addWork(b, m.k === MAIL.PHOTOS)) || WHY.LOST;
}
/** 판서나 알림장 맨 아래에 붙임. 다른 쪽을 보고 있었으면 바꾼 뒤에 */
async function write(text: string, notice: boolean): Promise<boolean> {
  const want = notice ? "notice" : "board", ready = () => W.isBoardSettled() && W.getBoardMode() === want, lines = text.replace(/\r/g, "").trim().split("\n"); if (!lines[0]) return false;
  W.recess?.hide?.(); W.shell.setBoardMode(want); for (let i = 0; !ready() && i < 40; i++) await nap(60); if (!ready()) return false;
  const had = document.activeElement as HTMLElement | null; W.boardEditor.appendHTML(lines.map((l) => `<p>${esc(l)}</p>`).join("")); if (big()) had?.focus?.({ preventScroll: true }); front(); note(`${notice ? "알림장" : "판서"}에 글을 넣었어요`, "square-pen"); return true;
}

// ---------------------------------------------------------------- 창
const now = (): View => (failed ? "fail" : !room ? "load" : paired() ? "on" : guest() && pin() ? "ask" : "pair");
const pin = () => pinOf(room?.p?.[guest()]?.c);
const DOES: Array<[string, string]> = [["presentation", "발표 자료 넘기기"], ["megaphone", "주목 종"], ["timer", "타이머"], ["dices", "번호·모둠 뽑기"], ["trophy", "점수 주기"], ["inbox", "제출물 확인"], ["circle-question-mark", "퀴즈와 놀이 진행"], ["gavel", "발표·회의 넘기기"], ["image", "작품 사진 띄우기"], ["square-pen", "판서·알림장에 글 넣기"], ["utensils", "급식·일정 띄우기"], ["volume-x", "학습 약속"]];
const PHONE = (inner: string, cls = "") => `<div class="rm-phone ${cls}" aria-hidden="true"><i></i>${inner}</div>`;
function render() {
  const box = $("remote-main"); if (!box || !shown()) return; const v = now(), key = `${v}/${v === "ask" ? pin() : v === "on" ? `${awake()}${line}` : v === "pair" ? st.code : ""}`; if (key === drawn) return; asking = v === "ask" ? guest() : ""; const had = box.contains(document.activeElement); drawn = key;
  const url = joinPage(), does = `<ul class="rm-does">${DOES.map(([i, t]) => `<li><i data-lucide="${i}"></i>${t}</li>`).join("")}</ul>`;
  box.innerHTML = v === "load" ? `<div class="rm-mid" role="status"><h3>연결하는 중이에요</h3></div>`
    : v === "fail" ? `<div class="rm-mid"><h3>연결하지 못했어요</h3><p>칠판 PC의 인터넷을 확인하고 다시 눌러요. 다른 사이트는 열리는데 계속 안 되면 학교 인터넷에서 Firebase 가 막혀 있을 수 있어요.</p><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="again">다시 연결</button></div>`
    : v === "pair" ? `<div class="rm-pair"><div class="rm-qr" role="img" aria-label="리모컨 화면으로 가는 QR">${qrSvg(`${url}#${st.code}`)}</div>
        <div><h3>선생님 휴대폰으로 QR을 찍어요</h3><ol><li>휴대폰 카메라로 QR을 비추면 리모컨 화면이 열려요</li><li>휴대폰에 나온 숫자 네 개가 여기에도 보이면 ‘연결하기’를 눌러요</li></ol><p>휴대폰 한 대만 연결할 수 있어요. 학생이 먼저 찍었다면 ‘아니요’를 눌러요. 새 QR이 나와요.</p><p class="rm-url">카메라가 안 되면 ${esc(url.replace(/^https?:\/\//, "").replace(/\/$/, ""))} 에서 방 번호 <b>${st.code.slice(0, 3)} ${st.code.slice(3)}</b></p></div></div>`
    : v === "ask" ? `<div class="rm-pair" role="alertdialog" aria-label="휴대폰 연결 확인">${PHONE(`<b>${pin()}</b>`)}<div><h3>이 휴대폰을 연결할까요?</h3><p class="rm-big">선생님 휴대폰에도 같은 숫자가 보이면 연결해요.</p><p>다른 숫자가 보이면 학생이 먼저 찍은 거예요. ‘아니요’를 누르고 새 QR을 찍어요.</p><div class="rm-row"><button type="button" class="sb-w-btn" data-do="no">아니요</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="yes">연결하기</button></div></div></div>`
    : `<div class="rm-pair">${PHONE(`<i data-lucide="${awake() ? "check" : "moon"}"></i>`, awake() ? "is-on" : "")}<div><h3>${!line ? "칠판의 인터넷이 끊겼어요" : awake() ? "휴대폰이 연결돼 있어요" : "휴대폰 화면이 꺼져 있어요"}</h3><p class="rm-big">${!line ? "다시 이어지면 저절로 연결돼요." : awake() ? "교실 어디서나 휴대폰으로 칠판을 움직일 수 있어요." : "화면을 켜고 리모컨을 열면 저절로 이어져요."}</p>${does}<p>학생 이름과 점수는 칠판에만 있고, 휴대폰에는 번호만 보내요. 휴대폰에서 보낸 사진과 글은 칠판이 받으면 인터넷에서 바로 지워요.</p><div class="rm-row"><button type="button" class="sb-w-btn" data-do="off">연결 끊기</button></div></div></div>`;
  icons(); if (v === "ask" || had) (box.querySelector<HTMLElement>(".sb-w-btn-primary") ?? box.parentElement!.querySelector<HTMLElement>(".sb-win-x"))?.focus({ preventScroll: true });
}
export function openRemote() { const m = $("modal-remote"); if (!m) return; drawn = ""; m.classList.remove("closing"); m.classList.add("active"); if (off.length) render(); else void start(); }
function act(what: string) {
  if (what === "again") void start(); else if (what === "no") { forget(); void start(); } else if (what === "off") { forget(); W.closeModal("modal-remote"); }
  else if (what === "yes" && guest() && guest() === asking) { st.uid = guest(); save(); ack = room?.run?.[st.uid] ? cmdOf(room.run[st.uid].x, 0).seq : 0; ok = true; push(true); render(); note("휴대폰을 연결했어요", "smartphone"); } // 확인하기 전에 눌러 둔 것은 하지 않음
}
export function initRemote() {
  const m = $("modal-remote"); if (!m || !netReady()) return; st = load();
  $("remote-main")!.addEventListener("click", (e) => { const d = (e.target as HTMLElement).closest<HTMLElement>("[data-do]")?.dataset.do; if (d) act(d); });
  // 연결하지 않고 창을 닫으면 방도 닫음 (아무도 보지 않는 QR 을 남기지 않게)
  let was = false; new MutationObserver(() => { const on = shown(); if (was && !on && !st.uid) forget(); was = on; }).observe(m, { attributes: true, attributeFilter: ["class"] });
  for (const id of OVER) { const e = $(id); if (e) new MutationObserver(() => { if (e.classList.contains("is-remote") && (id.startsWith("modal") ? !e.classList.contains("active") : e.classList.contains("hidden"))) e.classList.remove("is-remote"); }).observe(e, { attributes: true, attributeFilter: ["class"] }); }
  // 올리다 만 사진은 2분 뒤에 지움
  onTick(() => { if (!off.length) return; if (room?.mail && line && net!.now() - room.mail.at > 120000) void net!.dropMail(st.code).catch(() => undefined); if (awake()) void deck.state().then((v) => { slides = v; }); if (awake()) seen = Date.now(); else if (st.uid && !shown() && Date.now() - seen > SLEEP) { drop(); net?.rest(); return; } push(); });
  if (st.code && st.uid) window.setTimeout(() => { if (!off.length) void start(); }, 2500);
}
declare global { interface Window { remote: { open: typeof openRemote; forget: () => void; peek: () => unknown; deck: typeof deck } } }
window.remote = { open: openRemote, forget, deck, peek: () => ({ ...st, view: now(), pin: pin(), awake: awake(), ack, ok, sent, live: off.length > 0 }) };
