// 학생 기기의 줄다리기 (3.8.0) — 화면 어디든 빠르게 누름. '영차!' 때는 두 배
//  - 누른 수는 이 기기에서 세고, 지금까지의 합만 1초에 4번 보냄 → 인터넷이 느려도 누른 것이 사라지지 않음
import { awayOf, packPull, pullOf, sideOf } from "../src/game-proto";
import * as net from "../src/race-net";
import { drawRope, paws, puller } from "../src/tug-art";
import { edgeText, golden, LIMIT, worth } from "../src/tug-sim";
import type { Me } from "./ox";
import { EDGE, guard } from "./stay";

const TEAM = ["청군", "백군"], BAND = ["#2560c9", "#f7f8fb"]; export const bandOf = (side: number) => BAND[side];
let round = -1, force = 0, sent = -1, at = 0, raf = 0, live = false, recent: number[] = [];
export const pulled = () => force;
export function stopTug(leaving = false) { cancelAnimationFrame(raf); live = false; if (leaving) { round = -1; force = 0; } }

export function showTug(s: net.RoomState, me: Me) {
  if (live && round === s.r) return; stopTug(); live = true; const side = sideOf(s.b?.[me.n]), start = s.go!; if (round !== s.r) { round = s.r; force = 0; sent = -1; recent = []; }
  // 당기던 중에 새로 고쳤으면 아까까지 당긴 힘에서 이어서
  if (net.now() > start) void net.myRun(me.code).then((m) => { if (m && m.r === round) { const k = pullOf(m.x); if (k > force) force += k; } }).catch(() => undefined);
  // 두 편의 인원이 다르면 한 사람 힘이 얼마나 달라지는지 알려 줌 (셈은 칠판이 함)
  const here = Object.values(s.b ?? {}).filter((v) => !awayOf(v)), mine = here.filter((v) => sideOf(v) === side).length, lean = edgeText(mine, here.length - mine);
  me.app.innerHTML = `<div class="tug is-${side}"><p class="team">${me.n}번 <b>${TEAM[side]}</b>${lean ? `<small>우리 편 ${mine}명, ${lean}</small>` : ""}</p><button class="pull" aria-label="당기기"><canvas aria-hidden="true"></canvas><b class="say"></b></button><p class="sec" aria-hidden="true"></p>${EDGE}</div>`;
  const box = me.app.querySelector<HTMLElement>(".tug")!, say = box.querySelector<HTMLElement>(".say")!, sec = box.querySelector<HTMLElement>(".sec")!, cv = box.querySelector("canvas")!, c = cv.getContext("2d")!, t = () => (net.now() - start) / 1000;
  const send = () => { if (force === sent) return; sent = force; at = performance.now(); void net.sendRun(me.code, { r: round, x: packPull(force), w: side, k: 0, t: 0 }).catch(() => undefined); };
  const tap = () => {
    const k = t(), p = performance.now(); if (k < 0 || k >= LIMIT) return; recent = recent.filter((x) => p - x < 1000); if (recent.length >= 14) return; recent.push(p); force += worth(k);
    heat = Math.min(1, heat + 0.4); if (golden(k)) try { navigator.vibrate?.(15); } catch { /* 진동 없음 */ }
  };
  // 두 엄지로 번갈아 눌러도 저마다 셈
  const fine = guard(box, 2); box.addEventListener("pointerdown", (e) => { e.preventDefault(); if (fine(e)) tap(); }); box.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); tap(); } });
  // 줄을 잡고 젖힌 내 캐릭터. 누를 때마다 더 젖힘. 청군은 오른쪽, 백군은 왼쪽(칠판에서 상대가 있는 쪽)을 봄
  let heat = 0, last = performance.now(); const paint = (k: number, gold: boolean) => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), b = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(b.width * dpr), H = Math.round(b.height * dpr); last = now; heat = Math.max(0, heat - dt * 2.6); if (!W || !H) return; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, b.width, b.height); const h = Math.min(b.height * 0.76, b.width * 0.86), wide = b.width > b.height * 1.3, x = b.width * (wide ? (side ? 0.7 : 0.3) : side ? 0.6 : 0.4), y = b.height * 0.97, ry = y - h * 0.3, pull = (side ? 1 : -1) * heat * h * 0.06;
    puller(c, me.char, BAND[side], side, k < 0 || k >= LIMIT ? 0.08 : 0.3 + heat * 0.7, x + pull, y, h, ry, dpr); drawRope(c, -30, b.width + 30, ry, h * 0.085, null, gold, 0, pull); paws(c, me.char, side, x + pull, ry, h);
  };
  box.querySelector<HTMLElement>(".pull")!.focus({ preventScroll: true });
  let was = ""; const run = () => {
    if (!live) return; const k = t(), gold = golden(k); paint(k, gold); const text = k < 0 ? String(Math.min(3, Math.max(1, Math.ceil(-k)))) : k >= LIMIT ? "그만!" : gold ? "영차!" : "당겨요!"; if (text !== was) { was = text; say.textContent = text; box.classList.toggle("gold", gold); box.classList.toggle("ready", k < 0); }
    const left = String(Math.max(0, Math.min(LIMIT, Math.ceil(LIMIT - k)))); if (sec.textContent !== left) sec.textContent = left;
    if (k >= LIMIT) { send(); return; } if (performance.now() - at > 250) send(); raf = requestAnimationFrame(run);
  }; run();
}
