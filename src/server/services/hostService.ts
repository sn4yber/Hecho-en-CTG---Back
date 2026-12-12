import "server-only";

import { HttpError } from "@/server/http/errors";
import {
  listHostAlerts,
  listHostProviders,
} from "@/server/repositories/hostRepository";
import { listHostComplaints } from "@/server/repositories/complaintRepository";
import { getHostByUserId } from "@/server/repositories/providerRepository";
import type {
  HostAlertQueryInput,
  HostComplaintQueryInput,
  HostProviderQueryInput,
} from "@/shared/schemas/hosts";

async function requireHost(userId: string) {
  const host = await getHostByUserId(userId);
  if (!host) {
    throw new HttpError(404, "Perfil de anfitrión no encontrado");
  }

  return host;
}

export async function getHostProviders(
  userId: string,
  query: HostProviderQueryInput,
) {
  const host = await requireHost(userId);
  return listHostProviders(host.id, query);
}

export async function getHostAlerts(
  userId: string,
  query: HostAlertQueryInput,
) {
  const host = await requireHost(userId);
  return listHostAlerts(host.id, query);
}

export async function getHostComplaints(
  userId: string,
  query: HostComplaintQueryInput,
) {
  const host = await requireHost(userId);
  return listHostComplaints(host.id, query);
}
