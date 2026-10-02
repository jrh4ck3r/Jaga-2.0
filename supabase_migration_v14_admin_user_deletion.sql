-- ==============================================================================
-- Migration v14: Administrative User Lifecycle Auditing & Deletion Support
-- Description: Enables administrative auditing for user account deletions,
--              permanent purges, and deletion restorations.
-- ==============================================================================

-- 1. Ensure action, target_user_id, and details columns exist on admin_audit_log
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'admin_audit_log' AND column_name = 'action'
  ) THEN
    ALTER TABLE public.admin_audit_log ADD COLUMN action TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'admin_audit_log' AND column_name = 'target_user_id'
  ) THEN
    ALTER TABLE public.admin_audit_log ADD COLUMN target_user_id UUID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'admin_audit_log' AND column_name = 'details'
  ) THEN
    ALTER TABLE public.admin_audit_log ADD COLUMN details JSONB;
  END IF;
END $$;

-- 2. Relax legacy pin-only constraints to support generic administrative audit events
ALTER TABLE public.admin_audit_log ALTER COLUMN searched_pin DROP NOT NULL;
ALTER TABLE public.admin_audit_log ALTER COLUMN found DROP NOT NULL;
ALTER TABLE public.admin_audit_log ALTER COLUMN found SET DEFAULT false;
ALTER TABLE public.admin_audit_log ALTER COLUMN searched_pin SET DEFAULT '';

-- 3. Create index for fast admin lookup by target user and action
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target_user 
  ON public.admin_audit_log(target_user_id) 
  WHERE target_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_action 
  ON public.admin_audit_log(action);
