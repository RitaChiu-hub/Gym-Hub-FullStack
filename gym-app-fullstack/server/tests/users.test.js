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

const adminToken   = tokenFor({ id: 99, username: "Admin", role: "admin" });
const trainerToken = tokenFor({ id: 2,  username: "Jordan", role: "trainer" });

/* ── List users (admin only) ── */
describe("List users", () => {
  test("requires a token", async () => {
    const res = await request(app).get("/api/users");

    expect(res.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("trainers cannot list users", async () => {
    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins get users without password hashes", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, username: "Alex", email: "alex@example.com", role: "member" }],
    });

    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body[0]).not.toHaveProperty("password_hash");
    // The query itself never selects the password hash
    expect(pool.query.mock.calls[0][0]).not.toContain("password_hash");
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(500);
  });
});

/* ── Change a user's role (admin only) ── */
describe("Change a user's role", () => {
  test("trainers cannot change roles", async () => {
    const res = await request(app)
      .put("/api/users/1/role")
      .set("Authorization", `Bearer ${trainerToken}`)
      .send({ role: "trainer" });

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins can make a member a trainer", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, username: "Alex", email: "alex@example.com", role: "trainer" }],
    });

    const res = await request(app)
      .put("/api/users/1/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "trainer" });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe("trainer");
    expect(pool.query).toHaveBeenCalledWith(expect.any(String), ["trainer", 1]);
  });

  test("the admin role cannot be granted through the API", async () => {
    const res = await request(app)
      .put("/api/users/1/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "admin" });

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("rejects a role that does not exist", async () => {
    const res = await request(app)
      .put("/api/users/1/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "superuser" });

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("rejects an id that is not a number", async () => {
    const res = await request(app)
      .put("/api/users/abc/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "trainer" });

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("admins cannot change their own role", async () => {
    const res = await request(app)
      .put("/api/users/99/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "member" });

    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("another admin's role cannot be changed", async () => {
    // The query skips admins, so no row comes back
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .put("/api/users/50/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "member" });

    expect(res.status).toBe(404);
    expect(pool.query.mock.calls[0][0]).toContain("role <> 'admin'");
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .put("/api/users/1/role")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "trainer" });

    expect(res.status).toBe(500);
  });
});
