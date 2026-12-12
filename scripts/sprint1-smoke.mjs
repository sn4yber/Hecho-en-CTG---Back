import fs from "node:fs";

const API = process.env.API_URL ?? "http://localhost:3002";
const envText = fs.readFileSync(".env.local", "utf8");
const DB = envText.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();
if (!DB) throw new Error("DATABASE_URL no está en .env.local");
const suffix = Date.now().toString(36);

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
function eq(actual, expected, label) {
  check(
    actual === expected,
    label,
    `esperado ${JSON.stringify(expected)}, recibido ${JSON.stringify(actual)}`,
  );
}

const { execFileSync } = await import("node:child_process");
const psql = (sql) =>
  execFileSync("psql", [DB, "-v", "ON_ERROR_STOP=1", "-qAt"], {
    input: sql,
    encoding: "utf8",
  }).trim();

const neighborhoodId =
  process.env.NB_ID ?? psql("SELECT id FROM neighborhoods WHERE name='Crespo'");
const categoryId =
  process.env.CAT_ID ??
  psql("SELECT id FROM service_categories WHERE name='Gastronomía local'");

const host = await req("POST", "/api/v1/auth/register", null, {
  fullName: "Host Sprint",
  email: `host.sprint1.${suffix}@example.com`,
  password: "host-clave-12345",
  role: "HOST",
  policyVersion: "2026-01",
  neighborhoodIds: [neighborhoodId],
});
eq(host.status, 201, "registro host");
const hostToken = host.data.accessToken;

const provider = await req("POST", "/api/v1/hosts/me/providers", hostToken, {
  fullName: "Juana Sprint",
  phone: `+57300${suffix.slice(-7)}`,
  neighborhoodId,
  categoryId,
  businessName: `Fritos Sprint ${suffix}`,
  shortDescription: "Fritos de Crespo",
  policyVersion: "2026-01",
  referencePrice: { amountCop: 8000 },
});
eq(provider.status, 201, "crear prestador");
const providerId = provider.data.provider.id;

const seal = await req("POST", `/api/v1/providers/${providerId}/seals`, hostToken, {
  reason: "Aval",
});
eq(seal.status, 201, "sello");
const shortCode = seal.data.shortCode;

const claim = await req("POST", "/api/v1/auth/claim", null, {
  token: provider.data.claim.token,
  email: `juana.sprint1.${suffix}@example.com`,
  password: "juana-clave-12345",
});
eq(claim.status, 200, "reclamar prestador");
const providerToken = claim.data.accessToken;

const tourist = await req("POST", "/api/v1/auth/register", null, {
  fullName: "Turista Sprint",
  email: `tourist.sprint1.${suffix}@example.com`,
  password: "turista-clave-12345",
  role: "TOURIST",
  policyVersion: "2026-01",
});
eq(tourist.status, 201, "registro turista");
const touristToken = tourist.data.accessToken;

const admin = await req("POST", "/api/v1/auth/login", null, {
  email: "admin@hacka.com",
  password: "admin123",
});
eq(admin.status, 200, "login admin");
const adminToken = admin.data.accessToken;

const detail = await req("GET", `/api/v1/providers/${providerId}`, null);
eq(detail.status, 200, "detalle público");
eq(detail.data.provider.presentedBy, "Host Sprint", "presentedBy");
eq(detail.data.provider.tipVoluntary, true, "propina voluntaria");
check(detail.data.zonePriceRange !== undefined, "rango de zona");

const booking = await req("POST", "/api/v1/bookings", touristToken, {
  providerId,
  requestedFor: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
  peopleCount: 2,
  providerPriceCop: 16000,
});
eq(booking.status, 201, "crear reserva");
const bookingId = booking.data.id;
eq(booking.data.platformFeeCop, 1600, "tarifa 10%");
eq(booking.data.remainingAmountCop, 16000, "saldo en sitio");
check(booking.data.oneTimeCode, "código de reserva");
const bookingCode = booking.data.oneTimeCode;

const paid = await req("POST", `/api/v1/bookings/${bookingId}/pay-fee`, touristToken);
eq(paid.status, 200, "pagar tarifa");
eq(paid.data.feeStatus, "FEE_PAID", "FEE_PAID");

const confirm = await req(
  "PATCH",
  `/api/v1/bookings/${bookingId}/status`,
  providerToken,
  { status: "CONFIRMED" },
);
eq(confirm.status, 200, "prestador confirma");

const touristConfirm = await req(
  "POST",
  `/api/v1/bookings/${bookingId}/confirm`,
  touristToken,
);
eq(touristConfirm.status, 200, "turista confirma realización");

const complete = await req(
  "PATCH",
  `/api/v1/bookings/${bookingId}/status`,
  providerToken,
  { status: "COMPLETED" },
);
eq(complete.status, 200, "completar reserva");

const review = await req("POST", "/api/v1/reviews", null, {
  shortCode,
  oneTimeCode: bookingCode,
  guestSessionId: `guest-${suffix}`,
  rating: 5,
  chargedAsPublished: true,
});
eq(review.status, 201, "reseña anónima con código");
eq(review.data.priceReportCreated, false, "sin reporte");

const walkIn = await req(
  "POST",
  "/api/v1/providers/me/one-time-codes",
  providerToken,
);
eq(walkIn.status, 201, "código walk-in");

const complaint = await req("POST", "/api/v1/complaints", null, {
  shortCode,
  oneTimeCode: walkIn.data.code,
  category: "PRICE_ABUSE",
  guestSessionId: `guest-${suffix}`,
  description: "Cobro distinto al precio publicado.",
});
eq(complaint.status, 201, "reporte anónimo");
eq(complaint.data.verifiedPurchase, true, "reporte verificado");
eq(complaint.data.weight, "HIGH", "peso alto");

const reply = await req(
  "POST",
  `/api/v1/providers/me/complaints/${complaint.data.id}/reply`,
  providerToken,
  { reply: "El precio publicado incluía un adicional." },
);
eq(reply.status, 200, "réplica del prestador");

const resolved = await req(
  "PATCH",
  `/api/v1/admin/complaints/${complaint.data.id}`,
  adminToken,
  { status: "UPHELD", resolutionNote: "Cobro verificado" },
);
eq(resolved.status, 200, "admin confirma reporte");

console.log("");
if (failures === 0) console.log("RESULTADO: smoke Sprint 1 OK");
else console.error(`RESULTADO: ${failures} fallo(s)`);
process.exitCode = failures === 0 ? 0 : 1;
