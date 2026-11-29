process.env.JWT_SECRET = "test-secret";

jest.mock("../db", () => ({
  query:   jest.fn(),
  connect: jest.fn(),
}));

const request = require("supertest");
const app     = require("../app");
const pool = require("../db");
const bcrypt = require("bcryptjs");
// A real bcrypt hash of "password123", so bcrypt.compare works in login tests.
// Cost 4 instead of 10 keeps the tests fast.
const PASSWORD_HASH = bcrypt.hashSync("password123", 4);


beforeEach(() => {
  // Give every test a fresh fake: no leftover scripts, no call history
  jest.resetAllMocks();
});

describe("Register", () => {
  test("rejects registration with a missing field", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "Alex", email: "Alex@demo.com" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("All fields are required");
  });

  test("rejects an email that is already registered", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 5 }] });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "Alex", email: "Alex@demo.com", password: "password123" });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This email is already registered");
  });

  test("creates a new account", async () => {         
    // 1st query: no one has this email yet
    pool.query.mockResolvedValueOnce({ rows: [] });
    // 2nd query: the INSERT returns the new user
    pool.query.mockResolvedValueOnce({ rows: [{ id: 1, username: "Alex", email: "Alex@demo.com", role: "member" }] });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "Alex", email: "Alex@demo.com", password: "password123" });

    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Account created successfully");

    // Check what the controller sent to the database, not what the fake returned
    expect(pool.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("INSERT INTO users"),
      ["Alex", "Alex@demo.com", expect.any(String), "member"]
    );
    
  });
});

describe("Login", () => {
    test("rejects login with a missing field", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "Alex@demo.com" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Email and password are required");
  });

    test("rejects an email that does not exist", async () => {
    // 1st query: no user with this email
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "Alex@demo.com", password: "password123" });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Incorrect email or password");

    // Check what the controller sent to the database, not what the fake returned
    expect(pool.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("SELECT * FROM users WHERE email = $1"),
      ["Alex@demo.com"]
    );
  });

   
   test("rejects a wrong password", async () => {
    // 1st query: Alex exists, and the stored hash is for "password123"
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, username: "Alex", email: "Alex@demo.com", role: "member", password_hash: PASSWORD_HASH }],
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "Alex@demo.com", password: "wrongpassword" });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Incorrect email or password");
  });

  test("logs in successfully with correct credentials", async () => {
    // 1st query: Alex exists, and the stored hash is for "password123"
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 1, username: "Alex", email: "Alex@demo.com", role: "member", password_hash: PASSWORD_HASH }],
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "Alex@demo.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user).toEqual({
      id: 1,
      username: "Alex",
      email: "Alex@demo.com",
      role: "member",
    });
    // The password hash must never be sent to the browser
    expect(res.body.user.password_hash).toBeUndefined();
  });
});


describe("Protected routes", () => {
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