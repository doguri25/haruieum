// ============================================================
// 떠 있는 팝업(팝업 노트, 타이머, 소음 측정기, 학습 약속)을
//  - 머리글을 잡고 드래그로 옮기고
//  - 오른쪽 아래 손잡이로 크기를 바꾸고
//  - 위치·크기를 저장해 다시 열거나 앱을 다시 켜도 그 자리에 나오게 합니다.
//
// 저장 형식 (키 "sb.float.<id>"):
//   x, y : 화면 너비·높이에 대한 비율 (0~1) → 창 크기가 달라져도 비슷한 자리에
//   b    : 아래쪽 기준으로 붙는 위젯(학습 약속)의 bottom 비율
//   w, h : 상자 크기(rem) — mode "box"
//   s    : 확대 배율 — mode "scale"
// 저장은 storage.ts 를 통해 settings.json 에 들어갑니다.
// ============================================================
import { storage } from "./storage";

type Mode = "box" | "scale" | "move";
type Anchor = "top-left" | "bottom-left";

interface FloatingOptions {
  /** 옮길 요소의 id */
  id: string;
  /** 드래그 손잡이(머리글) 선택자. 생략하면 첫 번째 자식 요소 */
  handle?: string;
  /** box: 가로세로 크기 변경 / scale: 통째로 확대·축소 / move: 이동만 */
  mode: Mode;
  /** bottom-left: 아래쪽에 붙어서 위로 자라는 위젯(메뉴가 위로 열리는 학습 약속) */
  anchor?: Anchor;
  minW?: number; // rem
  minH?: number; // rem
  minScale?: number;
  maxScale?: number;
  /** 옮긴 적이 없으면 처음엔 화면 가운데에 (유튜브) */
  centerFirst?: boolean;
}

interface SavedState {
  x?: number; y?: number; b?: number;
  w?: number; h?: number; s?: number;
}

const STORAGE_PREFIX = "sb.float.";
let zCounter = 100;
const interacting = new Set<string>(); // 드래그/크기조절 중인 팝업 id
const registry: Array<{ el: HTMLElement; opts: FloatingOptions; shown: boolean }> = [];

const rootPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const isVisible = (el: HTMLElement) => getComputedStyle(el).display !== "none";
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function load(id: string): SavedState {
  try { const v = JSON.parse(storage.getItem(STORAGE_PREFIX + id) || "{}"), o: Record<string, number> = {}; if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (Number.isFinite(x)) o[k] = x as number; return o as SavedState; } catch { return {}; } // 숫자가 아닌 값은 버림 (3.16.0)
}
function save(id: string, patch: SavedState) {
  try {
    const next = { ...load(id), ...patch };
    storage.setItem(STORAGE_PREFIX + id, JSON.stringify(next));
  } catch (e) { console.warn("팝업 위치 저장 실패", e); }
}

/** 저장된 상태를 요소에 적용하고 화면 안으로 밀어 넣습니다. */
function applyState(el: HTMLElement, opts: FloatingOptions, visible = isVisible(el)) {
  if (interacting.has(opts.id)) return;
  const st = load(opts.id);
  el.style.position = "fixed";
  if (opts.mode === "box") {
    if (st.w) el.style.width = st.w + "rem";
    if (st.h) el.style.height = st.h + "rem";
  } else if (opts.mode === "scale") {
    el.style.transformOrigin = opts.anchor === "bottom-left" ? "bottom left" : "top left";
    if (st.s !== undefined) el.style.transform = `scale(${st.s})`;
  }

  const vw = window.innerWidth, vh = window.innerHeight;
  if (st.x === undefined && opts.centerFirst && visible) {
    // 아직 옮긴 적이 없으면 화면 가운데에 (크기가 자리 잡은 다음 프레임에 계산)
    const center = () => {
      // 나타나는 애니메이션(scale) 중이라 getBoundingClientRect 는 작게 나오므로 offset 크기를 씀
      el.style.left = Math.max(0, (window.innerWidth - el.offsetWidth) / 2) + "px";
      el.style.top = Math.max(0, (window.innerHeight - el.offsetHeight) / 2) + "px";
      el.style.right = "auto"; el.style.bottom = "auto";
    };
    center(); requestAnimationFrame(center);
  }
  if (st.x !== undefined) {
    el.style.left = st.x * vw + "px";
    el.style.right = "auto";
    if (opts.anchor === "bottom-left") {
      el.style.bottom = (st.b ?? 0) * vh + "px";
      el.style.top = "auto";
    } else {
      el.style.top = (st.y ?? 0) * vh + "px";
      el.style.bottom = "auto";
    }
  }
  if (visible) keepInside(el, opts);
}

/** 화면 밖으로 나간 부분이 있으면 안쪽으로 되돌립니다. (보이는 요소만) */
function keepInside(el: HTMLElement, opts: FloatingOptions) {
  if (!isVisible(el)) return;
  // 3.1.1: 나타나는 애니메이션(scale) 중에는 실제보다 작게 재지므로 끝난 다음에 다시 맞춤
  const anims = el.getAnimations?.().filter((a) => a.playState === "running") ?? [];
  if (anims.length) { Promise.all(anims.map((a) => a.finished)).then(() => keepInside(el, opts), () => {}); return; }
  let r = el.getBoundingClientRect();
  if (r.width === 0) return;
  const vw = window.innerWidth, vh = window.innerHeight;
  // 3.1.1: 화면보다 큰 창(해상도·배율이 바뀜, 크기 조절을 화면 밖까지 끔)은 화면에 맞게 줄임.
  // 예전엔 위치만 0,0 으로 옮겨 닫기 버튼·크기 손잡이가 화면 밖에 남아 닫을 수도 줄일 수도 없었음
  if (r.width > vw + 0.5 || r.height > vh + 0.5) {
    const k = Math.min(vw / r.width, vh / r.height);
    if (opts.mode === "box") {
      const px = rootPx();
      const w = Math.min(r.width, vw) / px, h = Math.min(r.height, vh) / px;
      el.style.width = w + "rem"; el.style.height = h + "rem";
      save(opts.id, { w, h });
    } else if (opts.mode === "scale") {
      const m = /scale\(([\d.]+)\)/.exec(el.style.transform);
      const cur = m ? parseFloat(m[1]) : 1;
      const next = Math.max(0.3, cur * k);
      el.style.transform = `scale(${next})`;
      save(opts.id, { s: next });
    }
    r = el.getBoundingClientRect();
  }
  const left = clamp(r.left, 0, Math.max(0, vw - r.width));
  if (opts.anchor === "bottom-left") {
    const bottom = clamp(vh - r.bottom, 0, Math.max(0, vh - r.height));
    if (Math.abs(left - r.left) > 0.5 || Math.abs(bottom - (vh - r.bottom)) > 0.5) {
      setPos(el, opts, left, undefined, bottom);
    }
  } else {
    const top = clamp(r.top, 0, Math.max(0, vh - r.height));
    if (Math.abs(left - r.left) > 0.5 || Math.abs(top - r.top) > 0.5) {
      setPos(el, opts, left, top);
    }
  }
}

/** 실제 화면 px 좌표로 위치를 지정하고 비율로 저장합니다. */
function setPos(el: HTMLElement, opts: FloatingOptions, left: number, top?: number, bottom?: number) {
  const vw = window.innerWidth, vh = window.innerHeight;
  el.style.position = "fixed";
  el.style.left = left + "px";
  el.style.right = "auto";
  if (opts.anchor === "bottom-left") {
    el.style.bottom = (bottom ?? 0) + "px";
    el.style.top = "auto";
    save(opts.id, { x: left / vw, b: (bottom ?? 0) / vh });
  } else {
    el.style.top = (top ?? 0) + "px";
    el.style.bottom = "auto";
    save(opts.id, { x: left / vw, y: (top ?? 0) / vh });
  }
}

function bringToFront(el: HTMLElement) {
  // 100~109 사이를 씀: 게임·투표 화면(z 110)과 알람 팝업(z 120)보다는 항상 아래, 일반 창보다는 위 (3.11.0: 예전엔 119까지라 창을 여러 번 만지면 게임 위로 올라왔음)
  if (el.style.zIndex === String(zCounter)) return; // 이미 맨 위
  if (zCounter >= 109) {
    // 2.8.1: 예전엔 끝 번호 다음에 100으로 되돌아가서, 방금 누른 창이 오히려 다른 창 뒤로 갔음 → 지금 순서대로 100부터 다시 매김
    const others = registry.map((r) => r.el).filter((e) => e !== el)
      .sort((a, b) => (Number(a.style.zIndex) || 0) - (Number(b.style.zIndex) || 0));
    zCounter = 99;
    others.forEach((o) => { o.style.zIndex = String(++zCounter); });
  }
  el.style.zIndex = String(++zCounter);
}

/** 머리글 드래그 */
function attachDrag(el: HTMLElement, handle: HTMLElement, opts: FloatingOptions) {
  handle.classList.add("sb-float-handle");
  let dragging = false, moved = false, pid = -1;
  let startX = 0, startY = 0, startLeft = 0, startTop = 0, startBottom = 0;
  let width = 0, height = 0;

  handle.addEventListener("pointerdown", (e) => {
    // 3.1.1: 끄는 중에 두 번째 손가락·손바닥이 닿으면 시작점이 바뀌어 창이 왔다 갔다 튀었음 → 처음 손가락만 따라감
    if (dragging) return;
    // 2.8.1: 손가락으로 끌면 뒤따르는 click 이 없어 '방금 끌었음' 표시가 남아, 다음에 머리글의 닫기·저장 버튼을 누르면 무시됐음
    moved = false;
    // 머리글 안의 버튼·입력칸을 누른 경우는 드래그가 아님
    if ((e.target as HTMLElement).closest("button, input, select, textarea, a, [contenteditable]")) return;
    if (e.button !== 0) return;
    const r = el.getBoundingClientRect();
    dragging = true; moved = false; pid = e.pointerId;
    interacting.add(opts.id);
    startX = e.clientX; startY = e.clientY;
    startLeft = r.left; startTop = r.top; startBottom = window.innerHeight - r.bottom;
    width = r.width; height = r.height;
    bringToFront(el);
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  handle.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== pid) return;
    const dx = e.clientX - startX, dy = e.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    const vw = window.innerWidth, vh = window.innerHeight;
    const left = clamp(startLeft + dx, 0, Math.max(0, vw - width));
    if (opts.anchor === "bottom-left") {
      const bottom = clamp(startBottom - dy, 0, Math.max(0, vh - height));
      el.style.left = left + "px"; el.style.right = "auto";
      el.style.bottom = bottom + "px"; el.style.top = "auto";
    } else {
      const top = clamp(startTop + dy, 0, Math.max(0, vh - height));
      el.style.left = left + "px"; el.style.right = "auto";
      el.style.top = top + "px"; el.style.bottom = "auto";
    }
  });

  const end = (e: PointerEvent) => {
    if (!dragging || e.pointerId !== pid) return;
    dragging = false;
    interacting.delete(opts.id);
    try { handle.releasePointerCapture(e.pointerId); } catch { /* 무시 */ }
    if (moved) {
      const r = el.getBoundingClientRect();
      if (opts.anchor === "bottom-left") setPos(el, opts, r.left, undefined, window.innerHeight - r.bottom);
      else setPos(el, opts, r.left, r.top);
    }
  };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);

  // 드래그한 직후에 딸려오는 click은 무시 (학습 약속 위젯처럼 머리글 자체가 버튼인 경우)
  handle.addEventListener("click", (e) => {
    if (moved) { moved = false; e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
}

/** 오른쪽 아래 손잡이로 크기 조절 */
function attachResize(el: HTMLElement, opts: FloatingOptions) {
  const grip = document.createElement("div");
  // 손잡이는 모든 창이 똑같이 오른쪽 아래 (2.5.1)
  // 아래쪽에 붙어 있는 창(학습 약속)은 크기를 조절하는 동안만 위·왼쪽을 고정으로 바꿔서
  // 마우스가 끄는 방향(오른쪽 아래)으로 커지게 하고, 놓으면 다시 아래쪽 기준으로 되돌려 저장한다
  const bottomAnchored = opts.anchor === "bottom-left";
  grip.className = "sb-resize-grip";
  grip.title = "크기 조절";
  el.appendChild(grip);

  let resizing = false, pid = -1;
  grip.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || resizing) return;
    resizing = true; pid = e.pointerId;
    interacting.add(opts.id);
    bringToFront(el);
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
    if (bottomAnchored) {
      // 조절하는 동안: 위·왼쪽 고정 (보이는 위치는 그대로)
      const r = el.getBoundingClientRect();
      el.style.top = r.top + "px";
      el.style.bottom = "auto";
      if (opts.mode === "scale") el.style.transformOrigin = "top left";
    }
  });
  grip.addEventListener("pointermove", (e) => {
    if (!resizing || e.pointerId !== pid) return;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    // 3.1.1: 화면 끝을 넘겨 끌어도 창은 화면 안까지만 커짐 (닫기 버튼·손잡이가 화면 밖으로 나가지 않게)
    const x = Math.min(e.clientX, vw), y = Math.min(e.clientY, vh);
    if (opts.mode === "box") {
      const px = rootPx();
      const w = Math.max(opts.minW ?? 14, (x - r.left) / px);
      const h = Math.max(opts.minH ?? 10, (y - r.top) / px);
      el.style.width = w + "rem";
      el.style.height = h + "rem";
    } else if (opts.mode === "scale") {
      // 배율 = (고정된 모서리에서 손잡이까지의 실제 거리) / (원래 크기). 가로·세로 비율의 평균
      const naturalW = el.offsetWidth, naturalH = el.offsetHeight; // transform 적용 전 크기
      const sx = (x - r.left) / naturalW;
      const sy = (y - r.top) / naturalH;
      // 화면에 통째로 들어가는 크기까지. 3.3.0: 지금 자리에서 남은 공간으로 재면 화면 아래쪽 창은 거의 못 키웠음 (삐져나온 만큼은 놓을 때 keepInside 가 안으로 옮김)
      const fit = Math.min(vw / naturalW, vh / naturalH);
      const lo = opts.minScale ?? 0.6;
      const s = clamp((sx + sy) / 2, lo, Math.max(lo, Math.min(opts.maxScale ?? 2.5, fit)));
      el.style.transform = `scale(${s})`;
    }
  });
  const end = (e: PointerEvent) => {
    if (!resizing || e.pointerId !== pid) return;
    resizing = false;
    interacting.delete(opts.id);
    try { grip.releasePointerCapture(e.pointerId); } catch { /* 무시 */ }
    if (bottomAnchored) {
      // 다시 아래쪽 기준으로 (보이는 위치는 그대로 두고 bottom 값으로 환산)
      const r = el.getBoundingClientRect();
      if (opts.mode === "scale") el.style.transformOrigin = "bottom left";
      setPos(el, opts, r.left, undefined, window.innerHeight - r.bottom);
    }
    if (opts.mode === "box") {
      save(opts.id, { w: parseFloat(el.style.width), h: parseFloat(el.style.height) });
    } else if (opts.mode === "scale") {
      const m = /scale\(([\d.]+)\)/.exec(el.style.transform);
      save(opts.id, { s: m ? parseFloat(m[1]) : 1 });
    }
    keepInside(el, opts);
  };
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
}

/** 팝업 하나를 등록합니다. */
export function makeFloating(opts: FloatingOptions) {
  const el = document.getElementById(opts.id) as HTMLElement | null;
  if (!el) { console.warn("떠 있는 팝업을 찾을 수 없음:", opts.id); return; }
  const handle = (opts.handle ? el.querySelector(opts.handle) : el.firstElementChild) as HTMLElement | null;
  if (!handle) { console.warn("드래그 손잡이를 찾을 수 없음:", opts.id); return; }

  // pop-in 애니메이션은 transform 을 덮어써서 배율 조절과 충돌하므로 opacity 전용으로 교체
  // (주의: 감시자(MutationObserver)를 붙이기 전에 한 번만 바꿔야 함 — 감시 중에 class 를 건드리면
  //  값이 같아도 변경 기록이 생겨 무한 반복에 빠짐)
  if (el.classList.contains("animate-pop-in")) el.classList.remove("animate-pop-in");
  if (el.classList.contains("-translate-x-1/2")) el.classList.remove("-translate-x-1/2"); // 첫 배치용 가운데 정렬은 위치 계산과 충돌
  el.classList.add("sb-floating");

  attachDrag(el, handle, opts);
  if (opts.mode !== "move") attachResize(el, opts);
  el.addEventListener("pointerdown", () => bringToFront(el), true);

  // 숨김 → 표시로 바뀔 때 저장된 자리로 되돌리고 화면 안에 있는지 확인
  // 3.11.0: 새로 열린 창은 맨 위로 (먼저 열어 둔 창 뒤에 숨어 안 열린 것처럼 보였음)
  // 3.13.0: 처음 보이는지는 여기서 읽지 않음 — 창마다 읽으면 그때마다 화면 전체의 모양을 다시 계산해 시작이 늦었음 (initFloatingPanels 가 한 번에)
  const it = { el, opts, shown: false };
  new MutationObserver(() => { const v = isVisible(el); if (v) { applyState(el, opts, v); if (!it.shown) bringToFront(el); } it.shown = v; })
    .observe(el, { attributes: true, attributeFilter: ["class"] });
  registry.push(it);
}

/** 안의 내용이 커졌을 때(학습 약속 메뉴를 펼침 등) 화면 밖으로 나갔으면 안으로 (2.8.1) */
export function refitFloating(id: string) {
  const r = registry.find((x) => x.opts.id === id);
  if (r) keepInside(r.el, r.opts);
}
/** 이미 열려 있는 창을 앞으로 (모든 도구에서 다시 골랐을 때, 3.11.0) */
export function raiseFloating(id: string) { const r = registry.find((x) => x.opts.id === id); if (r) bringToFront(r.el); }
declare global { interface Window { refitFloating: typeof refitFloating; raiseFloating: typeof raiseFloating } }
window.refitFloating = refitFloating; window.raiseFloating = raiseFloating;

/** 앱의 떠 있는 팝업 전부 등록 */
export function initFloatingPanels() {
  makeFloating({ id: "floating-popup-note", mode: "box", minW: 16, minH: 14 });
  makeFloating({ id: "floating-timer", mode: "scale", minScale: 0.6, maxScale: 3 });
  makeFloating({ id: "floating-noise-meter", mode: "scale", minScale: 0.6, maxScale: 3 });
  makeFloating({ id: "floating-nap", mode: "scale", minScale: 0.6, maxScale: 3, centerFirst: true }); // 3.21.0 조용히 지키기
  makeFloating({ id: "floating-signal", mode: "scale", minScale: 0.6, maxScale: 3 }); // 3.21.0 다 했어요 신호등
  makeFloating({ id: "btn-tool-activity", handle: "#activity-indicator", mode: "scale", anchor: "bottom-left", minScale: 0.7, maxScale: 2.5 });
  makeFloating({ id: "floating-score", mode: "box", minW: 24, minH: 17, centerFirst: true }); // 3.4.0 점수판
  makeFloating({ id: "floating-handin", mode: "box", minW: 26, minH: 19, centerFirst: true }); // 3.10.0 제출물 확인
  makeFloating({ id: "floating-mood", mode: "box", minW: 30, minH: 22, centerFirst: true }); // 3.12.0 기분 출석
  makeFloating({ id: "floating-talk", mode: "scale", minScale: 0.7, maxScale: 2.6 }); // 3.14.0 발표 (작은 창)
  makeFloating({ id: "floating-youtube", handle: ".cursor-move", mode: "box", minW: 28, minH: 18, centerFirst: true });

  registry.forEach((r) => { r.shown = isVisible(r.el); });
  registry.forEach(({ el, opts, shown }) => applyState(el, opts, shown));

  // 창 크기가 바뀌면 비율 기준으로 다시 배치
  let t: number | undefined;
  window.addEventListener("resize", () => {
    window.clearTimeout(t);
    t = window.setTimeout(() => registry.forEach(({ el, opts }) => applyState(el, opts)), 100);
  });
}
