# Ruta de formalización y acompañamiento

Objetivo: que un prestador informal **quiera** formalizarse porque ve un beneficio
concreto, con acompañamiento periódico y trazabilidad completa. La formalización **no
bloquea** el sello, la venta ni la visibilidad.

## 0. North Star: la formalización es el fin

El producto no existe para dar sellos, puntos ni canjes. Existe para que un prestador
informal **se formalice, venda más a precios justos y el turista confíe**. Todo lo demás
es un medio:

| Medio | Cómo acerca a la formalización |
|---|---|
| **Sello Local** | Da confianza y clientes desde el día 1; crea la relación para acompañar |
| **Precio de referencia** | Transparencia y ventas justas; muestra el valor de estar en la plataforma |
| **Puntos** | Moneda de actividad que se convierte en apoyo para formalizarse |
| **Capacitación** | Prepara para operar formalmente; es progresiva, no un peaje |
| **Bono** | Cubre costos elegibles de Cámara de Comercio y acompañamiento |
| **Visibilidad** | Más ventas y prueba de que formalizarse conviene |
| **Caso de éxito** | Prueba social para que otros prestadores se animen |

**Métrica de éxito:** prestadores formalizados que venden más a precios justos y siguen
en la plataforma. No es “puntos emitidos” ni “sellos otorgados”.

## Qué somos

**Sello Local es la plataforma que ayuda a prestadores turísticos informales a ser
visibles y confiables desde el día 1, y los acompaña a formalizarse.**

- Entrada: reconocimiento y confianza, no papeleo.
- Camino: sello, capacitación progresiva, calificaciones y precio justo.
- Fin: formalización con RNT, ventas sostenidas y caso de éxito.

## Qué no somos

- No somos un directorio exclusivo de prestadores formales.
- No somos una herramienta de control, impuestos o multas.
- No somos un requisito para vender: el sello no depende de formalizarse.
- No reemplazamos la Cámara de Comercio ni el RNT.
- No competimos con Visit Cartagena: la complementamos. Visit Cartagena informa;
  Sello Local avala y acompaña.

## La promesa

**A Juana, la que vende fritos en una vitrina o atiende una isla en La Boquilla:**

- Te encuentran y te ven.
- Tu precio justo se muestra, no quedas en el mismo saco de los que cobran de más.
- Tienes sello, QR y cartel.
- Te califican y te ayudan a mejorar.
- No te pedimos email ni contraseña para entrar: el anfitrión te registra.
- Te acompañamos a formalizarte y te apoyamos con un bono para costos elegibles.

**Al turista:**

- Sello de confianza avalado por alguien del barrio.
- Precio de referencia para saber qué es justo.
- Calificaciones reales de otros turistas.
- Señal de formalización cuando la tenga.
- QR para calificar y verificar.

## La escalera de Juana

1. **Invitada:** el anfitrión la registra en persona o por WhatsApp.
2. **Con sello:** el anfitrión la avala; la capacitación es progresiva, no un peaje.
3. **Con reputación:** los turistas la califican y su precio justo se ve.
4. **Con puntos:** sus ventas y su uso de la plataforma acumulan puntos.
5. **En formalización:** CIIU → Cámara → RNT, con acompañamiento y bono.
6. **Formalizada:** RNT verificado, badge y más beneficios.
7. **Caso de éxito:** su historia inspira a otras Juanas.

La frase del pitch: **“Entra por el sello, se queda por la confianza, se formaliza por
los beneficios.”**

## Estado de implementación

- **Implementado:** `provider_journey`, `journey_events`, ruta del prestador y del
  anfitrión, carga y verificación de RNT, `formalizationStatus` público, capacitación
  progresiva, casos de éxito y bono de formalización con presupuesto.
- **Pendiente:** motor de recordatorios/nudges y notificaciones.

## La mirada del turista

El turista necesita dos señales distintas:

- **Sello Local:** aval comunitario, capacitación, calificaciones y precio de referencia.
  Es la confianza del barrio.
- **Formalizado:** RNT/Cámara de Comercio verificados. Es la confianza institucional.

La ficha y el QR deben mostrar ambas. Un prestador con sello pero sin formalizar sigue
siendo visible; el turista ve en qué nivel está. La formalización no se usa para
esconderlo, sino para darle una señal más fuerte cuando la logra.

## Principio

- Primero el reconocimiento y la venta.
- Después la formalización, cuando ya confía y ve resultados.
- El sistema recuerda y acompaña; el anfitrión acerca; nadie obliga.
- Cada paso deja evidencia y se puede reconstruir la historia del prestador.

## Ruta ideal (7 etapas)

| Etapa | Condición para entrar | Evidencia | Siguiente acción | Recordatorio |
|---|---|---|---|---|
| **0. Reconocido** | Anfitrión lo registra y le otorga sello | `providers`, `seals`, `seal_events` | Completar datos del negocio | Bienvenida + qué ya ganó |
| **1. Activo** | Primer servicio completado o primera venta | `bookings` `COMPLETED`, `reviews` | Sumar puntos y ver siguiente nivel | Día 7 y 30: “esto ya te está funcionando” |
| **2. Consciente** | Completó CIIU o vio la ruta de formalización | `provider_formalization_progress` (`CIIU`) | Cámara de Comercio | Día 60: beneficios, costos y caso de un par |
| **3. En preparación** | Cámara en proceso o terminada | Progreso, `documents` | Subir RNT + datos del negocio | Checklist y documentos faltantes |
| **4. RNT cargado** | RNT registrado y soporte subido | `rnt_records`, `documents`, `verification_events` | Verificación | Cada 3 días hasta respuesta |
| **5. Formalizado** | RNT `ACTIVE` verificado | `rnt_records`, `verification_events` | Recibir beneficio y badge | Felicitación + beneficios activados |
| **6. Caso de éxito** | Autoriza testimonio y se publica | `success_cases` | Inspirar a otros | Historia para pares y aliados |

> El prestador puede quedarse en la etapa 1 todo el tiempo que quiera. No hay
> penalización, ni pérdida de sello, ni bloqueo de reservas.

## Trazabilidad

Cada etapa se reconstruye con evidencia existente y nueva:

| Fuente | Qué registra |
|---|---|
| `providers`, `seals`, `seal_events` | Reconocimiento, sello, pausas y revocaciones |
| `bookings`, `reviews` | Ventas, servicios completados y reputación |
| `point_transactions`, `domain_events` | Puntos ganados y eventos que los originaron |
| `training_modules`, `provider_training_progress` | Capacitación progresiva |
| `provider_formalization_progress` | Avance CIIU → Cámara → RNT → formal |
| `rnt_records` | Número, estado, fechas y verificación del RNT |
| `documents`, `verification_events` | Soportes y decisiones del verificador |
| `formalization_grants`, `budget_movements` | Bono, aprobación, pago y presupuesto |
| `provider_journey`, `journey_events` (nuevo) | Etapa actual y transiciones |
| `provider_nudges` (nuevo) | Recordatorios enviados, canal, respuesta |
| `success_cases` (nuevo) | Testimonio, consentimiento y métricas antes/después |

## Motor de acompañamiento

### Disparadores

**Por evento**
- Alta + sello → bienvenida.
- Primer servicio completado → “ya estás ganando”.
- 3 servicios completados → presentar formalización.
- 500 puntos → recordar el bono.
- Completó CIIU → empujar Cámara.
- Cámara terminada → checklist de RNT.
- RNT cargado → confirmar recepción y tiempos.
- Bono aprobado/pagado → felicitación y caso de éxito.

**Por tiempo**
- Día 7: repaso de beneficios ya obtenidos.
- Día 30: introducción suave a formalización.
- Día 60: costos, tiempos y caso de un par.
- Día 90: llamado del anfitrión si no hay avance.
- Cada 90 días si sigue activo y no formalizado.
- Post-RNT: cada 3 días hasta verificación.

### Canales

1. **WhatsApp** (principal, con texto corto y opción de nota de voz).
2. **En la app** (banner de “siguiente nivel”).
3. **Llamada/visita del anfitrión** (alto toque, día 90).
4. SMS/correo solo si hay consentimiento.

### Reglas de frecuencia y consentimiento

- Máximo **2 recordatorios al mes** por prestador.
- Horario permitido: 8:00 a 19:00 (Bogotá).
- Opt-out por canal y “posponer 30 días”.
- No enviar si el prestador está en pausa por queja o en proceso de revisión.
- Todo envío queda en `provider_nudges` con estado y respuesta.
- El texto nunca usa amenazas, multas ni “pierdes el sello”.

### Tono del mensaje

- Beneficio primero: “ya tienes X puntos; con Y más accedes a Z”.
- Hecho útil: “el RNT es gratis; el programa puede apoyar la Cámara de Comercio”.
- Prueba social: “tu vecino [nombre] ya se formalizó; esto cambió para él”.
- Acompañamiento: “tu anfitrión [nombre] puede ayudarte con el paso 2”.
- Salida: “si no es el momento, puedes posponerlo”.

## Incentivos conectados

| Acción | Beneficio |
|---|---|
| Completar datos del negocio | Puntos (ej. 50) |
| Subir RNT + soporte | Puntos (ej. 100) al verificar |
| Formalización verificada | Bono único + badge “Formalizado” + visibilidad |
| Ventas/servicios completados | Puntos por reserva confirmada y servicio completado |
| Uso de la plataforma | Puntos por capacitación, reseñas y recomendaciones |
| Caso de éxito autorizado | Reconocimiento y difusión (con consentimiento) |

El bono cubre costos elegibles de acompañamiento y Cámara de Comercio. **El RNT es
gratuito**; no se paga el RNT.

## Caso de éxito

- Se activa cuando el prestador autoriza el uso de su historia.
- Guarda: testimonio, foto/video, etapa anterior, ventas antes/después, puntos,
  calificaciones y fecha de formalización.
- Se usa en recordatorios a pares y en reportes a la Secretaría.
- Sin consentimiento, no se publica ni se usa en mensajes.

**Definición de éxito:** prestador con RNT activo verificado, con ventas y
calificaciones sostenidas, que sigue activo al menos 90 días después de formalizarse y
autoriza su historia. Se mide antes/después: ventas, precio justo, calificaciones,
tiempo a formalización y costo del apoyo.

## Indicadores de la ruta

**El indicador principal es la formalización, no la actividad.**

- Porcentaje de prestadores informales que suben RNT.
- Porcentaje que completa Cámara de Comercio y RNT.
- Tiempo promedio desde el sello hasta la formalización.
- Conversión entre etapas y abandono por etapa.
- Costo por prestador formalizado.
- Ventas y calificaciones antes/después de formalizarse.
- Retención a 90 y 180 días después de formalizarse.
- Bonos solicitados, aprobados, pagados y cerrados.
- Casos de éxito publicados.
- Recordatorios enviados, respondidos y pospuestos.
- Motivos de abandono (encuesta corta y respuesta a nudges).

## Tablas nuevas propuestas

- `provider_journey`: etapa actual, fecha de entrada, próxima acción, último nudge.
- `journey_events`: transiciones de etapa con actor y motivo.
- `nudge_templates`: textos por canal y variables.
- `nudge_rules`: disparador, etapa, demora, canal, tope y prioridad.
- `provider_nudges`: envío, estado, respuesta y metadatos.
- `notification_preferences`: opt-in por canal, horario y frecuencia.
- `success_cases`: consentimiento, testimonio, métricas y publicación.

## Endpoints propuestos

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/v1/providers/me/formalization/journey` | `PROVIDER` |
| `POST` | `/api/v1/providers/me/formalization/rnt` | `PROVIDER` |
| `GET` | `/api/v1/hosts/me/providers/:id/journey` | `HOST` |
| `GET` | `/api/v1/admin/formalization/funnel` | `ADMIN`/`AUDITOR` |
| `GET/POST` | `/api/v1/admin/nudge-rules` | `ADMIN` |
| `GET/POST` | `/api/v1/admin/nudge-templates` | `ADMIN` |
| `GET` | `/api/v1/admin/nudges` | `ADMIN`/`AUDITOR` |
| `POST` | `/api/v1/admin/nudges/run` | `ADMIN` (job/manual) |
| `POST` | `/api/v1/providers/me/success-case` | `PROVIDER` (consentimiento) |
| `GET` | `/api/v1/admin/success-cases` | `ADMIN`/`AUDITOR` |

## Orden de implementación

1. `provider_journey` + `journey_events` y servicio que calcula la etapa. ✅
2. Endpoint de ruta para prestador y anfitrión (timeline + próxima acción). ✅
3. `nudge_templates`, `nudge_rules`, `provider_nudges`, preferencias. ⏳
4. Job de recordatorios con topes, horario y opt-out. ⏳
5. `POST /formalization/rnt` + verificación. ✅
6. Bono de formalización con presupuesto. ✅
7. `success_cases` y reporte de embudo. ✅

## Límites éticos y legales

- Formalización voluntaria; nunca condición para vender.
- Sin mensajes de control, impuestos o multas.
- Consentimiento y opt-out para comunicaciones (Ley 1581).
- Datos mínimos y documentos privados con URLs temporales.
- No prometer más ventas; mostrar beneficios y casos reales.
