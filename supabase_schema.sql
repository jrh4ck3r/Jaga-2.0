-- ============================================================================
-- JAGA EMERGENCY PROFILE SYSTEM - SUPABASE DATABASE SCHEMA
-- ============================================================================
-- Copy and paste this script into your Supabase SQL Editor:
-- https://app.supabase.com/project/_/sql/new
-- ============================================================================

-- 1. Create USERS table (Stores registered user accounts)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create PROFILES table (Stores emergency medical profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  blood_type TEXT DEFAULT 'Unknown',
  allergies TEXT DEFAULT '',
  conditions TEXT DEFAULT '',
  medications TEXT DEFAULT '',
  language_preference TEXT DEFAULT 'bm',
  organ_donor BOOLEAN DEFAULT false,
  doctor_contact TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Guarantee unique_user_profile constraint exists on user_id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'unique_user_profile'
  ) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT unique_user_profile UNIQUE (user_id);
  END IF;
END $$;

-- 3. Create EMERGENCY_CONTACTS table (Stores priority emergency contacts)
CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  relationship TEXT DEFAULT '',
  priority_order INT DEFAULT 1
);

-- 4. Create SCANS table (Logs when an emergency QR code is scanned)
CREATE TABLE IF NOT EXISTS public.scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scanned_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address TEXT DEFAULT '127.0.0.1',
  user_agent TEXT DEFAULT '',
  sms_sent BOOLEAN DEFAULT false
);

-- Optimization Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_profile_id ON public.emergency_contacts(profile_id);
CREATE INDEX IF NOT EXISTS idx_scans_profile_id ON public.scans(profile_id);

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- USERS POLICIES
DROP POLICY IF EXISTS "Public users read access" ON public.users;
CREATE POLICY "Public users read access" ON public.users 
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert own record" ON public.users;
CREATE POLICY "Users can insert own record" ON public.users 
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own record" ON public.users;
CREATE POLICY "Users can update own record" ON public.users 
  FOR UPDATE USING (auth.uid() = id);

-- PROFILES POLICIES
DROP POLICY IF EXISTS "Public profile view" ON public.profiles;
CREATE POLICY "Public profile view" ON public.profiles 
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile" ON public.profiles 
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles 
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own profile" ON public.profiles;
CREATE POLICY "Users delete own profile" ON public.profiles 
  FOR DELETE USING (auth.uid() = user_id);

-- EMERGENCY CONTACTS POLICIES
-- NOTE: Emergency contacts are strictly private to the profile owner via public client API.
-- Anyone scanning the QR code triggers the server-side /api/scan endpoint, which uses 
-- SUPABASE_SERVICE_ROLE_KEY to fetch emergency contacts and send SMS alerts securely.
DROP POLICY IF EXISTS "Public emergency contacts view" ON public.emergency_contacts;

DROP POLICY IF EXISTS "Users can view own contacts" ON public.emergency_contacts;
CREATE POLICY "Users can view own contacts" ON public.emergency_contacts 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = emergency_contacts.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Profile owners can insert contacts" ON public.emergency_contacts;
CREATE POLICY "Profile owners can insert contacts" ON public.emergency_contacts 
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = emergency_contacts.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Profile owners can update contacts" ON public.emergency_contacts;
CREATE POLICY "Profile owners can update contacts" ON public.emergency_contacts 
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = emergency_contacts.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Profile owners can delete contacts" ON public.emergency_contacts;
CREATE POLICY "Profile owners can delete contacts" ON public.emergency_contacts 
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = emergency_contacts.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

-- SCANS POLICIES
DROP POLICY IF EXISTS "Public scan log insert" ON public.scans;
CREATE POLICY "Public scan log insert" ON public.scans 
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Profile owner view scans" ON public.scans;
CREATE POLICY "Profile owner view scans" ON public.scans 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = scans.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

-- ============================================================================
-- AUTOMATIC TRIGGERS
-- ============================================================================

-- Auto-update updated_at timestamp on profiles
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create user and profile entry upon Supabase Auth sign-up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, full_name, phone, email)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.phone, ''),
    COALESCE(NEW.email, '')
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (user_id, blood_type, language_preference)
  VALUES (NEW.id, 'Unknown', 'bm')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
