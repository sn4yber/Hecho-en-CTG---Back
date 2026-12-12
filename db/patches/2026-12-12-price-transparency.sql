-- Fase 2: transparencia de precio y comprobante de reserva.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-price-transparency.sql

BEGIN;

ALTER TABLE public.providers
    ADD COLUMN IF NOT EXISTS price_list_media_id uuid REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE public.provider_services
    ADD COLUMN IF NOT EXISTS price_includes text,
    ADD COLUMN IF NOT EXISTS price_excludes text,
    ADD COLUMN IF NOT EXISTS duration_minutes integer,
    ADD COLUMN IF NOT EXISTS price_notes text;

DO $$ BEGIN
  ALTER TABLE public.provider_services
    ADD CONSTRAINT provider_services_duration_check
    CHECK (duration_minutes IS NULL OR duration_minutes >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS final_amount_cop numeric(12,2),
    ADD COLUMN IF NOT EXISTS amount_confirmed_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS receipt_media_id uuid REFERENCES public.media(id) ON DELETE SET NULL;

DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_final_amount_check
    CHECK (final_amount_cop IS NULL OR final_amount_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMENT ON COLUMN public.bookings.amount_cop IS
    'Monto cotizado y acordado al crear la reserva.';
COMMENT ON COLUMN public.bookings.final_amount_cop IS
    'Monto final antes de completar. Si difiere del cotizado, requiere confirmación del turista.';
COMMENT ON COLUMN public.bookings.amount_confirmed_at IS
    'Momento en que el turista confirmó el monto final.';
COMMENT ON COLUMN public.bookings.receipt_media_id IS
    'Comprobante privado de la reserva.';

COMMIT;
