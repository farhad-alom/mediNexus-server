import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const appointmentIdParamSchema = z.object({
  appointmentId: z.string().trim().min(1, "Appointment ID is required"),
});

export const liveQueueQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, "Date must be in YYYY-MM-DD format")
    .optional(),
});

export const callNextBodySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, "Date must be in YYYY-MM-DD format")
    .optional(),
});

export type CallNextBody = z.infer<typeof callNextBodySchema>;
export type LiveQueueQuery = z.infer<typeof liveQueueQuerySchema>;
