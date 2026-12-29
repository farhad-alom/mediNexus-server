import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  getDoctorSlotsController,
  listDoctorsController,
  listUnavailabilitiesController,
  markDoctorUnavailableController,
} from "@/modules/doctors/doctors.controller.js";
import {
  doctorSlotsParamsSchema,
  doctorSlotsQuerySchema,
  listDoctorsQuerySchema,
  markUnavailableBodySchema,
} from "@/modules/doctors/doctors.validation.js";

const doctorsRouter = Router();

doctorsRouter.use(authenticate);

doctorsRouter.get(
  "/",
  validateRequest({ query: listDoctorsQuerySchema }),
  listDoctorsController
);

doctorsRouter.get(
  "/unavailabilities",
  authorize(Role.RECEPTIONIST, Role.DOCTOR),
  listUnavailabilitiesController
);

doctorsRouter.get(
  "/:doctorId/slots",
  validateRequest({
    params: doctorSlotsParamsSchema,
    query: doctorSlotsQuerySchema,
  }),
  getDoctorSlotsController
);

doctorsRouter.post(
  "/:doctorId/unavailability",
  authorize(Role.RECEPTIONIST),
  validateRequest({
    params: doctorSlotsParamsSchema,
    body: markUnavailableBodySchema,
  }),
  markDoctorUnavailableController
);

export { doctorsRouter };
