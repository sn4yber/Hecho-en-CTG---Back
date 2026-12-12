import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { AuthUser } from "@/server/repositories/authRepository";
import {
  confirmBookingAmount,
  confirmTouristCompletion,
  createBooking,
  getProviderForBooking,
  listProviderBookings,
  listTouristBookings,
  lockBooking,
  payBookingFee,
  setBookingFinalAmount,
  updateBookingStatus,
  type BookingStatus,
} from "@/server/repositories/bookingRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import { getTouristByUserId } from "@/server/repositories/reviewRepository";
import { awardEvent, reverseEvent } from "@/server/services/pointService";
import { assertProviderAvailableForDate } from "@/server/services/availabilityService";
import {
  calculatePlatformFee,
  getPlatformFeeConfig,
  saveFeeBreakdown,
} from "@/server/services/platformFeeService";
import {
  createBookingCode,
  findCodeForBooking,
} from "@/server/services/oneTimeCodeService";
import {
  countUpheldComplaintsForProvider,
  creditFormalizationFund,
  getFormalizationShareForBooking,
} from "@/server/repositories/providerLevelRepository";
import type {
  BookingListQueryInput,
  BookingStatusInput,
  CreateBookingInput,
  FinalAmountInput,
} from "@/shared/schemas/bookings";

const transitions: Record<BookingStatus, BookingStatus[]> = {
  REQUESTED: ["CONFIRMED", "REJECTED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "CANCELLED"],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
};

function todayInBogota(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Bogota",
  });
}

export async function createBookingForTourist(
  userId: string,
  input: CreateBookingInput,
) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  if (input.requestedFor < todayInBogota()) {
    throw new HttpError(400, "La fecha de la reserva no puede ser pasada");
  }

  const provider = await getProviderForBooking(input.providerId);
  if (!provider) {
    throw new HttpError(404, "Prestador no encontrado");
  }
  if (provider.userId === userId) {
    throw new HttpError(403, "No puedes reservar tu propio servicio");
  }
  if (!provider.hasActiveSeal) {
    throw new HttpError(409, "El prestador no tiene un sello activo");
  }

  await assertProviderAvailableForDate(provider.id, input.requestedFor);

  const providerPriceCop =
    input.providerPriceCop ??
    input.amountCop ??
    (provider.referencePrice !== null &&
    (provider.referencePriceUnit ?? "por persona") === "por persona"
      ? Math.round(provider.referencePrice * input.peopleCount * 100) / 100
      : null);

  if (providerPriceCop === null || providerPriceCop <= 0) {
    throw new HttpError(400, "La reserva necesita un precio del prestador");
  }

  const feeConfig = await getPlatformFeeConfig();
  const fee = calculatePlatformFee(providerPriceCop, feeConfig);

  const booking = await withTransaction(async (client) => {
    await setAuditActor(client, userId, "TOURIST");

    const created = await createBooking(client, {
      touristId: tourist.id,
      providerId: provider.id,
      requestedFor: input.requestedFor,
      peopleCount: input.peopleCount,
      amountCop: providerPriceCop,
      platformFeeCop: fee.platformFeeCop,
      remainingAmountCop: fee.remainingAmountCop,
    });

    await saveFeeBreakdown(client, created.id, fee.breakdown);
    await createBookingCode(client, {
      providerId: provider.id,
      bookingId: created.id,
      createdByUserId: userId,
    });

    return created;
  });

  const code = await findCodeForBooking(booking.id);

  return {
    ...booking,
    platformFeeCop: fee.platformFeeCop,
    remainingAmountCop: fee.remainingAmountCop,
    oneTimeCode: code?.code ?? null,
    feeBreakdown: fee.breakdown,
    businessName: provider.businessName,
  };
}

export async function getMyBookings(
  userId: string,
  query: BookingListQueryInput,
) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  return listTouristBookings(tourist.id, query);
}

export async function getMyProviderBookings(
  userId: string,
  query: BookingListQueryInput,
) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return listProviderBookings(provider.id, query);
}

export async function changeBookingStatus(
  user: AuthUser,
  bookingId: string,
  input: BookingStatusInput,
) {
  const tourist = user.roles.includes("TOURIST")
    ? await getTouristByUserId(user.id)
    : null;
  const provider = user.roles.includes("PROVIDER")
    ? await getProviderProfileByUserId(user.id)
    : null;

  return withTransaction(async (client) => {
    const booking = await lockBooking(client, bookingId);
    if (!booking) {
      throw new HttpError(404, "Reserva no encontrada");
    }

    let actorRole: "TOURIST" | "PROVIDER";

    if (provider && booking.providerId === provider.id) {
      actorRole = "PROVIDER";
    } else if (tourist && booking.touristId === tourist.id) {
      actorRole = "TOURIST";
    } else {
      throw new HttpError(403, "No puedes modificar esa reserva");
    }

    if (booking.status === input.status) {
      throw new HttpError(409, `La reserva ya está en estado ${booking.status}`);
    }

    if (actorRole === "TOURIST" && input.status !== "CANCELLED") {
      throw new HttpError(403, "El turista solo puede cancelar la reserva");
    }

    if (!transitions[booking.status].includes(input.status)) {
      throw new HttpError(
        409,
        `No se puede cambiar la reserva de ${booking.status} a ${input.status}`,
      );
    }

    if (input.status === "CONFIRMED" && booking.feeStatus !== "FEE_PAID") {
      throw new HttpError(
        409,
        "El turista debe pagar la tarifa de reserva antes de confirmar",
      );
    }

    if (input.status === "COMPLETED" && !booking.touristConfirmedAt) {
      throw new HttpError(
        409,
        "El turista debe confirmar la realización antes de completar",
      );
    }

    if (input.status === "COMPLETED") {
      if (booking.amountCop === null && booking.finalAmountCop === null) {
        throw new HttpError(
          400,
          "La reserva necesita un monto cotizado o un monto final",
        );
      }

      if (
        booking.finalAmountCop !== null &&
        booking.amountCop !== null &&
        booking.finalAmountCop !== booking.amountCop &&
        !booking.amountConfirmedAt
      ) {
        throw new HttpError(
          409,
          "El turista debe confirmar el monto final antes de completar",
        );
      }
    }

    await setAuditActor(client, user.id, actorRole);

    const updated = await updateBookingStatus(client, booking.id, input.status);

    if (input.status === "CONFIRMED") {
      await awardEvent(client, {
        eventType: "BOOKING_CONFIRMED",
        providerId: booking.providerId,
        referenceType: "BOOKING",
        referenceId: booking.id,
        idempotencyKey: `booking-confirmed:${booking.id}`,
        payload: {
          bookingStatus: "CONFIRMED",
          providerId: booking.providerId,
          activeSeal: booking.hasActiveSeal,
        },
        actorUserId: user.id,
      });
    }

    if (input.status === "COMPLETED") {
      await awardEvent(client, {
        eventType: "BOOKING_COMPLETED",
        providerId: booking.providerId,
        referenceType: "BOOKING",
        referenceId: booking.id,
        idempotencyKey: `booking-completed:${booking.id}`,
        payload: {
          bookingStatus: "COMPLETED",
          touristConfirmed: true,
          providerId: booking.providerId,
          activeSeal: booking.hasActiveSeal,
        },
        actorUserId: user.id,
      });

      const formalizationShare = await getFormalizationShareForBooking(
        client,
        booking.id,
      );
      const upheld = await countUpheldComplaintsForProvider(
        client,
        booking.providerId,
      );

      if (formalizationShare > 0 && upheld === 0) {
        await creditFormalizationFund(client, {
          providerId: booking.providerId,
          bookingId: booking.id,
          amountCop: formalizationShare,
          note: "Abono automático por servicio completado sin reportes confirmados",
        });
      }
    }

    if (input.status === "CANCELLED" && booking.status === "CONFIRMED") {
      await reverseEvent(client, {
        originalIdempotencyKey: `booking-confirmed:${booking.id}`,
        reversalIdempotencyKey: `booking-confirmed:${booking.id}:reversal`,
        reason: "Reserva cancelada",
        actorUserId: user.id,
      });
    }

    return updated;
  });
}

export async function confirmBookingCompletion(
  userId: string,
  bookingId: string,
) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  return withTransaction(async (client) => {
    const booking = await lockBooking(client, bookingId);
    if (!booking) {
      throw new HttpError(404, "Reserva no encontrada");
    }
    if (booking.touristId !== tourist.id) {
      throw new HttpError(403, "No puedes confirmar esa reserva");
    }
    if (booking.status !== "CONFIRMED") {
      throw new HttpError(409, "La reserva debe estar confirmada por el prestador");
    }
    if (booking.touristConfirmedAt) {
      throw new HttpError(409, "Ya confirmaste esta reserva");
    }

    await setAuditActor(client, userId, "TOURIST");

    return confirmTouristCompletion(client, booking.id);
  });
}

export async function setBookingFinalAmountForProvider(
  userId: string,
  bookingId: string,
  input: FinalAmountInput,
) {
  const provider = await getProviderProfileByUserId(userId);
  if (!provider) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  return withTransaction(async (client) => {
    const booking = await lockBooking(client, bookingId);
    if (!booking) {
      throw new HttpError(404, "Reserva no encontrada");
    }
    if (booking.providerId !== provider.id) {
      throw new HttpError(403, "No puedes modificar esa reserva");
    }
    if (booking.status !== "CONFIRMED") {
      throw new HttpError(409, "La reserva debe estar confirmada");
    }

    await setAuditActor(client, userId, "PROVIDER");

    return setBookingFinalAmount(client, bookingId, input.finalAmountCop);
  });
}

export async function payBookingFeeForTourist(
  userId: string,
  bookingId: string,
) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  const booking = await withTransaction(async (client) => {
    const locked = await lockBooking(client, bookingId);
    if (!locked) {
      throw new HttpError(404, "Reserva no encontrada");
    }
    if (locked.touristId !== tourist.id) {
      throw new HttpError(403, "No puedes pagar esa reserva");
    }
    if (locked.status === "CANCELLED" || locked.status === "REJECTED") {
      throw new HttpError(409, "La reserva ya no está vigente");
    }
    if (locked.feeStatus === "FEE_PAID") {
      return locked;
    }

    await setAuditActor(client, userId, "TOURIST");
    return payBookingFee(client, bookingId);
  });

  const code = await findCodeForBooking(bookingId);

  return { ...booking, oneTimeCode: code?.code ?? null };
}

export async function confirmBookingAmountAsTourist(  userId: string,
  bookingId: string,
) {
  const tourist = await getTouristByUserId(userId);
  if (!tourist) {
    throw new HttpError(404, "Perfil de turista no encontrado");
  }

  return withTransaction(async (client) => {
    const booking = await lockBooking(client, bookingId);
    if (!booking) {
      throw new HttpError(404, "Reserva no encontrada");
    }
    if (booking.touristId !== tourist.id) {
      throw new HttpError(403, "No puedes confirmar esa reserva");
    }
    if (booking.status !== "CONFIRMED") {
      throw new HttpError(409, "La reserva debe estar confirmada");
    }
    if (booking.finalAmountCop === null) {
      throw new HttpError(409, "El prestador aún no ha definido el monto final");
    }
    if (booking.amountConfirmedAt) {
      return confirmBookingAmount(client, booking.id);
    }

    await setAuditActor(client, userId, "TOURIST");

    return confirmBookingAmount(client, booking.id);
  });
}
