// 단짝 성장판 · 운동 계획 (docs/gauge/workout.md): 자리 · 옮기기 · 체크 · 화면 상태. 계획 내용은 모두 지어낸 것
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const W = require('../js/workout.js');
const G = require('../js/gauge.js');
const VG = require('../js/view-gauge.js');
const V = require('../js/view-workout.js');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const TEXT = '[A]\n가나 | 3 × 10 | 천천히\n다라 | 2 × 12\n[B]\n마바 | 3 × 10\n사아\n[C]\n자차 | 3 × 10\n[웨이트 뒤]\n계단 | 5분\n[매일 코어]\n버티기 | 1분\n[유산소]\n공놀이\n달리기 | 가볍게\n[식사: 두 끼]\n아침 | 과일\n[주의: 살피기]\n아프면 쉬어요';
const PLAN = W.parseText(TEXT).plan;
// 2026-01-05 = 월요일
const day = (i) => '2026-01-' + String(5 + i).padStart(2, '0');
const at = (wk, i, plan) => W.state(plan || PLAN, W.week(wk), day(i));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const line = (m) => W.cells(m).map((c) => c.letter || (c.cardio ? '유' : '·')).join('');
const finish = (wk, i, l, plan) => W.workItems(plan || PLAN, l).reduce((w, x) => W.toggle(at(w, i, plan), l, x.id), W.week(wk));
const ids = (m, rest) => W.options(m, rest).map((o) => o.id);

test('WK1 글 ↔ 계획: 그대로 돌아오고, 고쳐도 같은 이름은 번호를 이어받는다', () => {
  assert.deepEqual(W.parseText(W.toText(PLAN), PLAN).plan, PLAN);
  const p = W.parseText('[기간] 2026-01-05 ~ 2026-03-01\n' + TEXT.replace('다라 | 2 × 12', '새것\n다라 | 4 × 12'), PLAN).plan;
  assert.equal(p.from + p.to, '2026-01-052026-03-01');
  assert.equal(W.items(p, 'A')[2].id, W.items(PLAN, 'A')[1].id); assert.equal(W.items(p, 'A')[2].s, '4 × 12');
  assert.equal(new Set(p.secs.flatMap((s) => s.items.map((x) => x.id))).size, p.secs.reduce((n, s) => n + s.items.length, 0));
  for (const [t, re] of [['', /A/], ['가', /1번째 줄/], ['[Z]\n가', /모르는 묶음/], ['[A]\n가\n[A]\n나', /두 번/], ['[A]\n가|나|다|라', /너무 많아요/], ['[A]\n|3', /이름/], ['[기간] 1월\n[A]\n가', /기간은/], ['[기간] 2026-03-01 ~ 2026-01-01\n[A]\n가', /빨라요/], ['[식사: x]\n가', /\[A\]/], ['[A]\n' + '가\n'.repeat(15), /14개/], ['[A]\n' + '가'.repeat(81), /길어요/]]) {
    const r = W.parseText(t); assert.equal(r.plan, null, t); assert.match(r.error, re);
  }
});
test('WK2 이상한 저장 값에도 멈추지 않는다', () => {
  for (const d of [null, {}, { secs: 1 }, { secs: [null, { k: 'constructor', items: [] }, { k: 'A' }, { k: 'A', items: [null, {}, 3] }] }]) assert.equal(W.clean(d), null);
  const p = W.clean({ from: 'x', to: '2026-02-31', secs: [{ k: 'A', items: [{ n: '가', id: 'xaaa' }, { n: '나', id: 'xaaa' }] }] });
  assert.equal(p.from + p.to, ''); assert.notEqual(W.items(p, 'A')[0].id, W.items(p, 'A')[1].id);
  assert.doesNotThrow(() => W.cells(at({ place: { A: 99, B: 'x', C: 2 }, core: [], done: 'x', fin: ['Z'], cardio: { d: 1 }, undo: 3 }, 3)));
});
test('WK3 기본 자리 · 기간 처음과 끝', () => {
  assert.equal(line(at({}, 0)), 'A·B·C유유');
  const mid = Object.assign({}, PLAN, { from: day(2), to: '' });
  assert.equal(line(at({}, 3, Object.assign({}, mid, { from: day(3) }))), '····A유B'); assert.equal(line(at({}, 2, mid)), '··A·B유C'); assert.equal(at({}, 0, mid).phase, 'before');
  const last = Object.assign({}, PLAN, { from: '', to: day(0) });
  assert.equal(line(at({}, 0, last)), 'A······'); assert.equal(at({}, 1, last).phase, 'after'); assert.deepEqual(ids(at({}, 0, last), true), ['push']);
  assert.equal(line(W.state(last, W.week(), '2026-01-14')), '·······');
});
test('WK4 수요일 B를 쉴 때 세 가지, 되돌리기', () => {
  const wk = finish({}, 0, 'A'), m = at(wk, 2), o = W.options(m, true);
  assert.deepEqual(o.map((x) => [x.name, x.ds]), [['금요일에 B 하기', 'C는 일요일로 옮겨요'], ['일요일에 B 하기', '금요일 C는 그대로 해요'], ['이번 주는 두 번만 하기', '금요일에 B를 하고 C는 빼요']]);
  assert.ok(o[0].rec && !o[1].rec);
  assert.equal(line(at(W.choose(m, true, 'push'), 2)), 'A···B유C'); assert.equal(line(at(W.choose(m, true, 'stay'), 2)), 'A···C유B');
  const s = at(W.choose(m, true, 'skip'), 2);
  assert.equal(line(s), 'A···B유유'); assert.equal(W.moveText(s), '금요일에 B를 해요. C는 이번 주에 쉬어요');
  assert.equal(line(at(W.undo(s), 2)), 'A·B·C유유');
  const done = finish(W.choose(m, true, 'push'), 4, 'B');
  assert.equal(W.canUndo(at(done, 4)), false); assert.equal(W.undo(at(done, 4)), null);
});
test('WK5 월요일 A · 금요일 C를 쉴 때', () => {
  const m = at({}, 0);
  assert.deepEqual(ids(m, true), ['push', 'next', 'skip']);
  assert.equal(line(at(W.choose(m, true, 'push'), 0)), '··A·B유C'); assert.equal(line(at(W.choose(m, true, 'next'), 0)), '·AB·C유유');
  const f = at(finish(finish({}, 0, 'A'), 2, 'B'), 4);
  assert.deepEqual(W.options(f, true).map((x) => x.name), ['일요일에 C 하기', '이번 주는 여기까지 하기']);
});
test('WK6 말없이 지나간 날: 하나면 주말 칸, 둘이면 순서대로 · 다음 주로 안 넘김', () => {
  const a = finish({}, 0, 'A'), m = at(a, 3);
  assert.equal(W.missText(m), '어제 B를 못 했어요'); assert.equal(line(m), 'A···C유B'); assert.deepEqual(ids(m, false), ['push', 'stay', 'skip']);
  assert.equal(line(at({}, 3)), '····A유B'); assert.equal(W.missText(at({}, 3)), '이번 주 A, B를 못 했어요');
  assert.equal(line(at({}, 6)), '·····유A'); assert.equal(line(W.state(PLAN, W.week(), '2026-01-12')), 'A·B·C유유');
  const t = at({}, 1); assert.deepEqual(ids(t, false), ['push', 'next', 'skip']); assert.equal(W.options(t, false)[1].name, '오늘 A 하기');
  assert.equal(line(at(W.did(m, 'B'), 3)), 'A·B·C유유'); assert.ok(at(W.did(m, 'B'), 3).all.B);
});
test('WK7 체크: 옮겨도 따라가고, 미래는 못 하고, 하다 만 것은 지나면 마친 것', () => {
  const m = at({}, 2), id = W.items(PLAN, 'B')[0].id, w = W.toggle(m, 'B', id);
  assert.equal(W.toggle(m, 'C', W.items(PLAN, 'C')[0].id), null); assert.equal(W.toggle(m, 'B', 'xnone'), null);
  assert.ok(W.canStop(at(w, 2), 'B')); assert.ok(!at(w, 2).closed.B); assert.ok(at(w, 3).closed.B); assert.ok(!at(w, 3).missed.includes('B'));
  const st = W.stop(at(w, 2), 'B'); assert.ok(at(st, 2).closed.B); assert.ok(W.doneToday(at(st, 2))); assert.ok(!at(W.resume(at(st, 2), 'B'), 2).closed.B);
  assert.ok(!at(W.toggle(at(st, 2), 'B', id), 2).closed.B);
  const moved = W.choose(at(finish({}, 0, 'A'), 2), true, 'push'); assert.ok(at(finish(moved, 4, 'B'), 4).closed.B);
  // 마친 뒤 계획에 운동이 늘어도 마친 것은 그대로
  const more = W.parseText(TEXT.replace('[B]', '새것\n[B]'), PLAN).plan; assert.ok(at(finish({}, 0, 'A'), 1, more).closed.A);
});
test('WK8 당겨 하기: 오늘 자리가 비었을 때만 · 쉬기로 했다가 마음을 바꾸면 옮기기 전으로', () => {
  const a = finish(finish({}, 0, 'A'), 2, 'B'), m = at(a, 3);
  assert.equal(line(at(W.pull(m, 'C'), 3)), 'A·BC·유유'); assert.equal(W.canPull(at(a, 2), 'C'), false); assert.equal(W.canPull(at({}, 2), 'C'), false);
  const rested = W.choose(at(finish({}, 0, 'A'), 2), true, 'push'); assert.equal(line(at(W.pull(at(rested, 2), 'B'), 2)), 'A·B·C유유');
  assert.equal(line(at(W.pull(at(a, 5), 'C'), 5)), 'A·B··C유');
});
test('WK9 주말 유산소: 하루 하면 둘 다 끝, 다른 날에는 못 바꾼다', () => {
  const [x, y] = W.items(PLAN, 'cardio'), a = finish(finish(finish({}, 0, 'A'), 2, 'B'), 4, 'C'), w = W.toggleCardio(at(a, 5), 5, x.id);
  assert.deepEqual(W.cells(at(w, 6)).map((c) => c.done), [true, false, true, false, true, true, true]); assert.ok(W.doneToday(at(w, 5))); assert.ok(!W.doneToday(at(w, 6)));
  assert.equal(W.toggleCardio(at(w, 6), 6, y.id), null); assert.equal(W.toggleCardio(at(w, 6), 5, y.id).cardio.n, '달리기'); assert.equal(W.toggleCardio(at(w, 5), 5, x.id).cardio, null);
  assert.equal(W.toggleCardio(at(a, 4), 5, x.id), null); assert.equal(W.toggleCore(at(a, 4), 5, W.items(PLAN, 'core')[0].id), null);
});
test('WK10 무작위 한 주 3000번: 한 칸에 하나, 마친 것은 안 사라지고, 고르면 못 한 것이 안 남는다', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let r = 0; r < 3000; r++) {
    const plan = Object.assign({}, PLAN, { from: rnd(4) ? '' : day(rnd(7)), to: rnd(4) ? '' : day(rnd(7)) }); if (plan.from && plan.to && plan.from > plan.to) plan.to = '';
    let wk = W.week(), closed = [];
    for (let d = 0; d < 7; d++) for (let k = 0; k < 4; k++) {
      const m = at(wk, d, plan), l = 'ABC'[rnd(3)], a = rnd(8), rest = !!rnd(2), o = W.options(m, rest);
      const eff = m.letters.map((x) => m.eff[x]).filter((x) => x >= 0); assert.equal(new Set(eff).size, eff.length, JSON.stringify(wk));
      if (m.phase === 'on') m.letters.forEach((x) => { if (!m.closed[x] && m.eff[x] >= 0) assert.ok(m.eff[x] >= d && m.eff[x] >= m.lo && m.eff[x] <= m.hi, d + JSON.stringify(m.eff) + JSON.stringify(wk)); });
      let n = null;
      if (a === 0 && o.length && m.phase === 'on') { const pick = o[rnd(o.length)]; assert.ok(pick.name && !/undefined/.test(pick.name + pick.ds)); n = W.choose(m, rest, pick.id); const q = at(n, d, plan); assert.equal(q.missed.length, 0); if (rest) assert.ok(!W.on(q, d) || q.hold[W.on(q, d)] || q.closed[W.on(q, d)]); }
      if (a === 1) n = W.undo(m); if (a === 2) n = W.pull(m, l); if (a === 3) n = W.did(m, l); if (a === 4 && W.on(m, d)) n = W.stop(m, W.on(m, d));
      if (a > 4 && m.phase === 'on' && W.on(m, d)) { const t = W.on(m, d); n = W.toggle(m, t, W.workItems(plan, t)[rnd(W.workItems(plan, t).length)].id); }
      if (n && a > 4) { const l2 = W.on(m, d), q = at(n, d, plan); if (q.closed[l2] || q.hold[l2] || !m.missed.length) m.letters.forEach((x) => { if (n.done.length > wk.done.length) assert.equal(q.eff[x], m.eff[x], '체크가 다른 요일을 바꿈 ' + JSON.stringify([d, wk, n])); }); }
      if (n && a === 2) assert.equal(at(n, d, plan).eff[l], d); if (n && a === 0) m.letters.forEach((x) => { if (m.hold[x]) assert.equal(at(n, d, plan).eff[x], d); });
      if (n) { const was = m.letters.filter((x) => m.closed[x]); wk = W.week(JSON.parse(JSON.stringify(n))); if (a < 5) was.forEach((x) => assert.ok(at(wk, d, plan).closed[x], x + JSON.stringify(wk))); }
    }
  }
});

function harness(me = 'a', today = day(2)) {
  global.RT = Object.assign(global.RT || {}, { gauge: G, viewGauge: VG, workout: W, viewWorkout: V, dates: require('../js/dates.js') });
  delete require.cache[require.resolve('../js/app-workout.js')]; delete require.cache[require.resolve('../js/app-gauge.js')];
  require('../js/app-workout.js'); require('../js/app-gauge.js');
  const h = { today, db: {}, calls: [], toasts: [], err: null, hold: null };
  const none = (u, next) => { next(null); return () => {}; };
  const reply = () => (h.err ? Promise.reject(h.err) : h.hold ? h.hold : Promise.resolve());
  const store = { watchGaugeLogs: (u, n) => { n([]); return () => {}; }, watchGaugeSet: none, watchGaugeShare: none,
    watchWorkout: (u, n, f) => { h.calls.push(['plan', u]); h.db.plan = n; h.db.fail = f; return () => {}; }, watchWorkoutShare: (u, n) => { h.calls.push(['share', u]); h.db.share = n; n(''); return () => {}; },
    watchWorkoutWeek: (u, mon, n) => { h.calls.push(['week', u, mon]); h.db.week = n; n(null); return () => {}; },
    saveWorkout: (u, p, by) => { h.calls.push(['savePlan', u, JSON.parse(JSON.stringify(p)), by]); return reply(); },
    saveWorkoutShare: (u, s) => { h.calls.push(['saveShare', u, s]); h.db.share(s); return reply(); },
    saveWorkoutWeek: (u, mon, w, old, s) => { h.calls.push(['saveWeek', u, mon, JSON.parse(JSON.stringify(w)), s]); if (!h.err) { h.db.week(JSON.parse(JSON.stringify(w))); if (s !== null) h.db.share(s); } return reply(); } };
  const c = h.c = global.RT.appGauge.create({ store: () => store, render() {}, toast: (t) => h.toasts.push(t), me: () => me, partner: () => (me === 'a' ? 'b' : 'a'), nameOf: (u) => ({ a: '다진', b: '준민' }[u]), focus() {}, todayKey: () => h.today });
  h.click = (act, v) => c.act(act, { getAttribute: () => (v === undefined ? null : v) });
  h.saved = (k) => h.calls.filter((x) => x[0] === k); h.html = () => c.screenHtml(); c.tick();
  return h;
}
test('WK11 짝꿍 화면: 한 주를 구독하지 않고, 완료만 보인다', () => {
  const h = harness('b'); h.db.plan(PLAN); h.click('gg-open'); h.click('gg-who', 'partner');
  assert.equal(h.saved('week').length, 0); assert.equal(h.c.bandHtml(), ''); assert.doesNotMatch(h.html(), /오늘 운동 완료|못 했|pl-mini/); assert.match(h.html(), /다진 님 운동 계획/);
  h.db.share(day(1)); assert.doesNotMatch(h.html(), /완료/); h.db.share(h.today); assert.match(h.html(), /오늘 운동 완료/); assert.equal(h.c.entryModel().workout, '다진 님 오늘 운동 완료');
  h.click('gg-p-open'); assert.match(h.html(), /가나/); assert.doesNotMatch(h.html(), /gg-p-check|gg-p-day|옮/);
  h.click('gg-p-check', 'A:' + W.items(PLAN, 'A')[0].id); assert.equal(h.saved('saveWeek').length, 0);
});
test('WK12 내 화면: 첫 화면 줄 → 체크 → 다 하면 완료한 날만 공개, 풀면 거둔다', async () => {
  const h = harness('a', day(0)); assert.equal(h.c.bandHtml(), ''); h.db.plan(PLAN); assert.match(h.c.bandHtml(), /오늘은 웨이트 A/);
  h.c.openPlan(); const all = W.workItems(PLAN, 'A');
  all.forEach((x) => h.click('gg-p-check', 'A:' + x.id));
  const s = h.saved('saveWeek'); assert.deepEqual(s.map((x) => x[4]), all.map((_, i) => (i === all.length - 1 ? h.today : null))); assert.match(h.c.bandHtml(), /완료/);
  h.click('gg-p-check', 'A:' + all[0].id); assert.equal(h.saved('saveWeek').pop()[4], '');
  h.today = day(7); h.c.tick(); assert.equal(h.saved('week').pop()[2], day(7)); assert.match(h.c.bandHtml(), /오늘은 웨이트 A/);
});
test('WK13 저장 실패는 되돌리고 알린다 · 규칙 배포 전에는 카드가 없다 · 저장 중에 온 옛 값에 안 덮인다', async () => {
  const h = harness('a', day(0)), id = 'A:' + W.items(PLAN, 'A')[0].id; h.db.plan(PLAN); h.c.openPlan();
  h.err = { code: 'permission-denied' }; h.click('gg-p-check', id); assert.match(h.html(), /aria-pressed="true"[^>]*><span class="gg-check"/);
  await new Promise((r) => setTimeout(r, 0)); assert.match(h.toasts.pop(), /배포 전/); assert.doesNotMatch(h.html(), /aria-pressed="true"[^>]*><span class="gg-check"/);
  h.err = null; let ok; h.hold = new Promise((r) => { ok = r; }); h.click('gg-p-check', id); const last = h.saved('saveWeek').pop()[3]; h.db.week(null); assert.match(h.html(), /aria-pressed="true"[^>]*><span class="gg-check"/);
  h.db.week(last); ok(); await new Promise((r) => setTimeout(r, 0)); assert.match(h.html(), /aria-pressed="true"[^>]*><span class="gg-check"/);
  h.db.fail({ code: 'permission-denied' }); assert.doesNotMatch(h.html(), /운동 계획/); assert.equal(h.c.bandHtml(), '');
});
test('WK14 계획 고치기: 넣기 · 하나 고치기 · 순서 · 빼기 · 그사이 바뀜', () => {
  const h = harness('b'); h.db.plan(null); h.click('gg-open'); h.click('gg-who', 'partner'); h.click('gg-p-open'); assert.match(h.html(), /계획 넣기/);
  h.c.input('gg-p-text', '[A]\n<b>가</b>\n가 | 1 | 2 | 3'); h.click('gg-p-text-save'); assert.match(h.html(), /3번째 줄/); assert.doesNotMatch(h.html(), /<b>가<\/b>/);
  h.c.input('gg-p-text', TEXT); h.click('gg-p-text-save'); const p = h.saved('savePlan')[0]; assert.equal(p[1], 'a'); assert.equal(p[3], 'b'); h.db.plan(p[2]);
  const id = W.items(p[2], 'A')[0].id; h.click('gg-p-edit'); h.click('gg-p-item', '0:' + id); h.c.input('gg-p-n', ' '); h.click('gg-p-save'); assert.match(h.html(), /이름을 적어/);
  h.c.input('gg-p-n', '새 이름'); h.click('gg-p-save'); let a = W.items(h.saved('savePlan').pop()[2], 'A'); assert.deepEqual([a[0].id, a[0].n, a[0].s], [id, '새 이름', '3 × 10']);
  h.click('gg-p-item', '0:' + id); h.click('gg-p-down'); a = W.items(h.saved('savePlan').pop()[2], 'A'); assert.equal(a[1].id, id);
  h.click('gg-p-del'); h.click('gg-p-del-yes'); assert.equal(W.items(h.saved('savePlan').pop()[2], 'A').length, 1);
  h.click('gg-p-item', '0:'); h.c.input('gg-p-n', '추가한 것'); h.click('gg-p-save'); assert.equal(W.items(h.saved('savePlan').pop()[2], 'A')[1].n, '추가한 것');
  h.click('gg-p-text'); h.db.plan(PLAN); const n = h.saved('savePlan').length; h.click('gg-p-text-save'); assert.match(h.html(), /그|바뀌었어요/); assert.equal(h.saved('savePlan').length, n); h.click('gg-p-text-save'); assert.equal(h.saved('savePlan').length, n + 1);
});
test('WK16 글자가 빠져도 다른 글자의 요일은 그대로 · 지난 날에 한 운동을 계획에서 빼도 한 것', () => {
  const cut = (k) => Object.assign({}, PLAN, { secs: PLAN.secs.filter((s) => s.k !== k) });
  assert.equal(line(at(finish(finish({}, 0, 'A'), 2, 'B'), 3, cut('B'))), 'A···C유유'); assert.equal(line(at({}, 0, cut('A'))), '··B·C유유');
  const p = W.clean(JSON.parse(JSON.stringify(PLAN))), id = W.items(p, 'A')[0].id, w = W.toggle(at({}, 0, p), 'A', id); W.items(p, 'A').shift();
  assert.ok(at(w, 1, p).closed.A);
  const end = W.toggle(at({}, 0), 'A', W.items(PLAN, 'end')[0].id); assert.deepEqual(at(end, 1).missed, ['A'], '웨이트 뒤 것만 했으면 웨이트는 못 한 것');
});
test('WK17 되돌리기: 손댄 운동은 못 되돌리고, 오늘 것을 마친 뒤 고른 것은 되돌린다 · 같은 고를 것은 한 번만', () => {
  const r = W.choose(at(finish({}, 0, 'A'), 2), true, 'push'), one = W.toggle(at(r, 4), 'B', W.items(PLAN, 'B')[0].id); assert.equal(W.canUndo(at(one, 4)), false);
  const c = finish(finish({}, 0, 'A'), 4, 'C'), m = at(c, 4); assert.deepEqual(W.options(m, false).map((o) => o.name), ['일요일에 B 하기', '이번 주는 여기까지 하기']);
  const s = at(W.choose(m, false, 'skip'), 4); assert.equal(line(s), 'A···C유유'); assert.ok(W.canUndo(s)); assert.equal(line(at(W.undo(s), 4)), 'A···C유B');
});
test('WK18 자정이 지나면 묻던 것을 접고 오늘로 · 지난 완료 날짜는 비운다 · 계획이 줄어 다 한 것이 되면 완료를 보낸다', async () => {
  const h = harness('a', day(2)); h.db.plan(PLAN); h.db.week(finish({}, 0, 'A')); h.c.openPlan(); h.click('gg-p-ask'); assert.match(h.html(), /언제 할까요/);
  h.today = day(3); h.c.tick(); assert.match(h.html(), /어제 B를 못 했어요/); assert.match(h.html(), /안 고르면 금요일에 C, 일요일에 B를 해요/);
  const g = harness('a', day(1)); g.db.share(day(0)); g.db.plan(PLAN); await wait(330); assert.deepEqual(g.saved('saveShare').map((x) => x[2]), ['']);
  const k = harness('a', day(0)), p = JSON.parse(JSON.stringify(PLAN)); k.db.plan(PLAN); k.c.openPlan(); W.workItems(PLAN, 'A').slice(1).forEach((x) => k.click('gg-p-check', 'A:' + x.id)); assert.equal(k.saved('saveShare').length, 0);
  p.secs[0].items.shift(); k.db.plan(p); await wait(330); assert.equal(k.saved('saveShare').pop()[2], day(0));
  k.db.plan(PLAN); await wait(330); assert.equal(k.saved('saveShare').pop()[2], '', '다시 늘어 덜 한 것이 되면 거둔다');
});
test('WK19 연달아 고친 계획이 모두 거절되면 서버의 계획으로 · 같은 제목은 못 넣음 · 저장 안 한 글은 한 번 붙잡는다', async () => {
  const h = harness('b'); h.db.plan(PLAN); h.click('gg-open'); h.click('gg-who', 'partner'); h.click('gg-p-open'); h.click('gg-p-edit'); h.err = { code: 'unavailable' };
  for (const n of ['하나', '둘']) { h.click('gg-p-item', '0:' + W.items(PLAN, 'A')[0].id); h.c.input('gg-p-n', n); h.click('gg-p-save'); }
  await new Promise((r) => setTimeout(r, 0)); assert.match(h.html(), /가나/); assert.doesNotMatch(h.html(), /하나|둘</);
  assert.match(W.parseText('[A]\n가\n[식사]\n나\n[식사]\n다').error, /5번째 줄.*두 번/);
  h.click('gg-p-text'); h.c.input('gg-p-text', '[A]\n바뀜'); h.c.back(); assert.match(h.html(), /바뀜/); assert.match(h.toasts.pop(), /저장하지 않았어요/); h.c.back(); assert.doesNotMatch(h.html(), /textarea/);
});
test('WK20 오늘 하던 것은 안 옮기고, 다시 놓인 것을 시작해도 나머지는 그대로, 셋 다 못 한 토요일에도 오늘 할 수 있다', () => {
  const b = W.toggle(at({}, 2), 'B', W.items(PLAN, 'B')[0].id), o = W.options(at(b, 2), false); assert.deepEqual(o.map((x) => x.name), ['금요일에 A 하기', '일요일에 A 하기', '이번 주는 두 번만 하기'].filter((n) => o.some((x) => x.name === n))); o.forEach((x) => assert.equal(x.place.B, 2));
  const p = W.choose(at({}, 1), false, 'push'), fri = at(p, 4); assert.equal(line(fri), '····A유B'); assert.equal(line(at(W.toggle(fri, 'A', W.items(PLAN, 'A')[0].id), 4)), '····A유B');
  assert.equal(line(at(W.pull(at({}, 5), 'A'), 5)), '·····AB');
  assert.deepEqual(W.items(W.clean({ secs: [{ k: 'A', items: [{ n: '가' }] }, { k: 'food', items: [{ n: '나' }] }, { k: 'food', items: [{ n: '다' }] }] }), 'food').map((x) => x.n), ['나', '다']);
});
test('WK21 날짜가 다른 두 기기가 켜져 있어도 완료 날짜를 끝없이 고쳐 쓰지 않는다 · 완료 날짜가 체크보다 먼저 와도 안 되살린다', async () => {
  const a = harness('a', day(0)), b = harness('a', day(1)), wk = finish({}, 0, 'A'); let n = 0;
  for (const h of [a, b]) { h.db.plan(PLAN); h.db.week(wk); }
  let v = day(0); const send = (x) => { v = x; }; a.db.share(v); b.db.share(v);
  for (let i = 0; i < 4; i++, await wait(330)) for (const h of [a, b]) { const s = h.saved('saveShare'); if (s.length > (h.seen || 0)) { h.seen = s.length; n++; send(s[s.length - 1][2]); a.db.share(v); b.db.share(v); } }
  assert.ok(a.saved('saveShare').length <= 2 && b.saved('saveShare').length <= 2, a.saved('saveShare').length + ' ' + b.saved('saveShare').length);
  const c = harness('a', day(0)); c.db.plan(PLAN); c.db.week(wk); c.db.share(day(0)); await wait(330); c.db.share(''); c.db.week(W.toggle(at(wk, 0), 'A', W.items(PLAN, 'A')[0].id)); await wait(330); assert.equal(c.saved('saveShare').length, 0);
});
test('WK15 파일이 index · 서비스워커에 · 색은 토큰만 · 규칙은 체크를 본인만 읽게', () => {
  for (const f of ['js/workout.js', 'js/view-workout.js', 'js/app-workout.js']) { assert.ok(read('index.html').includes(f), f); assert.ok(read('sw.js').includes(f), f); }
  assert.match(read('firestore.rules'), /match \/weeks\/\{monday\} \{\s*allow read: if isMember\(\) && request\.auth\.uid == uid;/);
  assert.doesNotMatch(read('styles/gauge.css').replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgb/);
});
