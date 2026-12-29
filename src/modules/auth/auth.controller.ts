import type { Request, Response } from "express";
import {
  getCurrentUser,
  loginUser,
  refreshSession,
  registerPatient,
} from "@/modules/auth/auth.service.js";
import type { LoginInput, RegisterInput } from "@/modules/auth/auth.validation.js";
import { UnauthorizedError } from "@/shared/errors/AppError.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";
import { catchAsync } from "@/shared/utils/catchAsync.js";
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from "@/shared/utils/jwt.js";

export const registerController = catchAsync(async (req: Request, res: Response) => {
  const body = req.body as RegisterInput;
  const result = await registerPatient(body);

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess({
    res,
    statusCode: 201,
    message: "Patient account registered successfully",
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
});

export const loginController = catchAsync(async (req: Request, res: Response) => {
  const body = req.body as LoginInput;
  const result = await loginUser(body);

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess({
    res,
    message: "Logged in successfully",
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
});

export const refreshController = catchAsync(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  const result = await refreshSession(refreshToken);

  setAuthCookies(res, result.accessToken, result.refreshToken);

  sendSuccess({
    res,
    message: "Session refreshed",
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
});

export const logoutController = catchAsync(async (_req: Request, res: Response) => {
  clearAuthCookies(res);

  sendSuccess({
    res,
    message: "Logged out successfully",
    data: null,
  });
});

export const meController = catchAsync(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new UnauthorizedError("Authentication required");
  }

  const user = await getCurrentUser(req.user.id);

  sendSuccess({
    res,
    message: "Authenticated user profile",
    data: { user },
  });
});
