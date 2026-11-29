process.env.JWT_SECRET = "test-secret";

// Replace the real database with a fake one.
// Each test scripts what the fake pool.query returns.
jest.mock("../db", () => ({
  query:   jest.fn(),
  connect: jest.fn(),
}));

const request = require("supertest");
const app     = require("../app");
const pool    = require("../db");
const jwt     = require("jsonwebtoken");

beforeEach(() => {
  // Give every test a fresh fake: no leftover scripts, no call history
  jest.resetAllMocks();
});

// Sign a token the same way login does, so we can act as any user
function tokenFor(user) {
  return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "1h" });
}

const alexToken = tokenFor({ id: 1, username: "Alex", role: "member" });

describe("Get my notifications", () => {
  test("requires a token", async () => {
    const res = await request(app).get("/api/notifications");

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("returns the logged-in member's notifications", async () => {
    // Script: Alex has one promotion
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, title: "Morning HIIT", seen: false, promoted_at: "2026-11-29T19:20:25Z" }],
    });

    const res = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe("Morning HIIT");

    // Only Alex's notifications are read: the id comes from the token
    expect(pool.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("WHERE p.user_id = $1"),
      [1]
    );
  });

  test("ignores a user id in the URL and still uses the token", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await request(app)
      .get("/api/notifications?user_id=2")   // tries to read Bella's notifications
      .set("Authorization", `Bearer ${alexToken}`);

    expect(pool.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("WHERE p.user_id = $1"),
      [1]
    );
  });
});

describe("Mark notifications as read", () => {
  test("marks only the logged-in member's notifications as read", async () => {
    pool.query.mockResolvedValueOnce({ rowCount: 1 });

    const res = await request(app)
      .put("/api/notifications/read")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Notifications marked as read");

    expect(pool.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("SET seen = true WHERE user_id = $1"),
      [1]
    );
  });
});
