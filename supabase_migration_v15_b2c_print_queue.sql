-- ============================================================================
-- Migration V15: B2C Physical Sticker Print Queue & Batch Printing
-- ============================================================================

-- Add print tracking columns to public.stickers
ALTER TABLE public.stickers 
  ADD COLUMN IF NOT EXISTS print_status TEXT NOT NULL DEFAULT 'unprinted' CHECK (print_status IN ('unprinted', 'printed')),
  ADD COLUMN IF NOT EXISTS printed_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS batch_id TEXT DEFAULT NULL;

-- Optimize index for querying unprinted/printed B2C consumer stickers
CREATE INDEX IF NOT EXISTS idx_stickers_b2c_print_status 
  ON public.stickers(print_status) 
  WHERE organization_id IS NULL;

-- Index for querying stickers by order_id
CREATE INDEX IF NOT EXISTS idx_stickers_order_id 
  ON public.stickers(order_id);
