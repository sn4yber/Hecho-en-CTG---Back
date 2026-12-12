-- Conversaciones turista-prestador y servicios del prestador.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-conversations-services.sql

BEGIN;

-- Una sola conversación abierta por pareja turista/prestador.
CREATE UNIQUE INDEX IF NOT EXISTS uq_conversations_open_pair
    ON public.conversations (tourist_id, provider_id)
    WHERE status = 'OPEN';

CREATE INDEX IF NOT EXISTS ix_conversations_last_message
    ON public.conversations (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS public.provider_services (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    name text NOT NULL,
    description text,
    price_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_cop >= 0),
    unit text NOT NULL DEFAULT 'por persona',
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_services_unique_name UNIQUE (provider_id, name)
);

CREATE INDEX IF NOT EXISTS ix_provider_services_provider
    ON public.provider_services (provider_id, active);

DROP TRIGGER IF EXISTS trg_provider_services_updated_at ON public.provider_services;
CREATE TRIGGER trg_provider_services_updated_at
    BEFORE UPDATE ON public.provider_services
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_provider_services ON public.provider_services;
CREATE TRIGGER audit_provider_services
    AFTER INSERT OR UPDATE OR DELETE ON public.provider_services
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

COMMENT ON TABLE public.provider_services IS
    'Oferta concreta del prestador: nombre, precio y unidad. Complementa el sello.';

COMMIT;
