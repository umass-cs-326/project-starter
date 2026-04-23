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
});