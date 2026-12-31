// node tests/web-protein.js <shots-dir>
// 단백질 칸 · 인바디 칸(docs/gauge/protein.md) 화면 시험. 계획 내용은 지어낸 것.
// 가짜 Firebase · 로그인은 tests/web.js 의 앞부분을 그대로 빌려 쓴다 (포트만 다르게).
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'web.js'), 'utf8');
const cut = src.indexOf('\n(async () => {');
if (cut < 0) throw new Error('tests/web.js 의 시험 본문 시작을 찾지 못했어요');
const harness = src.slice(0, cut).replace('const PORT = 8766;', 'const PORT = 8771;');

async function main() {
  await new Promise((r) => setTimeout(r, 700));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  fs.mkdirSync(OUT, { recursive: true });
  const errs = [];
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  const theme = (p, id) => p.evaluate((v) => { localStorage.setItem('danjjakkung.theme', v); RT.themes.apply(v); }, id);
  const fits = async (p, name) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(w[0] <= w[1], name + ' 가로 넘침 ' + w); };
  const tap = async (p, sel) => { await p.click(sel); await p.waitForTimeout(60); };
  const day = async (p, iso) => { await p.clock.setFixedTime(new Date(iso + 'T21:00:00+09:00')); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(150); };

  const jm = await open(browser, '준민'); await signUp(jm, 'junmin@example.com', 'pass1234', '준민'); await addRoutine(jm, '테니스 연습', '🎾', '2026-10-20');
  const dj = await open(browser, '다진'); await signUp(dj, 'dajin@example.com', 'pass5678', '다진'); await addRoutine(dj, '스쿼트 100개', '🦵', '2026-10-18');
  for (const p of [jm, dj]) p.on('pageerror', (e) => errs.push(e.message));

  const back = async (p) => { await tap(p, '[data-act="tab"][data-tab="routine"]'); await tap(p, '[data-act="tab"][data-tab="all"]'); await tap(p, '[data-act="gg-open"]'); };
  const J = accounts.get('junmin@example.com').uid;
  // 준민: 여섯 칸 + 덤 (지표를 아직 안 골랐어도 나온다)
  await toAll(jm); await tap(jm, '[data-act="gg-open"]'); assert.strictEqual((await jm.$$('[data-act="gg-r-tap"]')).length, 7);
  assert.ok(await jm.$eval('.is-plus', (b) => b.disabled)); await tap(jm, '[data-act="gg-r-tap"][data-v="2"]'); await tap(jm, '[data-act="gg-r-tap"][data-v="3"]'); await jm.waitForTimeout(400);
  assert.match(await jm.textContent('.pr-n'), /60g/); assert.strictEqual(docs.get('proteinShare/' + J).date, ''); await shot(jm, 'pr-jm');
  await tap(jm, '[data-act="gg-r-more"]'); await shot(jm, 'pr-jm-more'); await fits(jm, '준민 자세히');
  // 다진: 네 칸을 채우기 전에는 준민에게 아무것도, 채우면 한 줄, 덤이면 +1
  await toAll(dj); await tap(dj, '[data-act="gg-open"]'); await tap(dj, '[data-act="gg-r-tap"][data-v="3"]'); await tap(jm, '[data-act="gg-who"][data-v="partner"]'); assert.doesNotMatch(await jm.textContent('.gg'), /단백질/);
  await tap(dj, '[data-act="gg-r-tap"][data-v="4"]'); await dj.waitForTimeout(400); assert.match(await jm.textContent('.gg'), /오늘 단백질 다 채웠어요$|오늘 단백질 다 채웠어요[^+]/); await shot(jm, 'pr-partner');
  await tap(dj, '.is-plus'); await dj.waitForTimeout(400); assert.match(await jm.textContent('.gg'), /다 채웠어요 \+1/); await shot(dj, 'pr-dj');
  await day(dj, '2026-10-28'); await day(jm, '2026-10-28'); assert.match(await dj.textContent('.pr-n'), /^0g/); assert.doesNotMatch(await jm.textContent('.gg'), /단백질/);
  // 지난 기록: 어제(27일) 다섯 칸이 남아 있고, 고치면 그날만 바뀐다 · 지난주도 채운다 · 앞날은 못 누름
  { const D = accounts.get('dajin@example.com').uid, wk = () => docs.get('protein/' + D + '/weeks/2026-10-26').n;
    await tap(dj, '[data-act="gg-r-hist"]'); await dj.waitForTimeout(200); assert.match(await dj.textContent('.pr'), /10월 27일 화요일/); assert.match(await dj.textContent('.pr-n'), /100g/); await shot(dj, 'pr-hist');
    await tap(dj, '[data-act="gg-r-dtap"][data-v="3"]'); await dj.waitForTimeout(200); assert.strictEqual(wk()[1], 3); assert.match(await dj.textContent('.pr-n'), /60g/);
    assert.ok(await dj.$eval('[data-v="2026-10-29"]', (b) => b.disabled)); await tap(dj, '[data-act="gg-r-day"][data-v="2026-10-21"]'); await tap(dj, '[data-act="gg-r-dtap"][data-v="4"]'); await dj.waitForTimeout(200);
    assert.strictEqual(docs.get('protein/' + D + '/weeks/2026-10-19').n[2], 4); assert.strictEqual(docs.get('proteinShare/' + D).date, '2026-10-27');
    for (const th of ['cosmic-dream', 'winter-snack', 'soft-pastel']) for (const w of [320, 390]) { await dj.setViewportSize({ width: w, height: 800 }); await theme(dj, th); await fits(dj, '기록' + w + th); await shot(dj, `pr-hist-${th}-${w}`); }
    await tap(dj, '[data-act="gg-r-back"]'); assert.ok(await dj.$('[data-act="gg-r-hist"]')); }
  // 계획 → 운동 탭 인바디 → 적기 → 공개 고르기 → 계획으로 · 식사 탭
  await tap(jm, '[data-act="gg-p-open"]'); await jm.fill('#gg-p-text', '[A]\n가나다 | 3 × 10\n[B]\n라마 | 3 × 10\n[식사: 두 끼]\n아점 | 밥과 채소'); await tap(jm, '[data-act="gg-p-text-save"]'); await jm.waitForTimeout(200);
  await tap(dj, '[data-act="gg-p-open"]'); await tap(dj, '[data-act="gg-p-inbody"]'); assert.strictEqual(await dj.$('#gg-waist'), null); await dj.fill('#gg-wt', '50'); await dj.fill('#gg-smm', '20.5'); await dj.fill('#gg-fat', '12'); await dj.fill('#gg-pbf', '24'); await shot(dj, 'pr-inbody-form');
  await tap(dj, '[data-act="gg-save"]'); await dj.waitForTimeout(400); assert.match(await dj.textContent('.gg'), /인바디 · 10월 28일/); assert.match(await dj.textContent('.gg'), /20.5 kg/); await shot(dj, 'pr-work');
  assert.strictEqual(await jm.evaluate(() => /20\.5/.test(document.body.textContent)), false);
  await tap(dj, '[data-act="gg-p-tab"][data-v="food"]'); await tap(dj, '[data-act="gg-r-tap"][data-v="2"]'); assert.match(await dj.textContent('.pr-n'), /40g/); await shot(dj, 'pr-food');
  for (const w of [320, 390]) for (const p of [jm, dj]) { await p.setViewportSize({ width: w, height: 800 }); if (w === 320) { await back(p); const mb = await p.$('[aria-expanded="false"][data-act="gg-r-more"]'); if (mb) await mb.click(); } for (const th of ['soft-pastel', 'cosmic-dream', 'winter-snack']) { await theme(p, th); await fits(p, w + th); await shot(p, `pr-${th}-${w}-${p === jm ? 'jm' : 'dj'}`); } }
  // 준민: 슈팅만 고른 뒤 「인바디 적기」
  await jm.setViewportSize({ width: 390, height: 800 }); await theme(jm, 'winter-snack'); await tap(jm, '[data-act="gg-group"][data-v="shot"]'); await tap(jm, '[data-act="gg-setup-save"]'); await shot(jm, 'pr-jm-home');
  await tap(jm, '[data-act="gg-inbody"]'); await jm.fill('#gg-smm', '33.3'); await tap(jm, '[data-act="gg-save"]'); await jm.waitForTimeout(400); assert.match(await jm.textContent('.gg'), /33.3 kg/); await shot(jm, 'pr-jm-inbody');
  // 서로 보기 (v97): 받아들이기 전에는 안 보이고, 다진이 받아들이면 준민에게 모두 · 가리면 바로 빠진다
  await dj.setViewportSize({ width: 390, height: 800 }); await theme(dj, 'winter-snack'); await back(dj); await shot(dj, 'op-notice'); await tap(jm, '[data-act="gg-who"][data-v="partner"]'); assert.doesNotMatch(await jm.textContent('.gg'), /20.5|단백질/);
  await tap(dj, '[data-act="gg-setup"]'); await dj.fill('#gg-goal', '탄탄한 몸과 눈바디'); await tap(dj, '[data-act="gg-setup-save"]'); await tap(dj, '[data-act="gg-open-all"]'); await dj.waitForTimeout(1100);
  { const t = await jm.textContent('.gg'); assert.match(t, /탄탄한 몸과 눈바디/); assert.match(t, /20.5 kg/); assert.match(t, /40g/); assert.strictEqual(docs.get('boardShare/' + accounts.get('dajin@example.com').uid).p.n, 2); }
  await shot(jm, 'op-partner'); await shot(dj, 'op-mine'); await tap(jm, '[data-act="gg-p-open"]'); await shot(jm, 'op-partner-plan'); await fits(jm, '짝꿍 계획'); await tap(jm, '[data-act="gg-back"]');
  await tap(dj, '[data-act="gg-share"]'); await shot(dj, 'op-hide'); await tap(dj, '[data-act="gg-mode"][data-v="smm:no"]'); await tap(dj, '[data-act="gg-mode"][data-v="protein:pct"]'); await tap(dj, '[data-act="gg-share-save"]'); await dj.waitForTimeout(1100);
  { const t = await jm.textContent('.gg'); assert.doesNotMatch(t, /20.5|40g|가렸|가림/); assert.match(t, /50.0 kg/); }
  await tap(jm, '[data-act="gg-who"][data-v="me"]'); await tap(jm, '[data-act="gg-open-all"]'); await jm.waitForTimeout(400); await tap(dj, '[data-act="gg-who"][data-v="partner"]'); assert.match(await dj.textContent('.gg'), /33.3 kg/);
  for (const w of [320, 390]) for (const p of [jm, dj]) { await p.setViewportSize({ width: w, height: 800 }); for (const th of ['soft-pastel', 'winter-snack']) { await theme(p, th); await fits(p, 'op' + w + th); await shot(p, `op-${th}-${w}-${p === jm ? 'jm' : 'dj'}`); } }
  // 저녁 알림을 누르면 단짝 성장판이 바로 열린다
  await dj.goto(URL + '?tab=all&open=gauge'); await dj.waitForSelector('.pr', { timeout: 5000 }); assert.match(await dj.textContent('.gg'), /오늘 단백질/);
  assert.deepStrictEqual(errs, []);
  console.log('단백질 칸 화면 시험 통과');
  await browser.close(); server.kill();
}
eval(harness + '\n;(' + main.toString() + ')().catch((e) => { console.error(e); process.exit(1); });');
