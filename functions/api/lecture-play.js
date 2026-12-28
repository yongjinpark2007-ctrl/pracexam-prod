// POST /api/lecture-play — counts one play of a PUBLIC lecture video (Part 3, Day 0-7) on the homepage (boss 2026-12-28).
// It passes on four things only: course, day, page language and how far (start, half, end). Nothing about the visitor is read, kept or passed on.
import { SUPABASE_URL, SUPABASE_ANON, plain } from "./lecture/_lib.js";

export async function onRequestPost({ request }) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return plain(403);
  let b;
  try { const t = await request.text(); if (t.length > 200) return plain(400); b = JSON.parse(t); } catch (e) { return plain(400); }
  if (!b || b.course !== "EA-P3" || !Number.isInteger(b.day) || b.day < 0 || b.day > 7 || !/^(en|ko)$/.test(b.lang) || !/^(start|half|end)$/.test(b.step)) return plain(400);
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/lecture_public_play_add", {
      method: "POST", headers: { "content-type": "application/json", apikey: SUPABASE_ANON, authorization: "Bearer " + SUPABASE_ANON },
      body: JSON.stringify({ p_course: b.course, p_day: b.day, p_lang: b.lang, p_step: b.step }),
    });
    return plain(r.ok ? 204 : 502);
  } catch (e) { return plain(502); }
}
