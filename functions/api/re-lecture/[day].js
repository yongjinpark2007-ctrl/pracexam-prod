// GET /api/re-lecture/1 — a real estate lecture that is open to everybody (page /re/lectures, no sign-in).
// The database decides which films are open (re_lecture_open, column re_lectures.public_at); all others answer 404.
import { serve } from "../lecture/_serve.js";

export const onRequestGet = ({ request, env, params }) => serve({ request, env, params: { course: "RE", day: params.day } }, "re_lecture_open", true);
