import type { Response } from "express";
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  PaginationMeta,
  ValidationIssue,
} from "@/shared/types/api.types.js";

interface SendSuccessOptions<T> {
  res: Response;
  statusCode?: number;
  message: string;
  data: T;
  meta?: PaginationMeta | Record<string, unknown>;
}

interface SendErrorOptions {
  res: Response;
  statusCode?: number;
  message: string;
  code: string;
  details?: ValidationIssue[] | Record<string, unknown>;
  requestId?: string;
}

export function sendSuccess<T>({
  res,
  statusCode = 200,
  message,
  data,
  meta,
}: SendSuccessOptions<T>): Response<ApiSuccessResponse<T>> {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  };

  return res.status(statusCode).json(payload);
}

export function sendError({
  res,
  statusCode = 500,
  message,
  code,
  details,
  requestId,
}: SendErrorOptions): Response<ApiErrorResponse> {
  const payload: ApiErrorResponse = {
    success: false,
    message,
    error: {
      code,
      ...(details ? { details } : {}),
    },
    ...(requestId ? { requestId } : {}),
  };

  return res.status(statusCode).json(payload);
}
