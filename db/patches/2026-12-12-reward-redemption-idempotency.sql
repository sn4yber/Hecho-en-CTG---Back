-- Idempotencia para canjes de beneficios.
--
-- Un mismo client puede reintentar la solicitud con la misma idempotency_key y
-- recibir el canje existente sin volver a descontar puntos.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-reward-redemption-idempotency.sql

BEGIN;

ALTER TABLE public.reward_redemptions
    ADD COLUMN IF NOT EXISTS idempotency_key text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.reward_redemptions) THEN
    ALTER TABLE public.reward_redemptions
      ALTER COLUMN idempotency_key SET NOT NULL;
  END IF;
END $$;

-- ON CONFLICT necesita un constraint único inferible; un índice parcial no sirve.
ALTER TABLE public.reward_redemptions
    DROP CONSTRAINT IF EXISTS reward_redemptions_idempotency_key_key;

ALTER TABLE public.reward_redemptions
    ADD CONSTRAINT reward_redemptions_idempotency_key_key UNIQUE (idempotency_key);

DROP INDEX IF EXISTS public.uq_reward_redemptions_idempotency;

COMMIT;
