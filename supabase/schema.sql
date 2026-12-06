-- Supabase PostgreSQL Schema for QitirPass (Cetak Ulang & Verifikasi Tiket)
-- Jalankan SQL ini di Supabase SQL Editor sebelum deploy ke Vercel.

CREATE TABLE IF NOT EXISTS public.tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  nik_normalized TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  pic_email TEXT NOT NULL DEFAULT '',
  pic_phone_normalized TEXT NOT NULL DEFAULT '',
  event_name TEXT NOT NULL DEFAULT 'BANYUWANGI BERSINERGI 2026',
  category TEXT NOT NULL DEFAULT 'FUN WALK (S-XL)',
  event_date TEXT NOT NULL DEFAULT '13 Desember 2026',
  event_time TEXT NOT NULL DEFAULT '06:00:00 WIB',
  location TEXT NOT NULL DEFAULT 'Taman Blambangan',
  ticket_index INTEGER NOT NULL DEFAULT 1,
  ticket_total INTEGER NOT NULL DEFAULT 1,
  issued_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'USED', 'CANCELLED')),
  reprint_count INTEGER NOT NULL DEFAULT 0,
  last_reprinted_at TIMESTAMPTZ,
  checked_in_at TIMESTAMPTZ,
  batch_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS pic_email TEXT NOT NULL DEFAULT '';
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS pic_phone_normalized TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_tickets_code ON public.tickets (ticket_code);
CREATE INDEX IF NOT EXISTS idx_tickets_full_name ON public.tickets (full_name);
CREATE INDEX IF NOT EXISTS idx_tickets_pic_email ON public.tickets (pic_email);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON public.tickets (status);

CREATE TABLE IF NOT EXISTS public.reprint_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL REFERENCES public.tickets(ticket_code) ON DELETE CASCADE,
  verified_status TEXT NOT NULL CHECK (verified_status IN ('SUCCESS', 'FAILED_MISMATCH', 'RATE_LIMITED')),
  action_type TEXT NOT NULL DEFAULT 'REPRINT_PDF',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reprint_logs_ticket_code ON public.reprint_logs (ticket_code);

CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_code TEXT NOT NULL,
  scan_result TEXT NOT NULL CHECK (scan_result IN ('VALID_ACTIVE', 'ALREADY_USED', 'CANCELLED', 'NOT_FOUND')),
  checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_created_at ON public.scan_logs (created_at DESC);

-- Enable Row Level Security (Backend accesses via SUPABASE_SERVICE_ROLE_KEY)
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reprint_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;

-- Deny direct anonymous browser access to protect NIK and Phone PII
DROP POLICY IF EXISTS "Deny public read tickets" ON public.tickets;
CREATE POLICY "Deny public read tickets" ON public.tickets FOR ALL USING (false);

DROP POLICY IF EXISTS "Deny public read reprint_logs" ON public.reprint_logs;
CREATE POLICY "Deny public read reprint_logs" ON public.reprint_logs FOR ALL USING (false);

DROP POLICY IF EXISTS "Deny public read scan_logs" ON public.scan_logs;
CREATE POLICY "Deny public read scan_logs" ON public.scan_logs FOR ALL USING (false);

CREATE TABLE IF NOT EXISTS public.admin_credentials (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny public read admin_credentials" ON public.admin_credentials;
CREATE POLICY "Deny public read admin_credentials" ON public.admin_credentials FOR ALL USING (false);
