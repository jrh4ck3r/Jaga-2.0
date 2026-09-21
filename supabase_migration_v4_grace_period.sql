-- ============================================================================
-- MIGRATION V4: Add past_due_since for 14-Day Grace Period Tracking
-- ============================================================================

ALTER TABLE public.subscriptions 
ADD COLUMN IF NOT EXISTS past_due_since TIMESTAMPTZ DEFAULT NULL;

-- Index for querying overdue subscriptions
CREATE INDEX IF NOT EXISTS idx_subscriptions_past_due_since 
ON public.subscriptions(past_due_since) 
WHERE status = 'past_due';

COMMENT ON COLUMN public.subscriptions.past_due_since IS 
'Timestamp when subscription transitioned into past_due status for 14-day grace period evaluation.';
