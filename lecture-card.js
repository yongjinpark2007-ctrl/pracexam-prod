// Crash Course video lecture card (boss 2026-12-22). The video id is set in ONE place: PX_LECTURE.yt. The player loads only after a click.
var PX_LECTURE = { yt: 'rf647aX7Qc0', title: '90-Day EA Exam Crash Course, Day 0' };
function pxPlayLecture(btn){
  var box = btn.parentNode, f;
  if (!PX_LECTURE.yt && !PX_LECTURE.src) return false;
  try { if (window.PXVideos) PXVideos.stop(); } catch(e){}
  if (PX_LECTURE.yt) {
    f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + PX_LECTURE.yt + '?autoplay=1&rel=0&playsinline=1&cc_lang_pref=en&hl=en';
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); f.setAttribute('allowfullscreen', '');
  } else { f = document.createElement('video'); f.src = PX_LECTURE.src; f.controls = true; f.autoplay = true; f.playsInline = true; }
  f.title = PX_LECTURE.title; btn.replaceWith(f); try { f.focus(); } catch(e){}
  return false;
}
