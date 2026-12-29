import type { NextFunction, Request, Response } from "express";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { Role } from "@prisma/client";
import app from "@/app.js";
import { prisma } from "@/config/prisma.js";
import { authorize, requirePermission } from "@/middleware/auth.js";
import { hasPermission, PERMISSIONS } from "@/shared/constants/permissions.js";
import { ForbiddenError, UnauthorizedError } from "@/shared/errors/AppError.js";

const testEmail = `auth.test.${Date.now()}@medinexus.local`;

afterAll(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      actor: { email: testEmail },
    },
  });
  await prisma.user.deleteMany({
    where: { email: testEmail },
  });
  await prisma.$disconnect();
});

describe("Auth & RBAC API", () => {
  it("rejects registration with password shorter than 8 chars (400)", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "Short Pass",
      email: testEmail,
      password: "short",
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("registers a PATIENT even if a privileged role is sent in body", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "Test Patient",
      email: testEmail,
      phone: "+8801711111111",
      password: "Password123!",
      role: "DOCTOR",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.role).toBe("PATIENT");
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.accessToken).toBeTypeOf("string");

    const dbUser = await prisma.user.findUnique({ where: { email: testEmail } });
    expect(dbUser).not.toBeNull();
    expect(dbUser?.role).toBe(Role.PATIENT);
    expect(dbUser?.passwordHash).not.toBe("Password123!");
  });

  it("rejects duplicate email registration (409)", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "Duplicate Patient",
      email: testEmail,
      password: "Password123!",
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("EMAIL_EXISTS");
  });

  it("returns identical 401 message for wrong email and wrong password", async () => {
    const badEmailRes = await request(app).post("/api/v1/auth/login").send({
      email: "nonexistent.user@medinexus.local",
      password: "Password123!",
    });

    const badPassRes = await request(app).post("/api/v1/auth/login").send({
      email: testEmail,
      password: "WrongPassword123!",
    });

    expect(badEmailRes.status).toBe(401);
    expect(badPassRes.status).toBe(401);
    expect(badEmailRes.body.message).toBe("Invalid email or password");
    expect(badPassRes.body.message).toBe(badEmailRes.body.message);
  });

  it("logs in, accesses /me, refreshes session, and logs out", async () => {
    const agent = request.agent(app);

    const loginRes = await agent.post("/api/v1/auth/login").send({
      email: testEmail,
      password: "Password123!",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.user.email).toBe(testEmail);

    const meRes = await agent.get("/api/v1/auth/me");
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(testEmail);

    const refreshRes = await agent.post("/api/v1/auth/refresh");
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTypeOf("string");

    const logoutRes = await agent.post("/api/v1/auth/logout");
    expect(logoutRes.status).toBe(200);
  });

  it("blocks unauthenticated requests to /api/v1/auth/me (401)", async () => {
    const res = await request(app).get("/api/v1/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("logs in all four seeded examiner accounts with Demo@1234", async () => {
    const accounts = [
      { email: "patient.demo@medinexus.local", role: "PATIENT" },
      { email: "receptionist.demo@medinexus.local", role: "RECEPTIONIST" },
      { email: "doctor.cardiology@medinexus.local", role: "DOCTOR" },
      { email: "lab.demo@medinexus.local", role: "LAB_STAFF" },
    ];

    for (const account of accounts) {
      const res = await request(app).post("/api/v1/auth/login").send({
        email: account.email,
        password: "Demo@1234",
      });
      expect(res.status).toBe(200);
      expect(res.body.data.user.role).toBe(account.role);
      if (account.role === "DOCTOR") {
        expect(res.body.data.user.doctorProfile).toMatchObject({
          specialty: "Cardiology",
          branchName: "Dhaka Main Branch",
        });
      }
    }
  });

  it("logs in with any email letter case while keeping password case-sensitive", async () => {
    const okRes = await request(app).post("/api/v1/auth/login").send({
      email: "PATIENT@MAIL.COM",
      password: "Patient@mail.com",
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user.role).toBe("PATIENT");

    const wrongCasePw = await request(app).post("/api/v1/auth/login").send({
      email: "Patient@mail.com",
      password: "patient@mail.com",
    });
    expect(wrongCasePw.status).toBe(401);
  });
});

describe("RBAC Middleware & Permission Matrix", () => {
  it("enforces role boundaries in authorize middleware", () => {
    const middleware = authorize(Role.RECEPTIONIST, Role.DOCTOR);

    const nextUnauth = vi.fn() as unknown as NextFunction;
    middleware({} as Request, {} as Response, nextUnauth);
    expect(vi.mocked(nextUnauth).mock.calls[0]?.[0]).toBeInstanceOf(UnauthorizedError);

    const nextForbidden = vi.fn() as unknown as NextFunction;
    middleware(
      { user: { id: "1", name: "P", email: "p@x.com", role: Role.PATIENT } } as Request,
      {} as Response,
      nextForbidden
    );
    expect(vi.mocked(nextForbidden).mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);

    const nextAllowed = vi.fn() as unknown as NextFunction;
    middleware(
      {
        user: { id: "2", name: "R", email: "r@x.com", role: Role.RECEPTIONIST },
      } as Request,
      {} as Response,
      nextAllowed
    );
    expect(vi.mocked(nextAllowed).mock.calls[0]?.[0]).toBeUndefined();
  });

  it("enforces permission matrix in requirePermission middleware", () => {
    const checkInGuard = requirePermission(PERMISSIONS.QUEUE_CHECK_IN);

    const nextPatient = vi.fn() as unknown as NextFunction;
    checkInGuard(
      { user: { id: "1", name: "P", email: "p@x.com", role: Role.PATIENT } } as Request,
      {} as Response,
      nextPatient
    );
    expect(vi.mocked(nextPatient).mock.calls[0]?.[0]).toBeInstanceOf(ForbiddenError);

    const nextReceptionist = vi.fn() as unknown as NextFunction;
    checkInGuard(
      {
        user: { id: "2", name: "R", email: "r@x.com", role: Role.RECEPTIONIST },
      } as Request,
      {} as Response,
      nextReceptionist
    );
    expect(vi.mocked(nextReceptionist).mock.calls[0]?.[0]).toBeUndefined();

    expect(hasPermission(Role.DOCTOR, PERMISSIONS.QUEUE_MANAGE_OWN)).toBe(true);
    expect(hasPermission(Role.DOCTOR, PERMISSIONS.QUEUE_CHECK_IN)).toBe(false);
    expect(hasPermission(Role.PATIENT, PERMISSIONS.DOCTOR_MARK_UNAVAILABLE)).toBe(false);
  });
});
