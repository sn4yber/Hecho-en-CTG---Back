# Modelo de datos — Sello Local

Esquema centralizado en PostgreSQL. La migración que añade el motor de gamificación,
beneficios, bono, capacitación, chat, recomendaciones, RNT y comisiones es:

- `db/patches/2026-12-12-centralized-gamification.sql`
- `db/patches/2026-12-12-provider-invitations.sql`
- `db/patches/2026-12-11-auth-sessions.sql`
- `db/patches/2026-12-11-audit-redact-password-hash.sql`

Semillas actuales (configuración, no datos de demo):

- `db/seeds/superadmin.sql`
- `db/seeds/system-settings.sql`
- `db/seeds/formalization-steps.sql`

## Convenciones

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
| `tourists` | Perfil del turista |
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

> En Sello Local el prestador **es la unidad de servicio**. No existe tabla `services`;
> “servicio publicado” se mapea a sello activo.

### Interacción turística

| Tabla | Propósito |
|---|---|
| `reviews` | Calificaciones (una por prestador/día; `booking_id` opcional) |
| `complaints` | Quejas (turista o anfitrión) |
| `rating_alerts` | Alertas por promedio bajo |
| `bookings` | Reservas (monto, confirmación del turista, cierre) |
| `conversations` | Conversaciones turista-prestador |
| `messages` | Mensajes |
| `recommendations` | Recomendaciones validadas |

### Formalización

| Tabla | Propósito |
|---|---|
| `formalization_steps` | Pasos CIIU → Cámara → RNT → oferta formal |
| `provider_formalization_progress` | Progreso por prestador/paso |
| `rnt_records` | Historial del RNT y su estado |
| `verification_events` | Verificaciones de documentos/procesos (inmutable) |
| `documents` | Metadatos de soportes en almacenamiento privado |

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

### Beneficios y bono

| Tabla | Propósito |
|---|---|
| `rewards` | Catálogo de beneficios |
| `reward_redemptions` | Canjes |
| `program_budgets` | Presupuesto por periodo |
| `budget_movements` | Reserva/liberación/pago (inmutable) |
| `formalization_grants` | Bono único de formalización |
| `formalization_grant_events` | Historial de decisiones (inmutable) |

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

Con el esquema listo, faltan los endpoints y servicios del motor:

1. Emisión de eventos de dominio desde reservas, reseñas, sellos y capacitación.
2. Evaluación de reglas, idempotencia y libro de puntos.
3. Saldo/niveles/insignias/retos.
4. Catálogo de beneficios y canje.
5. Solicitud, revisión, aprobación, pago y cierre del bono con control presupuestal.
