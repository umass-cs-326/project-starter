import request from "supertest";
import { CreateAuthController, type IAuthController } from "../../src/auth/AuthController";
import type { IAuthenticatedUser, UserRole } from "../../src/auth/User";
import { CreateApp } from "../../src/app";
import { CreateEventController } from "../../src/events/EventController";
import { CreateEventService } from "../../src/events/EventService";
import type { Event } from "../../src/types/event";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";
import type { IAppBrowserSession, AppSessionStore } from "../../src/session/AppSession";
import type { IEventController } from "../../src/events/EventController";
import { signInAuthenticatedUser } from "../../src/session/AppSession";
import type { ILoggingService } from "../../src/service/LoggingService";
import { createComposedApp } from "../../src/composition";

function createNoopLogger(): ILoggingService {
  return {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
}

function createLifecycleTestApp() {
  const detailCalls: Array<{ eventId: string; session: IAppBrowserSession }> = [];
  const publishCalls: Array<{ eventId: string; session: IAppBrowserSession }> = [];
  const cancelCalls: Array<{ eventId: string; session: IAppBrowserSession }> = [];
  const listCalls: Array<{
    query: { category?: string; timeframe?: string };
    session: IAppBrowserSession;
    isHtmx: boolean;
  }> = [];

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
      const role: UserRole = email === "admin@app.test" ? "admin" : "staff";
      signInAuthenticatedUser(store, fakeUser(role));
      res.redirect("/");
    },
    async logoutFromForm(res, store: AppSessionStore) {
      store.app = store.app ?? undefined;
      res.redirect("/login");
    },
    async createUserFromForm(res) {
      res.redirect("/admin/users");
    },
    async deleteUserFromForm(res) {
      res.redirect("/admin/users");
    },
  };

  const eventController: IEventController = {
    async showEventList(res, query, session) {
      listCalls.push({
        query,
        session,
        isHtmx: res.req?.get("HX-Request") === "true",
      });
      res.status(200).send(
        `event-list:${query.category ?? ""}:${query.timeframe ?? ""}:${res.req?.get("HX-Request") === "true"}`,
      );
    },
    async showEventDetail(res, eventId, session) {
      detailCalls.push({ eventId, session });
      res.status(200).send(`event-detail:${eventId}`);
    },
    async showCreateEventForm(res, session) {
      res.render("events/new", {
        formValues: {
          title: "",
          description: "",
          location: "",
          category: "",
          startDatetime: "",
          endDatetime: "",
        },
        pageError: null,
        session,
      });
    },
    async createEventFromForm(res) {
      res.redirect("/home");
    },
    async publishEventFromRequest(res, eventId, session) {
      publishCalls.push({ eventId, session });
      res.redirect("/home");
    },
    async cancelEventFromRequest(res, eventId, session) {
      cancelCalls.push({ eventId, session });
      res.redirect("/home");
    },
    async showEditEventForm(res, eventId) {
      res.status(200).send(`event-edit-form:${eventId}`);
    },
    async editEventFromForm(res, eventId) {
      res.redirect(`/events/${eventId}`);
    },
    async showEventDashboard(res) {
      res.status(200).send("event-dashboard");
    },
    async showEventArchive(res) {
      res.status(200).send("event-archive");
    },
  };

  return {
    app: CreateApp(authController, eventController, null, createNoopLogger()).getExpressApp(),
    detailCalls,
    publishCalls,
    cancelCalls,
    listCalls,
  };
}

describe("Event creation HTTP flow", () => {
  it("redirects unauthenticated users away from the new event page", async () => {
    const app = createComposedApp().getExpressApp();

    const response = await request(app).get("/events/new");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/login");
  });

  it("renders the event creation page for authenticated users", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.get("/events/new");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Create Event");
    expect(response.text).toContain('action="/events"');
    expect(response.text).toContain('hx-post="/events"');
    expect(response.text).toContain('name="title"');
    expect(response.text).toContain('name="startDatetime"');
    expect(response.text).toContain('name="endDatetime"');
  });

  it("re-renders the form with a validation error when submission is invalid", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events").type("form").send({
      title: "",
      description: "Celebrate the release.",
      location: "Campus Center",
      category: "social",
      startDatetime: "2026-05-01T18:00",
      endDatetime: "2026-05-01T20:00",
      organizerId: "forged-user-id",
    });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Title is required.");
    expect(response.text).toContain('value="Campus Center"');
    expect(response.text).not.toContain("forged-user-id");
  });

  it("creates an event for the authenticated user and redirects home", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events").type("form").send({
      title: "Launch Party",
      description: "Celebrate the release.",
      location: "Campus Center",
      category: "social",
      startDatetime: "2026-05-01T18:00",
      endDatetime: "2026-05-01T20:00",
      organizerId: "forged-user-id",
    });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/home");

    const homeResponse = await agent.get("/home");
    expect(homeResponse.text).toContain("Create Event");
  });

  it("re-renders the form with a validation error when description is missing", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events").type("form").send({
      title: "Launch Party",
      description: "",
      location: "Campus Center",
      category: "social",
      startDatetime: "2026-05-01T18:00",
      endDatetime: "2026-05-01T20:00",
    });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Description is required.");
    expect(response.text).toContain('value="Launch Party"');
  });

  it("re-renders the form with a validation error when end time is before start time", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events").type("form").send({
      title: "Launch Party",
      description: "Celebrate the release.",
      location: "Campus Center",
      category: "social",
      startDatetime: "2026-05-01T20:00",
      endDatetime: "2026-05-01T18:00",
    });

    expect(response.status).toBe(400);
    expect(response.text).toContain("End time must be after start time.");
  });

  it("returns a form partial without a full page layout on htmx validation failure", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent
      .post("/events")
      .type("form")
      .set("HX-Request", "true")
      .send({
        title: "",
        description: "Celebrate the release.",
        location: "Campus Center",
        category: "social",
        startDatetime: "2026-05-01T18:00",
        endDatetime: "2026-05-01T20:00",
      });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Title is required.");
    expect(response.text).toContain('value="Campus Center"');
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).not.toContain("Create Event</h1>");
  });

  it("responds with HX-Redirect on a successful htmx form submission", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent
      .post("/events")
      .type("form")
      .set("HX-Request", "true")
      .send({
        title: "Launch Party",
        description: "Celebrate the release.",
        location: "Campus Center",
        category: "social",
        startDatetime: "2026-05-01T18:00",
        endDatetime: "2026-05-01T20:00",
      });

    expect(response.status).toBe(200);
    expect(response.headers["hx-redirect"]).toBe("/home");
  });
});

describe("Event lifecycle HTTP flow", () => {
  it("forwards authenticated event detail requests to the event controller", async () => {
    const { app, detailCalls } = createLifecycleTestApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.get("/events/event-1");

    expect(response.status).toBe(200);
    expect(response.text).toContain("event-detail:event-1");
    expect(detailCalls).toHaveLength(1);
    expect(detailCalls[0].eventId).toBe("event-1");
    expect(detailCalls[0].session.authenticatedUser?.userId).toBe("staff-user");
  });

  it("blocks unauthenticated publish requests", async () => {
    const { app, publishCalls } = createLifecycleTestApp();

    const response = await request(app).post("/events/event-1/publish");

    expect(response.status).toBe(401);
    expect(response.text).toContain("Please log in to continue.");
    expect(publishCalls).toHaveLength(0);
  });

  it("forwards authenticated publish requests to the event controller", async () => {
    const { app, publishCalls } = createLifecycleTestApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events/event-1/publish");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/home");
    expect(publishCalls).toHaveLength(1);
    expect(publishCalls[0].eventId).toBe("event-1");
    expect(publishCalls[0].session.authenticatedUser?.userId).toBe("admin-user");
    expect(publishCalls[0].session.authenticatedUser?.role).toBe("admin");
  });

  it("forwards authenticated cancel requests to the event controller", async () => {
    const { app, cancelCalls } = createLifecycleTestApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.post("/events/event-2/cancel");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/home");
    expect(cancelCalls).toHaveLength(1);
    expect(cancelCalls[0].eventId).toBe("event-2");
    expect(cancelCalls[0].session.authenticatedUser?.userId).toBe("staff-user");
    expect(cancelCalls[0].session.authenticatedUser?.role).toBe("staff");
  });
});

describe("Event lifecycle UI flow", () => {
  it("renders event lookup controls on the authenticated home page", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.get("/home");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Open Event by ID");
    expect(response.text).toContain("View Event Details");
    expect(response.text).toContain("lifecycleEventId");
    expect(response.text).toContain("/events/");
  });

  it("shows lifecycle error feedback when publishing a missing event", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "admin@app.test", password: "password123" });

    const response = await agent.post("/events/missing-event/publish");

    expect(response.status).toBe(404);
    expect(response.text).toContain("Event ID does not exist.");
  });
});

describe("Published event list HTTP flow", () => {
  it("redirects unauthenticated users away from the published event list", async () => {
    const { app, listCalls } = createLifecycleTestApp();

    const response = await request(app).get("/events");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/login");
    expect(listCalls).toHaveLength(0);
  });

  it("forwards authenticated published list requests to the event controller", async () => {
    const { app, listCalls } = createLifecycleTestApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events?category=career&timeframe=week");

    expect(response.status).toBe(200);
    expect(response.text).toContain("event-list:career:week:false");
    expect(listCalls).toHaveLength(1);
    expect(listCalls[0].query).toEqual({
      category: "career",
      timeframe: "week",
    });
    expect(listCalls[0].session.authenticatedUser?.userId).toBe("staff-user");
    expect(listCalls[0].isHtmx).toBe(false);
  });

  it("forwards htmx published list requests to the event controller", async () => {
    const { app, listCalls } = createLifecycleTestApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent
      .get("/events?category=social&timeframe=weekend")
      .set("HX-Request", "true");

    expect(response.status).toBe(200);
    expect(response.text).toContain("event-list:social:weekend:true");
    expect(listCalls).toHaveLength(1);
    expect(listCalls[0].query).toEqual({
      category: "social",
      timeframe: "weekend",
    });
    expect(listCalls[0].isHtmx).toBe(true);
  });
});

// ── Helpers for event edit form tests ────────────────────────────────────────

function buildEditableEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-to-edit",
    title: "Launch Party",
    description: "Celebrate the release.",
    location: "Campus Center",
    category: "social",
    status: "draft",
    organizerId: "staff-user",
    startDatetime: new Date("2026-07-01T18:00:00.000Z"),
    endDatetime: new Date("2026-07-01T20:00:00.000Z"),
    createdAt: new Date("2026-04-14T12:00:00.000Z"),
    updatedAt: new Date("2026-04-14T12:00:00.000Z"),
    ...overrides,
  };
}

function createEditTestApp(seedEvent: Event) {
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
      let role: UserRole;
      if (email === "admin@app.test") {
        role = "admin";
      } else if (email === "staff@app.test") {
        role = "staff";
      } else {
        role = "user";
      }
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
  void repository.save(seedEvent);

  const logger = createNoopLogger();
  const eventController = CreateEventController(CreateEventService(repository), logger);
  return CreateApp(authController, eventController, null, logger).getExpressApp();
}

describe("Event edit form access control", () => {
  it("redirects unauthenticated requests to the edit form to login", async () => {
    const app = createEditTestApp(buildEditableEvent());

    const response = await request(app).get("/events/event-to-edit/edit");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/login");
  });

  it("returns 403 when a member attempts to access the edit form", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent.get("/events/event-to-edit/edit");

    expect(response.status).toBe(403);
    expect(response.text).toContain("Only organizers and admins can edit events.");
  });

  it("renders the edit form with pre-populated values for the event owner", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.get("/events/event-to-edit/edit");

    expect(response.status).toBe(200);
    expect(response.text).toContain("Edit Event");
    expect(response.text).toContain('value="Launch Party"');
    expect(response.text).toContain('value="Campus Center"');
    expect(response.text).toContain('action="/events/event-to-edit/edit"');
    expect(response.text).toContain('hx-post="/events/event-to-edit/edit"');
  });
});

describe("Event edit form submit HTTP flow", () => {
  it("redirects to the event detail page after a valid non-HTMX submission", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .send({
        title: "Updated Title",
        description: "Updated description.",
        location: "New Location",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/events/event-to-edit");
  });

  it("re-renders the form with an error and preserves input on invalid non-HTMX submission", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .send({
        title: "",
        description: "Updated description.",
        location: "New Location",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Title is required.");
    expect(response.text).toContain('value="New Location"');
  });

  it("returns 403 when a non-owner organizer submits the edit form", async () => {
    const app = createEditTestApp(buildEditableEvent({ organizerId: "other-staff-user" }));
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .send({
        title: "Hijacked Title",
        description: "Bad actor.",
        location: "Somewhere",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(403);
    expect(response.text).toContain("Acting user is not permitted to view this draft event.");
  });

  it("returns a form partial without layout on an HTMX invalid submission", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .set("HX-Request", "true")
      .send({
        title: "",
        description: "Updated description.",
        location: "New Location",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Title is required.");
    expect(response.text).toContain('value="New Location"');
    expect(response.text).not.toContain("<!doctype html>");
  });

  it("sends HX-Redirect to the event detail page on a successful HTMX submission", async () => {
    const app = createEditTestApp(buildEditableEvent());
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .set("HX-Request", "true")
      .send({
        title: "Updated Title",
        description: "Updated description.",
        location: "New Location",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(200);
    expect(response.headers["hx-redirect"]).toBe("/events/event-to-edit");
  });

  it("returns 400 and an error message when submitting the edit form for a cancelled event", async () => {
    const app = createEditTestApp(buildEditableEvent({ status: "cancelled" }));
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/event-to-edit/edit")
      .type("form")
      .send({
        title: "Updated Title",
        description: "Updated description.",
        location: "New Location",
        category: "social",
        startDatetime: "2026-07-01T18:00",
        endDatetime: "2026-07-01T20:00",
      });

    expect(response.status).toBe(400);
    expect(response.text).toContain("Cancelled events cannot be edited.");
  });

  it("returns 400 and an error message when accessing the edit form for a cancelled event", async () => {
    const app = createEditTestApp(buildEditableEvent({ status: "cancelled" }));
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.get("/events/event-to-edit/edit");

    expect(response.status).toBe(400);
    expect(response.text).toContain("Cancelled events cannot be edited.");
  });

  it("returns 400 and an error message when accessing the edit form for a past event", async () => {
    const pastEvent = buildEditableEvent({
      status: "draft",
      endDatetime: new Date("2020-01-01T00:00:00.000Z"),
    });
    const app = createEditTestApp(pastEvent);
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.get("/events/event-to-edit/edit");

    expect(response.status).toBe(400);
    expect(response.text).toContain("Past events cannot be edited.");
  });
});

// ── Helpers for lifecycle HTMX tests ─────────────────────────────────────────

function buildLifecycleEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "lifecycle-event",
    title: "Lifecycle Test Event",
    description: "Test description.",
    location: "Test Location",
    category: "social",
    status: "draft",
    organizerId: "staff-user",
    startDatetime: new Date("2026-07-01T18:00:00.000Z"),
    endDatetime: new Date("2026-07-01T20:00:00.000Z"),
    createdAt: new Date("2026-04-14T12:00:00.000Z"),
    updatedAt: new Date("2026-04-14T12:00:00.000Z"),
    ...overrides,
  };
}

function createLifecycleApp(seedEvent: Event) {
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
      let role: UserRole;
      if (email === "admin@app.test") {
        role = "admin";
      } else if (email === "staff@app.test") {
        role = "staff";
      } else {
        role = "user";
      }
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
  void repository.save(seedEvent);

  const logger = createNoopLogger();
  const eventController = CreateEventController(
    CreateEventService(repository),
    logger,
  );
  return CreateApp(authController, eventController, null, logger).getExpressApp();
}

describe("Event lifecycle HTMX flow", () => {
  it("HTMX publish returns lifecycle panel partial on success", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "draft", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/publish")
      .set("HX-Request", "true");

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain('id="event-lifecycle-panel-lifecycle-event"');
    expect(response.text).toContain("Event published.");
  });

  it("HTMX cancel returns lifecycle panel partial on success", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "published", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/cancel")
      .set("HX-Request", "true");

    expect(response.status).toBe(200);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain('id="event-lifecycle-panel-lifecycle-event"');
    expect(response.text).toContain("Event cancelled.");
  });

  it("HTMX publish on published event returns panel error without layout", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "published", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/publish")
      .set("HX-Request", "true");

    expect(response.status).toBe(400);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain('id="event-lifecycle-panel-lifecycle-event"');
    expect(response.text).toContain("Event is not in draft state.");
  });

  it("HTMX cancel on draft event returns panel error without layout", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "draft", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/cancel")
      .set("HX-Request", "true");

    expect(response.status).toBe(400);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain('id="event-lifecycle-panel-lifecycle-event"');
    expect(response.text).toContain("Event is not in published state.");
  });

  it("HTMX cancel by non-owner returns 403 error without layout", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "published", organizerId: "admin-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/cancel")
      .set("HX-Request", "true");

    expect(response.status).toBe(403);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain(
      "Acting user is not permitted to cancel this event.",
    );
  });

  it("HTMX publish by non-owner returns 403 error without layout", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "draft", organizerId: "admin-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent
      .post("/events/lifecycle-event/publish")
      .set("HX-Request", "true");

    expect(response.status).toBe(403);
    expect(response.text).not.toContain("<!doctype html>");
    expect(response.text).toContain(
      "Acting user is not permitted to publish this event.",
    );
  });

  it("non-HTMX publish redirects to the event detail page", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "draft", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.post("/events/lifecycle-event/publish");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/events/lifecycle-event");
  });

  it("non-HTMX cancel redirects to the event detail page", async () => {
    const app = createLifecycleApp(
      buildLifecycleEvent({ status: "published", organizerId: "staff-user" }),
    );
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "staff@app.test", password: "password123" });

    const response = await agent.post("/events/lifecycle-event/cancel");

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/events/lifecycle-event");
  });

  describe("Event Dashboard Access & HTMX Updates", () => {
    it("returns 403 Forbidden when a member (user role) tries to access dashboard", async () => {
      const app = createComposedApp().getExpressApp();
      const agent = request.agent(app);

      // Login as a standard user
      await agent.post("/login").type("form").send({ email: "user@app.test", password: "password123" });

      const response = await agent.get("/dashboard");
      expect(response.status).toBe(403);
      expect(response.text).toContain("Only organizers and admins");
    });
    it("returns an individual table row fragment when publishing via HTMX", async () => {
      const event = buildLifecycleEvent({ id: "htmx-ev", status: "draft", organizerId: "staff-user" });
      const repository = CreateInMemoryEventRepository();
      await repository.save(event);

      const app = createEditTestApp(event);
      const agent = request.agent(app);

      await agent.post("/login").type("form").send({ email: "staff@app.test", password: "password123" });

      const response = await agent
        .post("/events/htmx-ev/publish")
        .set("HX-Request", "true");

      expect(response.status).toBe(200);
      // Verify it's a row fragment, not a whole page
      expect(response.text).toContain("<section");
      expect(response.text).toContain("published");
      expect(response.text).toContain("Event published.");
      expect(response.text).not.toContain("<!doctype html>"); // Confirms it's a fragment
    });
  });
});
