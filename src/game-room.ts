// ============================================================
// QR 대기실 (3.8.0, 달리기 3.6.0 에서 떼어 냄) — 방 만들기 · QR · 들어온 학생 · 내보내기 · 신호 보내기. 달리기 · OX 퀴즈 · 줄다리기가 함께 씀
//  - 이름과 점수는 칠판에만. 방에는 번호와 캐릭터만 있음 (통신 race-net.ts, 신호 뜻 game-proto.ts)
//  - 저장: "sb.room" 열어 둔 방 번호 (앱이 갑자기 꺼져 남은 방은 다음에 열 때 지움)
// ============================================================
import { esc, icons, nameOf, roster } from "./groups";
import { qrSvg } from "./qr";
import { askOf, idOf, packLook } from "./game-proto";
import { nextWear, slotsOf, wearOf } from "./grow";
import { bare, BANDS, CHARS, charOf, charURL, lookOf } from "./race-art";
import { joinPage } from "./race-config";
import type { Room, RoomState } from "./race-net";
import { personScore } from "./score";
import { storage } from "./storage";
import type { Slot } from "./wear";

/** char: 꾸민 모습까지 담긴 글 (wear.ts) */
export interface Kid { n: number; name: string; char: string; band: string; score: number; uid?: string }
const KEY = "sb.room";
/** 달리기에서 고른 캐릭터를 다른 게임에서도 */
function chosen(): Record<string, string> { try { return JSON.parse(storage.getItem("sb.race") || "{}")?.c ?? {}; } catch { return {}; } }
export const charFor = (n: number, c: Record<string, string>) => charOf(c[n])?.id ?? CHARS[(n - 1 + CHARS.length * 9) % CHARS.length].id;
export const everyone = (c = chosen()): Kid[] => roster().map((k) => ({ n: k.n, name: nameOf(k, k.n), char: lookOf(charFor(k.n, c), wearOf(k.n)), band: BANDS[(k.n - 1 + 90) % BANDS.length], score: personScore(k.n) }));

/** 이 학생의 캐릭터를 정함 (캐릭터 키우기, 학생이 자기 기기에서 고른 것). 달리기의 준비 화면도 같은 것을 씀 → "sb:char" */
export function setChar(n: number, id: string) {
  let s: any = {}; try { s = JSON.parse(storage.getItem("sb.race") || "{}") || {}; } catch { /* 처음 */ } s.c = { ...s.c, [n]: id }; storage.setItem("sb.race", JSON.stringify(s));
  document.dispatchEvent(new CustomEvent("sb:char", { detail: { n, id } }));
}

export const quitButton = (to = "setup", text = "그만하기") => `<button type="button" class="rc-quit" data-do="${to}"><i data-lucide="undo-2"></i>${text}</button>`;
/** 가운데 안내 한 장 */
export function plain(ui: HTMLElement, title: string, text: string, row = "", back = quitButton("setup", "돌아가기")) { ui.innerHTML = `${back}<div class="rc-card"><h2>${title}</h2><p>${text}</p>${row ? `<div class="rc-row">${row}</div>` : ""}</div>`; icons(); }

export interface RoomOpts {
  /** 들어올 수 있는 학생 */
  kids(): Kid[];
  /** 대기실에서 학생 화면에 알려 줄 놀이 (game-proto). 없으면 달리기 */
  wait?: number;
  /** 지금 대기실인지, 놀이 중인지, 방과 상관없는 화면인지 */
  phase(): "lobby" | "play" | "";
  /** 대기실 화면으로 바뀜 */
  lobby(): void;
  /** 놀이 중에 방이 바뀜 */
  changed(): void;
  /** 들어온 학생 카드의 작은 글씨 (HTML) */
  small(k: Kid): string;
  /** 사람이 있어도 아직 시작할 수 없는 까닭 */
  stuck?(on: Kid[]): string;
  go?: string;
  /** 아무도 없어도 넘어갈 수 있음. 단추의 작은 글씨 (신호등) */
  empty?: string;
  /** 방 번호를 적어 둘 곳. 다른 놀이의 방과 함께 열어 두려면 따로 (신호등) */
  key?: string;
  /** 칠판의 인터넷이 끊기거나 이어짐 */
  offline?(on: boolean): void;
  /** 칠판이 꺼지거나 끊기면 학생 화면을 기다리는 화면으로 바꾸고, 다시 이어지면 하던 것을 이어 감 (신호등: 오래 켜 두므로) */
  keep?: boolean;
  /** 방이 없어짐. 스스로 알렸으면 true */
  lost?(): boolean;
}

export class GameRoom {
  code = ""; data: Room | null = null; net: typeof import("./race-net") | null = null; ticket = 0;
  private unwatch: (() => void) | null = null; private unline: (() => void) | null = null; private kicking = ""; private off = 0; private sent: RoomState | null = null;
  private key: string; private seen = new Map<string, string>(); private soon = 0;
  constructor(private ui: HTMLElement, private o: RoomOpts) {
    this.key = o.key ?? KEY;
    // 대기실에 있는 동안 꾸민 모습이 바뀌면 학생 기기에도 (여럿이 한꺼번에 눌러도 한 번에 모아서)
    const again = () => { if (!this.waiting()) return; if (this.o.phase() === "lobby") this.render(); this.soon ||= window.setTimeout(() => { this.soon = 0; if (this.waiting()) this.wait(); }, 150); };
    document.addEventListener("sb:grow", again); document.addEventListener("sb:char", again);
  }
  private waiting() { return !!this.code && this.data?.s.p === "wait" && (this.sent?.p ?? "wait") === "wait"; }
  /** 신호에 꾸민 모습을 얹음. 기다리는 동안은 꾸미개나 정해 둔 캐릭터가 있는 번호만, 놀이 중에는 함께하는 번호만 */
  private dress(s: RoomState): RoomState {
    if (s.p !== "wait") return s.b ? { ...s, b: Object.fromEntries(Object.entries(s.b).map(([n, v]) => [n, packLook(v, { wear: wearOf(Number(n)), slots: 0, char: 0 })])) } : s;
    const c = chosen(), b: Record<string, number> = {}; for (const { n } of this.o.kids()) { const slots = slotsOf(n), char = CHARS.findIndex((x) => x.id === c[n]) + 1; if (slots || char) b[n] = packLook(1, { wear: wearOf(n), slots, char }); }
    return Object.keys(b).length ? { ...s, b } : s;
  }
  private resting(r: number): RoomState { return this.dress({ r, p: "wait", ...(this.o.wait === undefined ? {} : { seed: this.o.wait }) }); }
  /** 학생이 자기 기기에서 캐릭터를 바꾸거나, 꾸미개를 바꿔 달라고 했는지. 자기 번호 것만 바뀜 */
  private asks() {
    const r = this.data; if (!r) return;
    for (const [n, uid] of Object.entries(r.seat ?? {})) {
      const c = r.p?.[uid]?.c, key = `${n} ${uid}`, was = this.seen.get(key), num = Number(n); if (!c || c === was) continue; this.seen.set(key, c); const id = idOf(c), ask = askOf(c); if (!charOf(id)) continue;
      if (was === undefined ? !chosen()[n] && id !== charFor(num, {}) : id !== idOf(was)) setChar(num, id); else if (was !== undefined && ask && r.s.p === "wait") nextWear(num, ask.slot as Slot);
    }
  }

  async open() {
    this.drop(); const mine = this.ticket; this.o.lobby(); this.kicking = ""; plain(this.ui, "방을 만들고 있어요", "잠깐만 기다려요.");
    try {
      const net = (this.net = await import("./race-net")); await net.within(net.connect()); const old = storage.getItem(this.key); if (old) void net.closeRoom(old).catch(() => undefined);
      const k = await net.openRoom(this.o.kids().map((r) => r.n), this.o.wait, this.resting(0).b); if (mine !== this.ticket) { void net.closeRoom(k); return; }
      this.code = k; storage.setItem(this.key, k);
      this.unwatch = net.watchRoom(k, (r) => { this.data = r; if (this.o.keep && r?.s.p === "end" && this.sent) void net.setState(k, this.sent).catch(() => undefined); this.asks(); const p = this.o.phase(); if (!r) this.lost(); else if (p === "lobby") this.render(); else if (p === "play") this.o.changed(); });
      this.unline = net.online((ok) => { clearTimeout(this.off); if (ok && this.o.keep) void net.endWhenGone(k).catch(() => undefined); if (ok) this.badge(false); else this.off = window.setTimeout(() => this.badge(true), 2000); });
    } catch (e) { console.warn("게임 방", e); if (mine === this.ticket) plain(this.ui, "연결하지 못했어요", "칠판 PC의 인터넷을 확인하고 다시 눌러요. 다른 사이트는 열리는데 계속 안 되면 학교 인터넷에서 Firebase 가 막혀 있을 수 있어요.", `<button type="button" class="rc-btn is-main" data-do="go">다시 연결</button>`); }
  }
  private lost() { if (!this.o.phase()) return; this.drop(); if (this.o.lost?.()) return; this.o.lobby(); plain(this.ui, "방이 닫혔어요", "QR을 다시 띄우면 학생들이 새로 들어올 수 있어요.", `<button type="button" class="rc-btn is-main" data-do="go">QR 다시 띄우기</button>`); }
  drop() {
    this.ticket++; this.unwatch?.(); this.unline?.(); this.unwatch = this.unline = null; clearTimeout(this.off); clearTimeout(this.soon); this.soon = 0; this.seen.clear(); this.badge(false);
    if (this.code) { void this.net?.closeRoom(this.code).catch(() => undefined); this.code = ""; storage.removeItem(this.key); } this.data = this.sent = null;
  }
  /** 놀이 중에 칠판의 인터넷이 끊기면 알림 (저절로 다시 이어짐) */
  private badge(show: boolean) { this.o.offline?.(show); const at = this.ui.parentElement!, b = at.querySelector(".rc-offline"); if (show && !b) at.insertAdjacentHTML("beforeend", `<p class="rc-offline" role="status">칠판의 인터넷이 끊겼어요. 다시 잇고 있어요</p>`); else if (!show) b?.remove(); }

  /** 방에 들어온 학생들 (번호 차례) */
  joined(): Kid[] {
    const seat = this.data?.seat ?? {}, who = new Map(this.o.kids().map((r) => [r.n, r]));
    return Object.keys(seat).flatMap((n) => { const uid = seat[n], p = this.data?.p?.[uid], r = who.get(Number(n)); return p && r ? [{ ...r, uid, char: lookOf(charOf(idOf(p.c))?.id ?? bare(r.char), wearOf(r.n)) }] : []; }).sort((x, y) => x.n - y.n);
  }
  isOn(k: Kid) { return this.data?.on?.[k.uid!] === true; }
  /** 다음 판 번호 */
  next() { return ((this.data?.s.r || 0) + 1) % 1000; }
  send(s: RoomState, rank: Record<string, number> | null = null) { this.sent = s = this.dress(s); return this.net!.setState(this.code, s, rank); }
  /** 출발 신호를 보내지 못했을 때 (3.16.0). 신호가 대기열에 남아 있다가 이어진 뒤 학생만 시작하지 않게, 기다리라는 신호를 바로 뒤에 붙임 */
  cancel(r: number) { if (this.code) void this.net!.setState(this.code, (this.sent = this.resting(r))).catch(() => undefined); }
  /** 학생 화면을 기다리는 화면으로. 방은 그대로 */
  wait() { if (this.code && this.data) void this.send(this.resting(this.data.s.r)).catch(() => undefined); }
  /** 놀이를 마치고 대기실로. 방이 없어졌으면 새로 엶 */
  back() {
    if (!this.code || !this.data) { void this.open(); return; }
    this.wait(); this.ui.innerHTML = ""; this.o.lobby(); this.render();
  }
  /** 두 번 누르면 내보냄 */
  tapKid(n: string) { const uid = this.data?.seat?.[n]; if (this.kicking === n && uid) { this.kicking = ""; void this.net!.kick(this.code, n, uid).catch(() => undefined); } else this.kicking = this.kicking === n ? "" : n; this.render(); }

  render() {
    const ui = this.ui, a = this.joined(), page = joinPage(), focus = (document.activeElement as HTMLElement)?.dataset?.do, code = this.code;
    // QR 은 한 번만 그리고, 들어온 학생만 새로 그림
    if (!ui.querySelector(".rc-lobby")) {
      ui.innerHTML = `<div class="rc-sheet rc-lobby"><div class="rc-head"><h2>QR을 찍고 들어와요</h2><button type="button" class="rc-x" data-do="setup" title="돌아가기" aria-label="준비 화면으로 돌아가기"><i data-lucide="x"></i></button></div>
      <div class="rc-join"><div class="rc-qr" role="img" aria-label="학생 화면으로 가는 QR">${qrSvg(`${page}#${code}`)}</div><p class="rc-code"><span>방 번호</span><b>${code.slice(0, 3)} ${code.slice(3)}</b></p><p class="rc-url">${esc(page.replace(/^https?:\/\//, "").replace(/\/$/, ""))}</p></div>
      <div class="rc-in"><p class="rc-inhead" aria-live="polite"></p><div class="rc-kids" role="group" aria-label="들어온 학생"></div><button type="button" class="rc-go" data-do="netgo"><b>${this.o.go ?? "출발!"}</b><small></small></button></div></div>`; icons();
    }
    ui.querySelector(".rc-inhead")!.innerHTML = a.length ? `<b>${a.length}명</b> 들어왔어요` : "번호를 고른 학생이 여기에 보여요";
    const box = ui.querySelector(".rc-kids")!, kick = (r: Kid) => this.kicking === String(r.n), card = (r: Kid) => `<button type="button" class="rc-kid${this.isOn(r) ? "" : " is-rest"}${kick(r) ? " is-kick" : ""}" data-kick="${r.n}"><img src="${charURL(r.char, r.band)}" alt="" draggable="false"><span><b>${esc(r.name)}</b><small>${kick(r) ? "한 번 더 누르면 내보내요" : !this.isOn(r) ? "연결이 끊겼어요" : this.o.small(r)}</small></span></button>`;
    // 누르던 손가락을 놓치지 않게 바뀐 학생만 새로 그림. 카드는 자리가 아니라 번호로 짝지음
    // (3.19.0: 자리로 짝지어서, 앞 번호가 빠지면 뒤 학생이 모두 두 장씩 나왔음). 나간 학생의 카드를 먼저 치워야 남은 카드가 제자리에 있음
    const nums = new Set(a.map((r) => String(r.n))), had = new Map<string, HTMLElement>(); ([...box.children] as HTMLElement[]).forEach((b) => { const n = b.dataset.kick!; if (nums.has(n)) had.set(n, b); else b.remove(); });
    a.forEach((r, i) => {
      const html = card(r), was = had.get(String(r.n)); if (was?.dataset.html === html) return;
      const t = document.createElement("template"); t.innerHTML = html; const b = t.content.firstElementChild as HTMLElement; b.dataset.html = html; if (was) was.replaceWith(b); else box.insertBefore(b, box.children[i] ?? null);
    });
    const on = a.filter((r) => this.isOn(r)), free = !on.length && this.o.empty, why = on.length ? this.o.stuck?.(on) ?? "" : free ? "" : "기다리는 중", go = ui.querySelector<HTMLButtonElement>('[data-do="netgo"]')!; go.disabled = !!why; go.querySelector("small")!.textContent = why || free || `${on.length}명`; if (focus === "netgo" && !go.disabled) go.focus();
  }
}
