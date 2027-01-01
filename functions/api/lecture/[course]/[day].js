// GET /api/lecture/EA-P3/1        — streams one lecture from the private bucket, in the pieces the player asks for (seeking works).
// GET /api/lecture/EA-P3/1.en.vtt — its captions: the file ea-p3-day01.en.vtt next to ea-p3-day01.mp4 (404 = no captions yet).
import { serve } from "../_serve.js";

export const onRequestGet = (context) => serve(context, "bootcamp_lecture");
