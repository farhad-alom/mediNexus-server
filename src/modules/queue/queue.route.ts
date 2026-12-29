import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  callNextController,
  checkInController,
  completeController,
  liveQueueController,
} from "@/modules/queue/queue.controller.js";
import {
  appointmentIdParamSchema,
  callNextBodySchema,
  liveQueueQuerySchema,
} from "@/modules/queue/queue.validation.js";

const queueRouter = Router();

queueRouter.use(authenticate);

queueRouter.get(
  "/live",
  authorize(Role.PATIENT, Role.RECEPTIONIST, Role.DOCTOR),
  validateRequest({ query: liveQueueQuerySchema }),
  liveQueueController
);

queueRouter.post(
  "/:appointmentId/check-in",
  authorize(Role.RECEPTIONIST),
  validateRequest({ params: appointmentIdParamSchema }),
  checkInController
);

queueRouter.post(
  "/call-next",
  authorize(Role.DOCTOR),
  validateRequest({ body: callNextBodySchema }),
  callNextController
);

queueRouter.post(
  "/:appointmentId/complete",
  authorize(Role.DOCTOR),
  validateRequest({ params: appointmentIdParamSchema }),
  completeController
);

export { queueRouter };
