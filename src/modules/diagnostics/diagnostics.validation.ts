import { ReportStatus } from "@prisma/client";
import { z } from "zod";

export const listTestsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  includeInactive: z.coerce.boolean().optional(),
});

export const createTestSchema = z.object({
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  sampleType: z.string().trim().min(2).max(80).default("Blood / Serum"),
  price: z.coerce.number().int().min(0).max(100000),
});

export const updateTestSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  sampleType: z.string().trim().min(2).max(80).optional(),
  price: z.coerce.number().int().min(0).max(100000).optional(),
  isActive: z.boolean().optional(),
});

export const idParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const createOrderSchema = z.object({
  patientId: z.string().trim().min(1, "Patient ID is required"),
  testId: z.string().trim().min(1, "Test ID is required"),
  doctorId: z.string().trim().min(1).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const listOrdersQuerySchema = z.object({
  status: z.nativeEnum(ReportStatus).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([ReportStatus.PROCESSING, ReportStatus.AWAITING_APPROVAL]),
  resultText: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(300).optional(),
});

export type CreateTestInput = z.infer<typeof createTestSchema>;
export type UpdateTestInput = z.infer<typeof updateTestSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
