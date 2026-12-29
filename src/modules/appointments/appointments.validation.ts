import { AppointmentStatus } from "@prisma/client";
import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^\d{2}:\d{2}$/;

export const createAppointmentSchema = z.object({
  doctorId: z.string().trim().min(1, "Doctor ID is required"),
  appointmentDate: z
    .string()
    .trim()
    .regex(dateRegex, "Date must be in YYYY-MM-DD format"),
  slotTime: z.string().trim().regex(timeRegex, "Slot time must be in HH:mm format"),
  patientId: z.string().trim().min(1).optional(),
});

export const listAppointmentsQuerySchema = z.object({
  date: z
    .string()
    .trim()
    .regex(dateRegex, "Date must be in YYYY-MM-DD format")
    .optional(),
  doctorId: z.string().trim().min(1).optional(),
  status: z.nativeEnum(AppointmentStatus).optional(),
});

export const appointmentIdParamsSchema = z.object({
  id: z.string().trim().min(1, "Appointment ID is required"),
});

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().min(3, "Reason must be at least 3 characters").max(300).optional(),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;
