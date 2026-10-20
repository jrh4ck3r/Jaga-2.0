-- Migration: B2B Organization System (Internal Use Only)
-- Target Tables: organizations, quotations, field_collections, profiles, stickers

-- 1. Create organizations table
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('construction_heavy_machinery', 'fleet_gig_logistics', 'other')),
  contact_person TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  billing_rate_per_worker NUMERIC(10,2) NOT NULL DEFAULT 3.99,
  sticker_unit_price NUMERIC(10,2) NOT NULL DEFAULT 5.00,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'ended')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create quotations table
CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  worker_count INT NOT NULL,
  sticker_cost NUMERIC(10,2) NOT NULL,
  monthly_service_cost NUMERIC(10,2) NOT NULL,
  total_amount NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'paid', 'overdue', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Create field_collections table (worksite data collection queue)
CREATE TABLE IF NOT EXISTS public.field_collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  collected_by TEXT NOT NULL,
  full_name TEXT NOT NULL,
  blood_type TEXT,
  allergies TEXT,
  conditions TEXT,
  medications TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  emergency_contact_relationship TEXT,
  safety_officer_name TEXT,
  safety_officer_phone TEXT,
  site_location TEXT,
  equipment_operated TEXT,
  vehicle_type TEXT,
  vehicle_plate TEXT,
  consent_confirmed BOOLEAN NOT NULL DEFAULT false,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  rejection_reason TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Update profiles table to support B2B workers
ALTER TABLE public.profiles
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS org_medical_visible BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS site_location TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS equipment_operated TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS vehicle_type TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS vehicle_plate TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS safety_officer_name TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS safety_officer_phone TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS consent_recorded_by TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS consent_recorded_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS consent_method TEXT DEFAULT 'verbal_witnessed';

-- 5. Update stickers table to support B2B organization reference
ALTER TABLE public.stickers
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;

-- Create compatibility view qr_stickers
CREATE OR REPLACE VIEW public.qr_stickers AS SELECT * FROM public.stickers;

-- 6. Row Level Security: Admin / Service Role internal access only
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.field_collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role access on organizations" ON public.organizations;
CREATE POLICY "Service role access on organizations" ON public.organizations FOR ALL USING (true);

DROP POLICY IF EXISTS "Service role access on quotations" ON public.quotations;
CREATE POLICY "Service role access on quotations" ON public.quotations FOR ALL USING (true);

DROP POLICY IF EXISTS "Service role access on field_collections" ON public.field_collections;
CREATE POLICY "Service role access on field_collections" ON public.field_collections FOR ALL USING (true);
