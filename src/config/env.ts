import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true });

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      (val) => (typeof val === "string" ? val.trim() : val),
      z.enum(["development", "test", "production"]).default("development")
    ),
    PORT: z.coerce.number().int().positive().default(5000),
    API_PREFIX: z.string().trim().min(1).default("/api/v1"),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean)
      ),
    JWT_ACCESS_SECRET: z.string().trim().min(16).optional(),
    JWT_REFRESH_SECRET: z.string().trim().min(16).optional(),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default("15m"),
    JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default("7d"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (!data.JWT_ACCESS_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_ACCESS_SECRET"],
          message: "JWT_ACCESS_SECRET is required in production",
        });
      }
      if (!data.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_REFRESH_SECRET"],
          message: "JWT_REFRESH_SECRET is required in production",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.issues);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  JWT_ACCESS_SECRET:
    parsed.data.JWT_ACCESS_SECRET ?? "medinexus-dev-access-secret-change-in-prod",
  JWT_REFRESH_SECRET:
    parsed.data.JWT_REFRESH_SECRET ?? "medinexus-dev-refresh-secret-change-in-prod",
};
