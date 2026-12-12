import "server-only";

import { randomUUID } from "node:crypto";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { RegistrationInput, UpdateProfileInput } from "@/shared/schemas/auth";

export type UserRole = "ADMIN" | "HOST" | "PROVIDER" | "TOURIST" | "AUDITOR";

export interface AuthUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roles: UserRole[];
}

interface LoginRecord extends AuthUser {
  passwordHash: string | null;
  isActive: boolean;
}

function isUserRole(role: string): role is UserRole {
  return ["ADMIN", "HOST", "PROVIDER", "TOURIST", "AUDITOR"].includes(role);
}

export async function createUser(
  client: PoolClient,
  input: RegistrationInput,
  passwordHash: string,
  userAgent: string | null,
): Promise<AuthUser> {
  const userId = randomUUID();

  // Deja al usuario registrado como actor de sus propias filas de auditoría
  // (`audit_row_change()` lee estas variables de sesión dentro de la transacción).
  await client.query(
    `SELECT set_config('app.current_user_id', $1, true),
            set_config('app.current_role', $2, true)`,
    [userId, input.role],
  );

  const inserted = await client.query<{
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  }>(
    `INSERT INTO users (id, full_name, email, phone, password_hash)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, full_name AS "fullName", email, phone`,
    [userId, input.fullName, input.email, input.phone ?? null, passwordHash],
  );
  const user = inserted.rows[0];

  await client.query(
    "INSERT INTO user_roles (user_id, role) VALUES ($1, $2::user_role)",
    [user.id, input.role],
  );

  if (input.role === "TOURIST") {
    await client.query(
      `INSERT INTO tourists (
         user_id, display_name, country, country_code, preferred_language,
         document_type, document_number, birth_date, travel_purpose,
         arrival_date, departure_date, emergency_contact_name,
         emergency_contact_phone, traceability_consent_at,
         onboarding_completed_at
       )
       VALUES (
         $1, $2, $3, $4, COALESCE($5, 'es'),
         $6, $7, $8::date, $9,
         $10::date, $11::date, $12,
         $13,
         CASE WHEN $14::boolean THEN now() END,
         CASE
           WHEN $4::char(2) IS NOT NULL AND $7::text IS NOT NULL AND $14::boolean THEN now()
         END
       )`,
      [
        user.id,
        input.fullName,
        input.country ?? null,
        input.countryCode ?? null,
        input.preferredLanguage ?? null,
        input.documentType ?? null,
        input.documentNumber ?? null,
        input.birthDate ?? null,
        input.travelPurpose ?? null,
        input.arrivalDate ?? null,
        input.departureDate ?? null,
        input.emergencyContactName ?? null,
        input.emergencyContactPhone ?? null,
        input.traceabilityConsent ?? false,
      ],
    );
  }

  if (input.role === "HOST") {
    const host = await client.query<{ id: string }>(
      `INSERT INTO hosts (user_id, organization_name)
       VALUES ($1, $2)
       RETURNING id`,
      [user.id, input.organizationName ?? null],
    );

    await client.query(
      `INSERT INTO host_neighborhoods (host_id, neighborhood_id)
       SELECT $1, neighborhood_id
       FROM unnest($2::uuid[]) AS neighborhoods_to_add(neighborhood_id)`,
      [host.rows[0].id, input.neighborhoodIds],
    );
  }

  if (input.role === "PROVIDER") {
    await client.query(
      `INSERT INTO providers (
         user_id, neighborhood_id, host_id, category_id, business_name, short_description
       )
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        user.id,
        input.neighborhoodId,
        input.hostId,
        input.categoryId ?? null,
        input.businessName,
        input.shortDescription ?? null,
      ],
    );
  }

  await client.query(
    `INSERT INTO data_consents (user_id, policy_version, user_agent)
     VALUES ($1, $2, $3)`,
    [user.id, input.policyVersion, userAgent],
  );

  return { ...user, roles: [input.role] };
}

export async function findLoginRecord(email: string): Promise<LoginRecord | null> {
  const result = await getDbPool().query<{
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    passwordHash: string | null;
    isActive: boolean;
    roles: string[];
  }>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.phone,
       u.password_hash AS "passwordHash",
       u.is_active AS "isActive",
       COALESCE(array_agg(ur.role::text) FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::text[]) AS roles
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     WHERE lower(u.email) = $1
     GROUP BY u.id`,
    [email],
  );

  const row = result.rows[0];
  if (!row) return null;

  return { ...row, roles: row.roles.filter(isUserRole) };
}

export async function findAuthUser(id: string): Promise<AuthUser | null> {
  const result = await getDbPool().query<{
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    isActive: boolean;
    roles: string[];
  }>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.phone,
       u.is_active AS "isActive",
       COALESCE(array_agg(ur.role::text) FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::text[]) AS roles
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     WHERE u.id = $1
     GROUP BY u.id`,
    [id],
  );

  const row = result.rows[0];
  if (!row || !row.isActive) return null;

  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    roles: row.roles.filter(isUserRole),
  };
}

export async function findActiveSession(
  userId: string,
  sessionId: string,
): Promise<AuthUser | null> {
  const result = await getDbPool().query<{
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    roles: string[];
  }>(
    `SELECT
       u.id,
       u.full_name AS "fullName",
       u.email,
       u.phone,
       COALESCE(array_agg(ur.role::text) FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::text[]) AS roles
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     WHERE s.id = $1
       AND s.user_id = $2
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
       AND u.is_active
     GROUP BY u.id`,
    [sessionId, userId],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    roles: row.roles.filter(isUserRole),
  };
}

export async function findPasswordRecord(
  userId: string,
): Promise<{ passwordHash: string | null } | null> {
  const result = await getDbPool().query<{ passwordHash: string | null }>(
    `SELECT password_hash AS "passwordHash"
     FROM users
     WHERE id = $1 AND is_active`,
    [userId],
  );

  return result.rows[0] ?? null;
}

export async function updateUserProfile(
  client: PoolClient,
  userId: string,
  input: UpdateProfileInput,
): Promise<void> {
  const assignments: string[] = [];
  const values: unknown[] = [userId];

  if (input.fullName !== undefined) {
    values.push(input.fullName);
    assignments.push(`full_name = $${values.length}`);
  }

  if (input.phone !== undefined) {
    values.push(input.phone);
    assignments.push(`phone = $${values.length}`);
  }

  if (assignments.length === 0) return;

  assignments.push("updated_at = now()");

  await client.query(
    `UPDATE users SET ${assignments.join(", ")} WHERE id = $1`,
    values,
  );

  if (input.fullName !== undefined) {
    await client.query(
      "UPDATE tourists SET display_name = $2 WHERE user_id = $1",
      [userId, input.fullName],
    );
  }
}

export async function activeNeighborhoodIds(
  client: PoolClient,
  ids: string[],
): Promise<string[]> {
  const result = await client.query<{ id: string }>(
    `SELECT id
     FROM neighborhoods
     WHERE id = ANY($1::uuid[]) AND is_active = true`,
    [ids],
  );
  return result.rows.map((row) => row.id);
}

export async function hostServesNeighborhood(
  client: PoolClient,
  hostId: string,
  neighborhoodId: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1
     FROM host_neighborhoods hn
     JOIN hosts h ON h.id = hn.host_id
     JOIN users u ON u.id = h.user_id
     JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'HOST'
     WHERE hn.host_id = $1
       AND hn.neighborhood_id = $2
       AND u.is_active = true`,
    [hostId, neighborhoodId],
  );
  return result.rowCount === 1;
}

export async function activeNeighborhoodExists(
  client: PoolClient,
  neighborhoodId: string,
): Promise<boolean> {
  const result = await client.query(
    "SELECT 1 FROM neighborhoods WHERE id = $1 AND is_active = true",
    [neighborhoodId],
  );
  return result.rowCount === 1;
}

export async function categoryExists(
  client: PoolClient,
  categoryId: string,
): Promise<boolean> {
  const result = await client.query(
    "SELECT 1 FROM service_categories WHERE id = $1",
    [categoryId],
  );
  return result.rowCount === 1;
}
