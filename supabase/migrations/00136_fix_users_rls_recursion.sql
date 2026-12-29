-- Migration: Fix infinite RLS recursion on users table
-- The policies "Creators can view participants" and "Providers can view participants"
-- on public.users contained direct subqueries back to public.users (to check admin role),
-- causing PostgreSQL error 42P17: infinite recursion detected in policy for relation "users".
-- Fix: Use the SECURITY DEFINER function is_admin() which bypasses RLS on users,
-- and wrap the provider check in a SECURITY DEFINER function too.

-- 1. Create a helper function to check if current user is a provider (SP/ISP)
--    for a given user (participant). Uses SECURITY DEFINER to bypass RLS.
CREATE OR REPLACE FUNCTION public.is_provider_of_user(p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.user_campaigns uc
    JOIN public.campaigns c ON uc.campaign_id = c.id
    WHERE uc.user_id = p_user_id
    AND (
      c.sp_id IN (SELECT id FROM public.sp_profiles WHERE user_id = auth.uid()) OR
      c.isp_id IN (SELECT id FROM public.isp_profiles WHERE user_id = auth.uid())
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Drop the old recursive policies
DROP POLICY IF EXISTS "Creators can view participants" ON public.users;
DROP POLICY IF EXISTS "Providers can view participants" ON public.users;

-- 3. Create a single, non-recursive replacement policy
CREATE POLICY "Providers can view participants" ON public.users FOR SELECT
TO authenticated
USING (
  auth.uid() = id           -- Users can always see themselves (handled elsewhere too, but safe)
  OR is_admin()              -- Admins can see everyone (uses SECURITY DEFINER, no recursion)
  OR is_provider_of_user(id) -- SPs/ISPs can see their campaign participants (SECURITY DEFINER)
);
