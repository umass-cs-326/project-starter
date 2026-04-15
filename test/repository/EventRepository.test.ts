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

  it("does not allow immutable fields to be overwritten during update", async () => {
    const repository = CreateInMemoryEventRepository();
    const originalEvent = buildEvent();

    await repository.save(originalEvent);

    await repository.updateById("event-1", {
      title: "Safe Update",
      description: "Description updated safely.",
      location: "New Location",
      category: "workshop",
      startDatetime: new Date("2026-05-02T10:00:00.000Z"),
      endDatetime: new Date("2026-05-02T12:00:00.000Z"),
      id: "hacked-id",
      organizerId: "hacked-organizer",
      status: "cancelled",
      createdAt: new Date("2000-01-01T00:00:00.000Z"),
    } as unknown as Event);

    const storedEvent = await repository.findById("event-1");

    expect(storedEvent).toBeDefined();
    expect(storedEvent?.id).toBe(originalEvent.id);
    expect(storedEvent?.organizerId).toBe(originalEvent.organizerId);
    expect(storedEvent?.status).toBe(originalEvent.status);
    expect(storedEvent?.createdAt).toEqual(originalEvent.createdAt);
  });

  it("sets updatedAt to a later timestamp when an event is updated", async () => {
    const repository = CreateInMemoryEventRepository();
    const originalEvent = buildEvent();

    await repository.save(originalEvent);

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-14T12:45:00.000Z"));

      const updatedEvent = await repository.updateById("event-1", {
        title: "Timestamp Update",
        description: "Updated to test updatedAt progression.",
        location: "Room 101",
        category: "seminar",
        startDatetime: new Date("2026-05-03T13:00:00.000Z"),
        endDatetime: new Date("2026-05-03T15:00:00.000Z"),
      });

      expect(updatedEvent).toBeDefined();
      expect(updatedEvent!.updatedAt.getTime()).toBeGreaterThan(
        originalEvent.updatedAt.getTime(),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("supports lifecycle status update from draft to published", async () => {
    const repository = CreateInMemoryEventRepository() as typeof CreateInMemoryEventRepository extends () => infer R
      ? R & {
          updateStatusById: (
            id: string,
            status: Event["status"],
          ) => Promise<Event | undefined>;
        }
      : never;

    const originalEvent = buildEvent({ status: "draft" });
    await repository.save(originalEvent);

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-14T13:00:00.000Z"));

      const updatedEvent = await repository.updateStatusById(
        originalEvent.id,
        "published",
      );

      expect(updatedEvent).toBeDefined();
      expect(updatedEvent?.status).toBe("published");
      expect(updatedEvent?.updatedAt).toEqual(new Date("2026-04-14T13:00:00.000Z"));
      expect(updatedEvent?.id).toBe(originalEvent.id);
      expect(updatedEvent?.organizerId).toBe(originalEvent.organizerId);
      expect(updatedEvent?.createdAt).toEqual(originalEvent.createdAt);
    } finally {
      jest.useRealTimers();
    }
  });

  it("supports lifecycle status update from published to cancelled", async () => {
    const repository = CreateInMemoryEventRepository() as typeof CreateInMemoryEventRepository extends () => infer R
      ? R & {
          updateStatusById: (
            id: string,
            status: Event["status"],
          ) => Promise<Event | undefined>;
        }
      : never;

    const originalEvent = buildEvent({ status: "published" });
    await repository.save(originalEvent);

    const updatedEvent = await repository.updateStatusById(
      originalEvent.id,
      "cancelled",
    );

    expect(updatedEvent).toBeDefined();
    expect(updatedEvent?.status).toBe("cancelled");

    const storedEvent = await repository.findById(originalEvent.id);
    expect(storedEvent?.status).toBe("cancelled");
  });

  it("returns undefined when lifecycle status update targets missing event", async () => {
    const repository = CreateInMemoryEventRepository() as typeof CreateInMemoryEventRepository extends () => infer R
      ? R & {
          updateStatusById: (
            id: string,
            status: Event["status"],
          ) => Promise<Event | undefined>;
        }
      : never;

    const updatedEvent = await repository.updateStatusById(
      "missing-event",
      "published",
    );

    expect(updatedEvent).toBeUndefined();
  });
});
