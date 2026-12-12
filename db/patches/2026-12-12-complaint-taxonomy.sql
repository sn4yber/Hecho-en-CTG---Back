-- Fase 1: taxonomía de quejas, severidad, evidencia y banderas internas.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-complaint-taxonomy.sql

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.complaint_category AS ENUM (
    'PRICE_ABUSE',
    'HARASSMENT',
    'MISLEADING_ADVERTISING',
    'SAFETY_INSURANCE',
    'FREE_SAMPLE_TRAP',
    'PAYMENT_DEVICE_TAMPERING',
    'DOCUMENT_RETENTION',
    'NO_VISIBLE_PRICE',
    'UNFULFILLED_PACKAGE',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.complaint_severity AS ENUM (
    'LOW',
    'MEDIUM',
    'HIGH',
    'CRITICAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.complaints
    ADD COLUMN IF NOT EXISTS category public.complaint_category NOT NULL DEFAULT 'OTHER',
    ADD COLUMN IF NOT EXISTS severity public.complaint_severity NOT NULL DEFAULT 'MEDIUM';

CREATE INDEX IF NOT EXISTS ix_complaints_category
    ON public.complaints (category, status, opened_at DESC);
CREATE INDEX IF NOT EXISTS ix_complaints_severity
    ON public.complaints (severity, status, opened_at DESC);

-- Banderas internas por prestador. No se exponen en la búsqueda pública.
CREATE OR REPLACE VIEW public.v_provider_risk_flags AS
SELECT p.id AS provider_id,
       p.business_name,
       p.host_id,
       count(c.id) FILTER (WHERE c.status = 'OPEN')::int AS open_complaints,
       count(c.id) FILTER (WHERE c.status = 'UPHELD')::int AS upheld_complaints,
       count(c.id) FILTER (WHERE c.status = 'DISMISSED')::int AS dismissed_complaints,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.severity = 'CRITICAL'
       )::int AS critical_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.severity = 'HIGH'
       )::int AS high_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'PRICE_ABUSE'
       )::int AS price_abuse_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'HARASSMENT'
       )::int AS harassment_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'MISLEADING_ADVERTISING'
       )::int AS misleading_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'SAFETY_INSURANCE'
       )::int AS safety_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'FREE_SAMPLE_TRAP'
       )::int AS free_sample_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'PAYMENT_DEVICE_TAMPERING'
       )::int AS payment_device_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'DOCUMENT_RETENTION'
       )::int AS document_retention_open,
       count(c.id) FILTER (
         WHERE c.status = 'OPEN' AND c.category = 'NO_VISIBLE_PRICE'
       )::int AS no_visible_price_open,
       count(c.id) FILTER (
         WHERE c.status = 'UPHELD'
           AND c.opened_at >= now() - interval '180 days'
       )::int AS recent_upheld_180d,
       max(c.opened_at) AS last_complaint_at,
       CASE
         WHEN count(c.id) FILTER (
           WHERE c.status = 'OPEN' AND c.severity = 'CRITICAL'
         ) > 0
         OR count(c.id) FILTER (
           WHERE c.status = 'UPHELD'
             AND c.opened_at >= now() - interval '180 days'
         ) >= 3
           THEN 'CRITICAL'
         WHEN count(c.id) FILTER (
           WHERE c.status = 'OPEN' AND c.severity = 'HIGH'
         ) > 0
         OR count(c.id) FILTER (
           WHERE c.status = 'UPHELD'
             AND c.opened_at >= now() - interval '180 days'
         ) >= 2
           THEN 'HIGH'
         WHEN count(c.id) FILTER (WHERE c.status = 'OPEN') > 0
         OR count(c.id) FILTER (
           WHERE c.status = 'UPHELD'
             AND c.opened_at >= now() - interval '180 days'
         ) >= 1
           THEN 'MEDIUM'
         ELSE 'LOW'
       END AS risk_level
  FROM public.providers p
  LEFT JOIN public.seals s ON s.provider_id = p.id
  LEFT JOIN public.complaints c ON c.seal_id = s.id
 GROUP BY p.id, p.business_name, p.host_id;

COMMENT ON VIEW public.v_provider_risk_flags IS
    'Banderas internas de riesgo por quejas. Uso de anfitrión/administración.';
COMMENT ON COLUMN public.complaints.category IS
    'Motivo principal de la queja, alineado con las quejas frecuentes del sector.';
COMMENT ON COLUMN public.complaints.severity IS
    'Severidad operativa para priorizar revisión; no es una sanción automática.';

COMMIT;
