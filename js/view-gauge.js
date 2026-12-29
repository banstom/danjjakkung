/* 화면 그리기 — 단짝 성장판 (docs/gauge/spec.md). 값은 js/app-gauge.js 가 만들어 넘긴다. */
(function (root) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var G = NODE ? require('./gauge.js') : root.RT.gauge;
  var NAME = '단짝 성장판';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  var BACK = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  function day(s) { return Number(s.slice(5, 7)) + '월 ' + Number(s.slice(8, 10)) + '일'; }
  function short(s) { return Number(s.slice(5, 7)) + '/' + Number(s.slice(8, 10)); }
  function bar(title, act, label) {
    return '<div class="mbar"><button type="button" class="mbar__btn" data-act="' + act + '" aria-label="' + esc(label) + '">' + BACK + '</button><h1 class="mbar__title">' + esc(title) + '</h1></div>';
  }

  /** 전체 탭 입구 (가로 한 칸) — 수치는 쓰지 않는다 */
  function entry(m) {
    var line = m.off ? '저장 규칙 배포 뒤에 열려요' : m.workout ? m.workout : m.partnerDate ? m.pname + ' 님이 ' + day(m.partnerDate) + ' 기록을 보여 줬어요' : m.mineDate ? '내 마지막 기록 ' + day(m.mineDate) : '운동이 잘 되고 있는지 숫자로 남겨요';
    return '<button type="button" class="card afeat__card gg-entry" data-act="gg-open" aria-label="' + esc(NAME + ' · ' + line) + '"><span class="afeat__nm">' + NAME + '</span><span class="afeat__ds">' + esc(line) + '</span></button>';
  }

  /** 선 그림: lines = [{ name, cls, pts: [{ i, y }], label }], dates, zero(기준선 여부). y 는 0(아래)~1(위) */
  function chart(c) {
    var W = 320, H = 150, n = c.dates.length;
    function X(i) { return n < 2 ? W / 2 : 14 + i * (W - 28) / (n - 1); }
    function Y(y) { return 30 + (1 - y) * (H - 60); }
    var svg = (c.zero !== null ? '<path class="gg-zero" d="M0 ' + Y(c.zero).toFixed(1) + 'H' + W + '"/>' : '') + c.lines.map(function (l) {
      return '<path class="gg-line ' + l.cls + '" d="' + l.pts.map(function (p, j) { return (j ? 'L' : 'M') + X(p.i).toFixed(1) + ' ' + Y(p.y).toFixed(1); }).join('') + '"/>' +
        l.pts.map(function (p) { return '<rect class="gg-dot ' + l.cls + '" x="' + (X(p.i) - 4).toFixed(1) + '" y="' + (Y(p.y) - 4).toFixed(1) + '" width="8" height="8"/>'; }).join('');
    }).join('');
    return '<section class="card gg-chart"><h2 class="gg-h">' + esc(c.title) + '</h2>' +
      '<ul class="gg-legend">' + c.lines.map(function (l) { return '<li><i class="' + l.cls + '" aria-hidden="true"></i>' + esc(l.name) + ' <b>' + esc(l.label) + '</b></li>'; }).join('') + '</ul>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + svg + '</svg>' +
      '<div class="gg-ends"><span>' + esc(short(c.dates[0])) + ' 처음</span><span>' + esc(short(c.dates[n - 1])) + '</span></div></section>';
  }

  function mine(m) {
    var h = m.charts.map(chart).join('');
    h += '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-add">' + (m.hasToday ? '오늘 기록 고치기' : '오늘 기록하기') + '</button>';
    if (m.addInbody) h += '<button type="button" class="ghost-btn gg-more" data-act="gg-inbody">인바디 적기</button>'; // 한 번 적으면 「오늘 기록하기」에 같이 나온다
    if (!m.rows.length) return h + '<div class="card gg-empty"><p>첫 기록을 남기면, 다음부터 얼마나 달라졌는지 보여 줘요.</p></div>';
    h += '<h2 class="asec">내 지표</h2><div class="card gg-list">' + m.rows.map(function (r) {
      return '<div class="gg-row"><div class="gg-row__tx"><p class="gg-row__nm">' + esc(r.name) + ' <b>' + esc(r.val) + '</b></p>' + r.lines.map(function (l) { return '<p class="gg-row__ds">' + esc(l) + '</p>'; }).join('') + '</div>' +
        '<button type="button" class="gg-chip' + (r.on ? ' is-on' : '') + '" data-act="gg-share" aria-label="' + esc(r.name + ' ' + r.chip + ' · 공개 범위 바꾸기') + '">' + esc(r.chip) + '</button></div>';
    }).join('') + '</div>';
    h += '<h2 class="asec">지난 기록</h2><div class="card gg-list">' + m.days.map(function (d) {
      return '<button type="button" class="gg-day" data-act="gg-edit" data-v="' + esc(d.date) + '" aria-label="' + esc(day(d.date) + ' 기록 고치기') + '"><span>' + esc(day(d.date)) + '</span><small>' + esc(d.what) + '</small></button>';
    }).join('') + '</div>' + (m.more ? '<button type="button" class="ghost-btn gg-more" data-act="gg-more">지난 기록 더 보기</button>' : '');
    return h;
  }
  function theirs(m) {
    var h = m.charts.map(chart).join('');
    if (!m.rows.length) return h + '<div class="card gg-empty"><p>' + esc(m.pname) + ' 님이 보여 준 기록이 여기에 나와요.</p></div>';
    return h + '<div class="card gg-list">' + m.rows.map(function (r) {
      return '<div class="gg-row"><div class="gg-row__tx"><p class="gg-row__top"><span>' + esc(r.name) + '</span><small>' + esc(day(r.date)) + '</small></p><p class="gg-row__main">' + esc(r.main) + '</p>' + (r.more ? '<p class="gg-row__ds">' + esc(r.more) + '</p>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  /** 맨 위: 목표 (v97). 내 것은 여기서 바로 바꾼다 */
  function hero(m) {
    var me = m.who === 'me', goal = me ? m.mine.goal : m.theirs.goal;
    if (!me && !goal) return '';
    return '<section class="card gg-hero"><p class="gg-hero__lab">' + (me ? '내 목표' : esc(m.pname) + ' 님의 목표') + '</p><p class="gg-hero__tx' + (goal ? '' : ' is-empty') + '">' + esc(goal || '무엇을 이루고 싶나요?') + '</p>' +
      (me ? '<button type="button" class="text-btn" data-act="gg-setup">' + (goal ? '목표 · 지표 바꾸기' : '목표 적기') + '</button>' : '') + '</section>';
  }
  /** 처음 한 번: 이제 서로 보인다고 알리고 본인이 받아들인다. 그 전까지는 전에 고른 대로 */
  function notice(m) {
    return '<section class="card gg-confirm gg-open" role="region" aria-labelledby="gg-open-t"><h2 class="gg-h" id="gg-open-t">이제 서로의 성장판을 볼 수 있어요</h2><p>기록, 운동 체크, 단백질 칸이 ' + esc(m.pname) + ' 님에게 보이게 돼요. 전에 「나만」으로 둔 기록도 포함돼요. 가리고 싶은 것은 언제든 가릴 수 있어요.</p>' +
      '<div class="gg-two"><button type="button" class="ghost-btn" data-act="gg-share">가릴 것 고르기</button><button type="button" class="solid-btn" data-act="gg-open-all">모두 보여 주기</button></div></section>';
  }
  function whoSeg(m) {
    return '<div class="seg seg--full gg-who" role="group" aria-label="누구 기록">' + [['me', m.meName], ['partner', m.pname]].map(function (x) {
      return '<button type="button" class="seg__btn" data-act="gg-who" data-v="' + x[0] + '" aria-pressed="' + (m.who === x[0]) + '">' + esc(x[1]) + '</button>';
    }).join('') + '</div>';
  }
  function home(m) {
    var body = m.off ? '<div class="card gg-empty"><p>기록을 불러오지 못했어요 · 저장 규칙 배포 전이거나 연결이 끊겼어요</p></div>'
      : m.loading ? '<div class="card gg-empty" aria-busy="true"><p>불러오는 중…</p></div>' : m.who === 'me' ? mine(m.mine) : theirs(m.theirs);
    return '<div class="mscreen gg">' + bar(NAME, 'gg-close', '전체로 돌아가기') +
      whoSeg(m) + (m.off || m.loading ? '' : hero(m)) + (m.notice && !m.off && !m.loading ? notice(m) : '') + (m.plan || '') + body +
      (m.who === 'me' && !m.off && !m.loading && !m.notice ? '<button type="button" class="text-btn gg-del" data-act="gg-share">' + esc(m.pname) + ' 님에게 가릴 것 정하기</button>' : '') + '</div>';
  }

  /** 처음 · 바꾸기: 목표와 기록할 것 */
  function setup(m) {
    return '<div class="mscreen gg">' + bar(m.first ? NAME : '목표 · 지표', m.first ? 'gg-close' : 'gg-back', m.first ? '전체로 돌아가기' : '돌아가기') +
      (m.first ? whoSeg({ who: 'me', meName: m.meName, pname: m.pname }) + '<p class="gg-lead">어떤 운동을 했는지보다, 운동이 잘 되고 있는지를 숫자로 남기는 곳이에요. 내 목표에 맞는 것만 골라요.</p>' : '') +
      '<label class="field"><span class="field__label">내 목표 (' + esc(m.pname) + ' 님에게도 보여요)</span><input id="gg-goal" class="field__input" type="text" maxlength="' + G.GOAL_MAX + '" autocomplete="off" placeholder="예: 축구 더 잘하기" value="' + esc(m.goal) + '"></label>' + (m.first ? m.plan || '' : '') +
      '<p class="field__label gg-lab">기록할 것</p><div class="gg-picks">' + m.groups.map(function (g) {
        return '<button type="button" class="card gg-pick" data-act="gg-group" data-v="' + g.id + '" aria-pressed="' + g.on + '"><span class="gg-check" aria-hidden="true">' + (g.on ? '✓' : '') + '</span><span><b>' + esc(g.name) + '</b><small>' + esc(g.ds) + '</small></span></button>';
      }).join('') + '</div>' +
      '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-setup-save"' + (m.groups.some(function (g) { return g.on; }) ? '' : ' disabled') + '>' + (m.first ? '시작하기' : '저장') + '</button>' +
      (m.first ? '' : '<p class="gg-note">지표를 빼도 지난 기록은 지워지지 않아요.</p>') + '</div>';
  }

  function numField(id, label, last, value, unit, err, mode) {
    return '<label class="gg-in"><span class="gg-in__tx">' + esc(label) + (last ? '<small>' + esc(last) + '</small>' : '') + '</span>' +
      '<input id="gg-' + id + '" class="field__input" type="text" inputmode="' + (mode || 'decimal') + '" autocomplete="off" maxlength="6" value="' + esc(value) + '"' + (err ? ' aria-invalid="true" aria-describedby="gg-e-' + id + '"' : '') + '><span class="gg-in__u">' + esc(unit) + '</span></label>' +
      (err ? '<p id="gg-e-' + id + '" class="gg-err">' + esc(err) + '</p>' : '');
  }
  /** 적기 · 고치기 */
  function form(m) {
    var h = '<div class="mscreen gg">' + bar(m.edit ? '기록 고치기' : '기록하기', 'gg-back', '돌아가기') +
      '<label class="field"><span class="field__label">잰 날</span><input id="gg-date" class="field__input" type="date" value="' + esc(m.date) + '" max="' + esc(m.today) + '"></label>';
    if (m.tape) h += '<section class="card gg-sec"><div class="gg-sec__h"><h2 class="gg-h">줄자</h2><div class="seg seg--mini" role="group" aria-label="단위">' + [['in', '인치'], ['cm', 'cm']].map(function (u) {
      return '<button type="button" class="seg__btn" data-act="gg-unit" data-v="' + u[0] + '" aria-pressed="' + (m.unit === u[0]) + '">' + u[1] + '</button>';
    }).join('') + '</div></div>' + m.tape.map(function (f) { return numField(f.k, f.name, f.last, f.v, m.unit === 'cm' ? 'cm' : '인치', f.err); }).join('') + '<p class="gg-note">같은 자리에서 두 번 재서 평균을 적으면 더 정확해요.</p></section>';
    if (m.inbody) h += '<section class="card gg-sec"><h2 class="gg-h">인바디</h2><p class="gg-note">잰 날에만 적어요.</p>' + m.inbody.map(function (f) { return numField(f.k, f.name, f.last, f.v, f.unit, f.err); }).join('') + '</section>';
    if (m.shot) h += '<section class="card gg-sec"><h2 class="gg-h">슈팅 성공률</h2>' + numField('tries', '찬 개수', '', m.shot.tries, '개', m.shot.errTries, 'numeric') + numField('made', '들어간 개수', m.shot.last, m.shot.made, '개', m.shot.errMade, 'numeric') +
      '<p class="gg-note">늘 같은 자리에서 같은 발로 차야 지난번과 비교할 수 있어요.</p></section>';
    return h + '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-save">저장하기</button><p class="gg-note gg-note--c">' + (m.open ? '저장하면 ' + esc(m.pname) + ' 님에게도 보여요. 가려 둔 것은 안 보여요.' : '저장해도 아직 나만 볼 수 있어요.') + '</p>' +
      (m.edit ? (m.confirm ? '<div class="card gg-confirm" role="alertdialog" aria-labelledby="gg-del-t"><p id="gg-del-t">이 날 기록을 지울까요? 되돌릴 수 없어요.</p><div class="gg-two"><button type="button" class="ghost-btn" data-act="gg-del-no">그대로 두기</button><button type="button" class="ghost-btn gg-warn" data-act="gg-del-yes">지우기</button></div></div>'
        : '<button type="button" class="text-btn text-btn--warn gg-del" data-act="gg-del">이 날 기록 지우기</button>') : '') + '</div>';
  }

  /** 가릴 것 정하기 */
  function share(m) {
    var L = { no: '가리기', pct: '변화만', val: '모두' };
    return '<div class="mscreen gg">' + bar('가릴 것 정하기', 'gg-back', '돌아가기') + '<p class="gg-lead">' + esc(m.pname) + ' 님에게 가리고 싶은 것만 바꿔요. 다음 기록에도 그대로 이어져요.</p>' +
      '<div class="card gg-list">' + m.rows.map(function (r) {
        return '<div class="gg-sh"><p class="gg-row__top"><span>' + esc(r.name) + (r.date ? ' <small>' + esc(day(r.date)) + '</small>' : '') + '</span><b>' + esc(r.val) + '</b></p>' +
          '<div class="seg seg--full" role="group" aria-label="' + esc(r.name + ' 공개 범위') + '">' + (r.plus ? ['pct', 'val'] : G.MODES).map(function (o) {
            return '<button type="button" class="seg__btn" data-act="gg-mode" data-v="' + r.k + ':' + o + '" aria-pressed="' + (r.mode === o) + '">' + (r.plus && o === 'pct' ? '다 한 날만' : L[o]) + '</button>';
          }).join('') + '</div><p class="gg-row__ds">' + esc(r.preview) + '</p></div>';
      }).join('') + '</div>' +
      '<p class="gg-note">가린 것은 상대 화면에서 빠지고, 가렸다는 표시도 나오지 않아요. 이미 본 수치는 기억할 수 있어요.</p>' +
      '<button type="button" class="ghost-btn gg-more" data-act="gg-peek">' + esc(m.pname) + ' 님에게는 이렇게 보여요</button>' +
      '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-share-save">이대로 저장하기</button>' +
      '<button type="button" class="ghost-btn gg-more" data-act="gg-private">모두 가리기</button></div>';
  }

  /** 상대에게는 이렇게 보여요 (미리보기). 짝꿍 탭과 같은 조각을 쓰고, 눌리는 것은 아래 두 단추뿐 */
  function peek(m) {
    return '<div class="mscreen gg">' + bar(m.pname + ' 님 화면 미리보기', 'gg-back', '가릴 것 정하기로 돌아가기') + '<p class="gg-lead">지금 고른 대로 저장하면 ' + esc(m.pname) + ' 님에게 이렇게 보여요.</p>' +
      hero({ who: 'partner', pname: m.myName, theirs: m.theirs }) + m.workout + m.protein + theirs(m.theirs) +
      (m.workout ? '<p class="gg-note">운동 계획의 내용은 가리기와 상관없이 읽을 수 있어요.</p>' : '') + (m.inch ? '<p class="gg-note">둘레 단위는 ' + esc(m.pname) + ' 님이 고른 인치나 cm로 보여요.</p>' : '') +
      '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-share-save">이대로 저장하기</button><button type="button" class="ghost-btn gg-more" data-act="gg-back">더 고치기</button></div>';
  }

  var api = { NAME: NAME, esc: esc, bar: bar, day: day, entry: entry, home: home, setup: setup, form: form, share: share, peek: peek };
  root.RT = root.RT || {};
  root.RT.viewGauge = api;
  if (NODE) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
