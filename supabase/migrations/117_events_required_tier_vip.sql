-- 117: events.required_tier may be community, vip, or pro.
--
-- The original events CHECK allowed only community and pro, so a VIP-gated
-- session could not be stored. This expands the constraint. Idempotent:
-- DROP CONSTRAINT IF EXISTS, then ADD CONSTRAINT.
--
-- No seed rows. No calendar writes.

ALTER TABLE public.events
  DROP CONSTRAINT IF EXISTS events_required_tier_check;

ALTER TABLE public.events
  ADD CONSTRAINT events_required_tier_check
  CHECK (required_tier IS NULL OR required_tier IN ('community', 'vip', 'pro'));

COMMENT ON COLUMN public.events.required_tier IS
  'community opens to every member. vip opens to VIP and The Evolved Pros 99. pro opens to The Evolved Pros 99 only.';

NOTIFY pgrst, 'reload schema';
