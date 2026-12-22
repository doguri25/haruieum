// 학생 기기의 투표 (3.10.0) — 질문은 칠판에서 읽고 여기서는 보기만 누름. 마감 전까지 바꿀 수 있음.
//  자주 쓰는 보기(찬성·반대 등)는 글까지, 선생님이 직접 적은 보기는 번호와 색만 (글은 인터넷으로 보내지 않음)
import { packPick, pickOf, pollOf, POLL_COLOR, POLL_INK, POLL_SETS } from "../src/game-proto";
import { charURL } from "../src/race-art";
import * as net from "../src/race-net";
import type { Me } from "./ox";

let round = -1, mask = 0, shown = "", first = true;
export function stopPoll(leaving = false) { shown = ""; if (leaving) { round = -1; mask = 0; first = true; } }
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>`;

export function showPoll(s: net.RoomState, me: Me) {
  const p = pollOf(s.seed!), open = p.stage === "open", word = POLL_SETS[p.kind] ?? [];
  if (round !== s.r) {
    round = s.r; mask = 0; const again = first; first = false;
    // 투표하던 중에 새로 고쳤으면 아까 고른 것을 다시 보여 줌
    if (again) void net.myRun(me.code).then((m) => { if (m && m.r === round && !mask) { mask = pickOf(m.x, p); shown = ""; showPoll(s, me); } }).catch(() => undefined);
  }
  const key = `${s.r}/${s.seed}/${mask}`; if (shown === key) return; const same = shown.startsWith(`${s.r}/${s.seed}/`); shown = key;
  const say = !open ? "마감! 칠판을 봐요" : mask ? (p.multi ? "더 고르거나 뺄 수 있어요" : "마감 전까지 바꿀 수 있어요") : word.length ? "하나를 골라요" : "칠판의 보기를 읽고 골라요", tell = open && !mask && p.multi ? "칠판의 보기를 읽고 여러 개 골라요" : say;
  if (same && me.app.querySelector(".poll")) { me.app.querySelector(".poll p")!.textContent = tell; me.app.querySelectorAll<HTMLElement>("[data-v]").forEach((b) => b.setAttribute("aria-pressed", String(!!(mask & (1 << Number(b.dataset.v)))))); return; }
  me.app.innerHTML = `<div class="poll${open ? "" : " shut"}${word.length ? "" : " nums-only"}" style="--l:${word.length ? (p.n === 4 ? 2 : 1) : p.n < 4 ? p.n : p.n === 4 ? 2 : 3}"><header><img src="${charURL(me.char, me.band)}" alt=""><b>${me.n}번</b><p role="status">${tell}</p></header>
    <div class="picks">${Array.from({ length: p.n }, (_, i) => `<button data-v="${i}" style="--c:${POLL_COLOR[i]};--i:${POLL_INK[i]}" aria-label="${word[i] ?? `${i + 1}번`}" aria-pressed="${!!(mask & (1 << i))}"${open ? "" : " disabled"}><i>${i + 1}</i>${word[i] ? `<b>${word[i]}</b>` : ""}${CHECK}</button>`).join("")}</div></div>`;
  if (open) me.app.querySelectorAll<HTMLElement>("[data-v]").forEach((b) => b.addEventListener("click", () => {
    const bit = 1 << Number(b.dataset.v), next = p.multi ? mask ^ bit : bit; if (next === mask) return; mask = next; try { navigator.vibrate?.(30); } catch { /* 진동 없음 */ }
    void net.sendRun(me.code, { r: s.r, x: packPick(mask), w: 0, k: 0, t: 0 }).catch(() => undefined); showPoll(s, me);
  }));
}
