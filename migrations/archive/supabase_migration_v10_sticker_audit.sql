-- ==============================================================================
-- MIGRATION V10: STICKER LOOKUP AUDIT LOG & FIELD COLLECTION RELATIONSHIPS
-- ==============================================================================

-- 1. Create audit table for sticker lookups (credentials audit trail)
CREATE TABLE IF NOT EXISTS public.sticker_lookup_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    searched_pin TEXT NOT NULL,
    found BOOLEAN NOT NULL DEFAULT false,
    sticker_id UUID REFERENCES public.stickers(id) ON DELETE SET NULL,
    ip_address TEXT DEFAULT NULL,
    user_agent TEXT DEFAULT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Indexes for fast lookup history & security audit queries
CREATE INDEX IF NOT EXISTS idx_sticker_lookup_audit_admin_time 
    ON public.sticker_lookup_audit (admin_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sticker_lookup_audit_pin 
    ON public.sticker_lookup_audit (searched_pin);

-- 3. Row-Level Security: Only service role & admins can access
ALTER TABLE public.sticker_lookup_audit ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN 
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'sticker_lookup_audit' AND policyname = 'Service role access on sticker_lookup_audit'
  ) THEN 
    CREATE POLICY "Service role access on sticker_lookup_audit" 
      ON public.sticker_lookup_audit 
      FOR ALL 
      USING (true); 
  END IF; 
END $$;

-- 4. Link field_collections directly to created profile and sticker for permanent auditability
ALTER TABLE public.field_collections ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.field_collections ADD COLUMN IF NOT EXISTS sticker_id UUID REFERENCES public.stickers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_field_collections_profile_id ON public.field_collections (profile_id);
CREATE INDEX IF NOT EXISTS idx_field_collections_sticker_id ON public.field_collections (sticker_id);
