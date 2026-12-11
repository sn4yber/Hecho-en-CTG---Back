import "server-only";

import { HttpError } from "@/server/http/errors";
import {
  activeNeighborhoodExistsById,
  listCategories,
  listHostsByNeighborhood,
  listNeighborhoods,
} from "@/server/repositories/catalogRepository";

export async function getNeighborhoodCatalog() {
  return listNeighborhoods();
}

export async function getCategoryCatalog() {
  return listCategories();
}

export async function getHostsForNeighborhood(id: string) {
  if (!(await activeNeighborhoodExistsById(id))) {
    throw new HttpError(404, "Barrio no encontrado");
  }

  return listHostsByNeighborhood(id);
}
