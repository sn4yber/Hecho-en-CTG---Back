import { jsonError } from "@/server/http/errors";
import { getPlatformFeeConfig } from "@/server/services/platformFeeService";

export async function GET() {
  try {
    const config = await getPlatformFeeConfig();
    return Response.json({
      feeRate: config.feeRate,
      maxFeeCapCop: config.maxFeeCapCop,
    });
  } catch (error) {
    return jsonError(error);
  }
}
