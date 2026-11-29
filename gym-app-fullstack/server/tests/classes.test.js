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

const alexToken  = tokenFor({ id: 1, username: "Alex",  role: "member" });
const coachToken = tokenFor({ id: 3, username: "Coach", role: "trainer" });

describe("Create class", () => {
  test("stops a member from creating a class", async () => {
    const res = await request(app)
      .post("/api/classes")
      .set("Authorization", `Bearer ${alexToken}`)
      .send({ title: "Sneaky class" });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Trainer access required");
  });

  test("rejects an end time before the start time", async () => {
    const res = await request(app)
      .post("/api/classes")
      .set("Authorization", `Bearer ${coachToken}`)
      .send({
        title: "Morning HIIT",
        date: "2026-12-07",
        start_time: "09:00",
        end_time: "08:00",
        capacity: 10,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("End time must be later than start time");
  });

  test("rejects a capacity below 1", async () => {
    const res = await request(app)
      .post("/api/classes")
      .set("Authorization", `Bearer ${coachToken}`)
      .send({
        title: "Morning HIIT",
        date: "2026-12-07",
        start_time: "09:00",
        end_time: "10:00",
        capacity: -5,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Capacity must be a whole number of at least 1");
  });

  test("rejects a capacity that is not a whole number", async () => {
    const res = await request(app)
      .post("/api/classes")
      .set("Authorization", `Bearer ${coachToken}`)
      .send({
        title: "Morning HIIT",
        date: "2026-12-07",
        start_time: "09:00",
        end_time: "10:00",
        capacity: 1.5,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Capacity must be a whole number of at least 1");
  });

  test("creates a class owned by the logged-in trainer", async () => {
    // INSERT returns the new class
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 50, title: "Morning HIIT", trainer_id: 3, trainer_name: "Coach" }],
    });

    const res = await request(app)
      .post("/api/classes")
      .set("Authorization", `Bearer ${coachToken}`)
      .send({
        title: "Morning HIIT",
        date: "2026-12-07",
        start_time: "09:00",
        end_time: "10:00",
        capacity: 10,
        trainer_id: 17,   // tries to create the class under someone else's name
      });

    expect(res.status).toBe(201);

    // The owner comes from the token, not from the request body
    expect(pool.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("INSERT INTO classes"),
      [
        "Morning HIIT",   // title
        undefined,        // description (not sent)
        undefined,        // level (not sent)
        "2026-12-07",     // date
        "09:00",          // start_time
        "10:00",          // end_time
        10,               // capacity
        "Coach",          // trainer_name
        3,                // trainer_id
      ]
    );
  });
});