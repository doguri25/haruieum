// ============================================================
// 디자인 테마(스킨) 적용·저장 — CSS 는 src/skins.css
// ============================================================
import { storage } from "./storage";

/** 화면 모양 (3.3.0, src/themes.css). dock: 떠 있는 도구 막대 · magnet: 자석 칠판 · sheet: 색종이 · rail: 세로 도구줄 */
export type SkinShape = "dock" | "magnet" | "sheet" | "rail";
export interface Skin {
  id: string; name: string; desc: string; brand: string;
  shape?: SkinShape; // 생략하면 dock
  dark?: boolean;    // 어두운 바탕 → <html data-tone="dark">
  preview: { page: string; surface: string; accent: string; text: string };
}

export const SKINS: Skin[] = [
  { id: "aurora", name: "오로라",     desc: "유리 판과 해 뜨는 언덕 (3.0 기본)", brand: "noeul", preview: { page: "#f9eae1", surface: "#ffffff", accent: "#ef6b3f", text: "#2a1027" } },
  { id: "magnet", name: "자석 칠판",  desc: "시간표와 판서가 초록 칠판 하나로, 도구는 자석", brand: "chalkboard", shape: "magnet", preview: { page: "#dce5e1", surface: "#1f5044", accent: "#ffe08a", text: "#f6f8f0" } },
  { id: "colorpaper", name: "색종이", desc: "판마다 다른 색, 아래를 채운 큰 도구 버튼", brand: "cobalt", shape: "sheet", preview: { page: "#2f5fd0", surface: "#ffffff", accent: "#ffd43b", text: "#1d2440" } },
  { id: "rail",   name: "옆줄",       desc: "도구를 세로줄로, 판서가 가장 넓음", brand: "lake", shape: "rail", preview: { page: "#ffffff", surface: "#ffffff", accent: "#0b6b8a", text: "#16222b" } },
  { id: "rail-night", name: "옆줄 밤", desc: "옆줄의 어두운 화면", brand: "lake", shape: "rail", dark: true, preview: { page: "#11181d", surface: "#11181d", accent: "#3fa8c9", text: "#e9eff3" } },
  { id: "light",  name: "밝은 기본",  desc: "깔끔한 흰 바탕",        brand: "default", preview: { page: "#f1f5f9", surface: "#ffffff", accent: "#6366f1", text: "#1e293b" } },
  { id: "dark",   name: "다크",       desc: "어두운 교실·저녁 수업",   brand: "default", dark: true, preview: { page: "#0f172a", surface: "#1e293b", accent: "#818cf8", text: "#f1f5f9" } },
  { id: "chalk",  name: "칠판",       desc: "녹색 칠판과 크림색 판",   brand: "green",   preview: { page: "#173a2e", surface: "#fbf7ec", accent: "#10b981", text: "#2a2823" } },
  { id: "pastel", name: "파스텔",     desc: "저학년 교실에 어울리는 분홍", brand: "pink",  preview: { page: "#fff5fa", surface: "#ffffff", accent: "#ec4899", text: "#4a2f52" } },
  { id: "paper",  name: "종이 노트",  desc: "따뜻한 베이지와 명조 제목", brand: "orange", preview: { page: "#ede6d6", surface: "#fffdf7", accent: "#f97316", text: "#3a3126" } },
  { id: "ocean",  name: "오션",       desc: "깊은 바다색과 하늘색 강조",  brand: "teal", dark: true, preview: { page: "#0b2545", surface: "#13315c", accent: "#38bdf8", text: "#eaf4ff" } },
  { id: "mono",   name: "모노",       desc: "흑백 미니멀, 얇은 선",      brand: "default", preview: { page: "#ececef", surface: "#ffffff", accent: "#18181b", text: "#111114" } },
  { id: "lavender", name: "라벤더",   desc: "연보라 그라데이션",         brand: "purple",  preview: { page: "#f0ecfa", surface: "#ffffff", accent: "#7c3aed", text: "#2e244a" } },
  { id: "graphite", name: "그라파이트", desc: "차분한 흑연색 다크",       brand: "teal", dark: true, preview: { page: "#141518", surface: "#202226", accent: "#2dd4bf", text: "#f0f1f3" } },
  { id: "sunset", name: "선셋",       desc: "따뜻한 복숭아·코랄 그라데이션", brand: "orange", preview: { page: "#fff1ec", surface: "#ffffff", accent: "#f97316", text: "#4a2c24" } },
];

const KEY = "smartBoardSkin";

export function currentSkin(): string {
  const s = storage.getItem(KEY) || "aurora";
  return SKINS.some((k) => k.id === s) ? s : "aurora";
}

const isShape = (k: Skin) => !!k.shape;
/** 모양까지 다른 테마(오로라 포함)와 색만 다른 테마 */
export const SHAPE_SKINS = SKINS.filter((k) => isShape(k) || k.id === "aurora");
export const COLOR_SKINS = SKINS.filter((k) => !SHAPE_SKINS.includes(k));

function markSkin(skin: Skin) {
  const d = document.documentElement;
  d.setAttribute("data-shape", skin.shape ?? "dock");
  d.setAttribute("data-tone", skin.dark ? "dark" : "light");
  d.setAttribute("data-skin", skin.id);
}

/** 테마 미리보기 (작은 그림). 모양이 다른 테마는 실제 배치대로 그림 */
export function skinThumb(k: Skin): string {
  const { page, surface, accent } = k.preview;
  const r = (x: number, y: number, w: number, h: number, f: string, rx = 1.5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
  const row = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join("");
  let g: string;
  if (k.shape === "magnet") {
    const c = ["#d8412f", "#2a6fb8", "#f2b01e", "#3a8f55", "#333b38", "#d8412f"];
    g = r(4, 5, 68, 37, "#c4cbc8", 2) + r(6, 7, 64, 33, surface, 1) + r(26, 7, 0.8, 33, "#7ea79a", 0) + r(9, 10, 14, 4, accent, 1)
      + row(4, (i) => r(9, 18 + i * 5, 14, 2.4, "#f6f8f0", 1)) + r(31, 11, 24, 3, "#f6f8f0", 1) + r(75, 7, 17, 15, "#fff", 0.5) + r(75, 25, 17, 15, "#fff", 0.5)
      + row(6, (i) => `<circle cx="${20 + i * 11}" cy="50.5" r="3.8" fill="${c[i]}"/>`);
  } else if (k.shape === "sheet") {
    const c = ["#ff8a75", "#ffb057", "#ffd43b", "#7bd992", "#6fd6cb", "#7cc8f8", "#c3b1ff", "#ffa6cf"];
    g = r(4, 6, 20, 10, accent, 0.5) + r(4, 19, 20, 27, "#fff", 0.5) + r(27, 6, 43, 40, "#fff", 0.5) + r(73, 6, 19, 18, "#a8e6b8", 0.5) + r(73, 27, 19, 19, "#ffe680", 0.5)
      + row(4, (i) => r(6.5, 22 + i * 5.6, 15, 3, i === 1 ? page : "#dfe7fb", 0.5)) + row(8, (i) => r(i * 12, 50, 12, 10, c[i], 0));
  } else if (k.shape === "rail") {
    const line = k.dark ? "#2c3840" : "#d5dee3", dim = k.dark ? "#6b7d88" : "#9fb0ba";
    g = r(0, 0, 9, 60, k.dark ? "#182127" : "#eff3f5", 0) + row(7, (i) => r(2.6, 5 + i * 7.4, 3.8, 3.8, i === 1 ? accent : dim, 1)) + r(33, 6, 0.8, 54, line, 0) + r(74, 6, 0.8, 54, line, 0) + r(9, 5.4, 87, 0.8, line, 0)
      + r(13, 10, 16, 5, k.preview.text, 1) + row(5, (i) => r(13, 21 + i * 7, 16, 2.4, i === 1 ? accent : dim, 1)) + r(38, 11, 22, 3, k.preview.text, 1) + r(78, 11, 14, 2.4, dim, 1) + r(78, 34, 14, 2.4, dim, 1);
  } else {
    g = r(0, 0, 96, 5, k.id === "aurora" ? "#3a2440" : surface, 0) + r(4, 9, 20, 9, surface, 2.5) + r(4, 21, 20, 23, surface, 2.5) + r(27, 9, 43, 35, surface, 2.5) + r(73, 9, 19, 16, surface, 2.5) + r(73, 28, 19, 16, surface, 2.5)
      + r(6.5, 29, 15, 3, accent, 1.5) + r(24, 48, 48, 9, surface, 3) + row(5, (i) => r(28.5 + i * 8.2, 50, 5.2, 5.2, accent, 1.6));
  }
  return `<svg viewBox="0 0 96 60" class="sb-skin-thumb" aria-hidden="true">${r(0, 0, 96, 60, page, 0)}${g}</svg>`;
}

/** 스킨을 적용. 바탕색·판넬색 사용자 지정은 스킨 기본값으로 되돌리고 강조색은 스킨 추천값으로 */
export function applySkin(id: string, opts: { resetColors?: boolean; setBrand?: boolean } = {}) {
  const skin = SKINS.find((k) => k.id === id) ?? SKINS[0];
  markSkin(skin);
  storage.setItem(KEY, skin.id);
  if (opts.resetColors) {
    document.body.style.backgroundColor = "";
    document.documentElement.style.removeProperty("--panel-bg");
    storage.setItem("smartBoardBgColor", "skin");
    storage.setItem("smartBoardPanelColor", "skin");
  }
  if (opts.setBrand) {
    const fn = (window as any).changeTheme;
    if (typeof fn === "function") fn(skin.brand);
  }
  (window as any).renderBoardColors?.(); // 어두운 판이면 첫 펜은 흰색
  renderSkinCards();
  // 도구 막대가 가로↔세로로 바뀌므로 크기 맞춤·떠 있는 창 자리를 다시 계산
  window.dispatchEvent(new Event("resize"));
}

/** 환경설정의 테마 카드 그리기 */
export function renderSkinCards() {
  const box = document.getElementById("skin-cards");
  if (!box) return;
  const cur = currentSkin();
  const card = (k: Skin) => `
    <button type="button" class="skin-card ${k.id === cur ? "active" : ""}" aria-pressed="${k.id === cur}" onclick="window.skins.apply('${k.id}')" title="${k.desc}">
      ${skinThumb(k)}<div class="name">${k.name}</div>
    </button>`;
  box.innerHTML = `<p class="sb-skin-group">모양이 다른 테마</p><div class="sb-skin-grid sb-skin-grid-shape">${SHAPE_SKINS.map(card).join("")}</div><p class="sb-skin-group">오로라 모양에 색만 바꾸기</p><div class="sb-skin-grid">${COLOR_SKINS.map(card).join("")}</div>`;
}

/** 3.0.0 으로 처음 실행할 때 한 번: 새 디자인(오로라 테마 + 노을 주황 + 아래쪽 Dock)으로 바꿈.
 *  예전에 고른 바탕색·판 색은 유리 판과 어울리지 않아 테마 기본값으로 되돌림 (환경 설정에서 다시 고를 수 있음)
 *  기능 코드가 이 값들을 읽기 전에 불러야 함 */
export function migrateToV3() {
  // 3.0.1: 강조색 이름 'ubuntu' → 'noeul'(노을 주황). 3.0.0 을 쓰던 사람도 바꿔 둠
  if (storage.getItem("smartBoardTheme") === "ubuntu") storage.setItem("smartBoardTheme", "noeul");
  if (storage.getItem("sb.v3.aurora")) return;
  storage.setItem(KEY, "aurora");
  storage.setItem("smartBoardTheme", "noeul");
  storage.setItem("smartBoardBgColor", "skin");
  storage.setItem("smartBoardPanelColor", "skin");
  storage.setItem("smartBoardToolPos", "bottom");
  storage.setItem("sb.v3.aurora", "1");
}

export function initSkins() {
  // 저장된 스킨 적용 (색 설정은 건드리지 않음 — 사용자가 고른 바탕색이 있으면 legacy 가 덧입힘)
  const id = currentSkin();
  markSkin(SKINS.find((k) => k.id === id)!);
  renderSkinCards();
}

declare global { interface Window { skins: { apply: (id: string) => void; render: () => void } } }
window.skins = { apply: (id) => applySkin(id, { resetColors: true, setBrand: true }), render: renderSkinCards };
