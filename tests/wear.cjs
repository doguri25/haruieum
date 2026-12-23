// 꾸민 캐릭터가 학생 기기까지 가는지 검사 (3.22.0). 개발 서버와 Firebase 에뮬레이터를 켠 뒤:  node tests/wear.cjs
const { chromium, devices } = require('playwright'); const U = process.env.SB_URL || 'http://localhost:1420/', SHOT = process.env.SHOT;
let fails = 0; const ok = (n, c, x) => { if (!c) fails++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  ' + JSON.stringify(x)}`); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const mk = async (o, seed) => { const x = await b.newContext({ locale: 'ko-KR', ...o }); await x.addInitScript((s) => { localStorage.setItem('sb.emu', '1'); if (s && !localStorage.__s) { localStorage.__s = 1; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); } }, seed); const p = await x.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', (e) => errs.push(String(e))); return p; };
  const B = await mk({ viewport: { width: 1280, height: 720 } }, { smartBoardStudentNames: ['가학생', '나학생', '다학생', '라학생'], 'sb.scores': { p: { 1: 35, 2: 0, 3: 12 }, tab: 'p' }, 'sb.race': { mode: 'phone', c: { 2: 'fox' } } });
  const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f().catch(() => false)) return true; await B.waitForTimeout(80); } return false; };
  const grow = (n) => B.evaluate((n) => window.grow.peek(n), n), chars = () => B.evaluate(() => JSON.parse(localStorage['sb.race']).c), shot = (p, n) => (SHOT ? p.screenshot({ path: `${SHOT}/${n}.png` }) : 0);
  await B.goto(U); await B.waitForTimeout(1200); await B.evaluate(() => window.race.open()); await B.click('#race [data-do="go"]'); await B.waitForSelector('#race .rc-qr'); await B.waitForTimeout(300);
  const code = await B.evaluate(() => window.race.peek().code), node = async (k = '') => (await fetch(`http://127.0.0.1:9000/rooms/${code}${k}.json?ns=demo-race-default-rtdb`, { headers: { authorization: 'Bearer owner' } })).json();
  const s0 = await node('/s'); ok('대기실 신호: 꾸미개나 정한 캐릭터가 있는 번호만, 규칙의 1~1.2 안', /* 번호가 이어지면 배열로 옴 */ Object.keys(s0.b ?? {}).filter((k) => s0.b[k]).join() === '1,2,3' && Object.values(s0.b).filter(Boolean).every((v) => v >= 1 && v < 1.0002), s0);
  const [P, Q] = await Promise.all([mk({ ...devices['Pixel 7'] }), mk({ viewport: { width: 740, height: 360 }, hasTouch: true })]);
  await Promise.all([P, Q].map((p) => p.goto(U + 'student/#' + code))); await Promise.all([P.click('[data-n="1"]'), Q.click('[data-n="2"]')]); await Promise.all([P, Q].map((p) => p.waitForSelector('.chars')));
  const wears = (p) => p.locator('.wears button').evaluateAll((a) => a.map((x) => x.getAttribute('aria-label')));
  ok('학생 화면: 얻은 자리마다 바꾸기 단추, 얻은 것이 없으면 없음', (await wears(P)).join() === '모자 바꾸기. 지금은 야구 모자,목 바꾸기. 지금은 목도리,등 바꾸기. 지금은 망토' && !(await wears(Q)).length, [await wears(P), await wears(Q)]);
  ok('칠판에 정해 둔 캐릭터로 들어옴 (여우)', (await Q.locator('.chars [aria-pressed="true"]').getAttribute('data-c')) === 'fox');
  const card = (n) => B.locator(`.rc-in [data-kick="${n}"] img`).getAttribute('src'), mine = (p) => p.locator('.chars [aria-pressed="true"] img').getAttribute('src');
  ok('칠판의 카드와 학생 화면이 같은 모습', await until(async () => (await card(1)) === (await mine(P)) && (await card(2)) === (await mine(Q)))); await shot(P, 'w-phone'); await shot(Q, 'w-phone-land');
  // 휴대폰에서 바꿔 입기
  const before = await mine(P); await P.click('[data-w="0"]'); ok('휴대폰에서 모자를 벗으면 칠판에 남고, 휴대폰도 바뀜', await until(async () => (await grow(1)).worn.join() === '목도리,망토' && (await mine(P)) !== before && (await mine(P)) === (await card(1))), await grow(1));
  ok('벗은 자리는 빈 단추로', (await wears(P))[0] === '모자 바꾸기. 지금은 없음'); await P.click('[data-w="0"]'); ok('한 번 더 누르면 다시 씀', await until(async () => (await grow(1)).worn[0] === '야구 모자')); await until(async () => (await mine(P)) === before);
  for (let i = 0; i < 6; i++) { await P.locator('[data-w="2"]').click().catch(() => 0); } await B.waitForTimeout(1500); ok('잇달아 눌러도 칠판과 휴대폰이 어긋나지 않음', (await mine(P)) === (await card(1)));
  if (!(await grow(1)).worn.includes('망토')) { await P.click('[data-w="2"]'); await until(async () => (await grow(1)).worn.includes('망토')); }
  await P.click('[data-c="cat"]'); ok('휴대폰에서 고른 캐릭터를 칠판이 기억', await until(async () => (await chars())['1'] === 'cat'), await chars()); ok('다른 학생 것은 그대로', (await chars())['2'] === 'fox' && !(await chars())['3']);
  await P.reload(); await P.waitForSelector('.chars'); ok('새로 고쳐도 같은 모습', await until(async () => (await mine(P)) === (await card(1)) && (await P.locator('.chars [aria-pressed="true"]').getAttribute('data-c')) === 'cat')); const w1 = (await grow(1)).worn.length; await P.click('[data-w="0"]'); ok('새로 고친 뒤에도 바꿔 입기가 됨', await until(async () => (await grow(1)).worn.length === w1 - 1), await grow(1)); await P.waitForTimeout(400); await P.click('[data-w="0"]'); await until(async () => (await grow(1)).worn.length === w1);
  // 기다리는 동안 점수를 받아 새로 얻음
  await B.evaluate(() => document.dispatchEvent(new CustomEvent('sb:score', { detail: [{ sign: 1, e: { t: Date.now(), k: 'p', ids: ['2'], r: '발표', i: 'star', v: 10 } }] }))); ok('대기실에서 새로 얻으면 휴대폰에도 바로', await until(async () => (await wears(Q)).join() === '모자 바꾸기. 지금은 야구 모자'), await wears(Q)); await shot(B, 'w-lobby');
  // 달리기
  await B.click('#race [data-do="netgo"]'); await Promise.all([P, Q].map((p) => p.waitForSelector('.run'))); const s1 = await node('/s'), boost = (await B.evaluate(() => window.race.peek().boost)); ok('달리기 신호: 빠르기는 그대로, 꾸민 모습만 얹음', s1.b['1'] !== boost[0][1] && Math.abs(s1.b['1'] - boost[0][1]) < 2e-4 && s1.b['1'] <= 1.2 && s1.b['2'] <= 1.2, [s1.b, boost]);
  await B.waitForTimeout(4600); await P.evaluate(() => { window.__d = setInterval(() => { const b = document.querySelector('.dash'), r = b?.getBoundingClientRect(); if (r?.width) b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); }, 120); }); await B.waitForTimeout(2500); await shot(P, 'w-run'); await shot(Q, 'w-run-land'); await shot(B, 'w-race');
  const all = JSON.stringify(await node()); ok('방에는 이름도 점수도 없음', !/학생|발표|35|"score"/.test(all.replace(/"(host|seat|p|on|run|at)":(\{[^}]*\}|"[^"]*"|\d+)/g, '').replace(/1\.\d+/g, '')), all.slice(0, 600));
  await B.evaluate(() => window.race.close()); await P.waitForFunction(() => /다 끝났어요/.test(document.body.innerText));
  // 줄다리기
  await B.evaluate(() => window.tug.open()); const phone = B.locator('#tug [data-wall="0"], #tug [data-mode="phone"]'); if (await phone.count()) await phone.first().click(); await B.click('#tug [data-do="go"]'); await B.waitForSelector('#tug .rc-code'); const c2 = (await B.innerText('#tug .rc-code b')).replace(/\s/g, '');
  await Promise.all([P, Q].map((p) => p.goto(U + 'student/#' + c2))); await Promise.all([P.click('[data-n="1"]'), Q.click('[data-n="2"]')]); await Promise.all([P, Q].map((p) => p.waitForSelector('.chars'))); ok('다른 놀이에서도 그 캐릭터로', (await P.locator('.chars [aria-pressed="true"]').getAttribute('data-c')) === 'cat' && (await wears(P)).length === 3); await until(async () => !(await B.locator('#tug [data-do="netgo"]').isDisabled()));
  await B.click('#tug [data-do="netgo"]'); await B.waitForTimeout(400); await shot(B, 'w-teams'); await B.click('#tug [data-do="match"], #tug .rc-go').catch(() => 0); await P.waitForSelector('.tug'); await B.waitForTimeout(4800); await shot(B, 'w-tug'); await shot(P, 'w-tug-phone');
  ok('자바스크립트 오류 없음', !errs.length, errs); await b.close(); console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL  멈춤', e.message); process.exit(1); });
