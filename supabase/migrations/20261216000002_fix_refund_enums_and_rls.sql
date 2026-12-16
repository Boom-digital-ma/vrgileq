-- Migration: Fix refunding enum values & missing admin RLS policies on sale_items
-- 1. Add 'refunding' to sale_status and sale_item_status so atomic refund claim works
ALTER TYPE public.sale_status ADD VALUE IF NOT EXISTS 'refunding';
ALTER TYPE public.sale_item_status ADD VALUE IF NOT EXISTS 'refunding';

-- 2. Add admin INSERT / UPDATE / DELETE RLS policies on sale_items (previously SELECT only!)
DROP POLICY IF EXISTS "policy_sale_items_insert" ON public.sale_items;
CREATE POLICY "policy_sale_items_insert" ON public.sale_items
FOR INSERT TO authenticated
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "policy_sale_items_update" ON public.sale_items;
CREATE POLICY "policy_sale_items_update" ON public.sale_items
FOR UPDATE TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "policy_sale_items_delete" ON public.sale_items;
CREATE POLICY "policy_sale_items_delete" ON public.sale_items
FOR DELETE TO authenticated
USING (public.is_admin());
