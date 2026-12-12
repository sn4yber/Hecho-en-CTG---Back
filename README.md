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

## Pitch y demo

### Pitch en 30 segundos

**Yo Soy CTG** es la infraestructura de confianza y formalización del turismo local.
Hace visible al prestador informal, le da un sello verificable, pone el precio claro y lo
acompaña a formalizarse. El turista encuentra, conversa y reserva sin pagar por
adelantado; el anfitrión y los programas públicos gestionan la confianza con datos y
trazabilidad.

### El problema

- Más de la mitad de la economía de Cartagena es informal; en transporte y alimentos
  la informalidad supera el 70–80%.
- El turista no sabe a quién comprarle, cuánto debería pagar ni si hay respaldo.
- Las quejas se repiten: cobros abusivos, precios no visibles, doble menú, acoso
  comercial, publicidad engañosa, falta de seguros y la táctica de la “muestra gratis”.
- El prestador informal no tiene herramientas para mostrar confianza ni un camino claro
  para formalizarse.

### La solución

No es un directorio más. Es una capa de confianza con cuatro piezas:

1. **Sello y reputación:** el prestador aparece con sello activo, reseñas y escalón.
2. **Precio claro:** lista de precios, qué incluye, qué no incluye y monto final
   confirmado antes de completar.
3. **Comunicación y reserva:** conversación directa, reserva sin pago en línea y
   comprobante privado.
4. **Formalización acompañada:** puntos, capacitación, ruta CIIU → Cámara → RNT y bono
   con presupuesto.

### Por qué no es otro directorio

| Directorio típico | Yo Soy CTG |
|---|---|
| Muestra negocios | Verifica sello, formalización y riesgo |
| Cobra por aparecer | Cobra por operar confianza y formalización |
| No acompaña el precio | Exige precio visible y confirmación del monto final |
| No gestiona quejas | Clasifica quejas, evidencia y banderas internas |
| No mide formalización | Mide ruta, RNT, bono y resultados por barrio |

### Propuesta de valor

| Actor | Qué gana |
|---|---|
| Turista | Encuentra prestadores con sello, precio claro, conversación directa y sin prepago |
| Prestador | Visibilidad, confianza, precio justo, puntos y ruta de formalización |
| Anfitrión | Panel, sellos, quejas, alertas, ranking y reportes |
| Programa público | Trazabilidad, embudo de formalización y evidencia de impacto |
| Aliado/patrocinador | Canal con prestadores locales y beneficios medibles |

### Guion de demo

1. **Turista se registra y completa onboarding** con país, documento y datos de viaje.
2. **Busca un prestador** por barrio o categoría; ve sello, foto, precio, servicios y
   disponibilidad.
3. **Conversa con el prestador** dentro de la plataforma.
4. **Reserva** con monto cotizado; el prestador define el monto final y el turista lo
   confirma si cambió. Se genera comprobante privado.
5. **Después del servicio**, el turista califica o crea una queja con categoría,
   severidad y evidencia.
6. **El anfitrión ve la queja y las banderas internas**; el admin ve el riesgo global.
7. **El prestador ve sus puntos, su ruta de formalización y su bono**; el anfitrión ve
   el ranking del barrio.
8. **Ctgbot** muestra cómo el turista puede hacer lo mismo conversando.

### Métricas para el pitch

- Turistas registrados y onboarding completo.
- Búsquedas con contacto o reserva.
- Reservas completadas y ticket promedio.
- Porcentaje de reservas con monto final confirmado.
- Formalizaciones iniciadas y completadas.
- Quejas por categoría y tiempo de resolución.
- Prestadores con precio visible y documentos de cumplimiento.
- Distribución del gasto por barrio.

### Qué no prometemos

- No hay pago en línea en esta versión.
- El sello no reemplaza la verificación legal ni el RNT.
- Una queja no suspende automáticamente a nadie.
- El bono no está garantizado: depende de requisitos y presupuesto.
- No publicamos una lista negra de prestadores.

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

## Qué resuelve cada funcionalidad

### 1. Identidad, roles y confianza

**Problema:** el turista no sabe quién es quién y el prestador informal no tiene una
señal de confianza.

**Qué hace:**
- Registro y login con roles `TOURIST`, `HOST`, `PROVIDER`, `ADMIN`, `AUDITOR`.
- Onboarding del turista con país, documento, viaje y consentimiento de trazabilidad.
- Onboarding asistido del prestador: el anfitrión lo crea, le da sello y luego el
  prestador reclama su cuenta.
- Sello activo con QR/código corto.

**Cómo funciona:**
- `POST /auth/register`, `POST /auth/login` y `GET /auth/me`.
- `PATCH /tourists/me` para completar el onboarding.
- `POST /hosts/me/providers` + `POST /auth/claim` + `POST /providers/:id/seals`.
- El sello se resuelve con `GET /seals/code/:shortCode`.

**Demo:** registrar un turista, completar su país/documento y mostrar un prestador con
sello activo y QR.

### 2. Descubrimiento y perfil público

**Problema:** el turista no encuentra opciones confiables ni sabe qué ofrece cada
prestador.

**Qué hace:**
- Búsqueda por barrio, categoría, texto, formalización y orden.
- Perfil público con foto, descripción, servicios, precios, disponibilidad y reseñas.
- Fotos de perfil, servicios y lista de precios.

**Cómo funciona:**
- `GET /providers?barrio=&categoria=&q=&sort=&formalization=`.
- `GET /providers/:id` devuelve perfil, servicios, disponibilidad y reseñas.
- `POST /media` con `PROVIDER_PHOTO`, `SERVICE_PHOTO` o `PROVIDER_PRICE_LIST`.

**Demo:** buscar “fritos en Crespo” y abrir el perfil público con foto, precio y
disponibilidad.

### 3. Conversación turista-prestador

**Problema:** el turista no tiene un canal directo y confiable antes de reservar.

**Qué hace:**
- Abre una conversación por pareja turista/prestador.
- Permite enviar mensajes con autorización de participantes.
- El primer mensaje del prestador suma puntos.

**Cómo funciona:**
- `POST /conversations`, `GET /conversations/me`.
- `GET/POST /conversations/:id/messages`.
- Solo el turista y el prestador de esa conversación pueden leer o escribir.

**Demo:** abrir conversación, enviar un mensaje y mostrar la bandeja del prestador.

### 4. Reservas y precio transparente

**Problema:** la queja número uno es el cobro abusivo y el precio que cambia al final.

**Qué hace:**
- Reserva con monto cotizado.
- El prestador puede definir un monto final.
- Si el monto final cambia, el turista debe confirmarlo antes de completar.
- Comprobante privado de la reserva.
- Sin pago en línea: se paga directo en el destino.

**Cómo funciona:**
- `POST /bookings` con `amountCop` cotizado.
- `PATCH /bookings/:id/final-amount` y `POST /bookings/:id/confirm-amount`.
- La comisión se calcula sobre el monto final.
- `POST /media` con `BOOKING_RECEIPT` para el comprobante.

**Demo:** reservar por $16.000, cambiar el monto final a $20.000, intentar completar
sin confirmar (falla) y luego confirmar como turista.

### 5. Reputación, quejas y riesgo

**Problema:** las quejas se pierden en texto libre y no se pueden priorizar.

**Qué hace:**
- Reseñas verificables con sello activo.
- Quejas con categoría, severidad y evidencia.
- Banderas internas por precio, acoso, seguridad, publicidad engañosa y reincidencia.
- Filtros para anfitrión y administración.

**Cómo funciona:**
- `POST /reviews` y `GET /providers/:id/reviews`.
- `POST /complaints` con `category`, `severity` y descripción.
- Evidencia con `POST /media` usando `COMPLAINT_EVIDENCE`.
- `GET /hosts/me/complaints` y `GET /admin/complaints` con filtros.
- `GET /hosts/me/providers/:providerId/risk-flags` y `GET /admin/risk-flags`.

**Demo:** crear una queja de precio con evidencia, verla en el panel del anfitrión y
mostrar cómo sube el riesgo del prestador. Luego resolverla y ver cómo baja.

### 6. Puntos, capacitación y formalización

**Problema:** el prestador no tiene un camino claro ni incentivos para formalizarse.

**Qué hace:**
- Puntos por eventos verificables.
- Capacitación progresiva que no bloquea el uso.
- Ruta de formalización con RNT.
- Bono único con presupuesto, aprobación y auditoría.
- Posicionamiento por escalones.

**Cómo funciona:**
- `GET /providers/me/points` y `/points/transactions`.
- `GET/PATCH /providers/me/training`.
- `GET /providers/me/formalization/journey` y `POST .../rnt`.
- `GET/POST/DELETE /providers/me/formalization/grant`.
- `GET /providers/me/positioning`.

**Demo:** mostrar puntos ganados por una reserva, avanzar un módulo, enseñar la ruta y
la elegibilidad del bono.

### 7. Comisiones, earnings y casos de éxito

**Problema:** la plataforma necesita sostenerse sin castigar al prestador ni cobrarle
al turista.

**Qué hace:**
- Comisión baja solo cuando el servicio se completa.
- 5% base y 3% para formalizados.
- El turista nunca ve la comisión.
- Casos de éxito con consentimiento y RNT activo.

**Cómo funciona:**
- `GET /providers/me/earnings` y `/earnings/commissions`.
- `GET/PATCH /admin/commission-settings`.
- `GET/PUT /providers/me/success-case` y `GET /success-cases`.

**Demo:** mostrar una venta informal al 5%, luego una formalizada al 3%, y el caso de
éxito publicado.

### 8. Ctgbot y frontend

**Problema:** el turista no quiere aprender un formulario largo ni navegar menús.

**Qué hace:**
- Ctgbot busca, conversa, reserva y explica reglas en lenguaje natural.
- El backend valida la respuesta del modelo y ejecuta acciones.
- CORS abierto para localhost y previews de Vercel.

**Cómo funciona:**
- `GET /chat/prompt` y `POST /chat/validate`.
- Contrato JSON con `reply`, `intent`, `actions`, `needsConfirmation` y `handoff`.
- El modelo no ejecuta SQL ni endpoints: propone acciones y el backend las valida.

**Demo:** mostrar el prompt de Ctgbot y una conversación de ejemplo: buscar, conversar,
reservar y confirmar monto.

---

## Cambios v1.3 — Sprint 1

> Sin seeds todavía. Esta sección documenta el contrato nuevo para el frontend.

### Modelo económico

El prestador **no paga comisión**. El turista paga una tarifa de reserva a la
plataforma y el resto lo paga en sitio al prestador.

```text
providerPriceCop = precio total del prestador
platformFeeCop   = min(round(providerPriceCop × feeRate), maxFeeCapCop)
remainingAmountCop = providerPriceCop
```

Por defecto: `feeRate = 0.10`, `maxFeeCapCop = 15000`.

### `POST /api/v1/bookings`

```json
{
  "providerId": "...",
  "requestedFor": "2026-12-20",
  "peopleCount": 2,
  "providerPriceCop": 16000
}
```

Respuesta:

```json
{
  "id": "...",
  "providerPriceCop": 16000,
  "platformFeeCop": 1600,
  "remainingAmountCop": 16000,
  "feeStatus": "PENDING",
  "oneTimeCode": "A1B2C3D4",
  "feeBreakdown": {
    "gatewayShareCop": 160,
    "formalizationShareCop": 640,
    "communityShareCop": 240,
    "platformOpShareCop": 560
  }
}
```

### `POST /api/v1/bookings/:id/pay-fee`

Simula el pago de la tarifa. Pasa `feeStatus` a `FEE_PAID`. El prestador no puede
confirmar la reserva hasta que la tarifa esté pagada.

### `POST /api/v1/providers/me/one-time-codes`

Genera un código walk-in para cobrar en sitio. Devuelve `code`, `providerId`, `kind`
y `status`.

### `POST /api/v1/reviews`

Acepta turista autenticado o anónimo con código.

```json
{
  "shortCode": "ABC123",
  "oneTimeCode": "A1B2C3D4",
  "guestSessionId": "device-001",
  "rating": 5,
  "chargedAsPublished": true,
  "comment": "Todo al precio publicado"
}
```

- `chargedAsPublished` es obligatorio.
- Si es `false`, se crea automáticamente un reporte `PRICE_ABUSE` y se devuelve
  `priceReportCreated: true`.
- El código se consume y no se puede reutilizar.
- Sin cuenta se requiere `oneTimeCode` y `guestSessionId`.

### `POST /api/v1/complaints`

```json
{
  "shortCode": "ABC123",
  "oneTimeCode": "A1B2C3D4",
  "category": "PRICE_ABUSE",
  "description": "Me cobraron más de lo publicado"
}
```

- Con código válido: `verifiedPurchase: true`, `weight: HIGH`.
- Sin código: `verifiedPurchase: false`, `weight: LOW`.
- Un reporte de bajo peso **no puede pausar** un sello.

### `POST /api/v1/providers/me/complaints/:id/reply`

El prestador responde el reporte:

```json
{ "reply": "El precio publicado incluía el adicional." }
```

### Pausa y apelación

- `PATCH /api/v1/admin/complaints/:id` confirma o desestima.
- Dos reportes `UPHELD`, verificados y de códigos distintos pausan el sello.
- El sello pausado deja de aparecer en la búsqueda pública.
- `POST /api/v1/providers/me/seals/:id/appeal` registra apelación.
- `PATCH /api/v1/admin/seals/:id/appeal-resolution` la resuelve.

### Precio público

`GET /api/v1/providers/:id` y `GET /api/v1/providers` incluyen:

- `presentedBy`: nombre del enlace local.
- `tipVoluntary`: propina voluntaria.
- `providerType`: `STANDARD`, `VOZ_DEL_BARRIO`, `GUIDE`.
- `level`: `RECONOCIDO`, `CAPACITADO`, `CONFIABLE`, `FORMALIZADO`.
- `zonePriceRange`: mínimo, máximo, mediana y conteo de la zona/categoría.
- `priceUnderReview`: si el precio supera 1.4× la mediana, el prestador no se muestra
  hasta aprobación de admin.

### Configuración de tarifa

- `GET /api/v1/platform-fee-config` — público: `feeRate` y `maxFeeCapCop`.
- `GET/PATCH /api/v1/admin/platform-fee-config` — admin/auditor.

### Administración de precio

- `PATCH /api/v1/admin/providers/:id/price-review` con `{ "approved": true }`.

---

## Cierre de brechas v1.3

### Nivel del prestador

- `GET /api/v1/providers/me/level` — nivel y requisitos.
- `POST /api/v1/providers/me/confirm-active` — botón “Sigo activo”.
- Niveles: `RECONOCIDO → CAPACITADO → CONFIABLE → FORMALIZADO`.
- `CAPACITADO` al completar la capacitación y tener sello activo.
- `CONFIABLE` a los 90 días, sin faltas confirmadas y con actividad confirmada.
- `FORMALIZADO` cuando el RNT queda activo.
- `VOZ_DEL_BARRIO` solo requiere los módulos 1 y 3.

### Formalización

- `POST /api/v1/providers/me/formalization/start`.
- `GET /api/v1/providers/me/formalization/deadline`.
- Estados: `NORMAL`, `INVITED_TO_FORMALIZE`, `GRACE_PERIOD`, `FROZEN`,
  `PAUSED_FOR_FORMALIZATION`, `FORMALIZING`, `FORMALIZED`, `NOT_APPLICABLE`.
- `VOZ_DEL_BARRIO` y `GUIDE` no usan la ruta estándar de plazos.

### Fondo de formalización

- `GET /api/v1/providers/me/formalization-fund`.
- Cada servicio completado sin reportes confirmados abona la participación de
  formalización del fee al saldo del prestador.
- Libro inmutable `formalization_fund_ledger`.

### Apelación de sello

- `POST /api/v1/providers/me/seals/:id/appeal`.
- `PATCH /api/v1/admin/seals/:id/appeal-resolution`.
- Si se aprueba, el sello vuelve a `ACTIVE`.

### Contexto del anfitrión

- `POST /api/v1/hosts/me/complaints/:id/context`.
- El anfitrión aporta contexto sin aprobar ni pausar el sello.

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
| `POST` | `/api/v1/bookings/:id/pay-fee` | `TOURIST` propietario |
| `POST` | `/api/v1/bookings/:id/confirm-amount` | `TOURIST` propietario |
| `POST` | `/api/v1/reviews` | `TOURIST` |
| `POST` | `/api/v1/complaints` | `TOURIST`/`HOST` |

### Catálogos y búsqueda

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/catalogs/barrios` | público |
| `GET` | `/api/v1/catalogs/categorias` | público |
| `GET` | `/api/v1/catalogs/barrios/:id/anfitriones` | público |
| `GET` | `/api/v1/providers` | público |
| `GET` | `/api/v1/providers/:id` | público |
| `GET` | `/api/v1/providers/:id/availability` | público |
| `GET` | `/api/v1/providers/:id/reviews` | público |
| `GET` | `/api/v1/providers/:id/services` | público |
| `GET` | `/api/v1/formalization/steps` | público |
| `GET` | `/api/v1/seals/code/:shortCode` | público |
| `GET` | `/api/v1/media/:id` | público |
| `GET` | `/api/v1/success-cases` | público |
| `GET` | `/api/v1/training/modules` | público |

### Prestador

| Método | Ruta | Rol |
|---|---|---|
| `GET/PATCH` | `/api/v1/providers/me` | `PROVIDER` |
| `PUT` | `/api/v1/providers/me/reference-price` | `PROVIDER` |
| `GET/POST` | `/api/v1/providers/me/services` | `PROVIDER` |
| `PATCH/DELETE` | `/api/v1/providers/me/services/:id` | `PROVIDER` |
| `GET/POST` | `/api/v1/providers/me/availability` | `PROVIDER` |
| `PATCH/DELETE` | `/api/v1/providers/me/availability/:id` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/blackout-dates` | `PROVIDER` |
| `DELETE` | `/api/v1/providers/me/blackout-dates/:id` | `PROVIDER` |
| `POST` | `/api/v1/media` | `TOURIST`/`PROVIDER`/`HOST` |
| `DELETE` | `/api/v1/media/:id` | propietario/admin |
| `GET` | `/api/v1/providers/me/bookings` | `PROVIDER` |
| `PATCH` | `/api/v1/bookings/:id/final-amount` | `PROVIDER` propietario |
| `POST` | `/api/v1/providers/me/one-time-codes` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/complaints/:id/reply` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/level` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/confirm-active` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/formalization/deadline` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/formalization/start` | `PROVIDER` |
| `GET` | `/api/v1/providers/me/formalization-fund` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/seals/:id/appeal` | `PROVIDER` |
| `POST` | `/api/v1/hosts/me/complaints/:id/context` | `HOST` |
| `PATCH` | `/api/v1/admin/seals/:id/appeal-resolution` | `ADMIN` |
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
| `GET` | `/api/v1/hosts/me/providers` | `HOST` |
| `POST` | `/api/v1/hosts/me/providers` | `HOST` |
| `PATCH` | `/api/v1/hosts/me/providers/:providerId/reference-price` | `HOST` |
| `GET` | `/api/v1/hosts/me/providers/:providerId/journey` | `HOST` |
| `POST` | `/api/v1/providers/:id/seals` | `HOST` |
| `PATCH` | `/api/v1/seals/:id/status` | `HOST` |
| `GET` | `/api/v1/hosts/me/complaints` | `HOST` |
| `GET` | `/api/v1/hosts/me/complaints/:id` | `HOST` |
| `PATCH` | `/api/v1/hosts/me/complaints/:id` | `HOST` |
| `GET` | `/api/v1/hosts/me/providers/:providerId/risk-flags` | `HOST` |
| `GET` | `/api/v1/hosts/me/alerts` | `HOST` |
| `GET` | `/api/v1/hosts/me/leaderboard` | `HOST` |

### Administración

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/admin/reports` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/platform-fee-config` | público |
| `GET/PATCH` | `/api/v1/admin/platform-fee-config` | `ADMIN`/`AUDITOR` / `ADMIN` |
| `PATCH` | `/api/v1/admin/providers/:id/price-review` | `ADMIN` |
| `GET` | `/api/v1/admin/audit` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/complaints` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/complaints/:id` | `ADMIN`/`AUDITOR` |
| `PATCH` | `/api/v1/admin/complaints/:id` | `ADMIN` |
| `GET` | `/api/v1/admin/providers/:providerId/risk-flags` | `ADMIN`/`AUDITOR` |
| `GET` | `/api/v1/admin/risk-flags` | `ADMIN`/`AUDITOR` |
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

## Integración frontend (contrato técnico)

### Base y autenticación

- Base: `NEXT_PUBLIC_API_URL` + `/api/v1`.
- Header privado: `Authorization: Bearer <accessToken>`.
- `accessToken` dura 15 minutos; `refreshToken` dura 30 días y rota.
- Renueva con `POST /auth/refresh`; si falla, vuelve al login.
- `GET /auth/me` devuelve roles y datos del usuario.
- No guardes tokens de `ADMIN` en el cliente público.

### Formato de respuesta

- La mayoría de listas devuelven `{ "items": [...], "total": n }`.
- Los catálogos devuelven un arreglo directo.
- Los errores devuelven `{ "error": "mensaje" }`.
- Maneja `401` (refresh/login), `403` (permiso), `404` (no disponible),
  `409` (conflicto de estado), `400` (validación) y `500`.

### Convenciones

- IDs: UUID.
- Fechas: `YYYY-MM-DD`.
- Dinero: número en COP, sin separadores.
- Paginación: `limit` y `offset`.
- Multipart: `POST /media` con `FormData`.
- Evidencia y comprobantes son privados: envía el Bearer también al abrir
  `/api/v1/media/:id`.

### Medios

| `entityType` | `entityId` | Visibilidad |
|---|---|---|
| `PROVIDER_PHOTO` | no | pública |
| `TOURIST_PHOTO` | no | pública |
| `SERVICE_PHOTO` | servicio | pública |
| `PROVIDER_PRICE_LIST` | no | pública |
| `COMPLAINT_EVIDENCE` | queja | privada |
| `BOOKING_RECEIPT` | reserva | privada |

Formatos: JPG, PNG, WEBP, AVIF. Máximo 5 MB.

### Estados que el front debe respetar

**Reserva:**

```text
REQUESTED → CONFIRMED → COMPLETED
     ↘ REJECTED
REQUESTED/CONFIRMED → CANCELLED
```

- El turista confirma realización con `/confirm`.
- El prestador define monto final con `/final-amount`.
- Si el monto final cambia, el turista confirma con `/confirm-amount`.
- El prestador no puede completar sin esas confirmaciones.

**Bono:**

```text
SUBMITTED → UNDER_REVIEW → APPROVED → PAID → CLOSED
                    ↘ REJECTED
        ↖ CANCELLED
```

**Queja:** `OPEN → UPHELD | DISMISSED`.

### Reglas de UI que evitan errores

- No muestres “reservado” hasta que el backend responda `201`.
- No muestres “completado” hasta que el backend confirme `COMPLETED`.
- Si el backend devuelve `409`, recarga el estado antes de reintentar.
- Para escribir una reseña, usa el `shortCode` del sello.
- Para una queja, exige `category`; la evidencia se sube después de crearla.
- Para el bono, muestra requisitos y estado; no prometas aprobación.
- Las banderas de riesgo son solo para anfitrión/admin, nunca en la vista pública.
- El turista nunca ve comisiones ni datos internos del prestador.

### Orden recomendado de carga

1. `GET /catalogs/barrios` y `/catalogs/categorias`.
2. `GET /auth/me` y, si es turista, `GET /tourists/me`.
3. `GET /providers` para el catálogo.
4. `GET /providers/:id` para el detalle.
5. `GET /providers/:id/availability` antes de reservar.
6. `POST /bookings` y luego el flujo de monto final.
7. `GET /bookings/me` o `/providers/me/bookings` para el estado.

### CORS

El backend permite por defecto `localhost:3000`, `localhost:3001` y
`https://*.vercel.app`. Si el front vive en otro dominio, se agrega en
`CORS_ORIGINS`.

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
- Foto de perfil: `POST /api/v1/media` con `entityType=TOURIST_PHOTO`. La respuesta del perfil incluye `photoUrl`.

---

## Prestadores

### Perfil

- `GET /api/v1/providers/me`
- `PATCH /api/v1/providers/me` con `businessName`, `shortDescription`, `categoryId`, `experienceYears`.
- `PUT /api/v1/providers/me/reference-price` con `{ amountCop, unit? }`.
- Foto: `POST /api/v1/media` con `entityType=PROVIDER_PHOTO`.
- Lista de precios: `POST /api/v1/media` con `entityType=PROVIDER_PRICE_LIST`. El perfil devuelve `priceListUrl`.

### Servicios

- `GET/POST /api/v1/providers/me/services`
- `PATCH/DELETE /api/v1/providers/me/services/:id`
- `GET /api/v1/providers/:id/services` — público, solo activos y con sello.
- Foto de servicio: `POST /api/v1/media` con `entityType=SERVICE_PHOTO` y `entityId`.

```json
{
  "name": "Fritos de queso",
  "description": "Porción de 6 unidades",
  "priceCop": 8000,
  "unit": "por persona",
  "priceIncludes": "6 fritos y salsa",
  "priceExcludes": "Bebidas y propina",
  "durationMinutes": 20,
  "priceNotes": "Precio por persona",
  "active": true
}
```

La idea es que el turista vea **qué paga, qué incluye y qué no** antes de reservar.

### Disponibilidad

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
- Si el prestador configura horarios, una reserva solo se acepta si la fecha cae en un día con horario activo y no está en fechas bloqueadas.
- Si no configura horarios, se mantiene el comportamiento anterior y se acepta cualquier fecha futura.

### Detalle público

`GET /api/v1/providers/:id` devuelve perfil, foto, servicios, disponibilidad, reseñas y resumen de posicionamiento. Solo para prestadores con sello activo.

### Medios

- `POST /api/v1/media` — multipart con `file`, `entityType` (`PROVIDER_PHOTO`, `TOURIST_PHOTO`, `SERVICE_PHOTO`, `PROVIDER_PRICE_LIST`, `COMPLAINT_EVIDENCE`, `BOOKING_RECEIPT`) y `entityId` para servicios, quejas o reservas.
- `GET /api/v1/media/:id` — público para fotos y listas de precios; para evidencia de queja o comprobante de reserva requiere token de participante autorizado o administración/auditoría.
- `DELETE /api/v1/media/:id` — propietario o admin.

Formatos: JPG, PNG, WEBP o AVIF. Máximo 5 MB.

> Las imágenes se guardan en `uploads/` y se sirven por `/api/v1/media/:id`. En Render el disco es efímero: para producción usa un disco persistente o almacenamiento externo. `MEDIA_ROOT` permite cambiar la carpeta.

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
      "photoUrl": "/api/v1/media/5f0c...",
      "experienceYears": 7,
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
- `amountCop` es opcional; si falta, se calcula con precio de referencia × personas. Es el **monto cotizado**.
- La reserva devuelve `amountCop` (cotizado), `finalAmountCop`, `amountConfirmedAt` y `receiptUrl`.

### Monto final

El prestador puede definir el monto final antes de completar:

```http
PATCH /api/v1/bookings/:id/final-amount
```

```json
{ "finalAmountCop": 20000 }
```

- Si el monto final es igual al cotizado, no requiere confirmación extra.
- Si es distinto, el turista debe confirmarlo:

```http
POST /api/v1/bookings/:id/confirm-amount
```

- El prestador no puede completar una reserva con monto distinto sin esa confirmación.
- La comisión se calcula sobre el monto final.
- El comprobante se sube con `POST /api/v1/media` usando `entityType=BOOKING_RECEIPT` y `entityId=<bookingId>`; es privado para turista, prestador y administración.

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

`POST /api/v1/complaints` — `TOURIST` o `HOST`.

```json
{
  "shortCode": "ABC123",
  "category": "PRICE_ABUSE",
  "severity": "HIGH",
  "description": "Descripción concreta de lo que pasó"
}
```

Categorías:

`PRICE_ABUSE`, `HARASSMENT`, `MISLEADING_ADVERTISING`, `SAFETY_INSURANCE`,
`FREE_SAMPLE_TRAP`, `PAYMENT_DEVICE_TAMPERING`, `DOCUMENT_RETENTION`,
`NO_VISIBLE_PRICE`, `UNFULFILLED_PACKAGE`, `OTHER`.

Severidad: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`. Si no se envía, se asigna una
severidad inicial según la categoría.

- `description` mínimo 10 caracteres.
- Evidencia: `POST /api/v1/media` con `entityType=COMPLAINT_EVIDENCE` y
  `entityId=<complaintId>`. La evidencia es privada: solo la ven el turista que la
  subió, el anfitrión del prestador, el prestador y administración/auditoría.
- El anfitrión filtra por `status`, `category`, `severity` y `providerId`.
- El admin filtra igual en `/admin/complaints`.
- El detalle de la queja incluye `evidence`.
- Las banderas de riesgo son internas: `/hosts/me/providers/:providerId/risk-flags`
  y `/admin/risk-flags`.
- No se promete sanción ni reembolso. Una queja no suspende automáticamente.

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
