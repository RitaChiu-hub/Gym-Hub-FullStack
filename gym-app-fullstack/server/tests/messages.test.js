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
  jest.resetAllMocks();
  // Keep expected "Server error" logs out of the test output
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

function tokenFor(user) {
  return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "1h" });
}

const adminToken  = tokenFor({ id: 99, username: "Admin", role: "admin" });
const memberToken = tokenFor({ id: 1,  username: "Alex",  role: "member" });

/* ── Send a contact message (public) ── */
describe("Send a contact message", () => {
  test("anyone can send a message without logging in", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .post("/api/messages")
      .send({ name: "Sam", email: "sam@example.com", message: "Do you have parking?" });

    expect(res.status).toBe(201);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO messages"),
      ["Sam", "sam@example.com", "Do you have parking?"]
    );
  });

  test("rejects a message with a missing field", async () => {
    const res = await request(app)
      .post("/api/messages")
      .send({ name: "Sam", email: "sam@example.com" }); // no message

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .post("/api/messages")
      .send({ name: "Sam", email: "sam@example.com", message: "Hi" });

    expect(res.status).toBe(500);
  });
});

/* ── List messages (admin only) ── */
describe("List contact messages", () => {
  test("requires a token", async () => {
    const res = await request(app).get("/api/messages");

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("members cannot read messages", async () => {
    const res = await request(app)
      .get("/api/messages")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins get all messages, newest first", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        { id: 2, name: "Kim", is_read: false },
        { id: 1, name: "Sam", is_read: true },
      ],
    });

    const res = await request(app)
      .get("/api/messages")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("ORDER BY created_at DESC"));
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .get("/api/messages")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
  });
});

/* ── Mark as read / unread (admin only) ── */
describe("Toggle a message's read status", () => {
  test("members cannot change a message", async () => {
    const res = await request(app)
      .put("/api/messages/5/read")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins can switch a message between read and unread", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 5, is_read: true }] });

    const res = await request(app)
      .put("/api/messages/5/read")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.is_read).toBe(true);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("SET is_read = NOT is_read"),
      ["5"]
    );
  });

  test("returns 404 for a message that does not exist", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .put("/api/messages/404/read")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .put("/api/messages/5/read")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
  });
});

/* ── Delete a message (admin only) ── */
describe("Delete a message", () => {
  test("members cannot delete messages", async () => {
    const res = await request(app)
      .delete("/api/messages/5")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins can delete a message", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .delete("/api/messages/5")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining("DELETE FROM messages"),
      ["5"]
    );
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .delete("/api/messages/5")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
  });
});
