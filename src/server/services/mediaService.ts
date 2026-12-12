import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { setAuditActor, withTransaction } from "@/server/db";
import { HttpError } from "@/server/http/errors";
import type { AuthUser } from "@/server/repositories/authRepository";
import { getComplaintAccess } from "@/server/repositories/complaintRepository";
import { getProviderProfileByUserId } from "@/server/repositories/providerRepository";
import {
  findProviderService,
  lockProviderService,
} from "@/server/repositories/providerServiceRepository";
import { getTouristByUserId } from "@/server/repositories/reviewRepository";
import {
  clearMediaReferences,
  createMedia,
  deleteMediaRecord,
  getMediaById,
  setBookingReceipt,
  setProviderPhoto,
  setProviderPriceList,
  setServicePhoto,
  setTouristPhoto,
  type MediaRecord,
} from "@/server/repositories/mediaRepository";
import { getBookingAccess } from "@/server/repositories/bookingRepository";

const MAX_BYTES = 5 * 1024 * 1024;

const allowedMimeTypes: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

const entityTypes = [
  "PROVIDER_PHOTO",
  "TOURIST_PHOTO",
  "SERVICE_PHOTO",
  "PROVIDER_PRICE_LIST",
  "COMPLAINT_EVIDENCE",
  "BOOKING_RECEIPT",
] as const;
type MediaEntityType = (typeof entityTypes)[number];

function mediaRoot(): string {
  return path.resolve(process.env.MEDIA_ROOT?.trim() || "uploads");
}

function extensionFor(file: File): string {
  const fromName = path.extname(file.name).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".webp", ".avif"].includes(fromName)) {
    return fromName;
  }

  return allowedMimeTypes[file.type] ?? ".bin";
}

function mediaUrl(media: MediaRecord): string {
  return `/api/v1/media/${media.id}`;
}

export async function uploadMedia(user: AuthUser, formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File)) {
    throw new HttpError(400, "Envía un archivo en el campo file");
  }

  const entityTypeValue = String(formData.get("entityType") ?? "");
  if (!entityTypes.includes(entityTypeValue as MediaEntityType)) {
    throw new HttpError(
      400,
      "entityType debe ser PROVIDER_PHOTO, TOURIST_PHOTO, SERVICE_PHOTO, PROVIDER_PRICE_LIST, COMPLAINT_EVIDENCE o BOOKING_RECEIPT",
    );
  }
  const entityType = entityTypeValue as MediaEntityType;

  if (!allowedMimeTypes[file.type]) {
    throw new HttpError(
      400,
      "Formato no permitido. Usa JPG, PNG, WEBP o AVIF.",
    );
  }
  if (file.size <= 0) {
    throw new HttpError(400, "El archivo está vacío");
  }
  if (file.size > MAX_BYTES) {
    throw new HttpError(413, "La imagen supera el máximo de 5 MB");
  }

  const provider =
    entityType === "PROVIDER_PHOTO" ||
    entityType === "SERVICE_PHOTO" ||
    entityType === "PROVIDER_PRICE_LIST"
      ? await getProviderProfileByUserId(user.id)
      : null;
  if (
    (entityType === "PROVIDER_PHOTO" ||
      entityType === "SERVICE_PHOTO" ||
      entityType === "PROVIDER_PRICE_LIST") &&
    !provider
  ) {
    throw new HttpError(404, "Perfil de prestador no encontrado");
  }

  let touristId: string | null = null;
  if (entityType === "TOURIST_PHOTO") {
    const tourist = await getTouristByUserId(user.id);
    if (!tourist) {
      throw new HttpError(404, "Perfil de turista no encontrado");
    }
    touristId = tourist.id;
  }

  let serviceId: string | null = null;
  if (entityType === "SERVICE_PHOTO") {
    const rawServiceId = String(formData.get("entityId") ?? "");
    if (!rawServiceId) {
      throw new HttpError(400, "Para SERVICE_PHOTO envía entityId");
    }
    const service = await findProviderService(rawServiceId);
    if (!service || service.providerId !== provider?.id) {
      throw new HttpError(404, "Servicio no encontrado");
    }
    serviceId = service.id;
  }

  let complaintId: string | null = null;
  if (entityType === "COMPLAINT_EVIDENCE") {
    const rawComplaintId = String(formData.get("entityId") ?? "");
    if (!rawComplaintId) {
      throw new HttpError(400, "Para COMPLAINT_EVIDENCE envía entityId");
    }

    const access = await getComplaintAccess(rawComplaintId);
    if (!access) {
      throw new HttpError(404, "Queja no encontrada");
    }

    const isAdmin = user.roles.includes("ADMIN");
    const allowed =
      isAdmin ||
      access.touristUserId === user.id ||
      access.hostUserId === user.id ||
      access.providerUserId === user.id;

    if (!allowed) {
      throw new HttpError(403, "No puedes adjuntar evidencia a esa queja");
    }

    complaintId = rawComplaintId;
  }

  let bookingId: string | null = null;
  if (entityType === "BOOKING_RECEIPT") {
    const rawBookingId = String(formData.get("entityId") ?? "");
    if (!rawBookingId) {
      throw new HttpError(400, "Para BOOKING_RECEIPT envía entityId");
    }

    const access = await getBookingAccess(rawBookingId);
    if (!access) {
      throw new HttpError(404, "Reserva no encontrada");
    }

    const isAdmin = user.roles.includes("ADMIN");
    const allowed =
      isAdmin ||
      access.touristUserId === user.id ||
      access.providerUserId === user.id;

    if (!allowed) {
      throw new HttpError(403, "No puedes adjuntar comprobante a esa reserva");
    }

    bookingId = rawBookingId;
  }

  const entityId =
    entityType === "PROVIDER_PHOTO" || entityType === "PROVIDER_PRICE_LIST"
      ? provider!.id
      : entityType === "TOURIST_PHOTO"
        ? touristId!
        : entityType === "SERVICE_PHOTO"
          ? serviceId!
          : entityType === "COMPLAINT_EVIDENCE"
            ? complaintId!
            : bookingId!;
  const visibility =
    entityType === "COMPLAINT_EVIDENCE" || entityType === "BOOKING_RECEIPT"
      ? "PRIVATE"
      : "PUBLIC";

  const root = mediaRoot();
  const storageKey = `${entityType.toLowerCase()}/${randomUUID()}${extensionFor(file)}`;
  const absolutePath = path.resolve(root, storageKey);
  if (!absolutePath.startsWith(`${root}${path.sep}`)) {
    throw new HttpError(400, "Ruta de archivo inválida");
  }

  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, Buffer.from(await file.arrayBuffer()));

  try {
    const media = await withTransaction(async (client) => {
      await setAuditActor(client, user.id, user.roles[0] ?? "TOURIST");

      const created = await createMedia(client, {
        ownerUserId: user.id,
        entityType,
        entityId,
        storageKey,
        originalName: file.name || null,
        mimeType: file.type,
        sizeBytes: file.size,
        visibility,
      });

      if (entityType === "PROVIDER_PHOTO") {
        await setProviderPhoto(client, provider!.id, created.id);
      } else if (entityType === "PROVIDER_PRICE_LIST") {
        await setProviderPriceList(client, provider!.id, created.id);
      } else if (entityType === "TOURIST_PHOTO") {
        await setTouristPhoto(client, touristId!, created.id);
      } else if (entityType === "SERVICE_PHOTO") {
        const locked = await lockProviderService(client, serviceId!);
        if (!locked || locked.providerId !== provider!.id) {
          throw new HttpError(404, "Servicio no encontrado");
        }
        await setServicePhoto(client, serviceId!, created.id);
      } else if (entityType === "BOOKING_RECEIPT") {
        await setBookingReceipt(client, bookingId!, created.id);
      }

      return created;
    });

    return { ...media, url: mediaUrl(media) };
  } catch (error) {
    await unlink(absolutePath).catch(() => undefined);
    throw error;
  }
}

export async function getPublicMedia(
  mediaId: string,
  user: AuthUser | null = null,
) {
  const media = await getMediaById(mediaId);
  if (!media || media.storageDriver !== "disk") {
    throw new HttpError(404, "Archivo no encontrado");
  }

  if (media.visibility !== "PUBLIC") {
    if (!user) {
      throw new HttpError(404, "Archivo no encontrado");
    }

    const isAdmin = user.roles.some(
      (role) => role === "ADMIN" || role === "AUDITOR",
    );

    if (!isAdmin) {
      let allowed = false;

      if (media.entityType === "COMPLAINT_EVIDENCE" && media.entityId) {
        const access = await getComplaintAccess(media.entityId);
        allowed =
          access !== null &&
          (access.touristUserId === user.id ||
            access.hostUserId === user.id ||
            access.providerUserId === user.id);
      }

      if (media.entityType === "BOOKING_RECEIPT" && media.entityId) {
        const access = await getBookingAccess(media.entityId);
        allowed =
          access !== null &&
          (access.touristUserId === user.id ||
            access.providerUserId === user.id);
      }

      if (!allowed) {
        throw new HttpError(404, "Archivo no encontrado");
      }
    }
  }

  const root = mediaRoot();
  const absolutePath = path.resolve(root, media.storageKey);
  if (!absolutePath.startsWith(`${root}${path.sep}`)) {
    throw new HttpError(404, "Archivo no encontrado");
  }

  const buffer = await readFile(absolutePath).catch(() => null);
  if (!buffer) {
    throw new HttpError(404, "Archivo no encontrado");
  }

  return { media, buffer };
}

export async function deleteMedia(user: AuthUser, mediaId: string) {
  const media = await getMediaById(mediaId);
  if (!media) {
    throw new HttpError(404, "Archivo no encontrado");
  }

  const isAdmin = user.roles.some(
    (role) => role === "ADMIN" || role === "AUDITOR",
  );
  if (!isAdmin && media.ownerUserId !== user.id) {
    throw new HttpError(403, "No puedes borrar este archivo");
  }

  await withTransaction(async (client) => {
    await setAuditActor(client, user.id, user.roles[0] ?? "TOURIST");
    await clearMediaReferences(client, media.id);
    await deleteMediaRecord(client, media.id);
  });

  const absolutePath = path.resolve(mediaRoot(), media.storageKey);
  await unlink(absolutePath).catch(() => undefined);

  return { id: media.id, deleted: true };
}
