-- Fotos, media y disponibilidad del prestador.
--
-- Los archivos se guardan en disco (`uploads/`) y la base guarda metadatos.
-- En Render el disco es efímero: para producción usa un disco persistente o
-- cambia el driver de almacenamiento.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-media-availability.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.media (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    entity_type text NOT NULL,
    entity_id uuid,
    storage_driver text NOT NULL DEFAULT 'disk',
    storage_key text NOT NULL UNIQUE,
    original_name text,
    mime_type text NOT NULL,
    size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
    visibility text NOT NULL DEFAULT 'PUBLIC'
        CHECK (visibility IN ('PUBLIC', 'PRIVATE')),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_media_owner
    ON public.media (owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_media_entity
    ON public.media (entity_type, entity_id);

ALTER TABLE public.providers
    ADD COLUMN IF NOT EXISTS photo_media_id uuid REFERENCES public.media(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS experience_years integer;

DO $$ BEGIN
  ALTER TABLE public.providers
    ADD CONSTRAINT providers_experience_years_check
    CHECK (experience_years IS NULL OR (experience_years >= 0 AND experience_years <= 80));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.tourists
    ADD COLUMN IF NOT EXISTS photo_media_id uuid REFERENCES public.media(id) ON DELETE SET NULL;

ALTER TABLE public.provider_services
    ADD COLUMN IF NOT EXISTS photo_media_id uuid REFERENCES public.media(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.provider_availability (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
    start_time time NOT NULL,
    end_time time NOT NULL,
    capacity integer NOT NULL DEFAULT 0 CHECK (capacity >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_availability_time_check CHECK (end_time > start_time),
    CONSTRAINT provider_availability_unique UNIQUE (provider_id, weekday, start_time, end_time)
);

CREATE INDEX IF NOT EXISTS ix_provider_availability_provider
    ON public.provider_availability (provider_id, active, weekday);

CREATE TABLE IF NOT EXISTS public.provider_blackout_dates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    date date NOT NULL,
    reason text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_blackout_dates_unique UNIQUE (provider_id, date)
);

CREATE INDEX IF NOT EXISTS ix_provider_blackout_dates_provider
    ON public.provider_blackout_dates (provider_id, date);

DROP TRIGGER IF EXISTS trg_media_updated_at ON public.media;
CREATE TRIGGER trg_media_updated_at
    BEFORE UPDATE ON public.media
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_media ON public.media;
CREATE TRIGGER audit_media
    AFTER INSERT OR UPDATE OR DELETE ON public.media
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_provider_availability_updated_at ON public.provider_availability;
CREATE TRIGGER trg_provider_availability_updated_at
    BEFORE UPDATE ON public.provider_availability
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_provider_availability ON public.provider_availability;
CREATE TRIGGER audit_provider_availability
    AFTER INSERT OR UPDATE OR DELETE ON public.provider_availability
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS audit_provider_blackout_dates ON public.provider_blackout_dates;
CREATE TRIGGER audit_provider_blackout_dates
    AFTER INSERT OR UPDATE OR DELETE ON public.provider_blackout_dates
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

COMMENT ON TABLE public.media IS
    'Metadatos de fotos y archivos. El archivo vive en el storage configurado.';
COMMENT ON TABLE public.provider_availability IS
    'Ventanas semanales de atención. capacity = 0 significa sin límite.';
COMMENT ON TABLE public.provider_blackout_dates IS
    'Fechas puntuales en las que el prestador no atiende.';

COMMIT;
