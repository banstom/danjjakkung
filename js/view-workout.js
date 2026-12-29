/* 화면 그리기 — 단짝 성장판 · 운동 계획 (docs/gauge/workout.md). 값은 js/app-workout.js 가 만들어 넘긴다. */
(function (root) {
  'use strict';
  var NODE = typeof module !== 'undefined' && module.exports;
  var W = NODE ? require('./workout.js') : root.RT.workout;
  var G = NODE ? require('./view-gauge.js') : root.RT.viewGauge;
  var esc = G.esc, NAME = '운동 계획';

  function btn(cls, act, text, v, more) { return '<button type="button" class="' + cls + '" data-act="gg-p-' + act + '"' + (v === undefined || v === null ? '' : ' data-v="' + esc(v) + '"') + (more || '') + '>' + text + '</button>'; }
  function top(title, ds) { return '<div class="pl-top"><h2 class="pl-h">' + esc(title) + '</h2>' + (ds ? '<p class="pl-ds">' + esc(ds) + '</p>' : '') + '</div>'; }

  function miniWeek(cells) {
    return cells ? '<span class="pl-mini" aria-hidden="true">' + cells.map(function (c) {
      return '<span class="' + (c.today ? 'is-on' : '') + '">' + c.name + '<br>' + (c.done ? '✓' : c.letter ? c.letter : c.cardio ? '<i>유산소</i>' : '·') + '</span>';
    }).join('') + '</span>' : '';
  }
  /** 성장판 홈의 계획 카드 */
  function card(m) {
    var mini = miniWeek(m.cells);
    var h = '<b>' + esc(m.title) + '</b>' + (m.ds ? '<span class="pl-ds">' + esc(m.ds) + '</span>' : '') + mini;
    return m.read ? '<section class="card pl-card pl-card--read">' + h + '</section>' : btn('card pl-card', 'open', h + '<span class="pl-go">' + esc(m.go) + ' ›</span>');
  }
  /** 앱 첫 화면 한 줄 */
  function band(text) { return btn('pl-band', 'band', '<span>' + esc(text) + '</span><b>계획 보기</b>'); }

  function row(act, v, x, on, off) {
    var inner = '<span class="gg-check" aria-hidden="true">' + (on ? '✓' : '') + '</span><span class="pl-tx"><span class="pl-nm"><span>' + esc(x.n) + '</span>' + (x.s ? '<b>' + esc(x.s) + '</b>' : '') + '</span>' + (x.c ? '<span class="pl-ds">' + esc(x.c) + '</span>' : '') + '</span>';
    return btn('pl-row', act, inner, v, ' aria-pressed="' + !!on + '"' + (off ? ' disabled' : ''));
  }
  function plain(x) { return '<div class="pl-row pl-row--plain"><span class="pl-tx"><span class="pl-nm"><span>' + esc(x.n) + '</span>' + (x.s ? '<b>' + esc(x.s) + '</b>' : '') + '</span>' + (x.c ? '<span class="pl-ds">' + esc(x.c) + '</span>' : '') + '</span></div>'; }
  function box(head, rows, cls) { return '<section class="card gg-list' + (cls ? ' ' + cls : '') + '">' + head + rows + '</section>'; }
  function choice(o) {
    return btn('gg-day', 'move', '<span>' + esc(o.name) + (o.rec ? ' <span class="pl-rec">추천</span>' : '') + (o.ds ? '<span class="pl-ds">' + esc(o.ds) + '</span>' : '') + '</span><span aria-hidden="true">›</span>', o.id);
  }

  function week(cells, day) {
    return '<div class="pl-week" role="group" aria-label="요일">' + cells.map(function (c) {
      var what = c.letter ? '웨이트 ' + c.letter : c.cardio ? '유산소' : c.out ? '계획 기간 아님' : '쉬는 날';
      return btn(c.letter || c.cardio ? '' : 'is-rest', 'day', '<small>' + c.name + '</small><b' + (c.cardio ? ' class="is-long"' : '') + '>' + (c.letter || (c.cardio ? '유산소' : '·')) + '</b><small>' + (c.done ? '✓' : c.today ? '오늘' : '&nbsp;') + '</small>', c.d,
        ' aria-pressed="' + (c.d === day) + '" aria-label="' + c.name + '요일 ' + what + (c.done ? ' 완료' : '') + (c.today ? ' 오늘' : '') + '"');
    }).join('') + '</div>';
  }
  /** 내 한 주 */
  function work(m) {
    var h = week(m.cells, m.day), d = m.d;
    if (m.miss) h += box(top(m.miss.title, '언제 할지 골라요. 안 고르면 ' + m.miss.auto + '.'), m.miss.options.map(choice).join('') + m.miss.did.map(function (x) { return btn('gg-day', 'did', '<span>' + esc(x.name) + '<span class="pl-ds">체크만 깜빡했을 때</span></span><span aria-hidden="true">›</span>', x.l); }).join(''), 'pl-ask');
    else if (m.tip) h += '<div class="gg-tip pl-tip"><span>' + esc(m.tip) + '</span>' + (m.canUndo ? btn('text-btn', 'undo', '되돌리기') : '') + '</div>';
    if (d.out) h += '<section class="card gg-empty"><h2 class="pl-h">' + esc(d.name) + '요일</h2><p>' + esc(m.period) + '</p></section>';
    else if (d.letter) {
      h += box(top(d.name + '요일 · 웨이트 ' + d.letter, d.note), d.rows.map(function (x) { return row('check', d.letter + ':' + x.id, x, x.on, d.future); }).join(''));
      if (d.ask) h += box(top('웨이트 ' + d.letter + '는 언제 할까요?', '코어도 쉬고 싶으면 쉬어도 돼요.'), d.ask.map(choice).join(''), 'pl-ask') + btn('text-btn gg-del', 'ask', '그냥 오늘 할래요');
      else if (d.rest) h += btn('ghost-btn gg-more pl-rest', 'ask', '오늘은 쉬어요');
      else if (d.stop) h += btn('ghost-btn gg-more pl-rest', 'stop', '오늘은 여기까지 할래요');
      else if (d.resume) h += btn('ghost-btn gg-more pl-rest', 'resume', '이어서 할래요');
      if (d.pull) h += btn('ghost-btn gg-more pl-rest', 'pull', '오늘 할래요', d.letter);
      if (d.sunday) h += '<p class="gg-note">일요일에 웨이트를 하면 다음 날 월요일 A와 이어져요. 많이 뻐근하면 A는 화요일에 해요.</p>';
    } else if (!d.cardio) h += '<section class="card gg-empty"><h2 class="pl-h">' + esc(d.name) + '요일 · ' + (d.missed ? '못 한 날' : '쉬는 날') + '</h2><p>' + esc(d.missed ? d.missed + '를 못 했어요. ' + (d.gone ? '괜찮아요, 다음 주에 다시 해요.' : '괜찮아요, 이번 주 안에 채우면 돼요.') : m.hasCore ? '코어만 가볍게 해요.' : '푹 쉬어요.') + '</p></section>';
    if (d.left) h += '<div class="gg-tip pl-tip"><span>웨이트 ' + esc(d.left.l) + '가 남았어요. ' + esc(d.left.text) + '</span>' + (d.left.pull ? btn('text-btn', 'pull', '오늘 할래요', d.left.l) : '') + '</div>';
    if (d.cardio) h += box(top(d.cardio.title, d.cardio.ds), d.cardio.rows.map(function (x) { return row('cardio', x.id, x, x.on, d.cardio.off); }).join(''));
    if (m.hasCore && !d.out) h += '<h2 class="asec">' + esc(W.KINDS.core) + '</h2>' + box('', d.core.map(function (x) { return row('core', x.id, x, x.on, d.future); }).join(''));
    return h;
  }
  /** 짝꿍이 볼 때: 계획과 이번 주에 한 날 (가렸으면 계획만) */
  function read(m) {
    return (m.doneToday ? '<p class="gg-tip">오늘 운동 완료</p>' : '') + (m.cells ? '<section class="card pl-card pl-card--read"><b>이번 주</b>' + miniWeek(m.cells) + '</section>' : '') + m.lists.map(function (x) { return box(top(x.title, x.ds), x.items.map(plain).join('')); }).join('');
  }
  function notes(secs, empty) {
    if (!secs.length) return '<section class="card gg-empty"><p>' + esc(empty) + '</p></section>';
    return secs.map(function (s) {
      return (s.t ? '<h2 class="asec">' + esc(s.t) + '</h2>' : '') + box('', s.items.map(function (x) { return x.c ? '<div class="pl-meal"><b>' + esc(x.n) + '</b><span>' + esc(x.c) + '</span></div>' : '<p class="pl-para">' + esc(x.n) + '</p>'; }).join(''));
    }).join('');
  }
  /** 인바디: 마지막으로 잰 값과 적기 */
  function inbody(m) {
    return '<h2 class="asec">인바디' + (m.date ? ' · ' + Number(m.date.slice(5, 7)) + '월 ' + Number(m.date.slice(8, 10)) + '일' : '') + '</h2>' + box('', m.rows.map(plain0).join('')) + btn('ghost-btn gg-more', 'inbody', '인바디 적기');
  }
  function plain0(r) { return plain({ n: r.name, s: r.val, c: r.ds }); }
  function screen(m) {
    var body = m.tab === 'food' ? (m.protein || '') + notes(m.food, '아직 적은 식사가 없어요.') : m.tab === 'care' ? notes(m.care, '아직 적은 내용이 없어요.') +
      (m.tape ? '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-add">둘레 기록하기</button>' : '') : m.mine ? (m.loading ? '<section class="card gg-empty" aria-busy="true"><p>불러오는 중…</p></section>' : work(m.work) + (m.inbody ? inbody(m.inbody) : '')) : read(m.read);
    return '<div class="mscreen gg">' + G.bar(m.mine ? NAME : m.owner + ' 님 ' + NAME, 'gg-back', '돌아가기') +
      '<div class="seg seg--full gg-who" role="group" aria-label="보기">' + [['work', '운동'], ['food', '식사'], ['care', '주의 · 확인']].map(function (x) { return btn('seg__btn', 'tab', x[1], x[0], ' aria-pressed="' + (m.tab === x[0]) + '"'); }).join('') + '</div>' + body +
      btn('text-btn gg-del', 'edit', '계획 고치기') + '</div>';
  }

  /** 고치기: 묶음마다 목록 */
  function edit(m) {
    return '<div class="mscreen gg">' + G.bar('계획 고치기', 'gg-back', '돌아가기') + '<p class="gg-lead">둘 다 고칠 수 있어요. 고치면 바로 저장돼요.' + (m.period ? ' 기간: ' + esc(m.period) : '') + '</p>' +
      btn('ghost-btn gg-more', 'text', '글로 한꺼번에 고치기') + m.secs.map(function (s, i) {
        return '<h2 class="asec">' + esc(s.title) + '</h2>' + box('', s.items.map(function (x) { return btn('gg-day', 'item', '<span>' + esc(x.n) + '</span><small>' + esc(x.s || '') + '</small>', i + ':' + x.id, ' aria-label="' + esc(x.n + ' 고치기') + '"'); }).join('') +
          (s.full ? '' : btn('gg-day pl-add', 'item', '<span>＋ 추가</span>', i + ':', ' aria-label="' + esc(s.title + '에 추가') + '"')));
      }).join('') + '</div>';
  }
  function field(id, label, value, max, err) {
    return '<label class="field"><span class="field__label">' + esc(label) + '</span><input id="gg-p-' + id + '" class="field__input" type="text" autocomplete="off" maxlength="' + max + '" value="' + esc(value) + '"' + (err ? ' aria-invalid="true" aria-describedby="gg-p-err"' : '') + '></label>' + (err ? '<p id="gg-p-err" class="gg-err pl-err">' + esc(err) + '</p>' : '');
  }
  function item(m) {
    return '<div class="mscreen gg">' + G.bar(m.isNew ? '추가하기' : '고치기', 'gg-back', '돌아가기') + '<p class="gg-lead">' + esc(m.title) + '</p>' +
      field('n', m.note ? '제목이나 내용' : '이름', m.n, W.MAX.n, m.err) + (m.sets ? field('s', '세트 × 횟수', m.s, W.MAX.s) : '') + field('c', m.note ? '내용' : '설명', m.c, W.MAX.c) +
      '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-p-save">저장</button>' +
      (m.isNew ? '' : '<div class="gg-two">' + btn('ghost-btn', 'up', '위로', null, m.first ? ' disabled' : '') + btn('ghost-btn', 'down', '아래로', null, m.last ? ' disabled' : '') + '</div>' +
        (m.confirm ? '<div class="card gg-confirm" role="alertdialog" aria-labelledby="gg-p-del-t"><p id="gg-p-del-t">「' + esc(m.was) + '」 계획에서 뺄까요?</p><div class="gg-two">' + btn('ghost-btn', 'del-no', '그대로 두기') + btn('ghost-btn gg-warn', 'del-yes', '빼기') + '</div></div>' : btn('text-btn text-btn--warn gg-del', 'del', '계획에서 빼기'))) + '</div>';
  }
  var SAMPLE = '[기간] 2026-01-05 ~ 2026-03-01\n\n[A]\n운동 이름 | 3 × 10 | 설명\n\n[B]\n…\n\n[C]\n…\n\n[매일 코어]\n…\n\n[유산소]\n…\n\n[식사: 제목]\n아침 | 내용\n\n[주의: 제목]\n이름 | 내용';
  function text(m) {
    return '<div class="mscreen gg">' + G.bar(m.isNew ? '계획 넣기' : '글로 고치기', 'gg-back', '돌아가기') +
      '<p class="gg-lead">[A] 처럼 묶음 이름을 적고, 아래에 한 줄에 하나씩 적어요. 칸은 | 로 나눠요.</p>' +
      '<textarea id="gg-p-text" class="field__input pl-text" rows="18" spellcheck="false" aria-label="운동 계획 글" placeholder="' + esc(SAMPLE) + '"' + (m.err ? ' aria-invalid="true" aria-describedby="gg-p-err"' : '') + '>' + esc(m.v) + '</textarea>' +
      (m.err ? '<p id="gg-p-err" class="gg-err pl-err">' + esc(m.err) + '</p>' : '') +
      '<button type="button" class="solid-btn solid-btn--full gg-main" data-act="gg-p-text-save">저장</button><p class="gg-note">쓸 수 있는 묶음: ' + Object.keys(W.KINDS).map(function (k) { return esc(W.KINDS[k]); }).join(', ') + '</p></div>';
  }

  var api = { NAME: NAME, card: card, band: band, screen: screen, edit: edit, item: item, text: text };
  root.RT = root.RT || {};
  root.RT.viewWorkout = api;
  if (NODE) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
