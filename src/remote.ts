// ============================================================
// 선생님 휴대폰 리모컨 (3.15.0) — 휴대폰으로 QR 을 찍으면 교실 어디서나 주목 종 · 타이머 · 뽑기 · 점수 · 발표 · 회의 · 소음 측정을 움직임
//  - 자리는 하나뿐이고, 휴대폰에 나온 네 자리 숫자를 칠판에서 확인하고 '연결하기' 를 눌러야 움직임. 그 전에 온 명령과 다른 기기의 명령은 듣지 않음
//    '아니요' 를 누르면 방을 새로 만들어, 먼저 찍은 기기는 다시 들어올 수 없음
//  - 게시된 보안 규칙을 바꾸지 않고 게임 방의 칸을 빌려 씀 (뜻은 game-proto.ts 의 packRemote · packCmd). 이름·점수·글은 보내지 않고 번호만
//  - 명령마다 차례가 있어 두 번 하지 않고, 8초가 지나 뒤늦게 온 명령은 하지 않음
//  - 연결은 기억함: 앱을 다시 켜거나 반을 바꿔도 같은 휴대폰이면 저절로 이어짐. 다섯 시간 동안 휴대폰이 안 보이면 인터넷 연결을 놓음
//  - 저장: "sb.remote" { code 방 번호, uid 확인한 휴대폰(아직이면 "") } (전담 모드에서도 모든 반이 함께)
// ============================================================
import { councilDo, councilNow } from "./council";
import { CMD, cmdOf, packRemote, pinOf, REMOTE_SEAT, REMOTE_WAIT, remoteOf, type RemoteSign } from "./game-proto";
import { esc, icons, roster } from "./groups";
import { onTick } from "./host";
import { qrSvg } from "./qr";
import { joinPage, netReady } from "./race-config";
import type { Room } from "./race-net";
import { quickScore, quickUndo, teamList } from "./score";
import { storage } from "./storage";
import { talkDo, talkNow } from "./talk";

const W = window as any, $ = (id: string) => document.getElementById(id), KEY = "sb.remote", SLEEP = 5 * 3600000;
type View = "load" | "fail" | "pair" | "ask" | "on";
let st = { code: "", uid: "" }, net: typeof import("./race-net") | null = null, room: Room | null = null, ticket = 0, failed = false, off: Array<() => void> = [];
let ack = 0, ok = true, sentAs = "", seen = 0, drawn = "", hide = 0, line = true, asking = "", sent = 0;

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
/** 휴대폰에서 온 명령. 확인한 휴대폰의 것만, 한 번씩만 */
function listen() {
  const x = paired() ? room?.run?.[st.uid]?.x : undefined; if (!x) return; const c = cmdOf(x, net!.now()); if (!c.seq || c.seq === ack) return;
  ack = c.seq; ok = false; if (!c.late) try { ok = run(c.cmd, c.arg); } catch (e) { console.error("리모컨", e); } push(true);
}
/** 바뀐 것이 있을 때만 휴대폰에 알림 */
function push(force = false) {
  if (!room || !net || !line) return; const s = { r: 0, p: paired() ? ("go" as const) : ("wait" as const), ...(paired() ? packRemote(sign()) : { seed: REMOTE_WAIT }) }, as = JSON.stringify(s);
  if (as === sentAs && !force) return; sentAs = as; sent++; void net.setState(st.code, s).catch(() => { sentAs = ""; });
}
function sign(): RemoteSign {
  const t = W.getTimerState(), k = talkNow();
  return { ack, ok, timer: t.remaining > 0 ? { on: t.running, end: t.running ? net!.toServer(t.end) : 0, left: t.remaining } : null, pick: W.pickedNow(), teams: teamList().length, kids: roster().map((x) => x.n), noise: noiseOn(), talk: k && { ...k, end: k.on ? net!.toServer(k.end) : 0 }, council: councilNow() };
}

// ---------------------------------------------------------------- 하는 일
const noiseOn = () => !$("floating-noise-meter")?.classList.contains("hidden"), timerOn = () => !$("floating-timer")?.classList.contains("hidden");
/** 한 일을 칠판에도 잠깐 보여 줌 */
function note(text: string, icon: string) {
  const b = $("remote-note"); if (!b) return; b.innerHTML = `<i data-lucide="${icon}"></i><b>${esc(text)}</b>`; icons(); b.hidden = false; b.classList.remove("is-in"); void b.offsetWidth; b.classList.add("is-in"); window.clearTimeout(hide); hide = window.setTimeout(() => { b.hidden = true; }, 2200);
}
/** 발표·회의 같은 큰 화면이 떠 있어도 그 위에 보이게. 창이 닫히면 원래대로 */
const OVER = ["modal-picker-result", "floating-timer", "floating-noise-meter"], raise = (id: string) => $(id)?.classList.add("is-remote");
function run(cmd: number, arg: number): boolean {
  const t = () => W.getTimerState(), minus = arg % 2 === 1, id = Math.floor(arg / 2);
  switch (cmd) {
    case CMD.BELL: W.playAttentionBell(); note("주목!", "megaphone"); return true;
    case CMD.TIMER: if (arg < 5 || arg > 7200) return false; W.resetTimer(); W.addTimerTime(arg); W.toggleTimer(); if (!timerOn()) W.toggleTimerPopup(); raise("floating-timer"); return true;
    case CMD.RUN: if (!t().remaining) return false; if (t().running !== (arg === 1)) W.toggleTimer(); return true;
    case CMD.ADD: if (!t().remaining || arg > 3600) return false; W.addTimerTime(arg); return true;
    case CMD.OFF: W.resetTimer(); if (timerOn()) W.toggleTimerPopup(); return true;
    case CMD.PICK: raise("modal-picker-result"); W.pickRandomNumber(); return W.pickedNow() > 0;
    case CMD.PICKED: W.closeModal("modal-picker-result"); return true;
    case CMD.TEAM: case CMD.KID: { const k = cmd === CMD.TEAM ? "g" : "p", name = quickScore(k, String(id), minus ? -1 : 1); if (!name) return false; note(`${name} ${minus ? "−1점" : "+1점"}`, minus ? "circle-minus" : "star"); return true; }
    case CMD.UNDO: if (!quickUndo()) return false; note("방금 준 점수를 되돌렸어요", "undo-2"); return true;
    case CMD.STEP: return talkDo("step"); case CMD.TALK: return talkDo(arg === 1 ? "play" : "pause"); case CMD.MORE: return talkDo("more");
    case CMD.NEXT: return councilDo(true); case CMD.PREV: return councilDo(false);
    case CMD.NOISE: if (noiseOn() !== (arg === 1)) void W.toggleNoiseMeter(); if (arg === 1) raise("floating-noise-meter"); return true;
    default: return false;
  }
}

// ---------------------------------------------------------------- 창
const now = (): View => (failed ? "fail" : !room ? "load" : paired() ? "on" : guest() && pin() ? "ask" : "pair");
const pin = () => pinOf(room?.p?.[guest()]?.c);
const DOES: Array<[string, string]> = [["megaphone", "주목 종"], ["timer", "타이머"], ["dices", "번호 뽑기"], ["trophy", "모둠·개인 점수"], ["presentation", "발표 넘기기"], ["gavel", "회의 넘기기"], ["audio-lines", "소음 측정"]];
const PHONE = (inner: string, cls = "") => `<div class="rm-phone ${cls}" aria-hidden="true"><i></i>${inner}</div>`;
function render() {
  const box = $("remote-main"); if (!box || !shown()) return; const v = now(), key = `${v}/${v === "ask" ? pin() : v === "on" ? `${awake()}${line}` : v === "pair" ? st.code : ""}`; if (key === drawn) return; asking = v === "ask" ? guest() : ""; const had = box.contains(document.activeElement); drawn = key;
  const url = joinPage(), does = `<ul class="rm-does">${DOES.map(([i, t]) => `<li><i data-lucide="${i}"></i>${t}</li>`).join("")}</ul>`;
  box.innerHTML = v === "load" ? `<div class="rm-mid" role="status"><h3>연결하는 중이에요</h3></div>`
    : v === "fail" ? `<div class="rm-mid"><h3>연결하지 못했어요</h3><p>칠판 PC의 인터넷을 확인하고 다시 눌러요. 다른 사이트는 열리는데 계속 안 되면 학교 인터넷에서 Firebase 가 막혀 있을 수 있어요.</p><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="again">다시 연결</button></div>`
    : v === "pair" ? `<div class="rm-pair"><div class="rm-qr" role="img" aria-label="리모컨 화면으로 가는 QR">${qrSvg(`${url}#${st.code}`)}</div>
        <div><h3>선생님 휴대폰으로 QR을 찍어요</h3><ol><li>휴대폰 카메라로 QR을 비추면 리모컨 화면이 열려요</li><li>휴대폰에 나온 숫자 네 개가 여기에도 보이면 ‘연결하기’를 눌러요</li></ol><p>휴대폰 한 대만 연결할 수 있어요. 학생이 먼저 찍었다면 ‘아니요’를 눌러요. 새 QR이 나와요.</p><p class="rm-url">카메라가 안 되면 ${esc(url.replace(/^https?:\/\//, "").replace(/\/$/, ""))} 에서 방 번호 <b>${st.code.slice(0, 3)} ${st.code.slice(3)}</b></p></div></div>`
    : v === "ask" ? `<div class="rm-pair" role="alertdialog" aria-label="휴대폰 연결 확인">${PHONE(`<b>${pin()}</b>`)}<div><h3>이 휴대폰을 연결할까요?</h3><p class="rm-big">선생님 휴대폰에도 같은 숫자가 보이면 연결해요.</p><p>다른 숫자가 보이면 학생이 먼저 찍은 거예요. ‘아니요’를 누르고 새 QR을 찍어요.</p><div class="rm-row"><button type="button" class="sb-w-btn" data-do="no">아니요</button><button type="button" class="sb-w-btn sb-w-btn-primary" data-do="yes">연결하기</button></div></div></div>`
    : `<div class="rm-pair">${PHONE(`<i data-lucide="${awake() ? "check" : "moon"}"></i>`, awake() ? "is-on" : "")}<div><h3>${!line ? "칠판의 인터넷이 끊겼어요" : awake() ? "휴대폰이 연결돼 있어요" : "휴대폰 화면이 꺼져 있어요"}</h3><p class="rm-big">${!line ? "다시 이어지면 저절로 연결돼요." : awake() ? "교실 어디서나 휴대폰으로 칠판을 움직일 수 있어요." : "화면을 켜고 리모컨을 열면 저절로 이어져요."}</p>${does}<p>학생 이름과 점수는 칠판에만 있고, 휴대폰과는 번호만 주고받아요.</p><div class="rm-row"><button type="button" class="sb-w-btn" data-do="off">연결 끊기</button></div></div></div>`;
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
  onTick(() => { if (!off.length) return; if (awake()) seen = Date.now(); else if (st.uid && !shown() && Date.now() - seen > SLEEP) { drop(); net?.rest(); return; } push(); });
  if (st.code && st.uid) window.setTimeout(() => { if (!off.length) void start(); }, 2500);
}
declare global { interface Window { remote: { open: typeof openRemote; forget: () => void; peek: () => unknown } } }
window.remote = { open: openRemote, forget, peek: () => ({ ...st, view: now(), pin: pin(), awake: awake(), ack, ok, sent, live: off.length > 0 }) };
