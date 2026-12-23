// POST /api/lecture/session — a <video> tag cannot send the sign-in header, so the app hands its sign-in token over once and
// gets it back as a cookie that page scripts cannot read and that is only sent to /api/lecture.
import { COOKIE, looksLikeJwt, plain } from "./_lib.js";

export async function onRequestPost({ request }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return plain(403);
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!looksLikeJwt(token)) return plain(401);
  return plain(204, { "set-cookie": COOKIE + "=" + token + "; Path=/api/lecture; Max-Age=3600; HttpOnly; Secure; SameSite=Strict" });
}
