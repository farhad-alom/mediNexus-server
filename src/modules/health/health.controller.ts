import type { Request, Response } from "express";
import { getHealthStatus } from "@/modules/health/health.service.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";

export function checkHealth(_req: Request, res: Response): void {
  const health = getHealthStatus();

  sendSuccess({
    res,
    statusCode: 200,
    message: "Server is healthy",
    data: health,
  });
}
