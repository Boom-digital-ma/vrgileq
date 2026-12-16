-- Migration: Hybrid safe & force delete for auction events
-- Allows standard deletion when an event has no invoices (sales),
-- and atomic force deletion (event + lots + sales + sale_items) when explicitly confirmed by an admin.

CREATE OR REPLACE FUNCTION public.delete_auction_event(
    p_event_id UUID,
    p_force BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_is_admin BOOLEAN := FALSE;
    v_sales_count INTEGER := 0;
    v_paid_sales_count INTEGER := 0;
    v_total_revenue NUMERIC := 0;
    v_deleted_sales INTEGER := 0;
    v_auction_ids UUID[];
    v_slot_ids UUID[];
    v_sale_ids UUID[];
BEGIN
    -- 1. Authorization: allow service_role or authenticated admin
    IF COALESCE(auth.role(), '') <> 'service_role' THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.profiles
            WHERE id = auth.uid() AND role = 'admin'
        ) INTO v_is_admin;

        IF NOT v_is_admin THEN
            RAISE EXCEPTION 'Unauthorized: admin access required';
        END IF;
    END IF;

    -- 2. Lock and verify event exists
    PERFORM 1
    FROM public.auction_events
    WHERE id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Event not found'
        );
    END IF;

    -- 3. Collect all related auction IDs and pickup slot IDs
    SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
    INTO v_auction_ids
    FROM public.auctions
    WHERE event_id = p_event_id;

    SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
    INTO v_slot_ids
    FROM public.pickup_slots
    WHERE event_id = p_event_id;

    -- 4. Find all sales linked directly to this event, its auctions, or via sale_items
    SELECT COALESCE(array_agg(DISTINCT s.id), ARRAY[]::UUID[])
    INTO v_sale_ids
    FROM public.sales s
    WHERE s.event_id = p_event_id
       OR (array_length(v_auction_ids, 1) IS NOT NULL AND s.auction_id = ANY(v_auction_ids))
       OR EXISTS (
           SELECT 1
           FROM public.sale_items si
           WHERE si.sale_id = s.id
             AND array_length(v_auction_ids, 1) IS NOT NULL
             AND si.auction_id = ANY(v_auction_ids)
       );

    SELECT
        COUNT(*)::INTEGER,
        COUNT(*) FILTER (WHERE status = 'paid')::INTEGER,
        COALESCE(SUM(total_amount) FILTER (WHERE status = 'paid'), 0)
    INTO v_sales_count, v_paid_sales_count, v_total_revenue
    FROM public.sales
    WHERE id = ANY(v_sale_ids);

    -- 5. Hybrid rule: block normal deletion if invoices exist
    IF v_sales_count > 0 AND NOT p_force THEN
        RETURN jsonb_build_object(
            'success', false,
            'blocked', true,
            'salesCount', v_sales_count,
            'paidSalesCount', v_paid_sales_count,
            'totalRevenue', v_total_revenue,
            'error', format(
                'Cannot delete event with %s associated invoice(s). Use Force Delete to permanently remove both the event and its invoices.',
                v_sales_count
            )
        );
    END IF;

    -- 6. Force delete: remove associated sale_items and sales atomically
    IF p_force THEN
        IF array_length(v_auction_ids, 1) IS NOT NULL OR array_length(v_sale_ids, 1) IS NOT NULL THEN
            DELETE FROM public.sale_items
            WHERE (array_length(v_auction_ids, 1) IS NOT NULL AND auction_id = ANY(v_auction_ids))
               OR (array_length(v_sale_ids, 1) IS NOT NULL AND sale_id = ANY(v_sale_ids));
        END IF;

        IF array_length(v_sale_ids, 1) IS NOT NULL THEN
            DELETE FROM public.sales
            WHERE id = ANY(v_sale_ids);
            GET DIAGNOSTICS v_deleted_sales = ROW_COUNT;
        END IF;
    END IF;

    -- 7. Detach any stray sales referencing this event's pickup slots
    IF array_length(v_slot_ids, 1) IS NOT NULL THEN
        UPDATE public.sales
        SET pickup_slot_id = NULL
        WHERE pickup_slot_id = ANY(v_slot_ids);
    END IF;

    -- 8. Delete the event (cascades auctions, auction_images, bids, watchlist,
    --    notifications, pickup_slots, event_registrations, event_reminders)
    DELETE FROM public.auction_events
    WHERE id = p_event_id;

    RETURN jsonb_build_object(
        'success', true,
        'deletedSales', v_deleted_sales
    );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_auction_event(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_auction_event(UUID, BOOLEAN) TO authenticated, service_role;
