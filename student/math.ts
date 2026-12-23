// 학생 기기의 연산 대결 (3.20.0) — 문제가 크게 나오고 아래(가로면 오른쪽)의 숫자판으로 답을 적음
//  - 문제는 이 기기에서 만들고(math-sim), 칠판에는 맞힌 개수만 보냄
//  - 틀리면 맞는 답을 잠깐 보여 준 뒤 다음 문제로. 틀린 문제는 조금 뒤에 다시 나오고, 끝난 화면에도 모아서 보여 줌
import { countOf, hitsOf, limitOf, packHits } from "../src/game-proto";
import { Drill, SHOW, type Sum } from "../src/math-sim";
import { charURL } from "../src/race-art";
import * as net from "../src/race-net";
import type { Me } from "./ox";

let round = -1, drill: Drill | null = null, live = false, raf = 0, sent = "", at = 0, typed = "", told = 0, who = "", known = false;
/** 끝난 화면에서 다시 볼 문제 */
export const missed = (): Sum[] => drill?.missed ?? [];
export function stopMath(leaving = false) { cancelAnimationFrame(raf); clearTimeout(told); told = 0; live = false; removeEventListener("keydown", keys, true); if (leaving) { round = -1; drill = null; } }
let press: (k: string) => void = () => undefined;
const keys = (e: KeyboardEvent) => { const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "Backspace" || e.key === "Delete" ? "지우기" : e.key === "Enter" ? "확인" : ""; if (!k || e.ctrlKey || e.altKey || e.metaKey) return; e.preventDefault(); if (!e.repeat) press(k); };

export function showMath(s: net.RoomState, me: Me) {
  if (live && round === s.r) return; stopMath(); live = true; const start = s.go!, limit = limitOf(s.seed!), t = () => (net.now() - start) / 1000;
  if (round !== s.r || who !== me.n || !drill) { round = s.r; who = me.n; drill = new Drill(countOf(s.b?.[me.n])); sent = ""; typed = ""; known = net.now() <= start; }
  const d = drill;
  // 풀던 중에 새로 고쳤으면 아까까지 맞힌 개수에서 이어서. 그것을 알기 전에는 보내지 않음 (0으로 덮어쓰지 않게)
  let hold = !known; if (hold) void net.myRun(me.code).then((m) => { if (m && m.r === round && drill === d && live) d.right = Math.max(d.right, hitsOf(m.x) + d.right); }).catch(() => undefined).finally(() => { hold = false; if (drill === d) known = true; if (drill === d && live) { paint(); if (t() >= limit) over(); } });
  me.app.innerHTML = `<div class="math"><header><img src="${charURL(me.char, me.band, "happy")}" alt=""><b>${me.n}번</b><p><b class="hits">0</b>문제</p><i class="sec" aria-hidden="true"></i></header><div class="left"><i></i></div>
    <div class="ask"><p class="sum" role="status" aria-live="polite"></p><p class="tell" role="status"></p></div>
    <div class="pad">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "지우기", "0", "확인"].map((k) => `<button data-k="${k}"${/\d/.test(k) ? "" : ` class="${k === "확인" ? "ok" : "del"}"`}>${k}</button>`).join("")}</div></div>`;
  const box = me.app.querySelector<HTMLElement>(".math")!, q = (x: string) => box.querySelector<HTMLElement>(x)!, sumEl = q(".sum"), tell = q(".tell"), sec = q(".sec"), bar = q(".left i");
  const paint = () => {
    q(".hits").textContent = String(d.right); if (t() >= limit) return; const wait = t() < 0; box.classList.toggle("ready", wait); if (wait) { sumEl.textContent = ""; return; }
    sumEl.classList.toggle("long", d.now.text.length > 7); sumEl.innerHTML = `<span>${d.now.text} =</span> <b class="${told ? "real" : ""}">${told ? d.now.answer : typed || "&nbsp;"}</b>`;
  };
  const send = (now = false) => { if (hold || (!now && performance.now() - at < 250)) return; const as = `${d.right}/${d.streak >= 5}`; if (as === sent) return; sent = as; at = performance.now(); void net.sendRun(me.code, { r: round, x: packHits(d.right), w: 0, k: d.streak >= 5 ? 2 : 0, t: 0 }).catch(() => undefined); };
  const open = () => { const k = t(); return live && !told && k >= 0 && k < limit; };
  const over = () => { clearTimeout(told); told = 0; send(true); box.className = "math over"; sumEl.textContent = `${d.right}문제 맞혔어요!`; tell.textContent = "칠판을 봐요"; };
  press = (k) => {
    if (!open()) return; if (k === "지우기") { typed = typed.slice(0, -1); paint(); return; } if (k !== "확인") { if (typed.length < 4) typed = typed === "0" ? k : typed + k; paint(); return; } if (!typed) return;
    const ok = d.give(Number(typed)); typed = "";
    if (ok) { tell.textContent = d.streak >= 5 && d.streak % 5 === 0 ? `잇달아 ${d.streak}개!` : ""; box.querySelector("header img")?.animate?.([{ transform: "none" }, { transform: "translateY(-35%)" }, { transform: "none" }], 260); q(".ask").animate?.([{ background: "#c9f0cf" }, { background: "#fff" }], 260); send(); paint(); return; }
    try { navigator.vibrate?.(60); } catch { /* 진동 없음 */ }
    box.classList.add("miss"); tell.textContent = "답은 이거예요"; told = window.setTimeout(() => { told = 0; box.classList.remove("miss"); tell.textContent = ""; d.skip(); paint(); }, SHOW); send(); paint();
  };
  // 누르는 순간 바로. 화면 읽기 프로그램이나 키보드로 누른 것은 click 으로 옴 (detail 0)
  const pad = q(".pad"); pad.addEventListener("pointerdown", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-k]"); if (!b) return; e.preventDefault(); press(b.dataset.k!); }); pad.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-k]"); if (b && !e.detail) press(b.dataset.k!); });
  addEventListener("keydown", keys, true); (document.activeElement as HTMLElement | null)?.blur?.();
  let was = ""; const run = () => {
    if (!live) return; const k = t(), left = Math.ceil(limit - k), now = k < 0 ? `곧${Math.min(3, Math.max(1, Math.ceil(-k)))}` : k >= limit ? "끝" : "";
    if (now !== was) { was = now; paint(); tell.textContent = ""; if (k < 0) sumEl.innerHTML = `<b class="count">${Math.min(3, Math.max(1, Math.ceil(-k)))}</b>`; }
    const text = k < 0 ? "" : String(Math.max(0, left)); if (sec.textContent !== text) sec.textContent = text; bar.style.transform = `scaleX(${Math.max(0, Math.min(1, 1 - k / limit))})`; bar.classList.toggle("low", limit - k < 10);
    if (k >= limit) { over(); return; }
    if (k >= 0) send(); raf = requestAnimationFrame(run);
  }; paint(); run();
}
