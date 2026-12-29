import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import { listAuditLogsController } from "@/modules/audit/audit.controller.js";
import { listAuditLogsQuerySchema } from "@/modules/audit/audit.validation.js";

const auditRouter = Router();

auditRouter.use(authenticate);

// Read-only immutable audit log endpoint (staff only; no update/delete endpoints).
auditRouter.get(
  "/",
  authorize(Role.RECEPTIONIST, Role.DOCTOR, Role.LAB_STAFF),
  validateRequest({ query: listAuditLogsQuerySchema }),
  listAuditLogsController
);

export { auditRouter };
