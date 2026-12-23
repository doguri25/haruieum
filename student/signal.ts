// 학생 기기의 신호등 (3.21.0) — 활동하는 동안 켜 두고 언제든 세 가지 가운데 하나를 누름. 번호와 고른 것만 보냄
//  '다 했어요' 신호등은 누르지 않으면 '하는 중'. 이해도 신호등은 누를 때까지 아무것도 고르지 않은 것
import { SIGNAL_COLOR, SIGNAL_INK, SIGNAL_WORDS, signalOf } from "../src/game-proto";
import { charURL } from "../src/race-art";
import * as net from "../src/race-net";
import type { Me } from "./ox";

let round = -1, mine = 0, state: "" | "going" | "sent" = "", shown = "", turn = 0;
export function stopSignal() { round = -1; mine = 0; state = shown = ""; turn++; }
const ICON = [`<path d="M5 12.5l4.5 4.5L19 7"/>`, `<path d="M5 19l1-4L16 5l3 3L9 18z"/>`, `<path d="M7.500 12.500V6.500a1.500 1.500 0 013 0V11M10.500 11V4.500a1.500 1.500 0 013 0V11M13.500 11V5.500a1.500 1.500 0 013 0V13M16.500 12V8.500a1.500 1.500 0 013 0V15c0 3.500-2.500 6-6 6-3 0-4.500-1.200-6-3.500L4.300 13.800c-.9-1.600 1.200-2.800 2.300-1.500z"/>`], THINK = `<path d="M9 9a3 3 0 115 2.200c-1.200 1-2 1.500-2 3M12 18.500h.01"/>`;

export function showSignal(s: net.RoomState, me: Me & { change: () => void }) {
  const kind = signalOf(s.seed!), word = SIGNAL_WORDS[kind];
  if (round !== s.r) {
    const back = round < 0; round = s.r; mine = 0; state = ""; const t = ++turn;
    // 새로 고쳤거나 번호를 바꿨다 돌아왔으면 아까 누른 것을 다시 보여 줌
    if (back) void net.myRun(me.code).then((m) => { if (t === turn && m && m.r === round && !mine) { mine = Math.round(m.x); state = "sent"; showSignal(s, me); } }).catch(() => undefined);
  }
  const at = mine || (kind ? 0 : 2), key = `${s.r}/${s.seed}/${me.n}/${me.char}`, tell = state === "going" ? "보내는 중이에요" : mine === 3 ? "선생님께 알렸어요. 할 수 있는 것부터 해요" : kind ? (mine ? "언제든 바꿀 수 있어요" : "지금 얼마나 알겠는지 골라요") : mine === 1 ? "칠판에 알렸어요. 더 하게 되면 바꿔요" : "다 했으면 ‘다 했어요’를 눌러요";
  if (shown !== key) {
    shown = key;
    me.app.innerHTML = `<div class="poll sig" style="--l:3"><header><img src="${charURL(me.char, me.band)}" alt=""><b>${me.n}번</b><p role="status"></p><button type="button" class="sig-no">번호 바꾸기</button></header><div class="picks">${word.map((t, i) => `<button type="button" data-v="${i + 1}" style="--c:${SIGNAL_COLOR[i]};--i:${SIGNAL_INK[i]}"><svg viewBox="0 0 24 24" aria-hidden="true">${kind && i === 1 ? THINK : ICON[i]}</svg><b>${t}</b></button>`).join("")}</div></div>`;
    me.app.querySelector(".sig-no")!.addEventListener("click", me.change);
    me.app.querySelectorAll<HTMLElement>("[data-v]").forEach((b) => b.addEventListener("click", () => {
      const v = Number(b.dataset.v); if (v === (mine || (kind ? 0 : 2))) return; mine = v; state = "going"; const t = ++turn; try { navigator.vibrate?.(30); } catch { /* 진동 없음 */ }
      net.sendRun(me.code, { r: s.r, x: v, w: 0, k: 0, t: 0 }).then(() => { if (t === turn) { state = "sent"; showSignal(s, me); } }, () => undefined); showSignal(s, me);
    }));
  }
  me.app.querySelector(".sig p")!.textContent = tell; me.app.querySelectorAll<HTMLElement>("[data-v]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.v) === at)));
}
