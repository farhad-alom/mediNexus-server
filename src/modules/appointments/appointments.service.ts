import { AppointmentStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors/AppError.js";
import {
  generateDoctorSlots,
  getDhakaDayOfWeek,
  getDhakaTodayDate,
  isPastDhakaSlot,
} from "@/shared/utils/dhakaTime.js";
import type { AuthUser } from "@/shared/types/express.d.js";
import type {
  CreateAppointmentInput,
  ListAppointmentsQuery,
} from "@/modules/appointments/appointments.validation.js";

function isUniqueViolation(error: unknown): { isUnique: boolean; target: string } {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    const rawTarget = error.meta?.target;
    const target = Array.isArray(rawTarget)
      ? rawTarget.join(",")
      : String(rawTarget ?? "");
    return { isUnique: true, target };
  }
  return { isUnique: false, target: "" };
}

export async function createAppointment(
  input: CreateAppointmentInput,
  actor: AuthUser
) {
  let targetPatientId = actor.id;

  if (actor.role === Role.PATIENT) {
    if (input.patientId && input.patientId !== actor.id) {
      throw new ForbiddenError("Patients can only book appointments for themselves");
    }
  } else if (actor.role === Role.RECEPTIONIST) {
    if (!input.patientId) {
      throw new BadRequestError(
        "Patient ID is required when booking as a receptionist",
        "PATIENT_REQUIRED"
      );
    }
    targetPatientId = input.patientId;
  } else {
    throw new ForbiddenError("Only patients and receptionists can book appointments");
  }

  const [doctor, patient] = await Promise.all([
    prisma.doctorProfile.findFirst({
      where: { id: input.doctorId, isActive: true, user: { isActive: true } },
      include: { user: { select: { name: true } } },
    }),
    prisma.user.findFirst({
      where: { id: targetPatientId, role: Role.PATIENT, isActive: true },
      select: { id: true, name: true, email: true, phone: true },
    }),
  ]);

  if (!doctor) {
    throw new NotFoundError("Doctor not found");
  }
  if (!patient) {
    throw new NotFoundError("Patient not found");
  }

  if (isPastDhakaSlot(input.appointmentDate, input.slotTime)) {
    throw new BadRequestError("Past dates and time slots cannot be booked", "PAST_SLOT");
  }

  const dayOfWeek = getDhakaDayOfWeek(input.appointmentDate);
  if (!doctor.workingDays.includes(dayOfWeek)) {
    throw new BadRequestError(
      "Doctor does not have clinic hours on this day",
      "OFF_DAY"
    );
  }

  const validSlots = generateDoctorSlots(
    doctor.workStartTime,
    doctor.workEndTime,
    doctor.slotMinutes
  );
  const matchedSlot = validSlots.find((s) => s.slotTime === input.slotTime);
  if (!matchedSlot) {
    throw new BadRequestError("Invalid time slot for this doctor", "INVALID_SLOT");
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const unavailability = await tx.doctorUnavailability.findUnique({
        where: {
          doctorId_date: {
            doctorId: doctor.id,
            date: input.appointmentDate,
          },
        },
        select: { reason: true },
      });

      if (unavailability) {
        throw new ConflictError(
          `Doctor is unavailable on ${input.appointmentDate}: ${unavailability.reason}`,
          "DOCTOR_UNAVAILABLE"
        );
      }

      const appointment = await tx.appointment.create({
        data: {
          patientId: patient.id,
          doctorId: doctor.id,
          createdById: actor.id,
          appointmentDate: input.appointmentDate,
          slotTime: input.slotTime,
          serialNumber: matchedSlot.serialNumber,
          status: AppointmentStatus.BOOKED,
        },
        include: {
          patient: { select: { id: true, name: true, email: true, phone: true } },
          doctor: {
            select: {
              id: true,
              specialty: true,
              branchName: true,
              slotMinutes: true,
              user: { select: { name: true } },
            },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: actor.id,
          action: "APPOINTMENT_BOOKED",
          entityType: "Appointment",
          entityId: appointment.id,
          newStatus: AppointmentStatus.BOOKED,
          metadata: {
            doctorId: doctor.id,
            patientId: patient.id,
            appointmentDate: input.appointmentDate,
            slotTime: input.slotTime,
            serialNumber: matchedSlot.serialNumber,
          },
        },
      });

      return appointment;
    });
  } catch (error) {
    const unique = isUniqueViolation(error);
    if (unique.isUnique) {
      if (unique.target.includes("patientId")) {
        throw new ConflictError(
          "Patient already has an active appointment with this doctor on this date",
          "DUPLICATE_DAILY_APPOINTMENT"
        );
      }
      throw new ConflictError(
        "This slot has just been booked. Please select another available slot.",
        "SLOT_ALREADY_BOOKED"
      );
    }
    throw error;
  }
}

export async function listAppointments(
  query: ListAppointmentsQuery,
  actor: AuthUser
) {
  const where: Prisma.AppointmentWhereInput = {};

  if (actor.role === Role.PATIENT) {
    where.patientId = actor.id;
  } else if (actor.role === Role.DOCTOR) {
    if (!actor.doctorProfileId) {
      return [];
    }
    where.doctorId = actor.doctorProfileId;
    where.appointmentDate = query.date ?? getDhakaTodayDate();
  } else if (actor.role === Role.RECEPTIONIST) {
    where.appointmentDate = query.date ?? getDhakaTodayDate();
    if (query.doctorId) {
      where.doctorId = query.doctorId;
    }
  } else {
    throw new ForbiddenError("You do not have permission to view appointments");
  }

  if (query.status) {
    where.status = query.status;
  }

  return prisma.appointment.findMany({
    where,
    include: {
      patient: {
        select: { id: true, name: true, email: true, phone: true },
      },
      doctor: {
        select: {
          id: true,
          specialty: true,
          branchName: true,
          slotMinutes: true,
          user: { select: { name: true } },
        },
      },
    },
    orderBy: [{ appointmentDate: "asc" }, { serialNumber: "asc" }],
  });
}

export async function cancelOwnAppointment(
  appointmentId: string,
  reason: string | undefined,
  actor: AuthUser
) {
  if (actor.role !== Role.PATIENT) {
    throw new ForbiddenError("Only patients can cancel their own booked appointment");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      select: { id: true, patientId: true, status: true },
    });

    if (!existing) {
      throw new NotFoundError("Appointment not found");
    }

    if (existing.patientId !== actor.id) {
      throw new ForbiddenError("You can only cancel your own appointments");
    }

    if (existing.status !== AppointmentStatus.BOOKED) {
      throw new ConflictError(
        `Cannot cancel appointment in ${existing.status} status`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason ?? "Cancelled by patient",
        cancelledById: actor.id,
        cancelledAt: new Date(),
      },
      include: {
        doctor: {
          select: {
            id: true,
            specialty: true,
            branchName: true,
            user: { select: { name: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "APPOINTMENT_CANCELLED",
        entityType: "Appointment",
        entityId: updated.id,
        oldStatus: AppointmentStatus.BOOKED,
        newStatus: AppointmentStatus.CANCELLED,
        metadata: {
          reason: updated.cancellationReason,
        },
      },
    });

    return updated;
  });
}
