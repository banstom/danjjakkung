// node tests/web-workout.js <shots-dir>
// 운동 계획(docs/gauge/workout.md) 화면 시험: 두 사람 · 요일이 바뀜 · 옮기기 · 공개. 계획 내용은 지어낸 것.
// 가짜 Firebase · 로그인은 tests/web.js 의 앞부분을 그대로 빌려 쓴다 (포트만 다르게).
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'web.js'), 'utf8');
const cut = src.indexOf('\n(async () => {');
if (cut < 0) throw new Error('tests/web.js 의 시험 본문 시작을 찾지 못했어요');
const harness = src.slice(0, cut).replace('const PORT = 8766;', 'const PORT = 8769;');

async function main() {
  await new Promise((r) => setTimeout(r, 700));
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  fs.mkdirSync(OUT, { recursive: true });
  const errs = [];
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  const theme = (p, id) => p.evaluate((v) => { localStorage.setItem('danjjakkung.theme', v); RT.themes.apply(v); }, id);
  const fits = async (p, name) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(w[0] <= w[1], name + ' 가로 넘침 ' + w); };
  const tap = async (p, sel) => { await p.click(sel); await p.waitForTimeout(60); };
  const week = (p) => p.$$eval('.pl-week b', (l) => l.map((b) => b.textContent.replace('유산소', '유')).join(''));
  const day = async (p, iso) => { await p.clock.setFixedTime(new Date(iso + 'T21:00:00+09:00')); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(150); };
  const plan = async (p) => { await tap(p, '[data-act="tab"][data-tab="routine"]'); await tap(p, '[data-act="tab"][data-tab="all"]'); await tap(p, '[data-act="gg-open"]'); await tap(p, '[data-act="gg-p-open"]'); };
  const checkAll = async (p) => { for (const v of await p.$$eval('[data-act="gg-p-check"][aria-pressed="false"]', (l) => l.map((b) => b.dataset.v))) await tap(p, `[data-act="gg-p-check"][data-v="${v}"]`); };

  const jm = await open(browser, '준민'); await signUp(jm, 'junmin@example.com', 'pass1234', '준민'); await addRoutine(jm, '테니스 연습', '🎾', '2026-10-20');
  const dj = await open(browser, '다진'); await signUp(dj, 'dajin@example.com', 'pass5678', '다진'); await addRoutine(dj, '스쿼트 100개', '🦵', '2026-10-18');
  for (const p of [jm, dj]) p.on('pageerror', (e) => errs.push(e.message));
  const D = accounts.get('dajin@example.com').uid;

  // 준민이 다진 계획을 글로 넣는다
  await toAll(jm); await tap(jm, '[data-act="gg-open"]'); await tap(jm, '[data-act="gg-who"][data-v="partner"]'); await tap(jm, '[data-act="gg-p-open"]');
  await jm.fill('#gg-p-text', '[A]\n가나다 운동 | 3 × 10~12 | 천천히 내려요\n라마 | 2 × 12\n[B]\n바사 | 3 × 10 | 등을 펴요\n아자\n[C]\n차카 | 3 × 15\n[웨이트 뒤]\n계단 | 5~10분\n[매일 코어]\n버티기 | 1분 × 2\n다리 들기 | 15회\n[유산소]\n공놀이\n달리기\n[식사: 두 끼 먹는 날]\n아점 | 밥과 채소\n[주의: 살피기]\n아프면 | 그날은 쉬어요');
  await shot(jm, 'wk-text'); await tap(jm, '[data-act="gg-p-text-save"]'); await jm.waitForTimeout(200);
  assert.ok(docs.get('workout/' + D), '다진 계획 문서'); assert.match(await jm.textContent('.gg'), /다진 님 운동 계획/); assert.strictEqual(await jm.$('[data-act="gg-p-check"]'), null);
  await shot(jm, 'wk-partner'); await fits(jm, '준민 계획');

  // 화요일(10/27)에 처음 연 다진: 월요일 A 를 못 한 것으로 묻는다 → 어제 했어요
  await tap(dj, '[data-act="tab"][data-tab="routine"]'); assert.match(await dj.textContent('.pl-band'), /어제 A를 못 했어요/);
  await shot(dj, 'wk-band'); await tap(dj, '.pl-band'); await dj.waitForSelector('.pl-week'); await shot(dj, 'wk-miss');
  await tap(dj, '[data-act="gg-p-did"]'); assert.strictEqual(await week(dj), 'A·B·C유유');
  assert.strictEqual(docs.get('workoutShare/' + D), undefined, '어제 것은 오늘 완료가 아님');

  // 수요일: 첫 화면 한 줄 → 쉬기 → 금 B · 일 C → 되돌리기 → 다시 쉬기
  await day(dj, '2026-10-28'); await day(jm, '2026-10-28'); await tap(dj, '[data-act="tab"][data-tab="routine"]');
  assert.match(await dj.textContent('.pl-band'), /오늘은 웨이트 B/); await tap(dj, '.pl-band'); await tap(dj, '[data-act="gg-p-ask"]'); await shot(dj, 'wk-ask');
  assert.strictEqual(await dj.$$eval('.pl-ask .gg-day', (l) => l.length), 3); await tap(dj, '[data-act="gg-p-move"][data-v="push"]'); assert.strictEqual(await week(dj), 'A···B유C');
  await shot(dj, 'wk-moved'); await tap(dj, '[data-act="gg-p-undo"]'); assert.strictEqual(await week(dj), 'A·B·C유유');
  await tap(dj, '[data-act="gg-p-ask"]'); await tap(dj, '[data-act="gg-p-move"][data-v="push"]');
  await tap(dj, '[data-act="tab"][data-tab="routine"]'); assert.strictEqual(await dj.$('.pl-band'), null, '쉬는 날 첫 화면은 조용히');

  // 금요일: B 를 다 하면 준민에게 「오늘 운동 완료」만
  await day(dj, '2026-10-30'); await day(jm, '2026-10-30'); await plan(dj); await checkAll(dj); await jm.waitForTimeout(150);
  assert.strictEqual(docs.get('workoutShare/' + D).date, '2026-10-30'); await shot(dj, 'wk-done');
  await tap(jm, '[data-act="tab"][data-tab="routine"]'); await tap(jm, '[data-act="tab"][data-tab="all"]'); assert.match(await jm.textContent('[data-act="gg-open"]'), /다진 님 오늘 운동 완료/);
  await tap(jm, '[data-act="gg-open"]'); await tap(jm, '[data-act="gg-who"][data-v="partner"]'); await shot(jm, 'wk-partner-card');
  assert.doesNotMatch(await jm.textContent('.gg'), /웨이트 [ABC]|못 했|옮/);

  // 토요일: 유산소 하나 → 일요일도 끝, 일요일에는 C 가 남음 → 당겨 하기
  await day(dj, '2026-10-31'); await plan(dj); await tap(dj, '[data-act="gg-p-cardio"]'); await shot(dj, 'wk-sat');
  await tap(dj, '[data-act="gg-p-day"][data-v="6"]'); assert.ok(await dj.$eval('[data-act="gg-p-cardio"]', (b) => b.disabled)); await shot(dj, 'wk-sun');
  await tap(dj, '[data-act="gg-p-pull"]'); assert.strictEqual(await week(dj), 'A···BC유'); await checkAll(dj);
  assert.deepStrictEqual(await dj.$$eval('.pl-week button', (l) => l.map((b) => /완료/.test(b.getAttribute('aria-label')))), [true, false, false, false, true, true, true]);

  // 다음 주 월요일은 새로 A 부터 · 준민이 고치면 다진 화면에 바로
  await day(dj, '2026-11-02'); await day(jm, '2026-11-02'); await plan(dj); assert.strictEqual(await week(dj), 'A·B·C유유'); assert.strictEqual(await dj.$('[aria-pressed="true"][data-act="gg-p-check"]'), null);
  await plan(jm).catch(() => {}); if (!(await jm.$('[data-act="gg-p-edit"]'))) { await tap(jm, '[data-act="gg-who"][data-v="partner"]'); await tap(jm, '[data-act="gg-p-open"]'); }
  await tap(jm, '[data-act="gg-p-edit"]'); await shot(jm, 'wk-edit'); await tap(jm, '[data-act="gg-p-item"]'); await jm.fill('#gg-p-n', '바꾼 이름'); await shot(jm, 'wk-item'); await tap(jm, '[data-act="gg-p-save"]');
  await dj.waitForTimeout(200); assert.match(await dj.textContent('.gg'), /바꾼 이름/);

  // 좁은 화면 · 테마마다 안 넘친다
  for (const w of [320, 390]) { await dj.setViewportSize({ width: w, height: 800 }); for (const th of ['soft-pastel', 'cosmic-dream', 'winter-snack']) { await theme(dj, th);
    for (const t of ['work', 'food', 'care']) { await tap(dj, `[data-act="gg-p-tab"][data-v="${t}"]`); await fits(dj, w + th + t); if (w === 320 || t === 'work') await shot(dj, `wk-${th}-${w}-${t}`); }
    await tap(dj, '[data-act="gg-p-tab"][data-v="work"]'); await tap(dj, '[data-act="gg-p-ask"]'); await fits(dj, w + th + 'ask'); await tap(dj, '[data-act="gg-p-ask"]'); } }
  await tap(dj, '[data-act="gg-back"]'); await shot(dj, 'wk-home');
  assert.deepStrictEqual(errs, []);
  console.log('운동 계획 화면 시험 통과');
  await browser.close(); server.kill();
}
eval(harness + '\n;(' + main.toString() + ')().catch((e) => { console.error(e); process.exit(1); });');
