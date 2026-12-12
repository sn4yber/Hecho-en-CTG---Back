-- Configuración inicial del motor de posicionamiento.
--
-- Pesos del score y escalones. Ajustar con datos del piloto.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/seeds/positioning.sql

BEGIN;

INSERT INTO public.scoring_config (id)
VALUES (true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.provider_tiers (
  code, name, position, min_score, min_sales, min_reviews,
  min_days_active, requires_formalization, benefits, active
)
VALUES
  (
    'PRIMER_ESCALON', 'Primer escalón', 1, 0, 0, 0, 0, false,
    'Visible con sello, QR, precio de referencia y calificaciones.', true
  ),
  (
    'CONFIABLE', 'Confiable', 2, 25, 1, 0, 0, false,
    'Badge de confianza y mejor orden en la búsqueda.', true
  ),
  (
    'DESTACADO', 'Destacado', 3, 50, 5, 5, 30, false,
    'Mayor visibilidad en el barrio y en la búsqueda.', true
  ),
  (
    'MIRADOR', 'Mirador', 4, 75, 10, 8, 90, true,
    'Top de búsqueda, destacado y referidos del anfitrión.', true
  ),
  (
    'GLORIA', 'Gloria / Embajador', 5, 90, 20, 15, 180, true,
    'Reconocimiento público, mentoría y beneficios del programa.', true
  )
ON CONFLICT (code) DO UPDATE
  SET name = EXCLUDED.name,
      position = EXCLUDED.position,
      min_score = EXCLUDED.min_score,
      min_sales = EXCLUDED.min_sales,
      min_reviews = EXCLUDED.min_reviews,
      min_days_active = EXCLUDED.min_days_active,
      requires_formalization = EXCLUDED.requires_formalization,
      benefits = EXCLUDED.benefits,
      active = EXCLUDED.active;

COMMIT;
