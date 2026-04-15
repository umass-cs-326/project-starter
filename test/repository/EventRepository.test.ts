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

  it("updates an existing event by id and preserves immutable fields", async () => {
    const repository = CreateInMemoryEventRepository();
    const originalEvent = buildEvent();

    await repository.save(originalEvent);

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-14T12:30:00.000Z"));

      const updatedEvent = await repository.updateById("event-1", {
        title: "Updated Launch Party",
        description: "Celebrate the release with new details.",
        location: "Main Hall",
        category: "campus",
        startDatetime: new Date("2026-05-01T19:00:00.000Z"),
        endDatetime: new Date("2026-05-01T21:00:00.000Z"),
      });

      expect(updatedEvent).toEqual({
        ...originalEvent,
        title: "Updated Launch Party",
        description: "Celebrate the release with new details.",
        location: "Main Hall",
        category: "campus",
        startDatetime: new Date("2026-05-01T19:00:00.000Z"),
        endDatetime: new Date("2026-05-01T21:00:00.000Z"),
        updatedAt: new Date("2026-04-14T12:30:00.000Z"),
      });

      const storedEvent = await repository.findById("event-1");

      expect(storedEvent).toEqual(updatedEvent);
    } finally {
      jest.useRealTimers();
    }
  });

  it("returns undefined when updating a missing event", async () => {
    const repository = CreateInMemoryEventRepository();

    const updatedEvent = await repository.updateById("missing-event", {
      title: "Missing Event",
      description: "Missing description",
      location: "Nowhere",
      category: "general",
      startDatetime: new Date("2026-05-01T19:00:00.000Z"),
      endDatetime: new Date("2026-05-01T21:00:00.000Z"),
    });

    expect(updatedEvent).toBeUndefined();
  });
});
