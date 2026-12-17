-- Restrict public visibility of draft auction events and any lots belonging to draft events.
-- Admins retain full visibility via public.is_admin() for dashboard management and preview mode.

DROP POLICY IF EXISTS "policy_events_select" ON public.auction_events;
CREATE POLICY "policy_events_select"
  ON public.auction_events
  FOR SELECT
  TO public
  USING (
    status <> 'draft'
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "policy_auctions_select" ON public.auctions;
DROP POLICY IF EXISTS "Logistics can view auctions" ON public.auctions;
CREATE POLICY "policy_auctions_select"
  ON public.auctions
  FOR SELECT
  TO public
  USING (
    public.is_admin()
    OR (
      status <> 'draft'
      AND (
        event_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.auction_events ae
          WHERE ae.id = auctions.event_id
            AND ae.status <> 'draft'
        )
      )
    )
  );
