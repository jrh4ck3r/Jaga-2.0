-- ==============================================================================
-- MIGRATION V9: B2B PLACEHOLDER USERS, WORKER PHONE & SCHEMA INTEGRITY
-- ==============================================================================

-- 1. Allow email to be NULL for org-created placeholder users
ALTER TABLE public.users ALTER COLUMN email DROP NOT NULL;

-- 2. Add auth_user_id column to decouple users.id from auth.users(id)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS auth_user_id UUID;

-- Backfill existing real users
UPDATE public.users SET auth_user_id = id WHERE auth_user_id IS NULL;

-- Drop foreign key that locked users.id to auth.users(id)
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_id_fkey;

-- Add foreign key constraint on auth_user_id instead
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_auth_user_id_fkey') THEN 
    ALTER TABLE public.users ADD CONSTRAINT users_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE CASCADE; 
  END IF; 
END $$;

-- 3. Add is_org_placeholder flag to distinguish real self-registered accounts
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_org_placeholder BOOLEAN DEFAULT false;
UPDATE public.users SET is_org_placeholder = false WHERE is_org_placeholder IS NULL;

-- 4. Add worker_phone to field_collections and profiles
ALTER TABLE public.field_collections ADD COLUMN IF NOT EXISTS worker_phone TEXT DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS worker_phone TEXT DEFAULT NULL;
