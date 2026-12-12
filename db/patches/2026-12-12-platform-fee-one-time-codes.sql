-- Sprint 1 v1.3: tarifa de plataforma, códigos de un solo uso y precio público.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-platform-fee-one-time-codes.sql

BEGIN;

DO $$ BEGIN
  CREATE TYPE public.fee_status AS ENUM ('PENDING', 'FEE_PAID', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.platform_fee_config (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    fee_rate numeric(5,4) NOT NULL DEFAULT 0.1000 CHECK (fee_rate >= 0 AND fee_rate <= 1),
    max_fee_cap_cop numeric(12,2) NOT NULL DEFAULT 15000 CHECK (max_fee_cap_cop >= 0),
    gateway_share numeric(5,4) NOT NULL DEFAULT 0.1000 CHECK (gateway_share >= 0 AND gateway_share <= 1),
    formalization_share numeric(5,4) NOT NULL DEFAULT 0.4000 CHECK (formalization_share >= 0 AND formalization_share <= 1),
    community_share numeric(5,4) NOT NULL DEFAULT 0.1500 CHECK (community_share >= 0 AND community_share <= 1),
    platform_op_share numeric(5,4) NOT NULL DEFAULT 0.3500 CHECK (platform_op_share >= 0 AND platform_op_share <= 1),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT platform_fee_config_shares_check CHECK (
      gateway_share + formalization_share + community_share + platform_op_share = 1
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_platform_fee_config_active
    ON public.platform_fee_config (active) WHERE active;

INSERT INTO public.platform_fee_config DEFAULT VALUES
ON CONFLICT DO NOTHING;

ALTER TABLE public.bookings
    ADD COLUMN IF NOT EXISTS provider_price_cop numeric(12,2),
    ADD COLUMN IF NOT EXISTS platform_fee_cop numeric(12,2),
    ADD COLUMN IF NOT EXISTS remaining_amount_cop numeric(12,2),
    ADD COLUMN IF NOT EXISTS fee_status public.fee_status NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS fee_paid_at timestamp with time zone;

DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_provider_price_check
    CHECK (provider_price_cop IS NULL OR provider_price_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_platform_fee_check
    CHECK (platform_fee_cop IS NULL OR platform_fee_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_remaining_amount_check
    CHECK (remaining_amount_cop IS NULL OR remaining_amount_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.booking_fee_breakdown (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
    gateway_share_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (gateway_share_cop >= 0),
    formalization_share_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (formalization_share_cop >= 0),
    community_share_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (community_share_cop >= 0),
    platform_op_share_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (platform_op_share_cop >= 0),
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.one_time_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
    kind text NOT NULL DEFAULT 'BOOKING' CHECK (kind IN ('BOOKING', 'WALK_IN')),
    status text NOT NULL DEFAULT 'UNUSED' CHECK (status IN ('UNUSED', 'USED')),
    used_at timestamp with time zone,
    used_by_tourist_id uuid REFERENCES public.tourists(id) ON DELETE SET NULL,
    used_by_session_id text,
    created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT one_time_codes_used_check CHECK (
      (status = 'UNUSED' AND used_at IS NULL)
      OR (status = 'USED' AND used_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_one_time_codes_provider
    ON public.one_time_codes (provider_id, status, created_at DESC);

ALTER TABLE public.providers
    ADD COLUMN IF NOT EXISTS provider_type text NOT NULL DEFAULT 'STANDARD'
        CHECK (provider_type IN ('STANDARD', 'VOZ_DEL_BARRIO', 'GUIDE')),
    ADD COLUMN IF NOT EXISTS level text NOT NULL DEFAULT 'RECONOCIDO'
        CHECK (level IN ('RECONOCIDO', 'CAPACITADO', 'CONFIABLE', 'FORMALIZADO')),
    ADD COLUMN IF NOT EXISTS tip_voluntary boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS price_under_review boolean NOT NULL DEFAULT false;

ALTER TABLE public.reviews
    ADD COLUMN IF NOT EXISTS one_time_code_id uuid REFERENCES public.one_time_codes(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS charged_as_published boolean,
    ADD COLUMN IF NOT EXISTS guest_session_id text;

ALTER TABLE public.reviews
    ALTER COLUMN tourist_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_guest_day
    ON public.reviews (guest_session_id, seal_id, review_date)
    WHERE guest_session_id IS NOT NULL;

ALTER TABLE public.complaints
    ADD COLUMN IF NOT EXISTS one_time_code_id uuid REFERENCES public.one_time_codes(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS verified_purchase boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weight text NOT NULL DEFAULT 'LOW'
        CHECK (weight IN ('LOW', 'HIGH')),
    ADD COLUMN IF NOT EXISTS provider_reply text,
    ADD COLUMN IF NOT EXISTS provider_replied_at timestamp with time zone;

CREATE TABLE IF NOT EXISTS public.seal_appeals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seal_id uuid NOT NULL REFERENCES public.seals(id) ON DELETE CASCADE,
    provider_id uuid NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
    reason text NOT NULL,
    status text NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    resolved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
    resolution text,
    resolved_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_seal_appeals_provider
    ON public.seal_appeals (provider_id, status, created_at DESC);

CREATE OR REPLACE VIEW public.v_zone_price_stats AS
SELECT p.neighborhood_id,
       p.category_id,
       count(*)::int AS provider_count,
       min(rp.amount_cop)::float8 AS min_cop,
       max(rp.amount_cop)::float8 AS max_cop,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY rp.amount_cop)::float8 AS median_cop
  FROM public.providers p
  JOIN public.reference_prices rp
    ON rp.provider_id = p.id AND rp.valid_to IS NULL
 WHERE EXISTS (
   SELECT 1 FROM public.seals s
    WHERE s.provider_id = p.id AND s.status = 'ACTIVE'
 )
   AND NOT p.price_under_review
 GROUP BY p.neighborhood_id, p.category_id;

CREATE OR REPLACE VIEW public.v_provider_price_context AS
SELECT p.id AS provider_id,
       p.neighborhood_id,
       p.category_id,
       rp.amount_cop::float8 AS provider_price_cop,
       z.provider_count,
       z.min_cop,
       z.max_cop,
       z.median_cop,
       CASE
         WHEN z.provider_count >= 3 AND z.median_cop > 0
           THEN rp.amount_cop > (z.median_cop * 1.4)
         ELSE false
       END AS above_threshold
  FROM public.providers p
  LEFT JOIN public.reference_prices rp
    ON rp.provider_id = p.id AND rp.valid_to IS NULL
  LEFT JOIN public.v_zone_price_stats z
    ON z.neighborhood_id = p.neighborhood_id
   AND z.category_id IS NOT DISTINCT FROM p.category_id;

COMMENT ON TABLE public.platform_fee_config IS
    'Configuración de la tarifa de reserva de la plataforma.';
COMMENT ON TABLE public.one_time_codes IS
    'Códigos de un solo uso para calificar/reportar o servicios walk-in.';
COMMENT ON TABLE public.booking_fee_breakdown IS
    'Desglose auditable de la tarifa de reserva.';

COMMIT;
