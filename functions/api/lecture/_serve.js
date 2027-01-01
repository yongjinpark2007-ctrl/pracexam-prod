// Streams one lecture (or its captions) from the private bucket. Used by [course]/[day].js (members), review/[course]/[day].js (the two reviewers)
// and ../re-lecture/[day].js (open: everybody, without signing in, but only films that the database calls public).
import { mayWatch, plain, readCookie, SUPABASE_ANON } from "./_lib.js";

function parseRange(h) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((h || "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) return { suffix: Number(m[2]) };
  const offset = Number(m[1]);
  if (!m[2]) return { offset };
  const end = Number(m[2]);
  return end < offset ? null : { offset, length: end - offset + 1 };
}

export async function serve({ request, env, params }, rpc, open = false) {
  const course = String(params.course || ""), dayText = String(params.day || "");
  const m = /^(\d{1,2})(?:\.(en|ko)\.vtt)?$/.exec(dayText);
  if (!/^[A-Za-z0-9-]{2,12}$/.test(course) || !m) return plain(404);
  if (/^(document|iframe)$/.test(request.headers.get("sec-fetch-dest") || "")) return plain(403);   // plays inside the app, not as a page of its own
  if (!env.LECTURES) return plain(503);
  const token = open ? SUPABASE_ANON : readCookie(request);
  if (!token) return plain(401);
  const ok = await mayWatch(token, course, Number(m[1]), rpc);
  if (ok.status !== 200) return plain(ok.status);

  if (m[2]) {
    let cap;
    try { cap = await env.LECTURES.get(ok.file.replace(/\.mp4$/, "." + m[2] + ".vtt")); } catch (e) { return plain(502); }
    if (!cap) return plain(404);
    return new Response(cap.body, { status: 200, headers: { "content-type": "text/vtt; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  }

  const range = parseRange(request.headers.get("range"));
  let obj;
  try { obj = await env.LECTURES.get(ok.file, range ? { range } : undefined); }
  catch (e) { return plain(range ? 416 : 502); }
  if (!obj) return plain(404);

  const headers = new Headers({
    "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, no-store",
    "x-content-type-options": "nosniff", "x-robots-tag": "noindex", etag: obj.httpEtag,
  });
  if (!range) { headers.set("content-length", String(obj.size)); return new Response(obj.body, { status: 200, headers }); }
  const start = "suffix" in range ? Math.max(0, obj.size - range.suffix) : range.offset;
  const length = Math.min(range.length || obj.size, obj.size - start);
  headers.set("content-range", "bytes " + start + "-" + (start + length - 1) + "/" + obj.size);
  headers.set("content-length", String(length));
  return new Response(obj.body, { status: 206, headers });
}
