-- Tasas de comisión iniciales.
--
-- 5% base para prestadores no formalizados.
-- 3% para prestadores formalizados (RNT activo): premio a la formalización.
--
-- Si se ajusta, usar PATCH /api/v1/admin/commission-settings.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/commission-settings.sql

BEGIN;

DO $seed$
DECLARE
  v_admin uuid;
BEGIN
  SELECT id INTO v_admin FROM users WHERE email = 'admin@hacka.com';

  IF v_admin IS NOT NULL THEN
    PERFORM set_config('app.current_user_id', v_admin::text, true);
    PERFORM set_config('app.current_role', 'ADMIN', true);
  END IF;

  INSERT INTO system_settings (key, value, updated_by)
  VALUES
    ('commission_rate_percent', '5'::jsonb, v_admin),
    ('commission_rate_formalized_percent', '3'::jsonb, v_admin)
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_by = EXCLUDED.updated_by,
        updated_at = now();
END
$seed$;

COMMIT;
