// ============================================================
// 학생별 모아 보기 (3.12.0) — 창 #modal-student. 이미 쌓인 기록을 학생마다 한 장으로 (상담·통지표 준비)
//  - 점수 사유(score-log.ts), 제출물(handin.ts), 출석과 기분(mood.ts), 지금 모둠과 맡은 일. 새로 저장하는 것은 없음
//  - 칠판에 크게 보이는 내용이라, 열 때마다 아무도 고르지 않은 채로 시작
//  - 기간: 이번 주·이번 달·이번 학기(1학기 3~7월, 2학기 8~2월)·전체. 한 학생은 글로, 반 전체는 엑셀에 붙이는 표로 복사
// ============================================================
import { copyText } from "./copy";
import { dutiesOf, iso } from "./duty";
import { everyone } from "./game-room";
import { esc, icons, loadGroups, nameOf, roster } from "./groups";
import { handinOf } from "./handin";
import { MOODS, moodOf, moodSvg } from "./mood";
import { charURL } from "./race-art";
import { hits, loadLog, type Entry, signed, startOf } from "./score-log";

const $ = (id: string) => document.getElementById(id), W = window as any;
type Term = "week" | "month" | "term" | "all"; const TERMS: Array<[Term, string]> = [["week", "이번 주"], ["month", "이번 달"], ["term", "이번 학기"], ["all", "전체"]];
let who = 0, term: Term = "term", note = "";
/** 이 학생의 캐릭터 (3.22.0) */
const pal = (n: number) => { const k = everyone().find((x) => x.n === n)!; return charURL(k.char, k.band); };

/** 기간의 첫날 "YYYY-MM-DD". 전체는 "" */
export function since(t: Term, d = new Date()): string {
  if (t === "all") return ""; if (t !== "term") return iso(new Date(startOf(t, d))); const m = d.getMonth() + 1, y = d.getFullYear(); return m >= 3 && m <= 7 ? `${y}-03-01` : `${m >= 8 ? y : y - 1}-08-01`;
}
const short = (s: string) => { const [, m, d] = s.split("-").map(Number); return m ? `${m}월 ${d}일` : ""; };
interface Why { r: string; i: string; k: number; v: number }
function gather(n: number, from: string, log: Entry[]) {
  const t = from ? new Date(`${from}T00:00:00`).getTime() : 0, whys = new Map<string, Why>(); let up = 0, down = 0;
  for (const e of log) { if (e.t < t || !e.v || !hits(e, "p", String(n))) continue; if (e.v > 0) up += e.v; else down += e.v; const r = e.r || "사유 없이", key = `${e.v > 0}/${r}`, w = whys.get(key) ?? { r, i: e.i, k: 0, v: 0 }; w.k++; w.v += e.v; whys.set(key, w); }
  const list = [...whys.values()].sort((a, b) => b.k - a.k || Math.abs(b.v) - Math.abs(a.v)), days = moodOf(n, from), came = days.filter((x) => x.m !== undefined);
  return { up, down, good: list.filter((x) => x.v > 0), bad: list.filter((x) => x.v < 0), hand: handinOf(n, from), came: came.length, away: days.filter((x) => x.m === undefined).map((x) => x.day), moods: MOODS.map((_, i) => came.filter((x) => x.m === i).length), talk: days.filter((x) => x.talk).map((x) => x.day), team: loadGroups().groups.find((g) => g.m.includes(n))?.name ?? "", duty: dutiesOf(n) };
}
type Card = ReturnType<typeof gather>;

// ---------------------------------------------------------------- 그리기
const whyRow = (w: Why, most: number) => `<li><i class="score-ico ${w.v > 0 ? "is-plus" : "is-minus"}" data-lucide="${w.i || "star"}"></i><b>${esc(w.r)}</b><span class="st-bar ${w.v > 0 ? "is-plus" : "is-minus"}" aria-hidden="true"><i style="width:${(w.k / most) * 100}%"></i></span><em>${w.k}번</em></li>`;
const box = (cls: string, title: string, big: string, body: string) => `<section class="st-box ${cls}"><div class="st-top"><h4>${title}</h4>${big ? `<p class="sb-num">${big}</p>` : ""}</div>${body}</section>`, none = (t: string) => `<p class="st-none">${t}</p>`;
function sheet(c: Card) {
  const most = Math.max(1, ...c.good.map((w) => w.k), ...c.bad.map((w) => w.k)), h = c.hand, all = h.done.length + h.left.length, top = Math.max(1, ...c.moods);
  return `<div class="st-grid">${box("is-score", "점수", c.up || c.down ? `<span class="is-plus">${signed(c.up)}</span>${c.down ? `<span class="is-minus">${signed(c.down)}</span>` : ""}` : "", c.good.length + c.bad.length ? `<ul class="st-whys">${[...c.good, ...c.bad].map((w) => whyRow(w, most)).join("")}</ul>` : none("이 기간에 받은 점수가 없어요"))}
    ${box("is-hand", "제출물", all ? `${h.done.length}<small>/${all}개 냈어요</small>` : "", (h.left.length ? `<h5>안 낸 것</h5><ul class="st-tags">${h.left.map((x) => `<li>${esc(x.name)}<small>${short(x.day)}</small></li>`).join("")}</ul>` : all ? none("모두 냈어요") : none("이 기간에 걷은 것이 없어요")) + (h.wait.length ? `<h5>지금 걷는 중 (아직 안 냄)</h5><ul class="st-tags">${h.wait.map((x) => `<li>${esc(x.name)}</li>`).join("")}</ul>` : ""))}
    ${box("is-mood", "출석과 기분", c.came || c.away.length ? `${c.came}<small>일 출석${c.away.length ? `, ${c.away.length}일 결석` : ""}</small>` : "", c.came ? `<ul class="st-moods">${[1, 2, 3, 4, 5, 6].map((i) => `<li class="${c.moods[i] ? "" : "is-zero"}"><b>${c.moods[i]}</b><span aria-hidden="true"><i style="height:${(c.moods[i] / top) * 100}%"></i></span>${moodSvg(i)}<small>${MOODS[i].name}</small></li>`).join("")}</ul>${c.talk.length ? `<p class="st-line"><b>이야기하고 싶어 한 날</b> ${c.talk.map(short).join(", ")}</p>` : ""}${c.away.length ? `<p class="st-line"><b>결석한 날</b> ${c.away.map(short).join(", ")}</p>` : ""}` : c.away.length ? `<p class="st-line"><b>결석한 날</b> ${c.away.map(short).join(", ")}</p>` : none("'기분 출석' 을 쓰면 여기에 모여요"))}
    ${box("is-now", "지금 맡은 것", "", c.team || c.duty.length ? `<ul class="st-tags">${c.team ? `<li>${esc(c.team)}<small>모둠</small></li>` : ""}${c.duty.map((d) => `<li>${esc(d)}<small>당번·역할</small></li>`).join("")}</ul>` : none("모둠이나 당번을 정하면 여기에 보여요"))}</div>`;
}
function render() {
  const main = $("student-main"); if (!main) return; const kids = roster(), at = kids.findIndex((k) => k.n === who), k = kids[at], from = since(term), log = loadLog(), f = document.activeElement as HTMLElement | null, was = f && $("modal-student")!.contains(f) ? (["kid", "term", "act"] as const).map((x) => (f.dataset[x] ? `[data-${x}="${f.dataset[x]}"]` : "")).find(Boolean) : "", top = main.querySelector(".slog-who")?.scrollTop ?? 0;
  main.innerHTML = `<nav class="slog-who st-who" aria-label="학생 고르기">${kids.map((x) => `<button type="button" data-kid="${x.n}" aria-pressed="${x.n === who}"><span class="sb-num">${x.n}</span><b>${esc(x.name || `${x.n}번`)}</b></button>`).join("")}</nav>
    <div class="st-page">${k ? `<div class="st-head"><button type="button" class="st-pal" data-act="pal" title="캐릭터 키우기" aria-label="${esc(nameOf(k, k.n))}의 캐릭터 키우기"><img src="${pal(k.n)}" alt="" draggable="false"></button><h3><b class="sb-num">${k.n}</b>${esc(k.name || "번")}</h3><button type="button" class="sb-win-btn" data-act="prev" aria-label="앞 학생"${at ? "" : " disabled"}><i data-lucide="chevron-left"></i></button><button type="button" class="sb-win-btn" data-act="next" aria-label="다음 학생"${at < kids.length - 1 ? "" : " disabled"}><i data-lucide="chevron-right"></i></button></div>${sheet(gather(k.n, from, log))}`
      : `<div class="st-empty"><i data-lucide="contact-round"></i><p><b>학생을 고르면 기록이 한 장에 모여요</b>점수와 사유, 낸 것과 안 낸 것, 출석과 기분이 칠판에 크게 보여요.<br>아이들이 보고 있지 않을 때 열어 주세요.</p></div>`}</div>`;
  $("student-foot")!.innerHTML = `<span class="sb-fs-seg" role="group" aria-label="기간">${TERMS.map(([t, l]) => `<button type="button" data-term="${t}" aria-pressed="${term === t}">${l}</button>`).join("")}</span><span class="hi-say" role="status">${esc(note || (from ? `${short(from)}부터` : ""))}</span><button type="button" class="sb-w-btn" data-act="text"${k ? "" : " disabled"}><i data-lucide="clipboard-copy"></i>글로 복사</button><button type="button" class="sb-w-btn" data-act="table"><i data-lucide="sheet"></i>반 전체 엑셀용으로 복사</button>`;
  icons(); main.querySelector(".slog-who")!.scrollTop = top; if (was) (document.querySelector<HTMLElement>(`#modal-student ${was}:not(:disabled)`) ?? main.querySelector<HTMLElement>('[aria-pressed="true"]'))?.focus({ preventScroll: true }); main.querySelector('.st-who [aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
}

// ---------------------------------------------------------------- 복사
function asText(n: number): string {
  const k = roster().find((x) => x.n === n), from = since(term), c = gather(n, from, loadLog()), h = c.hand, all = h.done.length + h.left.length, l = (a: Why[]) => a.map((w) => `${w.r} ${w.k}번`).join(", "), out = [`${n}번${k?.name ? ` ${k.name}` : ""} (${TERMS.find(([t]) => t === term)![1]}${from ? `, ${short(from)}부터` : ""} ${short(iso(new Date()))}까지)`];
  if (c.up || c.down) out.push(`점수: ${signed(c.up)}${c.down ? `, ${signed(c.down)}` : ""}`); if (c.good.length) out.push(`점수를 받은 까닭: ${l(c.good)}`); if (c.bad.length) out.push(`점수를 뺀 까닭: ${l(c.bad)}`);
  if (all) out.push(`제출물: ${all}개 가운데 ${h.done.length}개 냄${h.left.length ? `. 안 낸 것: ${h.left.map((x) => `${x.name}(${short(x.day)})`).join(", ")}` : ""}`);
  if (c.came || c.away.length) out.push(`출석: ${c.came}일${c.away.length ? `, 결석 ${c.away.length}일(${c.away.map(short).join(", ")})` : ""}`); const m = c.moods.flatMap((v, i) => (i && v ? [`${MOODS[i].name} ${v}번`] : [])); if (m.length) out.push(`기분: ${m.join(", ")}`); if (c.team) out.push(`모둠: ${c.team}`); if (c.duty.length) out.push(`맡은 일: ${c.duty.join(", ")}`);
  if (out.length === 1) out.push("이 기간에는 기록이 없어요"); return out.join("\n");
}
/** 학생마다 한 줄. 사유는 나온 것마다 한 칸. 엑셀이 수식으로 읽지 않게 */
function asTable(): string {
  const from = since(term), log = loadLog(), rows = roster().map((k) => ({ k, c: gather(k.n, from, log) })), cell = (t: string) => t.replace(/[\t\r\n]+/g, " ").replace(/^(?=[=+\-@])/, "'"), uniq = (f: (c: Card) => Why[]) => [...new Set(rows.flatMap((x) => f(x.c).map((w) => w.r)))], good = uniq((c) => c.good), bad = uniq((c) => c.bad), of = (a: Why[], r: string) => a.find((w) => w.r === r)?.k ?? 0;
  return [["번호", "이름", "받은 점수", "뺀 점수", ...good.map((r) => cell(r)), ...bad.map((r) => cell(`${r} (뺌)`)), "낸 제출물", "안 낸 제출물", "출석", "결석", ...MOODS.slice(1).map((m) => m.name)], ...rows.map(({ k, c }) => [k.n, cell(k.name), c.up, Math.abs(c.down), ...good.map((r) => of(c.good, r)), ...bad.map((r) => of(c.bad, r)), c.hand.done.length, c.hand.left.length, c.came, c.away.length, ...c.moods.slice(1)])].map((r) => r.join("\t")).join("\n");
}

// ---------------------------------------------------------------- 단추 · 여닫기
function step(by: number) { const kids = roster(), i = kids.findIndex((k) => k.n === who), k = kids[i < 0 ? 0 : i + by]; if (!k) return; who = k.n; note = ""; render(); }
function click(e: Event) {
  const d = (e.target as HTMLElement).closest<HTMLElement>("button")?.dataset; if (!d) return; if (d.kid) who = Number(d.kid); else if (d.term) term = d.term as Term;
  else switch (d.act) {
    case "pal": { const n = who; W.closeModal("modal-student"); W.grow.open(n); return; } case "prev": step(-1); return; case "next": step(1); return;
    case "text": case "table": { const one = d.act === "text"; void copyText(one ? asText(who) : asTable()).then((ok) => { note = !ok ? "복사하지 못했어요" : one ? `${nameOf(roster().find((k) => k.n === who), who)} 기록을 복사했어요` : "복사했어요. 엑셀에 붙여 넣어요"; render(); }); return; } default: return;
  } note = ""; render();
}
export function openStudent(n = 0) { const m = $("modal-student"); if (!m) return; who = n; note = ""; render(); m.classList.remove("closing"); m.classList.add("active"); }
export function initStudent() {
  const m = $("modal-student"); if (!m) return; m.addEventListener("click", click); m.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowLeft" ? -1 : 1); } });
  // 닫으면 내용을 지움: 다음에 열 때 앞에 보던 학생이 칠판에 스치지 않게
  new MutationObserver(() => { if (!m.classList.contains("active") && who) window.setTimeout(() => { if (!m.classList.contains("active")) { who = 0; $("student-main")!.innerHTML = ""; } }, 400); }).observe(m, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("sb:roster", () => { if (m.classList.contains("active")) render(); });
}
declare global { interface Window { studentCard: { open: typeof openStudent; text: typeof asText; table: typeof asTable } } }
window.studentCard = { open: openStudent, text: asText, table: asTable };
