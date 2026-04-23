import request from "supertest";
import { createComposedApp } from "../../src/composition";

describe("RSVP cancel HTTP flow", () => {
  it("returns 401 for unauthenticated cancel requests", async () => {
    const app = createComposedApp().getExpressApp();

    const response = await request(app)
      .post("/dashboard/rsvps/some-rsvp-id/cancel");

    expect(response.status).toBe(401);
    expect(response.text).toContain("Please log in to continue.");
  });

    it("returns an inline 401 for unauthenticated HTMX cancel requests without redirecting", async () => {
    const app = createComposedApp().getExpressApp();

    const response = await request(app)
      .post("/dashboard/rsvps/any-id/cancel")
      .set("HX-Request", "true");

    expect(response.status).toBe(401);
    expect(response.headers.location).toBeUndefined();
  });

    it("returns 404 when an authenticated member cancels a non-existent RSVP", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent
      .post("/dashboard/rsvps/non-existent-rsvp/cancel");

    expect(response.status).toBe(404);
  });

  it("returns inline 404 error for HTMX cancel of a non-existent RSVP without redirecting", async () => {
    const app = createComposedApp().getExpressApp();
    const agent = request.agent(app);

    await agent
      .post("/login")
      .type("form")
      .send({ email: "user@app.test", password: "password123" });

    const response = await agent
      .post("/dashboard/rsvps/non-existent-rsvp/cancel")
      .set("HX-Request", "true");

    expect(response.status).toBe(404);
    expect(response.headers.location).toBeUndefined();
  });

});