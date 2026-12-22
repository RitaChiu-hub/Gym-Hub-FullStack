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

const trainerToken = tokenFor({ id: 2, username: "Jordan", role: "trainer" });
const memberToken  = tokenFor({ id: 1, username: "Alex",   role: "member" });

const OWNS_CLASS     = { rows: [{ id: 10 }] }; // isClassOwner finds the class
const NOT_OWNER      = { rows: [] };            // class missing or owned by someone else

/* ── View members (trainer who owns the class) ── */
describe("View class members", () => {
  test("members cannot view a class's member list", async () => {
    const res = await request(app)
      .get("/api/classes/10/members")
      .set("Authorization", `Bearer ${memberToken}`);

    expect(res.status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test("a trainer cannot view members of another trainer's class", async () => {
    pool.query.mockResolvedValueOnce(NOT_OWNER);

    const res = await request(app)
      .get("/api/classes/10/members")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(404);
    // Ownership is checked with the trainer id from the token
    expect(pool.query).toHaveBeenNthCalledWith(1, expect.stringContaining("trainer_id=$2"), ["10", 2]);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("the owning trainer gets enrolled and waitlisted members", async () => {
    pool.query
      .mockResolvedValueOnce(OWNS_CLASS)
      .mockResolvedValueOnce({
        rows: [
          { id: 1, username: "Alex", status: "enrolled", attended: true },
          { id: 3, username: "Kim",  status: "waitlist", attended: false },
        ],
      });

    const res = await request(app)
      .get("/api/classes/10/members")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[1].status).toBe("waitlist");
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .get("/api/classes/10/members")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(500);
  });
});

/* ── Mark attendance (trainer who owns the class) ── */
describe("Mark attendance", () => {
  test("a trainer cannot mark attendance for another trainer's class", async () => {
    pool.query.mockResolvedValueOnce(NOT_OWNER);

    const res = await request(app)
      .post("/api/classes/10/attendance/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(404);
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test("marks an enrolled member as attended", async () => {
    pool.query
      .mockResolvedValueOnce(OWNS_CLASS)
      .mockResolvedValueOnce({ rows: [] })            // not marked yet
      .mockResolvedValueOnce({ rows: [{ id: 5 }] })   // has an enrolled spot
      .mockResolvedValueOnce({ rows: [] });           // insert

    const res = await request(app)
      .post("/api/classes/10/attendance/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ attended: true });
    expect(pool.query).toHaveBeenNthCalledWith(4, expect.stringContaining("INSERT INTO attendance"), ["1", "10"]);
  });

  test("clicking again removes the attendance mark", async () => {
    pool.query
      .mockResolvedValueOnce(OWNS_CLASS)
      .mockResolvedValueOnce({ rows: [{ id: 8 }] })   // already marked
      .mockResolvedValueOnce({ rows: [] });           // delete

    const res = await request(app)
      .post("/api/classes/10/attendance/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ attended: false });
    expect(pool.query).toHaveBeenNthCalledWith(3, expect.stringContaining("DELETE FROM attendance"), ["1", "10"]);
  });

  test("waitlisted members cannot be marked as attended", async () => {
    pool.query
      .mockResolvedValueOnce(OWNS_CLASS)
      .mockResolvedValueOnce({ rows: [] })   // not marked yet
      .mockResolvedValueOnce({ rows: [] });  // no enrolled spot

    const res = await request(app)
      .post("/api/classes/10/attendance/3")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(400);
    expect(pool.query).toHaveBeenCalledTimes(3); // nothing inserted
  });

  test("returns 500 when the database fails", async () => {
    pool.query.mockRejectedValueOnce(new Error("db down"));

    const res = await request(app)
      .post("/api/classes/10/attendance/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(500);
  });
});

/* ── Remove a member (trainer who owns the class) ── */
describe("Remove a member from a class", () => {
  function fakeClient() {
    const client = { query: jest.fn(), release: jest.fn() };
    pool.connect.mockResolvedValueOnce(client);
    return client;
  }

  test("a trainer cannot remove members from another trainer's class", async () => {
    const client = fakeClient();
    client.query
      .mockResolvedValueOnce({})          // BEGIN
      .mockResolvedValueOnce(NOT_OWNER)   // ownership check + lock
      .mockResolvedValueOnce({});         // ROLLBACK

    const res = await request(app)
      .delete("/api/classes/10/members/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(404);
    expect(client.query).toHaveBeenNthCalledWith(3, "ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test("returns 404 when the member is not in the class", async () => {
    const client = fakeClient();
    client.query
      .mockResolvedValueOnce({})          // BEGIN
      .mockResolvedValueOnce(OWNS_CLASS)  // ownership check + lock
      .mockResolvedValueOnce({ rows: [] })// no enrollment
      .mockResolvedValueOnce({});         // ROLLBACK

    const res = await request(app)
      .delete("/api/classes/10/members/7")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(404);
    expect(client.query).toHaveBeenNthCalledWith(4, "ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test("removing an enrolled member promotes the first person on the waitlist", async () => {
    const client = fakeClient();
    client.query
      .mockResolvedValueOnce({})                                  // BEGIN
      .mockResolvedValueOnce(OWNS_CLASS)                          // ownership check + lock
      .mockResolvedValueOnce({ rows: [{ status: "enrolled" }] })  // member had a spot
      .mockResolvedValueOnce({})                                  // DELETE enrollment
      .mockResolvedValueOnce({ rows: [{ id: 21, user_id: 3 }] })  // first on waitlist
      .mockResolvedValueOnce({})                                  // UPDATE to enrolled
      .mockResolvedValueOnce({})                                  // INSERT promotion
      .mockResolvedValueOnce({});                                 // COMMIT

    const res = await request(app)
      .delete("/api/classes/10/members/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(client.query).toHaveBeenNthCalledWith(6, expect.stringContaining("SET status='enrolled'"), [21]);
    expect(client.query).toHaveBeenNthCalledWith(7, expect.stringContaining("INSERT INTO promotions"), ["10", 3]);
    expect(client.query).toHaveBeenNthCalledWith(8, "COMMIT");
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  test("removing a waitlisted member does not promote anyone", async () => {
    const client = fakeClient();
    client.query
      .mockResolvedValueOnce({})                                  // BEGIN
      .mockResolvedValueOnce(OWNS_CLASS)                          // ownership check + lock
      .mockResolvedValueOnce({ rows: [{ status: "waitlist" }] })  // member was waitlisted
      .mockResolvedValueOnce({})                                  // DELETE enrollment
      .mockResolvedValueOnce({});                                 // COMMIT

    const res = await request(app)
      .delete("/api/classes/10/members/3")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(200);
    expect(client.query).toHaveBeenCalledTimes(5);
    expect(client.query).toHaveBeenNthCalledWith(5, "COMMIT");
  });

  test("rolls back and releases the connection when the database fails", async () => {
    const client = fakeClient();
    client.query
      .mockResolvedValueOnce({})                      // BEGIN
      .mockRejectedValueOnce(new Error("db down"))    // ownership check fails
      .mockResolvedValueOnce({});                     // ROLLBACK

    const res = await request(app)
      .delete("/api/classes/10/members/1")
      .set("Authorization", `Bearer ${trainerToken}`);

    expect(res.status).toBe(500);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});
