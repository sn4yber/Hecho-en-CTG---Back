-- Centralización del esquema para el motor de gamificación, beneficios y bono.
--
-- Añade lo que falta sin tocar las tablas existentes. Es idempotente: se puede
-- aplicar varias veces.
--
-- Decisiones de modelado:
--   * En Sello Local el prestador es la unidad de servicio. No se crea `services`;
--     "servicio publicado" se mapea al sello activo.
--   * `point_transactions.points` es un entero con signo:
--       EARN > 0, REDEEM < 0, REVERSAL (+/- según el movimiento original),
--       ADJUSTMENT +/-. El saldo es la suma.
--   * El bono de formalización es único por prestador/unidad económica.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-centralized-gamification.sql

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------

DO $$ BEGIN
  CREATE TYPE public.point_movement_type AS ENUM ('EARN', 'REDEEM', 'REVERSAL', 'ADJUSTMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.training_status AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'DONE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reward_type AS ENUM ('FORMALIZATION_GRANT', 'MATERIALS', 'VISIBILITY', 'TRAINING', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.redemption_status AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'DELIVERED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.grant_status AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'PAID', 'CLOSED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.recommendation_status AS ENUM ('PENDING', 'VALIDATED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.conversation_status AS ENUM ('OPEN', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.commission_status AS ENUM ('PENDING', 'SETTLED', 'REVERSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.budget_movement_type AS ENUM ('RESERVE', 'RELEASE', 'PAY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.domain_event_status AS ENUM ('PENDING', 'PROCESSED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.rnt_status AS ENUM ('NOT_VERIFIED', 'NOT_REQUIRED', 'NO_RNT', 'IN_PROCESS', 'ACTIVE', 'EXPIRED', 'SUSPENDED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.verification_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- 2. Utilidades
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Extensiones a tablas existentes
-- ---------------------------------------------------------------------------

ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS booking_id uuid;

DO $$ BEGIN
  ALTER TABLE public.reviews
    ADD CONSTRAINT reviews_booking_id_fkey FOREIGN KEY (booking_id) REFERENCES public.bookings(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_reviews_booking
    ON public.reviews (booking_id) WHERE booking_id IS NOT NULL;

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS amount_cop numeric(12,2);
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS tourist_confirmed_at timestamp with time zone;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS completed_at timestamp with time zone;
ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS cancelled_at timestamp with time zone;

DO $$ BEGIN
  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_amount_cop_check CHECK (amount_cop IS NULL OR amount_cop >= 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS ix_bookings_provider_status
    ON public.bookings (provider_id, status);
CREATE INDEX IF NOT EXISTS ix_bookings_tourist_status
    ON public.bookings (tourist_id, status);

-- ---------------------------------------------------------------------------
-- 4. Capacitación progresiva
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.training_modules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    position integer NOT NULL UNIQUE,
    code text NOT NULL UNIQUE,
    title text NOT NULL,
    description text,
    points_reward integer NOT NULL DEFAULT 0 CHECK (points_reward >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_training_progress (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    module_id uuid NOT NULL REFERENCES public.training_modules(id),
    status public.training_status NOT NULL DEFAULT 'NOT_STARTED',
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    evidence_note text,
    score numeric(5,2),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_training_progress_unique UNIQUE (provider_id, module_id)
);

CREATE INDEX IF NOT EXISTS ix_provider_training_provider
    ON public.provider_training_progress (provider_id, status);

-- ---------------------------------------------------------------------------
-- 5. Puntos: reglas, eventos y libro
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.point_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    points integer NOT NULL CHECK (points > 0),
    conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
    limits jsonb NOT NULL DEFAULT '{}'::jsonb,
    active boolean NOT NULL DEFAULT true,
    effective_from timestamp with time zone NOT NULL DEFAULT now(),
    effective_to timestamp with time zone,
    created_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT point_rules_event_version_unique UNIQUE (event_type, version),
    CONSTRAINT point_rules_effective_check CHECK (effective_to IS NULL OR effective_to > effective_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_point_rules_active
    ON public.point_rules (event_type) WHERE active;

CREATE TABLE IF NOT EXISTS public.domain_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type text NOT NULL,
    aggregate_type text NOT NULL,
    aggregate_id uuid,
    provider_id uuid REFERENCES public.providers(id),
    payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    idempotency_key text NOT NULL UNIQUE,
    status public.domain_event_status NOT NULL DEFAULT 'PENDING',
    error text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    processed_at timestamp with time zone
);

CREATE INDEX IF NOT EXISTS ix_domain_events_provider
    ON public.domain_events (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_domain_events_status
    ON public.domain_events (status, created_at);

CREATE TABLE IF NOT EXISTS public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    event_type text NOT NULL,
    movement_type public.point_movement_type NOT NULL,
    points integer NOT NULL CHECK (points <> 0),
    reference_type text,
    reference_id uuid,
    idempotency_key text NOT NULL UNIQUE,
    rule_id uuid REFERENCES public.point_rules(id),
    rule_version integer,
    domain_event_id uuid REFERENCES public.domain_events(id),
    reversal_of_id uuid REFERENCES public.point_transactions(id),
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_point_transactions_provider
    ON public.point_transactions (provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_point_transactions_reference
    ON public.point_transactions (reference_type, reference_id);
CREATE INDEX IF NOT EXISTS ix_point_transactions_event
    ON public.point_transactions (event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.levels (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    position integer NOT NULL UNIQUE,
    min_lifetime_points integer NOT NULL DEFAULT 0 CHECK (min_lifetime_points >= 0),
    benefits text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_point_balances (
    provider_id uuid PRIMARY KEY REFERENCES public.providers(id),
    balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
    lifetime_earned integer NOT NULL DEFAULT 0 CHECK (lifetime_earned >= 0),
    lifetime_redeemed integer NOT NULL DEFAULT 0 CHECK (lifetime_redeemed >= 0),
    level_id uuid REFERENCES public.levels(id),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE OR REPLACE VIEW public.v_provider_point_balance AS
SELECT p.id AS provider_id,
       COALESCE(SUM(pt.points), 0)::integer AS balance,
       COALESCE(SUM(CASE WHEN pt.points > 0 THEN pt.points ELSE 0 END), 0)::integer AS lifetime_earned,
       COALESCE(SUM(CASE WHEN pt.points < 0 THEN -pt.points ELSE 0 END), 0)::integer AS lifetime_redeemed
  FROM public.providers p
  LEFT JOIN public.point_transactions pt ON pt.provider_id = p.id
 GROUP BY p.id;

-- ---------------------------------------------------------------------------
-- 6. Niveles, insignias y retos
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.badges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    description text,
    criteria jsonb NOT NULL DEFAULT '{}'::jsonb,
    points_reward integer NOT NULL DEFAULT 0 CHECK (points_reward >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_badges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    badge_id uuid NOT NULL REFERENCES public.badges(id),
    awarded_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_badges_unique UNIQUE (provider_id, badge_id)
);

CREATE TABLE IF NOT EXISTS public.challenges (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    description text,
    starts_at timestamp with time zone NOT NULL,
    ends_at timestamp with time zone NOT NULL,
    target_event_type text NOT NULL,
    target_count integer NOT NULL CHECK (target_count > 0),
    points_reward integer NOT NULL DEFAULT 0 CHECK (points_reward >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT challenges_dates_check CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.provider_challenge_progress (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    challenge_id uuid NOT NULL REFERENCES public.challenges(id),
    progress integer NOT NULL DEFAULT 0 CHECK (progress >= 0),
    completed_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT provider_challenge_progress_unique UNIQUE (provider_id, challenge_id)
);

-- ---------------------------------------------------------------------------
-- 7. Beneficios y canjes
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rewards (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    description text,
    reward_type public.reward_type NOT NULL,
    points_required integer NOT NULL CHECK (points_required > 0),
    stock integer CHECK (stock IS NULL OR stock >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reward_redemptions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    reward_id uuid NOT NULL REFERENCES public.rewards(id),
    points_used integer NOT NULL CHECK (points_used > 0),
    status public.redemption_status NOT NULL DEFAULT 'REQUESTED',
    requested_at timestamp with time zone NOT NULL DEFAULT now(),
    resolved_at timestamp with time zone,
    resolved_by uuid REFERENCES public.users(id),
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT reward_redemptions_resolution_check CHECK (
      (status = 'REQUESTED') = (resolved_at IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_reward_redemptions_provider
    ON public.reward_redemptions (provider_id, status);

-- ---------------------------------------------------------------------------
-- 8. Bono de formalización y presupuesto
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.program_budgets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    period_start date NOT NULL,
    period_end date NOT NULL,
    amount_cop numeric(14,2) NOT NULL CHECK (amount_cop >= 0),
    committed_cop numeric(14,2) NOT NULL DEFAULT 0 CHECK (committed_cop >= 0),
    paid_cop numeric(14,2) NOT NULL DEFAULT 0 CHECK (paid_cop >= 0),
    active boolean NOT NULL DEFAULT true,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT program_budgets_period_check CHECK (period_end > period_start),
    CONSTRAINT program_budgets_balance_check CHECK (committed_cop + paid_cop <= amount_cop)
);

CREATE TABLE IF NOT EXISTS public.formalization_grants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    reward_id uuid REFERENCES public.rewards(id),
    program_budget_id uuid REFERENCES public.program_budgets(id),
    points_used integer NOT NULL DEFAULT 0 CHECK (points_used >= 0),
    amount_cop numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount_cop >= 0),
    status public.grant_status NOT NULL DEFAULT 'DRAFT',
    requested_at timestamp with time zone NOT NULL DEFAULT now(),
    submitted_at timestamp with time zone,
    reviewed_by uuid REFERENCES public.users(id),
    reviewed_at timestamp with time zone,
    approved_by uuid REFERENCES public.users(id),
    approved_at timestamp with time zone,
    paid_at timestamp with time zone,
    closed_at timestamp with time zone,
    resolution_note text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_formalization_grants_one_per_provider
    ON public.formalization_grants (provider_id)
    WHERE status IN ('APPROVED', 'PAID', 'CLOSED');

CREATE INDEX IF NOT EXISTS ix_formalization_grants_provider
    ON public.formalization_grants (provider_id, status);
CREATE INDEX IF NOT EXISTS ix_formalization_grants_budget
    ON public.formalization_grants (program_budget_id, status);

CREATE TABLE IF NOT EXISTS public.formalization_grant_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grant_id uuid NOT NULL REFERENCES public.formalization_grants(id),
    event_type text NOT NULL,
    from_status public.grant_status,
    to_status public.grant_status NOT NULL,
    actor_user_id uuid REFERENCES public.users(id),
    reason text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_formalization_grant_events_grant
    ON public.formalization_grant_events (grant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.budget_movements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    budget_id uuid NOT NULL REFERENCES public.program_budgets(id),
    grant_id uuid REFERENCES public.formalization_grants(id),
    movement_type public.budget_movement_type NOT NULL,
    amount_cop numeric(14,2) NOT NULL CHECK (amount_cop > 0),
    created_by uuid REFERENCES public.users(id),
    note text,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_budget_movements_budget
    ON public.budget_movements (budget_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 9. Comisiones
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.commission_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_percent numeric(5,2) NOT NULL CHECK (rate_percent >= 0 AND rate_percent <= 100),
    active boolean NOT NULL DEFAULT true,
    effective_from timestamp with time zone NOT NULL DEFAULT now(),
    effective_to timestamp with time zone,
    created_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT commission_rules_effective_check CHECK (effective_to IS NULL OR effective_to > effective_from)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_rules_active
    ON public.commission_rules (active) WHERE active;

CREATE TABLE IF NOT EXISTS public.commission_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    commission_rule_id uuid REFERENCES public.commission_rules(id),
    amount_cop numeric(12,2) NOT NULL CHECK (amount_cop >= 0),
    rate_percent numeric(5,2) NOT NULL CHECK (rate_percent >= 0 AND rate_percent <= 100),
    commission_cop numeric(12,2) NOT NULL CHECK (commission_cop >= 0),
    status public.commission_status NOT NULL DEFAULT 'PENDING',
    created_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    settled_at timestamp with time zone
);

CREATE INDEX IF NOT EXISTS ix_commission_events_provider
    ON public.commission_events (provider_id, status);

-- ---------------------------------------------------------------------------
-- 10. Documentos, chat, recomendaciones, RNT y verificaciones
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid REFERENCES public.users(id),
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    storage_key text NOT NULL UNIQUE,
    file_name text,
    mime_type text,
    size_bytes bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
    is_private boolean NOT NULL DEFAULT true,
    uploaded_by uuid REFERENCES public.users(id),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_documents_entity
    ON public.documents (entity_type, entity_id);

CREATE TABLE IF NOT EXISTS public.conversations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tourist_id uuid NOT NULL REFERENCES public.tourists(id),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    status public.conversation_status NOT NULL DEFAULT 'OPEN',
    provider_first_response_at timestamp with time zone,
    last_message_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_conversations_provider
    ON public.conversations (provider_id, status);
CREATE INDEX IF NOT EXISTS ix_conversations_tourist
    ON public.conversations (tourist_id, status);

CREATE TABLE IF NOT EXISTS public.messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES public.conversations(id),
    sender_user_id uuid NOT NULL REFERENCES public.users(id),
    content text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT messages_content_not_empty CHECK (length(btrim(content)) > 0)
);

CREATE INDEX IF NOT EXISTS ix_messages_conversation
    ON public.messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS public.recommendations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    recommender_user_id uuid NOT NULL REFERENCES public.users(id),
    status public.recommendation_status NOT NULL DEFAULT 'PENDING',
    note text,
    validated_by uuid REFERENCES public.users(id),
    validated_at timestamp with time zone,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT recommendations_unique UNIQUE (provider_id, recommender_user_id)
);

CREATE INDEX IF NOT EXISTS ix_recommendations_provider
    ON public.recommendations (provider_id, status);

CREATE TABLE IF NOT EXISTS public.rnt_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id uuid NOT NULL REFERENCES public.providers(id),
    rnt_number text,
    status public.rnt_status NOT NULL DEFAULT 'NO_RNT',
    registration_date date,
    expiration_date date,
    verified_at timestamp with time zone,
    verified_by uuid REFERENCES public.users(id),
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    CONSTRAINT rnt_records_dates_check CHECK (
      registration_date IS NULL OR expiration_date IS NULL OR expiration_date >= registration_date
    )
);

CREATE INDEX IF NOT EXISTS ix_rnt_records_provider
    ON public.rnt_records (provider_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS uq_rnt_records_number
    ON public.rnt_records (rnt_number) WHERE rnt_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.verification_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    event_type text NOT NULL,
    status public.verification_status NOT NULL DEFAULT 'PENDING',
    document_id uuid REFERENCES public.documents(id),
    verified_by uuid REFERENCES public.users(id),
    notes text,
    created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_verification_events_entity
    ON public.verification_events (entity_type, entity_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 11. Triggers de updated_at
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'training_modules', 'provider_training_progress', 'point_rules', 'levels',
    'badges', 'challenges', 'provider_challenge_progress', 'rewards',
    'reward_redemptions', 'program_budgets', 'formalization_grants',
    'commission_rules', 'commission_events', 'documents', 'conversations',
    'recommendations', 'rnt_records'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t, t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 12. Auditoría de tablas mutables
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'training_modules', 'provider_training_progress', 'point_rules', 'levels',
    'badges', 'provider_badges', 'challenges', 'provider_challenge_progress',
    'rewards', 'reward_redemptions', 'program_budgets', 'formalization_grants',
    'commission_rules', 'commission_events', 'documents', 'conversations',
    'recommendations', 'rnt_records'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS audit_%s ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER audit_%s AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.audit_row_change()', t, t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 13. Inmutabilidad del libro y de los eventos financieros
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'point_transactions', 'formalization_grant_events',
    'budget_movements', 'verification_events'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS immutable_%s ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER immutable_%s BEFORE UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.forbid_mutation()', t, t);
  END LOOP;
END $$;

COMMENT ON TABLE public.point_transactions IS
    'Libro inmutable de puntos. points es un entero con signo; el saldo es la suma.';
COMMENT ON TABLE public.formalization_grants IS
    'Bono único de primera formalización. Un prestador/unidad económica no puede tener más de uno aprobado, pagado o cerrado.';
COMMENT ON TABLE public.domain_events IS
    'Eventos de dominio para el motor de puntos, con idempotencia.';
COMMENT ON COLUMN public.point_transactions.points IS
    'EARN > 0, REDEEM < 0, REVERSAL compensa, ADJUSTMENT ajusta.';

COMMIT;
