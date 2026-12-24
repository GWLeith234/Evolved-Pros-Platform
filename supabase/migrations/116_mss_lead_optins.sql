-- 116: Master Sales Series lead opt-ins.
--
-- Writes go through the service role only. RLS is on, with no anon or
-- authenticated policies, so a browser client cannot read or insert rows.

CREATE TABLE IF NOT EXISTS public.mss_lead_optins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id),
  name text,
  email text,
  company text,
  role_type text CHECK (role_type IN (
    'individual_seller',
    'sales_leader',
    'agency_owner',
    'founder',
    'other'
  )),
  team_size text CHECK (team_size IN ('solo', '2_10', '11_50', '51_plus')),
  note text,
  consent boolean NOT NULL DEFAULT false,
  consent_text text,
  consented_at timestamptz,
  qualified boolean NOT NULL DEFAULT false,
  source_placement text,
  source_content_id text,
  utm jsonb,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.mss_lead_optins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mss_lead_optins FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.mss_lead_optins TO service_role;

CREATE INDEX IF NOT EXISTS mss_lead_optins_created_at_idx
  ON public.mss_lead_optins (created_at DESC);

CREATE INDEX IF NOT EXISTS mss_lead_optins_email_idx
  ON public.mss_lead_optins (lower(email));

NOTIFY pgrst, 'reload schema';
