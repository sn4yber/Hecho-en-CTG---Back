import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { AuthUser } from "@/server/repositories/authRepository";
import {
  findSealForComplaint,
  getComplaintDetail,
  getHostProviderRiskFlags,
  getProviderRiskFlags,
  insertComplaint,
  listAdminComplaints,
  listRiskFlags,
  lockComplaintForHost,
  resolveComplaint,
} from "@/server/repositories/complaintRepository";
import { getHostByUserId } from "@/server/repositories/providerRepository";
import { getTouristByUserId } from "@/server/repositories/reviewRepository";
import type {
  ComplaintCategory,
  ComplaintQueryInput,
  ComplaintSeverity,
  CreateComplaintInput,
  ResolveComplaintInput,
  RiskFlagsQueryInput,
} from "@/shared/schemas/complaints";

const highCategories: ComplaintCategory[] = [
  "PRICE_ABUSE",
  "HARASSMENT",
  "SAFETY_INSURANCE",
  "PAYMENT_DEVICE_TAMPERING",
  "DOCUMENT_RETENTION",
];

function defaultSeverity(category: ComplaintCategory): ComplaintSeverity {
  if (category === "SAFETY_INSURANCE" || category === "HARASSMENT") {
    return "CRITICAL";
  }
  if (highCategories.includes(category)) {
    return "HIGH";
  }
  return "MEDIUM";
}

export async function createComplaint(
  user: AuthUser,
  input: CreateComplaintInput,
) {
  const seal = await findSealForComplaint({
    sealId: input.sealId,
    shortCode: input.shortCode?.toUpperCase(),
  });

  if (!seal) {
    throw new HttpError(404, "Sello no encontrado");
  }

  const host = user.roles.includes("HOST")
    ? await getHostByUserId(user.id)
    : null;

  let touristId: string | null = null;
  let actorRole: "HOST" | "TOURIST";

  if (host && seal.hostId === host.id) {
    actorRole = "HOST";
  } else if (user.roles.includes("TOURIST")) {
    if (seal.status !== "ACTIVE") {
      throw new HttpError(409, "El prestador no tiene un sello activo");
    }

    const tourist = await getTouristByUserId(user.id);
    if (!tourist) {
      throw new HttpError(404, "Perfil de turista no encontrado");
    }

    touristId = tourist.id;
    actorRole = "TOURIST";
  } else {
    throw new HttpError(403, "No puedes abrir una queja sobre ese prestador");
  }

  const complaint = await withTransaction(async (client) => {
    await setAuditActor(client, user.id, actorRole);

    return insertComplaint(client, {
      sealId: seal.id,
      touristId,
      description: input.description,
      category: input.category,
      severity: input.severity ?? defaultSeverity(input.category),
    });
  });

  return {
    ...complaint,
    providerId: seal.providerId,
    businessName: seal.businessName,
  };
}

export async function resolveComplaintAsHost(
  userId: string,
  complaintId: string,
  input: ResolveComplaintInput,
) {
  const host = await getHostByUserId(userId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  return withTransaction(async (client) => {
    await setAuditActor(client, userId, "HOST");

    const complaint = await lockComplaintForHost(client, complaintId);
    if (!complaint) {
      throw new HttpError(404, "Queja no encontrada");
    }
    if (complaint.providerHostId !== host.id) {
      throw new HttpError(403, "No administras esa queja");
    }
    if (complaint.status !== "OPEN") {
      throw new HttpError(409, "La queja ya fue resuelta");
    }

    return resolveComplaint(client, {
      complaintId,
      hostId: host.id,
      status: input.status,
      resolutionNote: input.resolutionNote ?? null,
    });
  });
}

export async function getHostComplaintDetail(
  userId: string,
  complaintId: string,
) {
  const host = await getHostByUserId(userId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  const complaint = await getComplaintDetail(complaintId, host.id);
  if (!complaint) {
    throw new HttpError(404, "Queja no encontrada");
  }

  return complaint;
}

export async function getAdminComplaints(query: ComplaintQueryInput) {
  return listAdminComplaints(query);
}

export async function getAdminComplaintDetail(complaintId: string) {
  const complaint = await getComplaintDetail(complaintId);
  if (!complaint) {
    throw new HttpError(404, "Queja no encontrada");
  }

  return complaint;
}

export async function getHostProviderRisk(userId: string, providerId: string) {
  const host = await getHostByUserId(userId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  const risk = await getHostProviderRiskFlags(host.id, providerId);
  if (!risk) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  return risk;
}

export async function getAdminProviderRisk(providerId: string) {
  const risk = await getProviderRiskFlags(providerId);
  if (!risk) {
    throw new HttpError(404, "Prestador no encontrado");
  }

  return risk;
}

export async function getAdminRiskFlags(query: RiskFlagsQueryInput) {
  return listRiskFlags(query);
}
