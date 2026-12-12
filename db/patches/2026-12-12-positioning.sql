-- Motor de posicionamiento: métricas del prestador, score y escalones.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-positioning.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.scoring_config (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    rating_weight numeric(5,2) NOT NULL DEFAULT 35,
    sales_weight numeric(5,2) NOT NULL DEFAULT 25,
    formalization_weight numeric(5,2) NOT NULL DEFAULT 15,
    formalization_in_process_weight numeric(5,2) NOT NULL DEFAULT 7,
    complaint_weight numeric(5,2) NOT NULL DEFAULT 10,
    activity_weight numeric(5,2) NOT NULL DEFAULT 10,
    profile_weight numeric(5,2) NOT NULL DEFAULT 5,
    bayesian_prior_rating numeric(3,2) NOT NULL DEFAULT 4.0,
    bayesian_prior_count integer NOT NULL DEFAULT 5 CHECK (bayesian_prior_count > 0),
    min_reviews_for_rating integer NOT NULL DEFAULT 3 CHECK (min_reviews_for_rating >= 0),
    min_sales_for_sales integer NOT NULL DEFAULT 1 CHECK (min_sales_for_sales >= 0),
    sales_target integer NOT NULL DEFAULT 20 CHECK (sales_target > 0),
    complaint_penalty numeric(5,2) NOT NULL DEFAULT 3,
    complaint_window_days integer NOT NULL DEFAULT 180 CHECK (complaint_window_days > 0),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT scoring_config_weights_check CHECK (
      rating_weight + sales_weight + formalization_weight +
      complaint_weight + activity_weight + profile_weight = 100
    )
);

CREATE TABLE IF NOT EXISTS public.provider_tiers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    position integer NOT NULL UNIQUE CHECK (position > 0),
    min_score numeric(5,2) NOT NULL CHECK (min_score >= 0 AND min_score <= 100),
    min_sales integer NOT NULL DEFAULT 0 CHECK (min_sales >= 0),
    min_reviews integer NOT NULL DEFAULT 0 CHECK (min_reviews >= 0),
    min_days_active integer NOT NULL DEFAULT 0 CHECK (min_days_active >= 0),
    requires_formalization boolean NOT NULL DEFAULT false,
    benefits text,
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_tier_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    from_tier_id uuid REFERENCES public.provider_tiers(id),
    to_tier_id uuid REFERENCES public.provider_tiers(id),
    score numeric(5,2) NOT NULL,
    reason text,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_provider_tier_history_provider
    ON public.provider_tier_history (provider_id, created_at DESC);

-- Contexto geográfico y de actividad según las fuentes oficiales.
ALTER TABLE public.neighborhoods ADD COLUMN IF NOT EXISTS locality text;
ALTER TABLE public.neighborhoods ADD COLUMN IF NOT EXISTS zone_type text;
ALTER TABLE public.neighborhoods ADD COLUMN IF NOT EXISTS beach_zone text;

ALTER TABLE public.service_categories ADD COLUMN IF NOT EXISTS group_code text;
ALTER TABLE public.service_categories ADD COLUMN IF NOT EXISTS requires_rnt boolean NOT NULL DEFAULT false;

DROP VIEW IF EXISTS public.v_provider_positioning;
DROP VIEW IF EXISTS public.v_provider_metrics;

CREATE VIEW public.v_provider_metrics AS
SELECT p.id AS provider_id,
       p.business_name,
       p.neighborhood_id,
       p.category_id,
       p.status AS provider_status,
       p.created_at,
       FLOOR(EXTRACT(EPOCH FROM (now() - p.created_at)) / 86400)::int AS days_active,
       COALESCE(r.avg_rating, 0) AS avg_rating,
       COALESCE(r.review_count, 0) AS review_count,
       COALESCE(b.completed_bookings, 0) AS completed_bookings,
       COALESCE(b.requested_bookings, 0) AS requested_bookings,
       COALESCE(b.cancelled_bookings, 0) AS cancelled_bookings,
       COALESCE(b.revenue_cop, 0) AS revenue_cop,
       CASE
         WHEN COALESCE(b.completed_bookings, 0) > 0
           THEN ROUND(COALESCE(b.revenue_cop, 0) / b.completed_bookings, 2)
         ELSE 0
       END AS avg_ticket_cop,
       b.last_sale_at,
       COALESCE(c.upheld_complaints, 0) AS upheld_complaints,
       COALESCE(c.open_complaints, 0) AS open_complaints,
       COALESCE(rnt.formalization_status, 'NOT_FORMALIZED') AS formalization_status,
       COALESCE(s.has_active_seal, false) AS has_active_seal,
       COALESCE(rp.has_reference_price, false) AS has_reference_price,
       (p.business_name IS NOT NULL
        AND p.short_description IS NOT NULL
        AND p.category_id IS NOT NULL) AS profile_complete,
       COALESCE(b.total_bookings, 0) AS total_bookings
  FROM public.providers p
  LEFT JOIN LATERAL (
    SELECT round(avg(rv.rating), 2) AS avg_rating,
           count(*)::int AS review_count
      FROM public.reviews rv
      JOIN public.seals sx ON sx.id = rv.seal_id
     WHERE sx.provider_id = p.id
  ) r ON true
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_bookings,
           count(*) FILTER (WHERE status = 'REQUESTED')::int AS requested_bookings,
           count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled_bookings,
           count(*)::int AS total_bookings,
           COALESCE(SUM(amount_cop) FILTER (WHERE status = 'COMPLETED'), 0) AS revenue_cop,
           MAX(completed_at) FILTER (WHERE status = 'COMPLETED') AS last_sale_at
      FROM public.bookings
     WHERE provider_id = p.id
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (
             WHERE co.status = 'UPHELD'
               AND co.opened_at >= now() - interval '180 days'
           )::int AS upheld_complaints,
           count(*) FILTER (WHERE co.status = 'OPEN')::int AS open_complaints
      FROM public.complaints co
      JOIN public.seals sx ON sx.id = co.seal_id
     WHERE sx.provider_id = p.id
  ) c ON true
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
  ) rnt ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS(
      SELECT 1 FROM public.seals sx
       WHERE sx.provider_id = p.id AND sx.status = 'ACTIVE'
    ) AS has_active_seal
  ) s ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS(
      SELECT 1 FROM public.reference_prices rp
       WHERE rp.provider_id = p.id AND rp.valid_to IS NULL
    ) AS has_reference_price
  ) rp ON true;

CREATE VIEW public.v_provider_positioning AS
WITH base AS (
  SELECT m.*, sc.*
    FROM public.v_provider_metrics m
    CROSS JOIN public.scoring_config sc
),
scored AS (
  SELECT *,
         CASE
           WHEN review_count >= min_reviews_for_rating
             THEN LEAST(
               rating_weight,
               GREATEST(
                 0,
                 ROUND(
                   (((avg_rating * review_count + bayesian_prior_rating * bayesian_prior_count)
                     / (review_count + bayesian_prior_count)) - 1) / 4 * rating_weight,
                   2
                 )
               )
             )
           ELSE 0
         END AS rating_score,
         CASE
           WHEN completed_bookings >= min_sales_for_sales
             THEN LEAST(
               sales_weight,
               ROUND(
                 (sales_weight * ln(1 + completed_bookings) / ln(1 + sales_target))::numeric,
                 2
               )
             )
           ELSE 0
         END AS sales_score,
         CASE
           WHEN formalization_status = 'FORMALIZED' THEN formalization_weight
           WHEN formalization_status = 'IN_PROCESS' THEN formalization_in_process_weight
           ELSE 0
         END AS formalization_score,
         GREATEST(0, complaint_weight - complaint_penalty * upheld_complaints) AS complaint_score,
         CASE
           WHEN last_sale_at IS NULL THEN 0
           WHEN last_sale_at >= now() - interval '30 days' THEN activity_weight
           WHEN last_sale_at >= now() - interval '60 days' THEN activity_weight * 0.6
           WHEN last_sale_at >= now() - interval '90 days' THEN activity_weight * 0.3
           ELSE 0
         END AS activity_score,
         (CASE WHEN profile_complete THEN 2 ELSE 0 END
          + CASE WHEN has_reference_price THEN 2 ELSE 0 END
          + CASE WHEN has_active_seal THEN 1 ELSE 0 END) AS profile_score
    FROM base
),
total AS (
  SELECT *,
         ROUND(
           rating_score + sales_score + formalization_score +
           complaint_score + activity_score + profile_score,
           2
         ) AS score
    FROM scored
)
SELECT t.*,
       pt.id AS tier_id,
       pt.code AS tier_code,
       pt.name AS tier_name,
       pt.position AS tier_position,
       pt.benefits AS tier_benefits,
       RANK() OVER (
         PARTITION BY neighborhood_id
         ORDER BY score DESC, avg_rating DESC, review_count DESC
       ) AS neighborhood_rank,
       RANK() OVER (
         ORDER BY score DESC, avg_rating DESC, review_count DESC
       ) AS global_rank
  FROM total t
  LEFT JOIN LATERAL (
    SELECT *
      FROM public.provider_tiers pt
     WHERE pt.active
       AND pt.min_score <= t.score
       AND t.completed_bookings >= pt.min_sales
       AND t.review_count >= pt.min_reviews
       AND t.days_active >= pt.min_days_active
       AND (NOT pt.requires_formalization OR t.formalization_status = 'FORMALIZED')
     ORDER BY pt.position DESC
     LIMIT 1
  ) pt ON true;

DROP TRIGGER IF EXISTS trg_scoring_config_updated_at ON public.scoring_config;
CREATE TRIGGER trg_scoring_config_updated_at
    BEFORE UPDATE ON public.scoring_config
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_scoring_config ON public.scoring_config;
CREATE TRIGGER audit_scoring_config
    AFTER INSERT OR UPDATE OR DELETE ON public.scoring_config
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS trg_provider_tiers_updated_at ON public.provider_tiers;
CREATE TRIGGER trg_provider_tiers_updated_at
    BEFORE UPDATE ON public.provider_tiers
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS audit_provider_tiers ON public.provider_tiers;
CREATE TRIGGER audit_provider_tiers
    AFTER INSERT OR UPDATE OR DELETE ON public.provider_tiers
    FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();

DROP TRIGGER IF EXISTS immutable_provider_tier_history ON public.provider_tier_history;
CREATE TRIGGER immutable_provider_tier_history
    BEFORE UPDATE OR DELETE ON public.provider_tier_history
    FOR EACH ROW EXECUTE FUNCTION public.forbid_mutation();

COMMIT;
