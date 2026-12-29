import { AppointmentStatus } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import { ConflictError, NotFoundError } from "@/shared/errors/AppError.js";
import {
  generateDoctorSlots,
  getDhakaDayOfWeek,
  getDhakaTodayDate,
  isPastDhakaDate,
  isPastDhakaSlot,
} from "@/shared/utils/dhakaTime.js";
import type { MarkUnavailableBody } from "@/modules/doctors/doctors.validation.js";

export interface DoctorSummary {
  id: string;
  userId: string;
  name: string;
  specialty: string;
  branchName: string;
  slotMinutes: number;
  workStartTime: string;
  workEndTime: string;
  workingDays: number[];
}

export interface DoctorSlotItem {
  slotTime: string;
  serialNumber: number;
  available: boolean;
  reason?: "BOOKED" | "PAST" | "UNAVAILABLE" | "OFF_DAY";
}

export async function listDoctors(specialty?: string): Promise<DoctorSummary[]> {
  const rows = await prisma.doctorProfile.findMany({
    where: {
      isActive: true,
      user: { isActive: true },
      ...(specialty
        ? { specialty: { contains: specialty, mode: "insensitive" } }
        : {}),
    },
    include: {
      user: {
        select: { name: true },
      },
    },
    orderBy: [{ specialty: "asc" }, { user: { name: "asc" } }],
  });

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    specialty: row.specialty,
    branchName: row.branchName,
    slotMinutes: row.slotMinutes,
    workStartTime: row.workStartTime,
    workEndTime: row.workEndTime,
    workingDays: row.workingDays,
  }));
}

export async function getDoctorSlots(doctorId: string, requestedDate?: string) {
  const date = requestedDate ?? getDhakaTodayDate();

  const doctor = await prisma.doctorProfile.findFirst({
    where: { id: doctorId, isActive: true, user: { isActive: true } },
    include: {
      user: { select: { name: true } },
    },
  });

  if (!doctor) {
    throw new NotFoundError("Doctor not found");
  }

  const [unavailability, bookedAppointments] = await Promise.all([
    prisma.doctorUnavailability.findUnique({
      where: { doctorId_date: { doctorId, date } },
      select: { id: true, reason: true, createdAt: true },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        appointmentDate: date,
        status: { not: AppointmentStatus.CANCELLED },
      },
      select: { slotTime: true },
    }),
  ]);

  const bookedTimes = new Set(bookedAppointments.map((a) => a.slotTime));
  const dayOfWeek = getDhakaDayOfWeek(date);
  const isWorkingDay = doctor.workingDays.includes(dayOfWeek);
  const pastDate = isPastDhakaDate(date);

  const generated = generateDoctorSlots(
    doctor.workStartTime,
    doctor.workEndTime,
    doctor.slotMinutes
  );

  const slots: DoctorSlotItem[] = generated.map((slot) => {
    if (unavailability) {
      return { ...slot, available: false, reason: "UNAVAILABLE" };
    }
    if (pastDate || isPastDhakaSlot(date, slot.slotTime)) {
      return { ...slot, available: false, reason: "PAST" };
    }
    if (!isWorkingDay) {
      return { ...slot, available: false, reason: "OFF_DAY" };
    }
    if (bookedTimes.has(slot.slotTime)) {
      return { ...slot, available: false, reason: "BOOKED" };
    }
    return { ...slot, available: true };
  });

  return {
    doctor: {
      id: doctor.id,
      userId: doctor.userId,
      name: doctor.user.name,
      specialty: doctor.specialty,
      branchName: doctor.branchName,
      slotMinutes: doctor.slotMinutes,
      workStartTime: doctor.workStartTime,
      workEndTime: doctor.workEndTime,
      workingDays: doctor.workingDays,
    },
    date,
    isWorkingDay,
    isUnavailable: Boolean(unavailability),
    unavailabilityReason: unavailability?.reason ?? null,
    slots,
  };
}

export async function markDoctorUnavailable(
  doctorId: string,
  input: MarkUnavailableBody,
  actorId: string
) {
  const doctor = await prisma.doctorProfile.findFirst({
    where: { id: doctorId, isActive: true },
    select: { id: true, user: { select: { name: true } } },
  });

  if (!doctor) {
    throw new NotFoundError("Doctor not found");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.doctorUnavailability.findUnique({
      where: { doctorId_date: { doctorId, date: input.date } },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictError(
        "Doctor is already marked unavailable on this date",
        "ALREADY_UNAVAILABLE"
      );
    }

    const unavailability = await tx.doctorUnavailability.create({
      data: {
        doctorId,
        date: input.date,
        reason: input.reason,
        markedById: actorId,
      },
    });

    const affected = await tx.appointment.findMany({
      where: {
        doctorId,
        appointmentDate: input.date,
        status: { in: [AppointmentStatus.BOOKED, AppointmentStatus.WAITING] },
      },
      select: { id: true, status: true },
    });

    if (affected.length > 0) {
      const now = new Date();
      await tx.appointment.updateMany({
        where: {
          id: { in: affected.map((a) => a.id) },
        },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancellationReason: input.reason,
          cancelledById: actorId,
          cancelledAt: now,
        },
      });

      await tx.auditLog.createMany({
        data: affected.map((appt) => ({
          actorId,
          action: "APPOINTMENT_CANCELLED_UNAVAILABLE",
          entityType: "Appointment",
          entityId: appt.id,
          oldStatus: appt.status,
          newStatus: AppointmentStatus.CANCELLED,
          metadata: {
            doctorId,
            date: input.date,
            reason: input.reason,
          },
        })),
      });
    }

    await tx.auditLog.create({
      data: {
        actorId,
        action: "DOCTOR_MARKED_UNAVAILABLE",
        entityType: "DoctorUnavailability",
        entityId: unavailability.id,
        newStatus: "UNAVAILABLE",
        metadata: {
          doctorId,
          doctorName: doctor.user.name,
          date: input.date,
          reason: input.reason,
          cancelledCount: affected.length,
        },
      },
    });

    return {
      unavailability,
      cancelledCount: affected.length,
    };
  });
}

export async function listUnavailabilities() {
  const today = getDhakaTodayDate();
  return prisma.doctorUnavailability.findMany({
    where: { date: { gte: today } },
    include: {
      doctor: {
        include: {
          user: { select: { name: true } },
        },
      },
      markedBy: {
        select: { name: true },
      },
    },
    orderBy: [{ date: "asc" }, { createdAt: "desc" }],
  });
}
