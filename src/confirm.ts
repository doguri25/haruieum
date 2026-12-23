// ============================================================
// 확인 창 (3.11.0). '정말 지울까요?' 처럼 되돌리기 어려운 일은 모두 이 창으로 물음
//  - 앱에서는 브라우저의 confirm() 이 묻지 않고 바로 '예'가 됐음: tauri-plugin-dialog 2.8.0 이 confirm 을 Promise 를 돌려주는
//    함수로 바꾸는데, 그 함수가 부르는 명령은 플러그인에 없음 → 창은 안 뜨고 if (confirm(..)) 은 늘 참. 그래서 앱 안의 창으로 물음
//  - window.askConfirm(글, { ok, danger }) → Promise<boolean>. 취소 · Esc · 바깥 누르기는 false
// ============================================================
interface Opt { title?: string; ok?: string; danger?: boolean }
let answer: ((v: boolean) => void) | null = null, from: HTMLElement | null = null;

function done(v: boolean) {
  const m = document.getElementById("modal-ask"), f = answer; if (!m || !f) return; answer = null; m.classList.remove("active");
  if (from?.isConnected) from.focus({ preventScroll: true }); from = null; f(v);
}
export function askConfirm(text: string, { title = "확인", ok = "확인", danger = false }: Opt = {}): Promise<boolean> {
  const m = document.getElementById("modal-ask"); if (!m) return Promise.resolve(false); done(false); // 먼저 묻던 것이 있으면 취소로
  const q = (s: string) => m.querySelector<HTMLElement>(s)!, yes = q("[data-ask='1']");
  q("h2").textContent = title; q("p").textContent = text; yes.textContent = ok; yes.className = `ask-ok ${danger ? "is-danger" : ""}`; m.classList.toggle("is-danger", danger);
  from = document.activeElement as HTMLElement; m.classList.remove("closing"); m.classList.add("active"); (danger ? q("[data-ask='0']") : yes).focus({ preventScroll: true });
  return new Promise((r) => { answer = r; });
}
/** 3.19.3: 종 알림은 늘 맨 위에 뜨므로 Esc 는 알림부터 닫음. 예전엔 뒤에 있는 '모든 도구'·확인 창·점수 창이 닫히고 종소리는 계속 났음. 뒤에 가려진 단추도 엔터로 눌리지 않게 */
function alarmFirst(e: KeyboardEvent) {
  const a = document.getElementById("modal-alarm"); if (!a?.classList.contains("active") || e.isComposing) return;
  const b = (e.target as HTMLElement).closest?.("button"), esc = e.key === "Escape"; if (!esc && !((e.key === "Enter" || e.key === " ") && b && !a.contains(b))) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (esc) (window as any).closeModal("modal-alarm");
}
export function initConfirm() {
  window.addEventListener("keydown", alarmFirst, true);
  const m = document.getElementById("modal-ask"); if (!m) return;
  m.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-ask]"); if (b) done(b.dataset.ask === "1"); });
  m.addEventListener("mousedown", (e) => { if (e.target === m && e.detail < 2) done(false); });
  window.addEventListener("keydown", (e) => {
    if (!answer) return; if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); done(false); return; }
    if (e.key !== "Tab") return; const l = [...m.querySelectorAll<HTMLElement>("[data-ask]")], i = l.indexOf(document.activeElement as HTMLElement); e.preventDefault(); l[(i + 1) % l.length].focus();
  }, true);
}
declare global { interface Window { askConfirm: typeof askConfirm } }
window.askConfirm = askConfirm;
