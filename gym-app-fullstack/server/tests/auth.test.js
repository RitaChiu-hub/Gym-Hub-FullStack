process.env.JWT_SECRET = "test-secret";
const request = require("supertest");
const app     = require("../app");

describe("Authentication", () => {
  test("rejects a request with no token", async () => {
    const res = await request(app).get("/api/classes");

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("No token provided");
  });

  test("rejects a request with an invalid token", async () => {
    const res = await request(app)
      .get("/api/classes")
      .set("Authorization", "Bearer invalid-token");

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Invalid or expired token");
  });
});