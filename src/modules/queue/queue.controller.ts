import type { Request, Response } from "express";
import {
  callNextPatient,
  checkInAppointment,
  completeConsultation,
  getLiveQueue,
} from "@/modules/queue/queue.service.js";
import {
  appointmentIdParamSchema,
  callNextBodySchema,
  liveQueueQuerySchema,
} from "@/modules/queue/queue.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const checkInController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { appointmentId } = appointmentIdParamSchema.parse(req.params);
  const appointment = await checkInAppointment(appointmentId, req.user);

  sendSuccess({
    res,
    message: `Patient checked in (Serial #${appointment.serialNumber})`,
    data: { appointment },
  });
});

export const callNextController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { date } = callNextBodySchema.parse(req.body ?? {});
  const appointment = await callNextPatient(req.user, date);

  sendSuccess({
    res,
    message: `Called Serial #${appointment.serialNumber}`,
    data: { appointment },
  });
});

export const completeController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { appointmentId } = appointmentIdParamSchema.parse(req.params);
  const appointment = await completeConsultation(appointmentId, req.user);

  sendSuccess({
    res,
    message: `Completed consultation (Serial #${appointment.serialNumber})`,
    data: { appointment },
  });
});

export const liveQueueController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const { date } = liveQueueQuerySchema.parse(req.query);
  const queue = await getLiveQueue(req.user, date);

  sendSuccess({
    res,
    message: "Live queue retrieved",
    data: queue,
  });
});
