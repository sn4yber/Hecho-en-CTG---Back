# Sello Local — Lógica funcional, reglas y parámetros

Este documento cierra el **qué debe pasar** en cada funcionalidad, independientemente
de cómo esté implementado. Marca tres cosas:

- **Implementado:** ya está en el backend actual.
- **Propuesto:** valor o regla recomendada, pendiente de tu aprobación.
- **Abierto:** decisión de negocio que hay que tomar.

---

## 0. North Star

**Qué somos:** la plataforma que ayuda a prestadores turísticos informales a ser
visibles y confiables desde el día 1, y los acompaña a formalizarse. No somos un
directorio de formales ni una herramienta de control, impuestos o multas.

**El fin es la formalización.** El sello, el precio de referencia, los puntos, los
canjes, la capacitación, la visibilidad y el bono son medios para que un prestador
informal se formalice, venda más a precios justos y el turista confíe.

- La formalización es **voluntaria**: nunca se bloquea el sello, la búsqueda ni las
  reservas.
- El éxito se mide por **prestadores formalizados** con ventas y calificaciones
  sostenidas, no por puntos emitidos ni sellos otorgados.
- El turista debe ver dos señales: **Sello Local** (confianza del barrio) y
  **Formalizado** (RNT/Cámara verificados).
- El bono de formalización es el **beneficio principal**; el catálogo de canjes es
  complementario.
- La ruta de 7 etapas y el acompañamiento están en `docs/FORMALIZATION-JOURNEY.md`.
- La escalera de posicionamiento (score, escalones, ranking) está implementada en
  `v_provider_positioning`; **la formalización no salta escalones**.

---

## 1. Actores y permisos

| Acción | TOURIST | PROVIDER | HOST | ADMIN | AUDITOR |
|---|---|---|---|---|---|
| Registrarse / login / sesiones | Sí | Sí | Sí | Sí | Sí |
| Reclamar cuenta asistida | — | Sí (con código) | — | — | — |
| Buscar prestadores y ver QR | Sí | Sí | Sí | Sí | Sí |
| Editar perfil del prestador | — | Solo el propio | — | Propuesto: sí | No |
| Proponer precio de referencia | — | Solo el propio | — | Propuesto: sí | No |
| Definir precio de referencia | — | — | Solo sus prestadores | Propuesto: sí | No |
| Otorgar / pausar / reactivar / revocar sello | — | — | Solo sus prestadores | Propuesto: sí | No |
| Calificar | Sí | No | Solo si también es TOURIST | Propuesto: no | No |
| Crear queja | Sí | — | Sí, sobre sus prestadores | Propuesto: sí | No |
| Resolver queja | — | — | Solo sus prestadores | Propuesto: sí | No |
| Panel del anfitrión | — | — | Sí | Sí | Solo lectura |
| Formalización: ver pasos | Sí | Sí | Sí | Sí | Sí |
| Formalización: actualizar progreso | — | Solo el propio | — | Propuesto: sí | No |
| Crear reserva | Sí | — | — | Propuesto: no | No |
| Confirmar / rechazar / completar reserva | — | Solo las propias | — | Propuesto: no | No |
| Cancelar reserva | Sí, las propias | Sí, las propias | — | Propuesto: sí | No |
| Reportes y auditoría | — | — | — | Sí | Sí (solo lectura) |
| Asignar roles | — | — | — | Sí (pendiente) | No |

**Regla transversal:** un usuario puede tener varios roles (`user_roles`), pero una
acción se autoriza por el rol que corresponda **y** por la propiedad del recurso. El
`providerId`/`hostId`/`touristId` nunca se confía desde el cliente.

---

## 2. Convenciones globales

| Parámetro | Valor actual | Dónde vive | Nota |
|---|---|---|---|
| Zona horaria de negocio | `America/Bogota` | Código + default de `reviews.review_date` | Fechas de “hoy”, una reseña por día |
| Moneda | COP | `reference_prices.amount_cop` | Sin pagos en línea |
| IDs públicos | UUID | PostgreSQL | No secuenciales |
| Paginación | 1–50, default 20 | Zod | Auditoría: 1–100, default 50 |
| Formato de fecha de reserva | `YYYY-MM-DD` | Zod | Día calendario, no timestamp |
| Access token | 15 min | Código | Debe existir sesión activa |
| Refresh token | 30 días, rotativo | Código + `auth_sessions` | Reuso fuera de 10 s revoca todas las sesiones |
| Código de reclamo | 7 días, un solo uso | `provider_invitations` | Se guarda hasheado |
| Hash de contraseña | bcrypt costo 12 | Código | 12–72 bytes |
| Código corto del sello | 6 caracteres alfanuméricos | Default de `seals.short_code` | Se usa en QR/cartel |
| Consentimiento | `policyVersion` obligatorio | `data_consents` | Asistido se marca con `assisted-by-host:<hostId>` |

---

## 3. Máquinas de estado

### 3.1 Prestador (`providers.status`)

| Estado | Significado | Se llega por |
|---|---|---|
| `PENDING_ENDORSEMENT` | Registrado, sin sello vivo | Alta asistida/autónoma |
| `SEALED` | Tiene sello `ACTIVE` | Otorgar o reactivar sello |
| `PAUSED` | Tiene sello `PAUSED` | Pausar sello |
| `REVOKED` | Su último sello fue revocado | Revocar sello |

Es un estado **derivado** del sello: lo actualiza el trigger `apply_seal_event()`.
No se edita desde el perfil. Cada cambio queda en `provider_status_history`.

### 3.2 Sello (`seals.status`)

| Desde | Hacia | Evento | Regla |
|---|---|---|---|
| — | `ACTIVE` | `GRANTED` | Solo el anfitrión del prestador |
| `ACTIVE` | `PAUSED` | `PAUSED` | Motivo obligatorio; opcionalmente resuelve una queja |
| `PAUSED` | `ACTIVE` | `REACTIVATED` | Solo el mismo anfitrión |
| `ACTIVE` / `PAUSED` | `REVOKED` | `REVOKED` | Motivo obligatorio; terminal |
| `REVOKED` | — | — | No se reactiva; se puede otorgar un sello nuevo |

Un prestador solo puede tener **un sello vivo** (`status <> REVOKED`). El historial
vive en `seal_events` (inmutable).

### 3.3 Queja (`complaints.status`)

| Desde | Hacia | Quién | Efecto |
|---|---|---|---|
| — | `OPEN` | Turista o anfitrión del prestador | Queda pendiente |
| `OPEN` | `UPHELD` | Anfitrión (o pausar/revocar con `complaintId`) | Se acepta; puede pausar/revocar el sello |
| `OPEN` | `DISMISSED` | Anfitrión | Se descarta con nota |
| `UPHELD` / `DISMISSED` | — | — | Terminal |

`resolved_at` se llena al resolver; `resolved_by_host_id` deja el responsable.

### 3.4 Reserva (`bookings.status`)

| Desde | Hacia | Quién |
|---|---|---|
| — | `REQUESTED` | Turista |
| `REQUESTED` | `CONFIRMED` / `REJECTED` | Prestador |
| `REQUESTED` / `CONFIRMED` | `CANCELLED` | Turista o prestador |
| `CONFIRMED` | `COMPLETED` | Prestador |
| `REJECTED` / `CANCELLED` / `COMPLETED` | — | Terminal |

### 3.5 Formalización (`provider_formalization_progress.status`)

`NOT_STARTED → IN_PROGRESS → DONE`. Para marcar `DONE` se exige que el paso anterior
esté `DONE`. **Abierto:** ¿se permite devolver un `DONE` a `NOT_STARTED`? Hoy sí; la
recomendación es que solo un `ADMIN` pueda revertirlo con justificación.

### 3.6 Alerta de calificación (`rating_alerts.status`)

`OPEN → REVIEWED`. **Abierto:** falta endpoint para marcarla revisada.

---

## 4. Funcionalidades

### 4.1 Identidad y acceso

**Reglas implementadas**
- Registro público solo para `TOURIST`, `HOST`, `PROVIDER`; `ADMIN`/`AUDITOR` por
  semilla/administración.
- Email se normaliza a minúsculas; email o teléfono único.
- Contraseña de 12 a 72 bytes.
- Cada login/registro crea sesión; el access token está atado a la sesión.
- Logout, cambio de contraseña y revocación de sesión invalidan el acceso de inmediato.
- Cambio de contraseña cierra las demás sesiones y conserva la actual.
- Reuso de refresh fuera de 10 s revoca todas las sesiones.
- Cada registro guarda consentimiento con `policyVersion`.

**Parámetros/decisiones**
- **Abierto:** ¿verificación de email? Hoy no existe.
- **Abierto:** ¿recuperación de contraseña? Hoy no existe (requiere correo).
- **Abierto:** límite de intentos de login / bloqueo temporal. Hoy no existe.
- **Abierto:** asignación de roles por admin. Hoy solo por SQL/semilla.
- **Propuesto:** rate limit por IP + email en login y claim.

### 4.2 Onboarding del prestador

**Reglas implementadas**
- El anfitrión crea al prestador (asistido) con nombre, teléfono, barrio que cubre,
  negocio, consentimiento y precio opcional.
- No se exige email ni contraseña; la cuenta queda sin credenciales.
- Se genera un código de reclamo de un solo uso, 7 días, guardado hasheado.
- El prestador puede reclamar la cuenta después con email y contraseña.
- El prestador **no necesita reclamar** para tener sello, aparecer o recibir reseñas.
- El alta deja estado `PENDING_ENDORSEMENT`.
- El teléfono es obligatorio y único.
- El anfitrión debe cubrir el barrio (`host_neighborhoods`).

**Decisiones abiertas**
- **P0:** ¿se mantiene el registro autónomo de `PROVIDER` con `hostId`? Hoy existe.
  Recomendación: dejarlo solo con invitación o retirarlo; el canal principal es el
  anfitrión.
- **P0:** ¿qué pasa si el prestador ya existe (mismo teléfono)? Hoy `409`. Recomendación:
  ofrecer “vincular a prestador existente” con aprobación del anfitrión.
- **P1:** ¿quién regenera un código vencido? Recomendación: el anfitrión, desde el panel.
- **P1:** ¿el consentimiento lo puede dar el anfitrión por el prestador? Hoy se registra
  como asistido. Revisión jurídica necesaria (Ley 1581).
- **P1:** ¿se permite cambiar de anfitrión/barrio? Hoy no hay flujo. Recomendación:
  solo `ADMIN` con auditoría.

### 4.3 Perfil del prestador

**Reglas implementadas**
- El prestador edita `businessName`, `shortDescription`, `categoryId`.
- No puede cambiar `neighborhood_id`, `host_id` ni `status`.
- `status` lo deriva el sello.

**Decisiones abiertas**
- **P1:** ¿quién puede editar el perfil? Hoy solo el prestador. Recomendación: también
  su anfitrión (con auditoría) y `ADMIN`.
- **P2:** ¿foto/logo del prestador? No existe almacenamiento de archivos.

### 4.4 Búsqueda pública y QR

**Reglas implementadas**
- Solo aparecen prestadores con sello `ACTIVE`.
- Filtros: barrio, categoría, texto por nombre; paginación.
- El QR/código corto resuelve al prestador con sello activo y muestra nombre, barrio,
  categoría, precio de referencia, promedio y número de reseñas.
- Si el sello está pausado/revocado, el código responde `404`.
- No se exponen email, teléfono ni id del turista.

**Decisiones abiertas**
- **P0:** ¿se exige precio de referencia para aparecer? Hoy no. Recomendación: sí, para
  que el turista siempre vea un precio de referencia.
- **P1:** ¿orden por nombre o por reputación? Hoy nombre. Recomendación: rating y luego
  nombre; o un criterio de relevancia.
- **P1:** ¿se muestran prestadores con sello pausado como “no disponible”? Hoy no
  aparecen. Recomendación: mantenerlos fuera de la búsqueda.

### 4.5 Precio de referencia

**Reglas implementadas**
- Un solo precio vigente por prestador; el anterior se cierra con `valid_to`.
- El prestador propone (`defined_by_host_id = null`).
- El anfitrión define (`defined_by_host_id` = host).
- Monto > 0 y máximo 9.999.999.999,99 COP; unidad libre (default “por persona”).
- Historial completo en `reference_prices`.

**Decisiones abiertas**
- **P0:** ¿el precio propuesto por el prestador se muestra al público antes de que el
  anfitrión lo defina? Hoy **sí** (la vista usa cualquier precio vigente). Recomendación:
  mostrar solo precios definidos por el anfitrión, o marcar “propuesto”.
- **P1:** catálogo cerrado de unidades: “por persona”, “por grupo”, “por recorrido”,
  “por noche”. Hoy es texto libre.
- **P1:** ¿se puede dejar sin precio? Hoy sí. Recomendación: permitirlo internamente,
  pero no publicar hasta tener precio.

### 4.6 Sellos

**Reglas implementadas**
- Solo el anfitrión del prestador otorga/pausa/reactiva/revoca.
- Un sello vivo por prestador.
- Pausar/revocar exige motivo (mínimo 3 caracteres).
- Pausar/revocar con `complaintId` resuelve la queja como `UPHELD`.
- El sello revocado es terminal; se puede otorgar uno nuevo.
- Todo queda en `seal_events`, `provider_status_history` y `audit_log`.

**Decisiones abiertas**
- **Resuelto:** la capacitación **no es un requisito de entrada**. El sello se otorga con
  el aval del anfitrión. La capacitación es progresiva: 3 módulos cortos que desbloquean
  niveles, insignias, puntos y beneficios, pero **no restringen** el sello, la búsqueda
  ni las reservas. Ver 4.12.
- **P0:** RN-04. ¿Regla automática de escalamiento? Propuesta:
  - 1ª queja `UPHELD` en 180 días → pausar + repetir capacitación;
  - 2ª queja `UPHELD` en 180 días → revocar;
  - `ADMIN` puede revertir con justificación.
- **P0:** ¿un prestador revocado puede recibir un sello nuevo? Hoy sí. Recomendación:
  solo con aprobación de `ADMIN` y capacitación repetida.
- **P1:** ¿se notifica al prestador al pausar/revocar? Hoy no hay notificaciones.
- **P1:** colisión de código corto. Hoy devuelve `409`; recomendación: reintentar la
  generación automáticamente.

### 4.7 Reseñas

**Reglas implementadas**
- Solo `TOURIST`; un usuario con rol `PROVIDER` no puede calificar.
- Solo con sello `ACTIVE`.
- Una reseña por prestador por día (fecha de Bogotá), incluso si cambia el sello.
- Rating 1–5; comentario opcional, máximo 1000.
- Canal `WEB`.
- La reseña es inmutable.
- El listado público muestra el primer nombre o “Turista”.
- Si el promedio cae bajo el umbral, se crea `rating_alerts` y `seal_events RATING_ALERT`.
- Parámetros actuales: umbral 3.5, mínimo 3 reseñas.

**Decisiones abiertas**
- **P0:** ¿basta el QR estático para calificar? Hoy sí. Riesgo: autocalificación con otra
  cuenta. Propuesta: rate limit por IP/dispositivo + alertas de anomalía; a futuro,
  código de un solo uso por reseña o reserva completada.
- **P1:** ¿el anfitrión puede responder una reseña? No existe.
- **P1:** ¿se puede reportar/ocultar una reseña? Solo vía queja; no hay moderación.
- **P1:** ¿la alerta pausa el sello automáticamente? Hoy no; solo avisa. Recomendación:
  mantener aviso y decisión humana (RN-08).
- **P1:** ¿se exige reserva completada para calificar? Hoy no; el flujo prioriza calificar.

### 4.8 Quejas y alertas

**Reglas implementadas**
- Turista: sobre un sello `ACTIVE`; queda asociada a su `tourist_id`.
- Anfitrión: sobre un prestador propio; puede ser sin turista.
- Descripción 10–2000; sin adjuntos.
- Solo el anfitrión del prestador resuelve (`UPHELD`/`DISMISSED`).
- Pausar/revocar con `complaintId` resuelve la queja como `UPHELD` y deja nota.
- El panel del anfitrión lista quejas y alertas.

**Decisiones abiertas**
- **P0:** RN-04, ver 4.6. Falta definir la ventana y los conteos.
- **P1:** ¿una queja pausa automáticamente el sello? Hoy no; el anfitrión decide.
  Recomendación: no automático, pero el panel debe sugerirlo.
- **P1:** ¿límite de quejas por turista/día? Hoy no. Recomendación: 1 queja abierta por
  turista y sello, o rate limit.
- **P1:** evidencia/fotos. No hay object storage. Recomendación: agregar `evidence_url`.
- **P1:** ¿el `ADMIN` puede resolver? Recomendación: sí, con auditoría.
- **P2:** ¿se puede reabrir una queja? Hoy no.

### 4.9 Formalización

**Reglas implementadas**
- 4 pasos: CIIU → Cámara de Comercio → RNT → oferta formal.
- Pasos públicos y ordenados; cada paso puede requerir el anterior.
- El prestador marca `NOT_STARTED`/`IN_PROGRESS`/`DONE` con nota de evidencia.
- Para `DONE` se exige el paso anterior `DONE`.
- El reporte cuenta pasos hechos y prestadores con todos los pasos `DONE`.
- RNT con costo 0 (es gratuito).

**Ruta y acompañamiento**
La ruta de 7 etapas (reconocido → activo → consciente → preparación → RNT cargado →
formalizado → caso de éxito), los disparadores, canales, topes y el caso de éxito están
en `docs/FORMALIZATION-JOURNEY.md`. Regla central: la formalización es **voluntaria**;
el sistema recuerda y el anfitrión acompaña, nunca obliga.

**Estado:** ruta, transiciones, RNT, estado público, capacitación progresiva, casos de
éxito y bono con presupuesto ya implementados. Falta el motor de recordatorios/nudges.

**Decisiones abiertas**
- **P0:** ¿el prestador se autovalida o un verificador valida? Hoy se autovalida.
  Recomendación: para la demo, autovaloración con evidencia; para producción, validación
  por `HOST`/`ADMIN`.
- **P0:** cadencia y canales de recordatorio (propuesto: WhatsApp principal, máx. 2 al
  mes, día 7/30/60/90 y disparadores por evento).
- **P0:** puntos por completar datos del negocio y por subir el RNT (propuesto: 50 y
  100 al verificar).
- **P1:** ¿el anfitrión ve el progreso de sus prestadores? Hoy no en el panel.
  Recomendación: incluirlo en el detalle del prestador.
- **P1:** costos y tiempos reales de Cámara de Comercio y acompañamiento. Hoy nulos
  (solo RNT = 0). Los completa el líder del proyecto.
- **P1:** ¿se puede revertir un `DONE`? Recomendación: solo `ADMIN` con nota.
- **P1:** consentimiento explícito para usar el caso de éxito en mensajes a pares.

### 4.10 Reservas

**Reglas implementadas**
- Solo `TOURIST` con perfil de turista.
- El prestador debe tener sello `ACTIVE`.
- Fecha no anterior a hoy (Bogotá); personas 1–50.
- Estados y transiciones de la sección 3.4.
- El turista solo cancela; el prestador confirma/rechaza/completa.
- No hay pagos en línea.
- `responded_at` se actualiza al cambiar de estado.

**Decisiones abiertas**
- **P0:** ¿cómo se completa una reserva? Hoy solo el prestador. La especificación pide
  “confirmación del turista y evidencias”. Propuesta: agregar `tourist_confirmed_at` y
  exigir confirmación del turista o un código de cierre para `COMPLETED`.
- **P1:** anticipación mínima y horizonte máximo. Hoy solo “hoy o después”. Propuesta:
  mínimo 1 día, máximo 60 días.
- **P1:** capacidad por día. Hoy un prestador puede recibir infinitas reservas el mismo
  día y él decide. Propuesta: máximo configurable por prestador/día.
- **P1:** ¿el turista puede reservar si el sello se pausa después? La reserva existente
  sigue; propuesta: notificar y permitir cancelación sin penalidad.
- **P1:** política de cancelación. No definida.
- **P2:** notificaciones por WhatsApp/correo. No existen.

### 4.11 Administración y auditoría

**Reglas implementadas**
- `ADMIN` y `AUDITOR` consultan reportes y `audit_log`.
- `AUDITOR` es solo lectura.
- Reportes: prestadores por estado/barrio, sellos, reseñas, promedio, quejas, alertas,
  reservas, usuarios por rol, formalización.
- Auditoría filtrable por tabla, registro, actor, acción, fechas y paginación.
- El `audit_log` es inmutable y registra actor/rol en las escrituras.

**Decisiones abiertas**
- **P0:** ¿`ADMIN` puede otorgar/pausar sellos y resolver quejas? Hoy no, salvo que tenga
  el rol operativo. Recomendación: sí, como override auditado.
- **P1:** asignar/quitar roles por API. Hoy no.
- **P1:** marcar alertas como `REVIEWED`. Hoy no hay endpoint.
- **P1:** exportar reportes (CSV/Excel). Hoy no.
- **P1:** ¿la auditoría muestra datos personales? Hoy guarda email/teléfono en
  `old_data`/`new_data`. Recomendación: acceso solo `ADMIN`/`AUDITOR` y considerar
  enmascarar.
- **P2:** retención y borrado. No definida.

### 4.12 Modelo de valor: comisiones, puntos y formalización

**Principio:** todos ganan algo.

- El prestador entra gratis, sin formalizarse y **sin capacitación obligatoria**.
- El anfitrión/comunidad recibe una comisión por reservas o servicios completados.
- El prestador acumula puntos por actividad verificable y los canjea por beneficios,
  incluido el apoyo a la formalización.
- La formalización es el siguiente nivel, no la puerta de entrada.

#### Comisión

**Modelo:** el turista paga el precio total al prestador; el prestador paga a la
plataforma una comisión baja por servicio completado. El turista **no ve** la comisión.

- Se causa solo si la reserva/servicio se completa (`BOOKING_COMPLETED`).
- La paga el **prestador**, no el turista.
- Base: monto total acordado (`bookings.amount_cop`), no el precio de referencia si
  difiere.
- **Tasa piloto: 5% base y 3% para formalizados.** La formalización baja la comisión;
  no la sube.
- Ejemplo: reserva de **8.000 COP**; informal 5% = **400**, neto **7.600**; formalizado
  3% = **240**, neto **7.760**.
- Si son 2 personas a 8.000: total **16.000**; informal **800**, neto **15.200**;
  formalizado **480**, neto **15.520**.
- La tasa se aplica al momento de completar: una venta antes de formalizarse queda al 5%;
  las ventas después del RNT activo quedan al 3%.
- El turista solo ve el precio total; no se le agrega comisión.
- El prestador ve en su panel: bruto, comisión y neto.
- Sin pago en línea: el turista paga al prestador en el destino, lo que reduce el miedo
  a pagar de una. La plataforma registra la comisión como obligación y la factura/cobra
  según el acuerdo.
- Si se cancela o no se completa: **no hay comisión**.
- Destino: operación de la plataforma y fondo de formalización.
- Riesgo operativo: si el turista paga directo, la plataforma debe cobrar la comisión
  por factura periódica, saldo prepago o retención. Definir el mecanismo.
- Revisión legal/tributaria: contrato con el prestador, facturación, IVA/retención.
- La comisión sola no sostiene la plataforma con tickets de 8.000; el ingreso principal
  debe ser la licencia del anfitrión o el programa público. La comisión es un fee
  transaccional bajo.

---

### 4.13 Motor de gamificación

**Estado:** el núcleo ya está implementado: reglas versionadas, `domain_events`,
libro inmutable, saldo materializado, consulta de movimientos, eventos
`BOOKING_CONFIRMED`/`BOOKING_COMPLETED` con reverso y capacitación progresiva con
puntos. Faltan niveles/insignias/retos administrables.

El motor **no depende de HTTP**: recibe eventos de dominio emitidos por los servicios
(reservas, reseñas, sellos, capacitación) y decide si otorga puntos.

#### 4.13.1 Eventos elegibles

| Evento | Puntos | Condición | Fuente en Sello Local | Clave de idempotencia |
|---|---|---|---|---|
| `PROVIDER_PROFILE_COMPLETED` | 50 | Perfil validado (campos mínimos + consentimiento + aval) | `providers` | `profile:<providerId>:v1` |
| `PROVIDER_PUBLISHED` | 30 | “Servicio publicado/aprobado” | `seals` con sello `ACTIVE` | `publish:<sealId>` |
| `INQUIRY_ANSWERED` | 10 | Primera respuesta auténtica del prestador en la conversación | `conversations`/`messages` | `inquiry:<conversationId>:first-response` |
| `FAST_RESPONSE` | +5 | Bonificación por consulta respondida dentro de X horas | `messages` (**no existe hoy**) | `fast:<conversationId>` |
| `BOOKING_CONFIRMED` | 40 | Reserva única confirmada | `bookings` → `CONFIRMED` | `booking-confirmed:<bookingId>` |
| `BOOKING_COMPLETED` | 100 | Confirmación del turista o evidencia válida | `bookings` → `COMPLETED` con confirmación | `booking-completed:<bookingId>` |
| `REVIEW_RECEIVED` | 20 | Asociada a una reserva real | `reviews` con `booking_id` | `review:<reviewId>` |
| `RECOMMENDATION_RECEIVED` | 30 | Validada y sujeta a controles | `recommendations` (**no existe hoy**) | `recommendation:<recommendationId>` |
| `TRAINING_MODULE_COMPLETED` | 30 | Módulo completado (progresivo) | `provider_training_progress` | `training:<providerId>:<moduleId>` |
| `SEAL_MAINTAINED` | 50 | Sello activo durante X meses (opcional) | `seals` + tiempo | `seal-maintained:<sealId>:<periodo>` |

**No elegibles:** mensajes sueltos, autocalificaciones, reseñas sin reserva, ediciones
repetidas del perfil, acciones del cliente sin evento de dominio.

> **Decisión de mapeo:** en Sello Local no existe un catálogo de `services`; el
> prestador es la unidad de servicio. “Servicio publicado” se mapea a **sello activo**
> (`PROVIDER_PUBLISHED`). Si más adelante se quieren varias ofertas por prestador, se
> agrega `services` y el evento pasa a `SERVICE_PUBLISHED` por servicio.

#### 4.13.2 Reglas configurables y versionadas

- Tabla `point_rules`: `event_type`, `version`, `points`, `conditions` (JSONB),
  `limits` (JSONB), `active`, `effective_from`, `effective_to`.
- Se resuelve **una sola regla activa** por `event_type` y fecha del evento.
- Al cambiar una regla se crea una **versión nueva**; nunca se edita la historia.
- Cada transacción guarda `point_rule_id`/`version`, para reconstruir por qué se otorgó.
- Condiciones típicas: perfil validado, reserva única, confirmación/evidencia, reseña
  ligada a reserva, recomendación validada, dentro de límites.
- Gobierno: solo `ADMIN` crea/activa reglas; cada cambio queda auditado.

#### 4.13.3 Flujo canónico del motor (ejemplo `BOOKING_COMPLETED`)

1. Una reserva cambia a estado `COMPLETED`.
2. El servicio de reservas valida que la transición sea permitida.
3. Se registra el evento de dominio `BOOKING_COMPLETED` (no depende de HTTP).
4. El motor consulta la regla activa para ese evento.
5. Comprueba que el evento no haya sido puntuado anteriormente (idempotencia).
6. Calcula los puntos y crea la transacción en el libro.
7. Actualiza o reconstruye el saldo del prestador.
8. Registra la ejecución para auditoría.

Reglas de ejecución:

- La validación del evento, la creación de la transacción y la actualización del saldo
  se ejecutan **atómicamente en una transacción de BD**.
- Si cualquier paso falla, no se otorgan puntos.
- El cliente **nunca** envía la cantidad de puntos; el evento lo emite el servidor.
- Un evento repetido devuelve el resultado existente y no duplica.
- El motor devuelve `awarded`, `skipped` o `rejected` con motivo, y lo audita.
- La transacción guarda `eventType`, `referenceType`, `referenceId`, `ruleVersion` e
  `idempotencyKey` para poder explicar el otorgamiento.

#### 4.13.4 Reglas de saldo

| Movimiento | Efecto |
|---|---|
| `EARN` | Suma puntos |
| `REDEEM` | Consume puntos |
| `REVERSAL` | Compensa puntos previamente otorgados |
| `ADJUSTMENT` | Ajuste administrativo justificado y auditado |

- `saldo = suma de movimientos confirmados`.
- El saldo materializado se actualiza en la misma transacción y debe poder
  reconstruirse desde el libro.
- Un `REDEEM` no puede dejar saldo negativo; se valida antes de consumir.
- Un `REVERSAL` referencia la transacción original y no borra ni modifica nada.
- Un `ADJUSTMENT` solo lo hace `ADMIN`, con motivo y auditoría.
- La idempotencia se garantiza con un índice único sobre `idempotency_key`.
- Para concurrencia, se bloquea la cuenta/saldo del prestador o se usa una transacción
  serializable; dos eventos simultáneos no pueden duplicar ni sobregirar.

#### 4.13.5 Niveles, insignias y retos

- **Niveles:** por puntos históricos o servicios completados. Ej. Bronce/Plata/Oro.
  Desbloquean visibilidad o beneficios, no el derecho a vender.
- **Insignias:** logros únicos (primer servicio, 10 servicios, 5 estrellas sostenidas).
- **Retos:** metas con tiempo (ej. 3 servicios en un mes) con recompensa.
- **Progreso:** el prestador ve puntos, saldo, nivel, insignias y avance hacia el bono.
- Los niveles/insignias no reemplazan el sello ni la formalización.

#### 4.13.6 Límites y antifraude

- Un perfil completo: una vez.
- Una reserva confirmada: una vez por reserva.
- Un servicio completado: una vez por reserva.
- Una reseña con puntos: una por reserva y solo si está ligada a una reserva completada.
- Una recomendación: una por recomendación validada.
- Una respuesta rápida: una por conversación.
- Topes diarios/mensuales por prestador y por tipo de evento.
- Detección de velocidad anómala, mismo dispositivo/IP, autoservicio y cuentas relacionadas.
- Alertas y reversos; auditoría de cada decisión.

#### 4.13.7 Esquema implementado

La migración `db/patches/2026-12-12-centralized-gamification.sql` ya crea las tablas
del motor y de beneficios:

- `domain_events` (evento + idempotencia)
- `point_rules`, `point_transactions`, `provider_point_balances`
- `training_modules`, `provider_training_progress`
- `levels`, `badges`, `provider_badges`, `challenges`, `provider_challenge_progress`
- `recommendations`
- `conversations`, `messages`
- `commission_rules`, `commission_events`
- `reviews.booking_id`
- `bookings.amount_cop`, `bookings.tourist_confirmed_at`, `bookings.completed_at`
- `rewards`, `reward_redemptions`
- `formalization_grants`, `formalization_grant_events`
- `program_budgets`, `budget_movements`
- `documents`, `verification_events`, `rnt_records`

Faltan los servicios/endpoints que emiten eventos, evalúan reglas, actualizan saldo,
canjean beneficios y ejecutan el bono. El detalle de tablas e invariantes está en
`docs/DATA-MODEL.md`.

---

### 4.14 Beneficios y bono de formalización

**Estado:** catálogo de beneficios, canje, aprobación, entrega, cancelación, reverso y
el flujo completo del bono de formalización con presupuesto ya están implementados.
El bono es único por prestador y la aprobación revalida elegibilidad, puntos y
presupuesto en la misma transacción.

**El bono de formalización es el beneficio principal**; los demás canjes son
complementarios. El fin del programa es que el prestador se formalice, no que acumule
puntos ni canjee materiales.

#### Catálogo y canje

- `rewards`: nombre, puntos requeridos, tipo, activo, stock, presupuesto.
- `reward_redemptions`: prestador, reward, puntos usados, estado, fechas.
- Al canjear: validar saldo, elegibilidad y stock; descontar puntos; registrar movimiento
  `REDEEM`; dejar trazabilidad.
- Estados de canje: `REQUESTED`, `APPROVED`, `REJECTED`, `DELIVERED`, `CANCELLED`.

#### Bono único de primera formalización

- **Único** por prestador/unidad económica; no se puede recibir dos veces.
- Población objetivo: prestador informal que aún no se ha formalizado.
- Requisitos propuestos:
  - mínimo de puntos (ej. 500) o de actividad (ej. 3 servicios completados);
  - antigüedad mínima en la plataforma (ej. 90 días);
  - ingresos/actividad dentro del rango del programa;
  - capacitación completada (propuesto);
  - documentos/soportes;
  - presupuesto disponible;
  - aprobación de verificador/admin.
- Cobertura: costos elegibles de acompañamiento y formalización (Cámara de Comercio,
  asesoría, trámites). **El RNT es gratuito; no se paga el RNT.**
- Monto: por definir; monto fijo o porcentaje con tope.
- Estados: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `PAID`,
  `CLOSED`, `CANCELLED`.
- Al aprobar: reservar/consumir puntos y comprometer presupuesto en la misma transacción.
- Al pagar: comprobante y cierre.
- Si se rechaza/cancela: liberar puntos y presupuesto.
- La aprobación debe revalidar elegibilidad y presupuesto para evitar doble bono.
- La base de datos debe impedir más de un bono aprobado/pagado por prestador/unidad
  económica (índice único parcial + validación transaccional).

#### Flujo del bono de primera formalización

1. El prestador consulta sus puntos y su estado de formalización.
2. El backend valida que esté dentro de la población objetivo y que no haya recibido
   antes el bono.
3. Valida el mínimo de puntos y los demás requisitos del programa.
4. El prestador crea la solicitud y adjunta los soportes.
5. Un verificador revisa la documentación.
6. Un administrador aprueba o rechaza la solicitud.
7. Si se aprueba, el sistema reserva o consume los puntos y registra el monto autorizado.
8. Se ejecuta el beneficio conforme al mecanismo de pago definido por el programa.
9. Se cargan los comprobantes y se cierra la solicitud.

**Estados:** `DRAFT` → `SUBMITTED` → `UNDER_REVIEW` → `APPROVED` → `PAID` → `CLOSED`.
Salidas laterales: `REJECTED` (verificador/admin) y `CANCELLED` (prestador/admin).
`APPROVED`, `REJECTED`, `PAID` y `CLOSED` son estados con decisión registrada.

**Atomicidad y concurrencia**

- La aprobación debe **revalidar elegibilidad y presupuesto** en la misma transacción.
- Se bloquea la fila del prestador/unidad económica y/o el presupuesto del periodo para
  evitar que dos solicitudes concurrentes superen el presupuesto o concedan dos veces el
  beneficio.
- Al aprobar: reservar puntos y comprometer presupuesto.
- Al pagar: consumir puntos y pasar el presupuesto de comprometido a pagado.
- Al rechazar o cancelar: liberar puntos y presupuesto.
- Un índice único parcial impide más de un bono `APPROVED`/`PAID` por prestador/unidad
  económica.
- Cada transición queda auditada con actor, fecha y motivo.

#### Mecanismo de pago (por definir)

- Puede ser transferencia, reembolso contra factura, pago al proveedor de formación o
  entrega de un voucher.
- El backend registra la ejecución y el comprobante; no necesariamente mueve dinero en
  el prototipo.
- El RNT no se paga: es gratuito. Solo se cubren costos elegibles de acompañamiento,
  Cámara de Comercio y trámites conexos.

#### Evidencias y documentos

- Soportes en almacenamiento privado, no en la BD.
- URLs firmadas/temporales.
- Cada decisión (aprobar, rechazar, observar, pagar) queda auditada con actor y fecha.

#### Parámetros propuestos

| Parámetro | Valor propuesto |
|---|---|
| Comisión por servicio completado | 5% base / 3% formalizado |
| Puntos por perfil completo | 50 (una vez) |
| Puntos por servicio publicado/sello | 30 (una vez por sello) |
| Puntos por consulta respondida | 10 |
| Bonificación por respuesta rápida | 5 |
| Puntos por reserva confirmada | 40 (una por reserva) |
| Puntos por servicio completado | 100 (con confirmación del turista) |
| Puntos por calificación válida | 20 (solo con reserva) |
| Puntos por recomendación validada | 30 |
| Puntos por módulo de capacitación | 30 base; el módulo define su recompensa (100/150 en el seed) |
| Mínimo de puntos para bono | 500 |
| Antigüedad mínima | 0 en piloto; configurable (recomendado 90 días) |
| Servicios completados mínimos | 3 |
| Monto del bono piloto | 150.000 COP fijo (configurable) |
| Presupuesto piloto | 5.000.000 COP para 2026 |
| Capacitación para el bono | No exigida por defecto; configurable |
| Ventana de reincidencia RN-04 | 180 días |
| Tope de puntos por mes | por definir |

#### Decisiones abiertas

- ~~**P0:** ¿la comisión la paga el prestador o el turista?~~ **Resuelto:** la paga el
  prestador, solo al completar, sobre el total; 5% base y 3% formalizado.
- ~~**P0:** ¿el bono es monto fijo, porcentaje o reembolso con tope?~~ **Resuelto para
  el piloto:** monto fijo de 150.000 COP, configurable.
- **P0:** ¿qué define “ingresos” para elegibilidad? (promedio mensual, ventas, núcleo
  familiar, UVT/SMMLV)
- ~~**P0:** ¿la capacitación es requisito del bono?~~ **Resuelto:** no por defecto; es
  progresiva y configurable. Se puede exigir con `requiresTraining=true`.
- **Resuelto para la v1:** conversaciones turista-prestador sí entran, con
  `INQUIRY_ANSWERED` en la primera respuesta del prestador. Recomendaciones y
  `FAST_RESPONSE` quedan para después.
- **P0:** ¿los puntos por reseña exigen reserva completada? (recomendado: sí).
- **P1:** ¿los puntos caducan? (propuesto: no, o 12 meses)
- **P1:** ¿se pueden canjear puntos por varios beneficios o solo uno?
- **P1:** ¿quién verifica y paga el bono? (verificador + admin + operador)
- **P1:** ¿cómo se maneja el presupuesto por periodo/barrio?
- **P1:** ¿la comisión se cobra en efectivo fuera de la app o se registra?
- **P2:** niveles, insignias y ranking.

---

## 5. Trazabilidad de reglas del reto

| Regla | Estado | Dónde se aplica | Hueco |
|---|---|---|---|
| RN-01 El sello se gana | Ajustado | Aval del anfitrión; capacitación progresiva, no obligatoria | Se redefinió el requisito de entrada: la capacitación ya no es un peaje |
| RN-02 Solo el turista califica | Sí | API + trigger `review_rules` | — |
| RN-03 Una calificación por día | Sí | API (prestador) + unique por sello/día | — |
| RN-04 El sello se pierde | Parcial | Pausa/revoca manual | Falta regla automática de reincidencia |
| RN-05 Precio de referencia | Sí | `reference_prices` | Definir si se publica el propuesto |
| RN-06 Formalización gradual | Sí | Sello independiente de formalización | — |
| RN-07 Datos personales | Sí | `data_consents` | Revisión jurídica del consentimiento asistido |
| RN-08 Las calificaciones pesan | Parcial | Trigger crea alerta | No pausa automáticamente; falta marcar revisada |
| RN-09 Registro y auditoría | Sí | `seal_events`, `provider_status_history`, `audit_log` | — |

---

## 6. Decisiones pendientes, en orden

### P0 — bloquean la lógica del producto
1. ~~Capacitación antes del sello~~ **Resuelto:** es progresiva y no restringe el sello
   ni la venta.
2. Precio público: ¿solo el definido por el anfitrión? (recomendado: sí).
3. RN-04: 180 días, 1ª pausa y 2ª revoca (recomendado).
4. Reingreso de prestador revocado: solo con aprobación de `ADMIN` (recomendado).
5. Cierre de reserva: con confirmación del turista (recomendado).
6. “Servicio publicado”: ¿se mapea al sello del prestador o se agrega tabla `services`?
7. ~~Conversaciones y recomendaciones~~ **Resuelto:** conversaciones sí entran en la
   v1 con `INQUIRY_ANSWERED`; recomendaciones y `FAST_RESPONSE` quedan para después.
8. Puntos por reseña: ¿solo con reserva completada? (recomendado: sí).
9. ~~Comisión~~ **Resuelto:** **5% base y 3% formalizado**, sobre el total, pagada por
   el prestador; el turista no la ve. Falta el mecanismo de cobro (factura periódica,
   prepago o retención).
10. Bono de formalización: monto, ingresos elegibles, presupuesto y quién paga.
11. Puntos del bono: ¿reservar al aprobar y consumir al pagar? (recomendado: sí).
12. Mecanismo de pago del bono: transferencia, reembolso, voucher o pago al proveedor.
13. Gobierno de reglas: quién crea/activa versiones y cómo se audita.

### P1 — necesarias para operar
14. Retirar o condicionar el registro autónomo de `PROVIDER`.
15. Regenerar código de reclamo vencido.
16. Validación de formalización por `HOST`/`ADMIN`.
17. Override de `ADMIN` en sellos y quejas.
18. Endpoint para marcar alertas `REVIEWED`.
19. Unidades de precio cerradas.
20. Anticipación/horizonte/capacidad de reservas.
21. Rate limits de login, reseñas, quejas y reservas.
22. Evidencia adjunta en quejas (object storage).
23. Caducidad de puntos.
24. Niveles, insignias y retos: beneficios concretos.
25. Chat y recomendaciones, si se difieren.
26. Presupuesto por periodo/barrio y topes de puntos.
27. Umbrales de detección de fraude.

### P2 — después del piloto
28. Notificaciones WhatsApp/correo.
29. Exportar reportes.
30. Retención y enmascarado de datos de auditoría.
31. Inglés para turistas.
32. Panel de administración de reglas/parámetros.
33. Ranking y vitrina de niveles/insignias.

---

## 7. Parámetros: dónde deberían vivir

Hoy los parámetros están repartidos entre código, esquema Zod, defaults de PostgreSQL y
`system_settings`. Para el piloto conviene mover a `system_settings` los que el negocio
vaya a ajustar sin desplegar:

| Parámetro | Hoy | Debería |
|---|---|---|
| `rating_alert_threshold` | `system_settings` | `system_settings` |
| `rating_alert_min_reviews` | `system_settings` | `system_settings` |
| Código corto (longitud) | DB default | `system_settings` + regeneración |
| Anticipación/horizonte de reserva | Código | `system_settings` |
| Capacidad por día | No existe | `system_settings` o por prestador |
| Unidades de precio | Texto libre | Catálogo `price_units` |
| Ventana de reincidencia RN-04 | No existe | `system_settings` |
| Límites de rate limiting | No existen | Infraestructura/config |
| TTL de tokens/código | Código | Variables de entorno |
| Pasos de formalización | Tabla `formalization_steps` | Tabla (administrable) |
| Puntos por evento | No existe | `point_rules` (versionadas) |
| Condiciones y topes de puntos | No existe | `point_rules.conditions`/`limits` |
| Caducidad de puntos | No existe | `system_settings` |
| Comisión por servicio | No existe | `commission_rules`/`system_settings` |
| Mínimo de puntos y antigüedad para bono | No existe | `system_settings` |
| Tope y presupuesto del bono | No existe | Tabla de programa/presupuesto |
| Niveles, insignias y retos | No existe | Tablas propias |

---

## 8. Resumen ejecutivo

La base funcional ya cubre el flujo completo: **anfitrión registra y avala → prestador
aparece con sello y precio → turista encuentra, califica y reserva → anfitrión pausa o
revoca → todo queda auditado**. La capacitación dejó de ser un peaje: es progresiva y
desbloquea beneficios. Pero el fin no es el sello ni los puntos: **el fin es la
formalización**. El sello, los puntos, los canjes y la visibilidad son medios para que
el prestador suba su RNT, venda más a precios justos y el turista confíe. Las decisiones
que faltan son de negocio: publicación del precio, escalamiento de quejas, reingreso,
cierre de reservas y, sobre todo, el modelo de valor: **comisión, puntos y bono de
formalización**.
