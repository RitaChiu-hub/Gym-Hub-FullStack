process.env.JWT_SECRET = "test-secret";

jest.mock("../db", () => ({
  query:   jest.fn(),
  connect: jest.fn(),
}));

// Replace the mailer so tests never send real email or need the network
jest.mock("../utils/mailer", () => ({
  sendMail: jest.fn(),
}));

const request = require("supertest");
const app     = require("../app");
const pool    = require("../db");
const { sendMail } = require("../utils/mailer");
const crypto  = require("crypto");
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

  test("creates a new account with a lowercase email", async () => {
    // 1st query: no one has this email yet
    pool.query.mockResolvedValueOnce({ rows: [] });
    // 2nd query: the INSERT returns the new user
    pool.query.mockResolvedValueOnce({ rows: [{ id: 1, username: "Alex", email: "alex@demo.com", role: "member" }] });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "Alex", email: "  Alex@Demo.com ", password: "password123" });

    expect(res.status).toBe(201);
    expect(res.body.message).toBe("Account created successfully");

    // Check what the controller sent to the database, not what the fake returned:
    // the email is trimmed and lowercased
    expect(pool.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("INSERT INTO users"),
      ["Alex", "alex@demo.com", expect.any(String), "member"]
    );
  });

  test("rejects a password shorter than 8 characters", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ username: "Alex", email: "alex@demo.com", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Password must be at least 8 characters");
    // Rejected before touching the database
    expect(pool.query).not.toHaveBeenCalled();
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
      ["alex@demo.com"]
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

describe("Forgot password", () => {
  test("requires an email", async () => {
    const res = await request(app).post("/api/auth/forgot-password").send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Email is required");
  });

  test("gives the same answer for an unknown email and sends nothing", async () => {
    // 1st query: no user with this email
    pool.query.mockResolvedValueOnce({ rows: [] });

    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "nobody@demo.com" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("If that email is registered, a reset link has been sent.");
    expect(sendMail).not.toHaveBeenCalled();
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("emails a reset link and stores only a hash of the token", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{ id: 1, username: "Alex" }] })  // 1. find the user
      .mockResolvedValueOnce({ rowCount: 0 })                          // 2. cancel older links
      .mockResolvedValueOnce({ rowCount: 1 });                         // 3. save the new token hash

    const res = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "Alex@demo.com" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("If that email is registered, a reset link has been sent.");

    // The email goes to the address that asked, with a link containing the token
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("alex@demo.com");
    const token = mail.text.match(/reset=([a-f0-9]{64})/)[1];

    // The database gets the SHA-256 hash, never the token itself
    const expectedHash = crypto.createHash("sha256").update(token).digest("hex");
    expect(pool.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("INSERT INTO password_resets"),
      [1, expectedHash]
    );
    expect(pool.query.mock.calls[2][1]).not.toContain(token);
  });
});

describe("Reset password", () => {
  test("requires a token and a new password", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ password: "newpassword123" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Token and new password are required");
  });

  test("rejects a password shorter than 8 characters", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: "abc", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Password must be at least 8 characters");
    expect(pool.connect).not.toHaveBeenCalled();
  });

  test("rejects an invalid, used or expired token", async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})            // 1. BEGIN
      .mockResolvedValueOnce({ rows: [] })  // 2. no matching unused, unexpired token
      .mockResolvedValueOnce({});           // 3. ROLLBACK

    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: "not-a-real-token", password: "newpassword123" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("This reset link is invalid or has expired");
    expect(client.query).toHaveBeenNthCalledWith(3, "ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test("updates the password and uses up the token", async () => {
    const token = "a".repeat(64);
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})                                 // 1. BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 9, user_id: 1 }] })  // 2. valid token for Alex
      .mockResolvedValueOnce({})                                 // 3. UPDATE users
      .mockResolvedValueOnce({})                                 // 4. mark the token as used
      .mockResolvedValueOnce({});                                // 5. COMMIT

    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ token, password: "newpassword123" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Your password has been reset. You can now sign in.");

    // The lookup uses the hash of the token from the link
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("FROM password_resets"),
      [tokenHash]
    );
    // The new password is stored as a bcrypt hash, not as plain text
    const [savedHash, userId] = client.query.mock.calls[2][1];
    expect(userId).toBe(1);
    expect(savedHash).not.toBe("newpassword123");
    expect(await bcrypt.compare("newpassword123", savedHash)).toBe(true);
    // The token cannot be used again
    expect(client.query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining("SET used_at = now()"),
      [9]
    );
    expect(client.query).toHaveBeenNthCalledWith(5, "COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});
