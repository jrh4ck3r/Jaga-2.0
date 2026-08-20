-- ============================================================================
-- JAGA EMERGENCY PROFILE SYSTEM - MIGRATION V2 (SHOP, STICKERS, SUBSCRIPTIONS, GPS SCANS)
-- ============================================================================
-- Copy and paste this script into your Supabase SQL Editor:
-- https://app.supabase.com/project/_/sql/new
-- ============================================================================

-- 1. Create ORDERS table (Shop purchases for QR stickers)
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

-- 2. Create STICKERS table (Physical QR stickers with PIN activation)
CREATE TABLE IF NOT EXISTS public.stickers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pin TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'unclaimed' CHECK (status IN ('unclaimed', 'activated', 'disabled')),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create SUBSCRIPTIONS table (User subscription state and phone verification)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled')),
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Extend SCANS table (Opt-in GPS coordinates & email alerts)
ALTER TABLE public.scans ADD COLUMN IF NOT EXISTS latitude NUMERIC(10, 7);
ALTER TABLE public.scans ADD COLUMN IF NOT EXISTS longitude NUMERIC(10, 7);
ALTER TABLE public.scans ADD COLUMN IF NOT EXISTS location_shared BOOLEAN DEFAULT false;
ALTER TABLE public.scans ADD COLUMN IF NOT EXISTS email_sent BOOLEAN DEFAULT false;

-- Optimization Indexes
CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_stickers_pin ON public.stickers(pin);
CREATE INDEX IF NOT EXISTS idx_stickers_profile_id ON public.stickers(profile_id);
CREATE INDEX IF NOT EXISTS idx_stickers_order_id ON public.stickers(order_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions(user_id);

-- Enable Row Level Security (RLS) on new tables
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stickers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- ORDERS POLICIES
DROP POLICY IF EXISTS "Users can view own orders" ON public.orders;
CREATE POLICY "Users can view own orders" ON public.orders 
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own orders" ON public.orders;
CREATE POLICY "Users can insert own orders" ON public.orders 
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own orders" ON public.orders;
CREATE POLICY "Users can update own orders" ON public.orders 
  FOR UPDATE USING (auth.uid() = user_id);

-- STICKERS POLICIES
-- SECURITY CRITICAL: PIN lookups & unclaimed sticker queries are strictly prohibited via client RLS.
-- No public SELECT policy by PIN is created to prevent PIN enumeration/guessing attacks.
-- All PIN verification & activation happens via server API routes using the service role key.
-- Authenticated users may ONLY view their own activated stickers via linked profile.
DROP POLICY IF EXISTS "Users can view own activated stickers" ON public.stickers;
CREATE POLICY "Users can view own activated stickers" ON public.stickers 
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE profiles.id = stickers.profile_id 
      AND profiles.user_id = auth.uid()
    )
  );

-- SUBSCRIPTIONS POLICIES
DROP POLICY IF EXISTS "Users can view own subscription" ON public.subscriptions;
CREATE POLICY "Users can view own subscription" ON public.subscriptions 
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own subscription" ON public.subscriptions;
CREATE POLICY "Users can insert own subscription" ON public.subscriptions 
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own subscription" ON public.subscriptions;
CREATE POLICY "Users can update own subscription" ON public.subscriptions 
  FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================================
-- AUTOMATIC TRIGGERS & FUNCTIONS
-- ============================================================================

-- Auto-update updated_at timestamp on orders and subscriptions
DROP TRIGGER IF EXISTS update_orders_updated_at ON public.orders;
CREATE TRIGGER update_orders_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS update_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER update_subscriptions_updated_at
  BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Update handle_new_user() trigger to also create default subscription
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

  INSERT INTO public.subscriptions (user_id, status, current_period_end, phone_verified)
  VALUES (NEW.id, 'active', NOW() + INTERVAL '30 days', false)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
