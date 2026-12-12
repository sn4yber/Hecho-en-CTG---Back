-- Módulos de capacitación iniciales (configuración, no datos de demo).
--
-- La capacitación es progresiva: no bloquea sello, búsqueda, reservas ni
-- formalización. Solo suma puntos y, si se configura, cuenta para el bono.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/training-modules.sql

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

  INSERT INTO training_modules (position, code, title, description, points_reward, active)
  VALUES
    (1, 'ATENCION_TURISTA', 'Atención al turista',
     'Trato cercano, expectativas claras y manejo de quejas en el puesto.',
     100, true),
    (2, 'HIGIENE_MANIPULACION', 'Higiene y manipulación de alimentos',
     'Buenas prácticas de limpieza, conservación y manipulación para vender con confianza.',
     150, true),
    (3, 'PRECIOS_FINANZAS', 'Precios justos y finanzas del puesto',
     'Cómo calcular costos, fijar un precio justo y separar la plata del negocio.',
     150, true)
  ON CONFLICT (code) DO UPDATE
    SET position = EXCLUDED.position,
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        points_reward = EXCLUDED.points_reward,
        active = EXCLUDED.active,
        updated_at = now();
END
$seed$;

COMMIT;
