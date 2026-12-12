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
  const isForm = body instanceof FormData;
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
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
  host: "host.priceflow@example.com",
  provider: "juana.priceflow@example.com",
  tourist1: "tourist.priceflow@example.com",
  tourist2: "tourist2.priceflow@example.com",
};

const auditBaseline = Number(psql("SELECT COALESCE(max(id), 0) FROM audit_log;"));

const cleanupSql = `
BEGIN;
CREATE TEMP TABLE th ON COMMIT DROP AS
  SELECT h.id FROM hosts h JOIN users u ON u.id = h.user_id
   WHERE u.email LIKE '%priceflow@example.com';
CREATE TEMP TABLE tp ON COMMIT DROP AS
  SELECT id FROM providers WHERE host_id IN (SELECT id FROM th);
CREATE TEMP TABLE tu ON COMMIT DROP AS
  SELECT id FROM users WHERE email LIKE '%priceflow@example.com'
  UNION SELECT user_id FROM providers WHERE id IN (SELECT id FROM tp)
  UNION SELECT user_id FROM hosts WHERE id IN (SELECT id FROM th);
CREATE TEMP TABLE ts ON COMMIT DROP AS
  SELECT id FROM seals WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE tb ON COMMIT DROP AS
  SELECT id FROM bookings WHERE provider_id IN (SELECT id FROM tp);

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

DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE provider_id IN (SELECT id FROM tp));
DELETE FROM conversations WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_availability WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_blackout_dates WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_services WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM media WHERE owner_user_id IN (SELECT id FROM tu);
DELETE FROM commission_events WHERE booking_id IN (SELECT id FROM tb);
DELETE FROM point_transactions WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM domain_events WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_point_balances WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM bookings WHERE id IN (SELECT id FROM tb);
DELETE FROM seal_events WHERE seal_id IN (SELECT id FROM ts);
DELETE FROM seals WHERE id IN (SELECT id FROM ts);
DELETE FROM reference_prices WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_status_history WHERE provider_id IN (SELECT id FROM tp);
DELETE FROM provider_invitations WHERE provider_id IN (SELECT id FROM tp);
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
COMMIT;
`;

const cleanup = () =>
  psql(cleanupSql.replace("__BASELINE__", String(auditBaseline)));

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

function fileForm(entityType, entityId) {
  const form = new FormData();
  form.append("file", new Blob([tinyPng], { type: "image/png" }), "test.png");
  form.append("entityType", entityType);
  if (entityId) form.append("entityId", entityId);
  return form;
}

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
    fullName: "Host Price Flow",
    email: emails.host,
    password: "host-clave-12345",
    role: "HOST",
    policyVersion: "2026-01",
    neighborhoodIds: [neighborhoodId],
  });
  checkEq(host.status, 201, "registro de anfitrión");
  const hostToken = host.data.accessToken;

  const provider = await req("POST", "/api/v1/hosts/me/providers", hostToken, {
    fullName: "Juana Price Flow",
    phone: "+573005554444",
    neighborhoodId,
    categoryId,
    businessName: "Fritos Price Flow",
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

  const claimed = await req("POST", "/api/v1/auth/claim", null, {
    token: provider.data.claim.token,
    email: emails.provider,
    password: "juana-clave-12345",
  });
  checkEq(claimed.status, 200, "prestador reclama cuenta");
  const providerToken = claimed.data.accessToken;

  const tokenByKey = {};
  for (const [key, email] of [
    ["tourist1", emails.tourist1],
    ["tourist2", emails.tourist2],
  ]) {
    const created = await req("POST", "/api/v1/auth/register", null, {
      fullName: `Turista ${key} Price`,
      email,
      password: "turista-clave-12345",
      role: "TOURIST",
      policyVersion: "2026-01",
    });
    checkEq(created.status, 201, `registro ${key}`);
    tokenByKey[key] = created.data.accessToken;
  }
  const touristToken = tokenByKey.tourist1;
  const tourist2Token = tokenByKey.tourist2;

  const admin = await req("POST", "/api/v1/auth/login", null, {
    email: "admin@hacka.com",
    password: "admin123",
  });
  checkEq(admin.status, 200, "login admin");
  const adminToken = admin.data.accessToken;

  const service = await req("POST", "/api/v1/providers/me/services", providerToken, {
    name: "Fritos de queso",
    description: "Porción de 6 unidades",
    priceCop: 8000,
    unit: "por persona",
    priceIncludes: "6 fritos y salsa",
    priceExcludes: "Bebidas y propina",
    durationMinutes: 20,
    priceNotes: "Precio por persona",
  });
  checkEq(service.status, 201, "prestador crea servicio con condiciones");
  checkEq(service.data.priceIncludes, "6 fritos y salsa", "servicio incluye");
  checkEq(service.data.priceExcludes, "Bebidas y propina", "servicio excluye");
  checkEq(service.data.durationMinutes, 20, "servicio tiene duración");

  const priceList = await req(
    "POST",
    "/api/v1/media",
    providerToken,
    fileForm("PROVIDER_PRICE_LIST"),
  );
  checkEq(priceList.status, 201, "prestador sube lista de precios");
  const priceListId = priceList.data.id;

  const profile = await req("GET", "/api/v1/providers/me", providerToken);
  checkEq(profile.data.priceListUrl, `/api/v1/media/${priceListId}`, "perfil incluye lista");

  const publicDetail = await req("GET", `/api/v1/providers/${providerId}`, null);
  checkEq(publicDetail.data.provider.priceListUrl, `/api/v1/media/${priceListId}`, "detalle incluye lista");
  checkEq(publicDetail.data.services[0]?.priceIncludes, "6 fritos y salsa", "detalle incluye condiciones");

  const priceListGet = await fetch(`${API}/api/v1/media/${priceListId}`);
  checkEq(priceListGet.status, 200, "lista de precios pública");

  const booking = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    peopleCount: 2,
    amountCop: 16000,
  });
  checkEq(booking.status, 201, "reserva con monto cotizado");
  const bookingId = booking.data.id;
  checkEq(booking.data.amountCop, 16000, "reserva guarda cotización");
  checkEq(booking.data.platformFeeCop, 1600, "reserva cobra 10% de tarifa");
  checkEq(booking.data.remainingAmountCop, 16000, "saldo en sitio es 100% del prestador");
  checkEq(booking.data.finalAmountCop, null, "monto final inicia vacío");

  const payFee = await req(
    "POST",
    `/api/v1/bookings/${bookingId}/pay-fee`,
    touristToken,
  );
  checkEq(payFee.status, 200, "turista paga tarifa de reserva");
  checkEq(payFee.data.feeStatus, "FEE_PAID", "tarifa queda pagada");

  const confirm = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/status`,
    providerToken,
    { status: "CONFIRMED" },
  );
  checkEq(confirm.status, 200, "prestador confirma reserva");

  const touristConfirm = await req(
    "POST",
    `/api/v1/bookings/${bookingId}/confirm`,
    touristToken,
  );
  checkEq(touristConfirm.status, 200, "turista confirma realización");

  const finalAmount = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/final-amount`,
    providerToken,
    { finalAmountCop: 20000 },
  );
  checkEq(finalAmount.status, 200, "prestador define monto final");
  checkEq(finalAmount.data.finalAmountCop, 20000, "monto final guardado");
  checkEq(finalAmount.data.amountConfirmedAt, null, "monto final pendiente de confirmar");

  const completeWithoutConfirm = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/status`,
    providerToken,
    { status: "COMPLETED" },
  );
  checkEq(completeWithoutConfirm.status, 409, "no completa sin confirmar monto");

  const confirmAmount = await req(
    "POST",
    `/api/v1/bookings/${bookingId}/confirm-amount`,
    touristToken,
  );
  checkEq(confirmAmount.status, 200, "turista confirma monto final");
  check(confirmAmount.data.amountConfirmedAt !== null, "confirmación de monto guardada");

  const complete = await req(
    "PATCH",
    `/api/v1/bookings/${bookingId}/status`,
    providerToken,
    { status: "COMPLETED" },
  );
  checkEq(complete.status, 200, "prestador completa reserva");
  checkEq(complete.data.finalAmountCop, 20000, "reserva conserva monto final");

  const commission = psql(
    `SELECT count(*) FROM commission_events WHERE booking_id = '${bookingId}';`,
  );
  checkEq(commission, "0", "no se genera comisión al prestador");

  const earnings = await req("GET", "/api/v1/providers/me/earnings", providerToken);
  checkEq(earnings.data.grossCop, 20000, "earnings usa monto final");
  checkEq(earnings.data.commissionCop, 0, "earnings sin comisión al prestador");

  const receipt = await req(
    "POST",
    "/api/v1/media",
    providerToken,
    fileForm("BOOKING_RECEIPT", bookingId),
  );
  checkEq(receipt.status, 201, "prestador sube comprobante");
  const receiptId = receipt.data.id;

  const bookings = await req("GET", "/api/v1/bookings/me", touristToken);
  checkEq(bookings.data.items[0]?.receiptUrl, `/api/v1/media/${receiptId}`, "reserva incluye comprobante");

  const receiptAsTourist = await fetch(`${API}/api/v1/media/${receiptId}`, {
    headers: { Authorization: `Bearer ${touristToken}` },
  });
  checkEq(receiptAsTourist.status, 200, "turista ve su comprobante");

  const receiptAsOther = await fetch(`${API}/api/v1/media/${receiptId}`, {
    headers: { Authorization: `Bearer ${tourist2Token}` },
  });
  checkEq(receiptAsOther.status, 404, "otro turista no ve el comprobante");

  const receiptAnonymous = await fetch(`${API}/api/v1/media/${receiptId}`);
  checkEq(receiptAnonymous.status, 404, "anónimo no ve el comprobante");

  const receiptAsAdmin = await fetch(`${API}/api/v1/media/${receiptId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  checkEq(receiptAsAdmin.status, 200, "admin ve el comprobante");

  // Segundo caso: monto final igual al cotizado no exige confirmación.
  const booking2 = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
    peopleCount: 2,
    amountCop: 16000,
  });
  const booking2Id = booking2.data.id;
  await req("POST", `/api/v1/bookings/${booking2Id}/pay-fee`, touristToken);
  await req("PATCH", `/api/v1/bookings/${booking2Id}/status`, providerToken, {
    status: "CONFIRMED",
  });
  await req("POST", `/api/v1/bookings/${booking2Id}/confirm`, touristToken);
  await req("PATCH", `/api/v1/bookings/${booking2Id}/final-amount`, providerToken, {
    finalAmountCop: 16000,
  });
  const complete2 = await req(
    "PATCH",
    `/api/v1/bookings/${booking2Id}/status`,
    providerToken,
    { status: "COMPLETED" },
  );
  checkEq(complete2.status, 200, "monto igual no exige confirmación extra");

  console.log("");
  if (failures === 0) console.log("RESULTADO: transparencia de precio OK (0 fallos)");
  else {
    console.error(`RESULTADO: ${failures} fallo(s)`);
    process.exitCode = 1;
  }
} finally {
  cleanup();
}
