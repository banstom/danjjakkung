/* 단짝 성장판 · 단백질 칸 (docs/gauge/protein.md) — 계산과 그리기. 화면 상태는 js/app-protein.js.
   한 칸 = 약 20g. 목표 칸을 채우면 그날은 끝이고, 그 뒤 한 칸은 덤. 몸무게는 받지도 저장하지도 않는다. */
(function (root) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var D = NODE ? require('./dates.js') : root.RT.dates;
  var GRAM = 20, MIN = 3, MAX = 9, WEEK_OK = 5;
  var DAYS = ['월', '화', '수', '목', '금', '토', '일'], NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
  var FOODS = [['고기 · 생선', '손바닥만큼 (약 100g)'], ['달걀', '3개'], ['두부', '4분의 3모 (약 230g)'], ['셰이크', '한 잔 (파우더 한 스쿱)'], ['요거트', '그릭요거트 150g + 파우더 반 스쿱']];

  function isInt(n, a, b) { return typeof n === 'number' && n % 1 === 0 && n >= a && n <= b; }
  /** 처음 목표 (둘이 쓰는 앱이라 이름으로): 바꾸면 저장된 값이 이긴다 */
  function goalOf(d, name) { return d && isInt(d.goal, MIN, MAX) ? d.goal : String(name || '').indexOf('준민') >= 0 ? 6 : 4; }
  function weekOf(key) { var n = D.parse(key), t = (D.parts(n).w + 6) % 7; return { monday: D.toKey(n - t), t: t }; }
  /** 한 주 기록 → 요일마다 칸 수 7개 */
  function week(d) { return DAYS.map(function (_, i) { var x = d && d.n && d.n[i]; return isInt(x, 0, MAX + 1) ? x : 0; }); }
  /** i 번째 칸을 눌렀을 때의 칸 수. 거기까지 채우고, 마지막 칸을 다시 누르면 하나 뺀다. 덤 칸은 목표를 채운 뒤에만 */
  function tap(n, i, goal) {
    if (!isInt(i, 1, goal + 1) || (i === goal + 1 && n < goal)) return n;
    return i === n || (i === goal + 1 && n > goal) ? i - 1 : i;
  }
  /** 짝꿍에게 가는 값: 다 채운 날짜와 덤 여부만. 덜 채웠으면 빈칸 */
  function share(n, goal, key) { return n >= goal ? { date: key, plus: n > goal } : { date: '', plus: false }; }
  function shareText(s, key) { return s && s.date === key ? '오늘 단백질 다 채웠어요' + (s.plus ? ' +1' : '') : ''; }

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function line(n, goal, train) {
    if (n > goal) return '덤까지 챙겼어요!';
    if (n === goal) return '오늘 단백질을 다 채웠어요!' + (train ? ' 운동한 날은 한 칸 더 좋아요.' : '');
    return n ? NUM[goal - n] + ' 칸 남았어요. 먹을 때마다 한 칸씩 눌러요.' : '고기 손바닥만큼이 한 칸이에요. 먹고 눌러요.';
  }
  function cellsHtml(n, g, act) {
    var total = g + 1, cells = '';
    for (var i = 1; i <= total; i++) {
      var plus = i === total, on = plus ? n > g : i <= n;
      cells += '<button type="button" class="' + (plus ? 'is-plus' : '') + '" data-act="' + act + '" data-v="' + i + '" aria-pressed="' + on + '"' + (plus && n < g ? ' disabled' : '') + ' aria-label="' + (plus ? '덤 한 칸' : i + '번째 칸') + ', ' + i * GRAM + 'g"><b aria-hidden="true">' + (on ? '✓' : plus ? '+1' : '') + '</b><small>' + (plus ? '덤' : i * GRAM + 'g') + '</small></button>';
    }
    return '<div class="pr-cells" role="group" aria-label="단백질 칸" style="--n:' + (total <= 5 ? total : Math.ceil(total / 2)) + '">' + cells + '</div>';
  }
  function head(title, n, g, ds) {
    return '<div class="pr-top"><h2 class="pl-h">' + esc(title) + '</h2><p class="pr-n"><b>' + n * GRAM + 'g</b> <small>/ ' + g * GRAM + 'g</small></p></div><p class="pl-ds" role="status">' + esc(ds) + '</p>';
  }
  /** m = { week, t, goal, train, more(자세히 펼침), fixed(늘 펼침) } */
  function card(m) {
    var g = m.goal, n = m.week[m.t];
    var h = '<section class="card pr">' + head('오늘 단백질', n, g, line(n, g, m.train)) + cellsHtml(n, g, 'gg-r-tap') + '<div class="pr-links">' +
      (m.fixed ? '' : '<button type="button" class="text-btn pr-more" data-act="gg-r-more" aria-expanded="' + !!m.more + '">' + (m.more ? '접기' : '한 칸은 얼마큼? · 이번 주') + '</button>') +
      '<button type="button" class="text-btn pr-more" data-act="gg-r-hist">지난 기록</button></div>';
    if (m.more || m.fixed) {
      var ok = m.week.filter(function (x) { return x >= g; }).length;
      h += '<p class="pl-ds pr-week">' + (ok >= WEEK_OK ? '이번 주 ' + ok + '일 채웠어요. 성공이에요!' : '이번 주 ' + ok + '일 채웠어요. ' + WEEK_OK + '일이면 성공이에요.') + '</p>' +
        '<span class="pl-mini" aria-hidden="true">' + DAYS.map(function (d, i) { return '<span class="' + (m.week[i] >= g ? 'is-on' : '') + '">' + d + '<br>' + (m.week[i] >= g ? '✓' : '·') + '</span>'; }).join('') + '</span>' +
        '<h3 class="pr-h">한 칸은 이만큼 (약 ' + GRAM + 'g)</h3>' + FOODS.map(function (f) { return '<div class="pl-meal"><b>' + f[0] + '</b><span>' + f[1] + '</span></div>'; }).join('') +
        '<div class="pr-goal"><span>하루 목표 ' + g + '칸 · ' + g * GRAM + 'g</span><button type="button" class="gg-chip" data-act="gg-r-goal" data-v="-1" aria-label="목표 한 칸 줄이기"' + (g <= MIN ? ' disabled' : '') + '>−</button><button type="button" class="gg-chip" data-act="gg-r-goal" data-v="1" aria-label="목표 한 칸 늘리기"' + (g >= MAX ? ' disabled' : '') + '>＋</button></div>';
    }
    return h + '</section>';
  }

  // ── 지난 기록 ──
  function md(key) { return Number(key.slice(5, 7)) + '월 ' + Number(key.slice(8, 10)) + '일'; }
  function addDays(key, n) { return D.toKey(D.parse(key) + n); }
  /** 고른 날의 기록 고치기 + 주마다 7칸. m = { today, sel, goal, weeks: { 월요일: [칸 수 7개] }, shown(보일 주 수), loading } */
  function history(m) {
    var g = m.goal, w = weekOf(m.sel), n = (m.weeks[w.monday] || week(null))[w.t], now = weekOf(m.today).monday, h = '';
    h += '<section class="card pr">' + head(m.sel === m.today ? '오늘' : md(m.sel) + ' ' + DAYS[w.t] + '요일', n, g, n > g ? '덤까지 챙긴 날이에요.' : n === g ? '다 채운 날이에요.' : n ? '먹은 만큼 칸을 눌러 고쳐요.' : '기록이 없어요. 먹은 만큼 눌러요.') + cellsHtml(n, g, 'gg-r-dtap') + '</section>' +
      '<p class="gg-note">날짜를 누르면 위에서 그날 기록을 고칠 수 있어요. 숫자는 g이에요.</p>';
    for (var i = 0; i < m.shown; i++) {
      var mon = addDays(now, -7 * i), list = m.weeks[mon] || week(null), ok = list.filter(function (x) { return x >= g; }).length;
      h += '<section class="card pr-wk"><div class="pr-top"><h2 class="gg-h">' + (i === 0 ? '이번 주' : i === 1 ? '지난주' : esc(md(mon)) + ' ~ ' + esc(md(addDays(mon, 6)))) + '</h2><p class="pr-n"><small>' + (ok ? ok + '일 채웠어요' : '') + '</small></p></div><div class="pr-days">' + list.map(function (x, t) {
        var key = addDays(mon, t), later = key > m.today;
        return '<button type="button" class="' + (x >= g ? 'is-ok' : '') + '" data-act="gg-r-day" data-v="' + key + '" aria-pressed="' + (key === m.sel) + '"' + (later ? ' disabled' : '') + ' aria-label="' + md(key) + ' ' + DAYS[t] + '요일, ' + (x ? x * GRAM + 'g' + (x >= g ? ', 다 채움' : '') : '기록 없음') + '"><small>' + DAYS[t] + '<br>' + Number(key.slice(8, 10)) + '</small><b>' + (x ? x * GRAM : '·') + '</b></button>';
      }).join('') + '</div></section>';
    }
    return h + '<button type="button" class="ghost-btn gg-more" data-act="gg-r-older">더 지난 기록 보기</button>';
  }

  /** 짝꿍 칸: 보기만. x = { n, goal } */
  function readCard(x) {
    var g = isInt(x.goal, MIN, MAX) ? x.goal : 4, n = isInt(x.n, 0, MAX + 1) ? x.n : 0, h = '';
    for (var i = 1; i <= g + (n > g ? 1 : 0); i++) h += '<span class="' + (i <= n ? 'is-on' : '') + '">' + (i <= n ? '✓' : '·') + '</span>';
    return '<section class="card pr"><div class="pr-top"><h2 class="pl-h">오늘 단백질</h2><p class="pr-n"><b>' + n * GRAM + 'g</b> <small>/ ' + g * GRAM + 'g</small></p></div>' + (n >= g ? '<p class="pl-ds">다 채웠어요' + (n > g ? ' +1' : '') + '</p>' : '') +
      '<span class="pl-mini pr-read" aria-hidden="true">' + h + '</span></section>';
  }

  var api = { GRAM: GRAM, MIN: MIN, MAX: MAX, goalOf: goalOf, weekOf: weekOf, week: week, tap: tap, share: share, shareText: shareText, card: card, history: history, addDays: addDays, readCard: readCard };
  root.RT = root.RT || {};
  root.RT.protein = api;
  if (NODE) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
