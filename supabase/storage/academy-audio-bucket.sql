/* ============================================================================
   STORAGE BUCKET: academy-audio

   NOT a migration. Apply this by hand (Supabase SQL editor or the connector)
   BEFORE lesson audio is uploaded, or signed URL playback will fail with
   "Bucket not found".

   Private bucket. public = false. Playback is a short-lived signed URL from
   GET /api/lessons/[lessonId]/audio-url after the server gate. Never hotlink
   a public object URL.

   Trimmed MP3s are prepared separately and uploaded only after launch
   approval. Path pattern: master-sales-series/CL-NNN.mp3
   ============================================================================ */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'academy-audio',
  'academy-audio',
  false,
  134217728,
  array['audio/mpeg']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

/* ---------- RLS on storage.objects ----------

   No public or authenticated SELECT policy. The audio-url route signs with
   the service role after auth and the lesson gate.

   Writes are service role only. Members never upload into this bucket.
   Drop any leftover public-read policy if this file is re-applied.
   -------------------------------------------- */

drop policy if exists "academy_audio_public_read" on storage.objects;
