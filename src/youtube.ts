// ============================================================
// 유튜브 (5단계) — YouTube Data API v3 로 앱 안에서 검색 + 바로 재생
//
//  준비: Google Cloud Console(console.cloud.google.com) → 프로젝트 만들기
//    → "API 및 서비스" → 라이브러리에서 "YouTube Data API v3" 사용 설정
//    → 사용자 인증 정보 → API 키 만들기 → 유튜브 창 ⚙ 에 붙여넣기
//  하루 할당량 10,000 (검색 1회 = 100) → 하루 약 100회 검색
//
//  주소를 붙여넣으면 검색 없이 바로 재생 (키 없어도 됨)
//  저장 키: smartBoardYoutubeKey
// ============================================================
import { httpGetJson } from "./net";
import { storage } from "./storage";

// 3.1.1: 실시간·지난 실시간 공유 주소(youtube.com/live/ID)도
const URL_RE = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|shorts\/|live\/|watch\?v=|&v=)([^#&?/]*).*/;
/** 주소의 시작 시각(t=95, t=1m35s, start=30)을 초로. 없으면 0 */
function startSeconds(url: string): number {
  const m = url.match(/[?&#](?:t|start|time_continue)=([0-9hms]+)/i);
  if (!m) return 0;
  const v = m[1].toLowerCase();
  if (/^\d+$/.test(v)) return parseInt(v, 10);
  const p = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return p ? (+(p[1] || 0)) * 3600 + (+(p[2] || 0)) * 60 + (+(p[3] || 0)) : 0;
}
const el = (id: string) => document.getElementById(id);

interface Result { id: string; title: string; channel: string; thumb: string; published: string }

function getKey() { return (storage.getItem("smartBoardYoutubeKey") || "").trim(); }
function setKey(k: string) { storage.setItem("smartBoardYoutubeKey", k.trim()); }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const decodeEntities = (s: string) => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; };

// 3.16.0 휴대폰 리모컨의 재생·멈춤: 유튜브 플레이어와 글(postMessage)로 주고받음. playing: 0 모름 1 멈춤 2 재생
let playing = 0;
const frame = () => el("youtube-iframe") as HTMLIFrameElement | null;
const tellPlayer = (m: object) => frame()?.contentWindow?.postMessage(JSON.stringify(m), "*");
window.addEventListener("message", (e) => {
  if (!frame()?.contentWindow || e.source !== frame()!.contentWindow || typeof e.data !== "string") return; let s: unknown;
  try { const m = JSON.parse(e.data); s = m?.event === "onStateChange" ? m.info : m?.info?.playerState; } catch { return; } if (typeof s === "number") playing = s === 1 || s === 3 ? 2 : 1;
});
/** 앱 안에서 틀어 둔 영상: 0 없음 1 멈춤 2 재생 */
export const videoNow = () => (frame()?.src && !frame()!.classList.contains("hidden") && !el("floating-youtube")?.classList.contains("hidden") ? playing || 2 : 0);
export function videoDo(play: boolean): boolean { if (!videoNow()) return false; tellPlayer({ event: "command", func: play ? "playVideo" : "pauseVideo", args: [] }); playing = play ? 2 : 1; return true; }

function showPlayer(videoId: string, start = 0) {
  const iframe = el("youtube-iframe") as HTMLIFrameElement | null;
  if (!iframe) return;
  iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&enablejsapi=1${start > 0 ? `&start=${start}` : ""}`;
  playing = 0; iframe.onload = () => tellPlayer({ event: "listening", id: 1 });
  iframe.classList.remove("hidden");
  el("youtube-placeholder")?.classList.add("hidden");
  el("youtube-results")?.classList.add("hidden");
  el("youtube-back-btn")?.classList.remove("hidden");
}

export function stopPlayer() {
  const iframe = el("youtube-iframe") as HTMLIFrameElement | null;
  if (iframe) { iframe.src = ""; iframe.classList.add("hidden"); }
  el("youtube-back-btn")?.classList.add("hidden");
  const results = el("youtube-results");
  const grid = el("youtube-results-grid") ?? results;
  if (results && grid && grid.childElementCount) results.classList.remove("hidden");
  else el("youtube-placeholder")?.classList.remove("hidden");
}

function renderResults(list: Result[]) {
  const box = el("youtube-results"); if (!box) return;
  el("youtube-placeholder")?.classList.add("hidden");
  box.classList.remove("hidden");
  box.scrollTop = 0;
  const grid = el("youtube-results-grid") ?? box;
  if (!list.length) { grid.innerHTML = `<div class="col-span-full text-center text-slate-500 py-10 font-bold">검색 결과가 없습니다.</div>`; return; }
  // 카드는 <div role="button"> — <button> 은 그리드 안에서 높이가 눌려 제목이 잘리는 문제가 있었음
  grid.innerHTML = list.map((v) => `
    <div role="button" tabindex="0" data-video="${v.id}" class="yt-card sb-tap text-left bg-white rounded-2xl border border-slate-200 hover:border-red-400 hover:shadow-lg transition group cursor-pointer select-none">
      <div class="aspect-video bg-slate-200 overflow-hidden rounded-t-2xl"><img src="${v.thumb}" alt="" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform"></div>
      <div class="p-3">
        <div class="yt-card-title font-bold text-slate-800 leading-snug line-clamp-2" title="${esc(v.title)}">${esc(v.title)}</div>
        <div class="text-xs text-slate-500 mt-1 truncate">${esc(v.channel)} · ${v.published}</div>
      </div>
    </div>`).join("");
  grid.querySelectorAll<HTMLElement>(".yt-card").forEach((card) => {
    const go = () => { searchSeq++; setStatus(""); showPlayer(card.dataset.video || ""); }; // 3.11.0: 찾는 중이던 결과가 늦게 와서 방금 튼 영상을 끄지 않게
    card.addEventListener("click", go);
    card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
  });
}

function setStatus(msg: string, isError = false) {
  const s = el("youtube-status"); if (!s) return;
  s.textContent = msg;
  s.className = `text-sm font-bold ${isError ? "text-red-600" : "text-slate-500"} ${msg ? "" : "hidden"}`;
}

let searchSeq = 0;
export async function search(query: string) {
  const q = query.trim();
  if (!q) { alert("검색어 또는 영상 주소를 입력해 주세요!"); return; }
  // 2.8.1: 검색할 때마다 번호를 매겨, 늦게 도착한 이전 검색 결과가 방금 튼 영상을 멈추거나 새 결과를 덮지 않게
  const my = ++searchSeq;
  const m = q.match(URL_RE);
  if (m && m[2].length === 11) { showPlayer(m[2], startSeconds(q)); return; }
  if (!getKey()) { toggleKeyPanel(true); setStatus("검색하려면 YouTube API 키가 필요합니다. 주소를 붙여넣으면 키 없이 바로 재생됩니다.", true); return; }
  setStatus("검색 중...");
  try {
    const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&safeSearch=strict&maxResults=12&regionCode=KR&relevanceLanguage=ko&q=${encodeURIComponent(q)}&key=${encodeURIComponent(getKey())}`;
    const j = await httpGetJson(url);
    if (my !== searchSeq) return;
    const list: Result[] = (j.items ?? []).map((i: any) => ({
      id: i.id?.videoId, title: decodeEntities(i.snippet?.title ?? ""), channel: i.snippet?.channelTitle ?? "",
      thumb: i.snippet?.thumbnails?.medium?.url ?? `https://i.ytimg.com/vi/${i.id?.videoId}/mqdefault.jpg`,
      published: (i.snippet?.publishedAt ?? "").slice(0, 10),
    })).filter((v: Result) => v.id);
    stopPlayer();
    renderResults(list);
    setStatus("");
  } catch (e: any) {
    if (my !== searchSeq) return;
    const body = e?.body ? String(e.body) : "";
    let msg = e?.message || String(e);
    if (/quotaExceeded/.test(body)) msg = "오늘의 검색 할당량(약 100회)을 다 썼습니다. 내일 다시 검색할 수 있고, 주소 붙여넣기는 계속 됩니다.";
    else if (/API key not valid|keyInvalid/.test(body)) msg = "API 키가 올바르지 않습니다. ⚙ 에서 다시 확인해 주세요.";
    else if (/accessNotConfigured|has not been used/.test(body)) msg = "이 키의 프로젝트에서 YouTube Data API v3 가 사용 설정되지 않았습니다.";
    setStatus("검색 실패: " + msg, true);
    console.error("유튜브 검색 오류:", e, body.slice(0, 300));
  }
}

export function toggleKeyPanel(show?: boolean) {
  const p = el("youtube-key-panel"); if (!p) return;
  const willShow = show ?? p.classList.contains("hidden");
  p.classList.toggle("hidden", !willShow);
  if (willShow) { const i = el("youtube-api-key") as HTMLInputElement | null; if (i) { i.value = getKey(); i.focus(); } }
}
export function saveKeyFromPanel() {
  const i = el("youtube-api-key") as HTMLInputElement | null;
  setKey(i?.value ?? "");
  toggleKeyPanel(false);
  setStatus(getKey() ? "API 키를 저장했습니다. 이제 검색어로 찾을 수 있어요." : "API 키를 비웠습니다. 주소 붙여넣기만 됩니다.");
}

declare global {
  interface Window {
    youtubeUI: { search: (q: string) => Promise<void>; play: (id: string) => void; stop: () => void; toggleKeyPanel: (s?: boolean) => void; saveKey: () => void };
  }
}
window.youtubeUI = { search, play: (id: string) => showPlayer(id), stop: stopPlayer, toggleKeyPanel, saveKey: saveKeyFromPanel };
