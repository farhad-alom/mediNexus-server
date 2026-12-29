import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "@/config/env.js";
import { authenticate } from "@/middleware/auth.js";
import { validateRequest } from "@/middleware/validateRequest.js";
import {
  loginController,
  logoutController,
  meController,
  refreshController,
  registerController,
} from "@/modules/auth/auth.controller.js";
import { loginSchema, registerSchema } from "@/modules/auth/auth.validation.js";

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again later.",
    error: {
      code: "RATE_LIMIT_EXCEEDED",
    },
  },
});

const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  registerController
);
authRouter.post(
  "/login",
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  loginController
);
authRouter.post("/refresh", refreshController);
authRouter.post("/logout", logoutController);
authRouter.get("/me", authenticate, meController);

export { authRouter };
