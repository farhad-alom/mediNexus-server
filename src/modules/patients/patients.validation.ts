import { z } from "zod";

export const updateOwnProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
    phone: z
      .string()
      .trim()
      .min(6, "Phone number is too short")
      .max(20, "Phone number is too long")
      .nullable()
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.phone !== undefined, {
    message: "Provide at least one field to update",
  });

export const searchPatientsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export type UpdateOwnProfileInput = z.infer<typeof updateOwnProfileSchema>;
export type SearchPatientsQuery = z.infer<typeof searchPatientsQuerySchema>;
