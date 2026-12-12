-- Reglas de puntos iniciales (configuración del motor, no datos de demo).
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/point-rules.sql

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

  INSERT INTO point_rules (
    event_type, version, points, conditions, limits, active, created_by
  )
  VALUES
    ('PROVIDER_PROFILE_COMPLETED', 1, 50,
     '{}'::jsonb, '{}'::jsonb, true, v_admin),
    ('PROVIDER_PUBLISHED', 1, 30,
     '{}'::jsonb, '{}'::jsonb, true, v_admin),
    ('BOOKING_CONFIRMED', 1, 40,
     '{}'::jsonb, '{"perDay": 10}'::jsonb, true, v_admin),
    ('INQUIRY_ANSWERED', 1, 10,
     '{}'::jsonb, '{"perDay": 20}'::jsonb, true, v_admin),
    ('BOOKING_COMPLETED', 1, 100,
     '{"requiresTouristConfirmation": true}'::jsonb, '{}'::jsonb, true, v_admin),
    ('REVIEW_RECEIVED', 1, 20,
     '{}'::jsonb, '{"perDay": 5}'::jsonb, true, v_admin),
    ('TRAINING_MODULE_COMPLETED', 1, 30,
     '{}'::jsonb, '{}'::jsonb, true, v_admin)
  ON CONFLICT (event_type, version) DO UPDATE
    SET points = EXCLUDED.points,
        conditions = EXCLUDED.conditions,
        limits = EXCLUDED.limits,
        active = EXCLUDED.active;
END
$seed$;

COMMIT;
