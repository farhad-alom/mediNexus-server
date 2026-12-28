import type { NextFunction, Request, Response } from "express";
import { NotFoundError } from "@/shared/errors/AppError.js";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`, "ROUTE_NOT_FOUND"));
}
