/* 90-Day Exam Crash Course / 90일 단기 완성 부트캠프 — shared by the EA app (/app) and the RE app (/re/app).
   Boss 2026-12-03 (review_app p90d-decisions, decisions2):
     a day = read the War Room sheet(s) first (about 30 min), then answer ONLY those sheets' questions (about 60 min)
     next day opens when today is done · no review days · subscribers of that exam · trial = Day 1, 10 questions
     EA: pick a Part order first (P1-P2-P3 / P1-P3-P2 / P3-P1-P2); RE: one course per state (national first, then state)
     answers go through the normal graded path (check_answer), so the practice dashboard updates as usual
   Server: supabase/sql/bootcamp_2026-12-03.sql (bootcamp_overview / bootcamp_start / bootcamp_day / bootcamp_mark).
   🔴 Test hosts only until the boss opens it (courses also stay is_open=false in the DB). */
(function(){
  'use strict';
  var host = location.hostname;
  var IS_TEST = /^test\.pracexam\.com$/i.test(host) || /\.pages\.dev$/i.test(host) || host === 'localhost' || host === '127.0.0.1';
  if (!IS_TEST) return;

  var TRACK = (typeof RE_STATE !== 'undefined' && RE_STATE) ? ('re-' + RE_STATE) : 'ea';
  var IS_RE = TRACK !== 'ea';
  var LIVE_KEY = 'px_bootcamp_live_' + TRACK;
  var OV = null;            // last bootcamp_overview
  var VIEW = null;          // null = map, {course, day} = a day

  function en(){ try { return LANG === 'en'; } catch(e){ return true; } }
  function L(ko, e){ return en() ? e : ko; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function toast(m){ try { showToast(m); } catch(e){} }
  function NAME(){ return L('90일 단기 완성 부트캠프', '90-Day Exam Crash Course'); }

  var ORDERS = [
    { o: ['EA-P1','EA-P2','EA-P3'], ko: '정통 코스', ko2: '세무 경험이 있고 1년 안에 취득을 목표로 하는 분', en: 'Standard track', en2: 'Tax experience, aiming to pass within a year' },
    { o: ['EA-P1','EA-P3','EA-P2'], ko: '시험 사이클 코스', ko2: '해를 걸러 시험을 준비하는 분', en: 'Exam-cycle track', en2: 'Preparing across testing windows' },
    { o: ['EA-P3','EA-P1','EA-P2'], ko: '세금 입문 코스', ko2: '세금이 처음인 분 (쉬운 Part 3부터)', en: 'Beginner track', en2: 'New to tax (starts with the easier Part 3)' }
  ];

  // ── styles ──
  var css = ''
    + '.bc-wrap{max-width:980px;margin:0 auto;}'
    + '.bc-sub{color:var(--text-muted);font-size:14px;margin:-4px 0 16px;line-height:1.5;}'
    + '.bc-card{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e7eb);border-radius:14px;padding:16px 18px;margin-bottom:12px;}'
    + '.bc-orders{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}'
    + '@media(max-width:760px){.bc-orders{grid-template-columns:1fr;}}'
    + '.bc-order{cursor:pointer;text-align:left;background:var(--card-bg,#fff);border:1.5px solid var(--border,#e5e7eb);border-radius:14px;padding:16px;font:inherit;color:inherit;}'
    + '.bc-order:hover{border-color:var(--sel-border,#2563eb);}'
    + '.bc-order b{display:block;font-size:16px;margin-bottom:4px;}'
    + '.bc-order .bc-path{font-weight:700;color:var(--sel-border,#2563eb);margin:6px 0;font-size:14px;}'
    + '.bc-order span{font-size:13px;color:var(--text-muted);}'
    + '.bc-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;}'
    + '.bc-tab{border:1px solid var(--border,#e5e7eb);background:var(--card-bg,#fff);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;color:inherit;}'
    + '.bc-tab.on{background:var(--sel-border,#2563eb);color:#fff;border-color:var(--sel-border,#2563eb);}'
    + '.bc-tab[disabled]{opacity:.45;cursor:not-allowed;}'
    + '.bc-bar{height:8px;background:var(--border,#e5e7eb);border-radius:99px;overflow:hidden;margin:8px 0 4px;}'
    + '.bc-bar i{display:block;height:100%;background:var(--sel-border,#2563eb);}'
    + '.bc-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px;}'
    + '@media(max-width:600px){.bc-grid{grid-template-columns:repeat(6,minmax(0,1fr));}}'
    + '.bc-d{border:1px solid var(--border,#e5e7eb);border-radius:8px;padding:6px 0;text-align:center;font-size:13px;background:var(--card-bg,#fff);cursor:default;color:inherit;font:inherit;}'
    + '.bc-d.done{background:#dcfce7;border-color:#86efac;color:#166534;cursor:pointer;}'
    + '.bc-d.open{background:var(--sel-border,#2563eb);color:#fff;border-color:var(--sel-border,#2563eb);cursor:pointer;font-weight:700;}'
    + '.bc-d.lock{opacity:.45;}'
    + '.bc-step{font-weight:800;font-size:15px;margin:18px 0 8px;}'
    + '.bc-sheet{margin-bottom:14px;}'
    + '.bc-sheet .wr-body{font-size:15px;}'
    + '.bc-note{font-size:13px;color:var(--text-muted);margin-top:6px;}'
    + '.bc-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;}'
    + '.bc-dash{cursor:pointer;display:flex;align-items:center;gap:12px;}'
    + '.bc-dash b{font-size:15px;}'
    + '.bc-xday{font-size:.9em;color:var(--text-muted);}'
    + '.bc-vids{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:6px;}'
    + '.bc-vid{width:260px;max-width:100%;}'
    + '.bc-vid iframe{width:100%;aspect-ratio:9/16;border:0;border-radius:12px;background:#000;}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ── DOM: screen, nav button, dashboard card ──
  function ensureDom(){
    if (document.getElementById('screen-bootcamp')) return;
    var dash = document.getElementById('screen-dashboard');
    if (!dash || !dash.parentNode) return;
    var scr = document.createElement('div'); scr.id = 'screen-bootcamp'; scr.className = 'screen';
    scr.innerHTML = '<div class="bc-wrap" id="bc-root"></div>';
    var all = document.querySelectorAll('.screen'), lastScr = all[all.length - 1];   // next to the other screens, before the footer
    lastScr.parentNode.insertBefore(scr, lastScr.nextSibling);
    // nav: appended at the END, so the index map in showScreen() keeps its numbers
    var an = document.getElementById('nav-anomaly');
    if (an && an.parentNode){
      var b = document.createElement('button'); b.className = 'nav-btn'; b.id = 'nav-bootcamp';
      b.onclick = function(){ showScreen('bootcamp'); try { closeDrawer(); } catch(e){} };
      b.textContent = '🏕 ' + L('부트캠프', 'Crash Course');
      an.parentNode.insertBefore(b, an.nextSibling);
    }
    var card = document.createElement('div'); card.className = 'bc-card bc-dash'; card.id = 'bc-dash-card';
    card.onclick = function(){ showScreen('bootcamp'); };
    card.innerHTML = '<div style="font-size:26px;">🏕</div><div><b>' + esc(NAME()) + '</b><div class="bc-note">'
      + esc(L('이론 학습과 문제 풀이를 한 코스로 · 하루 90분', 'Theory and practice in one course · 90 minutes a day')) + '</div></div>';
    dash.insertBefore(card, dash.firstChild);
  }

  function root(){ return document.getElementById('bc-root'); }
  function rpc(name, args){ return sb.rpc(name, args || {}).then(function(r){ if (r.error) throw r.error; return r.data; }); }

  // ── map screen ──
  async function render(){
    ensureDom();
    var el = root(); if (!el) return;
    if (VIEW) return renderDay(VIEW.course, VIEW.day);
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + '</div><div class="bc-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>';
    try { OV = await rpc('bootcamp_overview', { p_track: TRACK }); await loadTitles(); }
    catch(e){ el.innerHTML = '<div class="section-title">' + esc(NAME()) + '</div><div class="bc-card">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>'; return; }
    var head = '<div class="section-title">' + esc(NAME()) + '</div>'
      + (en() ? '' : '<div class="bc-note" style="margin:-8px 0 8px;">90-Day Exam Crash Course</div>')   // boss 2026-12-03: KO shows the English name once
      + '<div class="bc-sub">' + esc(L('이론 학습과 문제 풀이를 한 코스로. 하루 90분, 90일이면 시험 범위 한 바퀴 완성. 그날 주제의 이론을 30분 읽고, 그 주제의 문제를 60분 풉니다.',
          'Theory and practice in one course. 90 minutes a day, one full lap of the exam in 90 days: read the day\'s theory (30 min), then answer that topic\'s questions (60 min).')) + '</div>';
    var courses = OV.courses || [];
    if (!courses.length){ el.innerHTML = head + '<div class="bc-card">' + esc(L('곧 열립니다.', 'Opening soon.')) + '</div>'; return; }
    if (OV.access === 'none'){
      el.innerHTML = head + '<div class="bc-card">' + esc(L('부트캠프는 Pro 회원용입니다.', 'The bootcamp is for Pro members.'))
        + '<div class="bc-btns"><button class="btn-primary" onclick="showPricingModal()">' + esc(L('Pro 시작하기', 'Upgrade to Pro')) + '</button></div></div>';
      return;
    }
    var en0 = OV.enrollment;
    if (!en0){ el.innerHTML = head + startHtml(courses); return; }
    el.innerHTML = head + mapHtml(en0, courses);
  }

  function startHtml(courses){
    if (IS_RE){
      return '<div class="bc-card"><b>' + esc(L('90일 동안 매일 이론 → 문제. 내셔널을 먼저, 주법을 나중에 공부합니다.', 'Every day: theory, then questions. National first, then your state\'s law.')) + '</b>'
        + '<div class="bc-btns"><button class="btn-primary" onclick="PXBootcamp.start([\'' + esc(courses[0].code) + '\'])">' + esc(L('Day 1 시작하기', 'Start Day 1')) + '</button></div></div>';
    }
    return '<div class="bc-card" style="margin-bottom:14px;"><b>' + esc(L('먼저 Part 순서를 골라 주세요.', 'First, choose your Part order.')) + '</b>'
      + '<div class="bc-note">' + esc(L('Part마다 90일 코스입니다. 한 Part가 끝나면 그 Part 모의고사를 보고 다음 Part로 넘어갑니다.', 'Each Part is a 90-day course. After a Part, take its mock exam, then move to the next Part.')) + '</div></div>'
      + '<div class="bc-orders">' + ORDERS.map(function(x, i){
          return '<button class="bc-order" onclick="PXBootcamp.start(' + i + ')"><b>' + esc(L(x.ko, x.en)) + '</b>'
            + '<div class="bc-path">' + x.o.map(function(c){ return c.replace('EA-P', 'Part '); }).join(' → ') + '</div>'
            + '<span>' + esc(L(x.ko2, x.en2)) + '</span></button>';
        }).join('') + '</div>';
  }

  function courseOf(code){ return (OV.courses || []).filter(function(c){ return c.code === code; })[0] || null; }
  function doneSet(code){
    var s = {}; (OV.progress || []).forEach(function(p){ if (p.course === code && p.done) s[p.day] = true; }); return s;
  }
  function courseDone(code){ var c = courseOf(code); return c && c.done >= c.days; }

  function mapHtml(e, courses){
    var order = e.course_order || [];
    var cur = VIEW_COURSE || e.current_course;
    var tabs = order.length > 1 ? '<div class="bc-tabs">' + order.map(function(code, i){
        var c = courseOf(code); if (!c) return '';
        var open = i === 0 || courseDone(order[i - 1]);
        return '<button class="bc-tab' + (code === cur ? ' on' : '') + '"' + (open ? '' : ' disabled') + ' onclick="PXBootcamp.tab(\'' + esc(code) + '\')">'
          + esc(code.replace('EA-P', 'Part ')) + ' · ' + c.done + '/' + c.days + '</button>';
      }).join('') + '</div>' : '';
    var c = courseOf(cur); if (!c) return tabs;
    var done = doneSet(cur), next = 1;
    while (done[next] && next <= c.days) next++;
    var pct = Math.round(100 * c.done / c.days);
    var days = (c.day_sheets || []).map(function(row){
      var d = row[0], cls = done[d] ? 'done' : (d === next ? 'open' : 'lock');
      var click = (cls === 'lock') ? '' : ' onclick="PXBootcamp.open(\'' + esc(cur) + '\',' + d + ')"';
      // tooltip = topic titles (never codes, boss rule) + question count
      var tt = (row[1] || []).map(function(code){ return titleOf(code); }).filter(Boolean).join(' · ');
      return '<button class="bc-d ' + cls + '"' + click + ' title="' + esc(tt + (row[2] ? L(' (다시 읽기)', ' (re-read)') : '') + ' · ' + row[3] + L('문제', ' questions')) + '">' + d + '</button>';
    }).join('');
    // boss via 창6: always pair the course's question count with the whole bank, and nudge to keep practicing
    var rest = Math.max(0, (c.bank_q || 0) - (c.course_q || 0));
    var scope = c.bank_q ? '<div class="bc-note">' + esc(L('부트캠프는 전체 ' + c.bank_q.toLocaleString() + '문제 가운데 약 ' + c.course_q.toLocaleString() + '문제로 시험 범위를 한 바퀴 돕니다. 나머지 ' + rest.toLocaleString() + '문제는 연습문제에서 계속 풀며 다져 주세요.',
        'The course takes about ' + c.course_q.toLocaleString() + ' of our ' + c.bank_q.toLocaleString() + ' questions for one full lap. Keep practicing the other ' + rest.toLocaleString() + ' in Practice.')) + '</div>' : '';
    var trial = OV.access === 'trial' ? '<div class="bc-note">' + esc(L('체험 중에는 Day 1의 10문제까지 풀 수 있습니다.', 'During the trial you can do Day 1, up to 10 questions.')) + '</div>' : '';
    var finished = c.done >= c.days ? '<div class="bc-card"><b>' + esc(L('시험 범위 한 바퀴 완성! 🎉', 'One full lap of the exam complete! 🎉')) + '</b><div class="bc-note">'
      + esc(L('이제 반복입니다. 모의고사로 실력을 확인하고, 연습문제에 남은 ' + rest.toLocaleString() + '문제와 틀린 문제를 풀며 그 주제의 이론을 다시 보세요. 합격은 반복에서 나옵니다.',
              'Now comes repetition. Check yourself with a mock exam, then work through the other ' + rest.toLocaleString() + ' questions and your missed ones in Practice, rereading each topic\'s theory. Passing comes from repetition.')) + '</div>'
      + '<div class="bc-btns"><button class="btn-primary" onclick="showScreen(\'mock\')">' + esc(L('모의고사 보기', 'Take a mock exam')) + '</button>'
      + '<button class="btn-navy" onclick="showScreen(\'quiz-setup\')">' + esc(L('연습문제로 되풀이', 'Repeat in Practice')) + '</button></div></div>' : '';
    return tabs + finished + '<div class="bc-card"><b>' + esc(L(c.title_ko, c.title_en)) + '</b>'
      + '<div class="bc-bar"><i style="width:' + pct + '%"></i></div>'
      + '<div class="bc-note">' + esc(L(c.done + '일 완료 · ' + (c.days - c.done) + '일 남음', c.done + ' days done · ' + (c.days - c.done) + ' to go')) + '</div>' + trial + scope
      + (next <= c.days ? '<div class="bc-btns"><button class="btn-primary" onclick="PXBootcamp.open(\'' + esc(cur) + '\',' + next + ')">' + esc(L('Day ' + next + ' 시작', 'Start Day ' + next)) + '</button></div>' : '')
      + '</div><div class="bc-card"><div class="bc-grid">' + days + '</div></div>';
  }
  var VIEW_COURSE = null;
  var TITLES = {};   // outline_code -> customer title (never show codes)
  function titleOf(code){ return TITLES[code] || ''; }
  function loadTitles(){
    return Promise.resolve(typeof _wrTitlesLoad === 'function' ? _wrTitlesLoad() : null).then(function(tm){
      if (tm) Object.keys(tm).forEach(function(k){ TITLES[k] = en() ? (tm[k].title_en || tm[k].title_ko) : (tm[k].title_ko || tm[k].title_en); });
    }, function(){});
  }

  // ── one day: Step 1 read, Step 2 questions ──
  async function sheetBody(code){
    var res = (typeof _reWrBody === 'function') ? await _reWrBody(code, false) : await sb.rpc('get_war_room_topic', { p_code: code });
    if (res.error) throw res.error;
    var d = Array.isArray(res.data) ? res.data[0] : res.data;
    if (!d) return null;
    return en() ? (d.body_en || d.body_ko) : (d.body_ko || d.body_en);
  }
  // a sheet names another sheet by title (a.wr-xref, code in data-code): show the day it is read in THIS course
  function labelXrefs(box, course){
    var c = OV && courseOf(course); if (!c) return;
    box.querySelectorAll('a.wr-xref').forEach(function(a){
      var code = a.getAttribute('data-code'), d = null;
      (c.day_sheets || []).some(function(row){ if ((row[1] || []).indexOf(code) >= 0){ d = row[0]; return true; } return false; });
      if (d && !(a.nextSibling && a.nextSibling.className === 'bc-xday')){
        var s = document.createElement('span'); s.className = 'bc-xday'; s.textContent = ' (Day ' + d + ')';
        a.parentNode.insertBefore(s, a.nextSibling);
      }
    });
  }
  async function renderDay(course, day){
    var el = root(); if (!el) return;
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div><div class="bc-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>';
    var d;
    try { d = await rpc('bootcamp_day', { p_course: course, p_day: day }); }
    catch(e){ el.innerHTML += '<div class="bc-card">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>'; return; }
    var back = '<div class="bc-btns" style="margin:0 0 12px;"><button class="btn-navy" onclick="PXBootcamp.back()">← ' + esc(L('코스 지도', 'Course map')) + '</button></div>';
    if (d.locked){
      var why = { trial: L('체험은 Day 1까지입니다. Pro로 90일 전체를 이어 가세요.', 'The trial covers Day 1. Go Pro to continue all 90 days.'),
                  previous_day: L('앞 날을 먼저 마쳐 주세요.', 'Finish the previous day first.'),
                  previous_course: L('앞 Part 코스를 먼저 마쳐 주세요.', 'Finish the previous Part first.'),
                  no_access: L('Pro 회원용입니다.', 'For Pro members.') }[d.locked] || L('아직 열리지 않았습니다.', 'Not open yet.');
      el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div>' + back + '<div class="bc-card">' + esc(why)
        + (d.locked === 'trial' || d.locked === 'no_access' ? '<div class="bc-btns"><button class="btn-primary" onclick="showPricingModal()">' + esc(L('Pro 시작하기', 'Upgrade to Pro')) + '</button></div>' : '') + '</div>';
      return;
    }
    var titles = {};
    try { var tm = await _wrTitlesLoad(); if (tm) Object.keys(tm).forEach(function(k){ titles[k] = en() ? (tm[k].title_en || tm[k].title_ko) : (tm[k].title_ko || tm[k].title_en); }); } catch(e){}
    var ids = d.question_ids || [];
    var html = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div>' + back
      + '<div class="bc-step">① ' + esc(L(d.reread ? '이론 다시 읽기 (약 30분)' : '이론 읽기 (약 30분)', d.reread ? 'Re-read the theory (about 30 min)' : 'Read the theory (about 30 min)')) + '</div>'
      + (d.reread ? '<div class="bc-note">' + esc(L('이 주제는 문제가 많아 이틀에 나눠 풉니다. 오늘은 이론을 다시 읽고 나머지 문제를 풉니다.', 'This topic has many questions, so it spans two days. Re-read the theory today and do the rest of its questions.')) + '</div>' : '')
      + (d.sheets || []).map(function(code, i){ return '<div class="bc-card bc-sheet" id="bc-sheet-' + i + '"><div class="wr-title">' + esc(titles[code] || '') + '</div><div class="wr-loading">' + esc(L('불러오는 중…', 'Loading…')) + '</div></div>'; }).join('')
      + '<div id="bc-videos"></div>'
      + '<div class="bc-step">② ' + esc(L('이 주제의 문제 풀기 (' + ids.length + '문제, 약 60분)', 'Answer this topic\'s questions (' + ids.length + ', about 60 min)')) + '</div>'
      + (d.trial_cut ? '<div class="bc-note">' + esc(L('체험은 오늘 ' + d.total + '문제 가운데 10문제까지입니다.', 'Trial: 10 of today\'s ' + d.total + ' questions.')) + '</div>' : '')
      + '<div class="bc-btns"><button class="btn-primary" id="bc-go" onclick="PXBootcamp.go(\'' + esc(course) + '\',' + day + ')">' + esc(L('다 읽었습니다 → 문제 풀기', 'Done reading → Start questions')) + '</button></div>';
    el.innerHTML = html;
    PXBootcamp._ids = ids;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e){}
    // related Shorts for today's sheets (boss 2026-12-03: «쇼츠도 관련이 있으면 관련 영상으로 넣어야»)
    rpc('bootcamp_videos', { p_track: TRACK, p_sheets: d.sheets || [] }).then(function(vs){
      var box = document.getElementById('bc-videos'); if (!box || !vs || !vs.length) return;
      box.innerHTML = '<div class="bc-step">🎬 ' + esc(L('관련 영상', 'Related video')) + '</div><div class="bc-vids">' + vs.map(function(v){
        var id = en() ? (v.youtube_id_en || v.youtube_id_ko) : (v.youtube_id_ko || v.youtube_id_en);
        var title = en() ? (v.title_en || v.title_ko) : (v.title_ko || v.title_en);
        if (!id) return '<div class="bc-card">🔒 ' + esc(title || '') + '</div>';
        return '<div class="bc-vid"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?rel=0" title="' + esc(title || '') + '" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe><div class="bc-note">' + esc(title || '') + '</div></div>';
      }).join('') + '</div>';
    }, function(){});
    (d.sheets || []).forEach(function(code, i){
      sheetBody(code).then(function(body){
        var box = document.getElementById('bc-sheet-' + i); if (!box) return;
        if (!body){ box.innerHTML = '<div class="wr-title">' + esc(titles[code] || '') + '</div><div class="wr-empty">' + esc(L('지금은 이 이론을 열 수 없습니다.', 'This theory cannot be opened right now.')) + '</div>'; return; }
        box.innerHTML = '<div class="wr-title">' + esc(titles[code] || '') + '</div><div class="wr-body">' + _wrNbspJoin(body) + '</div>';
        try { _wrPostProcess(box); } catch(e){}
        labelXrefs(box, course);
        try { sb.rpc('log_war_room_view', { p_code: code }).then(function(){}, function(){}); } catch(e){}
      }, function(){
        var box = document.getElementById('bc-sheet-' + i); if (box) box.innerHTML = '<div class="wr-title">' + esc(titles[code] || '') + '</div><div class="wr-empty">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>';
      });
    });
  }

  async function go(course, day){
    var ids = (PXBootcamp._ids || []).slice();
    if (!ids.length) return;
    try { if (!canStartQuiz()) return; } catch(e){}
    var have = {}; (S.questions || []).forEach(function(q){ have[q.id] = true; });
    var use = ids.filter(function(id){ return have[id]; });
    if (!use.length){ toast(L('⚠️ 이 코스의 문제가 아직 이 판에 열리지 않았습니다.', '⚠️ This course\'s questions are not open in this edition yet.')); return; }
    try { await rpc('bootcamp_mark', { p_course: course, p_day: day, p_what: 'read' }); } catch(e){}
    var startIt = async function(){
      clearInterval(S.timerInt);
      S.quizQueue = use;
      var ok = await prefetchPayloads(S.quizQueue);
      if (!ok){ toast(L('⚠️ 문제 본문을 불러오지 못했습니다. 다시 시도해 주세요.', '⚠️ Could not load the questions. Please try again.')); return; }
      S.quizIdx = 0; S.submitted = false; S.selected = null;
      S.reviewMode = false; S.adminQcMode = false; S.retryFlaggedMode = false; S.mode = 'normal';
      S.sessionAnswers = new Array(S.quizQueue.length).fill(null);
      S.results = { correct: 0, wrong: 0, total: S.quizQueue.length };
      try { localStorage.setItem(LIVE_KEY, JSON.stringify({ course: course, day: day, key: use.join(',') })); } catch(e){}
      save(); showScreen('quiz'); loadQuestion();
      toast('🏕 ' + L('Day ' + day + ' · ' + use.length + '문제', 'Day ' + day + ' · ' + use.length + ' questions'));
    };
    if (typeof confirmDiscardStudyThen === 'function') confirmDiscardStudyThen(startIt); else startIt();
  }

  // ── hooks into the app: showScreen and showResults ──
  var _show = window.showScreen;
  window.showScreen = function(name){
    if (name === 'bootcamp') ensureDom();
    var r = _show.apply(this, arguments);
    var nb = document.getElementById('nav-bootcamp');
    if (nb) nb.classList.toggle('active', name === 'bootcamp');
    if (name === 'bootcamp') render();
    return r;
  };
  var _results = window.showResults;
  window.showResults = function(){
    var live = null, match = false, answered = 0, correct = 0, total = 0;
    try { live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch(e){}
    try {
      match = !!(live && !S.reviewMode && (S.quizQueue || []).join(',') === live.key);
      answered = (S.results.correct || 0) + (S.results.wrong || 0); correct = S.results.correct || 0; total = (S.quizQueue || []).length;
    } catch(e){}
    var r = _results.apply(this, arguments);
    if (!match) return r;
    try { localStorage.removeItem(LIVE_KEY); } catch(e){}
    var btns = document.getElementById('result-btns-area');
    var allDone = answered >= total;
    var setBtns = function(html){ if (btns) btns.innerHTML = html; };
    if (!allDone){
      setBtns('<button class="btn-primary" style="flex:1;" onclick="PXBootcamp.open(\'' + esc(live.course) + '\',' + live.day + ')">' + esc(L('Day ' + live.day + ' 다시 하기', 'Redo Day ' + live.day)) + '</button>'
        + '<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('부트캠프', 'Crash Course')) + '</button>');
      return r;
    }
    rpc('bootcamp_mark', { p_course: live.course, p_day: live.day, p_what: 'done', p_answered: answered, p_correct: correct }).then(function(ov){
      OV = ov;
      var c = courseOf(live.course), last = c && live.day >= c.days;
      var trial = OV && OV.access === 'trial';
      setBtns(trial
        ? '<button class="btn-primary" style="flex:1;" onclick="showPricingModal()">' + esc(L('Day 1 완료! Pro로 90일 이어 가기', 'Day 1 done! Go Pro for all 90 days')) + '</button>'
        : last
          ? '<button class="btn-primary" style="flex:1;" onclick="showScreen(\'mock\')">' + esc(L('코스 완료! 모의고사 보기', 'Course done! Take a mock exam')) + '</button>'
            + '<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('부트캠프', 'Crash Course')) + '</button>'
          : '<button class="btn-primary" style="flex:1;" onclick="PXBootcamp.open(\'' + esc(live.course) + '\',' + (live.day + 1) + ')">' + esc(L('Day ' + (live.day + 1) + ' 시작 →', 'Start Day ' + (live.day + 1) + ' →')) + '</button>'
            + '<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('부트캠프', 'Crash Course')) + '</button>');
      toast('🏕 ' + L('Day ' + live.day + ' 완료', 'Day ' + live.day + ' complete'));
    }, function(){
      setBtns('<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('부트캠프', 'Crash Course')) + '</button>');
    });
    return r;
  };

  window.PXBootcamp = {
    _ids: [],
    start: async function(x){
      var order = (typeof x === 'number') ? ORDERS[x].o : x;
      try { OV = await rpc('bootcamp_start', { p_track: TRACK, p_order: order }); } catch(e){ toast(L('⚠️ 시작하지 못했습니다.', '⚠️ Could not start.')); return; }
      VIEW = null; VIEW_COURSE = null; render();
    },
    tab: function(code){ VIEW_COURSE = code; VIEW = null; render(); },
    open: function(course, day){ VIEW = { course: course, day: day }; if (document.getElementById('screen-bootcamp') && !document.getElementById('screen-bootcamp').classList.contains('active')) showScreen('bootcamp'); else render(); },
    back: function(){ VIEW = null; if (!document.getElementById('screen-bootcamp').classList.contains('active')) showScreen('bootcamp'); else render(); },
    go: go
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureDom); else ensureDom();

  // Direct link for the landing / intro pages (창6): /re/app?bootcamp=1 opens the bootcamp once the app is ready.
  // A page can also set localStorage px_open_bootcamp = {"t": Date.now()} before sending a new user to sign-up;
  // the flag lives 24 hours, so the bootcamp opens on the first app load after sign-up.
  try { if (new URLSearchParams(location.search).get('bootcamp') === '1') localStorage.setItem('px_open_bootcamp', JSON.stringify({ t: Date.now() })); } catch(e){}
  (function waitOpen(n){
    var f = null; try { f = JSON.parse(localStorage.getItem('px_open_bootcamp') || 'null'); } catch(e){}
    if (!f || !f.t || Date.now() - f.t > 86400000){ try { localStorage.removeItem('px_open_bootcamp'); } catch(e){} return; }
    var ready = false; try { ready = !!(SB_USER && S && S.questions && S.questions.length); } catch(e){}
    if (ready){ try { localStorage.removeItem('px_open_bootcamp'); } catch(e){} showScreen('bootcamp'); return; }
    if (n < 120) setTimeout(function(){ waitOpen(n + 1); }, 500);   // about 60 s; not signed in yet = the flag waits for after sign-up
  })(0);
})();
