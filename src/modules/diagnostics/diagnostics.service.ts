import { Prisma, ReportStatus, Role } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/shared/errors/AppError.js";
import type { AuthUser } from "@/shared/types/express.d.js";
import type {
  CreateOrderInput,
  CreateTestInput,
  ListOrdersQuery,
  UpdateOrderStatusInput,
  UpdateTestInput,
} from "@/modules/diagnostics/diagnostics.validation.js";

export async function listDiagnosticTests(
  search?: string,
  category?: string,
  includeInactive = false
) {
  const where: Prisma.DiagnosticTestWhereInput = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(category ? { category: { equals: category, mode: "insensitive" } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { code: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  return prisma.diagnosticTest.findMany({
    where,
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
}

export async function createDiagnosticTest(input: CreateTestInput) {
  const existing = await prisma.diagnosticTest.findUnique({
    where: { code: input.code },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError("Test code already exists", "TEST_CODE_EXISTS");
  }

  return prisma.diagnosticTest.create({
    data: {
      code: input.code,
      name: input.name,
      category: input.category,
      description: input.description ?? null,
      sampleType: input.sampleType,
      price: input.price,
    },
  });
}

export async function updateDiagnosticTest(id: string, input: UpdateTestInput) {
  const existing = await prisma.diagnosticTest.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new NotFoundError("Diagnostic test not found");
  }

  return prisma.diagnosticTest.update({
    where: { id },
    data: input,
  });
}

export async function createDiagnosticOrder(
  input: CreateOrderInput,
  actor: AuthUser
) {
  if (
    actor.role !== Role.RECEPTIONIST &&
    actor.role !== Role.DOCTOR &&
    actor.role !== Role.LAB_STAFF
  ) {
    throw new ForbiddenError("Patients cannot create diagnostic lab orders directly");
  }

  const [patient, test] = await Promise.all([
    prisma.user.findFirst({
      where: { id: input.patientId, role: Role.PATIENT, isActive: true },
      select: { id: true },
    }),
    prisma.diagnosticTest.findFirst({
      where: { id: input.testId, isActive: true },
      select: { id: true, code: true, name: true },
    }),
  ]);

  if (!patient) throw new NotFoundError("Patient not found");
  if (!test) throw new NotFoundError("Active diagnostic test not found");

  const resolvedDoctorId =
    input.doctorId ??
    (actor.role === Role.DOCTOR ? actor.doctorProfileId ?? undefined : undefined);

  const orderCode = `DX-${Date.now().toString().slice(-6)}-${Math.random()
    .toString(36)
    .slice(2, 5)
    .toUpperCase()}`;

  return prisma.$transaction(async (tx) => {
    const order = await tx.diagnosticReport.create({
      data: {
        orderCode,
        patientId: patient.id,
        testId: test.id,
        doctorId: resolvedDoctorId ?? null,
        notes: input.notes ?? null,
        status: ReportStatus.PENDING_SAMPLE,
        createdById: actor.id,
      },
      include: {
        patient: { select: { id: true, name: true, email: true, phone: true } },
        test: true,
        doctor: {
          select: {
            id: true,
            specialty: true,
            user: { select: { name: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "DIAGNOSTIC_ORDER_CREATED",
        entityType: "DiagnosticReport",
        entityId: order.id,
        newStatus: ReportStatus.PENDING_SAMPLE,
        metadata: {
          orderCode,
          testCode: test.code,
          patientId: patient.id,
        },
      },
    });

    return order;
  });
}

export async function listDiagnosticOrders(
  query: ListOrdersQuery,
  actor: AuthUser
) {
  const where: Prisma.DiagnosticReportWhereInput = {};

  if (actor.role === Role.PATIENT) {
    // Business rule: Patients see only their own READY reports.
    where.patientId = actor.id;
    where.status = ReportStatus.READY;
  } else if (actor.role === Role.DOCTOR) {
    if (query.status) {
      where.status = query.status;
    } else {
      where.OR = [
        { status: ReportStatus.AWAITING_APPROVAL },
        ...(actor.doctorProfileId ? [{ doctorId: actor.doctorProfileId }] : []),
      ];
    }
  } else if (actor.role === Role.LAB_STAFF || actor.role === Role.RECEPTIONIST) {
    if (query.status) {
      where.status = query.status;
    }
  } else {
    throw new ForbiddenError("You do not have permission to view diagnostic orders");
  }

  if (query.search) {
    where.AND = [
      {
        OR: [
          { orderCode: { contains: query.search, mode: "insensitive" } },
          { patient: { name: { contains: query.search, mode: "insensitive" } } },
          { test: { name: { contains: query.search, mode: "insensitive" } } },
        ],
      },
    ];
  }

  return prisma.diagnosticReport.findMany({
    where,
    include: {
      patient: { select: { id: true, name: true, email: true, phone: true } },
      test: true,
      doctor: {
        select: {
          id: true,
          specialty: true,
          user: { select: { name: true } },
        },
      },
      approvedBy: { select: { id: true, name: true } },
      collectedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function updateDiagnosticOrderStatus(
  id: string,
  input: UpdateOrderStatusInput,
  actor: AuthUser
) {
  if (actor.role !== Role.LAB_STAFF) {
    throw new ForbiddenError("Only lab staff can update sample & processing status");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.diagnosticReport.findUnique({
      where: { id },
      select: { id: true, status: true, sampleCollectedAt: true, resultText: true },
    });

    if (!existing) {
      throw new NotFoundError("Diagnostic order not found");
    }

    const validNext =
      (existing.status === ReportStatus.PENDING_SAMPLE &&
        input.status === ReportStatus.PROCESSING) ||
      (existing.status === ReportStatus.PROCESSING &&
        input.status === ReportStatus.AWAITING_APPROVAL);

    if (!validNext) {
      throw new ConflictError(
        `Invalid status transition from ${existing.status} to ${input.status}`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    if (
      input.status === ReportStatus.AWAITING_APPROVAL &&
      !input.resultText?.trim() &&
      !existing.resultText
    ) {
      throw new BadRequestError(
        "Result text is required before submitting for doctor approval",
        "RESULT_REQUIRED"
      );
    }

    const updated = await tx.diagnosticReport.update({
      where: { id },
      data: {
        status: input.status,
        ...(input.status === ReportStatus.PROCESSING
          ? {
              sampleCollectedAt: existing.sampleCollectedAt ?? new Date(),
              collectedById: actor.id,
            }
          : {}),
        ...(input.resultText !== undefined ? { resultText: input.resultText } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        patient: { select: { id: true, name: true, email: true, phone: true } },
        test: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "REPORT_STATUS_UPDATED",
        entityType: "DiagnosticReport",
        entityId: updated.id,
        oldStatus: existing.status,
        newStatus: input.status,
      },
    });

    return updated;
  });
}

export async function approveDiagnosticReport(id: string, actor: AuthUser) {
  if (actor.role !== Role.DOCTOR) {
    throw new ForbiddenError("Only a doctor can approve diagnostic reports");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.diagnosticReport.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new NotFoundError("Diagnostic report not found");
    }

    if (existing.status !== ReportStatus.AWAITING_APPROVAL) {
      throw new ConflictError(
        `Cannot approve report in ${existing.status} status`,
        "INVALID_STATUS_TRANSITION"
      );
    }

    const updated = await tx.diagnosticReport.update({
      where: { id },
      data: {
        status: ReportStatus.READY,
        approvedById: actor.id,
        approvedAt: new Date(),
      },
      include: {
        patient: { select: { id: true, name: true, email: true, phone: true } },
        test: true,
        approvedBy: { select: { id: true, name: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        action: "REPORT_APPROVED",
        entityType: "DiagnosticReport",
        entityId: updated.id,
        oldStatus: ReportStatus.AWAITING_APPROVAL,
        newStatus: ReportStatus.READY,
      },
    });

    return updated;
  });
}
