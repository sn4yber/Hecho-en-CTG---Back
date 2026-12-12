-- Onboarding y trazabilidad del turista.
--
-- Guarda país, documento, viaje y contacto de emergencia. El número de documento
-- es dato privado: solo lo ve el propio turista y la administración cuando audita.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-tourist-onboarding.sql

BEGIN;

ALTER TABLE public.tourists
    ADD COLUMN IF NOT EXISTS country_code char(2),
    ADD COLUMN IF NOT EXISTS document_type text,
    ADD COLUMN IF NOT EXISTS document_number text,
    ADD COLUMN IF NOT EXISTS birth_date date,
    ADD COLUMN IF NOT EXISTS travel_purpose text,
    ADD COLUMN IF NOT EXISTS arrival_date date,
    ADD COLUMN IF NOT EXISTS departure_date date,
    ADD COLUMN IF NOT EXISTS emergency_contact_name text,
    ADD COLUMN IF NOT EXISTS emergency_contact_phone text,
    ADD COLUMN IF NOT EXISTS traceability_consent_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now();

DO $$ BEGIN
  ALTER TABLE public.tourists
    ADD CONSTRAINT tourists_document_type_check
    CHECK (document_type IS NULL OR document_type IN ('PASSPORT', 'NATIONAL_ID', 'DRIVER_LICENSE', 'OTHER'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.tourists
    ADD CONSTRAINT tourists_travel_dates_check
    CHECK (arrival_date IS NULL OR departure_date IS NULL OR departure_date >= arrival_date);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.tourists
    ADD CONSTRAINT tourists_country_code_check
    CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS ix_tourists_country_code
    ON public.tourists (country_code);

DROP TRIGGER IF EXISTS trg_tourists_updated_at ON public.tourists;
CREATE TRIGGER trg_tourists_updated_at
    BEFORE UPDATE ON public.tourists
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_tourists ON public.tourists;
CREATE TRIGGER audit_tourists
    AFTER INSERT OR UPDATE OR DELETE ON public.tourists
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

COMMENT ON COLUMN public.tourists.document_number IS
    'Documento de identidad del turista. Dato privado; no exponer en búsquedas públicas.';
COMMENT ON COLUMN public.tourists.traceability_consent_at IS
    'Momento en que el turista autorizó el uso de sus datos de viaje para trazabilidad.';

COMMIT;
