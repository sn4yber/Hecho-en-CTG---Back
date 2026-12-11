-- Superadmin inicial (solo para el hackathon / entorno de desarrollo).
--
-- Credenciales: admin@hacka.com / admin123
-- El hash corresponde a bcryptjs con costo 12. CAMBIAR la contraseña antes de
-- exponer la demo públicamente.
--
-- Uso (no expandir el `$` del hash en la shell):
--   psql "$DATABASE_URL" -f db/seeds/superadmin.sql
--
-- Es idempotente: si el correo ya existe, actualiza el hash y reactiva la cuenta,
-- y garantiza el rol ADMIN sin duplicarlo.

BEGIN;

DO $seed$
DECLARE
  v_user_id uuid;
BEGIN
  SELECT id INTO v_user_id
    FROM users
   WHERE email = 'admin@hacka.com';

  IF v_user_id IS NULL THEN
    v_user_id := gen_random_uuid();
  END IF;

  -- Atribuye la auditoría de este seed al propio superadmin.
  PERFORM set_config('app.current_user_id', v_user_id::text, true);
  PERFORM set_config('app.current_role', 'ADMIN', true);

  INSERT INTO users (id, full_name, email, phone, password_hash)
  VALUES (
    v_user_id,
    'Superadmin',
    'admin@hacka.com',
    NULL,
    '$2b$12$5ZU2E2JnOwh1kPCZlLSAMOpkuU41niciWx6Lj9R38KFyDt6o4eWVC'
  )
  ON CONFLICT (email) DO UPDATE
    SET password_hash = EXCLUDED.password_hash,
        is_active     = true,
        updated_at    = now();

  INSERT INTO user_roles (user_id, role)
  VALUES (v_user_id, 'ADMIN')
  ON CONFLICT (user_id, role) DO NOTHING;
END
$seed$;

COMMIT;
