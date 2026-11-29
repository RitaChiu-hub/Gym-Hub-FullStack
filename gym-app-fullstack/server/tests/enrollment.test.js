process.env.JWT_SECRET = "test-secret";

// Replace the real database with a fake one.
// Each test scripts what the fake pool.query / pool.connect return.
jest.mock("../db", () => ({
  query:   jest.fn(),
  connect: jest.fn(),
}));

const request = require("supertest");
const app     = require("../app");
const pool    = require("../db");
const jwt     = require("jsonwebtoken");
const { getEnrollmentStatus } = require("../utils/enrollment");


beforeEach(() => {
  // Give every test a fresh fake: no leftover scripts, no call history
  jest.resetAllMocks();
});

// Sign a token the same way login does, so we can act as any user
function tokenFor(user) {
  return jwt.sign(user, process.env.JWT_SECRET, { expiresIn: "1h" });
}

const alexToken  = tokenFor({ id: 1, username: "Alex",  role: "member" });
const coachToken = tokenFor({ id: 3, username: "Coach", role: "trainer" });

describe("getEnrollmentStatus", () => {
  test("returns 'enrolled' when there are open spots", () => {
    expect(getEnrollmentStatus(5, 20)).toBe("enrolled");
  });

  test("returns 'enrolled' when there is only one open spot", () => {
    expect(getEnrollmentStatus(19, 20)).toBe("enrolled");
  });

  test("returns 'waitlist' when there are no open spots", () => {
    expect(getEnrollmentStatus(20, 20)).toBe("waitlist");
  });

  test("returns 'waitlist' when capacity is 0", () => {
    expect(getEnrollmentStatus(0, 0)).toBe("waitlist");
  });
});

describe("Enroll in class", () => {
  test("stops a trainer from joining a class", async () => {
    const res = await request(app)
      .post("/api/classes/13/enroll")
      .set("Authorization", `Bearer ${coachToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Only members can join classes");

    // The role check happens before borrowing a database connection
    expect(pool.connect).not.toHaveBeenCalled();
  });

  test("returns 404 when the class does not exist", async () => {
    // A fake connection: controller calls client.query() and client.release()
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    // Script for client.query, in the order the controller calls it
    client.query
      .mockResolvedValueOnce({})            // 1. BEGIN
      .mockResolvedValueOnce({ rows: [] })  // 2. SELECT capacity ... FOR UPDATE → no class
      .mockResolvedValueOnce({});           // 3. ROLLBACK

    const res = await request(app)
      .post("/api/classes/99/enroll")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Class not found");

    // The transaction is cancelled and the connection is returned
    expect(client.query).toHaveBeenNthCalledWith(3, "ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

    test("rejects joining the same class twice", async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})     // 1. BEGIN
      .mockResolvedValueOnce({ rows: [{ capacity: 10 }] })    // 2. SELECT capacity ... → class exists
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })    // 3. SELECT id FROM enrollments → already enrolled
      .mockResolvedValueOnce({});    // 4. ROLLBACK

    const res = await request(app)
      .post("/api/classes/15/enroll")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toBe("Already enrolled or on waitlist");

    // The duplicate check uses Alex's id from the token and the class id from the URL
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("FROM enrollments WHERE user_id=$1 AND class_id=$2"),
      [1, "15"]
    );
    expect(client.release).toHaveBeenCalledTimes(1);
  });
test("enrolls a member when there is an open spot", async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})                            // 1. BEGIN
      .mockResolvedValueOnce({ rows: [{ capacity: 10 }] })  // 2. SELECT capacity → 10 spots
      .mockResolvedValueOnce({ rows: [] })                  // 3. SELECT id FROM enrollments → not enrolled yet
      .mockResolvedValueOnce({ rows: [{ count: "3" }] })    // 4. SELECT COUNT(*) → 3 enrolled (pg returns a string)
      .mockResolvedValueOnce({})                            // 5. INSERT
      .mockResolvedValueOnce({});                           // 6. COMMIT

    const res = await request(app)
      .post("/api/classes/15/enroll")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("enrolled");

    // Alex is saved as "enrolled"
    expect(client.query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining("INSERT INTO enrollments"),
      [1, "15", "enrolled"]
    );
    // The transaction is saved and the connection is returned
    expect(client.query).toHaveBeenNthCalledWith(6, "COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test("puts a member on the waitlist when the class is full", async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})                            // 1. BEGIN
      .mockResolvedValueOnce({ rows: [{ capacity: 10 }] })  // 2. SELECT capacity → 10 spots
      .mockResolvedValueOnce({ rows: [] })                  // 3. SELECT id FROM enrollments → not enrolled yet
      .mockResolvedValueOnce({ rows: [{ count: "10" }] })   // 4. SELECT COUNT(*) → already full
      .mockResolvedValueOnce({})                            // 5. INSERT
      .mockResolvedValueOnce({});                           // 6. COMMIT

    const res = await request(app)
      .post("/api/classes/15/enroll")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe("waitlist");

    // Alex is saved as "waitlist"
    expect(client.query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining("INSERT INTO enrollments"),
      [1, "15", "waitlist"]
    );
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});

describe("Leave class", () => {
  test("promotes the first waitlisted member when an enrolled member leaves", async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);

    client.query
      .mockResolvedValueOnce({})                                // 1. BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 15 }] })            // 2. SELECT id FROM classes ... FOR UPDATE (lock)
      .mockResolvedValueOnce({ rows: [{ status: "enrolled" }] })// 3. SELECT * FROM enrollments → Alex was enrolled
      .mockResolvedValueOnce({})                                // 4. DELETE Alex's enrollment
      .mockResolvedValueOnce({ rows: [{ id: 42, user_id: 2 }] })// 5. SELECT first waitlisted → Bella (user 2), enrollment 42
      .mockResolvedValueOnce({})                                // 6. UPDATE enrollment 42 to enrolled
      .mockResolvedValueOnce({})                                // 7. INSERT INTO promotions
      .mockResolvedValueOnce({});                               // 8. COMMIT                            

    const res = await request(app)
      .delete("/api/classes/15/enroll")
      .set("Authorization", `Bearer ${alexToken}`);

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Left class successfully");

    // Alex's own enrollment is deleted (id from the token, not from the request)
    expect(client.query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining("DELETE FROM enrollments"),
      [1, "15"]
    );
    // The first person on the waitlist is promoted
    expect(client.query).toHaveBeenNthCalledWith(
      6,
      expect.stringContaining("SET status='enrolled'"),
      [42]
    );
    // The promotion is recorded for Bella in class 15       
    expect(client.query).toHaveBeenNthCalledWith(
      7,
      expect.stringContaining("INSERT INTO promotions"),
      ["15", 2]
    );
       // Delete and promotion are saved together, and the connection is returned
    expect(client.query).toHaveBeenNthCalledWith(8, "COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});