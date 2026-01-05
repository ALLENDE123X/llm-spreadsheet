-- LLM Spreadsheet Database Schema
-- Run this in Supabase SQL Editor or via Supabase CLI

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- Table: spreadsheets
-- ============================================================================
CREATE TABLE spreadsheets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Untitled Spreadsheet',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- Table: cells
-- ============================================================================
CREATE TABLE cells (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spreadsheet_id UUID NOT NULL REFERENCES spreadsheets(id) ON DELETE CASCADE,
  row INT NOT NULL,
  col INT NOT NULL,
  raw_text TEXT NOT NULL DEFAULT '',
  display_value TEXT NOT NULL DEFAULT '',
  value_type TEXT NOT NULL DEFAULT 'TEXT' CHECK (value_type IN ('TEXT', 'NUMBER', 'FORMULA', 'STATUS', 'ERROR')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (spreadsheet_id, row, col)
);

-- Index for efficient cell lookups
CREATE INDEX idx_cells_spreadsheet_id ON cells(spreadsheet_id);

-- ============================================================================
-- Table: formula_runs
-- ============================================================================
CREATE TABLE formula_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spreadsheet_id UUID NOT NULL REFERENCES spreadsheets(id) ON DELETE CASCADE,
  cell_id UUID NOT NULL REFERENCES cells(id) ON DELETE CASCADE,
  formula_name TEXT NOT NULL CHECK (formula_name IN ('findCasNumber', 'getQuantity')),
  input_raw TEXT NOT NULL,
  input_resolved TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED')),
  result_text TEXT,
  confidence FLOAT8,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (spreadsheet_id, cell_id, input_hash)
);

-- Index for efficient run lookups
CREATE INDEX idx_formula_runs_spreadsheet_id ON formula_runs(spreadsheet_id);
CREATE INDEX idx_formula_runs_cell_id ON formula_runs(cell_id);
CREATE INDEX idx_formula_runs_status ON formula_runs(status);

-- ============================================================================
-- Table: rate_limit_windows
-- ============================================================================
CREATE TABLE rate_limit_windows (
  window_start TIMESTAMPTZ PRIMARY KEY,
  count INT NOT NULL DEFAULT 0
);

-- ============================================================================
-- Function: check_and_increment_rate_limit
-- Atomic rate limiting check
-- Returns TRUE if within limit and incremented, FALSE if over limit
-- ============================================================================
CREATE OR REPLACE FUNCTION check_and_increment_rate_limit(limit_count INT)
RETURNS BOOLEAN AS $$
DECLARE
  current_window TIMESTAMPTZ;
  current_count INT;
BEGIN
  -- Get current minute bucket
  current_window := date_trunc('minute', now());
  
  -- Insert or get current count atomically
  INSERT INTO rate_limit_windows (window_start, count)
  VALUES (current_window, 0)
  ON CONFLICT (window_start) DO NOTHING;
  
  -- Lock the row and check count
  SELECT count INTO current_count
  FROM rate_limit_windows
  WHERE window_start = current_window
  FOR UPDATE;
  
  -- Check if over limit
  IF current_count >= limit_count THEN
    RETURN FALSE;
  END IF;
  
  -- Increment count
  UPDATE rate_limit_windows
  SET count = count + 1
  WHERE window_start = current_window;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- Row Level Security (RLS) Policies
-- Allow anon reads, require service role for writes
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE spreadsheets ENABLE ROW LEVEL SECURITY;
ALTER TABLE cells ENABLE ROW LEVEL SECURITY;
ALTER TABLE formula_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_windows ENABLE ROW LEVEL SECURITY;

-- Spreadsheets: anon can read, service role can do everything
CREATE POLICY "Allow anon read spreadsheets" ON spreadsheets
  FOR SELECT TO anon USING (true);

CREATE POLICY "Allow service role all on spreadsheets" ON spreadsheets
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Cells: anon can read, service role can do everything
CREATE POLICY "Allow anon read cells" ON cells
  FOR SELECT TO anon USING (true);

CREATE POLICY "Allow service role all on cells" ON cells
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Formula runs: anon can read, service role can do everything
CREATE POLICY "Allow anon read formula_runs" ON formula_runs
  FOR SELECT TO anon USING (true);

CREATE POLICY "Allow service role all on formula_runs" ON formula_runs
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Rate limit windows: service role only (internal use)
CREATE POLICY "Allow service role all on rate_limit_windows" ON rate_limit_windows
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ============================================================================
-- Trigger: auto-update updated_at timestamps
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_spreadsheets_updated_at
  BEFORE UPDATE ON spreadsheets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_cells_updated_at
  BEFORE UPDATE ON cells
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_formula_runs_updated_at
  BEFORE UPDATE ON formula_runs
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Cleanup: Remove old rate limit windows (optional, run periodically)
-- ============================================================================
-- DELETE FROM rate_limit_windows WHERE window_start < now() - interval '1 hour';
