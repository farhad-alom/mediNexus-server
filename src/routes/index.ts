import { Router } from "express";
import { authRouter } from "@/modules/auth/auth.route.js";
import { doctorsRouter } from "@/modules/doctors/doctors.route.js";
import { healthRouter } from "@/modules/health/health.route.js";
import { patientsRouter } from "@/modules/patients/patients.route.js";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/patients", patientsRouter);
apiRouter.use("/doctors", doctorsRouter);

export { apiRouter };
