-- Pasos de formalización (RF-10).
--
-- El RNT es gratuito; el costo real está en el registro de Cámara de Comercio.
-- Los costos y tiempos quedan nulos hasta que el líder del proyecto los valide.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/formalization-steps.sql

BEGIN;

INSERT INTO formalization_steps (position, code, title, description, estimated_cost_cop, estimated_days)
VALUES
  (
    1,
    'CIIU',
    'Definir la actividad CIIU turística',
    'Revisar si la actividad del prestador corresponde a códigos CIIU turísticos. Es el punto de partida para poder registrarse.',
    NULL,
    NULL
  ),
  (
    2,
    'CAMARA',
    'Registrarse en la Cámara de Comercio',
    'Registrar el negocio con domicilio comercial y una actividad CIIU turística. Es el paso que más pesa para un prestador informal.',
    NULL,
    NULL
  ),
  (
    3,
    'RNT',
    'Tramitar el Registro Nacional de Turismo (RNT)',
    'Con el registro de Cámara de Comercio, tramitar el RNT. La inscripción y renovación son gratuitas. Se renueva cada año entre el 1 de enero y el 31 de marzo.',
    0,
    NULL
  ),
  (
    4,
    'FORMAL',
    'Ofrecer servicios como prestador formal',
    'Con el RNT vigente, ofrecer los servicios turísticos de forma formal y mantener actualizados los datos del registro.',
    NULL,
    NULL
  )
ON CONFLICT (code) DO UPDATE
  SET position = EXCLUDED.position,
      title = EXCLUDED.title,
      description = EXCLUDED.description,
      estimated_cost_cop = EXCLUDED.estimated_cost_cop,
      estimated_days = EXCLUDED.estimated_days;

UPDATE formalization_steps
   SET requires_step_id = (
     SELECT id FROM formalization_steps WHERE code = 'CIIU'
   )
 WHERE code = 'CAMARA';

UPDATE formalization_steps
   SET requires_step_id = (
     SELECT id FROM formalization_steps WHERE code = 'CAMARA'
   )
 WHERE code = 'RNT';

UPDATE formalization_steps
   SET requires_step_id = (
     SELECT id FROM formalization_steps WHERE code = 'RNT'
   )
 WHERE code = 'FORMAL';

COMMIT;
