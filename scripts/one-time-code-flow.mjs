import { execFileSync } from "node:child_process";
import fs from "node:fs";

const API = process.env.API_URL ?? "http://localhost:3002";
const envText = fs.readFileSync(".env.local", "utf8");
const DB = envText.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();
if (!DB) throw new Error("DATABASE_URL no está en .env.local");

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
  if (condition) console.log(`PASS  ${label}`);
  else {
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
  host: "host.otcflow@example.com",
  provider: "juana.otcflow@example.com",
  tourist: "tourist.otcflow@example.com",
};

const auditBaseline = Number(psql("SELECT COALESCE(max(id), 0) FROM audit_log;"));

const cleanupSql = `
BEGIN;
CREATE TEMP TABLE th ON COMMIT DROP AS
  SELECT h.id FROM hosts h JOIN users u ON u.id = h.user_id
   WHERE u.email LIKE '%otcflow@example.com';
CREATE TEMP TABLE tp ON COMMIT DROP AS
  SELECT id FROM providers WHERE host_id IN (SELECT id FROM th);
CREATE TEMP TABLE tu ON COMMIT DROP AS
  SELECT id FROM users WHERE email LIKE '%otcflow@example.com'
  UNION SELECT user_id FROM providers WHERE id IN (SELECT id FROM tp)
  UNION SELECT user_id FROM hosts WHERE id IN (SELECT id FROM th);
CREATE TEMP TABLE ts ON COMMIT DROP AS
  SELECT id FROM seals WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE tb ON COMMIT DROP AS
  SELECT id FROM bookings WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE tc ON COMMIT DROP AS
  SELECT id FROM complaints WHERE seal_id IN (SELECT id FROM ts);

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
ALTER TABLE public.formalization_fund_ledger DISABLE TRIGGER immutable_formalization_fund_ledger;

DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE provider_id IN (SELECT id FROM tp));
DELETE FROM conversations WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_availability WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_blackout_dates WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_services WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM media WHERE owner_user_id IN (SELECT id FROM tu);
DELETE FROM one_time_codes WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM booking_fee_breakdown WHERE booking_id IN (SELECT id FROM tb);
DELETE FROM commission_events WHERE booking_id IN (SELECT id FROM tb);
DELETE FROM point_transactions WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM domain_events WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_point_balances WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM complaints WHERE id IN (SELECT id FROM tc);
DELETE FROM reviews WHERE seal_id IN (SELECT id FROM ts);
DELETE FROM bookings WHERE id IN (SELECT id FROM tb);
DELETE FROM seal_appeals WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM seal_events WHERE seal_id IN (SELECT id FROM ts);
DELETE FROM seals WHERE id IN (SELECT id FROM ts);
DELETE FROM reference_prices WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_status_history WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_invitations WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_training_progress WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM providers WHERE id IN (SELECT id FROM tp);
DELETE FROM host_neighborhoods WHERE host_id IN (SELECT id FROM th);
DELETE FROM hosts WHERE id IN (SELECT id FROM th);
DELETE FROM auth_sessions;
DELETE FROM security_events;
DELETE FROM data_consents WHERE user_id IN (SELECT id FROM tu);
DELETE FROM tourists WHERE user_id IN (SELECT id FROM tu);
DELETE FROM user_roles WHERE user_id IN (SELECT id FROM tu);
DELETE FROM users WHERE id IN (SELECT id FROM tu);
DELETE FROM audit_log WHERE id > __BASELINE__;
DELETE FROM neighborhoods WHERE name = 'Crespo' AND city = 'Cartagena'
  AND NOT EXISTS (SELECT 1 FROM providers WHERE neighborhood_id = neighborhoods.id);
DELETE FROM service_categories WHERE name = 'Gastronomía local'
  AND NOT EXISTS (SELECT 1 FROM providers WHERE category_id = service_categories.id);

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
ALTER TABLE public.formalization_fund_ledger ENABLE TRIGGER immutable_formalization_fund_ledger;
COMMIT;
`;

const cleanup = () =>
  psql(cleanupSql.replace("__BASELINE__", String(auditBaseline)));

try {
  cleanup();
  psql(`
    INSERT INTO neighborhoods (name, city) VALUES ('Crespo', 'Cartagena')
      ON CONFLICT (city, name) DO UPDATE SET is_active = true;
    INSERT INTO service_categories (name) VALUES ('Gastronomía local')
      ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name;
  `);
  const neighborhoodId = psql("SELECT id FROM neighborhoods WHERE name='Crespo'");
  const categoryId = psql("SELECT id FROM service_categories WHERE name='Gastronomía local'");

  const host = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Host OTC Flow",
    email: emails.host,
    password: "host-clave-12345",
    role: "HOST",
    policyVersion: "2026-01",
    neighborhoodIds: [neighborhoodId],
  });
  checkEq(host.status, 201, "registro de anfitrión");
  const hostToken = host.data.accessToken;

  const provider = await req("POST", "/api/v1/hosts/me/providers", hostToken, {
    fullName: "Juana OTC Flow",
    phone: "+573005553333",
    neighborhoodId,
    categoryId,
    businessName: "Fritos OTC Flow",
    shortDescription: "Fritos de Crespo",
    policyVersion: "2026-01",
    referencePrice: { amountCop: 8000 },
  });
  checkEq(provider.status, 201, "anfitrión crea prestador");
  const providerId = provider.data.provider.id;

  const seal = await req("POST", `/api/v1/providers/${providerId}/seals`, hostToken, {
    reason: "Aval",
  });
  checkEq(seal.status, 201, "sello activo");
  const shortCode = seal.data.shortCode;

  const claimed = await req("POST", "/api/v1/auth/claim", null, {
    token: provider.data.claim.token,
    email: emails.provider,
    password: "juana-clave-12345",
  });
  checkEq(claimed.status, 200, "prestador reclama cuenta");
  const providerToken = claimed.data.accessToken;

  const tourist = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Turista OTC Flow",
    email: emails.tourist,
    password: "turista-clave-12345",
    role: "TOURIST",
    policyVersion: "2026-01",
  });
  checkEq(tourist.status, 201, "registro de turista");
  const touristToken = tourist.data.accessToken;

  const admin = await req("POST", "/api/v1/auth/login", null, {
    email: "admin@hacka.com",
    password: "admin123",
  });
  checkEq(admin.status, 200, "login admin");
  const adminToken = admin.data.accessToken;

  const publicDetail = await req("GET", `/api/v1/providers/${providerId}`, null);
  checkEq(publicDetail.status, 200, "detalle público");
  checkEq(publicDetail.data.provider.presentedBy, "Host OTC Flow", "presentedBy");
  checkEq(publicDetail.data.provider.tipVoluntary, true, "propina voluntaria");
  checkEq(publicDetail.data.provider.level, "RECONOCIDO", "nivel inicial");
  check(publicDetail.data.zonePriceRange !== undefined, "rango de zona presente");

  const feeConfig = await req("GET", "/api/v1/platform-fee-config", null);
  checkEq(feeConfig.status, 200, "configuración pública de tarifa");
  checkEq(feeConfig.data.feeRate, 0.1, "tarifa 10%");

  const booking = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    peopleCount: 2,
    providerPriceCop: 16000,
  });
  checkEq(booking.status, 201, "reserva con precio del prestador");
  const bookingId = booking.data.id;
  checkEq(booking.data.platformFeeCop, 1600, "tarifa de plataforma 10%");
  checkEq(booking.data.remainingAmountCop, 16000, "saldo en sitio 100%");
  check(booking.data.oneTimeCode, "reserva genera código de un solo uso");
  const bookingCode = booking.data.oneTimeCode;

  const paid = await req("POST", `/api/v1/bookings/${bookingId}/pay-fee`, touristToken);
  checkEq(paid.status, 200, "pago simulado de tarifa");
  checkEq(paid.data.feeStatus, "FEE_PAID", "estado FEE_PAID");

  const providerConfirm = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/status`,
    providerToken,
    { status: "CONFIRMED" },
  );
  checkEq(providerConfirm.status, 200, "prestador confirma reserva");

  const touristConfirm = await req(
    "POST",
    `/api/v1/bookings/${bookingId}/confirm`,
    touristToken,
  );
  checkEq(touristConfirm.status, 200, "turista confirma realización");

  const complete = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/status`,
    providerToken,
    { status: "COMPLETED" },
  );
  checkEq(complete.status, 200, "prestador completa reserva");

  const review = await req("POST", "/api/v1/reviews", null, {
    shortCode,
    oneTimeCode: bookingCode,
    guestSessionId: "demo-device-001",
    rating: 5,
    chargedAsPublished: true,
    comment: "Todo claro y al precio publicado",
  });
  checkEq(review.status, 201, "reseña anónima con código");
  checkEq(review.data.priceReportCreated, false, "sin reporte cuando cobró bien");

  const reuse = await req("POST", "/api/v1/reviews", null, {
    shortCode,
    oneTimeCode: bookingCode,
    guestSessionId: "demo-device-002",
    rating: 1,
    chargedAsPublished: false,
  });
  checkEq(reuse.status, 409, "código usado no se reutiliza");

  const walkIn1 = await req(
    "POST",
    "/api/v1/providers/me/one-time-codes",
    providerToken,
  );
  checkEq(walkIn1.status, 201, "prestador genera código walk-in 1");

  const complaint1 = await req("POST", "/api/v1/complaints", null, {
    shortCode,
    oneTimeCode: walkIn1.data.code,
    category: "PRICE_ABUSE",
    guestSessionId: "demo-device-101",
    description: "Me cobraron más de lo publicado en el cartel.",
  });
  checkEq(complaint1.status, 201, "reporte anónimo verificado 1");
  checkEq(complaint1.data.verifiedPurchase, true, "reporte verificado");
  checkEq(complaint1.data.weight, "HIGH", "reporte con peso alto");

  const walkIn2 = await req(
    "POST",
    "/api/v1/providers/me/one-time-codes",
    providerToken,
  );
  checkEq(walkIn2.status, 201, "prestador genera código walk-in 2");

  const complaint2 = await req("POST", "/api/v1/complaints", null, {
    shortCode,
    oneTimeCode: walkIn2.data.code,
    category: "PRICE_ABUSE",
    guestSessionId: "demo-device-102",
    description: "Cobro distinto al precio que estaba publicado.",
  });
  checkEq(complaint2.status, 201, "reporte anónimo verificado 2");

  const reply = await req(
    "POST",
    `/api/v1/providers/me/complaints/${complaint1.data.id}/reply`,
    providerToken,
    { reply: "El precio publicado incluía el adicional." },
  );
  checkEq(reply.status, 200, "prestador responde reporte");
  checkEq(reply.data.providerReply.length > 0, true, "réplica guardada");

  const resolve1 = await req(
    "PATCH",
    `/api/v1/admin/complaints/${complaint1.data.id}`,
    adminToken,
    { status: "UPHELD", resolutionNote: "Se verificó el cobro" },
  );
  checkEq(resolve1.status, 200, "admin confirma reporte 1");

  const activeAfterOne = await req("GET", `/api/v1/providers/${providerId}`, null);
  checkEq(activeAfterOne.status, 200, "sello sigue activo con un reporte");

  const resolve2 = await req(
    "PATCH",
    `/api/v1/admin/complaints/${complaint2.data.id}`,
    adminToken,
    { status: "UPHELD", resolutionNote: "Segundo cobro verificado" },
  );
  checkEq(resolve2.status, 200, "admin confirma reporte 2");

  const afterTwo = await req("GET", `/api/v1/providers/${providerId}`, null);
  checkEq(afterTwo.status, 404, "sello pausado tras dos reportes verificados");

  console.log("");
  if (failures === 0) console.log("RESULTADO: tarifa, códigos y reportes OK (0 fallos)");
  else {
    console.error(`RESULTADO: ${failures} fallo(s)`);
    process.exitCode = 1;
  }
} finally {
  cleanup();
}
