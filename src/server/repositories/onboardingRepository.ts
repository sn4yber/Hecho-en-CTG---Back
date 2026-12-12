import "server-only";

import type { PoolClient } from "pg";

import type { AssistedProviderInput } from "@/shared/schemas/onboarding";

export interface ClaimInvitation {
  id: string;
  providerId: string;
  userId: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  passwordHash: string | null;
  usedAt: Date | null;
  expired: boolean;
}

export interface ClaimedUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
}

export async function createAssistedProvider(
  client: PoolClient,
  input: AssistedProviderInput,
  userId: string,
  hostId: string,
): Promise<string> {
  await client.query(
    `INSERT INTO users (id, full_name, phone, email, password_hash)
     VALUES ($1, $2, $3, NULL, NULL)`,
    [userId, input.fullName, input.phone],
  );

  await client.query(
    `INSERT INTO user_roles (user_id, role)
     VALUES ($1, 'PROVIDER'::user_role)`,
    [userId],
  );

  const provider = await client.query<{ id: string }>(
    `INSERT INTO providers (
       user_id, neighborhood_id, host_id, category_id, business_name, short_description
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      userId,
      input.neighborhoodId,
      hostId,
      input.categoryId ?? null,
      input.businessName,
      input.shortDescription ?? null,
    ],
  );

  await client.query(
    `INSERT INTO data_consents (user_id, policy_version, user_agent)
     VALUES ($1, $2, $3)`,
    [userId, input.policyVersion, `assisted-by-host:${hostId}`],
  );

  return provider.rows[0].id;
}

export async function createProviderInvitation(
  client: PoolClient,
  input: {
    providerId: string;
    hostId: string;
    tokenHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO provider_invitations (provider_id, host_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [input.providerId, input.hostId, input.tokenHash, input.expiresAt],
  );
}

export async function findInvitationForClaim(
  client: PoolClient,
  tokenHash: string,
): Promise<ClaimInvitation | null> {
  const result = await client.query<ClaimInvitation>(
    `SELECT i.id,
            i.provider_id AS "providerId",
            p.user_id AS "userId",
            u.full_name AS "fullName",
            u.phone,
            u.email,
            u.password_hash AS "passwordHash",
            i.used_at AS "usedAt",
            i.expires_at <= now() AS expired
       FROM provider_invitations i
       JOIN providers p ON p.id = i.provider_id
       JOIN users u ON u.id = p.user_id
      WHERE i.token_hash = $1
      FOR UPDATE OF i`,
    [tokenHash],
  );

  return result.rows[0] ?? null;
}

export async function claimAccount(
  client: PoolClient,
  userId: string,
  email: string,
  passwordHash: string,
): Promise<ClaimedUser> {
  const result = await client.query<ClaimedUser>(
    `UPDATE users
        SET email = $2,
            password_hash = $3,
            updated_at = now()
      WHERE id = $1
      RETURNING id,
                full_name AS "fullName",
                email,
                phone`,
    [userId, email, passwordHash],
  );

  return result.rows[0];
}

export async function consumeProviderInvitations(
  client: PoolClient,
  providerId: string,
): Promise<void> {
  await client.query(
    `UPDATE provider_invitations
        SET used_at = now()
      WHERE provider_id = $1
        AND used_at IS NULL`,
    [providerId],
  );
}
