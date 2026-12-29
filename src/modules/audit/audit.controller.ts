import type { Request, Response } from "express";
import { listAuditLogs } from "@/modules/audit/audit.service.js";
import { listAuditLogsQuerySchema } from "@/modules/audit/audit.validation.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const listAuditLogsController = catchAsync(
  async (req: Request, res: Response) => {
    const query = listAuditLogsQuerySchema.parse(req.query);
    const logs = await listAuditLogs(query);

    sendSuccess({
      res,
      message: "Audit logs retrieved",
      data: { logs },
    });
  }
);
