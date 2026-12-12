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
  host: "host.mediaflow@example.com",
  provider: "juana.mediaflow@example.com",
  tourist: "tourist.mediaflow@example.com",
};

const auditBaseline = Number(psql("SELECT COALESCE(max(id), 0) FROM audit_log;"));

const cleanupSql = `
BEGIN;
CREATE TEMP TABLE th ON COMMIT DROP AS
  SELECT h.id FROM hosts h JOIN users u ON u.id = h.user_id
   WHERE u.email LIKE '%mediaflow@example.com';
CREATE TEMP TABLE tp ON COMMIT DROP AS
  SELECT id FROM providers WHERE host_id IN (SELECT id FROM th);
CREATE TEMP TABLE tu ON COMMIT DROP AS
  SELECT id FROM users WHERE email LIKE '%mediaflow@example.com'
  UNION SELECT user_id FROM providers WHERE id IN (SELECT id FROM tp)
  UNION SELECT user_id FROM hosts WHERE id IN (SELECT id FROM th);
CREATE TEMP TABLE tb ON COMMIT DROP AS
  SELECT id FROM bookings WHERE provider_id IN (SELECT id FROM tp);
CREATE TEMP TABLE ts ON COMMIT DROP AS
  SELECT id FROM seals WHERE provider_id IN (SELECT id FROM tp);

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

function imageForm(entityType, entityId) {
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
    fullName: "Host Media Flow",
    email: emails.host,
    password: "host-clave-12345",
    role: "HOST",
    policyVersion: "2026-01",
    neighborhoodIds: [neighborhoodId],
  });
  checkEq(host.status, 201, "registro de anfitrión");
  const hostToken = host.data.accessToken;

  const created = await req("POST", "/api/v1/hosts/me/providers", hostToken, {
    fullName: "Juana Media Flow",
    phone: "+573005557777",
    neighborhoodId,
    categoryId,
    businessName: "Fritos Media Flow",
    shortDescription: "Fritos de Crespo",
    policyVersion: "2026-01",
    referencePrice: { amountCop: 8000 },
  });
  checkEq(created.status, 201, "anfitrión crea prestador");
  const providerId = created.data.provider.id;
  const claimToken = created.data.claim.token;

  const seal = await req("POST", `/api/v1/providers/${providerId}/seals`, hostToken, {
    reason: "Aval",
  });
  checkEq(seal.status, 201, "sello activo");

  const claimed = await req("POST", "/api/v1/auth/claim", null, {
    token: claimToken,
    email: emails.provider,
    password: "juana-clave-12345",
  });
  checkEq(claimed.status, 200, "prestador reclama cuenta");
  const providerToken = claimed.data.accessToken;

  const tourist = await req("POST", "/api/v1/auth/register", null, {
    fullName: "Turista Media Flow",
    email: emails.tourist,
    password: "turista-clave-12345",
    role: "TOURIST",
    policyVersion: "2026-01",
  });
  checkEq(tourist.status, 201, "registro de turista");
  const touristToken = tourist.data.accessToken;

  const service = await req("POST", "/api/v1/providers/me/services", providerToken, {
    name: "Fritos de queso",
    description: "Porción",
    priceCop: 8000,
    unit: "por persona",
  });
  checkEq(service.status, 201, "prestador crea servicio");

  // Fechas
  const day = (offset) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const future = day(1);
  const weekday = new Date(`${future}T12:00:00Z`).getUTCDay();
  const differentWeekday = (weekday + 1) % 7;
  let unavailable = future;
  for (let offset = 2; offset < 10; offset += 1) {
    const candidate = day(offset);
    if (new Date(`${candidate}T12:00:00Z`).getUTCDay() === differentWeekday) {
      unavailable = candidate;
      break;
    }
  }
  const blackout = day(7);

  // Disponibilidad
  const availability = await req(
    "POST",
    "/api/v1/providers/me/availability",
    providerToken,
    {
      weekday,
      startTime: "09:00",
      endTime: "17:00",
      capacity: 10,
    },
  );
  checkEq(availability.status, 201, "prestador crea horario");

  const myAvailability = await req(
    "GET",
    "/api/v1/providers/me/availability",
    providerToken,
  );
  checkEq(myAvailability.status, 200, "prestador consulta disponibilidad");
  checkEq(myAvailability.data.weekly.length, 1, "prestador ve un horario");

  const publicAvailability = await req(
    "GET",
    `/api/v1/providers/${providerId}/availability`,
    null,
  );
  checkEq(publicAvailability.status, 200, "disponibilidad pública");
  checkEq(publicAvailability.data.weekly.length, 1, "público ve el horario");

  // Reserva en día disponible
  const availableBooking = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: future,
    peopleCount: 2,
    amountCop: 16000,
  });
  checkEq(availableBooking.status, 201, "reserva en día disponible");

  // Reserva en día sin horario
  const unavailableBooking = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: unavailable,
    peopleCount: 2,
  });
  checkEq(unavailableBooking.status, 409, "reserva rechazada en día sin horario");

  // Fecha bloqueada
  const blackoutCreate = await req(
    "POST",
    "/api/v1/providers/me/blackout-dates",
    providerToken,
    { date: blackout, reason: "Día libre" },
  );
  checkEq(blackoutCreate.status, 201, "prestador bloquea una fecha");
  const blackoutBooking = await req("POST", "/api/v1/bookings", touristToken, {
    providerId,
    requestedFor: blackout,
    peopleCount: 2,
  });
  checkEq(blackoutBooking.status, 409, "reserva rechazada en fecha bloqueada");

  // Fotos
  const providerPhoto = await req(
    "POST",
    "/api/v1/media",
    providerToken,
    imageForm("PROVIDER_PHOTO"),
  );
  checkEq(providerPhoto.status, 201, "prestador sube foto de perfil");
  const providerPhotoId = providerPhoto.data.id;

  const providerProfile = await req("GET", "/api/v1/providers/me", providerToken);
  checkEq(providerProfile.status, 200, "prestador consulta perfil");
  checkEq(
    providerProfile.data.photoUrl,
    `/api/v1/media/${providerPhotoId}`,
    "perfil incluye foto",
  );

  const mediaGet = await fetch(`${API}/api/v1/media/${providerPhotoId}`);
  checkEq(mediaGet.status, 200, "la foto se sirve públicamente");
  checkEq(mediaGet.headers.get("content-type"), "image/png", "content-type de la foto");

  const publicDetail = await req("GET", `/api/v1/providers/${providerId}`, null);
  checkEq(publicDetail.status, 200, "detalle público del prestador");
  checkEq(publicDetail.data.provider.photoUrl, `/api/v1/media/${providerPhotoId}`, "detalle incluye foto");
  checkEq(publicDetail.data.services.length, 1, "detalle incluye servicios");
  checkEq(publicDetail.data.availability.weekly.length, 1, "detalle incluye disponibilidad");

  const search = await req("GET", "/api/v1/providers?limit=50", null);
  const searchItem = search.data.items.find((item) => item.providerId === providerId);
  checkEq(searchItem?.photoUrl, `/api/v1/media/${providerPhotoId}`, "búsqueda incluye foto");

  const servicePhoto = await req(
    "POST",
    "/api/v1/media",
    providerToken,
    imageForm("SERVICE_PHOTO", service.data.id),
  );
  checkEq(servicePhoto.status, 201, "prestador sube foto de servicio");
  const servicePhotoId = servicePhoto.data.id;
  const services = await req(
    "GET",
    `/api/v1/providers/${providerId}/services`,
    null,
  );
  checkEq(
    services.data.services[0]?.photoUrl,
    `/api/v1/media/${servicePhotoId}`,
    "servicio incluye foto",
  );

  const touristPhoto = await req(
    "POST",
    "/api/v1/media",
    touristToken,
    imageForm("TOURIST_PHOTO"),
  );
  checkEq(touristPhoto.status, 201, "turista sube foto de perfil");
  const touristPhotoId = touristPhoto.data.id;
  const touristProfile = await req("GET", "/api/v1/tourists/me", touristToken);
  checkEq(
    touristProfile.data.photoUrl,
    `/api/v1/media/${touristPhotoId}`,
    "perfil de turista incluye foto",
  );

  const experience = await req("PATCH", "/api/v1/providers/me", providerToken, {
    experienceYears: 7,
  });
  checkEq(experience.status, 200, "prestador actualiza experiencia");
  checkEq(experience.data.experienceYears, 7, "perfil guarda experiencia");

  const deletePhoto = await req("DELETE", `/api/v1/media/${providerPhotoId}`, providerToken);
  checkEq(deletePhoto.status, 200, "prestador borra su foto");
  const profileAfterDelete = await req("GET", "/api/v1/providers/me", providerToken);
  checkEq(profileAfterDelete.data.photoUrl, null, "perfil limpia la foto borrada");

  // Limpieza de fotos restantes
  await req("DELETE", `/api/v1/media/${servicePhotoId}`, providerToken);
  await req("DELETE", `/api/v1/media/${touristPhotoId}`, touristToken);

  console.log("");
  if (failures === 0) console.log("RESULTADO: media y disponibilidad OK (0 fallos)");
  else {
    console.error(`RESULTADO: ${failures} fallo(s)`);
    process.exitCode = 1;
  }
} finally {
  cleanup();
}
