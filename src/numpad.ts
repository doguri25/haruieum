// 칠판에서 점수를 적을 때 나오는 숫자판 (3.18.0)
//  - 교실 컴퓨터에 자판이 꽂혀 있으면 숫자 칸을 눌러도 윈도우 화면 자판이 나오지 않음. 그래서 data-numpad 가 있는 칸을 누르면 그 옆에 띄움
//  - 칸은 그대로 두고(초점도 그대로) 값만 바꾼 뒤 input 이벤트를 보냄. 진짜 자판으로 적는 것도 함께 됨. 칸을 벗어나거나 확인을 누르면 사라짐
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"];
let pad: HTMLElement | null = null, box: HTMLInputElement | null = null, fresh = true, watch = 0;

function hide() { if (!box) return; box = null; window.clearInterval(watch); pad!.hidden = true; }

/** 칸 아래(자리가 없으면 위)에, 화면 밖으로 나가지 않게 */
function place() {
  if (!box) return; if (!box.isConnected || !box.getClientRects().length || document.activeElement !== box) { hide(); return; }
  const r = box.getBoundingClientRect(), p = pad!.getBoundingClientRect(), gap = 8, below = r.bottom + gap + p.height <= innerHeight - gap;
  pad!.style.left = `${Math.round(Math.max(gap, Math.min(innerWidth - p.width - gap, r.left + r.width / 2 - p.width / 2)))}px`; pad!.style.top = `${Math.round(Math.max(gap, below ? r.bottom + gap : r.top - gap - p.height))}px`;
}

function show(f: HTMLInputElement) {
  if (!pad) {
    pad = document.createElement("div"); pad.id = "numpad"; pad.className = "numpad"; pad.hidden = true; pad.setAttribute("aria-hidden", "true"); // 자판과 화면 읽기는 칸에 바로 적음
    pad.innerHTML = KEYS.map((k) => `<button type="button" tabindex="-1" data-key="${k}">${k === "del" ? "지움" : k === "ok" ? "확인" : k}</button>`).join(""); document.body.append(pad);
    // 빠르게 이어 눌러도 다 들어가게 누르는 순간에 받음
    pad.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); const k = (e.target as HTMLElement).closest<HTMLElement>("[data-key]")?.dataset.key; if (k) press(k); });
    for (const t of ["mousedown", "click", "touchstart"]) pad.addEventListener(t, (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); }, { passive: false });
  }
  box = f; fresh = true; pad.hidden = false; place(); window.clearInterval(watch); watch = window.setInterval(place, 250);
}

function press(k: string) {
  const f = box; if (!f) return; if (k === "ok") { hide(); f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); if (document.activeElement === f) f.blur(); return; } // 자판의 엔터와 같게
  const v = k === "del" ? (fresh ? "" : f.value.slice(0, -1)) : (fresh ? "" : f.value) + k; if (f.maxLength > 0 && v.length > f.maxLength) return;
  f.value = v; f.dispatchEvent(new Event("input", { bubbles: true })); fresh = false; place();
}

export function initNumpad() {
  document.addEventListener("click", (e) => { const f = (e.target as HTMLElement).closest?.<HTMLInputElement>("input[data-numpad]"); if (f && f !== box) show(f); });
  document.addEventListener("pointerdown", (e) => { if (box && e.target !== box && !pad!.contains(e.target as Node)) hide(); }, true);
  document.addEventListener("input", (e) => { if (e.target === box) fresh = false; }, true);
  document.addEventListener("keydown", (e) => { if (box && (e.key === "Escape" || e.key === "Enter" || e.key === "Tab")) hide(); }, true);
}
