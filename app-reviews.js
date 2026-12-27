/* EA app — customer review form + 30-Day Pro Pass (wired 2026-11-13 to supabase/sql/reviews_pro_pass_2026-11-13.sql).
   Boss decisions 2026-11-12/13: EA only · 100+ EA questions answered, reset history included (250 → 150 → 100 on 2026-11-14) · not refunded (Blackout) · one review per account ·
   pass when the reviewer agrees to publish and Q2/Q3 reach the minimum (KO screen 40, EN screen 80 letters/digits),
   whatever the review says · pass valid 12 months, own use or gift to a never-paid account.
   🔴 Test hosts only until the boss's end-to-end test and the legal check. */
(function(){
  'use strict';
  var host = location.hostname;
  var IS_TEST = /^test\.pracexam\.com$/i.test(host) || /\.pages\.dev$/i.test(host) || host === 'localhost' || host === '127.0.0.1';
  // 2026-11-14: live on pracexam.com (review launch). IS_TEST only keeps the admin shortcut and the design preview on test hosts.

  var MIN_SOLVED = 100;   // boss 2026-11-14 (was 250, then 150)
  function realLen(t){
    var x = String(t || '').replace(/[^\p{L}\p{N}]/gu, '').replace(/[\u3131-\u318E]/g, '');
    return x.replace(/(.)\1{2,}/gu, '$1').length;
  }
  function minChars(){ return en() ? 80 : 40; }   // boss 2026-11-13: KO screen 40, EN screen 80
  var STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];

  function en(){ try { return LANG === 'en'; } catch(e){ return true; } }
  function L(ko, e){ return en() ? e : ko; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }

  function solvedCount(){
    try { return Object.keys(S.answered || {}).filter(function(k){ return (S.answered[k].times || 0) > 0; }).length; } catch(e){ return 0; }
  }
  function displayName(){
    var f = '', l = '';
    try { var m = (SB_USER && SB_USER.user_metadata) || {}; f = (S.firstName || m.first_name || '').trim(); l = (S.lastName || m.last_name || '').trim(); } catch(e){}
    if (!f) return '';
    // boss 2026-11-13: Korean names (4 of 190 profiles, all «이름 2 + 성 1») use the Korean masking style 김*수.
    if (/[\uac00-\ud7a3]/.test(f + l)) {
      if (!l) return f.length > 1 ? f.charAt(0) + '*' + (f.length > 2 ? f.charAt(f.length - 1) : '') : f + '*';
      return l + '*' + (f.length > 1 ? f.charAt(f.length - 1) : '');
    }
    return f.charAt(0).toUpperCase() + f.slice(1) + (l ? ' ' + l.charAt(0).toUpperCase() + '.' : '');
  }

  // ── styles ──
  var css = ''
    + '#screen-review .rvm{max-width:760px;margin:0 auto;background:var(--card-bg,#fff);border:1px solid var(--border-clr);border-radius:14px;padding:1.5rem;}'
    + '@media (max-width:640px){#screen-review .rvm{padding:1.1rem;}}'
    + '.rvm-saved{font-size:12.5px;color:var(--text-muted);margin-left:auto;align-self:center;}'
    + '.rvm h3{font-size:19px;font-weight:700;color:var(--text-main);margin:0 0 4px;}'
    + '.rvm .rvm-sub{font-size:14.5px;color:var(--text-muted);line-height:1.6;margin:0 0 14px;}'
    + '.rvm .rvm-sample{display:inline-block;font-size:11px;font-weight:800;letter-spacing:.12em;color:#fff;background:#dc2626;border-radius:4px;padding:2px 7px;margin-bottom:10px;}'
    + '.rvm-notice{margin-top:20px;padding-top:14px;border-top:1px solid var(--border-clr);}'
    + '.rvm-rules{font-size:13px;line-height:1.6;color:var(--text-muted);}'
    + '.rvm-rules b{display:block;margin-bottom:4px;}'
    + '.rvm-rules ul{margin:0;padding-left:1.2em;}'
    + '.rvm-f{margin-bottom:16px;}'
    + '.rvm-f label.q{display:block;font-size:15px;font-weight:700;color:var(--text-main);margin-bottom:6px;}'
    + '.rvm-f .opt{font-weight:500;color:var(--text-muted);font-size:13px;}'
    + '.rvm-f select,.rvm-f textarea,.rvm-f input[type=text],.rvp-redeem input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:10px 12px;border:1px solid var(--border-clr);border-radius:10px;background:#fff;color:var(--text-main);}'
    + '.rvm-f textarea{min-height:84px;resize:vertical;line-height:1.55;}'
    + '.rvm-count{font-size:12.5px;color:var(--text-muted);text-align:right;margin-top:3px;}'
    + '.rvm-count.ok{color:var(--success-color,#16a34a);}'
    + '.rvm-check{display:flex;gap:10px;align-items:flex-start;font-size:14.5px;line-height:1.55;color:var(--text-main);cursor:pointer;}'
    + '.rvm-check input{margin-top:4px;width:18px;height:18px;flex:0 0 auto;}'
    + '.rvm-hint{font-size:13px;color:var(--text-muted);margin:4px 0 0 28px;}'
    + '.rvm-err{color:var(--danger-color,#dc2626);font-size:14px;margin:8px 0 0;min-height:1em;}'
    + '.rvm-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;}'
    + '.rvm-actions .btn-navy,.rvm-actions .btn-ghost{padding:11px 20px;font-size:15.5px;}'
    + '#rvm-submit{background:#354649;color:#fff;border-color:#354649;font-weight:700;}#rvm-submit:hover{background:#2a383a;color:#fff;}'   // boss 2026-11-13: darker submit
    + '.rvm-bar{height:10px;border-radius:999px;background:var(--border-clr);overflow:hidden;margin:10px 0 6px;}'
    + '.rvm-bar span{display:block;height:100%;background:var(--teal,#354649);}'
    + '.rvm-code{font:700 22px/1.2 ui-monospace,Consolas,monospace;letter-spacing:.06em;color:var(--text-main);background:#fff;border:2px dashed var(--teal,#354649);border-radius:12px;padding:14px;text-align:center;margin:12px 0;}'
    + '.rv-ask{display:flex;flex-direction:column;gap:4px;}.rv-ask-t{font-size:14.5px;font-weight:800;color:var(--text-main);}.rv-ask-d{font-size:12px;color:rgb(85,113,110);}.rv-ask-b{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;}.rv-ask-b button{padding:9px 18px;font-size:15px;}#rv-ask-write{background:#354649;color:#fff;border-color:#354649;font-weight:700;}#rv-ask-write:hover{background:#2a383a;color:#fff;}'
    + '.rvp-box{background:var(--card-bg);border:1px solid var(--border-clr);border-radius:14px;padding:1.25rem;}'
    + '.rvp-row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--border-clr);}'
    + '.rvp-row:last-of-type{border-bottom:none;}'
    + '.rvp-code{font:700 16px ui-monospace,Consolas,monospace;letter-spacing:.05em;color:var(--text-main);}'
    + '.rvp-meta{font-size:13.5px;color:var(--text-muted);line-height:1.5;}'
    + '.rvp-btns{display:flex;gap:8px;flex-wrap:wrap;}'
    + '.rvp-btns button{padding:8px 14px;font-size:14px;}'
    + '.rvp-redeem{display:flex;gap:8px;margin-top:10px;max-width:420px;}'
    + '.rvp-redeem input{text-transform:uppercase;letter-spacing:.05em;}'
    + '.rvp-redeem button{white-space:nowrap;padding:10px 16px;font-size:15px;}'
    + '.rvm-parts{display:flex;flex-wrap:wrap;gap:8px 18px;}'
    + '.rvm-parts label{display:flex;align-items:center;gap:7px;font-size:15px;color:var(--text-main);cursor:pointer;}'
    + '.rvm-parts input{width:18px;height:18px;}'
    + '.rvm-req{font-size:13px;color:var(--danger-color,#dc2626);margin-left:4px;font-weight:600;}'
    + '.rvp-chip{display:inline-block;font-size:12px;font-weight:700;border-radius:999px;padding:2px 9px;margin-left:8px;vertical-align:middle;}'
    + '.rvp-chip.ok{background:#dcfce7;color:#166534;}.rvp-chip.done{background:var(--border-clr);color:var(--text-muted);}'
    + '.rvp-gift{width:100%;background:var(--page-bg,#f4f6f6);border-radius:10px;padding:10px 12px;font-size:14px;line-height:1.6;color:var(--text-main);margin-top:8px;}'
    + '.rvp-gift textarea{width:100%;box-sizing:border-box;font:inherit;font-size:14px;min-height:96px;padding:8px 10px;border:1px solid var(--border-clr);border-radius:8px;margin:6px 0;}'
    + '.rvp-sec{font-size:14px;font-weight:700;color:var(--text-muted);margin:18px 0 6px;padding-top:14px;border-top:1px solid var(--border-clr);}'
    + '.rvp-row{border-bottom:none !important;}.rvp-row + .rvp-row{border-top:1px solid var(--border-clr);}'   // boss 2026-11-14: no double line
    + '.rvp-sec.rvp-split{border-top:2px solid rgba(53,70,73,.35);margin-top:20px;padding-top:16px;}'   // darker divider between «My pass» and «from a friend»
    + '.rvp-sec{font-size:15.5px !important;font-weight:800 !important;color:var(--text-main) !important;}'   // boss 2026-11-14: section titles stronger than the pass code
    + '.rvp-code{font-weight:600 !important;font-size:15px !important;color:var(--text-mid) !important;}'
    + '.rvp-note{font-size:13.5px;color:var(--text-muted);line-height:1.6;margin-top:10px;}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // ── menu items: More menu AND drawer (a new menu item goes in both) ──
  var ICO = '<svg class="%C" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="8" y1="9" x2="16" y2="9"/><line x1="8" y1="13" x2="13" y2="13"/></svg>';
  function addMenus(){
    var more = document.getElementById('nav-upgrade-item') || document.getElementById('nav-settings'), drawer = document.getElementById('mob-settings');
    if (more && !document.getElementById('nav-review')){
      var b = document.createElement('button'); b.className = 'nav-btn'; b.id = 'nav-review'; b.type = 'button';
      b.innerHTML = ICO.replace('%C', 'nav-ico') + '<span class="rv-menu-label"></span>';
      b.onclick = function(){ try{ closeNavMore(); }catch(e){} openReview(); };
      more.parentNode.insertBefore(b, more);
    }
    if (drawer && !document.getElementById('mob-review-write')){
      var d = document.createElement('button'); d.className = 'mobile-nav-item'; d.id = 'mob-review-write'; d.type = 'button';
      d.innerHTML = ICO.replace('%C', 'mob-ico') + '<span class="rv-menu-label"></span>';
      d.onclick = function(){ try{ closeDrawer(); }catch(e){} openReview(); };
      drawer.parentNode.insertBefore(d, drawer);
    }
    document.querySelectorAll('.rv-menu-label').forEach(function(s){ s.textContent = L('후기 남기기', 'Share Your Review'); });
  }

  // ── review screen (boss 2026-11-13: the popup closed on a stray click and lost the text → a normal app screen) ──
  var screenEl;
  function screen(){
    if (screenEl) return screenEl;
    screenEl = document.createElement('div'); screenEl.className = 'screen'; screenEl.id = 'screen-review';
    screenEl.innerHTML = '<div class="rvm"><div id="rvm-body"></div></div>';
    var settings = document.getElementById('screen-settings');
    if (settings && settings.parentNode) settings.parentNode.insertBefore(screenEl, settings.nextSibling);
    else document.body.appendChild(screenEl);
    return screenEl;
  }
  function closeReview(){ try { showScreen('dashboard'); } catch(e){} }
  function body(html){
    screen().querySelector('#rvm-body').innerHTML = html;
    try { if (!screenEl.classList.contains('active')) showScreen('review'); } catch(e){}
    try { window.scrollTo(0, 0); } catch(e){}
  }

  function rulesBox(){   // wording by the boss 2026-11-13
    return '<div class="rvm-rules"><b>' + L('30-Day Pro Pass 증정 내용', 'How the 30-Day Pro Pass works') + '</b><ul>'
      + '<li>' + L('리뷰 게시에 동의하시고, 본인의 실제 경험을 담아 2번과 3번 항목을 각각 ' + minChars() + '자 이상 작성해 주세요. 리뷰를 확인한 후, 내용의 긍정 또는 부정 여부에 관계없이 이메일로 30-Day Pro Pass 코드를 보내드립니다.', 'Agree to publish and answer questions 2 and 3 with at least ' + minChars() + ' characters each, describing your own experience. After we read your review, we email you a 30-Day Pro Pass code, whether your review is positive or negative.') + '</li>'
      + '<li>' + L('발급된 코드는 12개월 이내에 직접 사용하거나, PracExam 결제 이력이 없는 친구, 동료에게 선물하실 수 있습니다.', 'Use the code yourself within 12 months, or give it to a friend or colleague who has never paid for PracExam.') + '</li>'
      + '</ul><div style="margin-top:6px;">' + L('자세한 이용권 약관은 ' + '<a href="/terms.html#pro-pass" target="_blank" rel="noopener" style="color:var(--teal,#354649);font-weight:700;">여기</a>' + '를 참조하세요.', 'For the full pass terms, see ' + '<a href="/terms.html#pro-pass" target="_blank" rel="noopener" style="color:var(--teal,#354649);font-weight:700;">here</a>' + '.') + '</div></div>';
  }

  function counter(id, outId){
    var t = document.getElementById(id), o = document.getElementById(outId);
    function upd(){ var n = realLen(t.value); o.textContent = n + L(' / 최소 ' + minChars() + '자', ' / min ' + minChars()); o.classList.toggle('ok', n >= minChars()); }
    t.addEventListener('input', upd); upd();
  }

  function draftKey(){ try { return 'px_review_draft_' + (SB_USER ? SB_USER.id : 'anon'); } catch(e){ return 'px_review_draft'; } }
  function saveDraft(){
    try {
      var g = function(id){ var el = document.getElementById(id); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };
      var d = { passed: [].map.call(document.querySelectorAll('input[name="rvm-pass"]:checked'), function(x){ return x.value; }),
                studying: g('rvm-studying'), q2: g('rvm-q2'), q3: g('rvm-q3'), q4: g('rvm-q4'),
                name: (document.getElementById('rvm-name') || {}).type === 'text' ? g('rvm-name') : null,
                q5: g('rvm-q5'), q6: g('rvm-q6'), q7: g('rvm-q7'), state: g('rvm-state') };
      localStorage.setItem(draftKey(), JSON.stringify(d));
      var m = document.getElementById('rvm-saved'); if (m) m.textContent = L('작성 중인 내용이 자동 저장되었습니다', 'Draft saved automatically');
    } catch(e){}
  }
  function loadDraft(){
    try {
      var d = JSON.parse(localStorage.getItem(draftKey()) || 'null'); if (!d) return;
      (d.passed || []).forEach(function(v){ var x = document.querySelector('input[name="rvm-pass"][value="' + v + '"]'); if (x) x.checked = true; });
      var set = function(id, v){ var el = document.getElementById(id); if (!el || v == null) return; if (el.type === 'checkbox') el.checked = !!v; else el.value = v; };
      set('rvm-studying', d.studying); set('rvm-q2', d.q2); set('rvm-q3', d.q3); set('rvm-q4', d.q4);
      if (d.name != null && (document.getElementById('rvm-name') || {}).type === 'text') set('rvm-name', d.name);
      set('rvm-q5', d.q5); set('rvm-q6', d.q6); set('rvm-q7', d.q7); set('rvm-state', d.state);
    } catch(e){}
  }
  function clearDraft(){ try { localStorage.removeItem(draftKey()); } catch(e){} }

  var VIEW = null;   // what the review screen shows now, so a language switch can redraw it (boss 2026-11-14)
  function form(){
    VIEW = { k: 'form' };
    var nm = displayName();
    body('<div class="section-title" id="rvm-title">' + L('나의 학습 여정 나누기', 'Share Your Journey') + '</div>'
      + '<p class="rvm-sub">' + L('PracExam과 함께한 학습 경험을 나누어 주실 수 있으세요?<br>좋았던 점, 아쉬웠던 점도 저희가 더 나아지는 데 큰 도움이 됩니다. 또 앞으로 EA를 준비하실 분들께도 큰 힘이 될 것입니다.', 'We’d love to hear about your experience with PracExam. What you enjoyed and what we could do better both help us improve, and they help future EA candidates too.') + '</p>'
      + '<div class="rvm-f" style="margin-bottom:26px;"><span class="q" style="display:block;font-size:15px;font-weight:700;color:var(--text-main);margin-bottom:12px;">1. ' + L('해당하는 것을 모두 선택해 주세요.', 'Check all that apply.') + '</span>'
      +   '<div class="rvm-parts">' + [1,2,3].map(function(n){ return '<label><input type="checkbox" name="rvm-pass" value="' + n + '">' + L('Part ' + n + ' 합격', 'Passed Part ' + n) + '</label>'; }).join('') + '<label><input type="checkbox" id="rvm-studying">' + L('학습 중', 'Still studying') + '</label></div></div>'
      + '<div class="rvm-f"><label class="q" for="rvm-q2">2. ' + L('PracExam에서 가장 도움이 되었던 점과 그 이유는 무엇인가요?', 'What helped you most in PracExam, and why?') + '</label>'
      +   '<textarea id="rvm-q2" maxlength="600" placeholder="' + esc(L('예: 해설, 모의고사, War Room, 모바일 학습', 'For example: explanations, mock exams, War Room, studying on your phone')) + '"></textarea><div class="rvm-count" id="rvm-c2"></div></div>'
      + '<div class="rvm-f"><label class="q" for="rvm-q3">3. ' + L('이제 시험 준비를 시작하는 수험생에게 조언과 경험을 공유해주세요.', 'Please share your advice and experience with candidates who are just starting to prepare.') + '</label>'
      +   '<textarea id="rvm-q3" maxlength="400" placeholder="' + esc(L('예: 구체적인 공부 방법, 하루 공부 시간, 가장 유용하게 쓴 기능, 다시 공부한다면 다르게 하고 싶은 점 등', 'For example: how you studied, how many hours a day, which features you used most, and what you would do differently')) + '"></textarea><div class="rvm-count" id="rvm-c3"></div></div>'
      + '<div class="rvm-f"><label class="q" for="rvm-q4">4. ' + L('PracExam이 개선되었으면 하는 점', 'What would you like PracExam to improve?') + ' <span class="opt">' + L('(선택 사항 · 비공개)', '(optional, will not be published)') + '</span></label>'
      +   '<textarea id="rvm-q4" maxlength="800"></textarea></div>'
      + '<div class="rvm-f"><label class="rvm-check"><input type="checkbox" id="rvm-q5"><span>' + L('내 후기를 PracExam 웹사이트와 홍보에 활용해도 좋습니다. 다른 개인정보는 공유되지 않습니다.', 'Yes, PracExam may share my review on its website and in promotions. No other personal information is shared.') + '</span></label>'
      +   '<p class="rvm-hint">' + L('보내주신 의견은 그대로 담되, 게시 공간에 맞게 맞춤법과 길이를 조금 다듬어 올릴 수도 있습니다. 동의하신다면 본인의 실제 경험을 바탕으로 2번과 3번 질문에 각각 ' + minChars() + '자 이상 작성해 주세요. 체크하지 않으시더라도 소중한 리뷰는 감사히 받겠습니다. 리뷰 공유에 동의해 주신 분들께는 남겨주신 글을 확인한 후, 감사의 마음을 담아 30-Day Pro Pass를 증정합니다.', 'We do not change what you say, but we may lightly fix spelling and length to fit the page. If you agree, please write at least ' + minChars() + ' characters each for questions 2 and 3, in your own words about your own experience. Even if you do not check the box, we will gladly receive your review. Reviewers who agree to share their review receive a 30-Day Pro Pass as a thank-you.') + '</p></div>'
      // boss 2026-11-30: publishing and showing the name are two separate consents (a reviewer may share without a name)
      + '<div class="rvm-f"><label class="rvm-check"><input type="checkbox" id="rvm-q7"><span>' + L('이름(이름과 성의 첫 글자만)도 함께 표시합니다.', 'Also show my name (first name and last initial only).') + (nm ? ' <span class="opt">' + L('표시 이름: ', 'Shown as: ') + esc(nm) + '</span>' : '') + '<br><span class="opt">' + L('이름이 표시된 리뷰는 다른 수험생분들께 더 큰 도움이 됩니다.', 'A review with a name is more helpful to other candidates.') + ' ' + L('선택하지 않으시면 이름 없이 후기가 공유됩니다.', 'If you leave this unchecked, your review is shared without your name.') + '</span></span></label>'
      +   (nm ? '<input type="hidden" id="rvm-name" value="' + esc(nm) + '">'
            : '<div id="rvm-name-wrap" style="display:none;margin:8px 0 0 28px;"><label class="q" for="rvm-name">' + L('후기에 표시할 이름', 'Name to show on your review') + '</label>'
            + '<input type="text" id="rvm-name" maxlength="40" placeholder="' + esc(L('이*수', 'Jenny K.')) + '" style="max-width:260px;">'
            + '<div class="rvm-count" style="text-align:left;">' + L('이름 가운데 글자를 *로 가려 주세요. 예: 이*수', 'First name and last initial. For example: Jenny K.') + '</div></div>')
      + '</div>'
      + '<div class="rvm-f"><label class="rvm-check"><input type="checkbox" id="rvm-q6"><span>' + L('거주하는 주(State)도 함께 표시합니다.', 'Also show my state.') + ' <span class="opt">' + L('(선택)', '(optional)') + '</span></span></label>'
      +   '<div id="rvm-state-wrap" style="display:none;margin:8px 0 0 28px;max-width:160px;"><select id="rvm-state">' + STATES.map(function(s){ return '<option>' + s + '</option>'; }).join('') + '</select></div></div>'
      + '<p class="rvm-err" id="rvm-err"></p>'
      + '<div class="rvm-actions"><button class="btn-navy" type="button" id="rvm-submit">' + L('리뷰 제출하기', 'Submit review') + '</button><button class="btn-ghost" type="button" id="rvm-cancel">' + L('나중에 쓰기', 'Finish later') + '</button><span class="rvm-saved" id="rvm-saved"></span></div>'
      + '<div class="rvm-notice">' + rulesBox() + '</div>');
    loadDraft();
    counter('rvm-q2', 'rvm-c2'); counter('rvm-q3', 'rvm-c3');
    if (!screenEl._rvListen){   // once: #rvm-body stays, only its content is redrawn
      screenEl._rvListen = true;
      var _t; screenEl.querySelector('#rvm-body').addEventListener('input', function(){ if (VIEW && VIEW.k === 'form'){ clearTimeout(_t); _t = setTimeout(saveDraft, 400); } });
      screenEl.querySelector('#rvm-body').addEventListener('change', function(){ if (VIEW && VIEW.k === 'form') saveDraft(); });
    }
    function req(){ var on = document.getElementById('rvm-q5').checked;
      ['rvm-c2','rvm-c3'].forEach(function(id){ var o = document.getElementById(id); o.style.fontWeight = on ? '700' : ''; o.title = on ? L('필수', 'Required') : ''; });
      document.getElementById('rvm-err').textContent = ''; }
    function stateDep(){ var on = document.getElementById('rvm-q5').checked;
      ['rvm-q6', 'rvm-q7'].forEach(function(id){ var q = document.getElementById(id);
        q.disabled = !on; if (!on) q.checked = false; q.closest('.rvm-f').style.opacity = on ? '1' : '.5'; });
      if (!on) document.getElementById('rvm-state-wrap').style.display = 'none';
      nameDep(); }
    function nameDep(){ var w = document.getElementById('rvm-name-wrap'); if (w) w.style.display = document.getElementById('rvm-q7').checked ? 'block' : 'none'; }
    document.getElementById('rvm-q5').onchange = function(){ req(); stateDep(); };
    stateDep();
    if (document.getElementById('rvm-q6').checked) document.getElementById('rvm-state-wrap').style.display = 'block';
    document.getElementById('rvm-q7').onchange = nameDep;
    document.getElementById('rvm-q6').onchange = function(){ document.getElementById('rvm-state-wrap').style.display = this.checked ? 'block' : 'none'; };
    document.getElementById('rvm-cancel').onclick = closeReview;
    document.getElementById('rvm-submit').onclick = submit;
  }

  // ── server (supabase/sql/reviews_pro_pass_2026-11-13.sql): submit_review · redeem_pro_pass · my_review_info ──
  var INFO = null;
  function rpc(name, args){
    try { return sb.rpc(name, args).then(function(r){ if (r.error) throw r.error; return r.data; }); }
    catch(e){ return Promise.reject(e); }
  }
  function loadInfo(){
    try { if (!SB_USER) return Promise.resolve(null); } catch(e){ return Promise.resolve(null); }
    return rpc('my_review_info', { p_exam: 'ea' }).then(function(d){ INFO = d && d.ok ? d : null; refreshUi(); return INFO; })
      .catch(function(e){ console.warn('my_review_info', e && e.message); INFO = null; refreshUi(); return null; });
  }
  function isAdmin(){ try { return SB_USER && SB_USER.id === ADMIN_UID; } catch(e){ return false; } }
  // staff do not review on live (Terms §7): the admin account (2,110 answers, no review) used to pass the server check,
  // so the ask card kept coming back for the boss (boss 2026-12-14). On test hosts the admin still sees it for design checks.
  function canReview(){ if (!IS_TEST && isAdmin()) return false; return !!(INFO && (INFO.can_review || (IS_TEST && isAdmin() && !INFO.has_review && !INFO.blackout))); }

  var REASONS = {
    login:      ['로그인 후 이용해 주세요.', 'Please log in first.'],
    exam:       ['EA 시험 리뷰만 받을 수 있습니다.', 'Reviews are open for the EA exam only.'],
    blackout:   ['이 계정은 리뷰를 남길 수 없습니다.', 'This account cannot leave a review.'],
    not_enough: ['100문항 이상 풀면 리뷰를 남길 수 있습니다.', 'You can write a review after answering 100 questions.'],
    already:    ['이미 리뷰를 남기셨습니다. 감사합니다.', 'You have already left a review. Thank you.'],
    too_short:  ['2번과 3번 답변의 글자 수가 부족합니다.', 'Answers 2 and 3 are too short.'],
    name:       ['후기에 표시할 이름을 적어 주세요.', 'Please enter the name to show on your review.'],
    bad_input:  ['입력 내용을 다시 확인해 주세요.', 'Please check your answers.'],
    invalid:    ['코드를 찾을 수 없습니다. 다시 확인해 주세요.', 'We could not find that code. Please check it.'],
    used:       ['이미 사용된 코드입니다.', 'This code has already been used.'],
    expired:    ['사용 기한이 지난 코드입니다.', 'This code has expired.'],
    not_new:    ['선물받은 이용권은 PracExam에서 결제한 적이 없는 계정에서만 쓸 수 있습니다.', 'Gifted passes work only on accounts that have never paid for PracExam.'],
    gift_used:  ['선물받은 이용권은 계정당 한 번만 쓸 수 있습니다.', 'A gifted pass can be used only once per account.'],
    needs_payment: ['이 이용권은 첫 결제 후에 사용하실 수 있습니다.', 'This pass can be used after your first payment.']
  };
  function reasonText(r){ var x = REASONS[r]; return x ? L(x[0], x[1]) : L('잠시 후 다시 시도해 주세요.', 'Please try again in a moment.'); }

  function submit(){
    var q2 = document.getElementById('rvm-q2').value.trim(), q3 = document.getElementById('rvm-q3').value.trim();
    var consent = document.getElementById('rvm-q5').checked, err = document.getElementById('rvm-err');
    var nameEl = document.getElementById('rvm-name');
    var showName = consent && document.getElementById('rvm-q7').checked;
    if (!q2 || !q3){ err.textContent = L('2번과 3번 질문에 답변을 입력해 주세요.', 'Please answer questions 2 and 3.'); return; }
    if (showName && !nameEl.value.trim()){ err.textContent = reasonText('name'); nameEl.focus(); return; }
    if (consent && (realLen(q2) < minChars() || realLen(q3) < minChars())){
      err.textContent = L('게시에 동의하셨으므로 2번과 3번 답변을 각각 ' + minChars() + '자 이상 써 주세요.', 'Because you agreed to publish, answers 2 and 3 must each be at least ' + minChars() + ' characters.');
      (realLen(q2) < minChars() ? document.getElementById('rvm-q2') : document.getElementById('rvm-q3')).focus();
      return;
    }
    var btn = document.getElementById('rvm-submit'); btn.disabled = true; err.textContent = '';
    var passed = [].map.call(document.querySelectorAll('input[name="rvm-pass"]:checked'), function(x){ return +x.value; });
    var showState = document.getElementById('rvm-q6').checked;
    rpc('submit_review', {
      p_exam: 'ea', p_ui_lang: en() ? 'en' : 'ko', p_passed: passed,
      p_studying: document.getElementById('rvm-studying').checked,
      p_helped: q2, p_advice: q3, p_improve: document.getElementById('rvm-q4').value.trim() || null,
      p_consent: consent, p_show_name: showName, p_display_name: showName ? nameEl.value.trim() : null,
      p_show_state: showState, p_state: showState ? document.getElementById('rvm-state').value : null
    }).then(function(d){
      if (!d || !d.ok){ btn.disabled = false; err.textContent = reasonText(d && d.reason); return; }
      clearDraft(); done(d.pass_code || null, !!d.locked, !!d.pass_pending); loadInfo(); sendThanks();
    }).catch(function(e){ btn.disabled = false; console.warn('submit_review', e && e.message); err.textContent = reasonText(); });
  }

  // boss 2026-11-24: thank-you mail right after a review (server picks the shared/private version, one mail per review)
  function sendThanks(){
    try { sb.auth.getSession().then(function(r){
      var tok = r && r.data && r.data.session ? r.data.session.access_token : '';
      if (!tok) return;
      return fetch(SUPABASE_URL + '/functions/v1/review-thanks', { method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + tok, apikey: SUPABASE_ANON }, body: '{}' });
    }).catch(function(e){ console.warn('review-thanks', e && e.message); }); } catch(e){}
  }

  function done(code, locked, pending){
    VIEW = { k: 'done', code: code, locked: locked, pending: pending };
    if (!code && pending){   // boss 2026-11-30: the pass is emailed after we read the review
      body('<div class="section-title" id="rvm-title">' + L('소중한 리뷰를 남겨주셔서 감사합니다', 'Thank you for sharing your review') + '</div>'
        + '<p class="rvm-sub">' + L('보내 주신 리뷰는 곧 확인하도록 하겠습니다. 확인이 완료되면 감사의 의미로 30-Day Pro Pass를 이메일로 보내드리며, 발급된 코드는 설정에서도 확인하실 수 있습니다.', 'We will read your review soon. Once we have checked it, we will email you a 30-Day Pro Pass as a thank-you. You will also find it in Settings.') + '</p>'
        + '<div class="rvm-actions"><button class="btn-navy" type="button" id="rvm-close">' + L('닫기', 'Close') + '</button></div>');
      document.getElementById('rvm-close').onclick = closeReview; return;
    }
    if (!code){
      body('<div class="section-title" id="rvm-title">' + L('소중한 리뷰를 남겨 주셔서 감사합니다', 'Thank you for your review') + '</div>'
        + '<p class="rvm-sub">' + L('보내 주신 의견은 PracExam 서비스 개선에 활용하겠습니다.', 'We read every review and use it to improve PracExam.') + '</p>'
        + '<div class="rvm-actions"><button class="btn-navy" type="button" id="rvm-close">' + L('닫기', 'Close') + '</button></div>');
      document.getElementById('rvm-close').onclick = closeReview; return;
    }
    body('<div class="section-title" id="rvm-title">' + L('후기를 공유해 주셔서 감사합니다', 'Thank you for sharing your review') + '</div>'
      + '<p class="rvm-sub">' + L('감사의 뜻으로 30-Day Pro Pass를 드립니다. 이 코드는 12개월 동안 유효합니다. 지금 바로 사용하거나 설정 화면에 보관해 두었다가 나중에 사용할 수 있으며, 아직 결제 이력이 없는 신규 계정에 선물할 수도 있습니다.', 'As a thank-you, here is your 30-Day Pro Pass. This code is valid for 12 months. You can use it now, save it in Settings for later, or gift it to a new account that has never paid for PracExam.') + '</p>'
      + (locked ? '<p class="rvm-sub" style="color:var(--text-main);font-weight:600;">' + L('선물 이용권으로 시작하신 계정이라, 이 이용권은 첫 결제 후에 사용하거나 선물하실 수 있습니다.', 'Because this account started with a gifted pass, this pass can be used or gifted after your first payment.') + '</p>' : '')
      + '<div class="rvm-code">' + esc(code) + '</div>'
      + '<div class="rvm-actions"><button class="btn-navy" type="button" id="rvm-use">' + L('지금 사용하기', 'Use now') + '</button>'
      + '<button class="btn-ghost" type="button" id="rvm-gift">' + L('선물하기', 'Gift') + '</button>'
      + '<button class="btn-ghost" type="button" id="rvm-later">' + L('나중에 사용하기', 'Use later') + '</button></div>');
    if (locked){ ['rvm-use', 'rvm-gift'].forEach(function(id){ var b = document.getElementById(id); if (b) b.style.display = 'none'; });
      document.getElementById('rvm-later').textContent = L('확인', 'OK'); }
    document.getElementById('rvm-use').onclick = function(){ redeem(code, function(){ closeReview(); }); };
    document.getElementById('rvm-gift').onclick = function(){ closeReview(); try { showScreen('settings'); } catch(e){}
      setTimeout(function(){ var b = document.querySelector('[data-rvp-gift="' + code + '"]'); if (b) b.click(); }, 400); };
    document.getElementById('rvm-later').onclick = function(){ closeReview(); try { showScreen('settings'); } catch(e){} };
  }

  function redeem(code, after){
    rpc('redeem_pro_pass', { p_code: code }).then(function(d){
      if (!d || !d.ok){ toast(reasonText(d && d.reason)); return; }
      if (d.result === 'queued'){ extendPaddle(code, after); return; }
      else toast(L('Pro 30일 이용이 시작되었습니다. ' + fmt(String(d.until).slice(0, 10)) + '까지 이용하실 수 있습니다.', '30 days of Pro are now open, until ' + fmt(String(d.until).slice(0, 10)) + '.'));
      try { loadTrialStatus(); } catch(e){}
      loadInfo(); if (after) after();
    }).catch(function(e){ console.warn('redeem_pro_pass', e && e.message); toast(reasonText()); });
  }

  // 30-Day Pro Pass that came in a link (?pass=…, PTIN outreach 2026-12-17). The landing keeps it in localStorage
  // (pe_pass) and in the sign-up metadata (attrib.pass), so it also works when the email is confirmed on another device.
  // Tried once per account and code. Success → the usual toast; «used» stays silent (already redeemed on another device).
  function pendingPass(){
    var c = '';
    try { c = localStorage.getItem('pe_pass') || ''; } catch(e){}
    if (!c){ try { var a = SB_USER.user_metadata && SB_USER.user_metadata.attrib; if (a && a.pass) c = a.pass; } catch(e){} }
    c = String(c).trim().toUpperCase();
    return /^PASS-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c) ? c : '';
  }
  function autoRedeem(){
    try { if (!SB_USER || isAdmin()) return; } catch(e){ return; }   // never on the admin account: outreach passes are issued to it
    var c = pendingPass(); if (!c) return;
    var k = 'px_pass_tried_' + SB_USER.id + '_' + c;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); localStorage.removeItem('pe_pass'); } catch(e){}
    rpc('redeem_pro_pass', { p_code: c }).then(function(d){
      if (d && d.ok && d.result === 'applied'){
        toast(L('30일 전체 이용권이 적용되었습니다. ' + fmt(String(d.until).slice(0, 10)) + '까지 모든 기능을 이용하실 수 있습니다.', 'Your 30-day full-access pass is on. Every feature is open until ' + fmt(String(d.until).slice(0, 10)) + '.'));
        try { loadTrialStatus(); } catch(e){} loadInfo(); return;
      }
      if (d && d.ok && d.result === 'queued'){ extendPaddle(c); return; }
      var r = d && d.reason; if (r && r !== 'used' && r !== 'login') toast(reasonText(r));
    }).catch(function(e){ console.warn('autoRedeem', e && e.message); });
  }

  // Active subscriber: the server function moves the Paddle next billing date 30 days later (no charge).
  // If Paddle cannot (past due, cancel scheduled …) the pass stays queued and starts after the paid period ends.
  function extendPaddle(code, after){
    sb.auth.getSession().then(function(r){
      var tok = r && r.data && r.data.session ? r.data.session.access_token : '';
      return fetch(SUPABASE_URL + '/functions/v1/pro-pass-extend', {
        method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + tok, apikey: SUPABASE_ANON },
        body: JSON.stringify({ code: code })
      }).then(function(x){ return x.json(); });
    }).then(function(d){
      if (d && d.ok) toast(L('다음 결제일이 30일 뒤로 미뤄졌습니다. 새 결제일: ' + fmt(String(d.until).slice(0, 10)), 'Your next billing date moved 30 days later, to ' + fmt(String(d.until).slice(0, 10)) + '.'));
      else toast(L('구독 기간이 끝나면 30일 Pro가 이어서 시작됩니다.', 'Your 30 days of Pro will start when your current paid period ends.'));
    }).catch(function(){
      toast(L('구독 기간이 끝나면 30일 Pro가 이어서 시작됩니다.', 'Your 30 days of Pro will start when your current paid period ends.'));
    }).then(function(){ try { loadTrialStatus(); } catch(e){} loadInfo(); if (after) after(); });
  }

  function toast(m){ try { showToast(m); } catch(e){ alert(m); } }
  function copy(text){
    try { navigator.clipboard.writeText(text).then(function(){ toast(L('복사되었습니다', 'Copied')); }); } catch(e){ toast(text); }
  }

  function openReview(){
    // Boss 2026-11-13: no gate screen, the form opens at once. The menu item is shown only to users who can review
    // (100+ EA questions, not Blackout, no review yet), and the server checks the same again.
    if (INFO && INFO.has_review){ toast(reasonText('already')); return; }
    form();
  }
  window.pxOpenReview = openReview;

  // ── Settings: 30-Day Pro Pass card ──
  function fmt(d){ var p = String(d).slice(0, 10).split('-'); return en() ? (['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+p[1]-1] + ' ' + (+p[2]) + ', ' + p[0]) : (p[0] + '년 ' + (+p[1]) + '월 ' + (+p[2]) + '일'); }
  function giftText(code, exp){
    return en()
      ? 'Here is a free 30-day PracExam Pro pass for the EA exam: ' + code + '\nSign up at https://pracexam.com/ea/, then go to Settings > 30-Day Pro Pass and enter the code.\nIt works on an account that has never paid for PracExam. Use it by ' + fmt(exp) + '.'
      : 'PracExam EA 시험 Pro 30일 무료 이용권을 선물합니다: ' + code + '\nhttps://pracexam.com/ea/ko/ 에서 가입한 뒤, 설정 > 30-Day Pro Pass 에서 코드를 등록하세요.\nPracExam에서 결제한 적이 없는 계정에서 쓸 수 있고, ' + fmt(exp) + '까지 등록해야 합니다.';
  }
  function renderPassCard(){
    var host = document.getElementById('screen-settings'); if (!host) return;
    var card = document.getElementById('rvp-card');
    if (!card){
      card = document.createElement('div'); card.id = 'rvp-card';
      host.insertBefore(card, document.getElementById('settings-data-mgmt') || null);
    }
    var list = (INFO && INFO.passes) || [];
    var rows = list.map(function(p){
      var chip, meta;
      if (p.status === 'unused' && p.locked){ chip = '<span class="rvp-chip done">' + L('첫 결제 후 사용 가능', 'After first payment') + '</span>'; meta = L('첫 결제 후 ' + fmt(p.expires_at) + '까지 사용하실 수 있습니다.', 'Usable after your first payment, until ' + fmt(p.expires_at) + '.'); }
      else if (p.status === 'unused'){ chip = '<span class="rvp-chip ok">' + L('사용 가능', 'Available') + '</span>'; meta = L(fmt(p.expires_at) + '까지 사용 가능', 'Use by ' + fmt(p.expires_at)); }
      else if (p.status === 'queued'){ chip = '<span class="rvp-chip done">' + L('대기 중', 'Queued') + '</span>'; meta = L('구독 기간이 끝나면 30일이 이어서 시작됩니다.', 'Starts when your current paid period ends.'); }
      else if (p.mode === 'gift'){ chip = '<span class="rvp-chip done">' + L('선물함', 'Gifted') + '</span>'; meta = p.used_at ? L(fmt(p.used_at) + '에 사용됨', 'Used on ' + fmt(p.used_at)) : ''; }
      else { chip = '<span class="rvp-chip done">' + L('사용함', 'Used') + '</span>'; meta = p.applied_until ? L(fmt(p.applied_until) + '까지 Pro', 'Pro until ' + fmt(p.applied_until)) : ''; }
      var btns = p.status === 'unused' && !p.locked
        ? '<div class="rvp-btns"><button class="btn-navy" type="button" data-rvp-use="' + esc(p.code) + '">' + L('내 계정에 사용', 'Use on my account') + '</button><button class="btn-ghost" type="button" data-rvp-gift="' + esc(p.code) + '" data-exp="' + esc(p.expires_at) + '">' + L('선물하기', 'Gift') + '</button></div>'
        : '';
      return '<div class="rvp-row"><div><div class="rvp-code">' + esc(p.code) + chip + '</div><div class="rvp-meta">' + meta + '</div></div>' + btns + '<div class="rvp-gift" id="gift-' + esc(p.code) + '" hidden></div></div>';
    }).join('');
    // boss 2026-11-14: the empty-state text follows where the customer is
    var emptyMsg = canReview()
      ? (INFO && INFO.next_pass_locked
          ? L('이제 리뷰를 남기실 수 있습니다. 리뷰를 남겨 주시면 30-Day Pro Pass를 증정해 드립니다. 선물 이용권으로 시작하신 계정이라 이 이용권은 첫 결제 후에 사용하실 수 있습니다.', 'You can now leave a review and receive a 30-Day Pro Pass. Because this account started with a gifted pass, you can use it after your first payment.')
          : L('이제 리뷰를 남기실 수 있습니다. 리뷰를 남겨 주시면 30-Day Pro Pass를 증정해 드립니다. 지금 사용하시는 이 계정에 바로 사용하실 수 있습니다.', 'You can now leave a review and receive a 30-Day Pro Pass. You can use it right away on this account.'))
      : (INFO && INFO.has_review)
        ? L('리뷰를 남겨 주셔서 감사합니다.', 'Thank you for your review.')
        : L('아직 받은 이용권이 없습니다. 100문항 이상 학습하시고 리뷰를 남기시면 받으실 수 있습니다.', 'You do not have a pass yet. Study at least 100 questions and leave a review to receive one.');
    var empty = '<div class="rvp-meta" style="padding:6px 0 2px;">' + emptyMsg
      + '</div>' + (canReview() ? '<div style="margin-top:10px;"><button class="btn-navy" type="button" id="rvp-write" style="padding:9px 18px;font-size:14.5px;">' + L('리뷰 작성하기', 'Write a Review') + '</button></div>' : '');   // boss 2026-11-14: a button, not a link
    card.innerHTML = '<div class="sts-section-title set-title">30-Day Pro Pass</div><div class="rvp-box">'
      + '<div class="rvp-meta" style="margin-bottom:4px;">' + L('하나의 이용권으로 Pro를 30일 동안 사용할 수 있습니다.', 'One pass gives you 30 free days of Pro.') + '</div>'
      + '<div class="rvp-sec" style="border-top:none;padding-top:4px;margin-top:8px;">' + L('내 이용권', 'My pass') + '</div>'
      + (list.length ? rows : empty)
      + '<div class="rvp-sec rvp-split">' + L('친구에게서 받은 이용권 등록', 'Redeem a pass from a friend') + '</div>'
      + '<div class="rvp-redeem"><input type="text" id="rvp-input" placeholder="PASS-XXXX-XXXX" autocomplete="off" spellcheck="false"><button class="btn-navy" type="button" id="rvp-redeem-btn">' + L('등록', 'Redeem') + '</button></div>'
      + '<p class="rvp-note">' + L('친구에게서 받은 이용권은 PracExam을 처음 이용하는 계정에서 등록할 수 있습니다.', 'Passes from a friend are for accounts that are new to PracExam.') + '</p>'
      + '<p class="rvp-note">' + L('자세한 이용권 약관은 ' + '<a href="/terms.html#pro-pass" target="_blank" rel="noopener" style="color:var(--teal,#354649);font-weight:700;">여기</a>' + '를 참조하세요.', 'For the full pass terms, see ' + '<a href="/terms.html#pro-pass" target="_blank" rel="noopener" style="color:var(--teal,#354649);font-weight:700;">here</a>' + '.') + '</p></div>';   // boss 2026-11-14: «자세한 이용권 약관은 여기를 참조하세요»
    card.querySelectorAll('[data-rvp-use]').forEach(function(b){ b.onclick = function(){ b.disabled = true; redeem(b.getAttribute('data-rvp-use')); }; });
    card.querySelectorAll('[data-rvp-gift]').forEach(function(b){ b.onclick = function(){
      var code = b.getAttribute('data-rvp-gift'), box = document.getElementById('gift-' + code), msg = giftText(code, b.getAttribute('data-exp'));
      box.hidden = !box.hidden; if (box.hidden) return;
      box.innerHTML = L('아래 메시지를 복사해 친구에게 보내세요.', 'Copy this message and send it to a friend.') + '<textarea readonly>' + esc(msg) + '</textarea><button class="btn-navy" type="button">' + L('메시지 복사', 'Copy message') + '</button>';
      box.querySelector('button').onclick = function(){ copy(msg); };
    }; });
    var w = card.querySelector('#rvp-write'); if (w) w.onclick = function(e){ e.preventDefault(); openReview(); };
    card.querySelector('#rvp-redeem-btn').onclick = function(){
      var v = card.querySelector('#rvp-input').value.trim().toUpperCase();
      if (!/^PASS-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(v)){ toast(L('코드 형식을 다시 한번 확인해 주세요. (예: PASS-7K3M-Q9TX)', 'Please check the code format. Example: PASS-7K3M-Q9TX')); return; }
      redeem(v, function(){ card.querySelector('#rvp-input').value = ''; });
    };
  }

  // Dashboard ask card: shown once the customer can review; «나중에» hides it for 21 days (boss 2026-12-14 «3주마다», was 14).
  // boss 2026-12-12: the «나중에» time is also kept on the account (profiles.review_ask_later_at via snooze_review_ask),
  // so the card stays hidden on the customer's other browsers and devices too, not only the one they tapped on.
  var ASK_DAYS = 21;
  function askKey(){ try { return 'px_review_ask_later_' + (SB_USER ? SB_USER.id : 'anon'); } catch(e){ return 'px_review_ask_later'; } }
  function askSnoozed(){
    var win = ASK_DAYS * 864e5, now = Date.now();
    try { var t = +localStorage.getItem(askKey()) || 0; if (t && (now - t) < win) return true; } catch(e){}
    var s = INFO && INFO.ask_later_at ? Date.parse(String(INFO.ask_later_at).replace(/(\.\d{3})\d+/, '$1')) : 0;   // Postgres sends microseconds; older Safari wants 3 digits
    return !!s && (now - s) < win;
  }
  function renderDashAsk(){
    // boss 2026-11-16: right ABOVE «약점 보강» (was above the mock card) - it shows only to some customers and needs their attention
    var anchor = document.getElementById('dash-duo') || document.getElementById('dash-weak-topics'); if (!anchor) return;   // boss 2026-12-21: weak + recent now sit in #dash-duo
    var box = document.getElementById('dash-review-ask');
    if (!box){ box = document.createElement('div'); box.id = 'dash-review-ask'; anchor.parentNode.insertBefore(box, anchor); }
    if ((!canReview() || askSnoozed()) && !(IS_TEST && window.__rvAskPreview)){ box.innerHTML = ''; return; }   // __rvAskPreview: design check on test hosts
    box.innerHTML = '<div class="dash-sec-card rv-ask">'
      + '<div class="rv-ask-t">' + esc(L('그 동안의 학습 경험을 공유해주실 수 있으실까요?', 'We’d love to hear about your journey')) + '</div>'
      + '<div class="rv-ask-d">' + esc(L('지금까지 경험이나 의견의 글을 남겨주시고 공유해주시면 내용에 상관없이 30일 무료 Pro Pass를 드립니다.', 'Share your experience and let us share your journey, and you will receive a 30-Day Pro Pass, whatever you write.')) + '</div>'
      + '<div class="rv-ask-b"><button class="btn-navy" type="button" id="rv-ask-write">' + esc(L('리뷰 작성하기', 'Write a Review')) + '</button>'
      + '<button class="btn-ghost" type="button" id="rv-ask-later">' + esc(L('나중에', 'Later')) + '</button></div></div>';
    box.querySelector('#rv-ask-write').onclick = function(){ openReview(); };
    box.querySelector('#rv-ask-later').onclick = function(){
      try { localStorage.setItem(askKey(), String(Date.now())); } catch(e){}
      if (INFO) INFO.ask_later_at = new Date().toISOString();
      box.innerHTML = '';
      rpc('snooze_review_ask', {}).catch(function(e){ console.warn('snooze_review_ask', e && e.message); });
    };
  }

  function refreshUi(){
    addMenus();
    var show = canReview();
    ['nav-review', 'mob-review-write'].forEach(function(id){ var el = document.getElementById(id); if (el) el.style.display = show ? '' : 'none'; });
    renderPassCard();
    renderDashAsk();
  }

  // keep labels in step with the app language and the Settings screen
  function hook(name, after){
    var orig = window[name]; if (typeof orig !== 'function') return;
    window[name] = function(){ var r = orig.apply(this, arguments); try { after.apply(this, arguments); } catch(e){} return r; };
  }
  function start(){
    refreshUi();
    hook('setLang', function(){
      refreshUi();
      // redraw the open review screen in the new language; typed answers come back from the draft
      if (screenEl && screenEl.classList.contains('active') && VIEW){
        if (VIEW.k === 'form'){ saveDraft(); form(); } else done(VIEW.code, VIEW.locked, VIEW.pending);
      }
    });
    hook('showScreen', function(n){ if (n === 'settings') loadInfo(); });
    hook('renderDashboard', function(){ renderDashAsk(); });
    // wait for login, then ask the server once
    var tries = 0, t = setInterval(function(){
      var ok = false; try { ok = !!SB_USER; } catch(e){}
      if (ok || ++tries > 60){ clearInterval(t); if (ok){ loadInfo(); autoRedeem(); } }
    }, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
