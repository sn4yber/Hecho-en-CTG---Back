import "server-only";

import { setAuditActor, withTransaction } from "@/server/db";
import {
  createFeeBreakdown,
  getActiveFeeConfig,
  updateFeeConfig,
  type PlatformFeeConfig,
} from "@/server/repositories/platformFeeRepository";

export function calculatePlatformFee(
  providerPriceCop: number,
  config: PlatformFeeConfig,
) {
  const platformFeeCop = Math.min(
    Math.round(providerPriceCop * config.feeRate),
    config.maxFeeCapCop,
  );

  const gatewayShareCop = Math.round(platformFeeCop * config.gatewayShare);
  const formalizationShareCop = Math.round(
    platformFeeCop * config.formalizationShare,
  );
  const communityShareCop = Math.round(
    platformFeeCop * config.communityShare,
  );
  const platformOpShareCop =
    platformFeeCop -
    gatewayShareCop -
    formalizationShareCop -
    communityShareCop;

  return {
    platformFeeCop,
    remainingAmountCop: providerPriceCop,
    breakdown: {
      gatewayShareCop,
      formalizationShareCop,
      communityShareCop,
      platformOpShareCop,
    },
  };
}

export async function getPlatformFeeConfig() {
  return getActiveFeeConfig();
}

export async function updatePlatformFeeConfig(
  adminUserId: string,
  input: {
    feeRate: number;
    maxFeeCapCop: number;
    gatewayShare: number;
    formalizationShare: number;
    communityShare: number;
    platformOpShare: number;
  },
) {
  return withTransaction(async (client) => {
    await setAuditActor(client, adminUserId, "ADMIN");
    return updateFeeConfig(client, input);
  });
}

export async function saveFeeBreakdown(
  client: Parameters<typeof createFeeBreakdown>[0],
  bookingId: string,
  breakdown: {
    gatewayShareCop: number;
    formalizationShareCop: number;
    communityShareCop: number;
    platformOpShareCop: number;
  },
) {
  await createFeeBreakdown(client, { bookingId, ...breakdown });
}
