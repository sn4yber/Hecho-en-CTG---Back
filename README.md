# Yo Soy CTG — API

Backend de **Yo Soy CTG / Sello Local**, la plataforma que conecta turistas con
prestadores turísticos informales de Cartagena, les da un sello de confianza y los
acompaña a formalizarse.

El chatbot **Ctgbot** atiende solo a turistas. Todavía no está conectado a un modelo.

- API REST en JSON.
- Base de todas las rutas: `/api/v1`.
- Autenticación con `Authorization: Bearer <accessToken>`.
- No hay pago en línea: el turista paga directo al prestador en el destino.

---

## Modelo de negocio

### Qué somos

**Yo Soy CTG / Sello Local** es infraestructura de confianza y formalización para el
turismo local. Conecta turistas con prestadores informales, les da un sello de confianza
y acompaña su formalización.

Es un modelo **B2B2C**:

- El turista usa la plataforma gratis.
- El prestador paga una comisión baja solo cuando completa un servicio.
- El anfitrión y los programas públicos o aliados pagan por la operación, la
  trazabilidad y los resultados de formalización.

No es un marketplace de comisión pura, ni un directorio genérico, ni una app de gastos.

> **Nota:** quién paga y cómo se ejecuta cada ingreso son hipótesis de trabajo para
> validar con el equipo y con los primeros anfitriones o programas. No están cerradas.

### Problemas que resuelve

| Problema | A quién afecta | Cómo lo resuelve |
|---|---|---|
| El prestador informal es invisible y no tiene señal de confianza | Prestador | Sello del anfitrión, QR, búsqueda pública, reseñas y escalón de confianza |
| El turista no sabe a quién comprarle, cuánto pagar ni si es confiable | Turista | Ficha con sello, precio de referencia, reseñas, conversación directa y reserva sin prepago |
| La formalización es costosa, dispersa y poco clara | Prestador | Ruta de pasos, RNT, bono con presupuesto y acompañamiento del anfitrión |
| El anfitrión no tiene herramientas para gestionar a sus prestadores | Anfitrión | Panel, sellos, quejas, alertas, ranking y reportes |
| Los programas públicos no pueden medir ni sostener la formalización | Programa/aliado | Embudo, trazabilidad, auditoría, presupuesto y reportes por barrio |
| Las actividades no verificables no se pueden premiar | Prestador/plataforma | Puntos por eventos verificables, libro inmutable e idempotencia |
| Falta trazabilidad de quién es el turista y qué pasó | Operación | Onboarding del turista, historial de reservas, conversaciones y auditoría |

### Cómo lo resuelve el software

- **Confianza:** sello activo, QR, búsqueda pública, reseñas, quejas y escalones.
- **Contacto:** conversaciones turista-prestador dentro de la plataforma.
- **Reserva:** solicitud, confirmación del prestador y confirmación del turista, sin pago
  en línea.
- **Progreso:** puntos por eventos verificables, capacitación progresiva y
  posicionamiento.
- **Formalización:** ruta CIIU → Cámara → RNT, verificación y bono con presupuesto.
- **Gestión:** panel del anfitrión, alertas, quejas, ranking y reportes.
- **Turista:** Ctgbot para buscar, conversar y reservar.
- **Control:** roles, permisos, auditoría y separación de datos por usuario.

### Quién paga

| Actor | Qué paga | Rol en el negocio |
|---|---|---|
| Turista | Nada | Demanda y confianza |
| Prestador | Comisión 5% base / 3% formalizado, solo al completar | Ingreso transaccional bajo |
| Anfitrión | Licencia por operar la plataforma en su barrio o grupo | Ingreso recurrente principal |
| Programa público o aliado | Contrato por cohorte, barrio o resultados de formalización | Ingreso principal de impacto |
| Patrocinador | Capacitación, materiales, beneficios o visibilidad | Ingreso complementario |
| Comprador de reportes | Datos agregados con consentimiento | Ingreso complementario |

### Orden de prioridad del ingreso

1. Licencia del anfitrión u operador turístico.
2. Programa público o aliado para formalización y trazabilidad.
3. Comisión transaccional.
4. Patrocinios y beneficios.
5. Reportes agregados.

La comisión sola no sostiene la operación con tickets bajos. Por ejemplo, una venta de
$8.000 deja $400 al 5%; se necesita mucho volumen para cubrir soporte, tecnología y
acompañamiento. Por eso el ingreso principal debe ser la licencia y el programa, no la
comisión.

---

## Qué puede hacer cada rol

| Rol | Uso |
|---|---|
| `TOURIST` | Registrarse, completar onboarding, buscar prestadores, conversar, reservar, calificar y quejarse |
| `HOST` | Crear prestadores, otorgar sellos, revisar quejas y ver el ranking del barrio |
| `PROVIDER` | Perfil, servicios, reservas, puntos, capacitación, formalización, bono y comisiones |
| `ADMIN` | Verificación, reglas, presupuesto, reportes y auditoría |
| `AUDITOR` | Lectura administrativa y auditoría |

`ADMIN` y `AUDITOR` no se crean desde el registro público.

---

## Convenciones

- Formato: JSON con `Content-Type: application/json`.
- Fechas: `YYYY-MM-DD`.
- Fechas y horas: ISO 8601 UTC.
- Dinero: números en COP (`amountCop`, `priceCop`, `grossCop`).
- Paginación: `limit` y `offset`.
- Error:

```json
{ "error": "Mensaje legible" }
```

| Código | Significado |
|---|---|
| `400` | Datos inválidos |
| `401` | Falta token, venció o la sesión fue revocada |
| `403` | Sin rol o permiso |
| `404` | No existe o no está a tu alcance |
| `409` | Conflicto de estado o duplicado |
| `500` | Error interno |

- Access token: 15 minutos.
- Refresh token: 30 días, rotativo.
- En rutas privadas, un recurso de otro usuario responde `404` para no filtrar su
  existencia.

---

## Endpoints

### Autenticación

| Método | Ruta | Rol |
|---|---|---|
| `POST` | `/api/v1/auth/register` | público |
| `POST` | `/api/v1/auth/login` | público |
| `POST` | `/api/v1/auth/refresh` | público |
| `POST` | `/api/v1/auth/logout` | público |
| `GET/PATCH` | `/api/v1/auth/me` | autenticado |
| `GET` | `/api/v1/auth/sessions` | autenticado |
| `DELETE` | `/api/v1/auth/sessions/:id` | autenticado |
| `POST` | `/api/v1/auth/change-password` | autenticado |
| `POST` | `/api/v1/auth/claim` | público |
| `GET` | `/api/health` | público |

### Turista

| Método | Ruta | Rol |
|---|---|---|
| `GET/PATCH` | `/api/v1/tourists/me` | `TOURIST` |
| `POST` | `/api/v1/conversations` | `TOURIST` |
| `GET` | `/api/v1/conversations/me` | `TOURIST` |
| `GET/POST` | `/api/v1/conversations/:id/messages` | participantes |
| `POST` | `/api/v1/bookings` | `TOURIST` |
| `GET` | `/api/v1/bookings/me` | `TOURIST` |
| `PATCH` | `/api/v1/bookings/:id/status` | `TOURIST`/`PROVIDER` propietario |
| `POST` | `/api/v1/bookings/:id/confirm` | `TOURIST` propietario |
| `POST` | `/api/v1/reviews` | `TOURIST` |
| `POST` | `/api/v1/complaints` | `TOURIST` |

### Catálogos y búsqueda

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/catalogs/barrios` | público |
| `GET` | `/api/v1/catalogs/categorias` | público |
| `GET` | `/api/v1/catalogs/barrios/:id/anfitriones` | público |
| `GET` | `/api/v1/providers` | público |
| `GET` | `/api/v1/providers/:id/reviews` | público |
| `GET` | `/api/v1/providers/:id/services` | público |
| `GET` | `/api/v1/seals/code/:shortCode` | público |
| `GET` | `/api/v1/success-cases` | público |
| `GET` | `/api/v1/training/modules` | público |

### Prestador

| Método | Ruta | Rol |
|---|---|---|
| `GET/PATCH` | `/api/v1/providers/me` | `PROVIDER` |
| `PUT` | `/api/v1/providers/me/reference-price` | `PROVIDER` |
| `GET/POST` | `/api/v1/providers/me/services` | `PROVIDER` |
| `PATCH/DELETE` | `/api/v1/providers/me/services/:id` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/bookings` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/conversations` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/points` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/points/transactions` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/training` | `PROVIDER` |
| `PATCH` | `/api/v1/providers/me/training/:moduleId` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/formalization` | `PROVIDER` |
| `PATCH` | `/api/v1/providers/me/formalization/:stepId` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/formalization/journey` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/formalization/rnt` | `PROVIDER` |
| `GET/POST/DELETE` | `/api/v1/providers/me/formalization/grant` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/earnings` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/earnings/commissions` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/positioning` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/metrics` | `PROVIDER` |
| `GET/PUT` | `/api/v1/providers/me/success-case` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/rewards` | `PROVIDER` |
| `GET/POST` | `/api/v1/providers/me/reward-redemptions` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/reward-redemptions/:id/cancel` | `PROVIDER` |

### Anfitrión

| Método | Ruta | Rol |
|---|---|---|
| `POST` | `/api/v1/hosts/me/providers` | `HOST` |
| `PATCH` | `/api/v1/hosts/me/providers/:providerId/reference-price` | `HOST` |
| `GET` | `/api/v1/hosts/me/providers/:providerId/journey` | `HOST` |
| `POST` | `/api/v1/providers/:id/seals` | `HOST` |
| `PATCH` | `/api/v1/seals/:id/status` | `HOST` |
| `GET` | `/api/v1/hosts/me/complaints` | `HOST` |
| `PATCH` | `/api/v1/hosts/me/complaints/:id` | `HOST` |
| `GET` | `/api/v1/hosts/me/alerts` | `HOST` |
| `GET` | `/api/v1/hosts/me/leaderboard` | `HOST` |

### Administración

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/admin/reports` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/audit` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/tourists` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/tourists/:id` | `ADMIN`/`AUDITOR` |
| `GET/PATCH` | `/api/v1/admin/commission-settings` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `GET/POST` | `/api/v1/admin/point-rules` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `PATCH` | `/api/v1/admin/point-rules/:id` | `ADMIN` |
| `GET/POST` | `/api/v1/admin/training-modules` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `PATCH` | `/api/v1/admin/training-modules/:id` | `ADMIN` |
| `GET/POST` | `/api/v1/admin/rewards` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `PATCH` | `/api/v1/admin/rewards/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/reward-redemptions` | `ADMIN`/`AUDITOR` |
| `PATCH` | `/api/v1/admin/reward-redemptions/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/rnt-records` | `ADMIN`/`AUDITOR` |
| `PATCH` | `/api/v1/admin/rnt-records/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/formalization/funnel` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/formalization/grants` | `ADMIN`/`AUDITOR` |
| `GET/PATCH` | `/api/v1/admin/formalization/grants/:id` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `GET/PATCH` | `/api/v1/admin/formalization/grant-settings` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `GET/POST` | `/api/v1/admin/program-budgets` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `PATCH` | `/api/v1/admin/program-budgets/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/success-cases` | `ADMIN`/`AUDITOR` |
| `PATCH` | `/api/v1/admin/success-cases/:id` | `ADMIN` |

### Chatbot

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/chat/prompt` | `ADMIN`/`AUDITOR` |
| `POST` | `/api/v1/chat/validate` | `ADMIN`/`AUDITOR` |

---

## Autenticación

### Registro de turista

```json
{
  "fullName": "Ana Pérez",
  "email": "ana@example.com",
  "password": "una-clave-de-12",
  "role": "TOURIST",
  "policyVersion": "2026-01"
}
```

El turista puede enviar desde ya sus datos de onboarding:

```json
{
  "fullName": "Ana Pérez",
  "email": "ana@example.com",
  "password": "una-clave-de-12",
  "role": "TOURIST",
  "policyVersion": "2026-01",
  "countryCode": "US",
  "country": "Estados Unidos",
  "documentType": "PASSPORT",
  "documentNumber": "P1234567",
  "birthDate": "1994-05-12",
  "travelPurpose": "Turismo gastronómico",
  "arrivalDate": "2026-12-20",
  "departureDate": "2026-12-27",
  "preferredLanguage": "en",
  "emergencyContactName": "Mary Pérez",
  "emergencyContactPhone": "+12025550123",
  "traceabilityConsent": true
}
```

- `HOST` requiere `neighborhoodIds`.
- `PROVIDER` requiere `neighborhoodId`, `hostId` y `businessName`.
- Todos requieren `policyVersion`.

Respuesta:

```json
{
  "tokenType": "Bearer",
  "accessToken": "...",
  "expiresIn": 900,
  "refreshToken": "...",
  "refreshExpiresIn": 2592000,
  "user": {
    "id": "...",
    "fullName": "Ana Pérez",
    "email": "ana@example.com",
    "phone": null,
    "roles": ["TOURIST"]
  }
}
```

### Login y sesión

- `POST /api/v1/auth/login` con `email` y `password`.
- `POST /api/v1/auth/refresh` con `refreshToken`.
- `POST /api/v1/auth/logout` con `refreshToken`.
- `GET /api/v1/auth/me` devuelve el usuario y sus roles.
- `PATCH /api/v1/auth/me` actualiza nombre y teléfono.

---

## Onboarding del turista

### `GET /api/v1/tourists/me`

Devuelve el perfil y el estado del onboarding.

```json
{
  "id": "...",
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

Actualización parcial:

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
- `departureDate` debe ser igual o posterior a `arrivalDate`.
- `onboardingComplete` requiere país, documento y consentimiento.
- El documento es privado: solo lo ve el turista y administración/auditoría.

---

## Prestadores

### Perfil

- `GET /api/v1/providers/me`
- `PATCH /api/v1/providers/me` con `businessName`, `shortDescription`, `categoryId`.
- `PUT /api/v1/providers/me/reference-price` con `{ amountCop, unit? }`.

### Servicios

- `GET/POST /api/v1/providers/me/services`
- `PATCH/DELETE /api/v1/providers/me/services/:id`
- `GET /api/v1/providers/:id/services` — público, solo activos y con sello.

```json
{
  "name": "Fritos de queso",
  "description": "Porción de 6 unidades",
  "priceCop": 8000,
  "unit": "por persona",
  "active": true
}
```

### Onboarding asistido

1. `POST /api/v1/hosts/me/providers` — el anfitrión crea la cuenta.
2. `POST /api/v1/auth/claim` — el prestador define email y contraseña.
3. `POST /api/v1/providers/:id/seals` — el anfitrión otorga el sello.
4. `GET /api/v1/seals/code/:shortCode` — público, resuelve QR o código.

El prestador puede tener sello y aparecer en la búsqueda sin haber reclamado la cuenta.

---

## Búsqueda pública

`GET /api/v1/providers`

| Query | Valores |
|---|---|
| `q` | texto libre |
| `barrio` | UUID del barrio |
| `categoria` | UUID de categoría |
| `formalization` | `FORMALIZED`, `IN_PROCESS`, `NOT_FORMALIZED` |
| `sort` | `top`, `rating`, `sales`, `formalized`, `recent` |
| `limit` / `offset` | paginación |

Solo aparecen prestadores con sello activo. Cada resultado incluye `tier` y
`completedBookings`.

```json
{
  "items": [
    {
      "providerId": "...",
      "businessName": "Fritos Juana",
      "neighborhood": "Crespo",
      "category": "Gastronomía local",
      "shortCode": "ABC123",
      "referencePrice": 8000,
      "priceUnit": "por persona",
      "avgRating": 4.8,
      "reviewCount": 12,
      "formalizationStatus": "NOT_FORMALIZED",
      "completedBookings": 15,
      "tier": { "code": "CONFIABLE", "name": "Confiable", "position": 2 }
    }
  ],
  "total": 1
}
```

Si los catálogos están vacíos, `GET /catalogs/*` devuelve `[]`.

---

## Conversaciones

- `POST /api/v1/conversations` — `TOURIST` con `{ providerId }`.
- `GET /api/v1/conversations/me` — bandeja del turista.
- `GET /api/v1/providers/me/conversations` — bandeja del prestador.
- `GET /api/v1/conversations/:id/messages` — participantes.
- `POST /api/v1/conversations/:id/messages` — participantes con `{ content }`.

Solo el turista y el prestador de esa conversación pueden leer o escribir.

---

## Reservas

### Crear

`POST /api/v1/bookings` — `TOURIST`.

```json
{
  "providerId": "...",
  "requestedFor": "2026-12-20",
  "peopleCount": 2,
  "amountCop": 16000
}
```

- La fecha no puede ser pasada.
- `peopleCount` entre 1 y 50.
- El prestador debe tener sello activo.
- `amountCop` es opcional; si falta, se calcula con precio de referencia × personas.

### Estados

| Desde | Hacia | Quién |
|---|---|---|
| `REQUESTED` | `CONFIRMED` / `REJECTED` | Prestador |
| `REQUESTED` / `CONFIRMED` | `CANCELLED` | Turista o prestador |
| `CONFIRMED` | `COMPLETED` | Prestador, con confirmación del turista |

- `POST /api/v1/bookings/:id/confirm` — el turista confirma que el servicio se realizó.
- Al confirmar se suman 40 puntos.
- Al completar se suman 100 puntos y se genera la comisión.
- Si se cancela una reserva confirmada, se revierten los 40 puntos.
- Sin pago en línea: se paga directo al prestador.

---

## Reseñas y quejas

### Reseña

`POST /api/v1/reviews` — `TOURIST`.

```json
{
  "shortCode": "ABC123",
  "rating": 5,
  "comment": "Excelente trato"
}
```

- `rating` de 1 a 5.
- Una reseña por prestador por día.
- Requiere sello activo.
- No se permite autocalificación.

### Queja

`POST /api/v1/complaints` — `TOURIST`.

```json
{
  "shortCode": "ABC123",
  "description": "Descripción concreta de lo que pasó"
}
```

- Mínimo 10 caracteres.
- El anfitrión la revisa en `/hosts/me/complaints`.
- No se promete sanción ni reembolso.

---

## Puntos y capacitación

### Puntos

- `GET /api/v1/providers/me/points` — saldo, nivel y progreso.
- `GET /api/v1/providers/me/points/transactions` — movimientos.
- `GET/POST /api/v1/admin/point-rules` y `PATCH /:id` — reglas.

| Evento | Puntos |
|---|---|
| Primera respuesta a una conversación | 10 |
| Reserva confirmada | 40 |
| Servicio completado | 100 |
| Módulo de capacitación | Según el módulo |

- El saldo es la suma de los movimientos.
- Un evento no suma dos veces.
- Los movimientos no se editan ni se borran.

### Capacitación

- `GET /api/v1/training/modules` — público.
- `GET /api/v1/providers/me/training` — progreso.
- `PATCH /api/v1/providers/me/training/:moduleId` — `{ status, evidenceNote? }`.
- `GET/POST /api/v1/admin/training-modules` y `PATCH /:id`.

La capacitación **no bloquea** el sello, la búsqueda, las reservas ni la formalización.

---

## Formalización y bono

### Ruta

- `GET /api/v1/providers/me/formalization` — pasos.
- `PATCH /api/v1/providers/me/formalization/:stepId` — avanzar.
- `GET /api/v1/providers/me/formalization/journey` — etapa y próxima acción.
- `POST /api/v1/providers/me/formalization/rnt` — subir RNT.
- `GET /api/v1/hosts/me/providers/:providerId/journey` — vista del anfitrión.
- `GET /api/v1/admin/rnt-records` y `PATCH /:id` — verificación.
- `GET /api/v1/admin/formalization/funnel` — embudo.

La formalización es voluntaria. Tener sello no es estar formalizado: lo que formaliza es
el RNT activo.

### Bono

- `GET/POST/DELETE /api/v1/providers/me/formalization/grant`
- `GET /api/v1/admin/formalization/grants` y `GET/PATCH /:id`
- `GET/PATCH /api/v1/admin/formalization/grant-settings`
- `GET/POST /api/v1/admin/program-budgets` y `PATCH /:id`

Flujo:

```text
SUBMITTED → UNDER_REVIEW → APPROVED → PAID → CLOSED
                    ↘ REJECTED
        ↖ CANCELLED
```

- Es único por prestador.
- La aprobación revalida requisitos, puntos y presupuesto.
- Al aprobar se descuentan puntos y se compromete presupuesto.
- Al pagar, el presupuesto pasa a pagado.
- Rechazar o cancelar libera puntos y presupuesto.
- El RNT es gratuito; el bono cubre costos elegibles de formalización.
- No se promete aprobación.

---

## Posicionamiento, comisiones y casos de éxito

### Posicionamiento

- `GET /api/v1/providers/me/positioning`
- `GET /api/v1/providers/me/metrics`
- `GET /api/v1/hosts/me/leaderboard`
- `GET /api/v1/providers?sort=top|rating|sales|formalized|recent`

Escalones: **Primer Escalón → Confiable → Destacado → Mirador → Gloria/Embajador**.
Nadie salta la escalera. La formalización da badge y score, no Mirador automático.

### Comisiones

- `GET /api/v1/providers/me/earnings`
- `GET /api/v1/providers/me/earnings/commissions`
- `GET/PATCH /api/v1/admin/commission-settings`

- La paga el prestador, no el turista.
- Solo si el servicio se completa.
- **5% base / 3% formalizado**, sobre el total acordado.
- El turista nunca ve la comisión.

### Casos de éxito

- `GET/PUT /api/v1/providers/me/success-case`
- `GET /api/v1/success-cases`
- `GET /api/v1/admin/success-cases` y `PATCH /:id`

Solo se publica con consentimiento, testimonio y RNT activo.

---

## Ctgbot

Ctgbot es el asistente virtual de **Yo Soy CTG** y atiende **solo a turistas**.

- `GET /api/v1/chat/prompt` — `ADMIN`/`AUDITOR`: ver el prompt.
- `POST /api/v1/chat/validate` — `ADMIN`/`AUDITOR`: validar una respuesta JSON.

El modelo todavía no está conectado. Cuando se conecte, el backend validará la salida y
ejecutará las acciones. Las acciones de escritura requerirán confirmación del turista.

---

## Reglas de negocio

- Formalización voluntaria: nunca es condición para vender.
- Sello: aval del anfitrión y aparición en la búsqueda.
- Formalizado: RNT activo; no da Mirador automático.
- Sin pago en línea: se paga directo al prestador en el destino.
- Precio justo: precio de referencia o monto acordado.
- Comisión: 5% base / 3% formalizado, solo al completar, oculta al turista.
- Puntos: eventos verificables, sin duplicados, con libro inmutable.
- Capacitación progresiva: no bloquea el uso.
- Bono único, con requisitos, presupuesto y auditoría.
- Reseñas: una por prestador/día, con sello activo.
- Quejas: las revisa el anfitrión o administración.
- Privacidad: cada usuario solo ve lo suyo.

---

## CORS

El backend permite por defecto:

- `http://localhost:3000`
- `http://localhost:3001`
- `https://*.vercel.app`

Se pueden agregar más orígenes con `CORS_ORIGINS`, separados por coma. Acepta dominios
exactos y comodines:

```env
CORS_ORIGINS=http://localhost:3000,https://miapp.vercel.app,https://*.midominio.com
```

Un origen no permitido no recibe cabeceras CORS y el navegador lo bloquea.

---

## Qué necesita el frontend

1. Configurar la URL base del backend.
2. Guardar `accessToken` y `refreshToken`; renovar con `/auth/refresh`.
3. Enviar `Authorization: Bearer <accessToken>` en rutas privadas.
4. Manejar `401`, `403`, `404` y `409`.
5. Cargar catálogos antes de formularios de barrio/categoría.
6. Usar `/auth/me` para roles y `/tourists/me` para onboarding del turista.
7. Para reservar: fecha futura, personas, confirmación del total y pago en destino.
8. Para conversar: abrir conversación, listar mensajes y refrescar.
9. Para prestador: servicios, puntos, formalización, bono y earnings.
10. Para admin: no exponer tokens de administración en el cliente.

---

## Estado actual

- La API cubre autenticación, turistas, prestadores, conversaciones, reservas, reseñas,
  quejas, puntos, capacitación, formalización, bono, posicionamiento, comisiones y casos
  de éxito.
- **No hay datos de demo.** La configuración inicial se definirá junto con el frontend,
  cuando sepamos qué necesita cada pantalla.
- Ctgbot tiene prompt y contrato, pero no está conectado a un modelo.
- No hay pago en línea.
- No hay endpoints públicos para crear administradores.

---

## Documentación

- [`docs/API.md`](docs/API.md) — contratos completos.
- [`docs/BUSINESS-RULES.md`](docs/BUSINESS-RULES.md) — reglas de negocio.
- [`docs/CHATBOT.md`](docs/CHATBOT.md) — Ctgbot.
