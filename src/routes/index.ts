import { Router } from "express";
import { appointmentsRouter } from "@/modules/appointments/appointments.route.js";
import { auditRouter } from "@/modules/audit/audit.route.js";
import { authRouter } from "@/modules/auth/auth.route.js";
import { diagnosticsRouter } from "@/modules/diagnostics/diagnostics.route.js";
import { doctorsRouter } from "@/modules/doctors/doctors.route.js";
import { healthRouter } from "@/modules/health/health.route.js";
import { patientsRouter } from "@/modules/patients/patients.route.js";
import { queueRouter } from "@/modules/queue/queue.route.js";

const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/patients", patientsRouter);
apiRouter.use("/doctors", doctorsRouter);
apiRouter.use("/appointments", appointmentsRouter);
apiRouter.use("/queue", queueRouter);
apiRouter.use("/diagnostics", diagnosticsRouter);
apiRouter.use("/audit-logs", auditRouter);

export { apiRouter };
