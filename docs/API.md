# API — Fase 1 (Identidad y catálogos)

Backend en Next.js Route Handlers sobre PostgreSQL. Esta versión cubre identidad,
onboarding asistido de prestadores, catálogos, prestadores/sellos, reseñas, quejas,
formalización, reservas y administración/auditoría. El motor de puntos y el bono de
formalización están mapeados en `docs/BUSINESS-RULES.md` y se implementan después de
cerrar sus decisiones de negocio.

## Convenciones

- **Base local:** `http://localhost:3000` (si el puerto está ocupado, Next usa el siguiente).
- **Prefijo:** `/api/v1`.
- **Formato:** JSON (`Content-Type: application/json`).
- **Fechas:** ISO 8601 en UTC cuando aplique.
- **IDs:** UUID v4.
- **Autenticación:** `Authorization: Bearer <accessToken>`.
- **Access token:** JWT de 15 minutos (`expiresIn: 900`).
- **Refresh token:** opaco, dura 30 días (`refreshExpiresIn: 2592000`), se guarda hasheado en `auth_sessions` y **rota en cada uso**.
- **Sesiones:** cada login/registro crea una sesión revocable. El access token queda ligado a la sesión (`sid`), así que un logout o una revocación invalidan el acceso de inmediato.
- **Roles:** `ADMIN`, `HOST`, `PROVIDER`, `TOURIST`, `AUDITOR`.

### Formato de error

Todas las respuestas de error usan el mismo sobre:

```json
{ "error": "Mensaje legible en español" }
```

| Código | Significado |
|---|---|
| `400` | Cuerpo o parámetros inválidos |
| `401` | Sin token, token inválido/expirado o credenciales incorrectas |
| `403` | Autenticado pero sin el rol requerido |
| `404` | Recurso no encontrado |
| `409` | Conflicto (email o teléfono ya registrado) |
| `500` | Error interno |

---

## Resumen de endpoints

| Método | Ruta | Auth | Rol | Descripción |
|---|---|---|---|---|
| `GET` | `/api/health` | No | — | Estado del servicio |
| `POST` | `/api/v1/auth/register` | No | — | Registro de turista, anfitrión o prestador |
| `POST` | `/api/v1/auth/login` | No | — | Inicio de sesión |
| `POST` | `/api/v1/auth/refresh` | No | — | Rotar refresh token y obtener tokens nuevos |
| `POST` | `/api/v1/auth/logout` | No | — | Revocar la sesión del refresh token |
| `GET` | `/api/v1/auth/me` | Bearer | cualquiera | Perfil y roles del usuario autenticado |
| `PATCH` | `/api/v1/auth/me` | Bearer | cualquiera | Actualizar nombre y teléfono |
| `GET` | `/api/v1/auth/sessions` | Bearer | cualquiera | Sesiones activas del usuario |
| `DELETE` | `/api/v1/auth/sessions/:id` | Bearer | propietario | Revocar una sesión |
| `POST` | `/api/v1/auth/change-password` | Bearer | cualquiera | Cambiar contraseña y cerrar otras sesiones |
| `POST` | `/api/v1/auth/claim` | No | — | Reclamar cuenta de prestador con código de un solo uso |
| `GET` | `/api/v1/tourists/me` | Bearer | TOURIST | Perfil y onboarding del turista |
| `PATCH` | `/api/v1/tourists/me` | Bearer | TOURIST | Completar/actualizar país, documento y viaje |
| `GET` | `/api/v1/admin/tourists` | Bearer | ADMIN/AUDITOR | Listar turistas para trazabilidad |
| `GET` | `/api/v1/admin/tourists/:id` | Bearer | ADMIN/AUDITOR | Detalle de trazabilidad del turista |
| `GET` | `/api/v1/providers` | No | — | Buscar prestadores con sello activo (`sort`, `formalization`) |
| `GET` | `/api/v1/providers/:id` | No | — | Detalle público: perfil, foto, servicios, disponibilidad y reseñas |
| `GET` | `/api/v1/providers/:id/availability` | No | — | Horarios y fechas bloqueadas |
| `GET` | `/api/v1/providers/:id/services` | No | — | Servicios públicos activos |
| `POST` | `/api/v1/media` | Bearer | TOURIST/PROVIDER | Subir foto de perfil o servicio |
| `GET` | `/api/v1/media/:id` | No | — | Servir una foto pública |
| `DELETE` | `/api/v1/media/:id` | Bearer | propietario/admin | Borrar una foto |
| `GET/POST` | `/api/v1/providers/me/availability` | Bearer | PROVIDER | Horarios semanales |
| `PATCH/DELETE` | `/api/v1/providers/me/availability/:id` | Bearer | PROVIDER | Editar/borrar horario |
| `POST` | `/api/v1/providers/me/blackout-dates` | Bearer | PROVIDER | Bloquear una fecha |
| `DELETE` | `/api/v1/providers/me/blackout-dates/:id` | Bearer | PROVIDER | Liberar una fecha |
| `GET` | `/api/v1/providers/me/positioning` | Bearer | PROVIDER | Score, escalón, próxima meta y criterios |
| `GET` | `/api/v1/providers/me/metrics` | Bearer | PROVIDER | Ventas, ingresos, rating, conversión |
| `GET` | `/api/v1/providers/me/level` | Bearer | PROVIDER | Nivel y requisitos |
| `POST` | `/api/v1/providers/me/confirm-active` | Bearer | PROVIDER | Confirmar actividad |
| `POST` | `/api/v1/providers/me/formalization/start` | Bearer | PROVIDER | Iniciar formalización |
| `GET` | `/api/v1/providers/me/formalization/deadline` | Bearer | PROVIDER | Estado de plazos 90/120/180 |
| `GET` | `/api/v1/providers/me/formalization-fund` | Bearer | PROVIDER | Saldo y movimientos del fondo |
| `POST` | `/api/v1/providers/me/seals/:id/appeal` | Bearer | PROVIDER | Apelar pausa |
| `PATCH` | `/api/v1/admin/seals/:id/appeal-resolution` | Bearer | ADMIN | Resolver apelación |
| `POST` | `/api/v1/hosts/me/complaints/:id/context` | Bearer | HOST | Aportar contexto |
| `GET` | `/api/v1/providers/me/earnings` | Bearer | PROVIDER | Bruto, comisión y neto |
| `GET` | `/api/v1/providers/me/earnings/commissions` | Bearer | PROVIDER | Comisiones por reserva |
| `GET` | `/api/v1/admin/commission-settings` | Bearer | ADMIN/AUDITOR | Tasas de comisión |
| `PATCH` | `/api/v1/admin/commission-settings` | Bearer | ADMIN | Ajustar tasas |
| `GET` | `/api/v1/hosts/me/leaderboard` | Bearer | HOST | Ranking de prestadores del barrio |
| `POST` | `/api/v1/hosts/me/providers` | Bearer | HOST | Registro asistido de prestador (sin email/contraseña) |
| `GET` | `/api/v1/providers/me` | Bearer | PROVIDER | Perfil propio del prestador |
| `PATCH` | `/api/v1/providers/me` | Bearer | PROVIDER | Actualizar perfil del prestador |
| `PUT` | `/api/v1/providers/me/reference-price` | Bearer | PROVIDER | Proponer precio de referencia |
| `PATCH` | `/api/v1/hosts/me/providers/:providerId/reference-price` | Bearer | HOST | Definir precio de referencia |
| `POST` | `/api/v1/providers/:id/seals` | Bearer | HOST | Otorgar sello |
| `PATCH` | `/api/v1/seals/:id/status` | Bearer | HOST | Pausar, reactivar o revocar sello |
| `GET` | `/api/v1/seals/code/:shortCode` | No | — | Resolver QR/código a prestador |
| `POST` | `/api/v1/reviews` | Bearer | TOURIST | Calificar por código corto/QR |
| `GET` | `/api/v1/providers/:id/reviews` | No | — | Reseñas públicas de un prestador |
| `GET` | `/api/v1/hosts/me/providers` | Bearer | HOST | Panel de prestadores del anfitrión |
| `GET` | `/api/v1/hosts/me/alerts` | Bearer | HOST | Alertas de calificación |
| `GET` | `/api/v1/hosts/me/complaints` | Bearer | HOST | Quejas de sus prestadores |
| `GET` | `/api/v1/hosts/me/complaints/:id` | Bearer | HOST | Detalle con evidencia |
| `POST` | `/api/v1/complaints` | Bearer | TOURIST/HOST | Crear queja categorizada |
| `PATCH` | `/api/v1/hosts/me/complaints/:id` | Bearer | HOST | Resolver queja |
| `GET` | `/api/v1/hosts/me/providers/:providerId/risk-flags` | Bearer | HOST | Banderas internas del prestador |
| `GET` | `/api/v1/admin/complaints` | Bearer | ADMIN/AUDITOR | Quejas globales |
| `GET` | `/api/v1/admin/complaints/:id` | Bearer | ADMIN/AUDITOR | Detalle global con evidencia |
| `GET` | `/api/v1/admin/providers/:providerId/risk-flags` | Bearer | ADMIN/AUDITOR | Banderas internas |
| `GET` | `/api/v1/admin/risk-flags` | Bearer | ADMIN/AUDITOR | Listado de riesgo |
| `GET` | `/api/v1/formalization/steps` | No | — | Pasos de formalización |
| `GET` | `/api/v1/providers/me/formalization` | Bearer | PROVIDER | Progreso de formalización |
| `PATCH` | `/api/v1/providers/me/formalization/:stepId` | Bearer | PROVIDER | Actualizar paso |
| `GET` | `/api/v1/providers/me/formalization/journey` | Bearer | PROVIDER | Etapa, próxima acción y timeline |
| `POST` | `/api/v1/providers/me/formalization/rnt` | Bearer | PROVIDER | Subir RNT y soporte |
| `GET` | `/api/v1/hosts/me/providers/:providerId/journey` | Bearer | HOST | Ruta del prestador |
| `GET` | `/api/v1/admin/rnt-records` | Bearer | ADMIN/AUDITOR | RNT para revisión |
| `PATCH` | `/api/v1/admin/rnt-records/:id` | Bearer | ADMIN | Verificar/rechazar RNT |
| `GET` | `/api/v1/admin/formalization/funnel` | Bearer | ADMIN/AUDITOR | Embudo por etapa |
| `POST` | `/api/v1/bookings` | Bearer | TOURIST | Crear reserva |
| `GET` | `/api/v1/bookings/me` | Bearer | TOURIST | Reservas del turista |
| `GET` | `/api/v1/providers/me/bookings` | Bearer | PROVIDER | Reservas del prestador |
| `PATCH` | `/api/v1/bookings/:id/status` | Bearer | TOURIST/PROVIDER | Cambiar estado de reserva |
| `POST` | `/api/v1/bookings/:id/confirm` | Bearer | TOURIST | Confirmar realización de la reserva |
| `PATCH` | `/api/v1/bookings/:id/final-amount` | Bearer | PROVIDER | Definir monto final |
| `POST` | `/api/v1/bookings/:id/confirm-amount` | Bearer | TOURIST | Confirmar monto final |
| `POST` | `/api/v1/bookings/:id/pay-fee` | Bearer | TOURIST | Pagar tarifa de reserva (simulada) |
| `GET` | `/api/v1/platform-fee-config` | No | — | Tarifa pública de plataforma |
| `GET/PATCH` | `/api/v1/admin/platform-fee-config` | Bearer | ADMIN/AUDITOR / ADMIN | Configurar tarifa |
| `POST` | `/api/v1/providers/me/one-time-codes` | Bearer | PROVIDER | Generar código walk-in |
| `POST` | `/api/v1/providers/me/complaints/:id/reply` | Bearer | PROVIDER | Responder reporte |
| `PATCH` | `/api/v1/admin/complaints/:id` | Bearer | ADMIN | Confirmar/desestimar reporte |
| `PATCH` | `/api/v1/admin/providers/:id/price-review` | Bearer | ADMIN | Aprobar precio bajo revisión |
| `POST` | `/api/v1/conversations` | Bearer | TOURIST | Abrir conversación con un prestador |
| `GET` | `/api/v1/conversations/me` | Bearer | TOURIST | Conversaciones del turista |
| `GET` | `/api/v1/conversations/:id/messages` | Bearer | TOURIST/PROVIDER | Mensajes de una conversación |
| `POST` | `/api/v1/conversations/:id/messages` | Bearer | TOURIST/PROVIDER | Enviar mensaje |
| `GET` | `/api/v1/providers/me/conversations` | Bearer | PROVIDER | Conversaciones del prestador |
| `GET` | `/api/v1/providers/me/services` | Bearer | PROVIDER | Servicios propios |
| `POST` | `/api/v1/providers/me/services` | Bearer | PROVIDER | Crear servicio |
| `PATCH` | `/api/v1/providers/me/services/:id` | Bearer | PROVIDER | Actualizar servicio |
| `DELETE` | `/api/v1/providers/me/services/:id` | Bearer | PROVIDER | Desactivar servicio |
| `GET` | `/api/v1/providers/:id/services` | No | — | Servicios públicos activos |
| `GET` | `/api/v1/providers/me/points` | Bearer | PROVIDER | Saldo, nivel y progreso |
| `GET` | `/api/v1/providers/me/points/transactions` | Bearer | PROVIDER | Libro de movimientos |
| `GET` | `/api/v1/providers/me/rewards` | Bearer | PROVIDER | Beneficios disponibles |
| `GET` | `/api/v1/providers/me/reward-redemptions` | Bearer | PROVIDER | Canjes del prestador |
| `POST` | `/api/v1/providers/me/reward-redemptions` | Bearer | PROVIDER | Solicitar canje |
| `POST` | `/api/v1/providers/me/reward-redemptions/:id/cancel` | Bearer | PROVIDER | Cancelar canje |
| `GET` | `/api/v1/admin/rewards` | Bearer | ADMIN/AUDITOR | Catálogo de beneficios |
| `POST` | `/api/v1/admin/rewards` | Bearer | ADMIN | Crear beneficio |
| `PATCH` | `/api/v1/admin/rewards/:id` | Bearer | ADMIN | Actualizar beneficio |
| `GET` | `/api/v1/admin/reward-redemptions` | Bearer | ADMIN/AUDITOR | Canjes globales |
| `PATCH` | `/api/v1/admin/reward-redemptions/:id` | Bearer | ADMIN | Aprobar/rechazar/entregar |
| `GET` | `/api/v1/admin/point-rules` | Bearer | ADMIN/AUDITOR | Reglas de puntos |
| `POST` | `/api/v1/admin/point-rules` | Bearer | ADMIN | Crear regla versionada |
| `PATCH` | `/api/v1/admin/point-rules/:id` | Bearer | ADMIN | Activar/desactivar regla |
| `GET` | `/api/v1/training/modules` | No | — | Módulos de capacitación activos |
| `GET` | `/api/v1/providers/me/training` | Bearer | PROVIDER | Progreso de capacitación |
| `PATCH` | `/api/v1/providers/me/training/:moduleId` | Bearer | PROVIDER | Marcar avance del módulo |
| `GET` | `/api/v1/admin/training-modules` | Bearer | ADMIN/AUDITOR | Módulos completos |
| `POST` | `/api/v1/admin/training-modules` | Bearer | ADMIN | Crear módulo |
| `PATCH` | `/api/v1/admin/training-modules/:id` | Bearer | ADMIN | Actualizar módulo |
| `GET` | `/api/v1/providers/me/formalization/grant` | Bearer | PROVIDER | Elegibilidad y bono del prestador |
| `POST` | `/api/v1/providers/me/formalization/grant` | Bearer | PROVIDER | Solicitar el bono |
| `DELETE` | `/api/v1/providers/me/formalization/grant` | Bearer | PROVIDER | Cancelar la solicitud |
| `GET` | `/api/v1/admin/formalization/grants` | Bearer | ADMIN/AUDITOR | Solicitudes de bono |
| `GET` | `/api/v1/admin/formalization/grants/:id` | Bearer | ADMIN/AUDITOR | Detalle del bono |
| `PATCH` | `/api/v1/admin/formalization/grants/:id` | Bearer | ADMIN | Revisar, aprobar, pagar o cerrar |
| `GET` | `/api/v1/admin/formalization/grant-settings` | Bearer | ADMIN/AUDITOR | Parámetros del bono |
| `PATCH` | `/api/v1/admin/formalization/grant-settings` | Bearer | ADMIN | Ajustar parámetros |
| `GET` | `/api/v1/admin/program-budgets` | Bearer | ADMIN/AUDITOR | Presupuestos del programa |
| `POST` | `/api/v1/admin/program-budgets` | Bearer | ADMIN | Crear presupuesto |
| `PATCH` | `/api/v1/admin/program-budgets/:id` | Bearer | ADMIN | Actualizar presupuesto |
| `GET` | `/api/v1/success-cases` | No | — | Casos de éxito publicados |
| `GET` | `/api/v1/providers/me/success-case` | Bearer | PROVIDER | Caso propio y consentimiento |
| `PUT` | `/api/v1/providers/me/success-case` | Bearer | PROVIDER | Guardar consentimiento/testimonio |
| `GET` | `/api/v1/admin/success-cases` | Bearer | ADMIN/AUDITOR | Casos para revisión |
| `PATCH` | `/api/v1/admin/success-cases/:id` | Bearer | ADMIN | Publicar o despublicar |
| `GET` | `/api/v1/chat/prompt` | Bearer | ADMIN/AUDITOR | Ver el prompt de sistema del chatbot |
| `POST` | `/api/v1/chat/validate` | Bearer | ADMIN/AUDITOR | Validar una respuesta JSON del modelo |
| `GET` | `/api/v1/admin/reports` | Bearer | ADMIN/AUDITOR | Indicadores |
| `GET` | `/api/v1/admin/audit` | Bearer | ADMIN/AUDITOR | Auditoría |
| `GET` | `/api/v1/catalogs/barrios` | No | — | Barrios activos |
| `GET` | `/api/v1/catalogs/categorias` | No | — | Categorías de servicio |
| `GET` | `/api/v1/catalogs/barrios/:id/anfitriones` | No | — | Anfitriones activos de un barrio |

---

## `GET /api/health`

Comprueba que el proceso está arriba. No toca la base de datos.

**Respuesta `200`**

```json
{
  "status": "ok",
  "role": "backend",
  "runtime": "node (development)"
}
```

---

## `POST /api/v1/auth/register`

Crea un usuario y su perfil según el rol. El rol es una **unión discriminada**: el
campo `role` determina qué campos adicionales son obligatorios.

- Roles aceptados por este endpoint: `TOURIST`, `HOST`, `PROVIDER`.
- `ADMIN` y `AUDITOR` **no** se pueden crear desde aquí; se asignan administrativamente.
- Crea un registro en `data_consents` con el `policyVersion` recibido.
- Hashea la contraseña con bcrypt (costo 12).
- Devuelve un token listo para usar.

### Campos comunes

| Campo | Tipo | Reglas |
|---|---|---|
| `fullName` | string | 2–150 caracteres, sin espacios sobrantes |
| `email` | string | Email válido, máximo 254; se guarda en minúsculas; único |
| `password` | string | Mínimo 12 caracteres y máximo 72 **bytes** |
| `phone` | string | Opcional, 5–32 caracteres; único si se envía |
| `policyVersion` | string | 1–100 caracteres (versión de la política de datos) |
| `role` | string | `TOURIST` \| `HOST` \| `PROVIDER` |

### `role: "TOURIST"`

Solo requiere los campos comunes.

```json
{
  "fullName": "Ana Torres",
  "email": "ana@example.com",
  "password": "una-clave-segura-123",
  "phone": "+573001112233",
  "role": "TOURIST",
  "policyVersion": "2026-01"
}
```

### `role: "HOST"`

Campos adicionales:

| Campo | Tipo | Reglas |
|---|---|---|
| `neighborhoodIds` | string[] | 1–50 UUIDs únicos de barrios **activos** |
| `organizationName` | string | Opcional, máximo 200 |

```json
{
  "fullName": "Carlos Pérez",
  "email": "carlos@example.com",
  "password": "una-clave-segura-123",
  "role": "HOST",
  "policyVersion": "2026-01",
  "organizationName": "Turismo La Boquilla",
  "neighborhoodIds": ["3f1c2a9e-0000-4000-8000-000000000001"]
}
```

### `role: "PROVIDER"`

Campos adicionales:

| Campo | Tipo | Reglas |
|---|---|---|
| `neighborhoodId` | UUID | Barrio activo |
| `hostId` | UUID | Anfitrión activo asociado a ese barrio |
| `businessName` | string | 1–200 caracteres |
| `categoryId` | UUID | Opcional; debe existir |
| `shortDescription` | string | Opcional, máximo 1000 |

```json
{
  "fullName": "Luis Ríos",
  "email": "luis@example.com",
  "password": "una-clave-segura-123",
  "role": "PROVIDER",
  "policyVersion": "2026-01",
  "neighborhoodId": "3f1c2a9e-0000-4000-8000-000000000001",
  "hostId": "8b7d6c5a-0000-4000-8000-000000000002",
  "businessName": "Tour en lancha",
  "categoryId": "5c4b3a2d-0000-4000-8000-000000000003",
  "shortDescription": "Recorrido por la ciénaga con guía local."
}
```

### Respuesta `201`

```json
{
  "tokenType": "Bearer",
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "expiresIn": 900,
  "refreshToken": "Jb7Y3...opaco...",
  "refreshExpiresIn": 2592000,
  "user": {
    "id": "9e02caa7-a8fe-4c85-8c13-50b439371a14",
    "fullName": "Ana Torres",
    "email": "ana@example.com",
    "phone": "+573001112233",
    "roles": ["TOURIST"]
  }
}
```

### Errores

| Código | Cuándo |
|---|---|
| `400` | Body inválido, JSON roto, barrio inexistente/inactivo, anfitrión sin ese barrio, categoría inexistente |
| `409` | Email o teléfono ya registrado |
| `500` | Error inesperado |

---

## `POST /api/v1/auth/login`

### Request

```json
{
  "email": "ana@example.com",
  "password": "una-clave-segura-123"
}
```

El email se normaliza a minúsculas. La contraseña no tiene mínimo aquí, pero debe
coincidir con la registrada.

### Respuesta `200`

Mismo formato que el registro:

```json
{
  "tokenType": "Bearer",
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "expiresIn": 900,
  "refreshToken": "Jb7Y3...opaco...",
  "refreshExpiresIn": 2592000,
  "user": {
    "id": "9e02caa7-a8fe-4c85-8c13-50b439371a14",
    "fullName": "Ana Torres",
    "email": "ana@example.com",
    "phone": "+573001112233",
    "roles": ["TOURIST"]
  }
}
```

### Errores

| Código | Cuándo |
|---|---|
| `400` | Email mal formado o body inválido |
| `401` | Usuario inexistente, inactivo, sin contraseña, contraseña incorrecta o sin roles |

> La respuesta `401` es genérica a propósito (`Credenciales inválidas`) para no
> revelar si el correo existe.

---

## `GET /api/v1/auth/me`

Requiere `Authorization: Bearer <accessToken>`. Verifica la firma del token y
**revalida contra la base de datos** que la sesión siga activa (no revocada), que el
usuario siga activo y que sus roles estén vigentes.

### Respuesta `200`

```json
{
  "user": {
    "id": "7ba4ee62-850d-4615-acd7-f8a0f6665892",
    "fullName": "Administración",
    "email": "admin@example.com",
    "phone": null,
    "roles": ["ADMIN"]
  }
}
```

### Errores

| Código | Cuándo |
|---|---|
| `401` | Falta el header, formato distinto de `Bearer <token>`, token inválido/expirado, sesión revocada o usuario inactivo |

---

## `PATCH /api/v1/auth/me`

Actualiza el nombre y/o el teléfono del usuario autenticado.

### Request

```json
{
  "fullName": "Ana Torres",
  "phone": "+573001112233"
}
```

Envía al menos uno de los dos campos. `phone` acepta `null` para borrarlo.

### Respuesta `200`

```json
{
  "user": {
    "id": "9e02caa7-a8fe-4c85-8c13-50b439371a14",
    "fullName": "Ana Torres",
    "email": "ana@example.com",
    "phone": "+573001112233",
    "roles": ["TOURIST"]
  }
}
```

### Errores

| Código | Cuándo |
|---|---|
| `400` | Body inválido o sin campos para actualizar |
| `401` | Sesión inválida o revocada |
| `409` | El teléfono ya está registrado por otro usuario |

---

## `POST /api/v1/auth/refresh`

Intercambia un refresh token por un par nuevo. El refresh token anterior queda
revocado (rotación). No requiere `Authorization`.

### Request

```json
{ "refreshToken": "Jb7Y3...opaco..." }
```

### Respuesta `200`

Mismo formato que el login (access + refresh nuevos).

### Errores

| Código | Cuándo |
|---|---|
| `400` | Body inválido |
| `401` | Token inexistente, revocado o expirado |

> **Detección de reuso:** si se reutiliza un refresh token ya rotado después de una
> ventana de gracia de 10 s, se revocan **todas** las sesiones del usuario y se
> registra `REFRESH_TOKEN_REUSE` en `security_events`. La ventana evita falsos
> positivos por refresh concurrentes.

---

## `POST /api/v1/auth/logout`

Revoca la sesión asociada al refresh token. No requiere `Authorization`.

### Request

```json
{ "refreshToken": "Jb7Y3...opaco..." }
```

### Respuesta `204`

Sin cuerpo. Es idempotente: si el token ya estaba revocado, también responde `204`.

El access token ligado a esa sesión deja de servir inmediatamente, porque
`requireSession` valida la sesión en la base de datos en cada petición.

| Código | Cuándo |
|---|---|
| `400` | Body inválido |

---

## `GET /api/v1/auth/sessions`

Lista las sesiones activas del usuario autenticado.

### Respuesta `200`

```json
{
  "sessions": [
    {
      "id": "78f04dce-a664-40b4-9ff0-c42a7305f245",
      "createdAt": "2026-12-11T20:46:30.398Z",
      "lastUsedAt": null,
      "expiresAt": "2027-01-10T20:47:10.311Z",
      "userAgent": "Mozilla/5.0...",
      "ipAddress": "190.0.0.1",
      "current": true
    }
  ]
}
```

`current` indica la sesión del access token usado en la petición.

---

## `DELETE /api/v1/auth/sessions/:id`

Revoca una sesión del propio usuario.

### Parámetros de ruta

| Parámetro | Regla |
|---|---|
| `id` | UUID de la sesión |

### Respuesta `204`

Sin cuerpo. Si la sesión no existe, ya estaba revocada o pertenece a otro usuario,
responde `404`.

| Código | Cuándo |
|---|---|
| `400` | El `id` no es UUID |
| `401` | Sesión inválida o revocada |
| `404` | Sesión no encontrada o ajena |

---

## `POST /api/v1/auth/change-password`

Cambia la contraseña del usuario autenticado y revoca **todas las demás sesiones**.
La sesión actual se conserva.

### Request

```json
{
  "currentPassword": "clave-actual-123",
  "newPassword": "clave-nueva-456-789"
}
```

`newPassword` debe tener entre 12 y 72 bytes y ser distinta de la actual.

### Respuesta `204`

Sin cuerpo.

| Código | Cuándo |
|---|---|
| `400` | Body inválido o contraseña actual incorrecta |
| `401` | Sesión inválida o revocada |

---

## Onboarding asistido

El flujo recomendado para prestadores: el anfitrión los registra en persona o por
WhatsApp, **sin pedirles email ni contraseña**. El prestador puede reclamar la cuenta
después con un código de un solo uso.

### `POST /api/v1/hosts/me/providers`

Requiere rol `HOST`. Crea la cuenta y el perfil del prestador bajo el anfitrión
autenticado.

#### Request

```json
{
  "fullName": "Rosa Márquez",
  "phone": "+573005551111",
  "neighborhoodId": "c61c069a-09c4-4a85-a1b8-acd4a1f83cd0",
  "categoryId": "0483a099-0593-495f-8ada-6fa62f5c6717",
  "businessName": "Rosa tours",
  "shortDescription": "Caminata por Bocagrande",
  "policyVersion": "2026-01",
  "referencePrice": { "amountCop": 45000 }
}
```

| Campo | Regla |
|---|---|
| `fullName` | 2–150 caracteres |
| `phone` | Obligatorio, 5–32 caracteres, único |
| `neighborhoodId` | Barrio activo que el anfitrión cubra |
| `categoryId` | Opcional; debe existir |
| `businessName` | 1–200 caracteres |
| `shortDescription` | Opcional, máximo 1000 |
| `policyVersion` | Versión de la política de datos autorizada por el prestador |
| `referencePrice` | Opcional; el anfitrión la define con el prestador |

#### Respuesta `201`

```json
{
  "provider": {
    "id": "55c06a03-4fbc-4d0a-918c-372746468eac",
    "businessName": "Rosa tours",
    "status": "PENDING_ENDORSEMENT",
    "referencePrice": {
      "amountCop": 45000,
      "unit": "por persona",
      "definedByHostId": "6b8b7313-bc6e-4cfb-a55c-48081e2e5b6b",
      "validFrom": "2026-12-11T23:53:40.767Z"
    },
    "seal": null
  },
  "claim": {
    "token": "N9YWGKaCF00iPmD2B0CHFFWn7DVzBl2q",
    "expiresAt": "2026-12-18T23:54:20.148Z"
  }
}
```

- El `claim.token` **se devuelve una sola vez**. En la base solo queda su hash.
- Dura 7 días y sirve para un único reclamo.
- La cuenta se crea sin email ni `password_hash`; solo con teléfono.
- Se registra un consentimiento de datos con `user_agent = assisted-by-host:<hostId>`.
- El prestador **no necesita reclamar la cuenta** para tener sello, aparecer en la
  búsqueda o recibir calificaciones.
- La respuesta del perfil incluye el precio si se envió.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | Body inválido, barrio inactivo, categoría inexistente o datos relacionados inválidos |
| `401` | Sesión inválida |
| `403` | Sin rol `HOST` o el anfitrión no cubre ese barrio |
| `404` | Perfil de anfitrión inexistente |
| `409` | Ya existe una cuenta con ese teléfono |

> El alta deja al prestador en `PENDING_ENDORSEMENT`. El sello se otorga después con
> `POST /providers/:id/seals`, cuando el anfitrión avala la capacitación.

---

### `POST /api/v1/auth/claim`

Público. El prestador reclama la cuenta creada por el anfitrión, define su email y
contraseña, y recibe tokens listos para usar.

#### Request

```json
{
  "token": "N9YWGKaCF00iPmD2B0CHFFWn7DVzBl2q",
  "email": "rosa@example.com",
  "password": "rosa-clave-12345"
}
```

#### Respuesta `200`

Mismo formato que el login, más `providerId`:

```json
{
  "tokenType": "Bearer",
  "accessToken": "eyJhbGciOiJIUzI1NiJ9...",
  "expiresIn": 900,
  "refreshToken": "VLhxQy-Fdlh-iG4VbAJJUe...",
  "refreshExpiresIn": 2592000,
  "user": {
    "id": "f6977388-6a43-4b23-a7cb-5ef18f7d9d92",
    "fullName": "Rosa Márquez",
    "email": "rosa@example.com",
    "phone": "+573005551111",
    "roles": ["PROVIDER"]
  },
  "providerId": "55c06a03-4fbc-4d0a-918c-372746468eac"
}
```

#### Errores

| Código | Cuándo |
|---|---|
| `400` | Token, email o contraseña inválidos |
| `404` | Token inexistente |
| `409` | Token ya usado, cuenta ya reclamada o email ya registrado |
| `410` | Token expirado |

---

## Onboarding del turista

El país, documento, viaje y contacto de emergencia se guardan para trazabilidad y
atención. No se muestran en la búsqueda pública.

### `GET /api/v1/tourists/me`

Requiere `TOURIST`. Devuelve el perfil y el estado de onboarding.

```json
{
  "id": "...",
  "userId": "...",
  "displayName": "Ana Pérez",
  "country": "Estados Unidos",
  "countryCode": "US",
  "preferredLanguage": "en",
  "documentType": "PASSPORT",
  "documentNumber": "P1234567",
  "birthDate": "1994-05-12",
  "travelPurpose": "Turismo gastronómico",
  "arrivalDate": "2026-12-20",
  "departureDate": "2026-12-27",
  "emergencyContactName": "Mary Pérez",
  "emergencyContactPhone": "+12025550123",
  "traceabilityConsentAt": "2026-12-12T02:00:00.000Z",
  "onboardingCompletedAt": "2026-12-12T02:00:00.000Z",
  "onboardingComplete": true,
  "missingOnboardingFields": []
}
```

### `PATCH /api/v1/tourists/me`

Requiere `TOURIST`. Acepta actualización parcial:

```json
{
  "countryCode": "CO",
  "country": "Colombia",
  "documentType": "NATIONAL_ID",
  "documentNumber": "1234567890",
  "travelPurpose": "Gastronomía y cultura",
  "arrivalDate": "2026-12-20",
  "departureDate": "2026-12-27",
  "preferredLanguage": "es",
  "emergencyContactName": "Mary Pérez",
  "emergencyContactPhone": "+573001112233",
  "traceabilityConsent": true
}
```

- `countryCode`: ISO 3166-1 alfa-2.
- `documentType`: `PASSPORT`, `NATIONAL_ID`, `DRIVER_LICENSE`, `OTHER`.
- `documentType` y `documentNumber` van juntos.
- `departureDate >= arrivalDate`.
- `onboardingComplete` requiere país, documento y consentimiento de trazabilidad.
- El número de documento es privado; solo lo ve el turista y administración/auditoría.

### Administración

- `GET /api/v1/admin/tourists?countryCode=US&onboardingComplete=true&limit=50&offset=0`
- `GET /api/v1/admin/tourists/:id` — detalle con documento y contacto de emergencia.

---

## `GET /api/v1/catalogs/barrios`

Público. Devuelve solo barrios activos, ordenados por ciudad y nombre.

**Respuesta `200`**

```json
[
  {
    "id": "3f1c2a9e-0000-4000-8000-000000000001",
    "name": "La Boquilla",
    "city": "Cartagena"
  }
]
```

Si la base solo tiene el esquema creado (sin datos), devuelve `[]`.

---

## `GET /api/v1/catalogs/categorias`

Público. Devuelve todas las categorías de servicio, ordenadas por nombre.

**Respuesta `200`**

```json
[
  {
    "id": "5c4b3a2d-0000-4000-8000-000000000003",
    "name": "Turismo náutico"
  }
]
```

---

## `GET /api/v1/catalogs/barrios/:id/anfitriones`

Público. Devuelve los anfitriones activos asociados al barrio indicado.

### Parámetros de ruta

| Parámetro | Regla |
|---|---|
| `id` | UUID válido del barrio |

### Respuesta `200`

```json
[
  {
    "id": "8b7d6c5a-0000-4000-8000-000000000002",
    "name": "Carlos Pérez",
    "organizationName": "Turismo La Boquilla"
  }
]
```

### Errores

| Código | Cuándo |
|---|---|
| `400` | El `id` no es un UUID válido |
| `404` | El barrio no existe o está inactivo |

---

## Prestadores

### `GET /api/v1/providers`

Público. Busca prestadores con **sello activo** usando `v_provider_public`. Un
prestador pausado o revocado no aparece.

#### Query params

| Parámetro | Tipo | Regla |
|---|---|---|
| `barrio` | UUID | Filtra por barrio |
| `categoria` | UUID | Filtra por categoría |
| `q` | string | Busca por nombre, 1–100 caracteres |
| `limit` | int | 1–50, por defecto 20 |
| `offset` | int | ≥ 0, por defecto 0 |

#### Respuesta `200`

```json
{
  "total": 1,
  "items": [
    {
      "providerId": "4644de1a-f286-4b91-a13a-861f6340c3a8",
      "neighborhoodId": "94f46817-6d91-47a7-93d8-9049add7a251",
      "neighborhood": "La Boquilla",
      "businessName": "Tour en lancha La Boquilla",
      "shortDescription": "Ciénaga, manglares y guía local",
      "category": "Turismo náutico",
      "shortCode": "485E1E",
      "referencePrice": 75000,
      "priceUnit": "por persona",
      "avgRating": 0,
      "reviewCount": 0,
      "formalizationStatus": "NOT_FORMALIZED",
      "completedBookings": 1,
      "tier": {
        "code": "CONFIABLE",
        "name": "Confiable",
        "position": 2
      }
    }
  ]
}
```

> **Pendiente de implementación:** la ficha pública debe exponer
> `formalizationStatus` (`FORMALIZED`, `IN_PROCESS`, `NOT_FORMALIZED`) para que el
> turista distinga el **Sello Local** (confianza del barrio) del **Formalizado**
> (RNT/Cámara verificados). La formalización no oculta al prestador; agrega una señal
> de confianza más fuerte.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | UUID o paginación inválidos |

---

### `GET /api/v1/providers/me`

Requiere rol `PROVIDER`. Devuelve el perfil del prestador autenticado, su barrio,
anfitrión, categoría, precio vigente y sello vivo.

#### Respuesta `200`

```json
{
  "id": "4644de1a-f286-4b91-a13a-861f6340c3a8",
  "businessName": "Tour en lancha La Boquilla",
  "shortDescription": "Ciénaga, manglares y guía local",
  "status": "SEALED",
  "neighborhood": {
    "id": "94f46817-6d91-47a7-93d8-9049add7a251",
    "name": "La Boquilla",
    "city": "Cartagena"
  },
  "host": {
    "id": "cdf3b4e4-58cf-439a-b9c4-7af522e9daa7",
    "name": "Host Prueba",
    "organizationName": "Turismo Boquilla"
  },
  "category": {
    "id": "82be28d0-ef48-4003-a9c3-e7d0ff31595b",
    "name": "Turismo náutico"
  },
  "referencePrice": {
    "amountCop": 75000,
    "unit": "por persona",
    "definedByHostId": "cdf3b4e4-58cf-439a-b9c4-7af522e9daa7",
    "validFrom": "2026-12-11T23:15:49.905Z"
  },
  "seal": {
    "id": "553d1353-544e-4bec-a023-46c515e77dc5",
    "status": "ACTIVE",
    "shortCode": "485E1E",
    "grantedAt": "2026-12-11T23:15:51.607Z"
  },
  "createdAt": "2026-12-11T23:15:34.968Z",
  "updatedAt": "2026-12-11T23:15:34.968Z"
}
```

`seal` es `null` si no hay sello vivo (el último fue revocado). `status` del
prestador refleja `PENDING_ENDORSEMENT`, `SEALED`, `PAUSED` o `REVOKED`.

#### Errores

| Código | Cuándo |
|---|---|
| `401` | Sesión inválida o revocada |
| `403` | El usuario no tiene rol `PROVIDER` |
| `404` | No existe fila de prestador para ese usuario |

---

### `PATCH /api/v1/providers/me`

Requiere rol `PROVIDER`. Actualiza solo el perfil comercial. No permite cambiar
`neighborhood_id`, `host_id` ni `status`.

#### Request

```json
{
  "businessName": "Tour en lancha La Boquilla",
  "shortDescription": "Ciénaga, manglares y guía local",
  "categoryId": "82be28d0-ef48-4003-a9c3-e7d0ff31595b"
}
```

Envía al menos un campo. `shortDescription` y `categoryId` aceptan `null` para
limpiarlos.

#### Respuesta `200`

Mismo formato de `GET /providers/me` con los datos actualizados.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | Body inválido o categoría inexistente |
| `401` | Sesión inválida |
| `403` | Sin rol `PROVIDER` |
| `404` | Perfil de prestador inexistente |

---

### `PUT /api/v1/providers/me/reference-price`

Requiere rol `PROVIDER`. El prestador propone un precio de referencia. Cierra el
precio vigente anterior e inserta uno nuevo en la misma transacción.

#### Request

```json
{
  "amountCop": 80000,
  "unit": "por persona"
}
```

`unit` es opcional; por defecto `"por persona"`. `amountCop` debe ser > 0.

#### Respuesta `200`

```json
{
  "id": "31f7f01d-7fa2-46c1-958e-0a687daab15b",
  "amountCop": 80000,
  "unit": "por persona",
  "definedByHostId": null,
  "validFrom": "2026-12-11T23:15:48.212Z"
}
```

`definedByHostId: null` indica que el anfitrión aún no lo ha definido.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | Monto inválido o body inválido |
| `401` | Sesión inválida |
| `403` | Sin rol `PROVIDER` |
| `404` | Perfil de prestador inexistente |

---

### `PATCH /api/v1/hosts/me/providers/:providerId/reference-price`

Requiere rol `HOST`. El anfitrión define el precio de referencia de un prestador
que administra.

#### Request

```json
{ "amountCop": 75000, "unit": "por persona" }
```

#### Respuesta `200`

Mismo formato que el precio propuesto, con `definedByHostId` del anfitrión.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | UUID, monto o body inválido |
| `401` | Sesión inválida |
| `403` | El prestador no pertenece a ese anfitrión |
| `404` | Prestador o perfil de anfitrión inexistente |

---

## Sellos

### `POST /api/v1/providers/:id/seals`

Requiere rol `HOST`. Otorga un sello al prestador. El cuerpo es opcional:

```json
{ "reason": "Capacitación completada" }
```

Inserta el sello y un evento `GRANTED` en `seal_events`. El trigger
`apply_seal_event()` actualiza el sello y deja al prestador en `SEALED`.

#### Respuesta `201`

```json
{
  "id": "553d1353-544e-4bec-a023-46c515e77dc5",
  "providerId": "4644de1a-f286-4b91-a13a-861f6340c3a8",
  "status": "ACTIVE",
  "shortCode": "485E1E",
  "grantedAt": "2026-12-11T23:15:51.607Z",
  "endedAt": null
}
```

`shortCode` se genera solo y es único; sirve para el QR y la calificación.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | UUID o body inválido |
| `401` | Sesión inválida |
| `403` | El prestador no pertenece a ese anfitrión |
| `404` | Prestador o anfitrión inexistente |
| `409` | El prestador ya tiene un sello vivo |

> Tras revocar un sello sí se puede otorgar uno nuevo: el índice único solo bloquea
> sellos con estado distinto de `REVOKED`.

---

### `PATCH /api/v1/seals/:id/status`

Requiere rol `HOST`. Pausa, reactiva o revoca un sello insertando el evento
correspondiente en `seal_events`.

#### Request

```json
{ "status": "PAUSED", "reason": "Queja de un turista" }
```

| `status` | Transición permitida | Evento |
|---|---|---|
| `PAUSED` | `ACTIVE → PAUSED` | `PAUSED` |
| `ACTIVE` | `PAUSED → ACTIVE` | `REACTIVATED` |
| `REVOKED` | `ACTIVE` o `PAUSED → REVOKED` | `REVOKED` |

`reason` es obligatorio para `PAUSED` y `REVOKED` (mínimo 3 caracteres). Un sello
revocado no se puede reactivar.

#### Respuesta `200`

```json
{
  "id": "553d1353-544e-4bec-a023-46c515e77dc5",
  "providerId": "4644de1a-f286-4b91-a13a-861f6340c3a8",
  "status": "PAUSED",
  "shortCode": "485E1E",
  "grantedAt": "2026-12-11T23:15:51.607Z",
  "endedAt": null
}
```

#### Errores

| Código | Cuándo |
|---|---|
| `400` | UUID, estado o motivo inválido |
| `401` | Sesión inválida |
| `403` | El sello no pertenece a ese anfitrión |
| `404` | Sello inexistente |
| `409` | Transición no permitida o el sello ya está en ese estado |

> Al pausar o revocar, el prestador deja de aparecer en `GET /providers` porque la
> vista pública solo incluye sellos `ACTIVE`. Todo cambio queda en `seal_events`,
> `provider_status_history` y `audit_log`.

---

### `GET /api/v1/seals/code/:shortCode`

Público. Resuelve el código del cartel/QR al prestador. Es el endpoint que usa la
pantalla de calificación cuando el turista escanea el QR o escribe el código corto.

Solo devuelve prestadores con sello `ACTIVE`; si está pausado o revocado responde
`404`.

#### Parámetros de ruta

| Parámetro | Regla |
|---|---|
| `shortCode` | 4–12 caracteres alfanuméricos; se normaliza a mayúsculas |

#### Respuesta `200`

```json
{
  "providerId": "55c06a03-4fbc-4d0a-918c-372746468eac",
  "neighborhoodId": "c61c069a-09c4-4a85-a1b8-acd4a1f83cd0",
  "neighborhood": "Bocagrande",
  "businessName": "Rosa tours",
  "shortDescription": "Caminata por Bocagrande",
  "category": "Tours a pie",
  "shortCode": "61247B",
  "referencePrice": 45000,
  "priceUnit": "por persona",
  "avgRating": 0,
  "reviewCount": 0,
  "formalizationStatus": "FORMALIZED",
  "completedBookings": 12,
  "tier": {
    "code": "MIRADOR",
    "name": "Mirador",
    "position": 4
  }
}
```

No expone email, teléfono ni id del usuario.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | Código con formato inválido |
| `404` | Código inexistente o sello no activo |

---

## Reseñas

### `POST /api/v1/reviews`

Requiere rol `TOURIST`. Califica a un prestador usando el código corto del sello
(el mismo del QR).

#### Request

```json
{
  "shortCode": "86BC92",
  "rating": 3,
  "comment": "Muy amable, pero el recorrido fue corto"
}
```

| Campo | Regla |
|---|---|
| `shortCode` | 4–12 caracteres alfanuméricos; se normaliza a mayúsculas |
| `rating` | Entero de 1 a 5 |
| `comment` | Opcional, máximo 1000 caracteres |

Reglas aplicadas:

- El sello debe existir y estar `ACTIVE`.
- Un usuario con rol `PROVIDER` no puede calificar.
- **Una reseña por prestador por día**, aunque el prestador tenga un sello nuevo.
  Se cuenta sobre la fecha de Bogotá (`America/Bogota`).
- El canal se guarda como `WEB`.
- Los triggers de la BD actualizan el promedio y, si cae por debajo del umbral
  configurado, crean `rating_alerts` y un evento `RATING_ALERT`.

#### Respuesta `201`

```json
{
  "review": {
    "id": "6eae18b4-e406-4e83-9630-6cd030cdbae0",
    "sealId": "e62150ae-8035-4497-8af8-ab0a26c8025f",
    "providerId": "7f83ee0e-be6f-4543-ab5c-e0d75393a499",
    "rating": 3,
    "comment": "Muy amable, pero el recorrido fue corto",
    "channel": "WEB",
    "reviewDate": "2026-12-11",
    "createdAt": "2026-12-11T23:22:34.544Z",
    "author": "Turista"
  },
  "provider": {
    "id": "7f83ee0e-be6f-4543-ab5c-e0d75393a499",
    "businessName": "Artesanías del barrio",
    "avgRating": 3,
    "reviewCount": 1
  }
}
```

#### Errores

| Código | Cuándo |
|---|---|
| `400` | `shortCode`, `rating` o `comment` inválidos |
| `401` | Sesión inválida |
| `403` | Sin rol `TOURIST` o el usuario también es `PROVIDER` |
| `404` | Código de sello inexistente o perfil de turista inexistente |
| `409` | Sello no activo o ya calificaste a ese prestador hoy |

---

### `GET /api/v1/providers/:id/reviews`

Público. Devuelve las reseñas del prestador, más recientes primero.

#### Query params

| Parámetro | Regla |
|---|---|
| `limit` | 1–50, por defecto 20 |
| `offset` | ≥ 0, por defecto 0 |

#### Respuesta `200`

```json
{
  "total": 1,
  "items": [
    {
      "id": "6eae18b4-e406-4e83-9630-6cd030cdbae0",
      "rating": 3,
      "comment": "Muy amable, pero el recorrido fue corto",
      "channel": "WEB",
      "reviewDate": "2026-12-11",
      "createdAt": "2026-12-11T23:22:34.544Z",
      "author": "Turista"
    }
  ]
}
```

`author` es el primer nombre del turista o `"Turista"` si no hay nombre. No se
expone el correo ni el id del turista.

#### Errores

| Código | Cuándo |
|---|---|
| `400` | UUID o paginación inválidos |
| `404` | El prestador no existe |

> El umbral de alerta se configura en `system_settings`:
> `rating_alert_threshold` y `rating_alert_min_reviews`. El seed
> `db/seeds/system-settings.sql` deja `3.5` y `3`.

---

## Quejas y banderas de riesgo

### `POST /api/v1/complaints`

Requiere `TOURIST` o `HOST`.

```json
{
  "shortCode": "86BC92",
  "category": "PRICE_ABUSE",
  "severity": "HIGH",
  "description": "Me cobraron más de lo acordado"
}
```

Categorías: `PRICE_ABUSE`, `HARASSMENT`, `MISLEADING_ADVERTISING`,
`SAFETY_INSURANCE`, `FREE_SAMPLE_TRAP`, `PAYMENT_DEVICE_TAMPERING`,
`DOCUMENT_RETENTION`, `NO_VISIBLE_PRICE`, `UNFULFILLED_PACKAGE`, `OTHER`.

Severidad: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`. Si no se envía, se calcula una
severidad inicial según la categoría.

- La descripción debe tener mínimo 10 caracteres.
- La evidencia se sube como media con `entityType=COMPLAINT_EVIDENCE` y
  `entityId=<complaintId>`.
- La evidencia es privada.

### Filtros y detalle

- `GET /api/v1/hosts/me/complaints?status=&category=&severity=&providerId=`
- `GET /api/v1/hosts/me/complaints/:id`
- `GET /api/v1/admin/complaints?status=&category=&severity=&providerId=`
- `GET /api/v1/admin/complaints/:id`

El detalle incluye `evidence` con `url`, `mimeType` y `createdAt`.

### Banderas internas

- `GET /api/v1/hosts/me/providers/:providerId/risk-flags`
- `GET /api/v1/admin/providers/:providerId/risk-flags`
- `GET /api/v1/admin/risk-flags?riskLevel=HIGH|MEDIUM|CRITICAL|LOW`

Devuelve conteos por categoría, severidad, reincidencia en 180 días y un
`riskLevel` operativo. **No se expone en la búsqueda pública** y no suspende
automáticamente a nadie.

---

## Medios y disponibilidad

### `POST /api/v1/media`

Requiere `TOURIST`, `PROVIDER` o `HOST`. Multipart:

- `file`: imagen JPG, PNG, WEBP o AVIF (máximo 5 MB).
- `entityType`: `PROVIDER_PHOTO`, `TOURIST_PHOTO`, `SERVICE_PHOTO`,
  `PROVIDER_PRICE_LIST`, `COMPLAINT_EVIDENCE` o `BOOKING_RECEIPT`.
- `entityId`: obligatorio para `SERVICE_PHOTO`, `COMPLAINT_EVIDENCE` y
  `BOOKING_RECEIPT`.

Devuelve el registro de media con `url` (`/api/v1/media/:id`). La foto y la lista de
precios son públicas; la evidencia de queja y el comprobante de reserva son privados.

### `GET /api/v1/media/:id`

Público para fotos. Para evidencia de queja requiere token de turista/anfitrión/
prestador autorizado o administración/auditoría. Devuelve el archivo con su
`Content-Type`.

### `DELETE /api/v1/media/:id`

Propietario o administrador. Limpia la referencia en el perfil/servicio y borra el
archivo.

### Disponibilidad del prestador

- `GET/POST /api/v1/providers/me/availability`
- `PATCH/DELETE /api/v1/providers/me/availability/:id`
- `POST /api/v1/providers/me/blackout-dates`
- `DELETE /api/v1/providers/me/blackout-dates/:id`
- `GET /api/v1/providers/:id/availability` — público.

```json
{
  "weekday": 6,
  "startTime": "09:00",
  "endTime": "17:00",
  "capacity": 10,
  "active": true
}
```

- `weekday`: `0` domingo … `6` sábado.
- `capacity: 0` significa sin límite.
- Si hay horarios configurados, la reserva exige que la fecha caiga en un día con
  horario activo y que no esté en fechas bloqueadas.
- Si no hay horarios configurados, se acepta cualquier fecha futura.

### Detalle público

`GET /api/v1/providers/:id` devuelve perfil, foto, servicios, disponibilidad, reseñas y
resumen de posicionamiento. Solo para prestadores con sello `ACTIVE`.

---

## Reservas

### `POST /api/v1/bookings`

Requiere rol `TOURIST`. Crea una solicitud de reserva para un prestador con sello
`ACTIVE`.

```json
{
  "providerId": "af91d619-f701-4da6-88a5-d6bda3de143b",
  "requestedFor": "2026-12-13",
  "peopleCount": 2
}
```

- `requestedFor` no puede ser anterior a hoy (Bogotá).
- `peopleCount` entre 1 y 50.
- El prestador debe tener sello activo.
- No se puede reservar el propio servicio.

#### Respuesta `201`

```json
{
  "id": "06b5ccd2-6f0b-4d39-937c-f900e64ff7dd",
  "touristId": "02ec7809-db42-40af-a54b-b7fba30c285b",
  "providerId": "af91d619-f701-4da6-88a5-d6bda3de143b",
  "requestedFor": "2026-12-13",
  "peopleCount": 2,
  "status": "REQUESTED",
  "amountCop": 16000,
  "finalAmountCop": null,
  "amountConfirmedAt": null,
  "receiptUrl": null,
  "requestedAt": "2026-12-12T00:40:00.000Z",
  "respondedAt": null,
  "touristConfirmedAt": null,
  "completedAt": null,
  "cancelledAt": null,
  "businessName": "Rosa puntos"
}
```

### `PATCH /api/v1/bookings/:id/status`

Requiere `TOURIST` o `PROVIDER` propietario.

| Desde | Hacia | Quién |
|---|---|---|
| `REQUESTED` | `CONFIRMED` / `REJECTED` | Prestador |
| `REQUESTED` / `CONFIRMED` | `CANCELLED` | Turista o prestador |
| `CONFIRMED` | `COMPLETED` | Prestador, solo con confirmación del turista |

- Al confirmar se emite `BOOKING_CONFIRMED` (si hay regla activa).
- Al completar se emite `BOOKING_COMPLETED`.
- Si se cancela una reserva confirmada, se crea un `REVERSAL` de los puntos de
  confirmación.

### `POST /api/v1/bookings/:id/confirm`

Requiere rol `TOURIST` propietario. Marca `tourist_confirmed_at`. Es obligatorio antes
de que el prestador pueda completar.

### `PATCH /api/v1/bookings/:id/final-amount`

Requiere `PROVIDER` propietario y reserva `CONFIRMED`.

```json
{ "finalAmountCop": 20000 }
```

- Si el monto final es igual al cotizado, no requiere confirmación adicional.
- Si es distinto, el turista debe confirmarlo con `POST /confirm-amount`.
- El prestador no puede completar una reserva con monto distinto sin esa confirmación.
- La comisión se calcula sobre el monto final.

### `POST /api/v1/bookings/:id/confirm-amount`

Requiere `TOURIST` propietario. Marca `amount_confirmed_at`.

### Comprobante

`POST /api/v1/media` con `entityType=BOOKING_RECEIPT` y `entityId=<bookingId>`.
Es privado para turista, prestador y administración; la reserva devuelve `receiptUrl`.

### `GET /api/v1/bookings/me` / `GET /api/v1/providers/me/bookings`

Listados paginados de reservas del turista y del prestador. Filtro `status`, `limit`,
`offset`.

---

## Conversaciones turista-prestador

Solo participantes pueden leer o escribir. Una conversación abierta por pareja
turista/prestador.

### `POST /api/v1/conversations`

Requiere `TOURIST`.

```json
{ "providerId": "af91d619-f701-4da6-88a5-d6bda3de143b" }
```

Abre o reutiliza la conversación abierta. El prestador debe tener sello activo.

### `GET /api/v1/conversations/me`

Requiere `TOURIST`. Lista conversaciones con `businessName`, `neighborhood`,
`shortCode`, `lastMessage` y `lastMessageAt`.

### `GET /api/v1/providers/me/conversations`

Requiere `PROVIDER`. Lista conversaciones con `touristName` y último mensaje.

### `GET /api/v1/conversations/:id/messages`

Requiere `TOURIST` o `PROVIDER` participante. Query `limit`, `offset`.

### `POST /api/v1/conversations/:id/messages`

Requiere `TOURIST` o `PROVIDER` participante.

```json
{ "content": "Hola, llego a las 3. ¿Tienes espacio?" }
```

- Solo el turista y el prestador de esa conversación pueden leer o escribir.
- El primer mensaje del prestador emite `INQUIRY_ANSWERED` (10 puntos) una sola vez
  por conversación.
- Actualiza `last_message_at` y `provider_first_response_at`.

---

## Servicios del prestador

### `GET/POST /api/v1/providers/me/services`

Requiere `PROVIDER`.

```json
{
  "name": "Fritos de queso",
  "description": "Porción de 6 unidades",
  "priceCop": 8000,
  "unit": "por persona",
  "active": true
}
```

### `PATCH/DELETE /api/v1/providers/me/services/:id`

Requiere `PROVIDER` propietario. `DELETE` desactiva el servicio.

### `GET /api/v1/providers/:id/services`

Público. Solo devuelve servicios activos de un prestador con sello `ACTIVE`.

---

## Puntos

El motor recibe eventos de dominio y otorga puntos según una regla activa y versionada.
No acepta puntos enviados por el cliente.

- `point_rules`: reglas por `event_type`, versión y condiciones.
- `domain_events`: evento + idempotencia.
- `point_transactions`: libro inmutable; `points` con signo.
- `provider_point_balances`: saldo materializado y nivel.
- `saldo = suma de movimientos`.
- Un evento repetido no duplica (`idempotency_key` único).

**Eventos iniciales:** `BOOKING_CONFIRMED` (40) y `BOOKING_COMPLETED` (100). El resto
(`PROVIDER_PROFILE_COMPLETED`, `PROVIDER_PUBLISHED`, `REVIEW_RECEIVED`,
`TRAINING_MODULE_COMPLETED`, etc.) se conecta sobre la misma base.

> No hay reglas por defecto. Un administrador debe crearlas. Si no existe regla activa,
> la reserva sigue funcionando pero no otorga puntos.

### `POST /api/v1/admin/point-rules`

Requiere `ADMIN`.

```json
{
  "eventType": "BOOKING_COMPLETED",
  "points": 100,
  "conditions": { "requiresTouristConfirmation": true },
  "limits": { "perDay": 1 },
  "activate": true
}
```

- `version` es opcional; si no se envía, se calcula la siguiente.
- Si `activate` es `true`, desactiva la regla activa anterior del mismo evento.
- `conditions` disponibles: `requiresActiveSeal`, `requiresTouristConfirmation`,
  `requiresBookingStatus`, `minAmountCop`.
- `limits` disponibles: `perDay`, `perMonth`.

### `GET /api/v1/admin/point-rules`

`ADMIN`/`AUDITOR`. Filtros: `eventType`, `active`, `limit`, `offset`.

### `PATCH /api/v1/admin/point-rules/:id`

Requiere `ADMIN`. Body `{ "active": true | false }`. Activar una versión desactiva las
demás del mismo evento.

### `GET /api/v1/providers/me/points`

Requiere `PROVIDER`.

```json
{
  "providerId": "af91d619-f701-4da6-88a5-d6bda3de143b",
  "balance": 140,
  "lifetimeEarned": 140,
  "lifetimeRedeemed": 0,
  "level": null,
  "nextLevel": null,
  "progressToNextLevel": null
}
```

Si existen niveles, devuelve el nivel actual, el siguiente y el porcentaje de avance.

### `GET /api/v1/providers/me/points/transactions`

Requiere `PROVIDER`. Devuelve el libro paginado:

```json
{
  "total": 2,
  "items": [
    {
      "id": "...",
      "eventType": "BOOKING_COMPLETED",
      "movementType": "EARN",
      "points": 100,
      "referenceType": "BOOKING",
      "referenceId": "06b5ccd2-...",
      "createdAt": "2026-12-12T00:41:00.000Z"
    }
  ]
}
```

---

## Beneficios y canjes

### `GET /api/v1/providers/me/rewards`

Requiere `PROVIDER`. Devuelve beneficios activos con stock, excluyendo el bono de
formalización (que tiene su propio flujo).

### `POST /api/v1/providers/me/reward-redemptions`

Requiere `PROVIDER`.

```json
{
  "rewardId": "f1c2...",
  "idempotencyKey": "canje-001",
  "notes": "Para mi puesto"
}
```

- Valida saldo, beneficio activo y stock.
- Descuenta puntos (`REDEEM`) y stock en la misma transacción.
- Estado inicial: `REQUESTED`.
- La `idempotencyKey` es obligatoria (mínimo 8 caracteres). Un reintento con la misma
  clave devuelve el canje existente (`created: false`) sin descontar dos veces.

Respuesta `201` (nuevo) o `200` (repetido):

```json
{
  "created": true,
  "redemption": {
    "id": "...",
    "rewardId": "...",
    "pointsUsed": 50,
    "status": "REQUESTED",
    "requestedAt": "2026-12-12T01:00:00.000Z"
  }
}
```

### `GET /api/v1/providers/me/reward-redemptions`

Requiere `PROVIDER`. Lista paginada; filtro `status`, `limit`, `offset`.

### `POST /api/v1/providers/me/reward-redemptions/:id/cancel`

Requiere `PROVIDER` propietario. Solo si está `REQUESTED` o `APPROVED`. Libera los
puntos con un `REVERSAL` y devuelve el stock. Estado final: `CANCELLED`.

### Administración de beneficios

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/admin/rewards` | `ADMIN`/`AUDITOR` |
| `POST` | `/api/v1/admin/rewards` | `ADMIN` |
| `PATCH` | `/api/v1/admin/rewards/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/reward-redemptions` | `ADMIN`/`AUDITOR` |
| `PATCH` | `/api/v1/admin/reward-redemptions/:id` | `ADMIN` |

Crear beneficio:

```json
{
  "code": "MATERIALES",
  "name": "Kit de señalización",
  "description": "Cartel y materiales",
  "rewardType": "MATERIALS",
  "pointsRequired": 50,
  "stock": 2
}
```

Tipos: `FORMALIZATION_GRANT`, `MATERIALS`, `VISIBILITY`, `TRAINING`, `OTHER`.
`stock: null` significa ilimitado.

Revisar canje:

```json
{ "status": "APPROVED" }
```

Transiciones: `REQUESTED → APPROVED|REJECTED`, `APPROVED → DELIVERED`.
Un `REJECTED` libera puntos y stock. `DELIVERED` no cambia puntos.

---

## Capacitación progresiva

La capacitación **no bloquea** sello, búsqueda, reservas ni formalización. Solo suma
puntos y, si el programa lo configura, cuenta para el bono.

### `GET /api/v1/training/modules`

Pública. Devuelve los módulos activos ordenados por posición:

```json
[
  {
    "id": "...",
    "position": 1,
    "code": "ATENCION_TURISTA",
    "title": "Atención al turista",
    "description": "Trato cercano, expectativas claras y manejo de quejas.",
    "pointsReward": 100
  }
]
```

### `GET /api/v1/providers/me/training`

Requiere `PROVIDER`.

```json
{
  "providerId": "...",
  "modules": [
    {
      "id": "...",
      "code": "ATENCION_TURISTA",
      "status": "IN_PROGRESS",
      "pointsReward": 100,
      "startedAt": "2026-12-12T02:00:00.000Z",
      "completedAt": null
    }
  ],
  "progress": { "completed": 0, "total": 3, "percent": 0 }
}
```

### `PATCH /api/v1/providers/me/training/:moduleId`

```json
{
  "status": "DONE",
  "evidenceNote": "Terminé el módulo en el taller"
}
```

Estados: `NOT_STARTED`, `IN_PROGRESS`, `DONE`. Al pasar a `DONE` se otorgan los puntos
del módulo una sola vez. La administración gestiona el catálogo con
`GET/POST/PATCH /api/v1/admin/training-modules`.

---

## Bono de formalización

Es el beneficio principal y **único por prestador**. Cubre costos elegibles de
formalización (Cámara de Comercio, acompañamiento, trámites). **El RNT no se paga.**

### `GET /api/v1/providers/me/formalization/grant`

Requiere `PROVIDER`. Devuelve parámetros, elegibilidad y la solicitud actual.

```json
{
  "providerId": "...",
  "settings": {
    "pointsRequired": 500,
    "minCompletedBookings": 3,
    "minDaysActive": 0,
    "amountCop": 150000,
    "requiresTraining": false
  },
  "eligibility": {
    "eligible": true,
    "reasons": [],
    "criteria": {
      "formalizationStatus": "NOT_FORMALIZED",
      "completedBookings": 3,
      "requiredCompletedBookings": 3,
      "pointsBalance": 860,
      "requiredPoints": 500,
      "daysActive": 4,
      "requiredDaysActive": 0,
      "training": { "required": false, "completed": 3, "total": 3 }
    }
  },
  "grant": null
}
```

### `POST /api/v1/providers/me/formalization/grant`

```json
{
  "notes": "Quiero formalizarme",
  "documents": [
    {
      "storageKey": "grants/soporte.pdf",
      "fileName": "soporte.pdf",
      "mimeType": "application/pdf",
      "sizeBytes": 1200
    }
  ]
}
```

Crea la solicitud en `SUBMITTED`. Si ya existe una rechazada o cancelada, la reenvía.
No permite dos solicitudes vigentes.

### `DELETE /api/v1/providers/me/formalization/grant`

Cancela la solicitud propia. Si estaba `APPROVED`, libera puntos y presupuesto.

### `GET/PATCH /api/v1/admin/formalization/grants`

`GET` lista con filtro `status` y paginación. `GET /:id` devuelve eventos y documentos.
`PATCH /:id` cambia de estado:

```json
{
  "status": "UNDER_REVIEW",
  "notes": "Documentos recibidos"
}
```

Flujo: `SUBMITTED → UNDER_REVIEW → APPROVED → PAID → CLOSED`.
Salidas: `REJECTED` y `CANCELLED`. Al aprobar se **revalidan puntos, elegibilidad y
presupuesto**, se descuentan los puntos y se compromete el presupuesto. Al pagar, el
presupuesto pasa de comprometido a pagado. Al rechazar/cancelar, se liberan ambos.

### `GET/PATCH /api/v1/admin/formalization/grant-settings`

Parámetros configurables del bono (puntos, ventas mínimas, días, monto y si exige
capacitación). Por defecto la capacitación **no** se exige.

### `GET/POST /api/v1/admin/program-budgets` y `PATCH /:id`

Presupuesto por periodo. Invariante: `comprometido + pagado <= monto`. Sin presupuesto
disponible no se puede aprobar un bono.

---

## Casos de éxito

El prestador autoriza y escribe su testimonio. Solo se publica si tiene formalización
activa (`RNT` en `ACTIVE`). Al publicarse, su ruta pasa a `SUCCESS_CASE`.

### `GET /api/v1/providers/me/success-case`

Requiere `PROVIDER`. Devuelve `canPublish` y el caso propio (o `null`).

### `PUT /api/v1/providers/me/success-case`

```json
{
  "consent": true,
  "testimonial": "Antes vendía sin factura y con miedo; ahora tengo clientes fijos.",
  "beforeAfter": {
    "before": "Ventas informales",
    "after": "RNT y clientes fijos"
  }
}
```

Si `consent` es `true`, el testimonio es obligatorio (mínimo 20 caracteres). Retirar el
consentimiento despublica el caso.

### `GET /api/v1/success-cases`

Pública. Solo casos con `published` y `consent`.

### `GET /api/v1/admin/success-cases` y `PATCH /api/v1/admin/success-cases/:id`

Lista para revisión (`?published=true|false`) y publica/despublica:

```json
{ "published": true }
```

---

## CORS

`src/proxy.ts` responde `OPTIONS` y agrega cabeceras a `/api/*`. Los orígenes se
configuran con `CORS_ORIGINS` (separados por coma). Por defecto permite
`http://localhost:3000` y `http://localhost:3001`.

---

## Chatbot (Ctgbot)

Ctgbot es el asistente virtual de Yo Soy CTG y atiende **solo a turistas**. Todavía no
está conectado a un modelo; el backend ya tiene el prompt de sistema y el contrato de
acciones.

### `GET /api/v1/chat/prompt`

Requiere `ADMIN` o `AUDITOR`. No llama a Gemini; solo devuelve el texto que se enviará
como instrucción de sistema.

Query params opcionales: `role`, `name`, `barrio`.

```json
{
  "version": "2026-12-12.2",
  "prompt": "Eres Ctgbot, el asistente virtual de Yo Soy CTG..."
}
```

El contrato de salida del modelo está en `src/shared/schemas/chat.ts`:

```json
{
  "reply": "Déjame ver qué prestadores de Crespo tienen sello activo.",
  "intent": "SEARCH_PROVIDERS",
  "actions": [
    { "type": "SEARCH_PROVIDERS", "args": { "q": "fritos", "barrio": "Crespo" } }
  ],
  "needsConfirmation": false,
  "handoff": null
}
```

El modelo no ejecuta acciones: el backend valida con Zod, ejecuta y vuelve a llamar al
modelo con el resultado. Las escrituras requieren confirmación explícita. El detalle
está en `docs/CHATBOT.md`.

### `POST /api/v1/chat/validate`

Requiere `ADMIN` o `AUDITOR`. Valida una respuesta del modelo contra
`chatReplySchema`. No llama a Gemini.

```json
{
  "reply": "Déjame ver qué hay en Crespo.",
  "intent": "SEARCH_PROVIDERS",
  "actions": [{ "type": "SEARCH_PROVIDERS", "args": { "barrio": "Crespo" } }],
  "needsConfirmation": false,
  "handoff": null
}
```

Devuelve `{ "valid": true, "data": ... }` o `400` con el detalle del error.

---

## Ruta de formalización y RNT

La formalización es el fin del producto. El sello, los puntos, los canjes y la
visibilidad son medios. La ruta completa está en `docs/FORMALIZATION-JOURNEY.md`.

### `GET /api/v1/providers/me/formalization/journey`

Requiere `PROVIDER`. Devuelve la etapa actual, la próxima acción, el RNT, el progreso de
pasos, puntos y la línea de tiempo.

```json
{
  "providerId": "f230852f-...",
  "businessName": "Rosa tours",
  "stage": "FORMALIZED",
  "stageLabel": "Formalizado",
  "enteredAt": "2026-12-12T02:00:00.000Z",
  "nextAction": {
    "code": "ACTIVATE_BENEFITS",
    "label": "Activa tus beneficios"
  },
  "formalizationStatus": "FORMALIZED",
  "rnt": {
    "id": "...",
    "rntNumber": "RNT-2026-001",
    "status": "ACTIVE",
    "registrationDate": "2026-01-15",
    "expirationDate": "2027-03-31",
    "verifiedAt": "2026-12-12T02:00:00.000Z",
    "documentId": "..."
  },
  "steps": [],
  "progress": { "completed": 4, "total": 4 },
  "points": { "balance": 140, "lifetimeEarned": 140 },
  "timeline": [
    {
      "eventType": "STAGE_CHANGED",
      "fromStage": "RNT_UPLOADED",
      "toStage": "FORMALIZED",
      "createdAt": "2026-12-12T02:00:00.000Z"
    }
  ]
}
```

Etapas: `RECOGNIZED`, `ACTIVE`, `AWARE`, `PREPARING`, `RNT_UPLOADED`, `FORMALIZED`,
`SUCCESS_CASE`.

### `POST /api/v1/providers/me/formalization/rnt`

Requiere `PROVIDER`. Registra el RNT y, opcionalmente, el soporte.

```json
{
  "rntNumber": "RNT-2026-001",
  "registrationDate": "2026-01-15",
  "expirationDate": "2027-03-31",
  "notes": "Registro inicial",
  "document": {
    "storageKey": "private/rnt/rosa-2026.pdf",
    "fileName": "rnt-rosa.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 120000
  }
}
```

- El RNT queda en `IN_PROCESS`.
- Se crea un `verification_event` pendiente y el documento se guarda como privado.
- La etapa pasa a `RNT_UPLOADED`.
- El RNT es gratuito; el programa no paga el RNT.

### `GET /api/v1/hosts/me/providers/:providerId/journey`

Requiere `HOST` propietario. Misma respuesta, para acompañar al prestador.

### `GET /api/v1/admin/rnt-records`

`ADMIN`/`AUDITOR`. Lista RNT por estado (`IN_PROCESS`, `ACTIVE`, `REJECTED`, etc.) con
paginación.

### `PATCH /api/v1/admin/rnt-records/:id`

Requiere `ADMIN`.

```json
{ "status": "ACTIVE", "notes": "RNT validado" }
```

- `ACTIVE` marca el RNT y el paso final como `DONE`, y la etapa pasa a `FORMALIZED`.
- `REJECTED` deja la etapa en `PREPARING` y la próxima acción en `FIX_RNT`.
- `IN_PROCESS` mantiene la verificación pendiente.

### `GET /api/v1/admin/formalization/funnel`

`ADMIN`/`AUDITOR`. Devuelve el embudo por etapa y la tasa de conversión a formalizado.

### Estado público

`GET /providers` y `GET /seals/code/:shortCode` devuelven:

- `NOT_FORMALIZED`: tiene sello, pero aún no RNT.
- `IN_PROCESS`: RNT cargado, pendiente de verificación.
- `FORMALIZED`: RNT activo verificado.

La formalización **no oculta** al prestador; agrega una señal de confianza más fuerte.

---

## Posicionamiento

La escalera de reputación está en `docs/POSITIONING.md`. **Nadie salta la escalera**:
un prestador formalizado sigue empezando en el Primer Escalón y debe ganar ventas,
reseñas y tiempo. La formalización da +15 de score y badge, no Mirador automático.

### `GET /api/v1/providers/me/positioning`

Requiere `PROVIDER`.

```json
{
  "providerId": "...",
  "businessName": "Fritos de Juana",
  "score": 45.69,
  "tier": {
    "id": "...",
    "code": "CONFIABLE",
    "name": "Confiable",
    "position": 2,
    "benefits": "Badge de confianza y mejor orden en la búsqueda."
  },
  "nextTier": {
    "code": "DESTACADO",
    "name": "Destacado",
    "position": 3,
    "minScore": 50,
    "minSales": 5,
    "minReviews": 5,
    "minDaysActive": 30,
    "requiresFormalization": false
  },
  "components": {
    "rating": 0,
    "sales": 5.7,
    "formalization": 15,
    "complaints": 10,
    "activity": 10,
    "profile": 5
  },
  "metrics": {
    "avgRating": 0,
    "reviewCount": 0,
    "completedBookings": 1,
    "totalBookings": 1,
    "revenueCop": 16000,
    "avgTicketCop": 16000,
    "formalizationStatus": "FORMALIZED"
  },
  "ranks": { "neighborhood": 1, "global": 1 },
  "criteria": [
    { "code": "SCORE", "current": 45.69, "required": 50, "met": false },
    { "code": "SALES", "current": 1, "required": 5, "met": false },
    { "code": "REVIEWS", "current": 0, "required": 5, "met": false },
    { "code": "DAYS_ACTIVE", "current": 1, "required": 30, "met": false },
    { "code": "FORMALIZATION", "current": "FORMALIZED", "required": false, "met": true }
  ]
}
```

### `GET /api/v1/providers/me/metrics`

Requiere `PROVIDER`. Devuelve ventas completadas, solicitadas, canceladas, ingresos,
ticket promedio, conversión, rating, reseñas, quejas y antigüedad.

### `GET /api/v1/hosts/me/leaderboard`

Requiere `HOST`. Ranking de sus prestadores por escalón y score.

### Orden de búsqueda

`GET /api/v1/providers` acepta:

| Parámetro | Valores |
|---|---|
| `sort` | `top` (defecto), `rating`, `sales`, `formalized`, `recent` |
| `formalization` | `FORMALIZED`, `IN_PROCESS`, `NOT_FORMALIZED` |

La búsqueda pública y el QR devuelven `tier` y `completedBookings` como prueba social.

---

## Comisiones y earnings

Modelo: el turista paga el total al prestador; el prestador paga una comisión baja
**solo cuando el servicio se completa**. El turista no ve la comisión; el prestador sí.

- **5% base** para no formalizados.
- **3% para formalizados** (RNT activo): premio a la formalización.
- Sobre el total acordado (`bookings.amount_cop`).
- La tasa se congela al completar: ventas anteriores conservan su tasa.
- Si se cancela o no se completa: sin comisión.

Ejemplo con 16.000 COP:

| Caso | Comisión | Neto |
|---|---|---|
| Informal 5% | 800 | 15.200 |
| Formalizado 3% | 480 | 15.520 |

### `GET /api/v1/providers/me/earnings`

Requiere `PROVIDER`.

```json
{
  "providerId": "...",
  "grossCop": 16000,
  "commissionCop": 800,
  "netCop": 15200,
  "pendingCommissionCop": 800,
  "settledCommissionCop": 0,
  "completedBookings": 1,
  "avgTicketCop": 16000,
  "formalizationStatus": "NOT_FORMALIZED",
  "currentRatePercent": 5
}
```

### `GET /api/v1/providers/me/earnings/commissions`

Requiere `PROVIDER`. Lista las comisiones por reserva (`amountCop`, `ratePercent`,
`commissionCop`, `status`, `createdAt`).

### `GET/PATCH /api/v1/admin/commission-settings`

`GET` para `ADMIN`/`AUDITOR`; `PATCH` solo `ADMIN`.

```json
{
  "baseRatePercent": 5,
  "formalizedRatePercent": 3
}
```

> La comisión se registra como `PENDING`. El cobro real (factura periódica, prepago o
> retención) se define con el equipo. La comisión sola no sostiene la plataforma con
> tickets de 8.000; el ingreso principal es la licencia del anfitrión o el programa
> público.

---

## Autorización por rol

No hay `middleware.ts`: en Next.js 16 ese archivo está deprecado y pasó a `proxy.ts`,
que la propia documentación recomienda usar solo como último recurso. El control de
acceso vive en cada Route Handler y revalida los roles contra PostgreSQL.

```ts
import { jsonError } from "@/server/http/errors";
import { requireRoles } from "@/server/http/roleAuth";

export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST", "ADMIN"]);
    return Response.json({ user });
  } catch (error) {
    return jsonError(error);
  }
}
```

- `requireAuthenticatedUser(request)`: solo exige sesión válida (como `/auth/me`).
- `requireRoles(request, roles[])`: exige sesión y al menos uno de los roles.
- Un `403` indica usuario válido sin permiso; un `401`, identidad no válida.

Al modificar datos, fija `app.current_user_id` y `app.current_role` dentro de la
transacción para que los triggers de auditoría registren al actor.

---

## Estado de datos y seed

- El esquema de la base ya está creado.
- Los catálogos empiezan vacíos: `GET /catalogs/*` devuelve `[]` hasta cargar datos.
- Para probar `HOST` y `PROVIDER` hace falta al menos un barrio, una categoría y un
  anfitrión con barrio asociado.
- Para que un prestador aparezca en `GET /providers` necesita un sello `ACTIVE`.
- No hay endpoint para crear el prestador: se crea con `POST /auth/register` con rol
  `PROVIDER` y el `hostId` de un anfitrión.
- Superadmin de desarrollo: `db/seeds/superadmin.sql` (cambiar la contraseña antes de
  publicar la demo).
- Umbral de alertas: `db/seeds/system-settings.sql`.
- Comisión 5% base / 3% formalizado: `db/seeds/commission-settings.sql`.
- Módulos de capacitación: `db/seeds/training-modules.sql`.
- Reglas de puntos: `db/seeds/point-rules.sql`.
- Parámetros del bono y presupuesto piloto: `db/seeds/formalization-grant.sql`.
- No hay seed de prestadores de demo: el frontend se conecta a los endpoints reales.

## Fuera de esta fase

El **núcleo de puntos**, los **beneficios/canjes**, la **capacitación progresiva**, la
**ruta de formalización/RNT**, el **bono de formalización con presupuesto**, el
**posicionamiento**, las **comisiones/earnings** y los **casos de éxito** ya están
implementados. Faltan: niveles/insignias/retos administrables, chat/recomendaciones,
recordatorios/nudges, notificaciones, invitación por WhatsApp, mecanismo de
cobro/settlement de comisiones y seed de demo. La lógica está en
`docs/BUSINESS-RULES.md`, la ruta en `docs/FORMALIZATION-JOURNEY.md`, el posicionamiento
en `docs/POSITIONING.md` y las tablas en `docs/DATA-MODEL.md`.
