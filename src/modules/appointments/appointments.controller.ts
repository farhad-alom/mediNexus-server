import type { Request, Response } from "express";
import {
  cancelOwnAppointment,
  createAppointment,
  listAppointments,
} from "@/modules/appointments/appointments.service.js";
import {
  appointmentIdParamsSchema,
  listAppointmentsQuerySchema,
  type CancelAppointmentInput,
  type CreateAppointmentInput,
} from "@/modules/appointments/appointments.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const createAppointmentController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const body = req.body as CreateAppointmentInput;
    const appointment = await createAppointment(body, req.user);

    sendSuccess({
      res,
      statusCode: 201,
      message: `Appointment confirmed (Serial #${appointment.serialNumber})`,
      data: { appointment },
    });
  }
);

export const listAppointmentsController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const query = listAppointmentsQuerySchema.parse(req.query);
    const appointments = await listAppointments(query, req.user);

    sendSuccess({
      res,
      message: "Appointments retrieved",
      data: { appointments },
    });
  }
);

export const cancelAppointmentController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const { id } = appointmentIdParamsSchema.parse(req.params);
    const body = req.body as CancelAppointmentInput;
    const appointment = await cancelOwnAppointment(id, body.reason, req.user);

    sendSuccess({
      res,
      message: "Appointment cancelled",
      data: { appointment },
    });
  }
);
