-- Redacta datos sensibles del registro de auditoría.
--
-- El trigger `audit_row_change()` guardaba `to_jsonb(NEW)` completo. En la tabla
-- `users` eso incluía `password_hash`, dejando el hash bcrypt de cada usuario
-- legible en `audit_log`. La auditoría debe conservar la traza del cambio, pero
-- nunca credenciales.
--
-- Aplicar con:
--   psql "$DATABASE_URL" -f db/patches/2026-12-11-audit-redact-password-hash.sql

BEGIN;

CREATE OR REPLACE FUNCTION public.audit_row_change() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  rec jsonb;
BEGIN
  rec := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;

  IF TG_TABLE_NAME = 'users' THEN
    rec := rec - 'password_hash';
  END IF;

  INSERT INTO audit_log(actor_user_id, actor_role, action, table_name, record_id, old_data, new_data)
  VALUES (NULLIF(current_setting('app.current_user_id', true), '')::uuid,
          NULLIF(current_setting('app.current_role', true), ''),
          TG_OP, TG_TABLE_NAME, rec->>'id',
          CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN
            CASE WHEN TG_TABLE_NAME = 'users' THEN to_jsonb(OLD) - 'password_hash'
                 ELSE to_jsonb(OLD) END
          END,
          CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN
            CASE WHEN TG_TABLE_NAME = 'users' THEN to_jsonb(NEW) - 'password_hash'
                 ELSE to_jsonb(NEW) END
          END);
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;

COMMIT;
