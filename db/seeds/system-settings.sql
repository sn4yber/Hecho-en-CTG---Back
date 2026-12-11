-- Configuración inicial del sistema.
--
-- Umbral de alerta por calificaciones (RN-08). Sin estas claves el trigger
-- `check_rating_threshold()` no genera alertas. Ajustar con datos del piloto.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/system-settings.sql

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
    ('rating_alert_threshold', '3.5'::jsonb, v_admin),
    ('rating_alert_min_reviews', '3'::jsonb, v_admin)
  ON CONFLICT (key) DO UPDATE
    SET value = EXCLUDED.value,
        updated_by = EXCLUDED.updated_by,
        updated_at = now();
END
$seed$;

COMMIT;
