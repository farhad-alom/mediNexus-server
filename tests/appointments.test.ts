import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import app from "@/app.js";
import { prisma } from "@/config/prisma.js";
import { signAccessToken } from "@/shared/utils/jwt.js";

const testDate = "2099-12-21"; // Monday (workingDay 1)
const concurrencyPatients: Array<{ id: string; email: string; token: string }> = [];
let cardiologyDoctorId = "";

beforeAll(async () => {
  const doctor = await prisma.doctorProfile.findFirstOrThrow({
    where: { specialty: "Cardiology", user: { email: "doctor@mail.com" } },
  });
  cardiologyDoctorId = doctor.id;

  const passwordHash = await bcrypt.hash("Demo@1234", 8);
  for (let i = 0; i < 10; i++) {
    const email = `concurrent.patient.${Date.now()}.${i}@medinexus.local`;
    const user = await prisma.user.create({
      data: {
        name: `Concurrent Patient ${i}`,
        email,
        passwordHash,
        role: Role.PATIENT,
      },
    });
    concurrencyPatients.push({
      id: user.id,
      email,
      token: signAccessToken(user.id, Role.PATIENT),
    });
  }
});

afterAll(async () => {
  const ids = concurrencyPatients.map((p) => p.id);
  await prisma.auditLog.deleteMany({
    where: { actorId: { in: ids } },
  });
  await prisma.appointment.deleteMany({
    where: { appointmentDate: testDate },
  });
  await prisma.user.deleteMany({
    where: { id: { in: ids } },
  });
  await prisma.$disconnect();
});

describe("Appointments & Conflict Prevention API (Phase 09)", () => {
  it("allows 10 simultaneous requests for one slot: exactly 1 succeeds (201) and 9 get 409", async () => {
    const results = await Promise.all(
      concurrencyPatients.map((p) =>
        request(app)
          .post("/api/v1/appointments")
          .set("Authorization", `Bearer ${p.token}`)
          .send({
            doctorId: cardiologyDoctorId,
            appointmentDate: testDate,
            slotTime: "09:00",
          })
      )
    );

    const created = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    expect(created.length).toBe(1);
    expect(conflicts.length).toBe(9);
    expect(created[0].body.data.appointment.serialNumber).toBe(1);
  });

  it("prevents a patient from booking two active appointments with the same doctor on the same day (409)", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const first = await agent.post("/api/v1/appointments").send({
      doctorId: cardiologyDoctorId,
      appointmentDate: testDate,
      slotTime: "09:15",
    });
    expect(first.status).toBe(201);
    expect(first.body.data.appointment.serialNumber).toBe(2);

    const secondSameDay = await agent.post("/api/v1/appointments").send({
      doctorId: cardiologyDoctorId,
      appointmentDate: testDate,
      slotTime: "09:30",
    });
    expect(secondSameDay.status).toBe(409);
    expect(secondSameDay.body.error.code).toBe("DUPLICATE_DAILY_APPOINTMENT");
  });

  it("rejects past dates (400)", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const res = await agent.post("/api/v1/appointments").send({
      doctorId: cardiologyDoctorId,
      appointmentDate: "2020-01-01",
      slotTime: "09:00",
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("PAST_SLOT");
  });

  it("allows patient to cancel own BOOKED appointment and frees the slot for re-booking", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const listRes = await agent.get("/api/v1/appointments");
    const ownBooked = listRes.body.data.appointments.find(
      (a: { appointmentDate: string; status: string }) =>
        a.appointmentDate === testDate && a.status === "BOOKED"
    );
    expect(ownBooked).toBeDefined();

    const cancelRes = await agent
      .post(`/api/v1/appointments/${ownBooked.id}/cancel`)
      .send({ reason: "Schedule conflict" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.appointment.status).toBe("CANCELLED");

    // Cancelled slot can be booked again
    const rebookRes = await agent.post("/api/v1/appointments").send({
      doctorId: cardiologyDoctorId,
      appointmentDate: testDate,
      slotTime: "09:15",
    });
    expect(rebookRes.status).toBe(201);
  });

  it("enforces role permissions: receptionist cannot cancel (403) and doctor cannot book (403)", async () => {
    const recepAgent = request.agent(app);
    await recepAgent.post("/api/v1/auth/login").send({
      email: "Receptionist@mail.com",
      password: "Receptionist@mail.com",
    });

    const cancelAttempt = await recepAgent
      .post("/api/v1/appointments/some-id/cancel")
      .send({});
    expect(cancelAttempt.status).toBe(403);

    const docAgent = request.agent(app);
    await docAgent.post("/api/v1/auth/login").send({
      email: "Doctor@mail.com",
      password: "Doctor@mail.com",
    });

    const bookAttempt = await docAgent.post("/api/v1/appointments").send({
      doctorId: cardiologyDoctorId,
      appointmentDate: testDate,
      slotTime: "10:00",
    });
    expect(bookAttempt.status).toBe(403);
  });
});
