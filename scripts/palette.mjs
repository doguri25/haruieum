// 테마마다의 도구 색 15가지와 과목 색을 계산해 src/palette.css 를 만듦 (3.13.0).  node scripts/palette.mjs   (Node 22.18 이상)
// 예전에는 색만 다른 테마 13개가 도구 색·과목 색을 똑같이 썼음. 이제 테마의 밝기·선명함·기운(색상)에 맞춰 뽑고, 글씨·아이콘 대비 4.5:1 을 여기서 보장함.
import { writeFileSync } from "node:fs";
import { contrast, hex, reach } from "../src/oklch.ts";

// 도구 색 이름 → [색상, 선명함 배수]
const TONES = { plum: [350, .75], orange: [42, 1], teal: [185, .8], amber: [62, .95], red: [27, 1.1], violet: [293, 1.1], pink: [3, 1.1], green: [150, .95], gold: [88, .85], slate: [257, .3], sky: [238, .9], rose: [15, 1.05], aubergine: [322, .6], ink: [320, .35], graphite: [286, .12] };
// l·c: 타일의 밝기·선명함, ink: 아이콘("w" 흰색 또는 [밝기, 선명함]), to·pull: 테마의 기운 쪽으로 색상을 얼마나 당길지
const THEMES = {
  aurora:   { l: .53, c: .155, ink: "w", to: 25, pull: .16 },   // 노을에 물든 색
  light:    { l: .57, c: .165, ink: "w", to: 265, pull: .06 },  // 맑고 또렷한 색
  dark:     { l: .41, c: .105, ink: [.92, .075], to: 270, pull: .05 },   // 불 꺼진 교실: 어두운 칸에 빛나는 아이콘
  chalk:    { l: .88, c: .075, ink: [.33, .06], to: 110, pull: .08 }, // 색분필
  pastel:   { l: .85, c: .1, ink: [.38, .12], to: 350, pull: .14 },   // 사탕
  paper:    { l: .5, c: .1, ink: "w", to: 60, pull: .1 },   // 도장 잉크
  ocean:    { l: .82, c: .1, ink: [.29, .07], to: 215, pull: .16 },   // 얕은 바다의 밝은 색과 산호
  lavender: { l: .55, c: .14, ink: "w", to: 295, pull: .36 },
  graphite: { l: .31, c: .014, flat: 270, ink: [.85, .12], to: 180, pull: .05 }, // 회색 칸에 색 아이콘
  sunset:   { l: .6, c: .16, ink: "w", to: 32, pull: .36 },
  grape:    { l: .5, c: .115, ink: "w", to: 128, pull: .16 },
  cherry:   { l: .45, c: .12, ink: [.95, .035], to: 8, pull: .24 },
};
// 과목: 이웃한 과목끼리 색상이 25도 넘게 떨어지게 (예전에는 국어·미술, 과학·도덕이 거의 같은 색이었음)
const SUBJECTS = { ko: 25, so: 55, pe: 92, art: 128, sci: 158, eth: 190, prac: 222, math: 257, club: 284, en: 308, mus: 350, good: 72, wise: 235, joy: 330 };

const mix = (h, to, p) => (h + ((((to - h) % 360) + 540) % 360 - 180) * p + 360) % 360;
const out = ["/* scripts/palette.mjs 가 만든 파일 — 손으로 고치지 말 것 */", "/* 테마마다의 도구 색 */"], worst = [];
for (const [id, t] of Object.entries(THEMES)) {
  const rules = [];
  for (const [name, [h0, k]] of Object.entries(TONES)) {
    const h = mix(h0, t.to, t.pull), neutral = k < .2;
    let bg = hex([t.l, t.flat !== undefined ? t.c : t.c * k, t.flat ?? h]), ink = t.ink === "w" ? "#ffffff" : hex([t.ink[0], t.ink[1] * (neutral ? .2 : Math.max(k, .5)), h]);
    if (contrast(bg, ink) < 4.6) { if (t.ink === "w") bg = reach([t.l, t.c * k, h], ink, 4.6, -1); else ink = reach([t.ink[0], t.ink[1] * k, h], bg, 4.6, t.ink[0] > .6 ? 1 : -1); }
    worst.push([contrast(bg, ink), id, name]);
    rules.push(`[data-skin="${id}"] .sb-tone-${name} { background: ${bg};${t.ink === "w" ? "" : ` color: ${ink};`} }`);
  }
  out.push(rules.join(" "));
}
out.push("/* 과목 색: 밝은 테마는 옅은 바탕에 짙은 글씨, 어두운 테마는 짙은 바탕에 밝은 글씨 (지금 교시 칸은 .bg-white 가 이김) */");
for (const [k, h] of Object.entries(SUBJECTS)) {
  const y = h > 60 && h < 135 ? .012 : 0; // 노랑·연두는 같은 밝기에서 탁해 보여 조금 밝게
  const bg = hex([.93 + y, .05 + y, h]), fg = reach([.44, .125, h], bg, 7, -1), ln = hex([.84 + y, .085, h]);
  const dbg = hex([.34, .065, h]), dfg = reach([.88, .085, h], dbg, 7, 1), dln = hex([.47, .085, h]);
  worst.push([contrast(bg, fg), "과목 밝게", k], [contrast(dbg, dfg), "과목 어둡게", k]);
  out.push(`.sj-${k}:not(.bg-white) { background-color: ${bg}; color: ${fg}; border-color: ${ln}; } :where([data-tone="dark"]) .sj-${k}:not(.bg-white) { background-color: ${dbg}; color: ${dfg}; border-color: ${dln}; }`);
}
// 배경 그림: 앱 안에 그려 넣은 SVG. 판 사이 틈과 아래쪽(도구 막대 둘레)에 보임. 아래에 맞추고 화면을 채움
const hill = (y, d, f) => `<path d='M0 ${y}C240 ${y - d} 520 ${y + d} 820 ${y - d * .2}S1240 ${y - d * 1.2} 1440 ${y - d * .2}V900H0Z' fill='${f}'/>`;
const sky = (a, b) => `<defs><linearGradient id='g' x2='0' y2='1'><stop stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='1440' height='900' fill='url(#g)'/>`;
const dots = (list, f, o = 1) => `<g fill='${f}' opacity='${o}'>${list.map(([x, y, r]) => `<circle cx='${x}' cy='${y}' r='${r}'/>`).join("")}</g>`;
const WALLS = {
  light: sky("#f7fafe", "#e3ecfa") + dots([[72, 852, 30], [116, 838, 40], [162, 854, 28], [1282, 846, 28], [1326, 830, 40], [1374, 848, 30]], "#fff", .9) + hill(842, 26, "#d3e0f5") + hill(878, 16, "#b9ccec"),
  dark: sky("#0f1730", "#1a2146") + dots([[24, 130, 1.6], [250, 104, 1.2], [610, 92, 1.4], [1175, 118, 1.7], [1428, 260, 1.3], [12, 520, 1.4], [288, 640, 1.2], [70, 792, 1.8], [168, 812, 1.2], [262, 786, 1.5], [1204, 790, 1.3], [1296, 812, 1.8], [1392, 784, 1.3]], "#c7d2fe", .8) + `<circle cx='1330' cy='838' r='150' fill='#6366f1' opacity='.16'/>` + hill(850, 28, "#0c1329") + hill(884, 14, "#070b1a"),
  chalk: "<rect width='1440' height='900' fill='#173a2e'/><g fill='#fff' opacity='.035'><ellipse cx='150' cy='800' rx='210' ry='44'/><ellipse cx='1250' cy='780' rx='240' ry='52'/><ellipse cx='700' cy='110' rx='420' ry='30'/></g><rect y='872' width='1440' height='28' fill='#6f4a2d'/><rect y='872' width='1440' height='5' fill='#a87a4e'/>" + [[52, 58, "#fdfdf6"], [122, 44, "#ffe08a"], [178, 50, "#ffb3b8"], [1206, 46, "#a9dcff"], [1264, 54, "#fdfdf6"]].map(([x, w, f]) => `<rect x='${x}' y='862' width='${w}' height='11' rx='4' fill='${f}'/>`).join("") + "<rect x='1334' y='848' width='70' height='14' rx='3' fill='#c9a06f'/><rect x='1334' y='861' width='70' height='12' rx='2' fill='#39434a'/>",
  pastel: sky("#fff4fa", "#f1e9ff") + dots([[40, 866, 44], [104, 850, 56], [176, 862, 46], [236, 880, 38], [1210, 880, 38], [1274, 862, 50], [1346, 848, 58], [1420, 866, 46]], "#fff") + dots([[70, 884, 50], [150, 880, 56], [222, 896, 44], [1236, 894, 46], [1312, 880, 58], [1398, 884, 56]], "#ffd6ea") + hill(896, 8, "#ffc3e0"),
  paper: "<rect width='1440' height='900' fill='#ede6d6'/><g stroke='#cfc2a2' stroke-opacity='.55'>" + Array.from({ length: 27 }, (_, i) => `<path d='M0 ${36 + i * 32}H1440'/>`).join("") + "</g><g fill='none' stroke='#b39c6c' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'><path d='M-10 868C80 812 150 806 214 850S300 884 330 880'/><path d='M96 832v-34m0 0l-17 24m17-24l17 24m-17-40l-13 18m13-18l13 18'/><path d='M1130 884C1210 838 1270 816 1330 842S1410 878 1450 860'/><path d='M1246 812a20 20 0 1 0 .1 0m0-14v-7m24 19l6-5m-54 5l-6-5'/></g>",
  ocean: sky("#0a2140", "#0d3a66") + "<g fill='#7dd3fc' opacity='.05'><path d='M250 0h120L160 900H-60z'/><path d='M1120 0h90L1420 900h-190z'/></g>" + dots([[60, 770, 5], [84, 742, 3], [226, 790, 4], [1236, 760, 4], [1382, 786, 6], [1404, 748, 3]], "#bae6fd", .4) + hill(836, 22, "#115582") + hill(862, 18, "#1877a3") + hill(888, 12, "#38a3c4"),
  lavender: sky("#f6f2ff", "#e4d9fb") + hill(818, 30, "#d3c3f6") + hill(850, 24, "#ae94ea") + hill(884, 14, "#7f5fd0"),
  graphite: sky("#191b1f", "#121316") + "<g fill='none' stroke='#fff' stroke-opacity='.055' stroke-width='1.5'>" + [0, 1, 2, 3, 4, 5].map((i) => `<path d='M-20 ${800 + i * 20}C160 ${760 + i * 24} 260 ${860 + i * 10} 420 ${830 + i * 18}S900 ${880 + i * 8} 1080 ${830 + i * 14}S1330 ${770 + i * 24} 1460 ${800 + i * 20}'/>`).join("") + "</g>",
  sunset: sky("#fff3ea", "#ffd2bb") + "<circle cx='1316' cy='846' r='78' fill='#ff9d66' opacity='.5'/><circle cx='1316' cy='846' r='54' fill='#ffe2b8'/>" + "<rect y='846' width='1440' height='54' fill='#f0876a'/><rect y='858' width='1440' height='42' fill='#d9605f'/><rect y='880' width='1440' height='20' fill='#a63f63'/><g fill='#ffe2b8' opacity='.75'><rect x='1266' y='851' width='100' height='4' rx='2'/><rect x='1282' y='868' width='68' height='4' rx='2'/><rect x='1294' y='887' width='44' height='4' rx='2'/></g>",
  grape: sky("#f4fae3", "#dbeeb6") + hill(822, 34, "#c5e18f") + hill(854, 26, "#96c454") + hill(886, 14, "#5f932a"),
  cherry: sky("#2b1b17", "#1d110f") + "<circle cx='120' cy='860' r='230' fill='#c21d53' opacity='.13'/>" + hill(840, 26, "#41201e") + hill(866, 18, "#5c1c31") + hill(890, 10, "#8a2145") + "<g fill='#ff9dbb' opacity='.6'>" + [[64, 786, 20], [150, 806, -30], [250, 780, 40], [1210, 792, -20], [1306, 776, 35], [1398, 804, -45], [14, 420, 25], [1429, 380, -30]].map(([x, y, a]) => `<ellipse cx='${x}' cy='${y}' rx='6' ry='3.6' transform='rotate(${a} ${x} ${y})'/>`).join("") + "</g>",
};
out.push("/* 배경 그림 */");
for (const [id, art] of Object.entries(WALLS)) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900' preserveAspectRatio='xMidYMax slice'>${art}</svg>`;
  out.push(`[data-skin="${id}"] { --sk-page-size: cover; --sk-page-image: url("data:image/svg+xml,${svg.replace(/%/g, "%25").replace(/#/g, "%23").replace(/</g, "%3C").replace(/>/g, "%3E")}"); }`);
}
out.push(`:is(${Object.keys(WALLS).map((k) => `[data-skin="${k}"]`).join(", ")}) body { background-position: center bottom; background-repeat: no-repeat; }`);
writeFileSync(new URL("../src/palette.css", import.meta.url), out.join("\n") + "\n");
worst.sort((a, b) => a[0] - b[0]); console.log("가장 낮은 대비:", worst.slice(0, 4).map(([c, a, b]) => `${a}/${b} ${c.toFixed(2)}`).join(", "));
