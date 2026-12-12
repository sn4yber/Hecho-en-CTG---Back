-- Onboarding asistido: el anfitrión crea al prestador y le entrega un código
-- de un solo uso para que reclame su cuenta cuando quiera.
--
-- Aplicar con:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-provider-invitations.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.provider_invitations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    host_id uuid NOT NULL REFERENCES public.hosts(id),
    token_hash text NOT NULL UNIQUE,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_invitations_expiry_check CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS ix_provider_invitations_provider
    ON public.provider_invitations (provider_id, used_at);

CREATE INDEX IF NOT EXISTS ix_provider_invitations_host
    ON public.provider_invitations (host_id, created_at DESC);

COMMENT ON TABLE public.provider_invitations IS
    'Códigos de un solo uso para que un prestador reclame la cuenta creada por su anfitrión.';

COMMIT;
