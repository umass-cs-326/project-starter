import type { Event } from "../../src/types/event";
import { CreateInMemoryEventRepository } from "../../src/repository/EventRepository";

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

describe("EventRepository", () => {
  it("saves events and returns only those owned by the organizer", async () => {
    const repository = CreateInMemoryEventRepository();

    const organizerEvent = buildEvent();
    const otherOrganizerEvent = buildEvent({
      id: "event-2",
      organizerId: "user-staff",
    });

    await repository.save(organizerEvent);
    await repository.save(otherOrganizerEvent);

    const organizerEvents = await repository.findByOrganizerId("user-admin");
    const foundEvent = await repository.findById("event-1");

    expect(organizerEvents).toEqual([organizerEvent]);
    expect(foundEvent).toEqual(organizerEvent);
  });
});
