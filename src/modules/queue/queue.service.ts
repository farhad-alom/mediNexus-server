import { AppointmentStatus, Prisma, Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors/AppError.js";
import type { AuthUser } from "@/shared/types/express.d.js";
import { getDhakaTodayDate } from "@/shared/utils/dhakaTime.js";

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

export async function checkInAppointment(appointmentId: string, actor: AuthUser) {
  if (actor.role !== Role.RECEPTIONIST) {
    throw new ForbiddenError("Only receptionists can check patients in");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      select: {
        id: true,
        status: true,
        serialNumber: true,
        doctorId: true,
        appointmentDate: true,
      },
    });

    if (!existing) {
      throw new NotFoundError("Appointment not found");
    }

    if (existing.status !== AppointmentStatus.BOOKED) {
      throw new ConflictError(
        `Cannot check in appointment in ${existing.status} status`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.WAITING,
        checkedInAt: new Date(),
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
        action: "QUEUE_CHECKED_IN",
        entityType: "Appointment",
        entityId: updated.id,
        oldStatus: AppointmentStatus.BOOKED,
        newStatus: AppointmentStatus.WAITING,
        metadata: {
          doctorId: existing.doctorId,
          appointmentDate: existing.appointmentDate,
          serialNumber: existing.serialNumber,
        },
      },
    });

    return updated;
  });
}

export async function callNextPatient(actor: AuthUser, requestedDate?: string) {
  if (actor.role !== Role.DOCTOR || !actor.doctorProfileId) {
    throw new ForbiddenError("Only doctors can call the next patient");
  }

  const doctorId = actor.doctorProfileId;
  const date = requestedDate ?? getDhakaTodayDate();

  try {
    return await prisma.$transaction(async (tx) => {
      const currentInProgress = await tx.appointment.findFirst({
        where: {
          doctorId,
          status: AppointmentStatus.IN_PROGRESS,
        },
        select: { id: true, serialNumber: true },
      });

      if (currentInProgress) {
        throw new ConflictError(
          `Complete the current consultation (Serial #${currentInProgress.serialNumber}) before calling next`,
          "CONSULTATION_IN_PROGRESS"
        );
      }

      const nextWaiting = await tx.appointment.findFirst({
        where: {
          doctorId,
          appointmentDate: date,
          status: AppointmentStatus.WAITING,
        },
        orderBy: { serialNumber: "asc" },
        select: { id: true, serialNumber: true },
      });

      if (!nextWaiting) {
        throw new NotFoundError("No patients waiting", "EMPTY_QUEUE");
      }

      const updated = await tx.appointment.update({
        where: { id: nextWaiting.id },
        data: {
          status: AppointmentStatus.IN_PROGRESS,
          calledAt: new Date(),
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
          action: "QUEUE_CALLED_NEXT",
          entityType: "Appointment",
          entityId: updated.id,
          oldStatus: AppointmentStatus.WAITING,
          newStatus: AppointmentStatus.IN_PROGRESS,
          metadata: {
            doctorId,
            appointmentDate: date,
            serialNumber: updated.serialNumber,
          },
        },
      });

      return updated;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError(
        "A patient is already IN_PROGRESS. Complete the current consultation before calling next.",
        "CONSULTATION_IN_PROGRESS"
      );
    }
    throw error;
  }
}

export async function completeConsultation(appointmentId: string, actor: AuthUser) {
  if (actor.role !== Role.DOCTOR || !actor.doctorProfileId) {
    throw new ForbiddenError("Only doctors can complete consultations");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.appointment.findUnique({
      where: { id: appointmentId },
      select: {
        id: true,
        doctorId: true,
        status: true,
        serialNumber: true,
        appointmentDate: true,
      },
    });

    if (!existing) {
      throw new NotFoundError("Appointment not found");
    }

    if (existing.doctorId !== actor.doctorProfileId) {
      throw new ForbiddenError("You can only complete appointments in your own queue");
    }

    if (existing.status !== AppointmentStatus.IN_PROGRESS) {
      throw new ConflictError(
        `Cannot complete appointment in ${existing.status} status`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    const updated = await tx.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.DONE,
        completedAt: new Date(),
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
        action: "QUEUE_COMPLETED",
        entityType: "Appointment",
        entityId: updated.id,
        oldStatus: AppointmentStatus.IN_PROGRESS,
        newStatus: AppointmentStatus.DONE,
        metadata: {
          doctorId: existing.doctorId,
          appointmentDate: existing.appointmentDate,
          serialNumber: existing.serialNumber,
        },
      },
    });

    return updated;
  });
}

export async function getLiveQueue(actor: AuthUser, requestedDate?: string) {
  const date = requestedDate ?? getDhakaTodayDate();
  const polledAt = new Date().toISOString();

  if (actor.role === Role.PATIENT) {
    // Privacy-safe: patient sees only their own appointment + anonymous aheadCount & nowServingSerial.
    const ownAppointments = await prisma.appointment.findMany({
      where: {
        patientId: actor.id,
        appointmentDate: date,
        status: { not: AppointmentStatus.CANCELLED },
      },
      include: {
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
      orderBy: { serialNumber: "asc" },
    });

    const entries = await Promise.all(
      ownAppointments.map(async (appt) => {
        const [inProgress, aheadCount] = await Promise.all([
          prisma.appointment.findFirst({
            where: {
              doctorId: appt.doctorId,
              appointmentDate: date,
              status: AppointmentStatus.IN_PROGRESS,
            },
            select: { serialNumber: true },
          }),
          prisma.appointment.count({
            where: {
              doctorId: appt.doctorId,
              appointmentDate: date,
              status: AppointmentStatus.WAITING,
              serialNumber: { lt: appt.serialNumber },
            },
          }),
        ]);

        const effectiveAhead =
          appt.status === AppointmentStatus.WAITING || appt.status === AppointmentStatus.BOOKED
            ? aheadCount + (inProgress ? 1 : 0)
            : 0;

        return {
          appointmentId: appt.id,
          doctorId: appt.doctorId,
          doctorName: appt.doctor.user.name,
          specialty: appt.doctor.specialty,
          branchName: appt.doctor.branchName,
          appointmentDate: appt.appointmentDate,
          slotTime: appt.slotTime,
          mySerial: appt.serialNumber,
          myStatus: appt.status,
          nowServingSerial: inProgress?.serialNumber ?? null,
          aheadCount: effectiveAhead,
          estimatedWaitMinutes: effectiveAhead * appt.doctor.slotMinutes,
        };
      })
    );

    return {
      role: actor.role,
      date,
      polledAt,
      entries,
    };
  }

  if (actor.role === Role.DOCTOR) {
    if (!actor.doctorProfileId) {
      throw new ForbiddenError("Doctor profile not found");
    }

    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId: actor.doctorProfileId,
        appointmentDate: date,
        status: { not: AppointmentStatus.CANCELLED },
      },
      include: {
        patient: { select: { id: true, name: true, email: true, phone: true } },
      },
      orderBy: { serialNumber: "asc" },
    });

    const inProgress =
      appointments.find((a) => a.status === AppointmentStatus.IN_PROGRESS) ?? null;
    const waiting = appointments.filter((a) => a.status === AppointmentStatus.WAITING);
    const completedCount = appointments.filter(
      (a) => a.status === AppointmentStatus.DONE
    ).length;
    const bookedCount = appointments.filter(
      (a) => a.status === AppointmentStatus.BOOKED
    ).length;

    return {
      role: actor.role,
      date,
      polledAt,
      inProgress,
      waiting,
      completedCount,
      bookedCount,
    };
  }

  if (actor.role === Role.RECEPTIONIST) {
    const doctors = await prisma.doctorProfile.findMany({
      where: { isActive: true, user: { isActive: true } },
      include: {
        user: { select: { name: true } },
        appointments: {
          where: {
            appointmentDate: date,
            status: { not: AppointmentStatus.CANCELLED },
          },
          include: {
            patient: { select: { id: true, name: true, email: true, phone: true } },
          },
          orderBy: { serialNumber: "asc" },
        },
      },
      orderBy: { user: { name: "asc" } },
    });

    const boards = doctors.map((doc) => ({
      doctorId: doc.id,
      doctorName: doc.user.name,
      specialty: doc.specialty,
      slotMinutes: doc.slotMinutes,
      inProgress:
        doc.appointments.find((a) => a.status === AppointmentStatus.IN_PROGRESS) ??
        null,
      waiting: doc.appointments.filter((a) => a.status === AppointmentStatus.WAITING),
      booked: doc.appointments.filter((a) => a.status === AppointmentStatus.BOOKED),
      completedCount: doc.appointments.filter(
        (a) => a.status === AppointmentStatus.DONE
      ).length,
    }));

    return {
      role: actor.role,
      date,
      polledAt,
      boards,
    };
  }

  throw new ForbiddenError("You do not have permission to view the live queue");
}
