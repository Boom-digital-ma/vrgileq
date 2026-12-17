-- Migration: Add display_order to auctions for flexible catalog & closing sequencing
-- Keeps lot_number intact for physical warehouse stickers & ManyFastScan image matching,
-- while allowing Smart Mix (High/Mid/Low retail + anti-similar spacing) and manual reordering.

ALTER TABLE public.auctions
ADD COLUMN IF NOT EXISTS display_order INTEGER;

-- Backfill existing lots with their current lot_number so existing ordering is preserved
UPDATE public.auctions
SET display_order = lot_number
WHERE display_order IS NULL
  AND lot_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auctions_event_display_order
ON public.auctions (event_id, display_order ASC NULLS LAST, lot_number ASC);
