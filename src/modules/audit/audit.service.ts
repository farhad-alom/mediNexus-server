import { Prisma } from "@prisma/client";
import { prisma } from "@/config/prisma.js";
import type { ListAuditLogsQuery } from "@/modules/audit/audit.validation.js";

export async function listAuditLogs(query: ListAuditLogsQuery) {
  const where: Prisma.AuditLogWhereInput = {
    ...(query.entityType ? { entityType: query.entityType } : {}),
    ...(query.action ? { action: { contains: query.action, mode: "insensitive" } } : {}),
  };

  return prisma.auditLog.findMany({
    where,
    include: {
      actor: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: query.limit,
  });
}
