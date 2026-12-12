-- Ruta de formalización: etapa del prestador, eventos de transición, RNT y
-- estado público de formalización.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-formalization-journey.sql

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.journey_stage AS ENUM (
    'RECOGNIZED', 'ACTIVE', 'AWARE', 'PREPARING',
    'RNT_UPLOADED', 'FORMALIZED', 'SUCCESS_CASE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.provider_journey (
    provider_id uuid PRIMARY KEY REFERENCES public.providers(id),
    stage public.journey_stage NOT NULL DEFAULT 'RECOGNIZED',
    entered_at timestamp with time zone NOT NULL DEFAULT now(),
    next_action_code text,
    next_action_due_at timestamp with time zone,
    last_nudge_at timestamp with time zone,
    nudge_count integer NOT NULL DEFAULT 0 CHECK (nudge_count >= 0),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.journey_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    event_type text NOT NULL,
    from_stage public.journey_stage,
    to_stage public.journey_stage NOT NULL,
    actor_user_id uuid REFERENCES public.users(id),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_journey_events_provider
    ON public.journey_events (provider_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.success_cases (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL UNIQUE REFERENCES public.providers(id),
    consent boolean NOT NULL DEFAULT false,
    testimonial text,
    before_after jsonb NOT NULL DEFAULT '{}'::jsonb,
    media_document_id uuid REFERENCES public.documents(id),
    published boolean NOT NULL DEFAULT false,
    created_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.rnt_records
    ADD COLUMN IF NOT EXISTS document_id uuid REFERENCES public.documents(id);

-- La ficha pública ahora distingue Sello Local de Formalizado.
CREATE OR REPLACE VIEW public.v_provider_public AS
SELECT p.id AS provider_id,
       n.id AS neighborhood_id,
       n.name AS neighborhood,
       p.business_name,
       p.short_description,
       c.name AS category,
       s.short_code,
       rp.amount_cop AS reference_price,
       rp.unit AS price_unit,
       COALESCE(r.avg_rating, 0) AS avg_rating,
       COALESCE(r.review_count, 0) AS review_count,
       COALESCE(fs.formalization_status, 'NOT_FORMALIZED') AS formalization_status
  FROM public.providers p
  JOIN public.neighborhoods n ON n.id = p.neighborhood_id
  JOIN public.seals s ON s.provider_id = p.id AND s.status = 'ACTIVE'
  LEFT JOIN public.service_categories c ON c.id = p.category_id
  LEFT JOIN public.reference_prices rp
    ON rp.provider_id = p.id AND rp.valid_to IS NULL
  LEFT JOIN LATERAL (
    SELECT round(avg(rv.rating), 2) AS avg_rating,
           count(*) AS review_count
      FROM public.reviews rv
      JOIN public.seals sx ON sx.id = rv.seal_id
     WHERE sx.provider_id = p.id
  ) r ON true
  LEFT JOIN LATERAL (
    SELECT CASE
             WHEN rr.status = 'ACTIVE' THEN 'FORMALIZED'
             WHEN rr.status = 'IN_PROCESS' THEN 'IN_PROCESS'
             ELSE 'NOT_FORMALIZED'
           END AS formalization_status
      FROM public.rnt_records rr
     WHERE rr.provider_id = p.id
     ORDER BY rr.created_at DESC
     LIMIT 1
  ) fs ON true;

-- Triggers
DROP TRIGGER IF EXISTS trg_provider_journey_updated_at ON public.provider_journey;
CREATE TRIGGER trg_provider_journey_updated_at
    BEFORE UPDATE ON public.provider_journey
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_provider_journey ON public.provider_journey;
CREATE TRIGGER audit_provider_journey
    AFTER INSERT OR UPDATE OR DELETE ON public.provider_journey
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS immutable_journey_events ON public.journey_events;
CREATE TRIGGER immutable_journey_events
    BEFORE UPDATE OR DELETE ON public.journey_events
    FOR EACH ROW EXECUTE FUNCTION public.forbid_mutation();

DROP TRIGGER IF EXISTS trg_success_cases_updated_at ON public.success_cases;
CREATE TRIGGER trg_success_cases_updated_at
    BEFORE UPDATE ON public.success_cases
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_success_cases ON public.success_cases;
CREATE TRIGGER audit_success_cases
    AFTER INSERT OR UPDATE OR DELETE ON public.success_cases
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

COMMENT ON TABLE public.provider_journey IS
    'Etapa actual del prestador en la ruta hacia la formalización.';
COMMENT ON TABLE public.journey_events IS
    'Transiciones de etapa con actor y evidencia (inmutable).';
COMMENT ON TABLE public.success_cases IS
    'Caso de éxito autorizado por el prestador para inspirar a otros.';

COMMIT;
