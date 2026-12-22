// 학생 기기의 OX 퀴즈 (3.8.0) — 문제는 칠판에서 읽고, 여기서는 화면의 절반인 O 와 X 만 누름. 마감 전까지 바꿀 수 있음
import { OX, sideOf } from "../src/game-proto";
import { charURL } from "../src/race-art";
import * as net from "../src/race-net";

export interface Me { app: HTMLElement; code: string; n: string; char: string; band: string }
let round = -1, pick: 0 | 1 | null = null, wasOut = false, raf = 0, shown = "", fresh = true;
const MARK = [`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`, `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>`], NAME = ["O", "X"];
export function stopOX(leaving = false) { cancelAnimationFrame(raf); shown = ""; if (leaving) { round = -1; pick = null; wasOut = false; fresh = true; } }

export function showOX(s: net.RoomState, me: Me) {
  const out = !!sideOf(s.b?.[me.n]), open = s.seed === OX.ASK;
  if (round !== s.r) {
    round = s.r; pick = null; const first = fresh; fresh = false;
    // 풀던 중에 새로 고쳤으면 아까 고른 것을 다시 보여 줌
    if (first) void net.myRun(me.code).then((m) => { if (m && m.r === round && pick === null) { pick = m.w; shown = ""; showOX(s, me); } }).catch(() => undefined);
  }
  if (s.seed === OX.O || s.seed === OX.X) { reveal(s.seed === OX.O ? 0 : 1, out, me); wasOut = out; return; } wasOut = out;
  const key = `${s.r}/${s.seed}/${pick}`; if (shown === key) return; shown = key; cancelAnimationFrame(raf);
  me.app.innerHTML = `<div class="ox${open ? "" : " shut"}"><header><img src="${charURL(me.char, me.band)}" alt=""><b>${me.n}번</b><p role="status">${!open ? "마감! 칠판을 봐요" : pick === null ? (out ? "응원석에서도 풀 수 있어요" : "칠판의 문제를 읽고 골라요") : "마감 전까지 바꿀 수 있어요"}</p></header><div class="left"><i></i></div>
    ${[0, 1].map((a) => `<button class="half is-${a ? "x" : "o"}" data-a="${a}" aria-label="${NAME[a]}" aria-pressed="${pick === a}"${open ? "" : " disabled"}>${MARK[a]}</button>`).join("")}</div>`;
  if (!open) return;
  me.app.querySelectorAll<HTMLElement>("[data-a]").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); choose(Number(b.dataset.a) as 0 | 1); }));
  me.app.querySelectorAll<HTMLElement>("[data-a]").forEach((b) => b.addEventListener("click", () => choose(Number(b.dataset.a) as 0 | 1)));
  const bar = me.app.querySelector<HTMLElement>(".left i")!, from = net.now(), whole = Math.max(1, s.go! - from); bar.parentElement!.hidden = !s.go;
  const run = () => { const left = s.go! - net.now(); bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / whole))})`; bar.classList.toggle("low", left < 5000); if (left > 0) raf = requestAnimationFrame(run); }; if (s.go) run();
  function choose(a: 0 | 1) { if (pick === a) return; pick = a; try { navigator.vibrate?.(30); } catch { /* 진동 없음 */ } void net.sendRun(me.code, { r: s.r, x: 0, w: a, k: 0, t: 0 }).catch(() => undefined); showOX(s, me); }
}
function reveal(a: 0 | 1, out: boolean, me: Me) {
  const key = `${round}/답${a}/${pick}`; if (shown === key) return; cancelAnimationFrame(raf); shown = key; const ok = pick === a, back = ok && wasOut && !out;
  me.app.innerHTML = `<div class="page mid told ${ok ? "good" : "bad"}"><img src="${charURL(me.char, me.band, ok ? "happy" : "trip", 2)}" alt=""><h1 role="status">${back ? "맞았어요! 돌아왔어요" : ok ? "맞았어요!" : pick === null ? "고르지 못했어요" : "아쉬워요"}</h1><p>${!ok && out && !wasOut ? "이제 응원석에서 풀어요. 패자부활전에서 맞히면 돌아와요" : out ? "응원석에서 계속 풀어요" : "다음 문제도 힘내요"}</p></div>`;
}
