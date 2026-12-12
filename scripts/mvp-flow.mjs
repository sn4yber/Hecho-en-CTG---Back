import { execFileSync } from "node:child_process";
import fs from "node:fs";

const API = process.env.API_URL ?? "http://localhost:3002";
const envText = fs.readFileSync(".env.local", "utf8");
const DB = envText.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();

if (!DB) {
  throw new Error("DATABASE_URL no está en .env.local");
}

const psql = (sql) =>
  execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-qAt"], {
    input: sql,
    encoding: "utf8",
  }).trim();

async function req(method, path, token, body) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  return { status: response.status, data };
}

let failures = 0;

function check(condition, label, detail = "") {
  if (condition) {
    console.log(`PASS  ${label}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${label}${detail ? ` -> ${detail}` : ""}`);
  }
}

function checkEq(actual, expected, label) {
  check(
    actual === expected,
    label,
    `esperado ${JSON.stringify(expected)}, recibido ${JSON.stringify(actual)}`,
  );
}

const emails = {
  host: "host.mvpflow@example.com",
  provider1: "juana.mvpflow@example.com",
  provider2: "pedro.mvpflow@example.com",
  tourist1: "tourist.mvpflow@example.com",
  tourist2: "tourist2.mvpflow@example.com",
};

const cleanupSql = `
BEGIN;
CREATE TEMP TABLE th ON COMMIT DROP AS
  SELECT h.id FROM hosts h JOIN users u ON u.id = h.user_id
   WHERE u.email LIKE '%mvpflow@example.com';
CREATE TEMP TABLE tp ON COMMIT DROP AS
  SELECT id FROM providers WHERE host_id IN (SELECT id FROM th);
CREATE TEMP TABLE tu ON COMMIT DROP AS
  SELECT id FROM users WHERE email LIKE '%mvpflow@example.com'
  UNION SELECT user_id FROM providers WHERE id IN (SELECT id FROM tp)
  UNION SELECT user_id FROM hosts WHERE id IN (SELECT id FROM th);
CREATE TEMP TABLE tg ON COMMIT DROP AS
  SELECT id FROM formalization_grants WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE tb ON COMMIT DROP AS
  SELECT id FROM bookings WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE ts ON COMMIT DROP AS
  SELECT id FROM seals WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE trnt ON COMMIT DROP AS
  SELECT id FROM rnt_records WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE tc ON COMMIT DROP AS
  SELECT id FROM conversations WHERE provider_id IN (SELECT id FROM tp);

ALTER TABLE public.reviews DISABLE TRIGGER immutable_reviews;
ALTER TABLE public.seal_events DISABLE TRIGGER immutable_seal_events;
ALTER TABLE public.provider_status_history DISABLE TRIGGER immutable_status_history;
ALTER TABLE public.data_consents DISABLE TRIGGER immutable_consents;
ALTER TABLE public.security_events DISABLE TRIGGER immutable_security_events;
ALTER TABLE public.audit_log DISABLE TRIGGER immutable_audit_log;
ALTER TABLE public.point_transactions DISABLE TRIGGER immutable_point_transactions;
ALTER TABLE public.journey_events DISABLE TRIGGER immutable_journey_events;
ALTER TABLE public.verification_events DISABLE TRIGGER immutable_verification_events;
ALTER TABLE public.provider_tier_history DISABLE TRIGGER immutable_provider_tier_history;
ALTER TABLE public.budget_movements DISABLE TRIGGER immutable_budget_movements;
ALTER TABLE public.formalization_grant_events DISABLE TRIGGER immutable_formalization_grant_events;

DELETE FROM messages WHERE conversation_id IN (SELECT id FROM tc);
DELETE FROM conversations WHERE id IN (SELECT id FROM tc);
DELETE FROM provider_services WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM budget_movements WHERE grant_id IN (SELECT id FROM tg);
DELETE FROM formalization_grant_events WHERE grant_id IN (SELECT id FROM tg);
DELETE FROM formalization_grants WHERE id IN (SELECT id FROM tg);
DELETE FROM success_cases WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM verification_events WHERE entity_id IN (SELECT id FROM trnt);
DELETE FROM rnt_records WHERE id IN (SELECT id FROM trnt);
DELETE FROM documents WHERE entity_id IN (SELECT id FROM tg) OR entity_id IN (SELECT id FROM trnt);
DELETE FROM provider_tier_history WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM journey_events WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_journey WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_training_progress WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_formalization_progress WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM point_transactions WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM domain_events WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_point_balances WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM commission_events WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM reward_redemptions WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM bookings WHERE id IN (SELECT id FROM tb);
DELETE FROM seal_events WHERE seal_id IN (SELECT id FROM ts);
DELETE FROM seals WHERE id IN (SELECT id FROM ts);
DELETE FROM reference_prices WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_invitations WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_status_history WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM providers WHERE id IN (SELECT id FROM tp);
DELETE FROM host_neighborhoods WHERE host_id IN (SELECT id FROM th);
DELETE FROM hosts WHERE id IN (SELECT id FROM th);
DELETE FROM auth_sessions;
DELETE FROM security_events;
DELETE FROM data_consents WHERE user_id IN (SELECT id FROM tu);
DELETE FROM tourists WHERE user_id IN (SELECT id FROM tu);
DELETE FROM user_roles WHERE user_id IN (SELECT id FROM tu);
DELETE FROM users WHERE id IN (SELECT id FROM tu);
DELETE FROM audit_log WHERE id > __AUDIT_BASELINE__;
DELETE FROM neighborhoods WHERE name = 'Crespo' AND city = 'Cartagena'
  AND NOT EXISTS (SELECT 1 FROM providers WHERE neighborhood_id = neighborhoods.id);
DELETE FROM service_categories WHERE name = 'Gastronomía local'
  AND NOT EXISTS (SELECT 1 FROM providers WHERE category_id = service_categories.id);
UPDATE program_budgets SET committed_cop = 0, paid_cop = 0, updated_at = now()
 WHERE code = 'PILOTO-2026';

ALTER TABLE public.reviews ENABLE TRIGGER immutable_reviews;
ALTER TABLE public.seal_events ENABLE TRIGGER immutable_seal_events;
ALTER TABLE public.provider_status_history ENABLE TRIGGER immutable_status_history;
ALTER TABLE public.data_consents ENABLE TRIGGER immutable_consents;
ALTER TABLE public.security_events ENABLE TRIGGER immutable_security_events;
ALTER TABLE public.audit_log ENABLE TRIGGER immutable_audit_log;
ALTER TABLE public.point_transactions ENABLE TRIGGER immutable_point_transactions;
ALTER TABLE public.journey_events ENABLE TRIGGER immutable_journey_events;
ALTER TABLE public.verification_events ENABLE TRIGGER immutable_verification_events;
ALTER TABLE public.provider_tier_history ENABLE TRIGGER immutable_provider_tier_history;
ALTER TABLE public.budget_movements ENABLE TRIGGER immutable_budget_movements;
ALTER TABLE public.formalization_grant_events ENABLE TRIGGER immutable_formalization_grant_events;
COMMIT;
`;

const auditBaseline = Number(psql("SELECT COALESCE(max(id), 0) FROM audit_log;"));
const cleanup = () =>
  psql(cleanupSql.replace("__AUDIT_BASELINE__", String(auditBaseline)));

try {
  // Limpieza previa por si el flujo se corrió antes.
  cleanup();

  psql(`
    INSERT INTO neighborhoods (name, city) VALUES ('Crespo', 'Cartagena')
      ON CONFLICT (city, name) DO UPDATE SET is_active = true;
    INSERT INTO service_categories (name) VALUES ('Gastronomía local')
      ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name;
  `);

  const neighborhoodId = psql(
    "SELECT id FROM neighborhoods WHERE name = 'Crespo' AND city = 'Cartagena';",
  );
  const categoryId = psql(
    "SELECT id FROM service_categories WHERE name = 'Gastronomía local';",
  );

  const host = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Host MVP Flow",
    email: emails.host,
    password: "host-clave-12345",
    role: "HOST",
    policyVersion: "2026-01",
    neighborhoodIds: [neighborhoodId],
  });
  checkEq(host.status, 201, "registro de anfitrión");
  const hostToken = host.data.accessToken;

  async function createProvider({ name, phone, businessName, email, password }) {
    const created = await req("POST", "/api/v1/hosts/me/providers", hostToken, {
      fullName: name,
      phone,
      neighborhoodId,
      categoryId,
      businessName,
      shortDescription: `Servicios de ${businessName}`,
      policyVersion: "2026-01",
      referencePrice: { amountCop: 8000 },
    });
    checkEq(created.status, 201, `anfitrión crea ${businessName}`);
    const providerId = created.data.provider.id;
    const claimToken = created.data.claim.token;

    const seal = await req(
      "POST",
      `/api/v1/providers/${providerId}/seals`,
      hostToken,
      { reason: "Aval del anfitrión" },
    );
    checkEq(seal.status, 201, `sello de ${businessName}`);

    const claimed = await req("POST", "/api/v1/auth/claim", null, {
      token: claimToken,
      email,
      password,
    });
    checkEq(claimed.status, 200, `reclamo de ${businessName}`);

    return { providerId, token: claimed.data.accessToken };
  }

  const p1 = await createProvider({
    name: "Juana MVP Flow",
    phone: "+573005551111",
    businessName: "Fritos Juana Flow",
    email: emails.provider1,
    password: "juana-clave-12345",
  });
  const p2 = await createProvider({
    name: "Pedro MVP Flow",
    phone: "+573005552222",
    businessName: "Jugos Pedro Flow",
    email: emails.provider2,
    password: "pedro-clave-12345",
  });

  const arrivalDate = new Date(Date.now() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const departureDate = new Date(Date.now() + 5 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const t1 = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Turista Uno Flow",
    email: emails.tourist1,
    password: "turista-clave-12345",
    role: "TOURIST",
    policyVersion: "2026-01",
    countryCode: "US",
    country: "Estados Unidos",
    documentType: "PASSPORT",
    documentNumber: "P1234567",
    birthDate: "1994-05-12",
    travelPurpose: "Turismo gastronómico",
    arrivalDate,
    departureDate,
    preferredLanguage: "en",
    emergencyContactName: "Mary Flow",
    emergencyContactPhone: "+12025550123",
    traceabilityConsent: true,
  });
  checkEq(t1.status, 201, "registro de turista 1 con onboarding");
  const t1Token = t1.data.accessToken;

  const t1Profile = await req("GET", "/api/v1/tourists/me", t1Token);
  checkEq(t1Profile.status, 200, "turista consulta su onboarding");
  checkEq(t1Profile.data.countryCode, "US", "onboarding guarda el país");
  checkEq(t1Profile.data.documentType, "PASSPORT", "onboarding guarda el tipo de documento");
  checkEq(t1Profile.data.onboardingComplete, true, "onboarding queda completo");
  const tourist1Id = t1Profile.data.id;

  const t1OnboardingUpdate = await req(
    "PATCH",
    "/api/v1/tourists/me",
    t1Token,
    { travelPurpose: "Gastronomía y cultura" },
  );
  checkEq(t1OnboardingUpdate.status, 200, "turista actualiza onboarding");
  checkEq(
    t1OnboardingUpdate.data.travelPurpose,
    "Gastronomía y cultura",
    "onboarding actualiza el motivo de viaje",
  );

  const t2 = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Turista Dos Flow",
    email: emails.tourist2,
    password: "turista2-clave-12345",
    role: "TOURIST",
    policyVersion: "2026-01",
  });
  checkEq(t2.status, 201, "registro de turista 2");
  const t2Token = t2.data.accessToken;

  const t2Profile = await req("GET", "/api/v1/tourists/me", t2Token);
  checkEq(t2Profile.status, 200, "turista 2 consulta su onboarding");
  checkEq(t2Profile.data.onboardingComplete, false, "turista 2 tiene onboarding pendiente");
  check(
    t2Profile.data.missingOnboardingFields.includes("countryCode"),
    "onboarding pendiente indica el país faltante",
  );

  const admin = await req("POST", "/api/v1/auth/login", null, {
    email: "admin@hacka.com",
    password: "admin123",
  });
  checkEq(admin.status, 200, "login admin");
  const adminToken = admin.data.accessToken;

  const adminTourists = await req(
    "GET",
    "/api/v1/admin/tourists?countryCode=US",
    adminToken,
  );
  checkEq(adminTourists.status, 200, "admin lista turistas por país");
  checkEq(adminTourists.data.total, 1, "admin encuentra al turista de EE. UU.");
  checkEq(
    adminTourists.data.items[0]?.displayName,
    "Turista Uno Flow",
    "lista de turistas trae el nombre",
  );

  const adminTouristDetail = await req(
    "GET",
    `/api/v1/admin/tourists/${tourist1Id}`,
    adminToken,
  );
  checkEq(adminTouristDetail.status, 200, "admin consulta el detalle del turista");
  checkEq(
    adminTouristDetail.data.documentNumber,
    "P1234567",
    "detalle de trazabilidad incluye el documento",
  );
  checkEq(
    adminTouristDetail.data.traceabilityConsentAt !== null,
    true,
    "detalle de trazabilidad incluye el consentimiento",
  );

  // Criterio 2: perfil y servicios.
  const profile = await req("GET", "/api/v1/providers/me", p1.token);
  checkEq(profile.status, 200, "prestador consulta su perfil");
  checkEq(profile.data.businessName, "Fritos Juana Flow", "perfil con nombre propio");

  const service1 = await req("POST", "/api/v1/providers/me/services", p1.token, {
    name: "Fritos de queso",
    description: "Porción de 6 unidades",
    priceCop: 8000,
    unit: "por persona",
  });
  checkEq(service1.status, 201, "prestador crea servicio 1");

  const service2 = await req("POST", "/api/v1/providers/me/services", p1.token, {
    name: "Jugo natural",
    description: "Vaso de 12 oz",
    priceCop: 5000,
    unit: "por persona",
  });
  checkEq(service2.status, 201, "prestador crea servicio 2");

  const myServices = await req("GET", "/api/v1/providers/me/services", p1.token);
  checkEq(myServices.status, 200, "prestador lista sus servicios");
  checkEq(myServices.data.length, 2, "prestador ve 2 servicios");

  const publicServices = await req(
    "GET",
    `/api/v1/providers/${p1.providerId}/services`,
    null,
  );
  checkEq(publicServices.status, 200, "servicios públicos del prestador");
  checkEq(publicServices.data.services.length, 2, "público ve 2 servicios");

  // Criterio 1 y 3: conversación turista-prestador.
  const conv = await req("POST", "/api/v1/conversations", t1Token, {
    providerId: p1.providerId,
  });
  checkEq(conv.status, 201, "turista abre conversación");
  const convId = conv.data.conversation.id;
  checkEq(conv.data.conversation.providerId, p1.providerId, "conversación ligada al prestador");
  check(
    typeof conv.data.conversation.touristId === "string" &&
      conv.data.conversation.touristId.length > 0,
    "conversación ligada al turista",
  );

  const msg1 = await req(
    "POST",
    `/api/v1/conversations/${convId}/messages`,
    t1Token,
    { content: "Hola, llego a las 3. ¿Tienes espacio?" },
  );
  checkEq(msg1.status, 201, "turista envía mensaje");

  const msg2 = await req(
    "POST",
    `/api/v1/conversations/${convId}/messages`,
    p1.token,
    { content: "Hola, sí tengo espacio. Te espero." },
  );
  checkEq(msg2.status, 201, "prestador responde mensaje");

  const touristConvs = await req("GET", "/api/v1/conversations/me", t1Token);
  checkEq(touristConvs.status, 200, "turista lista conversaciones");
  checkEq(touristConvs.data.total, 1, "turista ve su conversación");

  const providerConvs = await req(
    "GET",
    "/api/v1/providers/me/conversations",
    p1.token,
  );
  checkEq(providerConvs.status, 200, "prestador lista conversaciones");
  checkEq(providerConvs.data.total, 1, "prestador ve su conversación");

  const messages = await req(
    "GET",
    `/api/v1/conversations/${convId}/messages`,
    t1Token,
  );
  checkEq(messages.status, 200, "participantes leen mensajes");
  checkEq(messages.data.total, 2, "conversación tiene 2 mensajes");

  // Criterio 4: puntos automáticos por eventos.
  const afterInquiry = await req("GET", "/api/v1/providers/me/points", p1.token);
  checkEq(afterInquiry.data.balance, 10, "primera respuesta otorga 10 puntos");

  const future = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const bookingIds = [];
  for (let index = 1; index <= 3; index += 1) {
    const booking = await req("POST", "/api/v1/bookings", t1Token, {
      providerId: p1.providerId,
      requestedFor: future,
      peopleCount: 2,
      amountCop: 16000,
    });
    checkEq(booking.status, 201, `turista crea reserva ${index}`);
    checkEq(booking.data.providerId, p1.providerId, `reserva ${index} ligada al prestador`);
    check(
      typeof booking.data.touristId === "string" && booking.data.touristId.length > 0,
      `reserva ${index} ligada al turista`,
    );
    bookingIds.push(booking.data.id);
    checkEq(booking.data.platformFeeCop > 0, true, `reserva ${index} genera tarifa`);
    check(booking.data.oneTimeCode, `reserva ${index} genera código`);

    const paid = await req(
      "POST",
      `/api/v1/bookings/${booking.data.id}/pay-fee`,
      t1Token,
    );
    checkEq(paid.status, 200, `turista paga tarifa de reserva ${index}`);

    const confirmed = await req(
      "PATCH",
      `/api/v1/bookings/${booking.data.id}/status`,
      p1.token,
      { status: "CONFIRMED" },
    );
    checkEq(confirmed.status, 200, `prestador confirma reserva ${index}`);

    const touristConfirmed = await req(
      "POST",
      `/api/v1/bookings/${booking.data.id}/confirm`,
      t1Token,
      {},
    );
    checkEq(touristConfirmed.status, 200, `turista confirma realización ${index}`);

    const completed = await req(
      "PATCH",
      `/api/v1/bookings/${booking.data.id}/status`,
      p1.token,
      { status: "COMPLETED" },
    );
    checkEq(completed.status, 200, `prestador completa reserva ${index}`);
  }

  const afterBookings = await req("GET", "/api/v1/providers/me/points", p1.token);
  checkEq(afterBookings.data.balance, 430, "3 reservas generan 420 puntos");

  const training = await req("GET", "/api/v1/providers/me/training", p1.token);
  checkEq(training.status, 200, "prestador consulta capacitación");
  for (const trainingModule of training.data.modules) {
    const done = await req(
      "PATCH",
      `/api/v1/providers/me/training/${trainingModule.id}`,
      p1.token,
      { status: "DONE" },
    );
    checkEq(done.status, 200, `módulo ${trainingModule.code} completado`);
  }

  const afterTraining = await req(
    "GET",
    "/api/v1/providers/me/points",
    p1.token,
  );
  checkEq(afterTraining.data.balance, 830, "capacitación suma 400 puntos");

  // Criterio 5: no duplicar puntos.
  const msg3 = await req(
    "POST",
    `/api/v1/conversations/${convId}/messages`,
    p1.token,
    { content: "Cualquier cosa me avisas." },
  );
  checkEq(msg3.status, 201, "prestador envía segundo mensaje");

  const duplicateComplete = await req(
    "PATCH",
    `/api/v1/bookings/${bookingIds[0]}/status`,
    p1.token,
    { status: "COMPLETED" },
  );
  checkEq(duplicateComplete.status, 409, "no se puede completar dos veces la misma reserva");

  const afterDuplicate = await req(
    "GET",
    "/api/v1/providers/me/points",
    p1.token,
  );
  checkEq(afterDuplicate.data.balance, 830, "eventos repetidos no duplican puntos");

  const inquiryCount = psql(
    `SELECT count(*) FROM point_transactions
      WHERE event_type = 'INQUIRY_ANSWERED' AND reference_id = '${convId}';`,
  );
  checkEq(inquiryCount, "1", "un solo evento INQUIRY_ANSWERED en el libro");

  const completedCount = psql(
    `SELECT count(*) FROM point_transactions
      WHERE event_type = 'BOOKING_COMPLETED'
        AND reference_id IN ('${bookingIds.join("','")}');`,
  );
  checkEq(completedCount, "3", "tres eventos BOOKING_COMPLETED, uno por reserva");

  // Criterio 6: saldo y movimientos.
  const points = await req("GET", "/api/v1/providers/me/points", p1.token);
  checkEq(points.data.balance, 830, "prestador consulta saldo");
  const transactions = await req(
    "GET",
    "/api/v1/providers/me/points/transactions?limit=100",
    p1.token,
  );
  checkEq(transactions.status, 200, "prestador consulta movimientos");
  checkEq(transactions.data.total, 10, "libro tiene 10 movimientos");
  const sum = transactions.data.items.reduce((acc, item) => acc + item.points, 0);
  checkEq(sum, 830, "movimientos reconstruyen el saldo");

  // Criterio 7: elegibilidad del bono.
  const eligibility = await req(
    "GET",
    "/api/v1/providers/me/formalization/grant",
    p1.token,
  );
  checkEq(eligibility.status, 200, "prestador consulta bono");
  checkEq(eligibility.data.eligibility.eligible, true, "prestador cumple requisitos del bono");
  checkEq(
    eligibility.data.eligibility.criteria.completedBookings,
    3,
    "elegibilidad cuenta 3 servicios",
  );
  checkEq(
    eligibility.data.eligibility.criteria.pointsBalance,
    830,
    "elegibilidad ve 830 puntos",
  );

  // Criterio 8 y 9: solicitud, aprobación, pago y auditoría.
  const grant = await req(
    "POST",
    "/api/v1/providers/me/formalization/grant",
    p1.token,
    {
      notes: "Quiero formalizarme",
      documents: [
        {
          storageKey: "test/mvpflow-grant.pdf",
          fileName: "soporte.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1200,
        },
      ],
    },
  );
  checkEq(grant.status, 201, "prestador solicita bono");
  const grantId = grant.data.id;
  checkEq(grant.data.status, "SUBMITTED", "bono inicia en SUBMITTED");
  checkEq(grant.data.pointsUsed, 500, "bono reserva 500 puntos");

  const underReview = await req(
    "PATCH",
    `/api/v1/admin/formalization/grants/${grantId}`,
    adminToken,
    { status: "UNDER_REVIEW", notes: "Documentos recibidos" },
  );
  checkEq(underReview.status, 200, "admin pone bono en revisión");

  const approved = await req(
    "PATCH",
    `/api/v1/admin/formalization/grants/${grantId}`,
    adminToken,
    { status: "APPROVED", notes: "Cumple requisitos" },
  );
  checkEq(approved.status, 200, "admin aprueba bono");
  checkEq(approved.data.status, "APPROVED", "bono aprobado");

  const afterApproval = await req(
    "GET",
    "/api/v1/providers/me/points",
    p1.token,
  );
  checkEq(afterApproval.data.balance, 330, "aprobación descuenta 500 puntos");

  const paid = await req(
    "PATCH",
    `/api/v1/admin/formalization/grants/${grantId}`,
    adminToken,
    { status: "PAID", notes: "Transferencia realizada" },
  );
  checkEq(paid.status, 200, "admin paga bono");

  const closed = await req(
    "PATCH",
    `/api/v1/admin/formalization/grants/${grantId}`,
    adminToken,
    { status: "CLOSED", notes: "Comprobante cargado" },
  );
  checkEq(closed.status, 200, "admin cierra bono");
  checkEq(closed.data.status, "CLOSED", "bono cerrado");

  const secondGrant = await req(
    "POST",
    "/api/v1/providers/me/formalization/grant",
    p1.token,
    { notes: "Quiero otro bono" },
  );
  checkEq(secondGrant.status, 409, "prestador no puede pedir dos bonos");

  const grantRows = psql(
    `SELECT count(*) FROM formalization_grants
      WHERE provider_id = '${p1.providerId}'
        AND status IN ('APPROVED', 'PAID', 'CLOSED');`,
  );
  checkEq(grantRows, "1", "solo existe un bono aprobado/pagado/cerrado");

  const grantEvents = psql(
    `SELECT count(*) FROM formalization_grant_events WHERE grant_id = '${grantId}';`,
  );
  checkEq(grantEvents, "5", "el bono tiene 5 eventos de decisión");

  const grantAudit = psql(
    `SELECT count(*) FROM audit_log
      WHERE table_name = 'formalization_grants' AND record_id = '${grantId}';`,
  );
  check(Number(grantAudit) >= 4, "la aprobación y ejecución están auditadas");

  const budgetMovements = psql(
    `SELECT count(*) FROM budget_movements WHERE grant_id = '${grantId}';`,
  );
  checkEq(budgetMovements, "2", "presupuesto reservado y pagado");

  const budget = psql(
    `SELECT committed_cop || '|' || paid_cop FROM program_budgets WHERE code = 'PILOTO-2026';`,
  );
  checkEq(budget, "0.00|150000.00", "presupuesto consistente después del pago");

  // Criterio 10: aislamiento entre usuarios.
  const t2Read = await req(
    "GET",
    `/api/v1/conversations/${convId}/messages`,
    t2Token,
  );
  checkEq(t2Read.status, 404, "otro turista no puede leer la conversación");

  const p2Write = await req(
    "POST",
    `/api/v1/conversations/${convId}/messages`,
    p2.token,
    { content: "Mensaje intruso" },
  );
  checkEq(p2Write.status, 404, "otro prestador no puede escribir en la conversación");

  const p2UpdateService = await req(
    "PATCH",
    `/api/v1/providers/me/services/${service1.data.id}`,
    p2.token,
    { priceCop: 1 },
  );
  checkEq(p2UpdateService.status, 404, "otro prestador no puede editar un servicio ajeno");

  const t1Admin = await req(
    "GET",
    "/api/v1/admin/formalization/grants",
    t1Token,
  );
  checkEq(t1Admin.status, 403, "turista no accede a endpoints de admin");

  const t2AdminTourists = await req(
    "GET",
    "/api/v1/admin/tourists",
    t2Token,
  );
  checkEq(t2AdminTourists.status, 403, "turista no accede a la trazabilidad de otros");

  const t1Points = await req("GET", "/api/v1/providers/me/points", t1Token);
  checkEq(t1Points.status, 403, "turista no accede a datos de prestador");

  const p1TouristConvs = await req(
    "GET",
    "/api/v1/conversations/me",
    p1.token,
  );
  checkEq(p1TouristConvs.status, 403, "prestador no accede a la bandeja de turista");

  const t2Convs = await req("GET", "/api/v1/conversations/me", t2Token);
  checkEq(t2Convs.data.total, 0, "turista 2 no ve conversaciones ajenas");

  const t2Bookings = await req("GET", "/api/v1/bookings/me", t2Token);
  checkEq(t2Bookings.data.total, 0, "turista 2 no ve reservas ajenas");

  const p2Bookings = await req(
    "GET",
    "/api/v1/providers/me/bookings",
    p2.token,
  );
  checkEq(p2Bookings.data.total, 0, "prestador 2 no ve reservas ajenas");

  console.log("");
  if (failures === 0) {
    console.log("RESULTADO: flujo MVP OK (0 fallos)");
  } else {
    console.error(`RESULTADO: ${failures} fallo(s)`);
    process.exitCode = 1;
  }
} finally {
  cleanup();
}
