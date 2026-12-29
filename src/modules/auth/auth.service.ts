import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import { ConflictError, UnauthorizedError } from "@/shared/errors/AppError.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "@/shared/utils/jwt.js";
import type { LoginInput, RegisterInput } from "@/modules/auth/auth.validation.js";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  doctorProfile?: {
    id: string;
    specialty: string;
    branchName: string;
    slotMinutes: number;
  } | null;
}

export interface AuthResult {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

function toSafeUser(user: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  doctorProfile?: {
    id: string;
    specialty: string;
    branchName: string;
    slotMinutes: number;
  } | null;
}): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    ...(user.doctorProfile ? { doctorProfile: user.doctorProfile } : {}),
  };
}

export async function registerPatient(input: RegisterInput): Promise<AuthResult> {
  const existing = await prisma.user.findFirst({
    where: { email: { equals: input.email, mode: "insensitive" } },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError("Email is already registered", "EMAIL_EXISTS");
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  // Public registration always creates a PATIENT account; role escalation is impossible.
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        role: Role.PATIENT,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: created.id,
        action: "USER_REGISTERED",
        entityType: "User",
        entityId: created.id,
        newStatus: Role.PATIENT,
      },
    });

    return created;
  });

  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id, user.role);

  return { user: toSafeUser(user), accessToken, refreshToken };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findFirst({
    where: { email: { equals: input.email, mode: "insensitive" } },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      passwordHash: true,
      doctorProfile: {
        select: {
          id: true,
          specialty: true,
          branchName: true,
          slotMinutes: true,
        },
      },
    },
  });

  // Always return the exact same message for missing email or wrong password.
  if (!user || !user.isActive) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordValid) {
    throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id, user.role);

  return { user: toSafeUser(user), accessToken, refreshToken };
}

export async function refreshSession(refreshToken: string | undefined): Promise<AuthResult> {
  if (!refreshToken) {
    throw new UnauthorizedError("Refresh token missing", "INVALID_REFRESH_TOKEN");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError("Invalid or expired refresh token", "INVALID_REFRESH_TOKEN");
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      doctorProfile: {
        select: {
          id: true,
          specialty: true,
          branchName: true,
          slotMinutes: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError("Invalid or inactive account", "INVALID_REFRESH_TOKEN");
  }

  const accessToken = signAccessToken(user.id, user.role);
  const newRefreshToken = signRefreshToken(user.id, user.role);

  return { user: toSafeUser(user), accessToken, refreshToken: newRefreshToken };
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      doctorProfile: {
        select: {
          id: true,
          specialty: true,
          branchName: true,
          slotMinutes: true,
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError("Account not found or inactive");
  }

  return toSafeUser(user);
}
