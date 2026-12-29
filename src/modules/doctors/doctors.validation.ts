import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const listDoctorsQuerySchema = z.object({
  specialty: z.string().trim().max(100).optional(),
});

export const doctorSlotsParamsSchema = z.object({
  doctorId: z.string().trim().min(1, "Doctor ID is required"),
});

export const doctorSlotsQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, "Date must be in YYYY-MM-DD format")
    .optional(),
});

export const markUnavailableBodySchema = z.object({
  date: z.string().trim().regex(dateRegex, "Date must be in YYYY-MM-DD format"),
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters")
    .max(300, "Reason must be at most 300 characters"),
});

export type MarkUnavailableBody = z.infer<typeof markUnavailableBodySchema>;
