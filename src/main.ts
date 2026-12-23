// ============================================================
// 스마트 전자칠판 v2 진입점 (TypeScript)
//  1. 저장소(storage.ts)를 파일에서 메모리로 읽어 들이고
//  2. 아이콘·Tauri 창 API·알람 소리 API 를 전역(window)에 준비한 뒤
//  3. 기존 기능 코드(legacy-app.js)를 시작하고
//  4. 떠 있는 팝업, 화면 배율, 창 닫을 때 저장 마무리를 붙입니다.
// ============================================================
import { createIcons } from "lucide";
import { icons } from "virtual:used-icons"; // 쓰는 아이콘만 (vite.config.ts)
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { isTauri, storage } from "./storage";
import { getAlarmUrl, pickAlarmMp3, preloadAlarm } from "./alarm-audio";
import { onTick, bringToFront, openSite } from "./host";
import { startLegacyApp } from "./legacy-app";
import { initFloatingPanels } from "./floating";
import { initFit } from "./fit";
import { initMotion } from "./motion";
import { initSkins, migrateToV3 } from "./skins";
import { initShell } from "./shell";
import { initConfirm } from "./confirm";
import { initTapGuard } from "./tap-guard";
import { initWidgets } from "./widgets";
import { initFontScale } from "./font-scale";
import { initGroups } from "./groups";
import { initNumpad } from "./numpad";
import { initScore } from "./score";
import { initGrow } from "./grow-ui";
import { initRace } from "./race";
import { initGoal } from "./goal";
import { initHandin } from "./handin";
import { initBirthday } from "./birthday";
import { initMorning } from "./morning";
import { initRecess } from "./recess";
import { initOX } from "./ox";
import { initPoll } from "./poll";
import { initCho } from "./cho";
import { initTalk } from "./talk";
import { initClasses } from "./classes";
import { initCouncil } from "./council";
import { initRemote } from "./remote";
import { initWorks } from "./works";
import { initMood } from "./mood";
import { initStudent } from "./student-card";
import { initTug } from "./tug";
import { initMath } from "./math";
import { initNap } from "./nap";
import { initSignal } from "./signal";
import { initDuty } from "./duty";
import { initUpdater } from "./updater";
import { renderVersionModal } from "./version";
import "./board-editor"; // window.boardEditor (legacy-app.js 와 HTML 버튼이 사용)
import { cleanupUnusedImages, migrateStoredImages } from "./board-images"; // 판서 사진 파일 (2.6.0)
import "./weather";      // window.weather (기상청·에어코리아)
import "./youtube";      // window.youtubeUI (유튜브 검색·재생)
import "./lunch";        // window.lunch (급식·알레르기)
import "./school-calendar"; // window.schoolCalendar (학사일정·휴일 자동 무음, 2.7.0)
import "./backup";       // window.dataBackup (데이터 백업·복원, 2.7.0)
import "./autostart";    // window.appAutostart (PC 켜면 자동 실행, 2.8.0)
import "./qr";           // window.qr (QR 코드 만들기, 2.8.0)
// 글꼴: 구글 폰트 CDN 대신 앱에 포함 (오프라인에서도 같은 모양)
import "./fonts.css"; // 한글 글꼴 7종 (3.13.0: 선언 950개 → 20개, scripts/fonts.py)
import "@fontsource/nunito/300.css";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css"; // 3.2.0 시계 숫자 (둥글고 아주 굵게)
import "./tailwind.css";
import "./responsive.css";
import "./floating.css";
import "./board-editor.css";
import "./skins.css";
import "./polish.css";
import "./motion.css";
import "./aurora.css";
import "./panels.css";  // 3.1.0 창(모달·떠 있는 도구 창) 모양
import "./race.css"; // 3.5.0 달리기 시합
import "./games.css";   // 3.8.0 OX 퀴즈 · 줄다리기
import "./classroom.css"; // 3.4.0 모둠·자리·점수판·당번·D-day
import "./score.css"; // 3.9.0 점수판의 사유·기록
import "./handin.css"; // 3.10.0 제출물 확인 · 우리 반 목표 · 아침 활동
import "./recess.css"; // 3.20.0 쉬는 시간 화면
import "./talk.css"; // 3.14.0 발표 순서·시간
import "./council.css";
import "./classes.css"; // 3.15.0 전담 모드
import "./remote.css";
import "./works.css"; // 3.17.0 작품 사진
import "./students.css"; // 3.12.0 기분 출석 · 학생별 모아 보기
import "./nap.css"; // 3.21.0 조용히 지키기
import "./signal.css"; // 3.21.0 다 했어요 신호등
import "./grow.css"; // 3.22.0 캐릭터 키우기
import "./palette.css"; // 3.13.0 테마마다의 도구 색·과목 색·배경 그림 (scripts/palette.mjs)
import "./themes.css"; // 3.3.0 모양까지 다른 테마 (맨 뒤)
import "./themes-more.css"; // 3.9.0 노선도·픽셀 모험·급식판·한옥, 청포도·초코 체리

// --- 아이콘 ------------------------------------------------------------
// 최신 lucide에는 브랜드 아이콘(youtube)이 없어서 비슷한 모양으로 대체
const iconSet = { ...icons, Youtube: icons.SquarePlay };
// 3.11.0: 라이브러리는 부를 때마다 화면의 모든 아이콘을 새것으로 바꿔 끼움 → 누르고 있던 아이콘이 사라져 그 클릭이 없어졌음.
// 아직 안 그렸거나 이름이 바뀐 것만 그림
const drawnIcons = new WeakMap<Element, string>();
const lucideGlobal = {
  createIcons: () => {
    const todo = [...document.querySelectorAll("[data-lucide]")].filter((el) => drawnIcons.get(el) !== el.getAttribute("data-lucide"));
    if (!todo.length) return;
    todo.forEach((el) => el.setAttribute("data-icon-new", el.getAttribute("data-lucide")!));
    createIcons({ icons: iconSet, nameAttr: "data-icon-new" });
    document.querySelectorAll("[data-icon-new]").forEach((el) => { drawnIcons.set(el, el.getAttribute("data-lucide")!); el.removeAttribute("data-icon-new"); });
  },
};

// --- Tauri 호스트 기능 (legacy-app.js 가 window.smartboardHost 로 사용) ----
const smartboardHost = {
  // 브라우저(npm run dev)에는 앱 창이 없으므로 아무것도 하지 않음 (예전엔 누를 때마다 오류)
  setAlwaysOnTop: (on: boolean) => (isTauri() ? getCurrentWindow().setAlwaysOnTop(on) : Promise.resolve()),
  pickAlarmMp3,
  getAlarmUrl,
  getDataDir: () => (isTauri() ? invoke<string>("get_data_dir") : Promise.resolve("(브라우저: localStorage)")),
  onTick,          // 1초 tick (Rust 스레드 → 창이 가려져도 정확)
  bringToFront,    // 알람 때 창을 앞으로
  openSite,        // 팅커벨·아이스크림 등 사이트를 자체 창으로
};

declare global {
  interface Window {
    lucide: typeof lucideGlobal;
    smartboardHost: typeof smartboardHost;
    renderVersionModal: typeof renderVersionModal;
  }
}
window.lucide = lucideGlobal;
window.smartboardHost = smartboardHost;
window.renderVersionModal = renderVersionModal;
// 3.1.1: '항상 위'는 켤 때마다 고르는 기능이라 화면 표시는 늘 '꺼짐'에서 시작함.
// 초기화·백업 복원으로 화면만 다시 읽으면 창은 여전히 맨 위에 남아 표시와 어긋났음 → 시작할 때 창도 끔
if (isTauri()) getCurrentWindow().setAlwaysOnTop(false).catch(() => {});

// --- 화면 배율 ------------------------------------------------------------
// responsive.css 가 html font-size 를 창 크기에 맞춰 정하면 16px 기준 비율을 --ui-scale 에 넣음
function updateUiScale() {
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  document.documentElement.style.setProperty("--ui-scale", (rootPx / 16).toFixed(4));
}
updateUiScale();
window.addEventListener("resize", updateUiScale);

// --- 저장 오류 알림 (작은 띠) ---------------------------------------------
function showToast(msg: string) {
  let el = document.getElementById("sb-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "sb-toast";
    el.style.cssText = "position:fixed;left:50%;bottom:1.5rem;transform:translateX(-50%);z-index:9999;background:#b91c1c;color:#fff;padding:.75rem 1.25rem;border-radius:1rem;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:80vw;";
    document.body.appendChild(el);
  }
  const was = el.style.display === "block" ? el.textContent ?? "" : ""; el.style.whiteSpace = "pre-line"; el.textContent = !was || was.includes(msg) ? was || msg : `${was}\n${msg}`; // 3.16.0: 잇달아 온 알림이 앞 글을 덮지 않게
  el.style.display = "block";
  window.clearTimeout((el as any)._t);
  (el as any)._t = window.setTimeout(() => { el!.style.display = "none"; }, 6000);
}

// --- 창을 닫을 때 저장 안 된 것을 먼저 파일에 씀 -----------------------------
async function installCloseFlush() {
  if (!isTauri()) return;
  const win = getCurrentWindow();
  let closing = false;
  await win.onCloseRequested(async (event) => {
    // 2.8.2: 저장하는 동안 X 를 또 누르면 기다리지 않고 바로 닫혀 저장이 끊길 수 있었음 → 두 번째 누름은 무시
    if (closing) { event.preventDefault(); return; }
    event.preventDefault();
    closing = true;
    // 저장이 끝나면 창을 실제로 없앰. (destroy 는 core:window:allow-destroy 권한이 필요 —
    //  2.2.0 까지는 이 권한이 빠져 있어 창 닫기 버튼이 듣지 않았음)
    // 3.11.0: 저장이 막혀 있으면 조금 기다렸다 두 번까지 더
    const flush = async () => { for (let i = 0; i < 3; i++) { await storage.flushAll(); if (!storage.failing) return; await new Promise((r) => setTimeout(r, 500)); } };
    try { await Promise.race([flush(), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { console.error("종료 전 저장 실패:", e); }
    try { await win.destroy(); } catch (e) { console.error("창 닫기 실패:", e); closing = false; }
  });
  // 창이 뒤로 가거나 최소화될 때도 한 번 저장
  document.addEventListener("visibilitychange", () => { if (document.hidden) void storage.flushAll(); });
}

// --- 창 위치·크기 기억 (2.7.0) --------------------------------------------
// 되살리기와 종료 때 저장은 Rust 의 window-state 플러그인이 함. 여기서는
//  1) 창이 숨겨진 채 남아 있으면 보이게 함 (창은 위치를 되살린 뒤 보이도록 숨긴 채 만들어짐 — 만일을 위한 안전장치)
//  2) 옮기거나 크기를 바꾸면 1.5초 뒤 저장 → 앱을 닫지 않고 PC 를 꺼도 마지막 위치가 남음
async function ensureWindowVisible() {
  if (!isTauri()) return;
  const win = getCurrentWindow();
  try { if (!(await win.isVisible())) { await win.show(); await win.setFocus(); } } catch (e) { console.warn("창 표시 확인 실패:", e); }
}
async function installWindowStateSaver() {
  if (!isTauri()) return;
  const win = getCurrentWindow();
  const { saveWindowState, StateFlags } = await import("@tauri-apps/plugin-window-state");
  const flags = StateFlags.POSITION | StateFlags.SIZE | StateFlags.MAXIMIZED | StateFlags.VISIBLE;
  let t = 0;
  const later = () => { window.clearTimeout(t); t = window.setTimeout(() => { saveWindowState(flags).catch((e) => console.warn("창 위치 저장 실패:", e)); }, 1500); };
  await win.onMoved(later);
  await win.onResized(later);
}

// --- 시작 ------------------------------------------------------------------
async function boot() {
  void ensureWindowVisible(); // 다른 무엇보다 먼저 (시작 중 오류가 나도 창은 보이게)
  storage.onError = showToast;
  await storage.init();
  // 예전 base64 사진을 파일로 옮김 (편집기가 내용을 읽기 전에). 실패해도 사진은 그대로 남으므로 앱은 계속 띄움
  try { await migrateStoredImages(); } catch (e) { console.error("사진 파일 옮기기 실패:", e); }
  if (document.readyState === "loading") {
    await new Promise<void>((r) => document.addEventListener("DOMContentLoaded", () => r(), { once: true }));
  }
  initFontScale();      // 3.2.0 글자 크기 (다른 화면을 그리기 전에)
  migrateToV3();        // 3.0.0 처음 실행: 새 디자인으로 (legacy 가 설정을 읽기 전에)
  initSkins();          // 디자인 테마 (legacy 가 바탕색을 덧입히기 전에)
  initTapGuard(); initConfirm(); // 3.11.0 두 번 누르기 막기 · 확인 창
  startLegacyApp();
  // 3.0 새 화면: 수업 상태·빠른 설정·모든 도구 모아 보기·집중 모드·위젯 (문제가 생겨도 나머지 시작은 계속)
  try { initShell(); } catch (e) { console.error("새 화면 준비 실패:", e); }
  try { initWidgets(); } catch (e) { console.error("첫 화면 위젯 준비 실패:", e); }
  // 3.4.0 모둠·자리, 점수판, 당번·D-day 위젯 · 3.5.0 달리기 · 3.8.0 OX 퀴즈, 줄다리기
  for (const init of [initGroups, initNumpad, initScore, initDuty, initHandin, initGoal, initMood, initBirthday, initMorning, initRecess, initStudent, initGrow, initRace, initOX, initTug, initMath, initPoll, initCho, initTalk, initCouncil, initNap, initSignal, initClasses, initWorks, initRemote]) { try { init(); } catch (e) { console.error("학급 도구 준비 실패:", e); } }
  try { initFloatingPanels(); } catch (e) { console.error("떠 있는 창 준비 실패:", e); }
  initFit();            // Dock 너비 맞춤
  initMotion();         // 열고 닫는 효과·클릭 효과
  initUpdater();        // 자동 업데이트 확인
  void preloadAlarm(storage.getItem("smartBoardCustomMp3") || "");
  void installCloseFlush();
  void installWindowStateSaver();
  // 쓰지 않는 사진 파일 정리는 시작이 끝나고 조금 뒤에
  window.setTimeout(() => { cleanupUnusedImages().catch((e) => console.warn("사진 정리 실패:", e)); }, 30_000);
  console.log("smartboard v2 loaded", isTauri() ? "(tauri)" : "(browser)");
}
void boot();
