-- La métrica de ingresos debe usar el monto final cuando exista.
--
-- Uso:
--   psql "$DATABASE_URL" -f db/patches/2026-12-12-price-transparency-views.sql

BEGIN;

CREATE OR REPLACE VIEW public.v_provider_metrics AS
SELECT p.id AS provider_id,
       p.business_name,
       p.neighborhood_id,
       p.category_id,
       p.status AS provider_status,
       p.created_at,
       FLOOR(EXTRACT(EPOCH FROM (now() - p.created_at)) / 86400)::int AS days_active,
       COALESCE(r.avg_rating, 0) AS avg_rating,
       COALESCE(r.review_count, 0) AS review_count,
       COALESCE(b.completed_bookings, 0) AS completed_bookings,
       COALESCE(b.requested_bookings, 0) AS requested_bookings,
       COALESCE(b.cancelled_bookings, 0) AS cancelled_bookings,
       COALESCE(b.revenue_cop, 0) AS revenue_cop,
       CASE
         WHEN COALESCE(b.completed_bookings, 0) > 0
           THEN ROUND(COALESCE(b.revenue_cop, 0) / b.completed_bookings, 2)
         ELSE 0
       END AS avg_ticket_cop,
       b.last_sale_at,
       COALESCE(c.upheld_complaints, 0) AS upheld_complaints,
       COALESCE(c.open_complaints, 0) AS open_complaints,
       COALESCE(rnt.formalization_status, 'NOT_FORMALIZED') AS formalization_status,
       COALESCE(s.has_active_seal, false) AS has_active_seal,
       COALESCE(rp.has_reference_price, false) AS has_reference_price,
       (p.business_name IS NOT NULL
        AND p.short_description IS NOT NULL
        AND p.category_id IS NOT NULL) AS profile_complete,
       COALESCE(b.total_bookings, 0) AS total_bookings
  FROM public.providers p
  LEFT JOIN LATERAL (
    SELECT round(avg(rv.rating), 2) AS avg_rating,
           count(*)::int AS review_count
      FROM public.reviews rv
      JOIN public.seals sx ON sx.id = rv.seal_id
     WHERE sx.provider_id = p.id
  ) r ON true
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (WHERE status = 'COMPLETED')::int AS completed_bookings,
           count(*) FILTER (WHERE status = 'REQUESTED')::int AS requested_bookings,
           count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled_bookings,
           count(*)::int AS total_bookings,
           COALESCE(
             SUM(COALESCE(final_amount_cop, amount_cop))
               FILTER (WHERE status = 'COMPLETED'),
             0
           ) AS revenue_cop,
           MAX(completed_at) FILTER (WHERE status = 'COMPLETED') AS last_sale_at
      FROM public.bookings
     WHERE provider_id = p.id
  ) b ON true
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER (
             WHERE co.status = 'UPHELD'
               AND co.opened_at >= now() - interval '180 days'
           )::int AS upheld_complaints,
           count(*) FILTER (WHERE co.status = 'OPEN')::int AS open_complaints
      FROM public.complaints co
      JOIN public.seals sx ON sx.id = co.seal_id
     WHERE sx.provider_id = p.id
  ) c ON true
  LEFT JOIN LATERAL (
    SELECT CASE
             WHEN rr.status = 'ACTIVE' THEN 'FORMALIZED'
             WHEN rr.status = 'IN_PROCESS' THEN 'IN_PROCESS'
             ELSE 'NOT_FORMALIZED'
           END AS formalization_status
      FROM public.rnt_records rr
     WHERE rr.provider_id = p.id
     ORDER BY rr.created_at DESC
     LIMIT 1
  ) rnt ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS(
      SELECT 1 FROM public.seals sx
       WHERE sx.provider_id = p.id AND sx.status = 'ACTIVE'
    ) AS has_active_seal
  ) s ON true
  LEFT JOIN LATERAL (
    SELECT EXISTS(
      SELECT 1 FROM public.reference_prices rp
       WHERE rp.provider_id = p.id AND rp.valid_to IS NULL
    ) AS has_reference_price
  ) rp ON true;

COMMIT;
