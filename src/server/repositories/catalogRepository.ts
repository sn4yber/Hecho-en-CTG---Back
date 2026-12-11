import "server-only";

import { getDbPool } from "@/server/db";

export interface NeighborhoodCatalogItem {
  id: string;
  name: string;
  city: string;
}

export interface CategoryCatalogItem {
  id: string;
  name: string;
}

export interface HostCatalogItem {
  id: string;
  name: string;
  organizationName: string | null;
}

export async function listNeighborhoods(): Promise<NeighborhoodCatalogItem[]> {
  const result = await getDbPool().query<NeighborhoodCatalogItem>(
    `SELECT id, name, city
     FROM neighborhoods
     WHERE is_active = true
     ORDER BY city, name`,
  );
  return result.rows;
}

export async function listCategories(): Promise<CategoryCatalogItem[]> {
  const result = await getDbPool().query<CategoryCatalogItem>(
    "SELECT id, name FROM service_categories ORDER BY name",
  );
  return result.rows;
}

export async function activeNeighborhoodExistsById(id: string): Promise<boolean> {
  const result = await getDbPool().query(
    "SELECT 1 FROM neighborhoods WHERE id = $1 AND is_active = true",
    [id],
  );
  return result.rowCount === 1;
}

export async function listHostsByNeighborhood(id: string): Promise<HostCatalogItem[]> {
  const result = await getDbPool().query<HostCatalogItem>(
    `SELECT h.id, u.full_name AS name, h.organization_name AS "organizationName"
     FROM host_neighborhoods hn
     JOIN hosts h ON h.id = hn.host_id
     JOIN users u ON u.id = h.user_id
     JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'HOST'
     WHERE hn.neighborhood_id = $1 AND u.is_active = true
     ORDER BY u.full_name`,
    [id],
  );
  return result.rows;
}
