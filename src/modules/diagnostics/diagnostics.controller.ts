import type { Request, Response } from "express";
import {
  approveDiagnosticReport,
  createDiagnosticOrder,
  createDiagnosticTest,
  listDiagnosticOrders,
  listDiagnosticTests,
  updateDiagnosticOrderStatus,
  updateDiagnosticTest,
} from "@/modules/diagnostics/diagnostics.service.js";
import {
  idParamSchema,
  listOrdersQuerySchema,
  listTestsQuerySchema,
  type CreateOrderInput,
  type CreateTestInput,
  type UpdateOrderStatusInput,
  type UpdateTestInput,
} from "@/modules/diagnostics/diagnostics.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";

export const listTestsController = catchAsync(async (req: Request, res: Response) => {
  const query = listTestsQuerySchema.parse(req.query);
  const tests = await listDiagnosticTests(
    query.search,
    query.category,
    Boolean(query.includeInactive)
  );

  sendSuccess({
    res,
    message: "Diagnostic tests retrieved",
    data: { tests },
  });
});

export const createTestController = catchAsync(async (req: Request, res: Response) => {
  const body = req.body as CreateTestInput;
  const test = await createDiagnosticTest(body);

  sendSuccess({
    res,
    statusCode: 201,
    message: "Diagnostic test created",
    data: { test },
  });
});

export const updateTestController = catchAsync(async (req: Request, res: Response) => {
  const { id } = idParamSchema.parse(req.params);
  const body = req.body as UpdateTestInput;
  const test = await updateDiagnosticTest(id, body);

  sendSuccess({
    res,
    message: "Diagnostic test updated",
    data: { test },
  });
});

export const createOrderController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new UnauthorizedError("Authentication required");
  const body = req.body as CreateOrderInput;
  const order = await createDiagnosticOrder(body, req.user);

  sendSuccess({
    res,
    statusCode: 201,
    message: `Diagnostic order ${order.orderCode} created`,
    data: { order },
  });
});

export const listOrdersController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new UnauthorizedError("Authentication required");
  const query = listOrdersQuerySchema.parse(req.query);
  const orders = await listDiagnosticOrders(query, req.user);

  sendSuccess({
    res,
    message: "Diagnostic orders retrieved",
    data: { orders },
  });
});

export const updateOrderStatusController = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.user) throw new UnauthorizedError("Authentication required");
    const { id } = idParamSchema.parse(req.params);
    const body = req.body as UpdateOrderStatusInput;
    const order = await updateDiagnosticOrderStatus(id, body, req.user);

    sendSuccess({
      res,
      message: `Order status updated to ${order.status}`,
      data: { order },
    });
  }
);

export const approveOrderController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) throw new UnauthorizedError("Authentication required");
  const { id } = idParamSchema.parse(req.params);
  const order = await approveDiagnosticReport(id, req.user);

  sendSuccess({
    res,
    message: "Diagnostic report approved and ready for patient",
    data: { order },
  });
});
