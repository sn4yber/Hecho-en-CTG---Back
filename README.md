# Hecho en CTG API

Backend en Next.js Route Handlers con PostgreSQL. No incluye interfaz web.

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

## Autenticación

Los tokens Bearer expiran en 15 minutos. El registro acepta `TOURIST`, `HOST` y `PROVIDER`; `ADMIN` y `AUDITOR` se asignan de forma administrativa, nunca desde el endpoint público. Cada registro requiere `policyVersion` y crea una fila en `data_consents`.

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

Requiere `Authorization: Bearer <accessToken>`. Revalida el usuario activo y sus roles en la base de datos.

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

## Regla de negocio pendiente

`POST /auth/register` acepta el `hostId` que envía el cliente para un `PROVIDER`. Hoy se valida que ese anfitrión exista y cubra el barrio, pero falta un mecanismo de invitación firmada para impedir que alguien se asocie a un anfitrión sin su aval.

## Verificación

```bash
npm run lint
npm run build
```
