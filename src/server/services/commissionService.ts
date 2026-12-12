import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { BookingRecord } from "@/server/repositories/bookingRepository";
import {
  createCommissionEventIfAbsent,
  getCommissionRates,
  getEarnings,
  getLatestFormalizationStatus,
  listCommissionEvents,
  updateCommissionRates,
} from "@/server/repositories/commissionRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import type {
  CommissionEventsQueryInput,
  CommissionSettingsInput,
} from "@/shared/schemas/commissions";

async function requireProviderId(userId: string): Promise<string> {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return provider.id;
}

export async function recordCommissionForBooking(
  client: Parameters<typeof createCommissionEventIfAbsent>[0],
  booking: BookingRecord,
) {
  const baseAmount = booking.finalAmountCop ?? booking.amountCop;
  if (baseAmount === null || baseAmount <= 0) {
    return null;
  }

  const rates = await getCommissionRates();
  const formalizationStatus = await getLatestFormalizationStatus(
    client,
    booking.providerId,
  );
  const ratePercent =
    formalizationStatus === "FORMALIZED"
      ? rates.formalizedRatePercent
      : rates.baseRatePercent;
  const commissionCop = Math.round(baseAmount * ratePercent) / 100;

  return createCommissionEventIfAbsent(client, {
    bookingId: booking.id,
    providerId: booking.providerId,
    amountCop: baseAmount,
    ratePercent,
    commissionCop,
  });
}

export async function getMyEarnings(userId: string) {
  const providerId = await requireProviderId(userId);
  const earnings = await getEarnings(providerId);
  if (!earnings) {
    throw new HttpError(404, "No hay datos de ingresos para este prestador");
  }

  const rates = await getCommissionRates();
  const currentRatePercent =
    earnings.formalizationStatus === "FORMALIZED"
      ? rates.formalizedRatePercent
      : rates.baseRatePercent;

  return {
    providerId,
    grossCop: earnings.grossCop,
    commissionCop: earnings.commissionCop,
    netCop: earnings.grossCop - earnings.commissionCop,
    pendingCommissionCop: earnings.pendingCommissionCop,
    settledCommissionCop: earnings.settledCommissionCop,
    completedBookings: earnings.completedBookings,
    avgTicketCop: earnings.avgTicketCop,
    formalizationStatus: earnings.formalizationStatus,
    currentRatePercent,
  };
}

export async function getMyCommissionEvents(
  userId: string,
  query: CommissionEventsQueryInput,
) {
  const providerId = await requireProviderId(userId);
  return listCommissionEvents(providerId, query.limit, query.offset);
}

export async function getCommissionSettings() {
  return getCommissionRates();
}

export async function updateCommissionSettings(
  adminUserId: string,
  input: CommissionSettingsInput,
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");

    return updateCommissionRates(
      client,
      {
        baseRatePercent: input.baseRatePercent,
        formalizedRatePercent: input.formalizedRatePercent,
      },
      adminUserId,
    );
  });
}
