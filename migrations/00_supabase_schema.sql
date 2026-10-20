-- ============================================================================
-- JAGA EMERGENCY MEDICAL IDENTITY PLATFORM - COMPLETE PRODUCTION SCHEMA
-- ============================================================================
-- Single-source-of-truth database schema with hardened Row Level Security (RLS)
-- Can be run in the Supabase SQL Editor: https://app.supabase.com/project/_/sql/new
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABLES DEFINITION
-- ============================================================================

-- USERS TABLE (Linked 1:1 with Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  is_admin BOOLEAN NOT NULL DEFAULT false,
  pdpa_consent_at TIMESTAMPTZ,
  pdpa_consent_version TEXT DEFAULT '1.0',
  pdpa_consent_lang TEXT DEFAULT 'bm',
  emergency_contact_consent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- USER CONSENTS AUDIT TABLE (Stores timestamped legal consent records for PDPA compliance)
CREATE TABLE IF NOT EXISTS public.user_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL,
  consent_version TEXT NOT NULL DEFAULT '1.0',
  language TEXT NOT NULL DEFAULT 'bm',
  ip_address TEXT DEFAULT '',
  user_agent TEXT DEFAULT '',
  consented_at TIMESTAMPTZ DEFAULT NOW()
);

-- PROFILES TABLE (Stores emergency medical information linked to user - supports multiple family profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  profile_label TEXT NOT NULL DEFAULT 'Me',
  blood_type TEXT DEFAULT 'Unknown',
  allergies TEXT DEFAULT '',
  conditions TEXT DEFAULT '',
  medications TEXT DEFAULT '',
  language_preference TEXT DEFAULT 'bm',
  organ_donor BOOLEAN DEFAULT false,
  doctor_contact TEXT DEFAULT '',
  medical_insurance_provider TEXT DEFAULT NULL,
  medical_insurance_policy_number TEXT DEFAULT NULL,
  medical_insurance_hotline TEXT DEFAULT NULL,
  vehicle_insurance_provider TEXT DEFAULT NULL,
  vehicle_insurance_policy_number TEXT DEFAULT NULL,
  vehicle_insurance_hotline TEXT DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  visible_fields JSONB NOT NULL DEFAULT '{"blood_type": true, "allergies": true, "conditions": true, "medications": true, "organ_donor": true, "contacts": true, "medical_insurance": false, "vehicle_insurance": false}'::jsonb,
  deleted_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_user_id_deleted ON public.profiles(user_id, deleted_at);

-- EMERGENCY CONTACTS TABLE (Priority contacts with tap-to-call)
CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  relationship TEXT DEFAULT '',
  priority_order INT DEFAULT 1
);

-- SCANS TABLE (Logs QR scans with timestamps and opt-in GPS coordinates)
CREATE TABLE IF NOT EXISTS public.scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scanned_at TIMESTAMPTZ DEFAULT NOW(),
  ip_address TEXT DEFAULT '127.0.0.1',
  user_agent TEXT DEFAULT '',
  sms_sent BOOLEAN DEFAULT false,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  location_shared BOOLEAN DEFAULT false,
  email_sent BOOLEAN DEFAULT false
);

-- ORDERS TABLE (Shop purchases for physical QR stickers)
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  quantity INT NOT NULL DEFAULT 1,
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  total_price NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'delivered', 'cancelled')),
  shipping_address TEXT DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'website' CHECK (channel IN ('website', 'Shopee', 'TikTok', 'direct')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- STICKERS TABLE (Physical QR stickers with cryptographic PIN activation)
CREATE TABLE IF NOT EXISTS public.stickers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pin TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (status IN ('unclaimed', 'activated', 'disabled')),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- SUBSCRIPTIONS TABLE (User emergency alert protection subscription state)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled')),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  past_due_since TIMESTAMPTZ DEFAULT NULL,
  profile_count INT NOT NULL DEFAULT 1,
  monthly_amount NUMERIC(10, 2) NOT NULL DEFAULT 3.99,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- 2. PERFORMANCE INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_users_is_admin ON public.users(is_admin);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_profile_id ON public.emergency_contacts(profile_id);
CREATE INDEX IF NOT EXISTS idx_scans_profile_id ON public.scans(profile_id);
CREATE INDEX IF NOT EXISTS idx_scans_scanned_at ON public.scans(scanned_at);
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_stickers_pin ON public.stickers(pin);
CREATE INDEX IF NOT EXISTS idx_stickers_profile_id ON public.stickers(profile_id);
CREATE INDEX IF NOT EXISTS idx_stickers_status ON public.stickers(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);

-- ============================================================================
-- 3. ENABLE ROW LEVEL SECURITY (RLS) ACROSS ALL TABLES
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stickers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 4. HARDENED ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- ----------------------------------------------------------------------------
-- TABLE: users
-- Public: Read basic user info (name, etc.)
-- Owner: Insert on signup, update own row (protected from escalating is_admin)
-- Admin: Full access via service role key server-side
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public users read access" ON public.users;
CREATE POLICY "Public users read access" ON public.users 
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert own record" ON public.users;
CREATE POLICY "Users can insert own record" ON public.users 
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own record" ON public.users;
CREATE POLICY "Users can update own record" ON public.users 
  FOR UPDATE USING (auth.uid() = id);

-- ----------------------------------------------------------------------------
-- TABLE: profiles
-- Public: Read (required for /p/:id public emergency medical card to render)
-- Owner: Full CRUD on own profile
-- Admin: Full access via service role key server-side
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- TABLE: emergency_contacts (HIGHLY SENSITIVE - LOCKED DOWN)
-- Public: ZERO ACCESS - Blocked entirely. No public policy exists.
-- /api/scan & Admin: Handled securely server-side via service role key.
-- Owner: Full CRUD on own contacts via profile ownership verification.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- TABLE: scans
-- Public: Insert only (anyone scanning physical QR can create an emergency scan record)
-- Public: ZERO READ ACCESS (prevents emergency scan histories from being scraped)
-- Owner: Read own scan history via profile ownership check
-- /api/scan & Admin: Full read/insert/audit via service role key
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- TABLE: stickers
-- Public: ZERO ACCESS - No client-side PIN queries or enumeration permitted.
-- /api/activate-sticker: PIN validation and activation executed server-side via service role.
-- Owner: Can view their own activated stickers via linked profile.
-- Admin panel: Full read/write and batch generation via service role key.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view own activated stickers" ON public.stickers;
CREATE POLICY "Users can view own activated stickers" ON public.stickers 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = stickers.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- TABLE: orders
-- Owner: Read and insert own orders.
-- Owner: ZERO UPDATE ACCESS (prevents malicious alteration of status to 'paid').
-- Admin panel: Full read/write and order status fulfillment via service role key.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own orders" ON public.orders 
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
CREATE POLICY "Users can insert own orders" ON public.orders 
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Explicitly ensure no client-side UPDATE policy exists for orders
DROP POLICY IF EXISTS "Users can update own orders" ON public.orders;

-- ----------------------------------------------------------------------------
-- TABLE: subscriptions
-- Owner: Read own subscription status.
-- Owner: ZERO CLIENT-SIDE UPDATE ACCESS (prevents unauthorized self-activation).
-- Owner: ZERO CLIENT-SIDE INSERT ACCESS (initialized automatically via signup trigger).
-- Payment webhook & Admin panel: Update status via service role key.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can view own subscription" ON public.subscriptions;
CREATE POLICY "Users can view own subscription" ON public.subscriptions 
  FOR SELECT USING (auth.uid() = user_id);

-- Explicitly ensure no client-side INSERT or UPDATE policies exist for subscriptions
DROP POLICY IF EXISTS "Users can insert own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "Users can update own subscription" ON public.subscriptions;

-- ============================================================================
-- 5. AUTOMATIC TRIGGERS & SECURITY FUNCTIONS
-- ============================================================================

-- Function: Auto-update updated_at timestamp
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

DROP TRIGGER IF EXISTS update_orders_updated_at ON public.orders;
CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS update_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER update_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Function: Security guard against user privilege escalation (is_admin flag protection)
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

-- Function: Auto-create user profile upon Auth sign-up (Subscriptions created upon payment)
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Function: Atomic sticker activation requiring an active subscription (supports family profile_id)
CREATE OR REPLACE FUNCTION public.activate_sticker(
  p_pin TEXT, 
  p_user_id UUID, 
  p_profile_id UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_sticker public.stickers%ROWTYPE;
  v_target_profile_id UUID;
  v_cleaned_pin TEXT;
  v_sub_status TEXT;
BEGIN
  v_cleaned_pin := UPPER(TRIM(p_pin));

  SELECT * INTO v_sticker FROM public.stickers WHERE pin = v_cleaned_pin;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN tidak dijumpai. Sila semak semula PIN pada pelekat anda.');
  END IF;

  IF v_sticker.status != 'unclaimed' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Pelekat ini telah pun diaktifkan atau dinyahaktifkan.');
  END IF;

  SELECT status INTO v_sub_status FROM public.subscriptions WHERE user_id = p_user_id;
  IF v_sub_status IS NULL OR v_sub_status != 'active' THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Langganan aktif diperlukan untuk mengaktifkan pelekat ini. Sila lengkapkan pembayaran terlebih dahulu.', 
      'code', 'PAYMENT_REQUIRED'
    );
  END IF;

  -- Resolve target profile: validate provided profile_id belongs to user and is not deleted
  IF p_profile_id IS NOT NULL THEN
    SELECT id INTO v_target_profile_id 
    FROM public.profiles 
    WHERE id = p_profile_id AND user_id = p_user_id AND deleted_at IS NULL;

    IF v_target_profile_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Profil keluarga yang dipilih tidak sah.');
    END IF;
  ELSE
    -- Fallback to user's first active profile
    SELECT id INTO v_target_profile_id 
    FROM public.profiles 
    WHERE user_id = p_user_id AND deleted_at IS NULL 
    ORDER BY created_at ASC 
    LIMIT 1;

    IF v_target_profile_id IS NULL THEN
      INSERT INTO public.profiles (user_id, profile_label, blood_type, language_preference)
      VALUES (p_user_id, 'Me', 'Unknown', 'bm')
      RETURNING id INTO v_target_profile_id;
    END IF;
  END IF;

  UPDATE public.stickers
  SET 
    status = 'activated',
    profile_id = v_target_profile_id,
    activated_at = NOW()
  WHERE id = v_sticker.id;

  RETURN jsonb_build_object(
    'success', true, 
    'stickerId', v_sticker.id, 
    'profileId', v_target_profile_id, 
    'pin', v_cleaned_pin,
    'message', 'Pelekat QR berjaya diaktifkan dan dihubungkan ke profil anda!'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
