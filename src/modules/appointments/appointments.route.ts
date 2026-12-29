import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  cancelAppointmentController,
  createAppointmentController,
  listAppointmentsController,
} from "@/modules/appointments/appointments.controller.js";
import {
  appointmentIdParamsSchema,
  cancelAppointmentSchema,
  createAppointmentSchema,
  listAppointmentsQuerySchema,
} from "@/modules/appointments/appointments.validation.js";

const appointmentsRouter = Router();

appointmentsRouter.use(authenticate);

appointmentsRouter.get(
  "/",
  authorize(Role.PATIENT, Role.RECEPTIONIST, Role.DOCTOR),
  validateRequest({ query: listAppointmentsQuerySchema }),
  listAppointmentsController
);

appointmentsRouter.post(
  "/",
  authorize(Role.PATIENT, Role.RECEPTIONIST),
  validateRequest({ body: createAppointmentSchema }),
  createAppointmentController
);

appointmentsRouter.post(
  "/:id/cancel",
  authorize(Role.PATIENT),
  validateRequest({
    params: appointmentIdParamsSchema,
    body: cancelAppointmentSchema,
  }),
  cancelAppointmentController
);

export { appointmentsRouter };
