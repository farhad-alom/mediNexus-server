import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { AppointmentStatus } from "@prisma/client";
import app from "@/app.js";
import { prisma } from "@/config/prisma.js";

const futureDate = "2099-12-20"; // Sunday (workingDay 0) in far future

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { action: "DOCTOR_MARKED_UNAVAILABLE" },
        { action: "APPOINTMENT_CANCELLED_UNAVAILABLE" },
      ],
    },
  });
  await prisma.appointment.deleteMany({
    where: { appointmentDate: futureDate },
  });
  await prisma.doctorUnavailability.deleteMany({
    where: { date: futureDate },
  });
  await prisma.$disconnect();
});

describe("Doctors & Availability API (Phase 08)", () => {
  it("lists active doctors and filters by specialty", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const allRes = await agent.get("/api/v1/doctors");
    expect(allRes.status).toBe(200);
    expect(allRes.body.data.doctors.length).toBeGreaterThanOrEqual(2);

    const cardioRes = await agent.get("/api/v1/doctors?specialty=Cardiology");
    expect(cardioRes.status).toBe(200);
    expect(cardioRes.body.data.doctors.length).toBeGreaterThanOrEqual(1);
    for (const doctor of cardioRes.body.data.doctors) {
      expect(doctor.specialty).toBe("Cardiology");
    }
  });

  it("calculates open slots for a future date and marks past dates as PAST", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const doctorsRes = await agent.get("/api/v1/doctors?specialty=Cardiology");
    const doctorId = doctorsRes.body.data.doctors[0].id as string;

    const futureSlots = await agent.get(
      `/api/v1/doctors/${doctorId}/slots?date=${futureDate}`
    );
    expect(futureSlots.status).toBe(200);
    expect(futureSlots.body.data.isUnavailable).toBe(false);
    expect(futureSlots.body.data.slots[0]).toMatchObject({
      slotTime: "09:00",
      serialNumber: 1,
      available: true,
    });

    const pastSlots = await agent.get(
      `/api/v1/doctors/${doctorId}/slots?date=2020-01-01`
    );
    expect(pastSlots.status).toBe(200);
    expect(pastSlots.body.data.slots[0].available).toBe(false);
    expect(pastSlots.body.data.slots[0].reason).toBe("PAST");
  });

  it("blocks patient from marking doctor unavailable (403)", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "Patient@mail.com",
    });

    const doctorsRes = await agent.get("/api/v1/doctors?specialty=Cardiology");
    const doctorId = doctorsRes.body.data.doctors[0].id as string;

    const res = await agent.post(`/api/v1/doctors/${doctorId}/unavailability`).send({
      date: futureDate,
      reason: "Unauthorized attempt",
    });
    expect(res.status).toBe(403);
  });

  it("allows receptionist to mark doctor unavailable and cancels BOOKED/WAITING appointments", async () => {
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({
      email: "Receptionist@mail.com",
      password: "Receptionist@mail.com",
    });

    const patient = await prisma.user.findUniqueOrThrow({
      where: { email: "patient@mail.com" },
    });
    const doctorsRes = await agent.get("/api/v1/doctors?specialty=Cardiology");
    const doctorId = doctorsRes.body.data.doctors[0].id as string;

    // Seed a BOOKED appointment on futureDate
    const appt = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId,
        createdById: patient.id,
        appointmentDate: futureDate,
        slotTime: "09:00",
        serialNumber: 1,
        status: AppointmentStatus.BOOKED,
      },
    });

    const unavailRes = await agent
      .post(`/api/v1/doctors/${doctorId}/unavailability`)
      .send({
        date: futureDate,
        reason: "Emergency conference",
      });

    expect(unavailRes.status).toBe(201);
    expect(unavailRes.body.data.cancelledCount).toBe(1);

    const updatedAppt = await prisma.appointment.findUnique({
      where: { id: appt.id },
    });
    expect(updatedAppt?.status).toBe(AppointmentStatus.CANCELLED);
    expect(updatedAppt?.cancellationReason).toBe("Emergency conference");

    const slotsAfter = await agent.get(
      `/api/v1/doctors/${doctorId}/slots?date=${futureDate}`
    );
    expect(slotsAfter.body.data.isUnavailable).toBe(true);
    expect(slotsAfter.body.data.unavailabilityReason).toBe("Emergency conference");
    expect(slotsAfter.body.data.slots[0].available).toBe(false);
    expect(slotsAfter.body.data.slots[0].reason).toBe("UNAVAILABLE");
  });
});
