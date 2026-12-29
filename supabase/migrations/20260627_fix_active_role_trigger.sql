-- Migration: 20260627_fix_active_role_trigger.sql
-- Description: Updates the handle_new_user trigger to properly set active_role based on the assigned role on sign-up.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    v_role public.user_role;
    v_account_type TEXT;
    v_referral_code TEXT;
    v_display_name TEXT;
BEGIN
    -- 1. Determine the role safely
    BEGIN
        v_role := (new.raw_user_meta_data->>'role')::public.user_role;
    EXCEPTION WHEN OTHERS THEN
        v_role := NULL;
    END;
    
    v_account_type := new.raw_user_meta_data->>'account_type';

    IF v_role IS NULL THEN
        IF v_account_type = 'store' THEN
            v_role := 'store'::public.user_role;
        ELSIF v_account_type = 'influencer' THEN
            v_role := 'influencer'::public.user_role;
        ELSE
            v_role := 'user'::public.user_role;
        END IF;
    END IF;

    -- 2. Generate a unique referral code
    v_referral_code := 'NR-' || UPPER(RIGHT(REPLACE(new.id::text, '-', ''), 8));
    v_display_name := COALESCE(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1));

    -- 3. Insert into public.users
    INSERT INTO public.users (
        id, 
        email, 
        display_name, 
        role, 
        active_role,
        referral_code,
        is_influencer
    )
    VALUES (
        new.id,
        new.email,
        v_display_name,
        v_role,
        v_role::TEXT, -- Fix: Set active_role to the user's initial role
        v_referral_code,
        (v_role = 'influencer'::public.user_role)
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        display_name = COALESCE(public.users.display_name, EXCLUDED.display_name),
        role = EXCLUDED.role,
        active_role = EXCLUDED.active_role,
        is_influencer = EXCLUDED.is_influencer;
    
    -- 4. Create an empty wallet for the user automatically
    INSERT INTO public.wallets (user_id)
    VALUES (new.id)
    ON CONFLICT (user_id) DO NOTHING;

    -- 5. Create role-specific profiles
    IF v_role = 'sp' THEN
        INSERT INTO public.sp_profiles (user_id, company_name)
        VALUES (new.id, COALESCE(new.raw_user_meta_data->>'company_name', v_display_name, 'New SP'))
        ON CONFLICT (user_id) DO NOTHING;
    ELSIF v_role = 'isp' THEN
        INSERT INTO public.isp_profiles (user_id, isp_name)
        VALUES (new.id, COALESCE(new.raw_user_meta_data->>'isp_name', v_display_name, 'New ISP'))
        ON CONFLICT (user_id) DO NOTHING;
    ELSIF v_role = 'store' THEN
        INSERT INTO public.store_profiles (user_id, store_name)
        VALUES (new.id, COALESCE(new.raw_user_meta_data->>'store_name', v_display_name, 'New Store'))
        ON CONFLICT (user_id) DO NOTHING;
    ELSIF v_role = 'influencer' THEN
        INSERT INTO public.influencer_profiles (user_id, display_name)
        VALUES (new.id, v_display_name)
        ON CONFLICT (user_id) DO NOTHING;
    ELSE
        -- Normal user profile
        INSERT INTO public.profiles (id, display_name)
        VALUES (new.id, v_display_name)
        ON CONFLICT (id) DO NOTHING;
    END IF;
    
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Fallback: return new so the user is at least created in auth.users
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
