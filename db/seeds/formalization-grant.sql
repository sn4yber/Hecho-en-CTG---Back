-- Configuración inicial del bono de formalización y su presupuesto.
--
-- El bono es único por prestador. La capacitación es progresiva: por defecto
-- NO se exige para el bono; se puede activar con
-- PATCH /api/v1/admin/formalization/grant-settings.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/formalization-grant.sql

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
    ('formalization_grant_points_required', '500'::jsonb, v_admin),
    ('formalization_grant_min_completed_bookings', '3'::jsonb, v_admin),
    ('formalization_grant_min_days_active', '0'::jsonb, v_admin),
    ('formalization_grant_amount_cop', '150000'::jsonb, v_admin),
    ('formalization_grant_requires_training', 'false'::jsonb, v_admin)
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_by = EXCLUDED.updated_by,
        updated_at = now();

  INSERT INTO program_budgets (
    code, name, period_start, period_end, amount_cop, active
  )
  VALUES (
    'PILOTO-2026',
    'Presupuesto piloto de formalización 2026',
    '2026-01-01',
    '2026-12-31',
    5000000,
    true
  )
  ON CONFLICT (code) DO UPDATE
    SET name = EXCLUDED.name,
        period_start = EXCLUDED.period_start,
        period_end = EXCLUDED.period_end,
        amount_cop = EXCLUDED.amount_cop,
        active = EXCLUDED.active,
        updated_at = now();
END
$seed$;

COMMIT;
