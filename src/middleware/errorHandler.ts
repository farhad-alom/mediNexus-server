import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "@/config/env.js";
import { AppError } from "@/shared/errors/AppError.js";
import { sendError } from "@/shared/utils/apiResponse.js";

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId;

  if (err instanceof AppError) {
    sendError({
      res,
      statusCode: err.statusCode,
      message: err.message,
      code: err.code,
      details: err.details,
      requestId,
    });
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.map(String).join(".") || "root",
      message: issue.message,
    }));

    sendError({
      res,
      statusCode: 400,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      details,
      requestId,
    });
    return;
  }

  if (err instanceof SyntaxError && "status" in err && err.status === 400) {
    sendError({
      res,
      statusCode: 400,
      message: "Invalid JSON payload",
      code: "INVALID_JSON",
      requestId,
    });
    return;
  }

  const errorMessage = err instanceof Error ? err.message : "An unexpected error occurred";
  console.error(`[${requestId ?? "no-request-id"}] Unhandled error:`, err);

  sendError({
    res,
    statusCode: 500,
    message: env.NODE_ENV === "production" ? "Internal server error" : errorMessage,
    code: "INTERNAL_SERVER_ERROR",
    requestId,
  });
}
