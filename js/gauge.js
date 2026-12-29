/* 단짝 성장판 (docs/gauge/spec.md, 코드 이름 gauge) — 계산만. 화면 · 저장소와 무관한 순수 함수.
   기록 하나 = 하루: { date: 'YYYY-MM-DD', v: { waist, hip(cm), smm, fat, wt(kg), pbf(%), made, tries(개) } }
   공개 값 하나 = { mode: 'pct' | 'val', date, start, last, val?, tries?, h? } — start · last 는 이미 계산한 변화(숫자)라 원래 수치를 담지 않는다. */
(function (root) {
  'use strict';
  var CM = 2.54;
  // eps: 이보다 작게 달라지면 지난번과 「거의 그대로」 (줄자는 1cm, 인바디는 하루 사이에도 흔들리는 만큼)
  var METRICS = [
    { k: 'waist', name: '허리둘레', group: 'tape', unit: 'cm', eps: 1, min: 40, max: 200 },
    { k: 'hip', name: '엉덩이둘레', group: 'tape', unit: 'cm', eps: 1, min: 50, max: 200 },
    { k: 'smm', name: '골격근량', group: 'inbody', unit: 'kg', eps: 0.3, min: 5, max: 80 },
    { k: 'fat', name: '체지방량', group: 'inbody', unit: 'kg', eps: 0.5, min: 1, max: 150 },
    { k: 'pbf', name: '체지방률', group: 'inbody', unit: '%', pp: true, eps: 0.6, min: 2, max: 70 },
    { k: 'wt', name: '몸무게', group: 'inbody', unit: 'kg', eps: 0.5, min: 25, max: 250 },
    { k: 'shot', name: '슈팅 성공률', group: 'shot', unit: '%', pp: true, eps: 0.05 }
  ];
  var GROUPS = [
    { id: 'tape', name: '줄자', ds: '허리둘레 · 엉덩이둘레' },
    { id: 'inbody', name: '인바디', ds: '골격근량 · 체지방량 · 체지방률 · 몸무게' },
    { id: 'shot', name: '슈팅 성공률', ds: '10개 찼을 때 몇 개 들어가는지' }
  ];
  var MODES = ['no', 'pct', 'val'];
  var PLUS = ['workout', 'protein']; // 수치가 아닌 것: 'val' 모두 · 'pct' 다 한 날만
  var MAX_TRIES = 200, GOAL_MAX = 30, RECENT = 5, HISTORY = 24;

  /** 그 사람에게 맞는 묶음 (둘이 쓰는 앱이라 이름으로 나눔): 다진 = 줄자 · 인바디, 준민 = 슈팅 · 인바디(v96). 한쪽 이름만 알아봐도 되고, 둘 다 모르면 셋 다 */
  function groupsFor(name, other) {
    function has(s, w) { return String(s || '').indexOf(w) >= 0; }
    if (has(name, '다진')) return ['tape', 'inbody'];
    if (has(name, '준민')) return ['shot', 'inbody'];
    return has(other, '준민') ? ['tape', 'inbody'] : has(other, '다진') ? ['shot', 'inbody'] : ['tape', 'inbody', 'shot'];
  }
  function metric(k) { return METRICS.filter(function (m) { return m.k === k; })[0] || null; }
  function r1(n) { return Math.round(n * 10) / 10; }
  function isNum(n) { return typeof n === 'number' && isFinite(n); }

  /** 저장된 설정 → 빈칸을 채운 설정. open = 「서로 보기」를 본인이 받아들였는지 (v97). 그 전에는 고르지 않은 것을 보여 주지 않는다 */
  function settings(d) {
    d = d || {};
    var modes = {}, open = d.open === true;
    METRICS.forEach(function (m) { var x = d.modes && d.modes[m.k]; modes[m.k] = MODES.indexOf(x) >= 0 ? x : open ? 'val' : 'no'; });
    PLUS.forEach(function (k) { modes[k] = !open || (d.modes && d.modes[k] === 'pct') ? 'pct' : 'val'; });
    return { groups: GROUPS.map(function (g) { return g.id; }).filter(function (id) { return Array.isArray(d.groups) && d.groups.indexOf(id) >= 0; }),
      unit: d.unit === 'cm' ? 'cm' : 'in', goal: typeof d.goal === 'string' ? d.goal : '', modes: modes, open: open };
  }
  /** 「서로 보기」를 받아들일 때의 공개 범위: 모두 보이게. 전에 「변화만」으로 고른 것은 그대로 */
  function openModes(modes) {
    var out = {};
    METRICS.forEach(function (m) { out[m.k] = modes[m.k] === 'pct' ? 'pct' : 'val'; });
    PLUS.forEach(function (k) { out[k] = 'val'; });
    return out;
  }
  /** 기록 하나에서 지표 값 (없으면 null). 슈팅은 성공률(%) */
  function valueOf(log, k) {
    var v = (log && log.v) || {};
    if (k === 'shot') return isNum(v.made) && v.tries > 0 ? v.made / v.tries * 100 : null;
    return isNum(v[k]) ? v[k] : null;
  }
  /** 그 지표가 적힌 기록만, 옛날 → 최근 */
  function series(logs, k) {
    return (logs || []).filter(function (l) { return valueOf(l, k) !== null; }).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; })
      .map(function (l) { return { date: l.date, x: valueOf(l, k), made: l.v.made, tries: l.v.tries }; });
  }
  function diff(m, a, b) { return r1(m.pp ? b - a : (b - a) / a * 100); }
  /** date 까지의 변화: { start, last } — 비교할 앞 기록이 없으면 null, 지난번과 거의 같으면 last = 0 */
  function change(m, list, date) {
    var i = list.map(function (p) { return p.date; }).indexOf(date);
    if (i < 1) return { start: null, last: null };
    var raw = list[i].x - list[i - 1].x;
    return { start: diff(m, list[0].x, list[i].x), last: Math.abs(raw) < m.eps ? 0 : diff(m, list[i - 1].x, list[i].x) };
  }
  /** 최근 5번을 합친 슈팅 성공률 (두 번부터) */
  function recentShot(list) {
    var r = list.slice(-RECENT); if (r.length < 2) return null;
    var made = 0, tries = 0;
    r.forEach(function (p) { made += p.made; tries += p.tries; });
    return { n: r.length, made: made, tries: tries, pct: Math.round(made / tries * 100) };
  }

  // ── 공개 ──
  /** 그림에 쓸 점들. 줄자는 처음과 비교한 %만(원래 수치 없음), 슈팅은 성공률 */
  function history(k, list) {
    return list.map(function (p) { return { d: p.date, y: k === 'shot' ? r1(p.x) : r1((p.x / list[0].x - 1) * 100) }; }).slice(-HISTORY);
  }
  /** 기록 하나 → 공개 문서에 넣을 값. 변화율만이면 수치(val)를 넣지 않는다 */
  function shareItem(logs, k, date, mode) {
    var m = metric(k), list = series(logs, k), p = list.filter(function (x) { return x.date === date; })[0];
    if (!m || !p || (mode !== 'pct' && mode !== 'val')) return null;
    var c = change(m, list, date), it = { mode: mode, date: date, start: c.start, last: c.last };
    if (mode === 'val') { it.val = k === 'shot' ? p.made : r1(p.x); if (k === 'shot') it.tries = p.tries; }
    if (m.group === 'tape' || (k === 'shot' && mode === 'val')) it.h = history(k, list);
    return it;
  }
  /** 기록 모두와 공개 범위 → 공개 값 모음. 지표마다 가장 최근 기록. 가린 지표는 아예 넣지 않는다 */
  function build(logs, modes, groups) {
    var out = {};
    METRICS.forEach(function (m) {
      if (groups.indexOf(m.group) < 0) return;
      var list = series(logs, m.k), it = list.length ? shareItem(logs, m.k, list[list.length - 1].date, modes[m.k]) : null;
      if (it) out[m.k] = it;
    });
    return out;
  }

  // ── 글 ──
  function num(k, x, unit) {
    var m = metric(k);
    if (m.group === 'tape' && unit !== 'cm') return (x / CM).toFixed(1) + ' 인치';
    return m.unit === '%' ? x.toFixed(1) + '%' : x.toFixed(1) + ' ' + m.unit;
  }
  function moved(k, d) { return (k === 'shot' ? String(Math.abs(d)) : Math.abs(d).toFixed(1)) + (metric(k).pp ? '%p ' : '% ') + (k === 'shot' ? (d > 0 ? '올랐어요' : '내렸어요') : (d > 0 ? '늘었어요' : '줄었어요')); }
  function startText(k, d) { return d === null || d === undefined ? '첫 기록이에요' : d === 0 ? '처음과 같아요' : '처음보다 ' + moved(k, d); }
  function lastText(k, d) { return d === null || d === undefined ? '' : d === 0 ? (k === 'shot' ? '지난번과 같아요' : '지난번과 거의 그대로예요') : '지난번보다 ' + moved(k, d); }
  function shotText(made, tries) { return tries + '개 중 ' + made + '개'; }
  /** 공개 값 → 상대 화면 글 { main, more } */
  function itemText(k, it, unit) {
    var s = startText(k, it.start), l = lastText(k, it.last);
    if (it.mode !== 'val') return { main: s, more: l };
    return { main: k === 'shot' ? shotText(it.val, it.tries) : num(k, it.val, unit), more: [s, l].filter(Boolean).join(' · ') };
  }

  // ── 적기 ── 줄자는 고른 단위로 적고 cm 로 저장
  function toInput(k, log, unit) {
    var v = (log && log.v) || {}, x = v[k];
    if (!isNum(x)) return '';
    if (k === 'made' || k === 'tries') return String(x);
    return ((k === 'waist' || k === 'hip') && unit !== 'cm' ? x / CM : x).toFixed(1);
  }
  function parse(s) { var t = String(s == null ? '' : s).trim().replace(',', '.'); return t === '' ? null : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; }
  /** 줄자 칸의 단위 바꾸기 (못 읽는 글은 그대로) */
  function convert(s, to) { var n = parse(s); return n === null || !isNum(n) ? s : (to === 'cm' ? n * CM : n / CM).toFixed(1); }
  /**
   * 입력칸 → 저장할 값 { v, errors: { 칸: 글 }, empty }. 보이는 묶음(groups)만 읽고, 숨긴 묶음의 옛 값(prev)은 남긴다.
   * 고치지 않은 칸은 옛 값 그대로 (인치 ↔ cm 를 오가며 조금씩 달라지지 않게).
   */
  function read(f, unit, groups, prev) {
    var v = {}, errors = {}, old = (prev && prev.v) || {};
    METRICS.forEach(function (m) {
      if (m.k === 'shot') return;
      if (groups.indexOf(m.group) < 0) { if (isNum(old[m.k])) v[m.k] = old[m.k]; return; }
      if (isNum(old[m.k]) && f[m.k] === toInput(m.k, prev, unit)) { v[m.k] = old[m.k]; return; }
      var n = parse(f[m.k]);
      if (n === null) return;
      if (isNum(n) && m.group === 'tape' && unit !== 'cm') n = n * CM;
      if (!isNum(n) || n < m.min || n > m.max) { errors[m.k] = m.name + ' 숫자를 다시 확인해 주세요'; return; }
      v[m.k] = Math.round(n * 100) / 100;
    });
    if (groups.indexOf('shot') < 0) { if (isNum(old.made)) { v.made = old.made; v.tries = old.tries; } } else {
      var made = parse(f.made), tries = parse(f.tries);
      if (made !== null) {
        if (!(tries >= 1 && tries <= MAX_TRIES) || tries % 1) errors.tries = '찬 개수는 1~' + MAX_TRIES + '개로 적어 주세요';
        else if (!(made >= 0 && made <= tries) || made % 1) errors.made = '넣은 개수는 0~' + tries + '개로 적어 주세요';
        else { v.made = made; v.tries = tries; }
      }
    }
    return { v: v, errors: errors, empty: !Object.keys(v).length };
  }

  var api = { METRICS: METRICS, GROUPS: GROUPS, MODES: MODES, GOAL_MAX: GOAL_MAX, groupsFor: groupsFor, metric: metric, settings: settings, valueOf: valueOf, series: series, change: change, recentShot: recentShot,
    shareItem: shareItem, history: history, build: build, openModes: openModes, num: num, startText: startText, lastText: lastText, shotText: shotText, itemText: itemText,
    toInput: toInput, convert: convert, read: read };
  root.RT = root.RT || {};
  root.RT.gauge = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
