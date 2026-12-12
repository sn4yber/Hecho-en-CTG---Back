import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";
import type { SealStatus } from "@/server/repositories/sealRepository";

export interface TouristAccount {
  id: string;
  userId: string;
  displayName: string | null;
}

export interface SealForReview {
  id: string;
  providerId: string;
  status: SealStatus;
  shortCode: string;
  providerName: string;
}

export interface InsertedReview {
  id: string;
  sealId: string;
  rating: number;
  comment: string | null;
  channel: string;
  reviewDate: string;
  createdAt: Date;
}

export interface ProviderReviewSummary {
  avgRating: number;
  reviewCount: number;
}

export interface ProviderReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  channel: string;
  reviewDate: string;
  createdAt: Date;
  author: string;
}

export async function getTouristByUserId(
  userId: string,
): Promise<TouristAccount | null> {
  const result = await getDbPool().query<TouristAccount>(
    `SELECT id, user_id AS "userId", display_name AS "displayName"
       FROM tourists
      WHERE user_id = $1`,
    [userId],
  );

  return result.rows[0] ?? null;
}

export async function findSealByShortCode(
  shortCode: string,
): Promise<SealForReview | null> {
  const result = await getDbPool().query<SealForReview>(
    `SELECT s.id,
            s.provider_id AS "providerId",
            s.status,
            s.short_code AS "shortCode",
            p.business_name AS "providerName"
       FROM seals s
       JOIN providers p ON p.id = s.provider_id
      WHERE s.short_code = $1`,
    [shortCode],
  );

  return result.rows[0] ?? null;
}

export async function hasReviewedProviderToday(
  client: PoolClient,
  touristId: string,
  providerId: string,
): Promise<boolean> {
  const result = await client.query(
    `SELECT 1
       FROM reviews r
       JOIN seals s ON s.id = r.seal_id
      WHERE r.tourist_id = $1
        AND s.provider_id = $2
        AND r.review_date = (timezone('America/Bogota', now()))::date`,
    [touristId, providerId],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function insertReview(
  client: PoolClient,
  input: {
    sealId: string;
    touristId: string | null;
    guestSessionId: string | null;
    oneTimeCodeId: string | null;
    chargedAsPublished: boolean;
    rating: number;
    comment: string | null;
  },
): Promise<InsertedReview> {
  const result = await client.query<InsertedReview>(
    `INSERT INTO reviews (
       seal_id, tourist_id, guest_session_id, one_time_code_id,
       charged_as_published, rating, comment, channel
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'WEB'::review_channel)
     RETURNING id,
               seal_id AS "sealId",
               rating,
               comment,
               channel::text AS channel,
               to_char(review_date, 'YYYY-MM-DD') AS "reviewDate",
               created_at AS "createdAt"`,
    [
      input.sealId,
      input.touristId,
      input.guestSessionId,
      input.oneTimeCodeId,
      input.chargedAsPublished,
      input.rating,
      input.comment,
    ],
  );

  return result.rows[0];
}

export async function getProviderReviewSummary(
  providerId: string,
): Promise<ProviderReviewSummary> {
  const result = await getDbPool().query<{
    avgRating: string;
    reviewCount: string;
  }>(
    `SELECT COALESCE(round(avg(r.rating), 2), 0) AS "avgRating",
            count(*) AS "reviewCount"
       FROM reviews r
       JOIN seals s ON s.id = r.seal_id
      WHERE s.provider_id = $1`,
    [providerId],
  );

  const row = result.rows[0];
  return {
    avgRating: Number(row.avgRating),
    reviewCount: Number(row.reviewCount),
  };
}

export async function listProviderReviews(
  providerId: string,
  limit: number,
  offset: number,
): Promise<{ items: ProviderReviewItem[]; total: number }> {
  const result = await getDbPool().query<
    ProviderReviewItem & { total: string }
  >(
    `SELECT r.id,
            r.rating,
            r.comment,
            r.channel::text AS channel,
            to_char(r.review_date, 'YYYY-MM-DD') AS "reviewDate",
            r.created_at AS "createdAt",
            COALESCE(NULLIF(split_part(t.display_name, ' ', 1), ''), 'Turista') AS author,
            COUNT(*) OVER() AS total
       FROM reviews r
       JOIN seals s ON s.id = r.seal_id
       JOIN tourists t ON t.id = r.tourist_id
      WHERE s.provider_id = $1
      ORDER BY r.created_at DESC, r.id
      LIMIT $2 OFFSET $3`,
    [providerId, limit, offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      rating: row.rating,
      comment: row.comment,
      channel: row.channel,
      reviewDate: row.reviewDate,
      createdAt: row.createdAt,
      author: row.author,
    })),
  };
}
