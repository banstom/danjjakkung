// 운동 계획 보안 규칙 시험 W1~W5 (docs/gauge/workout.md — 에뮬레이터 필요, bash scripts/emu-rules.sh)
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, writeBatch, serverTimestamp, collection, collectionGroup, getDocs, deleteDoc } = require('firebase/firestore');
const EMAIL = { 'u-junmin': 'a@test.dev', 'u-dajin': 'b@test.dev', 'u-stranger': 'z@test.dev' };
const HOST = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085').split(':');
const J = 'u-junmin', D = 'u-dajin', X = 'u-stranger', MON = '2026-01-05';
let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: process.env.GCLOUD_PROJECT || 'demo-danjjakkung', firestore: { rules: readFileSync(process.env.RULES_FILE, 'utf8'), host: HOST[0], port: Number(HOST[1]) } });
});
after(() => env.cleanup());
beforeEach(async () => { await env.clearFirestore(); await env.withSecurityRulesDisabled(async (c) => { const db = c.firestore(); for (const u of [J, D]) await setDoc(doc(db, 'members', u), { name: u }); }); });
const as = (uid) => env.authenticatedContext(uid, { email: EMAIL[uid], email_verified: true }).firestore();
const PLAN = { from: '2026-01-05', to: '', secs: [{ k: 'A', t: '', items: [{ id: 'xaaa', n: '가', s: '3 × 10', c: '' }] }] };
const plan = (db, uid, by, extra) => setDoc(doc(db, 'workout', uid), Object.assign({}, PLAN, { updatedBy: by, updatedAt: serverTimestamp() }, extra));
const WEEK = { done: ['A:xaaa'], fin: ['A'], place: { A: 0 }, core: { 0: ['xbbb'] }, cardio: null, undo: null };
const week = (db, uid, mon, extra) => setDoc(doc(db, 'workout', uid, 'weeks', mon), Object.assign({}, WEEK, { updatedAt: serverTimestamp() }, extra));
const share = (db, uid, date, extra) => setDoc(doc(db, 'workoutShare', uid), Object.assign({ date, updatedAt: serverTimestamp() }, extra));

test('W1 계획은 둘 다 읽고 고친다 · 남은 못 봄 · 지우기 없음 · 적은 사람은 나로만', async () => {
  await assertSucceeds(plan(as(J), D, J)); await assertSucceeds(plan(as(D), D, D));
  for (const u of [J, D]) await assertSucceeds(getDoc(doc(as(u), 'workout', D)));
  await assertFails(getDoc(doc(as(X), 'workout', D))); await assertFails(plan(as(X), D, X));
  await assertFails(plan(as(J), D, D)); await assertFails(plan(as(J), 'nobody', J)); await assertFails(deleteDoc(doc(as(D), 'workout', D)));
  for (const e of [{ extra: 1 }, { from: 'x' }, { secs: [] }, { secs: 'x' }, { secs: Array(17).fill(PLAN.secs[0]) }]) await assertFails(plan(as(D), D, D, e));
});
test('W2 체크 · 옮긴 것은 본인만 읽는다 — 짝꿍은 한 건 · 목록 · 묶음 조회 모두 거부', async () => {
  await assertSucceeds(week(as(D), D, MON)); await assertSucceeds(getDoc(doc(as(D), 'workout', D, 'weeks', MON)));
  for (const u of [J, X]) {
    await assertFails(getDoc(doc(as(u), 'workout', D, 'weeks', MON))); await assertFails(getDocs(collection(as(u), 'workout', D, 'weeks')));
    await assertFails(getDocs(collectionGroup(as(u), 'weeks'))); await assertFails(week(as(u), D, MON));
  }
});
test('W3 이상한 한 주 거부: 월요일이 아님 · 미래 · 범위 밖 · 모르는 칸', async () => {
  const d = as(D);
  for (const m of ['2026-01-06', '2099-01-05', 'abc', '2026-13-01']) await assertFails(week(d, D, m));
  await assertSucceeds(week(d, D, MON, { place: { A: 0, B: 4, C: -1 }, cardio: { d: 6, n: '가' }, undo: { at: 2, place: {} } }));
  for (const e of [{ nope: 1 }, { place: { D: 1 } }, { place: { A: 7 } }, { place: { A: 1.5 } }, { fin: ['Z'] }, { core: { 9: [] } }, { cardio: { d: 1, n: '가' } }, { undo: { at: 2 , x: 1 } }, { done: Array(201).fill('a') }, { updatedAt: 1 }]) await assertFails(week(d, D, MON, e));
});
test('W4 공개는 날짜 하나만: 둘 다 읽고 본인만 쓴다', async () => {
  await assertSucceeds(share(as(D), D, '2026-01-05')); await assertSucceeds(share(as(D), D, '')); await assertSucceeds(getDoc(doc(as(J), 'workoutShare', D)));
  await assertFails(getDoc(doc(as(X), 'workoutShare', D))); await assertFails(share(as(J), D, '2026-01-05'));
  await assertFails(share(as(D), D, '2099-01-05')); await assertFails(share(as(D), D, 'x')); await assertFails(share(as(D), D, '2026-01-05', { missed: ['B'] }));
});
test('W5 앱이 쓰는 묶음(체크 + 완료한 날)이 통과한다', async () => {
  const db = as(D), b = writeBatch(db);
  b.set(doc(db, 'workout', D, 'weeks', MON), Object.assign({}, WEEK, { updatedAt: serverTimestamp() }));
  b.set(doc(db, 'workoutShare', D), { date: MON, updatedAt: serverTimestamp() });
  await assertSucceeds(b.commit());
});
