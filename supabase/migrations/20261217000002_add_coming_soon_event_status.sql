-- Add 'coming_soon' to public.event_status enum and ensure the closing/opening cron
-- never auto-opens 'coming_soon' events and never auto-closes lots belonging to non-live events.

ALTER TYPE public.event_status ADD VALUE IF NOT EXISTS 'coming_soon' AFTER 'draft';

CREATE OR REPLACE FUNCTION public.check_and_open_and_close_events()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_auction RECORD;
  v_url TEXT;
  v_key TEXT;
BEGIN
  -- Get credentials once to avoid repetitive vault queries
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'SUPABASE_URL';
  SELECT decrypted_secret INTO v_key FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY';

  -- 1. Open ONLY scheduled events that should be live (never 'draft' or 'coming_soon')
  UPDATE auction_events
  SET status = 'live', updated_at = now()
  WHERE status = 'scheduled'
  AND start_at <= now();

  -- 2. Find expired auctions that are still 'live' AND belong to a 'live' event
  FOR v_auction IN
    SELECT a.id
    FROM auctions a
    JOIN auction_events ae ON ae.id = a.event_id
    WHERE a.status = 'live'
    AND ae.status = 'live'
    AND a.ends_at <= now()
  LOOP
    -- Call Edge Function to close the auction
    PERFORM net.http_post(
      url := v_url || '/functions/v1/close-auction',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_key,
        'apikey', v_key
      ),
      body := jsonb_build_object('auction_id', v_auction.id)
    );
  END LOOP;

  -- 3. Close live events where all associated auctions are finished
  UPDATE auction_events ae
  SET status = 'closed', updated_at = now()
  WHERE ae.status = 'live'
  AND ae.ends_at <= now()
  AND NOT EXISTS (
    SELECT 1 FROM auctions a
    WHERE a.event_id = ae.id
    AND a.status = 'live'
  )
  AND EXISTS (
    SELECT 1 FROM auctions a WHERE a.event_id = ae.id
  );
END;
$function$;
