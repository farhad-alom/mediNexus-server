import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "@/app.js";

describe("Server Initial Setup & Health Module", () => {
  it("GET / returns API metadata with standard success envelope", async () => {
    const response = await request(app).get("/");

    expect(response.status).toBe(200);
    expect(response.headers["x-request-id"]).toBeTruthy();
    expect(response.body).toMatchObject({
      success: true,
      message: "MediNexus Healthcare Management API",
      data: {
        name: "MediNexus API",
        version: "1.0.0",
        apiPrefix: "/api/v1",
      },
    });
  });

  it("GET /api/v1/health returns healthy status", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("Server is healthy");
    expect(response.body.data).toMatchObject({
      status: "ok",
      service: "medinexus-server",
    });
    expect(typeof response.body.data.uptimeSeconds).toBe("number");
    expect(typeof response.body.data.timestamp).toBe("string");
  });

  it("GET /api/v1/unknown-route returns standardized 404 error", async () => {
    const response = await request(app).get("/api/v1/unknown-route");

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: "ROUTE_NOT_FOUND",
      },
    });
    expect(typeof response.body.requestId).toBe("string");
  });
});
