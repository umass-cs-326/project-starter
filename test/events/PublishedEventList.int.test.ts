import request from "supertest";
import type { IAuthController } from "../../src/auth/AuthController";
import type { IAuthenticatedUser, UserRole } from "../../src/auth/User";
import { CreateApp } from "../../src/app";
import { CreateEventController } from "../../src/events/EventController";
import { CreateEventService } from "../../src/events/EventService";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import { signInAuthenticatedUser, type AppSessionStore } from "../../src/session/AppSession";
import type { ILoggingService } from "../../src/service/LoggingService";
import type { Event } from "../../src/types/event";

function createNoopLogger(): ILoggingService {
  return {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
}

function buildEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    title: "Launch Party",
    description: "Celebrate the release.",
    location: "Campus Center",
    category: "social",
    status: "draft",
    organizerId: "user-admin",
    startDatetime: new Date("2026-05-01T18:00:00.000Z"),
    endDatetime: new Date("2026-05-01T20:00:00.000Z"),
    createdAt: new Date("2026-04-14T12:00:00.000Z"),
    updatedAt: new Date("2026-04-14T12:00:00.000Z"),
    ...overrides,
  };
}

function buildFutureDate(daysFromNow: number, hourUtc: number): Date {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysFromNow);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date;
}

function daysToWeekend(): number {
  const day = new Date().getUTCDay();
  if (day === 0 || day === 6) return 0; // today is already Sat or Sun
  return 6 - day; // days until next Saturday
}

function createPublishedEventListApp(seedEvents: Event[]) {
  const fakeUser = (role: UserRole): IAuthenticatedUser => ({
    id: `${role}-user`,
    email: `${role}@app.test`,
    displayName: `${role} user`,
    role,
  });

  const authController: IAuthController = {
    async showLogin(res, session) {
      res.render("auth/login", { pageError: null, session });
    },
    async showAdminUsers(res, session) {
      res.render("auth/users", { pageError: null, session, users: [] });
    },
    async loginFromForm(res, email, _password, store: AppSessionStore) {
      const role: UserRole = email === "admin@app.test" ? "admin" : "user";
      signInAuthenticatedUser(store, fakeUser(role));
      res.redirect("/");
    },
    async logoutFromForm(res) {
      res.redirect("/login");
    },
    async createUserFromForm(res) {
      res.redirect("/admin/users");
    },
    async deleteUserFromForm(res) {
      res.redirect("/admin/users");
    },
  };

  const repository = CreateInMemoryEventRepository();
  for (const event of seedEvents) {
    void repository.save(event);
  }

  const logger = createNoopLogger();
  const eventController = CreateEventController(
    CreateEventService(repository),
    logger,
  );

  return CreateApp(authController, eventController, null, logger).getExpressApp();
}

describe("Published event list rendering", () => {
  it("renders a published-only event list for authenticated users", async () => {
    const app = createPublishedEventListApp([
      buildEvent({
        id: "published-event",
        title: "Published Event",
        status: "published",
        startDatetime: buildFutureDate(1, 18),
        endDatetime: buildFutureDate(1, 20),
      }),
      buildEvent({
        id: "draft-event",
        title: "Draft Event",
        status: "draft",
        startDatetime: buildFutureDate(1, 19),
        endDatetime: buildFutureDate(1, 21),
      }),
    ]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Browse Events");
    expect(response.text).toContain("Published Event");
    expect(response.text).not.toContain("Draft Event");
    expect(response.text).toContain('name="category"');
    expect(response.text).toContain('name="timeframe"');
  });

  it("applies query parameter filters and preserves the active selections", async () => {
    const app = createPublishedEventListApp([
      buildEvent({
        id: "career-event",
        title: "Career Fair",
        category: "career",
        status: "published",
        startDatetime: buildFutureDate(2, 18),
        endDatetime: buildFutureDate(2, 20),
      }),
      buildEvent({
        id: "social-event",
        title: "Social Mixer",
        category: "social",
        status: "published",
        startDatetime: buildFutureDate(4, 18),
        endDatetime: buildFutureDate(4, 20),
      }),
    ]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events?category=career&timeframe=week");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Career Fair");
    expect(response.text).not.toContain("Social Mixer");
    expect(response.text).toContain('option value="career" selected');
    expect(response.text).toContain('option value="week" selected');
  });

  it("renders only the results partial for htmx filter requests", async () => {
    const offset = daysToWeekend();
    const app = createPublishedEventListApp([
      buildEvent({
        id: "weekend-event",
        title: "Weekend Showcase",
        category: "social",
        status: "published",
        startDatetime: buildFutureDate(offset, 12),
        endDatetime: buildFutureDate(offset + 30, 12),
      }),
    ]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent
      .get("/events?category=social&timeframe=weekend")
      .set("HX-Request", "true");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Weekend Showcase");
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).not.toContain("Browse Events");
  });

  it("returns 400 for an unrecognised timeframe query parameter", async () => {
    const app = createPublishedEventListApp([]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events?timeframe=garbage");

    expect(response.status).toBe(400);
    expect(response.text).toContain("Invalid timeframe");
  });

  it("returns a partial error fragment for an htmx request with an invalid timeframe", async () => {
    const app = createPublishedEventListApp([]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent
      .get("/events?timeframe=garbage")
      .set("HX-Request", "true");

    expect(response.status).toBe(400);
    expect(response.text).toContain("Invalid timeframe");
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).not.toContain("Browse Events");
  });

  it("shows all events when no filters are provided", async () => {
    const app = createPublishedEventListApp([
      buildEvent({
        id: "event-a",
        title: "Alpha Event",
        status: "published",
        startDatetime: buildFutureDate(1, 18),
        endDatetime: buildFutureDate(1, 20),
      }),
      buildEvent({
        id: "event-b",
        title: "Beta Event",
        status: "published",
        startDatetime: buildFutureDate(3, 18),
        endDatetime: buildFutureDate(3, 20),
      }),
    ]);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Alpha Event");
    expect(response.text).toContain("Beta Event");
  });
});
