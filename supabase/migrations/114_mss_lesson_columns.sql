-- 114: Master Sales Series lesson columns.
--
-- Additive and idempotent. Adds nullable playback and copy columns used by
-- /academy/master-sales-series. Body and playback columns are revoked from
-- authenticated, matching 084 and 085: PostgREST cannot return them, and
-- app routes read through service_role after the server gate.
--
-- courses.pillar_number stays UNIQUE NOT NULL (001). This migration does
-- not change that constraint. The series course uses reserved 100.

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS audio_path text;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS required_tier text;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS playbook jsonb;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS evolved_update text;

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS worksheet_path text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'lessons_required_tier_check'
      AND conrelid = 'public.lessons'::regclass
  ) THEN
    ALTER TABLE public.lessons
      ADD CONSTRAINT lessons_required_tier_check
      CHECK (required_tier IS NULL OR required_tier IN ('community', 'vip', 'pro'));
  END IF;
END
$$;

-- Catalog column: lock badges can read required_tier. Body and playback
-- stay off authenticated SELECT.
GRANT SELECT (required_tier) ON public.lessons TO anon, authenticated;

DO $$
DECLARE
  col text;
BEGIN
  FOREACH col IN ARRAY ARRAY[
    'audio_path',
    'playbook',
    'evolved_update',
    'worksheet_path'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'lessons'
        AND column_name = col
    ) THEN
      EXECUTE format(
        'REVOKE SELECT (%I) ON public.lessons FROM PUBLIC, anon, authenticated',
        col
      );
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';
