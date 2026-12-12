# Modelo de datos — Sello Local

Esquema centralizado en PostgreSQL. La migración que añade el motor de gamificación,
beneficios, bono, capacitación, chat, recomendaciones, RNT y comisiones es:

- `db/patches/2026-12-12-centralized-gamification.sql`
- `db/patches/2026-12-12-formalization-journey.sql`
- `db/patches/2026-12-12-positioning.sql`
- `db/patches/2026-12-12-provider-invitations.sql`
- `db/patches/2026-12-12-reward-redemption-idempotency.sql`
- `db/patches/2026-12-12-conversations-services.sql`
- `db/patches/2026-12-12-tourist-onboarding.sql`
- `db/patches/2026-12-12-media-availability.sql`
- `db/patches/2026-12-12-complaint-taxonomy.sql`
- `db/patches/2026-12-12-price-transparency.sql`
- `db/patches/2026-12-12-price-transparency-views.sql`
- `db/patches/2026-12-12-platform-fee-one-time-codes.sql`
- `db/patches/2026-12-12-levels-formalization.sql`
- `db/patches/2026-12-11-auth-sessions.sql`
- `db/patches/2026-12-11-audit-redact-password-hash.sql`

Semillas actuales (configuración, no datos de demo):

- `db/seeds/superadmin.sql`
- `db/seeds/system-settings.sql`
- `db/seeds/formalization-steps.sql`
- `db/seeds/positioning.sql`
- `db/seeds/commission-settings.sql`
- `db/seeds/training-modules.sql`
- `db/seeds/point-rules.sql`
- `db/seeds/formalization-grant.sql`

## Convenciones

> **El fin del modelo es la formalización.** `formalization_steps`,
> `provider_formalization_progress`, `rnt_records`, `verification_events` y
> `formalization_grants` son el núcleo. `rewards`, `reward_redemptions`, `levels`,
> `badges` y `challenges` son medios complementarios para sostener la ruta.

- IDs UUID; fechas `timestamptz`; montos `numeric` en COP.
- Enums de PostgreSQL para estados.
- `audit_log` inmutable; `audit_row_change()` registra actor y rol.
- Libro de puntos y eventos financieros inmutables.
- Saldo materializado con vista de reconstrucción.
- Borrado lógico/estados; no se borra historia crítica.

## Dominios y tablas

### Identidad y acceso

| Tabla | Propósito |
|---|---|
| `users` | Cuenta, email/teléfono, hash, estado |
| `user_roles` | Roles (`ADMIN`, `HOST`, `PROVIDER`, `TOURIST`, `AUDITOR`) |
| `tourists` | Perfil del turista: país, documento, viaje, contacto de emergencia y consentimiento de trazabilidad |
| `data_consents` | Consentimiento de datos (inmutable) |
| `auth_sessions` | Sesiones + refresh token hasheado |
| `security_events` | Eventos de seguridad (inmutable) |
| `provider_invitations` | Código de un solo uso para reclamar cuenta |

### Catálogos y territorio

| Tabla | Propósito |
|---|---|
| `neighborhoods` | Barrios |
| `service_categories` | Categorías |
| `hosts` | Anfitriones comunitarios |
| `host_neighborhoods` | Barrios que cubre cada anfitrión |
| `system_settings` | Parámetros configurables |

### Prestadores, sellos y precios

| Tabla | Propósito |
|---|---|
| `providers` | Perfil del prestador (una unidad de servicio) |
| `seals` | Sello vivo (uno por prestador, código corto único) |
| `seal_events` | Historial de sello (inmutable) |
| `provider_status_history` | Historial de estado (inmutable) |
| `reference_prices` | Precio vigente e histórico |
| `provider_services` | Oferta concreta: nombre, precio, unidad, incluye/excluye, duración y foto |
| `provider_availability` | Ventanas semanales de atención |
| `provider_blackout_dates` | Fechas puntuales sin atención |
| `media` | Metadatos de fotos y archivos |

> El prestador sigue siendo la unidad de servicio y el sello activo lo publica. La
> tabla `provider_services` es una capa opcional para que el prestador detalle sus
> ofertas sin reemplazar el sello.

### Interacción turística

| Tabla | Propósito |
|---|---|
| `reviews` | Calificaciones (una por prestador/día; `booking_id` opcional) |
| `complaints` | Quejas con categoría, severidad, evidencia y resolución |
| `v_provider_risk_flags` | Banderas internas de riesgo por prestador |
| `rating_alerts` | Alertas por promedio bajo |
| `bookings` | Reservas con monto cotizado, monto final, confirmación y comprobante |
| `conversations` | Conversaciones turista-prestador |
| `messages` | Mensajes |
| `recommendations` | Recomendaciones validadas |

### Formalización

| Tabla | Propósito |
|---|---|
| `formalization_steps` | Pasos CIIU → Cámara → RNT → oferta formal |
| `provider_formalization_progress` | Progreso por prestador/paso |
| `rnt_records` | Historial del RNT, estado, fechas y `document_id` |
| `verification_events` | Verificaciones de documentos/procesos (inmutable) |
| `documents` | Metadatos de soportes en almacenamiento privado |
| `provider_journey` | Etapa actual de la ruta y próxima acción |
| `journey_events` | Transiciones de etapa con actor (inmutable) |
| `success_cases` | Testimonio autorizado, métricas antes/después y publicación |

La vista `v_provider_public` expone `formalization_status` (`FORMALIZED`, `IN_PROCESS`,
`NOT_FORMALIZED`) para que el turista distinga el Sello Local del Formalizado.

### Capacitación progresiva

| Tabla | Propósito |
|---|---|
| `training_modules` | Módulos cortos |
| `provider_training_progress` | Avance por módulo (no bloquea el sello) |

### Motor de puntos

| Tabla | Propósito |
|---|---|
| `domain_events` | Eventos de dominio + idempotencia |
| `point_rules` | Reglas versionadas por evento |
| `point_transactions` | Libro inmutable (puntos con signo) |
| `provider_point_balances` | Saldo materializado y nivel |
| `levels` | Niveles por puntos históricos |
| `badges` / `provider_badges` | Insignias y logros |
| `challenges` / `provider_challenge_progress` | Retos y avance |

### Posicionamiento

| Tabla/vista | Propósito |
|---|---|
| `scoring_config` | Pesos, prior bayesiano y mínimos del score |
| `provider_tiers` | Escalones y requisitos (Primer Escalón → Gloria) |
| `provider_tier_history` | Cambios de escalón (inmutable) |
| `v_provider_metrics` | Ventas, ingresos, reseñas, quejas y formalización |
| `v_provider_positioning` | Score, componentes, escalón y ranking |

`neighborhoods` incorpora `locality`, `zone_type` y `beach_zone`.
`service_categories` incorpora `group_code` y `requires_rnt` para diferenciar
actividades formales y oficios de playa.

## Invariante de la escalera

Nadie salta la escalera: un prestador formalizado empieza en el Primer Escalón y debe
cumplir ventas, reseñas, tiempo y cero quejas. La formalización suma +15 al score y da
badge, pero **no otorga Mirador ni Gloria automáticos**.

### Beneficios y bono

| Tabla | Propósito |
|---|---|
| `rewards` | Catálogo de beneficios |
| `reward_redemptions` | Canjes |
| `program_budgets` | Presupuesto por periodo |
| `budget_movements` | Reserva/liberación/pago (inmutable) |
| `formalization_grants` | Bono único de formalización |
| `formalization_grant_events` | Historial de decisiones (inmutable) |

### Tarifa de plataforma y códigos

| Tabla | Propósito |
|---|---|
| `platform_fee_config` | Tarifa de reserva y participaciones |
| `booking_fee_breakdown` | Desglose auditable por reserva |
| `one_time_codes` | Códigos de un solo uso para calificar/reportar o walk-in |
| `seal_appeals` | Apelaciones de pausa del sello |
| `formalization_fund_ledger` | Libro inmutable del fondo de formalización |

### Comisiones

| Tabla | Propósito |
|---|---|
| `commission_rules` | Tasa vigente |
| `commission_events` | Comisión por reserva completada |

### Auditoría

| Tabla | Propósito |
|---|---|
| `audit_log` | Cambios por tabla/registro con actor (inmutable) |

## Invariantes de integridad

- Un prestador tiene **un solo sello vivo** (`status <> REVOKED`).
- Un prestador tiene **un solo precio vigente** (`valid_to IS NULL`).
- Una reseña por turista/prestador/día; una reseña por reserva si `booking_id` existe.
- Un evento de puntos no se otorga dos veces (`idempotency_key` único).
- El libro de puntos es inmutable; corregir = `REVERSAL`/`ADJUSTMENT`.
- Saldo materializado no negativo y reconstruible desde el libro.
- Un prestador no puede tener más de un bono `APPROVED`/`PAID`/`CLOSED`.
- Presupuesto: `committed + paid <= amount`.
- Una comisión por reserva (`booking_id` único).
- Una recomendación por usuario/prestador.
- Código de sello y código de reclamo únicos.
- `audit_log`, `seal_events`, `point_transactions`, `formalization_grant_events`,
  `budget_movements`, `verification_events` son inmutables.

## Vistas

| Vista | Uso |
|---|---|
| `v_provider_public` | Prestadores con sello `ACTIVE` para búsqueda/QR |
| `v_provider_timeline` | Línea de tiempo del prestador |
| `v_provider_point_balance` | Reconstrucción del saldo desde el libro |

## Triggers clave

| Trigger/función | Efecto |
|---|---|
| `apply_seal_event()` | Actualiza sello, estado del prestador y resuelve queja |
| `review_rules()` | Valida sello activo y prohíbe autocalificación de prestador |
| `check_rating_threshold()` | Crea alerta y evento `RATING_ALERT` |
| `log_provider_status()` | Historial de estado del prestador |
| `audit_row_change()` | Auditoría con actor/rol |
| `forbid_mutation()` | Bloquea update/delete en tablas inmutables |
| `set_updated_at()` | Mantiene `updated_at` en tablas nuevas |

## Siguiente paso técnico

El esquema y los servicios del motor ya están implementados:

1. Emisión de eventos de dominio desde reservas, reseñas, sellos y capacitación.
2. Evaluación de reglas, idempotencia y libro de puntos.
3. Saldo y nivel; faltan insignias/retos administrables.
4. Catálogo de beneficios, canje y reverso.
5. Solicitud, revisión, aprobación, pago y cierre del bono con control presupuestal.

Pendiente para después del piloto: recordatorios/nudges, chat/recomendaciones,
insignias/retos, liquidación de comisiones y datos de demo.
