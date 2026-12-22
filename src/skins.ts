// ============================================================
// 디자인 테마(스킨) 적용·저장 — CSS 는 src/skins.css
// ============================================================
import { storage } from "./storage";

/** 화면 모양 (3.3.0, src/themes.css). dock: 떠 있는 도구 막대 · magnet: 자석 칠판 · sheet: 색종이 · rail: 세로 도구줄 */
export type SkinShape = "dock" | "magnet" | "sheet" | "rail" | "line" | "pixel" | "tray" | "hanok"; // 뒤의 넷은 3.9.0 (src/themes-more.css)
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
  { id: "metro",  name: "노선도",     desc: "시간표가 화면 위를 지나는 지하철 노선, 지금 교시에 열차가 서 있음", brand: "green", shape: "line", preview: { page: "#e2e7eb", surface: "#ffffff", accent: "#047857", text: "#181d21" } },
  { id: "pixel",  name: "픽셀 모험",  desc: "옛날 게임 화면, 도구는 아이템 칸", brand: "cobalt", shape: "pixel", preview: { page: "#8fd3fa", surface: "#ffffff", accent: "#ffe14d", text: "#1a1b3a" } },
  { id: "tray",   name: "급식판",     desc: "식판 칸마다 하나씩, 위젯은 판서 아래에 가로로", brand: "noeul", shape: "tray", preview: { page: "#9ed6c4", surface: "#ffffff", accent: "#c4471f", text: "#2c2622" } },
  { id: "hanok",  name: "한옥",       desc: "처마 밑 청사초롱이 도구, 판은 창호지 문", brand: "dancheong", shape: "hanok", preview: { page: "#decdac", surface: "#fffdf6", accent: "#ab3226", text: "#302014" } },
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
  { id: "grape",  name: "청포도",     desc: "산뜻한 연두와 짙은 잎 색",      brand: "grape", preview: { page: "#e2f0c6", surface: "#ffffff", accent: "#6fa81a", text: "#202e12" } },
  { id: "cherry", name: "초코 체리",  desc: "따뜻한 초콜릿색 다크와 체리 분홍", brand: "cherry", dark: true, preview: { page: "#241714", surface: "#36241f", accent: "#fb6f99", text: "#fdf3ec" } },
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
  const { page, surface, accent, text } = k.preview;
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
  } else if (k.shape === "line") {
    const c = ["#7a4c97", "#0052a4", "#c8102e", "#d4650a", "#00863e", "#5b57b5"], x = (i: number) => 32 + i * 11.5;
    g = r(0, 0, 96, 5, text, 0) + r(0, 5, 96, 14, "#fff", 0) + r(4, 9, 18, 6, text, 1) + r(32, 11, 57.5, 2, accent, 1) + r(32, 11, 23, 2, "#b3bec6", 1) + row(6, (i) => `<circle cx="${x(i)}" cy="12" r="${i === 2 ? 3.6 : 2.2}" fill="${i === 2 ? accent : "#fff"}" stroke="${i < 2 ? "#b3bec6" : accent}" stroke-width="1.3"/>`)
      + r(4, 22, 68, 25, "#fff", 1) + r(4, 25.5, 68, 1, accent, 0) + r(75, 22, 17, 11, "#fff", 1) + r(75, 36, 17, 11, "#fff", 1) + r(0, 50, 96, 10, text, 0) + row(6, (i) => `<circle cx="${20.5 + i * 11}" cy="55" r="3.3" fill="${c[i]}" stroke="#fff" stroke-width=".9"/>`);
  } else if (k.shape === "pixel") {
    const w = (x: number, y: number, a: number, b: number, f: string) => r(x, y - 1.2, a, b + 2.4, text, 0) + r(x - 1.2, y, a + 2.4, b, text, 0) + r(x, y, a, b, f, 0);
    g = r(0, 44, 96, 4, "#5fbf6a", 0) + r(0, 48, 96, 12, "#8a5a34", 0) + r(0, 0, 96, 4, text, 0) + w(5, 8, 19, 36, "#2b3585") + w(28, 8, 41, 36, "#fff") + w(73, 8, 18, 9, "#2b3585") + w(73, 21, 18, 23, "#fffdf4") + r(75, 11, 14, 3, accent, 0)
      + row(5, (i) => r(10, 12 + i * 6.4, 11, 2.6, i === 1 ? accent : "#fff", 0)) + r(6.6, 18.2, 2, 3, accent, 0) + r(17.5, 49.5, 61, 9, text, 0) + row(7, (i) => r(18.7 + i * 8.6, 50.7, 7, 6.6, "#e9d6a6", 0) + r(20.4 + i * 8.6, 52.2, 3.6, 3.6, ["#7a2f6a", "#c81e2c", "#c2480c", "#0b7a6c", "#5a48c8", "#3d7a1c", "#2b3585"][i], 0));
  } else if (k.shape === "tray") {
    const d = (x: number, y: number, a: number, b: number, f: string, q = 3) => r(x, y, a, b, "#9fadb4", q) + r(x, y + 0.9, a, b - 0.6, f, q);
    g = r(3, 5, 90, 42, "#d3dade", 6) + d(6.5, 8.5, 20, 9, "#fff", 4.5) + d(6.5, 20.5, 20, 23, "#fff") + d(30, 8.5, 59.5, 22, "#fff") + d(30, 33.5, 18, 10, "#fff") + d(50.7, 33.5, 18, 10, "#fff2be") + d(71.5, 33.5, 18, 10, "#ffded1") + r(9.5, 26.5, 14, 3, accent, 1.5)
      + row(6, (i) => `<circle cx="${22 + i * 10.4}" cy="53.6" r="4.1" fill="#fff"/><circle cx="${22 + i * 10.4}" cy="53.6" r="1.7" fill="${["#6d3bb0", "#c81e2c", "#c2480c", "#0b7a6c", "#96660a", "#3d7a1c"][i]}"/>`);
  } else if (k.shape === "hanok") {
    const f = (x: number, y: number, a: number, b: number) => r(x, y, a, b, "#6b4226", 0.5) + r(x + 1.2, y + 1.2, a - 2.4, b - 2.4, surface, 0);
    g = r(0, 0, 96, 6, "#333d44", 0) + row(17, (i) => `<circle cx="${i * 6}" cy="6.4" r="2" fill="#56636c"/>`) + r(0, 8.2, 96, 2.4, "#1d6b5b", 0) + row(16, (i) => r(2 + i * 6, 8.8, 2, 1.2, i % 2 ? "#f0b840" : "#b8392c", 0)) + row(7, (i) => r(19.6 + i * 9.3, 10.6, 0.6, 3, "#7a2018", 0) + r(17.2 + i * 9.3, 13, 5.4, 3.8, i % 3 === 1 ? "#1f7a62" : "#c63a2d", 1) + r(17.2 + i * 9.3, 16.2, 5.4, 2.2, i % 3 === 1 ? "#b8392c" : "#24508f", 0.8))
      + r(0, 54, 96, 6, "#9a6538", 0) + f(4, 21.5, 20, 9) + f(4, 32.5, 20, 23) + f(27, 21.5, 43, 34) + f(73, 21.5, 19, 16) + f(73, 39.5, 19, 16) + r(6, 39, 16, 3, accent, 0);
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
    document.body.style.backgroundColor = ""; document.documentElement.removeAttribute("data-page-color");
    document.documentElement.style.removeProperty("--panel-bg");
    storage.setItem("smartBoardBgColor", "skin");
    storage.setItem("smartBoardPanelColor", "skin");
  }
  if (opts.setBrand) {
    const fn = (window as any).changeTheme;
    if (typeof fn === "function") fn(skin.brand);
  }
  (window as any).renderBoardColors?.(); // 어두운 판이면 첫 펜은 흰색
  if (document.getElementById("modal-settings")?.classList.contains("active")) renderSkinCards();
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
  markSkin(SKINS.find((k) => k.id === id)!); // 테마 카드는 환경 설정을 열 때 그림 (3.13.0)
}

declare global { interface Window { skins: { apply: (id: string) => void; render: () => void } } }
window.skins = { apply: (id) => applySkin(id, { resetColors: true, setBrand: true }), render: renderSkinCards };
