# Prueba de la primera versión funcional

El flujo completo se prueba con:

```bash
npm run dev
node scripts/mvp-flow.mjs
node scripts/media-availability-flow.mjs
node scripts/complaint-flow.mjs
node scripts/price-flow.mjs
```

El script crea datos temporales, verifica los 10 criterios y **limpia todo al final**.
No usa Gemini ni ninguna API key.

## Requisitos

- Base de datos con los parches de `db/patches/`.
- Semillas de configuración aplicadas: `system-settings`, `point-rules`,
  `formalization-grant`, `training-modules`, `positioning`.
- Admin de desarrollo: `admin@hacka.com` / `admin123` (`db/seeds/superadmin.sql`).
- API corriendo en `http://localhost:3002` (o define `API_URL`).

## Criterios verificados

| # | Criterio | Cómo se prueba |
|---|---|---|
| 1 | Turista se registra y se comunica con un prestador | Registro con onboarding (país, documento, viaje), apertura de conversación y mensajes de ida y vuelta |
| 2 | Prestador registra perfil y servicios | Anfitrión crea prestador, sello, reclamo y `POST /providers/me/services` |
| 3 | Conversaciones y reservas ligadas a sus participantes | Se validan `touristId` y `providerId` en conversación y reservas |
| 4 | Eventos válidos generan puntos automáticamente | `INQUIRY_ANSWERED` (10), `BOOKING_CONFIRMED` (40), `BOOKING_COMPLETED` (100), capacitación (400) |
| 5 | Un evento no genera puntos duplicados | Segundo mensaje del prestador y segundo `COMPLETED` no suman; el libro tiene un solo evento por reserva/conversación |
| 6 | Prestador consulta saldo y movimientos | `GET /providers/me/points` y `/points/transactions`; la suma reconstruye el saldo |
| 7 | Sistema identifica quién cumple requisitos del bono | `GET /providers/me/formalization/grant` con 830 puntos y 3 servicios |
| 8 | Prestador no puede obtener dos bonos | Segunda solicitud devuelve `409`; índice único parcial y consulta SQL |
| 9 | Aprobación y ejecución del bono auditadas | `formalization_grant_events`, `audit_log` y `budget_movements` |
| 10 | Aislamiento de información privada | Otro turista no lee la conversación, otro prestador no escribe ni edita servicios ajenos, roles no se cruzan |

## Resultado de la última ejecución

```text
RESULTADO: flujo MVP OK (0 fallos)
```

Cifras clave del flujo:

- Turista con onboarding completo: país `US`, pasaporte, consentimiento de trazabilidad.
- Admin puede listar turistas por país y ver el detalle de trazabilidad.
- Saldo tras conversación + 3 reservas + capacitación: **830 puntos**.
- Aprobación del bono: descuenta **500 puntos** y deja **330**.
- Presupuesto: **150.000 COP** pagados, **0 COP** comprometidos al cierre.
- Eventos del bono: **5** (`SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `PAID`, `CLOSED`).
- Movimientos de presupuesto: **2** (`RESERVE`, `PAY`).

## Nota sobre el chatbot

Ctgbot es solo para turistas. El script no prueba Gemini; valida la API que el bot
usará. El prompt y el contrato están en `docs/CHATBOT.md`.
