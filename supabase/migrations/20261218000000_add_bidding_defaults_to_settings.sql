-- Add configurable default_starting_bid and min_bid_increment to site_settings,
-- update calculate_next_increment to use site_settings.min_bid_increment,
-- and migrate existing unbid coming_soon/draft/scheduled lots from $0.10 to $0.50.

ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS default_starting_bid NUMERIC(10,2) NOT NULL DEFAULT 0.50,
  ADD COLUMN IF NOT EXISTS min_bid_increment NUMERIC(10,2) NOT NULL DEFAULT 0.50;

UPDATE public.site_settings
SET
  default_starting_bid = 0.50,
  min_bid_increment = 0.50
WHERE id = 'global';

CREATE OR REPLACE FUNCTION public.calculate_next_increment(p_price numeric)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE
    p DECIMAL := COALESCE(p_price, 0);
    v_floor DECIMAL := 0.50;
    v_step DECIMAL;
BEGIN
    SELECT COALESCE(NULLIF(min_bid_increment, 0), 0.50)
    INTO v_floor
    FROM public.site_settings
    WHERE id = 'global';

    IF v_floor IS NULL OR v_floor <= 0 THEN
        v_floor := 0.50;
    END IF;

    IF p < 3 THEN v_step := v_floor;
    ELSIF p < 10 THEN v_step := 1.00;
    ELSIF p < 25 THEN v_step := 2.00;
    ELSIF p < 50 THEN v_step := 2.50;
    ELSIF p < 100 THEN v_step := 5.00;
    ELSIF p < 150 THEN v_step := 7.50;
    ELSIF p < 200 THEN v_step := 10.00;
    ELSIF p < 500 THEN v_step := 15.00;
    ELSIF p < 550 THEN v_step := 25.00;
    ELSIF p < 600 THEN v_step := 30.00;
    ELSIF p < 2000 THEN v_step := 50.00;
    ELSIF p < 30000 THEN v_step := 100.00;
    ELSIF p < 40000 THEN v_step := 300.00;
    ELSIF p < 50000 THEN v_step := 400.00;
    ELSIF p < 100000 THEN v_step := 500.00;
    ELSIF p < 150000 THEN v_step := 1000.00;
    ELSIF p < 200000 THEN v_step := 1500.00;
    ELSIF p < 250000 THEN v_step := 2000.00;
    ELSIF p < 300000 THEN v_step := 2500.00;
    ELSIF p < 350000 THEN v_step := 3000.00;
    ELSE v_step := 3500.00;
    END IF;

    RETURN GREATEST(v_step, v_floor);
END;
$function$;

-- Update existing unbid lots on non-closed events that were still at legacy $0.10
UPDATE public.auctions a
SET
  start_price = 0.50,
  current_price = 0.50,
  min_increment = 0.50
FROM public.auction_events ae
WHERE a.event_id = ae.id
  AND ae.status IN ('draft', 'coming_soon', 'scheduled', 'live')
  AND a.winner_id IS NULL
  AND a.status IN ('draft', 'live')
  AND NOT EXISTS (SELECT 1 FROM public.bids b WHERE b.auction_id = a.id)
  AND a.start_price = 0.10
  AND a.current_price = 0.10;
