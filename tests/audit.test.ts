import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "@/app.js";

describe("Audit Logs API (Phase 16 — Read-Only & Immutable)", () => {
  it("denies patient access to audit logs (403)", async () => {
    const patAgent = request.agent(app);
    await patAgent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });

    const res = await patAgent.get("/api/v1/audit-logs");
    expect(res.status).toBe(403);
  });

  it("allows receptionist to read audit logs and rejects edit/delete (404)", async () => {
    const recepAgent = request.agent(app);
    await recepAgent.post("/api/v1/auth/login").send({
      email: "receptionist.demo@medinexus.local",
      password: "Demo@1234",
    });

    const res = await recepAgent.get("/api/v1/audit-logs?limit=10");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data.logs)).toBe(true);

    const deleteRes = await recepAgent.delete("/api/v1/audit-logs/some-id");
    expect(deleteRes.status).toBe(404);
  });
});
