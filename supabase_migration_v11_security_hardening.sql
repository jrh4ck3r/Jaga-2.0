-- ==============================================================================
-- MIGRATION V11: SECURITY HARDENING - RLS LOCKDOWN & ORG ACCESS CODES
-- ==============================================================================

-- 1. PROFILES RLS LOCKDOWN
-- Drop public read access policy
DROP POLICY IF EXISTS "Public profile view" ON public.profiles;

-- Create owner-only SELECT policy
-- A profile is readable only by the user who owns it, resolving ownership
-- through users.id = auth.uid() OR users.auth_user_id = auth.uid()
DROP POLICY IF EXISTS "Users view own profiles" ON public.profiles;
CREATE POLICY "Users view own profiles"
ON public.profiles
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.users
    WHERE public.users.id = public.profiles.user_id
      AND (public.users.id = auth.uid() OR public.users.auth_user_id = auth.uid())
  )
);

-- 2. USERS RLS LOCKDOWN
-- Drop public users read access policy
DROP POLICY IF EXISTS "Public users read access" ON public.users;

-- Create owner-only SELECT policy
DROP POLICY IF EXISTS "Users can view own user record" ON public.users;
CREATE POLICY "Users can view own user record"
ON public.users
FOR SELECT
USING (
  auth.uid() = id OR auth.uid() = auth_user_id
);

-- 3. SCANS RLS LOCKDOWN
-- Drop public scan log insert policy. Scans are written strictly by POST /api/scan
-- using the server service role key.
DROP POLICY IF EXISTS "Public scan log insert" ON public.scans;

-- 4. UPDATE SIGNUP TRIGGER (handle_new_user)
-- Explicitly populate auth_user_id = NEW.id so that users.id and users.auth_user_id match.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, auth_user_id, full_name, phone, email)
  VALUES (
    NEW.id,
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.phone, ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO UPDATE SET
    auth_user_id = EXCLUDED.auth_user_id;

  -- Create initial 'Me' profile if none exists for this user
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE user_id = NEW.id AND deleted_at IS NULL
  ) THEN
    INSERT INTO public.profiles (
      user_id, 
      profile_label, 
      blood_type, 
      language_preference, 
      is_hidden, 
      visible_fields
    ) VALUES (
      NEW.id, 
      'Me', 
      'Unknown', 
      'bm', 
      false, 
      '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": true, "contacts": true}'::jsonb
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. B2B ORGANIZATIONS FIELD ACCESS CODE (STEP 5)
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS field_access_code TEXT;

-- Backfill any existing organizations with a unique 6-character access code
UPDATE public.organizations 
SET field_access_code = UPPER(SUBSTRING(MD5(RANDOM()::TEXT || id::TEXT) FROM 1 FOR 6)) 
WHERE field_access_code IS NULL;

-- Default for future organizations
ALTER TABLE public.organizations 
ALTER COLUMN field_access_code SET DEFAULT UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 6));
