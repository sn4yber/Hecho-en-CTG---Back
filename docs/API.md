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
| `GET` | `/api/v1/providers` | No | — | Buscar prestadores con sello activo |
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
| `POST` | `/api/v1/complaints` | Bearer | TOURIST/HOST | Crear queja |
| `PATCH` | `/api/v1/hosts/me/complaints/:id` | Bearer | HOST | Resolver queja |
| `GET` | `/api/v1/formalization/steps` | No | — | Pasos de formalización |
| `GET` | `/api/v1/providers/me/formalization` | Bearer | PROVIDER | Progreso de formalización |
| `PATCH` | `/api/v1/providers/me/formalization/:stepId` | Bearer | PROVIDER | Actualizar paso |
| `POST` | `/api/v1/bookings` | Bearer | TOURIST | Crear reserva |
| `GET` | `/api/v1/bookings/me` | Bearer | TOURIST | Reservas del turista |
| `GET` | `/api/v1/providers/me/bookings` | Bearer | PROVIDER | Reservas del prestador |
| `PATCH` | `/api/v1/bookings/:id/status` | Bearer | TOURIST/PROVIDER | Cambiar estado de reserva |
| `POST` | `/api/v1/bookings/:id/confirm` | Bearer | TOURIST | Confirmar realización de la reserva |
| `GET` | `/api/v1/providers/me/points` | Bearer | PROVIDER | Saldo, nivel y progreso |
| `GET` | `/api/v1/providers/me/points/transactions` | Bearer | PROVIDER | Libro de movimientos |
| `GET` | `/api/v1/admin/point-rules` | Bearer | ADMIN/AUDITOR | Reglas de puntos |
| `POST` | `/api/v1/admin/point-rules` | Bearer | ADMIN | Crear regla versionada |
| `PATCH` | `/api/v1/admin/point-rules/:id` | Bearer | ADMIN | Activar/desactivar regla |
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
    "fullName": "Superadmin",
    "email": "admin@hacka.com",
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
      "reviewCount": 0
    }
  ]
}
```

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
  "reviewCount": 0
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

### `GET /api/v1/bookings/me` / `GET /api/v1/providers/me/bookings`

Listados paginados de reservas del turista y del prestador. Filtro `status`, `limit`,
`offset`.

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

## Fuera de esta fase

El **núcleo de puntos** ya está implementado: reglas versionadas, eventos con
idempotencia, libro inmutable, saldo y consulta de movimientos. Faltan:
niveles/insignias/retos administrables, recompensas y canjes, bono de formalización,
comisiones, chat/recomendaciones y notificaciones. La lógica está mapeada en
`docs/BUSINESS-RULES.md` y las tablas en `docs/DATA-MODEL.md`.
