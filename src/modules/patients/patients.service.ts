import { Prisma, Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import { NotFoundError } from "@/shared/errors/AppError.js";
import type { UpdateOwnProfileInput } from "@/modules/patients/patients.validation.js";

export interface PatientSummary {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: Date;
}

export async function getOwnPatientProfile(userId: string): Promise<PatientSummary> {
  const patient = await prisma.user.findFirst({
    where: { id: userId, role: Role.PATIENT, isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      createdAt: true,
    },
  });

  if (!patient) {
    throw new NotFoundError("Patient profile not found");
  }

  return patient;
}

export async function updateOwnPatientProfile(
  userId: string,
  input: UpdateOwnProfileInput
): Promise<PatientSummary> {
  const existing = await prisma.user.findFirst({
    where: { id: userId, role: Role.PATIENT, isActive: true },
    select: { id: true, name: true, phone: true },
  });

  if (!existing) {
    throw new NotFoundError("Patient profile not found");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "PATIENT_PROFILE_UPDATED",
        entityType: "User",
        entityId: userId,
        metadata: {
          updatedFields: Object.keys(input),
        },
      },
    });

    return updated;
  });
}

export async function searchPatients(
  search: string | undefined,
  page: number,
  limit: number
): Promise<{
  patients: PatientSummary[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}> {
  const where: Prisma.UserWhereInput = {
    role: Role.PATIENT,
    isActive: true,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, patients] = await prisma.$transaction([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return {
    patients,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
