import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "@/app.js";

describe("Patients API (Phase 07 Minimum)", () => {
  it("allows a patient to view and update their own profile", async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });
    expect(loginRes.status).toBe(200);

    const getRes = await agent.get("/api/v1/patients/me");
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.patient.email).toBe("patient.demo@medinexus.local");

    const patchRes = await agent.patch("/api/v1/patients/me").send({
      name: "Amina Rahman",
    });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.patient.name).toBe("Amina Rahman");
  });

  it("denies patient access to receptionist patient search (403)", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });

    const searchRes = await agent.get("/api/v1/patients?search=Amina");
    expect(searchRes.status).toBe(403);
  });

  it("allows receptionist to search patients by name, email, or phone", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "receptionist.demo@medinexus.local",
      password: "Demo@1234",
    });

    const searchRes = await agent.get("/api/v1/patients?search=Amina");
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.data.patients)).toBe(true);
    expect(searchRes.body.data.patients.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.body.data.patients[0].passwordHash).toBeUndefined();
  });
});
