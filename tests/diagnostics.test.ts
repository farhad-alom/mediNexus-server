import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import app from "@/app.js";
import { prisma } from "@/config/prisma.js";

let createdOrderId = "";

afterAll(async () => {
  if (createdOrderId) {
    await prisma.auditLog.deleteMany({
      where: { entityId: createdOrderId },
    });
    await prisma.diagnosticReport.deleteMany({
      where: { id: createdOrderId },
    });
  }
  await prisma.$disconnect();
});

describe("Diagnostics Catalog, Orders & Approval Workflow (Phase 11)", () => {
  it("lists seeded diagnostic tests and blocks patient from creating an order (403)", async () => {
    const patAgent = request.agent(app);
    await patAgent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });

    const testsRes = await patAgent.get("/api/v1/diagnostics/tests");
    expect(testsRes.status).toBe(200);
    expect(testsRes.body.data.tests.length).toBeGreaterThanOrEqual(4);

    const patient = await prisma.user.findUniqueOrThrow({
      where: { email: "patient.demo@medinexus.local" },
    });

    const forbiddenOrder = await patAgent.post("/api/v1/diagnostics/orders").send({
      patientId: patient.id,
      testId: testsRes.body.data.tests[0].id,
    });
    expect(forbiddenOrder.status).toBe(403);
  });

  it("enforces PENDING_SAMPLE -> PROCESSING -> AWAITING_APPROVAL (Lab) -> READY (Doctor only)", async () => {
    const recepAgent = request.agent(app);
    await recepAgent.post("/api/v1/auth/login").send({
      email: "receptionist.demo@medinexus.local",
      password: "Demo@1234",
    });

    const patient = await prisma.user.findUniqueOrThrow({
      where: { email: "patient.demo@medinexus.local" },
    });
    const test = await prisma.diagnosticTest.findFirstOrThrow({
      where: { code: "CBC-01" },
    });

    const orderRes = await recepAgent.post("/api/v1/diagnostics/orders").send({
      patientId: patient.id,
      testId: test.id,
      notes: "Fasting sample",
    });
    expect(orderRes.status).toBe(201);
    createdOrderId = orderRes.body.data.order.id;
    expect(orderRes.body.data.order.status).toBe("PENDING_SAMPLE");

    // Patient cannot see unapproved reports
    const patAgent = request.agent(app);
    await patAgent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });
    const patOrdersBefore = await patAgent.get("/api/v1/diagnostics/orders");
    expect(
      patOrdersBefore.body.data.orders.some(
        (o: { id: string }) => o.id === createdOrderId
      )
    ).toBe(false);

    // Lab progresses PENDING_SAMPLE -> PROCESSING -> AWAITING_APPROVAL
    const labAgent = request.agent(app);
    await labAgent.post("/api/v1/auth/login").send({
      email: "lab.demo@medinexus.local",
      password: "Demo@1234",
    });

    const procRes = await labAgent
      .patch(`/api/v1/diagnostics/orders/${createdOrderId}/status`)
      .send({ status: "PROCESSING" });
    expect(procRes.status).toBe(200);
    expect(procRes.body.data.order.status).toBe("PROCESSING");
    expect(procRes.body.data.order.sampleCollectedAt).not.toBeNull();

    const submitRes = await labAgent
      .patch(`/api/v1/diagnostics/orders/${createdOrderId}/status`)
      .send({
        status: "AWAITING_APPROVAL",
        resultText: "Hemoglobin: 13.8 g/dL, WBC: 6,800 /uL — Normal",
      });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.order.status).toBe("AWAITING_APPROVAL");

    // Lab cannot approve (403)
    const labApprove = await labAgent.post(
      `/api/v1/diagnostics/orders/${createdOrderId}/approve`
    );
    expect(labApprove.status).toBe(403);

    // Doctor approves AWAITING_APPROVAL -> READY
    const docAgent = request.agent(app);
    await docAgent.post("/api/v1/auth/login").send({
      email: "doctor.cardiology@medinexus.local",
      password: "Demo@1234",
    });
    const docApprove = await docAgent.post(
      `/api/v1/diagnostics/orders/${createdOrderId}/approve`
    );
    expect(docApprove.status).toBe(200);
    expect(docApprove.body.data.order.status).toBe("READY");

    // Patient now sees their READY report
    const patOrdersAfter = await patAgent.get("/api/v1/diagnostics/orders");
    expect(
      patOrdersAfter.body.data.orders.some(
        (o: { id: string; status: string }) =>
          o.id === createdOrderId && o.status === "READY"
      )
    ).toBe(true);
  });
});
