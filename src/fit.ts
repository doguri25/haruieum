// ============================================================
// 도구 모음을 판서와 나란히 (3.15.0)
//  - 막대의 왼쪽 끝과 오른쪽 끝을 판서의 양 끝에 맞춤. 시간표가 왼쪽이든 오른쪽이든, 위젯을 꺼도, 집중 모드여도 판서를 따라감
//  - 도구가 판서보다 넓으면 zoom 으로 줄이고, 남으면 조금 키운 뒤 도구 사이를 고르게 벌림
//  - 테마가 정한 모양은 themes.css 의 --dock-fit. none: 화면 너비를 꽉 채움 · height: 세로 도구줄은 높이에 맞춤
// ============================================================
const MIN = 0.45, MAX = 1.12;

export function initFit() {
  const el = document.getElementById("sb-dock-inner"), bar = document.getElementById("sb-dock"), tools = document.getElementById("toolbar-tools"), board = document.getElementById("sb-board"), main = document.getElementById("main-layout-container"); if (!el || !bar || !tools || !board || !main) return;
  let raf = 0;
  const measure = () => {
    raf = 0; const fit = getComputedStyle(el).getPropertyValue("--dock-fit").trim(), root = document.documentElement.style;
    // 학습 약속 카드가 늘 판서의 왼쪽 아래(서식 막대 위)에 있게, 판서의 자리를 알려 줌
    const tell = () => { const b = board.getBoundingClientRect(); if (b.width <= 0) return; root.setProperty("--board-l", `${Math.round(b.left)}px`); root.setProperty("--board-b", `${Math.max(0, Math.round(innerHeight - b.bottom))}px`); mo.takeRecords(); };
    if (fit) { bar.style.paddingLeft = bar.style.paddingRight = ""; el.style.flex = ""; }
    if (fit === "none") { el.style.zoom = ""; tell(); return; }
    if (fit === "height") {
      const cs = getComputedStyle(bar), room = bar.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 4; el.style.zoom = "1"; const h = el.scrollHeight;
      el.style.zoom = h > 0 && room > 0 ? Math.min(1, Math.max(MIN, room / h)).toFixed(4) : "1"; tell(); return;
    }
    const d = bar.getBoundingClientRect(), b = board.getBoundingClientRect(); if (d.width <= 0 || b.width <= 0) { tell(); return; } // 집중 모드에서는 도구 모음이 숨음
    bar.style.paddingLeft = `${Math.max(0, b.left - d.left).toFixed(1)}px`; bar.style.paddingRight = `${Math.max(0, d.right - b.right).toFixed(1)}px`;
    // 원래 크기(zoom 1)에서의 너비. 보이는 도구 수만큼 자리를 나눠 가져, 도구 사이가 모두 같게
    el.style.setProperty("--n", String([...tools.children].filter((c) => (c as HTMLElement).offsetWidth > 0).length)); el.style.zoom = "1"; el.style.flex = "0 0 auto"; const natural = el.scrollWidth + 4; el.style.flex = "1 1 0";
    el.style.zoom = natural > 4 ? Math.min(MAX, Math.max(MIN, b.width / natural)).toFixed(4) : "1";
    tell(); // 여기서 바꾼 style 도 감시자에 잡혀 끝없이 다시 재게 되므로, 직접 바꾼 기록은 tell 이 버림
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(measure); }, mo = new MutationObserver(schedule), ro = new ResizeObserver(schedule);
  [bar, board, main].forEach((x) => ro.observe(x)); mo.observe(el, { attributes: true, childList: true, subtree: true, attributeFilter: ["style", "class"] });
  // 판서 크기는 그대로인데 자리만 바뀌는 때: 시간표를 오른쪽으로, 테마, 집중 모드, 글자 크기
  mo.observe(main, { attributes: true, attributeFilter: ["class"] }); mo.observe(document.body, { attributes: true, attributeFilter: ["class"] }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-shape", "data-skin", "style"] });
  window.addEventListener("resize", schedule); document.fonts?.ready.then(schedule); window.addEventListener("load", schedule);
  [300, 1000, 2500].forEach((ms) => window.setTimeout(schedule, ms)); schedule(); // 글꼴·아이콘이 늦게 자리 잡는 경우
}
