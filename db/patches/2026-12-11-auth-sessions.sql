-- Sesiones de autenticación y eventos de seguridad.
--
-- El access token sigue siendo un JWT corto (15 min). El refresh token es opaco,
-- se guarda hasheado y rota en cada uso. Así se puede revocar una sesión sin
-- esperar a que expire el JWT.
--
-- Aplicar con:
--   psql "$DATABASE_URL" -f db/patches/2026-12-11-auth-sessions.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.users(id),
    refresh_token_hash text NOT NULL UNIQUE,
    user_agent text,
    ip_address inet,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    last_used_at timestamp with time zone,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone,
    replaced_by_session_id uuid REFERENCES public.auth_sessions(id)
);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_user
    ON public.auth_sessions (user_id, revoked_at);

CREATE INDEX IF NOT EXISTS ix_auth_sessions_expires
    ON public.auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS public.security_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamp with time zone NOT NULL DEFAULT now(),
    user_id uuid REFERENCES public.users(id),
    email text,
    event_type text NOT NULL,
    ip_address inet,
    user_agent text,
    metadata jsonb
);

CREATE INDEX IF NOT EXISTS ix_security_events_user
    ON public.security_events (user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS ix_security_events_type
    ON public.security_events (event_type, occurred_at DESC);

DROP TRIGGER IF EXISTS immutable_security_events ON public.security_events;

CREATE TRIGGER immutable_security_events
    BEFORE UPDATE OR DELETE ON public.security_events
    FOR EACH ROW EXECUTE FUNCTION public.forbid_mutation();

COMMENT ON TABLE public.auth_sessions IS
    'Sesiones con refresh token rotativo; el token en claro nunca se guarda.';
COMMENT ON TABLE public.security_events IS
    'Bitácora inmutable de eventos de autenticación y seguridad.';

COMMIT;
