-- Email Campaigns Studio & Imported CSV Marketing Contacts
-- Strict admin-only RLS policies.

-- 1. email_campaigns table (drafts, scheduled, sent history)
CREATE TABLE IF NOT EXISTS public.email_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT,
  audience TEXT NOT NULL DEFAULT 'all',
  audience_meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  subject TEXT NOT NULL,
  eyebrow TEXT,
  headline TEXT NOT NULL,
  body TEXT NOT NULL,
  cta_label TEXT,
  cta_url TEXT,
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'scheduled', 'sent', 'partial', 'failed')),
  scheduled_at TIMESTAMPTZ,
  total_recipients INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS email_campaigns_created_at_idx
  ON public.email_campaigns (created_at DESC);

CREATE INDEX IF NOT EXISTS email_campaigns_status_idx
  ON public.email_campaigns (status);

-- 2. marketing_contacts table (imported CSV/Excel leads, comparable against profiles)
CREATE TABLE IF NOT EXISTS public.marketing_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  full_name TEXT,
  phone TEXT,
  address_line TEXT,
  city TEXT,
  state TEXT,
  zip_code TEXT,
  source_tag TEXT,
  converted_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  converted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS marketing_contacts_email_lower_uidx
  ON public.marketing_contacts (lower(email));

CREATE INDEX IF NOT EXISTS marketing_contacts_source_tag_idx
  ON public.marketing_contacts (source_tag);

-- 3. Enable RLS
ALTER TABLE public.email_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_contacts ENABLE ROW LEVEL SECURITY;

-- 4. Strict Admin-only Policies
DROP POLICY IF EXISTS "Admins manage email_campaigns" ON public.email_campaigns;
CREATE POLICY "Admins manage email_campaigns"
  ON public.email_campaigns
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins manage marketing_contacts" ON public.marketing_contacts;
CREATE POLICY "Admins manage marketing_contacts"
  ON public.marketing_contacts
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
