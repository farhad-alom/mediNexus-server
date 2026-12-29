import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  getMyProfileController,
  searchPatientsController,
  updateMyProfileController,
} from "@/modules/patients/patients.controller.js";
import {
  searchPatientsQuerySchema,
  updateOwnProfileSchema,
} from "@/modules/patients/patients.validation.js";

const patientsRouter = Router();

patientsRouter.use(authenticate);

patientsRouter.get("/me", authorize(Role.PATIENT), getMyProfileController);
patientsRouter.patch(
  "/me",
  authorize(Role.PATIENT),
  validateRequest({ body: updateOwnProfileSchema }),
  updateMyProfileController
);
patientsRouter.get(
  "/",
  authorize(Role.RECEPTIONIST),
  validateRequest({ query: searchPatientsQuerySchema }),
  searchPatientsController
);

export { patientsRouter };
