import request from "supertest";
import { createComposedApp } from "../../src/composition";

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
    expect(response.text).toContain('form method="post" action="/events"');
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
});
