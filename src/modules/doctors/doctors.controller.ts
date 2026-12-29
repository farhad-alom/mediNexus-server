import type { Request, Response } from "express";
import {
  getDoctorSlots,
  listDoctors,
  listUnavailabilities,
  markDoctorUnavailable,
} from "@/modules/doctors/doctors.service.js";
import {
  doctorSlotsParamsSchema,
  doctorSlotsQuerySchema,
  listDoctorsQuerySchema,
  type MarkUnavailableBody,
} from "@/modules/doctors/doctors.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const listDoctorsController = catchAsync(async (req: Request, res: Response) => {
  const query = listDoctorsQuerySchema.parse(req.query);
  const doctors = await listDoctors(query.specialty);

  sendSuccess({
    res,
    message: "Doctors retrieved",
    data: { doctors },
  });
});

export const getDoctorSlotsController = catchAsync(
  async (req: Request, res: Response) => {
    const { doctorId } = doctorSlotsParamsSchema.parse(req.params);
    const { date } = doctorSlotsQuerySchema.parse(req.query);
    const result = await getDoctorSlots(doctorId, date);

    sendSuccess({
      res,
      message: "Doctor slots retrieved",
      data: result,
    });
  }
);

export const markDoctorUnavailableController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const { doctorId } = doctorSlotsParamsSchema.parse(req.params);
    const body = req.body as MarkUnavailableBody;
    const result = await markDoctorUnavailable(doctorId, body, req.user.id);

    sendSuccess({
      res,
      statusCode: 201,
      message: `Doctor marked unavailable. ${result.cancelledCount} appointment(s) cancelled.`,
      data: result,
    });
  }
);

export const listUnavailabilitiesController = catchAsync(
  async (_req: Request, res: Response) => {
    const unavailabilities = await listUnavailabilities();

    sendSuccess({
      res,
      message: "Doctor unavailabilities retrieved",
      data: { unavailabilities },
    });
  }
);
