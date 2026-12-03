-- Migration: Allow cross-organization profile overview reads (Seller & Buyer Organization Overviews)
-- Uses SECURITY DEFINER helper functions to avoid RLS recursion between user_profiles, organizations, and seller_listings.

CREATE OR REPLACE FUNCTION public.can_view_counterparty_org(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    target_org_id IS NOT NULL
    AND (
      target_org_id = public.current_user_org_id()
      OR public.is_corporate_or_admin()
      OR EXISTS (
        SELECT 1
        FROM public.seller_listings sl
        WHERE sl.organization_id = target_org_id
          AND sl.status = 'Active'
      )
      OR EXISTS (
        SELECT 1
        FROM public.nda_requests nr
        WHERE (nr.buyer_org_id = target_org_id AND nr.seller_org_id = public.current_user_org_id())
           OR (nr.seller_org_id = target_org_id AND nr.buyer_org_id = public.current_user_org_id())
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_view_buyer_org_criteria(target_org_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    target_org_id IS NOT NULL
    AND (
      public.is_corporate_or_admin()
      OR EXISTS (
        SELECT 1
        FROM public.nda_requests nr
        WHERE nr.buyer_org_id = target_org_id
          AND nr.seller_org_id = public.current_user_org_id()
      )
    );
$$;

-- 1. Allow sellers to view non-archived buyer_criteria for NDA-linked buyer organizations (plus corporate/admin).
DROP POLICY IF EXISTS "Sellers can view active criteria of NDA-linked buyers" ON public.buyer_criteria;
CREATE POLICY "Sellers can view active criteria of NDA-linked buyers"
ON public.buyer_criteria
FOR SELECT
TO authenticated
USING (
  archived = false
  AND public.can_view_buyer_org_criteria(organization_id)
);

-- 2. Allow authenticated users to view counterparty organizations without RLS recursion.
DROP POLICY IF EXISTS "Authenticated users can view counterparty organizations" ON public.organizations;
CREATE POLICY "Authenticated users can view counterparty organizations"
ON public.organizations
FOR SELECT
TO authenticated
USING (
  public.can_view_counterparty_org(id)
);

-- 3. Allow authenticated users to view team members of counterparty organizations without RLS recursion.
DROP POLICY IF EXISTS "Authenticated users can view counterparty org members" ON public.user_profiles;
CREATE POLICY "Authenticated users can view counterparty org members"
ON public.user_profiles
FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR public.can_view_counterparty_org(organization_id)
);
