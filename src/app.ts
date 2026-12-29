import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { corsOptions } from "@/config/cors.js";
import { env } from "@/config/env.js";
import { errorHandler } from "@/middleware/errorHandler.js";
import { notFoundHandler } from "@/middleware/notFound.js";
import { requestIdMiddleware } from "@/middleware/requestId.js";
import { apiRouter } from "@/routes/index.js";
import { sendSuccess } from "@/shared/utils/apiResponse.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(requestIdMiddleware);
  const helmetMiddleware = (
    typeof helmet === "function"
      ? helmet
      : (helmet as unknown as { default: () => express.RequestHandler }).default
  ) as () => express.RequestHandler;
  app.use(helmetMiddleware());
  app.use(cors(corsOptions));

  if (env.NODE_ENV !== "test") {
    app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));
  }

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  app.get("/", (_req, res) => {
    sendSuccess({
      res,
      message: "MediNexus Healthcare Management API",
      data: {
        name: "MediNexus API",
        version: "1.0.0",
        apiPrefix: env.API_PREFIX,
      },
    });
  });

  app.use(env.API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
