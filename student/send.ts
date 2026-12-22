// 휴대폰에서 칠판으로 사진·글 보내기 (3.17.0). 리모컨(remote.ts)의 '보내기' 를 누르면 아래에서 올라오는 판
//  - 사진은 휴대폰에서 줄여(긴 쪽 1800) 다시 그림 → 찍은 곳 같은 사진 속 정보는 함께 가지 않음
//  - 앨범에서 고른 것은 보내기 전에 한 번 보여 줌 (다른 사진이 칠판에 크게 뜨지 않게). 카메라는 휴대폰이 이미 물으므로 바로
//  - 칠판이 받으면 인터넷에서 바로 지움. 이 판은 화면을 새로 그려도 남아 있어, 카메라를 쓰는 동안 잠깐 끊겨도 이어서 보냄
import { CMD, MAIL, PART, PARTS, TEXT_MAX, WHY } from "../src/game-proto";
import * as net from "../src/race-net";

export interface Link { code: string; live(): boolean; ver(): number; order(cmd: number, arg: number): Promise<{ ok: boolean; why?: number }>; tell(text: string): void }
type View = "menu" | "album" | "going" | "text" | "fail" | "no";
const MOST = 6, LONG = 1800, BYTES = Math.floor((PART * PARTS * 3) / 4) - 1000;
const IC: Record<string, string> = {
  camera: '<path d="M4 7.5h3.5L9 5h6l1.5 2.5H20A1.5 1.5 0 0121.5 9v9A1.5 1.5 0 0120 19.5H4A1.5 1.5 0 012.5 18V9A1.5 1.5 0 014 7.5z"/><circle cx="12" cy="13.2" r="3.6"/>', album: '<rect x="6.5" y="3.5" width="14" height="13" rx="2"/><path d="M6.5 14l4-4 3.5 3.5 2-2 4.5 4.5"/><path d="M17 20.5H5A1.5 1.5 0 013.5 19V7.5"/>', pen: '<path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/><path d="M14 6.5l3.5 3.5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
const ic = (k: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
let link: Link | null = null, el: HTMLElement | null = null, view: View = "menu", photos: Blob[] = [], urls: string[] = [], draft = "", msg = "", allowed = false, stop: AbortController | null = null, again: (() => void) | null = null, from: HTMLElement | null = null;

// ---------------------------------------------------------------- 사진 줄이기
const load = (b: Blob) => new Promise<HTMLImageElement | null>((ok) => { const u = URL.createObjectURL(b), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); ok(null); }; i.src = u; });
async function shrink(b: Blob): Promise<Blob | null> {
  const i = await load(b); if (!i?.naturalWidth) return null;
  for (const [long, q] of [[LONG, 0.82], [LONG, 0.68], [1500, 0.66], [1200, 0.62], [900, 0.55]]) {
    const s = Math.min(1, long / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(i.naturalWidth * s)); c.height = Math.max(1, Math.round(i.naturalHeight * s)); const g = c.getContext("2d"); if (!g) return null;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); const o = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q)); c.width = c.height = 0; if (o && o.size <= BYTES) return o;
  }
  return null;
}
const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const cut = (s: string) => Array.from({ length: Math.ceil(s.length / PART) }, (_, i) => s.slice(i * PART, (i + 1) * PART));

// ---------------------------------------------------------------- 보내기
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 카메라에서 돌아온 직후에는 인터넷이 잠깐 끊겨 있음 */
async function awake(sig: AbortSignal) { for (let i = 0; i < 75 && !link?.live(); i++) { if (sig.aborted) return false; await nap(200); } return !!link?.live(); }
/** 칠판에 받을 칸을 열어 달라고 함. 안 되면 까닭 */
async function enter(): Promise<"" | "old" | "rules" | "no"> {
  if (allowed) return ""; if (!link) return "no"; if (link.ver() < 3) return "old"; const r = await link.order(CMD.MAIL, 0); if (r.ok) { allowed = true; return ""; } return r.why === WHY.RULES ? "rules" : "no";
}
const NO = { old: "칠판의 하루이음이 예전 버전이에요. 칠판에서 앱을 껐다 켜서 새 버전으로 올려요.", rules: "사진과 글을 받을 곳이 아직 준비되지 않았어요. 하루이음을 만든 분이 Firebase 보안 규칙을 새로 올리면 바로 쓸 수 있어요." };
/** 하나를 칠판까지. 되면 "", 안 되면 할 말 */
async function deliver(k: number, text: string, sig: AbortSignal, on: (v: number) => void): Promise<string> {
  if (!(await awake(sig))) return "칠판과 이어지지 않아요. 인터넷을 확인하고 다시 보내요.";
  const e = await enter(); if (sig.aborted) return "-"; if (e === "old" || e === "rules") { msg = NO[e]; view = "no"; return "-"; } if (e) return "칠판이 답하지 않아요. 다시 보내요.";
  const id = 1 + Math.floor(Math.random() * 9999); try { await net.postMail(link!.code, { id, k }, cut(text), on, sig); } catch (x) { if (/PERMISSION_DENIED/i.test(String((x as any)?.code) + (x as any)?.message)) allowed = false; return sig.aborted ? "-" : "보내다가 끊겼어요. 인터넷을 확인하고 다시 보내요."; }
  if (sig.aborted) return "-"; const r = await link!.order(CMD.SHOW, id); return r.ok ? "" : r.why === WHY.LOST ? "칠판이 다 받지 못했어요. 다시 보내요." : "칠판이 답하지 않아요. 다시 보내요.";
}
const progress = (v: number) => { const b = el?.querySelector<HTMLElement>(".sd-bar i"); if (b) b.style.transform = `scaleX(${v})`; };
async function sendPhotos(list: Blob[], ready: boolean) {
  const all = list.length, mine = (stop = new AbortController()); view = "going"; msg = all > 1 ? `사진 ${all}장을 보내는 중이에요` : "사진을 보내는 중이에요"; draw(); let i = 0;
  for (; i < all; i++) {
    const b = ready ? list[i] : await shrink(list[i]); if (mine.signal.aborted) return; if (!b) { fail("이 사진은 열 수 없어요. 다른 사진을 골라요.", null); return; }
    const e = await deliver(all > 1 ? MAIL.PHOTOS : MAIL.PHOTO, await base64(b), mine.signal, (v) => progress((i + 0.08 + v * 0.9) / all)); if (mine.signal.aborted) return; if (e === "-") { draw(); return; } if (e) { const rest = list.slice(i); fail(e, () => void sendPhotos(rest, ready)); return; }
  }
  done(all > 1 ? `사진 ${all}장을 칠판에 띄웠어요` : "사진을 칠판에 띄웠어요");
}
async function sendText(notice: boolean) {
  const t = draft.trim(); if (!t) return; const mine = (stop = new AbortController()); view = "going"; msg = "글을 보내는 중이에요"; draw(); const e = await deliver(notice ? MAIL.NOTICE : MAIL.BOARD, t, mine.signal, (v) => progress(v * 0.9)); if (mine.signal.aborted) return; if (e === "-") { draw(); return; } if (e) { fail(e, () => void sendText(notice)); return; } draft = ""; done(`${notice ? "알림장" : "판서"}에 넣었어요`);
}
function fail(text: string, retry: (() => void) | null) { msg = text; again = retry; view = "fail"; draw(); }
function done(text: string) { closeSend(); link?.tell(text); }

// ---------------------------------------------------------------- 그리기
const btn = (act: string, text: string, cls = "", off = false) => `<button type="button" class="${cls}" data-act="${act}"${off ? " disabled" : ""}>${text}</button>`;
const big = (act: string, icon: string, title: string, text: string, cls = "") => btn(act, `${ic(icon)}<span><b>${title}</b><small>${text}</small></span>`, `sd-big ${cls}`);
function draw() {
  if (!el) return; const box = el.querySelector<HTMLElement>(".sd-body")!, title = view === "text" ? "글 보내기" : view === "album" ? "이 사진을 보낼까요?" : "칠판으로 보내기"; el.querySelector("h2")!.textContent = title;
  box.innerHTML = view === "menu" ? `${big("camera", "camera", "사진 찍기", "찍으면 바로 칠판에 떠요", "is-main")}${big("album", "album", "앨범에서 고르기", `${MOST}장까지. 여러 장이면 나란히 보여요`)}${big("text", "pen", "글 쓰기", "판서나 알림장에 넣어요")}<p>학생 얼굴과 이름은 나오지 않게 찍어요. 칠판이 받으면 인터넷에서 바로 지워요.</p>`
    : view === "album" ? `<div class="sd-pics" data-n="${urls.length}">${urls.map((u, i) => `<button type="button" data-act="out-${i}" aria-label="${i + 1}번째 사진 빼기"><img src="${u}" alt="">${ic("x")}</button>`).join("")}</div>${urls.length > 1 ? "<p>빼고 싶은 사진은 눌러요.</p>" : ""}<div class="rm-row">${btn("album", "다시 고르기")}${btn("go", urls.length > 1 ? `${urls.length}장 띄우기` : "칠판에 띄우기", "is-main")}</div>`
    : view === "going" ? `<div class="sd-going" role="status"><b>${msg}</b><div class="sd-bar"><i></i></div></div><div class="rm-row">${btn("cancel", "그만두기")}</div>`
    : view === "text" ? `<textarea maxlength="${TEXT_MAX}" rows="5" placeholder="칠판에 넣을 글을 써요" aria-label="칠판에 넣을 글"></textarea><div class="rm-row">${btn("notice", "알림장에 넣기", "", !draft.trim())}${btn("board", "판서에 넣기", "", !draft.trim())}</div>`
    : `<div class="sd-going" role="alert"><b>${view === "no" ? "아직 보낼 수 없어요" : "보내지 못했어요"}</b><span>${msg}</span></div><div class="rm-row">${view === "fail" ? btn("menu", "처음으로") + (again ? btn("again", "다시 보내기", "is-main") : "") : btn("close", "닫기")}</div>`;
  const t = box.querySelector("textarea"); if (t) { t.value = draft; t.focus(); t.addEventListener("input", () => { draft = t.value; box.querySelectorAll<HTMLButtonElement>(".rm-row button").forEach((b) => { b.disabled = !draft.trim(); }); }); } else (box.querySelector<HTMLElement>(".is-main") ?? box.querySelector<HTMLElement>("button"))?.focus({ preventScroll: true });
}
function clear() { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; photos = []; }
function act(a: string) {
  if (a === "close") closeSend(); else if (a === "camera" || a === "album") el!.querySelector<HTMLInputElement>(`input[data-in="${a}"]`)!.click(); else if (a === "text" || a === "menu") { view = a; draw(); }
  else if (a.startsWith("out-")) { const i = Number(a.slice(4)); if (urls.length < 2) return; URL.revokeObjectURL(urls[i]); urls.splice(i, 1); photos.splice(i, 1); draw(); } else if (a === "go") { const l = photos; urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; photos = []; void sendPhotos(l, true); }
  else if (a === "cancel") { stop?.abort(); view = "menu"; draw(); } else if (a === "again") again?.(); else if (a === "board" || a === "notice") void sendText(a === "notice");
}
async function chosen(kind: string, list: File[]) {
  if (!list.length || !el) return; if (kind === "camera") { void sendPhotos(list.slice(0, 1), false); return; }
  const mine = (stop = new AbortController()); clear(); view = "going"; msg = "사진을 여는 중이에요"; draw(); const l = list.slice(0, MOST), ok: Blob[] = []; for (let i = 0; i < l.length; i++) { const b = await shrink(l[i]); if (mine.signal.aborted) return; if (b) ok.push(b); progress((i + 1) / l.length); }
  if (!ok.length) { fail("이 사진은 열 수 없어요. 다른 사진을 골라요.", null); return; } photos = ok; urls = ok.map((b) => URL.createObjectURL(b)); view = "album"; draw(); if (list.length > MOST || ok.length < l.length) { const p = document.createElement("p"); p.textContent = ok.length < l.length ? `${l.length - ok.length}장은 열 수 없어 뺐어요.` : `한 번에 ${MOST}장까지만 보낼 수 있어요.`; el?.querySelector(".sd-pics")?.after(p); }
}
export function openSend(l: Link) {
  link = l; if (!el) {
    el = document.createElement("div"); el.id = "send"; el.innerHTML = `<div class="sd" role="dialog" aria-modal="true" aria-labelledby="send-title"><div class="sd-head"><h2 id="send-title"></h2><button type="button" data-act="close" aria-label="닫기">${ic("x")}</button></div><div class="sd-body"></div></div><input type="file" data-in="camera" accept="image/*" capture="environment" hidden><input type="file" data-in="album" accept="image/*" multiple hidden>`; document.body.append(el);
    el.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b) act(b.dataset.act!); else if (e.target === el && view !== "going" && !(view === "text" && draft.trim())) closeSend(); });
    el.querySelectorAll<HTMLInputElement>("input").forEach((i) => i.addEventListener("change", () => { const f = [...(i.files ?? [])]; i.value = ""; void chosen(i.dataset.in!, f); }));
    el.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSend(); if (e.key !== "Tab") return; const f = [...el!.querySelectorAll<HTMLElement>("button:not([disabled]), textarea")], i = f.indexOf(document.activeElement as HTMLElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); } });
  }
  from = document.activeElement as HTMLElement; view = "menu"; draw(); const mine = el; if (!allowed && link.live()) void enter().then((e) => { if (el === mine && view === "menu" && (e === "old" || e === "rules")) { msg = NO[e]; view = "no"; draw(); } }); // 사진을 찍기 전에 미리 알림
}
export function closeSend() { stop?.abort(); clear(); el?.remove(); el = null; if (from?.isConnected) from.focus({ preventScroll: true }); from = null; }
/** 연결이 바뀌거나 끊겼을 때 */
export function endSend() { closeSend(); link = null; allowed = false; draft = ""; }
