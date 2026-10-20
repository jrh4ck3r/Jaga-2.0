-- ============================================================================
-- JAGA EMERGENCY PROFILE SYSTEM - MIGRATION V3 (ADMIN ACCESS & SECURITY GUARD)
-- ============================================================================
-- Copy and paste this script into your Supabase SQL Editor:
-- https://app.supabase.com/project/_/sql/new
-- ============================================================================

-- 1. Add is_admin column to users table (defaults to false)
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

-- Create index for fast admin lookups
CREATE INDEX IF NOT EXISTS idx_users_is_admin ON public.users(is_admin);

-- 2. Security Guard: Prevent non-admin users from escalating themselves to admin
CREATE OR REPLACE FUNCTION public.protect_user_admin_flag()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    -- Allow database owners/superusers (postgres, supabase_admin) and service_role API keys
    IF current_user IN ('postgres', 'service_role', 'supabase_admin', 'dashboard_user')
       OR COALESCE(auth.jwt() ->> 'role', '') = 'service_role' THEN
      RETURN NEW;
    END IF;

    -- For client-initiated requests, require an existing admin session
    IF NOT EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND is_admin = true
    ) THEN
      RAISE EXCEPTION 'Unauthorized: You cannot alter admin privileges.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_protect_user_admin_flag ON public.users;
CREATE TRIGGER trg_protect_user_admin_flag
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_admin_flag();

-- 3. Grant initial admin privileges to specific email (Uncomment and replace with your email)
-- UPDATE public.users SET is_admin = true WHERE email = 'admin@jaga.my';
