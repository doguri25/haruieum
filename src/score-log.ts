// ============================================================
// 점수 사유와 기록 (3.9.0) — 점수판(score.ts)이 씀. 여기는 자료와 '기록' 화면 글만 만들고, 점수를 바꾸는 일은 score.ts 가 함
//  - 저장: "sb.scoreWhy" { plus:[{ r 사유, i 아이콘, v 점수 1~999 }], minus:[…] }
//          "sb.scoreLog" [{ t 시각, k, ids, n?, m?, r 사유, i 아이콘, v 점수(± 붙음) }]  → 길어지므로 따로 score-log.json 에
//            k "p" 학생에게(ids=번호) · "g" 모둠에(ids=모둠 순서, n=그때 모둠 이름, m=함께 받은 모둠원 번호) · "x" 초기화(ids=["g"|"p"])
// ============================================================
import { POINT_MAX } from "./game-proto";
import { esc, nameOf, roster } from "./groups";
import { storage } from "./storage";

export interface Entry { t: number; k: "g" | "p" | "x"; ids: string[]; n?: string[]; m?: number[]; r: string; i: string; v: number }
export interface Why { r: string; i: string; v: number }
export type SideKey = "plus" | "minus";
export type Whys = Record<SideKey, Why[]>;
export type Tab = "g" | "p";
export type Span = "day" | "week" | "month" | "all";

const LOG = "sb.scoreLog", WHY = "sb.scoreWhy", KEEP = 20000;
export const MAX_WHY = 12;
/** 한 번에 주거나 뺄 점수: 1~999 (3.18.0) */
export const points = (v: unknown) => Math.min(POINT_MAX, Math.max(1, Math.round(Number(v)) || 1));
export const ICONS = "hand heart-handshake ear book-open-check brush-cleaning users shield-check sprout star trophy smile thumbs-up medal lightbulb pencil-line book-open notebook-pen mic music palette dumbbell utensils armchair leaf flag clock backpack book-x volume-2 footprints message-circle-warning clock-alert trash circle-alert frown megaphone-off".split(" ");
export const baseWhys = (): Whys => ({
  plus: [["발표", "hand"], ["친구 돕기", "heart-handshake"], ["바르게 듣기", "ear"], ["과제 완성", "book-open-check"], ["정리 정돈", "brush-cleaning"], ["협동", "users"], ["규칙 지키기", "shield-check"], ["끝까지 노력", "sprout"]].map(([r, i]) => ({ r, i, v: 1 })),
  minus: [["준비물 없음", "backpack"], ["과제 안 함", "book-x"], ["수업 방해", "volume-2"], ["복도에서 뜀", "footprints"], ["거친 말", "message-circle-warning"], ["지각", "clock-alert"]].map(([r, i]) => ({ r, i, v: 1 })),
});
const read = (k: string): unknown => { try { return JSON.parse(storage.getItem(k) || "null"); } catch { return null; } };

export function loadWhys(): Whys {
  const s = read(WHY) as Partial<Whys> | null, base = baseWhys();
  const list = (k: SideKey) => (Array.isArray(s?.[k]) ? s![k]!.slice(0, MAX_WHY).map((w) => ({ r: String(w?.r ?? ""), i: ICONS.includes(w?.i) ? w.i : "star", v: points(w?.v) })) : base[k]);
  return { plus: list("plus"), minus: list("minus") };
}
export const saveWhys = (w: Whys) => storage.setItem(WHY, JSON.stringify(w));
export function loadLog(): Entry[] { const s = read(LOG); return (Array.isArray(s) ? s : []).filter((e) => e && Number.isFinite(e.t) && Array.isArray(e.ids) && ["g", "p", "x"].includes(e.k)).map((e) => (e.i && !/^[a-z0-9-]+$/.test(e.i) ? { ...e, i: "star" } : e)) as Entry[]; }
export const saveLog = (l: Entry[]) => (l.length ? storage.setItem(LOG, JSON.stringify(l)) : storage.removeItem(LOG));
export const trimmed = (l: Entry[]) => (l.length > KEEP ? l.slice(l.length - KEEP) : l);

// ---------------------------------------------------------------- 기록 화면
export function startOf(span: Span, d = new Date()): number {
  if (span === "all") return 0; const s = new Date(d.getFullYear(), d.getMonth(), span === "month" ? 1 : d.getDate()); if (span === "week") s.setDate(s.getDate() - ((s.getDay() + 6) % 7)); return s.getTime();
}
/** 이 기록에서 점수를 받은 사람(또는 모둠) 수. who 가 있으면 그 사람 것인지(0·1) */
export function hits(e: Entry, tab: Tab, who: string): number {
  if (e.k === "x") return 0;
  if (tab === "g") return e.k !== "g" ? 0 : who ? Number((e.n ?? []).includes(who)) : e.ids.length;
  if (e.k === "p") return who ? Number(e.ids.includes(who)) : e.ids.length;
  return who ? Number((e.m ?? []).includes(Number(who))) : (e.m ?? []).length;
}
const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
export { signed };
const why = (e: Entry) => e.r || "사유 없이";
function whom(e: Entry, tab: Tab, by: Map<number, { n: number; name: string }>): string {
  const few = (a: string[], unit: string) => (a.length > 8 ? `${a.slice(0, 8).join(", ")} 외 ${a.length - 8}${unit}` : a.join(", ")), kid = (n: number) => nameOf(by.get(n), n);
  if (e.k === "p") return few(e.ids.map((n) => kid(Number(n))), "명"); const g = few(e.n ?? [], "모둠");
  return tab === "p" ? `${g} (${few((e.m ?? []).map(kid), "명")})` : e.m?.length ? `${g} (모둠원 ${e.m.length}명도)` : g;
}
const PAGE = 150;
export interface LogView { who: string; span: Span; pages: number; sure: string }

export function logHtml(log: Entry[], tab: Tab, v: LogView, names: Array<{ id: string; name: string }>): string {
  const from = startOf(v.span), by = new Map(roster().map((k) => [k.n, k])), rows: Array<{ e: Entry; at: number }> = [], net = new Map<string, number>(), sums = new Map<string, { i: string; r: string; k: number; v: number }>(); let up = 0, down = 0, all = 0;
  log.forEach((e, at) => {
    if (e.t < from) return; if (e.k === "x") { if (e.ids.includes(tab)) rows.push({ e, at }); return; } const every = hits(e, tab, ""); if (!every) return; all += e.v * every;
    for (const id of tab === "g" ? e.n ?? [] : e.k === "p" ? e.ids : (e.m ?? []).map(String)) net.set(id, (net.get(id) ?? 0) + e.v);
    const k = hits(e, tab, v.who); if (!k) return; rows.push({ e, at }); if (e.v > 0) up += e.v * k; else down += e.v * k;
    const key = `${e.v > 0}/${why(e)}`, s = sums.get(key) ?? { i: e.i, r: why(e), k: 0, v: 0 }; s.k += k; s.v += e.v * k; s.i = e.i; sums.set(key, s);
  });
  rows.reverse(); const some = rows.some((x) => x.e.k !== "x"), list = [...names]; if (tab === "g") for (const n of net.keys()) if (!list.some((x) => x.id === n)) list.push({ id: n, name: n });
  const item = (id: string, name: string, k: number) => `<button type="button" data-who="${esc(id)}" aria-pressed="${v.who === id}"><b>${esc(name)}</b><span class="${k > 0 ? "is-plus" : k < 0 ? "is-minus" : ""}">${signed(k)}</span></button>`;
  let day = ""; const line = ({ e, at }: { e: Entry; at: number }) => {
    const d = new Date(e.t), t = d.toLocaleDateString("ko-KR", { year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric", month: "long", day: "numeric", weekday: "long" }), head = t === day ? "" : `<h4>${t}</h4>`; day = t;
    const time = `<time>${d.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" })}</time>`; if (e.k === "x") return `${head}<div class="slog-row is-reset">${time}<p>${tab === "g" ? "모둠" : "개인"} 점수를 0점부터 다시 시작했어요</p></div>`;
    return `${head}<div class="slog-row">${time}<i class="score-ico ${e.v > 0 ? "is-plus" : "is-minus"}" data-lucide="${e.i || "star"}"></i><p><b>${esc(why(e))}</b>${v.who ? (e.k === "g" && tab === "p" ? `<small>${esc((e.n ?? []).join(", "))}</small>` : "") : `<small>${esc(whom(e, tab, by))}</small>`}</p><span class="score-pt ${e.v > 0 ? "is-plus" : "is-minus"}">${signed(e.v)}</span><button type="button" class="slog-del${v.sure === `e${at}` ? " is-sure" : ""}" data-dellog="${at}" aria-label="${esc(why(e))} 기록 지우기">${v.sure === `e${at}` ? "점수도 되돌리고 지우기" : `<i data-lucide="trash-2"></i>`}</button></div>`;
  };
  const shown = rows.slice(0, v.pages * PAGE).map(line).join("");
  return `<nav class="slog-who" aria-label="${tab === "g" ? "모둠" : "학생"} 고르기">${item("", tab === "g" ? "모든 모둠" : "모든 학생", all)}${list.map((x) => item(x.id, x.name, net.get(x.id) ?? 0)).join("")}</nav>
    <div class="slog-main">${some ? `<div class="slog-sum"><p><span class="is-plus">${signed(up)}</span><span class="is-minus">${down ? signed(down) : "−0"}</span></p><ul>${[...sums.values()].sort((a, b) => Math.sign(b.v) - Math.sign(a.v) || Math.abs(b.v) - Math.abs(a.v)).map((s) => `<li><i class="score-ico ${s.v > 0 ? "is-plus" : "is-minus"}" data-lucide="${s.i || "star"}"></i><b>${esc(s.r)}</b><span>${s.k}번</span></li>`).join("")}</ul></div>` : ""}
      ${shown || `<p class="slog-none">${v.span === "all" ? "아직 기록이 없어요. 점수를 주면 여기에 쌓여요" : "이 기간에는 기록이 없어요"}</p>`}${rows.length > v.pages * PAGE ? `<button type="button" class="sb-w-btn slog-more" data-act="more">이전 기록 더 보기</button>` : ""}</div>`;
}

/** 엑셀에 그대로 붙여 넣을 수 있는 표 (한 사람에 한 줄) */
export function logTable(log: Entry[], tab: Tab, v: LogView): string {
  const from = startOf(v.span), by = new Map(roster().map((k) => [k.n, k])), p2 = (n: number) => String(n).padStart(2, "0"), out = [(tab === "g" ? ["날짜", "시간", "모둠", "사유", "점수"] : ["날짜", "시간", "번호", "이름", "사유", "점수"]).join("\t")];
  // 칸을 나누는 글자는 지우고, = + - @ 로 시작하는 글은 엑셀이 수식으로 읽지 않게
  const cell = (t: string) => t.replace(/[\t\r\n]+/g, " ").replace(/^(?=[=+\-@])/, "'");
  for (const e of log) {
    if (e.t < from || !hits(e, tab, v.who)) continue; const d = new Date(e.t), when = [`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`, `${p2(d.getHours())}:${p2(d.getMinutes())}`];
    if (tab === "g") for (const n of (e.n ?? []).filter((x) => !v.who || x === v.who)) out.push([...when, cell(n), cell(e.r), e.v].join("\t"));
    else for (const n of (e.k === "p" ? e.ids.map(Number) : e.m ?? []).filter((x) => !v.who || String(x) === v.who)) out.push([...when, n, cell(by.get(n)?.name ?? ""), cell(e.r), e.v].join("\t"));
  }
  return out.join("\n");
}
