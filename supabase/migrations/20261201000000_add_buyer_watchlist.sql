-- Buyer Watchlist table for persisting saved seller listings per buyer organization
CREATE TABLE IF NOT EXISTS public.buyer_watchlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  listing_id uuid NOT NULL REFERENCES public.seller_listings(id) ON DELETE CASCADE,
  added_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, listing_id)
);

CREATE INDEX IF NOT EXISTS idx_buyer_watchlist_org_id ON public.buyer_watchlist(organization_id);
CREATE INDEX IF NOT EXISTS idx_buyer_watchlist_listing_id ON public.buyer_watchlist(listing_id);

ALTER TABLE public.buyer_watchlist ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Org members can view their watchlist" ON public.buyer_watchlist;
CREATE POLICY "Org members can view their watchlist"
  ON public.buyer_watchlist FOR SELECT TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    OR public.is_corporate_or_admin()
  );

DROP POLICY IF EXISTS "Org members can add to their watchlist" ON public.buyer_watchlist;
CREATE POLICY "Org members can add to their watchlist"
  ON public.buyer_watchlist FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    OR public.is_corporate_or_admin()
  );

DROP POLICY IF EXISTS "Org members can remove from their watchlist" ON public.buyer_watchlist;
CREATE POLICY "Org members can remove from their watchlist"
  ON public.buyer_watchlist FOR DELETE TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    OR public.is_corporate_or_admin()
  );
