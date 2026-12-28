import { Router } from "express";
import { checkHealth } from "@/modules/health/health.controller.js";

const healthRouter = Router();

healthRouter.get("/", checkHealth);

export { healthRouter };
