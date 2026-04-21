import request from "supertest";
import { type Express } from "express";
import { createComposedApp } from "../../src/composition";
import { CreateEventService } from "../../src/events/EventService";
import { CreateInMemoryEventRepository } from "../../src/events/InMemoryEventRepository";
import { CreateInMemoryRsvpRepository } from "../../src/events/InMemoryRsvpRepository";
import { CreateInMemoryUserRepository } from "../../src/auth/InMemoryUserRepository";

const adminCtx = { userId: "user-admin", role: "admin" as const };
const staffCtx = { userId: "user-staff", role: "staff" as const };
const staffCtx2 = { userId: "user-staff-2", role: "staff" as const };
const userCtx = { userId: "user-member", role: "user" as const };

const validInput = {
  title: "Test Event",
  description: "A test event",
  location: "Room 101",
  startTime: "2099-01-01T10:00",
  endTime: "2099-01-01T12:00",
  capacity: null,
  tags: [],
};

function createService() {
  return CreateEventService(
    CreateInMemoryEventRepository(),
    CreateInMemoryRsvpRepository(),
    CreateInMemoryUserRepository(),
  );
}
function buildApp() {
  return createComposedApp().getExpressApp();
}

// Helper to log in and get a session cookie
async function loginAs(
  app: Express,
  email: string,
  password: string,
): Promise<string> {
  const res = await request(app)
    .post("/login")
    .type("form")
    .send({ email, password });
  const cookies = res.headers["set-cookie"];
  return Array.isArray(cookies) ? cookies[0] : cookies;
}

const STAFF_EMAIL = "staff@app.test";
const ADMIN_EMAIL = "admin@app.test";
const USER_EMAIL = "user@app.test";
const PASSWORD = "password123";

const validFormData = {
  title: "Test Event",
  description: "A test event",
  location: "Room 101",
  startTime: "2099-01-01T10:00",
  endTime: "2099-01-01T12:00",
  capacity: "",
  tags: "",
};

// ── Feature 1 — Event Creation Routes ────────────────────────────

describe("POST /events/create", () => {
  it("happy path: staff can create an event and is redirected to /events", async () => {
    const app = buildApp();
    const cookie = await loginAs(app, STAFF_EMAIL, PASSWORD);

    const res = await request(app)
      .post("/events/create")
      .set("Cookie", cookie)
      .type("form")
      .send(validFormData);

    expect(res.status).toBe(302);
    expect(res.headers.location).toContain("/events");
  });

  it("error: member cannot access the create form", async () => {
    const app = buildApp();
    const cookie = await loginAs(app, USER_EMAIL, PASSWORD);

    const res = await request(app)
      .get("/events/create")
      .set("Cookie", cookie);

    expect(res.status).toBe(403);
  });

  it("error: unauthenticated user is redirected to login", async () => {
    const app = buildApp();

    const res = await request(app).get("/events/create");

    expect(res.status).toBe(302);
    expect(res.headers.location).toContain("/login");
  });

  it("error: submitting invalid data returns 400", async () => {
    const app = buildApp();
    const cookie = await loginAs(app, STAFF_EMAIL, PASSWORD);

    const res = await request(app)
      .post("/events/create")
      .set("Cookie", cookie)
      .type("form")
      .send({ ...validFormData, title: "" });

    expect(res.status).toBe(400);
  });
});

// ── Feature 2 — Event Detail Page Routes ─────────────────────────

describe("GET /events/:id", () => {
  it("happy path: staff can view their own draft event", async () => {
    const app = buildApp();
    const cookie = await loginAs(app, STAFF_EMAIL, PASSWORD);

    const createRes = await request(app)
      .post("/events/create")
      .set("Cookie", cookie)
      .type("form")
      .send(validFormData);

    const location = createRes.headers.location as string;
    const eventId = location.split("?")[0].split("/").pop();

    const res = await request(app)
      .get(`/events/${eventId}`)
      .set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(res.text).toContain("Test Event");
  });

  it("error: member cannot view a draft event", async () => {
    const app = buildApp();
    const staffCookie = await loginAs(app, STAFF_EMAIL, PASSWORD);
    const userCookie = await loginAs(app, USER_EMAIL, PASSWORD);

    const createRes = await request(app)
      .post("/events/create")
      .set("Cookie", staffCookie)
      .type("form")
      .send(validFormData);

    const location = createRes.headers.location as string;
    const eventId = location.split("?")[0].split("/").pop();

    const res = await request(app)
      .get(`/events/${eventId}`)
      .set("Cookie", userCookie);

    expect(res.status).toBe(404);
  });

  it("error: returns 404 for a missing event", async () => {
    const app = buildApp();
    const cookie = await loginAs(app, STAFF_EMAIL, PASSWORD);

    const res = await request(app)
      .get("/events/non-existent-id")
      .set("Cookie", cookie);

    expect(res.status).toBe(404);
  });

  it("happy path: member can view a published event", async () => {
    const app = buildApp();
    const staffCookie = await loginAs(app, STAFF_EMAIL, PASSWORD);
    const userCookie = await loginAs(app, USER_EMAIL, PASSWORD);

    const createRes = await request(app)
      .post("/events/create")
      .set("Cookie", staffCookie)
      .type("form")
      .send(validFormData);

    const location = createRes.headers.location as string;
    const eventId = location.split("?")[0].split("/").pop();

    await request(app)
      .post(`/events/${eventId}/publish`)
      .set("Cookie", staffCookie);

    const res = await request(app)
      .get(`/events/${eventId}`)
      .set("Cookie", userCookie);

    expect(res.status).toBe(200);
    expect(res.text).toContain("Test Event");
  });
});
