-- Add SEO-friendly unique slugs to auction_events and auctions
-- Legacy UUID URLs continue to work via automatic 301 permanent redirects in Next.js.

-- 1. Helper: deterministic ASCII URL slugify
CREATE OR REPLACE FUNCTION public.slugify_text(input TEXT, max_len INTEGER DEFAULT 70)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  cleaned TEXT;
BEGIN
  cleaned := lower(coalesce(input, ''));
  cleaned := translate(
    cleaned,
    'áàâäãåéèêëíìîïóòôöõúùûüýÿñç',
    'aaaaaaeeeeiiiiooooouuuuyync'
  );
  cleaned := regexp_replace(cleaned, '[^a-z0-9]+', '-', 'g');
  cleaned := trim(both '-' from cleaned);
  IF length(cleaned) > max_len THEN
    cleaned := left(cleaned, max_len);
    cleaned := trim(both '-' from cleaned);
  END IF;
  RETURN cleaned;
END;
$$;

-- 2. Add slug columns
ALTER TABLE public.auction_events
  ADD COLUMN IF NOT EXISTS slug TEXT;

ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS slug TEXT;

-- 3. Trigger function for auction_events.slug
CREATE OR REPLACE FUNCTION public.set_auction_event_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  base_slug TEXT;
  candidate TEXT;
  suffix INTEGER := 2;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.slug IS NOT DISTINCT FROM OLD.slug AND NEW.slug IS NOT NULL AND btrim(NEW.slug) <> '' THEN
    RETURN NEW;
  END IF;

  IF NEW.slug IS NOT NULL AND btrim(NEW.slug) <> '' THEN
    base_slug := public.slugify_text(NEW.slug, 70);
  ELSE
    base_slug := public.slugify_text(NEW.title, 70);
  END IF;

  IF base_slug = '' THEN
    base_slug := 'event';
  END IF;

  candidate := base_slug;
  WHILE EXISTS (
    SELECT 1 FROM public.auction_events
    WHERE slug = candidate AND id IS DISTINCT FROM NEW.id
  ) LOOP
    candidate := base_slug || '-' || suffix::TEXT;
    suffix := suffix + 1;
  END LOOP;

  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

-- 4. Trigger function for auctions.slug
CREATE OR REPLACE FUNCTION public.set_auction_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  title_part TEXT;
  base_slug TEXT;
  candidate TEXT;
  suffix INTEGER := 2;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.slug IS NOT DISTINCT FROM OLD.slug AND NEW.slug IS NOT NULL AND btrim(NEW.slug) <> '' THEN
    RETURN NEW;
  END IF;

  IF NEW.slug IS NOT NULL AND btrim(NEW.slug) <> '' THEN
    base_slug := public.slugify_text(NEW.slug, 75);
  ELSE
    title_part := public.slugify_text(NEW.title, 55);
    IF title_part = '' THEN
      title_part := 'lot';
    END IF;
    IF NEW.lot_number IS NOT NULL THEN
      base_slug := title_part || '-lot-' || NEW.lot_number::TEXT;
    ELSE
      base_slug := title_part;
    END IF;
  END IF;

  IF base_slug = '' THEN
    base_slug := 'lot';
  END IF;

  candidate := base_slug;
  WHILE EXISTS (
    SELECT 1 FROM public.auctions
    WHERE slug = candidate AND id IS DISTINCT FROM NEW.id
  ) LOOP
    candidate := base_slug || '-' || suffix::TEXT;
    suffix := suffix + 1;
  END LOOP;

  NEW.slug := candidate;
  RETURN NEW;
END;
$$;

-- 5. Attach triggers
DROP TRIGGER IF EXISTS trg_set_auction_event_slug ON public.auction_events;
CREATE TRIGGER trg_set_auction_event_slug
BEFORE INSERT OR UPDATE ON public.auction_events
FOR EACH ROW
EXECUTE FUNCTION public.set_auction_event_slug();

DROP TRIGGER IF EXISTS trg_set_auction_slug ON public.auctions;
CREATE TRIGGER trg_set_auction_slug
BEFORE INSERT OR UPDATE ON public.auctions
FOR EACH ROW
EXECUTE FUNCTION public.set_auction_slug();

-- 6. Deterministic backfill for existing rows (oldest first keeps cleanest slugs)
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT id FROM public.auction_events
    WHERE slug IS NULL OR btrim(slug) = ''
    ORDER BY created_at ASC NULLS LAST, id ASC
  LOOP
    UPDATE public.auction_events SET slug = '' WHERE id = rec.id;
  END LOOP;

  FOR rec IN
    SELECT id FROM public.auctions
    WHERE slug IS NULL OR btrim(slug) = ''
    ORDER BY created_at ASC NULLS LAST, lot_number ASC NULLS LAST, id ASC
  LOOP
    UPDATE public.auctions SET slug = '' WHERE id = rec.id;
  END LOOP;
END;
$$;

-- 7. Enforce NOT NULL + UNIQUE indexes
ALTER TABLE public.auction_events
  ALTER COLUMN slug SET NOT NULL;

ALTER TABLE public.auctions
  ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS auction_events_slug_uidx
  ON public.auction_events (slug);

CREATE UNIQUE INDEX IF NOT EXISTS auctions_slug_uidx
  ON public.auctions (slug);
