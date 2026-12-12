-- Cierre de brechas v1.3: niveles, formalización, fondo, apelaciones y contexto.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-levels-formalization.sql

BEGIN;

ALTER TABLE public.providers
    ADD COLUMN IF NOT EXISTS confirm_active_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS formalization_started_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS formalization_last_step_at timestamp with time zone,
    ADD COLUMN IF NOT EXISTS formalization_fund_balance_cop numeric(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS formalization_deadline_status text NOT NULL DEFAULT 'NORMAL';

DO $$ BEGIN
  ALTER TABLE public.providers
    ADD CONSTRAINT providers_formalization_fund_check
    CHECK (formalization_fund_balance_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.providers
    ADD CONSTRAINT providers_deadline_status_check
    CHECK (formalization_deadline_status IN (
      'NORMAL', 'INVITED_TO_FORMALIZE', 'GRACE_PERIOD', 'FROZEN',
      'PAUSED_FOR_FORMALIZATION', 'FORMALIZING', 'FORMALIZED', 'NOT_APPLICABLE'
    ));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.complaints
    ADD COLUMN IF NOT EXISTS host_context text,
    ADD COLUMN IF NOT EXISTS host_context_at timestamp with time zone;

CREATE TABLE IF NOT EXISTS public.formalization_fund_ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    booking_id uuid UNIQUE REFERENCES public.bookings(id) ON DELETE SET NULL,
    movement_type text NOT NULL CHECK (movement_type IN ('CREDIT', 'DEBIT')),
    amount_cop numeric(12,2) NOT NULL CHECK (amount_cop > 0),
    note text,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_formalization_fund_provider
    ON public.formalization_fund_ledger (provider_id, created_at DESC);

DROP TRIGGER IF EXISTS immutable_formalization_fund_ledger ON public.formalization_fund_ledger;
CREATE TRIGGER immutable_formalization_fund_ledger
    BEFORE UPDATE OR DELETE ON public.formalization_fund_ledger
    FOR EACH ROW EXECUTE FUNCTION public.forbid_mutation();

COMMENT ON COLUMN public.providers.formalization_deadline_status IS
    'Estado calculado de plazos de formalización para providerType STANDARD.';
COMMENT ON TABLE public.formalization_fund_ledger IS
    'Libro inmutable del fondo de formalización del prestador.';

COMMIT;
