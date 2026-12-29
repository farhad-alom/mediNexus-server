import { Router } from "express";
import { Role } from "@prisma/client";
import { authenticate, authorize } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  approveOrderController,
  createOrderController,
  createTestController,
  listOrdersController,
  listTestsController,
  updateOrderStatusController,
  updateTestController,
} from "@/modules/diagnostics/diagnostics.controller.js";
import {
  createOrderSchema,
  createTestSchema,
  idParamSchema,
  listOrdersQuerySchema,
  listTestsQuerySchema,
  updateOrderStatusSchema,
  updateTestSchema,
} from "@/modules/diagnostics/diagnostics.validation.js";

const diagnosticsRouter = Router();

diagnosticsRouter.use(authenticate);

diagnosticsRouter.get(
  "/tests",
  validateRequest({ query: listTestsQuerySchema }),
  listTestsController
);

diagnosticsRouter.post(
  "/tests",
  authorize(Role.LAB_STAFF, Role.RECEPTIONIST),
  validateRequest({ body: createTestSchema }),
  createTestController
);

diagnosticsRouter.patch(
  "/tests/:id",
  authorize(Role.LAB_STAFF, Role.RECEPTIONIST),
  validateRequest({ params: idParamSchema, body: updateTestSchema }),
  updateTestController
);

diagnosticsRouter.get(
  "/orders",
  validateRequest({ query: listOrdersQuerySchema }),
  listOrdersController
);

diagnosticsRouter.post(
  "/orders",
  authorize(Role.RECEPTIONIST, Role.DOCTOR, Role.LAB_STAFF),
  validateRequest({ body: createOrderSchema }),
  createOrderController
);

diagnosticsRouter.patch(
  "/orders/:id/status",
  authorize(Role.LAB_STAFF),
  validateRequest({ params: idParamSchema, body: updateOrderStatusSchema }),
  updateOrderStatusController
);

diagnosticsRouter.post(
  "/orders/:id/approve",
  authorize(Role.DOCTOR),
  validateRequest({ params: idParamSchema }),
  approveOrderController
);

export { diagnosticsRouter };
