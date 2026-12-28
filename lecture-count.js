// Counts plays of the public lecture videos (boss 2026-12-28): first play, half watched, watched to the end. One count per opened page.
// Nothing about the visitor is stored or sent, only: course, day, page language, step. The administrator's own plays are left out.
(function(){
  var ADMIN = 'f80cf93f-066f-415d-8925-a2e848dccaa3', YT = 'https://www.youtube-nocookie.com';
  function isAdmin(){
    try { for (var i = 0; i < localStorage.length; i++){ var k = localStorage.key(i); if (/^sb-.+-auth-token$/.test(k) && localStorage.getItem(k).indexOf(ADMIN) >= 0) return true; } } catch(e){}
    return false;
  }
  function send(day, step){
    if (isAdmin()) return;
    var lang = /(^| )lang-ko( |$)/.test(document.documentElement.className) ? 'ko' : 'en', body = JSON.stringify({ course: 'EA-P3', day: day, lang: lang, step: step });
    try { fetch('/api/lecture-play', { method: 'POST', body: body, keepalive: true, credentials: 'omit' }).catch(function(){}); } catch(e){}
  }
  window.pxCountLecture = function(frame, day){
    var done = {}, seen = 0, last = null, len = 0, heard = false, timer = null, tries = 0;
    function once(step){ if (!done[step]){ done[step] = 1; send(day, step); } }
    function hello(){ try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'px' + day, channel: 'widget' }), YT); } catch(e){} }
    function knock(){ clearInterval(timer); heard = false; tries = 0; last = null; hello(); timer = setInterval(function(){ if (heard || ++tries > 40) return clearInterval(timer); hello(); }, 500); }
    frame.addEventListener('load', knock); knock();
    window.addEventListener('message', function(e){
      if (e.origin !== YT || e.source !== frame.contentWindow) return;
      var m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch(x){ return; }
      heard = true;
      var i = m && m.info, st = m && m.event === 'onStateChange' ? i : i && i.playerState;
      if (st === 1) once('start');
      if (!i || typeof i !== 'object') return;
      if (i.duration > 0) len = i.duration;
      if (typeof i.currentTime === 'number'){ var d = last == null ? 0 : i.currentTime - last; if (d > 0 && d < 3) seen += d; last = i.currentTime; }      // seconds really watched, jumps do not count
      if (len > 0 && done.start){ if (seen >= len * 0.5) once('half'); if (seen >= len * 0.9) once('end'); }
    });
  };
  var f = document.getElementById('lp-f'); if (f && f.dataset.day) window.pxCountLecture(f, Number(f.dataset.day));
})();
