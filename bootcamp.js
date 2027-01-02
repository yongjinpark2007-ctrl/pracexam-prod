/* 90-Day Exam Crash Course / 90일 단기 완성 부트캠프 — shared by the EA app (/app) and the RE app (/re/app).
   Front-end owner: 창6 (boss 2026-12-03 «창1은 … 백사이드, 창6가 사이트 작업을 전담»). Back side (DB/RPC): 창1.
   Design: Production Files/P90D_work/mockups_창6/app.html (dashboard card · course map · day screen).
   Boss rules:
     a day = read the theory of the day's topic(s), then answer ONLY those topics' questions · 90 minutes in all
       (boss 2026-12-18: the split follows the day, notes 30–45 min and questions 45–60 min · dayMinutes() · was a fixed 30 + 60)
     next day opens when today is done · no review days · subscribers of that exam
     trial (boss 2026-12-03, policy change): 30-day trial users take part in the whole course; the app's 10-questions-a-day
       trial limit still applies, so when a bootcamp day has more than the questions left today, tell them and resume tomorrow
     customer words «이론» / «주제» — never «시트», never codes · always pair the course count with the whole bank
     topic links inside a day open as an overlay (no jump to the full War Room) · «오늘은 여기까지» + resume at the same question
     resume a stopped day (boss 2026-12-19 «두 가지 모두 고쳐주세요»): the whole day stays in the list (1 … N), questions answered
       earlier show green/red and the session opens at the first one not answered · the answered list is kept on the server too
       (bootcamp_progress.part · bootcamp_part_save), so the day continues on any device
     icon = mountain + summit flag (boss 2026-12-03: climbing / conquering; line icon like the other menu items)
     EA: pick a Part order first (P1-P2-P3 / P1-P3-P2 / P3-P1-P2); RE: one course per state (national first, then state)
     answers go through the normal graded path (check_answer), so the practice dashboard updates as usual
   Server: bootcamp_overview / bootcamp_start / bootcamp_day / bootcamp_mark / bootcamp_videos (창1).
   Opened for Real Estate on 2026-12-03 (boss «오픈»). EA stays on test hosts only until EA opens (March 2027). */
(function(){
  'use strict';
  var host = location.hostname;
  var IS_TEST = /^test\.pracexam\.com$/i.test(host) || /\.pages\.dev$/i.test(host) || host === 'localhost' || host === '127.0.0.1';
  var TRACK = (typeof RE_STATE !== 'undefined' && RE_STATE) ? ('re-' + RE_STATE) : 'ea';
  var IS_RE = TRACK !== 'ea';
  var HOSTS = IS_RE ? '/re/img/lectures/hosts.webp?v=2' : '/img/lecture/hosts-talking.webp';      // the two hosts, shown where a lecture has no cover: Daniel and Emily (EA), Victoria and Ryan (RE)
  // OPEN 2026-12-03: Real Estate (all 9 states) and EA Part 3 (boss «오픈»). EA Parts 1·2 come in March 2027 (D).
  // EA Part 3 opened 2026-12-03 (boss «오픈»): the guard is gone; which EA courses show is EA_ONLY below
  var LIVE_KEY = 'px_bootcamp_live_' + TRACK;
  var OV = null, OV_AT = 0;   // last bootcamp_overview and when
  var VIEW = null;            // null = map, {course, day} = a day
  var VIEW_COURSE = null;
  var TITLES = {};            // outline_code -> customer title (never show codes)
  var CURDAY = 0;             // the day on screen or in the running question session (overlay wording)

  function en(){ try { return LANG === 'en'; } catch(e){ return true; } }
  function L(ko, e){ return en() ? e : ko; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function n(x){ return Number(x || 0).toLocaleString(); }
  function toast(m){ try { showToast(m); } catch(e){} }
  // Korean particle after «Day N»: 2·4·5·9 end in a vowel (이·사·오·구) -> 와, otherwise 과 (일·삼·육·칠·팔·십)
  function waGwa(n){ return /[2459]$/.test(String(n)) ? '와' : '과'; }
  function RO(n){ return /[2459178]$/.test(String(n)) ? '로' : '으로'; }   // Day 1·7·8 (일·칠·팔, ㄹ) and 2·4·5·9 -> 로, 3·6·10 -> 으로
  function NAME(){ return L('90일 단기 완성 부트캠프', '90-Day Exam Crash Course'); }
  function trialUser(){ try { return typeof isTrialLimited === 'function' && isTrialLimited(); } catch(e){ return false; } }
  // boss 2026-12-25 «네, 초안대로 앱과 홈페이지에 올려 주세요»: trial members answer the first 7 days of EA Part 3 with no question limit (check_answer does not count those questions)
  // boss 2026-12-29 «부동산도 첫 7일 부트캠프 될 수 있도록 해주세요»: the same for every Real Estate state course
  var FREE_LAST = { 'EA-P3': 7, 'RE-CA': 7, 'RE-NY': 7, 'RE-TX': 7, 'RE-FL': 7, 'RE-GA': 7, 'RE-NJ': 7, 'RE-IL': 7, 'RE-VA': 7, 'RE-WA': 7 };
  function freeDay(course, day){ return Number(day) >= 1 && Number(day) <= (FREE_LAST[course] || 0); }
  function trialLeft(course, day){ if (freeDay(course, day)) return Infinity; try { return Math.max(0, 10 - (S.dailyUsed || 0)); } catch(e){ return 10; } }
  function trialText(ko, e){ var f = FREE_LAST[curCourse() || (IS_RE ? 'RE-CA' : EA_ONLY[0])] || 0;
    return f ? L('무료 체험 · Day 1~' + f + '은 전부, Day ' + (f + 1) + '부터 하루 10문제', 'Free trial · all of Days 1–' + f + ', then 10 questions a day') : L(ko, e); }
  function stateName(){
    if (!IS_RE) return '';
    var m = { ca:['캘리포니아','California'], ny:['뉴욕','New York'], tx:['텍사스','Texas'], fl:['플로리다','Florida'], il:['일리노이','Illinois'],
              ga:['조지아','Georgia'], va:['버지니아','Virginia'], wa:['워싱턴주','Washington'], nj:['뉴저지','New Jersey'], az:['애리조나','Arizona'], nc:['노스캐롤라이나','North Carolina'] }[TRACK.slice(3)];
    return m ? L(m[0], m[1]) : '';
  }

  // icons — menu: line calendar (same stroke as the other menu icons); cards: coloured calendar with «90»
  // icon (boss 2026-12-03): mountain + summit flag = climbing / conquering (the calendar read like a scheduler). Line icon, same stroke as the other menu icons.
  var ICON_LINE = '<svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21h20"/><path d="M3.5 21l7-11.5 3.6 5.6 2.4-3.3L21 21"/><path d="M10.5 9.5V2.8"/><path d="M10.5 2.8l5.2 1.7-5.2 1.8"/></svg>';
  function ICON_CAL(size){ return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 64 64" aria-hidden="true"><rect x="6" y="10" width="52" height="48" rx="9" fill="#fff"/><path d="M6 19a9 9 0 0 1 9-9h34a9 9 0 0 1 9 9v5H6z" fill="#D9822B"/><rect x="18" y="5" width="5" height="11" rx="2.5" fill="#14303A"/><rect x="41" y="5" width="5" height="11" rx="2.5" fill="#14303A"/><text x="32" y="50" text-anchor="middle" font-family="Poppins,Inter,Arial,sans-serif" font-weight="800" font-size="22" fill="#14303A">90</text></svg>'; }

  // EA (boss 2026-12-03): Part 3 opens first (it does not change with the tax year); Parts 1·2 come with P2027 in March.
  // While EA_ONLY has one course the EA app behaves like RE: no Part-order step, the course starts directly.
  var EA_ONLY = ['EA-P3'];
  var SINGLE = IS_RE || EA_ONLY.length === 1;
  // boss 2026-12-27: the administrator works through Parts 1, 2 and 3 himself on the 2027 questions (database: bootcamp_days_admin, ea_edition). Members see EA_ONLY as before.
  var EA_ALL = ['EA-P1','EA-P2','EA-P3'], ADM_TAB = 'px_bc_adm_tab';
  function eaAdm(){ return !IS_RE && lxAdmin(); }
  function eaOnly(o){ var show = eaAdm() ? EA_ALL : EA_ONLY; if (!IS_RE && o && o.courses) o.courses = o.courses.filter(function(c){ return show.indexOf(c.code) >= 0; }); return o; }
  function admTab(){ if (!eaAdm()) return null; var c = null; try { c = localStorage.getItem(ADM_TAB); } catch(e){} return EA_ALL.indexOf(c) >= 0 && courseOf(c) ? c : null; }
  function courseLabel(){ if (eaAdm() && curCourse()) return curCourse().replace('EA-P', 'Part '); return IS_RE ? stateName() : (EA_ONLY.length === 1 ? EA_ONLY[0].replace('EA-P', 'Part ') : ''); }
  var ORDERS = [
    { o: ['EA-P1','EA-P2','EA-P3'], ko: '정통 코스', ko2: '세무 경험이 있고 1년 안에 취득을 목표로 하는 분', en: 'Standard track', en2: 'Tax experience, aiming to pass within a year' },
    { o: ['EA-P1','EA-P3','EA-P2'], ko: '시험 사이클 코스', ko2: '해를 걸러 시험을 준비하는 분', en: 'Exam-cycle track', en2: 'Preparing across testing windows' },
    { o: ['EA-P3','EA-P1','EA-P2'], ko: '세금 입문 코스', ko2: '세금이 처음인 분 (쉬운 Part 3부터)', en: 'Beginner track', en2: 'New to tax (starts with the easier Part 3)' }
  ];

  // ── styles (design: mockups_창6/app.html) ──
  // boss 2026-12-03 «부트 캠프는 컬러 스킴을 기존과 조금 다르게 … 연습문제와 성격을 달리» → palette A, forest green
  var css = ':root{--bc-main:#C2561A;--bc-main2:#EE8A2C;--bc-tint:#FFF6EC;--bc-bd:#F6D6B8;}'   // boss 2026-12-03: orange like the Thanksgiving button (#C2561A → #EE8A2C)
    + '.q-pill.bc-unk{background:rgba(100,116,139,.12);border-color:rgba(100,116,139,.35);color:#475569;}'   // boss 2026-12-19: answered earlier, result unknown
    + '.bc-b{background:linear-gradient(135deg,var(--bc-main),var(--bc-main2));color:#fff;border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;font-size:14.5px;cursor:pointer;}'
    + '.bc-b:hover{background:var(--bc-main2);}'
    + '.bc-o{background:#fff;color:var(--bc-main);border:1.5px solid var(--bc-main);border-radius:10px;padding:9px 16px;font:inherit;font-weight:700;font-size:14.5px;cursor:pointer;}'
    + '.bc-o:hover{background:var(--bc-tint);}'
    + '.bc-wrap{max-width:980px;margin:0 auto;padding-bottom:90px;}'
    + '.bc-sub{color:var(--text-muted);font-size:14px;margin:-4px 0 16px;line-height:1.55;}'
    + '.bc-card{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e7eb);border-radius:16px;padding:16px 18px;margin-bottom:12px;}'
    + '.bc-card h3{font-size:15px;margin:0 0 10px;}'
    // dashboard box = the live site's prem-card language (icon square · title · sub · progress ring on the right), in bootcamp green (boss 2026-12-03)
    + '.bc-pc{position:relative;background:var(--bc-tint);border:1px solid var(--bc-bd);border-left:3px solid var(--bc-main);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;cursor:pointer;box-shadow:var(--card-shadow);margin:0 0 1.25rem;transition:transform .15s,box-shadow .15s;}'
    + '@media(hover:hover){.bc-pc:hover{transform:translateY(-3px);box-shadow:0 6px 16px rgba(0,0,0,.08);}}'
    + '.bc-pc .ico{width:34px;height:34px;border-radius:9px;background:rgba(194,86,26,.13);display:flex;align-items:center;justify-content:center;flex:none;color:var(--bc-main);}'
    + '.bc-pc .ico svg{width:19px;height:19px;}'
    + '.bc-pc .bd{padding-right:104px;min-width:0;}'
    + '.bc-pc .tt{font-size:14.5px;font-weight:800;color:var(--bc-main);}'   /* boss 2026-12-03: same size as the mock exam / War Room tiles (.prem-tt / .prem-sub) */
    + '.bc-pc .tt small{font-size:11.5px;font-weight:600;color:var(--text-muted);margin-left:6px;}'
    + '.bc-pc .sub{font-size:11.5px;color:#6b4a36;margin-top:2px;line-height:1.45;}'
    // ring = exact copy of the live site's .prem-ring (re/app.html «진도 원그래프 2026-11-25»): 66px, 7px track, round caps, number + small % only
    // boss 2026-12-27: the three parts of the day stand on ONE line, so the box is as low as the mock exam / War Room tiles. Only the topic names are cut short when the line is full
    + '.bc-pc .tp{display:flex;align-items:center;gap:10px;padding-right:104px;}.bc-pc .tp .sub{margin:0;line-height:1.35;}.bc-pc .ln{display:flex;gap:14px;white-space:nowrap;}.bc-pc .ln span{flex:none;}.bc-pc .ln .m{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;}'
    + '@media(max-width:640px){.bc-pc .tp{padding-right:62px;}.bc-pc .ln{gap:8px;}.bc-pc .ln i{display:none;}}.bc-pc .ln i{font-style:normal;}'
    + '.bc-ring{position:absolute;right:28px;top:50%;transform:translateY(-50%);width:66px;height:66px;border-radius:50%;pointer-events:none;}'
    + '.bc-ring::before{content:"";position:absolute;inset:7px;background:var(--bc-tint);border-radius:50%;z-index:2;}'
    + '.bc-ring .pr-cap{position:absolute;inset:0;z-index:1;}'
    + '.bc-ring .pr-cap::before{content:"";position:absolute;top:0;left:50%;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:var(--bc-main);}'
    + '.bc-ring .pr-n{position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:800;color:var(--text-main);line-height:1;}'
    + '.bc-ring .pr-n b{position:relative;font-weight:800;}'
    + '.bc-ring .pr-n i{position:absolute;left:100%;bottom:1px;font-style:normal;font-size:10px;font-weight:700;margin-left:1px;}'
    + '.bc-ring.pr-full .pr-n{font-size:14px;}.bc-ring.pr-full .pr-n i{font-size:8.5px;}.bc-ring.pr-full .pr-n b{left:-4px;}'
    + '@media(max-width:640px){.bc-ring{width:52px;height:52px;right:12px;}.bc-ring::before{inset:5px;}.bc-ring .pr-cap::before{width:6px;height:6px;margin-left:-3px;}.bc-ring .pr-n{font-size:12.5px;}.bc-ring .pr-n i{font-size:8px;}.bc-ring .pr-n b{left:-2px;}.bc-ring.pr-full .pr-n{font-size:11px;}.bc-ring.pr-full .pr-n i{font-size:7px;}.bc-pc .bd{padding-right:62px;}.bc-pc .ico{width:30px;height:30px;border-radius:8px;}.bc-pc .ico svg{width:17px;height:17px;}}'
    + '.bc-hero{background:var(--bc-tint);border:1px solid var(--bc-bd);border-left:3px solid var(--bc-main);border-radius:16px;padding:16px 18px;margin-bottom:12px;box-shadow:var(--card-shadow);display:grid;grid-template-columns:auto 1fr auto;gap:14px;align-items:center;color:var(--text-main);}'
    + '.bc-hero .ic{color:var(--bc-main);display:flex;}.bc-hero .ic svg{width:34px;height:34px;}'
    + '.bc-hero .t{font-weight:800;font-size:17px;color:var(--bc-main);}'
    + '.bc-hero .t small{font-weight:600;font-size:13px;color:var(--text-muted);margin-left:6px;}'
    + '.bc-hero .s{font-size:15px;color:var(--text-mid);margin:4px 0 8px;}.bc-hero .s b{color:var(--bc-main);}'
    + '.bc-hero .pb{height:7px;background:var(--ring-track,#e6ebec);border-radius:99px;overflow:hidden;max-width:360px;}.bc-hero .pb i{display:block;height:100%;background:var(--bc-main);border-radius:99px;}'
    + '.bc-hero .today{font-size:15px;color:var(--text-muted);margin-top:6px;line-height:1.5;}'
    + '.bc-hero .go{white-space:nowrap;font-size:15.5px;padding:11px 18px;}'
    + '.bc-hero .tr{font-size:13.5px;color:var(--text-muted);margin-top:4px;}'
    + '.bc-hero.dash{cursor:pointer;}'
    // boss 2026-12-30 (concept «7칸», colour 1 «진한 주황»): trial members see on the dashboard box that the first 7 days are free; before the start a big title and a button take the place of the 0% ring
    + '.bc-f7{display:flex;align-items:center;gap:5px;flex-wrap:wrap;}.bc-f7 b{font-size:12.5px;font-weight:800;line-height:1.35;color:#fff;background:var(--bc-main);border-radius:99px;padding:3px 11px;margin-right:5px;white-space:nowrap;}.bc-f7 span{display:inline-flex;gap:5px;}'
    + '.bc-f7 i{width:22px;height:22px;box-sizing:border-box;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-style:normal;font-size:11.5px;font-weight:800;border:1.5px solid #E9B796;color:#A5562B;background:#fff;}'
    + '.bc-f7 i.k{background:var(--bc-main);border-color:var(--bc-main);color:#fff;}.bc-f7 i.n{border:2px solid var(--bc-main);color:var(--bc-main);box-shadow:0 0 0 3px #F6CDB2;}'
    + '.bc-pc.f7 .bd{padding-right:190px;}.bc-pc.f7 .tt{font-size:17px;}.bc-pc.f7 .ln{white-space:normal;}.bc-pc.f7 .ln span{flex:0 1 auto;}.bc-pc .f7go{position:absolute;right:18px;top:50%;transform:translateY(-50%);font-size:14.5px;padding:12px 18px;border-radius:11px;white-space:nowrap;}'
    + '@media(max-width:640px){.bc-pc.f7 .bd{padding-right:0;}.bc-pc .f7go{position:static;transform:none;width:100%;}.bc-f7{flex-direction:column;align-items:flex-start;gap:7px;}.bc-f7 b{margin:0;font-size:12px;}.bc-f7 span{gap:4px;}}'
    + '@media(max-width:640px){.bc-hero{grid-template-columns:auto 1fr;}.bc-hero .go{grid-column:1 / -1;width:100%;}}'
    + '.bc-orders{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}'
    + '@media(max-width:760px){.bc-orders{grid-template-columns:1fr;}}'
    + '.bc-order{cursor:pointer;text-align:left;background:var(--card-bg,#fff);border:1.5px solid var(--border,#e5e7eb);border-radius:14px;padding:16px;font:inherit;color:inherit;}'
    + '.bc-order:hover{border-color:var(--bc-main);}'
    + '.bc-order b{display:block;font-size:16px;margin-bottom:4px;}'
    + '.bc-order .bc-path{font-weight:700;color:var(--bc-main);margin:6px 0;font-size:14px;}'
    + '.bc-order span{font-size:13px;color:var(--text-muted);}'
    + '.bc-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;}'
    + '.bc-tab{border:1px solid var(--border,#e5e7eb);background:var(--card-bg,#fff);border-radius:999px;padding:6px 12px;font:inherit;font-size:13px;cursor:pointer;color:inherit;}'
    + '.bc-tab.on{background:var(--bc-main);color:#fff;border-color:var(--bc-main);}'
    + '.bc-tab[disabled]{opacity:.45;cursor:not-allowed;}'
    + '.bc-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px;}'
    // trail map + selected-day card + stat tiles + stepper (boss 2026-12-04 «B. 등산로 지도»)
    + '.bc-trail{margin:2px auto 20px;max-width:620px;}.bc-trail svg{display:block;width:100%;height:auto;}'
    + '.bc-tp{cursor:pointer;}.bc-tp .hit{fill:transparent;}.bc-tp .dot{fill:#F2C39C;stroke:none;}'
    + '.bc-tp.done .dot{fill:#EE8A2C;}'
    // boss 2026-12-06: today = blinking orange dot · the day picked with the arrows = white dot with an orange ring
    + '.bc-tp.sel .dot{fill:#fff;stroke:#EE8A2C;stroke-width:2;}.bc-tp:hover .dot{stroke:#EE8A2C;stroke-width:1.6;}'
    + '.bc-tp.now .dot,.bc-tp.now.sel .dot{fill:#EE8A2C;stroke:none;animation:bcBlink 1.4s ease-in-out infinite;}'
    + '@keyframes bcBlink{0%,100%{opacity:1;}50%{opacity:.3;}}@media (prefers-reduced-motion:reduce){.bc-tp.now .dot{animation:none;}}'
    + '.bc-here rect{fill:var(--bc-main);}.bc-here text{fill:#fff;font-size:9.5px;font-weight:800;font-family:sans-serif;}'
    + '.bc-sel{display:grid;grid-template-columns:32px minmax(0,1fr) 32px;gap:44px;align-items:center;border:1px solid var(--bc-bd);border-radius:14px;padding:12px 26px;background:var(--bc-tint);}'

    + '.bc-sel-main{min-width:0;}.bc-sel-hd{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:9px;}.bc-sel-hd b{font-size:16px;}'
    + '.bc-sel-meta{font-size:12.5px;color:var(--text-muted);margin-bottom:2px;}.bc-sel-body{display:block;text-align:left;width:100%;}.bc-sel-hint{font-size:13px;color:var(--text-muted);text-align:center;}'
    + '.bc-sel-nav{width:32px;height:32px;border-radius:50%;border:1px solid var(--bc-bd);background:#fff;color:var(--bc-main);font-size:20px;font-weight:800;cursor:pointer;line-height:1;padding:0;}'
    + '.bc-sel-nav:disabled{opacity:.3;cursor:default;}'
    + '.bc-sel-nav{touch-action:manipulation;-webkit-tap-highlight-color:transparent;}'
    // boss 2026-12-06 «클릭 반응이 필요»: hover tint + a short press-in on click/tap
    + '.bc-sel-nav{transition:background .15s,transform .08s,box-shadow .15s,border-color .15s;}'
    + '.bc-sel-nav:not(:disabled):hover{background:#FFF1E2;border-color:#EE8A2C;box-shadow:0 2px 6px rgba(194,86,26,.18);}'
    + '.bc-sel-nav:not(:disabled):active{transform:scale(.88);background:#FDE0C2;box-shadow:none;}'
    + '.bc-sel-nav:focus-visible{outline:2px solid #EE8A2C;outline-offset:2px;}'
    + '.bc-chip{font-size:11.5px;font-weight:800;border-radius:99px;padding:2px 9px;}.bc-chip.done{background:var(--bc-main);color:#fff;}.bc-chip.now{background:#fff;color:var(--bc-main);box-shadow:inset 0 0 0 1.5px var(--bc-main);}.bc-chip.locked{background:#EFE7E0;color:#8A7766;}'
    + '.bc-sel-tt{margin:0;font-size:14px;line-height:1.5;min-height:3em;word-break:keep-all;overflow-wrap:break-word;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--text-main);}.bc-sel.locked .bc-sel-tt{color:#6E6259;}'
    + '.bc-sel-again{border:1.5px solid var(--bc-main);background:#fff;color:var(--bc-main);font:inherit;font-size:13.5px;font-weight:700;border-radius:10px;padding:6px 14px;cursor:pointer;}'
    + '.bc-flow{display:flex;flex-wrap:wrap;align-items:center;gap:3px 7px;margin-top:5px;font-size:14px;line-height:1.5;color:var(--text-main);}.bc-flow span{white-space:nowrap;}.bc-flow i{font-style:normal;color:var(--bc-main);font-weight:700;}.bc-sel.locked .bc-flow{color:#6E6259;}.bc-sel-body.v{min-height:4.9em;}.bc-sel-body.v .bc-sel-tt{min-height:0;}'
    + '.bc-sel-ft{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-top:6px;}'
    + '.bc-sel-lock{font-size:13px;color:#8A7766;}'
    + '.bc-sel-today{border:0;background:none;color:var(--bc-main);font-weight:700;font-size:13px;cursor:pointer;white-space:nowrap;}'
    + '.bc-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px;}'
    + '.bc-tile{background:var(--card-bg,#fff);border:1px solid var(--border,#e5e7eb);border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;text-align:left;font:inherit;color:inherit;}'
    + '.bc-tile:first-child{flex-direction:row;align-items:center;gap:10px;}.bc-tile:first-child b{display:block;font-size:17px;}'
    + '.bc-tile .big{font-size:24px;font-weight:800;color:var(--bc-main);line-height:1.1;}.bc-tile .big small{font-size:14px;color:var(--text-muted);font-weight:700;}'
    + '.bc-tile span{font-size:12.5px;color:var(--text-muted);}.bc-tile.act{cursor:pointer;}.bc-tile.act:hover{border-color:var(--bc-main);}'
    + '.bc-tr-ring{width:54px;height:54px;flex:none;}'
    + '.bc-stp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:6px 0 4px;}'
    + '.bc-step2{position:relative;border:1px solid var(--bc-bd);border-radius:12px;background:#fff;padding:10px 10px 10px 40px;text-align:left;font:inherit;color:inherit;}'
    + 'button.bc-step2{cursor:pointer;}button.bc-step2:hover{border-color:var(--bc-main);}'
    + '.bc-step2 i{position:absolute;left:10px;top:11px;width:22px;height:22px;border-radius:50%;background:#F6D6B8;color:#8A4A22;font-style:normal;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;}'
    + '.bc-step2.on{border-color:var(--bc-main);background:var(--bc-tint);}.bc-step2.on i,.bc-step2.ok i{background:var(--bc-main);color:#fff;}'
    + '.bc-step2 b{display:block;font-size:13.5px;}.bc-step2 span{font-size:12px;color:var(--text-muted);}'
    + '@media(max-width:640px){.bc-sel{gap:14px;padding:12px 12px;}.bc-tiles{grid-template-columns:repeat(2,minmax(0,1fr));}.bc-stp{grid-template-columns:repeat(2,minmax(0,1fr));}.bc-trail{margin:0 -10px 6px;}}'
    + '@media(max-width:600px){.bc-grid{grid-template-columns:repeat(6,minmax(0,1fr));}}'
    + '.bc-d{border:0;border-radius:8px;padding:8px 0;text-align:center;font-size:13px;background:var(--ring-track,#e6ebec);color:var(--text-muted);cursor:default;font-family:inherit;font-weight:600;}'
    + '.bc-d.done{background:var(--bc-main);color:#fff;cursor:pointer;}'
    + '.bc-d.open{background:var(--card-bg,#fff);color:var(--bc-main);cursor:pointer;font-weight:800;box-shadow:inset 0 0 0 2px var(--bc-main);}'
    + '.bc-leg{font-size:12.5px;color:var(--text-muted);margin-top:10px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;}'
    + '.bc-leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px;}'
    + '.bc-stat{display:flex;justify-content:space-between;gap:10px;font-size:14px;padding:8px 0;border-bottom:1px solid var(--border,#eef2f3);}'
    + '.bc-stat:last-child{border-bottom:0;}.bc-stat b{text-align:right;}'
    + '.bc-next{border:1px solid var(--bc-bd);background:var(--bc-tint);}'
    + '.bc-next .bc-stat a{color:var(--bc-main);font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px;}'
    + '.bc-note{font-size:13px;color:var(--text-muted);margin-top:6px;line-height:1.55;}'
    + '.bc-warn{background:var(--bc-tint);border:1px solid var(--bc-bd);border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.55;margin:8px 0;}'
    + '.bc-steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 14px;}'
    + '.bc-s{display:flex;gap:8px;align-items:center;background:var(--card-bg,#fff);border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:9px 10px;font-size:13px;line-height:1.35;}'
    + '.bc-s .k{width:24px;height:24px;border-radius:50%;background:var(--ring-track,#e6ebec);color:var(--text-muted);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;flex:none;font-size:12.5px;}'
    + '.bc-s.done .k{background:var(--bc-main);}.bc-s.now{border:2px solid var(--bc-main);}.bc-s.now .k{background:var(--bc-main);}'
    + '.bc-s b{display:block;font-size:13.5px;}.bc-s span{color:var(--text-muted);font-size:12px;}'
    + '@media(max-width:600px){.bc-s span{display:none;}}'
    + '.bc-step{font-weight:800;font-size:15px;margin:18px 0 8px;}'
    + '.bc-sheet{margin-bottom:14px;}'
    + '.bc-sheet .wr-body{font-size:15px;}'
    + '.bc-btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;}'
    + '.bc-xday{font-size:.9em;color:var(--text-muted);}'
    + '.bc-vids{display:flex;gap:14px;flex-wrap:wrap;margin-bottom:6px;}'
    + '.bc-vid{width:260px;max-width:100%;}'
    + '.bc-vid iframe{width:100%;aspect-ratio:9/16;border:0;border-radius:12px;background:#000;}'
    + '.bc-dock{position:fixed;left:0;right:0;bottom:0;z-index:60;background:rgba(255,255,255,.96);backdrop-filter:blur(6px);border-top:1px solid var(--border,#e5e7eb);padding:10px 14px calc(10px + env(safe-area-inset-bottom));}'
    + '.bc-dock .in{max-width:980px;margin:0 auto;display:flex;gap:10px;}'
    + '.bc-dock button{flex:1;}'
    // boss 2026-12-06 «주저리 주저리 … 강조선 필요 없음, 참조 내용»: a plain grey footnote, no box, no heading
    + '.bc-pace{margin:16px 4px 0;word-break:keep-all;}.bc-pace p{margin:0;font-size:13.5px;line-height:1.6;color:var(--text-muted);}'
    + '.bc-ov{position:fixed;inset:0;z-index:200;background:rgba(10,24,28,.55);display:flex;align-items:flex-end;justify-content:center;}'
    + '@media(min-width:700px){.bc-ov{align-items:center;}}'
    + '.bc-ov .box{background:var(--card-bg,#fff);width:min(760px,100%);max-height:86vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px 0;}'
    + '@media(min-width:700px){.bc-ov .box{border-radius:18px;}}'
    + '.bc-ov .hd{padding:4px 0 12px;margin-bottom:12px;border-bottom:1px solid var(--bc-bd);}.bc-ov .hd b{font-size:21px;font-weight:800;line-height:1.4;color:var(--text-main);}'
    + '.bc-nt-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;}.bc-nt-tabs button{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--bc-bd);background:#fff;color:var(--text-main);border-radius:10px;padding:7px 12px;font:inherit;font-size:14px;font-weight:600;cursor:pointer;text-align:left;line-height:1.35;}'
    + '.bc-nt-tabs button .n{flex:none;width:20px;height:20px;border-radius:50%;background:var(--bc-tint);color:var(--bc-main);font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;}'
    + '.bc-nt-tabs button.on{background:var(--bc-main);border-color:var(--bc-main);color:#fff;}.bc-nt-tabs button.on .n{background:#fff;}'
    + '.bc-ov .box.bc-ntbox{height:86vh;display:flex;flex-direction:column;}.bc-ntbox > *{flex-shrink:0;}.bc-ntbox #bc-ov-body{flex:1 0 auto;transition:opacity .15s;}.bc-ntbox .bc-nt-wait{opacity:.35;}@media(min-width:700px){.bc-ov .box.bc-ntbox{height:min(86vh,860px);}}'
    + '.bc-nt-one{font-size:15px;font-weight:700;color:var(--bc-main);margin:0 0 12px;}'
    + '#exp-topic-badge.bc-nt-badge{background:#FFF6EC !important;color:#C2561A !important;border:1px solid #F2C39C !important;font-weight:700;}#exp-topic-badge.bc-nt-badge b{color:#C2561A !important;}#exp-topic-badge.bc-nt-badge:hover{background:#FDEBD8 !important;}'
    + '.bc-ov .wr-body{line-height:1.75;}.bc-ov .wr-body h2,.bc-ov .wr-body h3{line-height:1.4;margin:22px 0 10px;}.bc-ov .wr-body > :first-child{margin-top:4px;}'
    + '@media(max-width:640px){.bc-ov .hd b{font-size:18.5px;}}.bc-ov .tag{display:inline-block;background:var(--bc-tint);color:var(--text-mid);font-size:12.5px;font-weight:700;border-radius:8px;padding:3px 8px;margin:6px 0 8px;}'
    + '.bc-ov .ft{position:sticky;bottom:0;background:var(--card-bg,#fff);padding:12px 0 14px;border-top:1px solid var(--border,#eef2f3);margin-top:10px;}'
    + '.bc-ov .ft button{width:100%;}'
    // lecture days (boss 2026-12-22): video -> study notes -> questions, one step on screen at a time
    + '.screen.bc-lecscr{max-width:1168px;}.bc-wrap.bc-lec{max-width:1120px;}.bc-lec .bc-dock .in{max-width:1120px;}.bc-lec .bc-pane{display:none;}.bc-lec .bc-pane.on{display:block;}.bc-lec #bc-p2,.bc-lec #bc-p3{max-width:980px;margin:0 auto;}'
    + 'button.bc-s{font:inherit;font-size:13px;line-height:1.35;text-align:left;color:inherit;cursor:pointer;width:100%;}button.bc-s:hover{border-color:var(--bc-main);}button.bc-s:focus-visible{outline:2px solid #EE8A2C;outline-offset:2px;}'
    + '.bc-lec .bc-s.now{background:var(--bc-tint);}.bc-lec .bc-s .k{background:#B9C4C7;}.bc-lec .bc-s.now .k,.bc-lec .bc-s.done .k{background:var(--bc-main);}'
    + '.bc-play{position:relative;background:#000;border-radius:14px;overflow:hidden;aspect-ratio:16/9;box-shadow:0 0 0 1px #84939A;}.bc-play video{width:100%;height:100%;display:block;background:#000;}'
    + '.bc-play .err{position:absolute;inset:0;display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;color:#fff;text-align:center;padding:16px;font-size:15px;line-height:1.55;background:rgba(0,0,0,.72);}'
    + '.bc-vbar{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;justify-content:space-between;margin:12px 0 4px;}.bc-vbar .sp{display:inline-flex;border:1px solid var(--bc-bd);border-radius:10px;overflow:hidden;}'
    + '.bc-vbar .sp button{border:0;background:#fff;color:var(--bc-main);font:inherit;font-size:13.5px;font-weight:700;padding:9px 12px;cursor:pointer;}.bc-vbar .sp button.on{background:var(--bc-main);color:#fff;}'
    + '.bc-vbar .bc-vr{display:flex;gap:8px;}.bc-vbar [data-cc][hidden]{display:none;}.bc-vbar [data-cc][aria-pressed="true"]{background:var(--bc-main);color:#fff;}.bc-play video::cue{font-size:92%;line-height:1.35;}'
    // our own caption box: a device caption style (Mac, iPhone, Windows settings) replaces ::cue, and white outline letters cannot be read on our light slides (boss 2026-12-23)
    + '.bc-play{container-type:inline-size;}.bc-cap{position:absolute;left:4%;right:4%;bottom:1%;text-align:center;pointer-events:none;transition:bottom .15s;}.bc-cap[hidden]{display:none;}.bc-play.up .bc-cap{bottom:74px;}'
    + '.bc-cap span{display:inline-block;background:rgba(10,20,26,.86);color:#fff;font-size:14px;font-size:clamp(14px,1.61cqw,34px);font-weight:600;line-height:1.35;padding:.18em .6em .22em;border-radius:.3em;white-space:pre-line;}'
    + '.bc-play .fs{position:absolute;top:10px;right:10px;width:40px;height:40px;border:0;border-radius:10px;background:rgba(10,20,26,.72);color:#fff;font-size:20px;line-height:1;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .15s;}.bc-play.up .fs,.bc-play .fs:focus-visible{opacity:1;pointer-events:auto;}'
    // big play / pause in the middle (boss 2026-12-27), only with a mouse: phones and tablets have their own. It goes away when the mouse rests, so that a paused slide can be read
    + '.bc-mid{display:none;position:absolute;left:50%;top:50%;width:84px;height:84px;margin:-42px 0 0 -42px;padding:0;border:0;border-radius:50%;background:rgba(10,20,26,.66);color:#fff;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .15s,background .15s;}.bc-mid:hover{background:rgba(10,20,26,.84);}.bc-mid svg{width:42px;height:42px;fill:currentColor;display:block;margin:21px;}.bc-mid .b,.bc-play.on .bc-mid .a{display:none;}.bc-play.on .bc-mid .b{display:block;}'
    + '@media(hover:hover) and (pointer:fine){.bc-mid{display:block;}.bc-play.act .bc-mid,.bc-play.fresh .bc-mid,.bc-mid:focus-visible{opacity:1;pointer-events:auto;}}'
    + '.bc-sk{position:absolute;top:50%;transform:translateY(-50%);padding:10px 16px;border-radius:999px;background:rgba(10,20,26,.72);color:#fff;font-size:17px;font-weight:700;pointer-events:none;opacity:0;transition:opacity .2s;}.bc-sk.l{left:9%;}.bc-sk.r{right:9%;}.bc-sk.go{opacity:1;transition:none;}'
    + '.bc-play:fullscreen{width:100vw;height:100vh;aspect-ratio:auto;border-radius:0;margin:0;box-shadow:none;}'
    + '.bc-link{border:0;background:none;color:var(--bc-main);font:inherit;font-size:14.5px;font-weight:700;text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:10px 0;}'
    + '.bc-part{display:inline-block;background:var(--bc-tint);border:1px solid var(--bc-bd);border-radius:8px;padding:4px 10px;font-size:13.5px;line-height:1.5;color:var(--text-mid);margin:0 0 10px;}'
    + '.bc-ov .box.bc-vbox{width:min(1100px,100%);}'
    + '.bc-day0{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;}.bc-day0 b{display:block;font-size:15.5px;}.bc-day0 span{font-size:13.5px;color:var(--text-muted);line-height:1.5;}'
    // boss 2026-12-27: the sub-logo «Tax Law, Demystified» with Daniel and Emily; after the video was watched the box is one slim row again
    // the Crash Course title is always bigger than the sub-logo (boss 2026-12-27 «부트 캠프 크래시 코스 제목이 먼저 더 중요합니다»)
    + '.bc-day0.big{position:relative;overflow:hidden;display:block;background:#FBF7F1;border-color:#F3E6D6;padding:20px 24px;min-height:236px;}.bc-day0.big .tx,.bc-day0.big button{position:relative;z-index:1;}.bc-day0.big .tx{max-width:400px;}'
    + '.bc-day0.big strong{display:block;font-size:25px;font-weight:800;line-height:1.25;letter-spacing:-.4px;color:#354649;word-break:keep-all;}.bc-day0.big .tx img{display:block;width:142px;height:auto;margin:8px 0 14px -3px;}.bc-day0.big b{color:#232e30;}.bc-day0.big span{color:#4E5C66;}.bc-day0.big button{margin-top:12px;}'
    + '.bc-day0.big .pt{position:absolute;right:0;top:0;bottom:0;width:60%;background:url(' + HOSTS + ') right 30%/cover no-repeat;-webkit-mask:linear-gradient(90deg,transparent,#000 38%);mask:linear-gradient(90deg,transparent,#000 38%);}'
    + '@media(max-width:700px){.bc-day0.big .pt{position:static;width:auto;height:170px;margin:-20px -24px 10px;background-position:50% 25%;-webkit-mask:linear-gradient(180deg,#000 70%,transparent);mask:linear-gradient(180deg,#000 70%,transparent);}.bc-day0.big .tx{max-width:none;}}'
    + '#bc-vid-badge{margin-left:8px;border:1px solid #F2C39C;background:#fff;color:#C2561A;border-radius:999px;padding:5px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;}'
    // «Video Lectures» screen (boss 2026-12-23): every lecture in one place, no need to go through the days
    + '#screen-lectures{max-width:1168px;word-break:keep-all;overflow-wrap:break-word;}#lx-root{max-width:1120px;margin:0 auto;padding-bottom:40px;}'
    + '.lx-sub{color:var(--text-mid);font-size:15px;line-height:1.6;margin:-4px 0 18px;}'
    + '.lx-next{display:grid;grid-template-columns:minmax(0,360px) minmax(0,1fr);gap:22px;align-items:center;background:var(--bc-tint);border:1px solid var(--bc-bd);border-radius:16px;padding:16px;margin:0 0 26px;}'
    + '.lx-next .lb{font-size:13px;font-weight:800;color:var(--bc-main);}.lx-next h3{font-size:21px;line-height:1.35;margin:4px 0 6px;color:var(--text-main);}.lx-next p{margin:0 0 14px;font-size:14.5px;color:var(--text-mid);line-height:1.5;}'
    + '.lx-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:0 0 22px;}.lx-tabs button{font:inherit;text-align:left;border:1.5px solid var(--border-clr,#e5e7eb);background:var(--card-bg,#fff);border-radius:12px;padding:11px 16px;cursor:pointer;color:var(--text-main);line-height:1.35;}.lx-tabs button:hover{border-color:var(--bc-main);}.lx-tabs button:focus-visible{outline:3px solid #EE8A2C;outline-offset:2px;}'
    + '.lx-tabs b{display:block;font-size:16px;}.lx-tabs span{font-size:13.5px;color:var(--text-muted);}.lx-tabs button[aria-selected="true"]{background:var(--bc-main);border-color:var(--bc-main);color:#fff;}.lx-tabs button[aria-selected="true"] span{color:#fff;}'
    + '.lx-adm{display:inline-block;background:#354649;color:#fff;border-radius:7px;font-size:12.5px;font-weight:700;padding:4px 10px;margin:0 0 12px;}.lx-pc{margin:0 0 14px;padding:0;}.lx-pc summary{display:flex;align-items:center;gap:8px;padding:8px 14px;cursor:pointer;list-style:none;font-size:14px;line-height:1.4;}.lx-pc summary::-webkit-details-marker{display:none;}.lx-pc summary b{font-weight:600;}.lx-pc summary strong{margin-left:auto;font-variant-numeric:tabular-nums;}.lx-pc summary i{width:7px;height:7px;margin:-4px 2px 0 4px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);}.lx-pc[open] summary i{margin-top:4px;transform:rotate(225deg);}.lx-pc>div{padding:0 14px 8px;}.lx-pc p{margin:0 0 4px;font-size:12.5px;color:var(--text-mid);line-height:1.4;}.lx-pc table{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums;}.lx-pc th{font-size:12px;font-weight:700;color:var(--text-mid);}.lx-pc th,.lx-pc td{padding:3px 4px;text-align:right;border-top:1px solid var(--border-clr);}.lx-pc th:first-child,.lx-pc td:first-child{text-align:left;}.lx-pc tr.s td{font-weight:700;}.lx-soon{margin:0 0 26px;}.lx-soon b{display:block;font-size:16.5px;margin-bottom:3px;}.lx-soon span{font-size:14.5px;color:var(--text-mid);line-height:1.55;}'
    + '.lx-h + .lx-sub{margin-top:-6px;}.lx-yt .lx-by{font-size:13.5px;font-weight:700;color:var(--text-muted);margin:0 0 4px;}'
    + '.lx-h{font-size:18px;font-weight:800;color:var(--text-main);margin:0 0 12px;display:flex;justify-content:space-between;align-items:baseline;gap:12px;}.lx-h span{font-size:13.5px;font-weight:600;color:var(--text-muted);}'
    + '.lx-yt{background:var(--card-bg,#fff);border-color:var(--border-clr,#e5e7eb);}'
    + '.lx-list{list-style:none;margin:0 0 28px;padding:0;background:var(--card-bg,#fff);border:1px solid var(--border-clr,#e5e7eb);border-radius:14px;overflow:hidden;box-shadow:var(--card-shadow);}.lx-list li + li{border-top:1px solid var(--border-clr,#e5e7eb);}'
    + '.lx-pb{flex:none;display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:#8A5200;white-space:nowrap;}.lx-pb:before{content:"";width:7px;height:7px;border-radius:50%;background:#EE8A2C;}.lx-pb.ok{color:#2F6F4F;}.lx-pb.ok:before{background:#2F6F4F;}.lx-ps{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin:8px 0 0;font-size:12.5px;color:var(--text-muted);}.lx-ps button{border:1px solid var(--bc-bd);background:none;color:var(--bc-main);font:inherit;font-weight:700;border-radius:8px;padding:6px 12px;cursor:pointer;}.lx-ps button:disabled{opacity:.5;}'
    + '.lx-r{display:flex;align-items:center;gap:14px;width:100%;min-height:56px;padding:10px 18px;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;}.lx-r:hover{background:var(--bc-tint);}.lx-r:focus-visible{outline:3px solid #EE8A2C;outline-offset:-3px;}.lx-th:focus-visible{outline:3px solid #EE8A2C;outline-offset:2px;}'
    + '.lx-r .pl{flex:none;width:32px;height:32px;border-radius:50%;border:1.5px solid var(--bc-main);color:var(--bc-main);display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;}.lx-r .pl svg{width:15px;height:15px;fill:currentColor;margin-left:1px;}.lx-r.done .pl{background:#2F6F4F;border-color:#2F6F4F;color:#fff;}.lx-r.now{background:var(--bc-tint);}.lx-r.now .pl{background:var(--bc-main);color:#fff;}'
    + '.lx-r .d{flex:0 0 58px;font-size:14px;font-weight:800;color:var(--bc-main);white-space:nowrap;}.lx-r .t{flex:1;min-width:0;font-size:16px;font-weight:600;line-height:1.4;color:var(--text-main);}.lx-r .s{flex:none;font-size:13.5px;font-weight:700;color:var(--bc-main);}.lx-r.done .s{color:#2F6F4F;}.lx-r .m{flex:0 0 52px;text-align:right;font-size:14px;color:var(--text-muted);white-space:nowrap;}'
    + '.lx-th{position:relative;display:block;width:100%;aspect-ratio:16/9;background:#10141a;padding:0;border:0;border-radius:0;overflow:hidden;}.lx-next .lx-th{border-radius:12px;cursor:pointer;}.lx-th img{width:100%;height:100%;object-fit:cover;display:block;}'
    + '.lx-th .mn{position:absolute;right:8px;bottom:8px;background:rgba(10,20,26,.86);color:#fff;font-size:12.5px;font-weight:700;border-radius:7px;padding:3px 8px;}.lx-th .bar{position:absolute;left:0;right:0;bottom:0;height:5px;background:rgba(255,255,255,.55);}.lx-th .bar i{display:block;height:100%;background:var(--bc-main);}'
    + '.lx-top .sw,.bc-vbar .sw{display:none;}'      // long words (.lw) everywhere · short words with a line icon (.sw) only beside the video on a phone held sideways (boss OK 2026-12-27, folder 220)
    + '#lx-stage{flex:none;background:var(--page-bg);padding:0 1rem 8px;box-shadow:0 2px 10px rgba(0,0,0,.10);position:relative;z-index:2;touch-action:manipulation;}#lx-stage .bc-play{margin:0 calc(10px - 1rem);border-radius:12px;top:10px;margin-bottom:20px;}#lx-stage .lx-top{margin:10px 0 0;flex-wrap:nowrap;gap:6px;}#lx-stage .lx-top .bc-o{padding:10px 11px;font-size:13.5px;white-space:nowrap;}#lx-stage .lx-pn{gap:6px;}#lx-stage .bc-vbar{margin:8px 0 0;flex-wrap:nowrap;}#lx-stage .bc-vbar .bc-vr{flex:1 1 auto;}'
    + '@media(orientation:landscape){#lx-stage{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px;padding:0 max(1rem,env(safe-area-inset-right)) 0 max(0px,env(safe-area-inset-left));align-items:center;}#lx-stage .bc-play{top:0;margin:10px 0 10px 10px;height:min(calc(100dvh - 136px),45vw);width:auto;}#lx-stage{--lb:clamp(36px,calc((100dvh - 144px) / 4),44px);}#lx-stage .s{display:grid;gap:8px;width:100%;max-width:380px;}#lx-stage .lx-top{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0;}#lx-stage .lx-pn{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0;}'
    + '#lx-stage .bc-vbar{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin:0;}#lx-stage .bc-vbar .sp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-radius:12px;height:var(--lb);box-sizing:border-box;background:#fff;}#lx-stage .bc-vbar .sp button{padding:0;font-size:14.5px;}#lx-stage .bc-vbar .sp button + button{border-left:1px solid var(--bc-bd);}'
    + '#lx-stage .bc-vbar .bc-vr{display:flex;gap:8px;}#lx-stage .s .bc-o{display:flex;align-items:center;justify-content:center;gap:8px;flex:1 1 0;min-width:0;height:var(--lb);box-sizing:border-box;padding:0 10px;border:1px solid var(--bc-bd);border-radius:12px;font-size:14.5px;white-space:nowrap;}#lx-stage .s .bc-o:disabled{opacity:.45;}#lx-stage .s .bc-o[hidden]{display:none;}#lx-stage .s .bc-o svg{flex:none;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}#lx-stage .s .lw{display:none;}#lx-stage .s .sw{display:contents;}}'
    + '.lx-us{margin:0 0 28px;display:grid;gap:10px;}.lx-u{background:var(--card-bg,#fff);border:1px solid var(--border-clr,#e5e7eb);border-radius:14px;overflow:hidden;box-shadow:var(--card-shadow);}.lx-u.on{border-color:var(--bc-bd);}.lx-u .lx-list{display:none;margin:0;border:0;border-top:1px solid var(--border-clr,#e5e7eb);border-radius:0;box-shadow:none;}.lx-u.on .lx-list{display:block;}'
    + '.lx-uh{display:grid;grid-template-columns:148px minmax(0,1fr) auto 22px;gap:4px 14px;align-items:center;width:100%;min-height:60px;padding:12px 18px;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer;}.lx-uh:hover,.lx-u.on .lx-uh{background:var(--bc-tint);}.lx-uh:focus-visible{outline:3px solid #EE8A2C;outline-offset:-3px;}.lx-uh .n{font-size:13.5px;font-weight:800;color:var(--bc-main);white-space:nowrap;}.lx-uh .t{font-size:16.5px;font-weight:700;line-height:1.4;color:var(--text-main);}.lx-uh .c{font-size:13.5px;font-weight:600;color:var(--text-muted);white-space:nowrap;}.lx-uh .c.ok{color:#2F6F4F;}.lx-uh .c.no{color:#8A5200;}.lx-uh .v{width:22px;height:22px;fill:none;stroke:var(--text-muted);stroke-width:2.2;transition:transform .15s;}.lx-u.on .v{transform:rotate(180deg);}'
    + '@media(max-width:640px){.lx-uh{grid-template-columns:minmax(0,1fr) auto 20px;padding:12px 14px;gap:3px 10px;}.lx-uh .n{grid-column:1;grid-row:1;}.lx-uh .c{grid-column:2;grid-row:1;font-size:13px;}.lx-uh .t{grid-column:1/3;grid-row:2;font-size:15.5px;}.lx-uh .v{grid-column:3;grid-row:1/3;width:20px;height:20px;}}'
    + '.lx-more{font-size:14px;color:var(--text-muted);margin:-10px 0 24px;}'
    + '.lx-top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px;}.lx-pn{display:flex;gap:8px;}.lx-pn button:disabled{opacity:.4;cursor:default;}'
    + '.lx-day{display:flex;gap:14px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:14px;}.lx-day b{display:block;font-size:16px;margin-bottom:2px;}.lx-day span{font-size:14px;color:var(--text-mid);line-height:1.5;}'
    + '@media(max-width:640px){.lx-next{grid-template-columns:1fr;gap:12px;}.lx-r{flex-wrap:wrap;gap:2px 10px;padding:11px 14px;}.lx-r .pl{order:0;}.lx-r .d{flex:none;}.lx-r .s{margin-left:auto;}.lx-r .m{flex:none;margin-left:auto;}.lx-r .s + .m{margin-left:0;}.lx-r .t{order:5;flex:1 1 100%;padding-left:42px;font-size:15.5px;}#lx-root .bc-play{margin:0 calc(10px - 1rem);border-radius:12px;}.lx-top .bc-o{padding:9px 12px;font-size:13.5px;}.lx-day button{width:100%;}}@media(min-width:1025px) and (max-width:1200px){.header-sub{display:none;}}'   // room for the new menu item
    + '@media(max-width:600px){.bc-lec .bc-s{flex-direction:column;gap:4px;text-align:center;padding:9px 4px;}.bc-play{margin:0 calc(10px - 1rem);border-radius:12px;}.bc-ov .bc-play{margin:0 -8px;}.bc-lec .bc-s span{display:block;}.bc-lec .bc-s .k{display:flex;}.bc-lec .bc-s span span{font-size:11.5px;}.bc-vbar .bc-vr{flex:1 1 100%;}.bc-vbar .bc-o{flex:1;padding:9px 8px;}.bc-lec .bc-s b{font-size:13px;}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function root(){ return document.getElementById('bc-root'); }
  function rpc(name, args){ return sb.rpc(name, args || {}).then(function(r){ if (r.error) throw r.error; return r.data; }); }
  // boss 2026-12-30 «90일 단기 완성 부트캠프 박스가 제일 늦게 떠요 … 계속 반복이 되고»: one request at a time (two ran side by side at every start)
  var OVP = null, OV_U = '';   // the request on its way, and the user the last answer belongs to ('' = asked before the app knew the user)
  function uid(){ try { return SB_USER ? SB_USER.id : ''; } catch(e){ return ''; } }
  function loadOV(force){
    var u = uid();
    if (!force && OV && Date.now() - OV_AT < 60000 && (OV_U === u || (!OV_U && OV.access !== 'none'))) return Promise.resolve(OV);
    if (OVP && OVP.u === u) return OVP.p;
    if (OVP && !OVP.u) return OVP.p.then(function(o){ return o && o.access === 'none' ? loadOV(true) : o; });   // asked before the sign-in was known: only a «none» is asked again
    var me = { u: u }, t0 = Date.now();
    me.p = rpc('bootcamp_overview', { p_track: TRACK }).then(function(o){
      if (OVP === me) OVP = null;
      if (OV && OV_AT > t0 && OV_U === u) return OV;   // a day was saved meanwhile: that answer is newer
      OV = eaOnly(o); OV_AT = Date.now(); OV_U = u; return OV;
    }, function(e){ if (OVP === me) OVP = null; throw e; });
    OVP = me;
    return me.p;
  }
  function loadTitles(){
    return Promise.resolve(typeof _wrTitlesLoad === 'function' ? _wrTitlesLoad() : null).then(function(tm){
      if (tm) Object.keys(tm).forEach(function(k){ TITLES[k] = en() ? (tm[k].title_en || tm[k].title_ko) : (tm[k].title_ko || tm[k].title_en); });
    }, function(){});
  }
  function titleOf(code){ return TITLES[code] || ''; }

  // ── course helpers ──
  function courseOf(code){ return ((OV && OV.courses) || []).filter(function(c){ return c.code === code; })[0] || null; }
  function prog(code){ return ((OV && OV.progress) || []).filter(function(p){ return p.course === code; }); }
  function doneSet(code){ var s = {}; prog(code).forEach(function(p){ if (p.done) s[p.day] = true; }); return s; }
  function courseDone(code){ var c = courseOf(code); return c && c.done >= c.days; }
  function curCourse(){ var e = OV && OV.enrollment; return (e && (VIEW_COURSE || admTab() || e.current_course)) || null; }
  function nextDay(code){ var c = courseOf(code), d = doneSet(code), x = 1; if (!c) return 1; while (d[x] && x <= c.days) x++; return x; }
  function dayRow(code, day){ var c = courseOf(code); return c && (c.day_sheets || []).filter(function(r){ return r[0] === day; })[0]; }
  function dayTopics(code, day){ var r = dayRow(code, day); return r ? (r[1] || []).map(titleOf).filter(Boolean).join(' · ') : ''; }
  function dayQ(code, day){ var r = dayRow(code, day); return r ? (r[3] || 0) : 0; }
  // streak = consecutive calendar days with a finished bootcamp day (needs progress.done_at from the server; hidden until then)
  function streak(code){
    var ds = {}; prog(code).forEach(function(p){ if (p.done && p.done_at) ds[String(p.done_at).slice(0, 10)] = true; });
    if (!Object.keys(ds).length) return 0;
    var d = new Date(), k = 0, key = function(x){ return x.toISOString().slice(0, 10); };
    if (!ds[key(d)]) d.setDate(d.getDate() - 1);
    while (ds[key(d)]){ k++; d.setDate(d.getDate() - 1); }
    return k;
  }
  // resume inside a day: the questions answered so far, until the day is done
  //   part = { ids: [...], correct: n, res: { id: [choice, 1 = right] } } · kept in the browser AND on the server
  //   (boss 2026-12-19: continue on any device) · server copy = bootcamp_day.part (fresh) or bootcamp_overview progress[].part
  var SRVPART = {}, PUSHED = {};
  // the day lists of the EA courses follow the video lectures since 2026-12: '_v' = a browser copy made on the old lists is not read (the server copy is)
  function partKey(code, day){ return 'px_bc_part_' + TRACK + '_' + code + '_' + day + (IS_RE ? '' : '_v'); }
  var DAYIDS = {};   // question list of a day, once the day was loaded
  // answers of questions that are not in the day (any more) do not count for the day
  function keepDay(o, ids){
    if (!ids || o.ids.every(function(id){ return ids.indexOf(id) >= 0; })) return o;
    var n = o.ids.length, res = {};
    o.ids = o.ids.filter(function(id){ return ids.indexOf(id) >= 0; });
    o.ids.forEach(function(id){ if (o.res[id]) res[id] = o.res[id]; });
    var known = Object.keys(res), ok = known.filter(function(id){ return Number(res[id][1]) === 1; }).length;
    o.correct = known.length >= o.ids.length ? ok : Math.min(o.ids.length, Math.max(ok, o.correct - (n - o.ids.length)));
    o.res = res;
    return o;
  }
  function normPart(x){
    x = x || {};
    var res = {}; if (x.res && typeof x.res === 'object' && !Array.isArray(x.res)) Object.keys(x.res).forEach(function(k){ if (Array.isArray(x.res[k])) res[k] = x.res[k].slice(); });
    return { ids: Array.isArray(x.ids) ? x.ids.slice() : [], correct: Number(x.correct) || 0, res: res };
  }
  function joinPart(a, b){
    var o = normPart(a), x = normPart(b);
    x.ids.forEach(function(id){ if (o.ids.indexOf(id) < 0) o.ids.push(id); });
    Object.keys(x.res).forEach(function(id){ if (!o.res[id]) o.res[id] = x.res[id]; });
    var known = o.ids.filter(function(id){ return o.res[id]; });
    var ok = known.filter(function(id){ return Number(o.res[id][1]) === 1; }).length;
    o.correct = known.length >= o.ids.length ? ok : Math.min(o.ids.length, Math.max(ok, o.correct, x.correct));
    return o;
  }
  function part(code, day){
    if (doneSet(code)[day]){ clearPart(code, day); return normPart(null); }   // a finished day starts fresh if opened again
    var loc = null; try { loc = JSON.parse(localStorage.getItem(partKey(code, day)) || 'null'); } catch(e){}
    var srv = SRVPART[code + '_' + day];
    if (srv === undefined){ var r = prog(code).filter(function(p){ return Number(p.day) === Number(day) && !p.done; })[0]; srv = r ? r.part : null; }
    var o = joinPart(loc, srv), L1 = eaAdm() && S.edition ? String.fromCharCode(65 + Number(S.edition) - 2024) : '';   // administrator: saved answers of the other edition (C / D) do not count
    if (L1) o = keepDay(o, o.ids.filter(function(id){ return String(id).charAt(0) === L1; }));
    return keepDay(o, DAYIDS[code + '_' + day]);
  }
  function savePart(code, day, p){
    try { localStorage.setItem(partKey(code, day), JSON.stringify(p)); } catch(e){}
    var k = code + '_' + day;
    if (!p || !p.ids || !p.ids.length || PUSHED[k] === p.ids.length) return;
    PUSHED[k] = p.ids.length;
    rpc('bootcamp_part_save', { p_course: code, p_day: day, p_part: { ids: p.ids, correct: p.correct || 0, res: p.res || {} } })
      .then(function(m){ if (m) SRVPART[k] = m; }, function(){ delete PUSHED[k]; });
  }
  function clearPart(code, day){ try { localStorage.removeItem(partKey(code, day)); } catch(e){} delete SRVPART[code + '_' + day]; delete PUSHED[code + '_' + day]; }
  function trialLine(){ return trialUser() ? '<div class="tr">🎁 ' + esc(trialText('무료 체험 중에도 이용할 수 있습니다 · 하루 최대 10문제', 'Included in your free trial · up to 10 questions a day')) + '</div>' : ''; }

  // ── the dark card (dashboard + top of the course map) ──
  function heroHtml(where){
    var e = OV && OV.enrollment, code = curCourse(), c = code && courseOf(code);
    var dash = where === 'dash';
    var open = '<div class="bc-hero' + (dash ? ' dash' : '') + '"' + (dash ? ' onclick="showScreen(\'bootcamp\')"' : '') + '><div class="ic">' + ICON_LINE.replace('class="nav-ico"', '') + '</div><div>';
    var title = '<div class="t">' + esc(NAME()) + (courseLabel() ? ' · ' + esc(courseLabel()) : '') + '</div>';
    if (!e || !c){
      if (!dash && courseLabel()) title = '<div class="t">' + esc(L(courseLabel() + ' 코스', courseLabel() + ' course')) + '</div>';
      return open + title
        + '<div class="s">' + esc(L('이론 학습과 문제 풀이를 한 코스로 · 하루 90분, 90일이면 시험 범위 완성', 'Study notes and practice questions in one course · 90 minutes a day, 90 days for the whole exam')) + '</div>'
        + trialLine() + '</div>'
        + '<button class="bc-b go" onclick="event.stopPropagation();' + (dash ? 'showScreen(\'bootcamp\')' : 'PXBootcamp.startDefault()') + '">' + esc(L('부트캠프 시작하기', 'Start the course')) + ' →</button></div>';
    }
    var nd = nextDay(code), done = c.done, pct = Math.round(100 * done / c.days), sk = streak(code);
    var p = part(code, nd), qn = dayQ(code, nd), resume = p.ids.length > 0 && p.ids.length < qn;
    var finished = done >= c.days;
    var line = '<b>Day ' + (finished ? c.days : nd) + ' / ' + c.days + '</b> · ' + esc(L('남은 날 ' + (c.days - done) + '일', (c.days - done) + ' days left')) + (sk ? ' · 🔥 ' + esc(L(sk + '일 연속', sk + '-day streak')) : '');
    var flow = dash ? '' : dayFlow(code, nd, L(qn + '문제', qn + ' questions'));
    var today = finished ? '' : '<div class="today">' + (flow ? '' : '📖 ') + esc(L('오늘: ', 'Today: ')) + esc(dayTopics(code, nd) || ('Day ' + nd)) + (flow || ' · ' + esc(L(qn + '문제', qn + ' questions'))) + '</div>';
    var btn = finished
      ? '<button class="bc-b go" onclick="event.stopPropagation();showScreen(\'bootcamp\')">' + esc(L('다음 단계 보기', 'Next steps')) + ' →</button>'
      : resume
        ? '<button class="bc-b go" onclick="event.stopPropagation();PXBootcamp.resume(\'' + esc(code) + '\',' + nd + ')">' + esc(L('이어서 하기 · ' + p.ids.length + '/' + qn, 'Continue · ' + p.ids.length + '/' + qn)) + ' →</button>'
        : '<button class="bc-b go" onclick="event.stopPropagation();PXBootcamp.open(\'' + esc(code) + '\',' + nd + ')">' + esc(L('오늘 공부 시작하기', 'Start today\'s study')) + ' →</button>';
    return open + title + '<div class="s">' + line + '</div><div class="pb"><i style="width:' + pct + '%"></i></div>' + today + trialLine() + '</div>' + btn + '</div>';
  }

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
    // boss 2026-12-27: Dashboard, Study, Crash Course, Mock Exam, War Room («모의고사보다는 부트캠프를 더 많이»); fall back to the end
    var wr = document.getElementById('nav-mock');
    if (wr && wr.parentNode){
      var b0 = document.createElement('button'); b0.className = 'nav-btn'; b0.id = 'nav-bootcamp';
      b0.onclick = function(){ showScreen('bootcamp'); try { closeDrawer(); } catch(e){} };
      b0.innerHTML = ICON_LINE + '<span>' + esc(L('부트캠프', 'Crash Course')) + '</span>';
      wr.parentNode.insertBefore(b0, wr);
    } else if (an && an.parentNode){
      var b = document.createElement('button'); b.className = 'nav-btn'; b.id = 'nav-bootcamp';
      b.onclick = function(){ showScreen('bootcamp'); try { closeDrawer(); } catch(e){} };
      b.innerHTML = ICON_LINE + '<span>' + esc(L('부트캠프', 'Crash Course')) + '</span>';
      an.parentNode.insertBefore(b, an.nextSibling);
    }
    // boss 2026-12-03 «모바일에서 부트 캠프 메뉴가 없어 집니다»: the phone menu (drawer) gets the same item, before Mock Exam like the top menu (2026-12-27)
    var mw = document.getElementById('mob-mock');
    if (mw && mw.parentNode && !document.getElementById('mob-bootcamp')){
      var mb = document.createElement('button'); mb.className = 'mobile-nav-item'; mb.id = 'mob-bootcamp'; mb.type = 'button';
      mb.onclick = function(){ showScreen('bootcamp'); try { closeDrawer(); } catch(e){} };
      mb.innerHTML = ICON_LINE.replace('class="nav-ico"', 'class="mob-ico"') + '<span>' + esc(L('부트캠프', 'Crash Course')) + '</span>';
      mw.parentNode.insertBefore(mb, mw);
    }
    // boss 2026-12-23: «Video Lectures» gets its own screen and its own menu item, right after War Room. RE (boss 2027-01-01): the same, but the menu item stays away until the server has lectures for this member (reLecs)
    if (!document.getElementById('screen-lectures')){
      var ls = document.createElement('div'); ls.id = 'screen-lectures'; ls.className = 'screen'; ls.innerHTML = '<div id="lx-root"></div>';
      scr.parentNode.insertBefore(ls, scr.nextSibling);
      [['nav-warroom', 'nav-btn', 'nav-lectures', 'nav-ico'], ['mob-warroom', 'mobile-nav-item', 'mob-lectures', 'mob-ico']].forEach(function(m){
        var at = document.getElementById(m[0]); if (!at || !at.parentNode) return;
        var bt = document.createElement('button'); bt.type = 'button'; bt.className = m[1]; bt.id = m[2];
        bt.onclick = function(){ LXV = null; showScreen('lectures'); try { closeDrawer(); } catch(e){} };
        bt.innerHTML = ICON_LEC.replace('class="nav-ico"', 'class="' + m[3] + '"') + '<span>' + esc(LECM()) + '</span>';
        if (IS_RE) bt.style.display = 'none';
        at.parentNode.insertBefore(bt, at.nextSibling);
      });
    }
    // boss 2026-12-03: the menu label follows the language switch (KO «부트캠프» / EN «Crash Course»); the dashboard box too
    if (typeof window.applyLang === 'function' && !window.applyLang._bc){
      var _al = window.applyLang;
      window.applyLang = function(){
        var r = _al.apply(this, arguments);
        try {
          var sp = document.querySelector('#nav-bootcamp span'); if (sp) sp.textContent = L('부트캠프', 'Crash Course');
          var sm = document.querySelector('#mob-bootcamp span'); if (sm) sm.textContent = L('부트캠프', 'Crash Course');
          ['#nav-lectures span', '#mob-lectures span'].forEach(function(q){ var e = document.querySelector(q); if (e) e.textContent = LECM(); });
          if (typeof window.updateResumeBadge === 'function' && document.getElementById('resume-badge')) window.updateResumeBadge();
          try { [].forEach.call(document.querySelectorAll('.bc-ov'), function(o){ if (o._relang && o._pl !== (en() ? 'en' : 'ko')) o._relang(); }); } catch(e){}
          try { sessionLabel(); } catch(e){}
          try { var eb = document.getElementById('exp-topic-badge'); if (eb && eb.classList.contains('bc-nt-badge')) notesBadge(); } catch(e){}   // boss: «오늘의 학습 노트» follows the language switch   // boss: the floating button follows the language too
          refreshDash();
          var bs = document.getElementById('screen-bootcamp'); if (bs && bs.classList.contains('active')) showScreen('bootcamp');
          var lxs = document.getElementById('screen-lectures'); if (lxs && lxs.classList.contains('active')) showScreen('lectures');
        } catch(e){}
        return r;
      };
      window.applyLang._bc = true;
    }
    // boss 2026-12-03: the bootcamp section sits BELOW the mock exam / War Room row, with a section title like «약점 보강 · National Top 3»
    var card = document.createElement('div'); card.id = 'bc-dash-card';
    var anchor = document.getElementById('dash-mock') || document.getElementById('dash-hero');
    if (anchor && anchor.parentNode === dash) dash.insertBefore(card, anchor.nextSibling); else dash.insertBefore(card, dash.firstChild);
    // topic links inside the bootcamp open as an overlay (boss «1번 동의»): catch them before the War Room handler
    scr.addEventListener('click', function(ev){
      var a = ev.target && ev.target.closest && ev.target.closest('a.wr-xref');
      if (!a) return;
      ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      openTopic(a.getAttribute('data-code'));
    }, true);
    refreshDash();
  }
  // the first free days of a trial member: 0 = no such days (paid member, or a course without them)
  function free7(){ return trialUser() ? (FREE_LAST[curCourse() || (IS_RE ? 'RE-' + TRACK.slice(3).toUpperCase() : EA_ONLY[0])] || 0) : 0; }
  function free7Row(code, f){
    var nd = nextDay(code), d = '';
    for (var i = 1; i <= f; i++) d += '<i class="' + (i < nd ? 'k' : i === nd ? 'n' : '') + '">' + (i < nd ? '✓' : i) + '</i>';
    return '<div class="bc-f7" role="img" aria-label="' + esc(L('첫 ' + f + '일 무료 · 오늘은 Day ' + nd, 'First ' + f + ' days free · today is Day ' + nd)) + '"><b>' + esc(L('첫 ' + f + '일 무료', 'First ' + f + ' days free')) + '</b><span>' + d + '</span></div>';
  }
  // dashboard box: click = open the bootcamp page; the day starts there (boss 2026-12-03 «부트 버튼을 누르면 부트 페이지로 들어가서 거기서 시작»)
  // boss 2026-12-23: a day with a video lecture says video → study notes → questions (lec = that day's lecture, null = the old two steps)
  function dashCardHtml(lec){
    var e = OV && OV.enrollment, code = curCourse(), c = code && courseOf(code);
    // boss 2026-12-10 «박스를 보는 사람들이 90일 부트캠프는 이론을 공부하고 실전 문제를 푼다는 것을 알 수 있도록 … 날짜와 진도에 너무 강조하지 않도록»:
    // the box leads with «theory → practice questions»; Day N of 90 is a small detail line, no «days left»
    var ln = function(x, m){ return '<span' + (m ? ' class="m" title="' + esc(x) + '"' : '') + '>' + esc(x) + '</span>'; };
    var pct = 0, sub, head = L('이론을 공부하고 실전 문제를 풉니다', 'Use study notes, then solve practice questions');
    var f7 = free7(), f7new = f7 && (!e || !c), f7on = f7 && !f7new && nextDay(code) <= f7;
    if (!e || !c){
      if (lec) head = L('비디오 강의를 보고, 이론을 읽고, 문제를 풉니다', 'Watch the lecture, read the study notes, answer questions');
      sub = (lec ? ln(L('🎬 비디오 강의', '🎬 Video lecture')) : '') + ln(L('📖 이론', '📖 Study notes')) + ln(L('✍️ 실전 문제', '✍️ Practice questions')) + ln(L('⏱ 하루 90분', '⏱ 90 min a day'));
      if (f7new){
        head = L('첫 ' + f7 + '일을 무료로 공부하세요', 'Study the first ' + f7 + ' days free');
        sub = ln(lec ? L('🎬 비디오 강의, 📖 이론, ✍️ 문제 전부', '🎬 Video lectures, 📖 study notes and ✍️ questions') : L('📖 이론과 ✍️ 문제 전부', '📖 Study notes and ✍️ questions'));
      }
    } else {
      var nd = nextDay(code), done = c.done, qn = dayQ(code, nd);
      pct = Math.round(100 * done / c.days);
      if (done >= c.days){
        head = L('90일 완주!', 'All 90 days done!');
        sub = ln(L('시험 범위 한 바퀴 완성! 다음 단계를 확인하세요', 'One full lap done! See your next steps'), 'm');
      } else {
        head = lec ? L('오늘: 비디오 강의 → 이론 → 문제', 'Today: video lecture → study notes → questions') : L('오늘: 이론 공부 → 실전 문제 풀이', 'Today: study notes → practice questions');
        sub = (lec ? ln(L('🎬 비디오 ' + vmin(lec) + '분', '🎬 Video ' + vmin(lec) + ' min')) : '') + ln('📖 ' + (dayTopics(code, nd) || L('이론', 'Study notes')), 'm')
          + '<span>' + esc(qn ? L('✍️ 문제 ' + qn + '개', '✍️ ' + qn + ' questions') : L('✍️ 실전 문제', '✍️ Practice questions')) + '<i> · Day ' + nd + '</i></span>';
      }
    }
    var v = Math.max(0, Math.min(100, pct));
    var ring = '<div class="bc-ring' + (v >= 100 ? ' pr-full' : '') + '" role="img" aria-label="' + v + '%" style="background:conic-gradient(var(--bc-main) 0 ' + v + '%,#F6D6B8 ' + v + '% 100%);">'
      + (v > 0 ? '<span class="pr-cap"></span><span class="pr-cap" style="transform:rotate(' + (v * 3.6) + 'deg);"></span>' : '')
      + '<span class="pr-n"><b>' + v + '<i>%</i></b></span></div>';
    if (f7new) ring = '<button type="button" class="bc-b f7go" onclick="event.stopPropagation();showScreen(\'bootcamp\')">' + esc(L('Day 1 시작하기', 'Start Day 1')) + ' →</button>';
    return '<div class="sts-section-title">' + esc(NAME()) + (courseLabel() ? ' · ' + esc(courseLabel()) : '') + '</div>'
      + '<div class="bc-pc' + (f7new ? ' f7' : '') + '" role="button" tabindex="0" onclick="showScreen(\'bootcamp\')" onkeydown="if(event.key===\'Enter\')showScreen(\'bootcamp\')">'
      + '<div class="tp"><div class="ico">' + ICON_LINE.replace('class="nav-ico"', '') + '</div>'
      + (f7new ? '' : f7on ? free7Row(code, f7) : trialUser() ? '<div class="sub">🎁 ' + esc(trialText('무료 체험 중에도 이용 가능 · 하루 최대 10문제', 'Included in your free trial · up to 10 questions a day')) + '</div>' : '') + '</div>'
      + '<div class="bd"><div class="tt">' + esc(head) + '</div><div class="sub ln">' + sub + '</div></div>'
      + ring + '</div>';
  }
  // boss 2026-12-03 «부트 박스 두께도 … 모의고사 워룸박스와 통일»: same padding as .prem-card, and at least as tall as the mock / War Room tiles
  function syncDashHeight(){
    var pc = document.querySelector('#bc-dash-card .bc-pc'); if (!pc) return;
    var t = 0; [].forEach.call(document.querySelectorAll('.prem-card'), function(e){ if (e.offsetHeight > t) t = e.offsetHeight; });
    pc.style.minHeight = t && window.innerWidth > 640 ? t + 'px' : '';   // phones: the two tiles are narrow and tall there, so the box keeps its own low height (2026-12-27)
  }
  window.addEventListener('resize', function(){ syncDashHeight(); });
  // the box: 1) the box of the last visit stands there at once, 2) it is drawn new ONE time when everything it says is known
  var DASH_KEY = 'px_bc_dash_' + TRACK, DASH_V = 1, DASH_H = null, DASH_N = 0;   // DASH_V: +1 when the look of the box changes
  function appReady(){ try { return !!(SB_USER && S && S.questions && S.questions.length); } catch(e){ return false; } }
  function dashPut(box, h){ if (DASH_H === h && box.firstChild) return; DASH_H = h; box.innerHTML = h; syncDashHeight(); setTimeout(syncDashHeight, 900); }
  function dashOld(box){
    if (box.firstChild || !uid()) return;
    try { var c = JSON.parse(localStorage.getItem(DASH_KEY) || 'null'); if (c && c.v === DASH_V && c.u === uid() && c.en === en() && c.h) dashPut(box, c.h); } catch(e){}
  }
  // real estate (boss 2027-01-01 «부동산 앱에도 EA처럼 같이 준비»): the server decides which lectures a member sees. None = no menu item and no box, the app looks as before.
  var RELU = null, RELX = [];
  function reLecs(){
    var u = uid(); if (!IS_RE || !u) return;
    if (RELU === u) return reLecDraw();
    RELU = u; rpc('bootcamp_lecture_list', { p_track: TRACK }).then(function(d){ RELX = ((d && d.lectures) || []).filter(function(x){ return x.seconds; }); reLecDraw(); }, function(){ RELU = null; });
  }
  function reLecDraw(){
    ['nav-lectures', 'mob-lectures'].forEach(function(id){ var b = document.getElementById(id); if (b) b.style.display = RELX.length ? '' : 'none'; });
    var v = document.getElementById('dash-videos'), b = document.getElementById('dash-lectures'), x = RELX[0];
    if (!x){ if (b) b.remove(); return; }
    if (!b){ if (!v) return; b = document.createElement('div'); b.id = 'dash-lectures'; b.style.cssText = 'word-break:keep-all;overflow-wrap:break-word;'; v.parentNode.insertBefore(b, v); }
    b.innerHTML = '<div class="sts-section-title">' + esc(lxName()) + '</div><div class="lx-next"><button type="button" class="lx-th" onclick="PXBootcamp.lecture(\'' + esc(x.course) + '\',' + x.day + ')" aria-label="' + esc(L('Day ' + x.day + ' 강의 보기', 'Watch the Day ' + x.day + ' lecture')) + '">' + lxThumb(x, 0) + '</button><div>'
      + '<h3>' + esc(L('이해하기 쉬운 부동산 비디오 강의', 'Real Estate Video Lectures That Are Easy to Understand')) + '</h3><p>' + esc(L('빅토리아와 라이언이 집과 동네 이야기로 시작해 시험에 나오는 용어까지 대화로 풀어 드립니다. 영어 강의이며, 새로운 비디오가 계속 업데이트됩니다.', 'Victoria and Ryan start with a house, a street or a family, and then give you the word that the exam uses. New videos are added all the time.')) + '</p>'
      + '<div style="display:flex;flex-wrap:wrap;gap:10px;"><button class="bc-b" onclick="PXBootcamp.lectures()">' + esc(L('강의 모두 보기', 'See all lectures')) + '</button><button class="bc-o" onclick="showScreen(\'bootcamp\')">' + esc(L('90일 부트캠프 열기', 'Open the Crash Course')) + '</button></div></div></div>';
  }
  function refreshDash(){
    reLecs();
    var box = document.getElementById('bc-dash-card'); if (!box) return;
    dashOld(box);
    if (!appReady()){ loadOV(false).then(function(){}, function(){}); return; }   // trial or paid is not known yet: ask early, draw when the app is ready
    var me = ++DASH_N;
    loadOV(false).then(function(){
      if (me !== DASH_N) return;
      if (!OV || !(OV.courses || []).length || OV.access === 'none'){ DASH_H = null; box.innerHTML = ''; try { localStorage.removeItem(DASH_KEY); } catch(e){} return; }
      var code = OV.enrollment ? curCourse() : (OV.courses[0] || {}).code, day = OV.enrollment ? nextDay(code) : 0, k = dk(code, day);
      var draw = function(lec){
        if (me !== DASH_N) return;
        var h = dashCardHtml(lec); dashPut(box, h);
        try { localStorage.setItem(DASH_KEY, JSON.stringify({ v: DASH_V, u: uid(), en: en(), h: h })); } catch(e){}
      };
      var lecP = !code ? Promise.resolve(null) : (k in LEC) ? Promise.resolve(LEC[k]) : loadLecture(code, day);
      return loadTitles().then(function(){
        var late = false, t = setTimeout(function(){ late = true; draw(null); }, 1500);   // a very slow line: do not wait longer for the video line
        return lecP.then(function(lec){ clearTimeout(t); if (!late || lec) draw(lec || undefined); });
      });
    }).then(function(){}, function(){});   // no connection: what stands there stays
  }

  // ── course map ──
  async function render(){
    ensureDom();
    var el = root(); if (!el) return;
    if (VIEW) return renderDay(VIEW.course, VIEW.day);
    closePlayer(); lecMode(false);
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + '</div><div class="bc-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>';
    try { await loadOV(true); await loadTitles(); }
    catch(e){ el.innerHTML = '<div class="section-title">' + esc(NAME()) + '</div><div class="bc-card">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>'; return; }
    var head = '<div class="section-title">' + esc(NAME()) + '</div>'
      + '<div class="bc-sub" id="bc-sub90">' + esc(L('이론 학습과 문제 풀이를 한 코스로. 하루 90분: 그날 주제의 이론을 30~45분 읽고, 같은 주제의 문제를 45~60분 풉니다.',
          'Study notes and practice questions in one course. 90 minutes a day: read the day\'s study notes (30–45 min), then answer questions on the same topic (45–60 min).')) + '</div>';
    var courses = OV.courses || [];
    if (!courses.length){ el.innerHTML = head + '<div class="bc-card">' + esc(L('곧 공개됩니다.', 'Opening soon.')) + '</div>'; return; }
    if (OV.access === 'none'){
      el.innerHTML = head + '<div class="bc-card">' + esc(L('부트캠프는 회원 전용입니다.', 'The course is for members.'))
        + '<div class="bc-btns"><button class="btn-primary" onclick="showPricingModal()">' + esc(L('Pro 시작하기', 'Upgrade to Pro')) + '</button></div></div>';
      return;
    }
    // boss 2026-12-03 «중복내용이 너무 많아요»: the start view says each thing once — no page subtitle here, the card and the 3 steps carry it
    if (!OV.enrollment){ el.innerHTML = '<div class="section-title">' + esc(NAME()) + '</div>' + (SINGLE ? heroHtml('map') : '') + startHtml(courses); lecTexts((courses[0] || {}).code); return; }
    el.innerHTML = head + mapHtml();
    welcomeCard(curCourse()); lecTexts(curCourse()); dayLecs();
  }

  // boss 2026-12-22: the 90 minutes = video 10–15 · notes 30–45 · questions 30–45. Said only when lectures are open to this member (Day 0 exists for them).
  function lecTexts(course){
    if (!course) return;
    loadLecture(course, 0).then(function(lec){
      if (!lec) return;
      var a = document.getElementById('bc-sub90'), b = document.getElementById('bc-plan90'), row = function(k, t){ return '<div class="bc-stat"><span>' + esc(k) + '</span><b>' + esc(t) + '</b></div>'; };
      if (a) a.textContent = L('하루 90분: 비디오 강의로 먼저 이해하고(10~20분), 이론을 읽고(30~45분), 같은 주제의 문제를 풉니다(30~45분).', '90 minutes a day: watch the lecture (10–20 min), read the study notes (30–45 min), then answer questions on the same topic (30–45 min).');
      if (b) b.innerHTML = row(L('① 비디오 강의 10~20분', '① Video lecture · 10–20 min'), L('쉬운 설명으로 먼저 이해합니다', 'Understand the topic first')) + row(L('② 이론 30~45분', '② Study notes · 30–45 min'), L('같은 주제를 글로 정리합니다', 'Read the same topic'))
        + row(L('③ 문제 30~45분', '③ Questions · 30–45 min'), L('배운 내용을 확인합니다', 'Check what you learned')) + row('Day 1 → 90', L('다 풀고 다음 날로 넘어가세요', 'Finish a day to open the next'));
    });
  }

  function startHtml(courses){
    if (SINGLE){
      return '<div class="bc-card"><h3>' + esc(L('이렇게 진행합니다', 'How it works')) + '</h3>'
        + '<div id="bc-plan90"><div class="bc-stat"><span>' + esc(L('① 이론 30~45분', '① Study notes · 30–45 min')) + '</span><b>' + esc(L('그날 주제의 이론을 읽습니다', 'Read the day\'s topic')) + '</b></div>'
        + '<div class="bc-stat"><span>' + esc(L('② 문제 45~60분', '② Questions · 45–60 min')) + '</span><b>' + esc(L('같은 주제의 문제' + (IS_RE ? ' · 하루 약 15문제' : ''), 'Same topic' + (IS_RE ? ' · about 15 a day' : ''))) + '</b></div>'
        + '<div class="bc-stat"><span>' + esc(L('③ Day 1 → 90', '③ Day 1 → 90')) + '</span><b>' + esc(L('다 풀고 다음 날로 넘어가세요', 'Finish a day to open the next')) + '</b></div></div></div>';
    }
    return '<div class="bc-card" style="margin-bottom:14px;"><b>' + esc(L('먼저 Part 순서를 선택해 주세요.', 'First, choose your Part order.')) + '</b>'
      + '<div class="bc-note">' + esc(L('각 Part는 90일 코스입니다. 한 Part를 마친 후 모의고사를 보고 다음 Part로 넘어갑니다.', 'Each Part is a 90-day course. After a Part, take its mock exam, then move to the next Part.')) + '</div></div>'
      + '<div class="bc-orders">' + ORDERS.map(function(x, i){
          return '<button class="bc-order" onclick="PXBootcamp.start(' + i + ')"><b>' + esc(L(x.ko, x.en)) + '</b>'
            + '<div class="bc-path">' + x.o.map(function(c){ return c.replace('EA-P', 'Part '); }).join(' → ') + '</div>'
            + '<span>' + esc(L(x.ko2, x.en2)) + '</span></button>';
        }).join('') + '</div>';
  }

  function mapHtml(){
    var e = OV.enrollment, adm = eaAdm(), order = adm ? EA_ALL : (e.course_order || []), cur = curCourse();
    var tabs = order.length > 1 ? '<div class="bc-tabs">' + order.map(function(code, i){
        var c = courseOf(code); if (!c) return '';
        var open = adm || i === 0 || courseDone(order[i - 1]);
        return '<button class="bc-tab' + (code === cur ? ' on' : '') + '"' + (open ? '' : ' disabled') + ' onclick="PXBootcamp.tab(\'' + esc(code) + '\')">'
          + esc(code.replace('EA-P', 'Part ')) + ' · ' + c.done + '/' + c.days + '</button>';
      }).join('') + '</div>' : '';
    var c = courseOf(cur); if (!c) return tabs;
    var done = doneSet(cur), nd = nextDay(cur);
    var days = c.days || 90, rows = c.day_sheets || [];
    if (!SEL || SEL.course !== cur) SEL = { course: cur, day: Math.min(nd, days) };
    var doneN = Object.keys(done).length;
    // «so far» — from this course's finished days (answered / correct come from the server)
    var ans = 0, cor = 0, topics = {}, allTopics = {};
    prog(cur).forEach(function(p){ if (p.done){ ans += p.answered || 0; cor += p.correct || 0; } });
    rows.forEach(function(r){ (r[1] || []).forEach(function(s){ allTopics[s] = 1; if (done[r[0]]) topics[s] = 1; }); });
    var acc = ans ? Math.round(100 * cor / ans) : 0, rest = Math.max(0, (c.bank_q || 0) - (c.course_q || 0));
    var pct = days ? Math.round(100 * doneN / days) : 0;
    var ring = function(v){ var r = 26, cc = 2 * Math.PI * r; return '<svg viewBox="0 0 64 64" class="bc-tr-ring"><circle cx="32" cy="32" r="' + r + '" fill="none" stroke="#F6D6B8" stroke-width="7"/>'
      + '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="var(--bc-main)" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + (cc * v / 100).toFixed(1) + ' ' + cc.toFixed(1) + '" transform="rotate(-90 32 32)"/>'
      + '<text x="32" y="37" text-anchor="middle" font-size="15" font-weight="800" fill="var(--bc-main)">' + v + '%</text></svg>'; };
    var tiles4 = '<div class="bc-tiles">'
      + '<div class="bc-tile">' + ring(pct) + '<div><b>' + doneN + ' / ' + days + '</b><span>' + esc(L('완료 일수', 'Days done')) + '</span></div></div>'
      + '<div class="bc-tile"><div class="big">' + Object.keys(topics).length + '<small> / ' + Object.keys(allTopics).length + '</small></div><span>' + esc(L('학습한 이론 주제', 'Topics studied')) + '</span></div>'
      + '<div class="bc-tile"><div class="big">' + acc + '<small>%</small></div><span>' + esc(L('정답률', 'Accuracy')) + ' · ' + n(ans) + L('문제', ' answered') + '</span></div>'
      + '<button class="bc-tile act" onclick="showScreen(\'quiz-setup\')"><div class="big">' + n(ans - cor) + '</div><span>' + esc(L('틀린 문제', 'Missed')) + ' · ' + esc(L('복습하기', 'Review')) + ' →</span></button>'
      + '</div>';
    var step = doneN >= days ? 1 : 0;
    var steps = [
      [L('90일 부트캠프', '90-Day Crash Course'), doneN + ' / ' + days + L('일', ' days'), ''],
      [L('연습문제 이어서 풀기', 'Keep going in Practice'), rest ? L('남은 약 ' + n(rest) + '문제', 'about ' + n(rest) + ' more') : L('주제별 문제풀이', 'Practice by topic'), "showScreen('quiz-setup')"],
      [L('틀린 문제 다시 풀기', 'Redo missed questions'), L('오답 복습', 'Review'), "showScreen('quiz-setup')"],
      [L('모의고사', 'Mock exam'), L('실전 점검', 'Exam check'), "showScreen('mock')"]
    ];
    // boss 2026-12-04: this card only matters after day 90 — hidden until the course is finished
    var nx = doneN < days ? '' : '<div class="bc-card bc-next"><h3>🔁 ' + esc(L('90일 완주 후 다음 단계 — 합격은 반복에서 나옵니다', 'After day 90 — passing comes from repetition')) + '</h3><div class="bc-stp">'
      + steps.map(function(x, i){ var tag = x[2] ? 'button' : 'div';
          return '<' + tag + ' class="bc-step2' + (i === step ? ' on' : '') + (i < step ? ' ok' : '') + '"' + (x[2] ? ' onclick="' + x[2] + '"' : '') + '><i>' + (i < step ? '✓' : (i + 1)) + '</i><b>' + esc(x[0]) + '</b><span>' + esc(x[1]) + '</span></' + tag + '>'; }).join('')
      + '</div>'
      + (c.bank_q && rest ? '<div class="bc-note">' + esc(L('부트캠프는 전체 ' + n(c.bank_q) + '문제 가운데 약 ' + n(c.course_q) + '문제로 시험 범위를 한 바퀴 돕니다. 나머지 ' + n(rest) + '문제는 연습문제에서 계속 풀며 다져 주세요.',
          'The course takes about ' + n(c.course_q) + ' of our ' + n(c.bank_q) + ' questions for one full lap. Keep practicing the other ' + n(rest) + ' in Practice.')) + '</div>' : '') + '</div>';
    return tabs + heroHtml('map') + '<div id="bc-day0"></div>'
      + '<div class="bc-card"><h3>' + esc(L('90일 학습 진도', '90-day plan')) + '</h3>' + trailSvg(cur, days, done, nd)
      + '<div id="bc-selcard">' + selCardHtml(cur, SEL.day) + '</div>'
      + '</div>'   // boss 2026-12-04: RE note in the map card removed
      + tiles4 + nx
      // boss 2026-12-04: the pace message from the intro pages, at the bottom of the course screen (same approved copy)
      + '<div class="bc-pace"><p>💡 ' + esc(L('하루 90분은 여유로운 페이스입니다. 오늘의 문제를 모두 푸시고 바로 다음 날 학습으로 넘어가세요. 더 빠르게 진행하여 Day 90 전에 마칠 수도 있습니다.',
        '90 minutes a day is a comfortable pace. The next day opens as soon as you finish today\'s questions, so you can go faster and finish before Day 90.')) + '</p></div>';
  }

  // ── trail map (boss 2026-12-04 «B. 등산로 지도») — 90 dots on switchbacks up the mountain, flags at Day 30/60/90 ──
  var SEL = null;
  function trailPts(days){
    // winding trail that narrows to the summit in the middle (Day 90 = the top); dots evenly spaced along the path.
    // boss 2026-12-04: back to this look; amplitude curve 0.6 keeps the closest two dots ~16.6 apart (dots are r=7, so none overlap)
    var N = 3000, cur = [], len = [0];
    for (var j = 0; j <= N; j++){
      var t = j / N, y = 425 - t * 365, slope = (y - 40) / 405 * 470 - 12;   // stay 12 inside the mountain's slopes
      var amp = Math.min(380 * Math.pow(1 - t, 0.6), Math.max(0, slope));
      cur.push([500 - amp * Math.cos(Math.PI * 5.5 * t), y]);
      if (j) len.push(len[j - 1] + Math.hypot(cur[j][0] - cur[j - 1][0], cur[j][1] - cur[j - 1][1]));
    }
    var total = len[N], pts = [], k = 0;
    for (var i = 0; i < days; i++){
      var want = total * i / Math.max(1, days - 1);
      while (k < N - 1 && len[k + 1] < want) k++;
      var seg = len[k + 1] - len[k] || 1, f = Math.min(1, Math.max(0, (want - len[k]) / seg)), o = cur[k], q = cur[k + 1];
      pts.push([Math.round(o[0] + (q[0] - o[0]) * f), Math.round(o[1] + (q[1] - o[1]) * f)]);
    }
    return pts;
  }
  // boss 2026-12-04 «소개페이지 이미지로»: the same mountain as the intro page (HERO_ART, viewBox 520x270, peak at 330,44),
  // scaled about its peak so the peak sits right above the trail's summit
  function introMountain(top){
    var k = 2.2, px = top[0], py = top[1] - 30;
    var T = function(x, y){ return Math.round(px + (x - 330) * k) + ' ' + Math.round(py + (y - 44) * k); };
    var P = function(list){ return 'M' + list.map(function(q){ return T(q[0], q[1]); }).join(' L') + 'Z'; };
    return '<path class="bc-mtn" d="' + P([[40, 270], [330, 44], [420, 124], [455, 100], [560, 270]]) + '" fill="#FBE7D6"/>'
      + '<path class="bc-mtn" d="' + P([[300, 270], [430, 154], [470, 190], [490, 176], [560, 270]]) + '" fill="#F6D6B8" opacity=".8"/>'
      + '<path d="' + P([[330, 44], [356, 64], [344, 66], [360, 82], [330, 70], [316, 76]]) + '" fill="#fff" opacity=".9"/>';
  }
  // boss 2026-12-04 «pracexam.com/ea/bootcamp/ 여기에 있는 이미지로 원을 같은 식으로 찍어서»: the intro page image (HERO_ART,
  // viewBox 520x270) as it is, and the 90 days are the dots of its own dotted trail (spaced evenly along it)
  var HERO_PATH = [[78, 258], [254, 238], [146, 210], [310, 186], [206, 154], [334, 132], [269, 104], [350, 80], [330, 50]];
  function heroPts(days){
    // the intro trail with its sharp bends rounded a little (radius 4): dots on both sides of a bend no longer touch
    // (closest two dots ~5.8 apart, dots r 2.4 — measured)
    var P = HERO_PATH, R = 4, cur = [P[0]];
    for (var i = 1; i < P.length - 1; i++){
      var A = P[i - 1], B = P[i], C = P[i + 1];
      var ux = A[0] - B[0], uy = A[1] - B[1], lu = Math.hypot(ux, uy); ux /= lu; uy /= lu;
      var vx = C[0] - B[0], vy = C[1] - B[1], lv = Math.hypot(vx, vy); vx /= lv; vy /= lv;
      var th = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy)));
      var t = Math.min(R / Math.tan(th / 2), lu * 0.45, lv * 0.45), r = t * Math.tan(th / 2);
      var p1 = [B[0] + ux * t, B[1] + uy * t], p2 = [B[0] + vx * t, B[1] + vy * t];
      var bx = ux + vx, by = uy + vy, lb = Math.hypot(bx, by); bx /= lb; by /= lb;
      var dc = r / Math.sin(th / 2), c = [B[0] + bx * dc, B[1] + by * dc];
      var a1 = Math.atan2(p1[1] - c[1], p1[0] - c[0]), a2 = Math.atan2(p2[1] - c[1], p2[0] - c[0]), da = a2 - a1;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      cur.push(p1);
      for (var k2 = 1; k2 <= 40; k2++){ var aa = a1 + da * k2 / 40; cur.push([c[0] + r * Math.cos(aa), c[1] + r * Math.sin(aa)]); }
    }
    cur.push(P[P.length - 1]);
    var dense = [];
    for (var j = 0; j < cur.length - 1; j++){ var o = cur[j], q = cur[j + 1], m = Math.max(1, Math.round(Math.hypot(q[0] - o[0], q[1] - o[1])));
      for (var z = 0; z < m; z++) dense.push([o[0] + (q[0] - o[0]) * z / m, o[1] + (q[1] - o[1]) * z / m]); }
    dense.push(cur[cur.length - 1]);
    var len = [0]; for (var j2 = 1; j2 < dense.length; j2++) len.push(len[j2 - 1] + Math.hypot(dense[j2][0] - dense[j2 - 1][0], dense[j2][1] - dense[j2 - 1][1]));
    var total = len[len.length - 1], pts = [], k = 0;
    for (var n = 0; n < days; n++){
      var want = total * n / Math.max(1, days - 1);
      while (k < dense.length - 2 && len[k + 1] < want) k++;
      var seg = len[k + 1] - len[k] || 1, f = Math.min(1, Math.max(0, (want - len[k]) / seg)), o2 = dense[k], q2 = dense[k + 1];
      pts.push([+(o2[0] + (q2[0] - o2[0]) * f).toFixed(1), +(o2[1] + (q2[1] - o2[1]) * f).toFixed(1)]);
    }
    return pts;
  }
  function trailSvg(cur, days, done, nd){
    var pts = heroPts(days);
    var lastDone = 0; for (var d = 1; d <= days; d++) if (done[d]) lastDone = d;
    var out = '<div class="bc-trail"><svg viewBox="0 0 520 270" role="img" aria-label="' + esc(L('90일 학습 진도', '90-day plan')) + '">'
      + '<path class="bc-mtn" d="M40 270 L330 44 L420 124 L455 100 L560 270Z" fill="#FBE7D6"/>'
      + '<path class="bc-mtn" d="M300 270 L430 154 L470 190 L490 176 L560 270Z" fill="#F6D6B8" opacity=".8"/>'
      + '<path d="M330 44 L356 64 L344 66 L360 82 L330 70 L316 76Z" fill="#fff" opacity=".9"/>';
    if (lastDone > 1) out += '<path d="' + pts.slice(0, lastDone).map(function(q, i){ return (i ? 'L' : 'M') + q[0] + ' ' + q[1]; }).join(' ') + '" fill="none" stroke="#EE8A2C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
    pts.forEach(function(q, i){
      var dd = i + 1, cls = done[dd] ? 'done' : (dd === nd ? 'now' : 'todo');
      out += '<g class="bc-tp ' + cls + (SEL && SEL.day === dd ? ' sel' : '') + '" data-d="' + dd + '" onclick="PXBootcamp.sel(' + dd + ')"><title>Day ' + dd + '</title>'
        + '<circle class="hit" cx="' + q[0] + '" cy="' + q[1] + '" r="5.5"/><circle class="dot" cx="' + q[0] + '" cy="' + q[1] + '" r="' + (dd === nd ? 3.2 : 2.4) + '"/></g>';
    });
    // flags on top of the dots: Day 90 = goal, filled · Day 30 / 60 = checkpoints, orange outline
    [30, 60].forEach(function(m){ if (m >= days) return; var q = pts[m - 1];
      out += '<path d="M' + q[0] + ' ' + (q[1] - 4) + ' V' + (q[1] - 20) + '" stroke="#C2561A" stroke-width="1.8" stroke-linecap="round"/>'
        + '<path d="M' + q[0] + ' ' + (q[1] - 20) + ' l13 4.5 l-13 4.5Z" fill="#fff" stroke="#EE8A2C" stroke-width="1.5" stroke-linejoin="round"/>'; });
    // boss 2026-12-04 «Day90의 깃발을 너무 크게»: the summit flag is only a little bigger than the checkpoint flags
    out += '<path d="M330 47 V24" stroke="#C2561A" stroke-width="2.2" stroke-linecap="round"/><path d="M330 24 L347 30 L330 36Z" fill="#EE8A2C" stroke="#EE8A2C" stroke-width="1.5" stroke-linejoin="round"/>';
    var lab = function(x, y, t, c){ return '<text x="' + x + '" y="' + y + '" fill="' + c + '">' + t + '</text>'; };
    var labA = function(x, y, t){ return '<text x="' + x + '" y="' + y + '" text-anchor="end" fill="#B98A68">' + t + '</text>'; };   // boss: labels must not cover the dots
    var q30 = pts[Math.min(29, days - 1)], q60 = pts[Math.min(59, days - 1)];
    out += '<g font-size="13" font-weight="800" font-family="sans-serif" paint-order="stroke" stroke="#fff" stroke-width="4">'
      + labA(pts[0][0] - 8, pts[0][1] + 4, 'Day 1') + labA(q30[0] - 4, q30[1] - 12, 'Day 30') + labA(q60[0] - 4, q60[1] - 12, 'Day 60') + lab(352, 34, 'Day ' + days, '#C2561A') + '</g>';
    if (nd <= days){ var h = pts[nd - 1];
      out += '<g class="bc-here"><rect x="' + (h[0] - 30) + '" y="' + (h[1] - 26) + '" width="60" height="16" rx="8"/><path d="M' + (h[0] - 4) + ' ' + (h[1] - 10.5) + ' l4 4.5 l4 -4.5Z" fill="var(--bc-main)"/>'
        + '<text x="' + h[0] + '" y="' + (h[1] - 14.5) + '" text-anchor="middle">' + esc(L('현재 위치', 'You are here')) + '</text></g>'; }
    return out + '</svg></div>';
  }
  // boss 2026-12-27 «주제하고 퀘스천 넘버가 있는데 비디오가 빠져있네요»: a day with a video lecture shows all three steps, video → study notes → questions
  var DLEC = {}, DLECU = null;      // course → { day: seconds }, from the same list as the video lecture menu
  function dayFlow(course, day, qs){
    var x = DLEC[course] && DLEC[course][day]; if (!x) return '';
    return '<div class="bc-flow"><span>🎬 ' + esc(L('비디오 강의 ' + vmin(x) + '분', 'Video lecture ' + vmin(x) + ' min')) + '</span><i>→</i><span>📖 ' + esc(L('이론', 'Study notes')) + '</span><i>→</i><span>✍️ ' + esc(qs) + '</span></div>';
  }
  function dayLecs(){
    var uid = (SB_USER && SB_USER.id) || '';
    if (DLECU === uid) return;
    rpc('bootcamp_lecture_list', { p_track: TRACK }).then(function(d){
      DLEC = {}; ((d && d.lectures) || []).forEach(function(x){ if (x.seconds && (x.free == null ? d.access !== 'none' : x.free)) (DLEC[x.course] = DLEC[x.course] || {})[x.day] = x; });
      DLECU = uid;
      var h = document.querySelector('#bc-root .bc-hero'), b = document.getElementById('bc-selcard'), cur = curCourse();
      if (!b || !cur || !SEL) return;      // another screen was opened meanwhile
      if (h) h.outerHTML = heroHtml('map');
      b.innerHTML = selCardHtml(cur, SEL.day);
    }, function(){});
  }
  function selCardHtml(cur, d){
    // boss 2026-12-04 «깔끔하게 정리»: arrows at the card edges, Day + one status, topics one per line, one small meta line, one action
    var c = courseOf(cur); if (!c) return '';
    var done = doneSet(cur), nd = nextDay(cur), row = null, last = c.days || 90;
    (c.day_sheets || []).some(function(r){ if (r[0] === d){ row = r; return true; } return false; });
    if (!row) return '';
    var st = done[d] ? 'done' : (d === nd ? 'now' : 'locked');
    var chip = { done: L('완료', 'Done'), now: L('오늘', 'Today'), locked: L('잠김', 'Locked') }[st];
    var titles = (row[1] || []).map(titleOf).filter(Boolean);
    var meta = row[3] + L('문제', ' questions') + (row[2] ? ' · ' + (IS_RE ? L('다시 읽기', 're-read') : L('문제풀이 추가 학습', 'extra practice')) : '');
    var flow = dayFlow(cur, d, meta);
    var foot = st === 'locked'
      ? '<div class="bc-sel-ft"><span class="bc-sel-lock">🔒 ' + esc(L('이전 날의 학습을 먼저 완료해 주세요.', 'Finish the previous day first.')) + '</span>'
        + (nd <= last ? '<button class="bc-sel-today" onclick="PXBootcamp.sel(' + nd + ')">' + esc(L('오늘로 이동', 'Today')) + ' →</button>' : '') + '</div>'
      // boss 2026-12-04 «시작 버튼이 하나만»: the only start button is the one at the top (hero «이어서 하기»).
      : st === 'now' ? ''
      : '<div class="bc-sel-ft"><button class="bc-sel-again" onclick="PXBootcamp.open(\'' + esc(cur) + '\',' + d + ')">' + esc(L('다시 보기', 'Open again')) + '</button>'
        + (nd <= last ? '<button class="bc-sel-today" onclick="PXBootcamp.sel(' + nd + ')">' + esc(L('오늘로 이동', 'Today')) + ' →</button>' : '') + '</div>';
    // boss 2026-12-04 «중복이 되더라도 Day1에도 … 동일하게»: every day, today included, shows the same content
    var body = '<div class="bc-sel-body' + (flow ? ' v' : '') + '"><div class="bc-sel-tt" title="' + esc(titles.join(' · ')) + '">' + (flow ? esc(titles.join(' · ')) : '📖 ' + esc(titles.join(' · ') + ' · ' + meta)) + '</div>' + flow + foot + '</div>';
    return '<div class="bc-sel ' + st + '">'
      + '<button class="bc-sel-nav" aria-label="prev"' + (d <= 1 ? ' disabled' : '') + ' onclick="PXBootcamp.sel(' + (d - 1) + ')">‹</button>'
      + '<div class="bc-sel-main"><div class="bc-sel-hd"><b>Day ' + d + '</b><span class="bc-chip ' + st + '">' + esc(chip) + '</span></div>' + body + '</div>'
      + '<button class="bc-sel-nav" aria-label="next"' + (d >= last ? ' disabled' : '') + ' onclick="PXBootcamp.sel(' + (d + 1) + ')">›</button></div>';
  }


  // ── one day: ① read the theory → ② questions → ③ results ──
  async function sheetBody(code, lang){
    var res = (typeof _reWrBody === 'function') ? await _reWrBody(code, false) : await sb.rpc('get_war_room_topic', { p_code: code });
    if (res.error) throw res.error;
    var d = Array.isArray(res.data) ? res.data[0] : res.data;
    if (!d) return null;
    var wantEn = lang ? lang === 'en' : en();
    return wantEn ? (d.body_en || d.body_ko) : (d.body_ko || d.body_en);
  }
  function dayOfCode(code, course){
    var c = OV && courseOf(course || (VIEW ? VIEW.course : curCourse())), d = null;
    if (c) (c.day_sheets || []).some(function(row){ if ((row[1] || []).indexOf(code) >= 0){ d = row[0]; return true; } return false; });
    return d;
  }
  // a topic names another topic by title (a.wr-xref, code in data-code): show the day it is studied in THIS course
  function labelXrefs(box){
    box.querySelectorAll('a.wr-xref').forEach(function(a){
      var d = dayOfCode(a.getAttribute('data-code'));
      if (d && !(a.nextSibling && a.nextSibling.className === 'bc-xday')){
        var s = document.createElement('span'); s.className = 'bc-xday'; s.textContent = ' (Day ' + d + ')';
        a.parentNode.insertBefore(s, a.nextSibling);
      }
    });
  }
  // overlay for a linked topic — stays on today's page (boss «1번 동의»)
  function openTopic(code, course){
    if (!code) return;
    var d = dayOfCode(code, course), ov = document.createElement('div'); ov.className = 'bc-ov';
    var onKey = function(e){ if (e.key === 'Escape') close(); };
    var close = function(){ try { ov.remove(); } catch(e){} document.removeEventListener('keydown', onKey); };
    ov.addEventListener('click', function(e){ if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);
    // boss 2026-12-03: the popup has its own KO / EN switch (read the English wording while studying in Korean, or the reverse)
    var ovLang = en() ? 'en' : 'ko';
    ov.innerHTML = '<div class="box" role="dialog" aria-modal="true"><div class="hd" style="display:flex;align-items:center;gap:10px;"><b style="flex:1;min-width:0;">' + esc(titleOf(code) || '') + '</b>'
      + '<span class="bc-ovlang" style="display:inline-flex;border:1px solid var(--bc-bd);border-radius:8px;overflow:hidden;flex:none;">'
      + '<button type="button" data-l="ko" style="border:0;padding:5px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;">KO</button>'
      + '<button type="button" data-l="en" style="border:0;padding:5px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;">EN</button></span></div>'
      + (d ? '<span class="tag">' + esc(d === CURDAY ? L('오늘(Day ' + d + ') 공부하는 이론', 'Today\'s study notes (Day ' + d + ')')
                                  : (CURDAY && d < CURDAY) ? L('Day ' + d + '에서 공부한 이론', 'You studied this on Day ' + d)
                                  : L('Day ' + d + '에서 자세히 배웁니다', 'You study this on Day ' + d)) + '</span>' : '')
      + '<div class="wr-body" id="bc-ov-body">' + esc(L('불러오는 중…', 'Loading…')) + '</div>'
      + '<div class="ft"><button class="bc-b" id="bc-ov-close">' + esc(L('닫고 계속 공부하기', 'Close and keep studying')) + '</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#bc-ov-close').onclick = close;
    var paint = function(){
      ov.querySelectorAll('.bc-ovlang button').forEach(function(x){
        var on = x.getAttribute('data-l') === ovLang;
        x.style.background = on ? 'var(--bc-main)' : 'transparent'; x.style.color = on ? '#fff' : 'var(--bc-main)';
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    };
    var load = function(){
      paint();
      sheetBody(code, ovLang).then(function(body){
        var b = ov.querySelector('#bc-ov-body'); if (!b) return;
        if (!body){ b.textContent = L('지금은 이 이론을 열 수 없습니다.', 'These notes cannot be opened right now.'); return; }
        b.innerHTML = _wrNbspJoin(body); try { _wrPostProcess(b); } catch(e){}
        labelXrefs(b);
      }, function(){ var b = ov.querySelector('#bc-ov-body'); if (b) b.textContent = L('불러오지 못했습니다.', 'Could not load.'); });
    };
    ov.querySelectorAll('.bc-ovlang button').forEach(function(x){
      x.onclick = function(e){ e.stopPropagation(); var l = x.getAttribute('data-l'); if (l === ovLang) return; ovLang = l; load(); };
    });
    ov._pl = en() ? 'en' : 'ko'; ov._relang = function(){ close(); var re = function(){ openTopic(code, course); }; loadTitles().then(re, re); };   // boss 2026-12-04: hotkey L / page KO·EN rebuilds the open notes
    load();
  }
  // boss 2026-12-04: in a bootcamp question session the explanation badge opens «오늘의 스터디 노트» —
  // every topic of the day (2~3 on some days), not one War Room topic. Tabs; the question's own topic opens first.
  var NT_CACHE = {};
  function openDayNotes(course, day, firstCode){
    if (DAYSEC[dk(course, day)] === undefined){   // the page was reloaded in the middle of the questions: ask which parts belong to today first
      var again = function(){ if (DAYSEC[dk(course, day)] === undefined) DAYSEC[dk(course, day)] = null; openDayNotes(course, day, firstCode); };
      rpc('bootcamp_day', { p_course: course, p_day: day }).then(function(d){ if (d && !d.locked) DAYSEC[dk(course, day)] = d.sections || null; again(); }, again); return;
    }
    var row = dayRow(course, day), codes = (row && row[1] || []).slice();
    if (!codes.length){ if (firstCode) openTopic(firstCode, course); return; }
    var cur = codes.indexOf(firstCode) >= 0 ? firstCode : codes[0];
    var ov = document.createElement('div'); ov.className = 'bc-ov';
    var onKey = function(e){ if (e.key === 'Escape') close(); };
    var close = function(){ try { ov.remove(); } catch(e){} document.removeEventListener('keydown', onKey); };
    ov.addEventListener('click', function(e){ if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey);
    var ovLang = en() ? 'en' : 'ko';
    ov.innerHTML = '<div class="box bc-ntbox" role="dialog" aria-modal="true"><div class="hd" style="display:flex;align-items:center;gap:10px;"><b style="flex:1;min-width:0;">📖 ' + esc(L('Day ' + day + ' 학습 노트', 'Day ' + day + ' study notes')) + '</b>'
      + '<span class="bc-ovlang" style="display:inline-flex;border:1px solid var(--bc-bd);border-radius:8px;overflow:hidden;flex:none;">'
      + '<button type="button" data-l="ko" style="border:0;padding:5px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;">KO</button>'
      + '<button type="button" data-l="en" style="border:0;padding:5px 10px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;">EN</button></span></div>'
      + (codes.length > 1 ? '<div class="bc-nt-tabs">' + codes.map(function(c, i){ return '<button type="button" data-c="' + esc(c) + '"><span class="n">' + (i + 1) + '</span>' + esc(titleOf(c) || c) + '</button>'; }).join('') + '</div>'
                          : '<div class="bc-nt-one">' + esc(titleOf(codes[0]) || '') + '</div>')
      + '<div class="wr-body" id="bc-ov-body">' + esc(L('불러오는 중…', 'Loading…')) + '</div>'
      + '<div class="ft"><button class="bc-b" id="bc-ov-close">' + esc(L('닫고 문제로 돌아가기', 'Close and back to the question')) + '</button></div></div>';
    document.body.appendChild(ov);
    ov.querySelector('#bc-ov-close').onclick = close;
    var paint = function(){
      ov.querySelectorAll('.bc-ovlang button').forEach(function(x){
        var on = x.getAttribute('data-l') === ovLang;
        x.style.background = on ? 'var(--bc-main)' : 'transparent'; x.style.color = on ? '#fff' : 'var(--bc-main)';
        x.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      ov.querySelectorAll('.bc-nt-tabs button').forEach(function(x){ x.classList.toggle('on', x.getAttribute('data-c') === cur); });
    };
    var get = function(code, lang){
      var k = code + '|' + lang;
      if (!NT_CACHE[k]) NT_CACHE[k] = sheetBody(code, lang).catch(function(e){ delete NT_CACHE[k]; throw e; });
      return NT_CACHE[k];
    };
    var first = true;
    var load = function(){
      paint();
      var want = cur, wl = ovLang, b0 = ov.querySelector('#bc-ov-body');
      if (b0 && !first) b0.classList.add('bc-nt-wait');
      get(want, wl).then(function(body){
        var b = ov.querySelector('#bc-ov-body'); if (!b || want !== cur || wl !== ovLang) return;
        b.classList.remove('bc-nt-wait'); first = false;
        if (!body){ b.textContent = L('지금은 이 노트를 열 수 없습니다.', 'These notes cannot be opened right now.'); return; }
        b.innerHTML = _wrNbspJoin(body); applySections(b, secOf(course, day, want)); try { _wrPostProcess(b); } catch(e){}
        labelXrefs(b);
        try { ov.querySelector('.box').scrollTop = 0; } catch(e){}
        codes.forEach(function(c){ get(c, wl).catch(function(){}); });   // the other tabs, ready before they are clicked
      }, function(){ var b = ov.querySelector('#bc-ov-body'); if (b){ b.classList.remove('bc-nt-wait'); b.textContent = L('불러오지 못했습니다.', 'Could not load.'); } });
    };
    ov.querySelectorAll('.bc-ovlang button').forEach(function(x){
      x.onclick = function(e){ e.stopPropagation(); var l = x.getAttribute('data-l'); if (l === ovLang) return; ovLang = l; load(); };
    });
    ov._pl = en() ? 'en' : 'ko'; ov._relang = function(){ close(); var re = function(){ openDayNotes(course, day, cur); }; loadTitles().then(re, re); };   // boss 2026-12-04: hotkey L / page KO·EN rebuilds the open notes (same tab)
    ov.querySelectorAll('.bc-nt-tabs button').forEach(function(x){
      x.onclick = function(e){ e.stopPropagation(); var c = x.getAttribute('data-c'); if (c === cur) return; cur = c; load(); };
    });
    load();
  }
  // boss 2026-12-18 «시트가 많으면 30분에서 45분, 문제 수가 적으면 60분에서 45분 … 파트 1, 파트 2, 파트 3 또한 … 전체 90분 내에서 유동성 있게»:
  // a day stays 90 minutes · notes 30–45, questions the rest (45–60), in 5-minute steps.
  // estimate: notes 15 + 15 per topic (1 topic = 30, the old fixed time · at most 3 · a review day counts as 1),
  // questions × 3.5 min on EA Part 1·2 (long scenarios), × 3 min on EA Part 3 and RE · 90 is split in that ratio.
  // live days 2026-12-18: P1 30/35/40/45 min notes = 28/17/40/5 days · P2 34/28/27/1 · P3 0/1/20/69 · RE about 1/3 at 30, 2/3 at 40
  function dayMinutes(course, ns, nq, rr){
    var s = rr ? 1 : Math.max(1, Math.min(3, ns || 1));
    var note = 15 + 15 * s, qq = (nq || 0) * (/^EA-P[12]$/.test(course || '') ? 3.5 : 3);
    var m = Math.round(90 * note / (note + qq) / 5) * 5;
    m = Math.max(30, Math.min(45, m || 30));
    return { notes: m, questions: 90 - m };
  }
  // ── lecture days (boss 2026-12-22): ① video 10–20 min → ② study notes → ③ questions ──
  // The server says whether a day has a lecture (bootcamp_lecture; null = none, or the function is not there yet): then the day looks as before.
  // The video comes from our own private storage through /api/lecture (functions/api/lecture), never from YouTube.
  var LEC = {}, STEP = {}, DAYSEC = {}, PLAYER = null;
  // the video needs more room than the 900px reading column of the app: only the lecture screens are wider
  function lecMode(on){ var el = root(), sc = document.getElementById('screen-bootcamp'); if (el) el.classList.toggle('bc-lec', on); if (sc) sc.classList.toggle('bc-lecscr', on); }
  function dk(course, day){ return course + '_' + day; }
  function loadLecture(course, day){
    var k = dk(course, day);
    return rpc('bootcamp_lecture', { p_course: course, p_day: day }).then(function(v){ return (LEC[k] = (v && !v.locked && v.seconds) ? v : null); }, function(){ return LEC[k] || null; });
  }
  function mmss(x){ x = Math.max(0, Math.round(x || 0)); return Math.floor(x / 60) + ':' + ('0' + (x % 60)).slice(-2); }
  function vmin(lec){ return Math.max(1, Math.round(lec.seconds / 60)); }
  var LTOK = null;      // the sign-in token the watch permission (cookie) was made with
  function lectureSession(){
    var tk;
    return sb.auth.getSession().then(function(r){
      var t = tk = r && r.data && r.data.session && r.data.session.access_token; if (!t) throw new Error('signed out');
      return fetch('/api/lecture/session', { method: 'POST', headers: { authorization: 'Bearer ' + t }, credentials: 'same-origin' });
    }).then(function(r){ lxSay('permission ' + r.status + (tk === LTOK ? ' same token' : ' new token')); if (!r.ok) throw new Error('session ' + r.status); LTOK = tk; }, function(e){ lxSay('permission failed ' + (e && e.message)); throw e; });
  }
  // the place where the member stopped: in the browser at once, on the server every 15 seconds and at every stop
  function lecKey(course, day){ return 'px_bc_lec_' + course + '_' + day; }
  function lxLastKey(course){ return 'px_lx_last_' + ((SB_USER && SB_USER.id) || '') + '_' + course; }      // the lecture watched last in this browser: day, place, time
  function savePlace(force){
    var P = PLAYER; if (!P || !P.v || !P.ready) return;
    var t = Math.floor(P.v.currentTime || 0), d = P.v.duration || P.lec.seconds, now = Date.now();
    if (d && t / d >= 0.92 && !P.lec.done){ P.lec.done = true; force = true; if (P.onDone) P.onDone(); }
    if (t === P.sent && !force) return;
    P.lec.pos = t;
    try { localStorage.setItem(lecKey(P.course, P.day), String(t)); if (t > 5) localStorage.setItem(lxLastKey(P.course), JSON.stringify({ d: P.day, p: t, t: now })); } catch(e){}
    if (!force && now - P.at < 15000) return;
    P.at = now; P.sent = t;
    rpc('bootcamp_lecture_save', { p_course: P.course, p_day: P.day, p_pos: t, p_done: !!P.lec.done }).then(function(){}, function(){});
  }
  function stopPlayer(){ var P = PLAYER; if (!P) return; try { savePlace(P.sent !== Math.floor(P.v.currentTime || 0)); P.v.pause(); } catch(e){} }
  function closePlayer(){ var P = PLAYER; if (!P) return; clearInterval(P.ccT); stopPlayer(); PLAYER = null; try { P.v.removeAttribute('src'); P.v.load(); } catch(e){} if (P.stage) P.stage.remove(); }
  var LXI = { list: '<path d="M4 7h16M4 12h16M4 17h10"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', cc: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 14.5h4M14 14.5h3"/>', full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>' };
  function lxTwo(long, k, short, after){ var i = '<svg viewBox="0 0 24 24" aria-hidden="true">' + LXI[k] + '</svg>'; return '<span class="lw">' + esc(long) + '</span><span class="sw">' + (after ? '' : i) + '<span>' + esc(short) + '</span>' + (after ? i : '') + '</span>'; }
  var PHONE = !document.documentElement.requestFullscreen && !!HTMLVideoElement.prototype.webkitEnterFullscreen;      // iPhone (an iPad has the ordinary full screen)
  window.addEventListener('pagehide', stopPlayer);
  var lxHome = function(){
    [0, 120, 450, 1000].forEach(function(ms){ setTimeout(function(){ try {
      if (!window.scrollY && !window.scrollX) return;
      lxSay('page was pushed to ' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY) + ' -> back to 0');
      window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
    } catch(e){} }, ms); });
  };
  window.addEventListener('orientationchange', lxHome); window.addEventListener('resize', lxHome); window.addEventListener('scroll', lxHome);
  try { if (window.visualViewport){ window.visualViewport.addEventListener('scroll', lxHome); window.visualViewport.addEventListener('resize', lxHome); } } catch(e){}
  // ── recorder, admin only (2026-12-24): what the phone does around a freeze goes to lecture_debug_log. Members never run it. ──
  var REC = null;
  function lxSay(m){ if (REC) REC.push(m); }
  function lxRec(){
    if (REC || !lxAdmin()) return;
    var buf = [], t0 = Date.now(), last = Date.now(), busy = false;
    REC = { push: function(m){ if (buf.length < 600) buf.push(((Date.now() - t0) / 1000).toFixed(1) + ' ' + String(m).slice(0, 380)); } };
    var nm = function(e){ return e ? (e.tagName + '#' + (e.id || '') + '.' + String(e.className && e.className.baseVal === undefined ? e.className : '').slice(0, 24) + ' ' + String(e.innerText || '').trim().slice(0, 14)) : 'none'; };
    var flush = function(){
      if (busy || !buf.length) return; var out = buf.splice(0, 200); busy = true;
      sb.rpc('lecture_debug', { p_lines: out }).then(function(r){ busy = false; if (r && r.error) buf = out.concat(buf).slice(0, 600); }, function(){ busy = false; buf = out.concat(buf).slice(0, 600); });
    };
    setInterval(flush, 4000);
    lxSay('START ' + navigator.userAgent.slice(0, 120) + ' standalone ' + !!navigator.standalone + ' phone ' + PHONE);
    ['touchstart', 'touchend', 'touchcancel', 'click'].forEach(function(k){ window.addEventListener(k, function(e){ try { var t = (e.changedTouches && e.changedTouches[0]) || e, x = Math.round(t.clientX), y = Math.round(t.clientY); lxSay(k + ' ' + x + ',' + y + ' on ' + nm(e.target) + ' / there ' + nm(document.elementFromPoint(x, y))); } catch(_){} }, { capture: true, passive: true }); });
    ['loadstart', 'loadedmetadata', 'canplay', 'playing', 'pause', 'seeking', 'seeked', 'stalled', 'waiting', 'play', 'ratechange', 'abort', 'emptied', 'error', 'ended', 'webkitbeginfullscreen', 'webkitendfullscreen'].forEach(function(n){ document.addEventListener(n, function(e){ var v = e.target; if (!v || v.tagName !== 'VIDEO') return; lxSay('VIDEO ' + n + ' ' + String(v.getAttribute('src') || 'nosrc').slice(0, 40) + ' t=' + (v.currentTime || 0).toFixed(1) + ' rs=' + v.readyState + ' ns=' + v.networkState + (v.error ? ' ERR ' + v.error.code + ' ' + String(v.error.message || '').slice(0, 80) : '')); }, true); });
    document.addEventListener('visibilitychange', function(){ lxSay('** visible ' + document.visibilityState); if (document.visibilityState === 'hidden') flush(); });
    ['pagehide', 'pageshow', 'resize', 'blur', 'focus', 'orientationchange', 'online', 'offline'].forEach(function(k){ window.addEventListener(k, function(e){ lxSay('** ' + k + (e.persisted ? ' kept' : '')); }); });
    window.addEventListener('error', function(e){ if (e.message) lxSay('JS ' + e.message + ' ' + String(e.filename || '').slice(-30) + ':' + e.lineno); });
    window.addEventListener('unhandledrejection', function(e){ lxSay('REJ ' + (e.reason && e.reason.name) + ' ' + (e.reason && e.reason.message)); });
    setInterval(function(){ var d = Date.now() - last; last = Date.now(); if (d > 1500) lxSay('STOOD STILL ' + d + 'ms'); }, 250);
    setInterval(function(){ try {
      var P = PLAYER, v = P && P.v; if (!v) return;
      var r = v.getBoundingClientRect(), cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2), c = document.querySelector('.content'), w = window.visualViewport || {}, a = document.getElementById('app'), ar = a ? a.getBoundingClientRect() : {};
      lxSay('state ' + P.course + ' ' + P.day + ' t ' + (v.currentTime || 0).toFixed(0) + ' paused ' + v.paused + ' ended ' + v.ended + ' full ' + !!v.webkitDisplayingFullscreen + ' ready ' + P.ready + ' tries ' + P.tries + ' rs ' + v.readyState + ' ns ' + v.networkState + ' win ' + innerWidth + 'x' + innerHeight + ' vv ' + Math.round(w.width) + 'x' + Math.round(w.height) + ' off ' + Math.round(w.offsetTop || 0) + ',' + Math.round(w.offsetLeft || 0) + ' scale ' + w.scale + ' scroll ' + Math.round(window.scrollX) + ',' + Math.round(window.scrollY) + ' app ' + Math.round(ar.left) + ',' + Math.round(ar.top) + ' ' + Math.round(ar.width) + 'x' + Math.round(ar.height) + ' video ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' at-centre ' + nm(document.elementFromPoint(cx, cy)) + ' content ' + (c ? Math.round(c.scrollTop) : '') + ' vis ' + document.visibilityState);
    } catch(e){ lxSay('state failed ' + e.message); } }, 3000);
  }
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden' && PLAYER) savePlace(true); });
  function fullScreen(){
    var v = PLAYER && PLAYER.v, bx = v && v.parentNode; if (!v) return;
    if (document.fullscreenElement){ document.exitFullscreen().catch(function(){}); return; }
    try { var pr = v.play(); if (pr && pr.catch) pr.catch(function(){}); } catch(e){}
    if (bx.requestFullscreen) bx.requestFullscreen().catch(function(){});   // the whole player, so that our caption box comes along
    else if (v.webkitEnterFullscreen) try { v.webkitEnterFullscreen(); } catch(e){}   // iPhone
  }
  function playerHtml(){
    return '<div class="bc-play"><video controls playsinline preload="metadata" controlslist="nodownload nofullscreen" oncontextmenu="return false"></video><div class="bc-cap" aria-hidden="true" hidden><span></span></div><span class="bc-sk l" aria-hidden="true">« ' + esc(L('10초', '10 sec')) + '</span><span class="bc-sk r" aria-hidden="true">' + esc(L('10초', '10 sec')) + ' »</span>'
      + '<button type="button" class="bc-mid" aria-label="' + esc(L('재생 또는 멈춤', 'Play or pause')) + '"><svg class="a" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><svg class="b" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button><button type="button" class="fs" aria-label="' + esc(L('전체 화면', 'Full screen')) + '">⛶</button></div>'
      + '<div class="bc-vbar"><span class="sp" role="group" aria-label="' + esc(L('재생 속도', 'Playback speed')) + '">' + [1, 1.25, 1.5].map(function(r){ return '<button type="button" data-r="' + r + '">' + r + 'x</button>'; }).join('') + '</span>'
      + '<span class="bc-vr"><button type="button" class="bc-o" data-cc hidden aria-pressed="false"></button><button type="button" class="bc-o" data-full aria-label="' + esc(L('전체 화면으로 보기', 'Full screen')) + '">' + lxTwo('⛶ ' + L('전체 화면으로 보기', 'Full screen'), 'full', L('전체 화면', 'Full screen')) + '</button></span></div>';
  }
  function vttCues(txt){   // WebVTT file -> [[start, end, text], ...]
    var sec = function(t){ return t.split(':').reduce(function(a, b){ return a * 60 + parseFloat(b); }, 0); };
    return String(txt || '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map(function(b){
      var m = /^(?:[^\n]*\n)?((?:\d+:)?\d\d:\d\d\.\d{3})[ \t]+-->[ \t]+((?:\d+:)?\d\d:\d\d\.\d{3})[^\n]*\n([\s\S]+)$/.exec(b.trim());
      return m && [sec(m[1]), sec(m[2]), m[3]];
    }).filter(function(c){ return c && c[1] > c[0]; });
  }
  function mountPlayer(box, course, day, lec, onDone, play0, from){   // play0: the member tapped a lecture in the list, so it starts at once
    lxRec(); lxSay('MOUNT ' + course + ' ' + day);
    closePlayer();
    var v = box.querySelector('video'), P = PLAYER = { v: v, course: course, day: day, lec: lec, onDone: onDone, at: 0, sent: lec.pos || 0, ready: false, tries: 0 };
    var loc = 0; try { loc = Number(localStorage.getItem(lecKey(course, day))) || 0; } catch(e){}
    var at = from > 5 ? from : lec.done ? 0 : Math.max(lec.pos || 0, loc);      // from: «Continue watching» on a lecture that was finished before and is being watched again
    var url = '/api/lecture/' + encodeURIComponent(course) + '/' + day;
    var rate = 1; try { rate = Number(localStorage.getItem('px_bc_rate')) || 1; } catch(e){}
    var paint = function(){ box.querySelectorAll('[data-r]').forEach(function(b){ var on = Number(b.getAttribute('data-r')) === rate; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); };
    v.poster = lxCover({ course: course, day: day });
    var pt = new Image(); pt.onerror = function(){ v.poster = HOSTS; }; pt.src = v.poster;      // no cover yet: Daniel and Emily, never a black box (boss 2026-12-31)
    box.querySelectorAll('[data-r]').forEach(function(b){ b.onclick = function(){ rate = Number(b.getAttribute('data-r')); v.playbackRate = v.defaultPlaybackRate = rate; try { localStorage.setItem('px_bc_rate', String(rate)); } catch(e){} paint(); }; });
    box.querySelector('[data-full]').onclick = box.querySelector('.bc-play .fs').onclick = fullScreen;
    // while the player's own buttons are on screen, the captions stand above them
    var play = box.querySelector('.bc-play'), upT = 0;
    // iPhone: only its own full-screen button (the arrows in the video) stays, one way to a full screen (boss 2026-12-23 «이건지 저건지 헷갈립니다»)
    if (!play.requestFullscreen && v.webkitEnterFullscreen) box.querySelectorAll('.bc-play .fs, [data-full]').forEach(function(b){ b.style.display = 'none'; });
    var up = function(){ play.classList.add('up'); clearTimeout(upT); upT = setTimeout(function(){ if (!v.paused) play.classList.remove('up'); }, 3000); };
    ['pointermove', 'pointerdown', 'keydown'].forEach(function(n){ play.addEventListener(n, up); }); ['play', 'pause', 'seeking'].forEach(function(n){ v.addEventListener(n, up); }); up();
    play.addEventListener('pointerleave', function(e){ if (e.pointerType === 'mouse' && !v.paused) play.classList.remove('up'); });
    // the button in the middle, and the keyboard: left / right = 10 seconds, space = play / pause (boss 2026-12-27). No click on the video is needed first
    var actT = 0, skT = 0, act = function(){ play.classList.add('act'); clearTimeout(actT); actT = setTimeout(function(){ play.classList.remove('act'); }, 2500); };
    var toggle = function(){ if (!P.ready){ P.play = !P.play; return; } if (v.paused){ var pr = v.play(); if (pr && pr.catch) pr.catch(function(){}); } else v.pause(); };
    var skip = function(s){
      var end = Math.max(0, (v.duration || lec.seconds || 0) - logo - 0.3); if (!P.ready || !end) return; if (s < 0) over = false; else if (over) return;
      v.currentTime = Math.max(0, Math.min(end, v.currentTime + s));
      play.querySelectorAll('.bc-sk').forEach(function(b){ b.classList.toggle('go', b.classList.contains(s < 0 ? 'l' : 'r')); }); clearTimeout(skT); skT = setTimeout(function(){ play.querySelectorAll('.bc-sk').forEach(function(b){ b.classList.remove('go'); }); }, 600);
    };
    play.classList.add('fresh'); play.querySelector('.bc-mid').onclick = function(e){ toggle(); act(); if (e.detail) this.blur(); };
    play.addEventListener('pointermove', act); play.addEventListener('pointerleave', function(){ play.classList.remove('act'); });
    v.addEventListener('play', function(){ play.classList.add('on'); play.classList.remove('fresh'); }); v.addEventListener('pause', function(){ play.classList.remove('on'); });
    // a mouse click anywhere on the picture does the same. Some browsers do it by themselves, some do not: we look a moment later and act only when nothing has changed.
    // The bar at the bottom and its menu (three dots) belong to the browser; a click in them looks like a click on the video, so it is left alone
    var was = null, menuT = 0;
    v.addEventListener('pointerdown', function(e){ was = e.pointerType === 'mouse' && e.button === 0 ? v.paused : null; });
    v.addEventListener('click', function(e){
      var r = v.getBoundingClientRect(), w = was, x = r.right - e.clientX, y = r.bottom - e.clientY; was = null; if (w === null) return;
      if (x < 340 && y < 400 && (Date.now() - menuT < 15000 || (x < 70 && y > 24 && y < 84))){ menuT = Date.now(); return; }
      menuT = 0; if (y < 84) return;
      setTimeout(function(){ if (PLAYER === P && v.paused === w){ toggle(); act(); } }, 40);
    });
    var keys = function(e){
      if (PLAYER !== P){ document.removeEventListener('keydown', keys, true); return; }
      var k = e.key === 'ArrowLeft' ? -10 : e.key === 'ArrowRight' ? 10 : e.key === ' ' ? 0 : null, g = e.target;
      if (k === null || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (g && g.closest && (g.closest('input,textarea,select') || g.isContentEditable || (k === 0 && g.closest('button,a,summary,[role="button"]')))) return;
      // only while the picture is really in view: not on another tab of the day, not under a dialog
      var r = play.getBoundingClientRect(), m = r.width && document.elementFromPoint(r.left + r.width / 2, Math.max(0, r.top) + Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top)) / 2);
      if (!m || !play.contains(m) || play.querySelector('.err')) return;
      e.preventDefault(); e.stopImmediatePropagation(); up();
      if (k) skip(k); else if (!e.repeat) toggle();
    };
    document.addEventListener('keydown', keys, true);
    paint();
    // English captions (boss 2026-12-22 «영어 자막만 먼저»): /api/lecture/<course>/<day>.en.vtt · the button shows only when the day has captions.
    // First visit: on in the Korean app (the voices are English), off in the English app; after that the member's own choice.
    var cc = box.querySelector('[data-cc]'), tr = null, want = null; try { want = localStorage.getItem('px_bc_cc'); } catch(e){}
    want = want === null ? !en() : want === '1';
    // We draw the lines ourselves from our own list. Only inside the browser's own full-screen player (the button in its control bar), where our box cannot go,
    // the lines are lent to it as a script-made track. ⛔ Nothing here may answer the track's «change» event: the iPhone switches tracks by itself and the two may never stop (likely why the page froze 2026-12-23).
    // ⛔ No <track> element either: with one in the video iPhone Safari cannot open the video at all («error 4», 2026-12-23).
    var cap = box.querySelector('.bc-cap'), cues = [], nat = false, last = null;
    var ccDraw = function(){
      var t = v.currentTime, s = want && !nat ? cues.filter(function(c){ return c[0] <= t && t < c[1]; }).map(function(c){ return c[3]; }).join('\n') : '';
      if (s !== last){ last = s; cap.firstChild.textContent = s; cap.hidden = !s; }
    };
    var natSet = function(){
      if (nat && want && cues.length && !tr && v.addTextTrack && window.VTTCue){ tr = v.addTextTrack('captions', 'English', 'en'); cues.forEach(function(c){ tr.addCue(new VTTCue(c[0], c[1], c[2])); }); }
      var m = nat && want ? 'showing' : 'disabled'; if (tr && tr.mode !== m) tr.mode = m;
    };
    var ccPaint = function(){
      if (!cues.length) return;
      var ct = want ? L('자막 켜짐', 'Captions on') : L('자막 꺼짐', 'Captions off'); cc.innerHTML = lxTwo('CC ' + ct, 'cc', L('자막', 'Captions')); cc.setAttribute('aria-label', ct); cc.setAttribute('aria-pressed', want ? 'true' : 'false'); natSet(); ccDraw();
    };
    var natFull = function(on){ nat = on; ccPaint(); if (on) setTimeout(function(){ if (PLAYER === P && nat) natSet(); }, 700); };
    v.addEventListener('webkitbeginfullscreen', function(){ natFull(true); }); v.addEventListener('webkitendfullscreen', function(){ natFull(false); });
    var onFull = function(){ if (PLAYER !== P){ document.removeEventListener('fullscreenchange', onFull); return; } var on = document.fullscreenElement === v; if (on !== nat) natFull(on); }; document.addEventListener('fullscreenchange', onFull);
    ['timeupdate', 'seeking', 'seeked'].forEach(function(n){ v.addEventListener(n, ccDraw); });
    P.ccT = setInterval(function(){ if (PLAYER !== P) clearInterval(P.ccT); else if (!v.paused) ccDraw(); }, 100);
    // The app gets a new sign-in token every hour; the watch permission must follow it, or the player is refused in the middle (124 refusals in 16 s, 2026-12-23)
    P.keep = setInterval(function(){
      if (PLAYER !== P){ clearInterval(P.keep); return; }
      sb.auth.getSession().then(function(r){ var t = r && r.data && r.data.session && r.data.session.access_token; if (t && LTOK && t !== LTOK && PLAYER === P) return lectureSession(); }).catch(function(){});
    }, 30000);
    // iPhone: leave its full-screen player when the lecture ends, and have the scrolling part of the page rebuilt, so that the buttons under it take touches again
    var wake = function(){ var c = box.closest ? box.closest('.content') : null; if (!c || !v.webkitEnterFullscreen || play.requestFullscreen) return; var y = c.scrollTop; c.style.overflow = 'hidden'; void c.offsetHeight; requestAnimationFrame(function(){ c.style.overflow = ''; c.scrollTop = y; }); };
    v.addEventListener('ended', function(){ play.classList.add('fresh'); play.classList.remove('on'); try { if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen(); } catch(e){} setTimeout(wake, 100); setTimeout(wake, 900); });
    v.addEventListener('webkitendfullscreen', function(){ setTimeout(wake, 100); setTimeout(wake, 900); });
    // Every lecture now plays to its last second, the closing logo too. From 2026-12-23 to 12-29 Part 3 Day 0-8 ended 3.9 s early, because their logo had another picture size (1280x720) and
    // players broke there. The files on the server have ONE size (1920x1080) from start to end; all nine played to the end in Chrome on 2026-12-29. logo = seconds to leave out at the end.
    var logo = 0, over = false;
    var finish = function(){
      if (over || PLAYER !== P) return; over = true; play.classList.add('fresh'); try { v.pause(); } catch(e){}
      try { if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen(); else if (document.fullscreenElement) document.exitFullscreen().catch(function(){}); } catch(e){}
      P.lec.done = true; savePlace(true); setTimeout(wake, 100); setTimeout(wake, 900);
    };
    if (logo) P.endT = setInterval(function(){ if (PLAYER !== P) clearInterval(P.endT); else if (v.duration && !v.paused && !v.seeking && v.currentTime >= v.duration - logo) finish(); }, 100);
    v.addEventListener('play', function(){ if (over){ over = false; at = 0; try { v.currentTime = 0; } catch(e){} } });      // play again = from the start
    var ccLoad = function(){
      if (IS_RE) return;      // the real estate films carry their words in the picture
      if (P.ccAsked) return;
      P.ccAsked = true;
      fetch(url + '.en.vtt', { credentials: 'same-origin' }).then(function(r){ return r.ok ? r.text() : ''; }).then(function(txt){
        if (PLAYER !== P) return;
        cues = vttCues(txt); cues.forEach(function(c){ var d = document.createElement('div'); d.innerHTML = c[2].replace(/<[^>]*>/g, '').replace(/</g, '&lt;'); c[3] = d.textContent; });
        if (cues.length){ cc.hidden = false; ccPaint(); }
      }).catch(function(){ P.ccAsked = false; });
    };
    cc.onclick = function(){ if (!cues.length) return; want = !want; try { localStorage.setItem('px_bc_cc', want ? '1' : '0'); } catch(e){} ccPaint(); };
    var fail = function(){
      if (PLAYER !== P || box.querySelector('.err')) return;
      var e = document.createElement('div'); e.className = 'err';
      e.innerHTML = '<div>' + esc(L('비디오를 불러오지 못했습니다.', 'The video could not be loaded.')) + '</div><button type="button" class="bc-b">' + esc(L('다시 시도하기', 'Try again')) + '</button>';
      e.querySelector('button').onclick = function(){ e.remove(); P.tries = 0; load(false); };
      box.querySelector('.bc-play').appendChild(e);
    };
    var load = function(play){
      return lectureSession().then(function(){ if (PLAYER !== P) return; P.play = play; v.src = url; v.load(); ccLoad(); }).catch(fail);
    };
    v.addEventListener('loadedmetadata', function(){
      v.playbackRate = v.defaultPlaybackRate = rate;
      if (at > 5 && at < (v.duration || lec.seconds) - 10) try { v.currentTime = at; } catch(e){}
      P.ready = true; if (P.play){ P.play = false; var pr = v.play(); if (pr && pr.catch) pr.catch(function(){}); }
    });
    v.addEventListener('timeupdate', function(){ if (PLAYER === P){ if (P.ready && v.currentTime > 0) at = v.currentTime; if (!v.paused) P.tries = 0; savePlace(false); } });
    v.addEventListener('pause', function(){ if (PLAYER === P) savePlace(true); });
    // the watch permission lasts an hour: when it runs out in the middle, ask again and go on from the same second
    v.addEventListener('error', function(){ if (PLAYER !== P || !v.getAttribute('src')) return; var len = v.duration || lec.seconds; if (logo && Math.max(at, v.currentTime || 0) > len - 12){ P.lec.done = true; savePlace(true); at = 0; over = false; P.ready = false; try { v.pause(); if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen(); } catch(e){} load(false); return; } P.ready = false; lxSay('player error, try ' + P.tries + ' at ' + at); if (P.tries++ < 2) load(true); else fail(); });
    load(!!play0);
  }
  function openVideo(course, day){
    var lec = LEC[dk(course, day)]; if (!lec) return;
    var ov = document.createElement('div'); ov.className = 'bc-ov';
    var onKey = function(e){ if (e.key === 'Escape' && !document.fullscreenElement) close(); };
    var close = function(){ closePlayer(); try { ov.remove(); } catch(e){} document.removeEventListener('keydown', onKey); };
    ov.addEventListener('click', function(e){ if (e.target === ov) close(); }); document.addEventListener('keydown', onKey);
    ov.innerHTML = '<div class="box bc-vbox" role="dialog" aria-modal="true"><div class="hd"><b>' + esc(L('Day ' + day + ' 비디오', 'Day ' + day + ' video')) + '</b></div>' + playerHtml()
      + '<div class="ft"><button class="bc-b">' + esc(L('닫고 문제로 돌아가기', 'Close and back to the question')) + '</button></div></div>';
    document.body.appendChild(ov); ov.querySelector('.ft button').onclick = close;
    mountPlayer(ov, course, day, lec);
  }

  // ── «Video Lectures» screen (boss 2026-12-23 «비디오만 보고 싶어 하는 사람이 있으면 …»): all lectures in one list, any order, for every member with access.
  // The course itself stays day by day: notes and questions open as before, and watching here does not finish a day (it only ticks its video step).
  var LX = null, LXV = null, LXU = null, LXGO = 0;      // the list from the server · the lecture on screen {course, day}
  var ICON_LEC = '<svg class="nav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M10 8l5 2.5-5 2.5z"/><path d="M8 21h8"/></svg>';
  function LECM(){ return L('비디오 강의', 'Video Lectures'); }      // short name, only for the menu
  function LECN(){ return L('90일 부트캠프 비디오 강의', '90-Day Crash Course Video Lectures'); }      // boss 2026-12-28: customer copy always names the course with it
  // boss 2026-12-26 «묶음으로 펼쳐 보이게»: 90 lectures in one list are too long, so they stand in the 12 units of the course (same units as /ea/podcast/). [first day, last day, KO, EN]
  var LX_UNITS = {
    'EA-P1': [[0, 5, "첫걸음: 납세자 정보·신고 의무·신고 지위", "First Steps: Who Files, When and How"],
      [6, 13, "신고서의 큰 그림: 소득·공제·부양가족·크레딧", "The Big Picture of a Return"],
      [14, 21, "과세 소득: 임금·이자·배당 등", "Taxable Income: Wages, Interest, Dividends and More"],
      [22, 29, "패스스루 소득·IRA·은퇴", "Pass-Through Income, IRAs and Retirement"],
      [30, 36, "자산 매각: 손익과 취득가액", "Selling Property: Gains, Losses and Basis"],
      [37, 47, "소득 조정과 공제", "Adjustments and Deductions"],
      [48, 55, "세액공제(크레딧)", "Tax Credits"],
      [56, 66, "기타 세금과 특별한 경우", "Other Taxes and Special Situations"],
      [67, 74, "절세 계획과 납세자 구제", "Tax Planning and Taxpayer Relief"],
      [75, 79, "유산세와 증여세", "Estate and Gift Tax"],
      [80, 82, "해외 계좌와 증여 신고", "Foreign Accounts and Gift Returns"],
      [83, 90, "마지막 정리: 특별 주제", "Final Stretch: Special Topics"]],
    'EA-P2': [[0, 7, "사업체의 종류와 첫 설정", "Business Entities: The Big Picture"],
      [8, 16, "파트너십", "Partnerships"],
      [17, 25, "C 법인", "C Corporations"],
      [26, 31, "S 법인", "S Corporations"],
      [32, 37, "사업 소득·원가·보수", "Business Income, Costs and Pay"],
      [38, 48, "사업 공제와 세액공제", "Business Deductions and Credits"],
      [49, 52, "자산의 기초가액·처분·교환", "Basis, Sales and Exchanges of Business Property"],
      [53, 59, "재무제표·회계방법·K-1", "Financial Statements, Accounting Methods and the K-1"],
      [60, 68, "소유주 거래·급여세·사업체 생애주기", "Owners, Payroll and the Business Life Cycle"],
      [69, 73, "신탁과 유산", "Trusts and Estates"],
      [74, 80, "면세단체와 퇴직연금", "Exempt Organizations and Retirement Plans"],
      [81, 90, "농업과 임대 부동산", "Farmers and Rental Real Estate"]],
    'EA-P3': [[0, 4, "첫걸음: 누가 IRS 대리 업무를 하나", "First Steps: Who Works Before the IRS"],
      [5, 13, "세무 전문가의 매일 의무", "Everyday Duties of a Tax Pro"],
      [14, 23, "감독·제재·가산세", "Supervision, Sanctions and Penalties"],
      [24, 40, "고객을 대리하기: 위임장·고객정보·CAF", "Representing a Client: Power of Attorney, Privacy and the CAF"],
      [41, 46, "납부 능력과 서류 살피기", "Ability to Pay and the Paper Trail"],
      [47, 52, "세법 자료의 서열과 시효", "Tax Authority and Time Limits"],
      [53, 58, "IRS 서신·통지·납세자 보호", "IRS Letters, Notices and Taxpayer Help"],
      [59, 66, "징수: 분할납부부터 압류까지", "Collection: From Payment Plans to Levies"],
      [67, 70, "가산세·이자 감면", "Penalty and Interest Relief"],
      [71, 79, "세무조사와 불복", "IRS Exams and Appeals"],
      [80, 83, "소프트웨어·기록 보관·데이터 보안", "Software, Record Keeping and Data Security"],
      [84, 90, "전자신고(e-file)", "E-file"]],
    // real estate: the 60 national lectures are the same for every state (days 61-90 are state law). Units = the rooms of the house on the map of Day 0.
    'RE': [[0, 10, "시작하기, 토지와 그 권리", "Start Here, Then the Land and Its Rights"],
      [11, 18, "소유권과 이전", "Ownership and Transfer"],
      [19, 24, "가치와 감정평가", "Value and Appraisal"],
      [25, 32, "대출과 금융", "Loans and Financing"],
      [33, 41, "대리 관계와 실무", "Agency and Practice"],
      [42, 48, "계약", "Contracts"],
      [49, 52, "환경과 고지", "Environment and Disclosure"],
      [53, 56, "공정주택과 그 밖의 연방법", "Fair Housing and Other Federal Laws"],
      [57, 60, "부동산 계산", "Real Estate Math"]]
  }, LXO = {};
  function lxUnits(c){ return LX_UNITS[IS_RE ? 'RE' : c]; }      // LXO = units the member has opened or closed by hand
  function lxCover(x){ return IS_RE ? '/re/img/lectures/day' + x.day + '.jpg?v=2' : '/img/lecture/' + x.course.toLowerCase() + '-day' + ('0' + x.day).slice(-2) + '.jpg'; }
  function lxTitle(x){ return (en() ? x.title_en : x.title_ko) || x.title_en || ('Day ' + x.day); }
  function lxPart(course){ return IS_RE ? L('부동산', 'Real Estate') : course.replace('EA-P', 'Part '); }
  // boss 2026-12-23: the title says WHICH lectures (Part 3 Crash Course), because the Part 1 Tax Credits lectures stand on the same screen
  function lxName(course){ return IS_RE ? L('90일 부동산 부트캠프 비디오 강의', '90-Day Real Estate Crash Course Video Lectures') : course ? L(lxPart(course) + ' 부트캠프 비디오 강의', lxPart(course) + ' Crash Course Video Lectures') : L('부트캠프 비디오 강의', 'Crash Course Video Lectures'); }
  function lxPos(x){ var loc = 0; try { loc = Number(localStorage.getItem(lecKey(x.course, x.day))) || 0; } catch(e){} return x.done ? 0 : Math.max(x.pos || 0, loc); }
  // when and where a lecture was watched last (boss 2026-12-31: the box «Continue watching» follows the LAST lecture watched, not the highest day).
  // t = time in ms, 0 = not known or only opened for a moment after it was finished · again = the place inside a finished lecture that is being watched again
  function lxLast(x){
    var t = Date.parse(x.at || '') || 0, p = x.pos || 0, m = null; try { m = JSON.parse(localStorage.getItem(lxLastKey(x.course)) || 'null'); } catch(e){}
    if (m && m.d === x.day && m.t > t){ t = m.t; p = m.p; }
    return { t: x.done && p <= 5 ? 0 : t, again: x.done && p > 5 && p < 0.92 * x.seconds ? p : 0 };
  }
  // administrator only: one tab for each exam part, to play and check every lecture before it opens for the members
  function lxAdmin(){ try { return !!(SB_USER && SB_USER.id === ADMIN_UID); } catch(e){ return false; } }
  var LX_PARTS = [['EA-P1', '개인세', 'Individuals'], ['EA-P2', '사업세', 'Businesses'], ['EA-P3', '대리·절차', 'Representation']], LXT = '';
  function lxTab(all){
    if (LXT) return LXT;
    var last = ''; try { last = localStorage.getItem('px_lx_tab') || ''; } catch(e){}
    return last || (all.some(function(x){ return x.course === 'EA-P3'; }) ? 'EA-P3' : (all[0] || {}).course || 'EA-P3');
  }
  function lxTabs(all, cur, adm){
    return (adm ? '<div class="lx-adm">' + esc(L('관리자 화면 · 고객에게는 Part 3의 합격한 강의만 보입니다 (Part 1, 2는 다음 순서로 공개)', 'Admin view · members see the passed Part 3 lectures only (Parts 1 and 2 open next)')) + '</div>' : '') + '<div class="lx-tabs" role="tablist">' + LX_PARTS.map(function(p){ var k = all.filter(function(x){ return x.course === p[0]; }).length;
      return !k && !adm ? '' : '<button type="button" role="tab" aria-selected="' + (p[0] === cur) + '" onclick="PXBootcamp.lectureTab(\'' + p[0] + '\')"><b>' + esc(lxPart(p[0])) + '</b><span>' + esc(L(p[1], p[2]) + ' · ' + (k ? L(k + '편', k + (k > 1 ? ' lectures' : ' lecture')) : L('아직 없음', 'none yet'))) + '</span></button>'; }).join('') + '</div>';
  }
  // boss 2026-12-25: every lecture shows whether he has passed it, and his «Pass» button passes it. In a course that is open to members (Part 3) passing also opens the lecture;
  // in Parts 1 and 2 it only marks it: members see NOTHING of Parts 1 and 2 until March 2027 (boss 2026-12-26). The rule itself sits in the database (bootcamp_lecture_pass), administrator only.
  // boss 2026-12-28: how often the public lectures (homepage, Part 3 Day 0-7, no sign-up) were played. Numbers only, administrator only (lecture_public_plays_admin).
  // Folded: one line with the total only. Opened: the table (boss 2026-12-28).
  var LXPC = null, LXPCO = false;
  function lxPlays(){
    if (!LXPC || !LXPC.days) return '';
    var t = { plays: 0, week: 0, half: 0, finished: 0 }, ks = ['plays', 'week', 'half', 'finished'];
    var rows = LXPC.days.map(function(x){ ks.forEach(function(k){ t[k] += x[k]; }); return '<tr><td>Day ' + x.day + '</td>' + ks.map(function(k){ return '<td>' + x[k] + '</td>'; }).join('') + '</tr>'; }).join('');
    return '<details class="bc-card lx-pc"' + (LXPCO ? ' open' : '') + '><summary><b>' + esc(L('홈페이지 공개 강의 재생 횟수', 'Plays of the public lectures on the homepage')) + '</b><strong>' + esc(L('합계 ' + t.plays + '회', 'Total ' + t.plays)) + '</strong><i></i></summary><div><p>'
      + esc(LXPC.since ? L(LXPC.since + '부터 센 숫자 · 관리자 재생은 뺐습니다', 'Counted since ' + LXPC.since + ' · without the administrator') : L('아직 재생 기록이 없습니다', 'No plays yet')) + '</p><table><tr><th></th><th>'
      + [L('재생', 'Plays'), L('최근 7일', 'Last 7 days'), L('절반까지', 'Half'), L('끝까지', 'To the end')].map(esc).join('</th><th>') + '</th></tr>' + rows
      + '<tr class="s"><td>' + esc(L('합계', 'Total')) + '</td>' + ks.map(function(k){ return '<td>' + t[k] + '</td>'; }).join('') + '</tr></table></div></details>';
  }
  function lxPlaysLoad(){ rpc('lecture_public_plays_admin').then(function(d){ LXPC = d; var b = document.getElementById('lx-pc'); if (b){ b.innerHTML = lxPlays(); var o = b.firstChild; if (o) o.addEventListener('toggle', function(){ LXPCO = o.open; }); } }).catch(function(){}); }
  function lxBadge(x){ return x.passed == null ? '' : '<span class="lx-pb' + (x.passed ? ' ok' : '') + '">' + esc(x.passed ? L('합격', 'Passed') : L('검토 전', 'To review')) + '</span>'; }
  function lxCount(xs){ var ok = xs.filter(function(x){ return x.passed; }).length, no = xs.length - ok; return L('합격 ' + ok + '편 · 검토 전 ' + no + '편', ok + ' passed · ' + no + ' to review'); }
  function lxPassBar(x){
    if (!lxAdmin() || x.passed == null) return '';
    var who = x.members ? L('고객에게 열림', 'open to members') : L('고객에게 닫힘', 'closed to members');
    return '<div class="lx-ps" id="lx-ps">' + lxBadge(x) + '<span class="w">' + esc(who) + '</span><button type="button" onclick="PXBootcamp.lecturePass(\'' + esc(x.course) + '\',' + x.day + ',' + !x.passed + ')">'
      + esc(x.passed ? L('합격 취소', 'Undo') : x.course_open ? L('합격 · 고객에게 열기', 'Pass and open') : L('합격', 'Pass')) + '</button></div>';
  }
  async function lxPass(course, day, on){
    var x = lxAt(course, day), bar = document.getElementById('lx-ps'); if (!x || !bar) return;
    bar.querySelector('button').disabled = true;
    try { var r = await rpc('bootcamp_lecture_pass', { p_course: course, p_day: day, p_pass: !!on }); if (!r) throw new Error('no answer'); x.passed = !!r.passed; x.members = !!r.members; }
    catch(e){ bar.querySelector('button').disabled = false; bar.querySelector('.w').textContent = L('저장하지 못했습니다. 다시 눌러 주세요.', 'It was not saved. Please press again.'); return; }
    bar.outerHTML = lxPassBar(x);
  }
  function lxAt(course, day){ return LX.lectures.filter(function(x){ return x.course === course && x.day === day; })[0] || null; }
  // boss 2026-12-26 «파트 3만 공개입니다» (Parts 1 and 2 open in March 2027): every EA member watches Part 3, all days (boss 2026-12-27 «전체 비디오를 프리로»; it was Day 0-15), also after the trial
  // or the membership has ended. The rule itself sits in the database (bootcamp_lecture_free); x.free and free_last come with the list. A lecture shows after he has passed it.
  function lxCan(x){ return !!x && (x.free == null ? LX.access !== 'none' : !!x.free); }      // real estate: the trial sees Days 0-30, too, from Day 31 Pro (boss 2027-01-01); there the list sends «free» for everybody without Pro
  function lxThumb(x, p){
    var pc = Math.min(100, Math.round(100 * (p || lxPos(x)) / x.seconds));
    return '<img src="' + esc(lxCover(x)) + '" width="1280" height="720" alt="" loading="lazy" onerror="this.onerror=null;this.src=\'' + HOSTS + '\'"><span class="mn">' + esc(L(vmin(x) + '분', vmin(x) + ' min')) + '</span>' + (pc > 1 ? '<span class="bar"><i style="width:' + pc + '%"></i></span>' : '');
  }
  function lxState(x){ return x.done ? L('봤어요', 'Watched') : lxPos(x) > 5 ? L(mmss(lxPos(x)) + '까지 봄', 'Stopped at ' + mmss(lxPos(x))) : ''; }
  // boss 2026-12-25 «the list comes only after a long delay»: the list was fetched again on every press, together with the slow
  // course overview, before anything was drawn. Now the list in memory is drawn at once and the server copy is compared behind it.
  async function renderLectures(){
    var el = document.getElementById('lx-root'); if (!el) return;
    closePlayer(); lecMode(false);
    var go = ++LXGO, uid = (SB_USER && SB_USER.id) || '', now, d;
    if (LXU !== uid) LX = null;      // another member signed in on the same page
    now = !!(LX && (LX.lectures || []).length && (!LXV || lxAt(LXV.course, LXV.day)));
    if (now){ drawLectures(false); if (LXV) return; }
    else { LX = null; el.innerHTML = '<div class="section-title">' + esc(TRACK === 'ea' ? LECN() : lxName('')) + '</div><div class="lx-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>'; }
    try { d = await rpc('bootcamp_lecture_list', { p_track: TRACK }); }
    catch(e){ if (now || go !== LXGO) return; el.innerHTML = '<div class="section-title">' + esc(LECN()) + '</div><div class="bc-card">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>'; return; }
    var sc = document.getElementById('screen-lectures'); if (go !== LXGO || !sc || !sc.classList.contains('active')) return;
    if (now && (PLAYER || LXV || JSON.stringify(d) === JSON.stringify(LX))) return;      // a lecture was opened meanwhile, or nothing is new
    LX = d; LXU = uid; drawLectures(now);
  }
  function drawLectures(keep){
    var el = document.getElementById('lx-root'); if (!el) return;
    var one = !IS_RE && EA_ONLY.length === 1 ? EA_ONLY[0] : '', adm = lxAdmin(), tabs = !IS_RE && (adm || !!LX && (LX.lectures || []).some(function(x, i, a){ return x.course !== a[0].course; })), title = '<div class="section-title">' + esc(tabs ? LECN() : lxName(one)) + '</div>';
    if (!LX || !(LX.lectures || []).length){ el.innerHTML = title + '<div class="bc-card">' + esc(L('곧 공개됩니다.', 'Opening soon.')) + '</div>'; return; }
    if (LXV && lxCan(lxAt(LXV.course, LXV.day))) { var pl = LXV.play; LXV.play = false; return lxWatch(lxAt(LXV.course, LXV.day), pl); }
    LXV = null;
    var full = LX.lectures, cur = tabs ? lxTab(full) : '', all = tabs ? full.filter(function(x){ return x.course === cur; }) : full, free = all.filter(lxCan), ended = LX.access === 'none', nx = null, h = title
      + (tabs ? lxTabs(full, cur, adm) + (adm && cur === 'EA-P3' ? '<div id="lx-pc">' + lxPlays() + '</div>' : '') + '<div class="lx-h">' + esc(lxName(cur)) + '</div>' : '')
      + (!all.length ? '<div class="bc-card lx-soon"><b>' + esc(L(lxPart(cur) + ' 비디오가 아직 앱에 없습니다', 'No ' + lxPart(cur) + ' lectures in the app yet')) + '</b><span>' + esc(L('비디오를 클라우드플레어에 올리면 여기에 나타납니다. 고객에게는 준비되는 순서로 엽니다.', 'They appear here after the files are uploaded. Members get them when they open.')) + '</span></div>' : '<div class="lx-sub">' + esc(IS_RE ? L('이해하기 쉬운 부동산 비디오 강의입니다. 빅토리아와 라이언이 집과 동네 이야기로 시작해 시험에 나오는 용어까지 대화로 풀어 드립니다. 계약서와 서식도 화면에 펴 놓고 설명합니다. 영어 강의이며, 말하는 내용이 화면에 글로 나옵니다.',
          'Real estate video lectures that are easy to understand. Victoria and Ryan start with a house, a street or a family, and then give you the word that the exam uses. They open real contracts and forms on screen. The words are on screen, too.') : L('다니엘과 에밀리의 대화로 편하게 배우는 세법. 어려운 규정을 생활 속 이야기로 쉽게 풀어 드립니다. 실제 IRS 서식도 화면에 펴 놓고 쉬운 말로 설명해 드립니다. 한 편 10~20분, 영어 강의와 영어 자막입니다. 보고 싶은 강의부터 보세요.',
          'Tax Law, Demystified. Daniel and Emily talk through the hard rules with everyday stories, light and easy to follow. They open the real IRS forms on screen and demystify them in plain words. 10 to 20 minutes each, with English captions. Start with any lecture you like.')) + '</div>');
    if (ended) h += '<div class="bc-card lx-day" style="margin:0 0 22px;"><div><b>' + esc(free.length ? IS_RE ? L('이 비디오 강의는 계속 무료입니다', 'These video lectures stay free') : L('Part 3 비디오 강의는 모두 무료입니다', 'Every Part 3 video lecture is free') : L('90일 부트캠프 비디오 강의는 회원 전용입니다', '90-Day Crash Course video lectures are for members')) + '</b><span>' + esc(free.length ? L('Pro로 업그레이드하시고 같은 주제의 이론과 문제까지 공부하세요.', 'Upgrade to Pro and study the same topics with notes and practice questions.') : L('Pro로 업그레이드하면 모든 강의를 다시 볼 수 있습니다.', 'Upgrade to Pro to watch every lecture again.')) + '</span></div><button class="bc-b" onclick="showPricingModal()">' + esc(L('Pro 시작하기', 'Upgrade to Pro')) + '</button></div>';
    if (free.length){
      // the lecture to go on with: the one watched last, at the place where it was stopped; when it is finished, the next one not watched yet; else the first
      var last = -1, lt = -1; free.forEach(function(x, i){ if (x.done || lxPos(x) > 5){ var w = lxLast(x).t; if (w >= lt){ last = i; lt = w; } } });
      nx = last < 0 ? free[0] : !free[last].done || lxLast(free[last]).again ? free[last] : free.slice(last + 1).concat(free).filter(function(x){ return !x.done; })[0];
      if (nx){
        var again = nx.done ? lxLast(nx).again : 0, at = again || lxPos(nx), go = 'PXBootcamp.lecture(\'' + esc(nx.course) + '\',' + nx.day + (again ? ',' + again : '') + ')';
        h += '<div class="lx-next"><button type="button" class="lx-th" onclick="' + go + '" aria-label="' + esc(lxTitle(nx)) + '">' + lxThumb(nx, at) + '</button><div><div class="lb">' + esc(last < 0 ? L('여기서 시작하세요', 'Start here') : at > 5 ? L('이어서 보기', 'Continue watching') : L('다음 강의', 'Next lecture')) + '</div>'
          + '<h3>' + esc('Day ' + nx.day + ' · ' + lxTitle(nx)) + '</h3><p>' + esc(at > 5 ? L(mmss(at) + '까지 봤습니다 · 전체 ' + vmin(nx) + '분', 'You stopped at ' + mmss(at) + ' · ' + vmin(nx) + ' min in all') : L(vmin(nx) + '분', vmin(nx) + ' min')) + '</p>'
          + '<button class="bc-b" onclick="' + go + '">▶ ' + esc(at > 5 ? L('이어서 보기', 'Continue') : L('강의 보기', 'Watch')) + '</button></div></div>';
      }
    }
    var courses = []; all.forEach(function(x){ if (courses.indexOf(x.course) < 0) courses.push(x.course); });
    courses.forEach(function(c){
      var xs = all.filter(function(x){ return x.course === c; }), dn = xs.filter(function(x){ return x.done; }).length;
      var head = '<div class="lx-h">' + esc(IS_RE || c === one || tabs ? L('강의 목록', 'All lectures') : lxName(c)) + '<span>' + esc(adm ? lxCount(xs) : L(xs.length + '편 중 ' + dn + '편 봤어요', dn + ' of ' + xs.length + ' watched')) + '</span></div>', row = function(x){ var s = lxState(x), nw = x === nx, can = lxCan(x);
            return '<li><button type="button" class="lx-r' + (x.done ? ' done' : '') + (nw ? ' now' : '') + '" onclick="' + (can ? 'PXBootcamp.lecture(\'' + esc(x.course) + '\',' + x.day + ')' : 'showPricingModal()') + '"><span class="pl" aria-hidden="true">' + (x.done ? '✓' : can ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0 1 10 0v2h1v10H6V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>') + '</span>'
              + '<span class="d">Day ' + x.day + '</span><span class="t">' + esc(lxTitle(x)) + '</span>' + (adm ? lxBadge(x) : '') + (can ? '' : '<span class="s">Pro</span>') + (s ? '<span class="s">' + esc(s) + '</span>' : '') + '<span class="m">' + esc(L(vmin(x) + '분', vmin(x) + ' min')) + '</span></button></li>'; };
      var us = lxUnits(c), fr = adm ? xs.filter(function(x){ return x.passed === false; })[0] || nx : nx;      // the unit to show open: the next lecture, for the administrator the first one to review
      h += head;
      if (!us){ h += '<ul class="lx-list">' + xs.map(row).join('') + '</ul>'; return; }
      h += '<div class="lx-us">' + us.map(function(u, i){
        var ys = xs.filter(function(x){ return x.day >= u[0] && x.day <= u[1]; }); if (!ys.length) return '';
        var k = c + '_' + i, on = k in LXO ? LXO[k] : ys.indexOf(fr || xs[0]) >= 0, dn = ys.filter(function(x){ return x.done; }).length, no = ys.filter(function(x){ return x.passed === false; }).length, all = dn === u[1] - u[0] + 1;
        return '<section class="lx-u' + (on ? ' on' : '') + '"><button type="button" class="lx-uh" aria-expanded="' + on + '" aria-controls="lx-u-' + k + '" onclick="PXBootcamp.lectureUnit(this,\'' + k + '\')"><span class="n">Unit ' + (i + 1) + ' · Day ' + u[0] + '–' + u[1] + '</span><span class="t">' + esc(L(u[2], u[3])) + '</span>'
          + '<span class="c' + (adm && no ? ' no' : adm || all ? ' ok' : '') + '">' + esc(adm ? (no ? L('검토 전 ' + no + '편', no + ' to review') : L('✓ 모두 합격', '✓ All passed')) : all ? L('✓ 다 봤어요', '✓ All watched') : dn ? L(ys.length + '편 중 ' + dn + '편 봤어요', dn + ' of ' + ys.length + ' watched') : L(ys.length + '편', ys.length + (ys.length > 1 ? ' lectures' : ' lecture'))) + '</span><svg class="v" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
          + '<ul class="lx-list" id="lx-u-' + k + '">' + ys.map(row).join('') + '</ul></section>'; }).join('') + '</div>';
    });
    if (all.length) h += '<div class="lx-more">' + esc(L('새 강의는 순서대로 계속 올라옵니다.', 'New lectures are added in order.')) + '</div>';
    // the Tax Credits series is public on YouTube (same block as the public list /ea/lectures/)
    // It is NOT part of the Crash Course and has other hosts, so Daniel and Emily must not be named above it as if they taught it (boss 2026-12-23).
    if (!IS_RE && (!tabs || cur === 'EA-P1')) h += '<div class="lx-h">' + esc(L('Part 1 세액공제 비디오 강의', 'Part 1 Tax Credits Video Lectures')) + '</div><div class="lx-next lx-yt"><a class="lx-th" href="https://www.youtube.com/playlist?list=PLA73YHgJ5qkI" target="_blank" rel="noopener" aria-label="' + esc(L('세액공제 강의 유튜브에서 보기', 'Watch the Tax Credits series on YouTube')) + '"><img src="/img/ea-credits-series.webp" width="960" height="540" alt="" loading="lazy"></a><div><h3>' + esc(L('세액공제 강의 시리즈', 'Tax Credits Series')) + '</h3><div class="lx-by">' + esc(L('부트캠프와 별도 시리즈 · 진행자가 다릅니다', 'Separate from the Crash Course · different hosts')) + '</div><p>' + esc(L('시험에 자주 나오고 헷갈리기 쉬운 세액공제를 한 편에 하나씩 설명합니다. 영어 강의입니다.', 'The credits that are easy to mix up on the exam, one at a time.')) + '</p><a class="bc-o" style="display:inline-block;text-decoration:none;" href="https://www.youtube.com/playlist?list=PLA73YHgJ5qkI" target="_blank" rel="noopener">' + esc(L('YouTube에서 보기', 'Watch on YouTube')) + '</a></div></div>';
    el.innerHTML = h; if (adm && cur === 'EA-P3') lxPlaysLoad(); if (!keep) lxTop();
  }
  function lxTop(){ var c = document.querySelector('.content'); if (c) c.scrollTop = 0; try { window.scrollTo(0, 0); } catch(e){} }   // the app scrolls inside .content
  // the card under the video («Day N notes and questions»): it needs the course overview, so it may come a moment after the video
  function lxCard(x){
    var c = courseOf(x.course), on = !!(OV && OV.enrollment), nd = c ? nextDay(x.course) : 1, day = Math.max(1, x.day), fin = c && c.done >= c.days, card;
    // the notes and the questions keep the day-by-day order of the course
    if (!IS_RE && !lxAdmin() && EA_ONLY.indexOf(x.course) < 0) card = [L(lxPart(x.course) + ' 부트캠프는 다음 순서로 오픈 예정입니다', 'The ' + lxPart(x.course) + ' Crash Course opens next'), L('이 강의의 이론과 문제도 그때 함께 공부하세요. 지금은 비디오를 먼저 보세요.', 'The study notes and questions for this lecture open with it. You can watch the videos now.'), L('강의 목록 보기', 'All lectures'), 'PXBootcamp.lectures()'];
    else if (LX && LX.access === 'none') card = [L('이 강의의 이론과 문제', 'Study notes and questions for this lecture'), L('Pro로 업그레이드하면 같은 주제의 이론과 문제로 이어집니다.', 'Upgrade to Pro and go on with study notes and questions on the same topic.'), L('Pro 시작하기', 'Upgrade to Pro'), 'showPricingModal()'];
    else if (!on) card = [L('이 강의의 이론과 문제', 'Study notes and questions for this lecture'), L('90일 부트캠프를 시작하면 강의마다 같은 주제의 이론과 문제가 이어집니다.', 'Start the 90-Day Exam Crash Course: each lecture comes with study notes and questions on the same topic.'), L('부트캠프 시작하기', 'Start the course'), 'showScreen(\'bootcamp\')'];
    else if (fin || day <= nd) card = [L('Day ' + day + ' 이론과 문제', 'Day ' + day + ' study notes and questions'), L('방금 본 주제를 글로 정리하고 문제로 확인합니다.', 'Read the same topic, then check yourself with the questions.'), L('Day ' + day + ' 이론과 문제로 가기 →', 'Go to the Day ' + day + ' notes and questions →'), 'PXBootcamp.lectureDay(\'' + esc(x.course) + '\',' + day + ')'];
    else card = [L('Day ' + day + ' 이론과 문제', 'Day ' + day + ' study notes and questions'), L('이론과 문제는 하루씩 순서대로 공부합니다. 지금은 Day ' + nd + '을 할 차례입니다.', 'Notes and questions open day by day. You are on Day ' + nd + ' now.'), L('Day ' + nd + ' 하러 가기 →', 'Go to Day ' + nd + ' →'), 'PXBootcamp.open(\'' + esc(x.course) + '\',' + nd + ')'];
    if (x.day === 0 && on && !(LX && LX.access === 'none') && (IS_RE || lxAdmin() || EA_ONLY.indexOf(x.course) >= 0)) card[1] = L('안내 비디오를 봤으면 Day 1부터 시작하세요.', 'After the welcome video, start with Day 1.');
    return '<div class="bc-card lx-day"><div><b>' + esc(card[0]) + '</b><span>' + esc(card[1]) + '</span></div><button class="bc-b" onclick="' + card[3] + '">' + esc(card[2]) + '</button></div>';
  }
  function lxWatch(x, play, from){
    LXT = x.course;
    (lxUnits(x.course) || []).forEach(function(u, i){ if (x.day >= u[0] && x.day <= u[1]) LXO[x.course + '_' + i] = true; });      // back in the list, the unit of this lecture stands open
    var el = document.getElementById('lx-root'), all = LX.lectures.filter(function(y){ return y.course === x.course; }), i = all.indexOf(x), pv = all[i - 1], nx = all[i + 1], k = dk(x.course, x.day);
    var to = function(y){ return y && !lxCan(y) ? 'showPricingModal()' : y ? 'PXBootcamp.lecture(\'' + esc(y.course) + '\',' + y.day + ')' : ''; };
    var more = '<div id="lx-dc">' + (OV ? lxCard(x) : '') + '</div>';
    var top = '<div class="lx-top"><button class="bc-o" onclick="PXBootcamp.lectures()" aria-label="' + esc(L('강의 목록', 'All lectures')) + '">' + lxTwo('← ' + L('강의 목록', 'All lectures'), 'list', L('강의 목록', 'All lectures')) + '</button><span class="lx-pn"><button class="bc-o" aria-label="' + esc(L('이전 강의', 'Previous lecture')) + '" onclick="' + to(pv) + '"' + (pv ? '' : ' disabled') + '>' + lxTwo('← ' + L('이전 강의', 'Previous'), 'prev', L('이전', 'Previous')) + '</button><button class="bc-o" aria-label="' + esc(L('다음 강의', 'Next lecture')) + '" onclick="' + to(nx) + '"' + (nx ? '' : ' disabled') + '>' + lxTwo(L('다음 강의', 'Next') + ' →', 'next', L('다음', 'Next'), true) + '</button></span></div>', title = '<div class="section-title" style="margin-bottom:4px;">' + esc(lxTitle(x)) + '</div><div class="lx-sub" style="margin:0 0 12px;">' + esc(lxPart(x.course) + ' · Day ' + x.day + ' · ' + L(vmin(x) + '분 · 영어 강의', vmin(x) + ' min')) + '</div>';
    LEC[k] = x;      // the same record as in the day screen, so its video step is ticked there too;
    var st = document.getElementById('lx-stage'), box = el; if (st) st.remove(); st = null;
    if (PHONE){
      st = box = document.createElement('div'); st.id = 'lx-stage'; st.innerHTML = '<div class="v"></div><div class="s">' + top + '</div>';
      var hd = document.createElement('div'); hd.innerHTML = playerHtml(); st.querySelector('.v').appendChild(hd.querySelector('.bc-play')); st.querySelector('.s').appendChild(hd.querySelector('.bc-vbar'));
      var ct = document.querySelector('.content'); ct.parentNode.insertBefore(st, ct); el.innerHTML = title + lxPassBar(x) + more;
    } else el.innerHTML = top + title + playerHtml() + lxPassBar(x) + more;
    mountPlayer(box, x.course, x.day, x, null, play, from); if (st) PLAYER.stage = st;
    lxTop();
    var P = PLAYER; loadOV(false).then(function(){ var b = document.getElementById('lx-dc'), n = lxCard(x); if (b && PLAYER === P && b.innerHTML !== n) b.innerHTML = n; }, function(){});
  }

  // ── a topic split over two days (bootcamp_day.sections): {"C3035": ["1","2","3","trap","example"]} · null = the whole sheet ──
  // Values: section numbers, "trap", "example", "more" («Also tested on the exam»). A box that is not listed stays with the section it stands under;
  // "-trap" / "-example" = the box belongs to another day.
  function applySections(body, list){
    if (!body || !list || !list.length) return;
    var want = {}; list.forEach(function(x){ want[String(x)] = true; });
    var cur = null, head = [], first = null;
    [].slice.call(body.childNodes).forEach(function(nd){
      var kind = nd.nodeType === 1 && nd.classList ? (nd.classList.contains('tip') ? 'trap' : nd.classList.contains('ex') ? 'example' : '') : '';
      if (nd.nodeType === 1 && /^H[23]$/.test(nd.tagName)){
        var t = (nd.textContent || '').trim(), m = /^(\d+)\s*[.)]/.exec(t);
        if (m) cur = m[1]; else if (/^➕/.test(t) || /also tested/i.test(t)) cur = 'more';
        if (first === null) first = cur;
      }
      if (cur === null){ head.push(nd); return; }
      var show = kind && want[kind] ? true : kind && want['-' + kind] ? false : !!want[cur];
      if (!show) body.removeChild(nd);
    });
    if (first !== null && !want[first]) head.forEach(function(nd){ body.removeChild(nd); });
  }
  function secOf(course, day, code){ var m = DAYSEC[dk(course, day)]; return (m && m[code]) || null; }
  function secNote(list){
    var nums = (list || []).filter(function(x){ return /^\d+$/.test(x); }).sort(function(a, b){ return a - b; }); if (!nums.length) return '';
    return '<div class="bc-part">' + esc(L('오늘은 이 노트의 ' + nums.join(', ') + '번을 공부합니다. 나머지는 다른 날에 이어집니다.', 'Today: section' + (nums.length > 1 ? 's ' : ' ') + nums.join(', ') + ' of these notes. The rest comes on another day.')) + '</div>';
  }
  function fillNotes(course, day, sheets){
    sheets.forEach(function(code, i){
      sheetBody(code).then(function(body){
        var box = document.getElementById('bc-sheet-' + i); if (!box) return;
        if (!body){ box.innerHTML = '<div class="wr-title">' + esc(titleOf(code)) + '</div><div class="wr-empty">' + esc(L('지금은 이 이론을 열 수 없습니다.', 'These notes cannot be opened right now.')) + '</div>'; return; }
        var sec = secOf(course, day, code);
        box.innerHTML = '<div class="wr-title">' + esc(titleOf(code)) + '</div>' + secNote(sec) + '<div class="wr-body">' + _wrNbspJoin(body) + '</div>';
        applySections(box.querySelector('.wr-body'), sec);
        try { _wrPostProcess(box); } catch(e){}
        labelXrefs(box);
        try { sb.rpc('log_war_room_view', { p_code: code }).then(function(){}, function(){}); } catch(e){}
      }, function(){
        var box = document.getElementById('bc-sheet-' + i); if (box) box.innerHTML = '<div class="wr-title">' + esc(titleOf(code)) + '</div><div class="wr-empty">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>';
      });
    });
  }
  // 90 minutes in all: the video first, the rest is split between notes (30–45) and questions (30–45)
  function lecMinutes(course, ns, nq, lec){
    var rest = 90 - vmin(lec), note = 15 + 15 * Math.max(1, Math.min(3, ns || 1)), qq = (nq || 0) * (/^EA-P[12]$/.test(course || '') ? 3.5 : 3);
    var five = function(x){ return Math.max(30, Math.min(45, Math.round(x / 5) * 5)); };
    var nt = five(rest * note / (note + qq));
    return { notes: nt, questions: five(rest - nt) };
  }
  function renderLecDay(course, day, d, lec, back, trialNote){
    var el = root(), ids = d.question_ids || [], p = part(course, day), k = dk(course, day), sheets = d.sheets || [];
    var left = ids.filter(function(id){ return p.ids.indexOf(id) < 0; }).length, dayDone = !!doneSet(course)[day];
    var tm = lecMinutes(course, sheets.length, ids.length, lec);
    if (!STEP[k]) STEP[k] = p.ids.length ? 3 : lec.done ? 2 : 1;
    lecMode(true);
    var steps = function(){
      var now = STEP[k], b = function(i, done, title, sub){
        return '<button type="button" class="bc-s' + (i === now ? ' now' : '') + (done ? ' done' : '') + '" onclick="PXBootcamp.step(' + i + ')"' + (i === now ? ' aria-current="step"' : '') + '><span class="k">' + (done ? '✓' : i) + '</span><span><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></span></button>'; };
      return b(1, lec.done, L('비디오 보기', 'Watch the video'), L(vmin(lec) + '분', vmin(lec) + ' min'))
        + b(2, now === 3 || p.ids.length > 0 || dayDone, L('스터디 노트 읽기', 'Read the study notes'), L('약 ' + tm.notes + '분', 'about ' + tm.notes + ' min'))
        + b(3, dayDone, L('문제 풀기', 'Answer the questions'), p.ids.length ? L(p.ids.length + ' / ' + ids.length + ' 풀었음', p.ids.length + ' of ' + ids.length + ' done') : L(ids.length + '문제 · 약 ' + tm.questions + '분', ids.length + ' questions · about ' + tm.questions + ' min'));
    };
    var topics = sheets.map(titleOf).filter(Boolean).join(' · ');
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div>' + (topics ? '<div class="bc-sub">' + esc(topics) + '</div>' : '') + back
      + '<div class="bc-steps" id="bc-stepbar"></div>'
      + '<div class="bc-pane" id="bc-p1">' + playerHtml() + '<div class="bc-note">' + esc(L('멈춘 곳은 저장됩니다. 다시 들어오면 이어서 볼 수 있습니다. 비디오는 영어로 진행됩니다.', 'We save the place where you stop, so you can pick up from there.')) + '</div></div>'
      + '<div class="bc-pane" id="bc-p2">' + sheets.map(function(code, i){ return '<div class="bc-card bc-sheet" id="bc-sheet-' + i + '"><div class="wr-title">' + esc(titleOf(code)) + '</div><div class="wr-loading">' + esc(L('불러오는 중…', 'Loading…')) + '</div></div>'; }).join('') + '<div id="bc-videos"></div></div>'
      + '<div class="bc-pane" id="bc-p3"><div class="bc-card"><h3 style="font-size:18px;margin-bottom:6px;">' + esc(L('오늘 배운 주제의 ' + ids.length + '문제', ids.length + ' questions on today\'s topics')) + '</h3><div class="bc-note" style="font-size:14.5px;">'
      + esc(p.ids.length ? L('이미 ' + p.ids.length + '문제를 풀었습니다. 남은 ' + left + '문제부터 이어서 풉니다.', p.ids.length + ' done already. You continue with the other ' + left + '.') : L('비디오와 스터디 노트에서 배운 내용을 바로 확인해 보세요. 다 풀고 다음 날로 넘어가세요.', 'Check what you learned from the video and the study notes. The next day opens when you finish.')) + '</div></div>' + trialNote + '</div>'
      + '<div class="bc-dock"><div class="in" id="bc-dockin"></div></div>';
    var paint = function(){
      var now = STEP[k]; if (!document.getElementById('bc-stepbar')) return;
      document.getElementById('bc-stepbar').innerHTML = steps();
      [1, 2, 3].forEach(function(i){ document.getElementById('bc-p' + i).classList.toggle('on', i === now); });
      var start = p.ids.length ? L('이어서 문제 풀기 →', 'Continue questions →') : now === 2 ? L('다 읽었습니다 → 문제 풀기', 'Done reading → Start questions') : L('문제 풀기 시작 →', 'Start questions →');
      document.getElementById('bc-dockin').innerHTML = '<button class="bc-o" onclick="PXBootcamp.exit()">' + esc(L('저장하고 나가기', 'Save and exit')) + '</button>'
        + (now === 1 ? '<button class="bc-b" onclick="PXBootcamp.step(2)">' + esc(lec.done ? L('다 봤습니다 → 노트 읽기', 'Done watching → Read the notes') : L('노트 읽기로 넘어가기 →', 'Go to the study notes →')) + '</button>'
                     : '<button class="bc-b" onclick="PXBootcamp.go(\'' + esc(course) + '\',' + day + ')">' + esc(start) + '</button>');
    };
    PXBootcamp._step = function(i){ if (i !== 1) stopPlayer(); STEP[k] = i; paint(); try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e){} };
    mountPlayer(document.getElementById('bc-p1'), course, day, lec, paint);
    paint();
    PXBootcamp._ids = ids;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e){}
    fillNotes(course, day, sheets); relatedShorts(sheets);
  }
  // Day 0 = the welcome video before Day 1: no notes, no questions
  async function renderWelcome(course){
    var el = root(); if (!el) return;
    var lec = await loadLecture(course, 0); if (!lec){ VIEW = null; return render(); }
    lecMode(true);
    var nd = nextDay(course), c = courseOf(course), fin = c && c.done >= c.days;
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day 0</div><div class="bc-sub">' + esc(L('시작하기 전에 보는 안내 비디오입니다. 문제는 없습니다. 비디오는 영어로 진행됩니다.', 'A welcome video before you start. No questions today.')) + '</div>'
      + '<div class="bc-pane on" id="bc-p1">' + playerHtml() + '</div>'
      + '<div class="bc-dock"><div class="in"><button class="bc-o" onclick="PXBootcamp.back()">← ' + esc(L('90일 학습 진도', '90-day plan')) + '</button>'
      + (fin ? '' : '<button class="bc-b" onclick="PXBootcamp.open(\'' + esc(course) + '\',' + nd + ')">' + esc(L('Day ' + nd + ' 시작 →', 'Start Day ' + nd + ' →')) + '</button>') + '</div></div>';
    mountPlayer(document.getElementById('bc-p1'), course, 0, lec);
  }
  function welcomeCard(course){
    if (!course) return;
    loadLecture(course, 0).then(function(lec){
      var box = document.getElementById('bc-day0'); if (!box || !lec) return;
      box.innerHTML = '<div class="bc-card bc-day0' + (lec.done ? '' : ' big') + '">' + (lec.done ? '' : '<div class="pt" aria-hidden="true"></div>') + '<div class="tx">' + (lec.done ? '' : '<strong>' + esc(IS_RE ? L('부동산 90일 부트캠프 비디오\u00a0강의', 'Real Estate Crash Course Video\u00a0Lectures') : L('무료 90일 부트캠프 비디오\u00a0강의', 'Free 90-Day Crash Course Video\u00a0Lectures')) + '</strong>' + (IS_RE ? '' : '<img src="/img/brand/tax-law-demystified.png" width="900" height="260" alt="Tax Law, Demystified">')) + '<b>▶ ' + esc(L('Day 0 · 시작하기 전에 보는 비디오', 'Day 0 · Watch this before you start')) + '</b><span>' + esc(L('시험과 90일 코스를 한눈에 소개합니다 · ' + vmin(lec) + '분', 'The exam and the 90-day course at a glance · ' + vmin(lec) + ' min')) + (lec.done ? ' · ✓' : '') + '</span></div>'
        + '<button class="' + (lec.done ? 'bc-o' : 'bc-b') + '" onclick="PXBootcamp.open(\'' + esc(course) + '\',0)">' + esc(lec.done ? L('다시 보기', 'Watch again') : L('비디오 보기', 'Watch')) + '</button></div>';
    });
  }
  function stepsHtml(day, qn, doneQ, rr, tm){
    var s = function(i, cls, title, sub){
      return '<div class="bc-s ' + cls + '"><div class="k">' + (cls === 'done' ? '✓' : i) + '</div><div><b>' + esc(title) + '</b><span>' + esc(sub) + '</span></div></div>'; };
    var tomorrow = dayTopics(VIEW ? VIEW.course : curCourse(), day + 1);
    return '<div class="bc-steps">'
      + s(1, doneQ ? 'done' : 'now', rr ? L('이론 복습', 'Review the notes') : L('이론 읽기', 'Read the notes'), L('약 ' + tm.notes + '분', 'about ' + tm.notes + ' min'))
      + s(2, doneQ ? 'now' : '', L('오늘의 문제 ' + qn + '개', 'Today\'s ' + qn + ' questions'), doneQ ? L(doneQ + ' / ' + qn + ' 풀었음', doneQ + ' / ' + qn + ' done') : L('약 ' + tm.questions + '분', 'about ' + tm.questions + ' min'))
      + s(3, '', L('결과 · 내일 미리보기', 'Results · tomorrow'), tomorrow ? 'Day ' + (day + 1) : '')
      + '</div>';
  }
  async function renderDay(course, day){
    var el = root(); if (!el) return;
    closePlayer(); lecMode(false);
    CURDAY = day;
    if (Number(day) === 0){ el.innerHTML = '<div class="bc-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>'; try { if (!OV) await loadOV(true); } catch(e){} return renderWelcome(course); }
    el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div><div class="bc-sub">' + esc(L('불러오는 중…', 'Loading…')) + '</div>';
    var d, lecP = loadLecture(course, day);
    try { d = await rpc('bootcamp_day', { p_course: course, p_day: day }); if (!OV) await loadOV(true); await loadTitles(); }
    catch(e){ el.innerHTML += '<div class="bc-card">' + esc(L('불러오지 못했습니다.', 'Could not load.')) + '</div>'; return; }
    var back = '<div class="bc-btns" style="margin:0 0 12px;"><button class="bc-o" onclick="PXBootcamp.back()">← ' + esc(L('90일 학습 진도', '90-day plan')) + '</button></div>';
    if (d.locked){
      var why = { trial: L('이 날은 아직 열 수 없습니다.', 'This day is not open yet.'),
                  previous_day: L('이전 날의 학습을 먼저 완료해 주세요.', 'Finish the previous day first.'),
                  previous_course: L('이전 Part 코스를 먼저 완료해 주세요.', 'Finish the previous Part first.'),
                  no_access: L('회원 전용입니다.', 'For members.') }[d.locked] || L('아직 열리지 않았습니다.', 'Not open yet.');
      el.innerHTML = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div>' + back + '<div class="bc-card">' + esc(why)
        + (d.locked === 'no_access' ? '<div class="bc-btns"><button class="btn-primary" onclick="showPricingModal()">' + esc(L('Pro 시작하기', 'Upgrade to Pro')) + '</button></div>' : '') + '</div>';
      return;
    }
    SRVPART[course + '_' + day] = d.part || null;
    DAYIDS[course + '_' + day] = d.question_ids || null;
    DAYSEC[dk(course, day)] = d.sections || null;
    var ids = d.question_ids || [], p = part(course, day), left = ids.filter(function(id){ return p.ids.indexOf(id) < 0; });
    var tm = dayMinutes(course, (d.sheets || []).length, ids.length, !!d.reread);
    var tl = trialUser() ? trialLeft(course, day) : null, fl = FREE_LAST[course];
    var trialNote = (tl === Infinity && left.length)
      ? '<div class="bc-warn">🎁 ' + esc(L('Day ' + fl + '까지는 문제 수 제한이 없습니다. 오늘의 ' + ids.length + '문제를 모두 풀고 Day ' + (Number(day) + 1) + RO(Number(day) + 1) + ' 넘어가세요.',
          'No question limit through Day ' + fl + '. Answer all ' + ids.length + ' today and move on to Day ' + (Number(day) + 1) + '.')) + '</div>'
      : (tl !== null && left.length > tl)
      ? '<div class="bc-warn">🎁 ' + esc(L('무료 체험은 하루 10문제까지입니다. 오늘은 ' + tl + '문제를 풀고, 나머지 ' + (left.length - tl) + '문제는 내일 이어서 풀 수 있습니다. Pro로 업그레이드하면 오늘 바로 모두 풀 수 있습니다.',
          'The free trial allows 10 questions a day. Today you can answer ' + tl + '; the other ' + (left.length - tl) + ' continue tomorrow. Upgrade to Pro to finish them all today.')) + '</div>' : '';
    var lec = await lecP;
    if (!VIEW || VIEW.course !== course || VIEW.day !== day) return;   // the member moved on while the day was loading
    if (lec) return renderLecDay(course, day, d, lec, back, trialNote);
    var html = '<div class="section-title">' + esc(NAME()) + ' · Day ' + day + '</div>' + back
      + stepsHtml(day, ids.length, p.ids.length, !!(d && d.reread), tm)
      // boss 2026-12-03: on a «다시 읽기» day say WHY the same theory comes again — an important topic that needs more practice; review the theory, then solve new questions
      + (d.reread ? '<div style="background:var(--bc-tint);border:1px solid var(--bc-bd);border-left:3px solid var(--bc-main);border-radius:12px;padding:12px 14px;margin:0 0 12px;font-size:15px;line-height:1.6;">'
          + '<b style="color:var(--bc-main);">🔁 ' + esc(IS_RE ? L('오늘은 복습하는 날입니다', 'Today is a review day') : L('오늘은 문제풀이 추가 학습', 'Today: extra practice')) + '</b><br>'
          + esc(!IS_RE ? L('Day ' + (Number(day) - 1) + waGwa(Number(day) - 1) + ' 동일한 주제입니다. 이 주제들은 하루에 모두 담기에는 문제가 많아서 다음 날들로 나누어 제공됩니다. 이론을 한 번 더 가볍게 살펴보고, 아직 보지 않은 문제를 풉니다.',
                  'Same topics as Day ' + (Number(day) - 1) + '. These topics have more questions than one day can hold, so they are split over the next days. Glance over the notes once more, then solve the questions you have not seen yet.')
          : L('Day ' + (Number(day) - 1) + waGwa(Number(day) - 1) + ' 같은 주제입니다. 시험에 자주 나오는 중요한 주제라 문제를 더 풀어 보도록 하루를 더 넣었습니다. 이론을 한 번 더 가볍게 복습하고, 아직 풀지 않은 새 문제를 풉니다.',
                  'Same topic as Day ' + (Number(day) - 1) + '. It is an important topic that shows up often on the exam, so it gets one more day of practice. Review the notes once more, then solve new questions you have not seen yet.'))
          + '</div>' : '')
      + '<div class="bc-step">📖 ' + esc(L((d.reread ? '이론 복습' : '이론 읽기') + ' · 약 ' + tm.notes + '분', (d.reread ? 'Review the notes' : 'Read the notes') + ' · about ' + tm.notes + ' min')) + '</div>'
      + (d.sheets || []).map(function(code, i){ return '<div class="bc-card bc-sheet" id="bc-sheet-' + i + '"><div class="wr-title">' + esc(titleOf(code)) + '</div><div class="wr-loading">' + esc(L('불러오는 중…', 'Loading…')) + '</div></div>'; }).join('')
      + '<div id="bc-videos"></div>'
      + '<div class="bc-step">✍️ ' + esc(L('같은 주제의 문제 ' + ids.length + '개 · 약 ' + tm.questions + '분', ids.length + ' questions on the same topic · about ' + tm.questions + ' min')) + '</div>'
      + (p.ids.length ? '<div class="bc-note">' + esc(L('이미 ' + p.ids.length + '문제를 풀었습니다. 남은 ' + left.length + '문제부터 이어서 풉니다.', p.ids.length + ' done already. You continue with the other ' + left.length + '.')) + '</div>' : '')
      + trialNote
      + '<div class="bc-dock"><div class="in"><button class="bc-o" onclick="PXBootcamp.exit()">' + esc(L('저장하고 나가기', 'Save and exit')) + '</button>'
      + '<button class="bc-b" onclick="PXBootcamp.go(\'' + esc(course) + '\',' + day + ')">' + esc(p.ids.length ? L('이어서 문제 풀기 →', 'Continue questions →') : L('다 읽었습니다 → 문제 풀기', 'Done reading → Start questions')) + '</button></div></div>';
    el.innerHTML = html;
    PXBootcamp._ids = ids;
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch(e){}
    relatedShorts(d.sheets || []);
    fillNotes(course, day, d.sheets || []);
  }
  function relatedShorts(sheets){
    // related Shorts for today's topics (boss 2026-12-03: «쇼츠도 관련이 있으면 관련 영상으로 넣어야»)
    rpc('bootcamp_videos', { p_track: TRACK, p_sheets: sheets }).then(function(vs){
      var box = document.getElementById('bc-videos'); if (!box || !vs || !vs.length) return;
      var cards = vs.map(function(v){
        var id = en() ? (v.youtube_id_en || v.youtube_id_ko) : (v.youtube_id_ko || v.youtube_id_en);
        var title = en() ? (v.title_en || v.title_ko) : (v.title_ko || v.title_en);
        if (!id) return '';
        return '<div class="bc-vid"><iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?rel=0" title="' + esc(title || '') + '" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe><div class="bc-note">' + esc(title || '') + '</div></div>';
      }).join('');
      if (cards) box.innerHTML = '<div class="bc-step">▶ ' + esc(L('관련 영상', 'Related video')) + '</div><div class="bc-vids">' + cards + '</div>';
    }, function(){});
  }

  // trial users who already used today's 10 questions: a bootcamp message instead of the generic quota modal
  function trialDoneModal(){
    try {
      document.getElementById('modal-content').innerHTML = '<div style="text-align:center;padding:1rem 0;">'
        + '<div style="font-size:34px;margin-bottom:.6rem;">🌙</div>'
        + '<div style="font-size:17px;font-weight:700;margin-bottom:.5rem;">' + esc(L('오늘 체험 문제 10개를 다 풀었습니다', 'You used today\'s 10 trial questions')) + '</div>'
        + '<div style="font-size:14px;color:var(--text-mid);line-height:1.7;margin-bottom:1.2rem;">' + esc(L('부트캠프는 내일 이 자리에서 이어서 풀 수 있습니다. Pro로 업그레이드하면 하루 문제 수 제한 없이 오늘 바로 이어 갈 수 있습니다.',
            'You can continue the course from here tomorrow. Upgrade to Pro to keep going today with no daily limit.')) + '</div>'
        + '<button class="btn-navy" style="width:100%;margin-bottom:8px;" onclick="showPricingModal()">' + esc(L('Pro로 업그레이드하기', 'Upgrade to Pro')) + '</button>'
        + '<button class="btn-ghost" style="width:100%;" onclick="closeModal()">' + esc(L('내일 이어서 하기', 'Continue tomorrow')) + '</button></div>';
      document.getElementById('modal-bg').classList.add('open');
    } catch(e){ try { (_sdqm || showDailyQuotaModal)(); } catch(e2){} }
  }

  // all of a day's questions are answered but the day is not marked done (e.g. the network dropped at the results screen)
  function finishDay(course, day, p){
    return rpc('bootcamp_mark', { p_course: course, p_day: day, p_what: 'done', p_answered: p.ids.length, p_correct: p.correct || 0 }).then(function(ov){
      OV = eaOnly(ov); OV_AT = Date.now(); clearPart(course, day);
      toast(L('Day ' + day + ' 완료', 'Day ' + day + ' complete'));
      PXBootcamp.back();
    }, function(){ toast(L('⚠️ 저장하지 못했습니다. 다시 시도해 주세요.', '⚠️ Could not save. Please try again.')); });
  }
  async function go(course, day, idsArg){
    var ids = (idsArg || PXBootcamp._ids || []).slice();
    if (!ids.length) return;
    if (trialUser() && trialLeft(course, day) <= 0){ trialDoneModal(); return; }
    try { if (!(freeDay(course, day) ? checkTrialAccess() : canStartQuiz())) return; } catch(e){}
    var p = part(course, day);
    var have = {}; (S.questions || []).forEach(function(q){ have[q.id] = true; });
    // boss 2026-12-19 «이어서 하기 … 리셋»: the whole day stays in the list (1 … N) · answered ones show as done · start at the first one not answered
    var all = ids.filter(function(id){ return have[id]; });
    var left = all.filter(function(id){ return p.ids.indexOf(id) < 0; });
    if (!all.length){ toast(L('⚠️ 이 코스의 문제가 아직 이 버전에서는 열리지 않았습니다.', '⚠️ This course\'s questions are not open in this edition yet.')); return; }
    if (!left.length) return finishDay(course, day, p);   // every question answered already (the «done» mark did not reach the server)
    var capped = trialUser() && left.length > trialLeft(course, day);   // trial: today's questions left, the rest tomorrow (the quota modal below says so)
    try { await rpc('bootcamp_mark', { p_course: course, p_day: day, p_what: 'read' }); } catch(e){}
    var startIt = async function(){
      clearInterval(S.timerInt);
      S.quizQueue = all;
      var ok = await prefetchPayloads(left);
      if (!ok){ toast(L('⚠️ 문제를 불러오지 못했습니다. 다시 시도해 주세요.', '⚠️ Could not load the questions. Please try again.')); return; }
      S.submitted = false; S.selected = null;
      S.reviewMode = false; S.adminQcMode = false; S.retryFlaggedMode = false; S.mode = 'normal';
      // answered earlier: [choice, right] when known · an older browser list has no choices, its count of right answers can still tell (0 = all wrong, all = all right)
      S.sessionAnswers = all.map(function(id){
        if (p.ids.indexOf(id) < 0) return null;
        var r = p.res[id];
        if (r) return { selected: Number(r[0]), submitted: true, isCorrect: Number(r[1]) === 1, bcPrev: true };
        var allOk = p.correct > 0 && p.correct >= p.ids.length;
        return { selected: -1, submitted: true, isCorrect: allOk, bcPrev: true, bcUnk: !(allOk || !p.correct) };
      });
      S.quizIdx = all.indexOf(left[0]);
      S.results = { correct: 0, wrong: 0, total: S.quizQueue.length };
      try { localStorage.setItem(LIVE_KEY, JSON.stringify({ course: course, day: day, key: all.join(','), total: all.length, whole: true, capped: capped })); } catch(e){}
      save(); showScreen('quiz'); loadQuestion();
      var doneN = all.length - left.length;
      toast(capped ? L('체험: 오늘 ' + trialLeft() + '문제 · 나머지는 내일', 'Trial: ' + trialLeft() + ' today · the rest tomorrow')
          : doneN ? L('Day ' + day + ' · ' + all.length + '문제 중 ' + doneN + '문제 풀었음 · ' + (S.quizIdx + 1) + '번부터 이어서 풉니다', 'Day ' + day + ' · ' + doneN + ' of ' + all.length + ' done · continue from question ' + (S.quizIdx + 1))
          : L('Day ' + day + ' · ' + all.length + '문제', 'Day ' + day + ' · ' + all.length + ' questions'));
    };
    if (typeof confirmDiscardStudyThen === 'function'){
      var wasBootcamp = bootcampQuizLive();
      if (wasBootcamp){ try { mergeLive(JSON.parse(localStorage.getItem(LIVE_KEY) || 'null')); } catch(e){} startIt(); return; }   // bootcamp → bootcamp: the old day is saved, no question needed
      confirmDiscardStudyThen(startIt);
      try { if (window._pendingReviewGo === startIt || (typeof _pendingReviewGo !== 'undefined' && _pendingReviewGo === startIt)) relabelDiscard('toBootcamp'); } catch(e){}
    } else startIt();
  }

  // boss 2026-12-03 «연습문제 ↔ 부트캠프 잘 구분하고 정리가 되나요?»:
  //   every answered bootcamp question is kept right away (not only at the results screen), so switching to Practice never loses bootcamp work
  function mergeLive(live){
    var p = part(live.course, live.day);
    (S.sessionAnswers || []).forEach(function(a, i){
      var id = (S.quizQueue || [])[i];
      if (a && a.submitted && a.selected >= 0 && id != null && p.ids.indexOf(id) < 0){ p.ids.push(id); p.res[id] = [a.selected, a.isCorrect ? 1 : 0]; if (a.isCorrect) p.correct = (p.correct || 0) + 1; }
    });
    savePart(live.course, live.day, p);
    return p;
  }
  if (typeof window.save === 'function' && !window.save._bc){
    var _save = window.save;
    window.save = function(){
      var r = _save.apply(this, arguments);
      try {
        var live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
        if (live){
          if ((S.quizQueue || []).join(',') === live.key && !S.reviewMode) mergeLive(live);
          else if ((S.quizQueue || []).length){
            // another session (Practice, review …) took over: the bootcamp day is already saved, say where to continue
            localStorage.removeItem(LIVE_KEY);
            toast(L('부트캠프 Day ' + live.day + ' 진도는 저장되었습니다. 부트캠프에서 이어서 풀 수 있습니다.', 'Your Crash Course Day ' + live.day + ' progress is saved. Continue it any time from the Crash Course.'));
          }
        }
      } catch(e){}
      return r;
    };
    window.save._bc = true;
  }
  // the app's «session in progress» box talks about «review»; when the bootcamp starts over another session (or another session over the bootcamp) say what really happens
  function relabelDiscard(kind, live){
    var box = document.getElementById('modal-content'); if (!box) return;
    var t = box.querySelectorAll('div'), btn = box.querySelector('button.btn-navy');
    var pos = (S.quizIdx + 1) + '/' + (S.quizQueue || []).length;
    var title = box.querySelector('div[style*="font-size:18px"]'), body = box.querySelector('div[style*="line-height:1.7"]'), note = box.querySelector('div[style*="font-size:12px"]');
    if (kind === 'toBootcamp'){
      if (title) title.textContent = L('진행 중인 연습문제 세션', 'Practice session in progress');
      if (body) body.innerHTML = L('진행 중인 연습문제 세션(<strong>' + pos + '</strong>)이 있습니다.<br>부트캠프를 시작하면 이 연습문제 세션은 끝납니다.', 'You have a practice session in progress (<strong>' + pos + '</strong>).<br>Starting the Crash Course ends that practice session.');
      if (note) note.textContent = L('💡 이미 제출하신 답변은 모두 저장되어 있습니다.', '💡 Answers you already submitted are saved.');
      if (btn) btn.textContent = L('연습문제 세션을 종료하고 부트캠프 시작하기', 'End practice and start the Crash Course');
    }
  }

  // ── hooks into the app: showScreen and showResults ──
  var _show = window.showScreen;
  window.showScreen = function(name){
    if (name === 'bootcamp' || name === 'lectures') ensureDom();
    if (name === 'lectures' && !document.getElementById('screen-lectures')) name = arguments[0] = 'dashboard';
    if (name !== 'bootcamp' || (PLAYER && PLAYER.stage)) closePlayer();
    if (name !== 'lectures') LXV = null;
    // the app marks the active menu item by POSITION; take our item out while it does that, then put it back in place
    var own = ['nav-lectures', 'nav-bootcamp'].map(function(id){ return document.getElementById(id); }).filter(function(b){ return b && b.parentNode; })
      .map(function(b){ var o = { b: b, p: b.parentNode, n: b.nextSibling }; o.p.removeChild(b); return o; }).reverse();   // put back in the opposite order
    var r;
    try { r = _show.apply(this, arguments); }
    finally { own.forEach(function(o){ o.p.insertBefore(o.b, o.n && o.n.parentNode === o.p ? o.n : null); }); }
    var nb = document.getElementById('nav-bootcamp');
    if (nb) nb.classList.toggle('active', name === 'bootcamp');
    var mbb = document.getElementById('mob-bootcamp'); if (mbb) mbb.classList.toggle('active', name === 'bootcamp');
    ['nav-lectures', 'mob-lectures'].forEach(function(id){ var b = document.getElementById(id); if (b) b.classList.toggle('active', name === 'lectures'); });
    if (name === 'lectures') renderLectures();
    if (name === 'bootcamp') render();
    if (name === 'dashboard') refreshDash();
    return r;
  };
  var _results = window.showResults;
  window.showResults = function(){
    var live = null, match = false;
    try { live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch(e){}
    try { match = !!(live && !S.reviewMode && (S.quizQueue || []).join(',') === live.key); } catch(e){}
    var p = match ? mergeLive(live) : null;
    // the questions answered in an earlier sitting are in that sitting's record already: keep them out of this one
    if (match) (S.sessionAnswers || []).forEach(function(a, i){ if (a && a.bcPrev) S.sessionAnswers[i] = null; });
    var r = _results.apply(this, arguments);
    // the boxes put above the buttons by an earlier bootcamp day must not stay on the next result screen
    try { var old = []; [].forEach.call(document.getElementById('result-btns-area').parentNode.children, function(x){ if (/\bbc-(warn|note)\b/.test(x.className)) old.push(x); }); old.forEach(function(x){ x.remove(); }); } catch(e){}
    if (!match) return r;
    try { localStorage.removeItem(LIVE_KEY); } catch(e){}
    var total = live.total || p.ids.length;
    var dayIds = live.whole ? String(live.key || '').split(',') : null;
    var doneN = dayIds ? p.ids.filter(function(id){ return dayIds.indexOf(id) >= 0; }).length : p.ids.length;
    var btns = document.getElementById('result-btns-area');
    var setBtns = function(html){ if (btns) btns.innerHTML = html; };
    if (doneN < total){
      savePart(live.course, live.day, p);
      if (trialUser() && trialLeft(live.course, live.day) <= 0){
        setBtns('<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.exit()">' + esc(L('내일 이어서 하기', 'Continue tomorrow')) + '</button>'
          + '<button class="btn-primary" style="flex:1;" onclick="showPricingModal()">' + esc(L('Pro로 오늘 바로 이어서 학습하기', 'Go Pro and continue today')) + '</button>');
        if (btns) btns.insertAdjacentHTML('beforebegin', '<div class="bc-warn" style="margin:10px 0;">🎁 ' + esc(L('오늘 체험 문제 10개를 다 풀었습니다. Day ' + live.day + '의 나머지 ' + (total - doneN) + '문제는 내일 이 자리에서 이어서 풀 수 있습니다.',
          'You used today\'s 10 trial questions. The other ' + (total - doneN) + ' questions of Day ' + live.day + ' continue here tomorrow.')) + '</div>');
        return r;
      }
      setBtns('<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.exit()">' + esc(L('저장하고 나가기', 'Save and exit')) + '</button>'
        + '<button class="btn-primary" style="flex:1;" onclick="PXBootcamp.resume(\'' + esc(live.course) + '\',' + live.day + ')">' + esc(L('이어서 하기 · ' + doneN + '/' + total + '문제', 'Continue · ' + doneN + '/' + total)) + ' →</button>');
      return r;
    }
    rpc('bootcamp_mark', { p_course: live.course, p_day: live.day, p_what: 'done', p_answered: p.ids.length, p_correct: p.correct }).then(function(ov){
      OV = eaOnly(ov); OV_AT = Date.now(); clearPart(live.course, live.day);
      var c = courseOf(live.course), last = c && live.day >= c.days;
      var tomorrow = dayTopics(live.course, live.day + 1);
      setBtns(last
          ? '<button class="btn-primary" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('시험 범위 한 바퀴 완성! 다음 단계 보기', 'One full lap done! See next steps')) + '</button>'
          : '<button class="btn-navy" style="flex:1;" onclick="PXBootcamp.exit()">' + esc(L('저장하고 나가기', 'Save and exit')) + '</button>'
            + '<button class="btn-primary" style="flex:1;" onclick="PXBootcamp.open(\'' + esc(live.course) + '\',' + (live.day + 1) + ')">' + esc(L('Day ' + (live.day + 1) + ' 시작 →', 'Start Day ' + (live.day + 1) + ' →')) + '</button>');
      if (tomorrow && !last && btns) btns.insertAdjacentHTML('beforebegin', '<div class="bc-note" style="text-align:center;margin:8px 0;">' + esc(L('Day ' + live.day + ' 완료 · 내일 미리보기 Day ' + (live.day + 1) + ': ' + tomorrow, 'Day ' + live.day + ' complete · Tomorrow, Day ' + (live.day + 1) + ': ' + tomorrow)) + '</div>');
      // boss 2026-12-25: after the last day without a limit, say what changes from the next day
      if (btns && trialUser() && live.day === FREE_LAST[live.course]) btns.insertAdjacentHTML('beforebegin', '<div class="bc-warn" style="margin:10px 0;">🎁 ' + esc(L('첫 ' + live.day + '일을 마쳤습니다. Day ' + (live.day + 1) + '부터 무료 체험은 하루 10문제까지입니다. Pro로 업그레이드하면 지금 속도 그대로 이어 갈 수 있습니다.',
        'You finished the first ' + live.day + ' days. From Day ' + (live.day + 1) + ', the free trial allows 10 questions a day. Upgrade to Pro to keep your pace.')) + ' <a href="#" style="color:var(--bc-main);font-weight:700;" onclick="showPricingModal();return false;">' + esc(L('Pro로 업그레이드하기', 'Upgrade to Pro')) + '</a></div>');
      toast(L('Day ' + live.day + ' 완료', 'Day ' + live.day + ' complete'));
    }, function(){
      savePart(live.course, live.day, p);
      setBtns('<button class="bc-o" style="flex:1;" onclick="PXBootcamp.back()">' + esc(L('90일 학습 진도', '90-day plan')) + '</button>');
    });
    return r;
  };

  // During a bootcamp question session the «War Room · 주제» badge must not leave the course (boss 2026-12-03:
  // «부트 문제 풀이시 워룸이 나오고 그것을 누르면 워룸으로 나가버립니다»). Same overlay as inside the day screen.
  function bootcampQuizLive(){
    try {
      var live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
      return !!(live && (S.quizQueue || []).join(',') === live.key);
    } catch(e){ return false; }
  }
  // boss 2026-12-03: during a bootcamp session the floating «학습 재개» button is bootcamp orange, not the practice green
  if (typeof window.updateResumeBadge === 'function' && !window.updateResumeBadge._bc){
    var _urb = window.updateResumeBadge;
    window.updateResumeBadge = function(){
      var r = _urb.apply(this, arguments);
      try {
        var b = document.getElementById('resume-badge');
        if (b && bootcampQuizLive() && !(window._wrFromQuiz && document.getElementById('screen-warroom') && document.getElementById('screen-warroom').classList.contains('active'))){
          b.style.background = 'linear-gradient(135deg,#C2561A,#EE8A2C)';
          b.style.boxShadow = '0 4px 14px rgba(194,86,26,.45)';
          // boss 2026-12-03: say «부트캠프 계속», not «학습 재개»
          var lab = document.getElementById('resume-badge-label');
          if (lab) lab.innerHTML = '▶ ' + esc(L('부트캠프 계속', 'Continue Crash Course')) + ' <span style="opacity:.85;font-weight:500;">(' + ((S.quizIdx || 0) + 1) + '/' + (S.quizQueue || []).length + ')</span>';
        }
      } catch(e){}
      return r;
    };
    window.updateResumeBadge._bc = true;
  }
  // boss 2026-12-19: in a bootcamp day «다음» and «건너뛰기» go to the next question not answered yet (answered ones stay one tap away in the number row)
  function nextOpen(i){ var sa = S.sessionAnswers || [], n = (S.quizQueue || []).length; while (i < n && sa[i] && sa[i].submitted) i++; return i; }
  if (typeof window.nextQuestion === 'function' && !window.nextQuestion._bc){
    var _nq = window.nextQuestion;
    window.nextQuestion = function(){
      if (bootcampQuizLive() && !S.reviewMode) return gotoQuestion(nextOpen(S.quizIdx + 1));
      return _nq.apply(this, arguments);
    };
    window.nextQuestion._bc = true;
  }
  if (typeof window.skipQuestion === 'function' && !window.skipQuestion._bc){
    var _skq = window.skipQuestion;
    window.skipQuestion = function(){
      if (!(bootcampQuizLive() && !S.reviewMode)) return _skq.apply(this, arguments);
      clearInterval(S.timerInt);
      S.quizIdx = nextOpen(S.quizIdx + 1);
      save();
      if (S.quizIdx >= S.quizQueue.length) showResults(); else loadQuestion();
    };
    window.skipQuestion._bc = true;
  }
  // the «Next» button of the bar under the question is set by renderQuizNavButtons: same rule, and «Finish» when nothing ahead is open
  if (typeof window.renderQuizNavButtons === 'function' && !window.renderQuizNavButtons._bc){
    var _rqn = window.renderQuizNavButtons;
    window.renderQuizNavButtons = function(){
      var r = _rqn.apply(this, arguments);
      try {
        var nx = document.getElementById('btn-next'), sa = S.sessionAnswers && S.sessionAnswers[S.quizIdx];
        if (bootcampQuizLive() && !S.reviewMode && nx && sa && sa.submitted){
          if (nextOpen(S.quizIdx + 1) >= S.quizQueue.length){ nx.textContent = 'Finish ✓'; nx.onclick = finishSession; }
          else { nx.textContent = 'Next →'; nx.onclick = function(){ nextQuestion(); }; }
        }
      } catch(e){}
      return r;
    };
    window.renderQuizNavButtons._bc = true;
  }
  function nextLabel(){
    if (!bootcampQuizLive() || S.reviewMode || nextOpen(S.quizIdx + 1) < S.quizQueue.length) return;
    [].forEach.call(document.querySelectorAll('#explanation-card button[onclick="nextQuestion()"]'), function(b){ b.removeAttribute('data-i18n'); b.textContent = 'Finish ✓'; });
  }
  // an answer kept from an older browser list whose result is unknown: neutral pill, no right/wrong banner
  if (typeof window.renderQuestionPills === 'function' && !window.renderQuestionPills._bc){
    var _rqp = window.renderQuestionPills;
    window.renderQuestionPills = function(){
      var r = _rqp.apply(this, arguments);
      try {
        if (bootcampQuizLive()){
          var bs = document.querySelectorAll('#q-pills .q-pill');
          (S.sessionAnswers || []).forEach(function(a, i){ if (a && a.bcUnk && bs[i] && i !== S.quizIdx){ bs[i].classList.remove('wrong'); bs[i].classList.add('bc-unk'); } });
        }
      } catch(e){}
      return r;
    };
    window.renderQuestionPills._bc = true;
  }
  function unkBanner(){
    if (!bootcampQuizLive()) return;
    var sa = S.sessionAnswers && S.sessionAnswers[S.quizIdx]; if (!sa || !sa.bcUnk) return;
    var b = document.querySelector('#explanation-card .result-banner');
    if (b){ b.className = 'result-banner'; b.textContent = L('이전에 푼 문제', 'Answered earlier'); }
  }
  // trial users who reach today's 10 inside a bootcamp day: the bootcamp message («내일 이 자리에서 이어서»), progress saved first
  var _sdqm = window.showDailyQuotaModal;
  if (typeof _sdqm === 'function' && !_sdqm._bc){
    window.showDailyQuotaModal = function(){
      if (bootcampQuizLive() && trialUser() && !PXBootcamp.freeNow()){   // a day without a limit: the box is about Practice, not about the course
        try { mergeLive(JSON.parse(localStorage.getItem(LIVE_KEY) || 'null')); } catch(e){}
        return trialDoneModal();
      }
      return _sdqm.apply(this, arguments);
    };
    window.showDailyQuotaModal._bc = true;
  }
  function notesBadge(){
    if (!bootcampQuizLive()) return;
    var b = document.getElementById('exp-topic-badge'); if (!b || !b.dataset.oc) return;
    var code = b.dataset.oc;
    b.innerHTML = '📖 <span class="bc-nt-txt"><b>' + esc(L('오늘의 학습 노트', 'Today\'s study notes')) + '</b></span>';
    b.classList.add('bc-nt-badge');
    b.title = L('오늘 공부한 학습 노트 전체를 봅니다', 'Open all of today\'s study notes');
    b.onclick = function(){
      var sa = S.sessionAnswers && S.sessionAnswers[S.quizIdx]; if (sa) sa.wrSeen = true;
      b.classList.remove('wr-glow');
      var live = null; try { live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch(e){}
      if (!live) return;
      CURDAY = live.day;
      var go = function(){ openDayNotes(live.course, live.day, code); };
      if (!OV) loadOV(true).then(function(){ return loadTitles(); }).then(go, go); else loadTitles().then(go, go);
    };
    videoBadge(b);
  }
  function videoBadge(b){
    var live = null, old = document.getElementById('bc-vid-badge'); if (old) old.remove();
    try { live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch(e){}
    if (!live) return;
    var k = dk(live.course, live.day);
    if (LEC[k] === undefined){ LEC[k] = null; loadLecture(live.course, live.day).then(function(l){ if (l && document.contains(b) && bootcampQuizLive()) videoBadge(b); }); return; }
    if (!LEC[k] || !b.parentNode) return;
    var x = document.createElement('button'); x.type = 'button'; x.id = 'bc-vid-badge'; x.textContent = '▶ ' + L('비디오 다시 보기', 'Watch the video again');
    x.onclick = function(){ openVideo(live.course, live.day); };
    b.parentNode.insertBefore(x, b.nextSibling);
  }
  // boss 2026-12-04: a bootcamp question session is titled «부트캠프 · Day N» / «Crash Course · Day N», not «NORMAL SESSION · 2026 EA EXAM»
  function sessionLabel(){
    if (!bootcampQuizLive()) return;
    var el = document.getElementById('q-session-label'); if (!el) return;
    var live = null; try { live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch(e){}
    el.textContent = L('부트캠프', 'Crash Course') + (live && live.day ? ' · Day ' + live.day : '');
  }
  if (typeof window.loadQuestion === 'function' && !window.loadQuestion._bc){
    var _lq = window.loadQuestion;
    window.loadQuestion = function(){
      var r = _lq.apply(this, arguments);
      try { sessionLabel(); } catch(e){}
      try { if (r && r.then) r.then(function(){ try { sessionLabel(); } catch(e){} }); } catch(e){}
      return r;
    };
    window.loadQuestion._bc = true;
  }
  if (typeof window.showExplanation === 'function' && !window.showExplanation._bc){
    var _se = window.showExplanation;
    window.showExplanation = function(){
      var b = document.getElementById('exp-topic-badge'); if (b) b.classList.remove('bc-nt-badge');
      var vb = document.getElementById('bc-vid-badge'); if (vb) vb.remove();
      var r = _se.apply(this, arguments);
      try { notesBadge(); unkBanner(); nextLabel(); } catch(e){}
      try { if (r && r.then) r.then(function(){ try { notesBadge(); unkBanner(); nextLabel(); } catch(e){} }); } catch(e){}
      return r;
    };
    window.showExplanation._bc = true;
  }
  var _openWr = window.openWarRoomTopic;
  if (typeof _openWr === 'function'){
    window.openWarRoomTopic = function(code, q){
      if (bootcampQuizLive()){
        try {
          var live = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null');
          if (live) CURDAY = live.day;
          var go = function(){ openTopic(code, live && live.course); };
          if (!OV) loadOV(true).then(function(){ return loadTitles(); }).then(go, go); else loadTitles().then(go, go);
        } catch(e){ openTopic(code); }
        return;
      }
      return _openWr.apply(this, arguments);
    };
  }

  window.PXBootcamp = {
    // true while a bootcamp day without a question limit is being answered: the app then neither stops at 10 nor counts (server: check_answer)
    freeNow: function(){ try { var l = JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); return !!l && !S.reviewMode && freeDay(l.course, l.day) && bootcampQuizLive(); } catch(e){ return false; } },
    _ids: [],
    start: async function(x){
      var order = (typeof x === 'number') ? ORDERS[x].o : x;
      try { OV = eaOnly(await rpc('bootcamp_start', { p_track: TRACK, p_order: order })); OV_AT = Date.now(); } catch(e){ toast(L('⚠️ 시작하지 못했습니다.', '⚠️ Could not start.')); return; }
      VIEW = null; VIEW_COURSE = null; render();
    },
    startDefault: function(){ var cs = (OV && OV.courses) || []; if (SINGLE && cs.length) PXBootcamp.start([cs[0].code]); else showScreen('bootcamp'); },
    tab: function(code){ VIEW_COURSE = code; if (eaAdm()) try { localStorage.setItem(ADM_TAB, code); } catch(e){} VIEW = null; render(); },
    sel: function(d){
      var cur = curCourse(), c = courseOf(cur); if (!c) return;
      d = Math.max(1, Math.min(c.days || 90, d)); SEL = { course: cur, day: d };
      // boss 2026-12-06 «화살표로 이동하면 터치가 먹통» (iPhone): never delete the arrow button that was just tapped —
      // iOS Safari can stop taking touches in a scrolling area when the tapped element is removed. Keep the card and its
      // two arrows, update only the middle content, the arrows' targets and the card state.
      var box = document.getElementById('bc-selcard');
      if (box){
        var tmp = document.createElement('div'); tmp.innerHTML = selCardHtml(cur, d);
        var nu = tmp.querySelector('.bc-sel'), old = box.querySelector('.bc-sel');
        var oNav = old ? old.querySelectorAll('.bc-sel-nav') : [], nNav = nu ? nu.querySelectorAll('.bc-sel-nav') : [];
        var oMain = old && old.querySelector('.bc-sel-main'), nMain = nu && nu.querySelector('.bc-sel-main');
        if (old && nu && oNav.length === 2 && nNav.length === 2 && oMain && nMain){
          old.className = nu.className; oMain.innerHTML = nMain.innerHTML;
          [0, 1].forEach(function(i){ oNav[i].disabled = nNav[i].disabled; oNav[i].setAttribute('onclick', nNav[i].getAttribute('onclick')); });
        } else box.innerHTML = tmp.innerHTML;
      }
      [].forEach.call(document.querySelectorAll('.bc-tp'), function(g){ g.classList.toggle('sel', Number(g.getAttribute('data-d')) === d); });
    },
    open: function(course, day){ VIEW = { course: course, day: day }; if (document.getElementById('screen-bootcamp') && !document.getElementById('screen-bootcamp').classList.contains('active')) showScreen('bootcamp'); else render(); },
    // resume a stopped day straight into its remaining questions (the theory was read already)
    resume: async function(course, day){
      try { var d = await rpc('bootcamp_day', { p_course: course, p_day: day }); if (d && !d.locked){ SRVPART[course + '_' + day] = d.part || null; DAYSEC[dk(course, day)] = d.sections || null; return go(course, day, d.question_ids || []); } } catch(e){}
      PXBootcamp.open(course, day);
    },
    exit: function(){ VIEW = null; showScreen('dashboard'); toast(L('저장되었습니다. 다음에 이어서 학습해 보세요.', 'Saved. Continue next time.')); },
    back: function(){ VIEW = null; if (!document.getElementById('screen-bootcamp').classList.contains('active')) showScreen('bootcamp'); else render(); },
    lecturePass: lxPass,
    lectureTab: function(c){ LXT = c; try { localStorage.setItem('px_lx_tab', c); } catch(e){} LXV = null; renderLectures(); },
    lectureUnit: function(b, k){ var on = b.getAttribute('aria-expanded') !== 'true'; LXO[k] = on; b.setAttribute('aria-expanded', on); b.parentNode.classList.toggle('on', on); },
    lectures: function(){ LXV = null; showScreen('lectures'); },
    lecture: function(course, day, from){ LXV = { course: course, day: day, play: true }; if (LX && document.getElementById('screen-lectures').classList.contains('active')){ var x = lxAt(course, day); if (x && !lxCan(x)){ LXV = null; return showPricingModal(); } if (x){ LXV.play = false; closePlayer(); return lxWatch(x, true, from); } } showScreen('lectures'); },
    lectureDay: function(course, day){ STEP[dk(course, day)] = part(course, day).ids.length ? 3 : 2; PXBootcamp.open(course, day); },   // from the lecture straight to the notes of its day
    step: function(i){ if (PXBootcamp._step) PXBootcamp._step(i); },
    _sections: applySections,   // used by the check that every part of a split sheet stands on exactly one day
    go: function(course, day){ stopPlayer(); return go(course, day); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ensureDom); else ensureDom();

  // Direct link for the landing / intro pages (창6): /re/app?bootcamp=1 opens the bootcamp once the app is ready.
  // A page can also set localStorage px_open_bootcamp = {"t": Date.now()} before sending a new user to sign-up;
  // the flag lives 24 hours, so the bootcamp opens on the first app load after sign-up.
  try { if (new URLSearchParams(location.search).get('bootcamp') === '1') localStorage.setItem('px_open_bootcamp', JSON.stringify({ t: Date.now() })); } catch(e){}
  // /app?lectures=1, or the same flag with to: 'lectures' (set by the buttons on /ea/lectures/), opens the video lectures instead
  try { if (new URLSearchParams(location.search).get('lectures') === '1') localStorage.setItem('px_open_bootcamp', JSON.stringify({ t: Date.now(), to: 'lectures', ex: IS_RE ? 're' : 'ea' })); } catch(e){}
  var WAIT_OLD = false;   // the box of the last visit is shown as soon as the user is known
  (function waitOpen(k){
    var f = null; try { f = JSON.parse(localStorage.getItem('px_open_bootcamp') || 'null'); } catch(e){}
    var lec = !!(f && f.to === 'lectures'); if (lec && (f.ex === 're') !== IS_RE) f = null;      // ex = the app the note is for (no ex = EA)
    var ready = appReady();
    if (ready || (uid() && !WAIT_OLD)){ WAIT_OLD = WAIT_OLD || !!uid(); refreshDash(); }
    if (f && f.t && Date.now() - f.t <= 86400000){
      if (ready){ try { localStorage.removeItem('px_open_bootcamp'); } catch(e){} if (lec) LXV = null; showScreen(lec ? 'lectures' : 'bootcamp'); return; }
    } else if (f){ try { localStorage.removeItem('px_open_bootcamp'); } catch(e){} }
    if (!ready && k < 400) setTimeout(function(){ waitOpen(k + 1); }, 150);   // about 60 s; the dashboard card appears once the app is ready
  })(0);
})();
