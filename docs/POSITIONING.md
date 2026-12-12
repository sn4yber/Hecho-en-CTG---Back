# Posicionamiento y escalera de reputación

Objetivo: que Juana pase del primer escalón (visible con sello) al **Mirador** (máxima
visibilidad y rentabilidad) y a la **Gloria** (caso de éxito que inspira a otras), usando
sus reseñas, ventas, formalización y comportamiento.

## Dos escaleras distintas

| Escalera | Qué mide | Dónde vive |
|---|---|---|
| **Formalización** | CIIU → Cámara → RNT → formalizada | `provider_journey` |
| **Reposicionamiento** | Reseñas, ventas, quejas, actividad, formalización | `provider_scores` (nuevo) |

La formalización es el fin; el posicionamiento es el medio para que venda más y sea
rentable. Un prestador puede ser “Confiable” sin estar formalizado, pero **no puede
llegar al Mirador sin RNT activo**.

## Regla de oro: nadie salta la escalera

- **Todo prestador empieza en el Primer Escalón**, esté formalizado o no.
- La formalización **no otorga Mirador ni Gloria automáticos**.
- Da ventajas concretas:
  - +15 puntos de score por formalización.
  - Badge “Formalizado”.
  - Acceso al bono de formalización.
  - Posible comisión preferencial (por decidir).
- Para Mirador/Gloria siguen exigiendo ventas, reseñas, tiempo y cero quejas.
- La app existe para **integrar al no formalizado**; no para premiar solo al que ya
  llegó formalizado.
- Un formalizado con pocas ventas o malas reseñas puede estar por debajo de una Juana
  informal con excelente reputación. La escalera es de confianza y resultados, no de
  papeles.

## Estado de implementación

- **Implementado:** `scoring_config`, `provider_tiers`, `v_provider_metrics`,
  `v_provider_positioning`, `provider_tier_history`, búsqueda por `sort` y
  `formalization`, endpoints de posicionamiento/métricas/leaderboard.
- **Pendiente:** comisiones/earnings, CRUD admin de escalones y pesos, insignias/retos,
  beneficios automáticos del Mirador y caso de éxito.

## Score de posicionamiento (0–100)

| Componente | Peso | Fórmula propuesta |
|---|---|---|
| Calificación | 35 | Promedio bayesiano con prior 4.0 y 5 reseñas; normalizado a 35 |
| Ventas | 25 | Escala logarítmica de reservas completadas; 20 ventas = máximo |
| Formalización | 15 | `FORMALIZED` 15, `IN_PROCESS` 7, `NOT_FORMALIZED` 0 |
| Quejas | 10 | 10 menos 3 por queja aceptada en 180 días; mínimo 0 |
| Actividad | 10 | Última venta ≤30 días = 10; ≤60 = 6; ≤90 = 3; >90 = 0 |
| Perfil y precio | 5 | Perfil completo 2, precio vigente 2, sello activo 1 |

Reglas:

- La calificación solo puntúa con **mínimo 3 reseñas**.
- Las ventas solo puntúan con **mínimo 1 reserva completada**.
- Pausa o revocación del sello penaliza el score y lo saca de la búsqueda.
- El score se recalcula al: completar reserva, recibir reseña, cambiar queja, verificar
  RNT, cambiar sello o pasar 30 días sin actividad.
- Se guarda histórico para auditoría y para explicar subidas/bajadas.

## Escalones

| Escalón | Score | Requisitos adicionales | Beneficio |
|---|---|---|---|
| **Primer escalón** | 0–24 | Sello activo | Visible, QR, precio, calificaciones |
| **Confiable** | 25–49 | ≥1 venta o ≥3 reseñas | Badge y mejor orden |
| **Destacado** | 50–74 | ≥5 ventas y rating ≥4.2 | Más visibilidad en el barrio |
| **Mirador** | 75–89 | **RNT activo**, ≥10 ventas, ≥8 reseñas, rating ≥4.5, 0 quejas abiertas, ≥90 días activo | Top de búsqueda, destacado, referidos del anfitrión |
| **Gloria / Embajador** | 90–100 | RNT activo, ≥20 ventas, ≥15 reseñas, rating ≥4.7, ≥180 días activo, caso de éxito autorizado | Reconocimiento público, mentoría, beneficios del programa |

> El Mirador y la Gloria **no son solo un score**: exigen formalización y evidencia. Eso
> evita que un prestador con buenas reseñas pero informal llegue a la cima sin RNT.

## Búsqueda y visibilidad

- Solo aparecen prestadores con sello `ACTIVE`.
- Orden por defecto: escalón → score → rating bayesiano → ventas → nombre.
- Parámetros: `sort=top|rating|sales|formalized|recent`.
- Filtros: barrio, categoría, formalización (`FORMALIZED`, `IN_PROCESS`,
  `NOT_FORMALIZED`), texto.
- La ficha pública muestra: sello, escalón, rating, número de reseñas, ventas
  completadas, precio de referencia y `formalizationStatus`.
- El QR muestra lo mismo para que el turista sepa a quién está calificando.

## Rentabilidad

Modelo: **el turista paga el total al prestador; el prestador paga una comisión baja a
la plataforma solo cuando el servicio se completa; el turista no ve la comisión.**

- `bookings.amount_cop`: monto total acordado. Si no se envía, se calcula con
  `precio de referencia × personas` cuando la unidad es “por persona”.
- `commission_rules`: **5% base y 3% para formalizados**.
- `commission_events`: una comisión por reserva completada.
- `GET /providers/me/earnings`: bruto, comisión, neto, ticket promedio y ventas.
- Ejemplo con 8.000 COP: informal 5% = 400, neto 7.600; formalizado 3% = 240, neto
  7.760.
- Sin pago en línea, el turista paga en el destino. La plataforma registra la comisión
  como obligación y la cobra por factura periódica, prepago o retención.
- Si se cancela o no se completa, no hay comisión.
- La comisión sola no sostiene la plataforma con tickets bajos; el ingreso principal es
  la licencia del anfitrión o el programa público.

## Lo que ya tenemos

- Sello, precio, reseñas, quejas, reservas, puntos, niveles (tabla), insignias/retos
  (tablas), formalización, RNT, journey y estado público.
- `bookings.amount_cop`, `commission_rules`, `commission_events` (tablas).
- `levels`, `badges`, `challenges`, `provider_badges`,
  `provider_challenge_progress` (tablas).

## Lo que falta en lógica

1. **Recalcular score** al completar venta, recibir reseña, cambiar queja, verificar RNT
   o cambiar sello.
2. **Asignar escalón** y guardar historial de cambios.
3. **Ordenar la búsqueda** por escalón/score, no por nombre.
4. **Calcular ventas y comisión** al completar una reserva.
5. **Asignar insignias y retos** automáticamente.
6. **Penalizar quejas** y pausas en el score.
7. **Exigir formalización** para Mirador/Gloria.
8. **Anti-juego**: promedio bayesiano, mínimos, una reseña por día, control de fraude.
9. **Explicar el score** al prestador: qué subió, qué bajó y qué sigue.
10. **Benefits del Mirador**: top de búsqueda, destacado, referidos, comisión.

## Lo que falta en endpoints

### Público
- `GET /api/v1/providers?sort=top|rating|sales|formalized|recent`
- `GET /api/v1/providers/top`
- `GET /api/v1/providers/:id` con escalón, métricas, insignias y reseñas
- `GET /api/v1/seals/code/:shortCode` con escalón y formalización

### Prestador
- `GET /api/v1/providers/me/positioning` → score, escalón, siguiente, criterios, rank
- `GET /api/v1/providers/me/metrics` → ventas, ingresos, rating, quejas, conversión
- `GET /api/v1/providers/me/earnings` → bruto, comisión, neto, ticket promedio
- `GET /api/v1/providers/me/achievements` → insignias y retos
- `GET /api/v1/providers/me/next-best-action` → qué hacer para subir

### Anfitrión
- `GET /api/v1/hosts/me/leaderboard` → ranking del barrio
- `GET /api/v1/hosts/me/providers?sort=score`
- `GET /api/v1/hosts/me/providers/:id/positioning`

### Administración
- CRUD `/admin/levels` (escalones y criterios)
- CRUD `/admin/badges`
- CRUD `/admin/challenges`
- `GET/PATCH /admin/scoring-settings` (pesos y umbrales)
- `GET/PATCH /admin/commission-rules`
- `GET /admin/commissions`
- `GET /admin/reports/positioning`

### Reservas
- `POST /bookings` con `amountCop` opcional.
- Comisión al pasar a `COMPLETED`.

## Lo que falta en datos

- `provider_scores`: score, componentes, escalón, rank, calculado en.
- `provider_tier_history`: cambios de escalón con motivo y fecha.
- `v_provider_metrics`: ventas, ingresos, rating, reseñas, quejas, última venta.
- Extender `levels` con `min_score`, `criteria` y `benefits` (o tabla `tiers`).
- `scoring_config`: pesos y umbrales en `system_settings`.
- Lógica de `provider_badges` y `provider_challenge_progress`.
- Comisión y `earnings` sobre `bookings.amount_cop`.
- `success_cases`: endpoints y publicación.

## Anti-juego

- Promedio bayesiano y mínimos de reseñas/ventas.
- Una reseña por día y por reserva.
- Un prestador no puede calificarse.
- Quejas aceptadas restan; pausas/revocaciones sacan de búsqueda.
- Detección de velocidad anómala y cuentas relacionadas.
- Auditoría de cada cambio de score/escalón.

## Decisiones para el equipo

1. ¿Aprobamos los pesos 35/25/15/10/10/5?
2. ¿Aprobamos los escalones y sus requisitos?
3. ¿El Mirador exige RNT activo? (recomendado: sí).
4. ¿La comisión es 5–10% y la paga el prestador?
5. ¿Los formalizados pagan menos comisión? (recomendado: sí).
6. ¿Mostramos el score crudo o solo el escalón/badge? (recomendado: escalón).
7. ¿Mínimo de reseñas/ventas para puntuar? (recomendado: 3 y 1).
8. ¿Cada cuánto se recalcula? (eventos + job diario).

## Orden de implementación

1. `v_provider_metrics` + `provider_scores` + recálculo.
2. `GET /providers/me/positioning` y `GET /providers/me/metrics`.
3. Orden de búsqueda por escalón/score y filtro de formalización.
4. CRUD de escalones, insignias y retos + progreso.
5. `amount_cop` en reservas + comisión + `earnings`.
6. Beneficios del Mirador y caso de éxito.
7. Recordatorios basados en “qué te falta para subir”.
