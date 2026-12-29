import { z } from "zod";

export const listAuditLogsQuerySchema = z.object({
  entityType: z.string().trim().max(50).optional(),
  action: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
