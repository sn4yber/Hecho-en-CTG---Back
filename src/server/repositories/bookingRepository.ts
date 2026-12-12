import "server-only";

import type { PoolClient } from "pg";

import { getDbPool } from "@/server/db";

export type BookingStatus =
  | "REQUESTED"
  | "CONFIRMED"
  | "REJECTED"
  | "CANCELLED"
  | "COMPLETED";

export interface BookingRecord {
  id: string;
  touristId: string;
  providerId: string;
  requestedFor: string;
  peopleCount: number;
  amountCop: number | null;
  providerPriceCop: number | null;
  platformFeeCop: number | null;
  remainingAmountCop: number | null;
  feeStatus: "PENDING" | "FEE_PAID" | "REFUNDED";
  feePaidAt: Date | null;
  oneTimeCode: string | null;
  finalAmountCop: number | null;
  amountConfirmedAt: Date | null;
  receiptMediaId: string | null;
  receiptUrl: string | null;
  status: BookingStatus;
  requestedAt: Date;
  respondedAt: Date | null;
  touristConfirmedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
}

export interface TouristBookingItem extends BookingRecord {
  businessName: string;
  neighborhood: string;
}

export interface ProviderBookingItem extends BookingRecord {
  touristName: string;
}

export interface LockedBooking {
  id: string;
  touristId: string;
  providerId: string;
  providerUserId: string;
  status: BookingStatus;
  amountCop: number | null;
  providerPriceCop: number | null;
  platformFeeCop: number | null;
  remainingAmountCop: number | null;
  feeStatus: "PENDING" | "FEE_PAID" | "REFUNDED";
  finalAmountCop: number | null;
  amountConfirmedAt: Date | null;
  touristConfirmedAt: Date | null;
  hasActiveSeal: boolean;
}

export interface BookingProvider {
  id: string;
  userId: string;
  businessName: string;
  hasActiveSeal: boolean;
  referencePrice: number | null;
  referencePriceUnit: string | null;
}

export interface BookingAccess {
  bookingId: string;
  touristUserId: string;
  providerUserId: string;
  providerId: string;
}

export async function getProviderForBooking(
  providerId: string,
): Promise<BookingProvider | null> {
  const result = await getDbPool().query<BookingProvider>(
    `SELECT p.id,
            p.user_id AS "userId",
            p.business_name AS "businessName",
            EXISTS (
              SELECT 1 FROM seals s
               WHERE s.provider_id = p.id AND s.status = 'ACTIVE'
            ) AS "hasActiveSeal",
            rp.amount_cop::float8 AS "referencePrice",
            rp.unit AS "referencePriceUnit"
       FROM providers p
       LEFT JOIN reference_prices rp
         ON rp.provider_id = p.id AND rp.valid_to IS NULL
      WHERE p.id = $1`,
    [providerId],
  );

  return result.rows[0] ?? null;
}

export async function getBookingAccess(
  bookingId: string,
): Promise<BookingAccess | null> {
  const result = await getDbPool().query<BookingAccess>(
    `SELECT b.id AS "bookingId",
            t.user_id AS "touristUserId",
            p.user_id AS "providerUserId",
            p.id AS "providerId"
       FROM bookings b
       JOIN tourists t ON t.id = b.tourist_id
       JOIN providers p ON p.id = b.provider_id
      WHERE b.id = $1`,
    [bookingId],
  );

  return result.rows[0] ?? null;
}

export async function createBooking(
  client: PoolClient,
  input: {
    touristId: string;
    providerId: string;
    requestedFor: string;
    peopleCount: number;
    amountCop: number | null;
    platformFeeCop: number | null;
    remainingAmountCop: number | null;
  },
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `INSERT INTO bookings (
       tourist_id, provider_id, requested_for, people_count, amount_cop,
       provider_price_cop, platform_fee_cop, remaining_amount_cop
     )
     VALUES ($1, $2, $3::date, $4, $5, $5, $6, $7)
     RETURNING id,
               tourist_id AS "touristId",
               provider_id AS "providerId",
               to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
               people_count AS "peopleCount",
               amount_cop::float8 AS "amountCop",
               provider_price_cop::float8 AS "providerPriceCop",
               platform_fee_cop::float8 AS "platformFeeCop",
               remaining_amount_cop::float8 AS "remainingAmountCop",
               fee_status AS "feeStatus",
               fee_paid_at AS "feePaidAt",
               NULL::text AS "oneTimeCode",
               final_amount_cop::float8 AS "finalAmountCop",
               amount_confirmed_at AS "amountConfirmedAt",
               receipt_media_id AS "receiptMediaId",
               CASE WHEN receipt_media_id IS NOT NULL
                    THEN '/api/v1/media/' || receipt_media_id::text
               END AS "receiptUrl",
               status,
               requested_at AS "requestedAt",
               responded_at AS "respondedAt",
               tourist_confirmed_at AS "touristConfirmedAt",
               completed_at AS "completedAt",
               cancelled_at AS "cancelledAt"`,
    [
      input.touristId,
      input.providerId,
      input.requestedFor,
      input.peopleCount,
      input.amountCop,
      input.platformFeeCop,
      input.remainingAmountCop,
    ],
  );

  return result.rows[0];
}

export async function listTouristBookings(
  touristId: string,
  input: { status?: BookingStatus; limit: number; offset: number },
): Promise<{ items: TouristBookingItem[]; total: number }> {
  const result = await getDbPool().query<
    TouristBookingItem & { total: string }
  >(
    `SELECT b.id,
            b.tourist_id AS "touristId",
            b.provider_id AS "providerId",
            to_char(b.requested_for, 'YYYY-MM-DD') AS "requestedFor",
            b.people_count AS "peopleCount",
            b.amount_cop::float8 AS "amountCop",
            b.provider_price_cop::float8 AS "providerPriceCop",
            b.platform_fee_cop::float8 AS "platformFeeCop",
            b.remaining_amount_cop::float8 AS "remainingAmountCop",
            b.fee_status AS "feeStatus",
            b.fee_paid_at AS "feePaidAt",
            otc.code AS "oneTimeCode",
            b.final_amount_cop::float8 AS "finalAmountCop",
            b.amount_confirmed_at AS "amountConfirmedAt",
            b.receipt_media_id AS "receiptMediaId",
            CASE WHEN b.receipt_media_id IS NOT NULL
                 THEN '/api/v1/media/' || b.receipt_media_id::text
            END AS "receiptUrl",
            b.status,
            b.requested_at AS "requestedAt",
            b.responded_at AS "respondedAt",
            b.tourist_confirmed_at AS "touristConfirmedAt",
            b.completed_at AS "completedAt",
            b.cancelled_at AS "cancelledAt",
            p.business_name AS "businessName",
            n.name AS neighborhood,
            COUNT(*) OVER() AS total
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
       JOIN neighborhoods n ON n.id = p.neighborhood_id
       LEFT JOIN LATERAL (
         SELECT code FROM one_time_codes
          WHERE booking_id = b.id
          ORDER BY created_at DESC
          LIMIT 1
       ) otc ON true
      WHERE b.tourist_id = $1
        AND ($2::booking_status IS NULL OR b.status = $2)
      ORDER BY b.requested_at DESC, b.id
      LIMIT $3 OFFSET $4`,
    [touristId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      touristId: row.touristId,
      providerId: row.providerId,
      requestedFor: row.requestedFor,
      peopleCount: row.peopleCount,
      amountCop: row.amountCop,
      providerPriceCop: row.providerPriceCop,
      platformFeeCop: row.platformFeeCop,
      remainingAmountCop: row.remainingAmountCop,
      feeStatus: row.feeStatus,
      feePaidAt: row.feePaidAt,
      oneTimeCode: row.oneTimeCode,
      finalAmountCop: row.finalAmountCop,
      amountConfirmedAt: row.amountConfirmedAt,
      receiptMediaId: row.receiptMediaId,
      receiptUrl: row.receiptUrl,
      status: row.status,
      requestedAt: row.requestedAt,
      respondedAt: row.respondedAt,
      touristConfirmedAt: row.touristConfirmedAt,
      completedAt: row.completedAt,
      cancelledAt: row.cancelledAt,
      businessName: row.businessName,
      neighborhood: row.neighborhood,
    })),
  };
}

export async function listProviderBookings(
  providerId: string,
  input: { status?: BookingStatus; limit: number; offset: number },
): Promise<{ items: ProviderBookingItem[]; total: number }> {
  const result = await getDbPool().query<
    ProviderBookingItem & { total: string }
  >(
    `SELECT b.id,
            b.tourist_id AS "touristId",
            b.provider_id AS "providerId",
            to_char(b.requested_for, 'YYYY-MM-DD') AS "requestedFor",
            b.people_count AS "peopleCount",
            b.amount_cop::float8 AS "amountCop",
            b.provider_price_cop::float8 AS "providerPriceCop",
            b.platform_fee_cop::float8 AS "platformFeeCop",
            b.remaining_amount_cop::float8 AS "remainingAmountCop",
            b.fee_status AS "feeStatus",
            b.fee_paid_at AS "feePaidAt",
            otc.code AS "oneTimeCode",
            b.final_amount_cop::float8 AS "finalAmountCop",
            b.amount_confirmed_at AS "amountConfirmedAt",
            b.receipt_media_id AS "receiptMediaId",
            CASE WHEN b.receipt_media_id IS NOT NULL
                 THEN '/api/v1/media/' || b.receipt_media_id::text
            END AS "receiptUrl",
            b.status,
            b.requested_at AS "requestedAt",
            b.responded_at AS "respondedAt",
            b.tourist_confirmed_at AS "touristConfirmedAt",
            b.completed_at AS "completedAt",
            b.cancelled_at AS "cancelledAt",
            COALESCE(NULLIF(split_part(t.display_name, ' ', 1), ''), 'Turista') AS "touristName",
            COUNT(*) OVER() AS total
       FROM bookings b
       JOIN tourists t ON t.id = b.tourist_id
       LEFT JOIN LATERAL (
         SELECT code FROM one_time_codes
          WHERE booking_id = b.id
          ORDER BY created_at DESC
          LIMIT 1
       ) otc ON true
      WHERE b.provider_id = $1
        AND ($2::booking_status IS NULL OR b.status = $2)
      ORDER BY b.requested_at DESC, b.id
      LIMIT $3 OFFSET $4`,
    [providerId, input.status ?? null, input.limit, input.offset],
  );

  return {
    total: result.rows[0] ? Number(result.rows[0].total) : 0,
    items: result.rows.map((row) => ({
      id: row.id,
      touristId: row.touristId,
      providerId: row.providerId,
      requestedFor: row.requestedFor,
      peopleCount: row.peopleCount,
      amountCop: row.amountCop,
      providerPriceCop: row.providerPriceCop,
      platformFeeCop: row.platformFeeCop,
      remainingAmountCop: row.remainingAmountCop,
      feeStatus: row.feeStatus,
      feePaidAt: row.feePaidAt,
      oneTimeCode: row.oneTimeCode,
      finalAmountCop: row.finalAmountCop,
      amountConfirmedAt: row.amountConfirmedAt,
      receiptMediaId: row.receiptMediaId,
      receiptUrl: row.receiptUrl,
      status: row.status,
      requestedAt: row.requestedAt,
      respondedAt: row.respondedAt,
      touristConfirmedAt: row.touristConfirmedAt,
      completedAt: row.completedAt,
      cancelledAt: row.cancelledAt,
      touristName: row.touristName,
    })),
  };
}

export async function lockBooking(
  client: PoolClient,
  bookingId: string,
): Promise<LockedBooking | null> {
  const result = await client.query<LockedBooking>(
    `SELECT b.id,
            b.tourist_id AS "touristId",
            b.provider_id AS "providerId",
            p.user_id AS "providerUserId",
            b.status,
            b.amount_cop::float8 AS "amountCop",
            b.provider_price_cop::float8 AS "providerPriceCop",
            b.platform_fee_cop::float8 AS "platformFeeCop",
            b.remaining_amount_cop::float8 AS "remainingAmountCop",
            b.fee_status AS "feeStatus",
            b.fee_paid_at AS "feePaidAt",
            otc.code AS "oneTimeCode",
            b.final_amount_cop::float8 AS "finalAmountCop",
            b.amount_confirmed_at AS "amountConfirmedAt",
            b.tourist_confirmed_at AS "touristConfirmedAt",
            EXISTS (
              SELECT 1 FROM seals s
               WHERE s.provider_id = b.provider_id
                 AND s.status = 'ACTIVE'
            ) AS "hasActiveSeal"
       FROM bookings b
       JOIN providers p ON p.id = b.provider_id
       LEFT JOIN LATERAL (
         SELECT code FROM one_time_codes
          WHERE booking_id = b.id
          ORDER BY created_at DESC
          LIMIT 1
       ) otc ON true
      WHERE b.id = $1
      FOR UPDATE OF b`,
    [bookingId],
  );

  return result.rows[0] ?? null;
}

export async function updateBookingStatus(
  client: PoolClient,
  bookingId: string,
  status: BookingStatus,
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `UPDATE bookings
        SET status = $2::booking_status,
            responded_at = now(),
            final_amount_cop = CASE
              WHEN $2::booking_status = 'COMPLETED'
                THEN COALESCE(final_amount_cop, amount_cop)
              ELSE final_amount_cop
            END,
            completed_at = CASE WHEN $2::booking_status = 'COMPLETED' THEN now() ELSE completed_at END,
            cancelled_at = CASE WHEN $2::booking_status = 'CANCELLED' THEN now() ELSE cancelled_at END
      WHERE id = $1
      RETURNING id,
                tourist_id AS "touristId",
                provider_id AS "providerId",
                to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
                people_count AS "peopleCount",
                amount_cop::float8 AS "amountCop",
               provider_price_cop::float8 AS "providerPriceCop",
               platform_fee_cop::float8 AS "platformFeeCop",
               remaining_amount_cop::float8 AS "remainingAmountCop",
               fee_status AS "feeStatus",
               fee_paid_at AS "feePaidAt",
               NULL::text AS "oneTimeCode",
               final_amount_cop::float8 AS "finalAmountCop",
               amount_confirmed_at AS "amountConfirmedAt",
               receipt_media_id AS "receiptMediaId",
               CASE WHEN receipt_media_id IS NOT NULL
                    THEN '/api/v1/media/' || receipt_media_id::text
               END AS "receiptUrl",
                status,
                requested_at AS "requestedAt",
                responded_at AS "respondedAt",
                tourist_confirmed_at AS "touristConfirmedAt",
                completed_at AS "completedAt",
                cancelled_at AS "cancelledAt"`,
    [bookingId, status],
  );

  return result.rows[0];
}

export async function payBookingFee(
  client: PoolClient,
  bookingId: string,
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `UPDATE bookings
        SET fee_status = 'FEE_PAID',
            fee_paid_at = now()
      WHERE id = $1
      RETURNING id,
                tourist_id AS "touristId",
                provider_id AS "providerId",
                to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
                people_count AS "peopleCount",
                amount_cop::float8 AS "amountCop",
                provider_price_cop::float8 AS "providerPriceCop",
                platform_fee_cop::float8 AS "platformFeeCop",
                remaining_amount_cop::float8 AS "remainingAmountCop",
                fee_status AS "feeStatus",
                fee_paid_at AS "feePaidAt",
                NULL::text AS "oneTimeCode",
                final_amount_cop::float8 AS "finalAmountCop",
                amount_confirmed_at AS "amountConfirmedAt",
                receipt_media_id AS "receiptMediaId",
                CASE WHEN receipt_media_id IS NOT NULL
                     THEN '/api/v1/media/' || receipt_media_id::text
                END AS "receiptUrl",
                status,
                requested_at AS "requestedAt",
                responded_at AS "respondedAt",
                tourist_confirmed_at AS "touristConfirmedAt",
                completed_at AS "completedAt",
                cancelled_at AS "cancelledAt"`,
    [bookingId],
  );

  return result.rows[0];
}

export async function setBookingFinalAmount(
  client: PoolClient,
  bookingId: string,
  finalAmountCop: number,
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `UPDATE bookings
        SET final_amount_cop = $2,
            amount_confirmed_at = CASE
              WHEN $2::numeric = amount_cop THEN now()
              ELSE NULL
            END
      WHERE id = $1
      RETURNING id,
                tourist_id AS "touristId",
                provider_id AS "providerId",
                to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
                people_count AS "peopleCount",
                amount_cop::float8 AS "amountCop",
                provider_price_cop::float8 AS "providerPriceCop",
                platform_fee_cop::float8 AS "platformFeeCop",
                remaining_amount_cop::float8 AS "remainingAmountCop",
                fee_status AS "feeStatus",
                fee_paid_at AS "feePaidAt",
                NULL::text AS "oneTimeCode",
                final_amount_cop::float8 AS "finalAmountCop",
                amount_confirmed_at AS "amountConfirmedAt",
                receipt_media_id AS "receiptMediaId",
                CASE WHEN receipt_media_id IS NOT NULL
                     THEN '/api/v1/media/' || receipt_media_id::text
                END AS "receiptUrl",
                status,
                requested_at AS "requestedAt",
                responded_at AS "respondedAt",
                tourist_confirmed_at AS "touristConfirmedAt",
                completed_at AS "completedAt",
                cancelled_at AS "cancelledAt"`,
    [bookingId, finalAmountCop],
  );

  return result.rows[0];
}

export async function confirmBookingAmount(
  client: PoolClient,
  bookingId: string,
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `UPDATE bookings
        SET amount_confirmed_at = now()
      WHERE id = $1
      RETURNING id,
                tourist_id AS "touristId",
                provider_id AS "providerId",
                to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
                people_count AS "peopleCount",
                amount_cop::float8 AS "amountCop",
                provider_price_cop::float8 AS "providerPriceCop",
                platform_fee_cop::float8 AS "platformFeeCop",
                remaining_amount_cop::float8 AS "remainingAmountCop",
                fee_status AS "feeStatus",
                fee_paid_at AS "feePaidAt",
                NULL::text AS "oneTimeCode",
                final_amount_cop::float8 AS "finalAmountCop",
                amount_confirmed_at AS "amountConfirmedAt",
                receipt_media_id AS "receiptMediaId",
                CASE WHEN receipt_media_id IS NOT NULL
                     THEN '/api/v1/media/' || receipt_media_id::text
                END AS "receiptUrl",
                status,
                requested_at AS "requestedAt",
                responded_at AS "respondedAt",
                tourist_confirmed_at AS "touristConfirmedAt",
                completed_at AS "completedAt",
                cancelled_at AS "cancelledAt"`,
    [bookingId],
  );

  return result.rows[0];
}

export async function confirmTouristCompletion(
  client: PoolClient,
  bookingId: string,
): Promise<BookingRecord> {
  const result = await client.query<BookingRecord>(
    `UPDATE bookings
        SET tourist_confirmed_at = now()
      WHERE id = $1
      RETURNING id,
                tourist_id AS "touristId",
                provider_id AS "providerId",
                to_char(requested_for, 'YYYY-MM-DD') AS "requestedFor",
                people_count AS "peopleCount",
                amount_cop::float8 AS "amountCop",
               provider_price_cop::float8 AS "providerPriceCop",
               platform_fee_cop::float8 AS "platformFeeCop",
               remaining_amount_cop::float8 AS "remainingAmountCop",
               fee_status AS "feeStatus",
               fee_paid_at AS "feePaidAt",
               NULL::text AS "oneTimeCode",
               final_amount_cop::float8 AS "finalAmountCop",
               amount_confirmed_at AS "amountConfirmedAt",
               receipt_media_id AS "receiptMediaId",
               CASE WHEN receipt_media_id IS NOT NULL
                    THEN '/api/v1/media/' || receipt_media_id::text
               END AS "receiptUrl",
                status,
                requested_at AS "requestedAt",
                responded_at AS "respondedAt",
                tourist_confirmed_at AS "touristConfirmedAt",
                completed_at AS "completedAt",
                cancelled_at AS "cancelledAt"`,
    [bookingId],
  );

  return result.rows[0];
}
