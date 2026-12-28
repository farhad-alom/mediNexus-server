import { Router } from "express";
import { healthRouter } from "@/modules/health/health.route.js";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);

export { apiRouter };
