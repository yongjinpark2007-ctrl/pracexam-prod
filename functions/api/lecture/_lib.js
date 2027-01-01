// Crash Course lecture videos (boss 2026-12-22): the app plays every day from our own private R2 bucket, YouTube is for public videos only.
// The bucket is bound to the Pages project as LECTURES, so there is no storage key anywhere.
// Who may watch is decided by the database (bootcamp_lecture): same gate as the notes and the questions of the day.
// The Supabase address and the publishable key are the same public values that /app already ships.
export const SUPABASE_URL = "https://ufrhvodruulpgnmudzwh.supabase.co";
export const SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVmcmh2b2RydXVscGdubXVkendoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5OTgyOTYsImV4cCI6MjA5NzU3NDI5Nn0.evW9GggJ2saXHgZah1SRQvSdle7AC5esAnrmpbm5jb8";
export const COOKIE = "px_lec";

const seen = new Map();              // «this member may watch this day», remembered for 5 minutes per server instance
const KEEP_MS = 5 * 60 * 1000;

async function digest(text) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
}
export function looksLikeJwt(t) { return typeof t === "string" && t.length < 3800 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(t); }
export function readCookie(request) {
  const m = (request.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)"));
  return m && looksLikeJwt(m[1]) ? m[1] : "";
}
// returns { status: 200, file } or { status: 401 | 403 | 404 | 502 }
// rpc: bootcamp_lecture for members, lecture_review_film for the two people who review the lectures (boss 2027-01-01)
export async function mayWatch(token, course, day, rpc = "bootcamp_lecture") {
  const key = (await digest(token)) + "|" + rpc + "|" + course + "|" + day, hit = seen.get(key);
  if (hit && hit.until > Date.now()) return { status: 200, file: hit.file };
  let r;
  try {
    r = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + rpc, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: SUPABASE_ANON, authorization: "Bearer " + token },
      body: JSON.stringify({ p_course: course, p_day: day }),
    });
  } catch (e) { return { status: 502 }; }
  if (r.status === 401 || r.status === 403) return { status: 401 };
  if (!r.ok) return { status: 502 };
  const v = await r.json();
  if (!v) return { status: 404 };
  if (v.locked || !/^[\w.-]+\.mp4$/.test(v.file || "")) return { status: 403 };
  if (seen.size > 500) seen.clear();
  seen.set(key, { file: v.file, until: Date.now() + KEEP_MS });
  return { status: 200, file: v.file };
}
export function plain(status, extra) {
  return new Response(null, { status, headers: Object.assign({ "cache-control": "no-store" }, extra || {}) });
}
