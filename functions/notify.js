/* 알림 문구 · 시간 계산 — 저장소 없이 계산만 (테스트하기 쉽게 따로 둔다) */
'use strict';

const TITLE = '단짝꿍';

/** 지금 한국 날짜 · 시각 → { dateKey: 'YYYY-MM-DD', hhmm: 'HH:MM' } */
function kstParts(date) {
  const iso = new Date(date.getTime() + 9 * 3600 * 1000).toISOString();
  return { dateKey: iso.slice(0, 10), hhmm: iso.slice(11, 16) };
}
function addDays(dateKey, n) {
  const d = new Date(dateKey + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 내 알림 설정 (문서가 없으면 기본값: 짝꿍 알림 켬, 저녁 알림 끔, 이름 보임, 일요일 돌아보기 켬) */
function prefsOf(doc) {
  const n = (doc && doc.notify) || {};
  // weekly 는 notify 밖(users.weekly)에 있다 — 옛 버전 앱이 notify 를 통째로 저장해도 지워지지 않게
  return { partner: n.partner !== false, remindAt: typeof n.remindAt === 'string' ? n.remindAt : null, hide: n.hide === true, weekly: !(doc && doc.weekly === false),
    todo: !(doc && doc.todoNotify === false), // 함께 할 일 알림 (v38, users.todoNotify — 없으면 켬)
    miss: !(doc && doc.missNotify === false), // 아침 8시 어제 놓친 루틴 알림 (v41, users.missNotify — 없으면 켬)
    due: !(doc && doc.dueNotify === false), // 아침 9시 오늘까지인 할 일 알림 (v93, users.dueNotify — 없으면 켬)
    pro: !(doc && doc.proNotify === false), // 저녁 7시 단백질 칸 알림 (v95, users.proNotify — 없으면 켬)
    map: !(doc && doc.mapNudge === false), // 단짝 지도 새 방문 알림 (v54, users.mapNudge — 없으면 켬)
    focusStart: !(doc && doc.focusStart === false), // 짝꿍 집중 시작 알림 (F2, users.focusStart — 없으면 켬)
    focusCall: !(doc && doc.focusCall === false) }; // 같이 하자 받기 (F2, users.focusCall — 없으면 켬)
}

/** 짝꿍이 체크했을 때 문구. 오늘 · 어제 기록만 알린다 (지난 기록을 몰아서 채울 때 알림이 쏟아지지 않게). */
function checkMessage({ who, routine, date, today, hide }) {
  if (date !== today && date !== addDays(today, -1)) return null;
  if (hide) return { title: TITLE, body: `💌 ${who} 님이 새 기록을 남겼어요` };
  const name = (routine && routine.name) || '루틴';
  if (date === today) return { title: TITLE, body: `🎉 ${who} 님이 ${name} 완료!` };
  return { title: TITLE, body: `${who} 님이 어제 ${name} 기록을 남겼어요` };
}

/** 시작했고 그만두기 전인지 (쉬는 날 포함) */
function aliveOn(r, dateKey) {
  return typeof r.start === 'string' && r.start <= dateKey && (!r.end || r.end >= dateKey);
}
/** 쉬기 기간 안인지 — 앱(js/model.js restFrom · restOn)과 같은 규칙: 30개까지, 끝이 앞이거나 이상한 기간은 무시, 시작일 앞은 잘라 냄 */
const REST_DATE = /^\d{4}-\d{2}-\d{2}$/;
function restOn(r, dateKey) {
  if (!Array.isArray(r.rest)) return false;
  return r.rest.slice(0, 30).some((p) => {
    if (!p || typeof p.from !== 'string' || !REST_DATE.test(p.from)) return false;
    const to = p.to == null || p.to === '' ? null : p.to;
    if (to !== null && (typeof to !== 'string' || !REST_DATE.test(to) || to < p.from)) return false;
    const from = typeof r.start === 'string' && p.from < r.start ? r.start : p.from;
    if (to !== null && to < from) return false;
    return from <= dateKey && (to === null || dateKey <= to);
  });
}
/** 그날 하고 있는 루틴인지 (시작 전 · 그만둔 뒤 · 쉬는 날은 빼고) */
function activeOn(r, dateKey) {
  return aliveOn(r, dateKey) && !restOn(r, dateKey);
}

/** 저녁 알림 시간이 됐는지 (30분마다 확인하므로 정해 둔 시각이 지났으면 보냄, 하루 한 번은 기록으로 막는다) */
function dueRemind(remindAt, hhmm) {
  return typeof remindAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(remindAt) && remindAt <= hhmm;
}

/** 아직 안 한 루틴 → 문구 (다 했으면 null) */
function remindMessage({ missing, hide }) {
  if (!missing || !missing.length) return null;
  if (hide) return { title: TITLE, body: '⏰ 오늘 기록이 아직 남아 있어요' };
  if (missing.length === 1) return { title: TITLE, body: `${missing[0].icon || '⏰'} 오늘 ${missing[0].name} 아직이에요` };
  return { title: TITLE, body: `⏰ 오늘 루틴 ${missing.length}개가 아직이에요 · ${missing.map((r) => r.name).join(', ')}` };
}

/** 언제 할지 (v41) — 앱 js/model.js whenFrom 과 같은 규칙. 없거나 이상하면 null */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
function whenOf(r) {
  const w = r && r.when;
  if (!w || typeof w !== 'object') return null;
  const cue = typeof w.cue === 'string' ? w.cue.trim().slice(0, 20) : '';
  const at = typeof w.at === 'string' && HHMM.test(w.at) ? w.at : '';
  if (!cue && !at) return null;
  return { cue, at, remind: !!at && w.remind === true };
}
const toMin = (hhmm) => parseInt(hhmm.slice(0, 2), 10) * 60 + parseInt(hhmm.slice(3, 5), 10);
/** 정해 둔 시각 알림을 지금 보낼 때인가: 그 시각부터 45분 안 (15분마다 돌므로 한 번은 걸림, 늦게 만든 루틴이 몇 시간 뒤 울리지 않게) */
function dueAt(at, hhmm) {
  if (!HHMM.test(at || '') || !HHMM.test(hhmm || '')) return false;
  const d = toMin(hhmm) - toMin(at);
  return d >= 0 && d < 45;
}
/** 아침 8시 알림 때인가 (08:00 ~ 08:44) */
function dueMorning(hhmm) { return dueAt('08:00', hhmm); }
/** 정해 둔 시각 알림 문구 */
function atMessage({ r, hide }) {
  const w = whenOf(r) || {};
  if (hide) return { title: TITLE, body: '⏰ 정해 둔 루틴 할 시간이에요' };
  return { title: TITLE, body: `${r.icon || '⏰'} ${w.cue ? w.cue + ' · ' : ''}${r.name} 할 시간이에요` };
}
/** 어제 놓친 루틴 문구 (없으면 null) */
function missMessage({ missed, hide }) {
  if (!missed || !missed.length) return null;
  if (hide) return { title: TITLE, body: '🌅 어제 못 한 루틴이 있어요 · 오늘은 꼭! 💪' };
  return { title: TITLE, body: `🌅 어제 못 한 루틴이 ${missed.length}개 있어요 · ${missed.map((r) => r.name).join(', ')} · 오늘은 꼭! 💪` };
}

/** 꿍 보내기 문구 — 남은 루틴 개수를 함께 알린다 (다 했거나 모르면 개수 없이) */
function kungMessage({ who, remaining }) {
  const base = `💌 ${who} 님이 꿍을 보냈어요`;
  if (typeof remaining === 'number' && remaining > 0) return { title: TITLE, body: `${base} · 오늘 루틴 ${remaining}개 남았어요` };
  return { title: TITLE, body: base };
}

/** 함께 할 일 알림 문구 (v38) — type: 'add' | 'done'. 숨기기면 할 일 이름 없이 */
function todoMessage({ type, who, title, hide }) {
  const name = typeof title === 'string' && title.trim() ? title.trim().slice(0, 40) : '';
  const head = type === 'done' ? `✅ ${who} 님이 함께 할 일을 끝냈어요` : `📝 ${who} 님이 함께 할 일을 추가했어요`;
  return { title: TITLE, body: hide || !name ? head : `${head} · ${name}` };
}

/** 아침 9시 (v93): 기한이 오늘이고 아직 안 끝낸 할 일 중 이 사람이 할 것 — 내 할 일 + 함께 할 일, 만든 순 */
function dueTodosFor({ todos, uid, today }) {
  return (todos || []).filter((t) => t && t.due === today && t.done !== true && (t.scope === uid || t.scope === 'together'))
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}
/** 오늘까지인 할 일 문구 (없으면 null) */
function dueTodoMessage({ todos, hide }) {
  if (!todos || !todos.length) return null;
  if (hide) return { title: TITLE, body: `📌 오늘까지 해야 할 일이 ${todos.length}개 있어요` };
  const names = todos.map((t) => (typeof t.title === 'string' && t.title.trim().slice(0, 40)) || '할 일');
  if (names.length === 1) return { title: TITLE, body: `📌 「${names[0]}」 오늘까지 해야 돼요` };
  return { title: TITLE, body: `📌 오늘까지 해야 할 일이 ${names.length}개 있어요 · ${names.join(', ')}` };
}

/** 'YYYY-MM-DD' → 그 주 월요일과 요일 번호(0=월) */
function weekOf(key) { const t = (new Date(key + 'T00:00:00Z').getUTCDay() + 6) % 7; return { monday: addDays(key, -t), t }; }
/** 저녁 7시 단백질 칸 (v95): 두 칸 이상 남았을 때만. 이번 주 · 지난주에 한 번도 안 썼으면(used=false) 보내지 않는다 */
function proteinMessage({ goal, n, used, hide }) {
  const left = goal - (Number.isInteger(n) ? n : 0);
  if (!used || !Number.isInteger(goal) || left < 2) return null;
  if (hide) return { title: TITLE, body: '🥚 오늘 채울 칸이 남아 있어요' };
  const num = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'][left];
  return { title: TITLE, body: `🥚 단백질이 ${num} 칸 남았어요 · ` + (n ? '셰이크 한 잔이면 한 칸이에요' : '먹고 안 눌렀다면 지금 눌러요') };
}

/** 단짝 지도 (v54): places 문서가 바뀌었을 때 새로 생긴 방문 → [{ id, createdBy }] (전에 없던 id 만, 만든 사람이 있는 것만) */
function newVisits(before, after) {
  const had = new Set(((before && before.visits) || []).map((v) => v && v.id));
  return ((after && after.visits) || []).filter((v) => v && typeof v.id === 'string' && v.id && !had.has(v.id) && typeof v.createdBy === 'string' && v.createdBy)
    .map((v) => ({ id: v.id, createdBy: v.createdBy }));
}
/** 새 방문 알림 문구 — 지역 이름을 모르면 「함께 다녀온 곳」 */
function mapMessage({ place }) {
  const name = typeof place === 'string' && place.trim() ? place.trim() : '함께 다녀온 곳';
  return { title: TITLE, body: `📍 ${name} 다녀온 기록이 생겼어요 · 별점을 남겨 주세요` };
}

/** 집중 문서(focus/<uid>)가 바뀐 것 → { start, call }. now: ms.
    start: 새 집중이 막 시작됨 (start 값이 바뀌어 run, 10분 안). 쉬었다 다시 하는 것 · 고치기는 아님.
    call: 「같이 하자」 시각이 새로 생김 (30분 안). */
const FOCUS_FRESH = 10 * 60000, CALL_GAP = 30 * 60000;
function focusEvents(before, after, now) {
  const b = before || {}, a = after || {};
  const start = a.state === 'run' && typeof a.start === 'number' && a.start !== b.start && now - a.start < FOCUS_FRESH && a.start <= now + 60000;
  const call = typeof a.call === 'number' && a.call !== b.call && now - a.call < CALL_GAP && a.call <= now + 60000;
  return { start, call };
}
function focusStartMessage({ who, cat, label, hide }) {
  const what = hide || !cat ? '' : `${cat}${label && !hide ? ' · ' + label : ''} `;
  return { title: TITLE, body: `🔥 ${who} 님이 ${what}집중을 시작했어요 · 같이 할래요?` };
}
function hmText(ms) { const m = Math.max(0, Math.floor(ms / 60000)); return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}`; }
function clockText(ms) { const d = new Date(ms + 9 * 3600000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; }
function focusLongMessage({ start }) {
  return { title: TITLE, body: `⏱️ ${clockText(start)}에 시작한 집중이 3시간째예요 · 아직 하고 있어요?` };
}
function focusCloseMessage({ ms }) {
  return { title: TITLE, body: `⏹️ 6시간이 지나 집중을 멈췄어요 · ${hmText(ms)} 남겼어요, 끝난 시각은 기록에서 고칠 수 있어요` };
}
function focusCallMessage({ who }) {
  return { title: TITLE, body: `💌 ${who} 님이 같이 집중하재요 · 누르면 바로 같이 할 수 있어요` };
}

/** 한 주(dates: 'YYYY-MM-DD' 7개)에서 모두 해낸 날 수 — 앱 루틴 탭 달력의 「모두」와 같은 규칙 (js/model.js dayLevel).
    그날 하고 있는 루틴이 있고, 그날 참여 중인 사람(그만두지 않은 루틴이 있는 사람)이 각자 자기 루틴을 다 한 날. */
const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 앱(js/model.js routinesFrom)과 같은 정리: 이상한 키 · 사람 · 시작일은 빼고, 그만둔 날이 시작일보다 앞이면 시작일 하루만 */
function cleanRoutines(list) {
  return (list || []).filter((r) => r && SAFE_ID.test(String(r.key || '')) && SAFE_ID.test(String(r.owner || '')) && r.owner !== 'all' && DATE.test(String(r.start || '')))
    .map((r) => {
      const end = typeof r.end === 'string' && DATE.test(r.end) ? r.end : null;
      return Object.assign({}, r, { end: end && end < r.start ? r.start : end });
    });
}
function allDoneDays({ routines: raw, done, persons, dates }) {
  const routines = cleanRoutines(raw);
  return dates.filter((d) => {
    const active = routines.filter((r) => activeOn(r, d));
    if (!active.length) return false;
    // 그날 루틴이 모두 쉬는 사람은 뺀다 (앱 dayLevel 과 같음)
    const joined = persons.filter((p) => {
      const mine = routines.filter((r) => r.owner === p && (!r.end || r.end >= d));
      if (!mine.length) return false;
      const alive = mine.filter((r) => aliveOn(r, d));
      return !(alive.length && alive.every((r) => restOn(r, d)));
    });
    return joined.every((p) => {
      const mine = active.filter((r) => r.owner === p);
      return mine.length > 0 && mine.every((r) => done.has(r.key + '|' + d));
    });
  }).length;
}

/** 일요일 저녁 돌아보기 문구 */
function weeklyMessage({ allDays, together }) {
  if (allDays > 0 || together > 0) {
    const parts = [];
    if (allDays > 0) parts.push(`모두 해낸 날 ${allDays}일`);
    if (together > 0) parts.push(`함께 끝낸 일 ${together}개`);
    return { title: TITLE, body: `🎉 이번 주 우리 · ${parts.join(' · ')} · 한 주를 돌아볼까요?` };
  }
  return { title: TITLE, body: '📅 이번 주도 수고했어요 · 한 주를 돌아볼까요?' };
}

module.exports = { focusEvents, focusStartMessage, focusCallMessage, focusLongMessage, focusCloseMessage, newVisits, mapMessage, TITLE, kstParts, addDays, prefsOf, checkMessage, activeOn, aliveOn, restOn, dueRemind, remindMessage, kungMessage, cleanRoutines, allDoneDays, weeklyMessage, todoMessage, dueTodosFor, dueTodoMessage, weekOf, proteinMessage, whenOf, dueAt, dueMorning, atMessage, missMessage };
