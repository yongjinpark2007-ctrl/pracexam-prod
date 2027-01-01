// GET /api/lecture/review/RE/1, /api/lecture/review/EA-P1/42 — the same films for the review page (/review/lectures), also those that members cannot see yet.
// The database lets only the administrator and the listed reviewer through (lecture_review_film).
import { serve } from "../../_serve.js";

export const onRequestGet = (context) => serve(context, "lecture_review_film");
