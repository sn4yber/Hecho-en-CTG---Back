# Handoff — Backend Hecho en CTG (Sello Local)

Documento para el otro desarrollador. Léelo completo antes de tocar código.

## 1. Estado actual

- **Autenticación completa:** registro, login, refresh rotativo, logout, sesiones,
  cambio de contraseña, `GET/PATCH /auth/me`.
- **Catálogos completos:** barrios, categorías y anfitriones por barrio.
- **Prestadores y sellos completos:** perfil del prestador, búsqueda pública, precio
  de referencia y otorgar/pausar/reactivar/revocar sello.
- **Base de datos:** esquema creado en Neon. Ya aplicados:
  - `db/patches/2026-12-11-audit-redact-password-hash.sql`
  - `db/patches/2026-12-11-auth-sessions.sql`
  - `db/seeds/superadmin.sql`
- **Documentación:** `docs/API.md`.
- **Stack real:** Next.js 16 (Route Handlers) + TypeScript + PostgreSQL con `pg`
  (no Prisma). Validación con Zod. Auth propia con `jose` + `bcryptjs`.

### La BD real es la de Sello Local

Tablas existentes: `users`, `user_roles`, `tourists`, `hosts`, `host_neighborhoods`,
`neighborhoods`, `service_categories`, `providers`, `seals`, `seal_events`,
`reviews`, `complaints`, `bookings`, `reference_prices`, `rating_alerts`,
`formalization_steps`, `provider_formalization_progress`,
`provider_status_history`, `data_consents`, `system_settings`, `audit_log`, y las
vistas `v_provider_public`, `v_provider_timeline`.

**No existen** tablas de puntos, recompensas ni bonos de formalización. Si vienes del
documento de gamificación, no crees esas tablas sin una migración y aprobación. Aquí
el prestador tiene **un perfil y un precio de referencia**, no un catálogo de
servicios.

## 2. Primer paso: sincronizar

El trabajo de auth está en `main` (y falta commitear/pushear). Antes de empezar:

```bash
# En la máquina del dueño de main
git add -A
git commit -m "feat(auth): refresh, sesiones, logout y perfil"
git push origin main
```

Luego, en la rama del otro dev:

```bash
git fetch origin
git checkout back2        # o la rama que estés usando
git rebase origin/main    # resuelve conflictos conservando auth
npm install
```

Reglas de convivencia:

- **No modifiques** `src/server/http/roleAuth.ts`, `src/server/services/authService.ts`
  ni `src/server/repositories/authRepository.ts` salvo necesidad real. Si hace falta,
  avisa primero.
- Para proteger una ruta usa `requireSession` o `requireRoles`.
- No cambies el contrato de `register`, `login`, `refresh`, `logout`, `me` ni
  `sessions` sin actualizar `docs/API.md`.

## 3. Cómo correr

1. `.env.local` con:

```env
DATABASE_URL=postgresql://...
JWT_SECRET=<mínimo 32 bytes aleatorios>
```

2. Aplica los parches de `db/patches/` si tu base no los tiene.
3. `npm run dev` (si el 3000 está ocupado, Next usa 3002).
4. Verifica: `npm run lint`, `npx tsc --noEmit`, `npm run build`.

## 4. Convenciones del repo

- Cada módulo separa:
  - `app/api/v1/.../route.ts` → entrada HTTP.
  - `shared/schemas/*.ts` → Zod.
  - `server/services/*.ts` → reglas de negocio.
  - `server/repositories/*.ts` → SQL.
- Los Route Handlers **no** llevan reglas de negocio.
- Errores con `throw new HttpError(status, mensaje)` y `jsonError(error)`.
- Escrituras múltiples dentro de `withTransaction`.
- Para auditoría, fija dentro de la transacción:
  ```ts
  SELECT set_config('app.current_user_id', $1, true),
         set_config('app.current_role', $2, true)
  ```
- **Nunca** aceptes `providerId`, `touristId` o `hostId` del cliente para decidir
  propiedad. Derívalos del usuario autenticado (`requireSession`) y consulta su fila.
- Comparaciones de tiempo contra la BD con `now()` de PostgreSQL, no con
  `Date.now()` de Node (hay desfase de reloj).
- Los triggers ya hacen trabajo pesado: no lo dupliques en el servicio.

## 5. Triggers y restricciones que debes aprovechar

- `seal_events` INSERT → `apply_seal_event()` actualiza `seals` y `providers`, y
  resuelve la queja si trae `complaint_id`. **No actualices `seals` a mano** para
  otorgar/pausar/revocar: inserta el evento.
- `reviews` INSERT → `review_rules()` exige sello `ACTIVE` y prohíbe que un usuario
  con rol `PROVIDER` califique. `check_rating_threshold()` crea alerta y evento
  `RATING_ALERT` según `system_settings`.
- `reviews` tiene unique `(tourist_id, seal_id, review_date)` → una por día.
- `seals` unique parcial: un solo sello vivo por prestador (`status <> 'REVOKED'`).
  `short_code` es único y se genera solo (6 caracteres).
- `reference_prices` unique parcial: un solo precio vigente por prestador.
- `providers` status: `PENDING_ENDORSEMENT`, `SEALED`, `PAUSED`, `REVOKED`.

## 6. Backlog Fase 2 (en orden)

### 2.1 Perfil del prestador — `PROVIDER` ✅ Hecho

- `GET /api/v1/providers/me`
- `PATCH /api/v1/providers/me`

Campos editables: `businessName`, `shortDescription`, `categoryId`. No permitas
cambiar `user_id`, `host_id` ni `status` desde aquí.

Aceptación: un usuario con rol `PROVIDER` ve y edita solo su fila. Un turista recibe
`403`.

### 2.2 Búsqueda pública ✅ Hecho

- `GET /api/v1/providers?barrio=<uuid>&categoria=<uuid>`

Usa `v_provider_public` (solo muestra sellos `ACTIVE`). Devuelve nombre, barrio,
categoría, `short_code`, precio de referencia, promedio y número de reseñas. Pagina
con `limit` y `offset` (máx. 50).

### 2.3 Precio de referencia ✅ Hecho

- `PUT /api/v1/providers/me/reference-price` — el prestador propone.
- `PATCH /api/v1/hosts/me/providers/:providerId/reference-price` — el anfitrión define.

Al cambiar, cierra el precio anterior (`valid_to = now()`) e inserta uno nuevo en la
misma transacción para respetar `uq_reference_price_current`.

### 2.4 Sellos — `HOST` ✅ Hecho

- `POST /api/v1/providers/:id/seals` — otorgar (evento `GRANTED`).
- `PATCH /api/v1/seals/:id/status` — `PAUSED`, `REACTIVATED`, `REVOKED` con `reason`.

Valida que el anfitrión autenticado cubra el barrio del prestador
(`host_neighborhoods`). Inserta en `seal_events`; el trigger actualiza el resto.

Aceptación: pausar un sello lo saca de `v_provider_public` y deja traza en
`seal_events` + `provider_status_history`.

### 2.5 Reseñas — `TOURIST`

- `POST /api/v1/reviews` con `{ shortCode, rating, comment? }`.
- `GET /api/v1/providers/:id/reviews` (público, paginado).

Resuelve el sello por `short_code` y el turista por `user_id`. `channel: "WEB"`.
Deja que la unique y los triggers validen la regla de una por día y el umbral.

### 2.6 Panel del anfitrión — `HOST`

- `GET /api/v1/hosts/me/providers` con estado: invitado/en capacitación/activo/pausado.
- `GET /api/v1/hosts/me/alerts` — `rating_alerts` abiertas.
- `GET /api/v1/hosts/me/complaints` — quejas del barrio.

### 2.7 Formalización

- `GET /api/v1/formalization/steps` (público, ordenado por `position`).
- `GET /api/v1/providers/me/formalization`.
- `PATCH /api/v1/providers/me/formalization/:stepId` con `status` y `evidenceNote`.

### 2.8 Reservas (RF-11, opcional)

- `POST /api/v1/bookings` — turista.
- `PATCH /api/v1/bookings/:id/status` — prestador confirma/rechaza/completa.

### 2.9 Quejas y alertas

- `POST /api/v1/complaints` — turista o anfitrión.
- `PATCH /api/v1/hosts/me/complaints/:id` — resolver (`UPHELD`/`DISMISSED`).

### 2.10 Administración / auditoría — `ADMIN` / `AUDITOR`

- `GET /api/v1/admin/reports` con indicadores.
- `GET /api/v1/admin/audit` leyendo `audit_log` (solo lectura).
- Asignación de roles `ADMIN`/`AUDITOR` por SQL o endpoint admin.

## 7. Reparto sugerido para dos devs

Para minimizar conflictos:

- **Dev A (dueño de auth):** 2.1 perfil, 2.2 búsqueda, 2.3 precio y 2.4 sellos.
  **Ya están hechos.**
- **Dev B:** empieza por 2.5 reseñas, sigue con 2.6 panel del anfitrión, 2.7
  formalización y 2.8 reservas.
- **Compartido:** 2.9 y 2.10 al final, cuando los demás estén estables.

Dev B puede arrancar **reseñas** ya mismo: hay endpoints para crear un prestador
(`POST /auth/register` con rol `PROVIDER`) y para que el anfitrión le otorgue un sello
(`POST /providers/:id/seals`), así que no necesita sembrar sellos por SQL.

Para probar el umbral de calificaciones hay que sembrar `system_settings`:

```sql
INSERT INTO system_settings (key, value) VALUES
  ('rating_alert_threshold', '3.5'::jsonb),
  ('rating_alert_min_reviews', '3'::jsonb)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
```

## 8. Definition of done

- `npx tsc --noEmit`, `npm run lint` y `npm run build` en verde.
- Endpoint probado con `curl` (incluye 401/403 y caso feliz).
- `docs/API.md` actualizado con request, response y errores.
- Sin `providerId`/`touristId` confiados desde el body.
- Sin credenciales ni `.env.local` en el commit.
- Si agregas tablas, un archivo nuevo en `db/patches/` (no edites los ya aplicados).

## 9. Pendientes conocidos

- `POST /providers/me` no existe: el prestador se crea en `POST /auth/register` con
  un `hostId`. Falta invitación firmada (RF-01) para que nadie se asocie a un
  anfitrión sin su aval.
- `system_settings` está vacío: sin `rating_alert_threshold` ni
  `rating_alert_min_reviews`, el trigger de alertas no dispara. Sembrarlos antes de
  probar reseñas.
- No hay rate limiting ni recuperación de contraseña por correo.
- No hay suite de tests todavía; si agregas Vitest, empieza por los servicios de
  sellos y reseñas.
