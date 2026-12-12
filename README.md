# Hecho en CTG API

Backend en Next.js Route Handlers con PostgreSQL. No incluye interfaz web.

## Documentación de la API

La referencia completa —request, response, códigos de error, roles y ejemplos— está en [`docs/API.md`](docs/API.md).

## Configuración

1. Copia `.env.example` a `.env.local`.
2. Define `DATABASE_URL` con la conexión a PostgreSQL y `JWT_SECRET` con al menos 32 bytes aleatorios.
3. Aplica en la base de datos el DDL del proyecto antes de iniciar la API. Si la base ya existe, aplica también los parches de `db/patches/`.

```bash
npm install
npm run dev
```

No guardes credenciales reales en el repositorio. Genera un secreto con:

```bash
openssl rand -base64 32
```

## Base de datos

- Esquema centralizado en `db/patches/`. El motor de gamificación, beneficios, bono, capacitación, chat, recomendaciones, RNT y comisiones están en `2026-12-12-centralized-gamification.sql`.
- Modelo de datos completo en [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md).
- No hay datos de demo. Las semillas actuales son configuración: superadmin, parámetros y pasos de formalización.

## Autenticación

Los access tokens Bearer expiran en 15 minutos. Cada registro o login crea una sesión y devuelve además un `refreshToken` opaco que dura 30 días y rota en cada uso. El registro acepta `TOURIST`, `HOST` y `PROVIDER`; `ADMIN` y `AUDITOR` se asignan de forma administrativa, nunca desde el endpoint público. Cada registro requiere `policyVersion` y crea una fila en `data_consents`.

### `POST /api/v1/auth/register`

Registro de turista:

```json
{
  "fullName": "Nombre Apellido",
  "email": "persona@example.com",
  "password": "una-clave-segura-de-12",
  "role": "TOURIST",
  "policyVersion": "2026-01"
}
```

El rol `HOST` requiere `neighborhoodIds` (UUIDs activos). El rol `PROVIDER` requiere `neighborhoodId`, `hostId` de un anfitrión asociado a ese barrio y `businessName`; `categoryId` y `shortDescription` son opcionales.

Devuelve `201` con `accessToken`, `tokenType`, `expiresIn` y el perfil público.

### `POST /api/v1/auth/login`

Acepta `email` y `password`; devuelve el mismo formato de token.

### `GET /api/v1/auth/me`

Requiere `Authorization: Bearer <accessToken>`. Revalida la sesión, el usuario activo y sus roles en la base de datos.

### Sesiones y contraseña

- `POST /api/v1/auth/refresh`: rota el refresh token y devuelve tokens nuevos.
- `POST /api/v1/auth/logout`: revoca la sesión del refresh token.
- `GET /api/v1/auth/sessions`: lista sesiones activas.
- `DELETE /api/v1/auth/sessions/:id`: revoca una sesión propia.
- `POST /api/v1/auth/change-password`: cambia la contraseña y cierra las demás sesiones.
- `PATCH /api/v1/auth/me`: actualiza nombre y teléfono.

El detalle de cada contrato está en [`docs/API.md`](docs/API.md).

Las rutas protegidas deben usar `requireRoles` desde `src/server/http/roleAuth.ts` y pasar los roles permitidos. `requireAuthenticatedUser` sirve para rutas que solo exigen sesión válida, como `/auth/me`.

No se usa un `middleware.ts`: en Next.js 16 ese archivo está deprecado y pasó a `proxy.ts`, y la propia documentación recomienda no usarlo salvo último recurso. La autorización por rol se revalida contra PostgreSQL en el handler, que es donde corresponde:

```ts
export async function GET(request: Request) {
  try {
    const user = await requireRoles(request, ["HOST", "ADMIN"]);
    return Response.json({ user });
  } catch (error) {
    return jsonError(error);
  }
}
```

Las acciones que modifican datos deben registrar como actor al usuario autenticado. Los triggers de auditoría leen `app.current_user_id` y `app.current_role`, variables que se fijan dentro de la transacción (el registro ya lo hace).

## Catálogos

- `GET /api/v1/catalogs/barrios`: barrios activos.
- `GET /api/v1/catalogs/categorias`: categorías de servicio.
- `GET /api/v1/catalogs/barrios/:id/anfitriones`: anfitriones activos asociados al barrio.

Si la base solo tiene el esquema creado, estos endpoints devuelven `[]` hasta que se carguen barrios, categorías y anfitriones.

## Prestadores y sellos

- `GET /api/v1/providers`: búsqueda pública de prestadores con sello activo (`barrio`, `categoria`, `q`, `limit`, `offset`).
- `GET /api/v1/providers/me` — `PROVIDER`: perfil propio.
- `PATCH /api/v1/providers/me` — `PROVIDER`: nombre comercial, descripción y categoría.
- `PUT /api/v1/providers/me/reference-price` — `PROVIDER`: propone precio de referencia.
- `PATCH /api/v1/hosts/me/providers/:providerId/reference-price` — `HOST`: define el precio.
- `POST /api/v1/providers/:id/seals` — `HOST`: otorga el sello.
- `PATCH /api/v1/seals/:id/status` — `HOST`: pausa, reactiva o revoca.

El sello se otorga insertando un evento en `seal_events`; el trigger `apply_seal_event()` actualiza `seals` y `providers`. Pausar o revocar saca al prestador de la búsqueda pública.

## Onboarding asistido

El prestador no tiene que registrarse solo. El anfitrión lo crea en persona o por WhatsApp:

- `POST /api/v1/hosts/me/providers` — `HOST`: crea la cuenta sin email ni contraseña, con teléfono, consentimiento y precio opcional. Devuelve un token de un solo uso.
- `POST /api/v1/auth/claim` — público: el prestador define email/contraseña y recibe tokens.
- `GET /api/v1/seals/code/:shortCode` — público: resuelve el QR/código al prestador para mostrarlo antes de calificar.

El token se guarda hasheado en `provider_invitations`, vence en 7 días y solo sirve una vez. El prestador **no necesita reclamar la cuenta** para tener sello, aparecer en la búsqueda o recibir calificaciones.

## Reseñas

- `POST /api/v1/reviews` — `TOURIST`: califica con `shortCode`, `rating` (1–5) y `comment` opcional.
- `GET /api/v1/providers/:id/reviews`: reseñas públicas del prestador.

Una reseña por prestador por día (fecha de Bogotá), sello activo obligatorio y sin autocalificación de prestadores. El trigger `check_rating_threshold()` crea alertas cuando el promedio cae bajo el umbral configurado.

## Puntos

- `GET /api/v1/providers/me/points` — saldo, nivel y progreso.
- `GET /api/v1/providers/me/points/transactions` — libro de movimientos.
- `GET /api/v1/admin/point-rules` / `POST` / `PATCH /:id` — reglas versionadas por evento.
- `POST /api/v1/bookings/:id/confirm` — el turista confirma la realización; sin esto el prestador no puede completar.

Eventos conectados: `BOOKING_CONFIRMED` (40) y `BOOKING_COMPLETED` (100). Si se cancela una reserva confirmada, se crea un `REVERSAL` de los puntos. El saldo es la suma del libro; un evento no se otorga dos veces. No hay reglas por defecto: el administrador debe crearlas.

## Datos iniciales

- Los catálogos arrancan vacíos: `GET /catalogs/*` devuelve `[]` hasta cargar barrios, categorías y anfitriones.
- Un prestador solo aparece en `GET /providers` cuando tiene un sello `ACTIVE`.
- El prestador se puede crear con `POST /hosts/me/providers` (asistido, sin email/contraseña) o con `POST /auth/register` con rol `PROVIDER` (autónomo).
- Superadmin de desarrollo: `db/seeds/superadmin.sql` (`admin@hacka.com`). Cambiar la contraseña antes de publicar la demo.
- Umbral de alertas: `db/seeds/system-settings.sql` (`3.5` y `3` por defecto).

## Regla de negocio pendiente

`POST /auth/register` acepta el `hostId` que envía el cliente para un `PROVIDER`. Hoy se valida que ese anfitrión exista y cubra el barrio, pero falta un mecanismo de invitación firmada para impedir que alguien se asocie a un anfitrión sin su aval.

## Verificación

```bash
npm run lint
npm run build
```
