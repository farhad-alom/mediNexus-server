import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppointmentStatus, Role } from "@prisma/client";
import app from "@/app.js";
import { prisma } from "@/config/prisma.js";

const queueDate = "2099-12-22"; // Tuesday (workingDay 2)
let doctorId = "";
let secondPatientId = "";
let appt1Id = "";
let appt2Id = "";

beforeAll(async () => {
  const doctor = await prisma.doctorProfile.findFirstOrThrow({
    where: { specialty: "Cardiology" },
  });
  doctorId = doctor.id;

  const p1 = await prisma.user.findUniqueOrThrow({
    where: { email: "patient.demo@medinexus.local" },
  });

  const passwordHash = await bcrypt.hash("Demo@1234", 8);
  const p2 = await prisma.user.create({
    data: {
      name: "Queue Second Patient",
      email: `queue.p2.${Date.now()}@medinexus.local`,
      passwordHash,
      role: Role.PATIENT,
    },
  });
  secondPatientId = p2.id;

  const a1 = await prisma.appointment.create({
    data: {
      patientId: p1.id,
      doctorId,
      createdById: p1.id,
      appointmentDate: queueDate,
      slotTime: "09:00",
      serialNumber: 1,
      status: AppointmentStatus.BOOKED,
    },
  });
  appt1Id = a1.id;

  const a2 = await prisma.appointment.create({
    data: {
      patientId: p2.id,
      doctorId,
      createdById: p2.id,
      appointmentDate: queueDate,
      slotTime: "09:15",
      serialNumber: 2,
      status: AppointmentStatus.BOOKED,
    },
  });
  appt2Id = a2.id;
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: { entityId: { in: [appt1Id, appt2Id] } },
  });
  await prisma.appointment.deleteMany({
    where: { appointmentDate: queueDate },
  });
  if (secondPatientId) {
    await prisma.user.deleteMany({ where: { id: secondPatientId } });
  }
  await prisma.$disconnect();
});

describe("Queue & Live Polling API (Phase 10)", () => {
  it("returns 404 when doctor calls next on an empty queue", async () => {
    const docAgent = request.agent(app);
    await docAgent.post("/api/v1/auth/login").send({
      email: "doctor.cardiology@medinexus.local",
      password: "Demo@1234",
    });

    const res = await docAgent
      .post("/api/v1/queue/call-next")
      .send({ date: queueDate });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("EMPTY_QUEUE");
  });

  it("blocks patient from checking in (403) and allows receptionist check-in", async () => {
    const patAgent = request.agent(app);
    await patAgent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });

    const forbidden = await patAgent.post(`/api/v1/queue/${appt1Id}/check-in`);
    expect(forbidden.status).toBe(403);

    const recepAgent = request.agent(app);
    await recepAgent.post("/api/v1/auth/login").send({
      email: "receptionist.demo@medinexus.local",
      password: "Demo@1234",
    });

    const checkIn1 = await recepAgent.post(`/api/v1/queue/${appt1Id}/check-in`);
    expect(checkIn1.status).toBe(200);
    expect(checkIn1.body.data.appointment.status).toBe("WAITING");

    const checkIn2 = await recepAgent.post(`/api/v1/queue/${appt2Id}/check-in`);
    expect(checkIn2.status).toBe(200);
    expect(checkIn2.body.data.appointment.status).toBe("WAITING");

    // Re-checking in an already WAITING appointment fails with 409
    const duplicateCheckIn = await recepAgent.post(`/api/v1/queue/${appt1Id}/check-in`);
    expect(duplicateCheckIn.status).toBe(409);
  });

  it("handles concurrent call-next clicks safely: only 1 moves to IN_PROGRESS and second gets 409", async () => {
    const docAgent = request.agent(app);
    await docAgent.post("/api/v1/auth/login").send({
      email: "doctor.cardiology@medinexus.local",
      password: "Demo@1234",
    });

    const [r1, r2] = await Promise.all([
      docAgent.post("/api/v1/queue/call-next").send({ date: queueDate }),
      docAgent.post("/api/v1/queue/call-next").send({ date: queueDate }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winner = r1.status === 200 ? r1 : r2;
    expect(winner.body.data.appointment.serialNumber).toBe(1);
    expect(winner.body.data.appointment.status).toBe("IN_PROGRESS");
  });

  it("provides privacy-safe live queue data to patient without exposing other patients", async () => {
    const patAgent = request.agent(app);
    await patAgent.post("/api/v1/auth/login").send({
      email: "patient.demo@medinexus.local",
      password: "Demo@1234",
    });

    const liveRes = await patAgent.get(`/api/v1/queue/live?date=${queueDate}`);
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.data.entries.length).toBe(1);
    expect(liveRes.body.data.entries[0]).toMatchObject({
      mySerial: 1,
      myStatus: "IN_PROGRESS",
      nowServingSerial: 1,
    });
    expect(JSON.stringify(liveRes.body)).not.toContain("Queue Second Patient");
  });

  it("completes IN_PROGRESS patient and allows calling next (Serial #2)", async () => {
    const docAgent = request.agent(app);
    await docAgent.post("/api/v1/auth/login").send({
      email: "doctor.cardiology@medinexus.local",
      password: "Demo@1234",
    });

    const complete1 = await docAgent.post(`/api/v1/queue/${appt1Id}/complete`);
    expect(complete1.status).toBe(200);
    expect(complete1.body.data.appointment.status).toBe("DONE");

    const callNext2 = await docAgent
      .post("/api/v1/queue/call-next")
      .send({ date: queueDate });
    expect(callNext2.status).toBe(200);
    expect(callNext2.body.data.appointment.serialNumber).toBe(2);
    expect(callNext2.body.data.appointment.status).toBe("IN_PROGRESS");

    const complete2 = await docAgent.post(`/api/v1/queue/${appt2Id}/complete`);
    expect(complete2.status).toBe(200);
    expect(complete2.body.data.appointment.status).toBe("DONE");
  });
});
