import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import { hasPermission, type Permission } from "@/shared/constants/permissions.js";
import { ForbiddenError, UnauthorizedError } from "@/shared/errors/AppError.js";
import { ACCESS_COOKIE_NAME, verifyAccessToken } from "@/shared/utils/jwt.js";

function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME] as string | undefined;
  return cookieToken || null;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      next(new UnauthorizedError("Invalid or expired session"));
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        doctorProfile: {
          select: { id: true },
        },
      },
    });

    if (!user || !user.isActive) {
      next(new UnauthorizedError("Invalid or inactive account"));
      return;
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      doctorProfileId: user.doctorProfile?.id ?? null,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError("You do not have permission to perform this action"));
      return;
    }

    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }

    if (!hasPermission(req.user.role, permission)) {
      next(new ForbiddenError("You do not have permission to perform this action"));
      return;
    }

    next();
  };
}
