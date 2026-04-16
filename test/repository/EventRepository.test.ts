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

function createRepository() {
  return CreateInMemoryEventRepository();
}

describe("EventRepository", () => {
  it("saves events and returns only those owned by the organizer", async () => {
    const repository = createRepository();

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
    const repository = createRepository();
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
    const repository = createRepository();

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
    const repository = createRepository();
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
    const repository = createRepository();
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

  it("updates updatedAt even when lifecycle status does not change", async () => {
    const repository = createRepository();
    const originalEvent = buildEvent({
      status: "published",
      updatedAt: new Date("2026-04-14T12:00:00.000Z"),
    });

    await repository.save(originalEvent);

    jest.useFakeTimers();

    try {
      jest.setSystemTime(new Date("2026-04-14T13:10:00.000Z"));

      const updatedEvent = await repository.updateStatusById(
        originalEvent.id,
        "published",
      );

      expect(updatedEvent).toBeDefined();
      expect(updatedEvent?.status).toBe("published");
      expect(updatedEvent?.updatedAt).toEqual(new Date("2026-04-14T13:10:00.000Z"));
      expect(updatedEvent?.updatedAt.getTime()).toBeGreaterThan(
        originalEvent.updatedAt.getTime(),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it("updates only the targeted event when changing lifecycle status", async () => {
    const repository = createRepository();
    const firstEvent = buildEvent({ id: "event-1", status: "draft" });
    const secondEvent = buildEvent({
      id: "event-2",
      title: "Second Event",
      status: "published",
      organizerId: "user-staff",
    });

    await repository.save(firstEvent);
    await repository.save(secondEvent);

    await repository.updateStatusById("event-1", "published");

    const updatedFirstEvent = await repository.findById("event-1");
    const untouchedSecondEvent = await repository.findById("event-2");

    expect(updatedFirstEvent?.status).toBe("published");
    expect(untouchedSecondEvent).toEqual(secondEvent);
  });

  it("preserves non-status fields during lifecycle status update", async () => {
    const repository = createRepository();
    const originalEvent = buildEvent({
      id: "event-preserve",
      status: "draft",
      title: "Preserve Me",
      description: "Do not change fields.",
      location: "Room 200",
      category: "workshop",
      organizerId: "user-owner",
      startDatetime: new Date("2026-06-01T09:00:00.000Z"),
      endDatetime: new Date("2026-06-01T11:00:00.000Z"),
      createdAt: new Date("2026-04-01T09:00:00.000Z"),
    });

    await repository.save(originalEvent);

    const updatedEvent = await repository.updateStatusById(
      originalEvent.id,
      "cancelled",
    );

    expect(updatedEvent).toBeDefined();
    expect(updatedEvent?.status).toBe("cancelled");
    expect(updatedEvent?.id).toBe(originalEvent.id);
    expect(updatedEvent?.title).toBe(originalEvent.title);
    expect(updatedEvent?.description).toBe(originalEvent.description);
    expect(updatedEvent?.location).toBe(originalEvent.location);
    expect(updatedEvent?.category).toBe(originalEvent.category);
    expect(updatedEvent?.organizerId).toBe(originalEvent.organizerId);
    expect(updatedEvent?.startDatetime).toEqual(originalEvent.startDatetime);
    expect(updatedEvent?.endDatetime).toEqual(originalEvent.endDatetime);
    expect(updatedEvent?.createdAt).toEqual(originalEvent.createdAt);
  });

  it("returns undefined when lifecycle status update targets a missing event", async () => {
    const repository = createRepository();

    const updatedEvent = await repository.updateStatusById(
      "missing-event",
      "published",
    );

    expect(updatedEvent).toBeUndefined();
  });
});
