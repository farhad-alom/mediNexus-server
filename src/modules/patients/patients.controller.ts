import type { Request, Response } from "express";
import {
  getOwnPatientProfile,
  searchPatients,
  updateOwnPatientProfile,
} from "@/modules/patients/patients.service.js";
import {
  searchPatientsQuerySchema,
  type UpdateOwnProfileInput,
} from "@/modules/patients/patients.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const getMyProfileController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const patient = await getOwnPatientProfile(req.user.id);

  sendSuccess({
    res,
    message: "Patient profile retrieved",
    data: { patient },
  });
});

export const updateMyProfileController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw new UnauthorizedError("Authentication required");
    }

    const body = req.body as UpdateOwnProfileInput;
    const patient = await updateOwnPatientProfile(req.user.id, body);

    sendSuccess({
      res,
      message: "Patient profile updated",
      data: { patient },
    });
  }
);

export const searchPatientsController = catchAsync(
  async (req: Request, res: Response) => {
    const query = searchPatientsQuerySchema.parse(req.query);
    const result = await searchPatients(query.search, query.page, query.limit);

    sendSuccess({
      res,
      message: "Patients retrieved",
      data: { patients: result.patients },
      meta: result.meta,
    });
  }
);
