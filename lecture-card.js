// Crash Course video lecture card (boss 2026-12-22). The video id is set in ONE place: PX_LECTURE.yt. The player loads only after a click.
var PX_LECTURE = { yt: 'gYzF30rlajU', title: '90-Day EA Exam Crash Course, Day 0' };
function pxPlayLecture(btn){
  var box = btn.parentNode, f;
  if (!PX_LECTURE.yt && !PX_LECTURE.src) return false;
  try { if (window.PXVideos) PXVideos.stop(); } catch(e){}
  if (PX_LECTURE.yt) {
    f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + PX_LECTURE.yt + '?autoplay=1&rel=0&playsinline=1&cc_lang_pref=en&hl=en&enablejsapi=1';
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); f.setAttribute('allowfullscreen', '');
  } else { f = document.createElement('video'); f.src = PX_LECTURE.src; f.controls = true; f.autoplay = true; f.playsInline = true; }
  f.title = PX_LECTURE.title; btn.replaceWith(f); try { f.focus(); } catch(e){}
  // public pages only: count the play, nothing about the visitor (boss 2026-12-28)
  if (PX_LECTURE.yt && !/^\/app/.test(location.pathname)){
    var c = document.createElement('script'); c.src = '/lecture-count.js?v=8151786588'; c.onload = function(){ pxCountLecture(f, 0); }; document.head.appendChild(c);
  }
  return false;
}
